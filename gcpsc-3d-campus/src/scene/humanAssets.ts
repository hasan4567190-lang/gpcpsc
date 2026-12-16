import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type FaceGender = 'male' | 'female' | 'adult_m';
export type HairStyleBoy = 0 | 1 | 2;
export type HairStyleGirl = 0 | 1;

export interface HumanKitTextures {
  redJersey: THREE.CanvasTexture | null;
  blueJersey: THREE.CanvasTexture | null;
  redGkJersey: THREE.CanvasTexture | null;
  blueGkJersey: THREE.CanvasTexture | null;
  refJersey: THREE.CanvasTexture | null;
  redSubJersey: THREE.CanvasTexture | null;
  blueSubJersey: THREE.CanvasTexture | null;
}

export interface HumanAssets {
  // Skin & realistic mapped head materials (5 warm South Asian tones)
  skinMats: THREE.MeshStandardMaterial[];
  faceMaleMats: THREE.MeshStandardMaterial[];
  faceFemaleMats: THREE.MeshStandardMaterial[];
  faceAdultMats: THREE.MeshStandardMaterial[];
  hairMats: THREE.MeshStandardMaterial[];

  // Shared uniform & apparel materials
  whiteShirt: THREE.MeshStandardMaterial;
  whiteShirtPlain: THREE.MeshStandardMaterial;
  whiteKamiz: THREE.MeshStandardMaterial;
  navyPant: THREE.MeshStandardMaterial;
  charcoalPant: THREE.MeshStandardMaterial;
  whiteSalwar: THREE.MeshStandardMaterial;
  navyTie: THREE.MeshStandardMaterial;
  greenTie: THREE.MeshStandardMaterial;
  greenSash: THREE.MeshStandardMaterial;
  navySash: THREE.MeshStandardMaterial;
  guardKhaki: THREE.MeshStandardMaterial;
  guardCap: THREE.MeshStandardMaterial;
  teacherShirts: THREE.MeshStandardMaterial[];
  sareeMats: THREE.MeshStandardMaterial[];
  sareeTrim: THREE.MeshStandardMaterial;
  packMats: THREE.MeshStandardMaterial[];
  playerPack: THREE.MeshStandardMaterial;
  shoeDark: THREE.MeshStandardMaterial;
  shoeSole: THREE.MeshStandardMaterial;
  sockWhite: THREE.MeshStandardMaterial;
  leatherBelt: THREE.MeshStandardMaterial;
  metalBuckle: THREE.MeshStandardMaterial;
  goldBadge: THREE.MeshStandardMaterial;
  idCardMat: THREE.MeshStandardMaterial;
  lanyardNavy: THREE.MeshStandardMaterial;
  lanyardGreen: THREE.MeshStandardMaterial;
  glassesMat: THREE.MeshStandardMaterial;
  ribbonWhite: THREE.MeshStandardMaterial;
  ribbonGreen: THREE.MeshStandardMaterial;
  bottleMat: THREE.MeshStandardMaterial;
  folderBrown: THREE.MeshStandardMaterial;
  watchMat: THREE.MeshStandardMaterial;

  // Football kit textures & helper materials
  kits: HumanKitTextures;
  clothBump: THREE.CanvasTexture | null;

  // Shared sculpted anatomical geometries (origin conventions keep joint pivots crisp)
  headGeo: THREE.BufferGeometry;
  noseGeo: THREE.BufferGeometry;
  earGeo: THREE.BufferGeometry;
  glassRimGeo: THREE.BufferGeometry;
  glassBridgeGeo: THREE.BufferGeometry;
  neckGeo: THREE.BufferGeometry;

  hairCrownGeo: THREE.BufferGeometry;
  hairBackShortGeo: THREE.BufferGeometry;
  hairQuiffGeo: THREE.BufferGeometry;
  hairSideburnGeo: THREE.BufferGeometry;
  hairWavyTopGeo: THREE.BufferGeometry;
  hairFringeGeo: THREE.BufferGeometry;
  hairCrewGeo: THREE.BufferGeometry;
  hairBackLongGeo: THREE.BufferGeometry;
  hairBunGeo: THREE.BufferGeometry;
  hairBraidGeo: THREE.BufferGeometry;
  hairRibbonGeo: THREE.BufferGeometry;
  hairWispGeo: THREE.BufferGeometry;
  capCrownGeo: THREE.BufferGeometry;
  capBrimGeo: THREE.BufferGeometry;
  capBandGeo: THREE.BufferGeometry;
  capEmblemGeo: THREE.BufferGeometry;

  torsoMaleGeo: THREE.BufferGeometry;
  torsoFemaleGeo: THREE.BufferGeometry;
  torsoBlouseGeo: THREE.BufferGeometry;
  pelvisGeo: THREE.BufferGeometry;
  pelvisFemaleGeo: THREE.BufferGeometry;
  kamizSkirtGeo: THREE.BufferGeometry;
  sareeSkirtGeo: THREE.BufferGeometry;
  beltGeo: THREE.BufferGeometry;
  buckleGeo: THREE.BufferGeometry;
  collarBaseGeo: THREE.BufferGeometry;
  collarLapelGeo: THREE.BufferGeometry;
  tieKnotGeo: THREE.BufferGeometry;
  tieBladeGeo: THREE.BufferGeometry;
  sashDrapeGeo: THREE.BufferGeometry;
  lanyardStrapGeo: THREE.BufferGeometry;
  idCardGeo: THREE.BufferGeometry;
  armbandGeo: THREE.BufferGeometry;

  shoulderGeo: THREE.BufferGeometry;
  upperArmGeo: THREE.BufferGeometry;
  sleeveShortGeo: THREE.BufferGeometry;
  sleeveCuffGeo: THREE.BufferGeometry;
  elbowGeo: THREE.BufferGeometry;
  forearmGeo: THREE.BufferGeometry;
  forearmLongGeo: THREE.BufferGeometry;
  handPalmGeo: THREE.BufferGeometry;
  handThumbGeo: THREE.BufferGeometry;
  gloveGeo: THREE.BufferGeometry;
  gloveCuffGeo: THREE.BufferGeometry;
  watchGeo: THREE.BufferGeometry;

  thighGeo: THREE.BufferGeometry;
  thighPantGeo: THREE.BufferGeometry;
  shortLegGeo: THREE.BufferGeometry;
  kneeGeo: THREE.BufferGeometry;
  shinGeo: THREE.BufferGeometry;
  shinPantGeo: THREE.BufferGeometry;
  pantCuffGeo: THREE.BufferGeometry;
  sockAnkleGeo: THREE.BufferGeometry;
  sockLongGeo: THREE.BufferGeometry;
  sockBandGeo: THREE.BufferGeometry;
  shoeUpperGeo: THREE.BufferGeometry;
  shoeToeGeo: THREE.BufferGeometry;
  shoeSoleGeo: THREE.BufferGeometry;
  shoeHeelGeo: THREE.BufferGeometry;
  shoeLaceGeo: THREE.BufferGeometry;
  cleatStripeGeo: THREE.BufferGeometry;

  packBodyGeo: THREE.BufferGeometry;
  packPocketGeo: THREE.BufferGeometry;
  packZipGeo: THREE.BufferGeometry;
  packLoopGeo: THREE.BufferGeometry;
  packStrapGeo: THREE.BufferGeometry;
  packBottleGeo: THREE.BufferGeometry;
  folderGeo: THREE.BufferGeometry;
  whistleGeo: THREE.BufferGeometry;
  shadowGeo: THREE.BufferGeometry;

  addHead: (
    headGroup: THREE.Group,
    opts: {
      toneIdx: number;
      gender: FaceGender;
      hairMatIdx: number;
      hairStyle: number;
      isGuard?: boolean;
      glasses?: boolean;
      ribbonIdx?: number;
    },
  ) => void;
  addBackpack: (body: THREE.Group, packMat: THREE.Material, hasBottle: boolean) => void;
  addIdCard: (body: THREE.Group, green: boolean, zOffset?: number) => void;
  addShoe: (
    parent: THREE.Object3D,
    ySoleBottom: number,
    zCenter: number,
    upperMat: THREE.Material,
    soleMat: THREE.Material,
    stripeMat?: THREE.Material,
  ) => void;
  dispose: () => void;
}

interface SkinToneSpec {
  base: string;
  hex: number;
  shadow: string;
  highlight: string;
  blush: string;
  lip: string;
  lipShade: string;
}

