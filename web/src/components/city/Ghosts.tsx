import { useMemo, useRef, useState } from "react";
import { Html, Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { CityBuilding, CityData } from "@/lib/city";
import { districtById } from "@/lib/city";
import type { Ghost } from "@/lib/ghost";
import { ghostLabel, groupGhostLabels, shouldShowGhostLabel } from "@/lib/ghost-label";
import type { InspectorSelection } from "../GhostPanel";
import { expectedDistrict, ghostPosition, hostForGhost } from "./layout";
import type { Flight, Position } from "./types";
import { scenePalette } from "@/lib/palette";

const ghostTypeColor: Record<Ghost["type"], string> = {
  decision: scenePalette.ghost,
  "stale-task": scenePalette.ghost,
};

interface GhostsProps {
  ghosts: Ghost[];
  city: CityData;
  positions: Map<string, Position>;
  selection: InspectorSelection | null;
  labelsVisible: boolean;
  dimmedIds: Set<string>;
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
  dimmedIds,
  flights,
  reducedMotion,
  onSelect,
}: GhostsProps) {
  const flightByGhost = useMemo(
    () => new Map(flights.map((flight) => [flight.ghostId, flight])),
    [flights],
  );
  const [hoveredGhostId, setHoveredGhostId] = useState<string>();
  const visibleGhosts = ghosts.filter(
    (ghost) => ghost.status === "open" || ghost.status === "buried",
  );
  const labelGroups = useMemo(
    () => groupGhostLabels(visibleGhosts, (ghost) => ghostLabelSpot(ghost, city.buildings)),
    [city.buildings, visibleGhosts],
  );
  const labelGroupByGhostId = useMemo(() => {
    const groupsByGhostId = new Map<string, (typeof labelGroups)[number]>();
    for (const group of labelGroups) {
      for (const ghostId of group.ghostIds) groupsByGhostId.set(ghostId, group);
    }
    return groupsByGhostId;
  }, [labelGroups]);

  return (
    <>
      {visibleGhosts.map((ghost, index) => (
        <GhostMarker
          key={ghost.id}
          ghost={ghost}
          position={ghostPosition(ghost, city.buildings, positions, ghosts)}
          labelOffset={ghostLabelOffset(index)}
          selected={selection?.type === "ghost" && selection.id === ghost.id}
          dimmed={dimmedIds.has(ghost.id)}
          showIndividualLabel={shouldShowGhostLabel(
            ghost.id,
            labelGroupByGhostId.get(ghost.id) ?? { spot: ghost.id, ghostIds: [ghost.id] },
            selection?.type === "ghost" ? selection.id : undefined,
            hoveredGhostId,
          )}
          countBadge={
            labelGroupByGhostId.get(ghost.id)?.ghostIds[0] === ghost.id
              ? labelGroupByGhostId.get(ghost.id)?.ghostIds.length
              : undefined
          }
          labelsVisible={labelsVisible}
          reducedMotion={reducedMotion}
          flight={flightByGhost.get(ghost.id)}
          onSelect={() => onSelect({ type: "ghost", id: ghost.id })}
          onHover={setHoveredGhostId}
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
  dimmed,
  showIndividualLabel,
  countBadge,
  labelsVisible,
  reducedMotion,
  flight,
  onSelect,
  onHover,
}: {
  ghost: Ghost;
  position: Position;
  labelOffset: Position;
  selected: boolean;
  dimmed: boolean;
  showIndividualLabel: boolean;
  countBadge?: number;
  labelsVisible: boolean;
  reducedMotion: boolean;
  flight?: Flight;
  onSelect: () => void;
  onHover: (ghostId: string | undefined) => void;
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
      onPointerOver={(event) => {
        event.stopPropagation();
        onHover(ghost.id);
      }}
      onPointerOut={() => onHover(undefined)}
    >
      <GhostBody color={ghostTypeColor[ghost.type]} selected={selected} />
      <GhostActivation ghost={ghost} onSelect={onSelect} />
      {dimmed ? <mesh position={[0, 0.4, 0]}><sphereGeometry args={[1.2, 16, 12]} /><meshBasicMaterial color={scenePalette.dimOverlay} transparent opacity={0.28} depthWrite={false} /></mesh> : null}
      {selected && !flight ? <GhostSelectionRing /> : null}
      {labelsVisible && !flight && countBadge && countBadge > 1 ? <GhostCountBadge count={countBadge} /> : null}
      {labelsVisible && !flight && showIndividualLabel ? <GhostLabel ghost={ghost} offset={labelOffset} /> : null}
    </group>
  );
}

function GhostActivation({ ghost, onSelect }: { ghost: Ghost; onSelect: () => void }) {
  const label = ghostLabel(ghost);

  return (
    <Html center position={[0, 3.1, 0]} zIndexRange={[30, 0]}>
      <button
        type="button"
        className="ghostActivation"
        aria-label={`Review ghost ${label}`}
        onClick={(event) => {
          event.stopPropagation();
          onSelect();
        }}
      >
        Review {label}
      </button>
    </Html>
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
          <meshBasicMaterial color={scenePalette.ghostFace} />
        </mesh>
      ))}
      <mesh position={[0, 0.23, 0.53]} scale={[1.2, 0.55, 0.6]}>
        <sphereGeometry args={[0.1, 10, 10]} />
        <meshBasicMaterial color={scenePalette.ghostFace} />
      </mesh>
    </group>
  );
}

function GhostSelectionRing() {
  return (
    <mesh position={[0, -1.45, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[1.3, 1.58, 32]} />
      <meshBasicMaterial color={scenePalette.pumpkin} />
    </mesh>
  );
}

function GhostLabel({ ghost, offset }: { ghost: Ghost; offset: Position }) {
  const label = ghostLabel(ghost);

  return (
    <Html
      center
      position={[offset[0], 4.45 + offset[1], offset[2]]}
      zIndexRange={[20, 0]}
    >
      <div className="cityLabel ghostLabel" role="img" aria-label={`Ghost: ${label}`}>
        <strong>{label}</strong>
      </div>
    </Html>
  );
}

function GhostCountBadge({ count }: { count: number }) {
  const label = `${count} ghosts`;

  return (
    <Html center position={[0, 3.8, 0]} zIndexRange={[20, 0]}>
      <div className="cityLabel ghostCountBadge" role="img" aria-label={label}>
        <strong>{label}</strong>
      </div>
    </Html>
  );
}

function ghostLabelSpot(ghost: Ghost, buildings: CityBuilding[]): string {
  if (ghost.status === "buried") return `graveyard:${ghost.id}`;

  const host = hostForGhost(ghost, buildings);
  return host ? `building:${host.id}` : "gate";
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
              color={scenePalette.pumpkin}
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
      <meshBasicMaterial color={scenePalette.ghostGlow} transparent opacity={0.9} />
    </mesh>
  );
}
