import { useRef } from "react";
import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import type { CityData } from "@/lib/city";
import type { InspectorSelection } from "../GhostPanel";
import type { Position } from "./types";

const crewColors: Record<string, string> = {
  Chief: "#6f5aca",
  Scout: "#55bfe5",
  Builder: "#f17e8e",
  Keeper: "#5bc89b",
};

export function Crew({
  crew,
  selection,
  labelsVisible,
  dimmedIds,
  reducedMotion,
  onSelect,
}: {
  crew: CityData["crew"];
  selection: InspectorSelection | null;
  labelsVisible: boolean;
  dimmedIds: Set<string>;
  reducedMotion: boolean;
  onSelect: (selection: InspectorSelection) => void;
}) {
  return (
    <>
      {crew.map((member, index) => (
        <CrewCharacter
          key={member.id}
          member={member}
          position={[-2.4 + (index % 2) * 4.8, 0.28, -5 + Math.floor(index / 2) * 2.1]}
          selected={selection?.type === "crew" && selection.id === member.id}
          dimmed={dimmedIds.has(member.id)}
          labelsVisible={labelsVisible}
          reducedMotion={reducedMotion}
          onSelect={() => onSelect({ type: "crew", id: member.id })}
        />
      ))}
    </>
  );
}

function CrewCharacter({
  member,
  position,
  selected,
  dimmed,
  labelsVisible,
  reducedMotion,
  onSelect,
}: {
  member: CityData["crew"][number];
  position: Position;
  selected: boolean;
  dimmed: boolean;
  labelsVisible: boolean;
  reducedMotion: boolean;
  onSelect: () => void;
}) {
  const group = useRef<THREE.Group>(null);
  const elapsed = useRef(0);
  const color = crewColors[member.id];

  useFrame((_, delta) => {
    if (!group.current) return;
    elapsed.current += delta;
    const bob = reducedMotion ? 0 : Math.sin(elapsed.current * 2 + position[0]) * 0.06;
    group.current.position.y = position[1] + bob;
  });

  return (
    <group
      ref={group}
      position={position}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
    >
      <mesh castShadow position={[0, 0.85, 0]}>
        <coneGeometry args={[0.38, 1.25, 10]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 1.62, 0]}>
        <sphereGeometry args={[0.31, 12, 12]} />
        <meshStandardMaterial color="#fdf5e8" />
      </mesh>
      <mesh position={[0, 1.96, 0]}>
        <coneGeometry args={[0.24, 0.4, 5]} />
        <meshStandardMaterial color={member.id === "Chief" ? "#4a385f" : color} />
      </mesh>
      {member.id === "Scout" ? <ScoutWings /> : null}
      {dimmed ? <mesh position={[0, 1.15, 0]}><sphereGeometry args={[1, 16, 12]} /><meshBasicMaterial color="#233042" transparent opacity={0.26} depthWrite={false} /></mesh> : null}
      {selected ? <SelectionRing /> : null}
      {labelsVisible ? <CrewLabel name={member.id} /> : null}
    </group>
  );
}

function ScoutWings() {
  return (
    <>
      <mesh position={[-0.48, 1.55, 0]} rotation={[0, 0, 0.35]}>
        <boxGeometry args={[0.7, 0.07, 0.35]} />
        <meshStandardMaterial color="#8ddff0" />
      </mesh>
      <mesh position={[0.48, 1.55, 0]} rotation={[0, 0, -0.35]}>
        <boxGeometry args={[0.7, 0.07, 0.35]} />
        <meshStandardMaterial color="#8ddff0" />
      </mesh>
    </>
  );
}

function SelectionRing() {
  return (
    <mesh position={[0, 0.19, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.62, 0.8, 24]} />
      <meshBasicMaterial color="#ffe46d" />
    </mesh>
  );
}

function CrewLabel({ name }: { name: string }) {
  return (
    <Text
      position={[0, 2.35, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      anchorX="center"
      anchorY="middle"
      color="#2e1d3d"
      fontSize={0.18}
      outlineWidth={0.035}
      outlineColor="#f7df94"
    >
      {name}
    </Text>
  );
}
