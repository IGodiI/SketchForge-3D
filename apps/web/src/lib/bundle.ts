import type { WorkplaneShape } from "@/types/sketchforge";

/** Adds every other member of a bundle to the given selection. */
export function expandBundles(shapes: WorkplaneShape[], ids: string[]): string[] {
  const chosen = new Set(ids);
  const bundles = new Set(shapes.filter((shape) => chosen.has(shape.id) && shape.bundleId).map((shape) => shape.bundleId));
  const extra = shapes.filter((shape) => !chosen.has(shape.id) && shape.bundleId && bundles.has(shape.bundleId));
  return [...ids, ...extra.map((shape) => shape.id)];
}

/** Gives copied shapes their own bundles so they do not stick to the originals. */
export function renewBundleIds(copies: WorkplaneShape[], createId: (prefix: string) => string): WorkplaneShape[] {
  const next = new Map<string, string>();
  return copies.map((shape) => {
    if (!shape.bundleId) return shape;
    if (!next.has(shape.bundleId)) next.set(shape.bundleId, createId("bundle"));
    return { ...shape, bundleId: next.get(shape.bundleId) };
  });
}
