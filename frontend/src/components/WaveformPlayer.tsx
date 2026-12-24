import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import WaveSurfer from "wavesurfer.js";
import { formatDuration } from "../utils/format";
import { PauseIcon, PlayIcon } from "./Icons";

export interface WaveformPlayerHandle {
  playFromMs: (ms: number) => void;
  togglePlay: () => void;
  seekRelativeSec: (deltaSec: number) => void;
}

interface WaveformPlayerProps {
  audioUrl: string;
  durationMs: number | null;
  onTimeUpdate: (ms: number) => void;
  onPlayingChange: (playing: boolean) => void;
}

export const WaveformPlayer = forwardRef<WaveformPlayerHandle, WaveformPlayerProps>(
  function WaveformPlayer({ audioUrl, durationMs, onTimeUpdate, onPlayingChange }, ref) {
    const containerRef = useRef<HTMLDivElement>(null);
    const wsRef = useRef<WaveSurfer | null>(null);
    const [playing, setPlaying] = useState(false);
    const [currentMs, setCurrentMs] = useState(0);
    const [totalMs, setTotalMs] = useState(durationMs ?? 0);
    const [rate, setRate] = useState(1);
    const [ready, setReady] = useState(false);

    useEffect(() => {
      if (!containerRef.current) return;
      const ws = WaveSurfer.create({
        container: containerRef.current,
        url: audioUrl,
        height: 44,
        waveColor: "#94a3b8",
        progressColor: "#2563eb",
        cursorColor: "#1d4ed8",
        barWidth: 2,
        barGap: 1,
        barRadius: 2,
        normalize: true,
      });
      wsRef.current = ws;

      ws.on("ready", (durSec) => {
        setReady(true);
        setTotalMs(Math.round(durSec * 1000));
      });
      ws.on("play", () => {
        setPlaying(true);
        onPlayingChange(true);
      });
      ws.on("pause", () => {
        setPlaying(false);
        onPlayingChange(false);
      });
      ws.on("finish", () => {
        setPlaying(false);
        onPlayingChange(false);
      });
      ws.on("timeupdate", (sec) => {
        const ms = Math.round(sec * 1000);
        setCurrentMs(ms);
        onTimeUpdate(ms);
      });

      return () => {
        ws.destroy();
        wsRef.current = null;
      };
    }, [audioUrl, onPlayingChange, onTimeUpdate]);

    useEffect(() => {
      if (wsRef.current) {
        wsRef.current.setPlaybackRate(rate, true);
      }
    }, [rate]);

    useImperativeHandle(ref, () => ({
      playFromMs(ms: number) {
        const ws = wsRef.current;
        if (!ws) return;
        ws.setTime(Math.max(0, ms / 1000));
        void ws.play();
      },
      togglePlay() {
        const ws = wsRef.current;
        if (!ws) return;
        void ws.playPause();
      },
      seekRelativeSec(deltaSec: number) {
        const ws = wsRef.current;
        if (!ws) return;
        const next = Math.max(0, Math.min(ws.getDuration() || 0, ws.getCurrentTime() + deltaSec));
        ws.setTime(next);
        setCurrentMs(Math.round(next * 1000));
        onTimeUpdate(Math.round(next * 1000));
      },
    }));

    return (
      <footer
        aria-label="Audio playback controls"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95"
      >
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5 sm:px-6">
          <button
            type="button"
            disabled={!ready}
            onClick={() => wsRef.current && void wsRef.current.playPause()}
            aria-label={playing ? "Pause audio (Space)" : "Play audio (Space)"}
            className="inline-flex min-h-[38px] min-w-[80px] items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {playing ? <PauseIcon className="h-3.5 w-3.5" /> : <PlayIcon className="h-3.5 w-3.5" />}
            <span>{playing ? "Pause" : "Play"}</span>
          </button>

          <span className="min-w-[96px] text-xs font-medium tabular-nums text-slate-700 dark:text-slate-300">
            {formatDuration(currentMs)} / {formatDuration(totalMs)}
          </span>

          <div ref={containerRef} className="min-w-0 flex-1" />

          <label htmlFor="playback-rate" className="sr-only">
            Playback speed
          </label>
          <select
            id="playback-rate"
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
            className="min-h-[34px] rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
          >
            <option value={0.75}>0.75x</option>
            <option value={1}>1x</option>
            <option value={1.25}>1.25x</option>
            <option value={1.5}>1.5x</option>
            <option value={2}>2x</option>
          </select>
        </div>
      </footer>
    );
  },
);
