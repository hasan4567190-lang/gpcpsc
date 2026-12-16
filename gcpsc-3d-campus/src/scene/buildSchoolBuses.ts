import * as THREE from 'three';
import type { BoxCollider } from './helpers';
import type { MaterialLibrary } from './materials';
import { MAIN_GATE } from './constants';

interface BusRig {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  frontSteerPivots: THREE.Group[];
  doorPanel: THREE.Mesh;
  doorClosedX: number;
  doorClosedZ: number;
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
}

export interface SchoolBusesResult {
  root: THREE.Group;
  update: (elapsed: number, dt: number, playerX?: number, playerZ?: number, inWalkMode?: boolean) => void;
  setEveningGlow: (intensity: number) => void;
  isBusNearGate: () => boolean;
  getDebugSnapshot: () => {
    busCount: number;
    shuttlePos: [number, number, number];
    shuttleSpeed: number;
    shuttleDoorOpen: number;
    shuttleStopped: boolean;
    nearGate: boolean;
    hasNaN: boolean;
  };
  dispose: () => void;
}

const WHEEL_R = 0.46;
const BUS_LEN = 8.4;
const BUS_W = 2.38;
const BUS_HALF_L = BUS_LEN * 0.5;
const BUS_HALF_W = BUS_W * 0.5;

const _pt = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _tanAhead = new THREE.Vector3();

function createBusSideTexture(busCode: string, routeLabel: string, maxAnisotropy: number, isCurbSide: boolean): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Clean ivory-white upper coachwork & deep cantonment bottle-green skirt
  ctx.fillStyle = '#f5f3ed';
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = '#14452f';
  ctx.fillRect(0, 96, 512, 64);

  // Vibrant golden-yellow school-bus beltline & upper roof-edge trim
  ctx.fillStyle = '#f2b705';
  ctx.fillRect(0, 86, 512, 11);
  ctx.fillRect(0, 4, 512, 7);

  // Subtle metallic rub-rail near wheel arches
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(0, 146, 512, 3);

  // Dark tinted passenger windows with soft sky reflection & vertical mullions
  // On +Z face (right side when moving +X), front is u=1 (x=512). On -Z face (left/curb side), front is u=0 (x=0).
  for (let i = 0; i < 6; i++) {
    const wx = 20 + i * 74;
    // Leave clean front-door doorway recess on the left/curb side (-Z face, u near 0)
    if (isCurbSide && i === 0) {
      ctx.fillStyle = '#0e1821';
      ctx.fillRect(wx, 18, 54, 134);
      ctx.strokeStyle = '#d4d9df';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, 18, 54, 134);
      continue;
    }
    ctx.fillStyle = '#172530';
    ctx.fillRect(wx, 20, 64, 56);
    const g = ctx.createLinearGradient(wx, 20, wx, 76);
    g.addColorStop(0, 'rgba(182, 224, 252, 0.28)');
    g.addColorStop(0.45, 'rgba(130, 186, 228, 0.10)');
    g.addColorStop(1, 'rgba(12, 20, 28, 0.15)');
    ctx.fillStyle = g;
    ctx.fillRect(wx + 2, 22, 60, 52);
    // Subtle dark rubber window gasket & center sliding-pane divider
    ctx.strokeStyle = '#0d151c';
    ctx.lineWidth = 2;
    ctx.strokeRect(wx, 20, 64, 56);
    ctx.fillStyle = 'rgba(10, 16, 22, 0.65)';
    ctx.fillRect(wx + 31, 22, 2, 52);
  }

  // Extra rear/front quarter window
  const qx = 466;
  ctx.fillStyle = '#172530';
  ctx.fillRect(qx, 20, 30, 56);
  ctx.fillStyle = 'rgba(182, 224, 252, 0.22)';
  ctx.fillRect(qx + 2, 22, 26, 22);

  // Institutional lettering on bottle-green skirt
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 21px system-ui, -apple-system, sans-serif';
  ctx.fillText('GPCPSC  ·  SCHOOL BUS', isCurbSide ? 286 : 256, 118);
  ctx.fillStyle = '#f8d568';
  ctx.font = '700 12px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${busCode}  ·  ${routeLabel}`, isCurbSide ? 286 : 256, 138);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(Math.max(maxAnisotropy, 1), 4);
  tex.needsUpdate = true;
  return tex;
}

