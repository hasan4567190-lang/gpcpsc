import * as THREE from 'three';
import type { MaterialLibrary } from './materials';
import { addBox, BoxBatcher, type BoxCollider, type WalkSurface } from './helpers';
import type { ActiveRoom, LocalizedText } from '../types/campus';

export type RoomKind = 'classroom' | 'science_lab' | 'computer_lab' | 'library' | 'office' | 'none';
export type CardinalWall = 'n' | 's' | 'e' | 'w';

export interface DoorSpec {
  /** 'z' = wall lies along X at z=pos; 'x' = wall lies along Z at x=pos. */
  axis: 'x' | 'z';
  /** Center coordinate of the wall containing the doorway. */
  pos: number;
  /** Center coordinate of the doorway along the perpendicular axis. */
  center: number;
  /** Clear doorway width in meters (typically 1.3–1.5m). */
  width: number;
  /** Sign (+1 or -1) pointing INTO the room (direction the hinged door swings open). */
  intoSign: 1 | -1;
  /** Which end of the opening holds the hinge: -1 (lower coord) or +1 (higher coord). */
  hingeEnd?: -1 | 1;
}

export interface RoomRegistration {
  id: string;
  code: string;
  /** Short crisp subtitle printed beneath the room code on the 3D plaque (e.g. 'CLASS', 'LAB', 'ICT'). */
  tag: string;
  building: 'school' | 'college';
  floor: number;
  label: LocalizedText;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorY: number;
  /** Clear interior doorway used for verification and auto-door entry. */
  entryX: number;
  entryZ: number;
}

export interface FurnishRoomOptions {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorY: number;
  ceilY: number;
  building: 'school' | 'college';
  kind: RoomKind;
  boardWall: CardinalWall;
  /** Optional doorway keep-out center so furniture never blocks the threshold. */
  doorX?: number;
  doorZ?: number;
}

export interface DoorPlaqueOptions {
  code: string;
  tag: string;
  axis: 'x' | 'z';
  /** Outward-facing surface coordinate (plaque is offset 0.025m proud of this face). */
  facePos: number;
  /** Outward normal sign (+1 or -1). */
  normalSign: 1 | -1;
  center: number;
  y: number;
  width?: number;
  height?: number;
}

export interface SegmentedWallOptions {
  parent: THREE.Object3D;
  batch: BoxBatcher;
  colliders: BoxCollider[];
  mats: MaterialLibrary;
  axis: 'x' | 'z';
  /** Wall centerline coordinate along axis. */
  pos: number;
  /** Wall span [uMin, uMax] along the perpendicular axis. */
  uMin: number;
  uMax: number;
  baseY: number;
  height: number;
  thickness: number;
  /** Material facing the negative side (-X or -Z). */
  negMat: THREE.Material;
  /** Material facing the positive side (+X or +Z). */
  posMat: THREE.Material;
  /** Doorway intervals along the perpendicular axis. */
  openings: { center: number; width: number; doorH?: number }[];
  worldUV?: number;
  /** Optional granite baseboard skirting on the -1 or +1 side (automatically skips openings). */
  skirtingSide?: -1 | 1;
  /** Collider vertical bounds override. */
  colMinY?: number;
  colMaxY?: number;
  /** When true and negMat === posMat, batches solid wall segments via BoxBatcher instead of individual meshes. */
  batchSolid?: boolean;
}

interface DoorRig {
  axis: 'x' | 'z';
  triggerX: number;
  triggerZ: number;
  floorY: number;
  hingeX: number;
  hingeZ: number;
  width: number;
  doorH: number;
  baseRotY: number;
  openDelta: number;
  open: number; // 0 = closed, 1 = fully open inward
  collider: BoxCollider;
  index: number;
}

interface PendingPlaque extends DoorPlaqueOptions {
  cellIndex: number;
}

export interface ClassroomUpdateResult {
  animating: boolean;
  activeRoom: ActiveRoom | null;
}

const _doorDummy = new THREE.Object3D();
const _handleDummy = new THREE.Object3D();
const DOOR_TRIGGER_DIST = 3.6;
const DOOR_TRIGGER_DIST_SQ = DOOR_TRIGGER_DIST * DOOR_TRIGGER_DIST;
const DOOR_OPEN_SPEED = 4.4;
const DOOR_CLOSE_SPEED = 1.9;
const DOOR_SWING_RAD = 1.48; // ~85° inward swing
const DOOR_DEFAULT_H = 2.22;

/**
 * Splits a straight wall cleanly around one or more doorways, emitting exact
 * per-segment thin-wall AABB colliders, lintel headers, and optional skipping skirting.
 */
