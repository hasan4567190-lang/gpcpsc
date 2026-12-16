import * as THREE from 'three';
import { FOOTBALL_FIELD } from './constants';
import { createHumanAssets, type HumanAssets } from './humanAssets';
import type { BoxCollider } from './helpers';
import type { MaterialLibrary } from './materials';
import type {
  FootballEventKind,
  FootballMatchEvent,
  FootballMatchHalf,
  FootballScoreState,
} from '../types/campus';

type TeamId = 0 | 1; // 0 = Red (West -> attacks +X), 1 = Blue (East -> attacks -X)
type FieldRole = 'gk' | 'def' | 'mid' | 'fwd';
type MatchState =
  | 'dribble'
  | 'pass'
  | 'shot'
  | 'loose'
  | 'gk_hold'
  | 'throw_in'
  | 'corner_kick'
  | 'goal_kick'
  | 'goal'
  | 'kickoff'
  | 'halftime'
  | 'fulltime';

export interface FootballActorRig {
  root: THREE.Group;
  body: THREE.Group;
  chest: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  shadow: THREE.Mesh;
}

interface FootballPlayer {
  index: number;
  team: TeamId;
  role: FieldRole;
  shirtNumber: number;
  rig: FootballActorRig;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  runPhase: number;
  seed: number;
  maxSpeed: number;
  kickTimer: number;
  kickFoot: 1 | -1;
  headerTimer: number;
  throwTimer: number;
  diveTimer: number;
  diveDir: number;
  diveSignZ: number;
  pickupCooldown: number;
}

interface CornerFlagRig {
  geo: THREE.PlaneGeometry;
  baseX: Float32Array;
  baseY: Float32Array;
  width: number;
  phase: number;
}

interface NetRippleRig {
  geo: THREE.PlaneGeometry;
  baseX: Float32Array;
  baseY: Float32Array;
  width: number;
  height: number;
  outDir: 1 | -1;
  impactU: number;
  impactV: number;
  energy: number;
}

interface SpectatorRig {
  rig: FootballActorRig;
  baseYaw: number;
  seed: number;
  seated: boolean;
  team?: TeamId;
  baseBodyY: number;
}

interface DustPuff {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
  startScale: number;
  endScale: number;
}

export interface FootballMatchResult {
  root: THREE.Group;
  update: (
    elapsed: number,
    dt: number,
    userX?: number,
    userZ?: number,
    userOnField?: boolean,
  ) => void;
  getScoreState: () => FootballScoreState;
  getScoreKey: () => string;
  setEveningGlow: (intensity: number) => void;
  resetMatch: () => void;
  attachLiveTvTexture: (tex: THREE.Texture | null) => void;
  setLiveTvVisibleForCapture: (visible: boolean) => void;
  getBallPosition: (out: THREE.Vector3) => THREE.Vector3;
  getDebugSnapshot: () => {
    playerCount: number;
    spectatorCount: number;
    state: MatchState;
    ball: [number, number, number];
    goals: [number, number];
    maxActorY: number;
    hasNaN: boolean;
    outOfBounds: number;
    poleHits: number;
  };
  dispose: () => void;
}

