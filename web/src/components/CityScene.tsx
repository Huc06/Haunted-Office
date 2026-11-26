"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Ghost } from "@/lib/ghost";
import {
  CREW_MEMBERS,
  DISTRICTS,
  DISTRICT_ORDER,
  findHost,
  type GhostAnchor,
} from "@/city/layout";
import {
  buildCityEnvironment,
  createBuildingMesh,
  createBurstRingMesh,
  createCityTextures,
  createCrewMesh,
  createGhostMesh,
  createGraveTombstones,
  type CityTextures,
} from "@/city/meshes";
import type { CameraFocusRequest, CityBuilding, CitySelection, CrewId } from "@/city/types";

interface CitySceneProps {
  buildings: CityBuilding[];
  ghosts: Ghost[];
  anchors: Map<string, GhostAnchor>;
  selection: CitySelection;
  showLabels: boolean;
  focusRequest: CameraFocusRequest | null;
  onSelect: (sel: CitySelection) => void;
}

const SKY = 0x69ccf7;
const PICK_PRIORITY = ["ghost", "crew", "building", "district"] as const;

function isShown(obj: THREE.Object3D | null): boolean {
  for (let o = obj; o; o = o.parent) if (!o.visible) return false;
  return true;
}

function pickFromHits(hits: THREE.Intersection[]): CitySelection {
  for (const p of PICK_PRIORITY) {
    const hit = hits.find((h) => h.object.userData?.pickType === p && isShown(h.object));
    if (!hit) continue;
    const ud = hit.object.userData;
    if (p === "ghost") return { type: "ghost", id: ud.ghostId };
    if (p === "crew") return { type: "crew", id: ud.crewId };
    if (p === "building") return { type: "building", id: ud.buildingId };
    return { type: "district", id: ud.districtId };
  }
  return null;
}

/** Image-based lighting from three's built-in room environment. */
function SceneEnvironment() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    pmrem.dispose();
    return () => {
      scene.environment = null;
      env.dispose();
    };
  }, [gl, scene]);
  return null;
}

function Environment({ textures, ghosts }: { textures: CityTextures; ghosts: Ghost[] }) {
  const { envGroup } = useMemo(() => buildCityEnvironment(textures, false), [textures]);
  const graves = useMemo(() => createGraveTombstones(textures.shadowDiscTex), [textures]);
  const buried = ghosts.filter((g) => g.status === "buried").length;

  // Light one lamp per occupied grave.
  useEffect(() => {
    graves.slotLamps.forEach((lamp, i) => {
      const mat = lamp.material as THREE.MeshStandardMaterial;
      const on = i < buried;
      mat.emissive.setHex(on ? 0x38bdf8 : 0x334155);
      mat.emissiveIntensity = on ? 1.1 : 0.1;
    });
  }, [graves, buried]);

  useFrame(({ clock }) => {
    textures.waterTex.offset.y = (clock.elapsedTime * 0.04) % 1;
  });

  return (
    <>
      <primitive object={envGroup} />
      <primitive object={graves.group} />
    </>
  );
}

function Building({ building, textures }: { building: CityBuilding; textures: CityTextures }) {
  const mesh = useMemo(
    () => createBuildingMesh(building, textures.shadowDiscTex, false),
    [building, textures],
  );
  return <primitive object={mesh} />;
}

function Crew({ id, textures }: { id: CrewId; textures: CityTextures }) {
  const c = CREW_MEMBERS.find((m) => m.id === id)!;
  const mesh = useMemo(
    () => createCrewMesh(c.id, c.worldX, c.worldZ, c.facingY, textures.shadowDiscTex),
    [c, textures],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (id === "Scout") {
      mesh.position.y = 0.25 + Math.sin(t * 3.4) * 0.18;
      const wl = mesh.userData.wingLeft as THREE.Mesh | undefined;
      const wr = mesh.userData.wingRight as THREE.Mesh | undefined;
      if (wl && wr) {
        const flap = Math.sin(t * 8.5) * 0.42;
        wl.rotation.z = flap;
        wr.rotation.z = -flap;
      }
    } else {
      mesh.position.y = 0.12 + Math.sin(t * 2.2 + mesh.position.x) * 0.08;
      const prop = mesh.userData.propMesh as THREE.Mesh | undefined;
      if (prop) prop.rotation.y = t * 0.9;
    }
  });
  return <primitive object={mesh} />;
}

interface Flight {
  from: THREE.Vector3;
  to: THREE.Vector3;
  start: number;
  duration: number;
  arc: number;
  shrink: boolean;
  color: number;
}

const FLIGHT_COLOR: Record<GhostAnchor["place"], number> = {
  building: 0x38bdf8,
  gate: 0x38bdf8,
  grave: 0x94a3b8,
  gone: 0x34d399,
};

