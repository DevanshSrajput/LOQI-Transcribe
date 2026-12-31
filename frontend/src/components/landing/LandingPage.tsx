import { useEffect, useRef, useState, type CSSProperties } from "react";
import { fetchHealth, type ActiveEngineMode } from "../../api";
import type { HealthResponse } from "../../types";
import { ThemeToggle } from "../ThemeToggle";
import { UploadIcon } from "../Icons";
import {
  DecryptedText,
  DotField,
  GlassSpotlightCard,
  Magnet,
  VariableProximity,
} from "./ReactBits";

interface LandingPageProps {
  onOpenWorkspace: () => void;
  onOpenUpload: () => void;
}

interface PipelineStage {
  id: string;
  label: string;
  title: string;
  say: string;
  desc: string;
  pill: string;
  mood: string;
  edge: string;
  turn: number;
  corePath: string;
  railIconPath: string;
}

const STAGES: PipelineStage[] = [
  {
    id: "ingest",
    label: "01 · Ingest",
    title: "Normalize",
    say: "Any local audio or video, decoded cleanly.",
    desc: "Drop AAC, MP3, WAV, M4A, MP4 or MKV files straight from disk. Local ffmpeg converts to 16 kHz mono WAV without touching the network.",
    pill: "Zero cloud upload",
    mood: "#38d6a4",
    edge: "#b6f5dd",
    turn: 0,
    corePath:
      "M300 72 C425 72 528 175 528 300 C528 425 425 528 300 528 C175 528 72 425 72 300 C72 175 175 72 300 72 Z",
    railIconPath: "M16 4 A12 12 0 1 1 15.9 4 Z",
  },
  {
    id: "asr",
    label: "02 · Transcribe",
    title: "Faster-Whisper",
    say: "Hindi, English & Hinglish on your CUDA GPU.",
    desc: "Batched Whisper large-v3 inference runs with int8_float16 quantization inside 6 GB VRAM, outputting word-level timestamps.",
    pill: "3.5x GPU speedup",
    mood: "#27c4ff",
    edge: "#bdf0ff",
    turn: 45,
    corePath:
      "M300 66 C402 66 508 110 522 224 C536 338 492 508 352 528 C212 548 82 442 74 306 C66 170 198 66 300 66 Z",
    railIconPath: "M6 6 H26 V26 H6 Z",
  },
  {
    id: "diarize",
    label: "03 · Diarize",
    title: "Identify Speakers",
    say: "Rename Speaker 1 & 2 once, update everywhere.",
    desc: "pyannote speaker diarization aligns turns at sub-second granularity. Rename speakers to SalesPerson & Customer before or after transcription.",
    pill: "Custom speaker labels",
    mood: "#4f6bff",
    edge: "#c7d2ff",
    turn: 90,
    corePath:
      "M300 62 C368 62 418 118 468 156 C518 194 548 258 532 328 C516 398 460 448 398 492 C336 536 250 538 192 490 C134 442 66 382 68 302 C70 222 130 162 178 122 C226 82 246 62 300 62 Z",
    railIconPath: "M16 3 L20 12 L29 12 L22 18 L24 28 L16 22 L8 28 L10 18 L3 12 L12 12 Z",
  },
  {
    id: "export",
    label: "04 · Export",
    title: "Dual-Script Export",
    say: "Switch Devanagari or Roman Hinglish in one click.",
    desc: "Scrub synchronized waveforms, fix any line inline with instant SQLite persistence, and export clean SRT, TXT, JSON, or Markdown.",
    pill: "SRT · TXT · JSON · MD",
    mood: "#8b5cff",
    edge: "#dfd2ff",
    turn: 135,
    corePath:
      "M300 58 C348 92 416 74 468 116 C520 158 504 228 536 286 C568 344 510 404 476 456 C442 508 368 510 302 536 C236 562 182 502 128 468 C74 434 90 362 64 298 C38 234 96 184 128 126 C160 68 252 24 300 58 Z",
    railIconPath: "M16 3 L29 16 L16 29 L3 16 Z",
  },
];

const WAVE_BARS = [
  24, 38, 52, 34, 68, 82, 46, 28, 60, 88, 74, 42, 30, 56, 78, 92, 64, 40, 26,
  48, 72, 95, 84, 58, 36, 62, 86, 66, 44, 28, 54, 76, 90, 70, 48, 32, 60, 84,
  92, 64, 42, 26, 52, 74, 58, 38, 66, 80, 50, 34, 44, 26,
];

