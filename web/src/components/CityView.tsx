"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Html, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import ghostsData from "@/data/ghosts.mock.json";
import { DISTRICTS, districtById, type CityBuilding, type CityData } from "@/lib/city";
import { cityAudio } from "@/lib/city-audio";
import { actionsForGhost, type Ghost, type GhostAction } from "@/lib/ghost";
import GhostPanel from "./GhostPanel";

const initialGhosts = ghostsData as Ghost[];

const CAMERA_FOV = 32;
const CAMERA_HEIGHT_RATIO = 0.95;
const CAMERA_DEPTH_RATIO = 0.98;
const WHOLE_CITY_BOUNDS = { minX: -20, maxX: 20, minZ: -16.5, maxZ: 20 };
const WHOLE_CITY_PADDING = 1.08;

type Position = [number, number, number];
type CameraFocus = { position: Position; distance: number; key: string };

function wholeCityFocus(aspect: number, key: string): CameraFocus {
  const centerX = (WHOLE_CITY_BOUNDS.minX + WHOLE_CITY_BOUNDS.maxX) / 2;
  const centerZ = (WHOLE_CITY_BOUNDS.minZ + WHOLE_CITY_BOUNDS.maxZ) / 2;
  const horizontalHalfExtent = (WHOLE_CITY_BOUNDS.maxX - WHOLE_CITY_BOUNDS.minX) / 2;
  const verticalFovTangent = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV) / 2);
  const horizontalFovTangent = verticalFovTangent * Math.max(aspect, 0.1);
  const cameraSlant = Math.hypot(CAMERA_HEIGHT_RATIO, CAMERA_DEPTH_RATIO);
  const cameraForwardZ = CAMERA_DEPTH_RATIO / cameraSlant;
  const screenVerticalZ = CAMERA_HEIGHT_RATIO / cameraSlant;
  const zExtents = [WHOLE_CITY_BOUNDS.minZ - centerZ, WHOLE_CITY_BOUNDS.maxZ - centerZ];

  const distance = Math.max(...zExtents.flatMap((z) => {
    const depthNeededForHeight = Math.abs(z) * screenVerticalZ / verticalFovTangent;
    const depthNeededForWidth = horizontalHalfExtent / horizontalFovTangent;
    return [depthNeededForHeight, depthNeededForWidth].map(
      (depthNeeded) => (depthNeeded + cameraForwardZ * z) / cameraSlant,
    );
  })) * WHOLE_CITY_PADDING;

  return { position: [centerX, 0, centerZ], distance, key };
}

function initialCanvasAspect() {
  if (typeof window === "undefined") return 16 / 9;
  return window.innerWidth / Math.max(1, window.innerHeight - 111);
}

const statusColor: Record<Ghost["status"], string> = {
  open: "#ff7c69",
  approved: "#f4cd5e",
  exorcised: "#83d9b0",
  buried: "#9dacbe",
};

const gravePlots: Position[] = Array.from({ length: 9 }, (_, index) => [
  11.3 + (index % 3) * 2.55,
  0,
  12.9 + Math.floor(index / 3) * 1.85,
]);

const treePositions: Position[] = [
  [-19.1, 0, -9.2], [-8.5, 0, -9.2], [8.6, 0, -9.1], [19.1, 0, -8.7],
  [-19.1, 0, 1.1], [-8.4, 0, 1.3], [8.7, 0, 1.3], [19.1, 0, 0.5],
  [-19.1, 0, 10.9], [-8.3, 0, 11.4], [8.3, 0, 11.3], [19.0, 0, 11.2],
];

function buildingPosition(building: CityBuilding, index: number): Position {
  const district = districtById[building.district];
  const columns = 3;
  const col = index % columns;
  const row = Math.floor(index / columns);
  return [district.x + (col - 1) * 3.05, 0.3, district.z + (row - 0.25) * 2.35];
}

function buildPositions(buildings: CityBuilding[]) {
  const positions = new Map<string, Position>();
  for (const district of DISTRICTS) {
    buildings.filter((building) => building.district === district.id).forEach((building, index) => {
      positions.set(building.id, buildingPosition(building, index));
    });
  }
  return positions;
}

