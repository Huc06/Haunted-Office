import { useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { ContactShadows } from "@react-three/drei";
import type { CityData, CityRelation } from "@/lib/city";
import { relatedBuildingIds, relationOwnerId, visibleRelations } from "@/lib/city-relations";
import { DISTRICTS } from "@/lib/city";
import type { Ghost } from "@/lib/ghost";
import type { InspectorSelection } from "../GhostPanel";
import { Buildings, DistrictLots } from "./Buildings";
import { CameraRig } from "./CameraRig";
import { Crew } from "./Crew";
import { Ghosts } from "./Ghosts";
import { Relations } from "./Relations";
import { buildPositions, hostForGhost } from "./layout";
import { Canal, Gate, Graveyard, PlazaFountain, RailYard, Roads, Trees } from "./Scenery";
import type { CameraFocus, Flight } from "./types";

interface CitySceneProps {
  city: CityData;
  ghosts: Ghost[];
  selection: InspectorSelection | null;
  relations: CityRelation[];
  labelsVisible: boolean;
  focus: CameraFocus;
  flights: Flight[];
  reducedMotion: boolean;
  leftOverlayOpen: boolean;
  onSelect: (selection: InspectorSelection | null) => void;
}

export function CityScene({
  city,
  ghosts,
  selection,
  relations,
  labelsVisible,
  focus,
  flights,
  reducedMotion,
  leftOverlayOpen,
  onSelect,
}: CitySceneProps) {
  const positions = useMemo(() => buildPositions(city.buildings), [city.buildings]);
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

  return (
    <Canvas
      shadows="percentage"
      camera={{ position: [0, 28, 33], fov: 32, near: 0.5, far: 240 }}
      onPointerMissed={() => onSelect(null)}
    >
      <color attach="background" args={["#78c9df"]} />
      <hemisphereLight args={["#ecf9ff", "#749d63", 1.15]} />
      <directionalLight
        castShadow
        position={[24, 38, 22]}
        intensity={2.1}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-34}
        shadow-camera-right={34}
        shadow-camera-top={34}
        shadow-camera-bottom={-34}
      />
      <directionalLight position={[-28, 18, -24]} intensity={0.3} color="#bbeeff" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[82, 82]} />
        <meshStandardMaterial color="#86d663" roughness={0.95} />
      </mesh>
      <Roads />
      <Canal reducedMotion={reducedMotion} />
      <Gate />
      <DistrictLots
        districts={DISTRICTS}
        buildings={city.buildings}
        ghostsPresent={{ gate: gateHasGhost, graveyard: graveyardHasGhost }}
        labelsVisible={labelsVisible}
        onSelect={onSelect}
      />
      <PlazaFountain />
      <RailYard />
      <Graveyard ghosts={ghosts} />
      <Trees />
      <Buildings
        buildings={city.buildings}
        positions={positions}
        selection={selection}
        labelsVisible={labelsVisible}
        dimmedBuildingIds={selectedOwner ? new Set(city.buildings.filter((building) => building.id !== selectedOwner && !relatedBuildings.has(building.id)).map((building) => building.id)) : new Set()}
        onSelect={onSelect}
      />
      <Crew
        crew={city.crew}
        selection={selection}
        labelsVisible={labelsVisible}
        dimmedIds={selectedOwner ? new Set(city.crew.filter((member) => !relatedOwners.has(member.path)).map((member) => member.id)) : new Set()}
        reducedMotion={reducedMotion}
        onSelect={onSelect}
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
      <ContactShadows
        position={[0, 0.015, 0]}
        scale={60}
        resolution={512}
        far={16}
        opacity={0.32}
        blur={2.5}
        color="#34514d"
      />
      <CameraRig
        focus={focus}
        reducedMotion={reducedMotion}
        leftOverlayOpen={leftOverlayOpen}
      />
    </Canvas>
  );
}
