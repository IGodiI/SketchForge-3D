import type { SketchPoint, SketchProfile, SketchSegment } from "@/types/sketchforge";

export type SketchCornerRoundingResult = {
  profile: SketchProfile;
  roundedCorners: number;
};

type CornerCandidate = {
  pointId: string;
  incomingSegmentId: string;
  outgoingSegmentId: string;
  previous: SketchPoint;
  next: SketchPoint;
  point: SketchPoint;
  incomingDirection: { x: number; z: number };
  outgoingDirection: { x: number; z: number };
  turnAngle: number;
  trim: number;
  scale: number;
};

type IdFactory = (prefix: string) => string;

function isStraightSegment(segment: SketchSegment) {
  return segment.kind === undefined || segment.kind === "line";
}

function distance(a: SketchPoint, b: SketchPoint) {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

/**
 * Converts every eligible sharp vertex in a simple line profile into a
 * tangent cubic Bezier fillet. Open-path endpoints, branches and existing
 * curves are deliberately left untouched.
 */
export function roundSketchProfileCorners(
  profile: SketchProfile,
  radiusValue: number,
  createId: IdFactory,
): SketchCornerRoundingResult {
  const radius = Number.isFinite(radiusValue) ? Math.max(0, radiusValue) : 0;
  if (radius <= 0 || profile.points.length < 3 || profile.segments.length < 2) {
    return { profile, roundedCorners: 0 };
  }

  const pointById = new Map(profile.points.map((point) => [point.id, point]));
  const candidates: CornerCandidate[] = [];

  for (const point of profile.points) {
    // A vertex that already owns Bezier handles is not a sharp corner.
    if (point.handleIn || point.handleOut) continue;

    const incoming = profile.segments.filter((segment) => segment.endId === point.id);
    const outgoing = profile.segments.filter((segment) => segment.startId === point.id);
    if (incoming.length !== 1 || outgoing.length !== 1 || incoming[0].id === outgoing[0].id) continue;

    const incomingSegment = incoming[0];
    const outgoingSegment = outgoing[0];
    if (!isStraightSegment(incomingSegment) || !isStraightSegment(outgoingSegment)) continue;

    const previous = pointById.get(incomingSegment.startId);
    const next = pointById.get(outgoingSegment.endId);
    if (!previous || !next || previous.id === next.id) continue;

    const incomingLength = distance(previous, point);
    const outgoingLength = distance(point, next);
    if (incomingLength < 1e-4 || outgoingLength < 1e-4) continue;

    const incomingDirection = {
      x: (point.x - previous.x) / incomingLength,
      z: (point.z - previous.z) / incomingLength,
    };
    const outgoingDirection = {
      x: (next.x - point.x) / outgoingLength,
      z: (next.z - point.z) / outgoingLength,
    };
    const dot = Math.max(-1, Math.min(1,
      incomingDirection.x * outgoingDirection.x + incomingDirection.z * outgoingDirection.z,
    ));
    const turnAngle = Math.acos(dot);

    // Ignore straight joins and near-180 degree reversals; both are unstable
    // for a circular fillet.
    if (turnAngle < 0.035 || turnAngle > Math.PI - 0.035) continue;

    const tangentFactor = Math.tan(turnAngle / 2);
    const requestedTrim = radius * tangentFactor;
    const trim = Math.min(requestedTrim, Math.min(incomingLength, outgoingLength) * 0.45);
    if (!Number.isFinite(trim) || trim < 1e-4) continue;

    candidates.push({
      pointId: point.id,
      incomingSegmentId: incomingSegment.id,
      outgoingSegmentId: outgoingSegment.id,
      previous,
      next,
      point,
      incomingDirection,
      outgoingDirection,
      turnAngle,
      trim,
      scale: 1,
    });
  }

  if (candidates.length === 0) return { profile, roundedCorners: 0 };

  // Two neighbouring corners may trim the same short edge. Scale both fillets
  // together so a minimum 20% straight section remains between them.
  const candidateByPoint = new Map(candidates.map((candidate) => [candidate.pointId, candidate]));
  for (const segment of profile.segments) {
    const startCandidate = candidateByPoint.get(segment.startId);
    const endCandidate = candidateByPoint.get(segment.endId);
    if (!startCandidate && !endCandidate) continue;
    const start = pointById.get(segment.startId);
    const end = pointById.get(segment.endId);
    if (!start || !end) continue;
    const length = distance(start, end);
    const requested = (startCandidate?.trim ?? 0) + (endCandidate?.trim ?? 0);
    if (requested <= length * 0.8 || requested <= 0) continue;
    const scale = (length * 0.8) / requested;
    if (startCandidate) startCandidate.scale = Math.min(startCandidate.scale, scale);
    if (endCandidate) endCandidate.scale = Math.min(endCandidate.scale, scale);
  }

  const replacements = new Map<string, {
    incomingPoint: SketchPoint;
    outgoingPoint: SketchPoint;
    arc: SketchSegment;
  }>();

  for (const candidate of candidates) {
    const trim = candidate.trim * candidate.scale;
    const effectiveRadius = trim / Math.tan(candidate.turnAngle / 2);
    const handleLength = (4 / 3) * effectiveRadius * Math.tan(candidate.turnAngle / 4);
    if (!Number.isFinite(handleLength) || trim < 1e-4) continue;

    const incomingPoint: SketchPoint = {
      id: createId("sketch-point"),
      x: candidate.point.x - candidate.incomingDirection.x * trim,
      z: candidate.point.z - candidate.incomingDirection.z * trim,
      handleOut: {
        x: candidate.point.x - candidate.incomingDirection.x * trim + candidate.incomingDirection.x * handleLength,
        z: candidate.point.z - candidate.incomingDirection.z * trim + candidate.incomingDirection.z * handleLength,
      },
      mode: "smooth",
    };
    const outgoingPoint: SketchPoint = {
      id: createId("sketch-point"),
      x: candidate.point.x + candidate.outgoingDirection.x * trim,
      z: candidate.point.z + candidate.outgoingDirection.z * trim,
      handleIn: {
        x: candidate.point.x + candidate.outgoingDirection.x * trim - candidate.outgoingDirection.x * handleLength,
        z: candidate.point.z + candidate.outgoingDirection.z * trim - candidate.outgoingDirection.z * handleLength,
      },
      mode: "smooth",
    };
    replacements.set(candidate.pointId, {
      incomingPoint,
      outgoingPoint,
      arc: {
        id: createId("sketch-segment"),
        startId: incomingPoint.id,
        endId: outgoingPoint.id,
        kind: "bezier",
      },
    });
  }

  if (replacements.size === 0) return { profile, roundedCorners: 0 };

  const removedPointIds = new Set(replacements.keys());
  const points = [
    ...profile.points.filter((point) => !removedPointIds.has(point.id)),
    ...[...replacements.values()].flatMap(({ incomingPoint, outgoingPoint }) => [incomingPoint, outgoingPoint]),
  ];
  const segments: SketchSegment[] = [];

  for (const segment of profile.segments) {
    const startReplacement = replacements.get(segment.startId);
    const endReplacement = replacements.get(segment.endId);
    segments.push({
      ...segment,
      startId: startReplacement?.outgoingPoint.id ?? segment.startId,
      endId: endReplacement?.incomingPoint.id ?? segment.endId,
    });
    if (endReplacement) segments.push(endReplacement.arc);
  }

  return {
    profile: { ...profile, points, segments },
    roundedCorners: replacements.size,
  };
}
