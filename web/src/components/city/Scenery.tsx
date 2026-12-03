import { useRef, useState } from "react";
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import type { Ghost } from "@/lib/ghost";
import type { CityTimeline } from "@/lib/city-timeline";
import { gravePlot, keeperWatchtowerPosition } from "./layout";
import type { Position } from "./types";
import type { LabelPlacement } from "@/lib/label-collision";
import { scenePalette } from "@/lib/palette";

const treePositions: Array<{ position: Position; blossom: boolean; size: number }> = [
  { position: [-19.1, 0, -9.2], blossom: true, size: 1.15 },
  { position: [-8.5, 0, -9.2], blossom: false, size: 0.9 },
  { position: [8.6, 0, -9.1], blossom: false, size: 1.22 },
  { position: [19.1, 0, -8.7], blossom: false, size: 0.82 },
  { position: [-19.1, 0, 1.1], blossom: false, size: 1.08 },
  { position: [-8.4, 0, 1.3], blossom: true, size: 0.88 },
  { position: [8.7, 0, 1.3], blossom: false, size: 1.18 },
  { position: [19.1, 0, 0.5], blossom: false, size: 0.96 },
  { position: [-19.1, 0, 10.9], blossom: true, size: 1.12 },
  { position: [-8.3, 0, 11.4], blossom: false, size: 0.83 },
  { position: [8.3, 0, 11.3], blossom: false, size: 1.2 },
  { position: [19, 0, 11.2], blossom: true, size: 0.94 },
];

export function Roads() {
  const dashes = Array.from({ length: 15 }, (_, index) => index);

  return (
    <group position={[0, 0.02, 0]}>
      {[-5, 5, 15].map((z) => (
        <mesh key={`cross-${z}`} position={[0, 0, z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[42, 1.5]} />
          <meshStandardMaterial color={scenePalette.dirtPath} roughness={1} />
        </mesh>
      ))}
      {[-7, 7].map((x) => (
        <mesh key={`long-${x}`} position={[x, 0.001, 1]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.5, 31]} />
          <meshStandardMaterial color={scenePalette.dirtPath} roughness={1} />
        </mesh>
      ))}
      <mesh position={[0, 0.001, -21]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.5, 13]} />
        <meshStandardMaterial color={scenePalette.dirtPath} roughness={1} />
      </mesh>
      <mesh position={[0, 0.001, 22]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.5, 13]} />
        <meshStandardMaterial color={scenePalette.dirtPath} roughness={1} />
      </mesh>
      {dashes.map((index) => (
        <mesh
          key={`dash-${index}`}
          position={[0, 0.035, -13.8 + index * 2.15]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[0.28, 0.84]} />
          <meshBasicMaterial color={scenePalette.pathMarking} />
        </mesh>
      ))}
    </group>
  );
}