function hostForGhost(ghost: Ghost, buildings: CityBuilding[]) {
  return buildings.find((building) => ghost.building === building.path || ghost.building.startsWith(`${building.path}/`));
}

function ghostPosition(ghost: Ghost, buildings: CityBuilding[], positions: Map<string, Position>, index: number): Position {
  if (ghost.status === "buried") {
    const plot = gravePlots[index % gravePlots.length];
    return [plot[0], 0.72, plot[2] + 0.45];
  }
  const host = hostForGhost(ghost, buildings);
  const hostPosition = host ? positions.get(host.id) : undefined;
  if (hostPosition) return [hostPosition[0] + (index % 2) * 0.55 - 0.25, 3.25 + (index % 3) * 0.16, hostPosition[2]];
  return [-2.5 + (index % 4) * 1.65, 1.05 + (index % 2) * 0.12, -13.2 + Math.floor(index / 4) * 1.25];
}

function CameraRig({ focus }: { focus: CameraFocus }) {
  const { camera } = useThree();
  const controls = useRef<OrbitControlsImpl | null>(null);
  const activeFocus = useRef(focus);
  const followingFocus = useRef(true);

  useEffect(() => {
    activeFocus.current = focus;
    followingFocus.current = true;
  }, [focus]);

  useFrame((_, delta) => {
    if (!followingFocus.current) return;
    const { position: [x, y, z], distance } = activeFocus.current;
    const cameraHeight = distance * CAMERA_HEIGHT_RATIO;
    camera.position.x = THREE.MathUtils.damp(camera.position.x, x, 4.5, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, y + cameraHeight, 4.5, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, z + distance * CAMERA_DEPTH_RATIO, 4.5, delta);
    if (controls.current) {
      controls.current.target.x = THREE.MathUtils.damp(controls.current.target.x, x, 5, delta);
      controls.current.target.y = THREE.MathUtils.damp(controls.current.target.y, y, 5, delta);
      controls.current.target.z = THREE.MathUtils.damp(controls.current.target.z, z, 5, delta);
      controls.current.update();
    }
  });

  return (
    <OrbitControls
      ref={controls}
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      minDistance={14}
      maxDistance={180}
      minPolarAngle={Math.PI / 7}
      maxPolarAngle={Math.PI / 2.45}
      target={[0, 0, -1]}
      onStart={() => { followingFocus.current = false; }}
    />
  );
}

function CanvasViewport({ onAspectChange }: { onAspectChange: (aspect: number) => void }) {
  const { size } = useThree();

  useEffect(() => {
    if (size.width > 0 && size.height > 0) onAspectChange(size.width / size.height);
  }, [onAspectChange, size.height, size.width]);

  return null;
}

function DistrictLot({ district, occupied, labelsVisible, onFocus }: {
  district: (typeof DISTRICTS)[number];
  occupied: boolean;
  labelsVisible: boolean;
  onFocus: () => void;
}) {
  return (
    <group position={[district.x, 0, district.z]}>
      <mesh receiveShadow>
        <boxGeometry args={[district.width, 0.26, district.depth]} />
        <meshStandardMaterial color={occupied ? "#f4ead9" : "#e5ebd9"} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[district.width - 0.4, district.depth - 0.4]} />
        <meshBasicMaterial color={district.color} transparent opacity={occupied ? 0.12 : 0.06} />
      </mesh>
      {!occupied && district.id !== "gate" && district.id !== "graveyard" && labelsVisible ? (
        <Html position={[0, 0.38, 0]} center><span className="emptyLot">empty lot</span></Html>
      ) : null}
      {labelsVisible ? (
        <Html position={[0, 0.45, district.depth / 2 + 0.32]} center>
          <button type="button" className="districtLabel" onClick={onFocus} aria-label={`Focus ${district.name}`}>
            <b>{district.name}</b><span>{district.subtitle}</span>
          </button>
        </Html>
      ) : null}
    </group>
  );
}

