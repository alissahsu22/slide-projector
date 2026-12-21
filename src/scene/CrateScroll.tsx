import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  clampScroll,
  crateOverflows,
  crateScroll,
  crateScrollActive,
  markSwiped,
  revealInCrate,
  scrollCrateBy,
  SWIPE_PX,
  takeCrateReveal,
  type CrateReveal,
} from '../experience/crateScroll';
import {
  CRATE,
  CRATE_MAGAZINE,
  crateRig,
  crateSlotCount,
  magazineCrateInner,
  SLOT_SPACING,
} from '../experience/layout';
import { prefersReducedMotion } from '../lib/motion';
import { getState } from '../state/store';

/** Screen gap kept between the crate's ends and the viewport edge. */
const EDGE_PX = 12;
/** A revealed tape stops this far inside the edge. */
const REVEAL_PX = 28;

const _p = new THREE.Vector3();

/** Crate-local x of slot `index`'s centre, the way the slots are laid out. */
function slotCenter(index: number, count: number): number {
  const inner = magazineCrateInner(count);
  return -inner.x / 2 + CRATE.padX + CRATE_MAGAZINE.thickness / 2 + index * SLOT_SPACING;
}

/** Screen x span of a crate-local x range, over the top of the row. */
function screenSpan(
  fromX: number,
  toX: number,
  camera: THREE.Camera,
  width: number,
): { left: number; right: number } | null {
  const cos = Math.cos(crateRig.ry);
  const sin = Math.sin(crateRig.ry);
  const y = crateRig.y + CRATE.floor + CRATE_MAGAZINE.height;
  const halfD = CRATE_MAGAZINE.depth / 2;
  let left = Infinity;
  let right = -Infinity;
  for (const x of [fromX, toX]) {
    for (const z of [-halfD, halfD]) {
      _p.set(crateRig.x + x * cos + z * sin, y, crateRig.z - x * sin + z * cos).project(camera);
      if (_p.z > 1) return null;
      const sx = (_p.x * 0.5 + 0.5) * width;
      left = Math.min(left, sx);
      right = Math.max(right, sx);
    }
  }
  return { left, right };
}

/** Screen pixels one world unit of pan moves the crate by. */
function pixelsPerUnit(camera: THREE.Camera, width: number): number {
  const y = crateRig.y + CRATE.floor;
  _p.set(crateRig.x, y, crateRig.z).project(camera);
  const a = _p.x;
  _p.set(crateRig.x + 0.1, y, crateRig.z).project(camera);
  return (Math.abs(_p.x - a) * 0.5 * width) / 0.1;
}

function revealTarget(
  reveal: CrateReveal,
  camera: THREE.Camera,
  width: number,
  ppu: number,
): number | null {
  const s = getState();
  const count = crateSlotCount(s.capacity, s.collectionIds.length);
  const index = reveal.kind === 'add' ? count - 1 : s.collectionIds.indexOf(reveal.id);
  if (index < 0) return null;
  const c = slotCenter(index, count);
  const half = CRATE_MAGAZINE.thickness / 2;
  const span = screenSpan(c - half, c + half, camera, width);
  if (!span) return null;
  if (span.left < REVEAL_PX) return crateScroll.x - (REVEAL_PX - span.left) / ppu;
  if (span.right > width - REVEAL_PX) return crateScroll.x + (span.right - (width - REVEAL_PX)) / ppu;
  return null;
}

/**
 * Lets a swipe slide the catalog shot along a crate that runs off the screen,
 * and pans a chosen tape (or Add tape) into view. CameraController adds
 * `crateScroll.x` to the shot.
 */
export function CrateScroll() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const getThree = useThree((s) => s.get);
  const seen = useRef<{ selected: string | null; arriving: string | null }>({
    selected: null,
    arriving: null,
  });

  useEffect(() => {
    const el = gl.domElement;
    let pointerId = -1;
    let startX = 0;
    let lastX = 0;
    let swiping = false;

    const onDown = (event: PointerEvent) => {
      if (pointerId !== -1 || !event.isPrimary) return;
      pointerId = event.pointerId;
      startX = lastX = event.clientX;
      swiping = false;
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      if (!crateScrollActive()) return;
      if (!swiping && Math.abs(event.clientX - startX) < SWIPE_PX) return;
      swiping = true;
      const { width } = getThree().size;
      const ppu = pixelsPerUnit(camera, width);
      if (ppu > 0 && crateOverflows()) scrollCrateBy(-(event.clientX - lastX) / ppu);
      lastX = event.clientX;
    };
    const onEnd = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      if (swiping) markSwiped();
      pointerId = -1;
      swiping = false;
    };

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onEnd);
    el.addEventListener('pointercancel', onEnd);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onEnd);
      el.removeEventListener('pointercancel', onEnd);
    };
  }, [gl, camera, getThree]);

  useFrame((state, delta) => {
    const { width } = state.size;
    if (!crateScrollActive()) {
      crateScroll.min = crateScroll.max = crateScroll.target = 0;
    } else {
      const s = getState();
      const count = crateSlotCount(s.capacity, s.collectionIds.length);
      const half = magazineCrateInner(count).x / 2 + CRATE.wall;
      const span = screenSpan(-half, half, state.camera, width);
      const ppu = pixelsPerUnit(state.camera, width);
      if (!span || !(ppu > 0) || span.right - span.left <= width - EDGE_PX * 2) {
        crateScroll.min = crateScroll.max = 0;
      } else {
        crateScroll.min = crateScroll.x - (EDGE_PX - span.left) / ppu;
        crateScroll.max = crateScroll.x + (span.right - (width - EDGE_PX)) / ppu;
      }
      // A newly chosen tape (arrows included) or a new tape landing pans into view.
      if (s.crateSelectedId !== seen.current.selected && s.crateSelectedId) {
        revealInCrate({ kind: 'tape', id: s.crateSelectedId });
      }
      if (s.arrivingId !== seen.current.arriving && s.arrivingId) {
        revealInCrate({ kind: 'tape', id: s.arrivingId });
      }
      seen.current = { selected: s.crateSelectedId, arriving: s.arrivingId };
      const reveal = takeCrateReveal();
      if (reveal && ppu > 0) {
        const goal = revealTarget(reveal, state.camera, width, ppu);
        if (goal !== null) crateScroll.target = goal;
      }
      crateScroll.target = clampScroll(crateScroll.target);
    }

    const k = prefersReducedMotion() ? 1 : 1 - Math.exp(-delta * 10);
    crateScroll.x += (crateScroll.target - crateScroll.x) * k;
    if (Math.abs(crateScroll.target - crateScroll.x) < 1e-5) crateScroll.x = crateScroll.target;
  }, -3);

  return null;
}
