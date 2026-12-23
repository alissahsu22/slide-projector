import { ContactShadows } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Suspense, useEffect, useState } from 'react';
import * as THREE from 'three';
import { swipedRecently } from '../experience/crateScroll';
import { exitCuration } from '../experience/curation';
import { dragReleasedRecently } from '../experience/drag';
import { CATALOG_CAM, fitPoseToAspect, TABLE_TOP } from '../experience/layout';
import { getState, setCrateSelected, useExperience } from '../state/store';
import { ExperienceFrame } from '../ui/SceneFallback';
import { canUseWebGL, markSceneReady, markWebGLFailed, useSceneReady } from '../ui/sceneStatus';
import { CameraController } from './CameraController';
import { CartridgeCrate } from './CartridgeCrate';
import { CrateScroll } from './CrateScroll';
import { Cartridges } from './Cartridges';
import { DragController } from './DragController';
import { GuideAnchor, PlayAnchor } from './GuideAnchor';
import { LightingController } from './LightingController';
import { ProjectionScreen } from './ProjectionScreen';
import { Projector } from './Projector';
import { Room } from './Room';
import { VoidMist } from './VoidMist';

/** Long enough for late textures and the camera to settle before the room rests. */
const REST_AFTER_MS = 1500;

/**
 * True while a full-screen cover is over the loaded room. Rendering it, and
 * blurring it again, on every frame would fight the cassette's animation.
 */
function useRoomResting(): boolean {
  const covered = useExperience((s) => !s.entered || s.createOpen);
  const ready = useSceneReady();
  const [resting, setResting] = useState(false);
  useEffect(() => {
    if (!covered || !ready) return;
    const timer = window.setTimeout(() => setResting(true), REST_AFTER_MS);
    return () => {
      window.clearTimeout(timer);
      setResting(false);
    };
  }, [covered, ready]);
  return resting && covered;
}

/** Mounts only once everything in its Suspense boundary has loaded. */
function SceneReady() {
  useEffect(() => markSceneReady(), []);
  return null;
}

export function Experience() {
  const [failed, setFailed] = useState(() => {
    const bad = !canUseWebGL();
    if (bad) markWebGLFailed();
    return bad;
  });

  const resting = useRoomResting();

  return (
    <ExperienceFrame
      failed={failed}
      onFail={() => {
        markWebGLFailed();
        setFailed(true);
      }}
    >
    <Canvas
      frameloop={resting ? 'demand' : 'always'}
      shadows="soft"
      dpr={[1, 1.6]}
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.0,
        powerPreference: 'high-performance',
      }}
      camera={{
        position: [CATALOG_CAM.px, CATALOG_CAM.py, CATALOG_CAM.pz],
        fov: CATALOG_CAM.fov,
        near: 0.05,
        far: 50,
      }}
      onCreated={({ camera, gl, size }) => {
        const pose = fitPoseToAspect(CATALOG_CAM, size.width / size.height);
        camera.position.set(pose.px, pose.py, pose.pz);
        camera.lookAt(pose.tx, pose.ty, pose.tz);
        if (camera instanceof THREE.PerspectiveCamera) {
          camera.fov = pose.fov;
          camera.updateProjectionMatrix();
        }
        gl.shadowMap.type = THREE.PCFSoftShadowMap;
        gl.domElement.addEventListener('webglcontextlost', (event) => {
          event.preventDefault();
          markWebGLFailed();
          setFailed(true);
        });
      }}
      onPointerMissed={() => {
        if (getState().mode === 'CURATING') {
          // A drop that lands on nothing is a cancelled drag, not a request to
          // put the crate back on the desk.
          if (!dragReleasedRecently()) void exitCuration();
          return;
        }
        // The click that ends a swipe along the crate isn't a click on nothing.
        if (swipedRecently()) return;
        setCrateSelected(null);
      }}
    >
      <color attach="background" args={['#0b0908']} />
      <fog attach="fog" args={['#0b0908', 16, 32]} />
      <CameraController />
      <GuideAnchor />
      <PlayAnchor />
      <CrateScroll />
      <DragController />
      <LightingController />
      <Room />
      <VoidMist />
      <Suspense fallback={null}>
        <Projector />
        <Cartridges />
        <CartridgeCrate />
        <SceneReady />
      </Suspense>
      <ProjectionScreen />
      <ContactShadows
        position={[0.25, TABLE_TOP + 0.001, 0.12]}
        opacity={0.34}
        scale={4.2}
        blur={3.4}
        far={0.8}
        resolution={128}
        smooth={false}
        color="#2a1608"
      />
    </Canvas>
    </ExperienceFrame>
  );
}
