import { useTexture } from '@react-three/drei';
import { useLayoutEffect } from 'react';
import * as THREE from 'three';
import { ROOM_D, ROOM_HALF_W, ROOM_MID_Z, ROOM_W } from './roomDims';
import { publicUrl } from '../lib/publicUrl';

/**
 * Baked from the scanned rug (models-src/carpet.glb) by scripts/bake-carpet.mjs:
 * its colour, and a normal map holding both the tufted pile and the scan's own
 * fine normals. A flat plane with these reads the same across a dim bedroom at a
 * fraction of the scan's 58k triangles.
 */
const COLOR_URL = publicUrl('carpet-color.webp');
const NORMAL_URL = publicUrl('carpet-normal.webp');
/** Olive moss sampled from the reference — lifted a little so the grey pile doesn't crush. */
const CARPET_GREEN = new THREE.Color('#5c6828');
/** Median height of the scanned pile, so furniture legs still sink into it. */
const PILE_TOP = 0.083;

useTexture.preload([COLOR_URL, NORMAL_URL]);

export function Carpet() {
  const [map, normalMap] = useTexture([COLOR_URL, NORMAL_URL]);

  useLayoutEffect(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    normalMap.anisotropy = 8;
    map.needsUpdate = true;
    normalMap.needsUpdate = true;
  }, [map, normalMap]);

  return (
    <mesh
      position={[-ROOM_HALF_W + ROOM_W / 2, PILE_TOP, ROOM_MID_Z]}
      rotation={[-Math.PI / 2, 0, 0]}
      receiveShadow
    >
      <planeGeometry args={[ROOM_W, ROOM_D]} />
      <meshStandardMaterial
        map={map}
        normalMap={normalMap}
        color={CARPET_GREEN}
        roughness={0.97}
        metalness={0}
      />
    </mesh>
  );
}