export function addSegmentedWall(opts: SegmentedWallOptions): void {
  const {
    parent,
    batch,
    colliders,
    mats,
    axis,
    pos,
    uMin,
    uMax,
    baseY,
    height,
    thickness,
    negMat,
    posMat,
    worldUV = 4,
    skirtingSide,
    colMinY = baseY - 0.1,
    colMaxY = baseY + height - 0.15,
    batchSolid = false,
  } = opts;

  const sorted = [...opts.openings]
    .map((o) => ({
      a: Math.max(uMin, o.center - o.width * 0.5),
      b: Math.min(uMax, o.center + o.width * 0.5),
      doorH: o.doorH ?? DOOR_DEFAULT_H,
    }))
    .filter((o) => o.b - o.a > 0.05)
    .sort((p, q) => p.a - q.a);

  const sameMat = negMat === posMat;
  // BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z
  const wallMat: THREE.Material | THREE.Material[] = sameMat
    ? negMat
    : axis === 'x'
      ? [posMat, negMat, negMat, negMat, negMat, negMat]
      : [negMat, negMat, negMat, negMat, posMat, negMat];

  const emitBox = (segA: number, segB: number, y0: number, segH: number) => {
    const len = segB - segA;
    if (len < 0.02 || segH < 0.02) return;
    const cu = (segA + segB) * 0.5;
    const x = axis === 'x' ? pos : cu;
    const z = axis === 'z' ? pos : cu;
    const sx = axis === 'x' ? thickness : len;
    const sz = axis === 'z' ? thickness : len;
    if (sameMat && batchSolid) {
      batch.add(negMat, x, y0 + segH * 0.5, z, sx, segH, sz);
    } else {
      addBox(parent, x, y0, z, sx, segH, sz, wallMat, {
        anchorBottom: true,
        castShadow: false,
        worldUV: sameMat && worldUV === 0 ? undefined : worldUV,
      });
    }
  };

  const emitCollider = (segA: number, segB: number) => {
    if (segB - segA < 0.02) return;
    const halfT = thickness * 0.5;
    if (axis === 'x') {
      colliders.push({
        minX: pos - halfT,
        maxX: pos + halfT,
        minZ: segA,
        maxZ: segB,
        minY: colMinY,
        maxY: colMaxY,
      });
    } else {
      colliders.push({
        minX: segA,
        maxX: segB,
        minZ: pos - halfT,
        maxZ: pos + halfT,
        minY: colMinY,
        maxY: colMaxY,
      });
    }
  };

  const emitSkirting = (segA: number, segB: number) => {
    if (!skirtingSide || segB - segA < 0.04) return;
    const len = segB - segA;
    const cu = (segA + segB) * 0.5;
    const offset = skirtingSide * (thickness * 0.5 + 0.015);
    if (axis === 'x') {
      batch.add(mats.stairNosing, pos + offset, baseY + 0.055, cu, 0.028, 0.11, len);
    } else {
      batch.add(mats.stairNosing, cu, baseY + 0.055, pos + offset, len, 0.11, 0.028);
    }
  };

  let cursor = uMin;
  for (const op of sorted) {
    if (op.a - cursor > 0.02) {
      emitBox(cursor, op.a, baseY, height);
      emitCollider(cursor, op.a);
      emitSkirting(cursor, op.a);
    }
    // Lintel header spanning above doorway
    const lintelH = height - op.doorH;
    if (lintelH > 0.02) {
      emitBox(op.a, op.b, baseY + op.doorH, lintelH);
    }
    cursor = op.b;
  }
  if (uMax - cursor > 0.02) {
    emitBox(cursor, uMax, baseY, height);
    emitCollider(cursor, uMax);
    emitSkirting(cursor, uMax);
  }
}

/** Adds a crisp dark-aluminum door frame & optional frosted overhead transom louver to a doorway. */
export function addDoorFrame(
  batch: BoxBatcher,
  mats: MaterialLibrary,
  axis: 'x' | 'z',
  pos: number,
  center: number,
  width: number,
  baseY: number,
  thickness: number,
  outwardSign?: 1 | -1,
  doorH = DOOR_DEFAULT_H,
  withTransom = true,
): void {
  const halfW = width * 0.5;
  const frameD = thickness + 0.04;
  const barT = 0.065;
  if (axis === 'x') {
    batch.add(mats.darkAluminum, pos, baseY + doorH * 0.5, center - halfW, frameD, doorH, barT);
    batch.add(mats.darkAluminum, pos, baseY + doorH * 0.5, center + halfW, frameD, doorH, barT);
    batch.add(mats.darkAluminum, pos, baseY + doorH + barT * 0.35, center, frameD, barT, width + barT);
    // Crisp dark-granite doorway threshold sill strip (also seals floor-slab seam cleanly)
    batch.add(mats.stairNosing, pos, baseY + 0.007, center, thickness + 0.14, 0.014, width + 0.04);
    if (withTransom && outwardSign) {
      const fx = pos + outwardSign * (thickness * 0.5 + 0.015);
      batch.add(mats.frostedGlass, fx, baseY + doorH + 0.25, center, 0.03, 0.28, width - 0.14);
      batch.add(mats.whiteAluminum, fx + outwardSign * 0.015, baseY + doorH + 0.4, center, 0.035, 0.035, width - 0.06);
    }
  } else {
    batch.add(mats.darkAluminum, center - halfW, baseY + doorH * 0.5, pos, barT, doorH, frameD);
    batch.add(mats.darkAluminum, center + halfW, baseY + doorH * 0.5, pos, barT, doorH, frameD);
    batch.add(mats.darkAluminum, center, baseY + doorH + barT * 0.35, pos, width + barT, barT, frameD);
    batch.add(mats.stairNosing, center, baseY + 0.007, pos, width + 0.04, 0.014, thickness + 0.14);
    if (withTransom && outwardSign) {
      const fz = pos + outwardSign * (thickness * 0.5 + 0.015);
      batch.add(mats.frostedGlass, center, baseY + doorH + 0.25, fz, width - 0.14, 0.28, 0.03);
      batch.add(mats.whiteAluminum, center, baseY + doorH + 0.4, fz + outwardSign * 0.015, width - 0.06, 0.035, 0.035);
    }
  }
}

/** Adds a backlit interior frosted glass window panel with crisp white aluminum mullions & sill (zero extra lights). */
export function addInteriorWindow(
  batch: BoxBatcher,
  mats: MaterialLibrary,
  axis: 'x' | 'z',
  wallFacePos: number,
  inwardSign: 1 | -1,
  center: number,
  y: number,
  width: number,
  height: number,
  cols = 3,
  rows = 2,
): void {
  const panePos = wallFacePos + inwardSign * 0.022;
  const gridPos = wallFacePos + inwardSign * 0.048;
  const sillPos = wallFacePos + inwardSign * 0.06;
  if (axis === 'x') {
    batch.add(mats.frostedGlass, panePos, y, center, 0.03, height, width);
    batch.addWindowGrid(mats.whiteAluminum, gridPos, y, center, width, height, cols, rows, 'x', 0.038, 0.045);
    batch.add(mats.stepConcrete, sillPos, y - height * 0.5 - 0.02, center, 0.11, 0.038, width + 0.08);
  } else {
    batch.add(mats.frostedGlass, center, y, panePos, width, height, 0.03);
    batch.addWindowGrid(mats.whiteAluminum, center, y, gridPos, width, height, cols, rows, 'z', 0.038, 0.045);
    batch.add(mats.stepConcrete, center, y - height * 0.5 - 0.02, sillPos, width + 0.08, 0.038, 0.11);
  }
}

