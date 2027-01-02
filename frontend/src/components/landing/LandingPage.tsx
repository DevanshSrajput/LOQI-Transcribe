import { useEffect, useRef, useState, type CSSProperties } from "react";
import gsap from "gsap";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { fetchHealth, type ActiveEngineMode } from "../../api";
import type { HealthResponse } from "../../types";
import { ThemeToggle } from "../ThemeToggle";
import { CheckIcon, CopyIcon, DownloadIcon, GitHubIcon, StarIcon, UploadIcon } from "../Icons";
import {
  GITHUB_CLONE_CMD,
  GITHUB_REPO_URL,
  GITHUB_ZIP_URL,
  formatStarCount,
  useGitHubStars,
} from "../../utils/github";
import {
  DecryptedText,
  DotField,
  GlassSpotlightCard,
  Magnet,
  VariableProximity,
} from "./ReactBits";

gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);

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
    title: "Decode",
    say: "Browser Web Audio or local ffmpeg, zero cloud.",
    desc: "Drop AAC, MP3, WAV, M4A, MP4 or MKV files. Audio decodes to 16 kHz mono directly inside your browser or via local ffmpeg on desktop.",
    pill: "Zero bytes uploaded",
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
    title: "Dual-Engine ASR",
    say: "TinyASR WASM in tab, or Whisper large-v3 on GPU.",
    desc: "Run lightweight 880 KB TinyASR WebAssembly right on your CPU without a GPU, or auto-connect to local CUDA batched Whisper large-v3.",
    pill: "Browser WASM + CUDA GPU",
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
    desc: "pyannote neural diarization splits speaker turns locally on GPU; rename or merge speakers inline across IndexedDB and SQLite transcripts.",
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
    desc: "Scrub synchronized waveforms, refine segments offline in IndexedDB or SQLite, and download clean SRT, TXT, JSON, or Markdown.",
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
  const [activeNav, setActiveNav] = useState<string>("");
  const [isScrolled, setIsScrolled] = useState(false);
  const [playedBar, setPlayedBar] = useState(25);
  const [presetMode, setPresetMode] = useState<"sales" | "support">("sales");
  const [scriptMode, setScriptMode] = useState<"mixed" | "roman">("mixed");
  const [copiedClone, setCopiedClone] = useState(false);
  const [health, setHealth] = useState<(HealthResponse & { mode?: ActiveEngineMode }) | null>(null);
  const stars = useGitHubStars();
  const starLabel = formatStarCount(stars);

  function handleCopyClone() {
    navigator.clipboard?.writeText(GITHUB_CLONE_CMD).then(() => {
      setCopiedClone(true);
      window.setTimeout(() => setCopiedClone(false), 1800);
    }).catch(() => {});
  }

  const rootRef = useRef<HTMLDivElement>(null);
  const lmRef = useRef<HTMLElement>(null);
  const chipRefs = useRef<(HTMLDivElement | null)[]>([]);
  const chipMovers = useRef<{
    x: ReturnType<typeof gsap.quickTo>;
    y: ReturnType<typeof gsap.quickTo>;
    scaleX: number;
    scaleY: number;
  }[]>([]);

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((h) => {
        if (active) setHealth(h);
      })
      .catch(() => {
        // Landing page renders cleanly even without local backend running
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const mm = gsap.matchMedia();

    const bindSectionNav = (sectionId: string, navKey: string) => {
      const target = root.querySelector<HTMLElement>(`#${sectionId}`);
      if (!target) return;
      ScrollTrigger.create({
        trigger: target,
        start: "top 45%",
        end: "bottom 45%",
        onEnter: () => setActiveNav(navKey),
        onEnterBack: () => setActiveNav(navKey),
        onLeaveBack: () => {
          if (navKey === "pipeline") setActiveNav("");
        },
      });
    };

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      // Sticky nav backdrop + scroll hairline progress
      ScrollTrigger.create({
        trigger: root,
        start: "top+=64 top",
        onEnter: () => setIsScrolled(true),
        onLeaveBack: () => setIsScrolled(false),
      });

      gsap.fromTo(
        ".lx-scroll-progress",
        { scaleX: 0 },
        {
          scaleX: 1,
          ease: "none",
          scrollTrigger: {
            trigger: root,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.2,
          },
        },
      );

      // Hero choreographed entrance
      const heroTl = gsap.timeline({ defaults: { ease: "power3.out" } });
      heroTl
        .from(
          [".lx-hero-lead", ".lx-techtext", ".lx-hero-copy > p", ".ld-cta", ".lx-engine-pill"],
          {
            opacity: 0,
            y: 18,
            duration: 0.56,
            stagger: 0.08,
            clearProps: "transform,opacity",
          },
        )
        .from(
          ".lx-chip",
          {
            opacity: 0,
            y: 14,
            scale: 0.94,
            duration: 0.52,
            stagger: 0.07,
            ease: "back.out(1.4)",
            clearProps: "transform,opacity",
          },
          "-=0.4",
        );

      // High-frequency cursor parallax via GSAP quickTo (zero React re-renders)
      const multipliers = [
        { sx: -0.8, sy: -0.8 },
        { sx: 0.9, sy: -0.6 },
        { sx: 0.6, sy: 0.9 },
        { sx: -0.7, sy: 0.7 },
      ];
      chipMovers.current = chipRefs.current
        .map((el, i) => {
          if (!el) return null;
          return {
            x: gsap.quickTo(el, "x", { duration: 0.45, ease: "power3.out" }),
            y: gsap.quickTo(el, "y", { duration: 0.45, ease: "power3.out" }),
            scaleX: multipliers[i]?.sx ?? 0.6,
            scaleY: multipliers[i]?.sy ?? 0.6,
          };
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);

      // 4-stage pipeline scroll scrubbing
      if (lmRef.current) {
        ScrollTrigger.create({
          trigger: lmRef.current,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.12,
          onUpdate: (self) => {
            setStageProgress(self.progress);
            const idx = Math.min(STAGES.length - 1, Math.floor(self.progress * STAGES.length));
            setActiveStage(idx);
          },
        });

        gsap.fromTo(
          ".lm-art svg",
          { scale: 0.94 },
          {
            scale: 1.04,
            ease: "none",
            scrollTrigger: {
              trigger: lmRef.current,
              start: "top bottom",
              end: "bottom top",
              scrub: 0.4,
            },
          },
        );
      }

      // Section active nav indicators
      bindSectionNav("pipeline", "pipeline");
      bindSectionNav("transcript", "transcript");
      bindSectionNav("workflow", "workflow");
      bindSectionNav("open-source", "open-source");

      // Interactive Waveform & Scorecard reveals
      gsap.from("#transcript h2", {
        opacity: 0,
        y: 18,
        duration: 0.5,
        ease: "power2.out",
        clearProps: "transform,opacity",
        scrollTrigger: { trigger: "#transcript", start: "top 85%", once: true },
      });

      gsap.from(".rr-wave i", {
        scaleY: 0.25,
        opacity: 0,
        transformOrigin: "center bottom",
        duration: 0.42,
        stagger: 0.011,
        ease: "power2.out",
        clearProps: "transform,opacity",
        scrollTrigger: { trigger: ".rr-track", start: "top 88%", once: true },
      });

      gsap.from(".lx-transcript li", {
        opacity: 0,
        y: 16,
        duration: 0.48,
        stagger: 0.1,
        ease: "power2.out",
        clearProps: "transform,opacity",
        scrollTrigger: { trigger: ".lx-report-grid", start: "top 84%", once: true },
      });

      gsap.from(".rr-card", {
        opacity: 0,
        y: 20,
        duration: 0.56,
        ease: "power3.out",
        clearProps: "transform,opacity",
        scrollTrigger: { trigger: ".rr-glass", start: "top 84%", once: true },
      });

      gsap.from(".lx-scorecard em", {
        scaleX: 0,
        transformOrigin: "left center",
        duration: 0.65,
        stagger: 0.08,
        ease: "power3.out",
        clearProps: "transform",
        scrollTrigger: { trigger: ".lx-scorecard", start: "top 88%", once: true },
      });

      // Sticky capability cards depth & entrance
      gsap.from("#workflow h2", {
        opacity: 0,
        y: 18,
        duration: 0.5,
        ease: "power2.out",
        clearProps: "transform,opacity",
        scrollTrigger: { trigger: "#workflow", start: "top 85%", once: true },
      });

      const cards = gsap.utils.toArray<HTMLElement>(".td-card article");
      cards.forEach((card, idx) => {
        gsap.from(card, {
          opacity: 0,
          y: 26,
          duration: 0.56,
          ease: "power2.out",
          clearProps: "transform,opacity",
          scrollTrigger: { trigger: card, start: "top 88%", once: true },
        });

        if (idx < cards.length - 1) {
          gsap.to(card, {
            scale: 0.96,
            opacity: 0.88,
            ease: "none",
            scrollTrigger: {
              trigger: cards[idx + 1],
              start: "top 75%",
              end: "top 20%",
              scrub: true,
            },
          });
        }
      });

      gsap.from(".td-score circle + circle", {
        strokeDashoffset: 301.6,
        duration: 0.9,
        ease: "power3.out",
        clearProps: "strokeDashoffset",
        scrollTrigger: { trigger: ".td-score", start: "top 88%", once: true },
      });

      // Open Source / Local GPU section reveal
      gsap.from([".gh-band-head", ".gh-card"], {
        opacity: 0,
        y: 22,
        duration: 0.54,
        stagger: 0.1,
        ease: "power2.out",
        clearProps: "transform,opacity",
        scrollTrigger: { trigger: "#open-source", start: "top 84%", once: true },
      });

      // Final CTA concentric waves & card reveal
      gsap.to(".cf2-waves svg", {
        rotation: 28,
        scale: 1.06,
        ease: "none",
        scrollTrigger: {
          trigger: ".cf2",
          start: "top bottom",
          end: "bottom top",
          scrub: 0.6,
        },
      });

      gsap.from([".cf2 h2", ".cf2-call", ".cf2-note"], {
        opacity: 0,
        y: 20,
        duration: 0.52,
        stagger: 0.1,
        ease: "power2.out",
        clearProps: "transform,opacity",
        scrollTrigger: { trigger: ".cf2", start: "top 80%", once: true },
      });
    }, root);

    mm.add("(prefers-reduced-motion: reduce)", () => {
      ScrollTrigger.create({
        trigger: root,
        start: "top+=64 top",
        onEnter: () => setIsScrolled(true),
        onLeaveBack: () => setIsScrolled(false),
      });

      bindSectionNav("pipeline", "pipeline");
      bindSectionNav("transcript", "transcript");
      bindSectionNav("workflow", "workflow");
      bindSectionNav("open-source", "open-source");
    });

    const refreshId = window.setTimeout(() => ScrollTrigger.refresh(), 120);

    return () => {
      window.clearTimeout(refreshId);
      chipMovers.current = [];
      mm.revert();
    };
  }, []);

  const scrollToSection = (target: string | number, offsetY = 76) => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      if (typeof target === "number") {
        window.scrollTo({ top: target });
      } else {
        document.querySelector(target)?.scrollIntoView();
      }
      return;
    }

    gsap.to(window, {
      duration: 0.82,
      scrollTo: typeof target === "number" ? { y: target, autoKill: true } : { y: target, offsetY, autoKill: true },
      ease: "power3.inOut",
    });
  };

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
    scrollToSection(target);
  };

  const handleHeroMove = (e: React.MouseEvent<HTMLElement>) => {
    if (chipMovers.current.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    for (const mover of chipMovers.current) {
      mover.x(nx * 18 * mover.scaleX);
      mover.y(ny * 14 * mover.scaleY);
    }
  };

  const workerReady =
    health?.status === "ok" &&
    health.worker_heartbeat_age_s !== null &&
    health.worker_heartbeat_age_s <= 15;

  const engineLabel = health
    ? health.mode === "browser"
      ? "Browser WASM Ready · TinyASR runs locally in tab"
      : workerReady
        ? health.gpu.available
          ? `CUDA GPU Ready (${health.gpu.device_name || "GPU"}) · Browser WASM also available`
          : "Local CPU Backend Ready · Browser WASM also available"
        : "Browser WASM Ready · Start local worker anytime for GPU"
    : "Hybrid TinyASR Browser WASM + Local GPU Ready";

  return (
    <div ref={rootRef} className="lx">
      <a className="cf-btn cf-btn-secondary skip-link" href="#main">
        Skip to content
      </a>

      <header className={`lx-top ${isScrolled ? "is-scrolled" : ""}`}>
        <nav aria-label="Main">
          <a
            className="lx-logo"
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection(0);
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

          <a
            href="#pipeline"
            className={activeNav === "pipeline" ? "is-active" : undefined}
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("#pipeline", 0);
            }}
          >
            Pipeline
          </a>
          <a
            href="#transcript"
            className={activeNav === "transcript" ? "is-active" : undefined}
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("#transcript", 76);
            }}
          >
            Transcripts
          </a>
          <a
            href="#workflow"
            className={activeNav === "workflow" ? "is-active" : undefined}
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("#workflow", 76);
            }}
          >
            Hybrid
          </a>
          <a
            href="#open-source"
            className={activeNav === "open-source" ? "is-active" : undefined}
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("#open-source", 76);
            }}
          >
            Local GPU
          </a>
          <a href="/intro-video.html" target="_blank" rel="noopener noreferrer">
            Film
          </a>

          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="lx-gh-pill"
            aria-label="Star LOQI Transcribe on GitHub"
            title="View source & star on GitHub"
          >
            <GitHubIcon className="h-4 w-4" />
            <span className="lx-gh-pill-label">Star</span>
            {starLabel && <span className="lx-gh-pill-count">{starLabel}</span>}
          </a>

          <ThemeToggle compact className="lx-theme" />

          <button type="button" onClick={onOpenWorkspace} className="lx-signin">
            Open Workspace
          </button>
        </nav>
        <div className="lx-scroll-progress" aria-hidden="true" />
      </header>

      <main id="main">
        {/* ── Hero Section ─────────────────────────────────────────────── */}
        <section id="top" className="lx-hero" onMouseMove={handleHeroMove}>
          <div className="lx-dotfield" aria-hidden="true">
            <DotField />
          </div>

          <div
            ref={(el) => {
              chipRefs.current[0] = el;
            }}
            className="lx-chip lx-c1"
            aria-hidden="true"
          >
            <span>
              <em className="lx-chip-tag">SalesPerson · 00:48</em>
              “Zero-cost EMI 12 months mein mil jayegi.”
            </span>
          </div>

          <div
            ref={(el) => {
              chipRefs.current[1] = el;
            }}
            className="lx-chip lx-c2"
            aria-hidden="true"
          >
            <span>
              <em className="lx-chip-tag">TinyASR · WASM 880 KB</em>
              7–9x real-time on browser CPU, zero upload
            </span>
          </div>

          <div
            ref={(el) => {
              chipRefs.current[2] = el;
            }}
            className="lx-chip lx-c3"
            aria-hidden="true"
          >
            <span>
              <em className="lx-chip-tag">CUDA · Whisper large-v3</em>
              3.5x GPU speedup with pyannote diarization
            </span>
          </div>

          <div
            ref={(el) => {
              chipRefs.current[3] = el;
            }}
            className="lx-chip lx-c4"
            aria-hidden="true"
          >
            <span>
              <em className="lx-chip-tag">IndexedDB + SQLite</em>
              Devanagari &amp; Roman · SRT / TXT / JSON / MD
            </span>
          </div>

          <div className="lx-hero-copy">
            <h1 className="lx-hero-lead">
              <VariableProximity label="Hear every word," />
              <span className="cf-sr-only"> transcribe every speaker offline on your device.</span>
            </h1>

            <div className="lx-techtext">
              <span className="lx-display-word">on your device.</span>
            </div>

            <p>
              <DecryptedText
                text="Hybrid Hindi, English & Hinglish transcription: instant in-browser TinyASR WebAssembly with zero upload, or local CUDA Whisper large-v3 + pyannote speaker diarization."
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

            <div className="lx-engine-pill" aria-live="polite">
              <span className="lx-engine-dot" aria-hidden="true" />
              <span>{engineLabel}</span>
            </div>
          </div>
        </section>

        {/* ── Scroll-Morphing 4-Stage Pipeline ───────────────────────────── */}
        <section
          id="pipeline"
          ref={lmRef}
          className="lm is-live"
          data-active={activeStage}
          aria-label="Four-stage hybrid transcription pipeline"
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
                <li className="lx-script-bar">
                  <div className="cf-seg" role="group" aria-label="Preview transcript script">
                    <button
                      type="button"
                      aria-pressed={scriptMode === "mixed"}
                      onClick={() => setScriptMode("mixed")}
                      className={`cf-seg-item ${scriptMode === "mixed" ? "active" : ""}`}
                    >
                      Mixed (Devanagari)
                    </button>
                    <button
                      type="button"
                      aria-pressed={scriptMode === "roman"}
                      onClick={() => setScriptMode("roman")}
                      className={`cf-seg-item ${scriptMode === "roman" ? "active" : ""}`}
                    >
                      Roman Hinglish
                    </button>
                  </div>
                </li>
                <li>
                  <span>Customer · 00:41</span>
                  {scriptMode === "mixed"
                    ? "Total on-road कितना पड़ेगा अगर हम 12 months EMI लेते हैं?"
                    : "Total on-road kitna padega agar hum 12 months EMI lete hain?"}
                </li>
                <li className="is-you">
                  <span>SalesPerson · 00:48</span>
                  {scriptMode === "mixed" ? (
                    <>
                      सर आपको <mark>12 months zero-cost EMI plan</mark> मिल जाएगा — zero processing fee के साथ।
                    </>
                  ) : (
                    <>
                      Sir aapko <mark>12 months zero-cost EMI plan</mark> mil jayega — zero processing fee ke saath.
                    </>
                  )}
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
                    <b>0B</b>
                    <span>Audio bytes ever uploaded to any cloud server</span>
                  </div>
                  <div className="lx-scorecard">
                    <ul>
                      <li>
                        <span>Browser WASM</span>
                        <i><em className="is-pass" style={{ width: "90%" }} /></i>
                        <strong>TinyASR</strong>
                      </li>
                      <li>
                        <span>Local GPU</span>
                        <i><em className="is-pass" style={{ width: "94%" }} /></i>
                        <strong>large-v3</strong>
                      </li>
                      <li>
                        <span>Offline Store</span>
                        <i><em className="is-pass" style={{ width: "100%" }} /></i>
                        <strong>IDB · SQL</strong>
                      </li>
                      <li>
                        <span>Cloud Cost</span>
                        <i><em style={{ width: "0%" }} /></i>
                        <strong>$0</strong>
                      </li>
                    </ul>
                    <p className="lx-note">
                      TinyASR runs 7–9x real-time on browser CPU via WebAssembly; local RTX GPU hits 3.5x with batched Whisper + pyannote diarization.
                    </p>
                  </div>
                </GlassSpotlightCard>
              </div>
            </div>
          </div>
        </section>

        {/* ── Sticky Stacked Capability Cards ──────────────────────────── */}
        <section id="workflow" className="lx-section td">
          <h2>Built for browser tabs and GPU workstations.</h2>

          <ol>
            <li className="td-card is-ink">
              <article>
                <div>
                  <h3>Rename speakers once</h3>
                  <p>
                    Swap generic labels like Speaker 1 and Speaker 2 for real roles — SalesPerson, Customer, Interviewer — persisted in IndexedDB or SQLite.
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
                  <h3>WASM on web, CUDA on desktop</h3>
                  <p>
                    Transcribe directly inside this browser tab with TinyASR WebAssembly &amp; Silero VAD, or switch seamlessly to local 6 GB CUDA Whisper large-v3.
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
                      <b>WASM</b>
                    </div>
                  </div>
                </div>
              </article>
            </li>

            <li className="td-card is-coral">
              <article>
                <div>
                  <h3>Private in IndexedDB &amp; localhost</h3>
                  <p>
                    Cached weights, waveforms and transcripts live strictly on your machine — inside browser IndexedDB on web or 127.0.0.1 SQLite with the Windows `.exe`.
                  </p>
                </div>
                <div className="td-demo">
                  <div className="td-flag">
                    <strong>On-Device</strong>
                    <p>“Zero bytes of audio ever leave your browser or PC.”</p>
                    <ul>
                      <li>IndexedDB</li>
                      <li>CacheStorage</li>
                      <li>SRT · TXT · JSON · MD</li>
                    </ul>
                  </div>
                </div>
              </article>
            </li>
          </ol>
        </section>

        {/* ── Open Source / Local GPU Edition ──────────────────────────── */}
        <section id="open-source" className="lx-section gh-band" aria-labelledby="open-source-heading">
          <div className="gh-band-head">
            <span className="gh-eyebrow">
              <GitHubIcon className="h-3.5 w-3.5" />
              Open Source · MIT Licensed
            </span>
            <h2 id="open-source-heading">Run the full GPU edition on your own PC.</h2>
            <p>
              Try right here in your browser — or download the code from GitHub for Whisper large-v3 + pyannote speaker diarization on your NVIDIA GPU. If LOQI helps you, please give the repo a ⭐ star!
            </p>
          </div>

          <GlassSpotlightCard className="gh-card">
            <div className="gh-card-grid">
              <div className="gh-card-copy">
                <div className="gh-compare">
                  <div>
                    <span className="gh-tier">Web Tab</span>
                    <strong>Browser WASM</strong>
                    <p>Zero install, runs on CPU, ideal for quick clips.</p>
                  </div>
                  <div className="is-pro">
                    <span className="gh-tier">Local Download</span>
                    <strong>NVIDIA GPU Edition</strong>
                    <p>3.5x–10x faster, speaker diarization, 6 GB VRAM friendly.</p>
                  </div>
                </div>

                <div className="gh-actions">
                  <a
                    href={GITHUB_ZIP_URL}
                    className="cf-btn cf-btn-primary"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <DownloadIcon className="h-4 w-4" />
                    <span>Download Code (.zip)</span>
                  </a>
                  <a
                    href={GITHUB_REPO_URL}
                    className="cf-btn cf-btn-secondary gh-star-btn"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <StarIcon className="h-4 w-4 text-[var(--accent-amber)]" filled />
                    <span>Star on GitHub</span>
                    {starLabel && <span className="gh-star-count">{starLabel}</span>}
                  </a>
                </div>

                <div className="gh-clone-row">
                  <code>{GITHUB_CLONE_CMD}</code>
                  <button
                    type="button"
                    onClick={handleCopyClone}
                    className="gh-copy-btn"
                    aria-label="Copy git clone command"
                  >
                    {copiedClone ? <CheckIcon className="h-3.5 w-3.5 text-[var(--accent-teal)]" /> : <CopyIcon className="h-3.5 w-3.5" />}
                    <span>{copiedClone ? "Copied" : "Copy"}</span>
                  </button>
                </div>
              </div>

              <ol className="gh-steps" aria-label="Beginner 3-step local GPU setup">
                <li>
                  <span className="gh-step-num">1</span>
                  <div>
                    <strong>Download &amp; unzip</strong>
                    <p>Click <em>Download Code (.zip)</em> above and extract it anywhere on Windows.</p>
                  </div>
                </li>
                <li>
                  <span className="gh-step-num">2</span>
                  <div>
                    <strong>Run the beginner README steps</strong>
                    <p>Copy-paste 3 short PowerShell commands to install Python, UI, and models once.</p>
                  </div>
                </li>
                <li>
                  <span className="gh-step-num">3</span>
                  <div>
                    <strong>Double-click LOQI-Transcribe.exe</strong>
                    <p>Starts silently in your tray and unlocks full offline GPU transcription forever.</p>
                  </div>
                </li>
              </ol>
            </div>
          </GlassSpotlightCard>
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
                    ? "On-Device Browser WASM (TinyASR + IndexedDB) · Zero upload"
                    : workerReady
                      ? health.gpu.available
                        ? `GPU Ready (${health.gpu.device_name || "CUDA"}) · Hybrid WASM`
                        : "CPU Ready · Hybrid WASM"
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
            Drop an audio clip to transcribe locally in your browser or on GPU &amp; export in seconds.
          </p>
        </section>
      </main>

      <footer className="lx-foot">
        <span>© 2026 LOQI Transcribe · MIT Open Source</span>
        <span className="flex flex-wrap items-center gap-4">
          <a href={GITHUB_ZIP_URL} target="_blank" rel="noopener noreferrer" className="hover:text-[var(--text-primary)] underline-offset-4 hover:underline">
            Download Code
          </a>
          <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] underline-offset-4 hover:underline">
            <GitHubIcon className="h-3.5 w-3.5" />
            <span>Star on GitHub{starLabel ? ` (${starLabel})` : ""}</span>
          </a>
        </span>
      </footer>
    </div>
  );
}
