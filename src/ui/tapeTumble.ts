export type Pose = { x: number; y: number; deg: number };

function about(px: number, py: number, x: number, y: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  const dx = x - px;
  const dy = y - py;
  return {
    x: px + dx * Math.cos(a) - dy * Math.sin(a),
    y: py + dx * Math.sin(a) + dy * Math.cos(a),
  };
}

/**
 * Where a `w` × `h` box's centre is once it has tipped `deg` clockwise along a
 * floor, the way a cube goes over: around its bottom right corner for the first
 * quarter turn, then around the corner that lands there for the next.
 */
export function tipPose(deg: number, w: number, h: number): Pose {
  const first = Math.min(deg, 90);
  const a = about(w / 2, h / 2, 0, 0, first);
  if (deg <= 90) return { ...a, deg };
  const b = about(a.x + h / 2, a.y + w / 2, a.x, a.y, deg - 90);
  return { ...b, deg };
}

/**
 * Set while the opening cassette is falling out of view, so the new-tape screen
 * knows to drop its cassette in from above instead of just fading up.
 */
let dropping = false;

export function setTapeDropping(value: boolean): void {
  dropping = value;
}

export function isTapeDropping(): boolean {
  return dropping;
}
