import { useRef } from "react";
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import type { CityData } from "@/lib/city";
import type { LabelPlacement } from "@/lib/label-collision";
import type { InspectorSelection } from "../GhostPanel";
import type { Position } from "./types";
import { scenePalette } from "@/lib/palette";

const crewColors: Record<string, string> = {
  Chief: scenePalette.roofAgent,
  Scout: scenePalette.roofMcp,
  Builder: scenePalette.roofSpec,
  Keeper: scenePalette.roofSkill,
};

export function Crew({
  crew,
  selection,
  labelsVisible,
  labelLayout,
  markerVisible,
  dimmedIds,
  reducedMotion,
  onSelect,
  onLabelHover,
  onLabelFocus,
}: {
  crew: CityData["crew"];
  selection: InspectorSelection | null;
  labelsVisible: boolean;
  labelLayout: ReadonlyMap<string, LabelPlacement>;
  markerVisible: ReadonlyMap<string, boolean>;
  dimmedIds: Set<string>;
  reducedMotion: boolean;
  onSelect: (selection: InspectorSelection) => void;
  onLabelHover: (id: string | null) => void;
  onLabelFocus: (id: string) => void;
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
          labelPlacement={labelLayout.get(`crew:${member.id}`)}
          markerVisible={markerVisible.get(`marker:crew:${member.id}`) === true}
          reducedMotion={reducedMotion}
          onSelect={() => onSelect({ type: "crew", id: member.id })}
          onLabelHover={(hovered) => onLabelHover(hovered ? `crew:${member.id}` : null)}
          onLabelFocus={() => onLabelFocus(`crew:${member.id}`)}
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
  labelPlacement,
  markerVisible,
  reducedMotion,
  onSelect,
  onLabelHover,
  onLabelFocus,
}: {
  member: CityData["crew"][number];
  position: Position;
  selected: boolean;
  dimmed: boolean;
  labelsVisible: boolean;
  labelPlacement?: LabelPlacement;
  markerVisible: boolean;
  reducedMotion: boolean;
  onSelect: () => void;
  onLabelHover: (hovered: boolean) => void;
  onLabelFocus: () => void;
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
      onPointerOver={() => onLabelHover(true)}
      onPointerOut={() => onLabelHover(false)}
    >
      <mesh castShadow position={[0, 0.85, 0]}>
        <coneGeometry args={[0.38, 1.25, 10]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 1.62, 0]}>
        <sphereGeometry args={[0.31, 12, 12]} />
        <meshStandardMaterial color={scenePalette.wallLight} />
      </mesh>
      <mesh position={[0, 1.96, 0]}>
        <coneGeometry args={[0.24, 0.4, 5]} />
        <meshStandardMaterial color={member.id === "Chief" ? scenePalette.roofAgent : color} />
      </mesh>
      {member.id === "Scout" ? <ScoutWings /> : null}
      {dimmed ? <mesh position={[0, 1.15, 0]}><sphereGeometry args={[1, 16, 12]} /><meshBasicMaterial color={scenePalette.dimOverlay} transparent opacity={0.26} depthWrite={false} /></mesh> : null}
      {selected ? <SelectionRing /> : null}
      {labelsVisible && labelPlacement?.visible ? <CrewLabel name={member.id} offset={labelPlacement.offset} /> : null}
      {labelsVisible && markerVisible ? (
        <CrewMarker name={member.id} onFocus={onLabelFocus} />
      ) : null}
    </group>
  );
}

function ScoutWings() {
  return (
    <>
      <mesh position={[-0.48, 1.55, 0]} rotation={[0, 0, 0.35]}>
        <boxGeometry args={[0.7, 0.07, 0.35]} />
        <meshStandardMaterial color={scenePalette.ghostGlow} />
      </mesh>
      <mesh position={[0.48, 1.55, 0]} rotation={[0, 0, -0.35]}>
        <boxGeometry args={[0.7, 0.07, 0.35]} />
        <meshStandardMaterial color={scenePalette.ghostGlow} />
      </mesh>
    </>
  );
}

function SelectionRing() {
  return (
    <mesh position={[0, 0.19, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.62, 0.8, 24]} />
      <meshBasicMaterial color={scenePalette.pumpkin} />
    </mesh>
  );
}

function CrewLabel({ name, offset }: { name: string; offset: { x: number; y: number } }) {
  return (
    <Html center position={[0, 2.55, 0]} zIndexRange={[20, 0]}>
      <div
        className="cityLabel crewLabel"
        aria-hidden="true"
        style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      >
        {name}
      </div>
    </Html>
  );
}

function CrewMarker({ name, onFocus }: { name: string; onFocus: () => void }) {
  return (
    <Html center position={[0, 2.18, 0]} zIndexRange={[20, 0]}>
      <button
        className="labelMarker"
        type="button"
        aria-label={`Show ${name} label`}
        onFocus={onFocus}
        onClick={(event) => {
          event.stopPropagation();
          onFocus();
        }}
      />
    </Html>
  );
}