/** A ghost floats at its anchor and flies when the anchor changes. */
function GhostFigure({
  ghost,
  anchor,
  textures,
}: {
  ghost: Ghost;
  anchor: GhostAnchor;
  textures: CityTextures;
}) {
  const mesh = useMemo(() => createGhostMesh(ghost.id, ghost.type, textures.shadowDiscTex), [ghost.id, ghost.type, textures]);
  const burst = useMemo(() => createBurstRingMesh(), []);
  const pos = useRef(new THREE.Vector3(anchor.x, anchor.y, anchor.z));
  const flight = useRef<Flight | null>(null);
  const last = useRef<GhostAnchor>(anchor);

  useEffect(() => {
    const prev = last.current;
    last.current = anchor;
    if (prev.x === anchor.x && prev.y === anchor.y && prev.z === anchor.z && prev.place === anchor.place) return;
    const long = anchor.place === "grave" || prev.place === "grave";
    flight.current = {
      from: pos.current.clone(),
      to: new THREE.Vector3(anchor.x, anchor.y, anchor.z),
      start: performance.now(),
      duration: long ? 780 : 560,
      arc: long ? 7.5 : 3.2,
      shrink: anchor.place === "gone",
      color: FLIGHT_COLOR[anchor.place],
    };
  }, [anchor]);

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const f = flight.current;
    if (f) {
      const p = Math.min(1, (performance.now() - f.start) / f.duration);
      const ease = 1 - Math.pow(1 - p, 3);
      pos.current.lerpVectors(f.from, f.to, ease);
      mesh.visible = true;
      mesh.position.set(pos.current.x, pos.current.y + Math.sin(p * Math.PI) * f.arc, pos.current.z);
      mesh.scale.setScalar(f.shrink ? Math.max(0.05, 1 - ease) : 1);
      mesh.rotation.y += delta * 5.5;
      burst.visible = true;
      burst.position.set(f.from.x, f.from.y + 0.5, f.from.z);
      burst.scale.setScalar(0.8 + p * 2.8);
      const bm = burst.material as THREE.MeshBasicMaterial;
      bm.color.setHex(f.color);
      bm.opacity = Math.max(0, 1 - p);
      if (p >= 1) flight.current = null;
      return;
    }
    burst.visible = false;
    if (anchor.place === "gone") {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    const buried = anchor.place === "grave";
    mesh.scale.setScalar(buried ? 0.72 : 1);
    const bob = Math.sin(t * 2.8 + anchor.x) * (buried ? 0.08 : 0.16);
    pos.current.set(anchor.x, anchor.y, anchor.z);
    mesh.position.set(anchor.x, anchor.y + bob, anchor.z);
    mesh.rotation.y = Math.sin(t * 0.9 + anchor.z) * 0.35;
    const scroll = mesh.userData.scrollMesh as THREE.Mesh | undefined;
    if (scroll) scroll.position.y = 1.05 + Math.sin(t * 3.5) * 0.08;
  });

  return (
    <>
      <primitive object={mesh} />
      <primitive object={burst} />
    </>
  );
}

const _tether = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

/** Pulsing ring under the selection, and a tether from a waiting or buried ghost to its building. */
function SelectionMarker({
  selection,
  buildings,
  ghosts,
  anchors,
}: {
  selection: CitySelection;
  buildings: CityBuilding[];
  ghosts: Ghost[];
  anchors: Map<string, GhostAnchor>;
}) {
  const ring = useMemo(() => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(1.45, 1.85, 32),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    );
    m.rotation.x = -Math.PI / 2;
    return m;
  }, []);
  const tether = useMemo(() => {
    const geo = new THREE.BufferGeometry().setFromPoints(_tether);
    return new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.85 }));
  }, []);

  useFrame(({ clock }) => {
    const pulse = 1 + Math.sin(clock.elapsedTime * 4) * 0.08;
    tether.visible = false;
    ring.visible = false;
    if (!selection) return;
    if (selection.type === "ghost") {
      const g = ghosts.find((x) => x.id === selection.id);
      const a = g ? anchors.get(g.id) : undefined;
      if (!g || !a || a.place === "gone") return;
      ring.visible = true;
      ring.position.set(a.x, Math.max(0.18, a.y - 0.1), a.z);
      ring.scale.setScalar(0.85 * pulse);
      const host = findHost(g, buildings);
      if (host && a.place === "grave") {
        _tether[0].set(a.x, a.y + 0.9, a.z);
        _tether[1].set((a.x + host.worldX) / 2, Math.max(a.y, host.roofHeight) + 4.2, (a.z + host.worldZ) / 2);
        _tether[2].set(host.worldX, host.roofHeight + 0.4, host.worldZ);
        tether.geometry.setFromPoints(_tether);
        tether.visible = true;
      }
    } else if (selection.type === "building") {
      const b = buildings.find((x) => x.id === selection.id);
      if (!b) return;
      ring.visible = true;
      ring.position.set(b.worldX, 0.22, b.worldZ);
      ring.scale.setScalar(1.35 * pulse);
    } else if (selection.type === "crew") {
      const c = CREW_MEMBERS.find((m) => m.id === selection.id);
      if (!c) return;
      ring.visible = true;
      ring.position.set(c.worldX, 0.2, c.worldZ);
      ring.scale.setScalar(0.85 * pulse);
    } else {
      const d = DISTRICTS[selection.id];
      ring.visible = true;
      ring.position.set(d.centerX, 0.18, d.centerZ);
      ring.scale.setScalar(2.4 * pulse);
    }
  });

  return (
    <>
      <primitive object={ring} />
      <primitive object={tether} />
    </>
  );
}

