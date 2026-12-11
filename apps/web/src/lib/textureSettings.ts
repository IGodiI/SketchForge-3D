import { useSyncExternalStore } from "react";

const KEY = "sketchforge.showTextures";
const listeners = new Set<() => void>();
let current: boolean | null = null;

function read() {
  if (current === null) {
    try { current = window.localStorage.getItem(KEY) === "1"; } catch { current = false; }
  }
  return current;
}

export function setShowTextures(value: boolean) {
  current = value;
  try { window.localStorage.setItem(KEY, value ? "1" : "0"); } catch { /* keep for this visit */ }
  listeners.forEach((listener) => listener());
}

export function useShowTextures() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, read, () => false);
}