const SKIN_TONES: SkinToneSpec[] = [
  {
    base: '#d19b76',
    hex: 0xd19b76,
    shadow: '#9e6847',
    highlight: '#e5b999',
    blush: 'rgba(188, 92, 74, 0.22)',
    lip: '#9f5b4e',
    lipShade: '#763d34',
  },
  {
    base: '#bc825c',
    hex: 0xbc825c,
    shadow: '#885334',
    highlight: '#d39e7a',
    blush: 'rgba(168, 76, 62, 0.2)',
    lip: '#8e4d42',
    lipShade: '#67332b',
  },
  {
    base: '#dda984',
    hex: 0xdda984,
    shadow: '#ad7754',
    highlight: '#eec5a6',
    blush: 'rgba(196, 102, 86, 0.22)',
    lip: '#ab6659',
    lipShade: '#81473d',
  },
  {
    base: '#a56d4c',
    hex: 0xa56d4c,
    shadow: '#73442a',
    highlight: '#be8866',
    blush: 'rgba(146, 66, 54, 0.18)',
    lip: '#7d443b',
    lipShade: '#582c25',
  },
  {
    base: '#c58c67',
    hex: 0xc58c67,
    shadow: '#925c3c',
    highlight: '#dba885',
    blush: 'rgba(178, 86, 70, 0.21)',
    lip: '#965448',
    lipShade: '#6e382f',
  },
];

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  srgb: boolean,
  aniso: number,
  wrapS: THREE.Wrapping = THREE.RepeatWrapping,
  wrapT: THREE.Wrapping = THREE.ClampToEdgeWrapping,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(Math.max(aniso, 1), 4);
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a natural South Asian portrait texture mapped onto a SphereGeometry
 * with phiStart = -PI/2 so the front face sits cleanly at u = 0.5, v = 0.5 (and
 * the wrap seam hides completely behind the hair at u = 0 / 1, -Z).
 * Canvas y = 0 is the crown (+Y), y = h is the chin/nape (-Y).
 */
