import { Billboard } from '@react-three/drei';
import gsap from 'gsap';
import { useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * PLAY / EDIT are real HTML buttons (ui/TapeActions). This is only where they
 * sit: two invisible key-sized planes that pop up off the chosen tape and face
 * the camera. PlayAnchor projects them every frame and the buttons follow, so
 * they keep the pop and the size the keys always had.
 */
const BTN_W = 0.092;
const BTN_H = 0.028;
const BTN_GAP = 0.008;
/** World-up clearance from the magazine’s top edge to the bottom of the buttons. */
const POP_ABOVE = 0.03;
const TUCK_INTO = 0.014;
/** Sit the bar above the pivot so it grows up, not down over the spines. */
const BAR_LIFT = BTN_H / 2;

const noRaycast = () => null;

function Anchor({ action, x }: { action: 'PLAY' | 'EDIT'; x: number }) {
  return (
    <group userData={{ action }} position={[x, BAR_LIFT, 0]}>
      <mesh visible={false} raycast={noRaycast}>
        <planeGeometry args={[BTN_W, BTN_H]} />
        <meshBasicMaterial />
      </mesh>
    </group>
  );
}

type Props = {
  trayW: number;
  trayH: number;
  selected: boolean;
  showEdit: boolean;
};

export function MagazineActions({ trayW, trayH, selected, showEdit }: Props) {
  const root = useRef<THREE.Group>(null);

  useLayoutEffect(() => {
    const g = root.current;
    if (!g || !selected) return;
    g.position.set(trayW / 2 - TUCK_INTO, trayH / 2, 0);
    g.scale.setScalar(0.18);
    const tl = gsap.timeline();
    tl.to(g.position, { x: trayW / 2 + POP_ABOVE, duration: 0.42, ease: 'back.out(1.7)' }, 0);
    tl.to(g.scale, { x: 1, y: 1, z: 1, duration: 0.42, ease: 'back.out(1.8)' }, 0);
    return () => {
      tl.kill();
    };
  }, [selected, trayW, trayH]);

  // Gone the moment the selection moves on, so only one pair is ever up.
  if (!selected) return null;

  const playX = showEdit ? -(BTN_W + BTN_GAP) / 2 : 0;
  const editX = (BTN_W + BTN_GAP) / 2;

  return (
    <group ref={root} position={[trayW / 2 - TUCK_INTO, trayH / 2, 0]} scale={0.18}>
      <Billboard follow>
        <Anchor action="PLAY" x={playX} />
        {showEdit && <Anchor action="EDIT" x={editX} />}
      </Billboard>
    </group>
  );
}
