import { describe, expect, it } from "vitest";
import { applySketchPointModes, selectedSketchPointIds } from "@/lib/sketchPointModes";
import type { SketchProfile } from "@/types/sketchforge";

const profile: SketchProfile = {
  points: [
    { id: "a", x: 0, z: 0, mode: "corner" },
    { id: "b", x: 10, z: 0, mode: "corner" },
    { id: "c", x: 10, z: 10, mode: "corner" },
    { id: "d", x: 20, z: 10, mode: "corner" },
  ],
  segments: [
    { id: "ab", startId: "a", endId: "b", kind: "line" },
    { id: "bc", startId: "b", endId: "c", kind: "line" },
    { id: "cd", startId: "c", endId: "d", kind: "line" },
  ],
};

const smoothSource: SketchProfile = {
  ...profile,
  points: profile.points.map((point) => ({
    ...point,
    handleIn: { x: point.x - 1, z: point.z },
    handleOut: { x: point.x + 1, z: point.z },
  })),
};

describe("applySketchPointModes", () => {
  it("changes several selected points to corner in one profile update", () => {
    const result = applySketchPointModes(profile, ["b", "c"], "corner", smoothSource);
    expect(result.changedCount).toBe(2);
    expect(result.profile.points.find((point) => point.id === "b")).toMatchObject({
      mode: "corner",
      handleIn: undefined,
      handleOut: undefined,
    });
    expect(result.profile.points.find((point) => point.id === "c")?.mode).toBe("corner");
    expect(result.profile.points.find((point) => point.id === "a")).toEqual(profile.points[0]);
    expect(result.profile.segments.every((segment) => segment.kind === "line")).toBe(true);
  });

  it("changes only selected points to smooth and preserves other vertices", () => {
    const result = applySketchPointModes(profile, ["b", "c"], "smooth", smoothSource);
    expect(result.changedCount).toBe(2);
    expect(result.profile.points.find((point) => point.id === "b")).toMatchObject({
      mode: "smooth",
      handleIn: { x: 9, z: 0 },
      handleOut: { x: 11, z: 0 },
    });
    expect(result.profile.points.find((point) => point.id === "a")).toEqual(profile.points[0]);
    expect(result.profile.points.find((point) => point.id === "d")).toEqual(profile.points[3]);
    expect(result.profile.segments.filter((segment) => segment.kind === "bezier")).toHaveLength(3);
  });

  it("changes selected points to split without overwriting existing handles", () => {
    const withHandles: SketchProfile = {
      ...profile,
      points: profile.points.map((point) => point.id === "b"
        ? { ...point, handleIn: { x: 8, z: 1 }, handleOut: { x: 12, z: 2 } }
        : point),
    };
    const result = applySketchPointModes(withHandles, ["b"], "split", smoothSource);
    expect(result.profile.points.find((point) => point.id === "b")).toMatchObject({
      mode: "split",
      handleIn: { x: 8, z: 1 },
      handleOut: { x: 12, z: 2 },
    });
  });

  it("deduplicates point selections and handles empty or missing selections", () => {
    expect(selectedSketchPointIds({ kind: "multiple", pointIds: ["a", "b", "a"] })).toEqual(["a", "b"]);
    expect(selectedSketchPointIds({ kind: "point", id: "b" })).toEqual(["b"]);
    expect(selectedSketchPointIds(null)).toEqual([]);
    expect(applySketchPointModes(profile, [], "smooth").profile).toBe(profile);
    expect(applySketchPointModes(profile, ["not-a-point"], "corner").changedCount).toBe(0);
  });
});