function createFaceTexture(tone: SkinToneSpec, gender: FaceGender, aniso: number): THREE.CanvasTexture | null {
  const made = makeCanvas(256, 256);
  if (!made) return null;
  const { canvas, ctx } = made;
  const w = 256;
  const h = 256;
  const cx = w * 0.5;

  // Base skin fill with gentle vertical ambient lighting (brighter forehead/cheeks, shaded chin/neck)
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, tone.shadow);
  bg.addColorStop(0.28, tone.highlight);
  bg.addColorStop(0.56, tone.base);
  bg.addColorStop(0.84, tone.shadow);
  bg.addColorStop(1, tone.shadow);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle side-of-head & jaw shading
  const sideL = ctx.createLinearGradient(0, 0, w * 0.36, 0);
  sideL.addColorStop(0, 'rgba(30, 14, 8, 0.22)');
  sideL.addColorStop(1, 'rgba(30, 14, 8, 0)');
  ctx.fillStyle = sideL;
  ctx.fillRect(0, 0, w * 0.36, h);
  const sideR = ctx.createLinearGradient(w, 0, w * 0.64, 0);
  sideR.addColorStop(0, 'rgba(30, 14, 8, 0.22)');
  sideR.addColorStop(1, 'rgba(30, 14, 8, 0)');
  ctx.fillStyle = sideR;
  ctx.fillRect(w * 0.64, 0, w * 0.36, h);

  // Soft warm forehead & cheek subsurface highlight
  const fGlow = ctx.createRadialGradient(cx, h * 0.36, 4, cx, h * 0.36, 36);
  fGlow.addColorStop(0, 'rgba(255, 228, 204, 0.16)');
  fGlow.addColorStop(1, 'rgba(255, 228, 204, 0)');
  ctx.fillStyle = fGlow;
  ctx.fillRect(cx - 40, h * 0.2, 80, 56);

  // Warm cheek blush
  for (const s of [-1, 1]) {
    const chX = cx + s * 22;
    const chY = h * 0.565;
    const cg = ctx.createRadialGradient(chX, chY, 2, chX, chY, 15);
    cg.addColorStop(0, tone.blush);
    cg.addColorStop(1, 'rgba(180, 80, 65, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(chX, chY, 15, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft eye-socket shading
  const eyeY = h * 0.485;
  const eyeOff = 15.5;
  for (const s of [-1, 1]) {
    const ex = cx + s * eyeOff;
    const sg = ctx.createRadialGradient(ex, eyeY + 1, 2, ex, eyeY + 1, 12);
    sg.addColorStop(0, 'rgba(54, 24, 14, 0.18)');
    sg.addColorStop(1, 'rgba(54, 24, 14, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(ex, eyeY + 1, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // Realistic almond eyes (soft warm sclera, rich dark brown iris, pupil, crisp specular catchlight)
  const eyeW = gender === 'female' ? 8.2 : 7.6;
  const eyeH = gender === 'female' ? 4.4 : 3.9;
  for (const s of [-1, 1]) {
    const ex = cx + s * eyeOff;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ex - eyeW, eyeY);
    ctx.quadraticCurveTo(ex, eyeY - eyeH * 1.45, ex + eyeW, eyeY);
    ctx.quadraticCurveTo(ex, eyeY + eyeH * 1.15, ex - eyeW, eyeY);
    ctx.closePath();
    ctx.fillStyle = '#f2ede8';
    ctx.fill();
    ctx.clip();

    // Subtle upper lid shadow across top of sclera
    ctx.fillStyle = 'rgba(42, 28, 22, 0.24)';
    ctx.fillRect(ex - eyeW, eyeY - eyeH - 1, eyeW * 2, eyeH * 0.62);

    // Rich dark brown iris
    const irisR = gender === 'female' ? 3.9 : 3.6;
    ctx.fillStyle = '#2d1c14';
    ctx.beginPath();
    ctx.arc(ex, eyeY - 0.1, irisR, 0, Math.PI * 2);
    ctx.fill();
    // Subtle lighter amber-brown inner iris ring
    ctx.fillStyle = '#4a2e1f';
    ctx.beginPath();
    ctx.arc(ex, eyeY + 0.5, irisR * 0.62, 0, Math.PI * 2);
    ctx.fill();
    // Pupil
    ctx.fillStyle = '#0d0908';
    ctx.beginPath();
    ctx.arc(ex, eyeY - 0.05, irisR * 0.48, 0, Math.PI * 2);
    ctx.fill();
    // Crisp white specular catchlight (brings the face to life!)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(ex - 1.15, eyeY - 1.25, 1.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Upper eyelash line
    ctx.strokeStyle = '#181210';
    ctx.lineWidth = gender === 'female' ? 1.85 : 1.45;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - eyeW, eyeY + 0.3);
    ctx.quadraticCurveTo(ex, eyeY - eyeH * 1.48, ex + eyeW + (gender === 'female' ? s * 0.9 : 0), eyeY - 0.1);
    ctx.stroke();

    // Delicate lower lid line
    ctx.strokeStyle = 'rgba(48, 26, 18, 0.36)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(ex - eyeW * 0.8, eyeY + 0.5);
    ctx.quadraticCurveTo(ex, eyeY + eyeH * 1.18, ex + eyeW * 0.8, eyeY + 0.4);
    ctx.stroke();

    // Subtle upper eyelid crease
    ctx.strokeStyle = 'rgba(64, 32, 20, 0.32)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(ex - eyeW * 0.72, eyeY - eyeH - 2.2);
    ctx.quadraticCurveTo(ex, eyeY - eyeH - 4.4, ex + eyeW * 0.72, eyeY - eyeH - 2.0);
    ctx.stroke();

    // Natural arched eyebrows
    ctx.strokeStyle = '#1c1512';
    ctx.lineWidth = gender === 'female' ? 2.1 : gender === 'adult_m' ? 3.2 : 2.75;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - s * 8.2, eyeY - 8.8);
    ctx.quadraticCurveTo(ex + s * 1.8, eyeY - (gender === 'female' ? 12.2 : 11.2), ex + s * 9.0, eyeY - 7.8);
    ctx.stroke();
  }

  // Nasal bridge highlight & soft side shadow + nostrils
  const noseY = h * 0.575;
  ctx.fillStyle = 'rgba(255, 228, 204, 0.14)';
  ctx.fillRect(cx - 2.2, eyeY + 1, 4.4, noseY - eyeY - 2);
  ctx.fillStyle = 'rgba(54, 24, 14, 0.22)';
  ctx.beginPath();
  ctx.ellipse(cx, noseY + 2.4, 7.2, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const s of [-1, 1]) {
    ctx.fillStyle = 'rgba(40, 16, 10, 0.48)';
    ctx.beginPath();
    ctx.ellipse(cx + s * 3.4, noseY + 1.8, 1.8, 1.05, s * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle philtrum
  ctx.strokeStyle = 'rgba(64, 30, 18, 0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 1.6, noseY + 4.5);
  ctx.lineTo(cx - 1.4, h * 0.62);
  ctx.moveTo(cx + 1.6, noseY + 4.5);
  ctx.lineTo(cx + 1.4, h * 0.62);
  ctx.stroke();

  // Gentle natural smile & softly shaded lips
  const mouthY = h * 0.645;
  const mouthW = gender === 'female' ? 10.0 : 10.8;
  // Upper lip
  ctx.fillStyle = tone.lipShade;
  ctx.beginPath();
  ctx.moveTo(cx - mouthW, mouthY);
  ctx.quadraticCurveTo(cx - mouthW * 0.35, mouthY - 3.4, cx, mouthY - 1.8);
  ctx.quadraticCurveTo(cx + mouthW * 0.35, mouthY - 3.4, cx + mouthW, mouthY);
  ctx.quadraticCurveTo(cx, mouthY + 1.4, cx - mouthW, mouthY);
  ctx.fill();
  // Lower lip
  ctx.fillStyle = tone.lip;
  ctx.beginPath();
  ctx.moveTo(cx - mouthW * 0.88, mouthY + 0.4);
  ctx.quadraticCurveTo(cx, mouthY + 5.2, cx + mouthW * 0.88, mouthY + 0.4);
  ctx.quadraticCurveTo(cx, mouthY + 1.8, cx - mouthW * 0.88, mouthY + 0.4);
  ctx.fill();
  // Subtle lower-lip shine & mouth corner smile line
  ctx.strokeStyle = 'rgba(42, 16, 12, 0.55)';
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(cx - mouthW, mouthY);
  ctx.quadraticCurveTo(cx, mouthY + 2.0, cx + mouthW, mouthY);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 224, 212, 0.16)';
  ctx.beginPath();
  ctx.ellipse(cx, mouthY + 2.4, 3.8, 0.95, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft chin dimple shadow
  ctx.fillStyle = 'rgba(54, 24, 14, 0.14)';
  ctx.beginPath();
  ctx.ellipse(cx, mouthY + 7.2, 5.5, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Neat groomed mustache & subtle jaw shadow for adult male teachers/guard
  if (gender === 'adult_m') {
    ctx.fillStyle = 'rgba(22, 16, 14, 0.78)';
    ctx.beginPath();
    ctx.moveTo(cx - mouthW - 1.5, mouthY - 0.5);
    ctx.quadraticCurveTo(cx, mouthY - 6.6, cx + mouthW + 1.5, mouthY - 0.5);
    ctx.quadraticCurveTo(cx, mouthY - 2.4, cx - mouthW - 1.5, mouthY - 0.5);
    ctx.fill();
    ctx.fillStyle = 'rgba(30, 18, 14, 0.1)';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 11, 18, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft hairline base at crown & nape so there is never a harsh skin gap under hair meshes
  const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.31);
  topGrad.addColorStop(0, '#191513');
  topGrad.addColorStop(0.72, '#1d1714');
  topGrad.addColorStop(1, 'rgba(29, 23, 20, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, w, h * 0.31);

  return finalizeTex(canvas, true, aniso, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping);
}

function createHairTexture(baseHex: string, sheenHex: string, aniso: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} | null {
  const made = makeCanvas(128, 128);
  const bMade = makeCanvas(128, 128);
  if (!made || !bMade) return null;
  const { canvas, ctx } = made;
  const { canvas: bc, ctx: bctx } = bMade;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 128, 128);

  let s = 1337;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 420; i++) {
    const x = rand() * 128;
    const isLight = rand() > 0.55;
    ctx.strokeStyle = isLight ? sheenHex : 'rgba(8, 6, 5, 0.45)';
    ctx.lineWidth = 0.7 + rand() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + (rand() - 0.5) * 4, 64, x + (rand() - 0.5) * 3, 128);
    ctx.stroke();

    bctx.strokeStyle = isLight ? 'rgba(215, 215, 215, 0.5)' : 'rgba(45, 45, 45, 0.5)';
    bctx.lineWidth = 1;
    bctx.beginPath();
    bctx.moveTo(x, 0);
    bctx.lineTo(x + (rand() - 0.5) * 3, 128);
    bctx.stroke();
  }
  return {
    map: finalizeTex(canvas, true, aniso, THREE.RepeatWrapping, THREE.RepeatWrapping),
    bump: finalizeTex(bc, false, aniso, THREE.RepeatWrapping, THREE.RepeatWrapping),
  };
}

function createClothBumpTexture(aniso: number): THREE.CanvasTexture | null {
  const made = makeCanvas(128, 128);
  if (!made) return null;
  const { canvas, ctx } = made;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  for (let i = 0; i < 128; i += 2) {
    ctx.fillRect(i, 0, 1, 128);
    ctx.fillRect(0, i, 128, 1);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < 128; y += 4) {
    for (let x = (y % 8 === 0 ? 0 : 2); x < 128; x += 4) {
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = finalizeTex(canvas, false, aniso, THREE.RepeatWrapping, THREE.RepeatWrapping);
  tex.repeat.set(3, 3);
  return tex;
}

/**
 * Generates a realistic tailored GCPSC uniform shirt / kamiz texture mapped to
 * LatheGeometry (rotated so u = 0.5 sits dead-center on the +Z chest!).
 */
function createUniformShirtTexture(
  base: string,
  opts: { isKamiz?: boolean; hasCrest?: boolean; isGuard?: boolean; stripe?: string },
  aniso: number,
): THREE.CanvasTexture | null {
  const made = makeCanvas(256, 256);
  if (!made) return null;
  const { canvas, ctx } = made;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle vertical tailored fold shading
  for (let i = 0; i < 16; i++) {
    const x = i * 16;
    const g = ctx.createLinearGradient(x, 0, x + 16, 0);
    g.addColorStop(0, 'rgba(18, 28, 42, 0.04)');
    g.addColorStop(0.5, 'rgba(255, 255, 255, 0.04)');
    g.addColorStop(1, 'rgba(18, 28, 42, 0.03)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 16, 256);
  }

  // Subtle waist tuck AO
  const waistG = ctx.createLinearGradient(0, 195, 0, 256);
  waistG.addColorStop(0, 'rgba(15, 24, 38, 0)');
  waistG.addColorStop(1, 'rgba(15, 24, 38, 0.16)');
  ctx.fillStyle = waistG;
  ctx.fillRect(0, 195, 256, 61);

  // Side seams (u = 0.25 and u = 0.75)
  ctx.strokeStyle = 'rgba(40, 52, 68, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(64, 0);
  ctx.lineTo(64, 256);
  ctx.moveTo(192, 0);
  ctx.lineTo(192, 256);
  ctx.stroke();

  if (opts.stripe) {
    ctx.fillStyle = opts.stripe;
    ctx.fillRect(0, 0, 256, 16);
  }

  // Front center button placket (u = 0.5 -> x = 128)
  const cx = 128;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.fillRect(cx - 5, 0, 10, opts.isKamiz ? 130 : 256);
  ctx.strokeStyle = 'rgba(60, 74, 92, 0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - 5, 0, 10, opts.isKamiz ? 130 : 256);
  const btnCount = opts.isKamiz ? 3 : 5;
  for (let i = 0; i < btnCount; i++) {
    const by = 40 + i * 38;
    ctx.fillStyle = opts.isGuard ? '#3f3b28' : '#d8dfe8';
    ctx.beginPath();
    ctx.arc(cx, by, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 40, 54, 0.32)';
    ctx.stroke();
  }

  // Left chest pocket + miniature GCPSC crest badge (viewer's right = u ~ 0.59 -> x = 152)
  if (!opts.isKamiz) {
    const px = 148;
    const py = 74;
    ctx.fillStyle = 'rgba(20, 32, 48, 0.04)';
    ctx.fillRect(px, py, 24, 28);
    ctx.strokeStyle = 'rgba(50, 64, 82, 0.26)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(px, py, 24, 28);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(px, py, 24, 6);
    if (opts.hasCrest) {
      // Tiny GCPSC green/gold circular emblem
      ctx.fillStyle = '#1b5e3c';
      ctx.beginPath();
      ctx.arc(px + 12, py + 17, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e5b94c';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(px + 12, py + 17, 2.8, 0, Math.PI * 2);
      ctx.fill();
      // Tiny clipped blue pen tip
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(px + 3, py - 5, 2.2, 7);
    } else if (opts.isGuard) {
      // Guard brass badge + flap on both pockets
      ctx.fillStyle = '#d4a63c';
      ctx.beginPath();
      ctx.arc(px + 12, py - 10, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(40, 34, 20, 0.35)';
      ctx.strokeRect(84, py, 24, 28);
    }
  } else {
    // Subtle stitched neckline placket border & small crest on kamiz
    ctx.strokeStyle = 'rgba(27, 77, 55, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 10, 0);
    ctx.lineTo(cx, 28);
    ctx.lineTo(cx + 10, 0);
    ctx.stroke();
  }

  return finalizeTex(canvas, true, aniso, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping);
}

function createTrouserTexture(base: string, aniso: number): THREE.CanvasTexture | null {
  const made = makeCanvas(128, 128);
  if (!made) return null;
  const { canvas, ctx } = made;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);
  // Subtle diagonal twill weave
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.lineWidth = 1;
  for (let i = -128; i < 256; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
  }
  // Crisp vertical ironed front crease line
  const cg = ctx.createLinearGradient(54, 0, 74, 0);
  cg.addColorStop(0, 'rgba(0, 0, 0, 0)');
  cg.addColorStop(0.45, 'rgba(255, 255, 255, 0.09)');
  cg.addColorStop(0.55, 'rgba(0, 0, 0, 0.14)');
  cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = cg;
  ctx.fillRect(54, 0, 20, 128);
  return finalizeTex(canvas, true, aniso, THREE.RepeatWrapping, THREE.RepeatWrapping);
}

function createSareeTexture(base: string, border: string, aniso: number): THREE.CanvasTexture | null {
  const made = makeCanvas(128, 128);
  if (!made) return null;
  const { canvas, ctx } = made;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);
  // Subtle woven silk vertical pleats
  for (let x = 0; x < 128; x += 12) {
    const g = ctx.createLinearGradient(x, 0, x + 12, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.14)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.06)');
    g.addColorStop(1, 'rgba(0,0,0,0.1)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 12, 128);
  }
  // Gold embroidered lower border
  ctx.fillStyle = border;
  ctx.fillRect(0, 108, 128, 12);
  ctx.fillStyle = base;
  for (let x = 4; x < 128; x += 10) {
    ctx.fillRect(x, 112, 4, 4);
  }
  ctx.fillStyle = border;
  ctx.fillRect(0, 104, 128, 2);
  ctx.fillRect(0, 122, 128, 2);
  return finalizeTex(canvas, true, aniso, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping);
}

function createFootballJerseyTexture(
  primary: string,
  stripe: string,
  accent: string,
  style: 'diag' | 'vert' | 'chevron' | 'ref' | 'bib',
  aniso: number,
): THREE.CanvasTexture | null {
  const made = makeCanvas(256, 256);
  if (!made) return null;
  const { canvas, ctx } = made;
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 256, 256);

  if (style === 'ref') {
    const count = 12;
    const sw = 256 / count;
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#181c22' : '#f1f4f8';
      ctx.fillRect(i * sw, 0, sw, 256);
    }
    // Referee breast pocket
    ctx.fillStyle = '#14181e';
    ctx.fillRect(146, 70, 22, 26);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(146, 70, 22, 26);
    // Tiny yellow card corner peeking out
    ctx.fillStyle = '#facc15';
    ctx.fillRect(150, 67, 10, 4);
    return finalizeTex(canvas, true, aniso, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping);
  }

  if (style === 'diag') {
    ctx.fillStyle = stripe;
    for (let i = -256; i < 512; i += 28) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 13, 0);
      ctx.lineTo(i - 100, 256);
      ctx.lineTo(i - 113, 256);
      ctx.closePath();
      ctx.fill();
    }
    // Clean horizontal chest sash band (front & subtle wrap)
    ctx.fillStyle = accent;
    ctx.fillRect(72, 92, 112, 22);
    ctx.fillStyle = primary;
    ctx.fillRect(72, 96, 112, 14);
  } else if (style === 'vert') {
    ctx.fillStyle = stripe;
    for (let x = 0; x < 256; x += 24) {
      ctx.fillRect(x, 0, 11, 256);
    }
    ctx.fillStyle = accent;
    ctx.fillRect(72, 92, 112, 20);
    ctx.fillStyle = primary;
    ctx.fillRect(72, 96, 112, 12);
  } else if (style === 'chevron') {
    ctx.fillStyle = stripe;
    for (let y = 52; y < 176; y += 34) {
      ctx.beginPath();
      ctx.moveTo(64, y);
      ctx.lineTo(128, y + 26);
      ctx.lineTo(192, y);
      ctx.lineTo(192, y + 14);
      ctx.lineTo(128, y + 40);
      ctx.lineTo(64, y + 14);
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'bib') {
    // Breathable mesh training bib over dark trim
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(100, 0);
    ctx.quadraticCurveTo(128, 36, 156, 0);
    ctx.stroke();
    ctx.fillStyle = stripe;
    ctx.fillRect(0, 228, 256, 10);
  }

  // Side ventilation mesh panels (u = 0.25 and 0.75)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  ctx.fillRect(58, 30, 12, 226);
  ctx.fillRect(186, 30, 12, 226);

  // V-neck collar stripe
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(108, 0);
  ctx.lineTo(128, 28);
  ctx.lineTo(148, 0);
  ctx.stroke();

  // Miniature GCPSC house crest on left chest (x = 156, y = 66)
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(156, 66, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.arc(156, 66, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(156, 66, 2.8, 0, Math.PI * 2);
  ctx.fill();

  // Subtle fabric fold & lower hem shading
  const hemG = ctx.createLinearGradient(0, 210, 0, 256);
  hemG.addColorStop(0, 'rgba(0,0,0,0)');
  hemG.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = hemG;
  ctx.fillRect(0, 210, 256, 46);

  // Clean subtle GCPSC micro-bar text across front chest band
  if (style === 'diag' || style === 'vert') {
    ctx.fillStyle = accent;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GPCPSC', 128, 103);
  }

  return finalizeTex(canvas, true, aniso, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping);
}

function createIdCardTexture(): THREE.CanvasTexture | null {
  const made = makeCanvas(64, 96);
  if (!made) return null;
  const { canvas, ctx } = made;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 64, 96);
  ctx.fillStyle = '#1b4d37';
  ctx.fillRect(0, 0, 64, 22);
  ctx.fillStyle = '#e5b94c';
  ctx.fillRect(0, 22, 64, 4);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(18, 34, 28, 30);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(12, 72, 40, 4);
  ctx.fillRect(18, 80, 28, 3);
  return finalizeTex(canvas, true, 2, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
}

/**
 * Builds an anatomically contoured human head geometry centered at origin.
 * Uses phiStart = -PI/2 so u = 0.5 faces +Z (front face) and the seam hides at -Z.
 */
function buildSculptedHeadGeo(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.106, 16, 12, -Math.PI * 0.5, Math.PI * 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const r = Math.hypot(x, y, z) || 1;
    const ny = y / r;
    const nz = z / r;
    // Slightly elongated realistic oval cranium, narrower temples
    x *= 0.88;
    y *= 1.1;
    z *= 0.96;
    // Taper jaw smoothly toward the chin
    if (ny < 0) {
      const jawT = -ny;
      x *= 1 - jawT * jawT * 0.28;
      z *= 1 - jawT * 0.12;
      // Subtle forward chin prominence
      if (nz > 0.25 && ny < -0.5) {
        z += (nz - 0.25) * (-ny - 0.5) * 0.022;
      }
    } else {
      // Slightly fuller upper cranium toward the back
      z -= ny * (1 - ny) * 0.008;
    }
    // Subtle brow ridge & cheekbone fullness on front (+Z)
    if (nz > 0.5) {
      const brow = Math.exp(-Math.pow((ny - 0.16) / 0.14, 2));
      z += brow * (nz - 0.5) * 0.009;
      const eyeSocket = Math.exp(-Math.pow((ny - 0.03) / 0.1, 2));
      z -= eyeSocket * (nz - 0.5) * 0.006;
    }
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

/** Builds a LatheGeometry torso rotated so u = 0.5 faces +Z, flattened anatomically on Z. */
function buildLatheTorso(
  profile: [number, number][],
  zScale: number,
  chestPuff: number,
  segs = 16,
): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  // LatheGeometry starts at phi = 0 along +X (actually sin(0)=0, cos(0)=1 -> +Z in Three.js r187!
  // With phiStart = Math.PI, phi=PI (u=0) -> -Z, phi=2PI (u=0.5) -> +Z, phi=3PI (u=1) -> -Z!)
  const g = new THREE.LatheGeometry(pts, segs, Math.PI, Math.PI * 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i) * zScale;
    if (z > 0 && chestPuff > 0) {
      const chestMask = Math.exp(-Math.pow((y - 0.075) / 0.095, 2));
      z += chestMask * (z / Math.max(zScale * 0.16, 0.01)) * chestPuff;
    }
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

function buildRoundedBackpackGeo(): THREE.BufferGeometry {
  const w = 0.12;
  const h = 0.16;
  const r = 0.052;
  const shape = new THREE.Shape();
  shape.moveTo(-w + 0.02, -h);
  shape.lineTo(w - 0.02, -h);
  shape.quadraticCurveTo(w, -h, w, -h + 0.025);
  shape.lineTo(w - 0.008, h - r);
  shape.quadraticCurveTo(w - 0.01, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w + 0.01, h, -w + 0.008, h - r);
  shape.lineTo(-w, -h + 0.025);
  shape.quadraticCurveTo(-w, -h, -w + 0.02, -h);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.095,
    curveSegments: 3,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.016,
    bevelSegments: 2,
  });
  g.center();
  return g;
}

function buildTaperedTieBladeGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.011, 0.115);
  shape.lineTo(0.011, 0.115);
  shape.lineTo(0.022, -0.09);
  shape.lineTo(0, -0.125);
  shape.lineTo(-0.022, -0.09);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.009, bevelEnabled: false });
  g.center();
  return g;
}