export function Canal({ reducedMotion }: { reducedMotion: boolean }) {
  const ripples = useRef<THREE.Group>(null);
  const offset = useRef(0);

  useFrame((_, delta) => {
    if (reducedMotion || !ripples.current) return;
    offset.current = (offset.current + delta * 0.48) % 1.6;
    ripples.current.position.x = offset.current - 0.8;
  });

  return (
    <group>
      <mesh position={[14, 0.18, 5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[9.25, 6.2]} />
        <meshStandardMaterial color={scenePalette.water} roughness={0.3} metalness={0.12} />
      </mesh>
      <group ref={ripples} position={[14, 0.205, 5]}>
        {[-3.6, -1.8, 0, 1.8, 3.6].map((x) => (
          <mesh key={x} position={[x, 0, 0]} rotation={[0, 0.3, 0]}>
            <boxGeometry args={[0.18, 0.015, 5.5]} />
            <meshBasicMaterial color={scenePalette.waterHighlight} transparent opacity={0.65} />
          </mesh>
        ))}
      </group>
      {[-1.8, 2].map((z, index) => (
        <ToyBoat key={z} position={[16.8, 0.34, z]} color={index ? scenePalette.boatAlternate : scenePalette.boat} />
      ))}
    </group>
  );
}

export function CodeRiver() {
  return (
    <group>
      <mesh position={[22.5, 0.16, 5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.4, 31]} />
        <meshStandardMaterial color={scenePalette.water} roughness={0.34} metalness={0.1} />
      </mesh>
      {["-5", "5"].map((z) => (
        <group key={z} position={[22.5, 0.34, Number(z)]}>
          <mesh castShadow>
            <boxGeometry args={[5.2, 0.24, 1.45]} />
            <meshStandardMaterial color={scenePalette.bridgeDeck} />
          </mesh>
          {[-1.8, 1.8].map((x) => <mesh key={x} position={[x, 0.38, 0]}><boxGeometry args={[0.12, 0.72, 1.3]} /><meshStandardMaterial color={scenePalette.metal} /></mesh>)}
        </group>
      ))}
      <mesh position={[16.6, 0.035, 5]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[10, 1.5]} /><meshStandardMaterial color={scenePalette.dirtPath} roughness={1} /></mesh>
      <mesh position={[28.5, 0.035, 5]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[7, 1.5]} /><meshStandardMaterial color={scenePalette.dirtPath} roughness={1} /></mesh>
      <mesh position={[-24.5, 0.035, 5]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[9, 1.5]} /><meshStandardMaterial color={scenePalette.dirtPath} roughness={1} /></mesh>
      <mesh position={[-33, 0.035, 16.5]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[1.5, 14]} /><meshStandardMaterial color={scenePalette.dirtPath} roughness={1} /></mesh>
    </group>
  );
}

export function KeeperWatchtower({
  labelsVisible,
  labelPlacement,
  onSelect,
}: {
  labelsVisible: boolean;
  labelPlacement?: LabelPlacement;
  onSelect: () => void;
}) {
  const [x, y, z] = keeperWatchtowerPosition();
  return (
    <group position={[x, y, z]} onClick={(event) => { event.stopPropagation(); onSelect(); }}>
      <mesh castShadow position={[0, 1.7, 0]}>
        <cylinderGeometry args={[0.72, 1.05, 3.1, 8]} />
        <meshStandardMaterial color={scenePalette.wallWarmGrey} />
      </mesh>
      <mesh position={[0, 3.48, 0]}>
        <coneGeometry args={[1.18, 1.35, 8]} />
        <meshStandardMaterial color={scenePalette.docsRoof} />
      </mesh>
      <mesh position={[0, 2.15, 0.76]}>
        <sphereGeometry args={[0.16, 10, 10]} />
        <meshStandardMaterial color={scenePalette.candle} emissive={scenePalette.candleGlow} emissiveIntensity={0.8} />
      </mesh>
      <pointLight position={[0, 2.2, 0.9]} color={scenePalette.candleGlow} intensity={0.45} distance={4} />
      {labelsVisible && labelPlacement?.visible ? (
        <Html center position={[0, 4.35, 0]} zIndexRange={[19, 0]}>
          <span className="historyRuin" style={{ transform: `translate(${labelPlacement.offset.x}px, ${labelPlacement.offset.y}px)` }}>Keeper watchtower</span>
        </Html>
      ) : null}
    </group>
  );
}

function ToyBoat({ position, color }: { position: Position; color: string }) {
  return (
    <group position={position} rotation={[0, 0.28, 0]}>
      <mesh>
        <boxGeometry args={[1.25, 0.32, 2.15]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.34, -0.15]}>
        <boxGeometry args={[0.72, 0.42, 1.05]} />
        <meshStandardMaterial color={scenePalette.wallLight} />
      </mesh>
    </group>
  );
}

export function PlazaFountain() {
  const tiles = Array.from({ length: 16 }, (_, index) => index);

  return (
    <group position={[0, 0.3, -5]}>
      <mesh castShadow>
        <cylinderGeometry args={[3.55, 3.78, 0.2, 32]} />
        <meshStandardMaterial color={scenePalette.stone} />
      </mesh>
      {tiles.map((index) => {
        const angle = (index / tiles.length) * Math.PI * 2;
        return (
          <mesh
            key={index}
            position={[Math.cos(angle) * 2.65, 0.12, Math.sin(angle) * 2.65]}
            rotation={[-Math.PI / 2, angle, 0]}
          >
            <planeGeometry args={[0.68, 0.68]} />
            <meshBasicMaterial color={index % 2 ? scenePalette.wallLight : scenePalette.wallWarmGrey} />
          </mesh>
        );
      })}
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[2.25, 2.25, 0.14, 32]} />
        <meshStandardMaterial color={scenePalette.water} emissive={scenePalette.waterHighlight} emissiveIntensity={0.24} />
      </mesh>
      <mesh position={[0, 0.56, 0]}>
        <cylinderGeometry args={[0.32, 0.42, 0.65, 16]} />
        <meshStandardMaterial color={scenePalette.wallLight} />
      </mesh>
      <mesh position={[0, 1.03, 0]}>
        <sphereGeometry args={[0.23, 16, 12]} />
        <meshStandardMaterial color={scenePalette.waterHighlight} emissive={scenePalette.waterHighlight} emissiveIntensity={0.5} />
      </mesh>
      <pointLight position={[0, 1.45, 0]} color={scenePalette.waterHighlight} intensity={0.8} distance={5} />
    </group>
  );
}

