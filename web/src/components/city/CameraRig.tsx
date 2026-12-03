import { useEffect, useRef } from "react";
import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { CAMERA_DEPTH_RATIO, CAMERA_HEIGHT_RATIO } from "./layout";
import type { CameraFocus, Position } from "./types";

interface CameraRigProps {
  focus: CameraFocus;
  reducedMotion: boolean;
  leftOverlayOpen: boolean;
}

const LEFT_OVERLAY_TARGET_OFFSET = -5.5;

export function CameraRig({ focus, reducedMotion, leftOverlayOpen }: CameraRigProps) {
  const { camera } = useThree();
  const controls = useRef<OrbitControlsImpl | null>(null);
  const activeFocus = useRef(focus);
  const following = useRef(true);

  useEffect(() => {
    activeFocus.current = focus;
    following.current = true;
  }, [focus]);

  useEffect(() => {
    following.current = true;
  }, [leftOverlayOpen]);

  useFrame((_, delta) => {
    if (!following.current) return;

    const { position, distance, adjustForLeftOverlay } = activeFocus.current;
    const [focusX, y, z] = position;
    // Standard camera focuses leave space for the explainer; search framing supplies its own free-area target.
    const x = focusX + (leftOverlayOpen && adjustForLeftOverlay !== false ? LEFT_OVERLAY_TARGET_OFFSET : 0);
    const cameraPosition: Position = [
      x,
      y + distance * CAMERA_HEIGHT_RATIO,
      z + distance * CAMERA_DEPTH_RATIO,
    ];

    if (reducedMotion) {
      camera.position.set(...cameraPosition);
      controls.current?.target.set(x, y, z);
    } else {
      camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraPosition[0], 4.8, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, cameraPosition[1], 4.8, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, cameraPosition[2], 4.8, delta);
      controls.current?.target.set(
        THREE.MathUtils.damp(controls.current.target.x, x, 5, delta),
        THREE.MathUtils.damp(controls.current.target.y, y, 5, delta),
        THREE.MathUtils.damp(controls.current.target.z, z, 5, delta),
      );
    }

    controls.current?.update();
  });

  return (
    <OrbitControls
      ref={controls}
      enablePan={false}
      enableDamping={!reducedMotion}
      dampingFactor={0.08}
      minDistance={14}
      maxDistance={180}
      minPolarAngle={Math.PI / 7}
      maxPolarAngle={Math.PI / 2.45}
      target={[0, 0, -1]}
      onStart={() => {
        following.current = false;
      }}
    />
  );
}
