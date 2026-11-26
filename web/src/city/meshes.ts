// Procedural meshes for the city. Shapes and textures are generated in code.
import * as THREE from 'three';
import type { GhostType } from '@/lib/ghost';
import type { CityBuilding, CrewId } from './types';
import { DISTRICTS, GATE_SLOTS, GRAVE_PLOTS } from './layout';

export function createBeveledBoxGeo(
  w: number,
  h: number,
  d: number,
  radius = 0.14,
  bevel = 0.05,
): THREE.BufferGeometry {
  const hw = Math.max(0.04, w * 0.5 - bevel);
  const hd = Math.max(0.04, d * 0.5 - bevel);
  const r = Math.min(radius, hw * 0.85, hd * 0.85);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const extrudeDepth = Math.max(0.02, h - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 5,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

export interface CityTextures {
  plazaTex: THREE.CanvasTexture;
  roadTex: THREE.CanvasTexture;
  waterTex: THREE.CanvasTexture;
  shadowDiscTex: THREE.CanvasTexture;
  dispose: () => void;
}

export function createCityTextures(maxAnisotropy: number): CityTextures {
  // 1. Warm sandstone plaza pavers
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 256;
  pCanvas.height = 256;
  const pCtx = pCanvas.getContext('2d')!;
  pCtx.fillStyle = '#e7d6bd';
  pCtx.fillRect(0, 0, 256, 256);
  const tileShades = ['#f6ead7', '#f0dec4', '#f8efe0', '#ecd7ba'];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      pCtx.fillStyle = tileShades[(row * 3 + col) % tileShades.length];
      pCtx.beginPath();
      pCtx.roundRect(col * 64 + 4, row * 64 + 4, 56, 56, 10);
      pCtx.fill();
    }
  }
  const plazaTex = new THREE.CanvasTexture(pCanvas);
  plazaTex.colorSpace = THREE.SRGBColorSpace;
  plazaTex.wrapS = THREE.RepeatWrapping;
  plazaTex.wrapT = THREE.RepeatWrapping;
  plazaTex.repeat.set(3, 3);
  plazaTex.anisotropy = maxAnisotropy;

  // 2. Sunny Asphalt Boulevard with crisp curb & golden center dashes
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 256;
  rCanvas.height = 256;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#7b869c';
  rCtx.fillRect(0, 0, 256, 256);
  rCtx.strokeStyle = '#d9e0ec';
  rCtx.lineWidth = 14;
  rCtx.strokeRect(7, 7, 242, 242);
  rCtx.fillStyle = '#fcc936';
  rCtx.beginPath();
  rCtx.roundRect(118, 28, 20, 70, 8);
  rCtx.roundRect(118, 158, 20, 70, 8);
  rCtx.fill();
  const roadTex = new THREE.CanvasTexture(rCanvas);
  roadTex.colorSpace = THREE.SRGBColorSpace;
  roadTex.wrapS = THREE.RepeatWrapping;
  roadTex.wrapT = THREE.RepeatWrapping;
  roadTex.anisotropy = maxAnisotropy;

  // 3. Sparkling Turquoise Canal Water
  const wCanvas = document.createElement('canvas');
  wCanvas.width = 256;
  wCanvas.height = 256;
  const wCtx = wCanvas.getContext('2d')!;
  wCtx.fillStyle = '#33b8eb';
  wCtx.fillRect(0, 0, 256, 256);
  wCtx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  wCtx.lineWidth = 4;
  for (let i = 0; i < 12; i++) {
    wCtx.beginPath();
    const y = (i * 22 + 10) % 256;
    wCtx.moveTo(0, y);
    wCtx.bezierCurveTo(64, y - 7, 192, y + 7, 256, y);
    wCtx.stroke();
  }
  const waterTex = new THREE.CanvasTexture(wCanvas);
  waterTex.colorSpace = THREE.SRGBColorSpace;
  waterTex.wrapS = THREE.RepeatWrapping;
  waterTex.wrapT = THREE.RepeatWrapping;
  waterTex.repeat.set(3, 6);
  waterTex.anisotropy = maxAnisotropy;

  // 4. Soft warm contact shadow disc
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 128;
  sCanvas.height = 128;
  const sCtx = sCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(30, 42, 60, 0.38)');
  grad.addColorStop(0.55, 'rgba(30, 42, 60, 0.16)');
  grad.addColorStop(1, 'rgba(30, 42, 60, 0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);
  const shadowDiscTex = new THREE.CanvasTexture(sCanvas);
  shadowDiscTex.colorSpace = THREE.SRGBColorSpace;

  return {
    plazaTex,
    roadTex,
    waterTex,
    shadowDiscTex,
    dispose: () => {
      plazaTex.dispose();
      roadTex.dispose();
      waterTex.dispose();
      shadowDiscTex.dispose();
    },
  };
}

function addShadowDisc(
  group: THREE.Group,
  shadowDiscTex: THREE.CanvasTexture,
  w: number,
  d: number,
) {
  const mat = new THREE.MeshBasicMaterial({
    map: shadowDiscTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.015;
  group.add(plane);
}

/**
 * Ground, canal, roads, district pads, plaza fountain, gate pads, rails, graveyard posts and trees
 */
export function buildCityEnvironment(
  textures: CityTextures,
  isSoftwareGl: boolean,
): {
  envGroup: THREE.Group;
  waterMesh: THREE.Mesh;
  districtPickMeshes: THREE.Mesh[];
} {
  const envGroup = new THREE.Group();
  const districtPickMeshes: THREE.Mesh[] = [];

  // Lush sunny spring-green island lawn extending into sky-blue horizon
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x86d663,
    roughness: 0.88,
    metalness: 0.02,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  ground.receiveShadow = !isSoftwareGl;
  envGroup.add(ground);

  // Inner city meadow terrace slab with warm stone edge
  const islandBase = new THREE.Mesh(
    createBeveledBoxGeo(60, 0.35, 56, 1.5, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x9de37a, roughness: 0.85 }),
  );
  islandBase.position.set(0, -0.32, -1);
  islandBase.receiveShadow = !isSoftwareGl;
  envGroup.add(islandBase);

  // Canal along the east waterfront (Harbor, MCP)
  const canalMat = new THREE.MeshStandardMaterial({
    map: textures.waterTex,
    color: 0x45c8f5,
    roughness: 0.18,
    metalness: 0.12,
  });
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(16, 86), canalMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(28.5, 0.01, 2);
  waterMesh.receiveShadow = !isSoftwareGl;
  envGroup.add(waterMesh);

  // Warm sandstone canal quay wall
  const quayWall = new THREE.Mesh(
    createBeveledBoxGeo(0.75, 0.48, 86, 0.08, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xe8d7bd, roughness: 0.78 }),
  );
  quayWall.position.set(20.6, -0.08, 2);
  envGroup.add(quayWall);

  // Two boats moored near the Harbor
  [
    { z: -1.5, hull: 0xff7c6b, cabin: 0xfff8eb },
    { z: 9.5, hull: 0xffc845, cabin: 0xffffff },
  ].forEach((b) => {
    const boat = new THREE.Group();
    boat.position.set(27.2, 0.06, b.z);
    const hull = new THREE.Mesh(
      createBeveledBoxGeo(1.4, 0.45, 2.8, 0.32, 0.06),
      new THREE.MeshStandardMaterial({ color: b.hull, roughness: 0.45 }),
    );
    const cabin = new THREE.Mesh(
      createBeveledBoxGeo(0.95, 0.55, 1.3, 0.14, 0.04),
      new THREE.MeshStandardMaterial({ color: b.cabin, roughness: 0.55 }),
    );
    cabin.position.y = 0.42;
    boat.add(hull, cabin);
    envGroup.add(boat);
  });

  // Avenues connecting the districts
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.roadTex,
    color: 0xffffff,
    roughness: 0.75,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const roadSegments: { x: number; z: number; w: number; d: number }[] = [
    { x: 0, z: -13.25, w: 3.1, d: 11.5 },
    { x: 0, z: -7.5, w: 36, d: 2.8 },
    { x: -18, z: 4.5, w: 2.8, d: 24 },
    { x: 0, z: 4.5, w: 2.8, d: 24 },
    { x: -9, z: 4.5, w: 18, d: 2.6 },
    { x: 9, z: 4.5, w: 18, d: 2.4 },
  ];

  roadSegments.forEach((seg) => {
    const road = new THREE.Mesh(new THREE.BoxGeometry(seg.w, 0.08, seg.d), roadMat);
    road.position.set(seg.x, 0.01, seg.z);
    road.receiveShadow = !isSoftwareGl;
    envGroup.add(road);
  });

  // District pads with warm raised toy-city curbs
  Object.values(DISTRICTS).forEach((dist) => {
    const padGeo = createBeveledBoxGeo(dist.width, 0.18, dist.depth, 0.55, 0.06);
    const padMat = new THREE.MeshStandardMaterial({
      color: dist.padColor,
      map: dist.id === 'plaza' ? textures.plazaTex : null,
      roughness: 0.76,
      metalness: 0.03,
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(dist.centerX, -0.02, dist.centerZ);
    pad.receiveShadow = !isSoftwareGl;
    pad.userData = { pickType: 'district', districtId: dist.id };
    envGroup.add(pad);
    districtPickMeshes.push(pad);

    // Subtle colored curb border
    const rimGeo = new THREE.EdgesGeometry(
      new THREE.BoxGeometry(dist.width - 0.16, 0.03, dist.depth - 0.16),
    );
    const rimMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(dist.accentHex),
      transparent: true,
      opacity: 0.55,
    });
    const rim = new THREE.LineSegments(rimGeo, rimMat);
    rim.position.set(dist.centerX, 0.17, dist.centerZ);
    envGroup.add(rim);
  });

  // Central Plaza circular sandstone fountain / sundial centerpiece
  const plazaRing = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.1, 0.16, 28),
    new THREE.MeshStandardMaterial({ color: 0xf6ead7, roughness: 0.72 }),
  );
  plazaRing.position.set(0, 0.12, -7.5);
  plazaRing.receiveShadow = !isSoftwareGl;
  envGroup.add(plazaRing);

  const plazaBasin = new THREE.Mesh(
    new THREE.CylinderGeometry(1.35, 1.55, 0.45, 16),
    new THREE.MeshStandardMaterial({ color: 0xe6d3b5, roughness: 0.68 }),
  );
  plazaBasin.position.set(0, 0.36, -7.5);
  envGroup.add(plazaBasin);

  const plazaWater = new THREE.Mesh(
    new THREE.CylinderGeometry(1.12, 1.12, 0.08, 16),
    new THREE.MeshStandardMaterial({ color: 0x3ec5f2, roughness: 0.18 }),
  );
  plazaWater.position.set(0, 0.58, -7.5);
  envGroup.add(plazaWater);

  const astrolabe = new THREE.Mesh(
    new THREE.TorusGeometry(0.5, 0.06, 10, 24),
    new THREE.MeshStandardMaterial({
      color: 0xffc836,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.28,
      roughness: 0.25,
      metalness: 0.75,
    }),
  );
  astrolabe.position.set(0, 1.25, -7.5);
  astrolabe.rotation.x = Math.PI / 5;
  envGroup.add(astrolabe);

  // Gate queue floor pads
  GATE_SLOTS.forEach((slot) => {
    const slotPad = new THREE.Mesh(
      createBeveledBoxGeo(1.3, 0.09, 1.3, 0.24, 0.03),
      new THREE.MeshStandardMaterial({
        color: 0xffdf7a,
        roughness: 0.55,
      }),
    );
    slotPad.position.set(slot.worldX, 0.13, slot.worldZ);
    envGroup.add(slotPad);
  });

  // Rail yard (workflows): sleepers and rails
  const sleeperMat = new THREE.MeshStandardMaterial({
    color: 0x8d5b32,
    roughness: 0.85,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.28,
    metalness: 0.82,
  });
  for (let x = -7.2; x <= 7.2; x += 0.75) {
    const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 1.75), sleeperMat);
    sleeper.position.set(x, 0.18, 16.5);
    envGroup.add(sleeper);
  }
  [-0.58, 0.58].forEach((rz) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.1, 0.11), railMat);
    rail.position.set(0, 0.24, 16.5 + rz);
    envGroup.add(rail);
  });

  // Graveyard corner posts
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.65,
  });
  const fencePosts: [number, number][] = [
    [12.2, 12.6],
    [15.8, 12.6],
    [20.2, 12.6],
    [23.8, 12.6],
    [12.2, 20.4],
    [23.8, 20.4],
    [12.2, 16.5],
    [23.8, 16.5],
  ];
  fencePosts.forEach(([fx, fz]) => {
    const post = new THREE.Mesh(createBeveledBoxGeo(0.32, 1.05, 0.32, 0.08, 0.03), pillarMat);
    post.position.set(fx, 0.15, fz);
    envGroup.add(post);
  });

  // Pastel Toy-City Trees (rounded oak & sakura puffs via InstancedMesh!)
  const treePositions: [number, number, number][] = [
    [-27, -20, 1.15],
    [-26, -13, 0.95],
    [-27, -1.5, 1.1],
    [-27, 10, 1.0],
    [-26, 21, 1.2],
    [-9.5, -23, 1.05],
    [9.5, -23, 1.1],
    [-9.5, 23, 1.0],
    [9.5, 23, 1.15],
    [25, 22, 1.05],
    [13, 21.8, 0.95],
    [-24, 24, 1.2],
    [0, 24.5, 1.05],
    [-8, -14, 0.9],
    [8, -14, 0.92],
  ];
  const trunkGeo = new THREE.CylinderGeometry(0.15, 0.22, 0.95, 8);
  const crownGeo = new THREE.IcosahedronGeometry(0.95, 1);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x9c6639, roughness: 0.85 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treePositions.length);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  const foliagePalette = [0x58c964, 0x6ee07a, 0xff9ec2, 0xfcc358, 0x4fb86e];
  treePositions.forEach(([tx, tz, sc], idx) => {
    m.makeScale(sc, sc, sc);
    m.setPosition(tx, 0.45 * sc, tz);
    trunks.setMatrixAt(idx, m);
    m.setPosition(tx, 1.55 * sc, tz);
    crowns.setMatrixAt(idx, m);
    c.setHex(foliagePalette[idx % foliagePalette.length]);
    crowns.setColorAt(idx, c);
  });
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  envGroup.add(trunks, crowns);

  return { envGroup, waterMesh, districtPickMeshes };
}

