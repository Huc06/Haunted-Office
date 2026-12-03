import { Html, Text } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import type { CityBuilding, DistrictDefinition } from "@/lib/city";
import { buildingVisualHeight, districtById } from "@/lib/city";
import type { LabelPlacement } from "@/lib/label-collision";
import type { InspectorSelection } from "../GhostPanel";
import type { Position } from "./types";
import { scenePalette } from "@/lib/palette";

interface BuildingsProps {
  buildings: CityBuilding[];
  positions: Map<string, Position>;
  selection: InspectorSelection | null;
  labelsVisible: boolean;
  labelLayout: ReadonlyMap<string, LabelPlacement>;
  markerVisible: ReadonlyMap<string, boolean>;
  dimmedBuildingIds: Set<string>;
  onSelect: (selection: InspectorSelection) => void;
  onLabelHover: (id: string | null) => void;
  onLabelFocus: (id: string) => void;
}

function stopAndSelect(
  event: ThreeEvent<MouseEvent>,
  selection: InspectorSelection,
  onSelect: (selection: InspectorSelection) => void,
) {
  event.stopPropagation();
  onSelect(selection);
}

export function DistrictLots({
  districts,
  buildings,
  ghostsPresent,
  labelsVisible,
  labelLayout,
  onSelect,
}: {
  districts: DistrictDefinition[];
  buildings: CityBuilding[];
  ghostsPresent: { gate: boolean; graveyard: boolean };
  labelsVisible: boolean;
  labelLayout: ReadonlyMap<string, LabelPlacement>;
  onSelect: (selection: InspectorSelection) => void;
}) {
  return (
    <>
      {districts.map((district) => {
        const occupied =
          buildings.some((building) => building.district === district.id) ||
          (district.id === "gate" && ghostsPresent.gate) ||
          (district.id === "graveyard" && ghostsPresent.graveyard);

        const plotColor =
          district.id === "graveyard"
            ? scenePalette.graveyardPlot
            : occupied
              ? scenePalette.districtPlot
              : scenePalette.emptyPlot;

        return (
          <group
            key={district.id}
            position={[district.x, 0, district.z]}
            onClick={(event) =>
              stopAndSelect(event, { type: "district", id: district.id }, onSelect)
            }
          >
            <mesh receiveShadow>
              <boxGeometry args={[district.width, 0.26, district.depth]} />
              <meshStandardMaterial color={plotColor} roughness={0.9} />
            </mesh>
            <mesh position={[0, 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[district.width - 0.4, district.depth - 0.4]} />
              <meshBasicMaterial
                color={district.color}
                transparent
                opacity={occupied ? 0.12 : 0.06}
              />
            </mesh>
            {labelsVisible && labelLayout.get(`district:${district.id}`)?.visible ? (
              <DistrictCard
                district={district}
                offset={labelLayout.get(`district:${district.id}`)?.offset ?? { x: 0, y: 0 }}
              />
            ) : null}
          </group>
        );
      })}
    </>
  );
}

function DistrictCard({
  district,
  offset,
}: {
  district: DistrictDefinition;
  offset: { x: number; y: number };
}) {
  const z = district.depth / 2 + 0.28;

  return (
    <Html center position={[0, 0.5, z]} zIndexRange={[20, 0]}>
      <div
        className="cityLabel districtLabel"
        aria-hidden="true"
        style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      >
        <strong>{district.name}</strong>
        <span>{district.subtitle}</span>
      </div>
    </Html>
  );
}

export function Buildings({
  buildings,
  positions,
  selection,
  labelsVisible,
  labelLayout,
  markerVisible,
  dimmedBuildingIds,
  onSelect,
  onLabelHover,
  onLabelFocus,
}: BuildingsProps) {
  return (
    <>
      {buildings.map((building) => (
        <ToyBuilding
          key={building.id}
          building={building}
          position={positions.get(building.id) ?? [0, 0, 0]}
          selected={selection?.type === "building" && selection.id === building.id}
          dimmed={dimmedBuildingIds.has(building.id)}
          labelsVisible={labelsVisible}
          labelPlacement={labelLayout.get(`building:${building.id}`)}
          markerVisible={markerVisible.get(`marker:${building.id}`) === true}
          onSelect={() => onSelect({ type: "building", id: building.id })}
          onLabelHover={(hovered) => onLabelHover(hovered ? `building:${building.id}` : null)}
          onLabelFocus={() => onLabelFocus(`building:${building.id}`)}
        />
      ))}
    </>
  );
}

function ToyBuilding({
  building,
  position,
  selected,
  dimmed,
  labelsVisible,
  labelPlacement,
  markerVisible,
  onSelect,
  onLabelHover,
  onLabelFocus,
}: {
  building: CityBuilding;
  position: Position;
  selected: boolean;
  dimmed: boolean;
  labelsVisible: boolean;
  labelPlacement?: LabelPlacement;
  markerVisible: boolean;
  onSelect: () => void;
  onLabelHover: (hovered: boolean) => void;
  onLabelFocus: () => void;
}) {
  const accent = districtById[building.district].color;
  const roofHeight = buildingVisualHeight(building);

  return (
    <group
      position={position}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
      onPointerOver={() => onLabelHover(true)}
      onPointerOut={() => onLabelHover(false)}
    >
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.7, 24]} />
        <meshBasicMaterial color={scenePalette.shadow} transparent opacity={0.16} />
      </mesh>
      <BeveledBase accent={accent} />
      {dimmed ? <DimOverlay /> : null}
      {building.kind === "spec" ? <SpecHall building={building} accent={accent} /> : null}
      {building.kind === "steering" ? <Court building={building} accent={accent} /> : null}
      {building.kind === "hook" ? <GuardTower accent={accent} /> : null}
      {building.kind === "mcp" ? <HarborPier accent={accent} /> : null}
      {building.kind === "skill" ? <Library building={building} accent={accent} /> : null}
      {building.kind === "agent" ? <Residence building={building} accent={accent} /> : null}
      {building.kind === "workflow" ? <TrainCar accent={accent} /> : null}
      {building.kind === "code" ? <CodeCabin accent={accent} /> : null}
      {building.kind === "docs" ? <DocsHall accent={accent} /> : null}
      {selected ? <SelectionRing /> : null}
      {labelsVisible && labelPlacement?.visible ? (
        <BuildingLabel label={building.label} height={roofHeight} offset={labelPlacement.offset} />
      ) : null}
      {labelsVisible && markerVisible ? (
        <LabelMarker label={building.label} onFocus={onLabelFocus} />
      ) : null}
    </group>
  );
}

