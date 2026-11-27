import { useMemo, useRef } from "react";
import { Html, Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { CityBuilding, CityData } from "@/lib/city";
import { districtById } from "@/lib/city";
import type { Ghost } from "@/lib/ghost";
import type { InspectorSelection } from "../GhostPanel";
import { expectedDistrict, ghostPosition, hostForGhost } from "./layout";
import type { Flight, Position } from "./types";

const ghostTypeColor: Record<Ghost["type"], string> = {
  decision: "#ff7c69",
  "stale-task": "#9c8bea",
};

interface GhostsProps {
  ghosts: Ghost[];
  city: CityData;
  positions: Map<string, Position>;
  selection: InspectorSelection | null;
  labelsVisible: boolean;
  flights: Flight[];
  reducedMotion: boolean;
  onSelect: (selection: InspectorSelection) => void;
}

export function Ghosts({
  ghosts,
  city,
  positions,
  selection,
  labelsVisible,
  flights,
  reducedMotion,
  onSelect,
}: GhostsProps) {
  const flightByGhost = useMemo(
    () => new Map(flights.map((flight) => [flight.ghostId, flight])),
    [flights],
  );
  const visibleGhosts = ghosts.filter(
    (ghost) => ghost.status === "open" || ghost.status === "buried",
  );

  return (
    <>
      {visibleGhosts.map((ghost, index) => (
        <GhostMarker
          key={ghost.id}
          ghost={ghost}
          position={ghostPosition(ghost, city.buildings, positions, ghosts)}
          labelOffset={ghostLabelOffset(index)}
          selected={selection?.type === "ghost" && selection.id === ghost.id}
          labelsVisible={labelsVisible}
          reducedMotion={reducedMotion}
          flight={flightByGhost.get(ghost.id)}
          onSelect={() => onSelect({ type: "ghost", id: ghost.id })}
        />
      ))}
      <GateTethers ghosts={ghosts} city={city} positions={positions} />
      <BurstRing flights={flights} />
    </>
  );
}

function ghostLabelOffset(index: number): Position {
  return [((index % 3) - 1) * 0.95, Math.floor(index / 3) * 0.48, 0];
}

function GhostMarker({
  ghost,
  position,
  labelOffset,
  selected,
  labelsVisible,
  reducedMotion,
  flight,
  onSelect,
}: {
  ghost: Ghost;
  position: Position;
  labelOffset: Position;
  selected: boolean;
  labelsVisible: boolean;
  reducedMotion: boolean;
  flight?: Flight;
  onSelect: () => void;
}) {
  const group = useRef<THREE.Group>(null);
  const elapsed = useRef(0);

  useFrame((_, delta) => {
    if (!group.current) return;

    elapsed.current += delta;
    if (flight) {
      const progress = Math.min(1, (performance.now() - flight.startedAt) / flight.duration);
      const eased = 1 - (1 - progress) ** 3;
      const arcHeight = flight.action === "bury" || flight.action === "revive" ? 6 : 3;

      group.current.position.set(
        THREE.MathUtils.lerp(flight.from[0], flight.to[0], eased),
        THREE.MathUtils.lerp(flight.from[1], flight.to[1], eased) + Math.sin(progress * Math.PI) * arcHeight,
        THREE.MathUtils.lerp(flight.from[2], flight.to[2], eased),
      );
      group.current.rotation.y = progress * Math.PI * 4;
      group.current.scale.setScalar(
        ["approve", "exorcise"].includes(flight.action) ? Math.max(0.05, 1 - eased) : 1,
      );
      return;
    }

    const bob =
      !reducedMotion && ghost.status === "open"
        ? Math.sin(elapsed.current * 2.5 + position[0]) * 0.13
        : 0;

    group.current.position.set(position[0], position[1] + bob, position[2]);
    group.current.rotation.y =
      !reducedMotion && ghost.status === "open"
        ? Math.sin(elapsed.current + position[2]) * 0.18
        : 0;
    group.current.scale.setScalar(ghost.status === "buried" ? 0.72 : 1);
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
      <GhostBody color={ghostTypeColor[ghost.type]} selected={selected} />
      {selected && !flight ? <GhostSelectionRing /> : null}
      {labelsVisible && !flight ? <GhostLabel ghost={ghost} offset={labelOffset} /> : null}
    </group>
  );
}

function GhostBody({ color, selected }: { color: string; selected: boolean }) {
  return (
    <group scale={1.7}>
      <mesh castShadow position={[0, 0.42, 0]} scale={[0.72, 0.92, 0.54]}>
        <sphereGeometry args={[0.72, 20, 16]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={selected ? 0.72 : 0.25}
        />
      </mesh>
      {[-0.42, -0.21, 0, 0.21, 0.42].map((x, index) => (
        <mesh key={x} castShadow position={[x, -0.13 - (index % 2) * 0.06, 0]}>
          <sphereGeometry args={[0.22, 12, 10]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.2} />
        </mesh>
      ))}
      {[-0.2, 0.2].map((x) => (
        <mesh key={x} position={[x, 0.58, 0.5]} scale={[1, 1.35, 0.7]}>
          <sphereGeometry args={[0.095, 10, 10]} />
          <meshBasicMaterial color="#202438" />
        </mesh>
      ))}
      <mesh position={[0, 0.23, 0.53]} scale={[1.2, 0.55, 0.6]}>
        <sphereGeometry args={[0.1, 10, 10]} />
        <meshBasicMaterial color="#202438" />
      </mesh>
    </group>
  );
}

function GhostSelectionRing() {
  return (
    <mesh position={[0, -1.45, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[1.3, 1.58, 32]} />
      <meshBasicMaterial color="#ffe46d" />
    </mesh>
  );
}

function GhostLabel({ ghost, offset }: { ghost: Ghost; offset: Position }) {
  const source = ghost.source.split("/").slice(-1)[0] ?? ghost.source;

  return (
    <Html
      center
      position={[offset[0], 4.45 + offset[1], offset[2]]}
      zIndexRange={[20, 0]}
    >
      <div className="cityLabel ghostLabel" aria-hidden="true">
        <strong>{ghost.id}</strong>
        <span>{source}</span>
      </div>
    </Html>
  );
}

function GateTethers({
  ghosts,
  city,
  positions,
}: {
  ghosts: Ghost[];
  city: CityData;
  positions: Map<string, Position>;
}) {
  return (
    <group>
      {ghosts
        .filter(
          (ghost) =>
            ghost.status === "open" &&
            !hostForGhost(ghost, city.buildings) &&
            expectedDistrict(ghost.building) !== "gate",
        )
        .map((ghost) => {
          const from = ghostPosition(ghost, city.buildings, positions, ghosts);
          const district = districtById[expectedDistrict(ghost.building)];
          const midpoint: Position = [(from[0] + district.x) / 2, 4.6, (from[2] + district.z) / 2];

          return (
            <Line
              key={ghost.id}
              points={[from, midpoint, [district.x, 0.5, district.z]]}
              color="#f789a2"
              lineWidth={1.5}
              transparent
              opacity={0.84}
            />
          );
        })}
    </group>
  );
}

function BurstRing({ flights }: { flights: Flight[] }) {
  const ring = useRef<THREE.Mesh>(null);
  const active = flights.find(
    (flight) => flight.action === "approve" || flight.action === "exorcise",
  );

  useFrame(() => {
    if (!ring.current) return;
    if (!active) {
      ring.current.visible = false;
      return;
    }

    const progress = Math.min(1, (performance.now() - active.startedAt) / active.duration);
    const material = ring.current.material as THREE.MeshBasicMaterial;

    ring.current.visible = true;
    ring.current.position.set(active.from[0], active.from[1] + 0.45, active.from[2]);
    ring.current.scale.setScalar(0.7 + progress * 3);
    material.opacity = Math.max(0, 1 - progress);
  });

  return (
    <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
      <ringGeometry args={[0.58, 0.75, 28]} />
      <meshBasicMaterial color="#fff0a4" transparent opacity={0.9} />
    </mesh>
  );
}