/**
 * Composite 5-12 part pastel toy-city buildings (cream stone, colorful roofs, awnings, bright windows)
 */
export function createBuildingMesh(
  building: CityBuilding,
  shadowDiscTex: THREE.CanvasTexture,
  isSoftwareGl: boolean,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(building.worldX, 0.16, building.worldZ);

  const creamWallMat = new THREE.MeshStandardMaterial({
    color: 0xfff8eb,
    roughness: 0.68,
    metalness: 0.02,
  });
  const warmStoneMat = new THREE.MeshStandardMaterial({
    color: 0xead8be,
    roughness: 0.74,
    metalness: 0.03,
  });
  const slateTrimMat = new THREE.MeshStandardMaterial({
    color: 0x4b5c78,
    roughness: 0.58,
    metalness: 0.1,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: building.accentColor,
    roughness: 0.38,
    metalness: 0.08,
  });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x9fe4ff,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.22,
    roughness: 0.18,
    metalness: 0.15,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xffc836,
    roughness: 0.25,
    metalness: 0.65,
  });

  if (building.kind === 'spec_hall') {
    addShadowDisc(group, shadowDiscTex, 3.5, 3.5);
    const plinth = new THREE.Mesh(createBeveledBoxGeo(2.9, 0.35, 2.7, 0.18, 0.04), warmStoneMat);
    group.add(plinth);
    const body = new THREE.Mesh(createBeveledBoxGeo(2.5, 2.0, 2.3, 0.18, 0.06), creamWallMat);
    body.position.y = 0.32;
    body.castShadow = !isSoftwareGl;
    group.add(body);
    const roof = new THREE.Mesh(createBeveledBoxGeo(2.85, 0.45, 2.65, 0.18, 0.05), accentMat);
    roof.position.y = 2.28;
    group.add(roof);
    const skylight = new THREE.Mesh(createBeveledBoxGeo(1.3, 0.42, 1.1, 0.12, 0.04), windowMat);
    skylight.position.y = 2.68;
    group.add(skylight);
    [-0.65, 0.65].forEach((wx) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.75, 0.14), windowMat);
      win.position.set(wx, 1.35, 1.14);
      group.add(win);
    });
  } else if (building.kind === 'skill_library') {
    addShadowDisc(group, shadowDiscTex, 3.5, 3.5);
    const base = new THREE.Mesh(createBeveledBoxGeo(2.8, 0.3, 2.8, 0.18, 0.04), warmStoneMat);
    group.add(base);
    const tier1 = new THREE.Mesh(createBeveledBoxGeo(2.45, 1.35, 2.45, 0.16, 0.05), creamWallMat);
    tier1.position.y = 0.28;
    tier1.castShadow = !isSoftwareGl;
    group.add(tier1);
    const eave1 = new THREE.Mesh(createBeveledBoxGeo(2.9, 0.28, 2.9, 0.16, 0.04), accentMat);
    eave1.position.y = 1.6;
    group.add(eave1);
    const tier2 = new THREE.Mesh(createBeveledBoxGeo(1.75, 0.95, 1.75, 0.14, 0.04), creamWallMat);
    tier2.position.y = 1.85;
    group.add(tier2);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.95, 4), accentMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.2;
    group.add(roof);
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.14), windowMat);
    win.position.set(0, 1.0, 1.22);
    group.add(win);
  } else if (building.kind === 'steering_court') {
    addShadowDisc(group, shadowDiscTex, 3.6, 3.4);
    const steps = new THREE.Mesh(createBeveledBoxGeo(3.0, 0.42, 2.8, 0.16, 0.04), warmStoneMat);
    group.add(steps);
    const hall = new THREE.Mesh(createBeveledBoxGeo(2.55, 2.2, 2.35, 0.16, 0.05), creamWallMat);
    hall.position.y = 0.4;
    hall.castShadow = !isSoftwareGl;
    group.add(hall);
    [-0.9, -0.3, 0.3, 0.9].forEach((px) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.05, 10), creamWallMat);
      col.position.set(px, 1.42, 1.22);
      group.add(col);
    });
    const pediment = new THREE.Mesh(createBeveledBoxGeo(2.95, 0.42, 2.75, 0.14, 0.04), accentMat);
    pediment.position.y = 2.6;
    group.add(pediment);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      goldMat,
    );
    dome.position.y = 3.0;
    group.add(dome);
  } else if (building.kind === 'hook_tower') {
    addShadowDisc(group, shadowDiscTex, 2.9, 2.9);
    const plinth = new THREE.Mesh(createBeveledBoxGeo(2.1, 0.4, 2.1, 0.16, 0.04), warmStoneMat);
    group.add(plinth);
    const shaft = new THREE.Mesh(createBeveledBoxGeo(1.55, 2.4, 1.55, 0.16, 0.05), creamWallMat);
    shaft.position.y = 0.38;
    shaft.castShadow = !isSoftwareGl;
    group.add(shaft);
    const deck = new THREE.Mesh(createBeveledBoxGeo(2.05, 0.36, 2.05, 0.14, 0.04), accentMat);
    deck.position.y = 2.75;
    group.add(deck);
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.55, 12), goldMat);
    beacon.position.y = 3.35;
    group.add(beacon);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.75, 4), slateTrimMat);
    hat.rotation.y = Math.PI / 4;
    hat.position.y = 3.95;
    group.add(hat);
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.14), accentMat);
    barrier.position.set(1.2, 0.9, 0.85);
    barrier.rotation.z = 0.25;
    group.add(barrier);
  } else if (building.kind === 'mcp_pier') {
    addShadowDisc(group, shadowDiscTex, 3.2, 4.0);
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xc88442, roughness: 0.78 });
    const deck = new THREE.Mesh(createBeveledBoxGeo(2.45, 0.28, 3.4, 0.14, 0.04), woodMat);
    deck.position.y = 0.22;
    group.add(deck);
    const shed = new THREE.Mesh(createBeveledBoxGeo(1.9, 1.5, 1.85, 0.14, 0.05), creamWallMat);
    shed.position.set(0, 0.48, -0.5);
    shed.castShadow = !isSoftwareGl;
    group.add(shed);
    const roof = new THREE.Mesh(createBeveledBoxGeo(2.2, 0.3, 2.15, 0.12, 0.04), accentMat);
    roof.position.set(0, 1.98, -0.5);
    group.add(roof);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.2, 8), goldMat);
    mast.position.set(0.75, 1.4, 1.0);
    group.add(mast);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.35), goldMat);
    boom.position.set(0.75, 2.35, 1.45);
    boom.rotation.x = -0.25;
    group.add(boom);
    const buoy = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), windowMat);
    buoy.position.set(-0.75, 0.72, 1.35);
    group.add(buoy);
  } else if (building.kind === 'agent_house') {
    addShadowDisc(group, shadowDiscTex, 3.2, 3.2);
    const porch = new THREE.Mesh(createBeveledBoxGeo(2.6, 0.28, 2.5, 0.16, 0.04), warmStoneMat);
    group.add(porch);
    const cottage = new THREE.Mesh(createBeveledBoxGeo(2.2, 1.55, 2.0, 0.16, 0.05), creamWallMat);
    cottage.position.y = 0.26;
    cottage.castShadow = !isSoftwareGl;
    group.add(cottage);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.75, 1.25, 4), accentMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 2.38;
    group.add(roof);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.8, 0.32), slateTrimMat);
    chimney.position.set(0.55, 2.45, -0.35);
    group.add(chimney);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.85, 0.14), goldMat);
    door.position.set(0, 0.72, 1.0);
    group.add(door);
  } else if (building.kind === 'workflow_car') {
    addShadowDisc(group, shadowDiscTex, 3.4, 2.2);
    const chassis = new THREE.Mesh(createBeveledBoxGeo(2.8, 0.32, 1.65, 0.12, 0.03), slateTrimMat);
    chassis.position.y = 0.35;
    group.add(chassis);
    [-0.95, 0.95].forEach((wx) => {
      [-0.72, 0.72].forEach((wz) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 12), goldMat);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(wx, 0.24, wz);
        group.add(wheel);
      });
    });
    const carBody = new THREE.Mesh(createBeveledBoxGeo(2.55, 1.25, 1.5, 0.16, 0.05), accentMat);
    carBody.position.y = 0.68;
    carBody.castShadow = !isSoftwareGl;
    group.add(carBody);
    const roofCap = new THREE.Mesh(createBeveledBoxGeo(2.65, 0.25, 1.58, 0.12, 0.03), creamWallMat);
    roofCap.position.y = 1.92;
    group.add(roofCap);
    const headlamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), windowMat);
    headlamp.position.set(0, 1.4, 0.78);
    group.add(headlamp);
  }

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(3.1, building.roofHeight + 0.6, 3.1),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = (building.roofHeight + 0.6) * 0.5;
  hitProxy.userData = { pickType: 'building', buildingId: building.id };
  group.add(hitProxy);

  return group;
}

