"""API, worker, migration, and security integration tests using a fake pipeline."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from backend.app.api import create_app
from backend.app.config import LAN_BIND_ALL, AppSettings, load_settings
from backend.app.db import (
    apply_migrations,
    cleanup_orphan_media,
    get_connection,
    recover_stale_jobs,
)
from backend.pipeline.models import PipelineError, Segment, SpeakerInfo, Word
from backend.pipeline.runner import JobCancelledError, PipelineResult
from backend.worker.worker import process_one_job, write_heartbeat
from fastapi.testclient import TestClient


def _make_settings(tmp_path: Path, **overrides) -> AppSettings:
    defaults = {
        "host": "127.0.0.1",
        "port": 8000,
        "data_dir": tmp_path / "data",
        "lan_mode": False,
        "lan_passcode": "",
        "asr_model": "large-v3",
        "asr_batch_size": 4,
        "offline": True,
        "allow_test_hosts": True,
    }
    defaults.update(overrides)
    return AppSettings(**defaults)


def _fake_pipeline_success(
    source_path: Path,
    work_dir: Path,
    *,
    language_mode="auto",
    min_speakers=None,
    max_speakers=None,
    asr_model="large-v3",
    batch_size=4,
    skip_playback_copy=False,
    on_stage=None,
    is_cancelled=None,
) -> PipelineResult:
    assert source_path.is_file()
    if on_stage:
        on_stage("prepare", None)
        on_stage("transcribe", 0.5)
        on_stage("diarize", None)
        on_stage("merge", None)
    (work_dir / "play.m4a").write_bytes(b"0123456789ABCDEFGHIJ")
    return PipelineResult(
        duration_ms=4000,
        asr_model=asr_model,
        speakers=[
            SpeakerInfo(id="", label="SPEAKER_00", name="Speaker 1"),
            SpeakerInfo(id="", label="SPEAKER_01", name="Speaker 2"),
        ],
        segments=[
            Segment(
                speaker_label="SPEAKER_00",
                speaker_name="Speaker 1",
                start_ms=0,
                end_ms=2000,
                text="हाँ तो last week का update दे दो",
                text_roman="haan to last week ka update de do",
                original_text="हाँ तो last week का update दे दो",
                words=[Word(0, 500, "हाँ"), Word(500, 2000, " तो")],
            ),
            Segment(
                speaker_label="SPEAKER_01",
                speaker_name="Speaker 2",
                start_ms=2000,
                end_ms=4000,
                text="Deployment हो गया है",
                text_roman="Deployment ho gaya hai",
                original_text="Deployment हो गया है",
                words=[Word(2000, 3000, "Deployment"), Word(3000, 4000, " हो गया है")],
            ),
        ],
    )


def test_full_api_and_worker_lifecycle(tmp_path: Path) -> None:
    cfg = _make_settings(tmp_path)
    app = create_app(cfg, frontend_dist_dir=tmp_path / "no_dist")

    with TestClient(app) as client:
        # Reject unsupported extension
        bad = client.post(
            "/api/recordings",
            files={"file": ("malware.exe", b"abc", "application/octet-stream")},
        )
        assert bad.status_code == 400
        assert bad.json()["error"]["code"] == "unsupported_format"

        # Upload valid recording
        up = client.post(
            "/api/recordings",
            files={"file": ("team_call.mp3", b"fake-mp3-bytes", "audio/mpeg")},
            data={"title": "Team Sync", "language_mode": "hinglish", "min_speakers": "2"},
        )
        assert up.status_code == 201
        rec = up.json()
        rec_id = rec["id"]
        assert rec["job"]["status"] == "queued"
        assert rec["job"]["queue_position"] == 1

        # Cannot delete while queued
        del_active = client.delete(f"/api/recordings/{rec_id}")
        assert del_active.status_code == 409

        # Process job with fake pipeline
        assert process_one_job(cfg, pipeline_fn=_fake_pipeline_success) is True
        assert process_one_job(cfg, pipeline_fn=_fake_pipeline_success) is False

        detail = client.get(f"/api/recordings/{rec_id}")
        assert detail.status_code == 200
        assert detail.json()["job"]["status"] == "done"
        assert detail.json()["speaker_count"] == 2

        # Audio HTTP Range 206 streaming
        audio_full = client.get(f"/api/recordings/{rec_id}/audio")
        assert audio_full.status_code == 200
        assert audio_full.content == b"0123456789ABCDEFGHIJ"

        audio_part = client.get(
            f"/api/recordings/{rec_id}/audio",
            headers={"Range": "bytes=0-9"},
        )
        assert audio_part.status_code == 206
        assert audio_part.headers["Content-Range"] == "bytes 0-9/20"
        assert audio_part.content == b"0123456789"

        bad_range = client.get(
            f"/api/recordings/{rec_id}/audio",
            headers={"Range": "bytes=50-60"},
        )
        assert bad_range.status_code == 416

        # Transcript retrieval & optimistic edit + stale 409
        tr = client.get(f"/api/recordings/{rec_id}/transcript").json()
        seg1 = tr["segments"][0]
        seg2 = tr["segments"][1]
        spk1_id = tr["speakers"][0]["id"]
        spk2_id = tr["speakers"][1]["id"]

        patched = client.patch(
            f"/api/segments/{seg1['id']}",
            json={"text": "ठीक है, Friday तक close करो", "revision": 0},
        )
        assert patched.status_code == 200
        assert patched.json()["revision"] == 1
        assert patched.json()["text_roman"] == "theek hai, Friday tak close karo"

        stale = client.patch(
            f"/api/segments/{seg1['id']}",
            json={"text": "stale edit", "revision": 0},
        )
        assert stale.status_code == 409

        # Rename speaker + move segment to new speaker + merge speakers
        renamed = client.patch(f"/api/speakers/{spk1_id}", json={"name": "Ravi"})
        assert renamed.status_code == 200
        assert renamed.json()["name"] == "Ravi"

        merged = client.post(f"/api/speakers/{spk2_id}/merge", json={"into_id": spk1_id})
        assert merged.status_code == 200
        assert len(merged.json()["speakers"]) == 1
        assert all(s["speaker_id"] == spk1_id for s in merged.json()["segments"])

        # Reassign segment to brand-new speaker
        moved = client.patch(
            f"/api/segments/{seg2['id']}",
            json={"new_speaker": "Priya", "revision": 1},
        )
        assert moved.status_code == 200
        assert moved.json()["speaker_id"] != spk1_id

        # Exports (all 4 formats, mixed & roman)
        txt = client.get(f"/api/recordings/{rec_id}/export?format=txt&script=roman")
        assert txt.status_code == 200
        assert "Ravi: theek hai, Friday tak close karo" in txt.text

        srt = client.get(f"/api/recordings/{rec_id}/export?format=srt&script=mixed")
        assert srt.status_code == 200
        assert "00:00:00,000 --> 00:00:02,000" in srt.text

        js = client.get(f"/api/recordings/{rec_id}/export?format=json&script=mixed")
        assert js.status_code == 200
        assert json.loads(js.text)["segments"][0]["original_words"][0]["word"] == "हाँ"

        md = client.get(f"/api/recordings/{rec_id}/export?format=md&script=mixed")
        assert md.status_code == 200
        assert "# Team Sync" in md.text

        # Health endpoint checks heartbeat
        write_heartbeat(cfg.heartbeat_path)
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["worker_heartbeat_age_s"] is not None

        # Delete recording removes DB rows and folder
        deleted = client.delete(f"/api/recordings/{rec_id}")
        assert deleted.status_code == 204
        assert not (cfg.media_dir / rec_id).exists()
        assert client.get(f"/api/recordings/{rec_id}").status_code == 404