/** Adds a batched static white 3-blade ceiling fan (keeps draw calls at 1 across all rooms). */
function addBatchedFan(batch: BoxBatcher, mats: MaterialLibrary, fx: number, ceilY: number, fz: number): void {
  const hubY = ceilY - 0.36;
  batch.add(mats.steelSilver, fx, ceilY - 0.17, fz, 0.035, 0.34, 0.035);
  batch.add(mats.whiteAluminum, fx, hubY, fz, 0.22, 0.07, 0.22);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.28;
    batch.add(mats.whiteAluminum, fx + Math.cos(a) * 0.39, hubY, fz + Math.sin(a) * 0.39, 0.58, 0.018, 0.11, 0, -a, 0);
  }
}

/**
 * Furnishes a rectangular room using only existing shared materials via BoxBatcher.
 * Automatically scales desk rows/columns to the room footprint and skips the doorway
 * clearance zone so players always have a comfortable walking entry.
 */
export function furnishRoom(batch: BoxBatcher, mats: MaterialLibrary, opts: FurnishRoomOptions): void {
  const { minX, maxX, minZ, maxZ, floorY, ceilY, building, kind, boardWall, doorX, doorZ } = opts;
  if (kind === 'none') return;

  const w = maxX - minX;
  const d = maxZ - minZ;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const pad = 0.28; // inner plaster clearance

  // Ceiling LED strip panels (warm ambient bounce, 0 extra THREE.Light objects!)
  const ledCols = w >= 7.5 ? 2 : 1;
  const ledRows = d >= 7.5 ? 2 : 1;
  for (let ix = 0; ix < ledCols; ix++) {
    const lx = ledCols === 1 ? cx : minX + pad + (w - pad * 2) * (ix === 0 ? 0.28 : 0.72);
    for (let iz = 0; iz < ledRows; iz++) {
      const lz = ledRows === 1 ? cz : minZ + pad + (d - pad * 2) * (iz === 0 ? 0.28 : 0.72);
      if (w >= d) {
        batch.add(mats.classroomLamp, lx, ceilY - 0.03, lz, Math.min(1.55, w * 0.28), 0.035, 0.16);
      } else {
        batch.add(mats.classroomLamp, lx, ceilY - 0.03, lz, 0.16, 0.035, Math.min(1.55, d * 0.28));
      }
    }
  }

  // Batched white 3-blade ceiling fans (1 for compact rooms, 2 for wide rooms)
  if (w >= 8.2 && d >= 5.0) {
    addBatchedFan(batch, mats, cx - w * 0.22, ceilY, cz);
    addBatchedFan(batch, mats, cx + w * 0.22, ceilY, cz);
  } else if (d >= 8.8 && w >= 4.2) {
    addBatchedFan(batch, mats, cx, ceilY, cz - d * 0.22);
    addBatchedFan(batch, mats, cx, ceilY, cz + d * 0.22);
  } else {
    addBatchedFan(batch, mats, cx, ceilY, cz);
  }

  // Subtle green/dark granite interior baseboard skirting along the 4 inner faces? Skip to keep triangle count lean;
  // rooms already have crisp wall-floor contrast between warm cream walls and terrazzo floor tiles.

  const boardMat = building === 'college' ? mats.collegeBoard : mats.greenboard;

  if (kind === 'office') {
    // Teachers' room / office: central table + twin desks + rear greenboard/notice board + cabinet
    const alongX = w >= d;
    if (alongX) {
      const tblLen = Math.min(3.4, w - 3.6);
      if (tblLen >= 1.4) {
        batch.add(mats.woodDoor, cx, floorY + 0.74, cz, tblLen, 0.06, 1.05);
        batch.add(mats.steelDark, cx - tblLen * 0.42, floorY + 0.37, cz - 0.4, 0.05, 0.74, 0.05);
        batch.add(mats.steelDark, cx + tblLen * 0.42, floorY + 0.37, cz - 0.4, 0.05, 0.74, 0.05);
        batch.add(mats.steelDark, cx - tblLen * 0.42, floorY + 0.37, cz + 0.4, 0.05, 0.74, 0.05);
        batch.add(mats.steelDark, cx + tblLen * 0.42, floorY + 0.37, cz + 0.4, 0.05, 0.74, 0.05);
        // Side chairs with steel legs & wooden backrests
        const chCount = Math.max(2, Math.floor(tblLen / 0.85));
        for (let i = 0; i < chCount; i++) {
          const t = chCount === 1 ? 0.5 : i / (chCount - 1);
          const ox = cx - tblLen * 0.36 + tblLen * 0.72 * t;
          for (const side of [-1, 1]) {
            const chZ = cz + side * 0.78;
            batch.add(mats.benchWood, ox, floorY + 0.44, chZ, 0.42, 0.04, 0.38);
            batch.add(mats.benchWood, ox, floorY + 0.7, chZ + side * 0.17, 0.42, 0.3, 0.038);
            batch.add(mats.steelDark, ox - 0.17, floorY + 0.22, chZ, 0.036, 0.44, 0.32);
            batch.add(mats.steelDark, ox + 0.17, floorY + 0.22, chZ, 0.036, 0.44, 0.32);
          }
        }
      }
      // Tall steel/wood filing cabinet with silver handle strip, notice board & analog wall clock
      batch.add(mats.woodDoor, minX + pad + 0.28, floorY + 0.95, cz, 0.48, 1.9, Math.min(2.2, d - 1.2));
      batch.add(mats.steelSilver, minX + pad + 0.53, floorY + 0.98, cz, 0.025, 0.26, 0.05);
      batch.add(mats.noticeBoard, cx, floorY + 1.62, minZ + pad + 0.02, Math.min(2.1, w * 0.38), 1.15, 0.04);
      batch.add(mats.wallClock, cx, floorY + 2.46, minZ + pad + 0.025, 0.32, 0.32, 0.035);
    } else {
      const tblLen = Math.max(1.4, Math.min(3.4, d - 3.6));
      const legZ = Math.min(0.55, tblLen * 0.38);
      batch.add(mats.woodDoor, cx, floorY + 0.74, cz, 1.05, 0.06, tblLen);
      batch.add(mats.steelDark, cx - 0.4, floorY + 0.37, cz - legZ, 0.05, 0.74, 0.05);
      batch.add(mats.steelDark, cx + 0.4, floorY + 0.37, cz - legZ, 0.05, 0.74, 0.05);
      batch.add(mats.steelDark, cx - 0.4, floorY + 0.37, cz + legZ, 0.05, 0.74, 0.05);
      batch.add(mats.steelDark, cx + 0.4, floorY + 0.37, cz + legZ, 0.05, 0.74, 0.05);
      batch.add(mats.woodDoor, cx, floorY + 0.95, minZ + pad + 0.28, Math.min(2.2, w - 1.2), 1.9, 0.48);
    }
    return;
  }

  if (kind === 'library') {
    // Wooden bookshelves with colorful book-spine accent bands along perimeter + reading tables
    const bookMats = [mats.accentGreen, mats.safetyRed, mats.waterTankBlue, mats.ochreFascia];
    const addShelfX = (sx: number, sz: number, len: number) => {
      batch.add(mats.woodDoor, sx, floorY + 0.95, sz, len, 1.9, 0.38);
      for (let r = 0; r < 4; r++) {
        const sy = floorY + 0.34 + r * 0.42;
        batch.add(bookMats[r % bookMats.length], sx, sy, sz, len - 0.14, 0.28, 0.42);
      }
    };
    const addShelfZ = (sx: number, sz: number, len: number) => {
      batch.add(mats.woodDoor, sx, floorY + 0.95, sz, 0.38, 1.9, len);
      for (let r = 0; r < 4; r++) {
        const sy = floorY + 0.34 + r * 0.42;
        batch.add(bookMats[(r + 1) % bookMats.length], sx, sy, sz, 0.42, 0.28, len - 0.14);
      }
    };
    if (d >= 5.2) {
      addShelfX(cx - w * 0.24, minZ + pad + 0.24, Math.min(2.8, w * 0.38));
      addShelfX(cx + w * 0.24, minZ + pad + 0.24, Math.min(2.8, w * 0.38));
    }
    if (w >= 6.0 && (!doorX || Math.abs(doorX - maxX) > 1.0)) {
      addShelfZ(maxX - pad - 0.24, cz, Math.min(3.4, d - 2.4));
    }
    if (w >= 6.0 && (!doorX || Math.abs(doorX - minX) > 1.0)) {
      addShelfZ(minX + pad + 0.24, cz, Math.min(3.4, d - 2.4));
    }
    // 2 wide reading tables with benches
    const tableOffsets = d >= 7.0 ? [-1.35, 1.35] : [0];
    const tW = Math.min(3.0, w - 3.6);
    if (tW >= 1.3) {
      for (const tzOff of tableOffsets) {
        const tz = cz + tzOff;
        if (doorX !== undefined && doorZ !== undefined && Math.hypot(cx - doorX, tz - doorZ) < 1.8) continue;
        batch.add(mats.benchWood, cx, floorY + 0.74, tz, tW, 0.055, 1.0);
        batch.add(mats.steelDark, cx - tW * 0.42, floorY + 0.37, tz, 0.05, 0.74, 0.8);
        batch.add(mats.steelDark, cx + tW * 0.42, floorY + 0.37, tz, 0.05, 0.74, 0.8);
        batch.add(mats.benchWood, cx, floorY + 0.44, tz - 0.76, tW - 0.2, 0.04, 0.3);
        batch.add(mats.benchWood, cx, floorY + 0.44, tz + 0.76, tW - 0.2, 0.04, 0.3);
      }
    }
    return;
  }

  // Helper: place furniture in canonical coordinates where the teaching board lies on local -V,
  // depth runs along +V (0..depthSpan), and width runs along U (-halfSpan..+halfSpan).
  const isNS = boardWall === 'n' || boardWall === 's';
  const depthSign = boardWall === 'n' || boardWall === 'w' ? 1 : -1;
  const depthSpan = (isNS ? d : w) - pad * 2;
  const widthSpan = (isNS ? w : d) - pad * 2;
  const vOrigin =
    boardWall === 'n'
      ? minZ + pad
      : boardWall === 's'
        ? maxZ - pad
        : boardWall === 'w'
          ? minX + pad
          : maxX - pad;
  const uOrigin = isNS ? cx : cz;

  const toWorld = (u: number, v: number): [number, number] => {
    const vCoord = vOrigin + depthSign * v;
    return isNS ? [uOrigin + u, vCoord] : [vCoord, uOrigin + u];
  };
  const placeUV = (mat: THREE.Material, u: number, y: number, v: number, su: number, sy: number, sv: number) => {
    const [wx, wz] = toWorld(u, v);
    if (isNS) batch.add(mat, wx, y, wz, su, sy, sv);
    else batch.add(mat, wx, y, wz, sv, sy, su);
  };
  const nearDoor = (u: number, v: number, margin = 1.45): boolean => {
    if (doorX === undefined || doorZ === undefined) return false;
    const [wx, wz] = toWorld(u, v);
    return Math.hypot(wx - doorX, wz - doorZ) < margin;
  };

  // Greenboard + teak trim chalk rail + duster + analog wall clock + optional wall chart + podium
  const boardW = Math.min(3.6, Math.max(1.8, widthSpan * 0.48));
  placeUV(boardMat, 0, floorY + 1.72, 0.04, boardW, 1.56, 0.05);
  placeUV(mats.woodDoor, 0, floorY + 0.91, 0.06, boardW + 0.14, 0.06, 0.12);
  placeUV(mats.woodDoor, 0, floorY + 2.52, 0.05, boardW + 0.14, 0.055, 0.07);
  placeUV(mats.benchWood, boardW * 0.28, floorY + 0.96, 0.09, 0.16, 0.04, 0.055); // wooden board duster
  if (ceilY - floorY >= 2.86) {
    placeUV(mats.wallClock, 0, floorY + 2.74, 0.035, 0.32, 0.32, 0.032);
  }
  const chartU = boardW * 0.5 + 0.78;
  if (widthSpan >= boardW + 2.4 && !nearDoor(chartU, 0.1, 1.15)) {
    placeUV(mats.classroomChart, chartU, floorY + 1.74, 0.035, 0.96, 0.72, 0.025);
  }

  if (depthSpan >= 3.8) {
    const podW = Math.min(boardW + 0.9, widthSpan - 0.8);
    placeUV(mats.stepConcrete, 0, floorY + 0.075, 0.86, podW, 0.15, 1.38);
    // Teacher desk & chair with legs + backrest
    const tU = -podW * 0.18;
    placeUV(mats.woodDoor, tU, floorY + 0.88, 1.08, 1.18, 0.055, 0.58);
    placeUV(mats.steelDark, tU - 0.5, floorY + 0.51, 1.08, 0.045, 0.72, 0.48);
    placeUV(mats.steelDark, tU + 0.5, floorY + 0.51, 1.08, 0.045, 0.72, 0.48);
    placeUV(mats.benchWood, tU, floorY + 0.62, 0.62, 0.42, 0.04, 0.38);
    placeUV(mats.benchWood, tU, floorY + 0.88, 0.44, 0.42, 0.3, 0.038);
    placeUV(mats.steelDark, tU - 0.17, floorY + 0.38, 0.62, 0.036, 0.44, 0.32);
    placeUV(mats.steelDark, tU + 0.17, floorY + 0.38, 0.62, 0.036, 0.44, 0.32);
  }

  // Seating / Lab Bench area starts past the teacher podium
  const vStart = Math.min(depthSpan - 0.8, depthSpan >= 5.2 ? 2.55 : 2.05);
  const vEnd = depthSpan - 0.65;
  const usableD = vEnd - vStart;
  if (usableD < 0.8 || widthSpan < 2.2) return;

  if (kind === 'science_lab') {
    // Wide dark-topped lab workbenches with twin benches/stools
    const rows = Math.max(1, Math.min(4, Math.floor(usableD / 2.05) + 1));
    const benchW = Math.min(3.4, widthSpan - 1.4);
    for (let r = 0; r < rows; r++) {
      const v = rows === 1 ? (vStart + vEnd) * 0.5 : vStart + (usableD * r) / (rows - 1);
      if (nearDoor(0, v, 1.65)) continue;
      placeUV(mats.stairNosing, 0, floorY + 0.82, v, benchW, 0.07, 0.92);
      placeUV(mats.whitePlaster, 0, floorY + 0.4, v, benchW - 0.16, 0.78, 0.76);
      // Lab stools flanking the bench
      const stools = Math.max(2, Math.floor(benchW / 0.9));
      for (let s = 0; s < stools; s++) {
        const u = stools === 1 ? 0 : -benchW * 0.36 + (benchW * 0.72 * s) / (stools - 1);
        placeUV(mats.benchWood, u, floorY + 0.56, v + 0.7, 0.3, 0.04, 0.3);
        placeUV(mats.steelDark, u, floorY + 0.28, v + 0.7, 0.08, 0.54, 0.08);
      }
    }
    return;
  }

  // Standard Classroom or ICT Computer Lab
  const cols = widthSpan >= 8.2 ? 3 : widthSpan >= 5.1 ? 2 : 1;
  const deskW = Math.min(2.15, (widthSpan - (cols + 1) * 0.72) / cols);
  if (deskW < 1.1) return;
  const rows = Math.max(1, Math.min(5, Math.floor(usableD / 1.42) + 1));
  const colStep = cols === 1 ? 0 : (widthSpan - deskW - 1.1) / (cols - 1);

  for (let c = 0; c < cols; c++) {
    const u = cols === 1 ? 0 : -((cols - 1) * colStep) * 0.5 + c * colStep;
    for (let r = 0; r < rows; r++) {
      const v = rows === 1 ? (vStart + vEnd) * 0.5 : vStart + (usableD * r) / (rows - 1);
      if (nearDoor(u, v, 1.38)) continue;
      // Desk top + steel side frames
      placeUV(mats.benchWood, u, floorY + 0.75, v - 0.18, deskW, 0.045, 0.44);
      placeUV(mats.steelDark, u - deskW * 0.42, floorY + 0.38, v - 0.18, 0.045, 0.72, 0.34);
      placeUV(mats.steelDark, u + deskW * 0.42, floorY + 0.38, v - 0.18, 0.045, 0.72, 0.34);
      // Seating bench behind desk
      placeUV(mats.benchWood, u, floorY + 0.45, v + 0.24, deskW, 0.04, 0.3);
      placeUV(mats.steelDark, u - deskW * 0.42, floorY + 0.23, v + 0.24, 0.045, 0.42, 0.24);
      placeUV(mats.steelDark, u + deskW * 0.42, floorY + 0.23, v + 0.24, 0.045, 0.42, 0.24);

      if (kind === 'computer_lab') {
        // Pair of dark LCD monitor silhouettes mounted on desk
        const monCount = deskW >= 1.65 ? 2 : 1;
        for (let m = 0; m < monCount; m++) {
          const mu = monCount === 1 ? u : u + (m === 0 ? -deskW * 0.24 : deskW * 0.24);
          placeUV(mats.darkAluminum, mu, floorY + 1.0, v - 0.28, 0.46, 0.3, 0.035);
          placeUV(mats.frostedGlass, mu, floorY + 1.0, v - 0.255, 0.42, 0.25, 0.015);
          placeUV(mats.steelDark, mu, floorY + 0.81, v - 0.28, 0.07, 0.1, 0.07);
        }
      }
    }
  }
}

