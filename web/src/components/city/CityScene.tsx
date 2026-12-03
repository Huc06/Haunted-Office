import { useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import type { CityData, CityRelation, CityTraceTask, DistrictId } from "@/lib/city";
import { relatedBuildingIds, relationOwnerId, visibleRelations } from "@/lib/city-relations";
import { buildingVisualHeight, DISTRICTS } from "@/lib/city";
import {
  placeScreenLabels,
  placeScreenMarkers,
  type LabelPlacement,
  type ScreenLabel,
  type ScreenMarker,
} from "@/lib/label-collision";
import type { Ghost } from "@/lib/ghost";
import type { InspectorSelection } from "../GhostPanel";
import { Buildings, DistrictLots } from "./Buildings";
import { CameraRig } from "./CameraRig";
import { Crew } from "./Crew";
import { FogVolumes } from "./FogVolumes";
import { Ghosts } from "./Ghosts";
import { Relations, TraceBridges } from "./Relations";
import { buildPositions, ghostPosition, hostForGhost } from "./layout";
import { Canal, CodeRiver, Gate, Graveyard, KeeperWatchtower, OldTown, PlazaFountain, RailYard, Roads, TimelineRoad, Trees } from "./Scenery";
import type { CameraFocus, Flight, Position } from "./types";
import { scenePalette } from "@/lib/palette";

interface CitySceneProps {
  city: CityData;
  ghosts: Ghost[];
  selection: InspectorSelection | null;
  relations: CityRelation[];
  traceTasks: CityTraceTask[];
  labelsVisible: boolean;
  fogVisible: boolean;
  focusedDistrictId: DistrictId | null;
  focus: CameraFocus;
  flights: Flight[];
  reducedMotion: boolean;
  leftOverlayOpen: boolean;
  onSelect: (selection: InspectorSelection | null) => void;
  onSelectTimeline: (index: number) => void;
}

interface SceneLabel extends ScreenLabel {
  worldPosition: Position;
}

interface SceneMarker extends ScreenMarker {
  worldPosition: Position;
}

interface SceneLabelLayout {
  labels: ReadonlyMap<string, LabelPlacement>;
  markers: ReadonlyMap<string, boolean>;
}

const districtLabelId = (id: string) => `district:${id}`;
const buildingLabelId = (id: string) => `building:${id}`;
const crewLabelId = (id: string) => `crew:${id}`;

function placementMap(placements: readonly LabelPlacement[]) {
  return new Map(placements.map((placement) => [placement.id, placement]));
}

function visibleLayoutChanged(
  previous: SceneLabelLayout,
  next: SceneLabelLayout,
) {
  if (previous.labels.size !== next.labels.size || previous.markers.size !== next.markers.size) return true;

  for (const [id, placement] of next.labels) {
    const current = previous.labels.get(id);
    if (
      !current ||
      current.visible !== placement.visible ||
      current.offset.x !== placement.offset.x ||
      current.offset.y !== placement.offset.y
    ) return true;
  }

  for (const [id, visible] of next.markers) {
    if (previous.markers.get(id) !== visible) return true;
  }

  return false;
}

function LabelCollisionPass({
  labels,
  markers,
  markerBlockers,
  onChange,
  onZoomedDistrictChange,
}: {
  labels: readonly SceneLabel[];
  markers: readonly SceneMarker[];
  markerBlockers: readonly SceneLabel[];
  onChange: (layout: SceneLabelLayout) => void;
  onZoomedDistrictChange: (districtId: DistrictId | null) => void;
}) {
  const { camera, size } = useThree();
  const current = useRef<SceneLabelLayout>({ labels: new Map(), markers: new Map() });
  const projected = useRef(new THREE.Vector3());
  const target = useRef(new THREE.Vector3());
  const zoomedDistrict = useRef<DistrictId | null>(null);

  useFrame(() => {
    const direction = camera.getWorldDirection(target.current);
    const distanceToGround = direction.y < 0 ? -camera.position.y / direction.y : Infinity;
    const groundTarget = target.current.copy(direction).multiplyScalar(distanceToGround).add(camera.position);
    const distance = camera.position.distanceTo(groundTarget);
    const district = distance <= 32
      ? DISTRICTS.find((item) => (
        Math.abs(groundTarget.x - item.x) <= item.width / 2 &&
        Math.abs(groundTarget.z - item.z) <= item.depth / 2
      ))?.id ?? null
      : null;
    if (district !== zoomedDistrict.current) {
      zoomedDistrict.current = district;
      onZoomedDistrictChange(district);
    }

    const screenLabels = labels.flatMap((label) => {
      const point = projected.current.set(...label.worldPosition).project(camera);
      if (point.z < -1 || point.z > 1) return [];

      return [{
        id: label.id,
        priority: label.priority,
        mustShow: label.mustShow,
        rect: {
          ...label.rect,
          x: (point.x + 1) * size.width * 0.5 - label.rect.width * 0.5,
          y: (1 - point.y) * size.height * 0.5 - label.rect.height * 0.5,
        },
      }];
    });
    const screenMarkers = markers.flatMap((marker) => {
      const point = projected.current.set(...marker.worldPosition).project(camera);
      if (point.z < -1 || point.z > 1) return [];

      return [{
        ...marker,
        rect: {
          ...marker.rect,
          x: (point.x + 1) * size.width * 0.5 - marker.rect.width * 0.5,
          y: (1 - point.y) * size.height * 0.5 - marker.rect.height * 0.5,
        },
      }];
    });
    const screenMarkerBlockers = markerBlockers.flatMap((blocker) => {
      const point = projected.current.set(...blocker.worldPosition).project(camera);
      if (point.z < -1 || point.z > 1) return [];
      return [{
        ...blocker.rect,
        x: (point.x + 1) * size.width * 0.5 - blocker.rect.width * 0.5,
        y: (1 - point.y) * size.height * 0.5 - blocker.rect.height * 0.5,
      }];
    });
    const next: SceneLabelLayout = {
      labels: placementMap(placeScreenLabels(screenLabels)),
      markers: new Map(placeScreenMarkers(screenLabels, screenMarkers, 3, screenMarkerBlockers).map((placement) => [placement.id, placement.visible])),
    };

    if (visibleLayoutChanged(current.current, next)) {
      current.current = next;
      onChange(next);
    }
  });

  return null;
}

export function CityScene({
  city,
  ghosts,
  selection,
  relations,
  traceTasks,
  labelsVisible,
  fogVisible,
  focusedDistrictId,
  focus,
  flights,
  reducedMotion,
  leftOverlayOpen,
  onSelect,
  onSelectTimeline,
}: CitySceneProps) {
  const positions = useMemo(() => buildPositions(city.buildings), [city.buildings]);
  const [labelLayout, setLabelLayout] = useState<SceneLabelLayout>({ labels: new Map(), markers: new Map() });
  const [zoomedDistrictId, setZoomedDistrictId] = useState<DistrictId | null>(null);
  const [hoveredLabelId, setHoveredLabelId] = useState<string | null>(null);
  const [focusedLabelId, setFocusedLabelId] = useState<string | null>(null);
  const selectedOwner = relationOwnerId(selection, city.crew);
  const relatedBuildings = relatedBuildingIds(selection, relations, city.crew, city.buildings);
  const relatedOwners = new Set<string>();
  if (selectedOwner) {
    relatedOwners.add(selectedOwner);
    for (const relation of visibleRelations(selection, relations, city.crew)) {
      relatedOwners.add(relation.from);
      relatedOwners.add(relation.to);
    }
  }
  const gateHasGhost = ghosts.some(
    (ghost) => ghost.status === "open" && !hostForGhost(ghost, city.buildings),
  );
  const graveyardHasGhost = ghosts.some((ghost) => ghost.status === "buried");
  const selectedLabelId =
    selection?.type === "building"
      ? buildingLabelId(selection.id)
      : selection?.type === "crew"
        ? crewLabelId(selection.id)
        : null;
  const activeLabelId = hoveredLabelId ?? focusedLabelId ?? selectedLabelId;
  const activeDistrictId = focusedDistrictId ?? zoomedDistrictId ?? (selection?.type === "district" ? selection.id : null);
  const labels = useMemo<SceneLabel[]>(() => {
    if (!labelsVisible) return [];

    const districtLabels = DISTRICTS.map((district) => ({
      id: districtLabelId(district.id),
      priority: 1_000,
      worldPosition: [district.x, 0.5, district.z + district.depth / 2 + 0.28] as Position,
      rect: { x: 0, y: 0, width: 146, height: 46 },
    }));
    const buildingLabels = city.buildings.map((building) => {
      const position = positions.get(building.id) ?? [0, 0, 0];
      const height = buildingVisualHeight(building);
      const revealed = building.district === activeDistrictId || buildingLabelId(building.id) === activeLabelId;

      return {
        id: buildingLabelId(building.id),
        priority: revealed ? 800 : 200,
        mustShow: revealed,
        worldPosition: [position[0], position[1] + height + 2.4, position[2]] as Position,
        rect: { x: 0, y: 0, width: 88, height: 38 },
      };
    });
    const crewLabels = city.crew.map((member, index) => {
      const position: Position = [-2.4 + (index % 2) * 4.8, 0.28, -5 + Math.floor(index / 2) * 2.1];
      const revealed = activeDistrictId === "plaza" || crewLabelId(member.id) === activeLabelId;

      return {
        id: crewLabelId(member.id),
        priority: revealed ? 800 : 300,
        mustShow: revealed,
        worldPosition: [position[0], position[1] + 2.55, position[2]] as Position,
        rect: { x: 0, y: 0, width: 64, height: 24 },
      };
    });

    const ruinLabels = city.timeline.ruins.slice(0, 20).map((ruin, index) => {
      const x = -12 + (index % 8) * 3.35;
      const z = -28.5 + Math.floor(index / 8) * 2.1;
      const height = 1.6 + (index % 3) * 0.55;
      return {
        id: `ruin:${ruin.path}:${ruin.commitSha}`,
        priority: 180,
        worldPosition: [x, height + 1, z] as Position,
        rect: { x: 0, y: 0, width: 136, height: 24 },
      };
    });
    const watchtowerLabel = {
      id: "watchtower:keeper",
      priority: 300,
      worldPosition: [-33, 4.35, 25] as Position,
      rect: { x: 0, y: 0, width: 124, height: 24 },
    };

    return [...districtLabels, ...buildingLabels, ...crewLabels, ...ruinLabels, watchtowerLabel];
  }, [activeDistrictId, activeLabelId, city.buildings, city.crew, city.timeline.ruins, labelsVisible, positions]);
  const markers = useMemo<SceneMarker[]>(() => {
    if (!labelsVisible) return [];
    return [
      ...city.buildings.map((building) => {
        const position = positions.get(building.id) ?? [0, 0, 0];
        return {
          id: `marker:${building.id}`,
          labelId: buildingLabelId(building.id),
          districtId: building.district,
          worldPosition: [position[0], position[1] + 0.56, position[2]] as Position,
          rect: { x: 0, y: 0, width: 12, height: 12 },
        };
      }),
      ...city.crew.map((member, index) => {
        const position: Position = [-2.4 + (index % 2) * 4.8, 0.28, -5 + Math.floor(index / 2) * 2.1];
        return {
          id: `marker:crew:${member.id}`,
          labelId: crewLabelId(member.id),
          districtId: "plaza",
          // Matches CrewMarker's Html anchor within its character group.
          worldPosition: [position[0], position[1] + 2.18, position[2]] as Position,
          rect: { x: 0, y: 0, width: 12, height: 12 },
        };
      }),
    ];
  }, [city.buildings, city.crew, labelsVisible, positions]);
  const markerBlockers = useMemo<SceneLabel[]>(() => {
    if (!labelsVisible) return [];
    return ghosts
      .filter((ghost) => ghost.status === "open" || ghost.status === "buried")
      .flatMap((ghost) => {
        const position = ghostPosition(ghost, city.buildings, positions, ghosts);
        return [
          {
            id: `ghost-label-blocker:${ghost.id}`,
            priority: 0,
            worldPosition: [position[0], position[1] + 4.45, position[2]] as Position,
            rect: { x: 0, y: 0, width: 160, height: 26 },
          },
          {
            id: `ghost-badge-blocker:${ghost.id}`,
            priority: 0,
            worldPosition: [position[0], position[1] + 3.8, position[2]] as Position,
            rect: { x: 0, y: 0, width: 132, height: 24 },
          },
        ];
      });
  }, [city.buildings, ghosts, labelsVisible, positions]);

  return (
    <Canvas
      shadows="percentage"
      camera={{ position: [0, 32, 48], fov: 32, near: 0.5, far: 280 }}
      onPointerMissed={() => onSelect(null)}
    >
      <SkyGradient />
      <fog attach="fog" args={[scenePalette.fog, 70, 170]} />
      <hemisphereLight args={[scenePalette.ambientSky, scenePalette.groundMoss, 1.15]} />
      <ambientLight intensity={0.52} color={scenePalette.skyHorizon} />
      <directionalLight
        castShadow
        position={[24, 38, 22]}
        intensity={2.15}
        color={scenePalette.moonlight}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-34}
        shadow-camera-right={34}
        shadow-camera-top={34}
        shadow-camera-bottom={-34}
      />
      <directionalLight position={[-28, 18, -24]} intensity={0.55} color={scenePalette.moonlight} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[132, 128]} />
        <meshStandardMaterial color={scenePalette.groundMoss} roughness={0.95} />
      </mesh>
      <Roads />
      <Canal reducedMotion={reducedMotion} />
      <CodeRiver />
      <Gate />
      <DistrictLots
        districts={DISTRICTS}
        buildings={city.buildings}
        ghostsPresent={{ gate: gateHasGhost, graveyard: graveyardHasGhost }}
        labelsVisible={labelsVisible}
        labelLayout={labelLayout.labels}
        onSelect={onSelect}
      />
      <PlazaFountain />
      <RailYard />
      <OldTown timeline={city.timeline} labelsVisible={labelsVisible} labelLayout={labelLayout.labels} />
      <TimelineRoad timeline={city.timeline} onSelectCommit={onSelectTimeline} />
      <KeeperWatchtower
        labelsVisible={labelsVisible}
        labelPlacement={labelLayout.labels.get("watchtower:keeper")}
        onSelect={() => onSelect({ type: "district", id: "docs" })}
      />
      <Graveyard ghosts={ghosts} />
      <Trees />
      <FogVolumes
        buildings={city.buildings}
        positions={positions}
        visible={fogVisible}
        reducedMotion={reducedMotion}
      />
      <Buildings
        buildings={city.buildings}
        positions={positions}
        selection={selection}
        labelsVisible={labelsVisible}
        labelLayout={labelLayout.labels}
        markerVisible={labelLayout.markers}
        dimmedBuildingIds={selectedOwner ? new Set(city.buildings.filter((building) => building.id !== selectedOwner && !relatedBuildings.has(building.id)).map((building) => building.id)) : new Set()}
        onSelect={onSelect}
        onLabelHover={setHoveredLabelId}
        onLabelFocus={setFocusedLabelId}
      />
      <Crew
        crew={city.crew}
        selection={selection}
        labelsVisible={labelsVisible}
        labelLayout={labelLayout.labels}
        markerVisible={labelLayout.markers}
        dimmedIds={selectedOwner ? new Set(city.crew.filter((member) => !relatedOwners.has(member.path)).map((member) => member.id)) : new Set()}
        reducedMotion={reducedMotion}
        onSelect={onSelect}
        onLabelHover={setHoveredLabelId}
        onLabelFocus={setFocusedLabelId}
      />
      <Ghosts
        ghosts={ghosts}
        city={city}
        positions={positions}
        selection={selection}
        labelsVisible={labelsVisible}
        dimmedIds={selectedOwner ? new Set(ghosts.filter((ghost) => !relatedOwners.has(`ghost:${ghost.id}`)).map((ghost) => ghost.id)) : new Set()}
        flights={flights}
        reducedMotion={reducedMotion}
        onSelect={onSelect}
      />
      <Relations city={city} ghosts={ghosts} positions={positions} selection={selection} relations={relations} />
      <TraceBridges city={city} positions={positions} tasks={traceTasks} />
      <ContactShadows
        position={[0, 0.015, 0]}
        scale={96}
        resolution={512}
        far={16}
        opacity={0.32}
        blur={2.5}
        color={scenePalette.shadow}
      />
      <CameraRig
        focus={focus}
        reducedMotion={reducedMotion}
        leftOverlayOpen={leftOverlayOpen}
      />
      <LabelCollisionPass
        labels={labels}
        markers={markers}
        markerBlockers={markerBlockers}
        onChange={setLabelLayout}
        onZoomedDistrictChange={setZoomedDistrictId}
      />
    </Canvas>
  );
}

function SkyGradient() {
  return (
    <mesh renderOrder={-1} scale={180} frustumCulled={false}>
      <sphereGeometry args={[1, 32, 20]} />
      <shaderMaterial
        side={THREE.BackSide}
        depthWrite={false}
        uniforms={{
          topColor: { value: new THREE.Color(scenePalette.skyTop) },
          horizonColor: { value: new THREE.Color(scenePalette.skyHorizon) },
        }}
        vertexShader={`varying float vHeight;\nvoid main() {\n  vHeight = normalize(position).y;\n  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n}`}
        fragmentShader={`uniform vec3 topColor;\nuniform vec3 horizonColor;\nvarying float vHeight;\nvoid main() {\n  float blend = smoothstep(-0.18, 0.82, vHeight);\n  gl_FragColor = vec4(mix(horizonColor, topColor, blend), 1.0);\n}`}
      />
    </mesh>
  );
}
