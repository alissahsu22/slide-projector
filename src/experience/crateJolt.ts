import gsap from 'gsap';
import { getState } from '../state/store';
import { crateRig, restCratePose } from './layout';

/**
 * The knock the crate takes when a tape drops in. The tapes standing in it
 * follow `crateRig` a beat behind, so they rattle on their own.
 */
export function joltCrate(): void {
  // While curating, the crate's height belongs to its flight.
  if (getState().curationBusy || getState().mode === 'CURATING') return;
  const { y } = restCratePose();
  gsap
    .timeline()
    .to(crateRig, { y: y + 0.012, duration: 0.09, ease: 'power2.out' })
    .to(crateRig, { y, duration: 0.11, ease: 'power2.in' })
    .to(crateRig, { y: y + 0.003, duration: 0.05, ease: 'power2.out' })
    .to(crateRig, { y, duration: 0.06, ease: 'power2.in' });
}