function ToyBuilding({ building, position, selected, labelsVisible, onSelect }: {
  building: CityBuilding;
  position: Position;
  selected: boolean;
  labelsVisible: boolean;
  onSelect: () => void;
}) {
  const accent = districtById[building.district].color;
  const roofHeight = building.kind === "steering" ? 3.5 : building.kind === "hook" ? 3.45 : building.kind === "skill" ? 3.4 : 2.8;

  return (
    <group position={position} onClick={(event) => { event.stopPropagation(); onSelect(); }}>
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[1.75, 20]} /><meshBasicMaterial color="#556273" transparent opacity={0.19} /></mesh>
      {building.kind === "workflow" ? <TrainCar accent={accent} /> : null}
      {building.kind === "hook" ? <GuardTower accent={accent} /> : null}
      {building.kind === "mcp" ? <HarborPier accent={accent} /> : null}
      {building.kind === "skill" ? <Library accent={accent} /> : null}
      {building.kind === "steering" ? <Court accent={accent} /> : null}
      {building.kind === "agent" ? <Residence accent={accent} /> : null}
      {building.kind === "spec" ? <SpecHall accent={accent} /> : null}
      {selected ? <mesh position={[0, 0.28, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[1.45, 1.72, 32]} /><meshBasicMaterial color="#ffe46d" /></mesh> : null}
      {labelsVisible ? <Html position={[0, roofHeight + 0.25, 0]} center><button type="button" className="buildingLabel" onClick={onSelect}>{building.label}</button></Html> : null}
    </group>
  );
}

function SpecHall({ accent }: { accent: string }) {
  return <><mesh castShadow position={[0, 1.05, 0]}><boxGeometry args={[2.5, 1.9, 2]} /><meshStandardMaterial color="#fff7e9" /></mesh><mesh castShadow position={[0, 2.13, 0]}><boxGeometry args={[2.78, 0.24, 2.28]} /><meshStandardMaterial color={accent} /></mesh><mesh castShadow position={[0, 2.38, 0]} rotation={[0, Math.PI / 4, 0]}><boxGeometry args={[1.2, 0.32, 1.2]} /><meshStandardMaterial color="#7bd8ed" emissive="#4fbddd" emissiveIntensity={0.38} transparent opacity={0.82} /></mesh><mesh position={[0, 1.1, 1.04]}><boxGeometry args={[1.12, 0.88, 0.08]} /><meshStandardMaterial color="#8bd6eb" emissive="#4fa8cb" emissiveIntensity={0.18} /></mesh></>;
}