/** Damped camera moves toward a focus request; any user drag cancels it. */
function CameraRig({ focusRequest }: { focusRequest: CameraFocusRequest | null }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const goal = useRef<{ active: boolean; x: number; z: number; dy: number; dz: number }>({
    active: false,
    x: 0,
    z: -1,
    dy: 34,
    dz: 34,
  });

  useEffect(() => {
    if (!focusRequest) return;
    const d = focusRequest.distance;
    goal.current = { active: true, x: focusRequest.x, z: focusRequest.z, dy: d * 0.95, dz: d * 0.98 };
  }, [focusRequest]);

  useFrame(({ camera }, delta) => {
    const c = controls.current;
    const g = goal.current;
    if (!c || !g.active) return;
    const dt = Math.min(delta, 0.1);
    c.target.x = THREE.MathUtils.damp(c.target.x, g.x, 6, dt);
    c.target.z = THREE.MathUtils.damp(c.target.z, g.z, 6, dt);
    camera.position.x = THREE.MathUtils.damp(camera.position.x, g.x, 6, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, g.dy, 6, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, g.z + g.dz, 6, dt);
    if (Math.abs(c.target.x - g.x) < 0.08 && Math.abs(c.target.z - g.z) < 0.08) g.active = false;
    c.update();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      target={[0, 0, -1]}
      minDistance={14}
      maxDistance={76}
      minPolarAngle={Math.PI / 7}
      maxPolarAngle={Math.PI / 2.45}
      screenSpacePanning={false}
      onStart={() => {
        goal.current.active = false;
      }}
    />
  );
}

const LABEL_Z: [number, number] = [10, 0];

function Label({
  position,
  visible,
  children,
}: {
  position: [number, number, number];
  visible: boolean;
  children: React.ReactNode;
}) {
  if (!visible) return null;
  return (
    <Html position={position} zIndexRange={LABEL_Z} style={{ pointerEvents: "none" }}>
      <div style={{ transform: "translate(-50%, -100%)", pointerEvents: "auto" }}>{children}</div>
    </Html>
  );
}

function SceneLabels({
  buildings,
  ghosts,
  anchors,
  selection,
  showLabels,
  onSelect,
}: Omit<CitySceneProps, "focusRequest">) {
  return (
    <>
      {DISTRICT_ORDER.map((id) => {
        const d = DISTRICTS[id];
        const selected = selection?.type === "district" && selection.id === id;
        const here = ghosts.filter((g) => {
          const a = anchors.get(g.id);
          if (!a) return false;
          if (id === "gate") return a.place === "gate";
          if (id === "graveyard") return a.place === "grave";
          return a.place === "building" && findHost(g, buildings)?.district === id;
        }).length;
        const empty =
          id !== "gate" && id !== "graveyard" && id !== "plaza" && !buildings.some((b) => b.district === id);
        return (
          <Label key={id} position={[d.centerX, 0.35, d.centerZ + d.depth * 0.48]} visible={showLabels}>
            <button
              type="button"
              onClick={() => onSelect({ type: "district", id })}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-colors border-2 border-[#140c04] shadow-[0_2px_0_#140c04] cursor-pointer ${
                selected ? "bg-[#ffdf24] text-[#261708]" : "bg-[#fff9ed] text-[#261708] hover:bg-[#ffefc2]"
              }`}
            >
              <span className="font-display font-bold">{d.name}</span>
              <span className="text-[#8b6c48] mx-1">·</span>
              <span className="text-[#6b4d2b] font-semibold">{d.tag}</span>
              {empty && (
                <>
                  <span className="text-[#8b6c48] mx-1">·</span>
                  <span className="text-[#8b6c48] font-semibold">empty lot</span>
                </>
              )}
              {here > 0 && (
                <>
                  <span className="text-[#8b6c48] mx-1">·</span>
                  <span className="tabular-nums font-extrabold text-[#d9264e]">
                    {here} {here === 1 ? "ghost" : "ghosts"}
                  </span>
                </>
              )}
            </button>
          </Label>
        );
      })}

      {CREW_MEMBERS.map((c) => {
        const selected = selection?.type === "crew" && selection.id === c.id;
        return (
          <Label key={c.id} position={[c.worldX, 2.55, c.worldZ]} visible={showLabels}>
            <button
              type="button"
              onClick={() => onSelect({ type: "crew", id: c.id })}
              className={`px-2.5 py-0.5 rounded-lg text-[11px] font-semibold whitespace-nowrap border-2 border-[#140c04] shadow-[0_2px_0_#140c04] transition-colors cursor-pointer ${
                selected ? "bg-[#ffdf24] text-[#261708]" : "bg-[#493214] text-[#fff9ed] hover:bg-[#5f421c]"
              }`}
            >
              <span className={`font-display font-bold ${selected ? "" : "text-[#ffe14d]"}`}>{c.id}</span>
            </button>
          </Label>
        );
      })}

      {ghosts.map((g) => {
        const a = anchors.get(g.id);
        if (!a || a.place === "gone") return null;
        const selected = selection?.type === "ghost" && selection.id === g.id;
        const prefix = a.place === "grave" ? "Grave:" : a.place === "gate" ? "Gate:" : "Ghost:";
        const color = g.type === "decision" ? "#e11d48" : "#c26100";
        return (
          <Label key={g.id} position={[a.x, a.y + 1.85, a.z]} visible={showLabels}>
            <button
              type="button"
              onClick={() => onSelect({ type: "ghost", id: g.id })}
              className={`px-2.5 py-1 rounded-lg text-[11px] whitespace-nowrap border-2 border-[#140c04] shadow-[0_3px_0_#140c04] transition-colors text-left cursor-pointer ${
                selected ? "bg-[#ffe8a3] text-[#261708]" : "bg-[#fff9ed] text-[#261708] hover:bg-[#fff1c9]"
              }`}
            >
              <span className="font-bold block leading-tight max-w-[195px] truncate">
                <span style={{ color }} className="mr-1 font-extrabold">
                  {prefix}
                </span>
                {g.type === "decision" ? "broke a decision" : "stale task"}
              </span>
              <span className="font-mono-code text-[10px] font-semibold text-[#8c4a00] block leading-tight mt-0.5">
                {g.source.split("/").pop()}
              </span>
            </button>
          </Label>
        );
      })}
    </>
  );
}

export default function CityScene(props: CitySceneProps) {
  const { buildings, ghosts, anchors, selection, focusRequest, onSelect } = props;
  // Textures are created once per mount and disposed on unmount.
  const textures = useMemo(() => (typeof document === "undefined" ? null : createCityTextures(8)), []);
  useEffect(() => () => textures?.dispose(), [textures]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6) return; // a drag, not a click
    const sel = pickFromHits(e.intersections);
    if (sel) onSelect(sel);
  };

  const handleMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = pickFromHits(e.intersections) ? "pointer" : "grab";
  };

  if (!textures) return null;

  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      camera={{ fov: 32, near: 0.5, far: 220, position: [0, 35, 34] }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.toneMappingExposure = 1.12;
      }}
      onPointerLeave={() => {
        document.body.style.cursor = "";
      }}
    >
      <color attach="background" args={[SKY]} />
      <fogExp2 attach="fog" args={[SKY, 0.0042]} />
      <SceneEnvironment />
      <hemisphereLight args={[0xe0f7ff, 0x7bc958, 1.1]} />
      <directionalLight
        position={[24, 38, 22]}
        intensity={1.85}
        color={0xfff5db}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={4}
        shadow-camera-far={110}
        shadow-camera-left={-36}
        shadow-camera-right={36}
        shadow-camera-top={36}
        shadow-camera-bottom={-36}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      <directionalLight position={[-28, 18, -24]} intensity={0.65} color={0xbbeeff} />

      <group onClick={handleClick} onPointerMove={handleMove}>
        <Environment textures={textures} ghosts={ghosts} />
        {buildings.map((b) => (
          <Building key={b.id} building={b} textures={textures} />
        ))}
        {CREW_MEMBERS.map((c) => (
          <Crew key={c.id} id={c.id} textures={textures} />
        ))}
        {ghosts.map((g) => {
          const a = anchors.get(g.id);
          return a ? <GhostFigure key={g.id} ghost={g} anchor={a} textures={textures} /> : null;
        })}
      </group>

      <SelectionMarker selection={selection} buildings={buildings} ghosts={ghosts} anchors={anchors} />
      <SceneLabels {...props} />
      <CameraRig focusRequest={focusRequest} />
    </Canvas>
  );
}
