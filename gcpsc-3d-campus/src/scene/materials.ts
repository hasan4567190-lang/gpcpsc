import * as THREE from 'three';
import { FOOTBALL_FIELD } from './constants';
import type { TextureBundle } from './textures';

export interface MaterialLibrary {
  brick: THREE.MeshStandardMaterial;
  brickSideGrey: THREE.MeshStandardMaterial;
  brickBandWhite: THREE.MeshStandardMaterial;
  whitePlaster: THREE.MeshStandardMaterial;
  whitePlasterExpanded: THREE.MeshStandardMaterial;
  whiteSoffit: THREE.MeshStandardMaterial;
  plinthConcrete: THREE.MeshStandardMaterial;
  stepConcrete: THREE.MeshStandardMaterial;
  ochreFascia: THREE.MeshStandardMaterial;
  brickFascia: THREE.MeshStandardMaterial;
  creamRailing: THREE.MeshStandardMaterial;
  roofRailing: THREE.MeshStandardMaterial;
  darkAluminum: THREE.MeshStandardMaterial;
  whiteAluminum: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshPhysicalMaterial;
  clearGlass: THREE.MeshPhysicalMaterial;
  lobbyGlass: THREE.MeshPhysicalMaterial;
  signClassic: THREE.MeshStandardMaterial;
  signExpanded: THREE.MeshStandardMaterial;
  banner: THREE.MeshStandardMaterial;
  woodDoor: THREE.MeshStandardMaterial;
  benchWood: THREE.MeshStandardMaterial;
  steelDark: THREE.MeshStandardMaterial;
  steelSilver: THREE.MeshStandardMaterial;
  brassGold: THREE.MeshStandardMaterial;
  courtyardTile: THREE.MeshStandardMaterial;
  corridorTile: THREE.MeshStandardMaterial;
  walkway: THREE.MeshStandardMaterial;
  roofSurface: THREE.MeshStandardMaterial;
  asphalt: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  grassBlade: THREE.MeshStandardMaterial;
  hedge: THREE.MeshStandardMaterial;
  soil: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  marigold: THREE.MeshStandardMaterial;
  flag: THREE.MeshStandardMaterial;
  schoolFlag: THREE.MeshStandardMaterial;
  greenboard: THREE.MeshStandardMaterial;
  classroomWall: THREE.MeshStandardMaterial;
  classroomLamp: THREE.MeshStandardMaterial;
  lampBulb: THREE.MeshStandardMaterial;
  lampHalo: THREE.MeshBasicMaterial;
  waterTankBlue: THREE.MeshStandardMaterial;
  waterTankWhite: THREE.MeshStandardMaterial;
  umbrella: THREE.MeshStandardMaterial;
  fieldLine: THREE.MeshBasicMaterial;
  roadYellow: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  edgeAo: THREE.MeshBasicMaterial;
  darkRecess: THREE.MeshStandardMaterial;
  stairNosing: THREE.MeshStandardMaterial;
  accentGreen: THREE.MeshStandardMaterial;
  binBlue: THREE.MeshStandardMaterial;
  safetyRed: THREE.MeshStandardMaterial;
  terracottaPot: THREE.MeshStandardMaterial;
  solarPanel: THREE.MeshPhysicalMaterial;
  frostedGlass: THREE.MeshStandardMaterial;
  noticeBoard: THREE.MeshStandardMaterial;
  stairsRight: THREE.MeshStandardMaterial;
  stairsLeft: THREE.MeshStandardMaterial;
  collegeSign: THREE.MeshStandardMaterial;
  gateSign: THREE.MeshStandardMaterial;
  liftSign: THREE.MeshStandardMaterial;
  floor6Sign: THREE.MeshStandardMaterial;
  collegeBoard: THREE.MeshStandardMaterial;
  busSide: THREE.MeshStandardMaterial;
  wallClock: THREE.MeshStandardMaterial;
  classroomChart: THREE.MeshStandardMaterial;
  acGrille: THREE.MeshStandardMaterial;
  distantTree: THREE.MeshStandardMaterial;
  distantBuilding: THREE.MeshStandardMaterial;
  mirrorSteel: THREE.MeshStandardMaterial;
  floorSigns: THREE.MeshStandardMaterial[];
  setEveningGlow: (intensity: number) => void;
  dispose: () => void;
}