/**
 * Manages all walkable classrooms, proximity auto-opening hinged wooden doors
 * (rendered in just 2 InstancedMeshes), and numbered 3D doorway plaques (merged
 * into 1 BufferGeometry using a single shared CanvasTexture atlas).
 */
export class ClassroomSystem {
  public readonly rooms: RoomRegistration[] = [];
  private readonly doors: DoorRig[] = [];
  private readonly plaques: PendingPlaque[] = [];
  private readonly plaqueBgHex: string;
  private readonly plaqueAccentHex: string;

  private doorMesh: THREE.InstancedMesh | null = null;
  private handleMesh: THREE.InstancedMesh | null = null;
  private kickMesh: THREE.InstancedMesh | null = null;
  private plaqueTex: THREE.CanvasTexture | null = null;
  private plaqueMat: THREE.MeshStandardMaterial | null = null;
  private doorGeo: THREE.BoxGeometry | null = null;
  private handleGeo: THREE.BoxGeometry | null = null;
  private plaqueGeo: THREE.BufferGeometry | null = null;

  private readonly cachedActiveRooms = new Map<string, ActiveRoom>();

  constructor(building: 'school' | 'college') {
    if (building === 'college') {
      this.plaqueBgHex = '#6e261b';
      this.plaqueAccentHex = '#f5d08a';
    } else {
      this.plaqueBgHex = '#1b4332';
      this.plaqueAccentHex = '#e6f0ea';
    }
  }

