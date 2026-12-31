import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { getRecording } from "./api";
import { LandingPage } from "./components/landing/LandingPage";
import { LibraryView } from "./components/LibraryView";
import { ProgressView } from "./components/ProgressView";
import { TranscriptEditor } from "./components/TranscriptEditor";
import type { RecordingItem } from "./types";

type AppRoute =
  | { view: "landing" }
  | { view: "library"; autoUpload: boolean }
  | { view: "recording"; id: string };

function parseRoute(pathname: string, search: string): AppRoute {
  const recMatch = /^\/r\/([^/]+)\/?$/.exec(pathname);
  if (recMatch) {
    return { view: "recording", id: decodeURIComponent(recMatch[1]) };
  }
  if (/^\/library\/?$/.test(pathname)) {
    const params = new URLSearchParams(search);
    return { view: "library", autoUpload: params.get("upload") === "1" };
  }
  return { view: "landing" };
}

export function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    parseRoute(window.location.pathname, window.location.search),
  );
  const [recording, setRecording] = useState<RecordingItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const routeContainerRef = useRef<HTMLDivElement>(null);

  const recordingStatus = recording?.job?.status ?? "loading";
  const routeKey =
    route.view === "recording"
      ? `recording:${route.id}:${recordingStatus === "done" ? "done" : "pending"}`
      : route.view;
  const firstMountRef = useRef(true);

  useLayoutEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return;
    }
    const el = routeContainerRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { opacity: 0, y: 10 },
        {
          opacity: 1,
          y: 0,
          duration: 0.34,
          ease: "power2.out",
          clearProps: "transform,opacity",
        },
      );
    }, el);
    return () => ctx.revert();
  }, [routeKey]);

  const navigate = useCallback((path: string) => {
    window.history.pushState({}, "", path);
    const url = new URL(path, window.location.origin);
    setRoute(parseRoute(url.pathname, url.search));
    setRecording(null);
    setError(null);
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onPop = () => {
      setRoute(parseRoute(window.location.pathname, window.location.search));
      setRecording(null);
      setError(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const routeId = route.view === "recording" ? route.id : null;

  const refreshDetail = useCallback(async () => {
    if (!routeId) return;
    try {
      const rec = await getRecording(routeId);
      setRecording(rec);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load recording.");
    }
  }, [routeId]);

  useEffect(() => {
    if (!routeId) return;
    void refreshDetail();
  }, [routeId, refreshDetail]);

  useEffect(() => {
    if (!routeId || !recording?.job) return;
    if (recording.job.status !== "queued" && recording.job.status !== "running") return;
    const timer = window.setInterval(() => {
      void refreshDetail();
    }, routeId.startsWith("loc_") ? 600 : 2000);
    return () => window.clearInterval(timer);
  }, [routeId, recording?.job, refreshDetail]);

  let viewContent: React.ReactNode;

  if (route.view === "landing") {
    viewContent = (
      <LandingPage
        onOpenWorkspace={() => navigate("/library")}
        onOpenUpload={() => navigate("/library?upload=1")}
      />
    );
  } else if (route.view === "library") {
    viewContent = (
      <LibraryView
        initialUploadOpen={route.autoUpload}
        onHome={() => navigate("/")}
        onOpenRecording={(id) => navigate(`/r/${encodeURIComponent(id)}`)}
      />
    );
  } else if (error) {
    viewContent = (
      <main className="mx-auto max-w-2xl px-4 py-12">
        <div
          role="alert"
          className="rounded-md border border-red-300 bg-red-50 p-4 text-sm text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100"
        >
          {error}
        </div>
        <button
          type="button"
          onClick={() => navigate("/library")}
          className="mt-4 rounded-md border border-slate-300 px-4 py-2 text-sm font-medium dark:border-slate-700"
        >
          &lt; Back to Library
        </button>
      </main>
    );
  } else if (!recording) {
    viewContent = (
      <main className="py-16 text-center text-sm text-slate-600 dark:text-slate-400">
        Loading recording...
      </main>
    );
  } else if (recording.job?.status === "done") {
    viewContent = <TranscriptEditor recording={recording} onBack={() => navigate("/library")} />;
  } else {
    viewContent = (
      <ProgressView
        recording={recording}
        onBack={() => navigate("/library")}
        onChanged={() => void refreshDetail()}
      />
    );
  }

  return (
    <div ref={routeContainerRef} className="min-h-dvh">
      {viewContent}
    </div>
  );
}