/**
 * A ghost: perched on a building, waiting at the Gate, or lying in the Graveyard
 */
export function createGhostMesh(
  ghostId: string,
  type: GhostType,
  shadowDiscTex: THREE.CanvasTexture,
): THREE.Group {
  const group = new THREE.Group();

  const colorMap: Record<GhostType, { body: number; emissive: number }> = {
    decision: { body: 0xff5a79, emissive: 0xe11d48 },
    'stale-task': { body: 0xffb72b, emissive: 0xd97706 },
  };
  const palette = colorMap[type];

  const spectralMat = new THREE.MeshStandardMaterial({
    color: palette.body,
    emissive: palette.emissive,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.94,
    roughness: 0.28,
    metalness: 0.05,
  });

  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.15, 14, 1, false), spectralMat);
  cloak.position.y = 0.62;
  group.add(cloak);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 14), spectralMat);
  head.position.y = 1.15;
  group.add(head);

  // Big expressive dark cartoon eyes with white highlight
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x140c04 });
  [-0.15, 0.15].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), eyeMat);
    eye.position.set(ex, 1.18, 0.38);
    group.add(eye);
  });

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.48, 0.06, 8, 22),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 1.75;
  group.add(halo);

  const scroll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.44, 10),
    new THREE.MeshStandardMaterial({ color: 0xfff3c4, roughness: 0.45 }),
  );
  scroll.rotation.z = Math.PI / 3;
  scroll.position.set(0.64, 1.05, 0.15);
  group.add(scroll);
  group.userData.scrollMesh = scroll;
  group.userData.haloMesh = halo;

  addShadowDisc(group, shadowDiscTex, 1.35, 1.35);

  const hitProxy = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 10, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 1.0;
  hitProxy.userData = { pickType: 'ghost', ghostId };
  group.add(hitProxy);

  return group;
}

