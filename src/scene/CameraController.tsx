import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useLayoutEffect, useRef } from 'react';
import { PerspectiveCamera, Vector3, type Camera } from 'three';
import {
  CRATE,
  CRATE_MAGAZINE,
  crateRig,
  crateMagazineWorld,
  crateSlotCount,
  fitPoseToAspect,
  getCatalogCam,
  MAGAZINE_HOVER_LIFT,
  type CameraPose,
} from '../experience/layout';
import { crateScroll } from '../experience/crateScroll';
import { sceneApi } from '../experience/sceneApi';
import { getPlaybackCam } from '../experience/playbackFrame';
import { cameraFit, cameraFollow, cameraRig } from '../experience/visuals';
import { prefersReducedMotion } from '../lib/motion';
import type { ExperienceMode } from '../types/collection';
import gsap from 'gsap';
import { getState, useExperience } from '../state/store';

const FOLLOW = {
  ox: 0.12,
  oy: 0.07,
  oz: 0.14,
  posLag: 0.11,
  lookLag: 0.16,
};

const _followPos = new Vector3();
const _keyTop = new Vector3();

/**
 * How far a chosen tape's PLAY key tops out above the tape: the pop, the key and
 * the chosen tape's lift and tilt. Measured against the rendered key.
 */
const KEY_ABOVE = 0.05;
/** Half the width of a PLAY + EDIT pair, so a key that overhangs its tape counts. */
const KEYS_HALF_W = 0.016;
/** Screen gap kept between the toolbar's bottom edge and a PLAY key. */
const TOOLBAR_GAP_PX = 10;

/**
 * Pixels the crate's PLAY keys would sit under the toolbar. Short landscape
 * phones stretch the toolbar across the top of a frame that is only ~320px
 * tall, right where a chosen tape's key pops up. Measured from the lens
 * without any shift, over the slots that hold tapes.
 */
function toolbarOverlap(camera: Camera, width: number, height: number, shift: number): number {
  const s = getState();
  const tapes = s.collectionIds.length;
  if (!tapes) return 0;
  const bar = document.querySelector('.top-bar')?.getBoundingClientRect();
  if (!bar || bar.height === 0) return 0;
  const count = crateSlotCount(s.capacity, tapes);
  const first = crateMagazineWorld(0, count);
  const last = crateMagazineWorld(tapes - 1, count);
  const y = crateRig.y + CRATE.floor + CRATE_MAGAZINE.height + MAGAZINE_HOVER_LIFT + KEY_ABOVE;
  const cos = Math.cos(crateRig.ry);
  const sin = Math.sin(crateRig.ry);
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  for (const [tape, dx] of [
    [first, -KEYS_HALF_W],
    [last, KEYS_HALF_W],
  ] as const) {
    _keyTop.set(tape.x + dx * cos, y, tape.z - dx * sin).project(camera);
    if (_keyTop.z > 1) return 0;
    const sx = (_keyTop.x * 0.5 + 0.5) * width;
    left = Math.min(left, sx);
    right = Math.max(right, sx);
    top = Math.min(top, (-_keyTop.y * 0.5 + 0.5) * height - shift);
  }
  if (bar.right < left || bar.left > right) return 0;
  return Math.max(0, bar.bottom + TOOLBAR_GAP_PX - top);
}
const _blend: CameraPose = { px: 0, py: 0, pz: 0, tx: 0, ty: 0, tz: 0, fov: 40, minDolly: 0 };
const _goal: CameraPose = { ..._blend };

/** Mix the raw rig with its viewport-fitted version. `fit` 1 = fully fitted. */
function blendFit(raw: CameraPose, fitted: CameraPose, fit: number): CameraPose {
  if (fit >= 1) return fitted;
  const t = Math.max(0, fit);
  _blend.px = raw.px + (fitted.px - raw.px) * t;
  _blend.py = raw.py + (fitted.py - raw.py) * t;
  _blend.pz = raw.pz + (fitted.pz - raw.pz) * t;
  _blend.tx = raw.tx + (fitted.tx - raw.tx) * t;
  _blend.ty = raw.ty + (fitted.ty - raw.ty) * t;
  _blend.tz = raw.tz + (fitted.tz - raw.tz) * t;
  _blend.fov = raw.fov + (fitted.fov - raw.fov) * t;
  return _blend;
}

function isPlaybackFramed(mode: ExperienceMode): boolean {
  return (
    mode === 'PLAYING' || mode === 'PAUSED' || mode === 'CHANGING_SLIDE' || mode === 'REWINDING'
  );
}

/** Pulled-back three-quarter so the full room fits in frame. */
const ORBIT_OVERVIEW: CameraPose = {
  px: 4.6,
  py: 2.95,
  pz: 5.8,
  tx: 0.15,
  ty: 1.15,
  tz: -0.7,
  fov: 55,
  minDolly: 0,
};

