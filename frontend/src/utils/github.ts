import { useEffect, useState } from "react";

export const GITHUB_REPO_SLUG = "DevanshSrajput/LOQI-Transcribe";
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO_SLUG}`;
export const GITHUB_ZIP_URL = `${GITHUB_REPO_URL}/archive/refs/heads/main.zip`;
export const GITHUB_CLONE_CMD = `git clone ${GITHUB_REPO_URL}.git`;

const CACHE_KEY = "loqi_gh_stars_v1";
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

// ponytail: client-side cached fetch with silent fallback; add backend proxy only if rate-limits hit
export function useGitHubStars(): number | null {
  const [stars, setStars] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { count: number; ts: number };
      return typeof parsed.count === "number" ? parsed.count : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    let cancelled = false;
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { count: number; ts: number };
        if (Date.now() - parsed.ts < CACHE_TTL_MS && typeof parsed.count === "number") {
          return;
        }
      }
    } catch {
      // ignore storage errors
    }

    fetch(`https://api.github.com/repos/${GITHUB_REPO_SLUG}`, {
      headers: { Accept: "application/vnd.github+json" },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { stargazers_count?: unknown } | null) => {
        if (cancelled || !data || typeof data.stargazers_count !== "number") return;
        setStars(data.stargazers_count);
        try {
          localStorage.setItem(
            CACHE_KEY,
            JSON.stringify({ count: data.stargazers_count, ts: Date.now() }),
          );
        } catch {
          // ignore quota errors
        }
      })
      .catch(() => {
        // silent fallback — button still works without star count
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return stars;
}

export function formatStarCount(count: number | null): string | null {
  if (count === null || count < 0) return null;
  if (count >= 1000) return `${(count / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(count);
}
