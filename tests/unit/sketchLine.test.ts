import { describe, expect, it } from "vitest";
import manifoldModule from "manifold-3d";
import { buildSketchLineMesh } from "@/lib/sketchLine";

describe("sketch line mode", () => {
  it("turns an open line into a solid of the chosen width", async () => {
    const runtime = await manifoldModule();
    runtime.setup();
    const mesh = buildSketchLineMesh(runtime, {
      points: [{ id: "a", x: 0, z: 0 }, { id: "b", x: 20, z: 0 }],
      segments: [{ id: "ab", startId: "a", endId: "b", kind: "line" }],
    }, 2, 5);
    expect(mesh.width).toBeCloseTo(22, 3);
    expect(mesh.depth).toBeCloseTo(2, 3);
    expect(mesh.height).toBe(5);
    expect(mesh.centerX).toBeCloseTo(10, 3);
  });
});