export function CameraController() {
  const camera = useThree((s) => s.camera);
  // Read the size when a pose is applied rather than subscribing to it: a
  // resize must not snap the camera back to the catalog or overview shot.
  const getThree = useThree((s) => s.get);
  const lastFov = useRef(cameraRig.fov);
  // Lens shift (px) that slides the catalog shot down clear of the toolbar.
  const shift = useRef(0);
  const shiftApplied = useRef({ px: 0, width: 0, height: 0 });
  const orbitInspect = useExperience((s) => s.orbitInspect);

  const applyPose = useCallback(
    (pose: CameraPose, aspect: number, fit = 1, panX = 0) => {
      const fitted = blendFit(pose, fitPoseToAspect(pose, aspect), fit);
      // A sideways pan along the crate (CrateScroll) moves eye and target together.
      camera.position.set(fitted.px + panX, fitted.py, fitted.pz);
      camera.lookAt(fitted.tx + panX, fitted.ty, fitted.tz);
      if (camera instanceof PerspectiveCamera && Math.abs(fitted.fov - lastFov.current) > 0.01) {
        camera.fov = fitted.fov;
        camera.updateProjectionMatrix();
        lastFov.current = fitted.fov;
      }
    },
    [camera],
  );

  useLayoutEffect(() => {
    const pose = getCatalogCam();
    Object.assign(cameraRig, pose);
    const { width, height } = getThree().size;
    applyPose(pose, width / height);
  }, [applyPose, getThree]);

  useLayoutEffect(() => {
    if (!orbitInspect) return;
    const { width, height } = getThree().size;
    applyPose(ORBIT_OVERVIEW, width / height);
  }, [orbitInspect, applyPose, getThree]);

  /**
   * Shifts the image rather than moving the camera, so the authored shot keeps
   * its angle and the room just slides down the screen. Only the catalog shot
   * needs it; flights ease it out with the fit.
   */
  const clearToolbar = useCallback(
    (width: number, height: number, delta: number) => {
      if (!(camera instanceof PerspectiveCamera)) return;
      const s = getState();
      let target = 0;
      if (s.mode === 'CATALOG' && !s.orbitInspect && cameraFit.amount > 0) {
        camera.updateMatrixWorld();
        target = toolbarOverlap(camera, width, height, shiftApplied.current.px) * cameraFit.amount;
      }
      const k = prefersReducedMotion() ? 1 : 1 - Math.exp(-delta * 6);
      shift.current += (target - shift.current) * k;
      if (Math.abs(target - shift.current) < 0.25) shift.current = target;

      const applied = shiftApplied.current;
      const px = Math.round(shift.current * 4) / 4;
      if (px === applied.px && width === applied.width && height === applied.height) return;
      if (px > 0) camera.setViewOffset(width, height, 0, -px, width, height);
      else camera.clearViewOffset();
      shiftApplied.current = { px, width, height };
    },
    [camera],
  );

  useFrame((state, delta) => {
    if (getState().orbitInspect) {
      clearToolbar(state.size.width, state.size.height, delta);
      return;
    }

    if (cameraFollow.active && cameraFollow.id) {
      const handle = sceneApi.cartridges.get(cameraFollow.id);
      if (handle) {
        handle.group.getWorldPosition(_followPos);
        cameraRig.px += (_followPos.x + FOLLOW.ox - cameraRig.px) * FOLLOW.posLag;
        cameraRig.py += (_followPos.y + FOLLOW.oy - cameraRig.py) * FOLLOW.posLag;
        cameraRig.pz += (_followPos.z + FOLLOW.oz - cameraRig.pz) * FOLLOW.posLag;
        cameraRig.tx += (_followPos.x - cameraRig.tx) * FOLLOW.lookLag;
        cameraRig.ty += (_followPos.y + 0.02 - cameraRig.ty) * FOLLOW.lookLag;
        cameraRig.tz += (_followPos.z - cameraRig.tz) * FOLLOW.lookLag;
      }
    }

    // Playback keeps the memory framed as the window resizes or the next
    // memory has a different shape. Flights own the rig while they run.
    if (
      isPlaybackFramed(getState().mode) &&
      !cameraFollow.active &&
      !gsap.isTweening(cameraRig) &&
      !gsap.isTweening(cameraFit)
    ) {
      const goal = getPlaybackCam(state.size.width, state.size.height, _goal);
      const k = prefersReducedMotion() ? 1 : 1 - Math.exp(-delta * 4);
      cameraRig.px += (goal.px - cameraRig.px) * k;
      cameraRig.py += (goal.py - cameraRig.py) * k;
      cameraRig.pz += (goal.pz - cameraRig.pz) * k;
      cameraRig.tx += (goal.tx - cameraRig.tx) * k;
      cameraRig.ty += (goal.ty - cameraRig.ty) * k;
      cameraRig.tz += (goal.tz - cameraRig.tz) * k;
      cameraRig.fov += (goal.fov - cameraRig.fov) * k;
    }

    applyPose(cameraRig, state.size.width / state.size.height, cameraFit.amount, crateScroll.x);
    clearToolbar(state.size.width, state.size.height, delta);
  }, -2);

  if (!orbitInspect) return null;

  return (
    <OrbitControls
      makeDefault
      enableDamping
      dampingFactor={0.08}
      target={[ORBIT_OVERVIEW.tx, ORBIT_OVERVIEW.ty, ORBIT_OVERVIEW.tz]}
      minDistance={0.6}
      maxDistance={16}
      maxPolarAngle={Math.PI / 2 - 0.04}
    />
  );
}
