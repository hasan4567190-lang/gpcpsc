import * as THREE from 'three';
import { floorBaseY, MAIN_GATE } from './constants';
import { createHumanAssets, type FaceGender, type HumanAssets } from './humanAssets';
import type { MaterialLibrary } from './materials';

export type PersonRole = 'boy' | 'girl' | 'teacher_m' | 'teacher_f' | 'guard' | 'player';

export interface PersonRig {
  root: THREE.Group;
  body: THREE.Group;
  chest: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  baseBodyY: number;
  baseChestY: number;
  walkPhase: number;
  seed: number;
  seated: boolean;
  chatting: boolean;
  isSaree: boolean;
}

interface NpcAgent {
  rig: PersonRig;
  waypoints?: [number, number, number][];
  segLens?: number[];
  totalLen?: number;
  speed: number;
  dist: number;
  dir: 1 | -1;
  pauseTimer: number;
  pauseDuration: number;
  idleYaw: number;
  currentYaw: number;
}

export interface PeopleResult {
  root: THREE.Group;
  player: PersonRig;
  update: (elapsed: number, dt: number, animateNpcs: boolean) => void;
  animatePlayer: (elapsed: number, dt: number, speed: number) => void;
  getGateProximity: () => { nearMainGate: boolean; nearCollegeDoor: boolean };
  dispose: () => void;
}