  public get doorCount(): number {
    return this.doors.length;
  }

  public registerRoom(reg: RoomRegistration): void {
    this.rooms.push(reg);
    this.cachedActiveRooms.set(reg.id, {
      id: reg.id,
      code: reg.code,
      building: reg.building,
      floor: reg.floor,
      label: reg.label,
    });
  }

  public registerPlaque(opts: DoorPlaqueOptions): void {
    this.plaques.push({ ...opts, cellIndex: this.plaques.length });
  }

  /**
   * Registers a proximity auto-opening hinged wooden door leaf + dynamic AABB collider.
   * Also creates a matching crisp WalkSurface bridge crossing the doorway threshold.
   */
  public registerAutoDoor(
    spec: DoorSpec,
    floorY: number,
    colliders: BoxCollider[],
    walkSurfaces?: WalkSurface[],
    doorH = DOOR_DEFAULT_H,
  ): void {
    const { axis, pos, center, width, intoSign, hingeEnd = -1 } = spec;
    const halfW = width * 0.5;
    let hingeX: number;
    let hingeZ: number;
    let baseRotY: number;
    let openDelta: number;

    if (axis === 'z') {
      hingeX = center + hingeEnd * halfW;
      hingeZ = pos;
      baseRotY = hingeEnd === -1 ? 0 : Math.PI;
      openDelta = hingeEnd === -1 ? -intoSign * DOOR_SWING_RAD : intoSign * DOOR_SWING_RAD;
    } else {
      hingeX = pos;
      hingeZ = center + hingeEnd * halfW;
      baseRotY = hingeEnd === -1 ? -Math.PI * 0.5 : Math.PI * 0.5;
      openDelta = hingeEnd === -1 ? intoSign * DOOR_SWING_RAD : -intoSign * DOOR_SWING_RAD;
    }

    const collider: BoxCollider =
      axis === 'z'
        ? {
            minX: center - halfW + 0.02,
            maxX: center + halfW - 0.02,
            minZ: pos - 0.14,
            maxZ: pos + 0.14,
            minY: floorY - 0.1,
            maxY: floorY + doorH + 0.15,
          }
        : {
            minX: pos - 0.14,
            maxX: pos + 0.14,
            minZ: center - halfW + 0.02,
            maxZ: center + halfW - 0.02,
            minY: floorY - 0.1,
            maxY: floorY + doorH + 0.15,
          };
    colliders.push(collider);

    if (walkSurfaces) {
      if (axis === 'z') {
        walkSurfaces.push({
          minX: center - halfW - 0.05,
          maxX: center + halfW + 0.05,
          minZ: pos - 0.36,
          maxZ: pos + 0.36,
          yStart: floorY,
        });
      } else {
        walkSurfaces.push({
          minX: pos - 0.36,
          maxX: pos + 0.36,
          minZ: center - halfW - 0.05,
          maxZ: center + halfW + 0.05,
          yStart: floorY,
        });
      }
    }

    this.doors.push({
      axis,
      triggerX: axis === 'z' ? center : pos,
      triggerZ: axis === 'z' ? pos : center,
      floorY,
      hingeX,
      hingeZ,
      width,
      doorH,
      baseRotY,
      openDelta,
      open: 0,
      collider,
      index: this.doors.length,
    });
  }