function createFrontBoardTexture(busCode: string, maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 48;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#0d141b';
  ctx.fillRect(0, 0, 256, 48);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, 252, 44);
  ctx.fillStyle = '#fbbf24';
  ctx.font = '800 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`GPCPSC · ${busCode}`, 128, 25);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(Math.max(maxAnisotropy, 1), 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the GPCPSC school bus fleet: 3 detailed parked buses (1 curbside drop-off
 * outside the main gate + 2 inside the paved SE campus bus bay) and 1 live animated
 * shuttle bus that drives smoothly in and out through the auto-opening main gate.
 */
export function buildSchoolBuses(
  mats: MaterialLibrary,
  maxAnisotropy = 4,
  colliders?: BoxCollider[],
): SchoolBusesResult {
  const root = new THREE.Group();
  root.name = 'CampusSchoolBuses';

  const localGeos: THREE.BufferGeometry[] = [];
  const localMats: THREE.Material[] = [];
  const localTex: THREE.Texture[] = [];

  const tGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeos.push(g);
    return g;
  };
  const tMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };
  const tTex = <T extends THREE.Texture | null>(t: T): T => {
    if (t) localTex.push(t);
    return t;
  };

  // Shared coach materials (distinct roughness & metalness contrast between adjacent surfaces)
  const coachWhite = tMat(new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.42, metalness: 0.08 }));
  const coachGreen = tMat(new THREE.MeshStandardMaterial({ color: 0x14452f, roughness: 0.38, metalness: 0.1 }));
  const coachGold = tMat(new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.4, metalness: 0.14 }));
  const bumperMat = tMat(new THREE.MeshStandardMaterial({ color: 0x1e252d, roughness: 0.72, metalness: 0.25 }));
  const tireMat = tMat(new THREE.MeshStandardMaterial({ color: 0x181b1f, roughness: 0.92, metalness: 0.02 }));
  const rimMat = tMat(new THREE.MeshStandardMaterial({ color: 0xcbd2da, roughness: 0.26, metalness: 0.82 }));
  const chromeMat = tMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.92 }));
  const grilleMat = tMat(new THREE.MeshStandardMaterial({ color: 0x141a21, roughness: 0.65, metalness: 0.45 }));
  const glassMat = tMat(new THREE.MeshStandardMaterial({ color: 0x172936, roughness: 0.08, metalness: 0.22 }));
  const markerAmber = tMat(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: new THREE.Color(0xf59e0b), emissiveIntensity: 0.35, roughness: 0.3 }),
  );
  const doorMat = tMat(new THREE.MeshStandardMaterial({ color: 0x1c2f3d, roughness: 0.18, metalness: 0.25 }));
  const plateMat = tMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55, metalness: 0.04 }));

  // Shared bus geometries (bus local forward axis = +X, left/curb side = -Z, bottom = y = 0)
  const bodyGeo = tGeo(new THREE.BoxGeometry(BUS_LEN, 2.18, BUS_W));
  const roofCapGeo = tGeo(new THREE.BoxGeometry(BUS_LEN - 0.36, 0.16, BUS_W - 0.28));
  const roofStripeGeo = tGeo(new THREE.BoxGeometry(BUS_LEN + 0.02, 0.11, 0.04));
  const acPodGeo = tGeo(new THREE.BoxGeometry(2.05, 0.22, 1.42));
  const acVentGeo = tGeo(new THREE.BoxGeometry(0.56, 0.05, 1.05));
  const windshieldGeo = tGeo(new THREE.BoxGeometry(0.06, 0.96, BUS_W - 0.28));
  const destBoardGeo = tGeo(new THREE.PlaneGeometry(1.72, 0.32));
  const rearWinGeo = tGeo(new THREE.BoxGeometry(0.06, 0.78, BUS_W - 0.44));
  const fasciaGreenGeo = tGeo(new THREE.BoxGeometry(0.06, 0.62, BUS_W - 0.02));
  const fasciaGoldGeo = tGeo(new THREE.BoxGeometry(0.07, 0.11, BUS_W + 0.01));
  const grilleGeo = tGeo(new THREE.BoxGeometry(0.08, 0.34, 1.18));
  const chromeBarGeo = tGeo(new THREE.BoxGeometry(0.09, 0.04, 1.24));
  const bumperGeo = tGeo(new THREE.BoxGeometry(0.24, 0.22, BUS_W + 0.08));
  const wiperGeo = tGeo(new THREE.BoxGeometry(0.03, 0.56, 0.028));
  const lightGeo = tGeo(new THREE.BoxGeometry(0.08, 0.18, 0.34));
  const tailGeo = tGeo(new THREE.BoxGeometry(0.08, 0.22, 0.28));
  const markerGeo = tGeo(new THREE.BoxGeometry(0.08, 0.08, 0.16));
  const mirrorArmGeo = tGeo(new THREE.BoxGeometry(0.18, 0.04, 0.24));
  const mirrorHeadGeo = tGeo(new THREE.BoxGeometry(0.09, 0.34, 0.16));
  const plateGeo = tGeo(new THREE.BoxGeometry(0.06, 0.14, 0.44));
  const tireGeo = tGeo(new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.28, 16));
  tireGeo.rotateX(Math.PI * 0.5);
  const rimGeo = tGeo(new THREE.CylinderGeometry(0.25, 0.25, 0.3, 10));
  rimGeo.rotateX(Math.PI * 0.5);
  const hubGeo = tGeo(new THREE.CylinderGeometry(0.1, 0.1, 0.32, 8));
  hubGeo.rotateX(Math.PI * 0.5);
  const lugGeo = tGeo(new THREE.BoxGeometry(0.34, 0.045, 0.31));
  const doorGeo = tGeo(new THREE.BoxGeometry(0.86, 1.82, 0.06));
  const shadowGeo = tGeo(new THREE.PlaneGeometry(BUS_LEN + 1.3, BUS_W + 1.1));
  shadowGeo.rotateX(-Math.PI * 0.5);

  const createBus = (busCode: string, routeLabel: string, name: string): BusRig => {
    const g = new THREE.Group();
    g.name = name;

    const sideRightTex = tTex(createBusSideTexture(busCode, routeLabel, maxAnisotropy, false));
    const sideLeftTex = tTex(createBusSideTexture(busCode, routeLabel, maxAnisotropy, true));
    const frontTex = tTex(createFrontBoardTexture(busCode, maxAnisotropy));

    const sideRightMat = tMat(
      new THREE.MeshStandardMaterial({
        color: sideRightTex ? 0xffffff : 0xf4f2ec,
        ...(sideRightTex ? { map: sideRightTex } : {}),
        roughness: 0.4,
        metalness: 0.08,
      }),
    );
    const sideLeftMat = tMat(
      new THREE.MeshStandardMaterial({
        color: sideLeftTex ? 0xffffff : 0xf4f2ec,
        ...(sideLeftTex ? { map: sideLeftTex } : {}),
        roughness: 0.4,
        metalness: 0.08,
      }),
    );
    const frontBoardMat = tMat(
      new THREE.MeshStandardMaterial({
        color: frontTex ? 0xffffff : 0x0d141b,
        ...(frontTex ? { map: frontTex, emissiveMap: frontTex } : {}),
        emissive: new THREE.Color(0xfbbf24),
        emissiveIntensity: 0.55,
        roughness: 0.35,
      }),
    );
    const headlightMat = tMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff8dc,
        emissive: new THREE.Color(0xffe9a3),
        emissiveIntensity: 0.3,
        roughness: 0.16,
      }),
    );
    const taillightMat = tMat(
      new THREE.MeshStandardMaterial({
        color: 0xb91c1c,
        emissive: new THREE.Color(0xef4444),
        emissiveIntensity: 0.25,
        roughness: 0.22,
      }),
    );

    const add = (geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x: number, y: number, z: number, cast = false) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = cast;
      m.receiveShadow = true;
      g.add(m);
      return m;
    };

    // Soft grounded contact shadow
    const sh = new THREE.Mesh(shadowGeo, mats.contactShadow);
    sh.position.y = 0.025;
    sh.renderOrder = 1;
    g.add(sh);

    // Primary coach body (bottom sits at y = 0.52 cleanly above wheel hubs)
    const bodyMats = [coachWhite, coachWhite, coachWhite, bumperMat, sideRightMat, sideLeftMat];
    add(bodyGeo, bodyMats, 0, 1.61, 0, true);
    add(roofCapGeo, coachWhite, 0, 2.76, 0, true);
    add(roofStripeGeo, coachGold, 0, 2.66, BUS_HALF_W);
    add(roofStripeGeo, coachGold, 0, 2.66, -BUS_HALF_W);

    // Roof AC pod & intake louvers (max height ~2.98m, cleanly clears 3.65m gate arch!)
    add(acPodGeo, mats.whiteAluminum, 0.35, 2.91, 0, true);
    add(acVentGeo, grilleMat, -0.1, 3.03, 0);
    add(acVentGeo, grilleMat, 0.8, 3.03, 0);

    // Front (+X) windshield, wipers, destination header, green/gold fascia & radiator grille
    add(windshieldGeo, glassMat, BUS_HALF_L + 0.01, 1.88, 0);
    const dest = add(destBoardGeo, frontBoardMat, BUS_HALF_L + 0.02, 2.52, 0);
    dest.rotation.y = Math.PI * 0.5;
    for (const wz of [-0.42, 0.42]) {
      const wp = add(wiperGeo, bumperMat, BUS_HALF_L + 0.048, 1.56, wz);
      wp.rotation.x = 0.42;
    }
    add(fasciaGreenGeo, coachGreen, BUS_HALF_L + 0.01, 0.98, 0);
    add(fasciaGoldGeo, coachGold, BUS_HALF_L + 0.015, 1.32, 0);
    add(grilleGeo, grilleMat, BUS_HALF_L + 0.02, 0.96, 0);
    add(chromeBarGeo, chromeMat, BUS_HALF_L + 0.03, 1.05, 0);
    add(chromeBarGeo, chromeMat, BUS_HALF_L + 0.03, 0.89, 0);
    add(plateGeo, plateMat, BUS_HALF_L + 0.04, 0.72, 0);

    // Rear (-X) window, green skirt, gold stripe & license plate
    add(rearWinGeo, glassMat, -BUS_HALF_L - 0.01, 1.98, 0);
    add(fasciaGreenGeo, coachGreen, -BUS_HALF_L - 0.01, 0.98, 0);
    add(fasciaGoldGeo, coachGold, -BUS_HALF_L - 0.015, 1.32, 0);
    add(plateGeo, plateMat, -BUS_HALF_L - 0.04, 0.88, 0);

    // Heavy front & rear bumpers + headlights, tail lights & amber roof clearance markers
    add(bumperGeo, bumperMat, BUS_HALF_L + 0.08, 0.54, 0);
    add(bumperGeo, bumperMat, -BUS_HALF_L - 0.08, 0.54, 0);
    for (const lz of [-0.84, 0.84]) {
      add(lightGeo, headlightMat, BUS_HALF_L + 0.025, 0.94, lz);
      add(tailGeo, taillightMat, -BUS_HALF_L - 0.025, 0.98, lz);
      add(markerGeo, markerAmber, BUS_HALF_L + 0.015, 2.66, lz);
      add(markerGeo, markerAmber, -BUS_HALF_L - 0.015, 2.66, lz);
    }

    // Twin stalked side-view mirrors
    for (const sz of [-1, 1]) {
      add(mirrorArmGeo, bumperMat, BUS_HALF_L - 0.18, 2.1, sz * (BUS_HALF_W + 0.09));
      add(mirrorHeadGeo, bumperMat, BUS_HALF_L - 0.14, 1.96, sz * (BUS_HALF_W + 0.2));
    }

    // Animated sliding passenger door on left/curb side (-Z face, near front +X)
    const doorClosedX = BUS_HALF_L - 0.78;
    const doorClosedZ = -BUS_HALF_W - 0.02;
    const doorPanel = add(doorGeo, doorMat, doorClosedX, 1.48, doorClosedZ);

    // 4 spinning wheel assemblies (front pair inside steerable yaw pivots)
    const wheels: THREE.Object3D[] = [];
    const frontSteerPivots: THREE.Group[] = [];
    for (const wx of [-2.48, 2.48]) {
      const isFront = wx > 0;
      for (const sz of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(wx, WHEEL_R, sz * (BUS_HALF_W - 0.1));
        const wheelSpin = new THREE.Group();
        const tire = new THREE.Mesh(tireGeo, tireMat);
        tire.castShadow = true;
        tire.receiveShadow = true;
        wheelSpin.add(tire);
        wheelSpin.add(new THREE.Mesh(rimGeo, rimMat));
        wheelSpin.add(new THREE.Mesh(hubGeo, chromeMat));
        wheelSpin.add(new THREE.Mesh(lugGeo, grilleMat));
        pivot.add(wheelSpin);
        g.add(pivot);
        wheels.push(wheelSpin);
        if (isFront) frontSteerPivots.push(pivot);
      }
    }

    root.add(g);
    return {
      root: g,
      wheels,
      frontSteerPivots,
      doorPanel,
      doorClosedX,
      doorClosedZ,
      headlightMat,
      taillightMat,
    };
  };

  const pushStaticBusCollider = (cx: number, cz: number, alongX: boolean) => {
    if (!colliders) return;
    const hx = alongX ? BUS_HALF_L + 0.16 : BUS_HALF_W + 0.12;
    const hz = alongX ? BUS_HALF_W + 0.12 : BUS_HALF_L + 0.16;
    colliders.push({ minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz, minY: 0, maxY: 3.1 });
  };

  const allBuses: BusRig[] = [];

  // 1. Bus 01 — Parked curbside right outside the main gate (students alight here & enter gate)
  const bus1 = createBus('BUS 01', 'GAZIPUR CHOWRASTA', 'SchoolBus01');
  bus1.root.position.set(14.4, 0.05, MAIN_GATE.roadZ - 2.35); // z = 112.15, curb/door faces -Z (gate!)
  bus1.root.rotation.y = 0;
  bus1.doorPanel.position.set(bus1.doorClosedX - 0.78, 1.48, bus1.doorClosedZ - 0.06); // slid welcomingly open
  pushStaticBusCollider(14.4, MAIN_GATE.roadZ - 2.35, true);
  allBuses.push(bus1);

  // 2. Bus 02 — Parked inside the paved SE Campus Bus Parking Bay (north stall)
  const bus2 = createBus('BUS 02', 'JOYDEBPUR ROUTE', 'SchoolBus02');
  bus2.root.position.set(51.4, 0.04, 87.4);
  bus2.root.rotation.y = Math.PI; // faces west (-X) toward the turnaround loop
  pushStaticBusCollider(51.4, 87.4, true);
  allBuses.push(bus2);

  // 3. Bus 03 — Parked inside the paved SE Campus Bus Parking Bay (south stall)
  const bus3 = createBus('BUS 03', 'TONGI · BOARD BAZAR', 'SchoolBus03');
  bus3.root.position.set(51.4, 0.04, 93.8);
  bus3.root.rotation.y = Math.PI;
  pushStaticBusCollider(51.4, 93.8, true);
  allBuses.push(bus3);

  // 4. Bus 04 — Live animated shuttle bus driving smoothly IN & OUT through the auto-opening Main Gate!
  const shuttle = createBus('BUS 04', 'BOF CAMPUS SHUTTLE', 'SchoolBus04Shuttle');
  allBuses.push(shuttle);

  const shuttleCollider: BoxCollider = { minX: 20, maxX: 29, minZ: 113, maxZ: 116, minY: 0, maxY: 3.1 };
  colliders?.push(shuttleCollider);

  // Smooth open CatmullRom path: west BOF road -> turn north through Main Gate (28.5, 108) ->
  // loop around SE campus bus bay -> brief drop-off stop -> exit south through Main Gate -> east BOF road
  const shuttleCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-84.0, 0.05, 116.5),
      new THREE.Vector3(-24.0, 0.05, 116.5),
      new THREE.Vector3(14.0, 0.05, 116.4),
      new THREE.Vector3(24.6, 0.05, 116.0),
      new THREE.Vector3(28.3, 0.05, 112.8),
      new THREE.Vector3(29.0, 0.04, 108.0), // Straight north through Main Gate (-Z)
      new THREE.Vector3(29.1, 0.04, 100.5),
      new THREE.Vector3(29.3, 0.04, 89.5),
      new THREE.Vector3(32.2, 0.04, 82.4),
      new THREE.Vector3(37.8, 0.04, 80.4),
      new THREE.Vector3(42.2, 0.04, 84.6),
      new THREE.Vector3(42.4, 0.04, 90.6), // Campus Bus Bay drop-off stop
      new THREE.Vector3(41.8, 0.04, 95.0),
      new THREE.Vector3(38.0, 0.04, 97.8),
      new THREE.Vector3(32.6, 0.04, 98.4),
      new THREE.Vector3(29.8, 0.04, 101.0),
      new THREE.Vector3(29.1, 0.04, 104.8),
      new THREE.Vector3(29.1, 0.04, 108.8), // Straight south through Main Gate (+Z)
      new THREE.Vector3(29.7, 0.05, 114.0),
      new THREE.Vector3(35.0, 0.05, 116.5),
      new THREE.Vector3(48.0, 0.05, 116.5),
      new THREE.Vector3(114.0, 0.05, 116.5),
    ],
    false,
    'catmullrom',
    0.42,
  );
  const pathLen = shuttleCurve.getLength();

  // Locate exact arc-length distances for the gate entrance (start view) and the drop-off stop
  let stopDist = pathLen * 0.56;
  let bestStopD2 = Infinity;
  let startDist = pathLen * 0.41;
  let bestStartD2 = Infinity;
  const probeSteps = 320;
  for (let i = 0; i <= probeSteps; i++) {
    const u = i / probeSteps;
    shuttleCurve.getPointAt(u, _pt);
    const dStop = (_pt.x - 42.4) ** 2 + (_pt.z - 90.6) ** 2;
    if (dStop < bestStopD2) {
      bestStopD2 = dStop;
      stopDist = u * pathLen;
    }
    if (u < 0.48) {
      const dStart = (_pt.x - 21.0) ** 2 + (_pt.z - 115.9) ** 2;
      if (dStart < bestStartD2) {
        bestStartD2 = dStart;
        startDist = u * pathLen;
      }
    }
  }

  let shuttleDist = startDist;
  let shuttleSpeed = 4.2;
  let stopTimer = 0;
  let hasStoppedThisLap = false;
  let doorOpen = 0;
  let wheelAngle = 0;
  let eveningGlow = 0;
  let nearGate = false;

  const applyShuttlePose = (dt: number, braking: boolean) => {
    const u = THREE.MathUtils.clamp(shuttleDist / pathLen, 0, 1);
    shuttleCurve.getPointAt(u, _pt);
    shuttleCurve.getTangentAt(u, _tan);
    shuttleCurve.getTangentAt(Math.min(1, u + 0.012), _tanAhead);

    // Local forward is +X: rotating +X by yaw around +Y yields (cos yaw, 0, -sin yaw)
    const yaw = Math.atan2(-_tan.z, _tan.x);
    const yawAhead = Math.atan2(-_tanAhead.z, _tanAhead.x);
    let steer = yawAhead - yaw;
    if (steer > Math.PI) steer -= Math.PI * 2;
    if (steer < -Math.PI) steer += Math.PI * 2;
    const clampedSteer = THREE.MathUtils.clamp(steer * 1.4, -0.46, 0.46);

    shuttle.root.position.copy(_pt);
    shuttle.root.rotation.y = yaw;

    // Spin all 4 wheels matching exact traveled arc length
    wheelAngle -= (shuttleSpeed * dt) / WHEEL_R;
    for (let i = 0; i < shuttle.wheels.length; i++) {
      shuttle.wheels[i].rotation.z = wheelAngle;
    }
    for (let i = 0; i < shuttle.frontSteerPivots.length; i++) {
      shuttle.frontSteerPivots[i].rotation.y = THREE.MathUtils.damp(
        shuttle.frontSteerPivots[i].rotation.y,
        clampedSteer,
        8,
        Math.max(dt, 0.001),
      );
    }

    // Smooth sliding curb-side passenger door during drop-off stop
    const doorTarget = stopTimer > 0.4 ? 1 : 0;
    doorOpen = THREE.MathUtils.damp(doorOpen, doorTarget, 6.5, Math.max(dt, 0.001));
    shuttle.doorPanel.position.set(
      shuttle.doorClosedX - doorOpen * 0.78,
      1.48,
      shuttle.doorClosedZ - doorOpen * 0.06,
    );

    // Update brake/tail light intensity
    const tailBase = 0.25 + eveningGlow * 1.1;
    shuttle.taillightMat.emissiveIntensity = braking || stopTimer > 0 ? Math.max(1.65, tailBase) : tailBase;

    // Sync oriented axis-aligned collider for Walk mode
    const absC = Math.abs(Math.cos(yaw));
    const absS = Math.abs(Math.sin(yaw));
    const hx = absC * BUS_HALF_L + absS * BUS_HALF_W + 0.14;
    const hz = absS * BUS_HALF_L + absC * BUS_HALF_W + 0.14;
    shuttleCollider.minX = _pt.x - hx;
    shuttleCollider.maxX = _pt.x + hx;
    shuttleCollider.minZ = _pt.z - hz;
    shuttleCollider.maxZ = _pt.z + hz;

    // Check gate trigger envelope (wide enough so twin iron leaves finish opening before nose arrives)
    nearGate = Math.abs(_pt.x - MAIN_GATE.cx) < 10.5 && Math.abs(_pt.z - MAIN_GATE.z) < 11.5;
  };

  // Place shuttle smoothly on frame 0 turning toward the Main Gate
  applyShuttlePose(0, false);

  const update = (_elapsed: number, dt: number, playerX = 0, playerZ = 0, inWalkMode = false) => {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    if (safeDt <= 0) return;

    const u = THREE.MathUtils.clamp(shuttleDist / pathLen, 0, 1);
    shuttleCurve.getPointAt(u, _pt);
    shuttleCurve.getTangentAt(u, _tan);

    let targetSpeed = 8.4; // smooth cruise on open BOF road
    const inCampusOrGate = _pt.z < 114.2 && _pt.x > 16 && _pt.x < 52;
    if (inCampusOrGate) {
      targetSpeed = 4.4;
    }

    // Decelerate smoothly into the campus drop-off stop
    const distToStop = stopDist - shuttleDist;
    if (!hasStoppedThisLap && distToStop > -0.6 && distToStop < 11.0) {
      targetSpeed = Math.min(targetSpeed, Math.max(0, distToStop * 0.52));
      if (distToStop <= 0.35) {
        hasStoppedThisLap = true;
        stopTimer = 7.0;
        targetSpeed = 0;
        shuttleSpeed = 0;
      }
    }

    if (stopTimer > 0) {
      stopTimer = Math.max(0, stopTimer - safeDt);
      targetSpeed = 0;
    }

    // Yield safely if the walking player stands directly ahead of the shuttle bus
    if (inWalkMode && stopTimer <= 0) {
      const toPX = playerX - _pt.x;
      const toPZ = playerZ - _pt.z;
      const fwd = toPX * _tan.x + toPZ * _tan.z;
      const side = Math.abs(-toPX * _tan.z + toPZ * _tan.x);
      if (fwd > 2.2 && fwd < 8.0 && side < 2.2) {
        targetSpeed = 0;
      }
    }

    const braking = targetSpeed < shuttleSpeed - 0.15;
    const accelRate = braking ? 5.2 : 2.6;
    shuttleSpeed = THREE.MathUtils.damp(shuttleSpeed, targetSpeed, accelRate, safeDt);
    if (targetSpeed === 0 && shuttleSpeed < 0.04) shuttleSpeed = 0;

    shuttleDist += shuttleSpeed * safeDt;
    if (shuttleDist >= pathLen) {
      shuttleDist = 0;
      hasStoppedThisLap = false;
      stopTimer = 0;
      doorOpen = 0;
      shuttleSpeed = 7.2;
    }

    applyShuttlePose(safeDt, braking);
  };

  const setEveningGlow = (intensity: number) => {
    eveningGlow = THREE.MathUtils.clamp(intensity, 0, 1);
    for (let i = 0; i < allBuses.length; i++) {
      const isActive = allBuses[i] === shuttle;
      allBuses[i].headlightMat.emissiveIntensity = (isActive ? 0.45 : 0.15) + eveningGlow * (isActive ? 1.85 : 0.9);
      allBuses[i].taillightMat.emissiveIntensity = 0.2 + eveningGlow * 1.1;
    }
    markerAmber.emissiveIntensity = 0.3 + eveningGlow * 1.25;
  };

  const getDebugSnapshot = () => {
    const p = shuttle.root.position;
    return {
      busCount: allBuses.length,
      shuttlePos: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)] as [number, number, number],
      shuttleSpeed: +shuttleSpeed.toFixed(2),
      shuttleDoorOpen: +doorOpen.toFixed(2),
      shuttleStopped: stopTimer > 0,
      nearGate,
      hasNaN: !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z) || !Number.isFinite(shuttleSpeed),
    };
  };

  return {
    root,
    update,
    setEveningGlow,
    isBusNearGate: () => nearGate,
    getDebugSnapshot,
    dispose: () => {
      localGeos.forEach((g) => g.dispose());
      localMats.forEach((m) => m.dispose());
      localTex.forEach((t) => t.dispose());
    },
  };
}
