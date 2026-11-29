/** The sphere's edge sits this far out, so the thread starts just clear of its points. */
const CLEAR = 1.04;

/**
 * The thread from Home's orb to the selected page: from the sphere's edge, on the side facing the
 * row, to the start of the row's bar, as an SVG path that leaves and arrives level.
 */
export function threadPath(orb: { x: number; y: number; r: number }, end: { x: number; y: number }): string {
  const angle = Math.atan2(end.y - orb.y, end.x - orb.x);
  const sx = orb.x + Math.cos(angle) * orb.r * CLEAR;
  const sy = orb.y + Math.sin(angle) * orb.r * CLEAR;
  const mx = sx + (end.x - sx) * 0.55;
  const n = (v: number) => Math.round(v * 10) / 10;
  return `M ${n(sx)} ${n(sy)} C ${n(mx)} ${n(sy)} ${n(mx)} ${n(end.y)} ${n(end.x)} ${n(end.y)}`;
}