  private writeDoorMatrix(rig: DoorRig): void {
    if (!this.doorMesh || !this.handleMesh) return;
    // Smooth ease-out swing so opening feels crisp & architectural
    const t = rig.open;
    const eased = t * (2 - t);
    const ry = rig.baseRotY + rig.openDelta * eased;

    _doorDummy.position.set(rig.hingeX, rig.floorY, rig.hingeZ);
    _doorDummy.rotation.set(0, ry, 0);
    _doorDummy.scale.set(rig.width - 0.04, rig.doorH, 0.065);
    _doorDummy.updateMatrix();
    this.doorMesh.setMatrixAt(rig.index, _doorDummy.matrix);

    // Brushed-silver lever handle mounted on both faces near the latch end
    const handleDist = (rig.width - 0.04) * 0.86;
    _handleDummy.position.set(
      rig.hingeX + Math.cos(ry) * handleDist,
      rig.floorY + 1.02,
      rig.hingeZ - Math.sin(ry) * handleDist,
    );
    _handleDummy.rotation.set(0, ry, 0);
    _handleDummy.scale.set(0.14, 0.036, 0.13);
    _handleDummy.updateMatrix();
    this.handleMesh.setMatrixAt(rig.index, _handleDummy.matrix);

    // Brushed-steel bottom kickplate protecting both faces of the swinging wooden door leaf
    if (this.kickMesh) {
      _doorDummy.position.set(rig.hingeX, rig.floorY + 0.01, rig.hingeZ);
      _doorDummy.rotation.set(0, ry, 0);
      _doorDummy.scale.set(rig.width - 0.08, 0.16, 0.074);
      _doorDummy.updateMatrix();
      this.kickMesh.setMatrixAt(rig.index, _doorDummy.matrix);
    }
  }

