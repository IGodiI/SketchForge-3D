export type SketchForgeStateTraceEvent = {
  at: number;
  wallTime: string;
  event: string;
  details: Record<string, unknown>;
};

declare global {
  interface Window {
    __sketchforgeStateTrace?: SketchForgeStateTraceEvent[];
  }
}

// Capture the opt-in flag once: the app may normalize its route with
// history.replaceState after startup, which can remove the query string.
// GitHub Pages' 404 fallback stores the original path and query in a "?/..." URL.
function hasDebugStateFlag() {
  if (typeof window === "undefined") return false;
  const search = window.location.search;
  if (search.startsWith("?/")) {
    const fallbackPayload = search.slice(2);
    const queryIndex = fallbackPayload.indexOf("?");
    const restoredQuery = queryIndex >= 0 ? fallbackPayload.slice(queryIndex + 1) : "";
    return new URLSearchParams(restoredQuery).has("debugState");
  }
  return new URLSearchParams(search).has("debugState");
}

const TRACE_ENABLED = hasDebugStateFlag();

/**
 * Temporary diagnostics for the state rollback investigation.
 * Enabled only when the page initially loads with ?debugState=1.
 * Read the bounded event buffer with window.__sketchforgeStateTrace in DevTools.
 */
export function traceSketchForgeState(event: string, details: Record<string, unknown> = {}) {
  if (typeof window === "undefined" || !TRACE_ENABLED) return;

  const buffer = window.__sketchforgeStateTrace ?? (window.__sketchforgeStateTrace = []);
  const entry: SketchForgeStateTraceEvent = {
    at: Math.round(performance.now() * 100) / 100,
    wallTime: new Date().toISOString(),
    event,
    details,
  };
  buffer.push(entry);
  if (buffer.length > 600) buffer.splice(0, buffer.length - 600);
  console.info("[SketchForge state trace]", entry);
}