function BeveledBase({ accent }: { accent: string }) {
  return (
    <>
      <mesh castShadow receiveShadow position={[0, 0.18, 0]}>
        <cylinderGeometry args={[1.48, 1.66, 0.3, 8]} />
        <meshStandardMaterial color={scenePalette.stone} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.36, 0]}>
        <cylinderGeometry args={[1.38, 1.42, 0.12, 8]} />
        <meshStandardMaterial color={accent} roughness={0.7} />
      </mesh>
    </>
  );
}

function BuildingLabel({
  label,
  height,
  offset,
}: {
  label: string;
  height: number;
  offset: { x: number; y: number };
}) {
  return (
    <Html center position={[0, height + 2.4, 0]} zIndexRange={[20, 0]}>
      <div
        className="cityLabel buildingLabel"
        aria-hidden="true"
        style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      >
        {label}
      </div>
    </Html>
  );
}

function LabelMarker({
  label,
  onFocus,
}: {
  label: string;
  onFocus: () => void;
}) {
  return (
    <Html center position={[0, 0.64, 0]} zIndexRange={[20, 0]}>
      <button
        className="labelMarker"
        type="button"
        aria-label={`Show ${label} label`}
        onFocus={onFocus}
        onClick={(event) => {
          event.stopPropagation();
          onFocus();
        }}
      />
    </Html>
  );
}

function DimOverlay() {
  return (
    <mesh position={[0, 2.2, 0]} renderOrder={2}>
      <sphereGeometry args={[2.1, 20, 14]} />
      <meshBasicMaterial color={scenePalette.dimOverlay} transparent opacity={0.24} depthWrite={false} />
    </mesh>
  );
}