export function createCampusMaterials(
  tex: TextureBundle,
  isSoftwareGl: boolean,
): MaterialLibrary {
  const all: THREE.Material[] = [];
  const track = <T extends THREE.Material>(m: T): T => {
    all.push(m);
    return m;
  };

  const brick = track(
    new THREE.MeshStandardMaterial({
      map: tex.brickMap,
      normalMap: tex.brickNormal,
      normalScale: new THREE.Vector2(0.92, 0.92),
      roughnessMap: tex.brickRough,
      roughness: 1.0,
      metalness: 0.0,
    }),
  );

  // Cool blue-grey right-side plaster wall of brick block (matches Photo 1)
  const brickSideGrey = track(
    new THREE.MeshStandardMaterial({
      color: 0x92a4b6,
      map: tex.plasterMap,
      normalMap: tex.plasterNormal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: tex.plasterRough,
      roughness: 1.0,
      metalness: 0.0,
    }),
  );

  // Crisp light-grey/white concrete slab fascia bands across the brick facade
  const brickBandWhite = track(
    new THREE.MeshStandardMaterial({
      color: 0xdce0e4,
      map: tex.plasterMap,
      normalMap: tex.plasterNormal,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughness: 0.84,
      metalness: 0.0,
    }),
  );

  // Main white building exterior plaster (warm-ivory under warm sun, cool blue-white in shade)
  const whitePlaster = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4f2ec,
      map: tex.plasterMap,
      normalMap: tex.plasterNormal,
      normalScale: new THREE.Vector2(0.34, 0.34),
      roughnessMap: tex.plasterRough,
      roughness: 1.0,
      metalness: 0.0,
    }),
  );

  // Subtle cool-grey plaster tint used on expanded upper extension (matches Photo 2)
  const whitePlasterExpanded = track(
    new THREE.MeshStandardMaterial({
      color: 0xc2ccd6,
      map: tex.plasterMap,
      normalMap: tex.plasterNormal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: tex.plasterRough,
      roughness: 1.0,
      metalness: 0.0,
    }),
  );

  const whiteSoffit = track(
    new THREE.MeshStandardMaterial({
      color: 0xe3e0d8,
      map: tex.plasterMap,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const plinthConcrete = track(
    new THREE.MeshStandardMaterial({
      color: 0xb5b2aa,
      map: tex.plasterMap,
      normalMap: tex.plasterNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const stepConcrete = track(
    new THREE.MeshStandardMaterial({
      color: 0xd0ccc3,
      map: tex.plasterMap,
      normalMap: tex.plasterNormal,
      normalScale: new THREE.Vector2(0.3, 0.3),
      roughness: 0.84,
      metalness: 0.0,
    }),
  );

  const ochreFascia = track(
    new THREE.MeshStandardMaterial({
      map: tex.ochreMap,
      roughness: 0.78,
      metalness: 0.02,
    }),
  );

  const brickFascia = track(
    new THREE.MeshStandardMaterial({
      map: tex.brickFasciaMap,
      bumpMap: tex.brickFasciaBump,
      bumpScale: 0.028,
      roughness: 0.86,
      metalness: 0.0,
    }),
  );

  // Iconic warm cream tubular metal balcony railings (Photo 3)
  const creamRailing = track(
    new THREE.MeshStandardMaterial({
      color: 0xe7dfc7,
      roughness: 0.32,
      metalness: 0.48,
      envMapIntensity: 1.25,
    }),
  );

  // Light silver-white tubular steel rooftop safety railings
  const roofRailing = track(
    new THREE.MeshStandardMaterial({
      color: 0xdfe4ea,
      roughness: 0.28,
      metalness: 0.62,
      envMapIntensity: 1.3,
    }),
  );

  const darkAluminum = track(
    new THREE.MeshStandardMaterial({
      color: 0x262c32,
      roughness: 0.34,
      metalness: 0.68,
      envMapIntensity: 1.25,
    }),
  );

  const whiteAluminum = track(
    new THREE.MeshStandardMaterial({
      color: 0xe8eaec,
      roughness: 0.3,
      metalness: 0.52,
      envMapIntensity: 1.25,
    }),
  );

  // Reflective tinted exterior window glass (crisp outdoor sky-dome PMREM reflections)
  const windowGlass = track(
    new THREE.MeshPhysicalMaterial({
      map: tex.windowMap,
      emissive: new THREE.Color(0xffdfa6),
      emissiveMap: tex.windowEmissive,
      emissiveIntensity: 0.0,
      roughness: 0.1,
      metalness: 0.22,
      reflectivity: 0.95,
      envMapIntensity: 1.48,
      clearcoat: isSoftwareGl ? 0.0 : 0.95,
      clearcoatRoughness: 0.06,
    }),
  );

  // Semi-transparent glass for skybridge & showcase classroom so interiors are visible!
  const clearGlass = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x627a86,
      transparent: true,
      opacity: 0.46,
      roughness: 0.06,
      metalness: 0.16,
      reflectivity: 0.95,
      envMapIntensity: 1.35,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const lobbyGlass = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x16222b,
      emissive: new THREE.Color(0xffd794),
      emissiveIntensity: 0.0,
      transparent: true,
      opacity: 0.7,
      roughness: 0.08,
      metalness: 0.26,
      envMapIntensity: 1.42,
      clearcoat: isSoftwareGl ? 0.0 : 0.95,
      clearcoatRoughness: 0.05,
    }),
  );

  const signClassic = track(
    new THREE.MeshStandardMaterial({
      map: tex.signClassicMap,
      bumpMap: tex.signClassicBump,
      bumpScale: 0.055,
      roughness: 0.78,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  const signExpanded = track(
    new THREE.MeshStandardMaterial({
      map: tex.signExpandedMap,
      bumpMap: tex.signClassicBump,
      bumpScale: 0.055,
      transparent: true,
      alphaTest: 0.02,
      depthWrite: false,
      roughness: 0.72,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  const banner = track(
    new THREE.MeshStandardMaterial({
      map: tex.bannerMap,
      roughness: 0.65,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );

  const woodDoor = track(
    new THREE.MeshStandardMaterial({
      map: tex.woodMap,
      normalMap: tex.woodNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: tex.woodRough,
      color: 0xbc916e,
      roughness: 1.0,
      metalness: 0.0,
    }),
  );

  const benchWood = track(
    new THREE.MeshStandardMaterial({
      map: tex.woodMap,
      normalMap: tex.woodNormal,
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughnessMap: tex.woodRough,
      color: 0xdcaf7e,
      roughness: 1.0,
      metalness: 0.0,
    }),
  );

  const steelDark = track(
    new THREE.MeshStandardMaterial({
      color: 0x2f353b,
      roughness: 0.38,
      metalness: 0.75,
      envMapIntensity: 1.2,
    }),
  );

  const steelSilver = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4dae0,
      roughness: 0.22,
      metalness: 0.88,
      envMapIntensity: 1.4,
    }),
  );

  const brassGold = track(
    new THREE.MeshStandardMaterial({
      color: 0xd9b45a,
      roughness: 0.24,
      metalness: 0.86,
      envMapIntensity: 1.4,
    }),
  );

  const courtyardTile = track(
    new THREE.MeshStandardMaterial({
      map: tex.courtyardMap,
      normalMap: tex.courtyardNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: tex.courtyardRough,
      roughness: 1.0,
      metalness: 0.02,
      envMapIntensity: 0.85,
    }),
  );

  const corridorTile = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.corridorTileMap,
      normalMap: tex.corridorNormal,
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughnessMap: tex.corridorRough,
      roughness: 1.0,
      metalness: 0.02,
      envMapIntensity: 0.9,
    }),
  );

  const walkway = track(
    new THREE.MeshStandardMaterial({
      map: tex.concreteMap,
      normalMap: tex.concreteNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: tex.concreteRough,
      roughness: 1.0,
      metalness: 0.0,
    }),
  );

  const roofSurface = track(
    new THREE.MeshStandardMaterial({
      map: tex.roofMap,
      normalMap: tex.roofNormal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: tex.roofRough,
      roughness: 1.0,
      metalness: 0.0,
    }),
  );

  const asphalt = track(
    new THREE.MeshStandardMaterial({
      map: tex.asphaltMap,
      normalMap: tex.asphaltNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const grass = track(
    new THREE.MeshStandardMaterial({
      map: tex.grassMap,
      normalMap: tex.grassNormal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  // World-space macro anti-tiling variation + authentic mowed stripes inside the football pitch
  grass.customProgramCacheKey = () => 'gcpsc-grass-v2';
  grass.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vGrassWorldPos;',
      )
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvGrassWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vGrassWorldPos;
float gHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float gNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x),
    mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  vec2 gp = vGrassWorldPos.xz;
  float nMacro = gNoise(gp * 0.022) * 0.62 + gNoise(gp * 0.068 + 13.7) * 0.38;
  float nWarm = gNoise(gp * 0.036 + 41.2);
  vec3 tint = mix(vec3(0.84, 0.90, 0.80), vec3(1.14, 1.12, 0.96), nMacro);
  tint *= mix(vec3(0.95, 1.02, 0.98), vec3(1.06, 0.99, 0.90), nWarm);

  // Subtle alternating mowed turf stripes strictly inside the football pitch
  float inX = smoothstep(${(FOOTBALL_FIELD.minX - 0.6).toFixed(1)}, ${(FOOTBALL_FIELD.minX + 0.4).toFixed(1)}, gp.x)
            * (1.0 - smoothstep(${(FOOTBALL_FIELD.maxX - 0.4).toFixed(1)}, ${(FOOTBALL_FIELD.maxX + 0.6).toFixed(1)}, gp.x));
  float inZ = smoothstep(${(FOOTBALL_FIELD.minZ - 0.6).toFixed(1)}, ${(FOOTBALL_FIELD.minZ + 0.4).toFixed(1)}, gp.y)
            * (1.0 - smoothstep(${(FOOTBALL_FIELD.maxZ - 0.4).toFixed(1)}, ${(FOOTBALL_FIELD.maxZ + 0.6).toFixed(1)}, gp.y));
  float inPitch = inX * inZ;
  float stripeCoord = (gp.x - ${FOOTBALL_FIELD.minX.toFixed(1)}) / 5.1667;
  float stripe = smoothstep(-0.12, 0.12, sin(stripeCoord * 3.14159265));
  float crossStripe = smoothstep(-0.15, 0.15, sin((gp.y - ${FOOTBALL_FIELD.minZ.toFixed(1)}) / 6.0 * 3.14159265));
  vec3 pitchMod = mix(vec3(0.90, 0.96, 0.88), vec3(1.13, 1.14, 1.02), stripe);
  pitchMod *= mix(0.975, 1.025, crossStripe);
  tint = mix(tint, tint * 0.55 + pitchMod * 0.52, inPitch);

  diffuseColor.rgb *= tint;
}`,
      );
  };

  const grassBlade = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff, // tinted per-instance
      roughness: 0.86,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );

  const hedge = track(
    new THREE.MeshStandardMaterial({
      map: tex.hedgeMap,
      normalMap: tex.hedgeNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const soil = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b2c20,
      roughness: 0.98,
      metalness: 0.0,
    }),
  );

  const bark = track(
    new THREE.MeshStandardMaterial({
      map: tex.barkMap,
      normalMap: tex.barkNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.95,
      metalness: 0.0,
    }),
  );

  const foliage = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff, // tinted per-instance via InstancedMesh.setColorAt
      map: tex.foliageMap,
      normalMap: tex.foliageNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.84,
      metalness: 0.0,
      flatShading: false,
    }),
  );

  const marigold = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff, // tinted per-instance
      roughness: 0.72,
      metalness: 0.0,
    }),
  );

  const flag = track(
    new THREE.MeshStandardMaterial({
      map: tex.flagMap,
      roughness: 0.78,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );

  const schoolFlag = track(
    new THREE.MeshStandardMaterial({
      map: tex.schoolFlagMap,
      color: 0xf4f4f4,
      roughness: 0.78,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );

  const greenboard = track(
    new THREE.MeshStandardMaterial({
      map: tex.boardMap,
      roughness: 0.78,
      metalness: 0.0,
    }),
  );

  const classroomWall = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4f1e6,
      map: tex.plasterMap,
      normalMap: tex.plasterNormal,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughness: 0.9,
      metalness: 0.0,
    }),
  );

  const classroomLamp = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xfff4d6),
      emissiveIntensity: 0.65,
      roughness: 0.3,
    }),
  );

  const lampBulb = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      emissive: new THREE.Color(0xffd280),
      emissiveIntensity: 0.0,
      roughness: 0.2,
    }),
  );

  const lampHalo = track(
    new THREE.MeshBasicMaterial({
      map: tex.lampHaloMap,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );

  const waterTankBlue = track(
    new THREE.MeshStandardMaterial({
      color: 0x1d5f8f,
      bumpMap: tex.waterTankBump,
      bumpScale: 0.032,
      roughness: 0.38,
      metalness: 0.08,
    }),
  );

  const waterTankWhite = track(
    new THREE.MeshStandardMaterial({
      color: 0xe6e8ea,
      bumpMap: tex.waterTankBump,
      bumpScale: 0.032,
      roughness: 0.42,
      metalness: 0.05,
    }),
  );

  const umbrella = track(
    new THREE.MeshStandardMaterial({
      map: tex.umbrellaMap,
      roughness: 0.72,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );

  const fieldLine = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  const roadYellow = track(
    new THREE.MeshStandardMaterial({
      color: 0xdcb03a,
      roughness: 0.76,
      metalness: 0.0,
    }),
  );

  const contactShadow = track(
    new THREE.MeshBasicMaterial({
      map: tex.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );

  const edgeAo = track(
    new THREE.MeshBasicMaterial({
      map: tex.edgeAoMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );

  const darkRecess = track(
    new THREE.MeshStandardMaterial({
      color: 0x262a2e,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  // Dark granite / charcoal anti-slip nosing & baseboard skirting
  const stairNosing = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4046,
      roughness: 0.56,
      metalness: 0.08,
    }),
  );

  // Deep cantonment green trim for door number plates & sign frames
  const accentGreen = track(
    new THREE.MeshStandardMaterial({
      color: 0x1b4332,
      roughness: 0.52,
      metalness: 0.08,
    }),
  );

  const binBlue = track(
    new THREE.MeshStandardMaterial({
      color: 0x1d5d9b,
      roughness: 0.46,
      metalness: 0.14,
    }),
  );

  const safetyRed = track(
    new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      roughness: 0.36,
      metalness: 0.18,
    }),
  );

  const terracottaPot = track(
    new THREE.MeshStandardMaterial({
      color: 0x9c4e36,
      normalMap: tex.plasterNormal,
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughness: 0.84,
      metalness: 0.0,
    }),
  );

  const solarPanel = track(
    new THREE.MeshPhysicalMaterial({
      map: tex.solarPanelMap,
      roughness: 0.14,
      metalness: 0.48,
      reflectivity: 0.92,
      envMapIntensity: 1.5,
      clearcoat: isSoftwareGl ? 0.0 : 0.9,
      clearcoatRoughness: 0.08,
    }),
  );

  const frostedGlass = track(
    new THREE.MeshStandardMaterial({
      color: 0xdce8f0,
      emissive: new THREE.Color(0xd8e8f5),
      emissiveIntensity: 0.28,
      roughness: 0.32,
      metalness: 0.06,
    }),
  );

  const noticeBoard = track(
    new THREE.MeshStandardMaterial({
      map: tex.noticeBoardMap,
      roughness: 0.72,
      metalness: 0.02,
    }),
  );

  const stairsRight = track(
    new THREE.MeshStandardMaterial({
      map: tex.stairsRightMap,
      roughness: 0.52,
      metalness: 0.04,
    }),
  );

  const stairsLeft = track(
    new THREE.MeshStandardMaterial({
      map: tex.stairsLeftMap,
      roughness: 0.52,
      metalness: 0.04,
    }),
  );

  const collegeSign = track(
    new THREE.MeshStandardMaterial({
      map: tex.collegeSignMap,
      emissive: new THREE.Color(0xfff5dc),
      emissiveMap: tex.collegeSignMap,
      emissiveIntensity: 0.0,
      roughness: 0.44,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  const liftSign = track(
    new THREE.MeshStandardMaterial({
      map: tex.liftSignMap,
      roughness: 0.48,
      metalness: 0.06,
    }),
  );

  const floor6Sign = track(
    new THREE.MeshStandardMaterial({
      map: tex.floor6SignMap,
      roughness: 0.48,
      metalness: 0.04,
    }),
  );

  const collegeBoard = track(
    new THREE.MeshStandardMaterial({
      map: tex.collegeBoardMap,
      roughness: 0.78,
      metalness: 0.0,
    }),
  );

  const gateSign = track(
    new THREE.MeshStandardMaterial({
      map: tex.gateSignMap,
      emissive: new THREE.Color(0xfff4d6),
      emissiveMap: tex.gateSignMap,
      emissiveIntensity: 0.0,
      roughness: 0.44,
      metalness: 0.08,
    }),
  );

  const busSide = track(
    new THREE.MeshStandardMaterial({
      map: tex.busSideMap,
      roughness: 0.34,
      metalness: 0.18,
      envMapIntensity: 1.15,
    }),
  );

  const wallClock = track(
    new THREE.MeshStandardMaterial({
      map: tex.wallClockMap,
      roughness: 0.42,
      metalness: 0.04,
    }),
  );

  const classroomChart = track(
    new THREE.MeshStandardMaterial({
      map: tex.classroomChartMap,
      roughness: 0.68,
      metalness: 0.0,
    }),
  );

  const acGrille = track(
    new THREE.MeshStandardMaterial({
      map: tex.acGrilleMap,
      roughness: 0.58,
      metalness: 0.28,
    }),
  );

  const distantTree = track(
    new THREE.MeshStandardMaterial({
      color: 0x4f7848,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );

  const distantBuilding = track(
    new THREE.MeshStandardMaterial({
      color: 0xc2cdd4,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const mirrorSteel = track(
    new THREE.MeshStandardMaterial({
      color: 0xdce4ec,
      roughness: 0.08,
      metalness: 0.92,
      envMapIntensity: 1.45,
    }),
  );

  const floorSigns = tex.floorSignMaps.map((map) =>
    track(
      new THREE.MeshStandardMaterial({
        map,
        roughness: 0.48,
        metalness: 0.04,
      }),
    ),
  );

  const setEveningGlow = (intensity: number) => {
    windowGlass.emissiveIntensity = intensity * 0.95;
    lobbyGlass.emissiveIntensity = intensity * 0.78;
    lampBulb.emissiveIntensity = intensity * 2.6;
    lampHalo.opacity = intensity * 0.78;
    classroomLamp.emissiveIntensity = 0.65 + intensity * 1.45;
    frostedGlass.emissiveIntensity = 0.28 + intensity * 0.55;
    collegeSign.emissiveIntensity = intensity * 0.52;
    gateSign.emissiveIntensity = intensity * 0.48;
  };

  return {
    brick,
    brickSideGrey,
    brickBandWhite,
    whitePlaster,
    whitePlasterExpanded,
    whiteSoffit,
    plinthConcrete,
    stepConcrete,
    ochreFascia,
    brickFascia,
    creamRailing,
    roofRailing,
    darkAluminum,
    whiteAluminum,
    windowGlass,
    clearGlass,
    lobbyGlass,
    signClassic,
    signExpanded,
    banner,
    woodDoor,
    benchWood,
    steelDark,
    steelSilver,
    brassGold,
    courtyardTile,
    corridorTile,
    walkway,
    roofSurface,
    asphalt,
    grass,
    grassBlade,
    hedge,
    soil,
    bark,
    foliage,
    marigold,
    flag,
    schoolFlag,
    greenboard,
    classroomWall,
    classroomLamp,
    lampBulb,
    lampHalo,
    waterTankBlue,
    waterTankWhite,
    umbrella,
    fieldLine,
    roadYellow,
    contactShadow,
    edgeAo,
    darkRecess,
    stairNosing,
    accentGreen,
    binBlue,
    safetyRed,
    terracottaPot,
    solarPanel,
    frostedGlass,
    noticeBoard,
    stairsRight,
    stairsLeft,
    collegeSign,
    gateSign,
    liftSign,
    floor6Sign,
    collegeBoard,
    busSide,
    wallClock,
    classroomChart,
    acGrille,
    distantTree,
    distantBuilding,
    mirrorSteel,
    floorSigns,
    setEveningGlow,
    dispose: () => {
      all.forEach((m) => m.dispose());
    },
  };
}