function Court({ accent }: { accent: string }) {
  return <><mesh castShadow position={[0, 0.32, 0.05]}><boxGeometry args={[2.85, 0.36, 2.1]} /><meshStandardMaterial color="#ead6bd" /></mesh><mesh castShadow position={[0, 1.35, 0]}><boxGeometry args={[2.45, 2.0, 1.85]} /><meshStandardMaterial color="#fff7e9" /></mesh><mesh position={[0, 2.48, 0]}><cylinderGeometry args={[1.25, 1.45, 0.35, 8]} /><meshStandardMaterial color={accent} /></mesh><mesh position={[0, 2.95, 0]}><sphereGeometry args={[0.62, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#f7cb59" /></mesh>{[-0.72, -0.24, 0.24, 0.72].map((x) => <mesh key={x} position={[x, 1.36, 0.98]}><cylinderGeometry args={[0.09, 0.11, 1.25, 8]} /><meshStandardMaterial color="#f0dec1" /></mesh>)}</>;
}

function GuardTower({ accent }: { accent: string }) {
  return <><mesh castShadow position={[0, 1.35, 0]}><boxGeometry args={[1.25, 2.5, 1.25]} /><meshStandardMaterial color="#fff7e9" /></mesh><mesh position={[0, 2.75, 0]}><cylinderGeometry args={[0.82, 0.82, 0.2, 12]} /><meshStandardMaterial color={accent} /></mesh><mesh position={[0, 3.15, 0]}><coneGeometry args={[0.9, 0.8, 4]} /><meshStandardMaterial color="#4f5669" /></mesh><mesh position={[0, 2.75, 0.72]}><sphereGeometry args={[0.18, 12, 12]} /><meshStandardMaterial color="#ffe16c" emissive="#ffb33b" emissiveIntensity={0.8} /></mesh></>;
}

function HarborPier({ accent }: { accent: string }) {
  return <><mesh position={[0, 0.4, 0]} castShadow><boxGeometry args={[2.8, 0.42, 2.5]} /><meshStandardMaterial color="#be8254" /></mesh><mesh position={[0, 1.35, -0.25]} castShadow><boxGeometry args={[1.65, 1.45, 1.5]} /><meshStandardMaterial color="#fff7e9" /></mesh><mesh position={[0, 2.15, -0.25]}><boxGeometry args={[1.95, 0.25, 1.75]} /><meshStandardMaterial color={accent} /></mesh><mesh position={[0.8, 1.9, 0.7]}><cylinderGeometry args={[0.07, 0.09, 2.4, 8]} /><meshStandardMaterial color="#f2c45e" /></mesh><mesh position={[0.8, 2.9, 0.7]}><sphereGeometry args={[0.12, 10, 10]} /><meshStandardMaterial color="#fff3a4" emissive="#ffc45b" emissiveIntensity={0.8} /></mesh></>;
}

function Library({ accent }: { accent: string }) {
  return <><mesh castShadow position={[0, 0.95, 0]}><boxGeometry args={[2.15, 1.7, 2.15]} /><meshStandardMaterial color="#fff7e9" /></mesh><mesh position={[0, 1.95, 0]}><boxGeometry args={[2.55, 0.25, 2.55]} /><meshStandardMaterial color={accent} /></mesh><mesh castShadow position={[0, 2.45, 0]}><boxGeometry args={[1.48, 0.85, 1.48]} /><meshStandardMaterial color="#fff7e9" /></mesh><mesh position={[0, 3.05, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[1.2, 0.8, 4]} /><meshStandardMaterial color={accent} /></mesh><mesh position={[0, 0.98, 1.12]}><boxGeometry args={[0.55, 0.82, 0.08]} /><meshStandardMaterial color="#6ba9c5" /></mesh></>;
}

function Residence({ accent }: { accent: string }) {
  return <><mesh castShadow position={[0, 0.95, 0]}><boxGeometry args={[2.05, 1.7, 1.8]} /><meshStandardMaterial color="#fff7e9" /></mesh><mesh position={[0, 2.25, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[1.55, 1.15, 4]} /><meshStandardMaterial color={accent} /></mesh><mesh position={[0, 0.82, 0.93]}><boxGeometry args={[0.45, 0.75, 0.08]} /><meshStandardMaterial color="#f0c65b" /></mesh></>;
}

function TrainCar({ accent }: { accent: string }) {
  return <><mesh position={[0, 0.42, 0]} castShadow><boxGeometry args={[2.7, 0.38, 1.45]} /><meshStandardMaterial color="#566278" /></mesh><mesh position={[0, 1.16, 0]} castShadow><boxGeometry args={[2.45, 1.15, 1.3]} /><meshStandardMaterial color={accent} /></mesh><mesh position={[0, 1.84, 0]}><boxGeometry args={[2.65, 0.2, 1.45]} /><meshStandardMaterial color="#fff7e9" /></mesh>{[-0.9, 0.9].map((x) => <mesh key={x} position={[x, 0.25, 0.68]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.23, 0.23, 0.12, 12]} /><meshStandardMaterial color="#3d4758" /></mesh>)}</>;
}

function Roads() {
  return <group position={[0, 0.02, 0]}>{[-5, 5, 15].map((z) => <mesh key={`cross-${z}`} position={[0, 0, z]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[42, 1.5]} /><meshStandardMaterial color="#d3be91" roughness={1} /></mesh>)}{[-7, 7].map((x) => <mesh key={`long-${x}`} position={[x, 0.001, 1]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[1.5, 31]} /><meshStandardMaterial color="#d3be91" roughness={1} /></mesh>)}<mesh position={[0, 0.002, -9]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[1.5, 8]} /><meshStandardMaterial color="#d3be91" roughness={1} /></mesh></group>;
}

function Canal() {
  const current = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (current.current) current.current.position.x = ((clock.getElapsedTime() * 0.48) % 1.6) - 0.8;
  });
  return <group><mesh position={[14, 0.18, 5]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[9.25, 6.2]} /><meshStandardMaterial color="#54bdda" roughness={0.3} metalness={0.12} /></mesh><group ref={current} position={[14, 0.205, 5]}>{[-3.6, -1.8, 0, 1.8, 3.6].map((x) => <mesh key={x} position={[x, 0, 0]} rotation={[0, 0.3, 0]}><boxGeometry args={[0.18, 0.015, 5.5]} /><meshBasicMaterial color="#b9eff3" transparent opacity={0.65} /></mesh>)}</group></group>;
}

function PlazaFountain() {
  return <group position={[0, 0.3, -5]}><mesh castShadow><cylinderGeometry args={[1.3, 1.42, 0.3, 24]} /><meshStandardMaterial color="#e8ddc9" /></mesh><mesh position={[0, 0.17, 0]}><cylinderGeometry args={[0.95, 0.95, 0.06, 24]} /><meshStandardMaterial color="#55bfdb" emissive="#329ebd" emissiveIntensity={0.2} /></mesh><mesh position={[0, 0.55, 0]}><cylinderGeometry args={[0.22, 0.3, 0.65, 12]} /><meshStandardMaterial color="#f7f0df" /></mesh><mesh position={[0, 0.96, 0]}><sphereGeometry args={[0.18, 12, 10]} /><meshStandardMaterial color="#8ee4ef" emissive="#5cc5d5" emissiveIntensity={0.4} /></mesh></group>;
}

function RailYard() {
  return <group>{[-2.2, 2.2].map((x) => <group key={x}>{[-3.1, 3.1].map((offset) => <mesh key={offset} position={[x + offset * 0.08, 0.31, 15]}><boxGeometry args={[0.1, 0.1, 7.5]} /><meshStandardMaterial color="#4c5863" /></mesh>)}{Array.from({ length: 10 }, (_, index) => <mesh key={`tie-${index}`} position={[x, 0.27, 11.8 + index * 0.72]}><boxGeometry args={[1.35, 0.1, 0.16]} /><meshStandardMaterial color="#8f694d" /></mesh>)}</group>)}</group>;
}

function Graveyard({ buriedCount }: { buriedCount: number }) {
  return <group>{gravePlots.map((plot, index) => {
    const lit = index < buriedCount;
    return <group key={`${plot[0]}-${plot[2]}`} position={plot}><mesh castShadow position={[0, 0.58, 0]}><boxGeometry args={[0.6, 1.1, 0.18]} /><meshStandardMaterial color="#a5afb0" /></mesh><mesh position={[0, 1.15, 0]}><sphereGeometry args={[0.3, 12, 8, 0, Math.PI]} /><meshStandardMaterial color="#a5afb0" /></mesh><mesh position={[0.65, 0.62, 0]}><cylinderGeometry args={[0.045, 0.055, 1.2, 8]} /><meshStandardMaterial color="#40505b" /></mesh><mesh position={[0.65, 1.25, 0]}><sphereGeometry args={[0.14, 10, 10]} /><meshStandardMaterial color={lit ? "#ffe588" : "#465563"} emissive={lit ? "#ffc052" : "#000000"} emissiveIntensity={lit ? 1.1 : 0} /></mesh>{lit ? <pointLight position={[0.65, 1.25, 0]} color="#ffc567" intensity={0.55} distance={3} /> : null}</group>;
  })}</group>;
}

function ToyTree({ position }: { position: Position }) {
  return <group position={position}><mesh castShadow position={[0, 0.55, 0]}><cylinderGeometry args={[0.14, 0.2, 1.1, 8]} /><meshStandardMaterial color="#8b5d3d" /></mesh><mesh castShadow position={[0, 1.42, 0]}><coneGeometry args={[0.72, 1.65, 10]} /><meshStandardMaterial color="#5b9a6a" /></mesh><mesh castShadow position={[0, 1.8, 0]}><sphereGeometry args={[0.45, 10, 8]} /><meshStandardMaterial color="#73b878" /></mesh></group>;
}

function CrewCharacter({ name, position, labelsVisible }: { name: string; position: Position; labelsVisible: boolean }) {
  const colors: Record<string, string> = { Chief: "#6757c9", Scout: "#55bfe5", Builder: "#f17e8e", Keeper: "#5bc89b" };
  const color = colors[name] ?? "#ffffff";
  return <group position={position}><mesh position={[0, 0.85, 0]}><coneGeometry args={[0.38, 1.25, 10]} /><meshStandardMaterial color={color} /></mesh><mesh position={[0, 1.62, 0]}><sphereGeometry args={[0.31, 12, 12]} /><meshStandardMaterial color="#fdf5e8" /></mesh>{labelsVisible ? <Html position={[0, 2.2, 0]} center><span className="crewLabel">{name}</span></Html> : null}</group>;
}

function GhostMarker({ ghost, position, selected, labelsVisible, onSelect }: { ghost: Ghost; position: Position; selected: boolean; labelsVisible: boolean; onSelect: () => void }) {
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!group.current) return;
    group.current.position.y = position[1] + Math.sin(clock.getElapsedTime() * 2.5 + position[0]) * 0.13;
    group.current.rotation.y = Math.sin(clock.getElapsedTime() + position[2]) * 0.18;
  });
  const label = ghost.source.split("/").slice(-1)[0] ?? ghost.source;
  return <group ref={group} position={position} onClick={(event) => { event.stopPropagation(); onSelect(); }}>
    <mesh castShadow><coneGeometry args={[0.43, 0.95, 12]} /><meshStandardMaterial color={statusColor[ghost.status]} emissive={statusColor[ghost.status]} emissiveIntensity={selected ? 0.9 : 0.35} transparent opacity={0.95} /></mesh>
    <mesh position={[0, 0.52, 0]}><sphereGeometry args={[0.34, 14, 12]} /><meshStandardMaterial color={statusColor[ghost.status]} emissive={statusColor[ghost.status]} emissiveIntensity={0.25} /></mesh>
    <mesh position={[-0.11, 0.55, 0.29]}><sphereGeometry args={[0.05, 8, 8]} /><meshBasicMaterial color="#1f2432" /></mesh>
    <mesh position={[0.11, 0.55, 0.29]}><sphereGeometry args={[0.05, 8, 8]} /><meshBasicMaterial color="#1f2432" /></mesh>
    {labelsVisible ? <Html position={[0, 1.25, 0]} center><button type="button" className={`ghostLabel ${selected ? "selected" : ""}`} onClick={onSelect}><b>{ghost.id}</b><span>{label}</span></button></Html> : null}
  </group>;
}

