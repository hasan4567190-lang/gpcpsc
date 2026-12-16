import * as THREE from 'three';
import { BRICK, EXPANDED_BRICK_FLOORS, FLOOR_H, PLINTH_H, floorBaseY } from './constants';
import type { MaterialLibrary } from './materials';
import { addBox, BoxBatcher, type BoxCollider, type WalkSurface } from './helpers';
import { addFireExtinguisher, addFloorPlaque, addStairFlight } from './buildStaircases';
import {
  addDoorFrame,
  addInteriorWindow,
  addSegmentedWall,
  ClassroomSystem,
  furnishRoom,
  type RoomKind,
} from './buildClassrooms';
import type { LiftState } from '../types/campus';

// Shared College Building interior core coordinates (imported by buildBrickBuilding for exact slab cutouts)
export const COLLEGE_LIFT = {
  xMin: -32.0,
  xMax: -28.8,
  cx: -30.4,
  zMin: -5.4,
  zMax: -2.4,
  cz: -3.9,
  doorW: 1.56,
  doorH: 2.18,
  leafW: 0.78,
  slideDist: 0.74,
} as const;

export const COLLEGE_STAIR = {
  xMin: -27.6,
  xMax: -23.16,
  zMin: -8.8,
  zFlightEnd: -7.0,
  zFlightStart: -3.8,
  zMax: -2.4,
  f1XMin: -27.52,
  f1XMax: -25.56,
  gapXMin: -25.56,
  gapXMax: -25.24,
  f2XMin: -25.24,
  f2XMax: -23.28,
} as const;

// Exact ground-floor 2-bay lobby automatic sliding glass doorway span
const BAY_W = (BRICK.width - BRICK.pierW * (BRICK.bays + 1)) / BRICK.bays;
export const COLLEGE_LOBBY = {
  xMin: BRICK.xMin + BRICK.pierW + 4 * (BAY_W + BRICK.pierW),
  xMax: BRICK.xMax - BRICK.pierW * 1.28,
  get width() {
    return this.xMax - this.xMin;
  },
  get cx() {
    return (this.xMin + this.xMax) * 0.5;
  },
  frameT: 0.34,
  glassZ: BRICK.frontZ - BRICK.recessDepth + 0.08,
} as const;

export const COLLEGE_FLOOR_CODES = ['GF', '2F', '3F', '4F', '5F', '6F', 'R'] as const;
export const COLLEGE_FLOOR_YS: number[] = Array.from({ length: EXPANDED_BRICK_FLOORS + 1 }, (_, f) =>
  f === EXPANDED_BRICK_FLOORS ? floorBaseY(f) + 0.26 : floorBaseY(f) + 0.02,
);

export interface AutoDoorRefs {
  leftLeaf: THREE.Group;
  rightLeaf: THREE.Group;
  leftClosedX: number;
  rightClosedX: number;
  slideDist: number;
  sensorLedMat: THREE.MeshStandardMaterial;
  triggerX: number;
  triggerZ: number;
}

export interface CollegeUpdateOutput {
  /** True while the auto-door or elevator/lift is actively animating (keeps software WebGL ticking). */
  animating: boolean;
  /** Non-null when the player is riding inside the elevator cabin and should match its exact floor elevation. */
  rideY: number | null;
  /** True when the player is locked inside a closed/moving elevator cabin. */
  lockInCab: boolean;
  /** Latest snapshot of elevator proximity/status for the React HUD. */
  liftState: LiftState;
  /** True if the visible lift HUD state changed this frame. */
  liftStateChanged: boolean;
}

export interface CollegeInteriorController {
  ceilingFans: THREE.Group[];
  classrooms: ClassroomSystem;
  callLift: (floorIndex: number) => void;
  getLiftState: () => LiftState;
  update: (
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    inWalkMode: boolean,
    extraDoorTrigger?: boolean,
  ) => CollegeUpdateOutput;
  dispose: () => void;
}

function playLiftDing(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [880, 1174.66]; // gentle warm A5 -> D6 chime
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.0001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.06, now + i * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.6);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore audio errors when autoplay is restricted
  }
}

function addCollegeFloorPlaque(
  parent: THREE.Object3D,
  mats: MaterialLibrary,
  floorIdx: number,
  x: number,
  y: number,
  z: number,
  rotY: number,
): void {
  if (floorIdx <= 4) {
    addFloorPlaque(parent, mats, floorIdx, x, y, z, rotY);
    return;
  }
  const mat = floorIdx === 5 ? mats.floor6Sign : mats.floorSigns[5]; // 6F vs ROOF
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.34), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  parent.add(mesh);
}

/**
 * Builds the complete walkable 6-story interior of the College Building:
 *  - Bright ground-floor reception lobby, lounge benches & indoor plants
 *  - Central west academic corridors & furnished walk-in lecture rooms on every floor (L0..L5)
 *  - Full-height wide dog-leg interior staircase (GF -> 6F -> Roof headhouse)
 *  - Animated brushed-steel passenger elevator (GF -> 6F -> Roof) with live digital display
 *  - Proximity-driven automatic sliding front glass entrance doors
 */
