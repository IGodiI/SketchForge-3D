import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { GearToothProfile, GearType, WorkplaneShape } from "@/types/sketchforge";

export const DEFAULT_GEAR_TEETH = 12;
export const DEFAULT_GEAR_TOOTH_SIZE = 2.5;
export const DEFAULT_GEAR_CENTER_HOLE_SIZE = 6;
export const DEFAULT_GEAR_TYPE: GearType = "spur";
export const DEFAULT_GEAR_PROFILE: GearToothProfile = "legacy";
export const DEFAULT_GEAR_PRESSURE_ANGLE = 20;
export const DEFAULT_GEAR_BACKLASH = 0.08;
export const DEFAULT_GEAR_HELIX_ANGLE = 22.5;
export const DEFAULT_GEAR_HELIX_QUALITY = 16;
export const MIN_GEAR_TEETH = 6;
export const MAX_GEAR_TEETH = 64;
export const MIN_GEAR_HELIX_ANGLE = -45;
export const MAX_GEAR_HELIX_ANGLE = 45;
export const MIN_GEAR_HELIX_QUALITY = 4;
export const MAX_GEAR_HELIX_QUALITY = 32;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function normalizeGearTeeth(value?: number) {
  return clamp(Math.round(Number.isFinite(value) ? value as number : DEFAULT_GEAR_TEETH), MIN_GEAR_TEETH, MAX_GEAR_TEETH);
}

export function normalizeGearProfile(value?: string): GearToothProfile {
  return value === "involute" ? "involute" : DEFAULT_GEAR_PROFILE;
}

export function normalizeGearPressureAngle(value?: number) {
  return clamp(Number.isFinite(value) ? value as number : DEFAULT_GEAR_PRESSURE_ANGLE, 14.5, 25);
}

export function normalizeGearBacklash(value?: number, width = 30, teeth = DEFAULT_GEAR_TEETH) {
  const pitch = gearToothPitch(width, width, teeth);
  return clamp(Number.isFinite(value) ? value as number : DEFAULT_GEAR_BACKLASH, 0, pitch * 0.2);
}

export function normalizeGearType(value?: string): GearType {
  return value === "helical" || value === "bevel" ? value : DEFAULT_GEAR_TYPE;
}

export function normalizeGearToothSize(value: number | undefined, width: number, depth: number) {
  const maximum = Math.max(0.2, Math.min(width, depth) * 0.22);
  return clamp(Number.isFinite(value) ? value as number : DEFAULT_GEAR_TOOTH_SIZE, 0.2, maximum);
}

export function gearToothPitch(width: number, depth: number, teeth?: number) {
  return Math.PI * Math.max(0.01, Math.min(width, depth)) / normalizeGearTeeth(teeth);
}

export function normalizeGearToothWidth(value: number | undefined, width: number, depth: number, teeth?: number) {
  const pitch = gearToothPitch(width, depth, teeth);
  return clamp(Number.isFinite(value) ? value as number : pitch * 0.54, pitch * 0.12, pitch * 0.82);
}

export function gearCenterHoleLimits(width: number, depth: number, toothSize?: number) {
  const outerRadius = Math.max(0.005, Math.min(width, depth) / 2);
  const normalizedToothSize = normalizeGearToothSize(toothSize, width, depth);
  const rootRadius = Math.max(outerRadius * 0.34, outerRadius - normalizedToothSize);
  const max = Math.max(0.01, rootRadius * 1.5);
  return { min: 0, max };
}

export function normalizeGearCenterHoleSize(value: number | undefined, width: number, depth: number, toothSize?: number) {
  const limits = gearCenterHoleLimits(width, depth, toothSize);
  const outerRadius = Math.max(0.005, Math.min(width, depth) / 2);
  const normalizedToothSize = normalizeGearToothSize(toothSize, width, depth);
  const rootRadius = Math.max(outerRadius * 0.34, outerRadius - normalizedToothSize);
  const defaultSize = Math.min(outerRadius * 0.4, rootRadius * 1.1);
  return clamp(Number.isFinite(value) ? value as number : defaultSize, limits.min, limits.max);
}

