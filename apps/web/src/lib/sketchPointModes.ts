import type { SketchPoint, SketchProfile } from "@/types/sketchforge";

export type SketchPointMode = "corner" | "smooth" | "split";

export type ApplySketchPointModesResult = {
  profile: SketchProfile;
  changedCount: number;
};

/**
 * Apply one point-mode operation to all selected sketch vertices in a single
 * immutable profile update. The caller supplies a profile whose missing
 * Bezier handles have been generated from the current path geometry.
 */
export function applySketchPointModes(
  profile: SketchProfile,
  pointIds: string[],
  mode: SketchPointMode,
  smoothHandleSource: SketchProfile = profile,
): ApplySketchPointModesResult {
  const selectedIds = new Set(pointIds);
  if (selectedIds.size === 0) return { profile, changedCount: 0 };

  const smoothPoints = new Map(smoothHandleSource.points.map((point) => [point.id, point]));
  let changedCount = 0;

  const points = profile.points.map((point) => {
    if (!selectedIds.has(point.id)) return point;
    changedCount += 1;

    if (mode === "corner") {
      return {
        ...point,
        mode,
        handleIn: undefined,
        handleOut: undefined,
      };
    }

    const generated = smoothPoints.get(point.id);
    return {
      ...point,
      mode,
      handleIn: point.handleIn ? { ...point.handleIn } : generated?.handleIn ? { ...generated.handleIn } : undefined,
      handleOut: point.handleOut ? { ...point.handleOut } : generated?.handleOut ? { ...generated.handleOut } : undefined,
    };
  });

  if (changedCount === 0) return { profile, changedCount: 0 };

  const segments = profile.segments.map((segment) => {
    if (!selectedIds.has(segment.startId) && !selectedIds.has(segment.endId)) return segment;
    return { ...segment, kind: mode === "corner" ? "line" as const : "bezier" as const };
  });

  return {
    profile: { ...profile, points, segments },
    changedCount,
  };
}

export function selectedSketchPointIds(
  selection: { kind: "point"; id: string } | { kind: "multiple"; pointIds: string[] } | null,
) {
  if (!selection) return [];
  return selection.kind === "point" ? [selection.id] : [...new Set(selection.pointIds)];
}