function SelectionRing() {
  return (
    <mesh position={[0, 0.36, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[1.5, 1.68, 32]} />
      <meshBasicMaterial color={scenePalette.pumpkin} />
    </mesh>
  );
}

function HouseShell({
  accent,
  children,
}: {
  accent: string;
  children?: React.ReactNode;
}) {
  return (
    <>
      <mesh castShadow position={[0, 1.25, 0]}>
        <boxGeometry args={[2.3, 1.8, 1.9]} />
        <meshStandardMaterial color={scenePalette.wallWarmGrey} />
      </mesh>
      <mesh position={[0, 2.25, 0]}>
        <boxGeometry args={[2.52, 0.16, 2.12]} />
        <meshStandardMaterial color={accent} />
      </mesh>
      <DoorAndWindows />
      {children}
    </>
  );
}

function DoorAndWindows() {
  return (
    <>
      <mesh position={[0, 0.92, 0.97]}>
        <boxGeometry args={[0.42, 0.82, 0.06]} />
        <meshStandardMaterial color={scenePalette.wood} />
      </mesh>
      {[-0.72, 0.72].map((x) => (
        <mesh key={x} position={[x, 1.42, 0.98]}>
          <boxGeometry args={[0.34, 0.42, 0.06]} />
          <meshStandardMaterial color={scenePalette.candle} emissive={scenePalette.candleGlow} emissiveIntensity={0.3} />
        </mesh>
      ))}
    </>
  );
}

function SpecHall({ building, accent }: { building: CityBuilding; accent: string }) {
  const content = building.content?.type === "spec" ? building.content : null;
  const floorCount = content?.floorCount ?? 1;
  const wallHeight = 2 + (floorCount - 1) * 0.3;
  const roofY = 2.72 + (floorCount - 1) * 0.3;

  return (
    <>
      <mesh castShadow position={[0, 0.42 + wallHeight / 2, 0]}>
        <boxGeometry args={[2.3, wallHeight, 1.9]} />
        <meshStandardMaterial color={scenePalette.wallWarmGrey} />
      </mesh>
      <mesh position={[0, roofY, 0]}>
        <boxGeometry args={[2.52, 0.16, 2.12]} />
        <meshStandardMaterial color={accent} />
      </mesh>
      <mesh castShadow position={[0, roofY + 0.47, 0]} rotation={[0, Math.PI / 4, 0]}>
        <octahedronGeometry args={[0.72, 0]} />
        <meshStandardMaterial color={scenePalette.ghostGlow} emissive={scenePalette.ghostGlow} emissiveIntensity={0.3} />
      </mesh>
      <mesh position={[0, 0.92, 0.97]}>
        <boxGeometry args={[0.42, 0.82, 0.06]} />
        <meshStandardMaterial color={scenePalette.wood} />
      </mesh>
      {Array.from({ length: floorCount }, (_, index) => {
        const task = content?.floors[index];
        const windowColor = task?.done
          ? scenePalette.candle
          : task?.optional
            ? scenePalette.wallShade
            : scenePalette.dimOverlay;
        const emissiveIntensity = task?.done ? 0.6 : task?.optional ? 0.08 : 0;
        return [-0.72, 0.72].map((x) => (
          <mesh key={`${index}-${x}`} position={[x, 1.42 + index * 0.3, 0.98]}>
            <boxGeometry args={[0.28, 0.2, 0.06]} />
            <meshStandardMaterial color={windowColor} emissive={scenePalette.candleGlow} emissiveIntensity={emissiveIntensity} />
          </mesh>
        ));
      })}
      {content && content.overflowTaskCount > 0 ? <Plaque text={`+${content.overflowTaskCount}`} position={[0.82, roofY + 0.28, 1.08]} /> : null}
      <Sign text="SPEC" color={accent} position={[0, roofY - 0.15, 0.98]} />
    </>
  );
}

function Court({ building, accent }: { building: CityBuilding; accent: string }) {
  const content = building.content?.type === "steering" ? building.content : null;
  const wallHeight = content?.height ?? 2.65;
  const lampCount = content?.decisionCount ?? 0;
  const roofY = 0.42 + wallHeight;

  return (
    <>
      <mesh castShadow position={[0, 0.42 + wallHeight / 2, 0]}>
        <boxGeometry args={[2.3, wallHeight, 1.9]} />
        <meshStandardMaterial color={scenePalette.wallWarmGrey} />
      </mesh>
      <mesh position={[0, roofY, 0]}>
        <cylinderGeometry args={[1.18, 1.42, 0.35, 8]} />
        <meshStandardMaterial color={accent} />
      </mesh>
      {[-0.72, -0.24, 0.24, 0.72].map((x) => (
        <mesh key={x} position={[x, 0.68 + (wallHeight - 0.65) / 2, 1.02]}>
          <cylinderGeometry args={[0.09, 0.11, wallHeight - 0.65, 8]} />
          <meshStandardMaterial color={scenePalette.wallLight} />
        </mesh>
      ))}
      {Array.from({ length: lampCount }, (_, index) => {
        const column = index % 4;
        const row = Math.floor(index / 4);
        return <DecisionLamp key={index} position={[-0.78 + column * 0.52, roofY + 0.52 + row * 0.25, 0.72]} />;
      })}
      <Sign text="RULES" color={scenePalette.candle} position={[0, roofY + 0.42, 0.15]} />
    </>
  );
}

function GuardTower({ accent }: { accent: string }) {
  return (
    <>
      <mesh castShadow position={[0, 1.55, 0]}>
        <boxGeometry args={[1.35, 2.5, 1.35]} />
        <meshStandardMaterial color={scenePalette.wallWarmGrey} />
      </mesh>
      <mesh position={[0, 2.88, 0]}>
        <cylinderGeometry args={[0.88, 0.88, 0.18, 12]} />
        <meshStandardMaterial color={accent} />
      </mesh>
      <mesh position={[0, 3.35, 0]}>
        <coneGeometry args={[1, 0.9, 4]} />
        <meshStandardMaterial color={scenePalette.metal} />
      </mesh>
      <mesh position={[0, 2.7, 0.76]}>
        <sphereGeometry args={[0.2, 12, 12]} />
        <meshStandardMaterial color={scenePalette.candle} emissive={scenePalette.candleGlow} emissiveIntensity={0.8} />
      </mesh>
      <Sign text="HOOK" color={accent} position={[0, 2.2, 0.7]} />
    </>
  );
}

function HarborPier({ accent }: { accent: string }) {
  return (
    <>
      <mesh castShadow position={[0, 0.55, 0]}>
        <boxGeometry args={[2.85, 0.42, 2.5]} />
        <meshStandardMaterial color={scenePalette.wood} />
      </mesh>
      <HouseShell accent={accent}>
        <mesh position={[0.82, 2.25, 0.7]}>
          <cylinderGeometry args={[0.07, 0.09, 2.4, 8]} />
          <meshStandardMaterial color={scenePalette.candle} />
        </mesh>
        <mesh position={[0.82, 3.35, 0.7]}>
          <sphereGeometry args={[0.14, 10, 10]} />
          <meshStandardMaterial color={scenePalette.candle} emissive={scenePalette.candleGlow} emissiveIntensity={0.8} />
        </mesh>
        <Sign text="MCP" color={accent} position={[0, 2.62, 0.98]} />
      </HouseShell>
    </>
  );
}

function Library({ building, accent }: { building: CityBuilding; accent: string }) {
  const shelfCount = building.content?.type === "skill" ? building.content.shelfCount : 0;
  return (
    <HouseShell accent={accent}>
      <mesh castShadow position={[0, 2.78, 0]}>
        <boxGeometry args={[1.48, 0.85, 1.48]} />
        <meshStandardMaterial color={scenePalette.wallWarmGrey} />
      </mesh>
      <mesh position={[0, 3.38, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[1.2, 0.8, 4]} />
        <meshStandardMaterial color={accent} />
      </mesh>
      {Array.from({ length: shelfCount }, (_, index) => {
        const column = index % 2;
        const row = Math.floor(index / 2);
        return (
          <mesh key={index} position={[-0.48 + column * 0.96, 1.08 + row * 0.24, 1.05]}>
            <boxGeometry args={[0.68, 0.08, 0.1]} />
            <meshStandardMaterial color={scenePalette.wood} />
          </mesh>
        );
      })}
      <Sign text="SKILL" color={accent} position={[0, 2.58, 0.98]} />
    </HouseShell>
  );
}

function Residence({ building, accent }: { building: CityBuilding; accent: string }) {
  const resourceCount = building.content?.type === "agent" ? building.content.resourceCount : 0;
  return (
    <HouseShell accent={accent}>
      <mesh position={[0, 2.76, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[1.58, 1.15, 4]} />
        <meshStandardMaterial color={accent} />
      </mesh>
      <mesh position={[0.72, 2.65, -0.25]}>
        <boxGeometry args={[0.3, 0.9, 0.3]} />
        <meshStandardMaterial color={scenePalette.metal} />
      </mesh>
      {Array.from({ length: resourceCount }, (_, index) => (
        <mesh key={index} position={[0.72, 2.38 + index * 0.16, -0.08]}>
          <sphereGeometry args={[0.08, 10, 10]} />
          <meshStandardMaterial color={scenePalette.candle} emissive={scenePalette.candleGlow} emissiveIntensity={0.65} />
        </mesh>
      ))}
      <Sign text="AGENT" color={accent} position={[0, 2.55, 0.98]} />
    </HouseShell>
  );
}

function TrainCar({ accent }: { accent: string }) {
  return (
    <>
      <mesh castShadow position={[0, 0.62, 0]}>
        <boxGeometry args={[2.75, 0.42, 1.48]} />
        <meshStandardMaterial color={scenePalette.metal} />
      </mesh>
      <mesh castShadow position={[0, 1.35, 0]}>
        <boxGeometry args={[2.45, 1.15, 1.3]} />
        <meshStandardMaterial color={accent} />
      </mesh>
      <mesh position={[0, 2.05, 0]}>
        <boxGeometry args={[2.65, 0.2, 1.45]} />
        <meshStandardMaterial color={scenePalette.wallWarmGrey} />
      </mesh>
      {[-0.9, 0.9].map((x) => (
        <mesh key={x} position={[x, 0.42, 0.73]} rotation={[-Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.23, 0.23, 0.12, 12]} />
          <meshStandardMaterial color={scenePalette.stoneDark} />
        </mesh>
      ))}
      <Sign text="FLOW" color={scenePalette.labelText} position={[0, 1.55, 0.7]} />
    </>
  );
}

function CodeCabin({ accent }: { accent: string }) {
  return (
    <HouseShell accent={accent}>
      <mesh position={[0, 2.76, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[1.45, 0.9, 4]} />
        <meshStandardMaterial color={accent} />
      </mesh>
      {[-0.52, 0, 0.52].map((x) => (
        <mesh key={x} position={[x, 1.42, 1.06]}>
          <boxGeometry args={[0.3, 0.15, 0.08]} />
          <meshStandardMaterial color={scenePalette.candle} emissive={scenePalette.candleGlow} emissiveIntensity={0.34} />
        </mesh>
      ))}
      <Sign text="CODE" color={accent} position={[0, 2.58, 0.98]} />
    </HouseShell>
  );
}

function DocsHall({ accent }: { accent: string }) {
  return (
    <HouseShell accent={accent}>
      <mesh position={[0, 2.78, 0]}>
        <boxGeometry args={[2.2, 0.5, 1.72]} />
        <meshStandardMaterial color={scenePalette.wallLight} />
      </mesh>
      {[-0.55, 0, 0.55].map((x) => (
        <mesh key={x} position={[x, 2.82, 0.9]}>
          <boxGeometry args={[0.34, 0.1, 0.06]} />
          <meshStandardMaterial color={scenePalette.candle} emissive={scenePalette.candleGlow} emissiveIntensity={0.36} />
        </mesh>
      ))}
      <Sign text="DOCS" color={accent} position={[0, 2.55, 0.98]} />
    </HouseShell>
  );
}

function Plaque({ text, position }: { text: string; position: Position }) {
  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[0.38, 0.24, 0.06]} />
        <meshStandardMaterial color={scenePalette.candle} emissive={scenePalette.candleGlow} emissiveIntensity={0.35} />
      </mesh>
      <Text position={[0, 0, 0.04]} anchorX="center" anchorY="middle" color={scenePalette.labelSurface} fontSize={0.11}>
        {text}
      </Text>
    </group>
  );
}

function DecisionLamp({ position }: { position: Position }) {
  return (
    <group position={position}>
      <mesh>
        <sphereGeometry args={[0.12, 10, 10]} />
        <meshStandardMaterial color={scenePalette.candle} emissive={scenePalette.candleGlow} emissiveIntensity={0.8} />
      </mesh>
      <pointLight color={scenePalette.candleGlow} intensity={0.24} distance={2.2} />
    </group>
  );
}

function Sign({ text, color, position }: { text: string; color: string; position: Position }) {
  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[0.82, 0.28, 0.06]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <Text position={[0, 0, 0.04]} anchorX="center" anchorY="middle" color={scenePalette.labelSurface} fontSize={0.13}>
        {text}
      </Text>
    </group>
  );
}