export function normalizeGearHelixAngle(value?: number) {
  return clamp(
    Number.isFinite(value) ? value as number : DEFAULT_GEAR_HELIX_ANGLE,
    MIN_GEAR_HELIX_ANGLE,
    MAX_GEAR_HELIX_ANGLE,
  );
}

export function normalizeGearHelixQuality(value?: number) {
  return clamp(
    Math.round(Number.isFinite(value) ? value as number : DEFAULT_GEAR_HELIX_QUALITY),
    MIN_GEAR_HELIX_QUALITY,
    MAX_GEAR_HELIX_QUALITY,
  );
}

export function gearSettings(shape: Pick<WorkplaneShape, "width" | "depth" | "teeth" | "toothSize" | "toothWidth" | "centerHoleSize" | "gearType" | "helixAngle" | "helixQuality" | "gearProfile" | "pressureAngle" | "backlash">) {
  return {
    teeth: normalizeGearTeeth(shape.teeth),
    toothSize: normalizeGearToothSize(shape.toothSize, shape.width, shape.depth),
    toothWidth: normalizeGearToothWidth(shape.toothWidth, shape.width, shape.depth, shape.teeth),
    centerHoleSize: normalizeGearCenterHoleSize(shape.centerHoleSize, shape.width, shape.depth, shape.toothSize),
    gearType: normalizeGearType(shape.gearType),
    gearProfile: normalizeGearProfile(shape.gearProfile),
    pressureAngle: normalizeGearPressureAngle(shape.pressureAngle),
    backlash: normalizeGearBacklash(shape.backlash, shape.width, shape.teeth),
    helixAngle: normalizeGearHelixAngle(shape.helixAngle),
    helixQuality: normalizeGearHelixQuality(shape.helixQuality),
  };
}

type GearGeometryOptions = {
  width: number;
  depth: number;
  height: number;
  teeth?: number;
  toothSize?: number;
  toothWidth?: number;
  centerHoleSize?: number;
  gearType?: GearType;
  helixAngle?: number;
  helixQuality?: number;
  gearProfile?: GearToothProfile;
  pressureAngle?: number;
  backlash?: number;
};

function involuteValue(alpha: number) {
  return Math.tan(alpha) - alpha;
}

function createInvoluteGearOutline(
  width: number,
  depth: number,
  teeth: number,
  pressureAngleDegrees: number,
  backlash: number,
) {
  const radius = Math.min(width, depth) / 2;
  const module = (2 * radius) / (teeth + 2);
  const pitchRadius = (module * teeth) / 2;
  const outerRadius = radius;
  const rootRadius = Math.max(radius * 0.2, pitchRadius - module * 1.25);
  const pressureAngle = THREE.MathUtils.degToRad(pressureAngleDegrees);
  const baseRadius = pitchRadius * Math.cos(pressureAngle);
  const safeBaseRadius = Math.min(outerRadius * 0.999, Math.max(rootRadius, baseRadius));
  const pitchAngle = (Math.PI * 2) / teeth;
  const pitchHalfThickness = Math.max(0.01, Math.PI / (2 * teeth) - backlash / (2 * pitchRadius));
  const samples = 10;
  const points: Array<{ x: number; z: number }> = [];
  const invPitch = involuteValue(pressureAngle);

  const halfThicknessAt = (r: number) => {
    const alpha = Math.acos(Math.min(1, safeBaseRadius / Math.max(safeBaseRadius, r)));
    return Math.max(0.004, pitchHalfThickness + invPitch - involuteValue(alpha));
  };
  const pushPolar = (angle: number, r: number) => {
    points.push({ x: Math.cos(angle) * r, z: Math.sin(angle) * r });
  };

  for (let tooth = 0; tooth < teeth; tooth += 1) {
    const center = tooth * pitchAngle;
    const leftBaseHalf = halfThicknessAt(safeBaseRadius);
    const rootHalfGap = Math.min(pitchAngle * 0.5 - 0.002, Math.max(leftBaseHalf + 0.002, pitchAngle * 0.35));
    pushPolar(center - rootHalfGap, rootRadius);
    pushPolar(center - leftBaseHalf, safeBaseRadius);
    for (let step = 1; step <= samples; step += 1) {
      const r = safeBaseRadius + ((outerRadius - safeBaseRadius) * step) / samples;
      pushPolar(center - halfThicknessAt(r), r);
    }

    const tipHalf = halfThicknessAt(outerRadius);
    for (let step = 1; step <= 3; step += 1) {
      const angle = center - tipHalf + (2 * tipHalf * step) / 3;
      pushPolar(angle, outerRadius);
    }

    for (let step = samples - 1; step >= 0; step -= 1) {
      const r = safeBaseRadius + ((outerRadius - safeBaseRadius) * step) / samples;
      pushPolar(center + halfThicknessAt(r), r);
    }
    pushPolar(center + rootHalfGap, rootRadius);
  }

  return points;
}