function shortestAngleDiff(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Builds realistic articulated 3D people (GCPSC students in tailored uniforms with
 * sculpted faces, layered hairstyles, ID lanyards, folded collars, glasses, and rounded
 * backpacks, plus teachers, a campus security guard, and the playable visitor avatar)
 * with elbow/knee/spine-twist kinematics for natural walking, stair-climbing, sitting,
 * and expressive idle conversations.
 */
export function buildCampusPeople(
  mats: MaterialLibrary,
  sharedAssets?: HumanAssets,
  maxAnisotropy = 4,
): PeopleResult {
  const root = new THREE.Group();
  root.name = 'CampusPeople';

  const ownsAssets = !sharedAssets;
  const h = sharedAssets ?? createHumanAssets(maxAnisotropy);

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

  const createPerson = (opts: {
    role: PersonRole;
    variant: number;
    scale?: number;
    backpack?: boolean;
    seated?: boolean;
    chatting?: boolean;
  }): PersonRig => {
    const { role, variant, scale = 1.0, backpack = false, seated = false, chatting = false } = opts;
    const isFemale = role === 'girl' || role === 'teacher_f';
    const isSaree = role === 'teacher_f';
    const isStudent = role === 'boy' || role === 'girl' || role === 'player';
    const toneIdx = variant % h.skinMats.length;
    const skinMat = h.skinMats[toneIdx];
    const gender: FaceGender = isFemale
      ? 'female'
      : role === 'guard' || (role === 'teacher_m' && variant % 2 === 0)
        ? 'adult_m'
        : 'male';

    const pRoot = new THREE.Group();
    const baseBodyY = seated ? -0.31 : 0;
    const baseChestY = 1.14;

    if (!seated) {
      const sh = new THREE.Mesh(h.shadowGeo, mats.contactShadow);
      sh.position.y = 0.018;
      sh.renderOrder = 1;
      pRoot.add(sh);
    }

    const body = new THREE.Group();
    body.position.y = baseBodyY;
    pRoot.add(body);

    const chest = new THREE.Group();
    chest.position.y = baseChestY;
    body.add(chest);

    // Outfit selection
    let topMat: THREE.Material = h.whiteShirt;
    let sleeveMat: THREE.Material = h.whiteShirtPlain;
    let bottomMat: THREE.Material = h.navyPant;
    let longSleeve = false;

    if (role === 'girl') {
      topMat = h.whiteKamiz;
      sleeveMat = h.whiteShirtPlain;
      bottomMat = h.whiteSalwar;
    } else if (role === 'teacher_m') {
      topMat = h.teacherShirts[variant % h.teacherShirts.length];
      sleeveMat = topMat;
      bottomMat = variant % 2 === 0 ? h.charcoalPant : h.navyPant;
      longSleeve = true;
    } else if (role === 'teacher_f') {
      topMat = h.sareeMats[variant % h.sareeMats.length];
      sleeveMat = topMat;
      bottomMat = topMat;
    } else if (role === 'guard') {
      topMat = h.guardKhaki;
      sleeveMat = h.guardKhaki;
      bottomMat = h.navyPant;
    }

    // Anatomical pelvis & sculpted LatheGeometry torso
    if (role === 'teacher_f') {
      addPart(chest, h.torsoBlouseGeo, topMat, 0, -0.02, 0, true);
      if (!seated) {
        addPart(body, h.sareeSkirtGeo, bottomMat, 0, 0.56, 0, true);
      } else {
        addPart(body, h.pelvisFemaleGeo, bottomMat, 0, 0.87, 0, true);
      }
      // Gracefully draped saree anchal with gold zari border
      const drape = addPart(chest, h.sashDrapeGeo, h.sareeTrim, 0, 0.025, 0.01, false);
      drape.rotation.z = 0.58;
      drape.scale.set(1.06, 1.15, 0.98);
    } else if (role === 'girl') {
      addPart(chest, h.torsoFemaleGeo, topMat, 0, -0.04, 0, true);
      if (!seated) {
        addPart(body, h.kamizSkirtGeo, h.whiteShirtPlain, 0, 0.77, 0, true);
      } else {
        addPart(body, h.pelvisFemaleGeo, h.whiteShirtPlain, 0, 0.87, 0, true);
      }
      // Crisp cantonment cross-sash / orna (navy or bottle green)
      const sashMat = variant % 2 === 0 ? h.navySash : h.greenSash;
      const sash = addPart(chest, h.sashDrapeGeo, sashMat, 0, 0.01, 0.01, false);
      sash.rotation.z = -0.52;
      sash.scale.set(1.02, 0.96, 0.96);
    } else {
      addPart(chest, h.torsoMaleGeo, topMat, 0, 0, 0, true);
      addPart(body, h.pelvisGeo, bottomMat, 0, 0.87, 0, true);
      // Leather waist belt & metallic buckle
      addPart(body, h.beltGeo, h.leatherBelt, 0, 0.938, 0, false);
      addPart(body, h.buckleGeo, h.metalBuckle, 0, 0.938, 0.094, false);
      // Folded V-collar lapels + tapered knotted tie
      if (role === 'boy' || role === 'player' || role === 'teacher_m') {
        const tieMat = role === 'player' ? h.greenTie : h.navyTie;
        addPart(chest, h.tieKnotGeo, tieMat, 0, 0.188, 0.088, false);
        const blade = addPart(chest, h.tieBladeGeo, tieMat, 0, 0.058, 0.103, false);
        blade.rotation.x = -0.06;
      }
    }

    // Tailored folded shirt collar
    if (role !== 'teacher_f') {
      addPart(chest, h.collarBaseGeo, sleeveMat, 0, 0.214, 0, false);
      for (const s of [-1, 1]) {
        const lapel = addPart(chest, h.collarLapelGeo, sleeveMat, s * 0.028, 0.205, 0.066, false);
        lapel.rotation.set(0.28, s * 0.24, s * 0.36);
      }
    }

    // Authentic GCPSC student ID card lanyard (~70% of students & playable avatar)
    if (isStudent && (role === 'player' || variant % 3 !== 1)) {
      h.addIdCard(chest, role === 'player' || variant % 2 === 1, role === 'girl' ? 0.112 : 0.11);
    }

    // Optional rounded padded school backpack with side water bottle
    if (backpack || role === 'player') {
      const pMat = role === 'player' ? h.playerPack : h.packMats[variant % h.packMats.length];
      h.addBackpack(chest, pMat, role === 'player' || variant % 2 === 0);
    }

    // Neck & realistic sculpted head (mapped portrait + 3D nose/ears + layered hair + optional glasses)
    addPart(chest, h.neckGeo, skinMat, 0, 0.258, 0.002, false);
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.39, 0.008);
    chest.add(headGroup);
    const hasGlasses =
      role === 'teacher_m'
        ? variant % 2 === 0
        : role === 'teacher_f'
          ? variant % 3 === 0
          : isStudent && role !== 'player' && variant % 6 === 2;
    h.addHead(headGroup, {
      toneIdx,
      gender,
      hairMatIdx: variant % h.hairMats.length,
      hairStyle: variant,
      isGuard: role === 'guard',
      glasses: hasGlasses,
      ribbonIdx: variant,
    });

    // Multi-joint arms (shoulder -> upper arm -> elbow -> forearm -> sculpted hand)
    const makeArm = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * (isFemale ? 0.17 : 0.188), 0.17, 0);
      addPart(shoulder, h.shoulderGeo, sleeveMat, 0, 0, 0, true);
      addPart(shoulder, h.sleeveShortGeo, sleeveMat, 0, -0.088, 0, true);
      if (longSleeve) {
        addPart(shoulder, h.upperArmGeo, sleeveMat, 0, -0.175, 0, true);
      } else {
        addPart(shoulder, h.sleeveCuffGeo, sleeveMat, 0, -0.168, 0, false);
        addPart(shoulder, h.upperArmGeo, skinMat, 0, -0.188, 0, true);
      }
      addPart(shoulder, h.elbowGeo, longSleeve ? sleeveMat : skinMat, 0, -0.23, 0, false);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.23, 0);
      addPart(
        elbow,
        longSleeve ? h.forearmLongGeo : h.forearmGeo,
        longSleeve ? sleeveMat : skinMat,
        0,
        -0.115,
        0,
        true,
      );
      if (longSleeve) {
        addPart(elbow, h.watchGeo, sleeveMat, 0, -0.222, 0, false);
      } else if (side === -1 && variant % 3 === 0) {
        addPart(elbow, h.watchGeo, h.watchMat, 0, -0.205, 0, false);
      }
      // Sculpted palm & subtle thumb
      addPart(elbow, h.handPalmGeo, skinMat, 0, -0.26, 0.004, false);
      const thumb = addPart(elbow, h.handThumbGeo, skinMat, -side * 0.02, -0.248, 0.02, false);
      thumb.rotation.set(0.35, 0, side * 0.45);

      // Male teachers carry a slim class register folder in right hand
      if (role === 'teacher_m' && side === 1) {
        const fld = addPart(elbow, h.folderGeo, h.folderBrown, 0.026, -0.24, 0.04, false);
        fld.rotation.x = 0.25;
      }

      shoulder.add(elbow);
      chest.add(shoulder);
      return { shoulder, elbow };
    };
    const leftA = makeArm(-1);
    const rightA = makeArm(1);

    // Multi-joint legs (hip -> thigh -> knee -> shin/cuff/sock -> sculpted shoe with sole)
    const makeLeg = (side: -1 | 1) => {
      const hip = new THREE.Group();
      hip.position.set(side * (isFemale ? 0.076 : 0.082), 0.8, 0);
      const knee = new THREE.Group();
      knee.position.set(0, -0.37, 0);

      if (!isSaree || seated) {
        addPart(hip, h.thighPantGeo, bottomMat, 0, -0.185, 0, true);
        addPart(hip, h.kneeGeo, bottomMat, 0, -0.37, 0, false);
        addPart(knee, h.shinPantGeo, bottomMat, 0, -0.172, 0, true);
        addPart(knee, h.pantCuffGeo, bottomMat, 0, -0.34, 0, false);
        if (!isFemale) {
          addPart(knee, h.sockAnkleGeo, h.sockWhite, 0, -0.365, 0, false);
        }
      }
      // Sculpted shoe positioned so sole bottom sits cleanly at y = 0.000 in standing pose (0.80 - 0.37 - 0.43 = 0)
      const isFormal = role === 'teacher_m' || role === 'teacher_f' || role === 'guard';
      h.addShoe(knee, -0.43, 0, h.shoeDark, isFormal ? h.leatherBelt : h.shoeSole);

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
      leftA.shoulder.rotation.set(-0.26, 0, -0.06);
      rightA.shoulder.rotation.set(-0.24, 0, 0.06);
      leftA.elbow.rotation.x = -0.62;
      rightA.elbow.rotation.x = -0.56;
    }

    pRoot.scale.setScalar(scale);
    return {
      root: pRoot,
      body,
      chest,
      headGroup,
      leftLeg: leftL.hip,
      rightLeg: rightL.hip,
      leftKnee: leftL.knee,
      rightKnee: rightL.knee,
      leftArm: leftA.shoulder,
      rightArm: rightA.shoulder,
      leftElbow: leftA.elbow,
      rightElbow: rightA.elbow,
      baseBodyY,
      baseChestY,
      walkPhase: (variant * 1.7) % (Math.PI * 2),
      seed: variant * 2.31,
      seated,
      chatting,
      isSaree,
    };
  };

  const poseRig = (rig: PersonRig, elapsed: number, dt: number, speed: number, slope = 0) => {
    const breath = Math.sin(elapsed * 2.0 + rig.seed);
    if (rig.seated) {
      rig.body.position.y = rig.baseBodyY + breath * 0.006;
      rig.chest.rotation.x = 0.03 + breath * 0.012;
      rig.headGroup.rotation.y = Math.sin(elapsed * 0.52 + rig.seed) * 0.16;
      rig.headGroup.rotation.x = Math.sin(elapsed * 1.1 + rig.seed) * 0.025;
      rig.leftElbow.rotation.x = -0.62 + breath * 0.025;
      rig.rightElbow.rotation.x = -0.56 - breath * 0.025;
      return;
    }

    if (speed > 0.08) {
      const strideRate = Math.min(speed * 2.25, 14.2);
      rig.walkPhase += dt * strideRate;
      const amp = THREE.MathUtils.clamp(speed / 3.4, 0.34, 1.05);
      const climbBoost = THREE.MathUtils.clamp(Math.abs(slope) * 1.4, 0, 0.55);
      const sareeLimit = rig.isSaree ? 0.52 : 1.0;

      const sL = Math.sin(rig.walkPhase);
      const sR = -sL;
      const hipSwing = 0.56 * amp * sareeLimit;
      rig.leftLeg.rotation.x = sL * hipSwing - climbBoost * Math.max(0, -sL) * 0.32;
      rig.rightLeg.rotation.x = sR * hipSwing - climbBoost * Math.max(0, -sR) * 0.32;

      // Natural knee bend during the swing recovery phase (straighter on heel strike)
      const kneeL = Math.max(0, Math.sin(rig.walkPhase + 1.05));
      const kneeR = Math.max(0, Math.sin(rig.walkPhase + Math.PI + 1.05));
      rig.leftKnee.rotation.x = (0.06 + (0.58 + climbBoost * 0.42) * kneeL * amp) * sareeLimit;
      rig.rightKnee.rotation.x = (0.06 + (0.58 + climbBoost * 0.42) * kneeR * amp) * sareeLimit;

      // Natural counter-swinging arms with dynamic elbow flexion (bent forward, relaxed back)
      rig.leftArm.rotation.set(-sL * 0.52 * amp - 0.04, 0, -0.07 - amp * 0.04);
      rig.rightArm.rotation.set(-sR * 0.52 * amp - 0.04, 0, 0.07 + amp * 0.04);
      rig.leftElbow.rotation.x = -(0.18 + Math.max(0, sL) * 0.55 * amp + (amp > 0.85 ? 0.42 : 0));
      rig.rightElbow.rotation.x = -(0.18 + Math.max(0, sR) * 0.55 * amp + (amp > 0.85 ? 0.42 : 0));

      // Subtle vertical bounce, pelvic roll, and opposing spine counter-twist
      rig.body.position.y = rig.baseBodyY + Math.abs(sL) * 0.042 * amp;
      rig.body.rotation.z = sL * 0.022 * amp;
      rig.body.rotation.y = -sL * 0.045 * amp;
      rig.chest.rotation.y = sL * 0.095 * amp;
      rig.chest.rotation.x = 0.045 * amp + (amp > 0.85 ? 0.08 : 0) + (slope > 0.05 ? 0.09 : 0);
      rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, -sL * 0.04 * amp, 9, dt);
      rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, -rig.chest.rotation.x * 0.5, 9, dt);
    } else {
      const damp = dt > 0 ? Math.min(1, dt * 10) : 1;
      rig.leftLeg.rotation.x *= 1 - damp;
      rig.rightLeg.rotation.x *= 1 - damp;
      rig.leftKnee.rotation.x = THREE.MathUtils.lerp(rig.leftKnee.rotation.x, 0.04, damp);
      rig.rightKnee.rotation.x = THREE.MathUtils.lerp(rig.rightKnee.rotation.x, 0.04, damp);
      rig.body.position.y = rig.baseBodyY + breath * 0.007;
      rig.body.rotation.z = THREE.MathUtils.lerp(rig.body.rotation.z, Math.sin(elapsed * 0.42 + rig.seed) * 0.015, damp);
      rig.body.rotation.y *= 1 - damp;
      rig.chest.rotation.x = THREE.MathUtils.lerp(rig.chest.rotation.x, breath * 0.014, damp);
      rig.chest.rotation.y = THREE.MathUtils.lerp(rig.chest.rotation.y, Math.sin(elapsed * 0.35 + rig.seed) * 0.03, damp);

      if (rig.chatting) {
        // Expressive conversational gestures & attentive nodding
        const talk = Math.sin(elapsed * 2.9 + rig.seed);
        const gestureActive = Math.max(0, Math.sin(elapsed * 0.65 + rig.seed * 1.4));
        rig.leftArm.rotation.set(
          THREE.MathUtils.lerp(rig.leftArm.rotation.x, -0.08 + talk * 0.04, damp),
          0,
          -0.06,
        );
        rig.leftElbow.rotation.x = THREE.MathUtils.lerp(rig.leftElbow.rotation.x, -0.22 - gestureActive * 0.14, damp);
        rig.rightArm.rotation.set(
          THREE.MathUtils.lerp(rig.rightArm.rotation.x, -0.22 - gestureActive * (0.28 + talk * 0.16), damp),
          0,
          0.08 + gestureActive * 0.1,
        );
        rig.rightElbow.rotation.x = THREE.MathUtils.lerp(
          rig.rightElbow.rotation.x,
          -0.38 - gestureActive * (0.58 + Math.sin(elapsed * 3.8 + rig.seed) * 0.18),
          damp,
        );
        rig.headGroup.rotation.x = Math.sin(elapsed * 3.1 + rig.seed) * 0.055;
        rig.headGroup.rotation.y = Math.sin(elapsed * 1.15 + rig.seed) * 0.13;
      } else {
        const armIdle = Math.sin(elapsed * 1.4 + rig.seed) * 0.03;
        rig.leftArm.rotation.set(THREE.MathUtils.lerp(rig.leftArm.rotation.x, armIdle, damp), 0, -0.06);
        rig.rightArm.rotation.set(THREE.MathUtils.lerp(rig.rightArm.rotation.x, -armIdle, damp), 0, 0.06);
        rig.leftElbow.rotation.x = THREE.MathUtils.lerp(rig.leftElbow.rotation.x, -0.18, damp);
        rig.rightElbow.rotation.x = THREE.MathUtils.lerp(rig.rightElbow.rotation.x, -0.15, damp);
        rig.headGroup.rotation.x = Math.sin(elapsed * 0.72 + rig.seed) * 0.02;
        rig.headGroup.rotation.y = Math.sin(elapsed * 0.48 + rig.seed) * 0.2;
      }
    }
  };

  // Playable 3D visitor/student avatar (shown in 3rd-person Walk mode)
  const player = createPerson({ role: 'player', variant: 1, scale: 1.02, backpack: true });
  player.root.name = 'PlayerAvatar';
  player.root.visible = false;
  root.add(player.root);

  const agents: NpcAgent[] = [];
  let varCounter = 0;

  const addWalker = (
    role: PersonRole,
    waypoints: [number, number, number][],
    speed: number,
    opts?: { scale?: number; backpack?: boolean; startFrac?: number; pause?: number },
  ) => {
    const rig = createPerson({
      role,
      variant: varCounter++,
      scale: opts?.scale ?? (0.93 + ((varCounter * 7) % 10) * 0.01),
      backpack: opts?.backpack ?? (role === 'boy' || role === 'girl' ? varCounter % 3 !== 0 : false),
    });
    const segLens: number[] = [];
    let totalLen = 0;
    for (let i = 0; i < waypoints.length - 1; i++) {
      const a = waypoints[i];
      const b = waypoints[i + 1];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      segLens.push(l);
      totalLen += l;
    }
    const startDist = totalLen * (opts?.startFrac ?? 0.25);
    root.add(rig.root);
    agents.push({
      rig,
      waypoints,
      segLens,
      totalLen,
      speed,
      dist: startDist,
      dir: 1,
      pauseTimer: 0,
      pauseDuration: opts?.pause ?? 1.4,
      idleYaw: 0,
      currentYaw: 0,
    });
  };

  const addStatic = (
    role: PersonRole,
    pos: [number, number, number],
    yaw: number,
    opts?: { scale?: number; backpack?: boolean; seated?: boolean; chatting?: boolean },
  ) => {
    const rig = createPerson({
      role,
      variant: varCounter++,
      scale: opts?.scale ?? (0.94 + ((varCounter * 5) % 9) * 0.01),
      backpack: opts?.backpack ?? false,
      seated: opts?.seated ?? false,
      chatting: opts?.chatting ?? false,
    });
    rig.root.position.set(pos[0], pos[1], pos[2]);
    rig.root.rotation.y = yaw;
    root.add(rig.root);
    agents.push({
      rig,
      speed: 0,
      dist: 0,
      dir: 1,
      pauseTimer: 0,
      pauseDuration: 0,
      idleYaw: yaw,
      currentYaw: yaw,
    });
  };

  const yG = 0.04;
  const yP = 0.7;
  const y1 = floorBaseY(1); // 4.0
  const y2 = floorBaseY(2); // 7.35
  const y3 = floorBaseY(3); // 10.7
  const y4 = floorBaseY(4); // 14.05

  // --- 1. Stair-Climbing Students (walking real dog-leg flights!) ---
  addWalker(
    'boy',
    [
      [8.55, yP, 5.2],
      [8.55, yP, 7.05],
      [8.55, (0.65 + y1) * 0.5, 9.75],
      [8.55, (0.65 + y1) * 0.5, 10.35],
      [10.4, (0.65 + y1) * 0.5, 10.35],
      [10.4, (0.65 + y1) * 0.5, 9.75],
      [10.4, y1, 7.05],
      [10.4, y1, 6.45],
      [8.55, y1, 6.45],
      [8.55, y1, 7.05],
      [8.55, (y1 + y2) * 0.5, 9.75],
      [8.55, (y1 + y2) * 0.5, 10.35],
      [10.4, (y1 + y2) * 0.5, 10.35],
      [10.4, (y1 + y2) * 0.5, 9.75],
      [10.4, y2, 7.05],
      [10.4, y2, 6.42],
      [8.55, y2, 6.42],
      [8.55, y2, 4.2],
    ],
    1.15,
    { backpack: true, startFrac: 0.22, pause: 2.0 },
  );

  addWalker(
    'girl',
    [
      [8.6, y1, -20.2],
      [11.25, y1, -20.2],
      [13.95, (y1 + y2) * 0.5, -20.2],
      [14.55, (y1 + y2) * 0.5, -20.2],
      [14.55, (y1 + y2) * 0.5, -22.0],
      [13.95, (y1 + y2) * 0.5, -22.0],
      [11.25, y2, -22.0],
      [10.55, y2, -22.0],
      [10.55, y2, -20.2],
      [11.25, y2, -20.2],
      [13.95, (y2 + y3) * 0.5, -20.2],
      [14.55, (y2 + y3) * 0.5, -20.2],
      [14.55, (y2 + y3) * 0.5, -22.0],
      [13.95, (y2 + y3) * 0.5, -22.0],
      [11.25, y3, -22.0],
      [10.55, y3, -22.0],
      [8.6, y3, -20.4],
    ],
    1.1,
    { backpack: true, startFrac: 0.45, pause: 2.0 },
  );

  // --- 2. Two-Tier Skybridge & Upper Corridors ---
  addWalker('boy', [[-8.5, y2, 4.55], [8.3, y2, 4.55]], 1.2, { startFrac: 0.38, backpack: true });
  addWalker('girl', [[8.3, y3, 3.55], [-8.5, y3, 3.55]], 1.15, { startFrac: 0.62, backpack: true });
  addStatic('girl', [-2.2, y2, 5.45], 0.1, { backpack: false });
  addWalker('teacher_f', [[8.6, y1, -16.5], [8.6, y1, 3.5]], 1.0, { scale: 1.01, startFrac: 0.3 });
  addWalker('girl', [[-8.6, y1, 6.2], [-8.6, y1, -16.5]], 1.18, { startFrac: 0.55, backpack: true });
  addStatic('boy', [-9.5, y2, 10.15], 0.08, { backpack: true });
  addWalker('teacher_m', [[-7.2, y3, -20.5], [7.2, y3, -20.5]], 0.98, { scale: 1.04, startFrac: 0.42 });
  addStatic('girl', [-9.6, y4, 10.05], -0.15, { backpack: false });

  // --- 3. Inner Courtyard & Ground Floor ---
  addStatic('girl', [-2.2, yP, -7.8], 1.25, { chatting: true, backpack: true });
  addStatic('girl', [-1.2, yP, -7.5], -1.85, { chatting: true, backpack: false });
  addStatic('boy', [-6.48, yP, -8.5], Math.PI * 0.5, { seated: true });
  addStatic('girl', [6.48, yP, -2.0], -Math.PI * 0.5, { seated: true });
  addWalker('boy', [[2.6, yP, -3.5], [2.6, yP, -15.5]], 1.22, { startFrac: 0.5 });
  addWalker('teacher_f', [[8.6, yP, -16.8], [8.6, yP, 1.4]], 0.96, { scale: 1.0, startFrac: 0.6 });
  addStatic('boy', [9.0, yP, 3.35], Math.PI * 0.5, { backpack: true }); // Reading Notice Board
  addStatic('guard', [6.3, yP, 10.45], -0.18, { scale: 1.05 });

  // --- 4. Furnished Walk-In Showcase Classroom ---
  addStatic('teacher_m', [16.1, 0.89, -8.0], 0.0, { scale: 1.05, chatting: true });
  addStatic('boy', [12.2, yP, -5.98], Math.PI, { seated: true });
  addStatic('girl', [15.8, yP, -4.53], Math.PI, { seated: true });

  // --- 5. Front Walkways, Red-Brick Block & Green Playground ---
  addWalker('boy', [[-14.0, yG, 16.5], [16.0, yG, 16.5]], 1.24, { startFrac: 0.34, backpack: true });
  addWalker('girl', [[14.0, yG, 17.6], [-12.0, yG, 17.6]], 1.14, { startFrac: 0.72, backpack: true });
  addStatic('boy', [-33.2, yG, 17.2], 1.35, { chatting: true, backpack: true, scale: 1.01 });
  addStatic('boy', [-32.2, yG, 17.4], -1.78, { chatting: true, backpack: false, scale: 0.99 });
  addWalker('boy', [[-20.0, yG, 20.6], [10.0, yG, 20.6]], 1.28, { startFrac: 0.4, backpack: true, pause: 1.0 });
  addStatic('girl', [-32.4, yG, 22.0], 0.42, { chatting: true, backpack: true });
  addStatic('girl', [-31.3, yG, 22.18], -0.48, { chatting: true, backpack: true });
  addWalker('boy', [[18.0, yG, 21.0], [23.8, yG, 26.8]], 1.18, { startFrac: 0.25, backpack: true });

  // --- 5b. Inside the 6-Story College Building ---
  const yC0 = 0.67;
  const yC1 = floorBaseY(1) + 0.02;
  const yC2 = floorBaseY(2) + 0.02;
  addStatic('teacher_m', [-31.85, yC0, 8.3], Math.PI * 0.5, { scale: 1.03 });
  addWalker('girl', [[-45.0, yC0, 0.2], [-34.0, yC0, 0.2]], 1.1, { startFrac: 0.45, backpack: true });
  addWalker('boy', [[-44.5, yC1, -0.4], [-34.5, yC1, -0.4]], 1.15, { startFrac: 0.6, backpack: true });
  addWalker(
    'boy',
    [
      [-26.5, yC0, -2.8],
      [-26.5, yC0, -3.8],
      [-26.5, (yC0 + yC1) * 0.5, -7.0],
      [-26.5, (yC0 + yC1) * 0.5, -7.8],
      [-24.25, (yC0 + yC1) * 0.5, -7.8],
      [-24.25, (yC0 + yC1) * 0.5, -7.0],
      [-24.25, yC1, -3.8],
      [-24.25, yC1, -3.0],
      [-26.5, yC1, -3.0],
      [-26.5, yC1, -3.8],
      [-26.5, (yC1 + yC2) * 0.5, -7.0],
      [-26.5, (yC1 + yC2) * 0.5, -7.8],
      [-24.25, (yC1 + yC2) * 0.5, -7.8],
      [-24.25, (yC1 + yC2) * 0.5, -7.0],
      [-24.25, yC2, -3.8],
      [-24.25, yC2, -2.8],
    ],
    1.12,
    { backpack: true, startFrac: 0.32, pause: 1.8 },
  );

  // --- 6. Relocated Ground-Level Students (rooftops & active pitch kept clear) ---
  addStatic('boy', [5.5, yG, 22.0], 0.28, { chatting: true, backpack: true });
  addStatic('girl', [6.6, yG, 22.2], -0.45, { chatting: true, backpack: false });
  addWalker('boy', [[-28.2, yC0, 3.0], [-25.8, yC0, 9.2]], 1.05, { startFrac: 0.5, backpack: true });

  // --- 7. Main Gate Guard & Commuter Students Entering Through Auto-Opening Gates ---
  // Static guard stationed neatly beside the sentry box (outside the moving-agent gate trigger)
  addStatic('guard', [24.05, yG, 106.2], 0.72, { scale: 1.05 });

  // 3 students commuting between Bus 01 outside the Main Gate and the School Building archway
  const gateSchoolSpecs: { role: 'boy' | 'girl'; busX: number; gateX: number; doorX: number; speed: number; frac: number }[] = [
    { role: 'boy', busX: 17.85, gateX: 26.2, doorX: 3.3, speed: 1.38, frac: 0.05 },
    { role: 'girl', busX: 18.4, gateX: 26.4, doorX: 3.7, speed: 1.3, frac: 0.38 },
    { role: 'boy', busX: 19.0, gateX: 26.3, doorX: 4.0, speed: 1.44, frac: 0.79 },
  ];
  for (const s of gateSchoolSpecs) {
    addWalker(
      s.role,
      [
        [s.busX, yG, 110.48],
        [s.gateX, yG, 110.48],
        [s.gateX, yG, MAIN_GATE.z],
        [s.gateX, yG, 75.5],
        [27.9, yG, 72.0],
        [27.9, yG, 18.35],
        [s.doorX, yG, 18.35],
        [s.doorX, yG, 13.3],
        [s.doorX, yP, 11.3],
        [s.doorX, yP, 4.2],
      ],
      s.speed,
      { backpack: true, startFrac: s.frac, pause: 1.8 },
    );
  }

  // 3 students commuting between Bus 01 outside the Main Gate and the College Building auto-sliding entrance
  const gateCollegeSpecs: { role: 'boy' | 'girl'; busX: number; gateX: number; doorX: number; speed: number; frac: number }[] = [
    { role: 'girl', busX: 18.1, gateX: 26.35, doorX: -27.0, speed: 1.34, frac: 0.08 },
    { role: 'boy', busX: 18.7, gateX: 26.5, doorX: -27.4, speed: 1.42, frac: 0.52 },
    { role: 'girl', busX: 19.3, gateX: 26.18, doorX: -27.7, speed: 1.32, frac: 0.91 },
  ];
  for (const s of gateCollegeSpecs) {
    addWalker(
      s.role,
      [
        [s.busX, yG, 110.52],
        [s.gateX, yG, 110.52],
        [s.gateX, yG, MAIN_GATE.z],
        [s.gateX, yG, 75.5],
        [28.9, yG, 72.0],
        [28.9, yG, 19.15],
        [s.doorX, yG, 19.15],
        [s.doorX, yG, 15.1],
        [s.doorX, yC0, 14.0],
        [s.doorX, yC0, 9.6],
      ],
      s.speed,
      { backpack: true, startFrac: s.frac, pause: 2.0 },
    );
  }

  // 4 students walking directly between School archway and College auto-sliding glass gate
  const schoolCollegeSpecs: { role: 'boy' | 'girl'; schoolX: number; collegeX: number; laneZ: number; speed: number; frac: number }[] = [
    { role: 'boy', schoolX: 4.35, collegeX: -27.65, laneZ: 18.65, speed: 1.36, frac: 0.08 },
    { role: 'girl', schoolX: 4.65, collegeX: -27.3, laneZ: 18.95, speed: 1.28, frac: 0.34 },
    { role: 'boy', schoolX: 4.15, collegeX: -26.95, laneZ: 18.55, speed: 1.45, frac: 0.66 },
    { role: 'girl', schoolX: 4.5, collegeX: -27.5, laneZ: 18.85, speed: 1.33, frac: 0.9 },
  ];
  for (const s of schoolCollegeSpecs) {
    addWalker(
      s.role,
      [
        [s.schoolX, yP, 5.2],
        [s.schoolX, yP, 11.3],
        [s.schoolX, yG, 13.3],
        [s.schoolX, yG, s.laneZ],
        [s.collegeX, yG, s.laneZ],
        [s.collegeX, yG, 15.1],
        [s.collegeX, yC0, 14.0],
        [s.collegeX, yC0, 9.5],
      ],
      s.speed,
      { backpack: true, startFrac: s.frac, pause: 1.6 },
    );
  }

  const placeWalkerAtDist = (a: NpcAgent, dt: number, snapYaw = false): { speed: number; slope: number } => {
    const wps = a.waypoints!;
    const segs = a.segLens!;
    let rem = a.dist;
    let idx = 0;
    while (idx < segs.length - 1 && rem > segs[idx]) {
      rem -= segs[idx];
      idx++;
    }
    const segLen = Math.max(segs[idx], 0.0001);
    const t = THREE.MathUtils.clamp(rem / segLen, 0, 1);
    const p0 = wps[idx];
    const p1 = wps[idx + 1];
    a.rig.root.position.set(
      p0[0] + (p1[0] - p0[0]) * t,
      p0[1] + (p1[1] - p0[1]) * t,
      p0[2] + (p1[2] - p0[2]) * t,
    );
    const dx = (p1[0] - p0[0]) * a.dir;
    const dy = (p1[1] - p0[1]) * a.dir;
    const dz = (p1[2] - p0[2]) * a.dir;
    const hDist = Math.hypot(dx, dz);
    if (hDist > 0.01) {
      const targetYaw = Math.atan2(dx, dz);
      if (snapYaw) {
        a.currentYaw = targetYaw;
      } else {
        a.currentYaw += shortestAngleDiff(a.currentYaw, targetYaw) * Math.min(1, dt * 8.5);
      }
      a.rig.root.rotation.y = a.currentYaw;
    }
    return { speed: a.speed, slope: dy / segLen };
  };

  let nearMainGate = false;
  let nearCollegeDoor = false;
  const refreshGateProximity = () => {
    let main = false;
    let college = false;
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if (!a.waypoints) continue;
      const p = a.rig.root.position;
      if (p.y >= 2.0) continue;
      if (!main && Math.abs(p.x - MAIN_GATE.cx) < 5.0 && Math.abs(p.z - MAIN_GATE.z) < 5.6) {
        main = true;
      }
      if (!college && Math.abs(p.x - -27.33) < 3.6 && Math.abs(p.z - 13.76) < 4.2) {
        college = true;
      }
      if (main && college) break;
    }
    nearMainGate = main;
    nearCollegeDoor = college;
  };

  for (const a of agents) {
    if (a.waypoints) {
      const out = placeWalkerAtDist(a, 0, true);
      poseRig(a.rig, 1.2, 0.016, out.speed, out.slope);
    } else {
      poseRig(a.rig, 1.2, 0, 0, 0);
    }
  }
  refreshGateProximity();

  const update = (elapsed: number, dt: number, animateNpcs: boolean) => {
    if (!animateNpcs) return;
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if (!a.waypoints || !a.totalLen) {
        poseRig(a.rig, elapsed, dt, 0, 0);
        continue;
      }
      if (a.pauseTimer > 0) {
        a.pauseTimer = Math.max(0, a.pauseTimer - dt);
        poseRig(a.rig, elapsed, dt, 0, 0);
        continue;
      }
      a.dist += a.dir * a.speed * dt;
      if (a.dist >= a.totalLen) {
        a.dist = a.totalLen;
        a.dir = -1;
        a.pauseTimer = a.pauseDuration;
      } else if (a.dist <= 0) {
        a.dist = 0;
        a.dir = 1;
        a.pauseTimer = a.pauseDuration;
      }
      if (a.pauseTimer > 0) {
        poseRig(a.rig, elapsed, dt, 0, 0);
      } else {
        const out = placeWalkerAtDist(a, dt, false);
        poseRig(a.rig, elapsed, dt, out.speed, out.slope);
      }
    }
    refreshGateProximity();
  };

  const animatePlayer = (elapsed: number, dt: number, speed: number) => {
    poseRig(player, elapsed, dt, speed, 0);
  };

  return {
    root,
    player,
    update,
    animatePlayer,
    getGateProximity: () => ({ nearMainGate, nearCollegeDoor }),
    dispose: () => {
      if (ownsAssets) h.dispose();
    },
  };
}
