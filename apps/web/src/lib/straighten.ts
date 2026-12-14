/** Snaps an angle to the nearest multiple of 90 degrees when it is within `tolerance` of it. */
export function straightenAngle(angle: number | undefined, tolerance = 10) {
  const value = angle ?? 0;
  const nearest = Math.round(value / 90) * 90;
  return Math.abs(value - nearest) <= tolerance ? nearest : value;
}
