import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { CityBuilding } from "@/lib/city";
import { scenePalette } from "@/lib/palette";
import type { Position } from "./types";

interface FogVolumesProps {
  buildings: CityBuilding[];
  positions: Map<string, Position>;
  visible: boolean;
  reducedMotion: boolean;
}

const fogStyle = {
  light: { scale: [2.4, 0.9, 2.2] as Position, opacity: 0.13, color: scenePalette.fogLight },
  thick: { scale: [3.1, 1.3, 2.8] as Position, opacity: 0.22, color: scenePalette.fogThick },
};

export function FogVolumes({ buildings, positions, visible, reducedMotion }: FogVolumesProps) {
  if (!visible) return null;

  return (
    <group renderOrder={-1}>
      {buildings.flatMap((building) => {
        const density = building.lastTouched?.fog;
        const position = positions.get(building.id);
        return density && density !== "none" && position
          ? [<FogVolume key={building.id} density={density} position={position} reducedMotion={reducedMotion} />]
          : [];
      })}
    </group>
  );
}

function FogVolume({ density, position, reducedMotion }: {
  density: "light" | "thick";
  position: Position;
  reducedMotion: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const elapsed = useRef(0);
  const style = fogStyle[density];

  useFrame((_, delta) => {
    if (!group.current || reducedMotion) return;
    elapsed.current += delta;
    group.current.position.y = 0.86 + Math.sin(elapsed.current * 0.36 + position[0]) * 0.12;
    group.current.rotation.y = Math.sin(elapsed.current * 0.16 + position[2]) * 0.08;
  });

  return (
    <group ref={group} position={[position[0], 0.86, position[2]]}>
      <mesh scale={style.scale} renderOrder={-1}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshBasicMaterial color={style.color} transparent opacity={style.opacity} depthWrite={false} />
      </mesh>
    </group>
  );
}
