import { useCallback, useEffect, useState } from "react";
import { getRecording } from "./api";
import { LibraryView } from "./components/LibraryView";
import { ProgressView } from "./components/ProgressView";
import { TranscriptEditor } from "./components/TranscriptEditor";
import type { RecordingItem } from "./types";

function parseRouteId(pathname: string): string | null {
  const m = /^\/r\/([^/]+)\/?$/.exec(pathname);
  return m ? decodeURIComponent(m[1]) : null;
}

export function App() {
  const [routeId, setRouteId] = useState<string | null>(() =>
    parseRouteId(window.location.pathname),
  );
  const [recording, setRecording] = useState<RecordingItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const navigate = useCallback((path: string) => {
    window.history.pushState({}, "", path);
    setRouteId(parseRouteId(path));
    setRecording(null);
    setError(null);
  }, []);

  useEffect(() => {
    const onPop = () => {
      setRouteId(parseRouteId(window.location.pathname));
      setRecording(null);
      setError(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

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
    }, 2000);
    return () => window.clearInterval(timer);
  }, [routeId, recording?.job, refreshDetail]);

  if (!routeId) {
    return <LibraryView onOpenRecording={(id) => navigate(`/r/${encodeURIComponent(id)}`)} />;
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
          onClick={() => navigate("/")}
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
    return <TranscriptEditor recording={recording} onBack={() => navigate("/")} />;
  }

  return (
    <ProgressView
      recording={recording}
      onBack={() => navigate("/")}
      onChanged={() => void refreshDetail()}
    />
  );
}