const BALL_R = 0.21;
const GRAVITY = 15.2;
const KICK_DUR = 0.44;
const HEADER_DUR = 0.56;
const THROW_DUR = 0.36;
const DIVE_DUR = 0.76;
const HALF_DURATION = 600; // 10:00 per half (20:00 full inter-house match)
const GOAL_CELEBRATION_DUR = 2.9;
const HALFTIME_DUR = 4.5;
const FULLTIME_DUR = 7.5;
const EVENT_DISPLAY_DUR = 3.6;

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _spinAxis = new THREE.Vector3();
const _spinQuat = new THREE.Quaternion();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shortestAngleDiff(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

/**
 * Generates a high-detail 32-panel classic stitched soccer ball albedo + seam bump map
 * by projecting each equirectangular texel onto the 12 vertices of a regular icosahedron.
 */
function createSoccerBallTextures(
  anisotropy: number,
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } | null {
  if (typeof document === 'undefined') return null;
  const w = 384;
  const h = 192;
  const c = document.createElement('canvas');
  const bc = document.createElement('canvas');
  c.width = bc.width = w;
  c.height = bc.height = h;
  const ctx = c.getContext('2d');
  const bctx = bc.getContext('2d');
  if (!ctx || !bctx || typeof ctx.createImageData !== 'function') return null;

  const img = ctx.createImageData(w, h);
  const bimg = bctx.createImageData(w, h);
  const data = img.data;
  const bdata = bimg.data;

  const phi = (1 + Math.sqrt(5)) * 0.5;
  const inv = 1 / Math.hypot(1, phi);
  const a = inv;
  const b = phi * inv;
  const verts: [number, number, number][] = [
    [0, a, b],
    [0, -a, b],
    [0, a, -b],
    [0, -a, -b],
    [a, b, 0],
    [-a, b, 0],
    [a, -b, 0],
    [-a, -b, 0],
    [b, 0, a],
    [-b, 0, a],
    [b, 0, -a],
    [-b, 0, -a],
  ];

  for (let y = 0; y < h; y++) {
    const theta = ((y + 0.5) / h) * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    for (let x = 0; x < w; x++) {
      const lon = ((x + 0.5) / w) * Math.PI * 2;
      const px = sinT * Math.cos(lon);
      const py = cosT;
      const pz = sinT * Math.sin(lon);

      let d0 = -2;
      let d1 = -2;
      for (let i = 0; i < 12; i++) {
        const vt = verts[i];
        const d = px * vt[0] + py * vt[1] + pz * vt[2];
        if (d > d0) {
          d1 = d0;
          d0 = d;
        } else if (d > d1) {
          d1 = d;
        }
      }

      const gap = d0 - d1;
      // Subtle pebbled leather micro-grain
      const grain = (((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) + 1) % 1;
      const gOff = (grain - 0.5) * 9;

      let r = 244 + gOff;
      let g = 243 + gOff;
      let bl = 238 + gOff;
      let bv = 212 + (grain - 0.5) * 28;

      if (gap > 0.194) {
        // Dark matte charcoal pentagon with faint interior sheen
        r = 24 + gOff * 0.6;
        g = 26 + gOff * 0.6;
        bl = 31 + gOff * 0.6;
        bv = 198 + (grain - 0.5) * 24;
      } else if (gap > 0.176 || gap < 0.015) {
        // Recessed stitched panel seam
        r = 96;
        g = 94;
        bl = 92;
        bv = 42;
      } else if (gap > 0.165 || gap < 0.025) {
        // Softly pillowed bevel edge next to each seam
        r -= 14;
        g -= 14;
        bl -= 12;
        bv = 148;
      }

      const idx = (y * w + x) * 4;
      data[idx] = Math.max(0, Math.min(255, r));
      data[idx + 1] = Math.max(0, Math.min(255, g));
      data[idx + 2] = Math.max(0, Math.min(255, bl));
      data[idx + 3] = 255;
      const bClamp = Math.max(0, Math.min(255, bv));
      bdata[idx] = bClamp;
      bdata[idx + 1] = bClamp;
      bdata[idx + 2] = bClamp;
      bdata[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bctx.putImageData(bimg, 0, 0);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(Math.max(anisotropy, 1), 4);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bc);
  bump.colorSpace = THREE.NoColorSpace;
  bump.anisotropy = Math.min(Math.max(anisotropy, 1), 4);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.ClampToEdgeWrapping;
  bump.needsUpdate = true;

  return { map, bump };
}

function createGoalNetTexture(anisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  const step = size * 0.5;
  for (let i = 0; i <= size; i += step) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
  }
  ctx.stroke();

  ctx.fillStyle = 'rgba(218, 224, 232, 0.96)';
  for (let y = 0; y <= size; y += step) {
    for (let x = 0; x <= size; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(Math.max(anisotropy, 1), 4);
  tex.needsUpdate = true;
  return tex;
}

function createNumberAtlasTexture(anisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cols = 4;
  const rows = 3;
  const cw = 64;
  const ch = 64;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cw;
  canvas.height = rows * ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
  for (let n = 1; n <= 12; n++) {
    const idx = n - 1;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cx = col * cw + cw * 0.5;
    const cy = row * ch + ch * 0.53;
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = 'rgba(12, 16, 24, 0.65)';
    ctx.strokeText(String(n), cx, cy);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(n), cx, cy);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(Math.max(anisotropy, 1), 4);
  tex.needsUpdate = true;
  return tex;
}

function createWornTurfTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const g = ctx.createRadialGradient(size * 0.5, size * 0.5, 4, size * 0.5, size * 0.5, size * 0.5);
  g.addColorStop(0, 'rgba(138, 114, 72, 0.36)');
  g.addColorStop(0.55, 'rgba(128, 110, 68, 0.16)');
  g.addColorStop(1, 'rgba(128, 110, 68, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createDustPuffTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(232, 236, 220, 0.72)');
  g.addColorStop(0.45, 'rgba(208, 218, 192, 0.36)');
  g.addColorStop(1, 'rgba(200, 212, 184, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeTiledNetPlane(w: number, h: number, tileSize: number, segW = 1, segH = 1): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, h, segW, segH);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const su = w / tileSize;
  const sv = h / tileSize;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  uv.needsUpdate = true;
  return g;
}

function makeNumberQuad(num: number, size = 0.165): THREE.PlaneGeometry {
  const cols = 4;
  const rows = 3;
  const idx = THREE.MathUtils.clamp(num - 1, 0, 11);
  const col = idx % cols;
  const row = Math.floor(idx / cols);
  const u0 = col / cols;
  const u1 = (col + 1) / cols;
  const v1 = 1 - row / rows;
  const v0 = 1 - (row + 1) / rows;
  const g = new THREE.PlaneGeometry(size, size);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  uv.setXY(0, u0, v1);
  uv.setXY(1, u1, v1);
  uv.setXY(2, u0, v0);
  uv.setXY(3, u1, v0);
  uv.needsUpdate = true;
  return g;
}

/**
 * Builds a realistic, self-sustaining 6-a-side GCPSC inter-house student football match
 * using shared anatomical human characters, Magnus-curve ball spin physics, set-piece
 * restarts (throw-ins, corner kicks, goal kicks), leaping headers, GK fingertip parries,
 * dust puffs, referee arm signals, seated bench substitutes, cheering uniform-clad boy &
 * girl spectators, and a live physical 3D sideline LED scoreboard.
 */
export function buildFootballMatch(
  mats: MaterialLibrary,
  maxAnisotropy = 4,
  colliders?: BoxCollider[],
  sharedAssets?: HumanAssets,
): FootballMatchResult {
  const root = new THREE.Group();
  root.name = 'CampusFootballMatch';

  const ownsAssets = !sharedAssets;
  const h = sharedAssets ?? createHumanAssets(maxAnisotropy);

  const localMats: THREE.Material[] = [];
  const localGeos: THREE.BufferGeometry[] = [];
  const localTex: THREE.Texture[] = [];

  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeos.push(g);
    return g;
  };
  const trackTex = <T extends THREE.Texture | null>(t: T): T => {
    if (t) localTex.push(t);
    return t;
  };
  const stdMat = (
    color: number,
    roughness = 0.84,
    metalness = 0.02,
    extra?: THREE.MeshStandardMaterialParameters,
  ) => trackMat(new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }));

  // =========================================================================
  // 1. SHARED KIT MATERIALS & TEXTURES
  // =========================================================================
  const bumpOpt = h.clothBump ? { bumpMap: h.clothBump, bumpScale: 0.002 } : {};
  const redJersey = stdMat(h.kits.redJersey ? 0xffffff : 0xc92a2a, 0.82, 0.02, {
    map: h.kits.redJersey ?? undefined,
    ...bumpOpt,
  });
  const redSleeve = stdMat(0xc92a2a, 0.84, 0.02, bumpOpt);
  const redShorts = stdMat(0xf1f3f5, 0.84, 0.02, bumpOpt);
  const redSocks = stdMat(0xb02121, 0.88);
  const redGkJersey = stdMat(h.kits.redGkJersey ? 0xffffff : 0xe09e14, 0.82, 0.02, {
    map: h.kits.redGkJersey ?? undefined,
    ...bumpOpt,
  });
  const redGkSleeve = stdMat(0xe09e14, 0.84, 0.02);
  const redGkSocks = stdMat(0xc0840d, 0.88);
  const redSubJersey = stdMat(h.kits.redSubJersey ? 0xffffff : 0xe8590c, 0.84, 0.02, {
    map: h.kits.redSubJersey ?? undefined,
  });

  const blueJersey = stdMat(h.kits.blueJersey ? 0xffffff : 0x1c5ec4, 0.82, 0.02, {
    map: h.kits.blueJersey ?? undefined,
    ...bumpOpt,
  });
  const blueSleeve = stdMat(0x1c5ec4, 0.84, 0.02, bumpOpt);
  const blueShorts = stdMat(0x16294a, 0.86, 0.02, bumpOpt);
  const blueSocks = stdMat(0x184fa6, 0.88);
  const blueGkJersey = stdMat(h.kits.blueGkJersey ? 0xffffff : 0xd95218, 0.82, 0.02, {
    map: h.kits.blueGkJersey ?? undefined,
    ...bumpOpt,
  });
  const blueGkSleeve = stdMat(0xd95218, 0.84, 0.02);
  const blueGkSocks = stdMat(0xb54110, 0.88);
  const blueSubJersey = stdMat(h.kits.blueSubJersey ? 0xffffff : 0x66a80f, 0.84, 0.02, {
    map: h.kits.blueSubJersey ?? undefined,
  });

  const refJersey = stdMat(h.kits.refJersey ? 0xffffff : 0x22272e, 0.82, 0.02, {
    map: h.kits.refJersey ?? undefined,
  });
  const refSleeve = stdMat(0x1b1f25, 0.84, 0.02);

  const whiteTrim = stdMat(0xf4f6f8, 0.78);
  const goldTrim = stdMat(0xf3c64f, 0.68);
  const captainBandMat = stdMat(0xfacc15, 0.58, 0.05);
  const blackShorts = stdMat(0x1b1f25, 0.86);
  const cleatMat = stdMat(0x15181d, 0.34, 0.16);
  const cleatSoleMat = stdMat(0x23272f, 0.72, 0.08);
  const gloveMat = stdMat(0xeef2f6, 0.56);
  const flagCrimson = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd6362e, roughness: 0.72, side: THREE.DoubleSide }),
  );
  const flagGold = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf2b724, roughness: 0.72, side: THREE.DoubleSide }),
  );

  const numTex = trackTex(createNumberAtlasTexture(maxAnisotropy));
  const numMat = numTex
    ? trackMat(
        new THREE.MeshBasicMaterial({
          map: numTex,
          transparent: true,
          alphaTest: 0.25,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }),
      )
    : null;

  const ballPair = createSoccerBallTextures(maxAnisotropy);
  if (ballPair) {
    trackTex(ballPair.map);
    trackTex(ballPair.bump);
  }
  const ballMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: ballPair?.map ?? undefined,
      bumpMap: ballPair?.bump ?? undefined,
      bumpScale: 0.008,
      roughness: 0.42,
      metalness: 0.04,
    }),
  );

  const netTex = trackTex(createGoalNetTexture(maxAnisotropy));
  const netMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      map: netTex ?? undefined,
      transparent: true,
      opacity: netTex ? 0.84 : 0.22,
      roughness: 0.88,
      metalness: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const fMinX = FOOTBALL_FIELD.minX;
  const fMaxX = FOOTBALL_FIELD.maxX;
  const fMinZ = FOOTBALL_FIELD.minZ;
  const fMaxZ = FOOTBALL_FIELD.maxZ;
  const fCX = FOOTBALL_FIELD.cx;
  const fCZ = FOOTBALL_FIELD.cz;
  const goalHalfW = FOOTBALL_FIELD.goalW * 0.5;
  const goalH = FOOTBALL_FIELD.goalH;
  const goalD = FOOTBALL_FIELD.goalD;

  // Worn goalmouth & center-spot turf decals
  const wornTex = trackTex(createWornTurfTexture());
  if (wornTex) {
    const wornMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: wornTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    const wornGeo = trackGeo(new THREE.PlaneGeometry(5.8, 7.6));
    wornGeo.rotateX(-Math.PI * 0.5);
    for (const wx of [fMinX + 1.2, fMaxX - 1.2]) {
      const patch = new THREE.Mesh(wornGeo, wornMat);
      patch.position.set(wx, 0.015, fCZ);
      root.add(patch);
    }
    const centerWear = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(3.2, 3.2)).rotateX(-Math.PI * 0.5),
      wornMat,
    );
    centerWear.position.set(fCX, 0.015, fCZ);
    root.add(centerWear);
  }

  // =========================================================================
  // 2. WOVEN GOAL NETS (with ripple) & 4 CORNER FLAGS & RESTING BACKPACKS
  // =========================================================================
  const netRigs: NetRippleRig[] = [];
  const tileM = 0.28;
  const addGoalNet = (gx: number, outDir: 1 | -1) => {
    const gw = FOOTBALL_FIELD.goalW;
    const backGeo = trackGeo(makeTiledNetPlane(gw, goalH, tileM, 10, 5));
    const pos = backGeo.attributes.position as THREE.BufferAttribute;
    const baseX = new Float32Array(pos.count);
    const baseY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      baseX[i] = pos.getX(i);
      baseY[i] = pos.getY(i);
    }
    const backMesh = new THREE.Mesh(backGeo, netMat);
    backMesh.rotation.y = Math.PI * 0.5;
    backMesh.position.set(gx + outDir * goalD, goalH * 0.5, fCZ);
    backMesh.renderOrder = 2;
    root.add(backMesh);
    netRigs.push({
      geo: backGeo,
      baseX,
      baseY,
      width: gw,
      height: goalH,
      outDir,
      impactU: 0,
      impactV: 0,
      energy: 0,
    });

    const topGeo = trackGeo(makeTiledNetPlane(goalD, gw, tileM));
    const topMesh = new THREE.Mesh(topGeo, netMat);
    topMesh.rotation.x = -Math.PI * 0.5;
    topMesh.position.set(gx + outDir * goalD * 0.5, goalH, fCZ);
    topMesh.renderOrder = 2;
    root.add(topMesh);

    const sideGeo = trackGeo(makeTiledNetPlane(goalD, goalH, tileM));
    for (const s of [-1, 1] as const) {
      const sideMesh = new THREE.Mesh(sideGeo, netMat);
      sideMesh.position.set(gx + outDir * goalD * 0.5, goalH * 0.5, fCZ + s * gw * 0.5);
      sideMesh.renderOrder = 2;
      root.add(sideMesh);
    }
  };
  addGoalNet(fMinX, -1);
  addGoalNet(fMaxX, 1);

  const cornerFlags: CornerFlagRig[] = [];
  const cfPoleGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.022, 1.38, 8));
  const cfKnobGeo = trackGeo(new THREE.SphereGeometry(0.032, 8, 6));
  const corners: [number, number, number][] = [
    [fMinX, fMinZ, 0.0],
    [fMaxX, fMinZ, 1.4],
    [fMinX, fMaxZ, 2.7],
    [fMaxX, fMaxZ, 4.1],
  ];
  for (let i = 0; i < corners.length; i++) {
    const [cx, cz, phase] = corners[i];
    const pole = new THREE.Mesh(cfPoleGeo, mats.whiteAluminum);
    pole.position.set(cx, 0.69, cz);
    pole.castShadow = true;
    root.add(pole);
    const knob = new THREE.Mesh(cfKnobGeo, mats.steelSilver);
    knob.position.set(cx, 1.4, cz);
    root.add(knob);

    const fw = 0.42;
    const fh = 0.26;
    const fGeo = trackGeo(new THREE.PlaneGeometry(fw, fh, 5, 1));
    fGeo.translate(fw * 0.5, 0, 0);
    const fPos = fGeo.attributes.position as THREE.BufferAttribute;
    const bx = new Float32Array(fPos.count);
    const by = new Float32Array(fPos.count);
    for (let k = 0; k < fPos.count; k++) {
      const px = fPos.getX(k);
      const u = px / fw;
      const py = fPos.getY(k) * (1 - u * 0.58);
      fPos.setY(k, py);
      bx[k] = px;
      by[k] = py;
    }
    fGeo.computeVertexNormals();
    const fMesh = new THREE.Mesh(fGeo, i % 2 === 0 ? flagCrimson : flagGold);
    fMesh.position.set(cx, 1.24, cz);
    fMesh.rotation.y = -0.35;
    root.add(fMesh);
    cornerFlags.push({ geo: fGeo, baseX: bx, baseY: by, width: fw, phase });
  }

  // Sculpted resting school backpacks tucked neatly beside Bench 2 (east of the twin boards)
  const restingPacks: [number, number, number, number][] = [
    [-5.6, fMinZ - 1.52, 0.42, 0],
    [-5.22, fMinZ - 1.34, -0.48, 1],
    [-5.88, fMinZ - 1.22, 1.05, 2],
  ];
  for (const [px, pz, ry, ci] of restingPacks) {
    const g = new THREE.Group();
    g.position.set(px, 0.14, pz);
    g.rotation.set(-Math.PI * 0.42, ry, 0.08);
    const b = new THREE.Mesh(h.packBodyGeo, h.packMats[ci % h.packMats.length]);
    b.castShadow = true;
    b.receiveShadow = true;
    g.add(b);
    const pk = new THREE.Mesh(h.packPocketGeo, h.shoeDark);
    pk.position.set(0, -0.055, -0.075);
    g.add(pk);
    root.add(g);
  }

  // =========================================================================
  // 2b. TWIN 3D SIDELINE BOARDS: LED SCOREBOARD + GIANT LIVE MATCH TV
  // =========================================================================
  const sbX = -17.85; // spans -19.77..-15.93 (paired beside FootballLiveTV3D with 0.36m gap)
  const sbZ = fMinZ - 1.85; // 22.15 (1.55m south of z=20.6 walker, 1.85m north of z=24.0 touchline)
  const sbGroup = new THREE.Group();
  sbGroup.name = 'FootballScoreboard3D';
  sbGroup.position.set(sbX, 0, sbZ);

  const sbCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (sbCanvas) {
    sbCanvas.width = 512;
    sbCanvas.height = 224;
  }
  const sbCtx = sbCanvas ? sbCanvas.getContext('2d') : null;
  const sbTex = sbCanvas ? trackTex(new THREE.CanvasTexture(sbCanvas)) : null;
  if (sbTex) {
    sbTex.colorSpace = THREE.SRGBColorSpace;
    sbTex.anisotropy = Math.min(Math.max(maxAnisotropy, 1), 4);
    sbTex.minFilter = THREE.LinearFilter;
    sbTex.magFilter = THREE.LinearFilter;
  }

  const sbFrameMat = stdMat(0x18202a, 0.56, 0.42);
  const sbCrownMat = stdMat(0x184c35, 0.68, 0.12);
  const sbFootMat = stdMat(0xb8bec6, 0.9, 0.02);
  const sbScreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: sbTex ? 0xffffff : 0x0d131a,
      map: sbTex ?? undefined,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: sbTex ?? undefined,
      emissiveIntensity: 0.62,
      roughness: 0.34,
      metalness: 0.08,
    }),
  );

  // Twin concrete plinth footings & dark steel support stanchions
  const footGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.22, 0.42));
  const postGeo = trackGeo(new THREE.BoxGeometry(0.11, 1.2, 0.14));
  for (const sx of [-1.32, 1.32]) {
    const foot = new THREE.Mesh(footGeo, sbFootMat);
    foot.position.set(sx, 0.11, 0);
    foot.castShadow = true;
    foot.receiveShadow = true;
    sbGroup.add(foot);
    const post = new THREE.Mesh(postGeo, sbFrameMat);
    post.position.set(sx, 0.68, 0);
    post.castShadow = true;
    post.receiveShadow = true;
    sbGroup.add(post);
  }
  const brace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.075, 0.08)), sbFrameMat);
  brace.position.set(0, 0.62, 0);
  brace.castShadow = true;
  sbGroup.add(brace);

  // Main metallic LED cabinet housing, green institutional crown trim & rear cooling louvers
  const cabinet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.84, 1.72, 0.28)), sbFrameMat);
  cabinet.position.set(0, 2.04, 0);
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  sbGroup.add(cabinet);

  const crown = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.92, 0.12, 0.32)), sbCrownMat);
  crown.position.set(0, 2.94, 0);
  crown.castShadow = true;
  sbGroup.add(crown);

  const louverGeo = trackGeo(new THREE.BoxGeometry(3.3, 0.06, 0.025));
  for (let i = 0; i < 4; i++) {
    const lv = new THREE.Mesh(louverGeo, mats.darkRecess);
    lv.position.set(0, 1.64 + i * 0.24, -0.145);
    sbGroup.add(lv);
  }

  // Front recessed luminous LED display screen facing +Z (pitch & viewer)
  const screen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.56, 1.48)), sbScreenMat);
  screen.position.set(0, 2.04, 0.144);
  sbGroup.add(screen);
  root.add(sbGroup);

  // Register a slim collider for the scoreboard structure in Walk mode
  if (colliders) {
    colliders.push({
      minX: sbX - 1.92,
      maxX: sbX + 1.92,
      minZ: sbZ - 0.22,
      maxZ: sbZ + 0.22,
      minY: 0,
      maxY: 3.05,
    });
  }

  // Companion Giant 16:9 Live Match TV Board (shows real-time secondary broadcast camera)
  const tvX = -13.45; // spans -15.57..-11.33 (0.36m east of scoreboard, 0.83m west of Bench 1)
  const tvZ = sbZ;
  const tvGroup = new THREE.Group();
  tvGroup.name = 'FootballLiveTV3D';
  tvGroup.position.set(tvX, 0, tvZ);

  const tvPostGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.96, 0.14));
  for (const sx of [-1.48, 1.48]) {
    const foot = new THREE.Mesh(footGeo, sbFootMat);
    foot.position.set(sx, 0.11, 0);
    foot.castShadow = true;
    foot.receiveShadow = true;
    tvGroup.add(foot);
    const post = new THREE.Mesh(tvPostGeo, sbFrameMat);
    post.position.set(sx, 0.56, 0);
    post.castShadow = true;
    post.receiveShadow = true;
    tvGroup.add(post);
  }
  const tvBrace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.92, 0.075, 0.08)), sbFrameMat);
  tvBrace.position.set(0, 0.52, 0);
  tvBrace.castShadow = true;
  tvGroup.add(tvBrace);

  const tvCabinet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.24, 2.48, 0.3)), sbFrameMat);
  tvCabinet.position.set(0, 2.04, 0);
  tvCabinet.castShadow = true;
  tvCabinet.receiveShadow = true;
  tvGroup.add(tvCabinet);

  const tvCrown = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.32, 0.12, 0.34)), sbCrownMat);
  tvCrown.position.set(0, 3.34, 0);
  tvCrown.castShadow = true;
  tvGroup.add(tvCrown);

  const tvSoundbar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.84, 0.08, 0.06)),
    stdMat(0x101720, 0.62, 0.35),
  );
  tvSoundbar.position.set(0, 0.84, 0.17);
  tvGroup.add(tvSoundbar);

  const tvLouverGeo = trackGeo(new THREE.BoxGeometry(3.68, 0.06, 0.025));
  for (let i = 0; i < 5; i++) {
    const lv = new THREE.Mesh(tvLouverGeo, mats.darkRecess);
    lv.position.set(0, 1.44 + i * 0.28, -0.155);
    tvGroup.add(lv);
  }

  // Dark backing panel stays visible when live TV feed hides itself during render-target capture
  const tvBackPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(3.88, 2.2)),
    stdMat(0x0b1118, 0.72, 0.08),
  );
  tvBackPlane.position.set(0, 2.06, 0.152);
  tvGroup.add(tvBackPlane);

  const tvScreenMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x0d151d,
      toneMapped: true,
    }),
  );
  let tvHasTexture = false;
  let tvEveningIntensity = 0;
  const tvScreenGeo = trackGeo(new THREE.PlaneGeometry(3.84, 2.16));
  const tvScreenMesh = new THREE.Mesh(tvScreenGeo, tvScreenMat);
  tvScreenMesh.position.set(0, 2.06, 0.157);
  tvGroup.add(tvScreenMesh);

  // Crisp broadcast HUD overlay (GPCPSC TV bug, scorebug, event banner, faint scanlines)
  const tvOvCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (tvOvCanvas) {
    tvOvCanvas.width = 512;
    tvOvCanvas.height = 288;
  }
  const tvOvCtx = tvOvCanvas ? tvOvCanvas.getContext('2d') : null;
  const tvOvTex = tvOvCanvas ? trackTex(new THREE.CanvasTexture(tvOvCanvas)) : null;
  if (tvOvTex) {
    tvOvTex.colorSpace = THREE.SRGBColorSpace;
    tvOvTex.anisotropy = Math.min(Math.max(maxAnisotropy, 1), 4);
    tvOvTex.minFilter = THREE.LinearFilter;
    tvOvTex.magFilter = THREE.LinearFilter;
  }
  const tvOvMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: tvOvTex ?? undefined,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  const tvOverlayMesh = new THREE.Mesh(tvScreenGeo, tvOvMat);
  tvOverlayMesh.position.set(0, 2.06, 0.165);
  tvOverlayMesh.renderOrder = 2;
  tvGroup.add(tvOverlayMesh);
  root.add(tvGroup);

  if (colliders) {
    colliders.push({
      minX: tvX - 2.12,
      maxX: tvX + 2.12,
      minZ: tvZ - 0.22,
      maxZ: tvZ + 0.22,
      minY: 0,
      maxY: 3.42,
    });
  }

  const drawTvOverlay = (
    redScore: number,
    blueScore: number,
    clockSec: number,
    half: FootballMatchHalf,
    ticker: string,
    tickerTone: 'default' | 'goal_red' | 'goal_blue' | 'gold',
  ) => {
    if (!tvOvCtx || !tvOvTex || !tvOvCanvas) return;
    const W = tvOvCanvas.width;
    const H = tvOvCanvas.height;
    tvOvCtx.clearRect(0, 0, W, H);

    // Ultra-subtle LED scanline texture
    tvOvCtx.fillStyle = 'rgba(0, 0, 0, 0.06)';
    for (let y = 0; y < H; y += 4) tvOvCtx.fillRect(0, y, W, 1);

    // Crisp outer hairline bezel inside the 16:9 frame
    tvOvCtx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
    tvOvCtx.lineWidth = 2;
    tvOvCtx.strokeRect(1, 1, W - 2, H - 2);

    tvOvCtx.textBaseline = 'middle';

    // Top-left broadcast bug: GPCPSC TV + steady LIVE badge
    tvOvCtx.fillStyle = 'rgba(24, 76, 53, 0.92)';
    tvOvCtx.fillRect(14, 14, 108, 24);
    tvOvCtx.fillStyle = '#e5c158';
    tvOvCtx.font = 'bold 13px system-ui, -apple-system, sans-serif';
    tvOvCtx.textAlign = 'center';
    tvOvCtx.fillText('GPCPSC TV', 68, 26);

    tvOvCtx.fillStyle = 'rgba(185, 28, 28, 0.94)';
    tvOvCtx.fillRect(122, 14, 48, 24);
    tvOvCtx.fillStyle = '#ffffff';
    tvOvCtx.font = 'bold 12px system-ui, -apple-system, sans-serif';
    tvOvCtx.fillText('LIVE', 146, 26);

    // Top-right subtle camera marker
    tvOvCtx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    tvOvCtx.fillRect(W - 66, 14, 52, 22);
    tvOvCtx.fillStyle = '#cbd5e1';
    tvOvCtx.font = 'bold 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    tvOvCtx.fillText('CAM 1', W - 40, 25);

    // Bottom-left compact synced scorebug
    const by = H - 38;
    tvOvCtx.fillStyle = 'rgba(12, 18, 25, 0.88)';
    tvOvCtx.fillRect(14, by, 188, 24);

    tvOvCtx.fillStyle = '#c92a2a';
    tvOvCtx.fillRect(14, by, 38, 24);
    tvOvCtx.fillStyle = '#ffffff';
    tvOvCtx.font = 'bold 12px system-ui, -apple-system, sans-serif';
    tvOvCtx.fillText('RED', 33, by + 12);

    tvOvCtx.fillStyle = '#f8fafc';
    tvOvCtx.font = 'bold 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    tvOvCtx.fillText(`${redScore} - ${blueScore}`, 74, by + 12);

    tvOvCtx.fillStyle = '#1c5ec4';
    tvOvCtx.fillRect(96, by, 38, 24);
    tvOvCtx.fillStyle = '#ffffff';
    tvOvCtx.font = 'bold 11px system-ui, -apple-system, sans-serif';
    tvOvCtx.fillText('BLUE', 115, by + 12);

    tvOvCtx.fillStyle = '#fbbf24';
    tvOvCtx.font = 'bold 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    tvOvCtx.fillText(`${half} ${formatClock(clockSec)}`, 168, by + 12);

    // Bottom-right contextual event/set-piece banner when active
    if (tickerTone !== 'default' || ticker.includes('THROW-IN') || ticker.includes('GOAL KICK') || ticker.includes('CORNER KICK')) {
      const bw = 248;
      const bx = W - bw - 14;
      tvOvCtx.fillStyle =
        tickerTone === 'goal_red'
          ? 'rgba(185, 28, 28, 0.94)'
          : tickerTone === 'goal_blue'
            ? 'rgba(29, 78, 216, 0.94)'
            : tickerTone === 'gold'
              ? 'rgba(146, 64, 14, 0.94)'
              : 'rgba(15, 23, 42, 0.86)';
      tvOvCtx.fillRect(bx, by, bw, 24);
      tvOvCtx.fillStyle = '#ffffff';
      tvOvCtx.font = 'bold 12px system-ui, -apple-system, sans-serif';
      tvOvCtx.fillText(ticker, bx + bw * 0.5, by + 12);
    }

    tvOvTex.needsUpdate = true;
  };

  const drawScoreboardCanvas = (
    redScore: number,
    blueScore: number,
    clockSec: number,
    half: FootballMatchHalf,
    ticker: string,
    tickerTone: 'default' | 'goal_red' | 'goal_blue' | 'gold',
  ) => {
    if (!sbCtx || !sbTex || !sbCanvas) return;
    const W = sbCanvas.width;
    const H = sbCanvas.height;

    // Deep anthracite matte LED panel background
    sbCtx.fillStyle = '#0c1219';
    sbCtx.fillRect(0, 0, W, H);

    // Subtle LED scanline grid
    sbCtx.fillStyle = 'rgba(255, 255, 255, 0.025)';
    for (let y = 0; y < H; y += 4) sbCtx.fillRect(0, y, W, 1);

    // Crisp outer recessed hairline frame
    sbCtx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    sbCtx.lineWidth = 2;
    sbCtx.strokeRect(4, 4, W - 8, H - 8);

    // Top cantonment-green header band
    sbCtx.fillStyle = '#184c35';
    sbCtx.fillRect(6, 6, W - 12, 30);
    sbCtx.fillStyle = '#e5c158';
    sbCtx.font = 'bold 14px system-ui, -apple-system, sans-serif';
    sbCtx.textAlign = 'center';
    sbCtx.textBaseline = 'middle';
    sbCtx.fillText('GPCPSC  ·  INTER-HOUSE FOOTBALL', W * 0.5, 21);

    // Left panel: RED house
    sbCtx.fillStyle = '#c92a2a';
    sbCtx.fillRect(18, 50, 148, 28);
    sbCtx.fillStyle = '#ffffff';
    sbCtx.font = 'bold 17px system-ui, -apple-system, sans-serif';
    sbCtx.fillText('RED HOUSE', 92, 65);
    sbCtx.fillStyle = '#111923';
    sbCtx.fillRect(18, 82, 148, 92);
    sbCtx.strokeStyle = 'rgba(201, 42, 42, 0.55)';
    sbCtx.lineWidth = 2;
    sbCtx.strokeRect(18, 82, 148, 92);
    sbCtx.fillStyle = '#f8fafc';
    sbCtx.font = 'bold 68px ui-monospace, SFMono-Regular, Menlo, monospace';
    sbCtx.fillText(String(redScore), 92, 132);

    // Right panel: BLUE house
    sbCtx.fillStyle = '#1c5ec4';
    sbCtx.fillRect(W - 166, 50, 148, 28);
    sbCtx.fillStyle = '#ffffff';
    sbCtx.font = 'bold 17px system-ui, -apple-system, sans-serif';
    sbCtx.fillText('BLUE HOUSE', W - 92, 65);
    sbCtx.fillStyle = '#111923';
    sbCtx.fillRect(W - 166, 82, 148, 92);
    sbCtx.strokeStyle = 'rgba(28, 94, 196, 0.6)';
    sbCtx.lineWidth = 2;
    sbCtx.strokeRect(W - 166, 82, 148, 92);
    sbCtx.fillStyle = '#f8fafc';
    sbCtx.font = 'bold 68px ui-monospace, SFMono-Regular, Menlo, monospace';
    sbCtx.fillText(String(blueScore), W - 92, 132);

    // Center clock & half column
    const halfLabel =
      half === '1H' ? '1ST HALF' : half === '2H' ? '2ND HALF' : half === 'HT' ? 'HALF TIME' : 'FULL TIME';
    sbCtx.fillStyle = '#94a3b8';
    sbCtx.font = 'bold 14px system-ui, -apple-system, sans-serif';
    sbCtx.fillText(halfLabel, W * 0.5, 72);

    sbCtx.fillStyle = '#111923';
    sbCtx.fillRect(178, 92, 156, 62);
    sbCtx.strokeStyle = 'rgba(245, 196, 81, 0.45)';
    sbCtx.lineWidth = 1.5;
    sbCtx.strokeRect(178, 92, 156, 62);
    sbCtx.fillStyle = '#fbbf24';
    sbCtx.font = 'bold 38px ui-monospace, SFMono-Regular, Menlo, monospace';
    sbCtx.fillText(formatClock(clockSec), W * 0.5, 125);

    // Bottom live event ticker strip
    const tickerBg =
      tickerTone === 'goal_red'
        ? '#b91c1c'
        : tickerTone === 'goal_blue'
          ? '#1d4ed8'
          : tickerTone === 'gold'
            ? '#92400e'
            : '#121b26';
    sbCtx.fillStyle = tickerBg;
    sbCtx.fillRect(18, 184, W - 36, 28);
    sbCtx.fillStyle = tickerTone === 'default' ? '#cbd5e1' : '#ffffff';
    sbCtx.font = 'bold 15px system-ui, -apple-system, sans-serif';
    sbCtx.fillText(ticker, W * 0.5, 199);

    sbTex.needsUpdate = true;
  };

  // =========================================================================
  // 3. REALISTIC ARTICULATED ACTOR BUILDER (using shared HumanAssets!)
  // =========================================================================
  const numberGeos = new Map<number, THREE.PlaneGeometry>();
  const getNumberGeo = (n: number) => {
    let g = numberGeos.get(n);
    if (!g) {
      g = trackGeo(makeNumberQuad(n, 0.165));
      numberGeos.set(n, g);
    }
    return g;
  };
  const smallNumGeos = new Map<number, THREE.PlaneGeometry>();
  const getSmallNumGeo = (n: number) => {
    let g = smallNumGeos.get(n);
    if (!g) {
      g = trackGeo(makeNumberQuad(n, 0.068));
      smallNumGeos.set(n, g);
    }
    return g;
  };

  const addPart = (
    parent: THREE.Object3D,
    g: THREE.BufferGeometry,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    cast = true,
  ) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const createActorRig = (opts: {
    jersey: THREE.Material;
    sleeve: THREE.Material;
    trim: THREE.Material;
    shorts: THREE.Material;
    socks: THREE.Material;
    variant: number;
    scale: number;
    shirtNumber?: number;
    gloves?: boolean;
    captain?: boolean;
    isRef?: boolean;
    spectatorMode?: 'boy' | 'girl';
    seated?: boolean;
    cleatStripe?: THREE.Material;
  }): FootballActorRig => {
    const {
      jersey,
      sleeve,
      trim,
      shorts,
      socks,
      variant,
      scale,
      shirtNumber,
      gloves = false,
      captain = false,
      isRef = false,
      spectatorMode,
      seated = false,
      cleatStripe,
    } = opts;
    const isGirl = spectatorMode === 'girl';
    const isUniform = spectatorMode !== undefined;
    const toneIdx = variant % h.skinMats.length;
    const skin = h.skinMats[toneIdx];

    const pRoot = new THREE.Group();
    const shadow = new THREE.Mesh(h.shadowGeo, mats.contactShadow);
    shadow.position.y = 0.03; // safely above fieldLine (0.023)
    shadow.scale.setScalar(1.06);
    shadow.renderOrder = 2;
    shadow.visible = !seated;
    pRoot.add(shadow);

    const body = new THREE.Group();
    body.position.y = seated ? -0.31 : 0;
    pRoot.add(body);

    const chest = new THREE.Group();
    chest.position.y = 1.14;
    body.add(chest);

    if (isGirl) {
      addPart(chest, h.torsoFemaleGeo, h.whiteKamiz, 0, -0.04, 0, true);
      addPart(body, h.kamizSkirtGeo, h.whiteShirtPlain, 0, 0.77, 0, true);
      const sash = addPart(
        chest,
        h.sashDrapeGeo,
        variant % 2 === 0 ? h.navySash : h.greenSash,
        0,
        0.01,
        0.01,
        false,
      );
      sash.rotation.z = -0.52;
      sash.scale.set(1.02, 0.96, 0.96);
      addPart(chest, h.collarBaseGeo, h.whiteShirtPlain, 0, 0.214, 0, false);
      h.addIdCard(chest, variant % 2 === 1, 0.112);
    } else if (spectatorMode === 'boy') {
      addPart(chest, h.torsoMaleGeo, h.whiteShirt, 0, 0, 0, true);
      addPart(body, h.pelvisGeo, h.navyPant, 0, 0.87, 0, true);
      addPart(body, h.beltGeo, h.leatherBelt, 0, 0.938, 0, false);
      addPart(body, h.buckleGeo, h.metalBuckle, 0, 0.938, 0.094, false);
      addPart(chest, h.collarBaseGeo, h.whiteShirtPlain, 0, 0.214, 0, false);
      addPart(chest, h.tieKnotGeo, h.navyTie, 0, 0.188, 0.088, false);
      const blade = addPart(chest, h.tieBladeGeo, h.navyTie, 0, 0.058, 0.103, false);
      blade.rotation.x = -0.06;
      if (variant % 2 === 0) h.addIdCard(chest, false, 0.11);
    } else {
      // Sculpted athletic jersey torso
      addPart(chest, h.torsoMaleGeo, jersey, 0, 0, 0, true);
      addPart(chest, h.collarBaseGeo, trim, 0, 0.212, 0, false);
      addPart(body, h.pelvisGeo, shorts, 0, 0.87, 0, true);
      if (shirtNumber && numMat) {
        const backBadge = new THREE.Mesh(getNumberGeo(shirtNumber), numMat);
        backBadge.position.set(0, 0.03, -0.108);
        backBadge.rotation.y = Math.PI;
        chest.add(backBadge);
        const frontBadge = new THREE.Mesh(getSmallNumGeo(shirtNumber), numMat);
        frontBadge.position.set(-0.048, 0.068, 0.112);
        chest.add(frontBadge);
      }
      if (isRef) {
        // Silver referee whistle hanging on neck lanyard
        const sL = addPart(chest, h.lanyardStrapGeo, h.lanyardNavy, -0.028, 0.13, 0.104, false);
        sL.rotation.z = 0.26;
        const sR = addPart(chest, h.lanyardStrapGeo, h.lanyardNavy, 0.028, 0.13, 0.104, false);
        sR.rotation.z = -0.26;
        addPart(chest, h.whistleGeo, h.metalBuckle, 0, 0.045, 0.11, false);
      }
    }

    // Neck & realistic sculpted head
    addPart(chest, h.neckGeo, skin, 0, 0.258, 0.002, false);
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.39, 0.008);
    chest.add(headGroup);
    h.addHead(headGroup, {
      toneIdx,
      gender: isGirl ? 'female' : isRef ? 'adult_m' : 'male',
      hairMatIdx: variant % h.hairMats.length,
      hairStyle: variant,
      glasses: isUniform && variant % 4 === 1,
      ribbonIdx: variant,
    });

    // Multi-joint arms (shoulder + elbow + sculpted hand / padded GK glove)
    const armSleeveMat = isUniform ? h.whiteShirtPlain : sleeve;
    const makeArm = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * (isGirl ? 0.17 : 0.188), 0.17, 0);
      addPart(shoulder, h.shoulderGeo, armSleeveMat, 0, 0, 0, true);
      addPart(shoulder, h.sleeveShortGeo, armSleeveMat, 0, -0.088, 0, true);
      addPart(shoulder, h.sleeveCuffGeo, isUniform ? h.whiteShirtPlain : trim, 0, -0.168, 0, false);
      addPart(shoulder, h.upperArmGeo, gloves ? armSleeveMat : skin, 0, -0.188, 0, true);
      addPart(shoulder, h.elbowGeo, gloves ? armSleeveMat : skin, 0, -0.23, 0, false);
      if (captain && side === -1) {
        addPart(shoulder, h.armbandGeo, captainBandMat, 0, -0.145, 0, false);
      }

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.23, 0);
      addPart(
        elbow,
        gloves ? h.forearmLongGeo : h.forearmGeo,
        gloves ? armSleeveMat : skin,
        0,
        -0.115,
        0,
        true,
      );
      if (gloves) {
        addPart(elbow, h.gloveCuffGeo, blackShorts, 0, -0.222, 0, false);
        addPart(elbow, h.gloveGeo, gloveMat, 0, -0.268, 0.008, false);
      } else {
        addPart(elbow, h.handPalmGeo, skin, 0, -0.26, 0.004, false);
        const thumb = addPart(elbow, h.handThumbGeo, skin, -side * 0.02, -0.248, 0.02, false);
        thumb.rotation.set(0.35, 0, side * 0.45);
      }
      shoulder.add(elbow);
      chest.add(shoulder);
      return { shoulder, elbow };
    };
    const leftA = makeArm(-1);
    const rightA = makeArm(1);

    // Multi-joint legs (hip + knee + athletic shorts/socks/cleats or uniform trousers)
    const makeLeg = (side: -1 | 1) => {
      const hip = new THREE.Group();
      hip.position.set(side * (isGirl ? 0.076 : 0.082), 0.8, 0);
      const knee = new THREE.Group();
      knee.position.set(0, -0.37, 0);

      if (isUniform) {
        const pMat = isGirl ? h.whiteSalwar : h.navyPant;
        addPart(hip, h.thighPantGeo, pMat, 0, -0.185, 0, true);
        addPart(hip, h.kneeGeo, pMat, 0, -0.37, 0, false);
        addPart(knee, h.shinPantGeo, pMat, 0, -0.172, 0, true);
        addPart(knee, h.pantCuffGeo, pMat, 0, -0.34, 0, false);
        if (!isGirl) addPart(knee, h.sockAnkleGeo, h.sockWhite, 0, -0.365, 0, false);
        h.addShoe(knee, -0.43, 0, h.shoeDark, h.shoeSole);
      } else {
        addPart(hip, h.shortLegGeo, shorts, 0, -0.125, 0, true);
        addPart(hip, h.thighGeo, skin, 0, -0.295, 0, true);
        addPart(hip, h.kneeGeo, skin, 0, -0.37, 0, false);
        addPart(knee, h.sockLongGeo, socks, 0, -0.205, 0, true);
        addPart(knee, h.sockBandGeo, trim, 0, -0.045, 0, false);
        h.addShoe(knee, -0.43, 0, cleatMat, cleatSoleMat, cleatStripe);
      }
      hip.add(knee);
      body.add(hip);
      return { hip, knee };
    };
    const leftL = makeLeg(-1);
    const rightL = makeLeg(1);

    if (seated) {
      leftL.hip.rotation.x = -Math.PI * 0.48;
      rightL.hip.rotation.x = -Math.PI * 0.48;
      leftL.knee.rotation.x = Math.PI * 0.47;
      rightL.knee.rotation.x = Math.PI * 0.47;
    }

    pRoot.scale.setScalar(scale);
    return {
      root: pRoot,
      body,
      chest,
      headGroup,
      leftArm: leftA.shoulder,
      rightArm: rightA.shoulder,
      leftElbow: leftA.elbow,
      rightElbow: rightA.elbow,
      leftHip: leftL.hip,
      leftKnee: leftL.knee,
      rightHip: rightL.hip,
      rightKnee: rightL.knee,
      shadow,
    };
  };

  // =========================================================================
  // 4. STITCHED 32-PANEL FOOTBALL, SHADOW & POOLED TURF DUST PUFFS
  // =========================================================================
  const ballGeo = trackGeo(new THREE.SphereGeometry(BALL_R, 22, 16));
  const ballMesh = new THREE.Mesh(ballGeo, ballMat);
  ballMesh.name = 'Football';
  ballMesh.castShadow = true;
  ballMesh.receiveShadow = true;
  root.add(ballMesh);

  const ballShadowGeo = trackGeo(new THREE.PlaneGeometry(0.72, 0.72));
  ballShadowGeo.rotateX(-Math.PI * 0.5);
  const ballShadow = new THREE.Mesh(ballShadowGeo, mats.contactShadow);
  ballShadow.position.y = 0.032;
  ballShadow.renderOrder = 3;
  root.add(ballShadow);

  const dustTex = trackTex(createDustPuffTexture());
  const dustPool: DustPuff[] = [];
  if (dustTex) {
    for (let i = 0; i < 10; i++) {
      const dm = trackMat(
        new THREE.SpriteMaterial({
          map: dustTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          visible: false,
        }),
      );
      const sp = new THREE.Sprite(dm);
      sp.renderOrder = 4;
      root.add(sp);
      dustPool.push({
        sprite: sp,
        mat: dm,
        age: 99,
        life: 0.45,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 0.3,
        endScale: 1.0,
      });
    }
  }
  let dustCursor = 0;
  const spawnDust = (x: number, y: number, z: number, startScale = 0.32, endScale = 1.05, vx = 0, vz = 0) => {
    if (dustPool.length === 0) return;
    const d = dustPool[dustCursor++ % dustPool.length];
    d.sprite.position.set(x, Math.max(0.08, y), z);
    d.sprite.scale.set(startScale, startScale * 0.72, 1);
    d.age = 0;
    d.life = 0.38 + (dustCursor % 3) * 0.07;
    d.vx = vx;
    d.vy = 0.75 + (dustCursor % 4) * 0.14;
    d.vz = vz;
    d.startScale = startScale;
    d.endScale = endScale;
    d.mat.opacity = 0.52;
    d.mat.visible = true;
  };

  // =========================================================================
  // 5. CREATE 12 PLAYERS, 1 REFEREE, 4 BENCH SUBS & 6 SIDELINE SPECTATORS
  // =========================================================================
  let rng = mulberry32(202607);

  const formation: { role: FieldRole; ox: number; oz: number; num0: number; num1: number; speed: number }[] = [
    { role: 'gk', ox: -29.2, oz: 0.0, num0: 1, num1: 1, speed: 5.0 },
    { role: 'def', ox: -17.8, oz: -6.8, num0: 4, num1: 2, speed: 5.55 },
    { role: 'def', ox: -17.8, oz: 6.8, num0: 5, num1: 6, speed: 5.45 },
    { role: 'mid', ox: -6.6, oz: -9.8, num0: 7, num1: 8, speed: 6.0 },
    { role: 'mid', ox: -6.2, oz: 9.4, num0: 8, num1: 11, speed: 5.9 },
    { role: 'fwd', ox: 3.6, oz: -1.2, num0: 9, num1: 10, speed: 6.3 },
  ];

  const players: FootballPlayer[] = [];
  let variantCounter = 0;

  for (const team of [0, 1] as const) {
    const dir = team === 0 ? 1 : -1;
    for (let i = 0; i < formation.length; i++) {
      const f = formation[i];
      const isGk = f.role === 'gk';
      const shirtNumber = team === 0 ? f.num0 : f.num1;
      const scale = isGk ? 1.01 : 0.93 + ((variantCounter * 7) % 10) * 0.011;
      const rig = createActorRig({
        jersey: team === 0 ? (isGk ? redGkJersey : redJersey) : isGk ? blueGkJersey : blueJersey,
        sleeve: team === 0 ? (isGk ? redGkSleeve : redSleeve) : isGk ? blueGkSleeve : blueSleeve,
        trim: team === 0 ? whiteTrim : goldTrim,
        shorts: isGk ? blackShorts : team === 0 ? redShorts : blueShorts,
        socks: team === 0 ? (isGk ? redGkSocks : redSocks) : isGk ? blueGkSocks : blueSocks,
        variant: variantCounter++,
        scale,
        shirtNumber,
        gloves: isGk,
        captain: f.role === 'fwd',
        cleatStripe: team === 0 ? whiteTrim : goldTrim,
      });

      const hx = fCX + f.ox * dir;
      const hz = fCZ + f.oz * dir;
      const startYaw = dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      rig.root.position.set(hx, 0, hz);
      rig.root.rotation.y = startYaw;
      root.add(rig.root);

      players.push({
        index: players.length,
        team,
        role: f.role,
        shirtNumber,
        rig,
        homeX: hx,
        homeZ: hz,
        x: hx,
        z: hz,
        vx: 0,
        vz: 0,
        yaw: startYaw,
        runPhase: (variantCounter * 1.47) % (Math.PI * 2),
        seed: variantCounter * 2.13,
        maxSpeed: f.speed,
        kickTimer: 0,
        kickFoot: i % 2 === 0 ? 1 : -1,
        headerTimer: 0,
        throwTimer: 0,
        diveTimer: 0,
        diveDir: 1,
        diveSignZ: 1,
        pickupCooldown: 0,
      });
    }
  }

  // Referee with striped kit, breast pocket & lanyard whistle
  const refRig = createActorRig({
    jersey: refJersey,
    sleeve: refSleeve,
    trim: blackShorts,
    shorts: blackShorts,
    socks: blackShorts,
    variant: 3,
    scale: 1.03,
    isRef: true,
    cleatStripe: whiteTrim,
  });
  let refX = fCX - 2.2;
  let refZ = fCZ - 8.4;
  let refYaw = 0;
  let refPhase = 0.8;
  let refSpeedSmooth = 0;
  refRig.root.position.set(refX, 0, refZ);
  root.add(refRig.root);

  // 4 seated substitute players on the two existing north-sideline wooden benches (z = 21.85)
  const spectators: SpectatorRig[] = [];
  const subSpecs: [number, TeamId, number][] = [
    [-10.05, 0, 12],
    [-9.15, 0, 3],
    [-7.55, 1, 12],
    [-6.65, 1, 7],
  ];
  for (let i = 0; i < subSpecs.length; i++) {
    const [sx, team, num] = subSpecs[i];
    const rig = createActorRig({
      jersey: team === 0 ? redSubJersey : blueSubJersey,
      sleeve: team === 0 ? redSleeve : blueSleeve,
      trim: team === 0 ? whiteTrim : goldTrim,
      shorts: team === 0 ? redShorts : blueShorts,
      socks: team === 0 ? redSocks : blueSocks,
      variant: variantCounter++,
      scale: 0.96,
      shirtNumber: num,
      seated: true,
      cleatStripe: team === 0 ? whiteTrim : goldTrim,
    });
    rig.root.position.set(sx, 0, 21.85);
    rig.root.rotation.y = 0;
    root.add(rig.root);
    spectators.push({ rig, baseYaw: 0, seed: i * 1.6 + 0.3, seated: true, team, baseBodyY: -0.31 });
  }

  // 6 realistic uniform-clad GCPSC student spectators (boys & girls) outside north touchline
  const specSpecs: [number, number, number, 'boy' | 'girl'][] = [
    [-28.2, fMinZ - 1.9, 0.24, 'boy'],
    [-27.0, fMinZ - 2.05, -0.18, 'girl'],
    [-22.6, fMinZ - 1.95, 0.22, 'girl'],
    [-21.45, fMinZ - 2.08, -0.12, 'boy'],
    [-4.6, fMinZ - 1.95, -0.15, 'boy'],
    [-3.45, fMinZ - 2.08, 0.22, 'girl'],
  ];
  for (let i = 0; i < specSpecs.length; i++) {
    const [sx, sz, yaw, mode] = specSpecs[i];
    const rig = createActorRig({
      jersey: h.whiteShirt,
      sleeve: h.whiteShirtPlain,
      trim: h.whiteShirtPlain,
      shorts: h.navyPant,
      socks: h.navyPant,
      variant: variantCounter++,
      scale: mode === 'girl' ? 0.91 + (i % 2) * 0.03 : 0.95 + (i % 3) * 0.025,
      spectatorMode: mode,
    });
    rig.root.position.set(sx, 0, sz);
    rig.root.rotation.y = yaw;
    root.add(rig.root);
    spectators.push({ rig, baseYaw: yaw, seed: i * 1.9 + 0.9, seated: false, baseBodyY: 0 });
  }

  // =========================================================================
  // 6. REALISTIC MATCH SIMULATION & SCOREBOARD STATE
  // =========================================================================
  let ballX: number = fCX;
  let ballY: number = BALL_R;
  let ballZ: number = fCZ;
  let ballVX = 0;
  let ballVY = 0;
  let ballVZ = 0;
  let spinX = 0;
  let spinY = 0;
  let spinZ = 0;

  let state: MatchState = 'dribble';
  let stateTimer = 0;
  let carrierIdx = 5;
  let receiverIdx = -1;
  let setPieceTakerIdx = -1;
  let setPieceTeam: TeamId = 0;
  let spotX: number = fCX;
  let spotZ: number = fCZ;
  let passTargetX: number = fCX;
  let passTargetZ: number = fCZ;
  let dribbleLimit = 0.72;
  let lastTeam: TeamId = 0; // last team to kick/touch (for corners/throw-ins)
  let scorerIdx = -1;
  let scoringTeam: TeamId = 0;
  let kickoffTeam: TeamId = 1;
  let gkCheckedShot = false;
  let userKickCooldown = 0;
  const goals: [number, number] = [0, 0];

  let matchClock = 0;
  let half: FootballMatchHalf = '1H';
  let eventSeq = 0;
  let activeEvent: FootballMatchEvent | null = null;
  let eventTimer = 0;
  let lastBoardKey = '';

  const gkIndexOf = (t: TeamId) => (t === 0 ? 0 : 6);
  const goalXOf = (t: TeamId) => (t === 0 ? fMinX : fMaxX);

  const pushEvent = (kind: FootballEventKind, team?: TeamId, shirtNumber?: number) => {
    eventSeq++;
    activeEvent = { seq: eventSeq, kind, team, shirtNumber };
    eventTimer = EVENT_DISPLAY_DUR;
  };

  const getScoreKey = () => {
    const sec = Math.floor(matchClock);
    const evId = activeEvent ? activeEvent.seq : 0;
    const setTag =
      state === 'throw_in' ? 'T' : state === 'corner_kick' ? 'C' : state === 'goal_kick' ? 'G' : '';
    return `${goals[0]}-${goals[1]}-${sec}-${half}-${evId}-${setTag}`;
  };

  const syncScoreboard = () => {
    const key = getScoreKey();
    if (key === lastBoardKey) return;
    lastBoardKey = key;

    let ticker = 'GPCPSC CAMPUS FOOTBALL FIELD';
    let tone: 'default' | 'goal_red' | 'goal_blue' | 'gold' = 'default';
    if (activeEvent) {
      const tName = activeEvent.team === 0 ? 'RED' : 'BLUE';
      if (activeEvent.kind === 'goal') {
        ticker = `GOAL!  ${tName}  #${activeEvent.shirtNumber ?? 9}`;
        tone = activeEvent.team === 0 ? 'goal_red' : 'goal_blue';
      } else if (activeEvent.kind === 'save') {
        ticker = `GREAT SAVE!  ${tName} GK #1`;
        tone = 'gold';
      } else if (activeEvent.kind === 'corner') {
        ticker = `CORNER KICK  ·  ${tName}`;
        tone = 'gold';
      } else if (activeEvent.kind === 'halftime') {
        ticker = 'HALF TIME BREAK';
        tone = 'gold';
      } else if (activeEvent.kind === 'fulltime') {
        ticker =
          goals[0] > goals[1]
            ? 'FULL TIME  ·  RED HOUSE WINS'
            : goals[1] > goals[0]
              ? 'FULL TIME  ·  BLUE HOUSE WINS'
              : 'FULL TIME  ·  MATCH DRAWN';
        tone = goals[0] > goals[1] ? 'goal_red' : goals[1] > goals[0] ? 'goal_blue' : 'gold';
      }
    } else if (state === 'throw_in') {
      ticker = `THROW-IN  ·  ${setPieceTeam === 0 ? 'RED' : 'BLUE'}`;
    } else if (state === 'corner_kick') {
      ticker = `CORNER KICK  ·  ${setPieceTeam === 0 ? 'RED' : 'BLUE'}`;
    } else if (state === 'goal_kick') {
      ticker = `GOAL KICK  ·  ${setPieceTeam === 0 ? 'RED' : 'BLUE'}`;
    }
    drawScoreboardCanvas(goals[0], goals[1], matchClock, half, ticker, tone);
    drawTvOverlay(goals[0], goals[1], matchClock, half, ticker, tone);
  };

  const placeKickoffShape = (kickTeam: TeamId, snap: boolean) => {
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      const attackDir = p.team === 0 ? 1 : -1;
      let tx = p.homeX;
      let tz = p.homeZ;
      if (p.role === 'fwd') {
        tx = p.team === kickTeam ? fCX - attackDir * 0.7 : fCX - attackDir * 6.4;
        tz = fCZ;
      } else if (p.role === 'mid') {
        tx = fCX - attackDir * 7.8;
      } else if (p.role === 'def') {
        tx = fCX - attackDir * 18.2;
      }
      if (snap) {
        p.x = tx;
        p.z = tz;
        p.vx = 0;
        p.vz = 0;
        p.yaw = attackDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        p.kickTimer = 0;
        p.headerTimer = 0;
        p.throwTimer = 0;
        p.diveTimer = 0;
      }
    }
  };

  const resetMatch = () => {
    rng = mulberry32(202607 + ((goals[0] * 31 + goals[1] * 17 + eventSeq) & 0xffff));
    goals[0] = 0;
    goals[1] = 0;
    matchClock = 0;
    half = '1H';
    activeEvent = null;
    eventTimer = 0;
    state = 'dribble';
    stateTimer = 0;
    carrierIdx = 5;
    receiverIdx = -1;
    setPieceTakerIdx = -1;
    lastTeam = 0;
    scorerIdx = -1;
    kickoffTeam = 1;
    gkCheckedShot = false;
    dribbleLimit = 0.72;
    spinX = spinY = spinZ = 0;
    ballVX = ballVY = ballVZ = 0;
    placeKickoffShape(0, true);
    players[5].x = fCX + 1.2;
    players[5].z = fCZ - 0.3;
    players[3].x = fCX + 6.4;
    players[3].z = fCZ - 7.4;
    players[4].x = fCX + 5.2;
    players[4].z = fCZ + 7.2;
    players[11].x = fCX + 7.6;
    players[11].z = fCZ + 0.8;
    ballX = players[5].x + 0.6;
    ballY = BALL_R;
    ballZ = players[5].z + 0.05;
    lastBoardKey = '';
    syncScoreboard();
  };

  const nearestOutfield = (team: TeamId, x: number, z: number): FootballPlayer => {
    let best = players[team === 0 ? 3 : 9];
    let bestD = 1e9;
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (p.team !== team || p.role === 'gk') continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  };

  const launchPass = (
    from: FootballPlayer,
    to: FootballPlayer,
    opts?: { lofted?: boolean; curve?: number; isThrow?: boolean; isHeader?: boolean },
  ) => {
    const leadScale = opts?.isThrow ? 0.25 : 0.48;
    const leadX = THREE.MathUtils.clamp(to.x + to.vx * leadScale + (rng() - 0.5) * 1.4, fMinX + 2.8, fMaxX - 2.8);
    const leadZ = THREE.MathUtils.clamp(to.z + to.vz * leadScale + (rng() - 0.5) * 1.4, fMinZ + 2.2, fMaxZ - 2.2);
    const dx = leadX - ballX;
    const dz = leadZ - ballZ;
    const dist = Math.max(Math.hypot(dx, dz), 1.6);
    const isLofted = opts?.lofted ?? (dist > 14.5 || from.role === 'gk');
    const horizSpeed = opts?.isThrow
      ? THREE.MathUtils.clamp(dist * 0.82, 6.2, 10.8)
      : THREE.MathUtils.clamp(dist * (isLofted ? 0.66 : 0.96), 8.2, 16.8);
    const flightT = dist / horizSpeed;
    ballVX = (dx / dist) * horizSpeed;
    ballVZ = (dz / dist) * horizSpeed;
    ballVY = opts?.isThrow
      ? THREE.MathUtils.clamp((0.8 - ballY + 0.5 * GRAVITY * flightT * flightT) / flightT, 2.8, 6.2)
      : isLofted
        ? THREE.MathUtils.clamp(GRAVITY * flightT * 0.48, 4.6, 9.2)
        : 0.35 + rng() * 0.85;

    // Backspin for lofted kicks, subtle sidespin for curled passes/crosses
    spinY = opts?.curve ?? (isLofted ? (rng() - 0.5) * 6.5 : (rng() - 0.5) * 2.5);
    spinX = (ballVZ / BALL_R) * (isLofted ? -0.35 : 0.65);
    spinZ = (-ballVX / BALL_R) * (isLofted ? -0.35 : 0.65);

    if (opts?.isThrow) {
      from.throwTimer = THROW_DUR;
    } else if (opts?.isHeader) {
      from.headerTimer = HEADER_DUR;
    } else {
      from.kickTimer = KICK_DUR;
      if (isLofted || horizSpeed > 12.2) {
        spawnDust(ballX, 0.1, ballZ, 0.28, 0.92, -ballVX * 0.08, -ballVZ * 0.08);
      }
    }
    from.pickupCooldown = 0.65;
    from.yaw = Math.atan2(dx, dz);
    carrierIdx = -1;
    setPieceTakerIdx = -1;
    receiverIdx = to.index;
    passTargetX = leadX;
    passTargetZ = leadZ;
    lastTeam = from.team;
    state = 'pass';
    stateTimer = 0;
  };

  const launchShot = (shooter: FootballPlayer, isHeader = false) => {
    const defTeam: TeamId = shooter.team === 0 ? 1 : 0;
    const targetGX = goalXOf(defTeam);
    const gk = players[gkIndexOf(defTeam)];

    // Aim away from the GK; ~20% of shots narrowly miss wide/over for realistic goal kicks!
    const preferSign = gk.z > fCZ ? -1 : 1;
    const isWild = rng() < 0.2;
    const aimZ = isWild
      ? fCZ + preferSign * (goalHalfW + 0.55 + rng() * 1.9)
      : fCZ + preferSign * (0.75 + rng() * (goalHalfW - 1.15));
    const dx = targetGX - ballX;
    const dz = aimZ - ballZ;
    const dist = Math.max(Math.hypot(dx, dz), 3.0);
    const horizSpeed = isHeader
      ? THREE.MathUtils.clamp(12.2 + rng() * 3.8, 12.2, 16.0)
      : THREE.MathUtils.clamp(15.2 + rng() * 5.6, 15.2, 20.8);
    const flightT = dist / horizSpeed;
    const targetY = isWild && rng() < 0.4 ? goalH + 0.35 + rng() * 0.9 : 0.4 + rng() * (goalH - 0.78);
    ballVX = (dx / dist) * horizSpeed;
    ballVZ = (dz / dist) * horizSpeed;
    ballVY = THREE.MathUtils.clamp((targetY - ballY + 0.5 * GRAVITY * flightT * flightT) / flightT, 1.8, 8.6);

    // Expressive whipped Magnus curve on curling shots
    spinY = isHeader ? (rng() - 0.5) * 3 : -preferSign * (shooter.team === 0 ? 1 : -1) * (4.5 + rng() * 6.5);
    spinX = (ballVZ / BALL_R) * 0.5;
    spinZ = (-ballVX / BALL_R) * 0.5;

    if (isHeader) {
      shooter.headerTimer = HEADER_DUR;
    } else {
      shooter.kickTimer = KICK_DUR;
      spawnDust(ballX, 0.12, ballZ, 0.36, 1.22, -ballVX * 0.06, -ballVZ * 0.06);
    }
    shooter.pickupCooldown = 0.85;
    shooter.yaw = Math.atan2(dx, dz);
    carrierIdx = -1;
    receiverIdx = -1;
    setPieceTakerIdx = -1;
    passTargetX = targetGX;
    passTargetZ = aimZ;
    scorerIdx = shooter.index;
    lastTeam = shooter.team;
    gkCheckedShot = false;
    state = 'shot';
    stateTimer = 0;

    // Trigger dramatic goalkeeper dive toward the shot when on target
    const zDiff = aimZ - gk.z;
    if (Math.abs(aimZ - fCZ) < goalHalfW + 1.0 && Math.abs(zDiff) > 0.32) {
      gk.diveTimer = DIVE_DUR;
      gk.diveSignZ = Math.sign(zDiff);
      gk.diveDir = defTeam === 0 ? -gk.diveSignZ : gk.diveSignZ;
      spawnDust(gk.x, 0.08, gk.z, 0.3, 0.95, 0, -gk.diveSignZ * 0.6);
    }
  };

  const startSetPiece = (kind: 'throw_in' | 'corner_kick' | 'goal_kick', team: TeamId, sx: number, sz: number) => {
    state = kind;
    stateTimer = 0;
    setPieceTeam = team;
    spotX = sx;
    spotZ = sz;
    carrierIdx = -1;
    receiverIdx = -1;
    ballVX = ballVY = ballVZ = 0;
    spinX = spinY = spinZ = 0;
    ballX = sx;
    ballZ = sz;
    ballY = BALL_R;
    if (kind === 'goal_kick') {
      setPieceTakerIdx = gkIndexOf(team);
    } else {
      const taker = nearestOutfield(team, sx, sz);
      setPieceTakerIdx = taker.index;
      if (kind === 'corner_kick') {
        pushEvent('corner', team);
      }
    }
  };

  const pickBestTeammate = (from: FootballPlayer): FootballPlayer => {
    const attackDir = from.team === 0 ? 1 : -1;
    let best = from;
    let bestScore = -1e9;
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (p.team !== from.team || p.index === from.index || p.role === 'gk') continue;
      const dx = p.x - from.x;
      const dz = p.z - from.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 4.2 || dist > 34) continue;
      let minOpp = 20;
      let laneBlocked = 0;
      const invD = 1 / dist;
      for (let j = 0; j < players.length; j++) {
        const o = players[j];
        if (o.team === from.team) continue;
        const d = Math.hypot(o.x - p.x, o.z - p.z);
        if (d < minOpp) minOpp = d;
        // Penalize passing straight through an opposing defender
        const proj = (o.x - from.x) * dx * invD + (o.z - from.z) * dz * invD;
        if (proj > 1.2 && proj < dist - 1.2) {
          const perp = Math.abs((o.x - from.x) * (-dz * invD) + (o.z - from.z) * (dx * invD));
          if (perp < 2.2) laneBlocked += (2.2 - perp) * 3.8;
        }
      }
      const forwardGain = dx * attackDir;
      const score =
        forwardGain * 0.9 + Math.min(minOpp, 9.5) * 1.15 - laneBlocked - Math.abs(dist - 14.5) * 0.2 + rng() * 3.4;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  };

  const triggerNetRipple = (teamDefending: TeamId, hitZ: number, hitY: number) => {
    const net = netRigs[teamDefending];
    if (!net) return;
    net.impactU = THREE.MathUtils.clamp(-(hitZ - fCZ), -net.width * 0.45, net.width * 0.45);
    net.impactV = THREE.MathUtils.clamp(hitY - net.height * 0.5, -net.height * 0.42, net.height * 0.42);
    net.energy = 1.0;
  };

  const stepPhysics = (dt: number, userX: number, userZ: number, userOnField: boolean, advanceClock: boolean) => {
    stateTimer += dt;
    if (userKickCooldown > 0) userKickCooldown = Math.max(0, userKickCooldown - dt);
    if (eventTimer > 0) {
      eventTimer -= dt;
      if (eventTimer <= 0 && state !== 'halftime' && state !== 'fulltime') {
        activeEvent = null;
      }
    }

    // Advance real-time match clock during active play
    const clockActive =
      advanceClock &&
      (state === 'dribble' ||
        state === 'pass' ||
        state === 'shot' ||
        state === 'loose' ||
        state === 'gk_hold' ||
        state === 'throw_in' ||
        state === 'corner_kick' ||
        state === 'goal_kick');
    if (clockActive) {
      matchClock += dt;
      if (half === '1H' && matchClock >= HALF_DURATION) {
        matchClock = HALF_DURATION;
        half = 'HT';
        state = 'halftime';
        stateTimer = 0;
        carrierIdx = -1;
        setPieceTakerIdx = -1;
        ballVX = ballVY = ballVZ = 0;
        pushEvent('halftime');
      } else if (half === '2H' && matchClock >= HALF_DURATION * 2) {
        matchClock = HALF_DURATION * 2;
        half = 'FT';
        state = 'fulltime';
        stateTimer = 0;
        carrierIdx = -1;
        setPieceTakerIdx = -1;
        ballVX = ballVY = ballVZ = 0;
        pushEvent('fulltime');
      }
    }

    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (p.pickupCooldown > 0) p.pickupCooldown = Math.max(0, p.pickupCooldown - dt);
      if (p.kickTimer > 0) p.kickTimer = Math.max(0, p.kickTimer - dt);
      if (p.headerTimer > 0) p.headerTimer = Math.max(0, p.headerTimer - dt);
      if (p.throwTimer > 0) p.throwTimer = Math.max(0, p.throwTimer - dt);
      if (p.diveTimer > 0) p.diveTimer = Math.max(0, p.diveTimer - dt);
    }

    const prevBallX = ballX;
    const prevBallZ = ballZ;

    // 1. Update ball & state transitions
    if (state === 'halftime') {
      ballX = THREE.MathUtils.damp(ballX, fCX, 5, dt);
      ballZ = THREE.MathUtils.damp(ballZ, fCZ, 5, dt);
      ballY = BALL_R;
      if (stateTimer >= HALFTIME_DUR) {
        half = '2H';
        activeEvent = null;
        kickoffTeam = 1;
        state = 'kickoff';
        stateTimer = 0;
      }
    } else if (state === 'fulltime') {
      ballX = THREE.MathUtils.damp(ballX, fCX, 5, dt);
      ballZ = THREE.MathUtils.damp(ballZ, fCZ, 5, dt);
      ballY = BALL_R;
      if (stateTimer >= FULLTIME_DUR) {
        resetMatch();
        return;
      }
    } else if (state === 'dribble' && carrierIdx >= 0) {
      const c = players[carrierIdx];
      const attackDir = c.team === 0 ? 1 : -1;
      const targetGX = goalXOf(c.team === 0 ? 1 : 0);
      const distGoal = Math.hypot(targetGX - c.x, fCZ - c.z);

      // Authentic foot-side slight dribble tap synced to stride phase
      const strideSin = Math.sin(c.runPhase);
      const tapFwd = 0.56 + Math.abs(strideSin) * 0.22;
      const tapSide = strideSin * 0.14;
      const fwdX = Math.sin(c.yaw);
      const fwdZ = Math.cos(c.yaw);
      const desiredBX = c.x + fwdX * tapFwd + fwdZ * tapSide;
      const desiredBZ = c.z + fwdZ * tapFwd - fwdX * tapSide;
      ballX = THREE.MathUtils.damp(ballX, desiredBX, 16, dt);
      ballZ = THREE.MathUtils.damp(ballZ, desiredBZ, 16, dt);
      ballY = BALL_R;
      ballVX = c.vx;
      ballVZ = c.vz;
      ballVY = 0;
      spinX = (ballVZ / BALL_R) * 0.9;
      spinZ = (-ballVX / BALL_R) * 0.9;
      spinY *= Math.exp(-4 * dt);

      let minOppDist = 99;
      let nearestOpp = -1;
      for (let i = 0; i < players.length; i++) {
        const o = players[i];
        if (o.team === c.team || o.role === 'gk') continue;
        const d = Math.hypot(o.x - c.x, o.z - c.z);
        if (d < minOppDist) {
          minOppDist = d;
          nearestOpp = i;
        }
      }

      if (
        minOppDist < 0.8 &&
        nearestOpp >= 0 &&
        players[nearestOpp].pickupCooldown <= 0 &&
        stateTimer > 0.35 &&
        rng() < dt * 2.1
      ) {
        const tackler = players[nearestOpp];
        c.pickupCooldown = 0.92;
        tackler.kickTimer = KICK_DUR * 0.65;
        carrierIdx = tackler.index;
        lastTeam = tackler.team;
        stateTimer = 0;
        dribbleLimit = 0.8 + rng() * 1.1;
        spawnDust(ballX, 0.08, ballZ, 0.24, 0.72, 0, 0);
      } else if (
        stateTimer >= dribbleLimit ||
        (minOppDist < 2.6 && stateTimer > 0.34) ||
        (distGoal < 11.2 && stateTimer > 0.28) ||
        (c.x - targetGX) * -attackDir < 5.5
      ) {
        const nearBylineWide = (targetGX - c.x) * attackDir < 12.5 && Math.abs(c.z - fCZ) > 10.2;
        const canShoot = distGoal < 22.5 && Math.abs(c.z - fCZ) < 12.4;
        if (nearBylineWide && rng() < 0.72) {
          // Whipped wing cross toward the center forward in the box!
          const striker = players[c.team === 0 ? 5 : 11];
          const target = striker.index === c.index ? pickBestTeammate(c) : striker;
          const curveSign = c.z > fCZ ? -attackDir : attackDir;
          launchPass(c, target, { lofted: true, curve: curveSign * 8.5 });
        } else if (canShoot && rng() < 0.76) {
          launchShot(c);
        } else {
          const mate = pickBestTeammate(c);
          if (mate.index !== c.index) {
            launchPass(c, mate);
          } else {
            launchShot(c);
          }
        }
      }
    } else if (state === 'gk_hold' && carrierIdx >= 0) {
      const gk = players[carrierIdx];
      const outDir = gk.team === 0 ? 1 : -1;
      ballX = gk.x + outDir * 0.34;
      ballZ = gk.z;
      ballY = BALL_R + 0.78 * (1 - THREE.MathUtils.smoothstep(stateTimer, 0.75, 1.05));
      ballVX = ballVY = ballVZ = 0;
      spinX = spinY = spinZ = 0;
      if (stateTimer >= 1.1) {
        const mate = pickBestTeammate(gk);
        launchPass(gk, mate, { lofted: true });
      }
    } else if (state === 'throw_in' && setPieceTakerIdx >= 0) {
      const taker = players[setPieceTakerIdx];
      const distSpot = Math.hypot(taker.x - spotX, taker.z - spotZ);
      const holding = distSpot < 0.65;
      if (holding) {
        const lift = Math.min(1, stateTimer * 2.2);
        ballX = taker.x + Math.sin(taker.yaw) * 0.14;
        ballZ = taker.z + Math.cos(taker.yaw) * 0.14;
        ballY = THREE.MathUtils.lerp(1.25, 1.72, lift);
        if (stateTimer >= 1.15) {
          const mate = pickBestTeammate(taker);
          launchPass(taker, mate, { isThrow: true });
        }
      } else {
        ballX = spotX;
        ballZ = spotZ;
        ballY = BALL_R;
        if (stateTimer >= 3.2) {
          taker.x = spotX;
          taker.z = spotZ;
          const mate = pickBestTeammate(taker);
          launchPass(taker, mate, { isThrow: true });
        }
      }
    } else if (state === 'corner_kick' && setPieceTakerIdx >= 0) {
      const taker = players[setPieceTakerIdx];
      ballX = spotX;
      ballZ = spotZ;
      ballY = BALL_R;
      const distSpot = Math.hypot(taker.x - spotX, taker.z - spotZ);
      if ((distSpot < 1.1 && stateTimer >= 1.1) || stateTimer >= 3.4) {
        if (distSpot >= 1.1) {
          taker.x = spotX;
          taker.z = spotZ;
        }
        const striker = players[setPieceTeam === 0 ? 5 : 11];
        const target = striker.index === taker.index ? pickBestTeammate(taker) : striker;
        const attackDir = setPieceTeam === 0 ? 1 : -1;
        const curveSign = spotZ > fCZ ? -attackDir : attackDir;
        launchPass(taker, target, { lofted: true, curve: curveSign * 10.5 });
      }
    } else if (state === 'goal_kick' && setPieceTakerIdx >= 0) {
      const gk = players[setPieceTakerIdx];
      ballX = spotX;
      ballZ = spotZ;
      ballY = BALL_R;
      const distSpot = Math.hypot(gk.x - spotX, gk.z - spotZ);
      if ((distSpot < 1.35 && stateTimer >= 0.95) || stateTimer >= 2.2) {
        const mate = pickBestTeammate(gk);
        launchPass(gk, mate, { lofted: true, curve: (rng() - 0.5) * 4 });
      }
    } else if (state === 'goal') {
      ballVY -= GRAVITY * dt;
      ballX += ballVX * dt;
      ballY += ballVY * dt;
      ballZ += ballVZ * dt;
      if (ballY < BALL_R) {
        ballY = BALL_R;
        ballVY = Math.abs(ballVY) > 0.8 ? -ballVY * 0.35 : 0;
        const drag = Math.exp(-5.0 * dt);
        ballVX *= drag;
        ballVZ *= drag;
      }
      if (kickoffTeam === 0) {
        ballX = THREE.MathUtils.clamp(ballX, fMinX - goalD + BALL_R + 0.08, fMinX - BALL_R);
      } else {
        ballX = THREE.MathUtils.clamp(ballX, fMaxX + BALL_R, fMaxX + goalD - BALL_R - 0.08);
      }
      ballZ = THREE.MathUtils.clamp(ballZ, fCZ - goalHalfW + BALL_R + 0.1, fCZ + goalHalfW - BALL_R - 0.1);
      if (stateTimer >= GOAL_CELEBRATION_DUR) {
        state = 'kickoff';
        stateTimer = 0;
        scorerIdx = -1;
      }
    } else if (state === 'kickoff') {
      ballX = THREE.MathUtils.damp(ballX, fCX, 6.5, dt);
      ballZ = THREE.MathUtils.damp(ballZ, fCZ, 6.5, dt);
      ballY = BALL_R + Math.sin(Math.min(stateTimer / 1.35, 1) * Math.PI) * (stateTimer < 0.7 ? 0.85 : 0);
      ballVX = ballVY = ballVZ = 0;
      spinX = spinY = spinZ = 0;
      if (stateTimer >= 1.8) {
        const takerIdx = kickoffTeam === 0 ? 5 : 11;
        const taker = players[takerIdx];
        ballX = fCX;
        ballY = BALL_R;
        ballZ = fCZ;
        const mate = players[kickoffTeam === 0 ? 3 : 9];
        launchPass(taker, mate);
      }
    } else {
      // Free-flight ballistic motion with Magnus curve, air drag & turf bounce
      if (ballY > BALL_R + 0.03) {
        const magnus = 0.022;
        const ax = (spinY * ballVZ - spinZ * ballVY) * magnus;
        const ay = (spinZ * ballVX - spinX * ballVZ) * magnus * 0.35;
        const az = (spinX * ballVY - spinY * ballVX) * magnus;
        ballVX += ax * dt;
        ballVY += (ay - GRAVITY) * dt;
        ballVZ += az * dt;
        const airDrag = Math.exp(-0.22 * dt);
        ballVX *= airDrag;
        ballVZ *= airDrag;
        spinY *= Math.exp(-0.35 * dt);
      } else {
        ballVY -= GRAVITY * dt;
      }

      ballX += ballVX * dt;
      ballY += ballVY * dt;
      ballZ += ballVZ * dt;

      if (ballY < BALL_R) {
        ballY = BALL_R;
        if (ballVY < -3.2) {
          spawnDust(ballX, 0.06, ballZ, 0.22, 0.68, ballVX * 0.05, ballVZ * 0.05);
        }
        if (ballVY < -1.1) {
          ballVY = -ballVY * 0.48;
        } else {
          ballVY = 0;
        }
        const friction = Math.exp(-2.3 * dt);
        ballVX *= friction;
        ballVZ *= friction;
        spinX = ballVZ / BALL_R;
        spinZ = -ballVX / BALL_R;
        spinY *= Math.exp(-2.8 * dt);
      }

      // Check real touchline exit -> throw-in for opposing team!
      if (ballZ < fMinZ - 0.12 || ballZ > fMaxZ + 0.12) {
        const outNorth = ballZ < fMinZ;
        const clampX = THREE.MathUtils.clamp(ballX, fMinX + 4.0, fMaxX - 4.0);
        const throwZ = outNorth ? fMinZ - 0.22 : fMaxZ + 0.22;
        const awardTeam: TeamId = lastTeam === 0 ? 1 : 0;
        startSetPiece('throw_in', awardTeam, clampX, throwZ);
      }

      // Check goalkeeper save ONCE per shot (clean catch vs dramatic fingertip parry!)
      if (state === 'shot' && !gkCheckedShot) {
        const defTeam: TeamId = lastTeam === 0 ? 1 : 0;
        const gk = players[gkIndexOf(defTeam)];
        const reachZ = gk.diveTimer > 0 ? 2.15 : 1.42;
        if (Math.abs(ballX - gk.x) < 1.2 && Math.abs(ballZ - gk.z) < reachZ && ballY < goalH - 0.04) {
          gkCheckedShot = true;
          const roll = rng();
          if (roll < 0.34) {
            // Clean diving catch
            carrierIdx = gk.index;
            state = 'gk_hold';
            stateTimer = 0;
            lastTeam = defTeam;
            ballVX = ballVY = ballVZ = 0;
            spinX = spinY = spinZ = 0;
            pushEvent('save', defTeam, 1);
          } else if (roll < 0.6) {
            // Dramatic fingertip parry deflection (wide for a corner kick or lively rebound!)
            const outDir = defTeam === 0 ? 1 : -1;
            const sideSign = ballZ >= fCZ ? 1 : -1;
            lastTeam = defTeam;
            if (rng() < 0.58) {
              // Tipped past the end line -> exciting corner kick!
              ballVX = -outDir * 6.5;
              ballVZ = sideSign * (7.5 + rng() * 3.0);
              ballVY = 2.8 + rng() * 1.8;
            } else {
              // Pushed back into the penalty area for a frantic rebound!
              ballVX = outDir * (6.2 + rng() * 3.2);
              ballVZ = sideSign * (4.5 + rng() * 3.5);
              ballVY = 2.4 + rng() * 1.6;
            }
            spinY = sideSign * 9.0;
            state = 'loose';
            stateTimer = 0;
            gk.pickupCooldown = 0.7;
            spawnDust(gk.x, 0.25, gk.z, 0.34, 1.05, ballVX * 0.08, ballVZ * 0.08);
            pushEvent('save', defTeam, 1);
          }
        }
      }

      // Check goal lines, woodwork rebounds, goals, corners & goal kicks
      if (state === 'pass' || state === 'shot' || state === 'loose') {
        const crossedWest = ballX <= fMinX - 0.05;
        const crossedEast = ballX >= fMaxX + 0.05;
        if (crossedWest || crossedEast) {
          const defTeam: TeamId = crossedWest ? 0 : 1;
          const attTeam: TeamId = crossedWest ? 1 : 0;
          const gx = crossedWest ? fMinX : fMaxX;
          const inward = crossedWest ? 1 : -1;
          const absZ = Math.abs(ballZ - fCZ);

          const hitPost = Math.abs(absZ - goalHalfW) < BALL_R + 0.09 && ballY < goalH + BALL_R;
          const hitBar = absZ < goalHalfW + BALL_R && Math.abs(ballY - goalH) < BALL_R + 0.09;
          const inMouth = absZ < goalHalfW - BALL_R - 0.08 && ballY < goalH - BALL_R - 0.03;

          if (inMouth) {
            goals[attTeam]++;
            scoringTeam = attTeam;
            kickoffTeam = defTeam;
            state = 'goal';
            stateTimer = 0;
            carrierIdx = -1;
            ballVX *= 0.26;
            ballVZ *= 0.24;
            triggerNetRipple(defTeam, ballZ, ballY);
            const scorer = players[scorerIdx >= 0 && players[scorerIdx].team === attTeam ? scorerIdx : attTeam === 0 ? 5 : 11];
            scorerIdx = scorer.index;
            pushEvent('goal', attTeam, scorer.shirtNumber);
          } else if (hitPost || hitBar) {
            // Crisp metallic woodwork deflection back into play!
            ballX = gx + inward * (BALL_R + 0.12);
            ballVX = inward * Math.max(4.5, Math.abs(ballVX) * 0.55);
            ballVZ = hitPost ? Math.sign(ballZ - fCZ || 1) * (4.2 + rng() * 3.0) : ballVZ * 0.7;
            ballVY = hitBar ? 3.8 + rng() * 2.2 : Math.max(1.8, Math.abs(ballVY) * 0.5);
            spinY = (rng() - 0.5) * 14;
            state = 'loose';
            stateTimer = 0;
            spawnDust(gx, Math.min(ballY, goalH), ballZ, 0.3, 0.95, 0, 0);
          } else if (lastTeam === defTeam) {
            // Deflected over by defending team -> Corner kick!
            const cornerZ = ballZ < fCZ ? fMinZ + 0.22 : fMaxZ - 0.22;
            startSetPiece('corner_kick', attTeam, gx + inward * 0.22, cornerZ);
          } else {
            // Attacking shot wide/over -> Goal kick from the 6-yard box!
            const side = ballZ < fCZ ? -1 : 1;
            startSetPiece('goal_kick', defTeam, gx + inward * 3.05, fCZ + side * 2.4);
          }
        }
      }

      // Check aerial leaping headers on lofted passes/crosses!
      if ((state === 'pass' || state === 'loose') && ballY >= 1.1 && ballY <= 2.05) {
        for (let i = 0; i < players.length; i++) {
          const p = players[i];
          if (p.role === 'gk' || p.pickupCooldown > 0) continue;
          const d = Math.hypot(p.x - ballX, p.z - ballZ);
          if (d < 1.02) {
            const oppGX = goalXOf(p.team === 0 ? 1 : 0);
            const distGoal = Math.hypot(oppGX - p.x, fCZ - p.z);
            if (distGoal < 14.5 && Math.abs(p.z - fCZ) < 9.5) {
              launchShot(p, true);
            } else {
              const mate = pickBestTeammate(p);
              launchPass(p, mate, { isHeader: true, lofted: false });
            }
            break;
          }
        }
      }

      // Ground pickup on passes & loose balls
      if ((state === 'pass' || state === 'loose') && ballY < 0.95) {
        let claimer = -1;
        let claimDist = 0.88;
        for (let i = 0; i < players.length; i++) {
          const p = players[i];
          if (p.pickupCooldown > 0) continue;
          const d = Math.hypot(p.x - ballX, p.z - ballZ);
          if (d < claimDist) {
            claimDist = d;
            claimer = i;
          }
        }
        if (claimer >= 0) {
          const p = players[claimer];
          carrierIdx = claimer;
          receiverIdx = -1;
          lastTeam = p.team;
          stateTimer = 0;
          if (p.role === 'gk') {
            state = 'gk_hold';
          } else {
            state = 'dribble';
            dribbleLimit = 0.82 + rng() * 1.25;
          }
        } else if ((state === 'pass' && stateTimer > 3.1) || (state === 'loose' && stateTimer > 4.4)) {
          let nearest = 3;
          let bestD = 1e9;
          for (let i = 0; i < players.length; i++) {
            const p = players[i];
            if (p.role === 'gk') continue;
            const d = Math.hypot(p.x - ballX, p.z - ballZ);
            if (d < bestD) {
              bestD = d;
              nearest = i;
            }
          }
          const target = players[nearest];
          if (bestD < 1.8) {
            carrierIdx = nearest;
            state = 'dribble';
            dribbleLimit = 0.65;
            lastTeam = target.team;
          } else {
            const inv = 1 / Math.max(bestD, 0.01);
            ballVX = (target.x - ballX) * inv * 6.8;
            ballVZ = (target.z - ballZ) * inv * 6.8;
            ballVY = 0.55;
            state = 'loose';
          }
          stateTimer = 0;
        }
      }
    }

    // Playful Walk-mode nudge if the visitor runs straight into the ball
    if (
      userOnField &&
      userKickCooldown <= 0 &&
      ballY < 0.92 &&
      (state === 'dribble' || state === 'loose' || state === 'pass')
    ) {
      const udx = ballX - userX;
      const udz = ballZ - userZ;
      const uDist = Math.hypot(udx, udz);
      if (uDist < 0.72) {
        const inv = 1 / Math.max(uDist, 0.01);
        ballVX = udx * inv * 10.6;
        ballVZ = udz * inv * 10.6;
        ballVY = 2.6;
        spinY = (rng() - 0.5) * 6;
        if (carrierIdx >= 0) players[carrierIdx].pickupCooldown = 0.7;
        carrierIdx = -1;
        receiverIdx = -1;
        state = 'shot';
        gkCheckedShot = false;
        stateTimer = 0;
        userKickCooldown = 0.8;
        spawnDust(ballX, 0.1, ballZ, 0.3, 0.95, 0, 0);
      }
    }

    // Rotate ball physically by its real 3D angular velocity (rolling + mid-air spin)
    const moveBX = ballX - prevBallX;
    const moveBZ = ballZ - prevBallZ;
    if (ballY > BALL_R + 0.04) {
      const wMag = Math.hypot(spinX, spinY, spinZ);
      if (wMag > 0.05) {
        _spinAxis.set(spinX / wMag, spinY / wMag, spinZ / wMag);
        _spinQuat.setFromAxisAngle(_spinAxis, wMag * dt);
        ballMesh.quaternion.premultiply(_spinQuat);
      }
    } else {
      const moveBDist = Math.hypot(moveBX, moveBZ);
      if (moveBDist > 0.0005) {
        _spinAxis.set(moveBZ / moveBDist, 0, -moveBX / moveBDist);
        _spinQuat.setFromAxisAngle(_spinAxis, moveBDist / BALL_R);
        ballMesh.quaternion.premultiply(_spinQuat);
      }
    }

    // 2. Active presser (1 per defending team so players hold authentic tactical spacing)
    const activeChaser: [number, number] = [-1, -1];
    for (const t of [0, 1] as const) {
      if (state === 'dribble' && carrierIdx >= 0 && players[carrierIdx].team === t) continue;
      if (state === 'pass' && receiverIdx >= 0 && players[receiverIdx].team === t) continue;
      if (state === 'throw_in' || state === 'corner_kick' || state === 'goal_kick') continue;
      let best = -1;
      let bestD = 1e9;
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        if (p.team !== t || p.role === 'gk') continue;
        const d = Math.hypot(p.x - ballX, p.z - ballZ);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      activeChaser[t] = best;
    }

    // 3. Steer players toward tactical positions (with overlapping runs & set-piece shapes)
    const shiftX = (ballX - fCX) * 0.44;
    const shiftZ = (ballZ - fCZ) * 0.32;
    const isSetPiece = state === 'throw_in' || state === 'corner_kick' || state === 'goal_kick';

    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      const attackDir = p.team === 0 ? 1 : -1;
      const inPossession =
        (state === 'dribble' && carrierIdx >= 0 && players[carrierIdx].team === p.team) ||
        (state === 'pass' && lastTeam === p.team) ||
        (isSetPiece && setPieceTeam === p.team);
      let tx = p.homeX + shiftX + (inPossession ? attackDir * 4.8 : -attackDir * 2.4);
      let tz = p.homeZ + shiftZ;
      let desiredSpeed = p.maxSpeed * 0.74;
      let faceBall = false;

      if (p.role === 'gk') {
        if (state === 'goal_kick' && p.index === setPieceTakerIdx) {
          tx = spotX - attackDir * 0.9;
          tz = spotZ;
          desiredSpeed = p.maxSpeed * 0.85;
          faceBall = true;
        } else {
          const baseGX = p.team === 0 ? fMinX + 1.25 : fMaxX - 1.25;
          const trackZ = state === 'shot' && lastTeam !== p.team ? passTargetZ : ballZ;
          const zSpan = goalHalfW - 0.55;
          tx = baseGX + attackDir * THREE.MathUtils.clamp((1 - Math.abs(ballX - baseGX) / 38) * 1.15, 0, 1.15);
          tz = fCZ + THREE.MathUtils.clamp((trackZ - fCZ) * 0.65, -zSpan, zSpan);
          if (p.diveTimer > 0) {
            tz = THREE.MathUtils.clamp(p.z + p.diveSignZ * 3.9 * dt, fCZ - zSpan, fCZ + zSpan);
            desiredSpeed = p.maxSpeed * 1.28;
          } else {
            desiredSpeed = p.maxSpeed * 0.95;
          }
          faceBall = true;
        }
      } else if (state === 'halftime' || state === 'fulltime') {
        tx = p.homeX * 0.7 + fCX * 0.3;
        tz = p.homeZ * 0.7 + fCZ * 0.3;
        desiredSpeed = p.maxSpeed * 0.36;
        faceBall = true;
      } else if (state === 'goal') {
        const scorer = scorerIdx >= 0 ? players[scorerIdx] : null;
        if (p.index === scorerIdx) {
          // Joyful celebratory run toward the scoreboard/north touchline!
          tx = fCX + Math.cos(stateTimer * 1.9 + p.seed) * 4.2;
          tz = fMinZ + 4.0;
          desiredSpeed = p.maxSpeed * 0.9;
        } else if (scorer && p.team === scoringTeam && (p.role === 'mid' || p.role === 'fwd')) {
          // Teammates rush over to congratulate the scorer!
          const ang = p.index * 1.8;
          tx = scorer.x + Math.cos(ang) * 2.2;
          tz = scorer.z + Math.sin(ang) * 2.2;
          desiredSpeed = p.maxSpeed * 0.84;
        } else {
          tx = p.homeX * 0.55 + p.x * 0.45;
          tz = p.homeZ * 0.55 + p.z * 0.45;
          desiredSpeed = p.maxSpeed * 0.32;
        }
      } else if (state === 'kickoff') {
        if (p.role === 'fwd') {
          tx = p.team === kickoffTeam ? fCX - attackDir * 0.7 : fCX - attackDir * 6.4;
          tz = fCZ;
        } else if (p.role === 'mid') {
          tx = fCX - attackDir * 7.8;
          tz = p.homeZ;
        } else {
          tx = fCX - attackDir * 18.2;
          tz = p.homeZ;
        }
        desiredSpeed = p.maxSpeed * 0.94;
        faceBall = true;
      } else if (isSetPiece && p.index === setPieceTakerIdx) {
        tx = spotX;
        tz = spotZ;
        desiredSpeed = p.maxSpeed * 0.95;
        faceBall = true;
      } else if (state === 'corner_kick') {
        // Crowd into the penalty box for an authentic curling corner!
        const defGX = goalXOf(setPieceTeam === 0 ? 1 : 0);
        const inward = setPieceTeam === 0 ? -1 : 1;
        if (p.team === setPieceTeam && p.role === 'fwd') {
          tx = defGX + inward * 6.2;
          tz = fCZ - 0.8;
        } else if (p.team === setPieceTeam && p.role === 'mid') {
          tx = defGX + inward * 7.4;
          tz = fCZ + (spotZ < fCZ ? 2.6 : -2.6);
        } else if (p.team !== setPieceTeam && p.role === 'def') {
          tx = defGX + inward * (p.homeZ < fCZ ? 5.2 : 6.6);
          tz = fCZ + (p.homeZ < fCZ ? -2.2 : 2.2);
        }
        desiredSpeed = p.maxSpeed * 0.82;
        faceBall = true;
      } else if (state === 'dribble' && p.index === carrierIdx) {
        const oppGX = goalXOf(p.team === 0 ? 1 : 0);
        tx = oppGX - attackDir * 4.5;
        tz = fCZ + Math.sin(stateTimer * 1.7 + p.seed) * 7.2;
        desiredSpeed = p.maxSpeed * 0.9;
      } else if (state === 'pass' && p.index === receiverIdx) {
        tx = passTargetX;
        tz = passTargetZ;
        desiredSpeed = p.maxSpeed * 1.06;
      } else if (activeChaser[p.team] === p.index && state !== 'gk_hold') {
        tx = state === 'pass' ? passTargetX : ballX;
        tz = state === 'pass' ? passTargetZ : ballZ;
        desiredSpeed = p.maxSpeed * 1.0;
      } else {
        // Overlapping wing runs & forward channel bursts when in possession
        if (inPossession && p.role === 'mid') {
          tx = Math.max(fMinX + 4, Math.min(fMaxX - 4, ballX + attackDir * 7.5));
          tz = fCZ + (p.homeZ < fCZ ? -11.5 : 11.5) + Math.sin(p.seed + stateTimer * 0.9) * 2.4;
          desiredSpeed = p.maxSpeed * 0.88;
        } else {
          tx += Math.sin(p.seed + stateTimer * 0.9 + (ballX - fCX) * 0.12) * 2.1;
          tz += Math.cos(p.seed * 1.3 + stateTimer * 0.85 + (ballZ - fCZ) * 0.12) * 2.2;
          faceBall = true;
        }
      }

      // Soft pairwise separation
      let sepX = 0;
      let sepZ = 0;
      for (let j = 0; j < players.length; j++) {
        if (i === j) continue;
        const o = players[j];
        const dx = p.x - o.x;
        const dz = p.z - o.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > 0.0001 && dSq < 1.85 * 1.85) {
          const d = Math.sqrt(dSq);
          const push = (1.85 - d) * 3.1;
          sepX += (dx / d) * push;
          sepZ += (dz / d) * push;
        }
      }

      // Keep clear of the sports marker pole in the NE pitch corner (14.5, 28.0)
      const pdx = p.x - FOOTBALL_FIELD.markerPoleX;
      const pdz = p.z - FOOTBALL_FIELD.markerPoleZ;
      const pDist = Math.hypot(pdx, pdz);
      if (pDist < 1.4 && pDist > 0.001) {
        const push = (1.4 - pDist) * 7.5;
        sepX += (pdx / pDist) * push;
        sepZ += (pdz / pDist) * push;
      }

      if (userOnField) {
        const udx = p.x - userX;
        const udz = p.z - userZ;
        const uDist = Math.hypot(udx, udz);
        if (uDist < 1.15 && uDist > 0.001) {
          const push = (1.15 - uDist) * 6.5;
          sepX += (udx / uDist) * push;
          sepZ += (udz / uDist) * push;
        }
      }

      const toX = tx - p.x;
      const toZ = tz - p.z;
      const toDist = Math.hypot(toX, toZ);
      let goalVX = 0;
      let goalVZ = 0;
      if (toDist > 0.22) {
        const ramp = Math.min(1, toDist / 1.35);
        goalVX = (toX / toDist) * desiredSpeed * ramp;
        goalVZ = (toZ / toDist) * desiredSpeed * ramp;
      }

      p.vx = THREE.MathUtils.damp(p.vx, goalVX + sepX, 6.8, dt);
      p.vz = THREE.MathUtils.damp(p.vz, goalVZ + sepZ, 6.8, dt);

      const spd = Math.hypot(p.vx, p.vz);
      const cap = p.maxSpeed * 1.15;
      if (spd > cap) {
        p.vx = (p.vx / spd) * cap;
        p.vz = (p.vz / spd) * cap;
      }

      p.x += p.vx * dt;
      p.z += p.vz * dt;

      // Hard pitch bounds clamp (allow active throw-in taker right on the touchline edge)
      const isActiveThrower = state === 'throw_in' && p.index === setPieceTakerIdx;
      const isActiveCorner = state === 'corner_kick' && p.index === setPieceTakerIdx;
      if (p.role === 'gk') {
        if (p.team === 0) {
          p.x = THREE.MathUtils.clamp(p.x, fMinX + 0.55, fMinX + 3.4);
        } else {
          p.x = THREE.MathUtils.clamp(p.x, fMaxX - 3.4, fMaxX - 0.55);
        }
        p.z = THREE.MathUtils.clamp(p.z, fCZ - goalHalfW + 0.45, fCZ + goalHalfW - 0.45);
      } else {
        const padX = isActiveCorner ? 0.2 : 1.6;
        const padZ = isActiveThrower ? -0.35 : isActiveCorner ? 0.15 : 1.2;
        p.x = THREE.MathUtils.clamp(p.x, fMinX + padX, fMaxX - padX);
        p.z = THREE.MathUtils.clamp(p.z, fMinZ + padZ, fMaxZ - padZ);
        const mdx = p.x - FOOTBALL_FIELD.markerPoleX;
        const mdz = p.z - FOOTBALL_FIELD.markerPoleZ;
        const mDist = Math.hypot(mdx, mdz);
        if (mDist < 0.72) {
          const inv = 1 / Math.max(mDist, 0.001);
          p.x = FOOTBALL_FIELD.markerPoleX + mdx * inv * 0.72;
          p.z = FOOTBALL_FIELD.markerPoleZ + mdz * inv * 0.72;
        }
      }

      let targetYaw = p.yaw;
      if (isActiveThrower) {
        targetYaw = spotZ < fCZ ? 0 : Math.PI;
      } else if (isActiveCorner) {
        targetYaw = Math.atan2(fCX - p.x, fCZ - p.z);
      } else if (p.kickTimer <= KICK_DUR * 0.25) {
        if (p.role === 'gk' || (faceBall && spd < 1.9)) {
          targetYaw = Math.atan2(ballX - p.x, ballZ - p.z);
        } else if (spd > 0.35) {
          targetYaw = Math.atan2(p.vx, p.vz);
        }
      }
      p.yaw += shortestAngleDiff(p.yaw, targetYaw) * Math.min(1, dt * 10.5);
    }

    // 4. Move referee smoothly along the north midfield diagonal
    const refTX = THREE.MathUtils.clamp(fCX + (ballX - fCX) * 0.58 - 1.5, fMinX + 8, fMaxX - 8);
    const refTZ = THREE.MathUtils.clamp(fMinZ + 5.2 + (ballZ - fCZ) * 0.22, fMinZ + 3.2, fCZ - 4.0);
    const rdx = refTX - refX;
    const rdz = refTZ - refZ;
    const rDist = Math.hypot(rdx, rdz);
    let rSpd = 0;
    if (rDist > 0.5) {
      rSpd = Math.min(3.5, rDist * 1.15);
      refX += (rdx / rDist) * rSpd * dt;
      refZ += (rdz / rDist) * rSpd * dt;
      refPhase += dt * rSpd * 2.4;
    }
    refSpeedSmooth = THREE.MathUtils.damp(refSpeedSmooth, rSpd, 8, dt);
    const refTargetYaw = rDist > 2.2 ? Math.atan2(rdx, rdz) : Math.atan2(ballX - refX, ballZ - refZ);
    refYaw += shortestAngleDiff(refYaw, refTargetYaw) * Math.min(1, dt * 6.5);
  };

  // =========================================================================
  // 7. FULL MULTI-JOINT KINEMATIC POSING (elbows, knees, spine twist, signals)
  // =========================================================================
  const syncVisuals = (elapsed: number, dt: number) => {
    ballMesh.position.set(ballX, ballY, ballZ);
    ballShadow.position.set(ballX, 0.032, ballZ);
    const hFactor = THREE.MathUtils.clamp(1 - (ballY - BALL_R) * 0.14, 0.4, 1.0);
    ballShadow.scale.set(hFactor, 1, hFactor);

    // Update pooled turf/chalk dust puffs
    for (let i = 0; i < dustPool.length; i++) {
      const d = dustPool[i];
      if (!d.mat.visible) continue;
      d.age += dt;
      if (d.age >= d.life) {
        d.mat.visible = false;
        d.mat.opacity = 0;
        continue;
      }
      const u = d.age / d.life;
      d.sprite.position.x += d.vx * dt;
      d.sprite.position.y += d.vy * (1 - u * 0.7) * dt;
      d.sprite.position.z += d.vz * dt;
      const sc = THREE.MathUtils.lerp(d.startScale, d.endScale, u);
      d.sprite.scale.set(sc, sc * 0.72, 1);
      d.mat.opacity = 0.5 * (1 - u) * (1 - u);
    }

    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      const r = p.rig;
      r.root.position.set(p.x, 0, p.z);
      r.root.rotation.y = p.yaw;

      const spd = Math.hypot(p.vx, p.vz);
      const isCelebrating = state === 'goal' && p.team === scoringTeam && (p.index === scorerIdx || p.role === 'mid' || p.role === 'fwd');
      const isConceding = state === 'goal' && p.team !== scoringTeam && p.role !== 'gk';
      const holdingThrow = state === 'throw_in' && p.index === setPieceTakerIdx && Math.hypot(p.x - spotX, p.z - spotZ) < 0.7;

      // Reset chest twist defaults
      r.chest.rotation.set(0, 0, 0);
      r.body.rotation.y = 0;

      if (p.role === 'gk' && p.diveTimer > 0) {
        const u = 1 - p.diveTimer / DIVE_DUR;
        const arc = Math.sin(u * Math.PI);
        r.body.position.y = 0.24 + arc * 0.44;
        r.body.rotation.x = 0.1;
        r.body.rotation.z = -p.diveDir * arc * 1.24;
        r.leftArm.rotation.set(-2.45 * arc, 0, -0.32 * arc);
        r.rightArm.rotation.set(-2.45 * arc, 0, 0.32 * arc);
        r.leftElbow.rotation.x = -0.15;
        r.rightElbow.rotation.x = -0.15;
        r.leftHip.rotation.set(0.16 * arc, 0, -0.18 * arc);
        r.rightHip.rotation.set(-0.22 * arc, 0, 0.18 * arc);
        r.leftKnee.rotation.x = 0.42 * arc;
        r.rightKnee.rotation.x = 0.68 * arc;
        r.headGroup.rotation.y = 0;
        continue;
      }

      if (holdingThrow || p.throwTimer > 0) {
        const snap = p.throwTimer > 0 ? 1 - p.throwTimer / THROW_DUR : 0;
        const armX = p.throwTimer > 0 ? THREE.MathUtils.lerp(-3.05, -0.95, snap) : -2.95 - Math.sin(stateTimer * 3) * 0.12;
        const backLean = p.throwTimer > 0 ? THREE.MathUtils.lerp(-0.28, 0.22, snap) : -0.18;
        r.body.position.y = 0;
        r.body.rotation.set(0.04, 0, 0);
        r.chest.rotation.x = backLean;
        r.leftArm.rotation.set(armX, 0, 0.18);
        r.rightArm.rotation.set(armX, 0, -0.18);
        r.leftElbow.rotation.x = -0.55 * (1 - snap * 0.7);
        r.rightElbow.rotation.x = -0.55 * (1 - snap * 0.7);
        r.leftHip.rotation.set(-0.18, 0, 0);
        r.rightHip.rotation.set(0.18, 0, 0);
        r.leftKnee.rotation.x = 0.2;
        r.rightKnee.rotation.x = 0.18;
        continue;
      }

      if (p.headerTimer > 0) {
        const u = 1 - p.headerTimer / HEADER_DUR;
        const arc = Math.sin(u * Math.PI);
        const snap = u < 0.45 ? -0.32 * (u / 0.45) : THREE.MathUtils.lerp(-0.32, 0.42, (u - 0.45) / 0.55);
        r.body.position.y = arc * 0.48;
        r.body.rotation.set(0.05, 0, 0);
        r.chest.rotation.x = snap;
        r.leftArm.rotation.set(-0.4, 0, -0.68 * arc);
        r.rightArm.rotation.set(-0.4, 0, 0.68 * arc);
        r.leftElbow.rotation.x = -0.65;
        r.rightElbow.rotation.x = -0.65;
        r.leftHip.rotation.set(0.28 * arc, 0, 0);
        r.rightHip.rotation.set(-0.18 * arc, 0, 0);
        r.leftKnee.rotation.x = 0.72 * arc;
        r.rightKnee.rotation.x = 0.58 * arc;
        continue;
      }

      if (p.kickTimer > 0) {
        const u = 1 - p.kickTimer / KICK_DUR;
        const kickHip = p.kickFoot === 1 ? r.rightHip : r.leftHip;
        const kickKnee = p.kickFoot === 1 ? r.rightKnee : r.leftKnee;
        const plantHip = p.kickFoot === 1 ? r.leftHip : r.rightHip;
        const plantKnee = p.kickFoot === 1 ? r.leftKnee : r.rightKnee;

        let hipAng = 0;
        let kneeAng = 0;
        if (u < 0.36) {
          const t = u / 0.36;
          hipAng = 0.9 * t;
          kneeAng = 1.32 * t;
        } else if (u < 0.7) {
          const t = (u - 0.36) / 0.34;
          hipAng = THREE.MathUtils.lerp(0.9, -1.16, t);
          kneeAng = THREE.MathUtils.lerp(1.32, 0.1, t);
        } else {
          const t = (u - 0.7) / 0.3;
          hipAng = THREE.MathUtils.lerp(-1.16, 0, t);
          kneeAng = THREE.MathUtils.lerp(0.1, 0.16, t);
        }
        kickHip.rotation.set(hipAng, 0, 0);
        kickKnee.rotation.x = kneeAng;
        plantHip.rotation.set(-0.22, 0, 0);
        plantKnee.rotation.x = 0.36;

        r.body.position.y = 0.02 + Math.sin(u * Math.PI) * 0.045;
        r.body.rotation.x = u < 0.36 ? 0.16 : 0.04;
        r.body.rotation.z = p.kickFoot * 0.15 * Math.sin(u * Math.PI);
        r.chest.rotation.y = p.kickFoot * (u < 0.45 ? -0.3 : 0.25);
        r.leftArm.rotation.set(-0.55 * p.kickFoot, 0, -0.52);
        r.rightArm.rotation.set(0.55 * p.kickFoot, 0, 0.52);
        r.leftElbow.rotation.x = -0.58;
        r.rightElbow.rotation.x = -0.58;
        continue;
      }

      if (spd > 0.28) {
        const amp = THREE.MathUtils.clamp(spd / 5.4, 0.32, 1.08);
        p.runPhase += dt * Math.min(spd * 2.55, 16.0);
        const sL = Math.sin(p.runPhase);
        const sR = -sL;
        r.leftHip.rotation.set(sL * 0.76 * amp, 0, 0);
        r.rightHip.rotation.set(sR * 0.76 * amp, 0, 0);
        r.leftKnee.rotation.x = (0.18 + 0.72 * Math.max(0, Math.sin(p.runPhase + 0.98))) * amp;
        r.rightKnee.rotation.x = (0.18 + 0.72 * Math.max(0, Math.sin(p.runPhase + Math.PI + 0.98))) * amp;
        r.body.position.y = Math.abs(sL) * 0.072 * amp;
        r.body.rotation.x = 0.12 * amp;
        r.body.rotation.z = sL * 0.036 * amp;
        r.body.rotation.y = -sL * 0.05 * amp;
        r.chest.rotation.y = sL * 0.12 * amp;
        r.chest.rotation.x = 0.08 * amp;

        if (isCelebrating) {
          const wave = Math.sin(elapsed * 9.5 + p.seed) * 0.22;
          r.leftArm.rotation.set(-2.55 + wave, 0, -0.48);
          r.rightArm.rotation.set(-2.55 - wave, 0, 0.48);
          r.leftElbow.rotation.x = -0.25;
          r.rightElbow.rotation.x = -0.25;
        } else if (p.role === 'gk' && state === 'gk_hold' && carrierIdx === p.index) {
          r.leftArm.rotation.set(-0.95, 0, 0.2);
          r.rightArm.rotation.set(-0.95, 0, -0.2);
          r.leftElbow.rotation.x = -0.82;
          r.rightElbow.rotation.x = -0.82;
        } else {
          r.leftArm.rotation.set(-sL * 0.78 * amp - 0.1 * amp, 0, -0.14);
          r.rightArm.rotation.set(-sR * 0.78 * amp - 0.1 * amp, 0, 0.14);
          r.leftElbow.rotation.x = -(0.65 + Math.max(0, sL) * 0.58 * amp);
          r.rightElbow.rotation.x = -(0.65 + Math.max(0, sR) * 0.58 * amp);
        }
      } else if (p.role === 'gk') {
        const bob = Math.sin(elapsed * 4.2 + p.seed) * 0.012;
        r.body.position.y = -0.02 + bob;
        r.body.rotation.set(0.14, 0, 0);
        r.chest.rotation.x = 0.14;
        r.leftHip.rotation.set(-0.46, 0, -0.12);
        r.rightHip.rotation.set(-0.46, 0, 0.12);
        r.leftKnee.rotation.x = 0.44;
        r.rightKnee.rotation.x = 0.44;
        if (state === 'gk_hold' && carrierIdx === p.index) {
          r.leftArm.rotation.set(-0.95, 0, 0.22);
          r.rightArm.rotation.set(-0.95, 0, -0.22);
          r.leftElbow.rotation.x = -0.88;
          r.rightElbow.rotation.x = -0.88;
        } else {
          r.leftArm.rotation.set(-0.58, 0, -0.34);
          r.rightArm.rotation.set(-0.58, 0, 0.34);
          r.leftElbow.rotation.x = -0.68;
          r.rightElbow.rotation.x = -0.68;
        }
      } else {
        const damp = dt > 0 ? Math.min(1, dt * 10) : 1;
        r.leftHip.rotation.x *= 1 - damp;
        r.rightHip.rotation.x *= 1 - damp;
        r.leftHip.rotation.z *= 1 - damp;
        r.rightHip.rotation.z *= 1 - damp;
        r.leftKnee.rotation.x = THREE.MathUtils.lerp(r.leftKnee.rotation.x, 0.1, damp);
        r.rightKnee.rotation.x = THREE.MathUtils.lerp(r.rightKnee.rotation.x, 0.1, damp);
        r.body.position.y = Math.sin(elapsed * 3.1 + p.seed) * 0.012;
        r.body.rotation.x *= 1 - damp;
        r.body.rotation.z *= 1 - damp;
        if (isConceding) {
          // Hands on hips briefly in disappointment
          r.leftArm.rotation.set(-0.18, 0, -0.58);
          r.rightArm.rotation.set(-0.18, 0, 0.58);
          r.leftElbow.rotation.x = -0.82;
          r.rightElbow.rotation.x = -0.82;
          r.chest.rotation.x = 0.1;
        } else {
          r.leftArm.rotation.set(Math.sin(elapsed * 2.1 + p.seed) * 0.05, 0, -0.1);
          r.rightArm.rotation.set(-Math.sin(elapsed * 2.1 + p.seed) * 0.05, 0, 0.1);
          r.leftElbow.rotation.x = -0.26;
          r.rightElbow.rotation.x = -0.26;
        }
      }

      const ballAng = Math.atan2(ballX - p.x, ballZ - p.z);
      const rel = THREE.MathUtils.clamp(shortestAngleDiff(p.yaw, ballAng), -0.65, 0.65);
      r.headGroup.rotation.y = dt > 0 ? THREE.MathUtils.damp(r.headGroup.rotation.y, rel, 9, dt) : rel;
      r.headGroup.rotation.x = isConceding ? 0.18 : 0;
    }

    // Referee pose with real match-official arm signals!
    refRig.root.position.set(refX, 0, refZ);
    refRig.root.rotation.y = refYaw;
    const rAmp = THREE.MathUtils.clamp(refSpeedSmooth / 3.2, 0, 1);
    const rSwing = Math.sin(refPhase) * 0.48 * rAmp;
    refRig.leftHip.rotation.x = rSwing;
    refRig.rightHip.rotation.x = -rSwing;
    refRig.leftKnee.rotation.x = 0.06 + (0.14 + Math.max(0, Math.sin(refPhase + 0.9)) * 0.42) * rAmp;
    refRig.rightKnee.rotation.x = 0.06 + (0.14 + Math.max(0, Math.sin(refPhase + Math.PI + 0.9)) * 0.42) * rAmp;
    refRig.leftArm.rotation.set(-rSwing * 0.72, 0, -0.1);
    refRig.leftElbow.rotation.x = -0.28 - rAmp * 0.45;
    if (state === 'goal' || state === 'corner_kick' || state === 'throw_in' || state === 'goal_kick') {
      // Firm raised right-arm official signal pointing toward center/corner/direction
      refRig.rightArm.rotation.set(state === 'goal' ? -1.45 : -1.25, 0, state === 'goal' ? 0.25 : 0.42);
      refRig.rightElbow.rotation.x = -0.08;
    } else if (state === 'halftime' || state === 'fulltime') {
      refRig.rightArm.rotation.set(-2.35, 0, 0.3);
      refRig.rightElbow.rotation.x = -0.12;
      refRig.leftArm.rotation.set(-2.35, 0, -0.3);
      refRig.leftElbow.rotation.x = -0.12;
    } else {
      refRig.rightArm.rotation.set(rSwing * 0.72, 0, 0.1);
      refRig.rightElbow.rotation.x = -0.28 - rAmp * 0.45;
    }
    refRig.body.position.y = Math.abs(rSwing) * 0.055;

    // Cheering spectators & seated bench substitutes
    const isGoal = state === 'goal';
    for (let i = 0; i < spectators.length; i++) {
      const sp = spectators[i];
      const sr = sp.rig;
      const toBall = Math.atan2(ballX - sr.root.position.x, ballZ - sr.root.position.z);
      sr.headGroup.rotation.y = THREE.MathUtils.clamp(shortestAngleDiff(sp.baseYaw, toBall), -0.78, 0.78);
      const teamCheer = isGoal && (sp.team === undefined || sp.team === scoringTeam);
      if (teamCheer) {
        const hop = Math.abs(Math.sin(elapsed * 8.6 + sp.seed));
        sr.body.position.y = sp.baseBodyY + (sp.seated ? hop * 0.045 : hop * 0.085);
        sr.leftArm.rotation.set(-2.25 + hop * 0.35, 0, -0.32);
        sr.rightArm.rotation.set(-2.25 + hop * 0.35, 0, 0.32);
        sr.leftElbow.rotation.x = -0.25;
        sr.rightElbow.rotation.x = -0.25;
      } else if (sp.seated) {
        sr.body.position.y = sp.baseBodyY + Math.sin(elapsed * 2.0 + sp.seed) * 0.006;
        sr.chest.rotation.x = 0.12;
        sr.leftArm.rotation.set(-0.34, 0, -0.08);
        sr.rightArm.rotation.set(-0.32, 0, 0.08);
        sr.leftElbow.rotation.x = -0.68;
        sr.rightElbow.rotation.x = -0.64;
      } else {
        sr.body.position.y = sp.baseBodyY + Math.sin(elapsed * 2.0 + sp.seed) * 0.008;
        sr.leftArm.rotation.set(Math.sin(elapsed * 1.4 + sp.seed) * 0.05, 0, -0.08);
        sr.rightArm.rotation.set(-Math.sin(elapsed * 1.4 + sp.seed) * 0.05, 0, 0.08);
        sr.leftElbow.rotation.x = -0.24;
        sr.rightElbow.rotation.x = -0.22;
      }
    }

    // Flutter corner flags gently in the breeze
    for (let i = 0; i < cornerFlags.length; i++) {
      const cf = cornerFlags[i];
      const pos = cf.geo.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < pos.count; k++) {
        const u = cf.baseX[k] / cf.width;
        pos.setZ(k, Math.sin(u * 5.2 - elapsed * 4.6 + cf.phase) * 0.065 * u);
      }
      pos.needsUpdate = true;
    }

    // Damped goal-net bulge ripple after a goal
    for (let i = 0; i < netRigs.length; i++) {
      const n = netRigs[i];
      if (n.energy <= 0.001) continue;
      n.energy = Math.max(0, n.energy - dt * 1.25);
      const pos = n.geo.attributes.position as THREE.BufferAttribute;
      const wave = Math.sin((1 - n.energy) * Math.PI * 3.5) * 0.5 + 0.5;
      for (let k = 0; k < pos.count; k++) {
        const lx = n.baseX[k];
        const ly = n.baseY[k];
        const ex = 1 - Math.abs(lx / (n.width * 0.5));
        const ey = 1 - Math.abs(ly / (n.height * 0.5));
        const edgeMask = Math.min(1, ex * 4) * Math.min(1, ey * 4);
        const d = Math.hypot(lx - n.impactU, ly - n.impactV);
        const falloff = Math.exp(-d * d * 0.35);
        const bulge = n.energy * (0.28 * wave + 0.14) * falloff * edgeMask;
        pos.setZ(k, n.outDir * bulge);
      }
      pos.needsUpdate = true;
    }
  };

  // Initialize cleanly at 0-0 / 00:00 and pre-simulate ~0.55s of motion so frame 0 shows crisp athletic strides
  resetMatch();
  for (let s = 0; s < 33; s++) {
    stepPhysics(1 / 60, 0, 0, false, false);
    syncVisuals(0.65 + s / 60, 1 / 60);
  }
  syncScoreboard();

  const update = (elapsed: number, dt: number, userX = 0, userZ = 0, userOnField = false) => {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    if (safeDt <= 0) return;
    stepPhysics(safeDt, userX, userZ, userOnField, true);
    syncVisuals(elapsed, safeDt);
    syncScoreboard();
  };

  const getScoreState = (): FootballScoreState => ({
    red: goals[0],
    blue: goals[1],
    clockSeconds: Math.floor(matchClock),
    half,
    event: activeEvent ? { ...activeEvent } : null,
  });

  const applyTvBrightness = () => {
    if (!tvHasTexture) {
      tvScreenMat.color.setHex(0x0d151d);
      return;
    }
    const gain = 1.04 - tvEveningIntensity * 0.12;
    tvScreenMat.color.setRGB(gain, gain, gain);
  };

  const setEveningGlow = (intensity: number) => {
    tvEveningIntensity = THREE.MathUtils.clamp(intensity, 0, 1);
    sbScreenMat.emissiveIntensity = 0.62 + tvEveningIntensity * 0.65;
    applyTvBrightness();
  };

  const attachLiveTvTexture = (tex: THREE.Texture | null) => {
    tvScreenMat.map = tex;
    tvHasTexture = tex !== null;
    applyTvBrightness();
    tvScreenMat.needsUpdate = true;
  };

  const setLiveTvVisibleForCapture = (visible: boolean) => {
    tvScreenMesh.visible = visible;
    tvOverlayMesh.visible = visible;
  };

  const getBallPosition = (out: THREE.Vector3) => out.set(ballX, ballY, ballZ);

  const getDebugSnapshot = () => {
    let maxActorY = ballY;
    let hasNaN = !Number.isFinite(ballX) || !Number.isFinite(ballY) || !Number.isFinite(ballZ);
    let outOfBounds = 0;
    let poleHits = 0;
    for (const p of players) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.z) || !Number.isFinite(p.yaw)) hasNaN = true;
      maxActorY = Math.max(maxActorY, p.rig.root.position.y + p.rig.body.position.y);
      const isThrower = state === 'throw_in' && p.index === setPieceTakerIdx;
      const zTol = isThrower ? 0.55 : 0.05;
      if (p.x < fMinX || p.x > fMaxX || p.z < fMinZ - zTol || p.z > fMaxZ + zTol) outOfBounds++;
      if (Math.hypot(p.x - FOOTBALL_FIELD.markerPoleX, p.z - FOOTBALL_FIELD.markerPoleZ) < 0.65) {
        poleHits++;
      }
    }
    if (!Number.isFinite(refX) || !Number.isFinite(refZ)) hasNaN = true;
    return {
      playerCount: players.length,
      spectatorCount: spectators.length,
      state,
      ball: [ballX, ballY, ballZ] as [number, number, number],
      goals: [goals[0], goals[1]] as [number, number],
      maxActorY,
      hasNaN,
      outOfBounds,
      poleHits,
    };
  };

  return {
    root,
    update,
    getScoreState,
    getScoreKey,
    setEveningGlow,
    resetMatch,
    attachLiveTvTexture,
    setLiveTvVisibleForCapture,
    getBallPosition,
    getDebugSnapshot,
    dispose: () => {
      if (ownsAssets) h.dispose();
      localMats.forEach((m) => m.dispose());
      localGeos.forEach((g) => g.dispose());
      localTex.forEach((t) => t.dispose());
    },
  };
}
