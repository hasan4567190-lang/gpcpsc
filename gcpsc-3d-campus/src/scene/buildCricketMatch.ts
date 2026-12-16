import * as THREE from 'three';
import { CRICKET_FIELD } from './constants';
import { createHumanAssets, type HumanAssets } from './humanAssets';
import type { BoxCollider } from './helpers';
import type { MaterialLibrary } from './materials';

type CricketPhase = 'ready' | 'runup' | 'delivery' | 'ball_in_play' | 'wicket' | 'return_throw' | 'reset';
type BallOutcome = 'dot' | 'single' | 'two' | 'four' | 'six' | 'wide' | 'bowled' | 'caught';
type CricketRole = 'striker' | 'nonstriker' | 'bowler' | 'keeper' | 'umpire' | 'fielder';

interface CricketActorRig {
  root: THREE.Group;
  body: THREE.Group;
  chest: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  batPivot?: THREE.Group;
  shadow: THREE.Mesh;
}

interface FielderActor {
  rig: CricketActorRig;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  yaw: number;
  phase: number;
  seed: number;
}

interface BailState {
  mesh: THREE.Mesh;
  homeX: number;
  homeY: number;
  homeZ: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  rz: number;
  active: boolean;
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

export interface CricketMatchResult {
  root: THREE.Group;
  update: (elapsed: number, dt: number) => void;
  setEveningGlow: (intensity: number) => void;
  getDebugSnapshot: () => {
    actorCount: number;
    phase: CricketPhase;
    runs: number;
    wickets: number;
    balls: number;
    ball: [number, number, number];
    hasNaN: boolean;
    outOfBounds: boolean;
  };
  dispose: () => void;
}

const BALL_R = 0.068;
const GRAVITY = 15.8;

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

function createPitchTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Base rolled warm clay strip
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#9ea86a');
  grad.addColorStop(0.08, '#c5b07d');
  grad.addColorStop(0.5, '#d1bd8c');
  grad.addColorStop(0.92, '#c5b07d');
  grad.addColorStop(1, '#9ea86a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle rolled soil speckle & vertical roller bands
  const rng = mulberry32(7104);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,235,0.06)' : 'rgba(95,78,42,0.05)';
    ctx.fillRect(18 + i * 36, 0, 36, 512);
  }
  for (let i = 0; i < 900; i++) {
    const x = 14 + rng() * 228;
    const y = rng() * 512;
    const r = 0.8 + rng() * 2.2;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(116,92,50,0.16)' : 'rgba(238,225,186,0.18)';
    ctx.fillRect(x, y, r, r);
  }

  // Natural footmark wear scuffs around both creases & good-length bounce area
  const addScuff = (sx: number, sy: number, rx: number, ry: number, alpha: number) => {
    const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, Math.max(rx, ry));
    sg.addColorStop(0, `rgba(110, 86, 48, ${alpha})`);
    sg.addColorStop(1, 'rgba(110, 86, 48, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx - rx, sy - ry, rx * 2, ry * 2);
  };
  addScuff(128, 38, 28, 22, 0.28);
  addScuff(128, 474, 28, 22, 0.32);
  addScuff(122, 396, 18, 28, 0.16);
  addScuff(136, 118, 18, 28, 0.14);

  // Crisp white painted creases (stumps at stumpHalfZ / (pitchLen/2) = 6.3 / 7.2 = 0.875)
  const drawCreaseEnd = (stumpY: number, dirIn: 1 | -1) => {
    const popY = stumpY + dirIn * 34; // ~0.95m forward of stumps
    const backY = stumpY - dirIn * 24;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    // Bowling crease
    ctx.beginPath();
    ctx.moveTo(42, stumpY);
    ctx.lineTo(214, stumpY);
    ctx.stroke();
    // Popping crease (wider)
    ctx.beginPath();
    ctx.moveTo(18, popY);
    ctx.lineTo(238, popY);
    ctx.stroke();
    // Return creases (left & right)
    for (const rx of [42, 214]) {
      ctx.beginPath();
      ctx.moveTo(rx, popY);
      ctx.lineTo(rx, backY);
      ctx.stroke();
    }
    // Wide guideline ticks
    ctx.lineWidth = 2.5;
    for (const wx of [66, 190]) {
      ctx.beginPath();
      ctx.moveTo(wx, stumpY);
      ctx.lineTo(wx, popY);
      ctx.stroke();
    }
  };
  drawCreaseEnd(32, 1); // north end
  drawCreaseEnd(480, -1); // south end

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(Math.max(maxAnisotropy, 1), 4);
  tex.needsUpdate = true;
  return tex;
}

function createCricketBallTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#9f1a1a';
  ctx.fillRect(0, 0, 128, 64);
  // Subtle leather polish gradient
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(255,140,120,0.22)');
  g.addColorStop(0.5, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(50,0,0,0.28)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 64);
  // Crisp white stitched seam band around equator
  ctx.fillStyle = '#f8f5ec';
  ctx.fillRect(0, 29, 128, 6);
  ctx.fillStyle = '#7c1313';
  ctx.fillRect(0, 31, 128, 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createDustTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(218, 202, 166, 0.8)');
  g.addColorStop(0.55, 'rgba(202, 186, 150, 0.35)');
  g.addColorStop(1, 'rgba(202, 186, 150, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a live, self-sustaining GPCPSC campus cricket match on the open east lawn
 * (rolled clay pitch, creases, oval boundary rope, stumps with flying bails, 9 articulated
 * players using shared HumanAssets, umpire signals, kit bag, and 3D mini scoreboard).
 */
export function buildCricketMatch(
  mats: MaterialLibrary,
  maxAnisotropy = 4,
  colliders?: BoxCollider[],
  sharedAssets?: HumanAssets,
): CricketMatchResult {
  const root = new THREE.Group();
  root.name = 'CampusCricketMatch';

  const ownsAssets = !sharedAssets;
  const h = sharedAssets ?? createHumanAssets(maxAnisotropy);

  const localMats: THREE.Material[] = [];
  const localGeos: THREE.BufferGeometry[] = [];
  const localTex: THREE.Texture[] = [];

  const tMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };
  const tGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeos.push(g);
    return g;
  };
  const tTex = <T extends THREE.Texture | null>(t: T): T => {
    if (t) localTex.push(t);
    return t;
  };
  const std = (color: number, roughness = 0.8, metalness = 0.03, extra?: THREE.MeshStandardMaterialParameters) =>
    tMat(new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }));

  const { cx, cz, rx, rz, pitchLen, pitchW, stumpHalfZ } = CRICKET_FIELD;
  const northStumpZ = cz - stumpHalfZ; // 37.7 (bowler & umpire end)
  const southStumpZ = cz + stumpHalfZ; // 50.3 (striker & keeper end)
  const rng = mulberry32(4644);

  // =========================================================================
  // 1. MATERIALS & SHARED CRICKET GEAR GEOMETRIES
  // =========================================================================
  const whiteShirt = std(0xf4f2ea, 0.82, 0.02, { bumpMap: h.clothBump ?? undefined, bumpScale: 0.002 });
  const whitePant = std(0xebe8de, 0.86, 0.02, { bumpMap: h.clothBump ?? undefined, bumpScale: 0.002 });
  const umpireCoat = std(0xfaf8f2, 0.8, 0.02);
  const batGreen = std(0x184c35, 0.62, 0.08);
  const bowlNavy = std(0x17325c, 0.68, 0.06);
  const padMat = std(0xf7f7f4, 0.58, 0.04);
  const gloveMat = std(0xffffff, 0.56, 0.04);
  const willowMat = std(0xe0c188, 0.56, 0.04);
  const gripMat = std(0x1e293b, 0.88, 0.02);
  const visorMat = std(0x1e242c, 0.4, 0.62);
  const stumpMat = std(0xe5c78a, 0.56, 0.04);
  const bailMat = std(0xc92a2a, 0.44, 0.06);
  const ropeWhite = std(0xf6f8fa, 0.84, 0.02);
  const markerRed = std(0xc92a2a, 0.65, 0.05);
  const kitBagMat = std(0x164733, 0.78, 0.05);

  const pitchTex = tTex(createPitchTexture(maxAnisotropy));
  const pitchMat = tMat(
    new THREE.MeshStandardMaterial({
      color: pitchTex ? 0xffffff : 0xcab584,
      map: pitchTex ?? undefined,
      roughness: 0.94,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const ovalTintMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0x3f8426,
      roughness: 0.96,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    }),
  );
  const ballTex = tTex(createCricketBallTexture());
  const ballMat = tMat(
    new THREE.MeshStandardMaterial({
      color: ballTex ? 0xffffff : 0xa61b1b,
      map: ballTex ?? undefined,
      roughness: 0.28,
      metalness: 0.08,
    }),
  );

  // Cricket gear geometries
  const helmetShellGeo = tGeo(new THREE.SphereGeometry(0.118, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62));
  helmetShellGeo.scale(0.94, 1.06, 1.02);
  const helmetPeakGeo = tGeo(new THREE.BoxGeometry(0.14, 0.016, 0.075));
  const helmetGrilleGeo = tGeo(new THREE.TorusGeometry(0.086, 0.008, 4, 10, Math.PI * 0.78));
  const capCrownGeo = tGeo(new THREE.SphereGeometry(0.112, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.5));
  capCrownGeo.scale(0.92, 1.02, 1.0);
  const capBrimGeo = tGeo(new THREE.BoxGeometry(0.125, 0.012, 0.072));
  const sunHatBrimGeo = tGeo(new THREE.CylinderGeometry(0.21, 0.23, 0.014, 14));
  const padGeo = tGeo(new THREE.BoxGeometry(0.105, 0.42, 0.082));
  const batHandleGeo = tGeo(new THREE.CylinderGeometry(0.016, 0.018, 0.24, 7));
  const batBladeGeo = tGeo(new THREE.BoxGeometry(0.106, 0.56, 0.036));
  const batSpineGeo = tGeo(new THREE.BoxGeometry(0.044, 0.52, 0.022));

  // =========================================================================
  // 2. MOWED OVAL, BOUNDARY ROPE, INNER RING, CLAY PITCH & STUMPS
  // =========================================================================
  const ovalDisc = new THREE.Mesh(tGeo(new THREE.CircleGeometry(1, 44)), ovalTintMat);
  ovalDisc.rotation.x = -Math.PI * 0.5;
  ovalDisc.scale.set(rx + 0.45, rz + 0.45, 1);
  ovalDisc.position.set(cx, 0.012, cz);
  ovalDisc.receiveShadow = true;
  root.add(ovalDisc);

  const boundaryRing = new THREE.Mesh(tGeo(new THREE.RingGeometry(0.986, 1.0, 56)), ropeWhite);
  boundaryRing.rotation.x = -Math.PI * 0.5;
  boundaryRing.scale.set(rx, rz, 1);
  boundaryRing.position.set(cx, 0.024, cz);
  boundaryRing.receiveShadow = true;
  root.add(boundaryRing);

  // 16 alternating red & white low boundary wedge markers around oval perimeter
  const dummy = new THREE.Object3D();
  const wedgeGeo = tGeo(new THREE.BoxGeometry(0.38, 0.085, 0.14));
  const wedgeWhiteInst = new THREE.InstancedMesh(wedgeGeo, ropeWhite, 8);
  const wedgeRedInst = new THREE.InstancedMesh(wedgeGeo, markerRed, 8);
  wedgeWhiteInst.receiveShadow = true;
  wedgeRedInst.receiveShadow = true;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const wx = cx + Math.cos(a) * rx;
    const wz = cz + Math.sin(a) * rz;
    // Tangent direction of ellipse: (-rx sin a, rz cos a)
    dummy.position.set(wx, 0.042, wz);
    dummy.rotation.set(0, Math.atan2(-rx * Math.sin(a), rz * Math.cos(a)) + Math.PI * 0.5, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    if (i % 2 === 0) wedgeWhiteInst.setMatrixAt(i / 2, dummy.matrix);
    else wedgeRedInst.setMatrixAt((i - 1) / 2, dummy.matrix);
  }
  wedgeWhiteInst.instanceMatrix.needsUpdate = true;
  wedgeRedInst.instanceMatrix.needsUpdate = true;
  wedgeWhiteInst.computeBoundingSphere();
  wedgeRedInst.computeBoundingSphere();
  root.add(wedgeWhiteInst, wedgeRedInst);

  // Dashed 30-yard fielding circle dots
  const dotGeo = tGeo(new THREE.CircleGeometry(0.11, 8));
  dotGeo.rotateX(-Math.PI * 0.5);
  const dotCount = 26;
  const dotInst = new THREE.InstancedMesh(dotGeo, ropeWhite, dotCount);
  for (let i = 0; i < dotCount; i++) {
    const a = (i / dotCount) * Math.PI * 2;
    dummy.position.set(cx + Math.cos(a) * 6.2, 0.022, cz + Math.sin(a) * 10.6);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    dotInst.setMatrixAt(i, dummy.matrix);
  }
  dotInst.instanceMatrix.needsUpdate = true;
  dotInst.computeBoundingSphere();
  root.add(dotInst);

  // Rolled clay pitch strip
  const pitchMesh = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(pitchW, pitchLen)), pitchMat);
  pitchMesh.rotation.x = -Math.PI * 0.5;
  pitchMesh.position.set(cx, 0.026, cz);
  pitchMesh.receiveShadow = true;
  root.add(pitchMesh);

  // Stumps (pivoted at ground y = 0 so they tilt cleanly when bowled) & animated bails
  const stumpGeo = tGeo(new THREE.CylinderGeometry(0.021, 0.024, 0.72, 7));
  stumpGeo.translate(0, 0.36, 0);
  const bailGeo = tGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.105, 6));
  bailGeo.rotateZ(Math.PI * 0.5);

  const southStumps: THREE.Mesh[] = [];
  const southBails: BailState[] = [];
  const buildWicket = (wz: number, trackSouth: boolean) => {
    for (const ox of [-0.115, 0, 0.115]) {
      const st = new THREE.Mesh(stumpGeo, stumpMat);
      st.position.set(cx + ox, 0.02, wz);
      st.castShadow = true;
      st.receiveShadow = true;
      root.add(st);
      if (trackSouth) southStumps.push(st);
    }
    for (const bx of [-0.058, 0.058]) {
      const bm = new THREE.Mesh(bailGeo, bailMat);
      bm.position.set(cx + bx, 0.752, wz);
      root.add(bm);
      if (trackSouth) {
        southBails.push({
          mesh: bm,
          homeX: cx + bx,
          homeY: 0.752,
          homeZ: wz,
          vx: 0,
          vy: 0,
          vz: 0,
          rx: 0,
          rz: 0,
          active: false,
        });
      }
    }
  };
  buildWicket(northStumpZ, false);
  buildWicket(southStumpZ, true);

  // =========================================================================
  // 3. COMPACT 3D CRICKET SCOREBOARD & SIDELINE KIT BAG
  // =========================================================================
  const csbX = cx + rx + 0.7; // 57.9 (inside east wall x = 60, facing west -X)
  const csbZ = cz; // 44.0
  const csbGroup = new THREE.Group();
  csbGroup.name = 'CricketScoreboard3D';
  csbGroup.position.set(csbX, 0, csbZ);
  csbGroup.rotation.y = -Math.PI * 0.5;

  const csbCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (csbCanvas) {
    csbCanvas.width = 320;
    csbCanvas.height = 184;
  }
  const csbCtx = csbCanvas ? csbCanvas.getContext('2d') : null;
  const csbTex = csbCanvas ? tTex(new THREE.CanvasTexture(csbCanvas)) : null;
  if (csbTex) {
    csbTex.colorSpace = THREE.SRGBColorSpace;
    csbTex.anisotropy = Math.min(Math.max(maxAnisotropy, 1), 4);
    csbTex.minFilter = THREE.LinearFilter;
    csbTex.magFilter = THREE.LinearFilter;
  }

  const csbFrameMat = std(0x18202a, 0.58, 0.4);
  const csbFootMat = std(0xb8bec6, 0.9, 0.02);
  const csbScreenMat = tMat(
    new THREE.MeshStandardMaterial({
      color: csbTex ? 0xffffff : 0x0d1512,
      map: csbTex ?? undefined,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: csbTex ?? undefined,
      emissiveIntensity: 0.55,
      roughness: 0.36,
      metalness: 0.06,
    }),
  );

  const cFootGeo = tGeo(new THREE.BoxGeometry(0.32, 0.18, 0.32));
  const cPostGeo = tGeo(new THREE.BoxGeometry(0.09, 0.88, 0.1));
  for (const px of [-0.78, 0.78]) {
    const f = new THREE.Mesh(cFootGeo, csbFootMat);
    f.position.set(px, 0.09, 0);
    f.receiveShadow = true;
    csbGroup.add(f);
    const p = new THREE.Mesh(cPostGeo, csbFrameMat);
    p.position.set(px, 0.52, 0);
    p.castShadow = true;
    csbGroup.add(p);
  }
  const cCab = new THREE.Mesh(tGeo(new THREE.BoxGeometry(2.38, 1.38, 0.22)), csbFrameMat);
  cCab.position.set(0, 1.58, 0);
  cCab.castShadow = true;
  cCab.receiveShadow = true;
  csbGroup.add(cCab);
  const cCrown = new THREE.Mesh(tGeo(new THREE.BoxGeometry(2.44, 0.1, 0.26)), batGreen);
  cCrown.position.set(0, 2.31, 0);
  cCrown.castShadow = true;
  csbGroup.add(cCrown);
  const cScr = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(2.16, 1.18)), csbScreenMat);
  cScr.position.set(0, 1.58, 0.114);
  csbGroup.add(cScr);
  root.add(csbGroup);

  if (colliders) {
    colliders.push({
      minX: csbX - 0.2,
      maxX: csbX + 0.2,
      minZ: csbZ - 1.24,
      maxZ: csbZ + 1.24,
      minY: 0,
      maxY: 2.4,
    });
  }

  // Resting cricket kit duffel bag & spare bat cleanly outside northeast boundary rope
  const kitGroup = new THREE.Group();
  kitGroup.position.set(56.2, 0, 29.8);
  kitGroup.rotation.y = 0.42;
  const duffel = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.88, 10)), kitBagMat);
  duffel.rotation.z = Math.PI * 0.5;
  duffel.position.y = 0.22;
  duffel.castShadow = true;
  kitGroup.add(duffel);
  const spareBlade = new THREE.Mesh(batBladeGeo, willowMat);
  spareBlade.position.set(0.08, 0.28, 0.26);
  spareBlade.rotation.set(-0.35, 0.18, 1.28);
  kitGroup.add(spareBlade);
  root.add(kitGroup);

  let lastBoardKey = '';
  const drawCricketBoard = (
    runs: number,
    wickets: number,
    balls: number,
    callout: string,
    tone: 'default' | 'four' | 'six' | 'out' | 'wide',
  ) => {
    const key = `${runs}-${wickets}-${balls}-${callout}`;
    if (key === lastBoardKey || !csbCtx || !csbTex || !csbCanvas) return;
    lastBoardKey = key;
    const W = csbCanvas.width;
    const H = csbCanvas.height;

    csbCtx.fillStyle = '#0d1412';
    csbCtx.fillRect(0, 0, W, H);
    csbCtx.strokeStyle = 'rgba(148,163,184,0.28)';
    csbCtx.lineWidth = 2;
    csbCtx.strokeRect(4, 4, W - 8, H - 8);

    csbCtx.fillStyle = '#184c35';
    csbCtx.fillRect(6, 6, W - 12, 28);
    csbCtx.fillStyle = '#e5c158';
    csbCtx.font = 'bold 13px system-ui, -apple-system, sans-serif';
    csbCtx.textAlign = 'center';
    csbCtx.textBaseline = 'middle';
    csbCtx.fillText('GPCPSC  ·  CRICKET', W * 0.5, 20);

    // Big total runs / wickets
    csbCtx.fillStyle = '#f8fafc';
    csbCtx.font = 'bold 62px ui-monospace, SFMono-Regular, Menlo, monospace';
    csbCtx.fillText(`${runs}/${wickets}`, W * 0.5, 84);

    // Overs readout
    const ov = `${Math.floor(balls / 6)}.${balls % 6}`;
    csbCtx.fillStyle = '#fbbf24';
    csbCtx.font = 'bold 15px ui-monospace, SFMono-Regular, Menlo, monospace';
    csbCtx.fillText(`OVERS  ${ov} / 5.0`, W * 0.5, 128);

    // Callout strip
    const bg =
      tone === 'six'
        ? '#1d4ed8'
        : tone === 'four'
          ? '#15803d'
          : tone === 'out'
            ? '#b91c1c'
            : tone === 'wide'
              ? '#92400e'
              : '#15201c';
    csbCtx.fillStyle = bg;
    csbCtx.fillRect(14, 146, W - 28, 28);
    csbCtx.fillStyle = tone === 'default' ? '#cbd5e1' : '#ffffff';
    csbCtx.font = 'bold 14px system-ui, -apple-system, sans-serif';
    csbCtx.fillText(callout, W * 0.5, 160);

    csbTex.needsUpdate = true;
  };

  // =========================================================================
  // 4. CRICKET BALL & POOLED DUST PUFFS
  // =========================================================================
  const ballMesh = new THREE.Mesh(tGeo(new THREE.SphereGeometry(BALL_R, 12, 10)), ballMat);
  ballMesh.castShadow = true;
  root.add(ballMesh);

  const ballShadow = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(0.32, 0.32)), mats.contactShadow);
  ballShadow.rotation.x = -Math.PI * 0.5;
  ballShadow.position.y = 0.03;
  root.add(ballShadow);

  const dustTex = tTex(createDustTexture());
  const dustPuffs: DustPuff[] = [];
  for (let i = 0; i < 6; i++) {
    const mat = tMat(
      new THREE.SpriteMaterial({
        map: dustTex ?? undefined,
        color: 0xd9caa4,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    root.add(sp);
    dustPuffs.push({ sprite: sp, mat, age: 1, life: 1, vx: 0, vy: 0, vz: 0, startScale: 0.2, endScale: 0.6 });
  }
  let dustCursor = 0;
  const spawnDust = (x: number, y: number, z: number, startS = 0.22, endS = 0.65) => {
    const p = dustPuffs[dustCursor++ % dustPuffs.length];
    p.sprite.position.set(x, y, z);
    p.sprite.scale.set(startS, startS, 1);
    p.sprite.visible = true;
    p.mat.opacity = 0.6;
    p.age = 0;
    p.life = 0.42;
    p.vx = (rng() - 0.5) * 0.4;
    p.vy = 0.42 + rng() * 0.2;
    p.vz = (rng() - 0.5) * 0.4;
    p.startScale = startS;
    p.endScale = endS;
  };

  // =========================================================================
  // 5. LIGHTWEIGHT ARTICULATED CRICKET ACTOR BUILDER (shared HumanAssets!)
  // =========================================================================
  const put = (
    parent: THREE.Object3D,
    g: THREE.BufferGeometry,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    cast = false,
  ) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const createCricketActor = (role: CricketRole, variant: number, scale = 0.98): CricketActorRig => {
    const isBat = role === 'striker' || role === 'nonstriker';
    const isKeeper = role === 'keeper';
    const isUmpire = role === 'umpire';
    const hasPads = isBat || isKeeper;
    const hasHelmet = isBat || isKeeper;
    const hasGloves = isBat || isKeeper;
    const skinMat = h.skinMats[variant % h.skinMats.length];
    const shirtMat = isUmpire ? umpireCoat : whiteShirt;
    const pantMat = isUmpire ? h.navyPant : whitePant;
    const accentMat = isBat ? batGreen : bowlNavy;

    const pRoot = new THREE.Group();
    const shadow = new THREE.Mesh(h.shadowGeo, mats.contactShadow);
    shadow.position.y = 0.032;
    shadow.scale.setScalar(0.84);
    pRoot.add(shadow);

    const body = new THREE.Group();
    pRoot.add(body);

    put(body, h.pelvisGeo, pantMat, 0, 0.84, 0, false);

    const chest = new THREE.Group();
    chest.position.set(0, 1.12, 0);
    body.add(chest);
    put(chest, h.torsoMaleGeo, shirtMat, 0, 0, 0, true);
    put(chest, h.collarBaseGeo, isUmpire ? umpireCoat : accentMat, 0, 0.224, 0, false);
    put(chest, h.neckGeo, skinMat, 0, 0.258, 0, false);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.402, 0.005);
    chest.add(headGroup);
    h.addHead(headGroup, {
      toneIdx: variant,
      gender: isUmpire ? 'adult_m' : 'male',
      hairMatIdx: variant % h.hairMats.length,
      hairStyle: variant % 3,
      glasses: isUmpire,
    });

    if (hasHelmet) {
      const sh = put(headGroup, helmetShellGeo, accentMat, 0, 0.016, -0.01, false);
      sh.rotation.x = -0.14;
      const pk = put(headGroup, helmetPeakGeo, accentMat, 0, 0.052, 0.112, false);
      pk.rotation.x = 0.14;
      const gr = put(headGroup, helmetGrilleGeo, visorMat, 0, -0.018, 0.048, false);
      gr.rotation.set(Math.PI * 0.48, 0, -Math.PI * 0.11);
    } else if (isUmpire) {
      const cr = put(headGroup, capCrownGeo, umpireCoat, 0, 0.04, -0.005, false);
      cr.scale.setScalar(1.06);
      put(headGroup, sunHatBrimGeo, umpireCoat, 0, 0.058, -0.002, false);
    } else if (role === 'fielder' && variant % 2 === 0) {
      const cr = put(headGroup, capCrownGeo, bowlNavy, 0, 0.022, -0.008, false);
      cr.rotation.x = -0.18;
      const br = put(headGroup, capBrimGeo, bowlNavy, 0, 0.056, 0.102, false);
      br.rotation.x = 0.1;
    }

    const buildArm = (sx: -1 | 1) => {
      const arm = new THREE.Group();
      arm.position.set(sx * 0.195, 0.165, 0);
      chest.add(arm);
      put(arm, h.shoulderGeo, shirtMat, 0, -0.01, 0, false);
      put(arm, h.sleeveShortGeo, shirtMat, 0, -0.075, 0, true);
      put(arm, h.upperArmGeo, skinMat, 0, -0.19, 0, true);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.255, 0);
      arm.add(elbow);
      put(elbow, isUmpire ? h.forearmLongGeo : h.forearmGeo, isUmpire ? shirtMat : skinMat, 0, -0.115, 0, true);
      put(elbow, hasGloves ? h.gloveGeo : h.handPalmGeo, hasGloves ? gloveMat : skinMat, 0, -0.245, 0.005, false);
      return { arm, elbow };
    };
    const lA = buildArm(-1);
    const rA = buildArm(1);

    let batPivot: THREE.Group | undefined;
    if (isBat) {
      batPivot = new THREE.Group();
      batPivot.position.set(-0.02, -0.24, 0.04);
      rA.elbow.add(batPivot);
      put(batPivot, batHandleGeo, gripMat, 0, -0.1, 0, false);
      put(batPivot, batBladeGeo, willowMat, 0, -0.49, 0, true);
      put(batPivot, batSpineGeo, willowMat, 0, -0.49, -0.022, false);
    }

    const buildLeg = (sx: -1 | 1) => {
      const hip = new THREE.Group();
      hip.position.set(sx * 0.088, 0.8, 0);
      body.add(hip);
      put(hip, h.thighPantGeo, pantMat, 0, -0.185, 0, true);

      const knee = new THREE.Group();
      knee.position.set(0, -0.37, 0);
      hip.add(knee);
      put(knee, h.shinPantGeo, pantMat, 0, -0.175, 0, true);
      if (hasPads) {
        put(knee, padGeo, padMat, 0, -0.18, 0.028, false);
      }
      // Clean white sports shoes (dark shoes for umpire) seated strictly at y = -0.43 -> world 0.000
      h.addShoe(knee, -0.43, 0, isUmpire ? h.shoeDark : h.shoeSole, h.shoeSole);
      return { hip, knee };
    };
    const lL = buildLeg(-1);
    const rL = buildLeg(1);

    pRoot.scale.setScalar(scale);
    root.add(pRoot);
    return {
      root: pRoot,
      body,
      chest,
      headGroup,
      leftArm: lA.arm,
      rightArm: rA.arm,
      leftElbow: lA.elbow,
      rightElbow: rA.elbow,
      leftHip: lL.hip,
      rightHip: rL.hip,
      leftKnee: lL.knee,
      rightKnee: rL.knee,
      batPivot,
      shadow,
    };
  };

  const striker = createCricketActor('striker', 0, 1.0);
  const nonStriker = createCricketActor('nonstriker', 2, 0.98);
  const bowler = createCricketActor('bowler', 4, 1.02);
  const keeper = createCricketActor('keeper', 1, 0.96);
  const umpire = createCricketActor('umpire', 3, 1.04);

  const fielderHomes: [number, number][] = [
    [cx - 7.1, cz + 1.2], // cover (west)
    [cx - 5.1, cz - 8.4], // mid-off (northwest)
    [cx + 5.2, cz - 7.8], // mid-on (northeast)
    [cx + 7.2, cz + 3.0], // mid-wicket (east)
  ];
  const fielders: FielderActor[] = fielderHomes.map(([hx, hz], i) => {
    const rig = createCricketActor('fielder', 5 + i, 0.95 + (i % 2) * 0.04);
    const yaw = Math.atan2(cx - hx, southStumpZ - hz);
    rig.root.position.set(hx, 0, hz);
    rig.root.rotation.y = yaw;
    return { rig, homeX: hx, homeZ: hz, x: hx, z: hz, yaw, phase: i * 1.4, seed: i * 2.1 + 0.5 };
  });

  // Static anchor positions
  const bowlerMarkZ = northStumpZ - 7.4; // 30.3
  const bowlerReleaseZ = northStumpZ - 0.1; // 37.6
  const strikerCreaseZ = southStumpZ - 0.95; // 49.35
  const nonStrikerCreaseZ = northStumpZ + 0.95; // 38.65
  const keeperZ = southStumpZ + 2.85; // 53.15
  const umpireZ = northStumpZ - 1.75; // 35.95

  umpire.root.position.set(cx, 0, umpireZ);
  umpire.root.rotation.y = 0; // faces +Z toward striker
  keeper.root.position.set(cx + 0.12, 0, keeperZ);
  keeper.root.rotation.y = Math.PI; // faces -Z toward bowler

  // =========================================================================
  // 6. SIMULATION STATE & POSE HELPERS
  // =========================================================================
  let phase: CricketPhase = 'ready';
  let phaseTimer = 0;
  let outcome: BallOutcome = 'single';
  let runs = 0;
  let wickets = 0;
  let balls = 0;
  let callout = 'EAST CAMPUS OVAL';
  let calloutTone: 'default' | 'four' | 'six' | 'out' | 'wide' = 'default';
  let umpireSignal: 'none' | 'four' | 'six' | 'out' | 'wide' = 'none';

  let bowlerX = cx + 0.36;
  let bowlerZ = bowlerMarkZ;
  let bowlerPhase = 0;
  let keeperX = cx + 0.12;
  let strikerZ = strikerCreaseZ;
  let nonStrikerZ = nonStrikerCreaseZ;
  let strikerPhase = 0;
  let batSwingT = 0;
  let shotDirX = 0;
  let shotDirZ = -1;
  let chaserIdx = 0;
  let ballBouncedPitch = false;
  let ballBouncedOutfield = false;
  let ballHitBoundary = false;
  let boundaryHitTime = 0;
  let deliveryLineX = 0;
  let runTrips = 0;
  let runsCompleted = 0;

  let ballX = bowlerX;
  let ballY = 1.15;
  let ballZ = bowlerZ;
  let ballVX = 0;
  let ballVY = 0;
  let ballVZ = 0;

  const resetStumps = () => {
    const xs = [-0.115, 0, 0.115];
    for (let i = 0; i < southStumps.length; i++) {
      southStumps[i].position.set(cx + xs[i], 0.02, southStumpZ);
      southStumps[i].rotation.set(0, 0, 0);
    }
    for (const b of southBails) {
      b.active = false;
      b.mesh.position.set(b.homeX, b.homeY, b.homeZ);
      b.mesh.rotation.set(0, 0, 0);
    }
  };

  const triggerBowled = () => {
    // Tilt off & middle stumps dramatically back toward keeper (+Z)
    southStumps[1].rotation.set(0.55, 0, -0.18);
    southStumps[2].rotation.set(0.72, 0, 0.24);
    southBails[0].active = true;
    southBails[0].vx = -1.6 - rng() * 0.8;
    southBails[0].vy = 3.2 + rng() * 0.9;
    southBails[0].vz = 2.8 + rng() * 1.1;
    southBails[0].rx = 11;
    southBails[0].rz = -8;
    southBails[1].active = true;
    southBails[1].vx = 1.9 + rng() * 0.8;
    southBails[1].vy = 3.6 + rng() * 0.9;
    southBails[1].vz = 3.2 + rng() * 1.1;
    southBails[1].rx = -13;
    southBails[1].rz = 9;
    spawnDust(cx, 0.08, southStumpZ, 0.25, 0.72);
  };

  const pickNextOutcome = (): BallOutcome => {
    const r = rng();
    if (r < 0.22) return 'dot';
    if (r < 0.46) return 'single';
    if (r < 0.62) return 'two';
    if (r < 0.76) return 'four';
    if (r < 0.86) return 'six';
    if (r < 0.91) return 'wide';
    if (r < 0.96) return 'bowled';
    return 'caught';
  };

  const startDeliveryCycle = () => {
    if (balls >= 30 || wickets >= 10) {
      runs = 0;
      wickets = 0;
      balls = 0;
      callout = 'NEW INNINGS';
      calloutTone = 'default';
    }
    phase = 'ready';
    phaseTimer = 0;
    outcome = pickNextOutcome();
    umpireSignal = 'none';
    batSwingT = 0;
    ballBouncedPitch = false;
    ballBouncedOutfield = false;
    ballHitBoundary = false;
    runsCompleted = 0;
    runTrips = outcome === 'single' ? 1 : outcome === 'two' ? 2 : 0;
    deliveryLineX = outcome === 'wide' ? (rng() > 0.5 ? 0.78 : -0.78) : (rng() - 0.5) * 0.16;
    bowlerX = cx + 0.36;
    bowlerZ = bowlerMarkZ;
    strikerZ = strikerCreaseZ;
    nonStrikerZ = nonStrikerCreaseZ;
    keeperX = cx + 0.12;
    resetStumps();
  };

  const launchShot = () => {
    // Pick shot target direction based on outcome
    if (outcome === 'dot') {
      chaserIdx = Math.floor(rng() * fielders.length);
      const f = fielders[chaserIdx];
      shotDirX = f.homeX - cx;
      shotDirZ = f.homeZ - strikerCreaseZ;
      const len = Math.hypot(shotDirX, shotDirZ) || 1;
      shotDirX /= len;
      shotDirZ /= len;
      const spd = 7.8 + rng() * 1.4;
      ballVX = shotDirX * spd;
      ballVZ = shotDirZ * spd;
      ballVY = 1.4;
      callout = 'DOT BALL';
      calloutTone = 'default';
    } else if (outcome === 'single' || outcome === 'two') {
      // Punch into a gap between fielders
      const gaps: [number, number, number][] = [
        [cx - 8.8, cz - 3.6, 0],
        [cx - 6.8, cz + 7.2, 0],
        [cx + 8.6, cz - 2.4, 3],
        [cx + 6.4, cz + 8.0, 3],
        [cx - 2.0, cz - 14.5, 1],
        [cx + 2.4, cz - 14.0, 2],
      ];
      const [gx, gz, fi] = gaps[Math.floor(rng() * gaps.length)];
      chaserIdx = fi;
      shotDirX = gx - cx;
      shotDirZ = gz - strikerCreaseZ;
      const len = Math.hypot(shotDirX, shotDirZ) || 1;
      shotDirX /= len;
      shotDirZ /= len;
      const spd = outcome === 'two' ? 12.2 : 9.8;
      ballVX = shotDirX * spd;
      ballVZ = shotDirZ * spd;
      ballVY = 2.1 + rng() * 1.0;
    } else if (outcome === 'four' || outcome === 'six') {
      const ang =
        outcome === 'four'
          ? -Math.PI * 0.5 + (rng() > 0.5 ? 1 : -1) * (0.28 + rng() * 0.62)
          : -Math.PI * 0.5 + (rng() - 0.5) * 0.92;
      shotDirX = Math.cos(ang);
      shotDirZ = Math.sin(ang);
      const ox = (ballX - cx) / rx;
      const oz = (ballZ - cz) / rz;
      const vx = shotDirX / rx;
      const vz = shotDirZ / rz;
      const a = vx * vx + vz * vz;
      const b = 2 * (ox * vx + oz * vz);
      const c = ox * ox + oz * oz - 1;
      const toEdge = a > 1e-6 ? Math.max(8, (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a)) : rx;
      if (outcome === 'four') {
        chaserIdx = shotDirX < 0 ? 0 : 3;
        ballVY = 2.6;
        const spd = Math.max(16.0, (toEdge + 3.2) / 0.88);
        ballVX = shotDirX * spd;
        ballVZ = shotDirZ * spd;
      } else {
        chaserIdx = shotDirX < 0 ? 1 : 2;
        ballVY = 11.8;
        const tFlight =
          (ballVY + Math.sqrt(ballVY * ballVY + 2 * GRAVITY * Math.max(0, ballY - BALL_R))) / GRAVITY;
        const spd = (toEdge + 1.6) / tFlight;
        ballVX = shotDirX * spd;
        ballVZ = shotDirZ * spd;
      }
    } else if (outcome === 'caught') {
      chaserIdx = Math.floor(rng() * fielders.length);
      const f = fielders[chaserIdx];
      const flight = 1.05;
      ballVX = (f.homeX - cx) / flight;
      ballVZ = (f.homeZ - strikerCreaseZ) / flight;
      ballVY = (1.15 - ballY + 0.5 * GRAVITY * flight * flight) / flight;
      shotDirX = ballVX;
      shotDirZ = ballVZ;
      const len = Math.hypot(shotDirX, shotDirZ) || 1;
      shotDirX /= len;
      shotDirZ /= len;
    }
    spawnDust(ballX, 0.35, ballZ, 0.14, 0.38);
  };

  const startReturnThrow = (fromX: number, fromZ: number) => {
    phase = 'return_throw';
    phaseTimer = 0;
    const dist = Math.hypot(keeperX - fromX, keeperZ - fromZ);
    const flight = THREE.MathUtils.clamp(dist / 17.5, 0.48, 0.95);
    ballX = fromX;
    ballY = 1.25;
    ballZ = fromZ;
    ballVX = (keeperX - fromX) / flight;
    ballVZ = (keeperZ - fromZ) / flight;
    ballVY = (0.95 - ballY + 0.5 * GRAVITY * flight * flight) / flight;
  };

  const applyRunPose = (rig: CricketActorRig, p: number, amp: number) => {
    const sL = Math.sin(p);
    const sR = -sL;
    rig.body.position.y = Math.abs(sL) * 0.055 * amp;
    rig.body.rotation.set(0.1 * amp, -sL * 0.05 * amp, sL * 0.025 * amp);
    rig.chest.rotation.set(0.05 * amp, sL * 0.1 * amp, 0);
    rig.leftHip.rotation.set(sL * 0.65 * amp, 0, 0);
    rig.rightHip.rotation.set(sR * 0.65 * amp, 0, 0);
    rig.leftKnee.rotation.x = 0.06 + Math.max(0, Math.sin(p + 1.0)) * 0.78 * amp;
    rig.rightKnee.rotation.x = 0.06 + Math.max(0, Math.sin(p + Math.PI + 1.0)) * 0.78 * amp;
    rig.leftArm.rotation.set(-sL * 0.68 * amp, 0, -0.12);
    rig.rightArm.rotation.set(-sR * 0.68 * amp, 0, 0.12);
    rig.leftElbow.rotation.x = -0.72 * amp - 0.15;
    rig.rightElbow.rotation.x = -0.72 * amp - 0.15;
  };

  const applyCrouchPose = (rig: CricketActorRig, elapsed: number, seed: number, depth = 1) => {
    const bob = Math.sin(elapsed * 3.8 + seed) * 0.01;
    // Balanced hip/knee angles keep white shoes planted flush at y ≈ 0
    rig.body.position.y = -0.02 * depth + bob;
    rig.body.rotation.set(0.15 * depth, 0, 0);
    rig.chest.rotation.set(0.18 * depth, 0, 0);
    rig.leftHip.rotation.set(-0.46 * depth, 0, -0.11);
    rig.rightHip.rotation.set(-0.46 * depth, 0, 0.11);
    rig.leftKnee.rotation.x = 0.42 * depth;
    rig.rightKnee.rotation.x = 0.42 * depth;
    rig.leftArm.rotation.set(-0.55 * depth, 0, -0.18);
    rig.rightArm.rotation.set(-0.55 * depth, 0, 0.18);
    rig.leftElbow.rotation.x = -0.62 * depth;
    rig.rightElbow.rotation.x = -0.62 * depth;
  };

  const stepPhysics = (dt: number) => {
    phaseTimer += dt;

    if (phase === 'ready') {
      ballX = bowlerX + 0.16;
      ballY = 1.06;
      ballZ = bowlerZ + 0.08;
      if (phaseTimer >= 0.75) {
        phase = 'runup';
        phaseTimer = 0;
      }
    } else if (phase === 'runup') {
      const dur = 1.25;
      const u = Math.min(1, phaseTimer / dur);
      const eased = u * u * (1.8 - 0.8 * u);
      bowlerZ = THREE.MathUtils.lerp(bowlerMarkZ, bowlerReleaseZ, eased);
      bowlerPhase += dt * (7.5 + u * 5.5);
      // Non-striker backs up slightly toward striker end
      nonStrikerZ = THREE.MathUtils.lerp(nonStrikerCreaseZ, nonStrikerCreaseZ + 1.1, u);
      // Keep ball in bowler's right hand during windmill windup
      const armAng = u > 0.72 ? ((u - 0.72) / 0.28) * Math.PI * 1.45 : Math.sin(bowlerPhase) * 0.6;
      ballX = bowlerX + 0.22;
      ballY = 1.32 + Math.sin(armAng) * 0.56;
      ballZ = bowlerZ + Math.cos(armAng) * 0.28;
      if (phaseTimer >= dur) {
        phase = 'delivery';
        phaseTimer = 0;
        // Release ball toward pitch bounce spot (good length ~46.5)
        const bounceZ = southStumpZ - 3.6;
        const tBounce = 0.4;
        ballX = cx + 0.28;
        ballY = 1.88;
        ballZ = bowlerReleaseZ + 0.2;
        const targetBounceX = cx + deliveryLineX * 0.82;
        ballVX = (targetBounceX - ballX) / tBounce;
        ballVZ = (bounceZ - ballZ) / tBounce;
        ballVY = (BALL_R - ballY + 0.5 * GRAVITY * tBounce * tBounce) / tBounce;
      }
    } else if (phase === 'delivery') {
      // Bowler gentle follow-through stride down side of pitch
      bowlerZ = Math.min(northStumpZ + 2.4, bowlerZ + dt * 3.1 * Math.max(0, 1 - phaseTimer * 1.4));
      bowlerPhase += dt * 7.0;
      ballVY -= GRAVITY * dt;
      ballX += ballVX * dt;
      ballY += ballVY * dt;
      ballZ += ballVZ * dt;

      if (ballY <= BALL_R && !ballBouncedPitch) {
        ballY = BALL_R;
        ballBouncedPitch = true;
        ballVY = outcome === 'bowled' ? 3.2 : 4.4;
        // Slight seam toward final line
        const remZ = Math.max(0.5, strikerCreaseZ - ballZ);
        const remT = remZ / Math.max(ballVZ, 4);
        ballVX = (cx + deliveryLineX - ballX) / remT;
        spawnDust(ballX, 0.06, ballZ, 0.16, 0.45);
      }

      if (ballZ >= strikerCreaseZ - 0.12) {
        if (outcome === 'bowled') {
          batSwingT = 0.01;
          if (ballZ >= southStumpZ - 0.08) {
            phase = 'wicket';
            phaseTimer = 0;
            wickets++;
            balls++;
            callout = 'BOWLED!';
            calloutTone = 'out';
            umpireSignal = 'out';
            triggerBowled();
            ballVX *= 0.35;
            ballVZ *= 0.28;
            ballVY = 1.8;
          }
        } else if (outcome === 'wide') {
          keeperX = THREE.MathUtils.lerp(keeperX, ballX, dt * 10);
          if (ballZ >= keeperZ - 0.15) {
            runs += 1;
            callout = 'WIDE  +1';
            calloutTone = 'wide';
            umpireSignal = 'wide';
            phase = 'reset';
            phaseTimer = 0;
            ballX = keeperX;
            ballY = 0.9;
            ballZ = keeperZ - 0.2;
          }
        } else {
          phase = 'ball_in_play';
          phaseTimer = 0;
          batSwingT = 0.01;
          launchShot();
        }
      }
    } else if (phase === 'ball_in_play') {
      batSwingT = Math.min(1, batSwingT + dt * 2.8);
      ballVY -= GRAVITY * dt;
      ballX += ballVX * dt;
      ballY += ballVY * dt;
      ballZ += ballVZ * dt;

      if (ballY <= BALL_R) {
        ballY = BALL_R;
        if (!ballBouncedOutfield && Math.abs(ballVY) > 2.2) {
          ballBouncedOutfield = true;
          spawnDust(ballX, 0.05, ballZ, 0.18, 0.5);
        }
        ballVY = Math.abs(ballVY) > 1.2 ? -ballVY * 0.42 : 0;
        const fric = Math.exp((ballHitBoundary ? -4.8 : -1.45) * dt);
        ballVX *= fric;
        ballVZ *= fric;
      }

      // Batsmen sprint between wickets on single / two
      if (runTrips > 0 && runsCompleted < runTrips && phaseTimer > 0.22) {
        const speed = 5.4;
        const even = runsCompleted % 2 === 0;
        const targetS = even ? nonStrikerCreaseZ : strikerCreaseZ;
        const targetN = even ? strikerCreaseZ : nonStrikerCreaseZ;
        const ds = targetS - strikerZ;
        const dn = targetN - nonStrikerZ;
        strikerZ += Math.sign(ds) * Math.min(Math.abs(ds), speed * dt);
        nonStrikerZ += Math.sign(dn) * Math.min(Math.abs(dn), speed * dt);
        strikerPhase += dt * 12.2;
        if (Math.abs(targetS - strikerZ) < 0.08) {
          runsCompleted++;
          runs++;
          callout = runsCompleted === 1 ? '1 RUN' : `${runsCompleted} RUNS`;
          calloutTone = 'default';
        }
      }

      // Nearest fielder chases ball cleanly inside oval
      const chaser = fielders[chaserIdx];
      const dx = ballX - chaser.x;
      const dz = ballZ - chaser.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.38) {
        const fSpd = outcome === 'four' ? 5.6 : 6.4;
        chaser.x = THREE.MathUtils.clamp(chaser.x + (dx / dist) * Math.min(dist, fSpd * dt), cx - rx + 0.5, cx + rx - 0.5);
        chaser.z = THREE.MathUtils.clamp(chaser.z + (dz / dist) * Math.min(dist, fSpd * dt), cz - rz + 0.5, cz + rz - 0.5);
        chaser.yaw += shortestAngleDiff(chaser.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 10);
        chaser.phase += dt * 11.5;
      }

      const normR = Math.hypot((ballX - cx) / rx, (ballZ - cz) / rz);
      if (outcome === 'caught' && ((phaseTimer >= 0.85 && dist < 1.35) || phaseTimer >= 2.2)) {
        phase = 'wicket';
        phaseTimer = 0;
        wickets++;
        balls++;
        callout = 'CAUGHT!';
        calloutTone = 'out';
        umpireSignal = 'out';
        ballX = chaser.x;
        ballY = 1.25;
        ballZ = chaser.z;
        ballVX = 0;
        ballVY = 0;
        ballVZ = 0;
      } else if ((outcome === 'four' || outcome === 'six') && (normR >= 1.0 || phaseTimer >= 2.8) && !ballHitBoundary) {
        ballHitBoundary = true;
        boundaryHitTime = phaseTimer;
        balls++;
        const add = outcome === 'six' ? 6 : 4;
        runs += add;
        callout = outcome === 'six' ? 'SIX!  +6' : 'FOUR!  +4';
        calloutTone = outcome === 'six' ? 'six' : 'four';
        umpireSignal = outcome === 'six' ? 'six' : 'four';
      } else if (ballHitBoundary && phaseTimer >= Math.max(1.85, boundaryHitTime + 0.7)) {
        // Clamp ball softly inside outer margin during boundary celebration then return
        ballX = THREE.MathUtils.clamp(ballX, cx - rx - 1.5, cx + rx + 0.8);
        ballZ = THREE.MathUtils.clamp(ballZ, cz - rz - 1.5, cz + rz + 1.5);
        startReturnThrow(chaser.x, chaser.z);
      } else if (
        ((outcome === 'dot' || outcome === 'single' || outcome === 'two') &&
          ((dist < 0.7 && ballY < 1.35 && runsCompleted >= runTrips && phaseTimer > 0.55) || phaseTimer >= 3.2)) ||
        phaseTimer >= 3.8
      ) {
        if (runsCompleted < runTrips) {
          runs += runTrips - runsCompleted;
          runsCompleted = runTrips;
          callout = runTrips === 1 ? '1 RUN' : `${runTrips} RUNS`;
        }
        balls++;
        startReturnThrow(chaser.x, chaser.z);
      }
      // Keep flying ball within east lawn bounds
      ballX = THREE.MathUtils.clamp(ballX, 32.0, 58.8);
      ballZ = THREE.MathUtils.clamp(ballZ, 19.0, 69.0);
    } else if (phase === 'wicket') {
      batSwingT = Math.min(1, batSwingT + dt * 2.5);
      // Animate flying bails on bowled
      for (const b of southBails) {
        if (!b.active) continue;
        b.vy -= GRAVITY * dt;
        b.mesh.position.x += b.vx * dt;
        b.mesh.position.y += b.vy * dt;
        b.mesh.position.z += b.vz * dt;
        b.mesh.rotation.x += b.rx * dt;
        b.mesh.rotation.z += b.rz * dt;
        if (b.mesh.position.y < 0.04) {
          b.mesh.position.y = 0.04;
          b.vy = -b.vy * 0.25;
          b.vx *= 0.6;
          b.vz *= 0.6;
          b.rx *= 0.5;
          b.rz *= 0.5;
        }
      }
      if (phaseTimer >= 1.9) {
        phase = 'reset';
        phaseTimer = 0;
      }
    } else if (phase === 'return_throw') {
      ballVY -= GRAVITY * dt;
      ballX += ballVX * dt;
      ballY += ballVY * dt;
      ballZ += ballVZ * dt;
      if (ballY < BALL_R) {
        ballY = BALL_R;
        ballVY = -ballVY * 0.3;
      }
      if (Math.hypot(ballX - keeperX, ballZ - keeperZ) < 0.85 || phaseTimer >= 1.1) {
        ballX = keeperX;
        ballY = 0.96;
        ballZ = keeperZ - 0.15;
        phase = 'reset';
        phaseTimer = 0;
      }
    } else if (phase === 'reset') {
      // Jog bowler & fielders smoothly back to their marks
      bowlerZ = THREE.MathUtils.lerp(bowlerZ, bowlerMarkZ, Math.min(1, dt * 3.8));
      bowlerPhase += dt * 7.0;
      strikerZ = THREE.MathUtils.lerp(strikerZ, strikerCreaseZ, Math.min(1, dt * 4.5));
      nonStrikerZ = THREE.MathUtils.lerp(nonStrikerZ, nonStrikerCreaseZ, Math.min(1, dt * 4.5));
      keeperX = THREE.MathUtils.lerp(keeperX, cx + 0.12, Math.min(1, dt * 5));
      for (const f of fielders) {
        const dx = f.homeX - f.x;
        const dz = f.homeZ - f.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.08) {
          f.x += (dx / d) * Math.min(d, 4.8 * dt);
          f.z += (dz / d) * Math.min(d, 4.8 * dt);
          f.yaw += shortestAngleDiff(f.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
          f.phase += dt * 8.5;
        }
      }
      if (phaseTimer >= 1.05) {
        startDeliveryCycle();
      }
    }

    // Update pooled dust puffs
    for (const p of dustPuffs) {
      if (!p.sprite.visible) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.sprite.visible = false;
        continue;
      }
      const u = p.age / p.life;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const sc = THREE.MathUtils.lerp(p.startScale, p.endScale, u);
      p.sprite.scale.set(sc, sc, 1);
      p.mat.opacity = (1 - u) * 0.56;
    }
  };

  const syncVisuals = (elapsed: number, dt: number) => {
    // Ball & ground shadow
    ballMesh.position.set(ballX, Math.max(BALL_R, ballY), ballZ);
    ballMesh.rotation.x += ballVZ * dt * 8;
    ballMesh.rotation.z -= ballVX * dt * 8;
    const hScale = Math.max(0.45, 1 - Math.max(0, ballY - BALL_R) * 0.08);
    ballShadow.position.set(ballX, 0.03, ballZ);
    ballShadow.scale.setScalar(hScale);

    // Bowler pose & windmill delivery arm
    bowler.root.position.set(bowlerX, 0, bowlerZ);
    const joggingBack = phase === 'reset' && bowlerZ > bowlerMarkZ + 0.25;
    bowler.root.rotation.y = joggingBack ? Math.PI : 0;
    if (phase === 'runup') {
      const u = Math.min(1, phaseTimer / 1.25);
      applyRunPose(bowler, bowlerPhase, 0.55 + u * 0.5);
      if (u > 0.65) {
        const w = (u - 0.65) / 0.35;
        bowler.rightArm.rotation.set(-w * Math.PI * 1.9, 0, 0.14);
        bowler.rightElbow.rotation.x = -0.08;
        bowler.leftArm.rotation.set(-1.35 + w * 1.1, 0, -0.2);
      }
    } else if (phase === 'delivery') {
      applyRunPose(bowler, bowlerPhase, Math.max(0.15, 0.9 - phaseTimer * 1.2));
      if (phaseTimer < 0.25) {
        const w = phaseTimer / 0.25;
        bowler.rightArm.rotation.set(0.9 + w * 0.7, 0, -0.25);
      }
    } else if (joggingBack) {
      applyRunPose(bowler, bowlerPhase, 0.45);
    } else {
      applyCrouchPose(bowler, elapsed, 0.4, 0.18);
    }

    // Striker batsman pose & bat swing
    striker.root.position.set(cx - 0.04, 0, strikerZ);
    const running = phase === 'ball_in_play' && runTrips > 0 && runsCompleted < runTrips && phaseTimer > 0.22;
    if (running) {
      const even = runsCompleted % 2 === 0;
      striker.root.rotation.y = even ? Math.PI : 0;
      striker.headGroup.rotation.y = 0;
      applyRunPose(striker, strikerPhase, 0.85);
      if (striker.batPivot) striker.batPivot.rotation.set(0.65, 0, 0);
    } else {
      // Classic side-on batting stance (facing slightly toward bowler -Z, watching intently)
      striker.root.rotation.y = Math.PI - 0.52;
      applyCrouchPose(striker, elapsed, 1.1, 0.95);
      striker.headGroup.rotation.y = 0.52;
      const backlift = phase === 'runup' ? Math.min(1, phaseTimer / 1.1) * 0.55 : phase === 'delivery' ? 0.8 : 0;
      const swing = Math.sin(Math.min(1, batSwingT * 1.45) * Math.PI);
      const isLoft = outcome === 'six' || outcome === 'four' || outcome === 'caught';
      striker.rightArm.rotation.set(-0.35 + backlift * 0.9 - swing * (isLoft ? 2.15 : 1.35), 0.12, 0.24 + swing * 0.3);
      striker.leftArm.rotation.set(-0.42 + backlift * 0.6 - swing * (isLoft ? 1.85 : 1.15), -0.18, -0.22);
      striker.rightElbow.rotation.x = -0.45 - backlift * 0.35 + swing * 0.25;
      striker.leftElbow.rotation.x = -0.38;
      if (striker.batPivot) {
        striker.batPivot.rotation.set(0.15 + backlift * 0.65 - swing * (isLoft ? 0.95 : 0.55), 0.2, 0.12);
      }
    }

    // Non-striker pose
    nonStriker.root.position.set(cx - 0.92, 0, nonStrikerZ);
    if (running) {
      const even = runsCompleted % 2 === 0;
      nonStriker.root.rotation.y = even ? 0 : Math.PI;
      applyRunPose(nonStriker, strikerPhase + 1.2, 0.82);
      if (nonStriker.batPivot) nonStriker.batPivot.rotation.set(0.6, 0, 0);
    } else {
      nonStriker.root.rotation.y = 0;
      applyCrouchPose(nonStriker, elapsed, 2.2, 0.45);
      if (nonStriker.batPivot) nonStriker.batPivot.rotation.set(0.15, 0, 0);
    }

    // Wicketkeeper deep crouch & glove rise
    keeper.root.position.set(keeperX, 0, keeperZ);
    keeper.root.rotation.y = Math.atan2(ballX - keeperX, ballZ - keeperZ);
    const keepDepth = phase === 'delivery' || phase === 'runup' ? 1.1 : 0.4;
    applyCrouchPose(keeper, elapsed, 3.0, keepDepth);
    keeper.leftArm.rotation.set(-0.92, 0.22, -0.18);
    keeper.rightArm.rotation.set(-0.92, -0.22, 0.18);

    // Umpire authentic match signals!
    umpire.body.position.y = Math.sin(elapsed * 1.8) * 0.006;
    umpire.headGroup.rotation.y = Math.sin(elapsed * 0.5) * 0.08;
    if (umpireSignal === 'out') {
      umpire.rightArm.rotation.set(-2.95, 0, 0.06);
      umpire.rightElbow.rotation.x = -0.04;
      umpire.leftArm.rotation.set(0, 0, -0.08);
      umpire.leftElbow.rotation.x = -0.12;
    } else if (umpireSignal === 'six') {
      umpire.leftArm.rotation.set(-2.95, 0, -0.18);
      umpire.rightArm.rotation.set(-2.95, 0, 0.18);
      umpire.leftElbow.rotation.x = -0.05;
      umpire.rightElbow.rotation.x = -0.05;
    } else if (umpireSignal === 'wide') {
      umpire.leftArm.rotation.set(0, 0, -1.52);
      umpire.rightArm.rotation.set(0, 0, 1.52);
      umpire.leftElbow.rotation.x = -0.04;
      umpire.rightElbow.rotation.x = -0.04;
    } else if (umpireSignal === 'four') {
      const wave = Math.sin(elapsed * 9.5) * 0.58;
      umpire.rightArm.rotation.set(-1.32, 0, 0.35 + wave);
      umpire.rightElbow.rotation.x = -0.25 + wave * 0.3;
      umpire.leftArm.rotation.set(0, 0, -0.1);
    } else {
      umpire.leftArm.rotation.set(0.18, 0, -0.18);
      umpire.rightArm.rotation.set(0.18, 0, 0.18);
      umpire.leftElbow.rotation.x = -0.58;
      umpire.rightElbow.rotation.x = -0.58;
    }

    // 4 Fielders (walking in / sprinting / ready crouch)
    for (let i = 0; i < fielders.length; i++) {
      const f = fielders[i];
      f.rig.root.position.set(f.x, 0, f.z);
      const isChasing = phase === 'ball_in_play' && i === chaserIdx && Math.hypot(ballX - f.x, ballZ - f.z) > 0.42;
      const isReturning = phase === 'reset' && Math.hypot(f.homeX - f.x, f.homeZ - f.z) > 0.12;
      if (isChasing) {
        f.rig.root.rotation.y = f.yaw;
        applyRunPose(f.rig, f.phase, 0.92);
      } else if (isReturning) {
        f.rig.root.rotation.y = f.yaw;
        applyRunPose(f.rig, f.phase, 0.52);
      } else {
        const lookYaw = Math.atan2(ballX - f.x, ballZ - f.z);
        f.yaw += shortestAngleDiff(f.yaw, lookYaw) * Math.min(1, dt * 6);
        f.rig.root.rotation.y = f.yaw;
        applyCrouchPose(f.rig, elapsed, f.seed, phase === 'runup' || phase === 'delivery' ? 0.92 : 0.42);
      }
    }
  };

  // Start gracefully with an active scoreboard and frame 0 ready for action
  startDeliveryCycle();
  for (let i = 0; i < 48; i++) {
    stepPhysics(1 / 60);
    syncVisuals(0.4 + i / 60, 1 / 60);
  }
  drawCricketBoard(runs, wickets, balls, callout, calloutTone);

  const update = (elapsed: number, dt: number) => {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    if (safeDt <= 0) return;
    stepPhysics(safeDt);
    syncVisuals(elapsed, safeDt);
    drawCricketBoard(runs, wickets, balls, callout, calloutTone);
  };

  const setEveningGlow = (intensity: number) => {
    csbScreenMat.emissiveIntensity = 0.55 + THREE.MathUtils.clamp(intensity, 0, 1) * 0.65;
  };

  const getDebugSnapshot = () => {
    let hasNaN = !Number.isFinite(ballX) || !Number.isFinite(ballY) || !Number.isFinite(ballZ);
    let outOfBounds = ballX < 31.0 || ballX > 59.5 || ballZ < 18.0 || ballZ > 70.0;
    for (const f of fielders) {
      if (!Number.isFinite(f.x) || !Number.isFinite(f.z)) hasNaN = true;
      if (f.x < 33.0 || f.x > 58.8 || f.z < 21.0 || f.z > 67.5) outOfBounds = true;
    }
    return {
      actorCount: 5 + fielders.length,
      phase,
      runs,
      wickets,
      balls,
      ball: [ballX, ballY, ballZ] as [number, number, number],
      hasNaN,
      outOfBounds,
    };
  };

  return {
    root,
    update,
    setEveningGlow,
    getDebugSnapshot,
    dispose: () => {
      if (ownsAssets) h.dispose();
      localMats.forEach((m) => m.dispose());
      localGeos.forEach((g) => g.dispose());
      localTex.forEach((t) => t.dispose());
    },
  };
}
