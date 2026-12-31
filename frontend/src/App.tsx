import { useCallback, useEffect, useState } from "react";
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

  if (route.view === "landing") {
    return (
      <LandingPage
        onOpenWorkspace={() => navigate("/library")}
        onOpenUpload={() => navigate("/library?upload=1")}
      />
    );
  }

  if (route.view === "library") {
    return (
      <LibraryView
        initialUploadOpen={route.autoUpload}
        onHome={() => navigate("/")}
        onOpenRecording={(id) => navigate(`/r/${encodeURIComponent(id)}`)}
      />
    );
  }

  if (error) {
    return (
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
  }

  if (!recording) {
    return (
      <main className="py-16 text-center text-sm text-slate-600 dark:text-slate-400">
        Loading recording...
      </main>
    );
  }

  if (recording.job?.status === "done") {
    return <TranscriptEditor recording={recording} onBack={() => navigate("/library")} />;
  }

  return (
    <ProgressView
      recording={recording}
      onBack={() => navigate("/library")}
      onChanged={() => void refreshDetail()}
    />
  );
}