/**
 * The four crew members in the Plaza
 */
export function createCrewMesh(
  crewId: CrewId,
  worldX: number,
  worldZ: number,
  facingY: number,
  shadowDiscTex: THREE.CanvasTexture,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(worldX, 0.16, worldZ);
  group.rotation.y = facingY;
  addShadowDisc(group, shadowDiscTex, 1.5, 1.5);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x140c04 });

  if (crewId === 'Chief') {
    const coatMat = new THREE.MeshStandardMaterial({ color: 0x4f46e5, roughness: 0.42 });
    const coat = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.35, 12), coatMat);
    coat.position.y = 0.72;
    group.add(coat);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.45 }),
    );
    head.position.y = 1.48;
    group.add(head);
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.08, 14),
      new THREE.MeshStandardMaterial({ color: 0x261708, roughness: 0.5 }),
    );
    brim.position.y = 1.78;
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.3, 0.44, 14),
      new THREE.MeshStandardMaterial({ color: 0x261708, roughness: 0.5 }),
    );
    crown.position.y = 2.02;
    group.add(brim, crown);
    const ledger = new THREE.Mesh(
      createBeveledBoxGeo(0.58, 0.12, 0.44, 0.05, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xffd447, roughness: 0.35 }),
    );
    ledger.position.set(0.48, 1.15, 0.35);
    ledger.rotation.set(-0.35, -0.3, 0.15);
    group.add(ledger);
    group.userData.propMesh = ledger;
  } else if (crewId === 'Scout') {
    const batMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.32,
      transparent: true,
      opacity: 0.94,
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), batMat);
    body.scale.set(0.95, 1.2, 0.9);
    body.position.y = 1.35;
    group.add(body);
    [-0.18, 0.18].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 6), batMat);
      ear.position.set(ex, 1.85, 0);
      group.add(ear);
    });
    const wingGeo = new THREE.BoxGeometry(0.85, 0.08, 0.48);
    const leftWing = new THREE.Mesh(wingGeo, batMat);
    leftWing.position.set(-0.62, 1.4, 0);
    const rightWing = new THREE.Mesh(wingGeo, batMat);
    rightWing.position.set(0.62, 1.4, 0);
    group.add(leftWing, rightWing);
    group.userData.wingLeft = leftWing;
    group.userData.wingRight = rightWing;
    [-0.12, 0.12].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), eyeMat);
      eye.position.set(ex, 1.42, 0.32);
      group.add(eye);
    });
  } else if (crewId === 'Builder') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xff6b8b, roughness: 0.38 });
    const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.56, 1.25, 10), bodyMat);
    cloak.position.y = 0.68;
    group.add(cloak);
    const patch = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.34, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xffdf24, roughness: 0.4 }),
    );
    patch.position.set(-0.18, 0.72, 0.34);
    patch.rotation.z = 0.25;
    group.add(patch);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), bodyMat);
    head.position.y = 1.42;
    group.add(head);
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.16, 0.16),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    visor.position.set(0, 1.44, 0.32);
    group.add(visor);
    const tool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.7, 8),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.75, roughness: 0.25 }),
    );
    tool.position.set(0.52, 1.15, 0.25);
    tool.rotation.z = -0.5;
    group.add(tool);
    group.userData.propMesh = tool;
  } else {
    const robeMat = new THREE.MeshStandardMaterial({ color: 0x26c47f, roughness: 0.4 });
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.54, 1.35, 12), robeMat);
    robe.position.y = 0.72;
    group.add(robe);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), robeMat);
    hood.position.y = 1.44;
    group.add(hood);
    const lantern = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.2, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffdf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.45,
      }),
    );
    lantern.position.set(-0.5, 1.1, 0.3);
    group.add(lantern);
    group.userData.propMesh = lantern;
    [-0.12, 0.12].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), eyeMat);
      eye.position.set(ex, 1.46, 0.33);
      group.add(eye);
    });
  }

  const hitProxy = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 10, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 1.05;
  hitProxy.userData = { pickType: 'crew', crewId };
  group.add(hitProxy);

  return group;
}

