import type { ManifoldToplevel } from "manifold-3d";
import type { SketchProfile } from "@/types/sketchforge";

type Point2 = [number, number];

export const DEFAULT_LINE_WIDTH = 2;

/** One rounded stroke piece (counter-clockwise), so overlapping pieces merge under NonZero. */
function capsule(a: Point2, b: Point2, radius: number): Point2[] {
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const points: Point2[] = [];
  const cap = (center: Point2, from: number) => {
    for (let step = 0; step <= 12; step += 1) {
      const t = from + (Math.PI * step) / 12;
      points.push([center[0] + radius * Math.cos(t), center[1] + radius * Math.sin(t)]);
    }
  };
  cap(b, angle - Math.PI / 2);
  cap(a, angle + Math.PI / 2);
  return points;
}

export function sketchProfileToStrokePolygons(profile: SketchProfile, width: number): Point2[][] {
  const byId = new Map(profile.points.map((point) => [point.id, point]));
  return profile.segments.flatMap((segment) => {
    const from = byId.get(segment.startId);
    const to = byId.get(segment.endId);
    if (!from || !to) return [];
    const c1 = from.handleOut;
    const c2 = to.handleIn;
    const steps = segment.kind !== "line" && c1 && c2 ? 32 : 1;
    // Sketch Z points down the screen; the manifold section uses Y up.
    const samples: Point2[] = [[from.x, -from.z]];
    for (let index = 1; index <= steps; index += 1) {
      const t = index / steps;
      const s = 1 - t;
      const x = steps === 1 ? to.x : s ** 3 * from.x + 3 * s * s * t * c1!.x + 3 * s * t * t * c2!.x + t ** 3 * to.x;
      const z = steps === 1 ? to.z : s ** 3 * from.z + 3 * s * s * t * c1!.z + 3 * s * t * t * c2!.z + t ** 3 * to.z;
      samples.push([x, -z]);
    }
    return samples.slice(1).map((point, index) => capsule(samples[index], point, width / 2));
  });
}

export function buildSketchLineMesh(runtime: ManifoldToplevel, profile: SketchProfile, width: number, height: number) {
  const polygons = sketchProfileToStrokePolygons(profile, width);
  if (!polygons.length) throw new Error("Draw at least one line before finishing the sketch");
  const section = new runtime.CrossSection(polygons, "NonZero");
  const solid = section.extrude(height);
  try {
    const mesh = solid.getMesh();
    const raw: number[] = [];
    for (const vertex of mesh.triVerts) {
      const offset = vertex * mesh.numProp;
      // manifold (x, y, z) -> editor (x, height, depth)
      raw.push(mesh.vertProperties[offset], mesh.vertProperties[offset + 2], -mesh.vertProperties[offset + 1]);
    }
    const bounds = section.bounds();
    const centerX = (bounds.min[0] + bounds.max[0]) / 2;
    const centerZ = -(bounds.min[1] + bounds.max[1]) / 2;
    const positions = raw.map((value, index) => (index % 3 === 0 ? value - centerX : index % 3 === 2 ? value - centerZ : value));
    return {
      positions,
      centerX,
      centerZ,
      width: bounds.max[0] - bounds.min[0],
      depth: bounds.max[1] - bounds.min[1],
      height,
      triangleCount: positions.length / 9,
    };
  } finally {
    solid.delete();
    section.delete();
  }
}
