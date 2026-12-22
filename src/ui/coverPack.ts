/** Radius of the tape wound on each hub, spilled out and wound back in. */
export const SPILLED = 74;
const WOUND = 100;

export function coverPackRadius(reeled: number): number {
  return Math.sqrt(SPILLED ** 2 + (WOUND ** 2 - SPILLED ** 2) * reeled);
}