export function buildCollegeInterior(
  parent: THREE.Group,
  batch: BoxBatcher,
  mats: MaterialLibrary,
  colliders: BoxCollider[],
  walkSurfaces: WalkSurface[],
  doorRefs: AutoDoorRefs,
): CollegeInteriorController {
  const localMats: THREE.Material[] = [];
  const localTex: THREE.Texture[] = [];
  const ceilingFans: THREE.Group[] = [];
  const classrooms = new ClassroomSystem('college');

  const { xMin, xMax, frontZ, rearZ, recessDepth } = BRICK;
  const inXMin = xMin + 0.28; // -47.32
  const inXMax = xMax - 0.28; // -23.08
  const inRearZ = rearZ + 0.28; // -15.52
  const inFrontZ = frontZ - recessDepth - 0.28; // 13.40
  const roofDeckY = COLLEGE_FLOOR_YS[6]; // 21.01
  const totalIndoorH = roofDeckY - 0.26 - PLINTH_H; // 20.10

  // Shared corridor & room horizontal partitions (C0 occupies -47.32..-40.8, C1 occupies -40.8..-32.52)
  const lobbyXMin = -32.4;
  const corrZMin = -2.2;
  const corrZMax = 2.2;
  const roomXMin = -40.8;
  const roomXMax = lobbyXMin - 0.12; // -32.52
  const roomZMin = corrZMax + 0.14; // 2.34
  const roomZMax = inFrontZ - 0.04; // 13.36
  const roomDoorXMin = -36.4;
  const roomDoorXMax = -33.8; // wide 2.6m open lecture hall doorway

  // =========================================================================
  // 1. LIVE SHARED ELEVATOR DIGITAL FLOOR DISPLAY (128x64 procedural canvas)
  // =========================================================================
  let dispCtx: CanvasRenderingContext2D | null = null;
  let dispTex: THREE.CanvasTexture | null = null;
  let dispMat: THREE.MeshBasicMaterial;
  let lastDispKey = '';

  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    dispCtx = c.getContext('2d');
    dispTex = new THREE.CanvasTexture(c);
    dispTex.colorSpace = THREE.SRGBColorSpace;
    dispTex.anisotropy = 4;
    localTex.push(dispTex);
    dispMat = new THREE.MeshBasicMaterial({ map: dispTex });
  } else {
    dispMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  }
  localMats.push(dispMat);

  const drawDisplay = (floorIdx: number, dir: -1 | 0 | 1) => {
    const code = COLLEGE_FLOOR_CODES[floorIdx] ?? 'GF';
    const key = `${code}_${dir}`;
    if (key === lastDispKey || !dispCtx || !dispTex) return;
    lastDispKey = key;
    dispCtx.fillStyle = '#0c141c';
    dispCtx.fillRect(0, 0, 128, 64);
    dispCtx.strokeStyle = '#334155';
    dispCtx.lineWidth = 4;
    dispCtx.strokeRect(2, 2, 124, 60);
    // Amber-gold crisp LED indicator
    dispCtx.fillStyle = '#fbbf24';
    dispCtx.textAlign = 'center';
    dispCtx.textBaseline = 'middle';
    dispCtx.font = '800 32px "Plus Jakarta Sans", Arial, sans-serif';
    dispCtx.fillText(code, dir === 0 ? 64 : 52, 34);
    if (dir !== 0) {
      dispCtx.fillStyle = '#4ade80';
      dispCtx.beginPath();
      if (dir > 0) {
        dispCtx.moveTo(98, 20);
        dispCtx.lineTo(110, 42);
        dispCtx.lineTo(86, 42);
      } else {
        dispCtx.moveTo(98, 44);
        dispCtx.lineTo(110, 22);
        dispCtx.lineTo(86, 22);
      }
      dispCtx.closePath();
      dispCtx.fill();
    }
    dispTex.needsUpdate = true;
  };
  drawDisplay(0, 0);

  // Subtle decorative potted indoor plant helper
  const addPlant = (px: number, py: number, pz: number) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.38, 10), mats.terracottaPot);
    pot.position.set(px, py + 0.19, pz);
    parent.add(pot);
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), mats.hedge);
    bush.position.set(px, py + 0.62, pz);
    parent.add(bush);
  };

  // =========================================================================
  // 2. FULL-HEIGHT ELEVATOR SHAFT & MOVING PASSENGER CABIN (GF -> ROOF)
  // =========================================================================
  const lf = COLLEGE_LIFT;
  const shaftFullH = roofDeckY + 3.05 - PLINTH_H;
  const shaftWallT = 0.16;
  const shaftCX = lf.cx;
  const shaftCZ = lf.cz;
  const shaftW = lf.xMax - lf.xMin;
  const shaftD = lf.zMax - lf.zMin;

  // Solid west, east, and north shaft enclosure walls (exterior smooth plaster)
  addBox(parent, lf.xMin + shaftWallT * 0.5, PLINTH_H, shaftCZ, shaftWallT, shaftFullH, shaftD, mats.classroomWall, {
    anchorBottom: true,
    castShadow: false,
  });
  addBox(parent, lf.xMax - shaftWallT * 0.5, PLINTH_H, shaftCZ, shaftWallT, shaftFullH, shaftD, mats.classroomWall, {
    anchorBottom: true,
    castShadow: false,
  });
  addBox(parent, shaftCX, PLINTH_H, lf.zMin + shaftWallT * 0.5, shaftW, shaftFullH, shaftWallT, mats.classroomWall, {
    anchorBottom: true,
    castShadow: false,
  });
  // Top shaft machine-room slab
  addBox(parent, shaftCX, roofDeckY + 3.05, shaftCZ, shaftW + 0.2, 0.22, shaftD + 0.2, mats.brickBandWhite, {
    anchorBottom: true,
  });

  // Left & right continuous front hoistway jambs framing the 1.56m sliding doorway
  const jambW = (shaftW - lf.doorW) * 0.5; // 0.82m
  addBox(parent, lf.xMin + jambW * 0.5, PLINTH_H, lf.zMax - 0.08, jambW, shaftFullH, 0.16, mats.whitePlaster, {
    anchorBottom: true,
    castShadow: false,
  });
  addBox(parent, lf.xMax - jambW * 0.5, PLINTH_H, lf.zMax - 0.08, jambW, shaftFullH, 0.16, mats.whitePlaster, {
    anchorBottom: true,
    castShadow: false,
  });

  // Static solid colliders for west, north, east lift shaft walls + front jambs
  colliders.push(
    { minX: lf.xMin - 0.06, maxX: lf.xMin + 0.18, minZ: lf.zMin - 0.06, maxZ: lf.zMax + 0.06, minY: 0, maxY: 24.5 },
    { minX: lf.xMax - 0.18, maxX: lf.xMax + 0.06, minZ: lf.zMin - 0.06, maxZ: lf.zMax + 0.06, minY: 0, maxY: 24.5 },
    { minX: lf.xMin - 0.06, maxX: lf.xMax + 0.06, minZ: lf.zMin - 0.06, maxZ: lf.zMin + 0.18, minY: 0, maxY: 24.5 },
    { minX: lf.xMin - 0.05, maxX: lf.cx - lf.doorW * 0.5, minZ: lf.zMax - 0.16, maxZ: lf.zMax + 0.06, minY: 0, maxY: 24.5 },
    { minX: lf.cx + lf.doorW * 0.5, maxX: lf.xMax + 0.05, minZ: lf.zMax - 0.16, maxZ: lf.zMax + 0.06, minY: 0, maxY: 24.5 },
  );

  // Per-floor hoistway doors, lintel headers, metallic door surround, call buttons, and displays
  const hallDoors: { left: THREE.Mesh; right: THREE.Mesh }[] = [];
  const hallDoorColliders: BoxCollider[] = [];
  const leafGeo = new THREE.BoxGeometry(lf.leafW, lf.doorH, 0.045);

  for (let f = 0; f <= EXPANDED_BRICK_FLOORS; f++) {
    const sy = COLLEGE_FLOOR_YS[f];
    const nextY = f === EXPANDED_BRICK_FLOORS ? roofDeckY + 3.05 : COLLEGE_FLOOR_YS[f + 1];
    const headerH = Math.max(0.4, nextY - (sy + lf.doorH));
    // Solid front wall header above lift doorway
    addBox(parent, shaftCX, sy + lf.doorH, lf.zMax - 0.08, lf.doorW + 0.08, headerH, 0.16, mats.whitePlaster, {
      anchorBottom: true,
      castShadow: false,
    });
    // Brushed stainless-steel doorframe surround
    batch.add(mats.steelSilver, shaftCX - lf.doorW * 0.5 - 0.04, sy + lf.doorH * 0.5, lf.zMax + 0.01, 0.08, lf.doorH, 0.05);
    batch.add(mats.steelSilver, shaftCX + lf.doorW * 0.5 + 0.04, sy + lf.doorH * 0.5, lf.zMax + 0.01, 0.08, lf.doorH, 0.05);
    batch.add(mats.steelSilver, shaftCX, sy + lf.doorH + 0.04, lf.zMax + 0.01, lf.doorW + 0.16, 0.08, 0.05);
    // Floor sill threshold strip
    batch.add(mats.stairNosing, shaftCX, sy + 0.008, lf.zMax - 0.04, lf.doorW + 0.1, 0.016, 0.16);
    // Twin brushed-steel sliding hoistway door panels
    const dL = new THREE.Mesh(leafGeo, mats.steelSilver);
    dL.position.set(shaftCX - lf.leafW * 0.5, sy + lf.doorH * 0.5, lf.zMax - 0.07);
    const dR = new THREE.Mesh(leafGeo, mats.steelSilver);
    dR.position.set(shaftCX + lf.leafW * 0.5, sy + lf.doorH * 0.5, lf.zMax - 0.07);
    parent.add(dL, dR);
    hallDoors.push({ left: dL, right: dR });

    // Overhead digital floor display & crisp "LIFT / লিফট" sign
    const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.28), dispMat);
    disp.position.set(shaftCX, sy + lf.doorH + 0.28, lf.zMax + 0.015);
    parent.add(disp);
    const lSign = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.29), mats.liftSign);
    lSign.position.set(shaftCX, sy + lf.doorH + 0.64, lf.zMax + 0.015);
    parent.add(lSign);

    // Wall-mounted call button plate on right jamb
    batch.add(mats.darkAluminum, lf.cx + lf.doorW * 0.5 + 0.32, sy + 1.2, lf.zMax + 0.015, 0.16, 0.34, 0.03);
    batch.add(mats.classroomLamp, lf.cx + lf.doorW * 0.5 + 0.32, sy + 1.27, lf.zMax + 0.032, 0.055, 0.055, 0.01);
    batch.add(mats.classroomLamp, lf.cx + lf.doorW * 0.5 + 0.32, sy + 1.13, lf.zMax + 0.032, 0.055, 0.055, 0.01);

    // Dynamic doorway collider (closed initially)
    const col: BoxCollider = {
      minX: lf.cx - lf.doorW * 0.5 - 0.04,
      maxX: lf.cx + lf.doorW * 0.5 + 0.04,
      minZ: lf.zMax - 0.18,
      maxZ: lf.zMax + 0.06,
      minY: sy - 0.1,
      maxY: sy + 2.6,
    };
    colliders.push(col);
    hallDoorColliders.push(col);
  }

  // Animated moving 3D Elevator Cabin (composite brushed-steel + teak + mirror + glowing ceiling)
  const cabGroup = new THREE.Group();
  cabGroup.name = 'CollegeElevatorCab';
  cabGroup.position.set(shaftCX, COLLEGE_FLOOR_YS[0], shaftCZ);
  parent.add(cabGroup);

  const cabW = 2.62;
  const cabD = 2.62;
  const cabH = 2.52;
  const cabWallT = 0.06;
  // Polished dark-granite cab floor & glowing ceiling panel
  addBox(cabGroup, 0, -0.05, 0, cabW, 0.1, cabD, mats.stairNosing, { castShadow: false });
  addBox(cabGroup, 0, cabH, 0, cabW, 0.08, cabD, mats.whiteSoffit, { anchorBottom: true, castShadow: false });
  addBox(cabGroup, 0, cabH - 0.02, 0, cabW - 0.45, 0.04, cabD - 0.45, mats.classroomLamp, { castShadow: false });
  // West, east, and north inner cabin walls (warm wood wainscot + bright upper brushed-steel panels)
  addBox(cabGroup, -cabW * 0.5 + cabWallT * 0.5, 0, 0, cabWallT, cabH, cabD, mats.benchWood, { anchorBottom: true, castShadow: false });
  addBox(cabGroup, cabW * 0.5 - cabWallT * 0.5, 0, 0, cabWallT, cabH, cabD, mats.benchWood, { anchorBottom: true, castShadow: false });
  addBox(cabGroup, 0, 0, -cabD * 0.5 + cabWallT * 0.5, cabW, cabH, cabWallT, mats.steelSilver, { anchorBottom: true, castShadow: false });
  // Rear mirror panel & brushed stainless handrails on 3 sides
  addBox(cabGroup, 0, 1.48, -cabD * 0.5 + 0.075, 1.56, 1.24, 0.025, mats.mirrorSteel, { castShadow: false });
  addBox(cabGroup, 0, 0.92, -cabD * 0.5 + 0.12, cabW - 0.28, 0.045, 0.045, mats.steelSilver, { castShadow: false });
  addBox(cabGroup, -cabW * 0.5 + 0.12, 0.92, 0, 0.045, 0.045, cabD - 0.36, mats.steelSilver, { castShadow: false });
  addBox(cabGroup, cabW * 0.5 - 0.12, 0.92, 0, 0.045, 0.045, cabD - 0.36, mats.steelSilver, { castShadow: false });
  // Front cab return panels & Car Operating Panel (COP) column
  const cabJambW = (cabW - lf.doorW) * 0.5;
  addBox(cabGroup, -cabW * 0.5 + cabJambW * 0.5, 0, cabD * 0.5 - 0.04, cabJambW, cabH, 0.08, mats.steelSilver, { anchorBottom: true, castShadow: false });
  addBox(cabGroup, cabW * 0.5 - cabJambW * 0.5, 0, cabD * 0.5 - 0.04, cabJambW, cabH, 0.08, mats.steelSilver, { anchorBottom: true, castShadow: false });
  addBox(cabGroup, 0, lf.doorH, cabD * 0.5 - 0.04, lf.doorW, cabH - lf.doorH, 0.08, mats.steelSilver, { anchorBottom: true, castShadow: false });
  // COP button panel beside right door jamb inside cab
  addBox(cabGroup, lf.doorW * 0.5 + 0.22, 1.28, cabD * 0.5 - 0.09, 0.2, 0.84, 0.025, mats.darkAluminum, { castShadow: false });
  for (let b = 0; b < 7; b++) {
    addBox(cabGroup, lf.doorW * 0.5 + 0.22, 0.98 + b * 0.1, cabD * 0.5 - 0.105, 0.06, 0.05, 0.01, mats.classroomLamp, { castShadow: false });
  }
  // Inner cab digital floor indicator above door facing the rider
  const cabDisp = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.24), dispMat);
  cabDisp.position.set(0, lf.doorH + 0.17, cabD * 0.5 - 0.09);
  cabDisp.rotation.y = Math.PI;
  cabGroup.add(cabDisp);
  // Inner twin sliding cab door leaves
  const cabDoorGeo = new THREE.BoxGeometry(lf.leafW, lf.doorH, 0.035);
  const cabDoorL = new THREE.Mesh(cabDoorGeo, mats.steelSilver);
  cabDoorL.position.set(-lf.leafW * 0.5, lf.doorH * 0.5, cabD * 0.5 - 0.08);
  const cabDoorR = new THREE.Mesh(cabDoorGeo, mats.steelSilver);
  cabDoorR.position.set(lf.leafW * 0.5, lf.doorH * 0.5, cabD * 0.5 - 0.08);
  cabGroup.add(cabDoorL, cabDoorR);

  // Dynamic WalkSurface representing the moving cab floor (overlaps lobby threshold slightly)
  const cabFloorSurface: WalkSurface = {
    minX: lf.xMin + 0.22,
    maxX: lf.xMax - 0.22,
    minZ: lf.zMin + 0.22,
    maxZ: lf.zMax + 0.12,
    yStart: COLLEGE_FLOOR_YS[0],
  };
  walkSurfaces.push(cabFloorSurface);

  // =========================================================================
  // 3. SOLID PARTITION CORE & FULL-HEIGHT DOG-LEG STAIRCASE (GF -> ROOF)
  // =========================================================================
  const st = COLLEGE_STAIR;
  const stCX = (st.xMin + st.xMax) * 0.5;
  const stW = st.xMax - st.xMin;
  const stCZ = (st.zMin + st.zMax) * 0.5;
  const stD = st.zMax - st.zMin;
  const stMidCZ = (st.zMin + st.zFlightEnd) * 0.5;
  const stMidD = st.zFlightEnd - st.zMin;

  // Solid pillar between lift shaft (-28.8) and stairwell (-27.6)
  const pierW = st.xMin - lf.xMax; // 1.2
  const pierCX = (lf.xMax + st.xMin) * 0.5; // -28.2
  addBox(parent, pierCX, PLINTH_H, shaftCZ, pierW, shaftFullH, shaftD, mats.classroomWall, {
    anchorBottom: true,
    castShadow: false,
  });
  colliders.push({
    minX: lf.xMax,
    maxX: st.xMin + 0.04,
    minZ: st.zMin - 0.08,
    maxZ: lf.zMax + 0.04,
    minY: 0,
    maxY: 24.5,
  });

  // Stairwell interior enclosing walls (west behind pier, north backlit frosted window, ground tile base)
  addBox(parent, st.xMin + 0.04, PLINTH_H, stCZ, 0.08, totalIndoorH, stD, mats.classroomWall, {
    anchorBottom: true,
    castShadow: false,
  });
  addBox(parent, stCX, PLINTH_H, st.zMin + 0.04, stW, totalIndoorH, 0.08, mats.classroomWall, {
    anchorBottom: true,
    castShadow: false,
  });
  addBox(parent, stCX, PLINTH_H, st.zMin + 0.1, 1.85, totalIndoorH - 1.2, 0.04, mats.frostedGlass, {
    anchorBottom: true,
    castShadow: false,
  });
  batch.addWindowGrid(
    mats.whiteAluminum,
    stCX,
    PLINTH_H + (totalIndoorH - 1.2) * 0.5,
    st.zMin + 0.13,
    1.85,
    totalIndoorH - 1.2,
    2,
    9,
    'z',
    0.04,
    0.05,
  );
  // Ground-floor tiled base slab inside stairwell
  addBox(parent, stCX, COLLEGE_FLOOR_YS[0] - 0.04, stCZ, stW, 0.04, stD, mats.corridorTile, {
    anchorBottom: true,
    worldUV: 1.8,
  });
  // Under-stair painted dwarf partition on ground floor below Flight 2 (east half)
  addBox(
    parent,
    (st.gapXMin + st.xMax) * 0.5,
    COLLEGE_FLOOR_YS[0],
    (st.zMin + st.zFlightStart) * 0.5,
    st.xMax - st.gapXMin,
    1.42,
    st.zFlightStart - st.zMin,
    mats.classroomWall,
    { anchorBottom: true, castShadow: false },
  );
  colliders.push({
    minX: st.gapXMin - 0.04,
    maxX: st.xMax + 0.05,
    minZ: st.zMin - 0.05,
    maxZ: st.zFlightStart,
    minY: 0,
    maxY: 2.0,
  });

  for (let f = 0; f < EXPANDED_BRICK_FLOORS; f++) {
    const y0 = COLLEGE_FLOOR_YS[f];
    const y1 = COLLEGE_FLOOR_YS[f + 1];
    const yMid = (y0 + y1) * 0.5;
    const steps = f === EXPANDED_BRICK_FLOORS - 1 ? 11 : 10;

    // Flight 1 (west half): rises north (-Z) toward mid-landing
    addStairFlight(batch, mats, walkSurfaces, {
      axis: 'z',
      u0: st.zFlightStart,
      u1: st.zFlightEnd,
      y0,
      y1: yMid,
      tMin: st.f1XMin,
      tMax: st.f1XMax,
      steps,
      railLeft: 'wall',
      railRight: 'baluster',
    });

    // Mid-landing slab + anti-slip edge + under-slab LED lamp
    addBox(parent, stCX, yMid - 0.22, stMidCZ, stW - 0.08, 0.22, stMidD, mats.corridorTile, {
      anchorBottom: true,
      worldUV: 1.8,
      castShadow: false,
    });
    batch.add(mats.stairNosing, stCX, yMid + 0.008, st.zFlightEnd - 0.03, stW - 0.16, 0.016, 0.06);
    batch.add(mats.classroomLamp, stCX, yMid - 0.25, stMidCZ, 1.5, 0.04, 0.14);
    walkSurfaces.push({
      minX: st.xMin + 0.06,
      maxX: st.xMax - 0.06,
      minZ: st.zMin + 0.08,
      maxZ: st.zFlightEnd + 0.08,
      yStart: yMid,
    });

    // Flight 2 (east half): rises south (+Z) back to next floor entry landing
    addStairFlight(batch, mats, walkSurfaces, {
      axis: 'z',
      u0: st.zFlightEnd,
      u1: st.zFlightStart,
      y0: yMid,
      y1,
      tMin: st.f2XMin,
      tMax: st.f2XMax,
      steps,
      railLeft: 'baluster',
      railRight: 'wall',
    });

    // Central divider collider between opposing flights
    colliders.push({
      minX: st.gapXMin - 0.04,
      maxX: st.gapXMax + 0.04,
      minZ: st.zFlightEnd + 0.05,
      maxZ: st.zFlightStart - 0.05,
      minY: y0 - 0.1,
      maxY: y1 - 0.1,
    });
  }

  // Entry landing slabs (L1..L6) + floor plaques + STAIRS signs + fire extinguishers
  const landD = st.zMax - st.zFlightStart; // 1.4
  const landCZ = (st.zFlightStart + st.zMax) * 0.5;
  for (let f = 0; f <= EXPANDED_BRICK_FLOORS; f++) {
    const sy = COLLEGE_FLOOR_YS[f];
    if (f >= 1) {
      addBox(parent, stCX, sy - 0.26, landCZ, stW, 0.26, landD + 0.08, mats.corridorTile, {
        anchorBottom: true,
        worldUV: 1.8,
        castShadow: false,
      });
    }
    walkSurfaces.push({
      minX: st.xMin + 0.04,
      maxX: st.xMax - 0.04,
      minZ: st.zFlightStart - 0.08,
      maxZ: st.zMax + 0.1,
      yStart: sy,
    });
    // Floor plaque & fire extinguisher on the shared pier between lift and stairs
    addCollegeFloorPlaque(parent, mats, f, pierCX, sy + 1.82, lf.zMax + 0.02, 0);
    if (f < EXPANDED_BRICK_FLOORS) {
      addFireExtinguisher(parent, batch, mats, pierCX, sy + 0.72, lf.zMax + 0.14);
      // Overhead directional STAIRS sign right over the open stairwell entrance
      const sSign = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.32), mats.stairsRight);
      sSign.position.set(stCX, sy + 2.66, st.zMax + 0.02);
      parent.add(sSign);
    }
    batch.add(mats.classroomLamp, stCX, sy + 2.9, landCZ, 1.6, 0.04, 0.14);
  }

  // Rooftop L6 safety balustrade guarding the open Flight 1 drop
  batch.addBalusterRailing(mats.creamRailing, st.xMin + 0.08, st.zFlightStart, st.gapXMax, st.zFlightStart, roofDeckY, 0.98, 0.22);
  batch.add(mats.steelSilver, (st.xMin + st.gapXMax) * 0.5, roofDeckY + 0.99, st.zFlightStart, st.gapXMax - st.xMin, 0.045, 0.045);

  // =========================================================================
  // 4. WALKABLE 6-STORY ROOFTOP HEADHOUSE (MUMTY) + TWIN OVERHEAD WATER TANKS
  // =========================================================================
  const mH = 3.05;
  const mT = 0.24;
  const mXMin = lf.xMin - 0.12; // -32.12
  const mXMax = st.xMax + 0.14; // -23.02
  const mW = mXMax - mXMin;
  const mCX = (mXMin + mXMax) * 0.5;
  const mZMin = st.zMin - 0.12; // -8.92
  const mZMax = st.zMax + 0.12; // -2.28
  const mD = mZMax - mZMin;
  const mCZ = (mZMin + mZMax) * 0.5;
  // Overhanging terracotta-brick headhouse roof slab
  addBox(parent, mCX, roofDeckY + mH, mCZ, mW + 0.48, 0.24, mD + 0.48, mats.brickBandWhite, { anchorBottom: true });
  // Exterior walls of headhouse (north, east, west-rear behind lift)
  addBox(parent, mCX, roofDeckY, mZMin + mT * 0.5, mW, mH, mT, mats.brick, { anchorBottom: true, worldUV: 2.3 });
  addBox(parent, mXMax - mT * 0.5, roofDeckY, mCZ, mT, mH, mD, mats.brick, { anchorBottom: true, worldUV: 2.3 });
  addBox(parent, st.xMin - 0.1, roofDeckY, (mZMin + lf.zMin) * 0.5, mT, mH, lf.zMin - mZMin + 0.2, mats.brick, { anchorBottom: true, worldUV: 2.3 });
  addBox(parent, mXMin + mT * 0.5, roofDeckY, shaftCZ, mT, mH, shaftD + 0.24, mats.brick, { anchorBottom: true, worldUV: 2.3 });
  // Brick cladding behind lift north face on roof
  addBox(parent, (mXMin + st.xMin) * 0.5, roofDeckY, lf.zMin - 0.1, st.xMin - mXMin, mH, 0.22, mats.brick, { anchorBottom: true, worldUV: 2.3 });
  // South stairwell front header + wide open 2.2m doorway (x = -25.6..-23.3) onto sunny 6F roof
  addBox(parent, (st.xMin + -25.6) * 0.5, roofDeckY, mZMax - mT * 0.5, -25.6 - st.xMin, mH, mT, mats.brick, { anchorBottom: true, worldUV: 2.3 });
  addBox(parent, (-25.6 + mXMax) * 0.5, roofDeckY + 2.32, mZMax - mT * 0.5, mXMax - -25.6, mH - 2.32, mT, mats.brick, { anchorBottom: true, worldUV: 2.3 });
  batch.add(mats.darkAluminum, -25.6, roofDeckY + 1.16, mZMax, 0.08, 2.32, 0.08);
  batch.add(mats.darkAluminum, -23.3, roofDeckY + 1.16, mZMax, 0.08, 2.32, 0.08);
  batch.add(mats.darkAluminum, -24.45, roofDeckY + 2.32, mZMax, 2.38, 0.08, 0.08);
  const roofDoor = addBox(parent, -26.15, roofDeckY, mZMax + 0.06, 1.05, 2.26, 0.07, mats.woodDoor, { anchorBottom: true });
  roofDoor.rotation.y = 0.12;
  // Headhouse rooftop colliders (leaving lift door & stairwell exit doorway -25.6..-23.3 clear!)
  colliders.push(
    { minX: st.xMin - 0.22, maxX: mXMax + 0.1, minZ: mZMin - 0.1, maxZ: st.zMin + 0.08, minY: roofDeckY - 0.2, maxY: roofDeckY + 3.4 },
    { minX: mXMax - 0.26, maxX: mXMax + 0.12, minZ: mZMin - 0.1, maxZ: mZMax + 0.1, minY: roofDeckY - 0.2, maxY: roofDeckY + 3.4 },
    { minX: mXMin - 0.1, maxX: st.xMin + 0.08, minZ: mZMin - 0.1, maxZ: lf.zMin + 0.06, minY: roofDeckY - 0.2, maxY: roofDeckY + 3.4 },
    { minX: st.xMin - 0.08, maxX: -25.56, minZ: st.zMax - 0.08, maxZ: mZMax + 0.12, minY: roofDeckY - 0.2, maxY: roofDeckY + 3.4 },
    // Guard Flight 1 open stairwell pit on L6 roof landing
    { minX: st.xMin, maxX: st.gapXMax, minZ: st.zMin, maxZ: st.zFlightStart, minY: roofDeckY - 0.2, maxY: roofDeckY + 2.0 },
  );

  // Elevated twin overhead water tanks resting on steel frame atop headhouse
  const tankY = roofDeckY + mH + 0.24;
  batch.add(mats.steelDark, stCX - 0.6, tankY + 0.36, mCZ, 3.4, 0.06, 1.35);
  [-1.4, 0, 1.4].forEach((dx) => {
    [-0.55, 0.55].forEach((dz) => {
      batch.add(mats.steelDark, stCX - 0.6 + dx, tankY + 0.18, mCZ + dz, 0.07, 0.36, 0.07);
    });
  });
  const tankGeo = new THREE.CylinderGeometry(0.68, 0.68, 1.4, 16);
  const tBlue = new THREE.Mesh(tankGeo, mats.waterTankBlue);
  tBlue.position.set(stCX - 1.45, tankY + 1.09, mCZ);
  tBlue.castShadow = true;
  const tWhite = new THREE.Mesh(tankGeo, mats.waterTankWhite);
  tWhite.position.set(stCX + 0.25, tankY + 1.09, mCZ);
  tWhite.castShadow = true;
  parent.add(tBlue, tWhite);

  // =========================================================================
  // 5. PER-FLOOR INTERIORS (L0..L5): LOBBIES, CORRIDORS & WALK-IN CLASSROOMS
  // =========================================================================
  const lobbyW = inXMax - lobbyXMin; // 9.32
  const lobbyCX = (lobbyXMin + inXMax) * 0.5;
  const lobbyD = inFrontZ - st.zMax; // 15.80
  const lobbyCZ = (st.zMax + inFrontZ) * 0.5;

  const corrW = lobbyXMin - inXMin; // 14.92
  const corrCX = (inXMin + lobbyXMin) * 0.5;
  const corrD = corrZMax - corrZMin; // 4.40
  const corrCZ = (corrZMin + corrZMax) * 0.5;

  const roomW = roomXMax - roomXMin; // 10.68
  const roomCX = (roomXMin + roomXMax) * 0.5;
  const roomD = roomZMax - roomZMin; // 11.02
  const roomCZ = (roomZMin + roomZMax) * 0.5;

  // Compact solid mechanical/service riser core directly behind the elevator shaft (x = -32.0..-27.6, z = -8.8..-5.4)
  addBox(parent, (lf.xMin + st.xMin) * 0.5, PLINTH_H, (st.zMin + lf.zMin) * 0.5, st.xMin - lf.xMin, totalIndoorH, lf.zMin - st.zMin, mats.classroomWall, {
    anchorBottom: true,
    castShadow: false,
  });
  // Full-height interior dividing walls between College classrooms (C0|C1, C1|Lobby, C2|C3, C3|C4)
  const pt = 0.16;
  const c2SplitX = -42.1;
  const c3SplitX = -37.0;
  batch.add(mats.classroomWall, roomXMin, PLINTH_H + totalIndoorH * 0.5, (corrZMax + inFrontZ) * 0.5, pt, totalIndoorH, inFrontZ - corrZMax);
  addBox(parent, (roomXMax + lobbyXMin) * 0.5, PLINTH_H, (corrZMax + inFrontZ) * 0.5, 0.14, totalIndoorH, inFrontZ - corrZMax, mats.classroomWall, {
    anchorBottom: true,
    castShadow: false,
  });
  batch.add(mats.classroomWall, c2SplitX, PLINTH_H + totalIndoorH * 0.5, (inRearZ + corrZMin) * 0.5, pt, totalIndoorH, corrZMin - inRearZ);
  batch.add(mats.classroomWall, c3SplitX, PLINTH_H + totalIndoorH * 0.5, (inRearZ + corrZMin) * 0.5, pt, totalIndoorH, corrZMin - inRearZ);

  // Exterior & interior solid colliders (L0..L5, y < 20.55)
  const glassW = COLLEGE_LOBBY.width - COLLEGE_LOBBY.frameT * 2;
  const autoOpenMinX = COLLEGE_LOBBY.cx - glassW * 0.25;
  const autoOpenMaxX = COLLEGE_LOBBY.cx + glassW * 0.25;
  colliders.push(
    // West, East, Rear exterior shell walls
    { minX: xMin - 0.15, maxX: inXMin + 0.04, minZ: rearZ - 0.15, maxZ: frontZ + 0.15, minY: 0, maxY: 20.55 },
    { minX: inXMax - 0.04, maxX: xMax + 0.15, minZ: rearZ - 0.15, maxZ: frontZ + 0.15, minY: 0, maxY: 20.55 },
    { minX: xMin - 0.15, maxX: xMax + 0.15, minZ: rearZ - 0.15, maxZ: inRearZ + 0.04, minY: 0, maxY: 20.55 },
    // Front wall on L1..L5 (solid)
    { minX: xMin - 0.15, maxX: xMax + 0.15, minZ: inFrontZ - 0.04, maxZ: frontZ + 0.15, minY: 3.4, maxY: 20.55 },
    // Front wall on L0 split cleanly around the automatic sliding glass doorway!
    { minX: xMin - 0.15, maxX: autoOpenMinX + 0.04, minZ: inFrontZ - 0.04, maxZ: frontZ + 0.15, minY: 0, maxY: 3.5 },
    { minX: autoOpenMaxX - 0.04, maxX: xMax + 0.15, minZ: inFrontZ - 0.04, maxZ: frontZ + 0.15, minY: 0, maxY: 3.5 },
    // Mechanical riser core behind elevator shaft & stairwell north enclosing wall (separates C5 from stairs)
    { minX: lf.xMin - 0.04, maxX: st.xMin + 0.04, minZ: st.zMin - 0.06, maxZ: lf.zMin + 0.04, minY: 0, maxY: 20.55 },
    { minX: st.xMin - 0.04, maxX: inXMax + 0.04, minZ: st.zMin - 0.06, maxZ: st.zMin + 0.1, minY: 0, maxY: 20.55 },
    // Thin interior dividing walls between classrooms (C0|C1, C1|Lobby, C2|C3, C3|C4)
    { minX: roomXMin - pt * 0.5, maxX: roomXMin + pt * 0.5, minZ: corrZMax - 0.02, maxZ: inFrontZ, minY: 0, maxY: 20.55 },
    { minX: roomXMax - 0.04, maxX: lobbyXMin + 0.04, minZ: corrZMax - 0.02, maxZ: inFrontZ, minY: 0, maxY: 20.55 },
    { minX: c2SplitX - pt * 0.5, maxX: c2SplitX + pt * 0.5, minZ: inRearZ, maxZ: corrZMin + 0.02, minY: 0, maxY: 20.55 },
    { minX: c3SplitX - pt * 0.5, maxX: c3SplitX + pt * 0.5, minZ: inRearZ, maxZ: corrZMin + 0.02, minY: 0, maxY: 20.55 },
    // Walk-in lecture room C1 north corridor wall (split around the 2.6m wide open doorway -36.4..-33.8!)
    { minX: roomXMin, maxX: roomDoorXMin, minZ: corrZMax - 0.02, maxZ: roomZMin + 0.04, minY: 0, maxY: 20.55 },
    { minX: roomDoorXMax, maxX: lobbyXMin, minZ: corrZMax - 0.02, maxZ: roomZMin + 0.04, minY: 0, maxY: 20.55 },
  );

  // Flat tiled lobby entrance threshold strip spanning from inner wall out to the top of the front steps
  addBox(parent, COLLEGE_LOBBY.cx, COLLEGE_FLOOR_YS[0] - 0.03, (inFrontZ + frontZ + 0.04) * 0.5, COLLEGE_LOBBY.width - 0.6, 0.03, frontZ + 0.04 - inFrontZ, mats.corridorTile, {
    anchorBottom: true,
    worldUV: 1.8,
    castShadow: false,
  });
  walkSurfaces.push(
    {
      minX: COLLEGE_LOBBY.xMin - 0.05,
      maxX: COLLEGE_LOBBY.xMax + 0.05,
      minZ: inFrontZ - 0.12,
      maxZ: frontZ + 0.08,
      yStart: COLLEGE_FLOOR_YS[0],
    },
    // Smooth entrance ramp over the 2 front granite-nosed lobby steps (L0 threshold 0.67 -> outside grass 0.04)
    {
      minX: COLLEGE_LOBBY.xMin - 0.05,
      maxX: COLLEGE_LOBBY.xMax + 0.05,
      minZ: frontZ + 0.02,
      maxZ: frontZ + 1.08,
      yStart: COLLEGE_FLOOR_YS[0],
      yEnd: 0.04,
      slopeAxis: 'z',
    },
  );
  // Thin welcome mat at the automatic door threshold
  batch.add(mats.stairNosing, COLLEGE_LOBBY.cx, COLLEGE_FLOOR_YS[0] + 0.008, COLLEGE_LOBBY.glassZ, 2.75, 0.016, 1.35);

  const fanHubGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.09, 12);
  const fanBladeGeo = new THREE.BoxGeometry(1.18, 0.02, 0.14);

  for (let f = 0; f < EXPANDED_BRICK_FLOORS; f++) {
    const sy = COLLEGE_FLOOR_YS[f];
    const ceilY = sy + FLOOR_H - 0.26;
    const slabT = f === 0 ? 0.03 : 0.24;
    const slabMats = [
      mats.whiteSoffit,
      mats.whiteSoffit,
      mats.corridorTile, // +Y speckled terrazzo floor
      mats.whiteSoffit, // -Y clean ceiling of floor below
      mats.whiteSoffit,
      mats.whiteSoffit,
    ];

    // 3 tiled floor slabs per floor (Lobby/Foyer, West Corridor, Walk-In Lecture Room)
    addBox(parent, lobbyCX, sy - slabT, lobbyCZ, lobbyW, slabT, lobbyD, slabMats, {
      anchorBottom: true,
      worldUV: 1.8,
      castShadow: false,
    });
    addBox(parent, corrCX, sy - slabT, corrCZ, corrW + 0.08, slabT, corrD, slabMats, {
      anchorBottom: true,
      worldUV: 1.8,
      castShadow: false,
    });
    addBox(parent, roomCX, sy - slabT, roomCZ, roomW, slabT, roomD, slabMats, {
      anchorBottom: true,
      worldUV: 1.8,
      castShadow: false,
    });

    // Register continuous overlapping WalkSurfaces
    walkSurfaces.push(
      { minX: lobbyXMin - 0.05, maxX: inXMax - 0.02, minZ: st.zMax - 0.08, maxZ: inFrontZ + 0.12, yStart: sy },
      { minX: inXMin + 0.02, maxX: lobbyXMin + 0.08, minZ: corrZMin + 0.02, maxZ: corrZMax - 0.02, yStart: sy },
      { minX: roomXMin + 0.02, maxX: roomXMax - 0.02, minZ: roomZMin - 0.08, maxZ: roomZMax - 0.02, yStart: sy },
      // Wide open doorway bridge tile from corridor into walk-in lecture room
      { minX: roomDoorXMin, maxX: roomDoorXMax, minZ: corrZMax - 0.12, maxZ: roomZMin + 0.12, yStart: sy },
    );

    // Ceiling LED strip panels keeping every hall bright & inviting (zero extra PointLights!)
    for (let lz = 0.0; lz <= 11.0; lz += 3.6) {
      batch.add(mats.classroomLamp, lobbyCX - 2.0, ceilY, lz, 0.22, 0.04, 1.85);
      batch.add(mats.classroomLamp, lobbyCX + 2.0, ceilY, lz, 0.22, 0.04, 1.85);
    }
    for (let cxPos = -45.2; cxPos <= -34.0; cxPos += 3.6) {
      batch.add(mats.classroomLamp, cxPos, ceilY, corrCZ, 1.85, 0.04, 0.22);
    }

    // Dark granite baseboard skirting along east lobby wall (corridor classroom skirting is emitted per-segment skipping doorways below)
    batch.add(mats.stairNosing, inXMax - 0.02, sy + 0.06, lobbyCZ, 0.03, 0.12, lobbyD);

    // Bright backlit frosted west-end corridor window (keeps corridor airy)
    addBox(parent, inXMin + 0.03, sy + 1.58, corrCZ, 0.04, 1.9, 2.6, mats.frostedGlass, { castShadow: false });
    batch.addWindowGrid(mats.whiteAluminum, inXMin + 0.06, sy + 1.58, corrCZ, 2.6, 1.9, 3, 2, 'x', 0.04, 0.05);

    // Floor slabs for the 5 newly opened walk-in College classrooms (C0, C2, C3, C4, C5)
    const addCollegeSlab = (x0: number, x1: number, z0: number, z1: number) => {
      const w = x1 - x0;
      const d = z1 - z0;
      addBox(parent, (x0 + x1) * 0.5, sy - slabT, (z0 + z1) * 0.5, w, slabT, d, slabMats, {
        anchorBottom: true,
        worldUV: 1.8,
        castShadow: false,
      });
      if (f === EXPANDED_BRICK_FLOORS - 1) {
        batch.add(mats.whiteSoffit, (x0 + x1) * 0.5, ceilY + 0.11, (z0 + z1) * 0.5, w, 0.22, d);
      }
    };
    addCollegeSlab(inXMin, roomXMin, corrZMax, inFrontZ); // C0
    addCollegeSlab(inXMin, lf.xMin, inRearZ, corrZMin); // C2 + C3 + C4
    addCollegeSlab(lf.xMin, inXMax, inRearZ, st.zMin); // C5

    const wallH = FLOOR_H - 0.22;
    const fNum = f + 1;
    const cCode = (slot: number) => `C-${fNum}0${slot}`;

    // Perforated north corridor wall for C2 (-44.2), C3 (-39.2), C4 (-34.8)
    const nWallZ = corrZMin - pt * 0.5;
    addSegmentedWall({
      parent, batch, colliders, mats, axis: 'z', pos: nWallZ, uMin: inXMin, uMax: lf.xMin,
      baseY: sy, height: wallH, thickness: pt, negMat: mats.classroomWall, posMat: mats.classroomWall,
      openings: [
        { center: -44.2, width: 1.4 },
        { center: -39.2, width: 1.4 },
        { center: -34.8, width: 1.4 },
      ],
      skirtingSide: 1,
      colMinY: sy - 0.1,
      colMaxY: sy + FLOOR_H - 0.15,
      batchSolid: true,
    });
    // Perforated south corridor wall for C0 (x = -47.32..-40.8, doorway at -44.05)
    const sWallZ = corrZMax + pt * 0.5;
    addSegmentedWall({
      parent, batch, colliders, mats, axis: 'z', pos: sWallZ, uMin: inXMin, uMax: roomXMin,
      baseY: sy, height: wallH, thickness: pt, negMat: mats.classroomWall, posMat: mats.classroomWall,
      openings: [{ center: -44.05, width: 1.5 }],
      skirtingSide: -1,
      colMinY: sy - 0.1,
      colMaxY: sy + FLOOR_H - 0.15,
      batchSolid: true,
    });
    // Perforated east wall of C4 connecting straight into rear room C5 (x = -32.0, z = -15.52..-8.8)
    addSegmentedWall({
      parent, batch, colliders, mats, axis: 'x', pos: lf.xMin, uMin: inRearZ, uMax: st.zMin,
      baseY: sy, height: wallH, thickness: pt, negMat: mats.classroomWall, posMat: mats.classroomWall,
      openings: [{ center: -11.85, width: 1.5 }],
      colMinY: sy - 0.1,
      colMaxY: sy + FLOOR_H - 0.15,
      batchSolid: true,
    });

    // Corridor clerestory windows positioned cleanly inside each classroom's pier span
    addInteriorWindow(batch, mats, 'z', corrZMin, 1, -46.1, sy + 1.72, 1.35, 1.15, 2, 2);
    addInteriorWindow(batch, mats, 'z', corrZMin, 1, -41.0, sy + 1.72, 1.25, 1.15, 2, 2);
    addInteriorWindow(batch, mats, 'z', corrZMin, 1, -33.05, sy + 1.72, 1.25, 1.15, 2, 2);
    addInteriorWindow(batch, mats, 'z', corrZMax, -1, -42.1, sy + 1.72, 1.5, 1.15, 2, 2);

    // Sunlit backlit interior perimeter windows inside C0, C2, C3, C4, C5 (preserves exterior brick facade!)
    addInteriorWindow(batch, mats, 'z', inFrontZ, -1, -45.4, sy + 1.65, 2.0, 1.75, 3, 2);
    addInteriorWindow(batch, mats, 'z', inFrontZ, -1, -42.5, sy + 1.65, 2.0, 1.75, 3, 2);
    addInteriorWindow(batch, mats, 'x', inXMin, 1, 8.2, sy + 1.65, 2.4, 1.65, 3, 2);
    addInteriorWindow(batch, mats, 'x', inXMin, 1, -6.4, sy + 1.65, 2.3, 1.65, 3, 2);
    addInteriorWindow(batch, mats, 'x', inXMin, 1, -11.4, sy + 1.65, 2.3, 1.65, 3, 2);
    addInteriorWindow(batch, mats, 'z', inRearZ, 1, -44.7, sy + 1.65, 2.4, 1.65, 3, 2);
    addInteriorWindow(batch, mats, 'z', inRearZ, 1, -39.55, sy + 1.65, 2.4, 1.65, 3, 2);
    addInteriorWindow(batch, mats, 'z', inRearZ, 1, -34.5, sy + 1.65, 2.4, 1.65, 3, 2);
    addInteriorWindow(batch, mats, 'z', inRearZ, 1, -29.0, sy + 1.65, 2.4, 1.65, 3, 2);
    addInteriorWindow(batch, mats, 'z', inRearZ, 1, -25.4, sy + 1.65, 2.2, 1.65, 3, 2);
    addInteriorWindow(batch, mats, 'x', inXMax, -1, -12.2, sy + 1.65, 2.2, 1.6, 3, 2);

    const collegeMeta = (slot: number): { kind: RoomKind; tag: string; bn: string; en: string } => {
      if (f === 0 && slot === 3) return { kind: 'science_lab', tag: 'PHYSICS', bn: 'পদার্থবিজ্ঞান ল্যাব', en: 'Physics Lab' };
      if (f === 0 && slot === 4) return { kind: 'science_lab', tag: 'CHEM', bn: 'রসায়ন ল্যাব', en: 'Chemistry Lab' };
      if (f === 1 && slot === 3) return { kind: 'science_lab', tag: 'BIO', bn: 'জীববিজ্ঞান ল্যাব', en: 'Biology Lab' };
      if (f === 1 && slot === 4) return { kind: 'computer_lab', tag: 'ICT', bn: 'কলেজ আইসিটি ল্যাব', en: 'College ICT Lab' };
      if (f === 2 && slot === 6) return { kind: 'library', tag: 'LIBRARY', bn: 'কলেজ লাইব্রেরি', en: 'College Library' };
      if (f === 3 && slot === 6) return { kind: 'office', tag: 'SEMINAR', bn: 'সেমিনার কক্ষ', en: 'Seminar Room' };
      if (f === 4 && slot === 5) return { kind: 'computer_lab', tag: 'ICT', bn: 'কম্পিউটার ল্যাব', en: 'Computer Lab' };
      if (slot === 6) return { kind: 'office', tag: 'STUDY', bn: 'স্টাডি ও ল্যাব কক্ষ', en: 'Study & Seminar Room' };
      if (slot === 1) return { kind: 'classroom', tag: 'LECTURE', bn: 'লেকচার কক্ষ', en: 'Lecture Room' };
      return { kind: 'classroom', tag: 'CLASS', bn: 'কলেজ শ্রেণিকক্ষ', en: 'College Classroom' };
    };

    const cRooms: {
      slot: number; x0: number; x1: number; z0: number; z1: number;
      axis: 'x' | 'z'; dPos: number; dCenter: number; dW: number; into: 1 | -1; hinge: -1 | 1;
      board: 'n' | 's' | 'e' | 'w';
    }[] = [
      { slot: 1, x0: inXMin, x1: roomXMin, z0: corrZMax, z1: inFrontZ, axis: 'z', dPos: sWallZ, dCenter: -44.05, dW: 1.5, into: 1, hinge: -1, board: 'w' },
      { slot: 3, x0: inXMin, x1: c2SplitX, z0: inRearZ, z1: corrZMin, axis: 'z', dPos: nWallZ, dCenter: -44.2, dW: 1.4, into: -1, hinge: -1, board: 'n' },
      { slot: 4, x0: c2SplitX, x1: c3SplitX, z0: inRearZ, z1: corrZMin, axis: 'z', dPos: nWallZ, dCenter: -39.2, dW: 1.4, into: -1, hinge: -1, board: 'n' },
      { slot: 5, x0: c3SplitX, x1: lf.xMin, z0: inRearZ, z1: corrZMin, axis: 'z', dPos: nWallZ, dCenter: -34.8, dW: 1.4, into: -1, hinge: -1, board: 'n' },
      { slot: 6, x0: lf.xMin, x1: inXMax, z0: inRearZ, z1: st.zMin, axis: 'x', dPos: lf.xMin, dCenter: -11.85, dW: 1.5, into: 1, hinge: -1, board: 'n' },
    ];
    for (const r of cRooms) {
      const meta = collegeMeta(r.slot);
      const codeStr = cCode(r.slot);
      walkSurfaces.push({ minX: r.x0 + 0.06, maxX: r.x1 - 0.06, minZ: r.z0 + 0.06, maxZ: r.z1 - 0.06, yStart: sy });
      addDoorFrame(batch, mats, r.axis, r.dPos, r.dCenter, r.dW, sy, pt, -r.into as 1 | -1, 2.22, false);
      classrooms.registerAutoDoor({ axis: r.axis, pos: r.dPos, center: r.dCenter, width: r.dW, intoSign: r.into, hingeEnd: r.hinge }, sy, colliders, walkSurfaces);
      classrooms.registerPlaque({
        code: codeStr, tag: meta.tag, axis: r.axis,
        facePos: r.dPos - r.into * (pt * 0.5), normalSign: -r.into as 1 | -1,
        center: r.dCenter, y: sy + 2.48, width: 0.64, height: 0.28,
      });
      classrooms.registerRoom({
        id: `college_${codeStr}`, code: codeStr, tag: meta.tag, building: 'college', floor: f,
        label: { bn: meta.bn, en: meta.en },
        minX: r.x0, maxX: r.x1, minZ: r.z0, maxZ: r.z1, floorY: sy,
        entryX: r.axis === 'x' ? r.dPos : r.dCenter,
        entryZ: r.axis === 'z' ? r.dPos : r.dCenter,
      });
      furnishRoom(batch, mats, {
        minX: r.x0 + pt, maxX: r.x1 - pt, minZ: r.z0 + pt, maxZ: r.z1 - pt,
        floorY: sy, ceilY, building: 'college', kind: meta.kind, boardWall: r.board,
        doorX: r.axis === 'x' ? r.dPos + r.into * 0.45 : r.dCenter,
        doorZ: r.axis === 'z' ? r.dPos + r.into * 0.45 : r.dCenter,
      });
    }

    // Existing open-archway College Lecture Room (C-x02) — corridor partition & plaque
    const lecCode = cCode(2);
    classrooms.registerPlaque({
      code: lecCode, tag: 'LECTURE', axis: 'z',
      facePos: corrZMax, normalSign: -1,
      center: (roomDoorXMin + roomDoorXMax) * 0.5, y: sy + 2.52, width: 0.72, height: 0.3,
    });
    classrooms.registerRoom({
      id: `college_${lecCode}`, code: lecCode, tag: 'LECTURE', building: 'college', floor: f,
      label: { bn: 'কলেজ লেকচার হল', en: 'College Lecture Hall' },
      minX: roomXMin, maxX: roomXMax, minZ: roomZMin, maxZ: roomZMax, floorY: sy,
      entryX: (roomDoorXMin + roomDoorXMax) * 0.5, entryZ: corrZMax,
    });

    // Lecture room corridor-side partition wall (split around the 2.6m wide open doorway!)
    const wLeft = roomDoorXMin - roomXMin;
    addBox(parent, roomXMin + wLeft * 0.5, sy, corrZMax + 0.07, wLeft, wallH, 0.14, mats.classroomWall, {
      anchorBottom: true,
      castShadow: false,
    });
    const wRight = roomXMax - roomDoorXMax;
    addBox(parent, roomDoorXMax + wRight * 0.5, sy, corrZMax + 0.07, wRight, wallH, 0.14, mats.classroomWall, {
      anchorBottom: true,
      castShadow: false,
    });
    const doorW = roomDoorXMax - roomDoorXMin;
    addBox(parent, (roomDoorXMin + roomDoorXMax) * 0.5, sy + 2.28, corrZMax + 0.07, doorW, wallH - 2.28, 0.14, mats.classroomWall, {
      anchorBottom: true,
      castShadow: false,
    });
    // Crisp dark doorway frame + interior corridor clerestory glass
    batch.add(mats.darkAluminum, roomDoorXMin, sy + 1.14, corrZMax + 0.07, 0.08, 2.28, 0.16);
    batch.add(mats.darkAluminum, roomDoorXMax, sy + 1.14, corrZMax + 0.07, 0.08, 2.28, 0.16);
    batch.add(mats.darkAluminum, (roomDoorXMin + roomDoorXMax) * 0.5, sy + 2.28, corrZMax + 0.07, doorW + 0.08, 0.08, 0.16);
    addBox(parent, -38.6, sy + 1.68, corrZMax - 0.01, 3.1, 1.25, 0.04, mats.frostedGlass, { castShadow: false });
    batch.addWindowGrid(mats.whiteAluminum, -38.6, sy + 1.68, corrZMax - 0.04, 3.1, 1.25, 3, 2, 'z', 0.04, 0.04);

    // Furnished Walk-In College Lecture Room interior
    // Large Physics/Math greenboard & teak podium along the west wall (x = -40.72)
    const board = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.55), mats.collegeBoard);
    board.position.set(roomXMin + 0.11, sy + 1.62, roomCZ);
    board.rotation.y = Math.PI * 0.5;
    parent.add(board);
    batch.add(mats.darkAluminum, roomXMin + 0.1, sy + 0.82, roomCZ, 0.08, 0.06, 4.28);
    // Raised teacher podium & lectern desk
    addBox(parent, roomXMin + 0.96, sy, roomCZ, 1.5, 0.16, 4.6, mats.benchWood, { anchorBottom: true, castShadow: false });
    batch.add(mats.woodDoor, roomXMin + 1.08, sy + 0.66, roomCZ + 0.8, 0.62, 1.0, 1.2);
    // Sunlit backlit south window bays inside lecture room
    for (const wx of [-38.6, -34.8]) {
      addBox(parent, wx, sy + 1.65, roomZMax - 0.02, 2.6, 1.85, 0.04, mats.frostedGlass, { castShadow: false });
      batch.addWindowGrid(mats.whiteAluminum, wx, sy + 1.65, roomZMax - 0.05, 2.6, 1.85, 3, 2, 'z', 0.04, 0.05);
    }
    // 2 columns x 3 rows of student benches & desks (facing west toward the greenboard, leaving wide aisles!)
    for (const rowX of [-37.9, -36.0, -34.1]) {
      for (const colZ of [5.4, 9.6]) {
        // Desk top & twin dark steel legs
        batch.add(mats.benchWood, rowX, sy + 0.74, colZ, 0.5, 0.05, 2.4);
        batch.add(mats.woodDoor, rowX - 0.23, sy + 0.5, colZ, 0.03, 0.44, 2.35);
        batch.add(mats.steelDark, rowX, sy + 0.37, colZ - 1.02, 0.44, 0.74, 0.04);
        batch.add(mats.steelDark, rowX, sy + 0.37, colZ + 1.02, 0.44, 0.74, 0.04);
        // Seat bench behind desk
        batch.add(mats.benchWood, rowX + 0.44, sy + 0.44, colZ, 0.34, 0.04, 2.38);
        batch.add(mats.steelDark, rowX + 0.44, sy + 0.22, colZ - 1.0, 0.3, 0.44, 0.04);
        batch.add(mats.steelDark, rowX + 0.44, sy + 0.22, colZ + 1.0, 0.3, 0.44, 0.04);
      }
    }
    // Lecture room ceiling LEDs + 1 spinning 3-blade ceiling fan
    batch.add(mats.classroomLamp, roomCX - 2.2, ceilY, roomCZ - 2.4, 2.0, 0.04, 0.2);
    batch.add(mats.classroomLamp, roomCX + 2.2, ceilY, roomCZ + 2.4, 2.0, 0.04, 0.2);
    batch.add(mats.steelSilver, roomCX, ceilY - 0.16, roomCZ, 0.04, 0.34, 0.04);
    const fan = new THREE.Group();
    fan.position.set(roomCX, ceilY - 0.34, roomCZ);
    fan.add(new THREE.Mesh(fanHubGeo, mats.whiteAluminum));
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(fanBladeGeo, mats.whiteAluminum);
      blade.rotation.y = (b * Math.PI * 2) / 3;
      blade.position.set(Math.cos(blade.rotation.y) * 0.56, 0, -Math.sin(blade.rotation.y) * 0.56);
      fan.add(blade);
    }
    parent.add(fan);
    ceilingFans.push(fan);

    // Notice board along east lobby wall + ground-floor reception OR upper-floor study foyer
    const nb = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.18), mats.noticeBoard);
    nb.position.set(inXMax - 0.05, sy + 1.58, 4.4);
    nb.rotation.y = -Math.PI * 0.5;
    parent.add(nb);
    batch.add(mats.darkAluminum, inXMax - 0.04, sy + 2.19, 4.4, 0.05, 0.05, 1.98);
    batch.add(mats.darkAluminum, inXMax - 0.04, sy + 0.97, 4.4, 0.05, 0.05, 1.98);

    // Waiting benches along east lobby wall
    for (const bz of [7.6, 10.6]) {
      batch.add(mats.benchWood, inXMax - 0.52, sy + 0.44, bz, 0.48, 0.05, 1.95);
      batch.add(mats.benchWood, inXMax - 0.26, sy + 0.72, bz, 0.05, 0.42, 1.95);
      batch.add(mats.steelDark, inXMax - 0.52, sy + 0.22, bz - 0.8, 0.42, 0.44, 0.05);
      batch.add(mats.steelDark, inXMax - 0.52, sy + 0.22, bz + 0.8, 0.42, 0.44, 0.05);
    }
    addPlant(inXMax - 0.55, sy, 12.6);
    addPlant(lobbyXMin + 0.55, sy, 3.0);

    if (f === 0) {
      // Ground-floor grand College Reception Counter along west lobby wall (x = -32.2..-30.5, z = 6.2..10.2)
      addBox(parent, -31.1, sy, 8.2, 0.72, 1.04, 3.8, mats.woodDoor, { anchorBottom: true, castShadow: false });
      addBox(parent, -31.08, sy + 1.04, 8.2, 0.84, 0.06, 3.92, mats.whitePlaster, { anchorBottom: true, castShadow: false });
      // Subtle monitor silhouette & keyboard on reception counter
      batch.add(mats.darkAluminum, -31.1, sy + 1.32, 7.6, 0.04, 0.36, 0.58);
      batch.add(mats.steelDark, -31.1, sy + 1.13, 7.6, 0.08, 0.08, 0.14);
      // Secondary Notice Board behind receptionist
      const nbRec = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.25), mats.noticeBoard);
      nbRec.position.set(lobbyXMin + 0.04, sy + 1.66, 8.2);
      nbRec.rotation.y = Math.PI * 0.5;
      parent.add(nbRec);
      addPlant(lobbyXMin + 0.55, sy, 12.2);
      // Solid collider around reception desk
      colliders.push({
        minX: lobbyXMin,
        maxX: -30.65,
        minZ: 6.15,
        maxZ: 10.25,
        minY: 0,
        maxY: 2.2,
      });
    } else {
      // Upper-floor bright sunlit south foyer backlit windows (facing the playground side)
      for (const wx of [-29.0, -25.6]) {
        addBox(parent, wx, sy + 1.65, inFrontZ - 0.02, 2.75, 1.9, 0.04, mats.frostedGlass, { castShadow: false });
        batch.addWindowGrid(mats.whiteAluminum, wx, sy + 1.65, inFrontZ - 0.05, 2.75, 1.9, 3, 2, 'z', 0.04, 0.05);
      }
      // Subtle lobby bench along west wall on upper floors
      batch.add(mats.benchWood, lobbyXMin + 0.48, sy + 0.44, 8.2, 0.48, 0.05, 2.4);
      batch.add(mats.steelDark, lobbyXMin + 0.48, sy + 0.22, 7.2, 0.42, 0.44, 0.05);
      batch.add(mats.steelDark, lobbyXMin + 0.48, sy + 0.22, 9.2, 0.42, 0.44, 0.05);
    }
  }

  // Finalize single InstancedMesh for all 30 auto-opening College classroom doors + merged plaque atlas
  classrooms.finalize(parent, mats);

  // =========================================================================
  // 6. INTERACTIVE AUTOMATIC DOOR & ELEVATOR STATE MACHINE (ZERO GC)
  // =========================================================================
  const autoDoorCollider: BoxCollider = {
    minX: autoOpenMinX - 0.02,
    maxX: autoOpenMaxX + 0.02,
    minZ: COLLEGE_LOBBY.glassZ - 0.16,
    maxZ: COLLEGE_LOBBY.glassZ + 0.16,
    minY: 0,
    maxY: 3.1,
  };
  colliders.push(autoDoorCollider);

  let autoDoorOpen = 0; // 0 = closed, 1 = fully slid open

  // Elevator runtime state
  let cabY = COLLEGE_FLOOR_YS[0];
  let currentFloor = 0;
  let targetFloor: number | null = null;
  let moving = false;
  let liftDoorOpen = 0;
  let liftDoorTarget = 0;
  let holdTimer = 0;
  let wasNearWait = false;
  let prevStateKey = '';

  const nearestFloor = (y: number): number => {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < COLLEGE_FLOOR_YS.length; i++) {
      const d = Math.abs(COLLEGE_FLOOR_YS[i] - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  };

  const applyLiftDoorVisuals = () => {
    const offset = liftDoorOpen * lf.slideDist;
    cabDoorL.position.x = -lf.leafW * 0.5 - offset;
    cabDoorR.position.x = lf.leafW * 0.5 + offset;
    for (let f = 0; f < hallDoors.length; f++) {
      const isHere = !moving && f === currentFloor && Math.abs(cabY - COLLEGE_FLOOR_YS[f]) < 0.08;
      const o = isHere ? offset : 0;
      hallDoors[f].left.position.x = shaftCX - lf.leafW * 0.5 - o;
      hallDoors[f].right.position.x = shaftCX + lf.leafW * 0.5 + o;
      const col = hallDoorColliders[f];
      if (isHere && liftDoorOpen >= 0.55) {
        col.minY = -999;
        col.maxY = -998;
      } else {
        col.minY = COLLEGE_FLOOR_YS[f] - 0.1;
        col.maxY = COLLEGE_FLOOR_YS[f] + 2.6;
      }
    }
  };
  applyLiftDoorVisuals();

  const callLift = (floorIndex: number) => {
    const clamped = Math.max(0, Math.min(EXPANDED_BRICK_FLOORS, Math.round(floorIndex)));
    if (!moving && Math.abs(cabY - COLLEGE_FLOOR_YS[clamped]) < 0.05) {
      targetFloor = null;
      liftDoorTarget = 1;
      holdTimer = 5.0;
      return;
    }
    targetFloor = clamped;
    liftDoorTarget = 0; // doors close before cab begins traveling
  };

  const getLiftState = (): LiftState => ({
    nearLift: false,
    inCab: false,
    currentFloor,
    targetFloor,
    moving,
    doorOpen: liftDoorOpen,
  });

  const update = (
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    inWalkMode: boolean,
    extraDoorTrigger = false,
  ): CollegeUpdateOutput => {
    const safeDt = Math.min(Math.max(dt, 0), 0.1);
    let animating = false;

    // --- A. Proximity Automatic Sliding Front Glass Entrance Door ---
    const distDoor = inWalkMode
      ? Math.hypot(playerX - doorRefs.triggerX, playerZ - doorRefs.triggerZ)
      : 999;
    const playerNearDoor = inWalkMode && playerY < 2.4 && distDoor < 4.4;
    const doorTarget = playerNearDoor || extraDoorTrigger ? 1 : 0;
    const prevDoor = autoDoorOpen;
    if (doorTarget > autoDoorOpen) {
      autoDoorOpen = Math.min(1, autoDoorOpen + safeDt * 2.1);
    } else if (doorTarget < autoDoorOpen) {
      autoDoorOpen = Math.max(0, autoDoorOpen - safeDt * 1.35);
    }
    if (Math.abs(autoDoorOpen - prevDoor) > 0.0005 || Math.abs(autoDoorOpen - doorTarget) > 0.005) {
      animating = true;
    }
    // Smooth ease-out curve for crisp architectural sliding glass feel
    const easedDoor = 1 - (1 - autoDoorOpen) * (1 - autoDoorOpen);
    doorRefs.leftLeaf.position.x = doorRefs.leftClosedX - easedDoor * doorRefs.slideDist;
    doorRefs.rightLeaf.position.x = doorRefs.rightClosedX + easedDoor * doorRefs.slideDist;
    doorRefs.sensorLedMat.emissive.setHex(doorTarget > 0.5 ? 0x22c55e : 0x334155);
    doorRefs.sensorLedMat.emissiveIntensity = doorTarget > 0.5 ? 1.4 : 0.15;
    if (autoDoorOpen >= 0.55) {
      autoDoorCollider.minY = -999;
      autoDoorCollider.maxY = -998;
    } else {
      autoDoorCollider.minY = 0;
      autoDoorCollider.maxY = 3.1;
    }

    // --- B. Passenger Elevator / Lift Logic ---
    const inCab =
      inWalkMode &&
      Math.abs(playerX - shaftCX) < 1.18 &&
      playerZ >= lf.zMin + 0.15 &&
      playerZ <= lf.zMax - 0.12 &&
      Math.abs(playerY - cabY) < 1.15;

    let waitFloor = -1;
    if (inWalkMode && !inCab && Math.abs(playerX - shaftCX) < 2.0 && playerZ >= lf.zMax - 0.12 && playerZ <= lf.zMax + 2.6) {
      const nf = nearestFloor(playerY);
      if (Math.abs(playerY - COLLEGE_FLOOR_YS[nf]) < 0.85) {
        waitFloor = nf;
      }
    }
    const nearWait = waitFloor >= 0;
    const nearLift = inCab || nearWait;

    // Auto-summon / auto-open when walking up to the lift in any lobby
    if (nearWait && !wasNearWait) {
      if (waitFloor === currentFloor && !moving && targetFloor === null) {
        liftDoorTarget = 1;
        holdTimer = 4.5;
      } else if (targetFloor === null) {
        callLift(waitFloor);
      }
    }
    wasNearWait = nearWait;

    // Keep doors open while waiting right at the cab's floor or idling inside
    if (targetFloor === null && !moving) {
      if (inCab || (nearWait && waitFloor === currentFloor)) {
        liftDoorTarget = 1;
        holdTimer = 4.0;
      } else if (liftDoorOpen > 0.01) {
        holdTimer = Math.max(0, holdTimer - safeDt);
        if (holdTimer <= 0) liftDoorTarget = 0;
        else animating = true;
      }
    }

    // Animate lift doors
    if (!moving) {
      const prevL = liftDoorOpen;
      if (liftDoorTarget > liftDoorOpen) {
        liftDoorOpen = Math.min(1, liftDoorOpen + safeDt * 1.9);
      } else if (liftDoorTarget < liftDoorOpen) {
        liftDoorOpen = Math.max(0, liftDoorOpen - safeDt * 1.9);
      }
      if (Math.abs(liftDoorOpen - prevL) > 0.0005) animating = true;

      if (targetFloor !== null) {
        animating = true;
        if (liftDoorOpen <= 0.02) {
          liftDoorOpen = 0;
          moving = true;
        }
      }
    }

    // Move elevator cabin vertically with smooth cruise & gentle soft stop
    if (moving && targetFloor !== null) {
      animating = true;
      const destY = COLLEGE_FLOOR_YS[targetFloor];
      const diff = destY - cabY;
      const dist = Math.abs(diff);
      const dir = Math.sign(diff) as -1 | 1;
      if (dist <= 0.025) {
        cabY = destY;
        currentFloor = targetFloor;
        targetFloor = null;
        moving = false;
        liftDoorTarget = 1;
        holdTimer = 5.0;
        drawDisplay(currentFloor, 0);
        if (inCab || nearWait) playLiftDing();
      } else {
        const speed = THREE.MathUtils.clamp(dist * 3.8, 1.35, 5.2);
        cabY += dir * Math.min(dist, speed * safeDt);
        currentFloor = nearestFloor(cabY);
        drawDisplay(currentFloor, dir);
      }
      cabGroup.position.y = cabY;
      cabFloorSurface.yStart = cabY;
    }

    applyLiftDoorVisuals();

    const liftState: LiftState = {
      nearLift,
      inCab,
      currentFloor,
      targetFloor,
      moving,
      doorOpen: liftDoorOpen,
    };
    const stateKey = `${nearLift ? 1 : 0}_${inCab ? 1 : 0}_${currentFloor}_${targetFloor ?? -1}_${moving ? 1 : 0}`;
    const liftStateChanged = stateKey !== prevStateKey;
    prevStateKey = stateKey;

    return {
      animating,
      rideY: inCab ? cabY : null,
      lockInCab: inCab && (moving || liftDoorOpen < 0.55),
      liftState,
      liftStateChanged,
    };
  };

  return {
    ceilingFans,
    classrooms,
    callLift,
    getLiftState,
    update,
    dispose: () => {
      classrooms.dispose();
      leafGeo.dispose();
      cabDoorGeo.dispose();
      fanHubGeo.dispose();
      fanBladeGeo.dispose();
      tankGeo.dispose();
      localMats.forEach((m) => m.dispose());
      localTex.forEach((t) => t.dispose());
    },
  };
}