export function Gate() {
  return (
    <group>
      <GateArch />
      {[-2.6, -0.9, 0.9, 2.6].map((x) => (
        <mesh key={x} position={[x, 0.18, -13.1]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.67, 20]} />
          <meshStandardMaterial color={scenePalette.candle} emissive={scenePalette.candleGlow} emissiveIntensity={0.22} />
        </mesh>
      ))}
    </group>
  );
}

function GateArch() {
  return (
    <group position={[0, 0.32, -15.1]}>
      {[-3.4, 3.4].map((x) => (
        <mesh key={x} castShadow position={[x, 1.8, 0]}>
          <boxGeometry args={[0.62, 3.2, 0.65]} />
          <meshStandardMaterial color={scenePalette.wallWarmGrey} />
        </mesh>
      ))}
      <mesh position={[0, 3.12, 0]}>
        <torusGeometry args={[3.38, 0.32, 10, 24, Math.PI]} />
        <meshStandardMaterial color={scenePalette.roofGate} />
      </mesh>
      <mesh position={[0, 3.38, 0.02]}>
        <boxGeometry args={[2.4, 0.45, 0.12]} />
        <meshStandardMaterial color={scenePalette.labelSurface} />
      </mesh>
    </group>
  );
}

export function RailYard() {
  return (
    <group>
      {[-2.2, 2.2].map((x) => (
        <group key={x}>
          {[-3.1, 3.1].map((offset) => (
            <mesh key={offset} position={[x + offset * 0.08, 0.31, 15]}>
              <boxGeometry args={[0.1, 0.1, 7.5]} />
              <meshStandardMaterial color={scenePalette.stoneDark} />
            </mesh>
          ))}
          {Array.from({ length: 10 }, (_, index) => (
            <mesh key={index} position={[x, 0.27, 11.8 + index * 0.72]}>
              <boxGeometry args={[1.35, 0.1, 0.16]} />
              <meshStandardMaterial color={scenePalette.wood} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

export function OldTown({
  timeline,
  labelsVisible,
  labelLayout,
}: {
  timeline: CityTimeline;
  labelsVisible: boolean;
  labelLayout: ReadonlyMap<string, LabelPlacement>;
}) {
  return (
    <group position={[0, 0.28, -27]}>
      {timeline.ruins.slice(0, 20).map((ruin, index) => {
        const x = -12 + (index % 8) * 3.35;
        const z = -1.5 + Math.floor(index / 8) * 2.1;
        const height = 1.6 + (index % 3) * 0.55;
        const labelPlacement = labelLayout.get(`ruin:${ruin.path}:${ruin.commitSha}`);
        return (
          <group key={`${ruin.path}-${ruin.commitSha}`} position={[x, 0, z]}>
            <mesh castShadow>
              <boxGeometry args={[1.6, height, 1.25]} />
              <meshBasicMaterial color={scenePalette.ruinOutline} wireframe transparent opacity={0.76} />
            </mesh>
            {labelsVisible && labelPlacement?.visible ? (
              <Html center position={[0, height + 1, 0]} zIndexRange={[18, 0]}>
                <span
                  className="historyRuin"
                  title={`Removed in ${ruin.shortSha}: ${ruin.subject}`}
                  style={{ transform: `translate(${labelPlacement.offset.x}px, ${labelPlacement.offset.y}px)` }}
                >
                  {ruin.path.split("/").pop()} · {ruin.shortSha}
                </span>
              </Html>
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

export function TimelineRoad({
  timeline,
  onSelectCommit,
}: {
  timeline: CityTimeline;
  onSelectCommit: (index: number) => void;
}) {
  return (
    <group>
      <mesh position={[0, 0.055, 28]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[36, 1.5]} />
        <meshStandardMaterial color={scenePalette.dirtPath} roughness={1} />
      </mesh>
      {timeline.commits.map((commit, index) => (
        <Milestone
          key={commit.sha}
          x={timeline.commits.length < 2 ? 0 : -16 + (index / (timeline.commits.length - 1)) * 32}
          date={commit.date}
          shortSha={commit.shortSha}
          onClick={() => onSelectCommit(index)}
        />
      ))}
    </group>
  );
}

function Milestone({ x, date, shortSha, onClick }: { x: number; date: string; shortSha: string; onClick: () => void }) {
  const [hovered, setHovered] = useState(false);
  const formatted = new Date(date).toLocaleDateString();
  return (
    <group position={[x, 0.46, 28]} onClick={(event) => { event.stopPropagation(); onClick(); }} onPointerOver={() => setHovered(true)} onPointerOut={() => setHovered(false)}>
      <mesh castShadow>
        <cylinderGeometry args={[0.28, 0.38, 0.8, 7]} />
        <meshStandardMaterial color={scenePalette.milestoneStone} />
      </mesh>
      <mesh position={[0, 0.46, 0]}>
        <sphereGeometry args={[0.12, 10, 10]} />
        <meshStandardMaterial color={scenePalette.candle} emissive={scenePalette.candleGlow} emissiveIntensity={0.38} />
      </mesh>
      {hovered ? <Html center position={[0, 1.2, 0]} zIndexRange={[25, 0]}><span className="historyMilestone">{formatted} · {shortSha}</span></Html> : null}
    </group>
  );
}

export function Trees() {
  return (
    <>
      {treePositions.map(({ position, blossom, size }) => (
        <ToyTree key={`${position[0]}-${position[2]}`} position={position} blossom={blossom} size={size} />
      ))}
    </>
  );
}

function ToyTree({
  position,
  blossom,
  size,
}: {
  position: Position;
  blossom: boolean;
  size: number;
}) {
  const foliage = blossom ? scenePalette.blossom : scenePalette.foliage;
  const highlight = blossom ? scenePalette.blossomHighlight : scenePalette.foliageHighlight;

  return (
    <group position={position} scale={size}>
      <mesh castShadow position={[0, 0.55, 0]}>
        <cylinderGeometry args={[0.14, 0.2, 1.1, 8]} />
        <meshStandardMaterial color={scenePalette.wood} />
      </mesh>
      <mesh castShadow position={[0, 1.42, 0]}>
        <sphereGeometry args={[0.72, 12, 10]} />
        <meshStandardMaterial color={foliage} />
      </mesh>
      <mesh castShadow position={[0.28, 1.75, 0.05]}>
        <sphereGeometry args={[0.42, 10, 8]} />
        <meshStandardMaterial color={highlight} />
      </mesh>
    </group>
  );
}

export function Graveyard({ ghosts }: { ghosts: Ghost[] }) {
  const buried = ghosts.filter((ghost) => ghost.status === "buried");
  const plots = Array.from({ length: Math.max(6, buried.length) }, (_, index) => index);

  return (
    <group>
      {plots.map((index) => <Tombstone key={index} index={index} lit={index < buried.length} />)}
      {[
        [9.7, 0.75, 11.8],
        [17.9, 0.75, 11.8],
        [9.7, 0.75, 17.6],
        [17.9, 0.75, 17.6],
      ].map(([x, y, z]) => <CornerPillar key={`${x}-${z}`} position={[x, y, z]} />)}
    </group>
  );
}

function Tombstone({ index, lit }: { index: number; lit: boolean }) {
  const plot = gravePlot(index);

  return (
    <group position={plot}>
      <mesh castShadow position={[0, 0.58, 0]}>
        <boxGeometry args={[0.62, 1.08, 0.2]} />
        <meshStandardMaterial color={scenePalette.stone} />
      </mesh>
      <mesh position={[0, 1.15, 0]}>
        <sphereGeometry args={[0.31, 12, 8, 0, Math.PI]} />
        <meshStandardMaterial color={scenePalette.stone} />
      </mesh>
      <mesh position={[0.65, 0.62, 0]}>
        <cylinderGeometry args={[0.05, 0.06, 1.2, 8]} />
        <meshStandardMaterial color={scenePalette.stoneDark} />
      </mesh>
      <mesh position={[0.65, 1.25, 0]}>
        <sphereGeometry args={[0.14, 10, 10]} />
        <meshStandardMaterial
          color={lit ? scenePalette.candle : scenePalette.metal}
          emissive={lit ? scenePalette.candleGlow : scenePalette.shadow}
          emissiveIntensity={lit ? 1.1 : 0}
        />
      </mesh>
      {lit ? <pointLight position={[0.65, 1.25, 0]} color={scenePalette.candleGlow} intensity={0.55} distance={3} /> : null}
    </group>
  );
}

function CornerPillar({ position }: { position: Position }) {
  return (
    <group position={position}>
      <mesh castShadow>
        <cylinderGeometry args={[0.22, 0.3, 1.5, 8]} />
        <meshStandardMaterial color={scenePalette.metal} />
      </mesh>
      <mesh position={[0, 0.82, 0]}>
        <sphereGeometry args={[0.22, 10, 10]} />
        <meshStandardMaterial color={scenePalette.candle} emissive={scenePalette.candleGlow} emissiveIntensity={0.45} />
      </mesh>
    </group>
  );
}
