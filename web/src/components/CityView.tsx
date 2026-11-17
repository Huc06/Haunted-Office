"use client";

import { useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import ghostsData from "@/data/ghosts.mock.json";
import type { Ghost } from "@/lib/ghost";
import GhostPanel from "./GhostPanel";

const ghosts = ghostsData as Ghost[];

const STATUS_COLOR: Record<Ghost["status"], string> = {
  open: "#ff8a1f",
  approved: "#7bd88f",
  exorcised: "#b58cff",
  buried: "#6b6b7a",
};

// Placeholder positions. Layout is UI state and is never stored.
const POSITIONS: [number, number, number][] = [
  [-2.4, 1.6, 0],
  [-0.8, 1.9, 0.6],
  [0.8, 1.7, -0.4],
  [2.4, 1.8, 0.2],
];

function Building() {
  return (
    <mesh position={[0, 0.75, 0]}>
      <boxGeometry args={[7, 1.5, 3]} />
      <meshStandardMaterial color="#3b2a57" />
    </mesh>
  );
}

function GhostBlock({
  ghost,
  position,
  selected,
  onSelect,
}: {
  ghost: Ghost;
  position: [number, number, number];
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <mesh
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      <boxGeometry args={[0.7, 0.9, 0.7]} />
      <meshStandardMaterial
        color={STATUS_COLOR[ghost.status]}
        emissive={selected ? "#ffffff" : "#000000"}
        emissiveIntensity={selected ? 0.4 : 0}
      />
    </mesh>
  );
}

export default function CityView() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = ghosts.find((g) => g.id === selectedId) ?? null;

  return (
    <div style={{ display: "flex", height: "100vh" }}>
      <div style={{ flex: 1 }}>
        <Canvas
          camera={{ position: [0, 5, 9], fov: 50 }}
          onPointerMissed={() => setSelectedId(null)}
        >
          <color attach="background" args={["#1a1024"]} />
          <ambientLight intensity={0.6} />
          <pointLight position={[4, 6, 4]} intensity={60} color="#ffb066" />
          <Building />
          {ghosts.map((g, i) => (
            <GhostBlock
              key={g.id}
              ghost={g}
              position={POSITIONS[i % POSITIONS.length]}
              selected={g.id === selectedId}
              onSelect={() => setSelectedId(g.id)}
            />
          ))}
          <OrbitControls enablePan={false} />
        </Canvas>
      </div>
      <GhostPanel ghost={selected} />
    </div>
  );
}