  /** Builds the shared InstancedMeshes for all doors/handles/kickplates and 1 merged mesh for all room plaques. */
  public finalize(parent: THREE.Object3D, mats: MaterialLibrary): void {
    if (this.doors.length > 0) {
      this.doorGeo = new THREE.BoxGeometry(1, 1, 1);
      // Shift hinge edge to local x=0, bottom to local y=0
      this.doorGeo.translate(0.5, 0.5, 0);
      this.doorMesh = new THREE.InstancedMesh(this.doorGeo, mats.woodDoor, this.doors.length);
      this.doorMesh.castShadow = false;
      this.doorMesh.receiveShadow = true;
      this.doorMesh.frustumCulled = false;

      this.handleGeo = new THREE.BoxGeometry(1, 1, 1);
      this.handleMesh = new THREE.InstancedMesh(this.handleGeo, mats.steelSilver, this.doors.length);
      this.handleMesh.castShadow = false;
      this.handleMesh.receiveShadow = false;
      this.handleMesh.frustumCulled = false;

      this.kickMesh = new THREE.InstancedMesh(this.doorGeo, mats.steelSilver, this.doors.length);
      this.kickMesh.castShadow = false;
      this.kickMesh.receiveShadow = false;
      this.kickMesh.frustumCulled = false;

      for (let i = 0; i < this.doors.length; i++) {
        this.writeDoorMatrix(this.doors[i]);
      }
      this.doorMesh.instanceMatrix.needsUpdate = true;
      this.handleMesh.instanceMatrix.needsUpdate = true;
      this.kickMesh.instanceMatrix.needsUpdate = true;
      parent.add(this.doorMesh, this.handleMesh, this.kickMesh);
    }

    if (this.plaques.length > 0) {
      const cols = 6;
      const rows = Math.max(1, Math.ceil(this.plaques.length / cols));
      const cellW = 170;
      const cellH = 96;
      const texW = cols * cellW;
      const texH = rows * cellH;

      if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = texW;
        canvas.height = texH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = this.plaqueBgHex;
          ctx.fillRect(0, 0, texW, texH);
          for (let i = 0; i < this.plaques.length; i++) {
            const p = this.plaques[i];
            const c = i % cols;
            const r = Math.floor(i / cols);
            const x0 = c * cellW;
            const y0 = r * cellH;
            ctx.fillStyle = this.plaqueBgHex;
            ctx.fillRect(x0 + 2, y0 + 2, cellW - 4, cellH - 4);
            ctx.strokeStyle = this.plaqueAccentHex;
            ctx.lineWidth = 4;
            ctx.strokeRect(x0 + 6, y0 + 6, cellW - 12, cellH - 12);

            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const fontSize = p.code.length >= 5 ? 36 : 42;
            ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", Arial, sans-serif`;
            ctx.fillText(p.code, x0 + cellW * 0.5, y0 + cellH * 0.44);

            ctx.fillStyle = this.plaqueAccentHex;
            ctx.font = '700 17px "Plus Jakarta Sans", Arial, sans-serif';
            ctx.fillText(p.tag, x0 + cellW * 0.5, y0 + cellH * 0.77);
          }
        }
        this.plaqueTex = new THREE.CanvasTexture(canvas);
        this.plaqueTex.colorSpace = THREE.SRGBColorSpace;
        this.plaqueTex.anisotropy = 4;
        this.plaqueMat = new THREE.MeshStandardMaterial({
          map: this.plaqueTex,
          roughness: 0.48,
          metalness: 0.06,
        });
      } else {
        this.plaqueMat = new THREE.MeshStandardMaterial({
          color: this.plaqueBgHex,
          roughness: 0.48,
          metalness: 0.06,
        });
      }

      const n = this.plaques.length;
      const positions = new Float32Array(n * 4 * 3);
      const normals = new Float32Array(n * 4 * 3);
      const uvs = new Float32Array(n * 4 * 2);
      const indices = new Uint16Array(n * 6);