const SLIP_RANGE = { start: 19, end: 27 };

export function LandingPage({ onOpenWorkspace, onOpenUpload }: LandingPageProps) {
  const [activeStage, setActiveStage] = useState(0);
  const [stageProgress, setStageProgress] = useState(0);
  const [playedBar, setPlayedBar] = useState(25);
  const [presetMode, setPresetMode] = useState<"sales" | "support">("sales");
  const [health, setHealth] = useState<(HealthResponse & { mode?: ActiveEngineMode }) | null>(null);
  const [pointerShift, setPointerShift] = useState({ x: 0, y: 0 });
  const lmRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((h) => {
        if (active) setHealth(h);
      })
      .catch(() => {
        // Landing page still renders cleanly even without API running
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const el = lmRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const passed = Math.max(0, Math.min(scrollable, -rect.top));
      const ratio = passed / scrollable;
      setStageProgress(ratio);
      const idx = Math.min(STAGES.length - 1, Math.floor(ratio * STAGES.length));
      setActiveStage(idx);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const currentStage = STAGES[activeStage] ?? STAGES[0];
  const playPercent = ((playedBar + 0.5) / WAVE_BARS.length) * 100;
  const scrubbedSeconds = Math.round((playedBar / (WAVE_BARS.length - 1)) * 102);
  const scrubbedStamp = `${String(Math.floor(scrubbedSeconds / 60)).padStart(2, "0")}:${String(
    scrubbedSeconds % 60,
  ).padStart(2, "0")}`;

  const jumpToStage = (idx: number) => {
    setActiveStage(idx);
    const el = lmRef.current;
    if (!el) return;
    const top = window.scrollY + el.getBoundingClientRect().top;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const target = top + ((idx + 0.08) / STAGES.length) * scrollable;
    window.scrollTo({ top: target, behavior: "smooth" });
  };

  const handleHeroMove = (e: React.MouseEvent<HTMLElement>) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    setPointerShift({ x: nx * 16, y: ny * 12 });
  };

  const workerReady =
    health?.status === "ok" &&
    health.worker_heartbeat_age_s !== null &&
    health.worker_heartbeat_age_s <= 15;

  return (
    <div className="lx">
      <a className="cf-btn cf-btn-secondary skip-link" href="#main">
        Skip to content
      </a>

      <header className="lx-top">
        <nav aria-label="Main">
          <a
            className="lx-logo"
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            <img
              src="/logo.svg"
              alt=""
              width={34}
              height={34}
              className="block shrink-0 rounded-lg"
            />
            <span>LOQI Transcribe</span>
          </a>

          <a href="#pipeline">Pipeline</a>
          <a href="#transcript">Transcripts</a>
          <a href="#workflow">Workflow</a>
          <a href="/intro-video.html" target="_blank" rel="noopener noreferrer">Film</a>

          <ThemeToggle compact className="lx-theme" />

          <button type="button" onClick={onOpenWorkspace} className="lx-signin">
            Open Workspace
          </button>
        </nav>
      </header>

      <main id="main">
        {/* ── Hero Section ─────────────────────────────────────────────── */}
        <section id="top" className="lx-hero" onMouseMove={handleHeroMove}>
          <div className="lx-dotfield" aria-hidden="true">
            <DotField />
          </div>

          <div
            className="lx-chip lx-c1"
            aria-hidden="true"
            style={{
              transform: `translate3d(${(pointerShift.x * -0.8).toFixed(1)}px, ${(pointerShift.y * -0.8).toFixed(1)}px, 0)`,
            }}
          >
            <span>
              <em className="lx-chip-tag">SalesPerson · 00:48</em>
              “Zero-cost EMI 12 months mein mil jayegi.”
            </span>
          </div>

          <div
            className="lx-chip lx-c2"
            aria-hidden="true"
            style={{
              transform: `translate3d(${(pointerShift.x * 0.9).toFixed(1)}px, ${(pointerShift.y * -0.6).toFixed(1)}px, 0)`,
            }}
          >
            <span>
              <em className="lx-chip-tag">CUDA · RTX 3050</em>
              Batched Whisper + pyannote offline
            </span>
          </div>

          <div
            className="lx-chip lx-c3"
            aria-hidden="true"
            style={{
              transform: `translate3d(${(pointerShift.x * 0.6).toFixed(1)}px, ${(pointerShift.y * 0.9).toFixed(1)}px, 0)`,
            }}
          >
            <span>
              <em className="lx-chip-tag">Customer · 00:54</em>
              “Breakdown aur GST invoice mail kar dijiye.”
            </span>
          </div>

          <div
            className="lx-chip lx-c4"
            aria-hidden="true"
            style={{
              transform: `translate3d(${(pointerShift.x * -0.7).toFixed(1)}px, ${(pointerShift.y * 0.7).toFixed(1)}px, 0)`,
            }}
          >
            <span>
              <em className="lx-chip-tag">Dual Script</em>
              Devanagari + Roman · SRT / TXT / JSON
            </span>
          </div>

          <div className="lx-hero-copy">
            <h1 className="lx-hero-lead">
              <VariableProximity label="Hear every word," />
              <span className="cf-sr-only"> transcribe every speaker offline.</span>
            </h1>

            <div className="lx-techtext">
              <span className="lx-display-word">on your GPU.</span>
            </div>

            <p>
              <DecryptedText
                text="Local Hindi, English & Hinglish speech-to-text with speaker diarization, dual-script toggling and instant speaker renaming — zero cloud runtime cost."
                durationMs={750}
              />
            </p>

            <div className="ld-cta">
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="cf-btn cf-btn-primary"
              >
                <span>Open Workspace</span>
                <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </button>

              <button
                type="button"
                onClick={onOpenUpload}
                className="cf-btn cf-btn-secondary"
              >
                <UploadIcon />
                <span>Upload Audio</span>
              </button>

              <a
                href="/intro-video.html"
                target="_blank"
                rel="noopener noreferrer"
                className="cf-btn cf-btn-secondary"
              >
                <span>Watch Film (1:08)</span>
              </a>
            </div>
          </div>
        </section>

        {/* ── Scroll-Morphing 4-Stage Pipeline ───────────────────────────── */}
        <section
          id="pipeline"
          ref={lmRef}
          className="lm is-live"
          data-active={activeStage}
          aria-label="Four-stage offline transcription pipeline"
          style={
            {
              "--mood": currentStage.mood,
              "--edge": currentStage.edge,
              "--turn": `${currentStage.turn}deg`,
            } as CSSProperties
          }
        >
          <div className="lm-stage">
            <div className="lm-art" aria-hidden="true">
              <svg viewBox="0 0 600 600">
                <defs>
                  <radialGradient id="lm-fill" cx="35%" cy="30%" r="72%">
                    <stop offset="0%" className="lm-stop-edge" />
                    <stop offset="75%" className="lm-stop-mood" />
                  </radialGradient>
                </defs>
                <circle cx="300" cy="300" r="272" className="lm-ring" opacity="0.24" />
                <circle cx="300" cy="300" r="218" className="lm-ring" strokeDasharray="6 10" opacity="0.32" />
                <g className="lm-spin">
                  <path d={currentStage.corePath} className="lm-core" />
                  <circle cx="300" cy="28" r="9" className="lm-satellite" />
                  <circle cx="566" cy="300" r="14" className="lm-satellite is-line" />
                  <circle cx="88" cy="492" r="7" className="lm-satellite" />
                </g>
              </svg>
              <div className="lm-say">
                {STAGES.map((stage) => (
                  <p key={stage.id}>{stage.say}</p>
                ))}
              </div>
            </div>

            <ol className="lm-copy">
              {STAGES.map((stage) => (
                <li key={stage.id}>
                  <h2>{stage.title}</h2>
                  <p data-text="">{stage.desc}</p>
                  <span className="lm-pass">{stage.pill}</span>
                </li>
              ))}
            </ol>

            <div className="lm-rail" role="tablist" aria-label="Pipeline stages">
              {STAGES.map((stage, idx) => {
                const start = idx / STAGES.length;
                const end = (idx + 1) / STAGES.length;
                const segFill = Math.max(
                  0,
                  Math.min(1, (stageProgress - start) / (end - start)),
                );
                const isActive = idx === activeStage;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-current={isActive ? "step" : undefined}
                    onClick={() => jumpToStage(idx)}
                  >
                    <svg viewBox="0 0 32 32" aria-hidden="true">
                      <path d={stage.railIconPath} />
                    </svg>
                    <span>{stage.label}</span>
                    <i aria-hidden="true">
                      <b style={{ transform: `scaleX(${isActive ? Math.max(0.18, segFill) : idx < activeStage ? 1 : 0})` }} />
                    </i>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* ── Interactive Waveform Scrub + Transcript & Metrics Showcase ─ */}
        <section id="transcript" className="lx-section rr">
          <div className="rr-stage">
            <span className="rr-ghost tabular-nums" aria-hidden="true">
              {scrubbedStamp}
            </span>

            <h2>See every speaker turn synced to the wave.</h2>

            <div className="rr-track">
              <div
                className="rr-wave"
                role="slider"
                tabIndex={0}
                aria-label="Scrub sample call waveform"
                aria-valuemin={0}
                aria-valuemax={WAVE_BARS.length - 1}
                aria-valuenow={playedBar}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight") setPlayedBar((b) => Math.min(WAVE_BARS.length - 1, b + 2));
                  if (e.key === "ArrowLeft") setPlayedBar((b) => Math.max(0, b - 2));
                }}
              >
                {WAVE_BARS.map((h, i) => {
                  const isPlayed = i <= playedBar;
                  const isSlip = i >= SLIP_RANGE.start && i <= SLIP_RANGE.end;
                  return (
                    <i
                      key={i}
                      style={{ height: `${h}%` }}
                      className={`${isPlayed ? "is-played" : ""} ${isSlip ? "is-slip" : ""}`.trim()}
                      onMouseEnter={() => setPlayedBar(i)}
                      onClick={() => setPlayedBar(i)}
                    >
                      <b />
                    </i>
                  );
                })}
                <span className="rr-head" style={{ left: `${playPercent.toFixed(1)}%` }} />
                <div className="rr-flag" style={{ left: `${(((SLIP_RANGE.start + SLIP_RANGE.end) * 0.5) / WAVE_BARS.length) * 100}%` }}>
                  <span>
                    <u />
                    Speaker switch · {scrubbedStamp}
                  </span>
                </div>
              </div>
            </div>

            <div className="lx-report-grid">
              <ul className="lx-transcript">
                <li>
                  <span>Customer · 00:41</span>
                  Total on-road kitna padega agar hum 12 months EMI lete hain?
                </li>
                <li className="is-you">
                  <span>SalesPerson · 00:48</span>
                  Sir aapko <mark>12 months zero-cost EMI plan</mark> mil jayega — zero processing fee ke saath.
                </li>
                <li className="is-coach">
                  Word-level timestamps lock audio seek to exact Hinglish phrases. Renaming{" "}
                  <strong>Speaker 1</strong> to <strong>SalesPerson</strong> updates both transcripts and exports together.
                </li>
              </ul>

              <div className="rr-glass">
                <span className="rr-blob is-blue" aria-hidden="true" />
                <span className="rr-blob is-coral" aria-hidden="true" />
                <GlassSpotlightCard className="rr-card">
                  <div className="lx-overall">
                    <b>3.5x</b>
                    <span>Batched GPU throughput on RTX 3050 6 GB</span>
                  </div>
                  <div className="lx-scorecard">
                    <ul>
                      <li>
                        <span>ASR Engine</span>
                        <i><em className="is-pass" style={{ width: "92%" }} /></i>
                        <strong>large-v3</strong>
                      </li>
                      <li>
                        <span>Diarization</span>
                        <i><em className="is-pass" style={{ width: "88%" }} /></i>
                        <strong>pyannote</strong>
                      </li>
                      <li>
                        <span>Dual Script</span>
                        <i><em className="is-pass" style={{ width: "100%" }} /></i>
                        <strong>Deva + Roman</strong>
                      </li>
                      <li>
                        <span>Cloud Cost</span>
                        <i><em style={{ width: "0%" }} /></i>
                        <strong>$0</strong>
                      </li>
                    </ul>
                    <p className="lx-note">
                      Measured on local 15.9 min audio (`batch_size=4`, `int8_float16`) with zero out-of-memory faults.
                    </p>
                  </div>
                </GlassSpotlightCard>
              </div>
            </div>
          </div>
        </section>

        {/* ── Sticky Stacked Capability Cards ──────────────────────────── */}
        <section id="workflow" className="lx-section td">
          <h2>Built for private calls and clean exports.</h2>

          <ol>
            <li className="td-card is-ink">
              <article>
                <div>
                  <h3>Rename speakers once</h3>
                  <p>
                    Swap generic labels like Speaker 1 and Speaker 2 for real roles — SalesPerson, Customer, Interviewer — right inside the workspace or CLI.
                  </p>
                </div>
                <div className="td-demo">
                  <div className="td-panel">
                    <b>{presetMode === "sales" ? "SalesPerson & Customer" : "Support & Caller"}</b>
                    <span>Instant label mapping across SRT, TXT &amp; JSON</span>
                    <div className="td-levels" aria-hidden="true">
                      <i className="is-0" />
                      <i className="is-1" />
                      <i className="is-2" />
                      <i className="is-3" />
                    </div>
                    <button
                      type="button"
                      onClick={() => setPresetMode((m) => (m === "sales" ? "support" : "sales"))}
                      className="td-publish w-full cursor-pointer border-0 bg-transparent p-0 text-left text-inherit"
                    >
                      <span>Apply speaker preset</span>
                      <em aria-hidden="true">
                        <u style={{ transform: presetMode === "sales" ? "translateX(28px)" : "translateX(0px)" }} />
                      </em>
                    </button>
                  </div>
                </div>
              </article>
            </li>

            <li className="td-card is-blue">
              <article>
                <div>
                  <h3>Sized for 6 GB GPUs</h3>
                  <p>
                    Sequential ASR + diarization releases CUDA memory between stages so hour-long recordings run cleanly on single-laptop GPUs.
                  </p>
                </div>
                <div className="td-demo">
                  <div className="td-panel td-review">
                    <div className="td-rows" aria-hidden="true">
                      <i style={{ width: "92%" }} />
                      <i style={{ width: "74%" }} />
                      <i style={{ width: "86%" }} />
                      <i style={{ width: "62%" }} />
                    </div>
                    <div className="td-score">
                      <svg viewBox="0 0 120 120" aria-hidden="true">
                        <circle cx="60" cy="60" r="48" />
                        <circle
                          cx="60"
                          cy="60"
                          r="48"
                          strokeDasharray="301.6"
                          strokeDashoffset="42"
                        />
                      </svg>
                      <b>6GB</b>
                    </div>
                  </div>
                </div>
              </article>
            </li>

            <li className="td-card is-coral">
              <article>
                <div>
                  <h3>Private down to localhost</h3>
                  <p>
                    Audio, WAL SQLite state, fonts and cached models live on your PC at 127.0.0.1 — with one-click Windows System Tray `.exe` launch.
                  </p>
                </div>
                <div className="td-demo">
                  <div className="td-flag">
                    <strong>127.0.0.1</strong>
                    <p>“Zero bytes of customer audio ever leave your machine.”</p>
                    <ul>
                      <li>Offline Fonts</li>
                      <li>WAL SQLite</li>
                      <li>SRT · TXT · JSON · MD</li>
                    </ul>
                  </div>
                </div>
              </article>
            </li>
          </ol>
        </section>

        {/* ── Magnetic Final CTA ───────────────────────────────────────── */}
        <section className="cf2">
          <div className="cf2-waves" aria-hidden="true">
            <svg viewBox="0 0 1000 1000">
              <path d="M500 380 A120 120 0 1 1 499.9 380 Z" />
              <path d="M500 290 A210 210 0 1 1 499.9 290 Z" />
              <path d="M500 190 A310 310 0 1 1 499.9 190 Z" />
              <path d="M500 85 A415 415 0 1 1 499.9 85 Z" />
            </svg>
          </div>

          <h2>Your recordings stay yours.</h2>

          <div className="cf2-call">
            <img
              src="/logo.svg"
              alt=""
              width={56}
              height={56}
              className="h-14 w-14 shrink-0 rounded-full"
            />
            <p>
              <b>LOQI Transcribe Workspace</b>
              <span>
                {health
                  ? health.mode === "browser"
                    ? "On-Device Browser WASM (TinyASR) · Zero server upload"
                    : workerReady
                      ? health.gpu.available
                        ? `GPU Ready (${health.gpu.device_name || "CUDA"}) · Local Offline`
                        : "CPU Ready · Local Offline"
                      : health.status === "setup_required"
                        ? "Workspace open · Check local setup"
                        : "Workspace open · Start worker via start.ps1 or .exe"
                  : "Local GPU & Browser WASM Workspace"}
              </span>
            </p>
            <Magnet className="cf2-magnet">
              <button type="button" onClick={onOpenWorkspace} className="cf2-pick">
                <span>Open App</span>
                <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </button>
            </Magnet>
          </div>

          <p className="cf2-note">
            Drop an audio clip to inspect speaker-labeled transcripts &amp; export in seconds.
          </p>
        </section>
      </main>

      <footer className="lx-foot">
        <span>© 2026 LOQI Transcribe</span>
        <span>Local Hindi, English &amp; Hinglish transcription · Built with Whisper &amp; pyannote</span>
      </footer>
    </div>
  );
}
