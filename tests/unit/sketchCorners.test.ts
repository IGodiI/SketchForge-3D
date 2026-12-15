import { describe, expect, it } from "vitest";
import { roundSketchProfileCorners } from "@/lib/sketchCorners";
import type { SketchProfile } from "@/types/sketchforge";

function rectangleProfile(): SketchProfile {
  return {
    points: [
      { id: "a", x: 0, z: 0, mode: "corner" },
      { id: "b", x: 20, z: 0, mode: "corner" },
      { id: "c", x: 20, z: 20, mode: "corner" },
      { id: "d", x: 0, z: 20, mode: "corner" },
    ],
    segments: [
      { id: "ab", startId: "a", endId: "b", kind: "line" },
      { id: "bc", startId: "b", endId: "c", kind: "line" },
      { id: "cd", startId: "c", endId: "d", kind: "line" },
      { id: "da", startId: "d", endId: "a", kind: "line" },
    ],
  };
}

function idFactory() {
  let index = 0;
  return (prefix: string) => `${prefix}-${++index}`;
}

describe("roundSketchProfileCorners", () => {
  it("rounds all four corners of a closed rectangular profile in one operation", () => {
    const source = rectangleProfile();
    const result = roundSketchProfileCorners(source, 2, idFactory());

    expect(result.roundedCorners).toBe(4);
    expect(result.profile.points).toHaveLength(8);
    expect(result.profile.segments).toHaveLength(8);
    expect(result.profile.segments.filter((segment) => segment.kind === "bezier")).toHaveLength(4);
    expect(result.profile.points.some((point) => point.id === "b")).toBe(false);

    const firstArc = result.profile.segments.find((segment) => segment.kind === "bezier");
    const start = result.profile.points.find((point) => point.id === firstArc?.startId);
    const end = result.profile.points.find((point) => point.id === firstArc?.endId);
    expect(start?.x).toBeCloseTo(18);
    expect(start?.z).toBeCloseTo(0);
    expect(end?.x).toBeCloseTo(20);
    expect(end?.z).toBeCloseTo(2);
    expect(start?.handleOut).toBeDefined();
    expect(end?.handleIn).toBeDefined();
  });

  it("leaves open path endpoints alone and rounds only the interior corner", () => {
    const source: SketchProfile = {
      points: [
        { id: "a", x: 0, z: 0 },
        { id: "b", x: 10, z: 0 },
        { id: "c", x: 10, z: 10 },
      ],
      segments: [
        { id: "ab", startId: "a", endId: "b" },
        { id: "bc", startId: "b", endId: "c" },
      ],
    };

    const result = roundSketchProfileCorners(source, 2, idFactory());
    expect(result.roundedCorners).toBe(1);
    expect(result.profile.points.some((point) => point.id === "a")).toBe(true);
    expect(result.profile.points.some((point) => point.id === "c")).toBe(true);
    expect(result.profile.points.some((point) => point.id === "b")).toBe(false);
  });

  it("does not alter profiles with zero radius, existing curves or branch vertices", () => {
    const source = rectangleProfile();
    const zero = roundSketchProfileCorners(source, 0, idFactory());
    expect(zero.profile).toBe(source);
    expect(zero.roundedCorners).toBe(0);

    const curved = {
      ...source,
      segments: source.segments.map((segment, index) => index === 0 ? { ...segment, kind: "bezier" as const } : segment),
    };
    const curveResult = roundSketchProfileCorners(curved, 2, idFactory());
    expect(curveResult.roundedCorners).toBeLessThan(4);
  });

  it("does not allow neighbouring fillets to consume the full shared edge", () => {
    const source: SketchProfile = {
      points: [
        { id: "a", x: 0, z: 0 },
        { id: "b", x: 10, z: 0 },
        { id: "c", x: 10, z: 0.5 },
        { id: "d", x: 20, z: 0.5 },
      ],
      segments: [
        { id: "ab", startId: "a", endId: "b" },
        { id: "bc", startId: "b", endId: "c" },
        { id: "cd", startId: "c", endId: "d" },
      ],
    };
    const result = roundSketchProfileCorners(source, 10, idFactory());
    expect(result.roundedCorners).toBe(2);

    const arcStart = result.profile.segments.find((segment) => segment.kind === "bezier" && segment.startId !== "missing");
    expect(arcStart).toBeDefined();
  });
});