export function createHumanAssets(maxAnisotropy = 4): HumanAssets {
  const mats: THREE.Material[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const texs: THREE.Texture[] = [];

  const tMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const tGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const tTex = <T extends THREE.Texture | null>(t: T): T => {
    if (t) texs.push(t);
    return t;
  };

  const std = (color: number, roughness = 0.78, metalness = 0.03, extra?: THREE.MeshStandardMaterialParameters) =>
    tMat(new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }));

  const clothBump = tTex(createClothBumpTexture(maxAnisotropy));

  // Skin & mapped realistic face materials
  const skinMats = SKIN_TONES.map((s) => std(s.hex, 0.64, 0.01));
  const faceMaleMats = SKIN_TONES.map((s) => {
    const map = tTex(createFaceTexture(s, 'male', maxAnisotropy));
    return std(map ? 0xffffff : s.hex, 0.62, 0.01, map ? { map } : undefined);
  });
  const faceFemaleMats = SKIN_TONES.map((s) => {
    const map = tTex(createFaceTexture(s, 'female', maxAnisotropy));
    return std(map ? 0xffffff : s.hex, 0.6, 0.01, map ? { map } : undefined);
  });
  const faceAdultMats = SKIN_TONES.map((s) => {
    const map = tTex(createFaceTexture(s, 'adult_m', maxAnisotropy));
    return std(map ? 0xffffff : s.hex, 0.64, 0.01, map ? { map } : undefined);
  });

  // Layered hair strand materials
  const hairBlackPair = createHairTexture('#171413', 'rgba(72, 64, 58, 0.36)', maxAnisotropy);
  const hairBrownPair = createHairTexture('#2b2019', 'rgba(110, 82, 64, 0.34)', maxAnisotropy);
  const hairSoftBlackPair = createHairTexture('#1e1c1b', 'rgba(82, 78, 76, 0.32)', maxAnisotropy);
  const hairMats = [hairBlackPair, hairSoftBlackPair, hairBrownPair].map((pair, idx) => {
    if (pair) {
      tTex(pair.map);
      tTex(pair.bump);
      return std(0xffffff, 0.66, 0.08, { map: pair.map, bumpMap: pair.bump, bumpScale: 0.004 });
    }
    return std(idx === 2 ? 0x2b2019 : 0x181514, 0.72, 0.06);
  });

  // Uniform & clothing textures
  const shirtTex = tTex(createUniformShirtTexture('#f4f6f8', { hasCrest: true }, maxAnisotropy));
  const kamizTex = tTex(createUniformShirtTexture('#f5f7f9', { isKamiz: true }, maxAnisotropy));
  const guardTex = tTex(createUniformShirtTexture('#a1976e', { isGuard: true }, maxAnisotropy));
  const navyTex = tTex(createTrouserTexture('#1c2a42', maxAnisotropy));
  const charcoalTex = tTex(createTrouserTexture('#272c34', maxAnisotropy));
  const salwarTex = tTex(createTrouserTexture('#eff2f6', maxAnisotropy));

  const whiteShirt = std(shirtTex ? 0xffffff : 0xf4f6f8, 0.82, 0.02, {
    map: shirtTex ?? undefined,
    bumpMap: clothBump ?? undefined,
    bumpScale: 0.002,
  });
  const whiteShirtPlain = std(0xf4f6f8, 0.82, 0.02, { bumpMap: clothBump ?? undefined, bumpScale: 0.002 });
  const whiteKamiz = std(kamizTex ? 0xffffff : 0xf5f7f9, 0.82, 0.02, {
    map: kamizTex ?? undefined,
    bumpMap: clothBump ?? undefined,
    bumpScale: 0.002,
  });
  const navyPant = std(navyTex ? 0xffffff : 0x1c2a42, 0.86, 0.02, {
    map: navyTex ?? undefined,
    bumpMap: clothBump ?? undefined,
    bumpScale: 0.002,
  });
  const charcoalPant = std(charcoalTex ? 0xffffff : 0x272c34, 0.86, 0.02, {
    map: charcoalTex ?? undefined,
    bumpMap: clothBump ?? undefined,
    bumpScale: 0.002,
  });
  const whiteSalwar = std(salwarTex ? 0xffffff : 0xeff2f6, 0.84, 0.02, {
    map: salwarTex ?? undefined,
  });
  const navyTie = std(0x142540, 0.64, 0.06);
  const greenTie = std(0x165336, 0.62, 0.06);
  const greenSash = std(0x184c35, 0.78, 0.03, { bumpMap: clothBump ?? undefined, bumpScale: 0.002 });
  const navySash = std(0x162947, 0.78, 0.03, { bumpMap: clothBump ?? undefined, bumpScale: 0.002 });
  const guardKhaki = std(guardTex ? 0xffffff : 0xa1976e, 0.84, 0.02, { map: guardTex ?? undefined });
  const guardCap = std(0x182b20, 0.76, 0.04);

  const teacherShirts = ['#c7dbf0', '#efe5d2', '#d2e4de'].map((hex) => {
    const map = tTex(createUniformShirtTexture(hex, {}, maxAnisotropy));
    return std(map ? 0xffffff : Number(hex.replace('#', '0x')), 0.8, 0.02, {
      map: map ?? undefined,
      bumpMap: clothBump ?? undefined,
      bumpScale: 0.002,
    });
  });

  const sareeMats = [
    ['#21585e', '#d9b562'],
    ['#7a2636', '#e0be6e'],
    ['#a97124', '#f0d894'],
  ].map(([b, tr]) => {
    const map = tTex(createSareeTexture(b, tr, maxAnisotropy));
    return std(map ? 0xffffff : Number(b.replace('#', '0x')), 0.74, 0.06, { map: map ?? undefined });
  });
  const sareeTrim = std(0xdcb864, 0.56, 0.18);

  const packMats = [0x213657, 0x6c2430, 0x224b37, 0x3f4752, 0x3b3154].map((c) =>
    std(c, 0.82, 0.04, { bumpMap: clothBump ?? undefined, bumpScale: 0.003 }),
  );
  const playerPack = std(0xb93829, 0.76, 0.04, { bumpMap: clothBump ?? undefined, bumpScale: 0.003 });
  const shoeDark = std(0x171a1f, 0.38, 0.14);
  const shoeSole = std(0xe5e9ee, 0.82, 0.02);
  const sockWhite = std(0xf2f5f8, 0.88, 0.01);
  const leatherBelt = std(0x1e1815, 0.42, 0.08);
  const metalBuckle = std(0xd0d7df, 0.24, 0.86);
  const goldBadge = std(0xe2b646, 0.3, 0.78);
  const idTex = tTex(createIdCardTexture());
  const idCardMat = std(0xffffff, 0.45, 0.05, { map: idTex ?? undefined });
  const lanyardNavy = std(0x162b4c, 0.78, 0.02);
  const lanyardGreen = std(0x165236, 0.78, 0.02);
  const glassesMat = std(0x1b1f26, 0.26, 0.72);
  const ribbonWhite = std(0xf6f8fa, 0.72, 0.04);
  const ribbonGreen = std(0x1c5f3f, 0.72, 0.04);
  const bottleMat = std(0x3898c8, 0.22, 0.08);
  const folderBrown = std(0x6b4322, 0.68, 0.06);
  const watchMat = std(0x1c2026, 0.34, 0.45);

  // Football kit textures
  const kits: HumanKitTextures = {
    redJersey: tTex(createFootballJerseyTexture('#c92a2a', '#a81e1e', '#f4f6f8', 'diag', maxAnisotropy)),
    blueJersey: tTex(createFootballJerseyTexture('#1c5ec4', '#164ca2', '#f3c64f', 'vert', maxAnisotropy)),
    redGkJersey: tTex(createFootballJerseyTexture('#e09e14', '#b87d0a', '#1b1f26', 'chevron', maxAnisotropy)),
    blueGkJersey: tTex(createFootballJerseyTexture('#d95218', '#b03e0e', '#f8fafc', 'chevron', maxAnisotropy)),
    refJersey: tTex(createFootballJerseyTexture('#1c2026', '#f1f3f5', '#facc15', 'ref', maxAnisotropy)),
    redSubJersey: tTex(createFootballJerseyTexture('#e8590c', '#c92a2a', '#fff3bf', 'bib', maxAnisotropy)),
    blueSubJersey: tTex(createFootballJerseyTexture('#66a80f', '#1c5ec4', '#e9fac8', 'bib', maxAnisotropy)),
  };

  // Sculpted anatomical geometries
  const headGeo = tGeo(buildSculptedHeadGeo());
  const noseGeo = tGeo(new THREE.ConeGeometry(0.014, 0.036, 6));
  noseGeo.scale(0.82, 1.0, 1.05);
  const earGeo = tGeo(new THREE.SphereGeometry(0.02, 6, 5));
  earGeo.scale(0.38, 1.15, 0.72);
  const glassRimGeo = tGeo(new THREE.TorusGeometry(0.022, 0.0026, 5, 10));
  const glassBridgeGeo = tGeo(new THREE.BoxGeometry(0.016, 0.003, 0.003));
  const neckGeo = tGeo(new THREE.CylinderGeometry(0.04, 0.047, 0.088, 10));

  // Hair geometries (natural layered silhouettes)
  const hairCrownGeo = tGeo(new THREE.SphereGeometry(0.109, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.56));
  hairCrownGeo.scale(0.92, 1.08, 1.01);
  const hairCrewGeo = tGeo(new THREE.SphereGeometry(0.105, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52));
  hairCrewGeo.scale(0.9, 1.06, 0.99);
  const hairBackShortGeo = tGeo(new THREE.SphereGeometry(0.086, 10, 7));
  hairBackShortGeo.scale(1.02, 0.92, 0.62);
  const hairQuiffGeo = tGeo(new THREE.SphereGeometry(0.056, 8, 6));
  hairQuiffGeo.scale(1.32, 0.52, 0.88);
  const hairSideburnGeo = tGeo(new THREE.BoxGeometry(0.012, 0.05, 0.024));
  const hairWavyTopGeo = tGeo(new THREE.SphereGeometry(0.068, 10, 7));
  hairWavyTopGeo.scale(1.36, 0.56, 1.16);
  const hairFringeGeo = tGeo(new THREE.SphereGeometry(0.048, 8, 6));
  hairFringeGeo.scale(1.42, 0.42, 0.62);
  const hairBackLongGeo = tGeo(new THREE.SphereGeometry(0.088, 10, 8));
  hairBackLongGeo.scale(1.08, 1.08, 0.72);
  const hairBunGeo = tGeo(new THREE.SphereGeometry(0.055, 10, 7));
  hairBunGeo.scale(1.04, 0.96, 0.82);
  const hairBraidGeo = tGeo(new THREE.CylinderGeometry(0.026, 0.012, 0.23, 7));
  const hairRibbonGeo = tGeo(new THREE.TorusGeometry(0.044, 0.0085, 5, 10));
  const hairWispGeo = tGeo(new THREE.CapsuleGeometry(0.016, 0.068, 2, 5));
  const capCrownGeo = tGeo(new THREE.CylinderGeometry(0.104, 0.112, 0.066, 12));
  capCrownGeo.scale(0.92, 1, 1.02);
  const capBrimGeo = tGeo(new THREE.CylinderGeometry(0.098, 0.106, 0.014, 10, 1, false, -Math.PI * 0.45, Math.PI * 0.9));
  const capBandGeo = tGeo(new THREE.CylinderGeometry(0.109, 0.11, 0.018, 12));
  capBandGeo.scale(0.92, 1, 1.02);
  const capEmblemGeo = tGeo(new THREE.CircleGeometry(0.016, 8));

  // Anatomical LatheGeometry torsos (centered around y = 0, spanning roughly -0.21..+0.21)
  const torsoMaleGeo = tGeo(
    buildLatheTorso(
      [
        [0.01, -0.21],
        [0.128, -0.205],
        [0.132, -0.11],
        [0.148, 0.01],
        [0.164, 0.11],
        [0.158, 0.175],
        [0.115, 0.205],
        [0.056, 0.218],
        [0.01, 0.218],
      ],
      0.66,
      0.016,
      16,
    ),
  );
  const torsoFemaleGeo = tGeo(
    buildLatheTorso(
      [
        [0.01, -0.24],
        [0.168, -0.235],
        [0.138, -0.11],
        [0.128, -0.02],
        [0.146, 0.08],
        [0.144, 0.16],
        [0.104, 0.195],
        [0.052, 0.21],
        [0.01, 0.21],
      ],
      0.65,
      0.018,
      16,
    ),
  );
  const torsoBlouseGeo = tGeo(
    buildLatheTorso(
      [
        [0.01, -0.19],
        [0.138, -0.185],
        [0.128, -0.06],
        [0.146, 0.06],
        [0.142, 0.145],
        [0.102, 0.18],
        [0.052, 0.192],
        [0.01, 0.192],
      ],
      0.66,
      0.018,
      14,
    ),
  );
  const pelvisGeo = tGeo(new THREE.CylinderGeometry(0.13, 0.136, 0.14, 14));
  pelvisGeo.scale(1.0, 1.0, 0.69);
  const pelvisFemaleGeo = tGeo(new THREE.CylinderGeometry(0.132, 0.152, 0.14, 14));
  pelvisFemaleGeo.scale(1.0, 1.0, 0.7);
  const kamizSkirtGeo = tGeo(new THREE.CylinderGeometry(0.164, 0.204, 0.26, 16, 1, false));
  kamizSkirtGeo.scale(1.0, 1.0, 0.67);
  const sareeSkirtGeo = tGeo(new THREE.CylinderGeometry(0.148, 0.198, 0.74, 16, 1, false));
  sareeSkirtGeo.scale(1.0, 1.0, 0.72);

  const beltGeo = tGeo(new THREE.CylinderGeometry(0.132, 0.132, 0.036, 14));
  beltGeo.scale(1.0, 1.0, 0.7);
  const buckleGeo = tGeo(new THREE.BoxGeometry(0.04, 0.03, 0.016));
  const collarBaseGeo = tGeo(new THREE.CylinderGeometry(0.056, 0.072, 0.03, 12));
  collarBaseGeo.scale(1.0, 1.0, 0.88);
  const collarLapelGeo = tGeo(new THREE.BoxGeometry(0.038, 0.034, 0.014));
  const tieKnotGeo = tGeo(new THREE.ConeGeometry(0.019, 0.028, 4));
  tieKnotGeo.rotateX(Math.PI);
  tieKnotGeo.rotateY(Math.PI * 0.25);
  const tieBladeGeo = tGeo(buildTaperedTieBladeGeo());
  const sashDrapeGeo = tGeo(new THREE.BoxGeometry(0.29, 0.058, 0.2));
  const lanyardStrapGeo = tGeo(new THREE.BoxGeometry(0.01, 0.17, 0.008));
  const idCardGeo = tGeo(new THREE.BoxGeometry(0.048, 0.072, 0.008));
  const armbandGeo = tGeo(new THREE.CylinderGeometry(0.043, 0.041, 0.046, 10));

  // Tapered multi-joint arm geometries
  const shoulderGeo = tGeo(new THREE.SphereGeometry(0.051, 8, 6));
  const sleeveShortGeo = tGeo(new THREE.CylinderGeometry(0.048, 0.046, 0.165, 8));
  const sleeveCuffGeo = tGeo(new THREE.CylinderGeometry(0.048, 0.047, 0.022, 8));
  const upperArmGeo = tGeo(new THREE.CylinderGeometry(0.039, 0.034, 0.13, 8));
  const elbowGeo = tGeo(new THREE.SphereGeometry(0.033, 6, 5));
  const forearmGeo = tGeo(new THREE.CylinderGeometry(0.033, 0.024, 0.23, 8));
  const forearmLongGeo = tGeo(new THREE.CylinderGeometry(0.041, 0.032, 0.23, 8));
  const handPalmGeo = tGeo(new THREE.SphereGeometry(0.029, 7, 5));
  handPalmGeo.scale(0.68, 1.25, 0.96);
  const handThumbGeo = tGeo(new THREE.CapsuleGeometry(0.009, 0.02, 2, 4));
  const gloveGeo = tGeo(new THREE.SphereGeometry(0.046, 8, 6));
  gloveGeo.scale(0.72, 1.22, 1.05);
  const gloveCuffGeo = tGeo(new THREE.CylinderGeometry(0.036, 0.038, 0.045, 8));
  const watchGeo = tGeo(new THREE.CylinderGeometry(0.027, 0.027, 0.02, 8));

  // Tapered multi-joint leg & footwear geometries
  const thighGeo = tGeo(new THREE.CylinderGeometry(0.056, 0.044, 0.2, 8));
  const thighPantGeo = tGeo(new THREE.CylinderGeometry(0.064, 0.052, 0.37, 9));
  const shortLegGeo = tGeo(new THREE.CylinderGeometry(0.066, 0.06, 0.25, 9));
  const kneeGeo = tGeo(new THREE.SphereGeometry(0.043, 6, 5));
  const shinGeo = tGeo(new THREE.CylinderGeometry(0.042, 0.03, 0.36, 8));
  const shinPantGeo = tGeo(new THREE.CylinderGeometry(0.052, 0.042, 0.345, 9));
  const pantCuffGeo = tGeo(new THREE.CylinderGeometry(0.043, 0.042, 0.022, 8));
  const sockAnkleGeo = tGeo(new THREE.CylinderGeometry(0.034, 0.031, 0.055, 8));
  const sockLongGeo = tGeo(new THREE.CylinderGeometry(0.044, 0.033, 0.35, 8));
  const sockBandGeo = tGeo(new THREE.CylinderGeometry(0.046, 0.045, 0.034, 8));

  // Sculpted shoe / football cleat (total height ~0.072m, seated cleanly at sole bottom)
  const shoeSoleGeo = tGeo(new THREE.BoxGeometry(0.086, 0.018, 0.196));
  const shoeUpperGeo = tGeo(new THREE.BoxGeometry(0.08, 0.042, 0.145));
  const shoeToeGeo = tGeo(new THREE.SphereGeometry(0.041, 8, 6));
  shoeToeGeo.scale(0.98, 0.56, 1.28);
  const shoeHeelGeo = tGeo(new THREE.CylinderGeometry(0.038, 0.04, 0.052, 8));
  const shoeLaceGeo = tGeo(new THREE.BoxGeometry(0.044, 0.012, 0.068));
  const cleatStripeGeo = tGeo(new THREE.BoxGeometry(0.084, 0.014, 0.072));

  // Sculpted backpack & props
  const packBodyGeo = tGeo(buildRoundedBackpackGeo());
  const packPocketGeo = tGeo(new THREE.BoxGeometry(0.18, 0.125, 0.048));
  const packZipGeo = tGeo(new THREE.BoxGeometry(0.165, 0.008, 0.008));
  const packLoopGeo = tGeo(new THREE.TorusGeometry(0.028, 0.006, 4, 8, Math.PI));
  const packStrapGeo = tGeo(new THREE.BoxGeometry(0.032, 0.34, 0.014));
  const packBottleGeo = tGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.12, 8));
  const folderGeo = tGeo(new THREE.BoxGeometry(0.026, 0.27, 0.21));
  const whistleGeo = tGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.028, 6));
  whistleGeo.rotateZ(Math.PI * 0.5);

  const shadowGeo = tGeo(new THREE.PlaneGeometry(0.78, 0.78));
  shadowGeo.rotateX(-Math.PI * 0.5);

  // Pre-merge static same-material assemblies to cut draw calls ~35% while keeping every sculpted detail
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const mergeParts = (
    parts: {
      geo: THREE.BufferGeometry;
      pos?: [number, number, number];
      rot?: [number, number, number];
      scale?: number;
    }[],
  ): THREE.BufferGeometry => {
    const clones = parts.map(({ geo, pos, rot, scale }) => {
      const c = geo.index ? geo.toNonIndexed() : geo.clone();
      for (const attr of Object.keys(c.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
          c.deleteAttribute(attr);
        }
      }
      if (!c.attributes.normal) c.computeVertexNormals();
      _p.set(pos ? pos[0] : 0, pos ? pos[1] : 0, pos ? pos[2] : 0);
      _e.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0, 'XYZ');
      _q.setFromEuler(_e);
      const sc = scale ?? 1;
      _s.set(sc, sc, sc);
      _m.compose(_p, _q, _s);
      c.applyMatrix4(_m);
      return c;
    });
    const merged = mergeGeometries(clones, false);
    clones.forEach((c) => c.dispose());
    if (!merged) throw new Error('Failed to merge human sub-geometry');
    return tGeo(merged);
  };

  const faceFeaturesGeo = mergeParts([
    { geo: noseGeo, pos: [0, -0.016, 0.098], rot: [0.26, 0, 0] },
    { geo: earGeo, pos: [-0.094, -0.008, -0.004] },
    { geo: earGeo, pos: [0.094, -0.008, -0.004] },
  ]);
  const glassesMergedGeo = mergeParts([
    { geo: glassRimGeo, pos: [-0.036, 0.005, 0.098] },
    { geo: glassRimGeo, pos: [0.036, 0.005, 0.098] },
    { geo: glassBridgeGeo, pos: [0, 0.006, 0.1] },
  ]);
  const hairGuardGeo = mergeParts([
    { geo: hairCrewGeo, pos: [0, 0.014, -0.012], rot: [-0.26, 0, 0] },
    { geo: hairBackShortGeo, pos: [0, -0.006, -0.052] },
  ]);
  const capDarkMergedGeo = mergeParts([
    { geo: capBandGeo, pos: [0, 0.068, -0.004] },
    { geo: capBrimGeo, pos: [0, 0.06, 0.022], rot: [0.08, 0, 0] },
  ]);
  const hairBoy0Geo = mergeParts([
    { geo: hairCrownGeo, pos: [0, 0.016, -0.014], rot: [-0.26, 0, 0] },
    { geo: hairBackShortGeo, pos: [0, -0.008, -0.054] },
    { geo: hairQuiffGeo, pos: [-0.01, 0.096, 0.044], rot: [-0.22, -0.12, 0.12] },
    { geo: hairSideburnGeo, pos: [-0.088, 0.008, 0.014] },
    { geo: hairSideburnGeo, pos: [0.088, 0.008, 0.014] },
  ]);
  const hairBoy1Geo = mergeParts([
    { geo: hairCrewGeo, pos: [0, 0.014, -0.014], rot: [-0.28, 0, 0] },
    { geo: hairBackShortGeo, pos: [0, -0.008, -0.052] },
    { geo: hairSideburnGeo, pos: [-0.088, 0.008, 0.014] },
    { geo: hairSideburnGeo, pos: [0.088, 0.008, 0.014] },
  ]);
  const hairBoy2Geo = mergeParts([
    { geo: hairCrownGeo, pos: [0, 0.018, -0.012], rot: [-0.24, 0, 0] },
    { geo: hairBackShortGeo, pos: [0, -0.008, -0.056] },
    { geo: hairWavyTopGeo, pos: [0.008, 0.1, 0.008], rot: [0, 0, -0.14] },
    { geo: hairFringeGeo, pos: [0.018, 0.072, 0.078], rot: [0.26, 0.18, -0.22] },
    { geo: hairSideburnGeo, pos: [-0.088, 0.008, 0.014] },
    { geo: hairSideburnGeo, pos: [0.088, 0.008, 0.014] },
  ]);
  const hairBoyGeos = [hairBoy0Geo, hairBoy1Geo, hairBoy2Geo];
  const hairGirlBunGeo = mergeParts([
    { geo: hairCrownGeo, pos: [0, 0.016, -0.014], rot: [-0.28, 0, 0] },
    { geo: hairBackLongGeo, pos: [0, -0.016, -0.058] },
    { geo: hairWispGeo, pos: [-0.088, -0.012, 0.012], rot: [0, 0, -0.14] },
    { geo: hairWispGeo, pos: [0.088, -0.012, 0.012], rot: [0, 0, 0.14] },
    { geo: hairBunGeo, pos: [0, -0.018, -0.128] },
  ]);
  const hairGirlBraidGeo = mergeParts([
    { geo: hairCrownGeo, pos: [0, 0.016, -0.014], rot: [-0.28, 0, 0] },
    { geo: hairBackLongGeo, pos: [0, -0.016, -0.058] },
    { geo: hairWispGeo, pos: [-0.088, -0.012, 0.012], rot: [0, 0, -0.14] },
    { geo: hairWispGeo, pos: [0.088, -0.012, 0.012], rot: [0, 0, 0.14] },
    { geo: hairBraidGeo, pos: [-0.064, -0.118, -0.092], rot: [0.14, 0, -0.12] },
    { geo: hairBraidGeo, pos: [0.064, -0.118, -0.092], rot: [0.14, 0, 0.12] },
  ]);
  const hairRibbonTwinGeo = mergeParts([
    { geo: hairRibbonGeo, pos: [-0.056, -0.022, -0.096], rot: [Math.PI * 0.45, 0, 0], scale: 0.68 },
    { geo: hairRibbonGeo, pos: [0.056, -0.022, -0.096], rot: [Math.PI * 0.45, 0, 0], scale: 0.68 },
  ]);
  const packWornShellGeo = mergeParts([
    { geo: packBodyGeo, pos: [0, 0.01, -0.155] },
    { geo: packLoopGeo, pos: [0, 0.175, -0.145] },
    { geo: packStrapGeo, pos: [-0.095, 0.03, 0.096], rot: [0, 0, -0.04] },
    { geo: packStrapGeo, pos: [0.095, 0.03, 0.096], rot: [0, 0, 0.04] },
  ]);
  const packZipsMergedGeo = mergeParts([
    { geo: packZipGeo, pos: [0, 0.002, -0.24] },
    { geo: packZipGeo, pos: [0, 0.158, -0.148] },
  ]);
  const lanyardVGeo = mergeParts([
    { geo: lanyardStrapGeo, pos: [-0.032, 0.125, 0], rot: [0, 0, 0.28] },
    { geo: lanyardStrapGeo, pos: [0.032, 0.125, 0], rot: [0, 0, -0.28] },
  ]);
  const shoeUpperMergedGeo = mergeParts([
    { geo: shoeUpperGeo, pos: [0, 0.037, 0.018] },
    { geo: shoeHeelGeo, pos: [0, 0.044, -0.03] },
    { geo: shoeToeGeo, pos: [0, 0.036, 0.088] },
  ]);
  const shoeSoleMergedGeo = mergeParts([
    { geo: shoeSoleGeo, pos: [0, 0.009, 0.036] },
    { geo: shoeLaceGeo, pos: [0, 0.056, 0.042], rot: [0.22, 0, 0] },
  ]);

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

  const addHead: HumanAssets['addHead'] = (headGroup, opts) => {
    const idx = Math.abs(opts.toneIdx) % SKIN_TONES.length;
    const skinMat = skinMats[idx];
    const faceMat =
      opts.gender === 'female'
        ? faceFemaleMats[idx]
        : opts.gender === 'adult_m'
          ? faceAdultMats[idx]
          : faceMaleMats[idx];
    const hairMat = hairMats[Math.abs(opts.hairMatIdx) % hairMats.length];

    // Main sculpted head with realistic painted face on +Z (casts the crisp head shadow)
    put(headGroup, headGeo, faceMat, 0, 0, 0, true);
    put(headGroup, faceFeaturesGeo, skinMat, 0, 0, 0, false);

    if (opts.glasses) {
      put(headGroup, glassesMergedGeo, glassesMat, 0, 0, 0, false);
    }

    if (opts.isGuard) {
      put(headGroup, hairGuardGeo, hairMat, 0, 0, 0, false);
      put(headGroup, capCrownGeo, guardCap, 0, 0.096, -0.004, false);
      put(headGroup, capDarkMergedGeo, shoeDark, 0, 0, 0, false);
      put(headGroup, capEmblemGeo, goldBadge, 0, 0.096, 0.106, false);
      return;
    }

    if (opts.gender === 'female') {
      const ribMat = (opts.ribbonIdx ?? 0) % 2 === 0 ? ribbonWhite : ribbonGreen;
      if (opts.hairStyle % 2 === 0) {
        put(headGroup, hairGirlBunGeo, hairMat, 0, 0, 0, false);
        const rib = put(headGroup, hairRibbonGeo, ribMat, 0, -0.018, -0.104, false);
        rib.rotation.x = Math.PI * 0.08;
      } else {
        put(headGroup, hairGirlBraidGeo, hairMat, 0, 0, 0, false);
        put(headGroup, hairRibbonTwinGeo, ribMat, 0, 0, 0, false);
      }
      return;
    }

    put(headGroup, hairBoyGeos[Math.abs(opts.hairStyle) % 3], hairMat, 0, 0, 0, false);
  };

  const addBackpack: HumanAssets['addBackpack'] = (body, packMat, hasBottle) => {
    put(body, packWornShellGeo, packMat, 0, 0, 0, true);
    put(body, packPocketGeo, shoeDark, 0, -0.055, -0.215, false);
    put(body, packZipsMergedGeo, metalBuckle, 0, 0, 0, false);
    if (hasBottle) {
      put(body, packBottleGeo, bottleMat, 0.142, -0.045, -0.155, false);
    }
  };

  const addIdCard: HumanAssets['addIdCard'] = (body, green, zOffset = 0.106) => {
    const lMat = green ? lanyardGreen : lanyardNavy;
    put(body, lanyardVGeo, lMat, 0, 0, zOffset - 0.002, false);
    put(body, idCardGeo, idCardMat, 0, 0.018, zOffset, false);
  };

  const addShoe: HumanAssets['addShoe'] = (parent, ySoleBottom, zCenter, upperMat, soleMat, stripeMat) => {
    put(parent, shoeSoleMergedGeo, soleMat, 0, ySoleBottom, zCenter, false);
    put(parent, shoeUpperMergedGeo, upperMat, 0, ySoleBottom, zCenter, true);
    if (stripeMat) {
      const st = put(parent, cleatStripeGeo, stripeMat, 0, ySoleBottom + 0.035, zCenter + 0.032, false);
      st.rotation.x = -0.08;
    }
  };

  return {
    skinMats,
    faceMaleMats,
    faceFemaleMats,
    faceAdultMats,
    hairMats,
    whiteShirt,
    whiteShirtPlain,
    whiteKamiz,
    navyPant,
    charcoalPant,
    whiteSalwar,
    navyTie,
    greenTie,
    greenSash,
    navySash,
    guardKhaki,
    guardCap,
    teacherShirts,
    sareeMats,
    sareeTrim,
    packMats,
    playerPack,
    shoeDark,
    shoeSole,
    sockWhite,
    leatherBelt,
    metalBuckle,
    goldBadge,
    idCardMat,
    lanyardNavy,
    lanyardGreen,
    glassesMat,
    ribbonWhite,
    ribbonGreen,
    bottleMat,
    folderBrown,
    watchMat,
    kits,
    clothBump,
    headGeo,
    noseGeo,
    earGeo,
    glassRimGeo,
    glassBridgeGeo,
    neckGeo,
    hairCrownGeo,
    hairBackShortGeo,
    hairQuiffGeo,
    hairSideburnGeo,
    hairWavyTopGeo,
    hairFringeGeo,
    hairCrewGeo,
    hairBackLongGeo,
    hairBunGeo,
    hairBraidGeo,
    hairRibbonGeo,
    hairWispGeo,
    capCrownGeo,
    capBrimGeo,
    capBandGeo,
    capEmblemGeo,
    torsoMaleGeo,
    torsoFemaleGeo,
    torsoBlouseGeo,
    pelvisGeo,
    pelvisFemaleGeo,
    kamizSkirtGeo,
    sareeSkirtGeo,
    beltGeo,
    buckleGeo,
    collarBaseGeo,
    collarLapelGeo,
    tieKnotGeo,
    tieBladeGeo,
    sashDrapeGeo,
    lanyardStrapGeo,
    idCardGeo,
    armbandGeo,
    shoulderGeo,
    upperArmGeo,
    sleeveShortGeo,
    sleeveCuffGeo,
    elbowGeo,
    forearmGeo,
    forearmLongGeo,
    handPalmGeo,
    handThumbGeo,
    gloveGeo,
    gloveCuffGeo,
    watchGeo,
    thighGeo,
    thighPantGeo,
    shortLegGeo,
    kneeGeo,
    shinGeo,
    shinPantGeo,
    pantCuffGeo,
    sockAnkleGeo,
    sockLongGeo,
    sockBandGeo,
    shoeUpperGeo,
    shoeToeGeo,
    shoeSoleGeo,
    shoeHeelGeo,
    shoeLaceGeo,
    cleatStripeGeo,
    packBodyGeo,
    packPocketGeo,
    packZipGeo,
    packLoopGeo,
    packStrapGeo,
    packBottleGeo,
    folderGeo,
    whistleGeo,
    shadowGeo,
    addHead,
    addBackpack,
    addIdCard,
    addShoe,
    dispose: () => {
      mats.forEach((m) => m.dispose());
      geos.forEach((g) => g.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
