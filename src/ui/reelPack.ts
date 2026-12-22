const PACK_MIN = 22;
const PACK_MAX = 47;

/** Tape wound on a reel covers area, so the radius grows with its square root. */
export function packRadius(amount: number): number {
  const t = Math.min(1, Math.max(0, amount));
  return Math.sqrt(PACK_MIN ** 2 + (PACK_MAX ** 2 - PACK_MIN ** 2) * t);
}
