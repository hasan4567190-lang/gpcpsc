import * as THREE from 'three';
import { BRICK, CRICKET_FIELD, FOOTBALL_FIELD, GROUNDS, MAIN, MAIN_GATE, PLINTH_H } from './constants';
import type { MaterialLibrary } from './materials';
import { addBox, addZoneProxy, BoxBatcher, type BoxCollider } from './helpers';
import type { TimeOfDay } from '../types/campus';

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

interface FlagRig {
  geo: THREE.PlaneGeometry;
  baseX: Float32Array;
  baseY: Float32Array;
  width: number;
  phase: number;
}

interface BirdRig {
  group: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  baseY: number;
  speed: number;
  phase: number;
  flapSpeed: number;
}

export interface EnvironmentResult {
  root: THREE.Group;
  skyMaterial: THREE.ShaderMaterial;
  marigoldMesh: THREE.InstancedMesh;
  umbrellaGroup: THREE.Group;
  updateAnimation: (elapsed: number) => void;
  updateMainGate: (dt: number, shouldOpen: boolean) => boolean;
  getMainGateOpen: () => number;
  applySkyPreset: (tod: TimeOfDay, sunDir: THREE.Vector3) => THREE.Color;
  dispose: () => void;
}

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uGround;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uCloudColor;
  uniform vec3 uCloudShadow;
  uniform float uCloudOpacity;
  uniform float uTime;
  uniform float uStarOpacity;
  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = rot * p * 2.03 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    vec3 sunN = normalize(uSunDir);
    float h = dir.y;

    vec3 col;
    if (h >= 0.0) {
      float t1 = smoothstep(0.0, 0.26, h);
      float t2 = smoothstep(0.20, 0.82, h);
      col = mix(uHorizon, uMid, t1);
      col = mix(col, uZenith, t2);
      // Warm Rayleigh/Mie scattering blush near horizon toward the sun
      float horizGlow = pow(1.0 - clamp(h, 0.0, 1.0), 4.0) * max(dot(dir, sunN) * 0.5 + 0.5, 0.0);
      col = mix(col, uSunColor * 0.96, horizGlow * 0.16);
    } else {
      col = mix(uHorizon, uGround, 1.0 - smoothstep(-0.25, 0.0, h));
    }

    // Soft glowing sun halo & disc
    float sunDot = max(dot(dir, sunN), 0.0);
    col += uSunColor * pow(sunDot, 10.0) * 0.24 * smoothstep(-0.08, 0.15, h);
    col += uSunColor * pow(sunDot, 260.0) * 1.05 * smoothstep(-0.02, 0.08, h);

    // High-altitude wispy cirrus streaks + painterly layered cumulus clouds
    if (h > 0.01 && uCloudOpacity > 0.01) {
      float horizonFade = smoothstep(0.01, 0.16, h) * (1.0 - smoothstep(0.52, 0.98, h));

      // High wispy cirrus layer
      vec2 cuv = (dir.xz / (h + 0.58)) * vec2(1.15, 2.65) + vec2(uTime * 0.0018, -uTime * 0.0006);
      float cirrus = smoothstep(0.58, 0.84, fbm(cuv + vec2(4.2, 2.7))) * 0.28;
      col = mix(col, mix(uCloudColor, uSunColor, 0.25), cirrus * uCloudOpacity * horizonFade);

      // Volumetric-feeling cumulus deck
      vec2 uv = dir.xz / (h + 0.26) * 0.86;
      uv += vec2(uTime * 0.0042, uTime * 0.0016);
      float n = fbm(uv + vec2(1.4, -0.8));
      float detail = fbm(uv * 2.55 - vec2(0.6, 1.9));
      float density = n * 0.70 + detail * 0.30;
      // Extra tall iconic fluffy cumulus bank hovering behind the left-center campus (-Z, -X)
      float bankDist = length(dir.xz - vec2(-0.28, -0.86));
      density += (1.0 - smoothstep(0.08, 0.64, bankDist)) * 0.23;
      float cloud = smoothstep(0.49, 0.74, density);
      float litSample = fbm(uv + sunN.xz * 0.16 + vec2(1.4, -0.8));
      float lit = smoothstep(-0.22, 0.22, n - litSample);
      // Soft silver lining on cloud edges facing the sun
      float silver = pow(sunDot, 5.0) * (1.0 - smoothstep(0.35, 0.85, cloud)) * cloud * 0.45;
      vec3 cCol = mix(uCloudShadow, uCloudColor, lit * 0.66 + 0.34) + uSunColor * silver;
      col = mix(col, cCol, cloud * uCloudOpacity * horizonFade);
    }

    // Subtle crisp stars at evening twilight
    if (h > 0.12 && uStarOpacity > 0.01) {
      vec2 suv = floor((dir.xz / (h + 0.35)) * 180.0);
      float s = hash(suv);
      if (s > 0.9965) {
        float bright = smoothstep(0.9965, 1.0, s) * smoothstep(0.12, 0.45, h);
        col += vec3(0.92, 0.95, 1.0) * bright * uStarOpacity;
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function buildEnvironment(
  mats: MaterialLibrary,
  colliders: BoxCollider[],
  proxies: THREE.Object3D[],
): EnvironmentResult {
  const root = new THREE.Group();
  root.name = 'CampusEnvironment';
  const batch = new BoxBatcher();
  const flags: FlagRig[] = [];
  const birds: BirdRig[] = [];
  const localMats: THREE.Material[] = [];
  const localTex: THREE.Texture[] = [];

  // =========================================================================
  // 1. PROCEDURAL SKY DOME & DISTANT GLIDING BIRDS
  // =========================================================================
  const skyMaterial = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color('#1f7de0') },
      uMid: { value: new THREE.Color('#64b5f6') },
      uHorizon: { value: new THREE.Color('#d6eefc') },
      uGround: { value: new THREE.Color('#7ca85b') },
      uSunDir: { value: new THREE.Vector3(0.52, 0.68, 0.52).normalize() },
      uSunColor: { value: new THREE.Color('#fff4d8') },
      uCloudColor: { value: new THREE.Color('#ffffff') },
      uCloudShadow: { value: new THREE.Color('#c8dff2') },
      uCloudOpacity: { value: 0.88 },
      uTime: { value: 0 },
      uStarOpacity: { value: 0 },
    },
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(340, 36, 22), skyMaterial);
  skyDome.frustumCulled = false;
  root.add(skyDome);

  const birdMat = new THREE.MeshBasicMaterial({ color: 0x26323d, side: THREE.DoubleSide });
  localMats.push(birdMat);
  const birdConfigs: [number, number, number, number, number, number, number, number][] = [
    [-12, -14, 38, 22, 31, 0.11, 0.2, 5.2],
    [-6, -10, 44, 26, 34, 0.095, 1.4, 4.8],
    [8, 6, 48, 30, 38, -0.085, 2.9, 4.5],
    [-26, 8, 34, 24, 29, 0.125, 4.1, 5.6],
    [14, -22, 52, 28, 41, -0.075, 5.3, 4.4],
  ];
  for (const [cx, cz, rx, rz, baseY, speed, phase, flapSpeed] of birdConfigs) {
    const group = new THREE.Group();
    const leftWing = new THREE.Group();
    const rightWing = new THREE.Group();
    const lwMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.11), birdMat);
    lwMesh.rotation.x = -Math.PI * 0.5;
    lwMesh.position.x = -0.21;
    leftWing.add(lwMesh);
    const rwMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.11), birdMat);
    rwMesh.rotation.x = -Math.PI * 0.5;
    rwMesh.position.x = 0.21;
    rightWing.add(rwMesh);
    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.24), birdMat);
    group.add(leftWing, rightWing, bodyMesh);
    root.add(group);
    birds.push({ group, leftWing, rightWing, cx, cz, rx, rz, baseY, speed, phase, flapSpeed });
  }

  // =========================================================================
  // 2. EXPANSIVE LUSH GREEN PLAYGROUND & GROUNDING AO STRIPS
  // =========================================================================
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(GROUNDS.size, GROUNDS.size), mats.grass);
  ground.rotation.x = -Math.PI * 0.5;
  ground.position.y = 0;
  ground.receiveShadow = true;
  root.add(ground);

  // Clickable proxies for the football pitch, twin scoreboard/live-TV display, and east cricket oval
  addZoneProxy(root, proxies, 'field', -10, 0.3, 40, 72, 0.6, 46);
  addZoneProxy(root, proxies, 'boards', -15.65, 1.75, FOOTBALL_FIELD.minZ - 1.85, 8.8, 3.4, 1.0);
  addZoneProxy(
    root,
    proxies,
    'cricket',
    CRICKET_FIELD.cx,
    0.35,
    CRICKET_FIELD.cz,
    CRICKET_FIELD.rx * 2.1,
    0.7,
    CRICKET_FIELD.rz * 2.05,
  );
  addZoneProxy(root, proxies, 'gate', MAIN_GATE.cx, 2.4, MAIN_GATE.z, 12.0, 4.8, 10.0);
  addZoneProxy(root, proxies, 'gate', 45.0, 1.5, 91.5, 22.0, 3.2, 22.0);

  // Subtle linear AO contact strips along building bases so plinths never feel floating
  const addEdgeAo = (x: number, z: number, len: number, width: number, rotY: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, width), mats.edgeAo);
    m.rotation.x = -Math.PI * 0.5;
    m.rotation.z = rotY;
    m.position.set(x, 0.025, z);
    root.add(m);
  };
  addEdgeAo(-35.2, BRICK.frontZ + 1.0, BRICK.width + 1.2, 2.0, 0);
  addEdgeAo(-35.2, BRICK.rearZ - 1.0, BRICK.width + 1.2, 2.0, Math.PI);
  addEdgeAo(BRICK.xMin - 1.0, -0.8, BRICK.depth + 1.2, 2.0, -Math.PI * 0.5);
  addEdgeAo(0, MAIN.frontZ + 1.0, MAIN.outerHalfW * 2 + 1.6, 2.2, 0);
  addEdgeAo(0, MAIN.rearZ - 1.0, MAIN.outerHalfW * 2 + 1.6, 2.0, Math.PI);
  addEdgeAo(MAIN.outerHalfW + 1.0, -8.6, 40.5, 2.0, Math.PI * 0.5);

  // =========================================================================
  // 3. CONCRETE PERIMETER WALKWAYS & CENTRAL APPROACH PATH
  // =========================================================================
  const wy = GROUNDS.walkwayY;
  const addWalk = (x: number, z: number, w: number, d: number) => {
    addBox(root, x, 0, z, w, wy, d, mats.walkway, {
      anchorBottom: true,
      castShadow: false,
      worldUV: 3.2,
    });
  };
  // Apron hugging Main White Building front
  addWalk(0, MAIN.frontZ + 2.0, MAIN.outerHalfW * 2 + 2.8, 3.8);
  // Central entrance approach path extending gently from steps toward the playground edge
  addWalk(2.6, MAIN.frontZ + 4.4, 5.4, 2.6);
  // Apron hugging Red-Brick Building front (leaves doorway & glass entrance paved)
  addWalk(-35.2, BRICK.frontZ + 1.25, BRICK.width + 2.6, 2.3);
  // Short paved link from brick lobby into field apron
  addWalk(-26.5, BRICK.frontZ + 2.9, 6.2, 1.8);
  // Side & rear perimeter walkways (for 360° campus exploration!)
  addWalk(MAIN.outerHalfW + 1.6, -8.2, 2.6, 44.0);
  addWalk(0, MAIN.rearZ - 1.8, MAIN.outerHalfW * 2 + 4.8, 2.8);
  addWalk(BRICK.xMin - 1.6, -0.4, 2.6, 34.0);
  addWalk(-35.2, BRICK.rearZ - 1.8, BRICK.width + 4.4, 2.8);
  // Rear connecting paved path linking back of brick block to back of main building
  addWalk(-22.0, -23.0, 3.4, 14.0);
  // Quiet east side walkway leading seamlessly into the main gate apron
  addWalk(28.5, 53.0, 3.2, 104.0);
  addWalk(25.0, 12.6, 6.5, 2.4);

  // Crisp raised concrete curbstones framing walkways where pavement meets grass
  const addCurb = (x: number, z: number, sx: number, sz: number) => {
    batch.add(mats.stepConcrete, x, 0.042, z, sx, 0.084, sz);
  };
  // Stop east walkway curbs at z = 75 so the paved SE bus bay & pedestrian lane stay flush
  addCurb(26.85, 44.6, 0.11, 60.8);
  addCurb(30.15, 38.0, 0.11, 74.0);
  addCurb(26.85, 6.2, 0.11, 10.4);
  addCurb(-11.3, MAIN.frontZ + 3.92, 22.4, 0.11);
  addCurb(13.9, MAIN.frontZ + 3.92, 17.2, 0.11);
  addCurb(2.6, MAIN.frontZ + 5.72, 5.5, 0.11);
  addCurb(-39.6, BRICK.frontZ + 2.42, 18.8, 0.11);
  addCurb(-26.5, BRICK.frontZ + 3.82, 6.3, 0.11);
  addCurb(MAIN.outerHalfW + 2.92, -8.2, 0.11, 44.0);
  addCurb(0, MAIN.rearZ - 3.22, MAIN.outerHalfW * 2 + 4.8, 0.11);
  addCurb(BRICK.xMin - 2.92, -0.4, 0.11, 34.0);
  addCurb(-35.2, BRICK.rearZ - 3.22, BRICK.width + 4.4, 0.11);

  // =========================================================================
  // 4. EXACT FRONT LANDSCAPING: 3-SEGMENT HEDGES & MARIGOLD BEDS (Photo 1 & 3!)
  // =========================================================================
  const bedSpecs = [
    // Left wing bed (matches Photo 1 & 3)
    { xMin: -21.0, xMax: -13.0, z: MAIN.frontZ + 3.05, d: 1.35, h: 0.68, flowers: true },
    // Center prominent hedge & marigold bed (matches Photo 1 & 3, leaving open entry walk at x = 2.0..6.8!)
    { xMin: -7.8, xMax: 1.6, z: MAIN.frontZ + 3.05, d: 1.45, h: 0.78, flowers: true },
    // Right wing bed in front of admin windows (matches Photo 3!)
    { xMin: 7.4, xMax: 21.0, z: MAIN.frontZ + 3.05, d: 1.35, h: 0.68, flowers: true },
    // Subtle narrow green hedge edging left half of brick building (keeps doors & lobby wide open)
    { xMin: -47.4, xMax: -41.4, z: BRICK.frontZ + 1.45, d: 0.72, h: 0.52, flowers: false },
  ];

  const rng = mulberry32(2017);
  const flowerTransforms: { x: number; y: number; z: number; s: number; color: number }[] = [];
  const marigoldColors = [0xf7bf1b, 0xeb8414, 0xffd84d, 0xf29f18, 0xd96e10, 0xffe066, 0x356b26];

  for (const bed of bedSpecs) {
    const w = bed.xMax - bed.xMin;
    const cx = (bed.xMin + bed.xMax) * 0.5;
    // Crisp low concrete planter curb
    addBox(root, cx, wy, bed.z, w + 0.24, 0.2, bed.d + 0.24, mats.stepConcrete, { anchorBottom: true });
    addBox(root, cx, wy + 0.16, bed.z, w + 0.04, 0.08, bed.d + 0.04, mats.soil, { anchorBottom: true, castShadow: false });
    // Trimmed lush leafy boxwood hedge
    addBox(root, cx, wy + 0.2, bed.z, w, bed.h, bed.d, mats.hedge, { anchorBottom: true, worldUV: 1.2 });

    colliders.push({
      minX: bed.xMin - 0.1,
      maxX: bed.xMax + 0.1,
      minZ: bed.z - bed.d * 0.5 - 0.1,
      maxZ: bed.z + bed.d * 0.5 + 0.1,
      minY: 0,
      maxY: 1.6,
    });

    if (bed.flowers) {
      const count = Math.round(w * 28);
      for (let i = 0; i < count; i++) {
        const fx = bed.xMin + 0.12 + rng() * (w - 0.24);
        const onFront = rng() < 0.45;
        const fy = onFront
          ? wy + 0.34 + rng() * (bed.h - 0.16)
          : wy + 0.2 + bed.h - 0.04 + rng() * 0.16;
        const fz = onFront
          ? bed.z + bed.d * 0.5 - 0.04 + rng() * 0.12
          : bed.z + (rng() - 0.5) * (bed.d - 0.12);
        const color = marigoldColors[Math.floor(rng() * marigoldColors.length)];
        flowerTransforms.push({ x: fx, y: fy, z: fz, s: 0.075 + rng() * 0.065, color });
      }
    }
  }

  // Batched marigold blossom InstancedMesh (visible in Classic mode; slightly subdued or hidden in Expanded if desired — kept vibrant in Classic!)
  const flowerGeo = new THREE.DodecahedronGeometry(1, 0);
  const marigoldMesh = new THREE.InstancedMesh(flowerGeo, mats.marigold, flowerTransforms.length);
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();
  for (let i = 0; i < flowerTransforms.length; i++) {
    const f = flowerTransforms[i];
    dummy.position.set(f.x, f.y, f.z);
    dummy.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    dummy.scale.set(f.s * 1.15, f.s * 0.85, f.s * 1.15);
    dummy.updateMatrix();
    marigoldMesh.setMatrixAt(i, dummy.matrix);
    tmpCol.setHex(f.color);
    marigoldMesh.setColorAt(i, tmpCol);
  }
  marigoldMesh.instanceMatrix.needsUpdate = true;
  if (marigoldMesh.instanceColor) marigoldMesh.instanceColor.needsUpdate = true;
  marigoldMesh.computeBoundingSphere();
  root.add(marigoldMesh);

  // Ornamental sculpted bush / multi-cluster potted shrub (organic layered foliage + rimmed planter)
  const addOrnamentalShrub = (
    sx: number,
    sy: number,
    sz: number,
    scale: number,
    potMat: THREE.Material = mats.stepConcrete,
  ) => {
    const g = new THREE.Group();
    g.position.set(sx, sy, sz);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42 * scale, 0.30 * scale, 0.48 * scale, 16), potMat);
    pot.position.y = 0.24 * scale;
    pot.castShadow = true;
    pot.receiveShadow = true;
    g.add(pot);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.46 * scale, 0.44 * scale, 0.065 * scale, 16), potMat);
    rim.position.y = 0.46 * scale;
    rim.castShadow = true;
    g.add(rim);
    const soilDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.39 * scale, 0.39 * scale, 0.02 * scale, 14), mats.soil);
    soilDisc.position.y = 0.485 * scale;
    g.add(soilDisc);
    const clusters: [number, number, number, number, number][] = [
      [0, 0.96, 0, 0.56, 0.72],
      [0.24, 0.76, 0.16, 0.38, 0.42],
      [-0.24, 0.78, 0.12, 0.36, 0.44],
      [0.04, 0.78, -0.24, 0.38, 0.44],
    ];
    for (const [cx, cy, cz, rx, ry] of clusters) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), mats.hedge);
      puff.position.set(cx * scale, cy * scale, cz * scale);
      puff.scale.set(rx * scale, ry * scale, rx * scale);
      puff.castShadow = true;
      puff.receiveShadow = true;
      g.add(puff);
    }
    root.add(g);
  };
  // Twin rounded ornamental bushes framing the right-wing ground-floor glass (matching Photo 2, clear of stairs!)
  addOrnamentalShrub(13.0, wy, MAIN.frontZ + 2.3, 1.0);
  addOrnamentalShrub(19.4, wy, MAIN.frontZ + 2.3, 0.92);
  addOrnamentalShrub(21.6, wy, MAIN.frontZ + 1.5, 0.95);
  addOrnamentalShrub(-21.6, wy, MAIN.frontZ + 1.5, 0.88);
  // Extra small corner bush near central entrance
  addOrnamentalShrub(7.0, wy, MAIN.frontZ + 3.0, 0.82);
  // Terracotta potted plants neatly flanking the outer edges of the College lobby steps (clear of walking lane)
  addOrnamentalShrub(-31.55, wy, BRICK.frontZ + 0.65, 0.54, mats.terracottaPot);
  addOrnamentalShrub(-23.05, wy, BRICK.frontZ + 0.65, 0.54, mats.terracottaPot);

  // =========================================================================
  // 5. RED & WHITE STRIPED CANOPY UMBRELLA (Subtle detail matching Photo 1!)
  // =========================================================================
  const umbrellaGroup = new THREE.Group();
  umbrellaGroup.position.set(-10.8, wy, MAIN.frontZ + 3.0);
  const umbBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.12, 12), mats.plinthConcrete);
  umbBase.position.y = 0.06;
  umbrellaGroup.add(umbBase);
  const umbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.35, 8), mats.steelDark);
  umbPole.position.y = 1.18;
  umbrellaGroup.add(umbPole);
  const umbTop = new THREE.Mesh(new THREE.ConeGeometry(1.38, 0.56, 16, 1, true), mats.umbrella);
  umbTop.position.y = 2.28;
  umbTop.castShadow = true;
  umbrellaGroup.add(umbTop);
  const umbFinial = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), mats.steelSilver);
  umbFinial.position.y = 2.57;
  umbrellaGroup.add(umbFinial);
  root.add(umbrellaGroup);

  // =========================================================================
  // 6. CEREMONIAL FLAGS: BANGLADESH NATIONAL FLAG + GCPSC SCHOOL FLAG
  // =========================================================================
  const addFlag = (
    x: number,
    baseY: number,
    z: number,
    poleH: number,
    flagW: number,
    flagH: number,
    withPedestal: boolean,
    rotY: number,
    phase: number,
    flagMat: THREE.MeshStandardMaterial = mats.flag,
    pedestalScale = 1.0,
    finialMat: THREE.MeshStandardMaterial = mats.creamRailing,
    groupName = 'FlagPole',
  ) => {
    const g = new THREE.Group();
    g.name = groupName;
    g.position.set(x, baseY, z);
    let poleStartY = 0;
    if (withPedestal) {
      const p1 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95 * pedestalScale, 1.05 * pedestalScale, 0.22, 24),
        mats.stepConcrete,
      );
      p1.position.y = 0.11;
      p1.receiveShadow = true;
      g.add(p1);
      // Crisp cantonment-green ceremonial plinth border ring
      const p1Trim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.98 * pedestalScale, 1.01 * pedestalScale, 0.045, 24),
        mats.accentGreen,
      );
      p1Trim.position.y = 0.205;
      g.add(p1Trim);
      const p2 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62 * pedestalScale, 0.68 * pedestalScale, 0.22, 24),
        mats.whitePlaster,
      );
      p2.position.y = 0.33;
      p2.receiveShadow = true;
      g.add(p2);
      const baseCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.19 * pedestalScale, 0.14, 16),
        finialMat,
      );
      baseCollar.position.y = 0.50;
      g.add(baseCollar);
      poleStartY = 0.44;
      const colR = 0.56 * pedestalScale;
      colliders.push({
        minX: x - colR,
        maxX: x + colR,
        minZ: z - colR,
        maxZ: z + colR,
        minY: 0,
        maxY: baseY + 2.8,
      });
    }
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.06, poleH, 14),
      mats.steelSilver,
    );
    pole.position.y = poleStartY + poleH * 0.5;
    pole.castShadow = true;
    g.add(pole);

    // Pulley truck collar, ball finial, vertical halyard rope & cleat (matches official flag mast)
    const truck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.032, 14), mats.steelSilver);
    truck.position.y = poleStartY + poleH - 0.02;
    g.add(truck);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), finialMat);
    knob.position.y = poleStartY + poleH + 0.065;
    g.add(knob);
    const ropeLen = Math.max(1.5, poleH - 1.35);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, ropeLen, 5), mats.whiteAluminum);
    rope.position.set(Math.cos(rotY) * 0.058, poleStartY + 1.3 + ropeLen * 0.5, -Math.sin(rotY) * 0.058);
    g.add(rope);
    const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.12, 0.048), mats.steelSilver);
    cleat.position.set(Math.cos(rotY) * 0.064, poleStartY + 1.32, -Math.sin(rotY) * 0.064);
    cleat.rotation.y = rotY;
    g.add(cleat);

    const fGeo = new THREE.PlaneGeometry(flagW, flagH, 16, 10);
    // Shift geometry so hoist edge is at local X = 0
    fGeo.translate(flagW * 0.5, 0, 0);
    const pos = fGeo.attributes.position as THREE.BufferAttribute;
    const baseX = new Float32Array(pos.count);
    const baseYArr = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      baseX[i] = pos.getX(i);
      baseYArr[i] = pos.getY(i);
    }
    const fMesh = new THREE.Mesh(fGeo, flagMat);
    fMesh.name = `${groupName}Cloth`;
    fMesh.position.set(0.03, poleStartY + poleH - flagH * 0.5 - 0.14, 0);
    fMesh.rotation.y = rotY;
    fMesh.castShadow = true;
    g.add(fMesh);
    root.add(g);

    flags.push({ geo: fGeo, baseX, baseY: baseYArr, width: flagW, phase });
  };

  // Single Bangladesh national flag (position of honor: viewer's left, slightly taller)
  addFlag(
    -5.7,
    PLINTH_H,
    MAIN.frontZ - 1.2,
    8.6,
    2.0,
    1.2,
    true,
    -0.35,
    0.0,
    mats.flag,
    1.0,
    mats.brassGold,
    'BangladeshNationalFlag',
  );
  // GCPSC institutional white school flag flying right beside it (with clean breeze clearance)
  addFlag(
    -2.85,
    PLINTH_H,
    MAIN.frontZ - 1.2,
    8.15,
    1.9,
    1.14,
    true,
    -0.35,
    1.35,
    mats.schoolFlag,
    0.94,
    mats.steelSilver,
    'SchoolFlag',
  );

  // =========================================================================
  // 7. SUBTLE PLAYGROUND FIELD LINES & WHITE GOALPOSTS (Matches Photo 1!)
  // =========================================================================
  const addLine = (x: number, z: number, w: number, d: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mats.fieldLine);
    m.rotation.x = -Math.PI * 0.5;
    m.position.set(x, 0.022, z);
    root.add(m);
  };
  const fMinX = FOOTBALL_FIELD.minX;
  const fMaxX = FOOTBALL_FIELD.maxX;
  const fMinZ = FOOTBALL_FIELD.minZ;
  const fMaxZ = FOOTBALL_FIELD.maxZ;
  const fCX = FOOTBALL_FIELD.cx; // -13
  const fCZ = FOOTBALL_FIELD.cz; // 42
  const fW = FOOTBALL_FIELD.width;
  const fD = FOOTBALL_FIELD.depth;
  const lw = 0.14;
  addLine(fCX, fMinZ, fW, lw);
  addLine(fCX, fMaxZ, fW, lw);
  addLine(fMinX, fCZ, lw, fD);
  addLine(fMaxX, fCZ, lw, fD);
  addLine(fCX, fCZ, lw, fD);

  // Subtle center circle & center spot
  const ring = new THREE.Mesh(new THREE.RingGeometry(5.2, 5.36, 44), mats.fieldLine);
  ring.rotation.x = -Math.PI * 0.5;
  ring.position.set(fCX, 0.023, fCZ);
  root.add(ring);
  const addSpot = (x: number, z: number, r: number) => {
    const s = new THREE.Mesh(new THREE.CircleGeometry(r, 14), mats.fieldLine);
    s.rotation.x = -Math.PI * 0.5;
    s.position.set(x, 0.023, z);
    root.add(s);
  };
  addSpot(fCX, fCZ, 0.24);

  // Penalty boxes, 6-yard goal areas, penalty spots & penalty arcs at both ends
  const penD = 10.2;
  const penW = 21.6;
  const penSpotDist = 7.2;
  const goalBoxD = 3.5;
  const goalBoxW = 10.8;
  const addEndMarkings = (gx: number, inward: 1 | -1) => {
    const px = gx + inward * penD;
    const pMid = gx + inward * penD * 0.5;
    addLine(px, fCZ, lw, penW + lw);
    addLine(pMid, fCZ - penW * 0.5, penD, lw);
    addLine(pMid, fCZ + penW * 0.5, penD, lw);

    const bx = gx + inward * goalBoxD;
    const bMid = gx + inward * goalBoxD * 0.5;
    addLine(bx, fCZ, lw, goalBoxW + lw);
    addLine(bMid, fCZ - goalBoxW * 0.5, goalBoxD, lw);
    addLine(bMid, fCZ + goalBoxW * 0.5, goalBoxD, lw);

    const sx = gx + inward * penSpotDist;
    addSpot(sx, fCZ, 0.18);

    // Penalty arc curving outside the penalty area line
    const arcR = 5.2;
    const dx = penD - penSpotDist;
    const halfAng = Math.acos(THREE.MathUtils.clamp(dx / arcR, 0, 1));
    const startAng = inward === 1 ? -halfAng : Math.PI - halfAng;
    const arc = new THREE.Mesh(new THREE.RingGeometry(arcR, arcR + 0.15, 22, 1, startAng, halfAng * 2), mats.fieldLine);
    arc.rotation.x = -Math.PI * 0.5;
    arc.position.set(sx, 0.023, fCZ);
    root.add(arc);
  };
  addEndMarkings(fMinX, 1);
  addEndMarkings(fMaxX, -1);

  // Quarter-circle corner arcs (note: RingGeometry lies in XY then rotates -90° around X so +Y -> -Z)
  const addCornerArc = (cx: number, cz: number, startAngle: number) => {
    const arc = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.1, 10, 1, startAngle, Math.PI * 0.5), mats.fieldLine);
    arc.rotation.x = -Math.PI * 0.5;
    arc.position.set(cx, 0.023, cz);
    root.add(arc);
  };
  addCornerArc(fMinX, fMinZ, -Math.PI * 0.5); // +X, +Z
  addCornerArc(fMaxX, fMinZ, Math.PI); // -X, +Z
  addCornerArc(fMinX, fMaxZ, 0); // +X, -Z
  addCornerArc(fMaxX, fMaxZ, Math.PI * 0.5); // -X, -Z

  // Two clean white round-tubular football goalposts (east & west ends of field)
  const postGeo = new THREE.CylinderGeometry(0.058, 0.058, FOOTBALL_FIELD.goalH, 12);
  const crossbarGeo = new THREE.CylinderGeometry(0.058, 0.058, FOOTBALL_FIELD.goalW + 0.11, 12);
  crossbarGeo.rotateX(Math.PI * 0.5);
  const elbowGeo = new THREE.SphereGeometry(0.06, 8, 8);
  const addGoalpost = (gx: number, gz: number, dir: 1 | -1) => {
    const gw = FOOTBALL_FIELD.goalW;
    const gh = FOOTBALL_FIELD.goalH;
    const gd = FOOTBALL_FIELD.goalD;
    for (const sz of [-gw * 0.5, gw * 0.5]) {
      const up = new THREE.Mesh(postGeo, mats.whiteAluminum);
      up.position.set(gx, gh * 0.5, gz + sz);
      up.castShadow = true;
      up.receiveShadow = true;
      root.add(up);
      const elbow = new THREE.Mesh(elbowGeo, mats.whiteAluminum);
      elbow.position.set(gx, gh, gz + sz);
      root.add(elbow);
    }
    const bar = new THREE.Mesh(crossbarGeo, mats.whiteAluminum);
    bar.position.set(gx, gh, gz);
    bar.castShadow = true;
    bar.receiveShadow = true;
    root.add(bar);
    // Back support frame
    batch.add(mats.whiteAluminum, gx + dir * gd, gh * 0.5, gz - gw * 0.5, 0.055, gh, 0.055);
    batch.add(mats.whiteAluminum, gx + dir * gd, gh * 0.5, gz + gw * 0.5, 0.055, gh, 0.055);
    batch.add(mats.whiteAluminum, gx + dir * gd, gh, gz, 0.055, 0.055, gw);
    batch.add(mats.whiteAluminum, gx + dir * gd, 0.04, gz, 0.055, 0.055, gw);
    batch.add(mats.whiteAluminum, gx + dir * gd * 0.5, gh, gz - gw * 0.5, gd, 0.055, 0.055);
    batch.add(mats.whiteAluminum, gx + dir * gd * 0.5, gh, gz + gw * 0.5, gd, 0.055, 0.055);

    // Slim colliders on goalposts & back/side net barriers (open goal mouth stays walkable)
    const xLo = Math.min(gx, gx + dir * gd);
    const xHi = Math.max(gx, gx + dir * gd);
    const bx = gx + dir * gd;
    colliders.push(
      { minX: gx - 0.1, maxX: gx + 0.1, minZ: gz - gw * 0.5 - 0.1, maxZ: gz - gw * 0.5 + 0.1, minY: 0, maxY: gh },
      { minX: gx - 0.1, maxX: gx + 0.1, minZ: gz + gw * 0.5 - 0.1, maxZ: gz + gw * 0.5 + 0.1, minY: 0, maxY: gh },
      { minX: bx - 0.08, maxX: bx + 0.08, minZ: gz - gw * 0.5, maxZ: gz + gw * 0.5, minY: 0, maxY: gh },
      { minX: xLo, maxX: xHi, minZ: gz - gw * 0.5 - 0.06, maxZ: gz - gw * 0.5 + 0.06, minY: 0, maxY: gh },
      { minX: xLo, maxX: xHi, minZ: gz + gw * 0.5 - 0.06, maxZ: gz + gw * 0.5 + 0.06, minY: 0, maxY: gh },
    );
  };
  addGoalpost(fMaxX, fCZ, 1);
  addGoalpost(fMinX, fCZ, -1);

  // Subtle vertical slender sports/marker pole near right field edge (seen in Photo 1 far right!)
  batch.add(mats.steelSilver, FOOTBALL_FIELD.markerPoleX, 2.0, FOOTBALL_FIELD.markerPoleZ, 0.09, 4.0, 0.09);

  // =========================================================================
  // 8. CAMPUS BOUNDARY WALL, GATE, EXTERIOR ROAD, LAMP POSTS & BENCHES
  // =========================================================================
  const wallXMin = GROUNDS.wallXMin; // -72
  const wallXMax = GROUNDS.wallXMax; // 60
  const wallZMin = GROUNDS.wallZMin; // -52
  const wallZMax = 108;

  const addCompoundWall = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1) return;
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const alongX = Math.abs(dx) >= Math.abs(dz);
    // Low cream plaster base wall
    addBox(root, cx, 0, cz, alongX ? len : 0.28, 1.05, alongX ? 0.28 : len, mats.whitePlaster, {
      anchorBottom: true,
      castShadow: false,
    });
    // Dark green-slate iron picket fence above
    batch.addHorizontalRailing(mats.steelDark, x1, z1, x2, z2, 1.05, 0.85, 2, 0.7);
    // Square plastered piers with cap every ~6m
    const piers = Math.max(2, Math.round(len / 6.0));
    for (let i = 0; i <= piers; i++) {
      const t = i / piers;
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      batch.add(mats.whitePlaster, px, 1.05, pz, 0.48, 2.1, 0.48);
      batch.add(mats.stepConcrete, px, 2.14, pz, 0.6, 0.1, 0.6);
    }
  };
  addCompoundWall(wallXMin, wallZMin, wallXMax, wallZMin); // North
  addCompoundWall(wallXMin, wallZMin, wallXMin, wallZMax); // West
  addCompoundWall(wallXMax, wallZMin, wallXMax, wallZMax); // East
  // South wall split around entrance gate at x = 24.5..32.5
  addCompoundWall(wallXMin, wallZMax, 24.5, wallZMax);
  addCompoundWall(32.5, wallZMax, wallXMax, wallZMax);
  colliders.push(
    { minX: wallXMin, maxX: 24.0, minZ: wallZMax - 0.2, maxZ: wallZMax + 0.2, minY: 0, maxY: 2.2 },
    { minX: 33.0, maxX: wallXMax, minZ: wallZMax - 0.2, maxZ: wallZMax + 0.2, minY: 0, maxY: 2.2 },
    { minX: 24.5 - 0.54, maxX: 24.5 + 0.54, minZ: wallZMax - 0.54, maxZ: wallZMax + 0.54, minY: 0, maxY: 4.3 },
    { minX: 32.5 - 0.54, maxX: 32.5 + 0.54, minZ: wallZMax - 0.54, maxZ: wallZMax + 0.54, minY: 0, maxY: 4.3 },
    { minX: 21.3, maxX: 23.5, minZ: wallZMax - 2.9, maxZ: wallZMax - 0.9, minY: 0, maxY: 2.8 },
  );
  // Refined cantonment main gate pillars, arch lintel, bilingual signboard, open iron gates & sentry box
  [24.5, 32.5].forEach((gx) => {
    addBox(root, gx, 0, wallZMax, 1.05, 4.1, 1.05, mats.whitePlaster, { anchorBottom: true });
    addBox(root, gx, 0.4, wallZMax, 1.12, 0.8, 1.12, mats.accentGreen, { anchorBottom: true });
    addBox(root, gx, 4.1, wallZMax, 1.32, 0.22, 1.32, mats.stepConcrete, { anchorBottom: true });
    const gLamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), mats.lampBulb);
    gLamp.position.set(gx, 4.56, wallZMax);
    root.add(gLamp);
    batch.add(mats.steelDark, gx, 4.78, wallZMax, 0.38, 0.06, 0.38);
  });
  addBox(root, 28.5, 3.65, wallZMax, 9.2, 1.05, 0.56, mats.whitePlaster, { anchorBottom: true });
  addBox(root, 28.5, 4.7, wallZMax, 9.5, 0.14, 0.72, mats.stepConcrete, { anchorBottom: true });
  const gateFrontSign = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 1.18), mats.gateSign);
  gateFrontSign.position.set(28.5, 4.16, wallZMax + 0.31);
  root.add(gateFrontSign);
  const gateBackSign = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 1.18), mats.gateSign);
  gateBackSign.position.set(28.5, 4.16, wallZMax - 0.31);
  gateBackSign.rotation.y = Math.PI;
  root.add(gateBackSign);
  // Motorized hinged twin-leaf dark-iron & bottle-green main gate (swings smoothly inward on -Z)
  const gateGoldMat = new THREE.MeshStandardMaterial({ color: 0xe6c66e, roughness: 0.35, metalness: 0.62 });
  const gateLedMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: new THREE.Color(0x22c55e),
    emissiveIntensity: 1.0,
    roughness: 0.28,
  });
  localMats.push(gateGoldMat, gateLedMat);

  const leafW = 3.42;
  const leafH = 2.15;
  const railGeo = new THREE.BoxGeometry(leafW, 0.068, 0.068);
  const stileGeo = new THREE.BoxGeometry(0.08, leafH, 0.08);
  const kickGeo = new THREE.BoxGeometry(leafW - 0.1, 0.58, 0.045);
  const goldStripeGeo = new THREE.BoxGeometry(leafW - 0.08, 0.055, 0.056);
  const picketGeo = new THREE.BoxGeometry(0.032, 1.38, 0.032);
  const actuatorGeo = new THREE.BoxGeometry(0.76, 0.075, 0.075);

  const buildGateLeaf = (dir: 1 | -1, name: string): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.name = name;
    const midX = dir * (leafW * 0.5);
    const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z = 0, cast = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = cast;
      m.receiveShadow = true;
      pivot.add(m);
    };
    put(railGeo, mats.steelDark, midX, 0.14);
    put(railGeo, mats.steelDark, midX, 0.72);
    put(railGeo, mats.steelDark, midX, leafH - 0.04);
    put(stileGeo, mats.steelDark, dir * 0.04, leafH * 0.5 + 0.08);
    put(stileGeo, mats.steelDark, dir * (leafW - 0.04), leafH * 0.5 + 0.08);
    put(kickGeo, mats.accentGreen, midX, 0.42);
    put(goldStripeGeo, gateGoldMat, midX, 0.72, 0, false);
    const picketCount = 13;
    for (let i = 0; i < picketCount; i++) {
      const px = dir * (0.24 + (i / (picketCount - 1)) * (leafW - 0.48));
      put(picketGeo, mats.steelDark, px, 1.43, 0, i % 2 === 0);
    }
    // Compact electric hydraulic actuator arm near the hinge
    put(actuatorGeo, mats.steelDark, dir * 0.42, 0.54, -0.09, false);
    root.add(pivot);
    return pivot;
  };
  const mainGateLeftLeaf = buildGateLeaf(1, 'MainGateLeftLeaf');
  mainGateLeftLeaf.position.set(25.06, 0, wallZMax);
  const mainGateRightLeaf = buildGateLeaf(-1, 'MainGateRightLeaf');
  mainGateRightLeaf.position.set(31.94, 0, wallZMax);

  // Steady overhead automatic-gate sensor indicator bar on both faces of the arch lintel
  const ledGeo = new THREE.BoxGeometry(0.62, 0.06, 0.03);
  for (const sz of [wallZMax + 0.295, wallZMax - 0.295]) {
    const led = new THREE.Mesh(ledGeo, gateLedMat);
    led.position.set(28.5, 3.69, sz);
    root.add(led);
  }

  const mainGateCollider: BoxCollider = {
    minX: 25.02,
    maxX: 31.98,
    minZ: wallZMax - 0.24,
    maxZ: wallZMax + 0.24,
    minY: -999,
    maxY: -998,
  };
  colliders.push(mainGateCollider);

  // Start welcomingly open because the live shuttle approaches right near the gate on frame 0
  let mainGateOpen = 0.85;
  let mainGateHold = 1.4;
  const applyMainGatePose = () => {
    const eased = mainGateOpen * mainGateOpen * (3 - 2 * mainGateOpen);
    mainGateLeftLeaf.rotation.y = eased * 1.50;
    mainGateRightLeaf.rotation.y = -eased * 1.50;
    if (mainGateOpen >= 0.55) {
      mainGateCollider.minY = -999;
      mainGateCollider.maxY = -998;
    } else {
      mainGateCollider.minY = 0;
      mainGateCollider.maxY = 2.3;
    }
    const active = mainGateOpen > 0.15;
    gateLedMat.color.setHex(active ? 0x22c55e : 0x475569);
    gateLedMat.emissive.setHex(active ? 0x22c55e : 0x0f172a);
    gateLedMat.emissiveIntensity = active ? 0.95 : 0.0;
  };
  applyMainGatePose();

  const updateMainGate = (dt: number, shouldOpen: boolean): boolean => {
    const safeDt = Math.min(Math.max(dt, 0), 0.1);
    const prev = mainGateOpen;
    if (shouldOpen) {
      mainGateHold = 1.4;
      mainGateOpen = Math.min(1, mainGateOpen + safeDt * 1.65);
    } else if (mainGateHold > 0) {
      mainGateHold = Math.max(0, mainGateHold - safeDt);
    } else {
      mainGateOpen = Math.max(0, mainGateOpen - safeDt * 0.95);
    }
    if (Math.abs(mainGateOpen - prev) > 0.0005) {
      applyMainGatePose();
      return true;
    }
    return !shouldOpen && mainGateOpen > 0.0005;
  };

  // Compact white-and-brick cantonment sentry guard box beside the west gate pillar
  const sx = 22.4;
  const sz = wallZMax - 1.9;
  addBox(root, sx, 0, sz, 2.1, 2.55, 1.9, mats.whitePlaster, { anchorBottom: true });
  addBox(root, sx, 0, sz, 2.18, 0.75, 1.98, mats.accentGreen, { anchorBottom: true });
  addBox(root, sx, 2.55, sz, 2.65, 0.22, 2.45, mats.stepConcrete, { anchorBottom: true });
  addBox(root, sx + 0.04, 1.55, sz + 0.96, 1.25, 0.95, 0.05, mats.windowGlass, { castShadow: false });
  addBox(root, sx + 1.06, 1.55, sz, 0.05, 0.95, 1.1, mats.windowGlass, { castShadow: false });
  // Paved driveway apron & SE campus bus parking bay + turnaround loop (x = 25.4..57.2, z = 75.5..104.5)
  addWalk(28.5, wallZMax - 1.2, 6.2, 6.4);
  addWalk(41.3, 90.0, 31.8, 29.0);
  // Subtle concrete wheel stops & yellow stall stripes for parked GPCPSC school buses
  for (const bz of [87.4, 93.8]) {
    batch.add(mats.stepConcrete, 46.85, 0.09, bz, 0.24, 0.14, 2.1);
  }
  for (const lineZ of [84.4, 90.6, 97.0]) {
    batch.add(mats.roadYellow, 51.4, 0.046, lineZ, 9.2, 0.012, 0.14);
  }
  // Compact green-roofed student bus waiting shelter on west edge of the bus bay (clear of pedestrian lane x = 26.15)
  const shX = 24.15;
  const shZ = 91.8;
  addBox(root, shX, 0, shZ, 1.45, 0.08, 3.6, mats.stepConcrete, { anchorBottom: true, castShadow: false });
  batch.add(mats.steelDark, shX - 0.56, 1.24, shZ - 1.55, 0.08, 2.36, 0.08);
  batch.add(mats.steelDark, shX - 0.56, 1.24, shZ + 1.55, 0.08, 2.36, 0.08);
  batch.add(mats.steelDark, shX + 0.52, 1.24, shZ - 1.55, 0.07, 2.36, 0.07);
  batch.add(mats.steelDark, shX + 0.52, 1.24, shZ + 1.55, 0.07, 2.36, 0.07);
  addBox(root, shX - 0.58, 0.55, shZ, 0.05, 1.05, 3.1, mats.accentGreen, { anchorBottom: true });
  addBox(root, shX - 0.58, 1.62, shZ, 0.04, 0.72, 3.05, mats.windowGlass, { anchorBottom: true, castShadow: false });
  addBox(root, shX - 0.02, 2.42, shZ, 1.65, 0.12, 3.9, mats.accentGreen, { anchorBottom: true });
  batch.add(mats.benchWood, shX - 0.18, 0.5, shZ, 0.42, 0.06, 2.6);
  batch.add(mats.steelDark, shX - 0.18, 0.28, shZ - 0.95, 0.36, 0.42, 0.07);
  batch.add(mats.steelDark, shX - 0.18, 0.28, shZ + 0.95, 0.36, 0.42, 0.07);
  colliders.push({ minX: shX - 0.72, maxX: shX + 0.68, minZ: shZ - 1.8, maxZ: shZ + 1.8, minY: 0, maxY: 2.6 });

  // Small GPCPSC BUS STOP signpost right north of the waiting shelter
  batch.add(mats.steelDark, 24.75, 1.2, 89.2, 0.065, 2.4, 0.065);
  let busSignTex: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const sc = document.createElement('canvas');
    sc.width = 256;
    sc.height = 96;
    const sctx = sc.getContext('2d');
    if (sctx) {
      sctx.fillStyle = '#14452f';
      sctx.fillRect(0, 0, 256, 96);
      sctx.strokeStyle = '#f2b705';
      sctx.lineWidth = 6;
      sctx.strokeRect(4, 4, 248, 88);
      sctx.fillStyle = '#ffffff';
      sctx.font = '800 30px system-ui, -apple-system, sans-serif';
      sctx.textAlign = 'center';
      sctx.textBaseline = 'middle';
      sctx.fillText('GPCPSC', 128, 34);
      sctx.fillStyle = '#f8d568';
      sctx.font = '700 22px system-ui, -apple-system, sans-serif';
      sctx.fillText('BUS STOP', 128, 67);
      busSignTex = new THREE.CanvasTexture(sc);
      busSignTex.colorSpace = THREE.SRGBColorSpace;
      busSignTex.needsUpdate = true;
      localTex.push(busSignTex);
    }
  }
  const busSignMat = new THREE.MeshStandardMaterial({
    color: busSignTex ? 0xffffff : 0x14452f,
    ...(busSignTex ? { map: busSignTex } : {}),
    roughness: 0.45,
  });
  localMats.push(busSignMat);
  const busSignGeo = new THREE.BoxGeometry(0.06, 0.42, 0.96);
  const busSignMesh = new THREE.Mesh(busSignGeo, [
    busSignMat,
    busSignMat,
    mats.steelDark,
    mats.steelDark,
    mats.steelDark,
    mats.steelDark,
  ]);
  busSignMesh.position.set(24.75, 2.38, 89.2);
  root.add(busSignMesh);

  // Exterior BOF Cantonment Asphalt Road beyond South perimeter
  const roadZ = wallZMax + 6.5;
  addBox(root, 0, 0, roadZ, GROUNDS.size, 0.05, 9.0, mats.asphalt, {
    anchorBottom: true,
    castShadow: false,
  });
  for (let rx = -180; rx <= 180; rx += 9) {
    addLine(rx, roadZ, 4.2, 0.16);
  }
  // Crisp white road shoulder lines
  addLine(0, roadZ - 4.15, GROUNDS.size * 0.9, 0.14);
  addLine(0, roadZ + 4.15, GROUNDS.size * 0.9, 0.14);
  // Zebra crosswalk outside main gate
  for (let zx = -2.2; zx <= 2.2; zx += 0.88) {
    addLine(28.5 + zx, roadZ, 0.42, 7.2);
  }
  // Painted alternating cantonment curb blocks flanking the gate approach
  for (let i = 0; i < 20; i++) {
    const cx = 10 + i * 1.9;
    if (cx > 24.4 && cx < 32.6) continue;
    batch.add(i % 2 === 0 ? mats.whitePlaster : mats.roadYellow, cx, 0.08, roadZ - 4.62, 1.85, 0.16, 0.24);
  }

  // School bus fleet (parked + animated shuttle) is built by buildSchoolBuses.ts

  // Slender tapered campus lamp posts with glowing globes & warm evening sprite halos
  const haloSpriteMat = new THREE.SpriteMaterial({
    map: mats.lampHalo.map,
    color: 0xffd280,
    transparent: true,
    opacity: 0,
    visible: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  localMats.push(haloSpriteMat);
  const lampPoleGeo = new THREE.CylinderGeometry(0.042, 0.072, 4.3, 10);
  const lampBaseGeo = new THREE.CylinderGeometry(0.11, 0.17, 0.44, 10);
  const lampGlobeGeo = new THREE.SphereGeometry(0.22, 12, 10);
  const lampCapGeo = new THREE.ConeGeometry(0.32, 0.16, 12);
  const lampCoords: [number, number][] = [
    [-22.2, 16.5],
    [22.6, 16.5],
    [26.2, 28.0],
    [26.2, 46.0],
    [26.2, 64.0],
    [-49.5, 16.5],
    [-49.5, -18.0],
    [23.2, -16.0],
    [23.2, -30.5],
    [-22.2, -30.5],
  ];
  for (const [lx, lz] of lampCoords) {
    const base = new THREE.Mesh(lampBaseGeo, mats.steelDark);
    base.position.set(lx, 0.22, lz);
    base.castShadow = true;
    root.add(base);
    const pole = new THREE.Mesh(lampPoleGeo, mats.steelDark);
    pole.position.set(lx, 2.35, lz);
    pole.castShadow = true;
    root.add(pole);
    const globe = new THREE.Mesh(lampGlobeGeo, mats.lampBulb);
    globe.position.set(lx, 4.62, lz);
    root.add(globe);
    const cap = new THREE.Mesh(lampCapGeo, mats.steelDark);
    cap.position.set(lx, 4.86, lz);
    root.add(cap);
    const halo = new THREE.Sprite(haloSpriteMat);
    halo.position.set(lx, 4.62, lz);
    halo.scale.set(2.8, 2.8, 1);
    root.add(halo);
  }

  // Quiet wooden campus benches (east, rear walkways & 2 football team benches near north touchline)
  const addBench = (bx: number, bz: number, ry: number) => {
    batch.add(mats.benchWood, bx, 0.46, bz, 1.85, 0.06, 0.46, 0, ry, 0);
    batch.add(mats.benchWood, bx - Math.sin(ry) * 0.2, 0.76, bz - Math.cos(ry) * 0.2, 1.85, 0.34, 0.06, 0, ry, 0);
    batch.add(mats.steelDark, bx - Math.cos(ry) * 0.72, 0.24, bz + Math.sin(ry) * 0.72, 0.075, 0.46, 0.42, 0, ry, 0);
    batch.add(mats.steelDark, bx + Math.cos(ry) * 0.72, 0.24, bz - Math.sin(ry) * 0.72, 0.075, 0.46, 0.42, 0, ry, 0);
  };
  const benchCoords: [number, number, number][] = [
    [26.2, 4.0, Math.PI * 0.5],
    [26.2, -8.0, Math.PI * 0.5],
    [26.2, 20.0, Math.PI * 0.5],
    [-3.0, -31.0, 0],
    [10.0, -31.0, 0],
    [-9.6, 21.85, 0], // Football sideline team bench 1 (clear of pitch z=24 & walker z=20.6)
    [-7.1, 21.85, 0], // Football sideline team bench 2
  ];
  for (const [bx, bz, ry] of benchCoords) {
    addBench(bx, bz, ry);
  }
  // Small blue-and-white water cooler jug on a tiny stand between the football team benches
  batch.add(mats.steelDark, -8.35, 0.2, 21.85, 0.38, 0.4, 0.38);
  const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.42, 10), mats.binBlue);
  jug.position.set(-8.35, 0.61, 21.85);
  jug.castShadow = true;
  root.add(jug);
  const jugLid = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.07, 10), mats.whitePlaster);
  jugLid.position.set(-8.35, 0.85, 21.85);
  root.add(jugLid);

  // Twin green & blue campus litter bins near walkways (clear of walking paths)
  const binSpots: [number, number, number][] = [
    [26.15, 2.35, 0],
    [26.15, -9.65, 0],
    [26.15, 18.35, 0],
    [22.65, 14.9, Math.PI * 0.5],
  ];
  for (const [bx, bz, ry] of binSpots) {
    const ox = Math.sin(ry) * 0.22;
    const oz = Math.cos(ry) * 0.22;
    batch.add(mats.steelDark, bx - ox, 0.42, bz - oz, 0.04, 0.84, 0.04);
    batch.add(mats.steelDark, bx + ox, 0.42, bz + oz, 0.04, 0.84, 0.04);
    batch.add(mats.accentGreen, bx - ox, 0.56, bz - oz, 0.3, 0.52, 0.26, 0, ry, 0);
    batch.add(mats.binBlue, bx + ox, 0.56, bz + oz, 0.3, 0.52, 0.26, 0, ry, 0);
    batch.add(mats.steelDark, bx - ox, 0.85, bz - oz, 0.32, 0.05, 0.28, 0, ry, 0);
    batch.add(mats.steelDark, bx + ox, 0.85, bz + oz, 0.32, 0.05, 0.28, 0, ry, 0);
  }

  // Subtle CCTV security bullet cameras above entrances & gate
  const addCctv = (cx: number, cy: number, cz: number, ry: number) => {
    batch.add(mats.steelDark, cx, cy, cz, 0.04, 0.04, 0.22, 0, ry, 0);
    batch.add(mats.whiteAluminum, cx + Math.sin(ry) * 0.14, cy - 0.04, cz + Math.cos(ry) * 0.14, 0.11, 0.1, 0.24, 0.32, ry, 0);
    batch.add(mats.darkRecess, cx + Math.sin(ry) * 0.25, cy - 0.08, cz + Math.cos(ry) * 0.25, 0.075, 0.075, 0.03, 0.32, ry, 0);
  };
  addCctv(-23.75, 3.6, BRICK.frontZ + 0.12, -0.35);
  addCctv(6.95, 4.18, MAIN.frontZ + 0.12, -0.25);
  addCctv(31.95, 3.35, wallZMax - 0.52, -0.45);

  // Outdoor AC condenser units tucked neatly on side & rear walls (never on the clean Photo 2 front facade)
  const addAcUnit = (ax: number, ay: number, az: number, faceDir: 'e' | 'w' | 'n') => {
    const isX = faceDir === 'e' || faceDir === 'w';
    const sign = faceDir === 'e' ? 1 : -1;
    batch.add(mats.whiteAluminum, ax, ay, az, isX ? 0.3 : 0.82, 0.56, isX ? 0.82 : 0.3);
    batch.add(mats.steelDark, ax - (isX ? sign * 0.05 : 0), ay - 0.3, az - (isX ? 0 : 0.05), isX ? 0.36 : 0.68, 0.05, isX ? 0.68 : 0.36);
    if (isX) {
      batch.add(mats.acGrille, ax + sign * 0.155, ay, az + 0.12, 0.015, 0.44, 0.44);
    } else {
      batch.add(mats.acGrille, ax + 0.12, ay, az - 0.155, 0.44, 0.44, 0.015);
    }
  };
  for (const fy of [1.9, 5.25, 8.6, 11.95]) {
    addAcUnit(MAIN.outerHalfW + 0.18, fy, -17.8, 'e');
    addAcUnit(MAIN.outerHalfW + 0.18, fy, -22.4, 'e');
    addAcUnit(-10.89, fy, MAIN.rearZ - 0.18, 'n');
    addAcUnit(10.89, fy, MAIN.rearZ - 0.18, 'n');
    addAcUnit(BRICK.xMin - 0.18, fy + 0.05, 3.4, 'w');
    addAcUnit(BRICK.xMin - 0.18, fy + 0.05, -6.2, 'w');
  }

  // =========================================================================
  // 9. COMPOSITE MULTI-PART TROPICAL TREES (Batched via InstancedMesh!)
  // =========================================================================
  const treeRng = mulberry32(4242);
  const treeSpots: { x: number; z: number; scale: number }[] = [
    // Iconic hero trees framing far-left edge behind & beside Red-Brick Block (matches Photo 1!)
    { x: -52.5, z: 10.5, scale: 1.45 },
    { x: -55.0, z: 2.0, scale: 1.55 },
    { x: -53.2, z: -7.5, scale: 1.38 },
    { x: -50.8, z: -16.5, scale: 1.28 },
    { x: -59.5, z: 16.5, scale: 1.22 },
    // Iconic hero trees framing far-right edge behind & beside Main White Building (matches Photo 1!)
    { x: 34.0, z: 6.5, scale: 1.32 },
    { x: 36.5, z: -4.0, scale: 1.48 },
    { x: 35.0, z: -15.5, scale: 1.35 },
    { x: 32.0, z: -26.0, scale: 1.25 },
  ];

  // Dense perimeter green cantonment backdrop grove (surrounding all 4 sides cleanly outside campus core!)
  for (let i = 0; i < 130; i++) {
    const angle = (i / 130) * Math.PI * 2 + (treeRng() - 0.5) * 0.08;
    const ringBand = i % 3;
    const rx = (ringBand === 0 ? 66 : ringBand === 1 ? 86 : 114) + (treeRng() - 0.5) * 14;
    const rz = (ringBand === 0 ? 60 : ringBand === 1 ? 84 : 118) + (treeRng() - 0.5) * 14;
    const tx = -8 + Math.cos(angle) * rx;
    const tz = 18 + Math.sin(angle) * rz;
    // Keep buildings, foreground field, panoramic camera lane, east gate path, and asphalt road clear!
    if (tx > -54 && tx < 30 && tz > -36 && tz < 108) continue;
    if (tx > 30 && tx < 62 && tz > 14 && tz < 76) continue; // Keep east cricket lawn unobstructed
    if (tx > 28 && tx < 62 && tz > 74 && tz < 110) continue; // Keep SE bus parking bay unobstructed
    if (tx > 2 && tx < 42 && tz > 108 && tz < 142) continue; // Keep 'gate' camera sightline clear
    if (tz > wallZMax - 3 && tz < wallZMax + 15) continue;
    if (tx > 21 && tx < 36 && tz > 10 && tz < 112) continue;
    treeSpots.push({ x: tx, z: tz, scale: 0.95 + treeRng() * 0.85 });
  }
  // Extra lush row directly along rear north horizon behind buildings
  for (let x = -48; x <= 26; x += 9.5) {
    treeSpots.push({
      x: x + (treeRng() - 0.5) * 2.5,
      z: -39 - treeRng() * 9,
      scale: 1.05 + treeRng() * 0.45,
    });
  }

  const trunks: { x: number; y: number; z: number; sx: number; sy: number; sz: number; rx: number; ry: number; rz: number }[] = [];
  const puffs: { x: number; y: number; z: number; sx: number; sy: number; sz: number; rx: number; ry: number; color: number; shade: number }[] = [];
  const fronds: { x: number; y: number; z: number; sx: number; sy: number; sz: number; rx: number; ry: number; color: number }[] = [];
  const shadows: { x: number; z: number; s: number }[] = [];
  // Balanced vibrant greens paired with the neutral-bright dappled foliageMap
  const leafPalette = [0x356e28, 0x3f7f2f, 0x4c9137, 0x2f6323, 0x5ba340, 0x468834, 0x67ad47];

  for (const t of treeSpots) {
    const s = t.scale;
    const trunkH = (4.2 + treeRng() * 2.4) * s;
    const r = 0.28 * s;
    const yaw = treeRng() * Math.PI * 2;
    // Main tapered trunk (grounded flush at y = 0)
    trunks.push({ x: t.x, y: trunkH * 0.5, z: t.z, sx: r, sy: trunkH, sz: r, rx: 0, ry: yaw, rz: 0 });
    // 2-3 angled primary limbs
    const limbs = 2 + (treeRng() > 0.5 ? 1 : 0);
    for (let b = 0; b < limbs; b++) {
      const ba = yaw + (b * Math.PI * 2) / limbs + 0.35;
      const bh = trunkH * 0.48;
      trunks.push({
        x: t.x + Math.cos(ba) * bh * 0.28,
        y: trunkH * 0.78,
        z: t.z + Math.sin(ba) * bh * 0.28,
        sx: r * 0.54,
        sy: bh,
        sz: r * 0.54,
        rx: Math.sin(ba) * 0.54,
        ry: ba,
        rz: -Math.cos(ba) * 0.54,
      });
    }
    // 8-9 layered organic crown foliage puffs with vertical canopy AO shading
    const puffCount = 8 + (treeRng() > 0.45 ? 1 : 0);
    const crownBaseY = trunkH + 1.05 * s;
    const baseHue = leafPalette[Math.floor(treeRng() * leafPalette.length)];
    for (let p = 0; p < puffCount; p++) {
      const isTop = p === 0 || p === 1;
      const pa = (p / (puffCount - 1)) * Math.PI * 2 + treeRng() * 0.65;
      const pr = isTop ? (0.25 + p * 0.45) * s : (1.15 + treeRng() * 1.25) * s;
      const px = t.x + Math.cos(pa) * pr;
      const pz = t.z + Math.sin(pa) * pr;
      const dyNorm = isTop ? 1.0 : treeRng(); // 0 = shaded underside, 1 = sunlit upper crown
      const py = crownBaseY + (isTop ? (1.45 - p * 0.3) * s : (dyNorm - 0.38) * 1.55 * s);
      const rad = (isTop ? 2.35 : 1.55 + treeRng() * 0.82) * s;
      const c = p % 2 === 0 ? baseHue : leafPalette[Math.floor(treeRng() * leafPalette.length)];
      const shade = 0.72 + dyNorm * 0.48; // darker underside vs bright sunlit crown
      puffs.push({
        x: px,
        y: py,
        z: pz,
        sx: rad * (0.95 + treeRng() * 0.24),
        sy: rad * (0.72 + treeRng() * 0.2),
        sz: rad * (0.95 + treeRng() * 0.24),
        rx: treeRng() * 2,
        ry: treeRng() * 3,
        color: c,
        shade,
      });
    }
    shadows.push({ x: t.x, z: t.z, s: 6.4 * s });
  }

  // Slender Royal Palms with green crownshafts & graceful arching curved fronds
  const palmSpots: [number, number][] = [
    [32.0, 20.5],
    [57.6, 20.5],
    [57.6, 68.5],
    [32.0, 70.0],
    [32.0, 73.2],
    [-60, 42],
    [-60, 62],
  ];
  const crownshaftGeo = new THREE.CylinderGeometry(0.18, 0.21, 1.35, 10);
  const coconutGeo = new THREE.SphereGeometry(0.11, 7, 6);
  for (const [px, pz] of palmSpots) {
    const ph = 10.5 + treeRng() * 2.5;
    trunks.push({ x: px, y: ph * 0.5, z: pz, sx: 0.22, sy: ph, sz: 0.22, rx: 0.025, ry: 0, rz: -0.02 });
    const shaft = new THREE.Mesh(crownshaftGeo, mats.accentGreen);
    shaft.position.set(px - ph * 0.01, ph + 0.55, pz + ph * 0.012);
    root.add(shaft);
    for (let c = 0; c < 3; c++) {
      const ca = (c * Math.PI * 2) / 3;
      const nut = new THREE.Mesh(coconutGeo, mats.bark);
      nut.position.set(px - ph * 0.01 + Math.cos(ca) * 0.2, ph + 1.05, pz + ph * 0.012 + Math.sin(ca) * 0.2);
      root.add(nut);
    }
    // 6 wide outer arching fronds + 4 taller inner fronds
    for (let f = 0; f < 10; f++) {
      const isInner = f >= 6;
      const fa = isInner ? ((f - 6) * Math.PI * 2) / 4 + 0.45 : (f * Math.PI * 2) / 6 + treeRng() * 0.25;
      fronds.push({
        x: px - ph * 0.01,
        y: ph + (isInner ? 1.25 : 1.12),
        z: pz + ph * 0.012,
        sx: isInner ? 0.78 : 1.05,
        sy: isInner ? 0.9 : 1.0,
        sz: isInner ? 0.78 : 1.02 + treeRng() * 0.14,
        rx: isInner ? -0.46 : -0.1 + treeRng() * 0.14,
        ry: -fa,
        color: isInner ? 0x5ea33e : 0x438230,
      });
    }
    shadows.push({ x: px, z: pz, s: 3.8 });
  }

  // Commit InstancedMeshes for tapered flared trunks, smooth organically displaced foliage, arching palm fronds & contact shadows
  const trunkGeo = new THREE.CylinderGeometry(0.62, 1.12, 1, 10);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.bark, trunks.length);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;
  for (let i = 0; i < trunks.length; i++) {
    const t = trunks[i];
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(t.rx, t.ry, t.rz);
    dummy.scale.set(t.sx, t.sy, t.sz);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  root.add(trunkInst);

  // Smooth organically displaced canopy puff (keeps seam-corrected UVs & analytical smooth normals)
  const puffGeo = new THREE.IcosahedronGeometry(1, 2);
  {
    const pos = puffGeo.attributes.position as THREE.BufferAttribute;
    const norm = puffGeo.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const a = vx * 3.7 + vy * 2.9;
      const b = vy * 4.3 - vz * 3.5;
      const c = vz * 5.1 + vx * 3.1;
      const bump = 1.0 + Math.sin(a) * 0.11 + Math.cos(b) * 0.09 + Math.sin(c) * 0.06;
      pos.setXYZ(i, vx * bump, vy * bump, vz * bump);
      // Exact outward normal of radial surface P(n) = bump(n) * n: normalize(bump * n - grad_tan)
      const ca = Math.cos(a) * 0.11;
      const sb = Math.sin(b) * 0.09;
      const cc = Math.cos(c) * 0.06;
      const gx = ca * 3.7 + cc * 3.1;
      const gy = ca * 2.9 - sb * 4.3;
      const gz = sb * 3.5 + cc * 5.1;
      const gDotN = gx * vx + gy * vy + gz * vz;
      const nx = bump * vx - (gx - gDotN * vx);
      const ny = bump * vy - (gy - gDotN * vy);
      const nz = bump * vz - (gz - gDotN * vz);
      const nLen = Math.hypot(nx, ny, nz) || 1;
      norm.setXYZ(i, nx / nLen, ny / nLen, nz / nLen);
    }
    pos.needsUpdate = true;
    norm.needsUpdate = true;
  }
  const puffInst = new THREE.InstancedMesh(puffGeo, mats.foliage, puffs.length);
  puffInst.castShadow = true;
  puffInst.receiveShadow = true;
  for (let i = 0; i < puffs.length; i++) {
    const p = puffs[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(p.rx, p.ry, 0);
    dummy.scale.set(p.sx, p.sy, p.sz);
    dummy.updateMatrix();
    puffInst.setMatrixAt(i, dummy.matrix);
    tmpCol.setHex(p.color).multiplyScalar(p.shade);
    puffInst.setColorAt(i, tmpCol);
  }
  puffInst.instanceMatrix.needsUpdate = true;
  if (puffInst.instanceColor) puffInst.instanceColor.needsUpdate = true;
  puffInst.computeBoundingSphere();
  root.add(puffInst);

  // Curved V-folded arching palm frond geometry (extends along +Z from origin)
  const buildPalmFrondGeo = (): THREE.BufferGeometry => {
    const segs = 7;
    const len = 3.55;
    const verts: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const z = t * len;
      const archY = Math.sin(t * Math.PI * 0.78) * 0.72 - t * t * 1.38;
      const halfW = Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.48 + (t < 0.1 ? 0.05 : 0);
      const droop = halfW * 0.28;
      // Left edge, center spine, right edge
      verts.push(-halfW, archY - droop, z, 0, archY, z, halfW, archY - droop, z);
      if (i < segs) {
        const b = i * 3;
        indices.push(b, b + 3, b + 1, b + 1, b + 3, b + 4, b + 1, b + 4, b + 2, b + 2, b + 4, b + 5);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  };
  const frondGeo = buildPalmFrondGeo();
  const frondInst = new THREE.InstancedMesh(frondGeo, mats.grassBlade, fronds.length);
  frondInst.castShadow = true;
  frondInst.receiveShadow = true;
  for (let i = 0; i < fronds.length; i++) {
    const f = fronds[i];
    dummy.position.set(f.x, f.y, f.z);
    dummy.rotation.set(f.rx, f.ry, 0);
    dummy.scale.set(f.sx, f.sy, f.sz);
    dummy.updateMatrix();
    frondInst.setMatrixAt(i, dummy.matrix);
    tmpCol.setHex(f.color);
    frondInst.setColorAt(i, tmpCol);
  }
  frondInst.instanceMatrix.needsUpdate = true;
  if (frondInst.instanceColor) frondInst.instanceColor.needsUpdate = true;
  frondInst.computeBoundingSphere();
  root.add(frondInst);

  // Subtle 3D crossed edge-grass tufts near curbs, hedges, trees & perimeter walls (skips pitch & walkways)
  {
    const bladeVerts = new Float32Array([
      -0.06, 0, 0, 0.06, 0, 0, 0, 0.19, 0.02,
      -0.03, 0, -0.05, 0.03, 0, 0.05, -0.015, 0.17, 0.02,
      -0.03, 0, 0.05, 0.03, 0, -0.05, 0.02, 0.16, -0.01,
    ]);
    const bladeGeo = new THREE.BufferGeometry();
    bladeGeo.setAttribute('position', new THREE.BufferAttribute(bladeVerts, 3));
    bladeGeo.computeVertexNormals();
    const gRng = mulberry32(9911);
    const tuftSpots: [number, number, number][] = [];
    const tryAddTuft = (tx: number, tz: number, sc: number) => {
      if (tuftSpots.length >= 900) return;
      if (tx > -50.8 && tx < 24.4 && tz > -31.8 && tz < 17.4) return; // buildings & front apron
      if (tx > FOOTBALL_FIELD.minX - 1.2 && tx < FOOTBALL_FIELD.maxX + 1.2 && tz > FOOTBALL_FIELD.minZ - 1.2 && tz < FOOTBALL_FIELD.maxZ + 1.2) return; // mowed football pitch
      const cdx = (tx - CRICKET_FIELD.cx) / (CRICKET_FIELD.rx + 1.1);
      const cdz = (tz - CRICKET_FIELD.cz) / (CRICKET_FIELD.rz + 1.1);
      if (cdx * cdx + cdz * cdz < 1) return; // mowed cricket oval
      if (tx > 26.5 && tx < 30.5 && tz > 0 && tz < 108) return; // east walkway
      if (tx > 23.0 && tx < 58.2 && tz > 74.5 && tz < 110.0) return; // SE bus bay, shelter & gate apron
      tuftSpots.push([tx, tz, sc]);
    };
    // Along front hedge outer edge
    for (let i = 0; i < 120; i++) {
      const tx = -22 + gRng() * 44;
      if (tx > 0.0 && tx < 5.6) continue;
      tryAddTuft(tx, MAIN.frontZ + 4.1 + gRng() * 1.6, 0.75 + gRng() * 0.55);
    }
    // Along east walkway curb
    for (let i = 0; i < 160; i++) {
      const side = gRng() > 0.5 ? 26.35 - gRng() * 0.65 : 30.45 + gRng() * 0.9;
      tryAddTuft(side, 16 + gRng() * 82, 0.8 + gRng() * 0.6);
    }
    // Around nearby tree bases & outer lawn edges
    for (const t of treeSpots) {
      if (t.x < -76 || t.x > 64 || t.z < -56 || t.z > 106) continue;
      for (let k = 0; k < 5; k++) {
        const a = gRng() * Math.PI * 2;
        const d = 0.7 + gRng() * 2.2;
        tryAddTuft(t.x + Math.cos(a) * d, t.z + Math.sin(a) * d, 0.9 + gRng() * 0.75);
      }
    }
    // Along compound walls
    for (let i = 0; i < 200; i++) {
      const side = i % 3;
      if (side === 0) tryAddTuft(wallXMin + 0.5 + gRng() * 1.2, -46 + gRng() * 140, 0.9 + gRng() * 0.65);
      else if (side === 1) tryAddTuft(wallXMax - 0.5 - gRng() * 1.2, -46 + gRng() * 140, 0.9 + gRng() * 0.65);
      else tryAddTuft(-64 + gRng() * 116, wallZMin + 0.5 + gRng() * 1.2, 0.9 + gRng() * 0.65);
    }
    const tuftInst = new THREE.InstancedMesh(bladeGeo, mats.grassBlade, tuftSpots.length);
    tuftInst.castShadow = false;
    tuftInst.receiveShadow = true;
    const tuftCols = [0x3d7a1d, 0x4d8e25, 0x5c9d2e, 0x346b18];
    for (let i = 0; i < tuftSpots.length; i++) {
      const [tx, tz, sc] = tuftSpots[i];
      dummy.position.set(tx, 0, tz);
      dummy.rotation.set(0, gRng() * Math.PI * 2, 0);
      dummy.scale.set(sc * 1.25, sc, sc * 1.25);
      dummy.updateMatrix();
      tuftInst.setMatrixAt(i, dummy.matrix);
      tmpCol.setHex(tuftCols[i % tuftCols.length]);
      tuftInst.setColorAt(i, tmpCol);
    }
    tuftInst.instanceMatrix.needsUpdate = true;
    if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
    tuftInst.computeBoundingSphere();
    root.add(tuftInst);
  }

  // Distant fog-softened Gazipur treeline ridge & muted far cantonment blocks (seamless 360° roof views)
  {
    const dRng = mulberry32(7733);
    const moundGeo = new THREE.SphereGeometry(1, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const mounds = 46;
    const moundInst = new THREE.InstancedMesh(moundGeo, mats.distantTree, mounds);
    moundInst.castShadow = false;
    moundInst.receiveShadow = false;
    for (let i = 0; i < mounds; i++) {
      const a = (i / mounds) * Math.PI * 2 + (dRng() - 0.5) * 0.08;
      const r = 164 + dRng() * 28;
      dummy.position.set(-8 + Math.cos(a) * r, -0.5, 16 + Math.sin(a) * r);
      dummy.rotation.set(0, dRng() * Math.PI, 0);
      dummy.scale.set(16 + dRng() * 14, 10 + dRng() * 11, 14 + dRng() * 12);
      dummy.updateMatrix();
      moundInst.setMatrixAt(i, dummy.matrix);
    }
    moundInst.instanceMatrix.needsUpdate = true;
    moundInst.computeBoundingSphere();
    root.add(moundInst);

    const farBlocks: [number, number, number, number, number][] = [
      [-132, -88, 28, 16, 14],
      [-58, -142, 34, 19, 15],
      [62, -138, 26, 15, 14],
      [134, -42, 22, 18, 26],
      [-148, 38, 20, 14, 28],
    ];
    for (const [fx, fz, fw, fh, fd] of farBlocks) {
      addBox(root, fx, 0, fz, fw, fh, fd, mats.distantBuilding, {
        anchorBottom: true,
        castShadow: false,
        receiveShadow: false,
      });
    }
  }

  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  shadowGeo.rotateX(-Math.PI * 0.5);
  const shadowInst = new THREE.InstancedMesh(shadowGeo, mats.contactShadow, shadows.length);
  for (let i = 0; i < shadows.length; i++) {
    const s = shadows[i];
    dummy.position.set(s.x, 0.02, s.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(s.s, 1, s.s);
    dummy.updateMatrix();
    shadowInst.setMatrixAt(i, dummy.matrix);
  }
  shadowInst.instanceMatrix.needsUpdate = true;
  shadowInst.computeBoundingSphere();
  root.add(shadowInst);

  // Flush batched poles, goal back-frames, benches, curbs & fence bars with crisp shadow casting
  batch.flush(root, true);

  // =========================================================================
  // 10. ANIMATION & SKY PRESETS
  // =========================================================================
  const updateAnimation = (elapsed: number) => {
    skyMaterial.uniforms.uTime.value = elapsed;
    for (const f of flags) {
      const pos = f.geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const bx = f.baseX[i];
        const by = f.baseY[i];
        const u = bx / f.width; // 0 at pole, 1 at flying edge
        const wave =
          Math.sin(u * 4.8 - elapsed * 3.4 + f.phase) * 0.14 * u * f.width * 0.55 +
          Math.sin(u * 9.0 + by * 2.5 - elapsed * 5.2 + f.phase) * 0.035 * u;
        const droop = -u * u * 0.08 * f.width * 0.4;
        pos.setZ(i, wave);
        pos.setY(i, by + droop);
      }
      pos.needsUpdate = true;
      f.geo.computeVertexNormals();
    }
    // Gentle circling birds high above campus with intermittent gliding
    for (const b of birds) {
      const a = elapsed * b.speed + b.phase;
      const x = b.cx + Math.cos(a) * b.rx;
      const z = b.cz + Math.sin(a) * b.rz;
      const dx = -Math.sin(a) * b.rx * b.speed;
      const dz = Math.cos(a) * b.rz * b.speed;
      b.group.position.set(x, b.baseY + Math.sin(elapsed * 0.7 + b.phase) * 1.1, z);
      b.group.rotation.y = Math.atan2(dx, dz);
      const glide = Math.max(0, Math.sin(elapsed * 0.65 + b.phase * 1.7));
      const flap = Math.sin(elapsed * b.flapSpeed + b.phase) * 0.55 * glide + 0.12 * (1 - glide);
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;
    }
  };
  // Set graceful initial wind wave for immediate crisp first frame
  updateAnimation(1.2);

  const applySkyPreset = (tod: TimeOfDay, sunDir: THREE.Vector3): THREE.Color => {
    const u = skyMaterial.uniforms;
    u.uSunDir.value.copy(sunDir).normalize();
    haloSpriteMat.opacity = tod === 'evening' ? 0.78 : tod === 'golden' ? 0.22 : 0;
    haloSpriteMat.visible = haloSpriteMat.opacity > 0.01;
    if (tod === 'day') {
      u.uZenith.value.set('#1f7de0');
      u.uMid.value.set('#68b8f8');
      u.uHorizon.value.set('#d8f0fc');
      u.uGround.value.set('#7aa854');
      u.uSunColor.value.set('#fff6de');
      u.uCloudColor.value.set('#ffffff');
      u.uCloudShadow.value.set('#c4dcf2');
      u.uCloudOpacity.value = 0.9;
      u.uStarOpacity.value = 0;
      return new THREE.Color('#d4ecfa');
    }
    if (tod === 'morning') {
      u.uZenith.value.set('#4c98d8');
      u.uMid.value.set('#9eccef');
      u.uHorizon.value.set('#eef5fa');
      u.uGround.value.set('#89a870');
      u.uSunColor.value.set('#fff0cf');
      u.uCloudColor.value.set('#ffffff');
      u.uCloudShadow.value.set('#d5e2ec');
      u.uCloudOpacity.value = 0.65;
      u.uStarOpacity.value = 0;
      return new THREE.Color('#e6f0f7');
    }
    if (tod === 'golden') {
      u.uZenith.value.set('#2c5c94');
      u.uMid.value.set('#7ea2c4');
      u.uHorizon.value.set('#f5c086');
      u.uGround.value.set('#6e6844');
      u.uSunColor.value.set('#ffd28a');
      u.uCloudColor.value.set('#ffe4be');
      u.uCloudShadow.value.set('#a88c8c');
      u.uCloudOpacity.value = 0.78;
      u.uStarOpacity.value = 0;
      return new THREE.Color('#ecc69b');
    }
    // evening twilight
    u.uZenith.value.set('#0b1730');
    u.uMid.value.set('#1b3158');
    u.uHorizon.value.set('#5c4654');
    u.uGround.value.set('#1b2620');
    u.uSunColor.value.set('#ff9966');
    u.uCloudColor.value.set('#4d5370');
    u.uCloudShadow.value.set('#1a243d');
    u.uCloudOpacity.value = 0.52;
    u.uStarOpacity.value = 0.85;
    return new THREE.Color('#30364c');
  };

  return {
    root,
    skyMaterial,
    marigoldMesh,
    umbrellaGroup,
    updateAnimation,
    updateMainGate,
    getMainGateOpen: () => mainGateOpen,
    applySkyPreset,
    dispose: () => {
      skyMaterial.dispose();
      localMats.forEach((m) => m.dispose());
      localTex.forEach((t) => t.dispose());
    },
  };
}