function CityScene({ city, ghosts, selectedId, labelsVisible, focus, onSelectGhost, onSelectBuilding, onFocusDistrict, onViewportAspectChange }: {
  city: CityData;
  ghosts: Ghost[];
  selectedId: string | null;
  labelsVisible: boolean;
  focus: CameraFocus;
  onSelectGhost: (id: string) => void;
  onSelectBuilding: (building: CityBuilding) => void;
  onFocusDistrict: (district: (typeof DISTRICTS)[number]) => void;
  onViewportAspectChange: (aspect: number) => void;
}) {
  const positions = useMemo(() => buildPositions(city.buildings), [city.buildings]);
  const selectedGhost = ghosts.find((ghost) => ghost.id === selectedId) ?? null;
  const visibleGhosts = ghosts.filter((ghost) => ghost.status === "open" || ghost.status === "buried");
  const buriedCount = visibleGhosts.filter((ghost) => ghost.status === "buried").length;

  return <Canvas shadows camera={{ position: [0, 35, 34], fov: CAMERA_FOV, near: 0.5, far: 240 }} onPointerMissed={() => onSelectGhost("")}>
    <CanvasViewport onAspectChange={onViewportAspectChange} />
    <color attach="background" args={["#78c9df"]} />
    <fog attach="fog" args={["#78c9df", 42, 90]} />
    <hemisphereLight args={["#ecf9ff", "#749d63", 1.7]} />
    <directionalLight castShadow position={[24, 38, 22]} intensity={2.1} shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-34} shadow-camera-right={34} shadow-camera-top={34} shadow-camera-bottom={-34} />
    <directionalLight position={[-28, 18, -24]} intensity={0.45} color="#bbeeff" />
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[82, 82]} /><meshStandardMaterial color="#81ca70" roughness={0.95} /></mesh>
    <Roads />
    <Canal />
    {DISTRICTS.map((district) => <DistrictLot key={district.id} district={district} occupied={city.buildings.some((building) => building.district === district.id) || (district.id === "graveyard" && buriedCount > 0) || (district.id === "gate" && visibleGhosts.some((ghost) => ghost.status === "open" && !hostForGhost(ghost, city.buildings)))} labelsVisible={labelsVisible} onFocus={() => onFocusDistrict(district)} />)}
    <PlazaFountain />
    <RailYard />
    <Graveyard buriedCount={buriedCount} />
    {treePositions.map((position) => <ToyTree key={`${position[0]}-${position[2]}`} position={position} />)}
    {city.buildings.map((building) => <ToyBuilding key={building.id} building={building} position={positions.get(building.id) ?? [0, 0, 0]} selected={selectedGhost?.building === building.path} labelsVisible={labelsVisible} onSelect={() => onSelectBuilding(building)} />)}
    {city.crew.map((member, index) => <CrewCharacter key={member.id} name={member.id} position={[-2.4 + (index % 2) * 4.8, 0.28, -5 + Math.floor(index / 2) * 2.1]} labelsVisible={labelsVisible} />)}
    {visibleGhosts.map((ghost, index) => <GhostMarker key={ghost.id} ghost={ghost} position={ghostPosition(ghost, city.buildings, positions, index)} selected={ghost.id === selectedId} labelsVisible={labelsVisible} onSelect={() => onSelectGhost(ghost.id)} />)}
    <ContactShadows position={[0, 0.015, 0]} scale={60} resolution={512} far={16} opacity={0.32} blur={2.5} color="#34514d" />
    <CameraRig focus={focus} />
  </Canvas>;
}

