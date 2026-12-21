import type { GuideRect } from './guideAnchor';

export type ActionTarget = 'PLAY' | 'EDIT' | 'ADD';

const rects: Record<ActionTarget, GuideRect | null> = { PLAY: null, EDIT: null, ADD: null };

/**
 * Screen rects of the chosen tape's PLAY / EDIT keys and the crate's Add tape
 * card, written every frame by PlayAnchor so the HTML buttons can sit on them.
 */
export function setActionTarget(action: ActionTarget, next: GuideRect | null): void {
  rects[action] = next;
}

export function getActionTarget(action: ActionTarget): GuideRect | null {
  return rects[action];
}

/**
 * The crate's idle timeout must not take the tape out from under someone who
 * is on its PLAY / EDIT keys, by keyboard or by pointer.
 */
export function isTapeActionActive(): boolean {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active.hasAttribute('data-tape-action')) return true;
  return Boolean(document.querySelector('[data-tape-action]:hover'));
}
