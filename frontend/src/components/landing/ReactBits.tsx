import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Interactive Canvas 2D dot grid inspired by React Bits DotGrid/DotField.
 * Reacts smoothly to pointer proximity and emits a subtle wave on click.
 */
export function DotField({ className = "" }: { className?: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = prefersReducedMotion();
    let rafId = 0;
    let width = 0;
    let height = 0;
    const spacing = 30;
    const pointer = { x: -9999, y: -9999, active: false };
    let ripple: { x: number; y: number; r: number; alpha: number } | null = null;

    const getAccentRgb = (): string => {
      const style = getComputedStyle(wrap);
      const val = style.getPropertyValue("--on-ink-accent").trim();
      return val === "#8fa0ff" ? "143, 160, 255" : "47, 70, 245";
    };

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const rgb = getAccentRgb();
      const cols = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;
      const offsetX = (width - (cols - 1) * spacing) * 0.5;
      const offsetY = (height - (rows - 1) * spacing) * 0.5;

      if (ripple) {
        ripple.r += 14;
        ripple.alpha *= 0.94;
        if (ripple.alpha < 0.02) ripple = null;
      }

      for (let r = 0; r < rows; r += 1) {
        const baseY = offsetY + r * spacing;
        for (let c = 0; c < cols; c += 1) {
          const baseX = offsetX + c * spacing;
          let dx = 0;
          let dy = 0;
          let radius = 1.45;
          let alpha = 0.34;

          if (!reduced && pointer.active) {
            const vx = baseX - pointer.x;
            const vy = baseY - pointer.y;
            const dist = Math.hypot(vx, vy);
            if (dist < 140 && dist > 0.01) {
              const pull = (1 - dist / 140);
              dx += (vx / dist) * pull * 7;
              dy += (vy / dist) * pull * 7;
              radius += pull * 1.9;
              alpha += pull * 0.55;
            }
          }

          if (!reduced && ripple) {
            const d = Math.hypot(baseX - ripple.x, baseY - ripple.y);
            const band = Math.abs(d - ripple.r);
            if (band < 48) {
              const boost = (1 - band / 48) * ripple.alpha;
              radius += boost * 2.2;
              alpha += boost * 0.6;
            }
          }

          ctx.fillStyle = `rgba(${rgb}, ${Math.min(0.95, alpha).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(baseX + dx, baseY + dy, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!reduced) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const onMove = (e: PointerEvent) => {
      const rect = wrap.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    };

    const onLeave = () => {
      pointer.active = false;
    };

    const onDown = (e: PointerEvent) => {
      if (reduced) return;
      const rect = wrap.getBoundingClientRect();
      ripple = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        r: 10,
        alpha: 0.9,
      };
    };

    resize();
    draw();

    const observer = new ResizeObserver(() => {
      resize();
      if (reduced) draw();
    });
    observer.observe(wrap);

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.addEventListener("mouseleave", onLeave);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.removeEventListener("mouseleave", onLeave);
    };
  }, []);

  return (
    <div ref={wrapRef} className={`dot-field ${className}`.trim()} aria-hidden="true">
      <canvas ref={canvasRef} className="dot-field__canvas" aria-hidden="true" />
    </div>
  );
}

/**
 * React Bits style VariableProximity headline: characters subtly scale & brighten
 * near the pointer while keeping full semantic text available to screen readers.
 */
export function VariableProximity({
  label,
  className = "",
  radius = 120,
}: {
  label: string;
  className?: string;
  radius?: number;
}) {
  const containerRef = useRef<HTMLSpanElement>(null);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const container = containerRef.current;
    if (!container) return;

    let rafId = 0;
    let mx = -9999;
    let my = -9999;

    const update = () => {
      rafId = 0;
      for (const el of charRefs.current) {
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const dist = Math.hypot(mx - cx, my - cy);
        const factor = dist < radius ? 1 - dist / radius : 0;
        const scale = 1 + factor * 0.14;
        const weight = Math.round(450 + factor * 250);
        el.style.transform = factor > 0.01 ? `scale(${scale.toFixed(3)}) translateY(${(-factor * 2).toFixed(2)}px)` : "";
        el.style.fontWeight = String(weight);
        el.style.color = factor > 0.18 ? "var(--on-ink)" : "var(--on-ink-soft)";
      }
    };

    const onMove = (e: PointerEvent) => {
      mx = e.clientX;
      my = e.clientY;
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    const onLeave = () => {
      mx = -9999;
      my = -9999;
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("mouseleave", onLeave);
    };
  }, [radius, label]);

  const words = label.split(" ");
  let charIndex = 0;

  return (
    <span ref={containerRef} className={`variable-proximity ${className}`.trim()}>
      {words.map((word, wIdx) => (
        <span
          key={`${wIdx}-${word}`}
          data-word=""
          style={{ display: "inline-block", whiteSpace: "nowrap" }}
        >
          {word.split("").map((ch) => {
            const idx = charIndex++;
            return (
              <span
                key={idx}
                ref={(el) => {
                  charRefs.current[idx] = el;
                }}
                aria-hidden="true"
                style={{
                  display: "inline-block",
                  transformOrigin: "50% 80%",
                  transition: "transform 110ms ease-out, color 140ms ease-out",
                }}
              >
                {ch}
              </span>
            );
          })}
          {wIdx < words.length - 1 && (
            <span aria-hidden="true" style={{ display: "inline-block" }}>
              {"\u00A0"}
            </span>
          )}
        </span>
      ))}
      <span className="vp-sr-only">{label}</span>
    </span>
  );
}

const SCRAMBLE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/**
 * React Bits style DecryptedText effect: briefly cycles randomized glyphs on mount
 * and progressively reveals the readable text cleanly.
 */
export function DecryptedText({
  text,
  className = "",
  durationMs = 700,
}: {
  text: string;
  className?: string;
  durationMs?: number;
}) {
  const [rendered, setRendered] = useState(text);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setRendered(text);
      return;
    }

    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const lockedCount = Math.floor(progress * text.length);

      let out = "";
      for (let i = 0; i < text.length; i += 1) {
        const ch = text[i];
        if (ch === " " || ch === "." || ch === "," || ch === "—" || i < lockedCount) {
          out += ch;
        } else {
          out += SCRAMBLE_CHARS[(i * 7 + Math.floor(now / 35)) % SCRAMBLE_CHARS.length];
        }
      }
      setRendered(out);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setRendered(text);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [text, durationMs]);

  return (
    <span className={className} aria-label={text}>
      <span aria-hidden="true">{rendered}</span>
    </span>
  );
}

/**
 * React Bits style Magnet wrapper: subtly attracts the wrapped CTA toward the pointer.
 */
export function Magnet({
  children,
  className = "",
  strength = 0.28,
}: {
  children: ReactNode;
  className?: string;
  strength?: number;
}) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const ref = useRef<HTMLDivElement>(null);

  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion() || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = Math.max(-22, Math.min(22, (e.clientX - cx) * strength));
    const dy = Math.max(-22, Math.min(22, (e.clientY - cy) * strength));
    setOffset({ x: dx, y: dy });
  };

  const handleLeave = () => setOffset({ x: 0, y: 0 });

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={className}
      style={{
        transform: `translate3d(${offset.x.toFixed(1)}px, ${offset.y.toFixed(1)}px, 0)`,
        transition: offset.x === 0 && offset.y === 0 ? "transform 280ms cubic-bezier(0.34, 1.56, 0.64, 1)" : "transform 60ms linear",
      }}
    >
      {children}
    </div>
  );
}

/**
 * Frosted glass card that updates --gx / --gy CSS variables for interactive specular lighting.
 */
export function GlassSpotlightCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion() || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    ref.current.style.setProperty("--gx", `${x.toFixed(1)}%`);
    ref.current.style.setProperty("--gy", `${y.toFixed(1)}%`);
  };

  return (
    <div ref={ref} onMouseMove={handleMove} className={className}>
      {children}
    </div>
  );
}