export default function CityView({ city }: { city: CityData }) {
  const [ghosts, setGhosts] = useState(initialGhosts);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [labelsVisible, setLabelsVisible] = useState(true);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [canvasAspect, setCanvasAspect] = useState(initialCanvasAspect);
  const [focus, setFocus] = useState<CameraFocus>(() => wholeCityFocus(initialCanvasAspect(), "whole-city"));
  const [log, setLog] = useState<{ id: string; action: string; source: string; reason?: string }[]>([]);
  const selected = ghosts.find((ghost) => ghost.id === selectedId) ?? null;
  const departedGhosts = ghosts.filter((ghost) => ghost.status === "approved" || ghost.status === "exorcised");
  const buriedGhosts = ghosts.filter((ghost) => ghost.status === "buried");

  const updateCanvasAspect = useCallback((aspect: number) => {
    setCanvasAspect((current) => Math.abs(current - aspect) < 0.001 ? current : aspect);
  }, []);

  useEffect(() => {
    setFocus((current) => current.key.startsWith("whole-")
      ? wholeCityFocus(canvasAspect, `whole-${Date.now()}`)
      : current);
  }, [canvasAspect]);

  const focusWholeCity = () => setFocus(wholeCityFocus(canvasAspect, `whole-${Date.now()}`));
  const focusDistrict = (district: (typeof DISTRICTS)[number]) => setFocus({ position: [district.x, 0, district.z], distance: 19.5, key: `${district.id}-${Date.now()}` });

  const selectGhost = (id: string) => {
    if (id) {
      cityAudio.select();
      const ghost = ghosts.find((item) => item.id === id);
      if (ghost) {
        const positions = buildPositions(city.buildings);
        const index = ghosts.filter((item) => item.status === "open" || item.status === "buried").findIndex((item) => item.id === ghost.id);
        setFocus({ position: ghostPosition(ghost, city.buildings, positions, index), distance: 17, key: `${id}-${Date.now()}` });
      }
    }
    setSelectedId(id || null);
  };

  const previewAction = (ghost: Ghost, action: GhostAction, reason?: string) => {
    cityAudio.action(action);
    const status = action === "approve" ? "approved" : action === "exorcise" ? "exorcised" : action === "bury" ? "buried" : "open";
    setGhosts((current) => current.map((item) => item.id === ghost.id ? {
      ...item,
      status,
      reason: action === "bury" ? reason : undefined,
      actions: actionsForGhost(item.type, status),
    } : item));
    setLog((entries) => [{ id: `${ghost.id}-${Date.now()}`, action: `${action} (local preview)`, source: ghost.source, reason }, ...entries]);
  };

  return <main className="cityShell">
    <header className="topBar">
      <div><p className="eyebrow">Your repo&apos;s unfinished business</p><h1>Haunted Office</h1></div>
      <div className="topActions"><span className="liveCount">{ghosts.filter((ghost) => ghost.status === "open").length} open ghosts</span><button type="button" className="toolbarButton" onClick={focusWholeCity}>Whole city</button><button type="button" className="toolbarButton" onClick={() => setLabelsVisible((visible) => !visible)}>{labelsVisible ? "Hide labels" : "Show labels"}</button><button type="button" className="toolbarButton" onClick={() => setLedgerOpen(true)}>Keeper&apos;s log</button><button type="button" className="toolbarButton" onClick={() => setMuted(cityAudio.toggleMuted())}>{muted ? "Sound off" : "Sound on"}</button></div>
    </header>
    <section className="cityCanvas" aria-label="The Haunted Office city"><nav className="districtFocus" aria-label="Focus a city district">{DISTRICTS.map((district) => <button key={district.id} type="button" onClick={() => focusDistrict(district)}>{district.name}</button>)}</nav><CityScene city={city} ghosts={ghosts} selectedId={selectedId} labelsVisible={labelsVisible} focus={focus} onSelectGhost={selectGhost} onSelectBuilding={(building) => { const hosted = ghosts.find((ghost) => ghost.status === "open" && hostForGhost(ghost, [building])?.id === building.id); if (hosted) selectGhost(hosted.id); else setFocus({ position: positionsForBuilding(building, city.buildings), distance: 17, key: `${building.id}-${Date.now()}` }); }} onFocusDistrict={focusDistrict} onViewportAspectChange={updateCanvasAspect} /></section>
    <footer className="legend"><span><i className="swatch open" />Open ghosts haunt their source.</span><span><i className="swatch gate" />Unknown buildings wait at the Gate.</span><span><i className="swatch buried" />Buried ghosts rest in the Graveyard.</span><span>Camera and preview state stay in this tab.</span></footer>
    <GhostPanel ghost={selected} onAction={previewAction} onClose={() => setSelectedId(null)} />
    {ledgerOpen ? (
      <section className="ledger" role="dialog" aria-modal="true" aria-label="Keeper's log">
        <header className="inspectorHeader">
          <div><p className="eyebrow">Keeper&apos;s log</p><h2>Ghost records</h2></div>
          <button className="iconButton" type="button" onClick={() => setLedgerOpen(false)} aria-label="Close Keeper's log">×</button>
        </header>
        <div className="ledgerBody">
          {buriedGhosts.length > 0 ? <>
            <p className="eyebrow">Resting in the Graveyard</p>
            {buriedGhosts.map((ghost) => <article key={ghost.id}>
              <strong>{ghost.id}</strong>
              <code>{ghost.source}</code>
              <p>Burial reason: {ghost.reason ?? "No burial reason recorded."}</p>
              <div className="actionRow"><button type="button" className="actionButton revive" onClick={() => previewAction(ghost, "revive")}>Revive</button></div>
            </article>)}
          </> : null}
          {departedGhosts.length > 0 ? <>
            <p className="eyebrow">Departed from the city</p>
            {departedGhosts.map((ghost) => <article key={ghost.id}><strong>{ghost.id} · {ghost.status}</strong><code>{ghost.source}</code><p>{ghost.evidence}</p></article>)}
          </> : null}
          {log.length > 0 ? <>
            <p className="eyebrow">This tab&apos;s preview actions</p>
            {log.map((entry) => <article key={entry.id}><strong>{entry.action}</strong><code>{entry.source}</code>{entry.reason ? <p>Reason: {entry.reason}</p> : null}</article>)}
          </> : null}
          {buriedGhosts.length === 0 && departedGhosts.length === 0 && log.length === 0 ? <p>No local preview decisions yet.</p> : null}
        </div>
      </section>
    ) : null}
  </main>;
}

function positionsForBuilding(building: CityBuilding, buildings: CityBuilding[]): Position {
  const districtBuildings = buildings.filter((item) => item.district === building.district);
  return buildingPosition(building, Math.max(0, districtBuildings.findIndex((item) => item.id === building.id)));
}