export function createGearGeometry({
  width,
  depth,
  height,
  teeth: requestedTeeth,
  toothSize: requestedToothSize,
  toothWidth: requestedToothWidth,
  centerHoleSize: requestedCenterHoleSize,
  gearType: requestedType,
  helixAngle: requestedHelixAngle,
  helixQuality: requestedHelixQuality,
  gearProfile: requestedProfile,
  pressureAngle: requestedPressureAngle,
  backlash: requestedBacklash,
}: GearGeometryOptions) {
  const safeWidth = Math.max(0.01, width);
  const safeDepth = Math.max(0.01, depth);
  const safeHeight = Math.max(0.01, height);
  const teeth = normalizeGearTeeth(requestedTeeth);
  const toothSize = normalizeGearToothSize(requestedToothSize, safeWidth, safeDepth);
  const toothPitch = gearToothPitch(safeWidth, safeDepth, teeth);
  const toothWidth = normalizeGearToothWidth(requestedToothWidth, safeWidth, safeDepth, teeth);
  const toothFraction = toothWidth / toothPitch;
  const centerHoleSize = normalizeGearCenterHoleSize(requestedCenterHoleSize, safeWidth, safeDepth, toothSize);
  const hasCenterHole = centerHoleSize > 0;
  const gearType = normalizeGearType(requestedType);
  const gearProfile = normalizeGearProfile(requestedProfile);
  const pressureAngle = normalizeGearPressureAngle(requestedPressureAngle);
  const backlash = normalizeGearBacklash(requestedBacklash, Math.min(safeWidth, safeDepth), teeth);
  const helixAngle = normalizeGearHelixAngle(requestedHelixAngle);
  const helixQuality = normalizeGearHelixQuality(requestedHelixQuality);
  const ringCount = gearType === "helical" ? helixQuality : 2;
  const twist = gearType === "helical" ? THREE.MathUtils.degToRad(helixAngle) : 0;
  const topScale = gearType === "bevel" ? 0.68 : 1;
  const outerX = safeWidth / 2;
  const outerZ = safeDepth / 2;
  const rootX = Math.max(outerX * 0.34, outerX - toothSize);
  const rootZ = Math.max(outerZ * 0.34, outerZ - toothSize);
  const boreX = centerHoleSize / 2;
  const boreZ = centerHoleSize / 2;
  const legacyPhases = [0.05, (1 - toothFraction) / 2, (1 + toothFraction) / 2, 0.95] as const;
  const outline = gearProfile === "involute"
    ? createInvoluteGearOutline(safeWidth, safeDepth, teeth, pressureAngle, backlash)
    : Array.from({ length: teeth * 4 }, (_, point) => {
      const tooth = Math.floor(point / 4);
      const phase = legacyPhases[point % 4];
      const angle = ((tooth + phase) / teeth) * Math.PI * 2;
      const isOuter = point % 4 === 1 || point % 4 === 2;
      return {
        x: Math.cos(angle) * (isOuter ? outerX : rootX),
        z: Math.sin(angle) * (isOuter ? outerZ : rootZ),
      };
    });
  const outlineCount = outline.length;
  const positions: number[] = [];
  const indices: number[] = [];

  const outerIndex = (ring: number, point: number) => ring * outlineCount * 2 + point;
  const innerIndex = (ring: number, point: number) => ring * outlineCount * 2 + outlineCount + point;

  for (let ring = 0; ring < ringCount; ring += 1) {
    const progress = ring / (ringCount - 1);
    const y = progress * safeHeight;
    const ringTwist = progress * twist;
    const scale = 1 + (topScale - 1) * progress;
    const cosTwist = Math.cos(ringTwist);
    const sinTwist = Math.sin(ringTwist);

    for (const point of outline) {
      const x = point.x * (gearProfile === "involute" ? outerX / (Math.min(safeWidth, safeDepth) / 2) : 1);
      const z = point.z * (gearProfile === "involute" ? outerZ / (Math.min(safeWidth, safeDepth) / 2) : 1);
      positions.push((x * cosTwist - z * sinTwist) * scale, y, (x * sinTwist + z * cosTwist) * scale);
    }

    for (let point = 0; point < outlineCount; point += 1) {
      const angle = (point / outlineCount) * Math.PI * 2;
      positions.push(Math.cos(angle) * boreX, y, Math.sin(angle) * boreZ);
    }
  }

  let outlineMinX = Number.POSITIVE_INFINITY;
  let outlineMaxX = Number.NEGATIVE_INFINITY;
  let outlineMinZ = Number.POSITIVE_INFINITY;
  let outlineMaxZ = Number.NEGATIVE_INFINITY;
  for (let ring = 0; ring < ringCount; ring += 1) {
    for (let point = 0; point < outlineCount; point += 1) {
      const offset = outerIndex(ring, point) * 3;
      outlineMinX = Math.min(outlineMinX, positions[offset]);
      outlineMaxX = Math.max(outlineMaxX, positions[offset]);
      outlineMinZ = Math.min(outlineMinZ, positions[offset + 2]);
      outlineMaxZ = Math.max(outlineMaxZ, positions[offset + 2]);
    }
  }
  const outlineScaleX = safeWidth / Math.max(Number.EPSILON, outlineMaxX - outlineMinX);
  const outlineScaleZ = safeDepth / Math.max(Number.EPSILON, outlineMaxZ - outlineMinZ);
  for (let ring = 0; ring < ringCount; ring += 1) {
    for (let point = 0; point < outlineCount; point += 1) {
      const offset = outerIndex(ring, point) * 3;
      positions[offset] *= outlineScaleX;
      positions[offset + 2] *= outlineScaleZ;
    }
  }

  for (let ring = 0; ring < ringCount - 1; ring += 1) {
    for (let point = 0; point < outlineCount; point += 1) {
      const next = (point + 1) % outlineCount;
      const outerBottom = outerIndex(ring, point);
      const outerNextBottom = outerIndex(ring, next);
      const outerTop = outerIndex(ring + 1, point);
      const outerNextTop = outerIndex(ring + 1, next);
      indices.push(outerBottom, outerTop, outerNextTop, outerBottom, outerNextTop, outerNextBottom);

      if (hasCenterHole) {
        const innerBottom = innerIndex(ring, point);
        const innerNextBottom = innerIndex(ring, next);
        const innerTop = innerIndex(ring + 1, point);
        const innerNextTop = innerIndex(ring + 1, next);
        indices.push(innerBottom, innerNextBottom, innerNextTop, innerBottom, innerNextTop, innerTop);
      }
    }
  }

  const topRing = ringCount - 1;
  for (let point = 0; point < outlineCount; point += 1) {
    const next = (point + 1) % outlineCount;
    const bottomOuter = outerIndex(0, point);
    const bottomOuterNext = outerIndex(0, next);
    const bottomInner = innerIndex(0, point);
    const bottomInnerNext = innerIndex(0, next);
    if (hasCenterHole) {
      indices.push(bottomOuter, bottomOuterNext, bottomInnerNext, bottomOuter, bottomInnerNext, bottomInner);
    } else {
      indices.push(bottomOuter, bottomOuterNext, innerIndex(0, 0));
    }

    const topOuter = outerIndex(topRing, point);
    const topOuterNext = outerIndex(topRing, next);
    const topInner = innerIndex(topRing, point);
    const topInnerNext = innerIndex(topRing, next);
    if (hasCenterHole) {
      indices.push(topOuter, topInner, topInnerNext, topOuter, topInnerNext, topOuterNext);
    } else {
      indices.push(topOuter, innerIndex(topRing, 0), topOuterNext);
    }
  }

  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  indexed.setIndex(indices);
  const geometry = toCreasedNormals(indexed, THREE.MathUtils.degToRad(12));
  indexed.dispose();
  geometry.computeBoundingBox();
  return geometry;
}