/**
 * Tombstones in the Graveyard
 */
export function createGraveTombstones(
  shadowDiscTex: THREE.CanvasTexture,
): { group: THREE.Group; slotLamps: THREE.Mesh[] } {
  const group = new THREE.Group();
  const slotLamps: THREE.Mesh[] = [];
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.75 });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });

  GRAVE_PLOTS.forEach((plot) => {
    const plotGroup = new THREE.Group();
    plotGroup.position.set(plot.worldX, 0.16, plot.worldZ);
    addShadowDisc(plotGroup, shadowDiscTex, 1.8, 1.8);

    const slab = new THREE.Mesh(createBeveledBoxGeo(1.25, 0.18, 1.5, 0.12, 0.03), baseMat);
    plotGroup.add(slab);

    const headstone = new THREE.Mesh(createBeveledBoxGeo(0.9, 1.05, 0.28, 0.22, 0.04), stoneMat);
    headstone.position.set(0, 0.16, -0.45);
    plotGroup.add(headstone);

    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 10, 10),
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.1,
      }),
    );
    lamp.position.set(0.45, 0.34, 0.35);
    plotGroup.add(lamp);
    slotLamps.push(lamp);

    group.add(plotGroup);
  });

  return { group, slotLamps };
}

export function createBurstRingMesh(): THREE.Mesh {
  const geo = new THREE.TorusGeometry(0.85, 0.11, 10, 28);
  geo.rotateX(Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x26c42f,
    transparent: true,
    opacity: 0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  return mesh;
}
