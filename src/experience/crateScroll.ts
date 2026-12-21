import { getState } from '../state/store';

/**
 * Sideways pan of the catalog shot, in world units along the crate. The crate
 * is framed for as many tapes as the viewport's capacity, but a phone can still
 * hold more (curated on a wider screen, or a new tape filed into a full crate),
 * so when the row runs off the screen a swipe slides the shot along it.
 *
 * `min` / `max` are refitted every frame from where the crate's ends land on
 * screen; both are 0 when the whole row already fits.
 */
export const crateScroll = { x: 0, target: 0, min: 0, max: 0 };

/** A press has to travel this far sideways before it counts as a swipe. */
export const SWIPE_PX = 10;
/** How long after a swipe ends its click is still ignored. */
const SWIPE_CLICK_MS = 400;

let swipedAt = -Infinity;

export function markSwiped(): void {
  swipedAt = performance.now();
}

/** True for the click that ends a swipe, so a swipe never chooses a tape. */
export function swipedRecently(): boolean {
  return performance.now() - swipedAt < SWIPE_CLICK_MS;
}

export function crateOverflows(): boolean {
  return crateScroll.max - crateScroll.min > 1e-4;
}

/** Only the resting catalog shot scrolls; every other shot pans back to centre. */
export function crateScrollActive(): boolean {
  const s = getState();
  return s.mode === 'CATALOG' && !s.orbitInspect && !s.insertedId && !s.selectedCollectionId;
}

export function scrollCrateBy(world: number): void {
  crateScroll.target = clampScroll(crateScroll.target + world);
}

export function clampScroll(value: number): number {
  return Math.min(crateScroll.max, Math.max(crateScroll.min, value));
}

export type CrateReveal = { kind: 'tape'; id: string } | { kind: 'add' };

let pendingReveal: CrateReveal | null = null;

/** Bring a tape (or the Add tape card) into view on the next frame. */
export function revealInCrate(reveal: CrateReveal): void {
  pendingReveal = reveal;
}

export function takeCrateReveal(): CrateReveal | null {
  const next = pendingReveal;
  pendingReveal = null;
  return next;
}
