"""Phase 0 GPU proof & audio transcription runner for RTX 3050 6 GB validation.

Runs ASR (faster-whisper) and diarization (pyannote.audio 4 community-1) in
isolated child processes so CUDA VRAM is completely released between stages.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
import wave
from pathlib import Path


def register_nvidia_dll_dirs() -> None:
    """Add pip-installed NVIDIA cuBLAS/cuDNN bin dirs on Windows before CTranslate2 load."""
    if os.name != "nt":
        return
    for pkg in ("nvidia.cublas", "nvidia.cudnn"):
        try:
            mod = __import__(pkg, fromlist=["__path__"])
        except ImportError:
            continue
        paths = getattr(mod, "__path__", None)
        if not paths:
            continue
        bin_dir = Path(list(paths)[0]).resolve() / "bin"
        if bin_dir.is_dir():
            os.add_dll_directory(str(bin_dir))
            os.environ["PATH"] = f"{bin_dir}{os.pathsep}{os.environ.get('PATH', '')}"


def query_nvidia_smi_vram_mb() -> tuple[int, int] | None:
    """Return (used_mb, total_mb) from nvidia-smi, or None if unavailable."""
    try:
        res = subprocess.run(
            [
                "nvidia-smi",
                "--query-gpu=memory.used,memory.total",
                "--format=csv,noheader,nounits",
            ],
            capture_output=True,
            text=True,
            check=True,
        )
        first_line = res.stdout.strip().splitlines()[0]
        used_s, total_s = [p.strip() for p in first_line.split(",")[:2]]
        return int(used_s), int(total_s)
    except Exception:
        return None


def prepare_wav(input_path: Path, wav_path: Path) -> float:
    """Convert input audio to 16 kHz mono 16-bit PCM WAV using ffmpeg without shell."""
    wav_path.parent.mkdir(parents=True, exist_ok=True)
    if not wav_path.exists():
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-protocol_whitelist",
                "file,pipe",
                "-i",
                str(input_path),
                "-vn",
                "-acodec",
                "pcm_s16le",
                "-ar",
                "16000",
                "-ac",
                "1",
                str(wav_path),
            ],
            check=True,
            capture_output=True,
            text=True,
        )
    probe = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(wav_path),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    return float(probe.stdout.strip())


def build_long_wav(source_wavs: list[Path], out_wav: Path, target_seconds: float) -> float:
    """Concatenate/loop prepared 16 kHz WAVs via ffmpeg to hit a target test duration."""
    out_wav.parent.mkdir(parents=True, exist_ok=True)
    concat_list = out_wav.with_suffix(".concat.txt")
    durations = []
    for p in source_wavs:
        probe = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                str(p),
            ],
            check=True,
            capture_output=True,
            text=True,
        )
        durations.append((p, float(probe.stdout.strip())))

    lines: list[str] = []
    acc = 0.0
    idx = 0
    while acc < target_seconds:
        p, dur = durations[idx % len(durations)]
        escaped = str(p.resolve()).replace("'", "'\\''")
        lines.append(f"file '{escaped}'")
        acc += dur
        idx += 1

    concat_list.write_text("\n".join(lines) + "\n", encoding="utf-8")
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(concat_list),
            "-t",
            f"{target_seconds:.2f}",
            "-c",
            "copy",
            str(out_wav),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    probe_out = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(out_wav),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    return float(probe_out.stdout.strip())


def worker_transcribe(
    wav_path: Path,
    out_json: Path,
    model_name: str,
    compute_type: str,
    language: str | None,
    batch_size: int = 1,
) -> None:
    """Child process: run faster-whisper and write word timestamps + VRAM metrics."""
    register_nvidia_dll_dirs()
    import torch
    from faster_whisper import BatchedInferencePipeline, WhisperModel

    os.environ["PYANNOTE_METRICS_ENABLED"] = "0"
    t0 = time.perf_counter()
    if torch.cuda.is_available():
        torch.cuda.reset_peak_memory_stats()

    model = WhisperModel(model_name, device="cuda", compute_type=compute_type)
    prompt = (
        "हाँ तो basically last week का deployment हो गया है, "
        "please update दे दो और Friday तक close करो."
    )
    if batch_size > 1:
        batched = BatchedInferencePipeline(model=model)
        segments_iter, info = batched.transcribe(
            str(wav_path),
            batch_size=batch_size,
            language=language,
            vad_filter=True,
            word_timestamps=True,
            beam_size=5,
            initial_prompt=prompt,
        )
    else:
        segments_iter, info = model.transcribe(
            str(wav_path),
            language=language,
            vad_filter=True,
            word_timestamps=True,
            beam_size=5,
            initial_prompt=prompt,
        )

    words: list[dict] = []
    raw_segments: list[dict] = []
    for seg in segments_iter:
        raw_segments.append(
            {
                "start_ms": int(round(seg.start * 1000)),
                "end_ms": int(round(seg.end * 1000)),
                "text": seg.text.strip(),
            }
        )
        if seg.words:
            for w in seg.words:
                words.append(
                    {
                        "start_ms": int(round(w.start * 1000)),
                        "end_ms": int(round(w.end * 1000)),
                        "word": w.word,
                        "probability": float(w.probability),
                    }
                )

    elapsed = time.perf_counter() - t0
    smi = query_nvidia_smi_vram_mb()
    torch_peak_mb = (
        round(torch.cuda.max_memory_allocated() / (1024 * 1024), 1)
        if torch.cuda.is_available()
        else 0.0
    )

    payload = {
        "model": model_name,
        "compute_type": compute_type,
        "batch_size": batch_size,
        "language": info.language,
        "language_probability": float(info.language_probability),
        "duration_s": float(info.duration),
        "elapsed_s": round(elapsed, 2),
        "torch_peak_vram_mb": torch_peak_mb,
        "nvidia_smi_used_mb": smi[0] if smi else None,
        "nvidia_smi_total_mb": smi[1] if smi else None,
        "words": words,
        "raw_segments": raw_segments,
    }
    out_json.parent.mkdir(parents=True, exist_ok=True)
    out_json.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def load_wav_tensor(wav_path: Path):
    """Load 16 kHz mono PCM WAV into (1, N) float32 torch tensor without torchcodec."""
    import numpy as np
    import torch

    with wave.open(str(wav_path), "rb") as wf:
        if wf.getnchannels() != 1 or wf.getsampwidth() != 2:
            raise ValueError("Expected 16-bit mono WAV")
        sr = wf.getframerate()
        raw = wf.readframes(wf.getnframes())
    pcm = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    return torch.from_numpy(pcm).unsqueeze(0), sr


def worker_diarize(wav_path: Path, out_json: Path, device: str, embedding_batch_size: int | None) -> None:
    """Child process: run pyannote community-1 and write exclusive speaker turns + VRAM."""
    os.environ["PYANNOTE_METRICS_ENABLED"] = "0"
    import torch
    from pyannote.audio import Pipeline

    t0 = time.perf_counter()
    if device == "cuda" and torch.cuda.is_available():
        torch.cuda.reset_peak_memory_stats()

    token = os.environ.get("HF_TOKEN") or True
    pipeline = Pipeline.from_pretrained("pyannote/speaker-diarization-community-1", token=token)
    if embedding_batch_size is not None and hasattr(pipeline, "embedding_batch_size"):
        pipeline.embedding_batch_size = embedding_batch_size
    pipeline.to(torch.device(device))

    waveform, sr = load_wav_tensor(wav_path)
    output = pipeline({"waveform": waveform, "sample_rate": sr})

    annotation = getattr(output, "exclusive_speaker_diarization", None) or getattr(
        output, "speaker_diarization", output
    )
    turns = [
        {
            "start_ms": int(round(turn.start * 1000)),
            "end_ms": int(round(turn.end * 1000)),
            "speaker": str(speaker),
        }
        for turn, _, speaker in annotation.itertracks(yield_label=True)
    ]

    elapsed = time.perf_counter() - t0
    smi = query_nvidia_smi_vram_mb()
    torch_peak_mb = (
        round(torch.cuda.max_memory_allocated() / (1024 * 1024), 1)
        if device == "cuda" and torch.cuda.is_available()
        else 0.0
    )

    payload = {
        "pipeline": "pyannote/speaker-diarization-community-1",
        "device": device,
        "embedding_batch_size": embedding_batch_size,
        "elapsed_s": round(elapsed, 2),
        "torch_peak_vram_mb": torch_peak_mb,
        "nvidia_smi_used_mb": smi[0] if smi else None,
        "nvidia_smi_total_mb": smi[1] if smi else None,
        "turns": turns,
    }
    out_json.parent.mkdir(parents=True, exist_ok=True)
    out_json.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def assign_speaker(word_start: int, word_end: int, turns: list[dict]) -> str:
    """Assign word to the turn with greatest overlap, else nearest turn."""
    if not turns:
        return "SPEAKER_00"
    best_speaker = None
    best_overlap = 0
    for t in turns:
        overlap = min(word_end, t["end_ms"]) - max(word_start, t["start_ms"])
        if overlap > best_overlap:
            best_overlap = overlap
            best_speaker = t["speaker"]
    if best_speaker is not None:
        return best_speaker

    word_mid = (word_start + word_end) / 2.0
    nearest = min(
        turns,
        key=lambda t: 0.0
        if t["start_ms"] <= word_mid <= t["end_ms"]
        else min(abs(word_mid - t["start_ms"]), abs(word_mid - t["end_ms"])),
    )
    return nearest["speaker"]


def merge_words_and_turns(words: list[dict], turns: list[dict]) -> list[dict]:
    """Merge ASR words and exclusive diarization turns per TRD.md rules."""
    if not words:
        return []
    speaker_map: dict[str, str] = {}
    lines: list[dict] = []
    cur: dict | None = None

    for w in words:
        raw_spk = assign_speaker(w["start_ms"], w["end_ms"], turns)
        if raw_spk not in speaker_map:
            speaker_map[raw_spk] = f"Speaker {len(speaker_map) + 1}"
        spk_name = speaker_map[raw_spk]

        if cur is None:
            cur = {
                "speaker": spk_name,
                "start_ms": w["start_ms"],
                "end_ms": w["end_ms"],
                "text": w["word"],
            }
            continue

        pause_ms = w["start_ms"] - cur["end_ms"]
        line_len_ms = cur["end_ms"] - cur["start_ms"]
        ends_sentence = cur["text"].rstrip().endswith((".", "?", "!", "।"))
        should_split = (
            spk_name != cur["speaker"]
            or pause_ms > 1000
            or (line_len_ms >= 15000 and ends_sentence)
            or (w["end_ms"] - cur["start_ms"]) > 30000
        )

        if should_split:
            cur["text"] = cur["text"].strip()
            lines.append(cur)
            cur = {
                "speaker": spk_name,
                "start_ms": w["start_ms"],
                "end_ms": w["end_ms"],
                "text": w["word"],
            }
        else:
            cur["end_ms"] = max(cur["end_ms"], w["end_ms"])
            cur["text"] += w["word"]

    if cur is not None:
        cur["text"] = cur["text"].strip()
        lines.append(cur)
    return lines


def format_ts(ms: int) -> str:
    """Format milliseconds as HH:MM:SS."""
    total_s = max(0, ms // 1000)
    h, rem = divmod(total_s, 3600)
    m, s = divmod(rem, 60)
    return f"{h:02d}:{m:02d}:{s:02d}"


def run_child_stage(args: list[str]) -> tuple[subprocess.CompletedProcess[str], int | None]:
    """Run a worker subcommand in a fresh child process and sample peak GPU VRAM."""
    baseline = query_nvidia_smi_vram_mb()
    peak_used = baseline[0] if baseline else None
    proc = subprocess.Popen(
        [sys.executable, str(Path(__file__).resolve()), *args],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    while proc.poll() is None:
        smi = query_nvidia_smi_vram_mb()
        if smi is not None:
            peak_used = smi[0] if peak_used is None else max(peak_used, smi[0])
        time.sleep(0.5)
    stdout, stderr = proc.communicate()
    smi_end = query_nvidia_smi_vram_mb()
    if smi_end is not None:
        peak_used = smi_end[0] if peak_used is None else max(peak_used, smi_end[0])
    completed = subprocess.CompletedProcess(proc.args, proc.returncode, stdout, stderr)
    return completed, peak_used


def run_pipeline_for_wav(
    label: str,
    wav_path: Path,
    work_dir: Path,
    model_name: str,
    out_transcript_dir: Path | None,
) -> dict:
    """Run prepare/transcribe/diarize/merge in child processes and collect Phase 0 metrics."""
    asr_json = work_dir / f"{label}.asr.json"
    diar_json = work_dir / f"{label}.diar.json"

    compute_used = "int8_float16"
    res_asr, asr_peak_smi = run_child_stage(
        [
            "worker-transcribe",
            "--wav",
            str(wav_path),
            "--out",
            str(asr_json),
            "--model",
            model_name,
            "--compute-type",
            compute_used,
        ]
    )
    if res_asr.returncode != 0:
        if "out of memory" in (res_asr.stderr + res_asr.stdout).lower():
            compute_used = "int8"
            res_asr, asr_peak_smi = run_child_stage(
                [
                    "worker-transcribe",
                    "--wav",
                    str(wav_path),
                    "--out",
                    str(asr_json),
                    "--model",
                    model_name,
                    "--compute-type",
                    compute_used,
                ]
            )
        if res_asr.returncode != 0:
            raise RuntimeError(f"ASR failed for {label}:\n{res_asr.stderr}\n{res_asr.stdout}")

    diar_device = "cuda"
    diar_batch: int | None = None
    res_diar, diar_peak_smi = run_child_stage(
        ["worker-diarize", "--wav", str(wav_path), "--out", str(diar_json), "--device", "cuda"]
    )
    if res_diar.returncode != 0:
        diar_device = "cuda_bs4"
        diar_batch = 4
        res_diar, diar_peak_smi = run_child_stage(
            [
                "worker-diarize",
                "--wav",
                str(wav_path),
                "--out",
                str(diar_json),
                "--device",
                "cuda",
                "--embedding-batch-size",
                "4",
            ]
        )
        if res_diar.returncode != 0:
            diar_device = "cpu"
            diar_batch = None
            res_diar, diar_peak_smi = run_child_stage(
                ["worker-diarize", "--wav", str(wav_path), "--out", str(diar_json), "--device", "cpu"]
            )
            if res_diar.returncode != 0:
                raise RuntimeError(f"Diarization failed for {label}:\n{res_diar.stderr}\n{res_diar.stdout}")

    asr_data = json.loads(asr_json.read_text(encoding="utf-8"))
    diar_data = json.loads(diar_json.read_text(encoding="utf-8"))
    lines = merge_words_and_turns(asr_data["words"], diar_data["turns"])

    if out_transcript_dir is not None:
        out_transcript_dir.mkdir(parents=True, exist_ok=True)
        txt_lines = [f"[{format_ts(ln['start_ms'])}] {ln['speaker']}: {ln['text']}" for ln in lines]
        (out_transcript_dir / f"{label}.txt").write_text("\n".join(txt_lines) + "\n", encoding="utf-8")
        (out_transcript_dir / f"{label}.json").write_text(
            json.dumps(
                {
                    "file": label,
                    "duration_s": asr_data["duration_s"],
                    "detected_language": asr_data["language"],
                    "segments": lines,
                },
                ensure_ascii=False,
                indent=2,
            ),
            encoding="utf-8",
        )

    total_s = asr_data["elapsed_s"] + diar_data["elapsed_s"]
    dur_s = asr_data["duration_s"]
    projected_1h_min = (total_s / dur_s) * 60.0 if dur_s > 0 else 0.0
    return {
        "label": label,
        "duration_s": round(dur_s, 2),
        "asr_compute": compute_used,
        "asr_elapsed_s": asr_data["elapsed_s"],
        "asr_torch_peak_vram_mb": asr_data["torch_peak_vram_mb"],
        "asr_smi_peak_mb": asr_peak_smi,
        "diar_device": diar_device,
        "diar_elapsed_s": diar_data["elapsed_s"],
        "diar_torch_peak_vram_mb": diar_data["torch_peak_vram_mb"],
        "diar_smi_peak_mb": diar_peak_smi,
        "total_elapsed_s": round(total_s, 2),
        "projected_1h_min": round(projected_1h_min, 2),
        "segment_count": len(lines),
        "speaker_count": len({ln["speaker"] for ln in lines}),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Phase 0 GPU proof & audio transcription")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_asr = sub.add_parser("worker-transcribe")
    p_asr.add_argument("--wav", required=True)
    p_asr.add_argument("--out", required=True)
    p_asr.add_argument("--model", default="large-v3")
    p_asr.add_argument("--compute-type", default="int8_float16")
    p_asr.add_argument("--language", default=None)
    p_asr.add_argument("--batch-size", type=int, default=1)

    p_diar = sub.add_parser("worker-diarize")
    p_diar.add_argument("--wav", required=True)
    p_diar.add_argument("--out", required=True)
    p_diar.add_argument("--device", default="cuda")
    p_diar.add_argument("--embedding-batch-size", type=int, default=None)

    p_run = sub.add_parser("run-phase0")
    p_run.add_argument("--audio-dir", default="audio")
    p_run.add_argument("--data-dir", default="data/phase0")
    p_run.add_argument("--model", default="large-v3")
    p_run.add_argument("--skip-60m", action="store_true")

    args = parser.parse_args()
    if args.cmd == "worker-transcribe":
        worker_transcribe(
            Path(args.wav),
            Path(args.out),
            args.model,
            args.compute_type,
            args.language,
            args.batch_size,
        )
        return 0
    if args.cmd == "worker-diarize":
        worker_diarize(Path(args.wav), Path(args.out), args.device, args.embedding_batch_size)
        return 0

    audio_dir = Path(args.audio_dir)
    data_dir = Path(args.data_dir)
    wav_dir = data_dir / "wav"
    work_dir = data_dir / "work"
    transcript_dir = data_dir / "transcripts"

    audio_files = sorted(
        [
            p
            for p in audio_dir.iterdir()
            if p.is_file() and p.suffix.lower() in {".aac", ".mp3", ".wav", ".m4a", ".ogg", ".opus", ".flac", ".mp4", ".webm"}
        ],
        key=lambda p: p.name.lower(),
    )
    if not audio_files:
        print(f"No audio files found in {audio_dir}", file=sys.stderr)
        return 1

    prepared_wavs: list[tuple[Path, Path, float]] = []
    for src in audio_files:
        wav_path = wav_dir / f"{src.stem}.wav"
        dur = prepare_wav(src, wav_path)
        prepared_wavs.append((src, wav_path, dur))
        print(f"[prepare] {src.name} -> {wav_path.name} ({dur:.1f}s)", flush=True)

    results: list[dict] = []
    for src, wav_path, _ in prepared_wavs:
        print(f"[run] Processing user file: {src.name} ...", flush=True)
        metrics = run_pipeline_for_wav(src.stem, wav_path, work_dir, args.model, transcript_dir)
        results.append(metrics)
        print(f"[done] {metrics}", flush=True)

    if not args.skip_60m:
        long_wav = wav_dir / "_phase0_60min_stress.wav"
        print("[prepare] Building 60-minute stress WAV from prepared files...", flush=True)
        long_dur = build_long_wav([w for _, w, _ in prepared_wavs], long_wav, 3600.0)
        print(f"[run] Running 60-minute GPU stress proof ({long_dur:.1f}s)...", flush=True)
        stress_metrics = run_pipeline_for_wav("_phase0_60min_stress", long_wav, work_dir, args.model, None)
        results.append(stress_metrics)
        print(f"[done-60m] {stress_metrics}", flush=True)

    summary_path = data_dir / "phase0_report.json"
    summary_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(f"\nPhase 0 complete. Report: {summary_path}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