      for (let i = 0; i < n; i++) {
        const p = this.plaques[i];
        const pw = p.width ?? 0.54;
        const ph = p.height ?? 0.28;
        const hw = pw * 0.5;
        const hh = ph * 0.5;
        const c = i % cols;
        const r = Math.floor(i / cols);
        const u0 = (c * cellW + 3) / texW;
        const u1 = ((c + 1) * cellW - 3) / texW;
        // CanvasTexture flipY=true maps top row (r=0) to v near 1.0
        const vTop = 1 - (r * cellH + 3) / texH;
        const vBot = 1 - ((r + 1) * cellH - 3) / texH;

        const outPos = p.facePos + p.normalSign * 0.025;
        // Outward normal (nx, 0, nz) and right-hand vector (rx, 0, rz) = up × normal = (nz, 0, -nx)
        const nx = p.axis === 'x' ? p.normalSign : 0;
        const nz = p.axis === 'z' ? p.normalSign : 0;
        const rx = nz;
        const rz = -nx;
        const cx = p.axis === 'x' ? outPos : p.center;
        const cz = p.axis === 'z' ? outPos : p.center;
        const cy = p.y;

        // 4 corners: BL, BR, TR, TL (CCW when looking opposite normal)
        const vBase = i * 4;
        const pBase = vBase * 3;
        const uvBase = vBase * 2;
        const corners: [number, number, number, number, number][] = [
          [cx - rx * hw, cy - hh, cz - rz * hw, u0, vBot],
          [cx + rx * hw, cy - hh, cz + rz * hw, u1, vBot],
          [cx + rx * hw, cy + hh, cz + rz * hw, u1, vTop],
          [cx - rx * hw, cy + hh, cz - rz * hw, u0, vTop],
        ];
        for (let k = 0; k < 4; k++) {
          positions[pBase + k * 3] = corners[k][0];
          positions[pBase + k * 3 + 1] = corners[k][1];
          positions[pBase + k * 3 + 2] = corners[k][2];
          normals[pBase + k * 3] = nx;
          normals[pBase + k * 3 + 1] = 0;
          normals[pBase + k * 3 + 2] = nz;
          uvs[uvBase + k * 2] = corners[k][3];
          uvs[uvBase + k * 2 + 1] = corners[k][4];
        }
        const iBase = i * 6;
        indices[iBase] = vBase;
        indices[iBase + 1] = vBase + 1;
        indices[iBase + 2] = vBase + 2;
        indices[iBase + 3] = vBase;
        indices[iBase + 4] = vBase + 2;
        indices[iBase + 5] = vBase + 3;
      }

      this.plaqueGeo = new THREE.BufferGeometry();
      this.plaqueGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      this.plaqueGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      this.plaqueGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      this.plaqueGeo.setIndex(new THREE.BufferAttribute(indices, 1));
      const plaqueMesh = new THREE.Mesh(this.plaqueGeo, this.plaqueMat);
      plaqueMesh.castShadow = false;
      plaqueMesh.receiveShadow = false;
      parent.add(plaqueMesh);
    }
  }

  /**
   * Advances proximity auto-opening doors and returns which room the player is inside.
   * Zero allocations in the steady-state frame loop.
   */
  public update(dt: number, px: number, py: number, pz: number, inWalkMode: boolean): ClassroomUpdateResult {
    const safeDt = Math.min(Math.max(dt, 0), 0.1);
    let animating = false;
    let matrixDirty = false;

    for (let i = 0; i < this.doors.length; i++) {
      const rig = this.doors[i];
      let target = 0;
      if (inWalkMode && Math.abs(py - rig.floorY) < 1.85) {
        const dx = px - rig.triggerX;
        const dz = pz - rig.triggerZ;
        if (dx * dx + dz * dz <= DOOR_TRIGGER_DIST_SQ) {
          target = 1;
        }
      }
      if (Math.abs(target - rig.open) > 0.0005) {
        if (target > rig.open) {
          rig.open = Math.min(1, rig.open + safeDt * DOOR_OPEN_SPEED);
        } else {
          rig.open = Math.max(0, rig.open - safeDt * DOOR_CLOSE_SPEED);
        }
        if (rig.open >= 0.42) {
          rig.collider.minY = -999;
          rig.collider.maxY = -998;
        } else {
          rig.collider.minY = rig.floorY - 0.1;
          rig.collider.maxY = rig.floorY + rig.doorH + 0.15;
        }
        this.writeDoorMatrix(rig);
        matrixDirty = true;
        animating = true;
      }
    }

    if (matrixDirty && this.doorMesh && this.handleMesh) {
      this.doorMesh.instanceMatrix.needsUpdate = true;
      this.handleMesh.instanceMatrix.needsUpdate = true;
      if (this.kickMesh) this.kickMesh.instanceMatrix.needsUpdate = true;
    }

    let activeRoom: ActiveRoom | null = null;
    if (inWalkMode) {
      for (let i = 0; i < this.rooms.length; i++) {
        const r = this.rooms[i];
        if (
          Math.abs(py - r.floorY) < 1.4 &&
          px >= r.minX + 0.05 &&
          px <= r.maxX - 0.05 &&
          pz >= r.minZ + 0.05 &&
          pz <= r.maxZ - 0.05
        ) {
          activeRoom = this.cachedActiveRooms.get(r.id) ?? null;
          break;
        }
      }
    }

    return { animating, activeRoom };
  }

  public dispose(): void {
    this.doorGeo?.dispose();
    this.handleGeo?.dispose();
    this.plaqueGeo?.dispose();
    this.plaqueTex?.dispose();
    this.plaqueMat?.dispose();
    this.doorMesh = null;
    this.handleMesh = null;
    this.kickMesh = null;
    this.doorGeo = null;
    this.handleGeo = null;
    this.plaqueGeo = null;
    this.plaqueTex = null;
    this.plaqueMat = null;
  }
}
