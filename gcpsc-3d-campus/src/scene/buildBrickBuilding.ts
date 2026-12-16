import * as THREE from 'three';
import {
  BRICK,
  CLASSIC_FLOORS,
  EXPANDED_BRICK_FLOORS,
  FLOOR_H,
  MAIN,
  PARAPET_H,
  PLINTH_H,
  ROOF_RAIL_H,
  floorBaseY,
} from './constants';
import type { MaterialLibrary } from './materials';
import { addBox, addZoneProxy, BoxBatcher, type BoxCollider, type WalkSurface } from './helpers';
import { ROOF_BRIDGE_STAIR } from './buildStaircases';
import {
  buildCollegeInterior,
  COLLEGE_LIFT,
  COLLEGE_LOBBY,
  COLLEGE_STAIR,
  type AutoDoorRefs,
  type CollegeInteriorController,
} from './buildCollegeInterior';

export interface BrickBuildingResult {
  root: THREE.Group;
  classicGroup: THREE.Group;
  expandedGroup: THREE.Group;
  interior: CollegeInteriorController;
  dispose: () => void;
}

type BayKind = 'window' | 'narrow_slot' | 'solid' | 'door' | 'lobby_left' | 'lobby_right';

// Exact bay-by-bay facade pattern observed directly from Photo 1 (floors 0-2) and Photo 2 (floors 0-5)
const CLASSIC_FRONT_PATTERN: BayKind[][] = [
  ['narrow_slot', 'door', 'window', 'window', 'lobby_left', 'lobby_right'], // Ground
  ['narrow_slot', 'window', 'window', 'window', 'window', 'window'], // 1st
  ['window', 'window', 'window', 'solid', 'window', 'window'], // 2nd (wider brick pier at bay 3)
];

const EXPANDED_UPPER_PATTERN: BayKind[][] = [
  ['window', 'window', 'solid', 'window', 'window', 'window'], // 2nd (matches Photo 2 staggered rhythm)
  ['window', 'window', 'window', 'window', 'window', 'window'], // 3rd
  ['window', 'window', 'solid', 'window', 'window', 'window'], // 4th
  ['window', 'window', 'window', 'window', 'window', 'window'], // 5th (top)
];

function buildBrickStoryFront(
  parent: THREE.Object3D,
  batch: BoxBatcher,
  mats: MaterialLibrary,
  floorIdx: number,
  pattern: BayKind[],
  onAutoDoor?: (refs: AutoDoorRefs) => void,
  sensorLedMat?: THREE.MeshStandardMaterial,
): void {
  const { xMin, xMax, width, frontZ, recessDepth, pierW } = BRICK;
  const by = floorBaseY(floorIdx);
  const cx = (xMin + xMax) * 0.5;
  const bandH = 0.36;
  const clearH = FLOOR_H - bandH;
  const bayCount = BRICK.bays;
  const bayW = (width - pierW * (bayCount + 1)) / bayCount; // ~3.15m clear opening

  // Continuous razor-sharp pale-white concrete slab fascia band across full front (Photo 1 & 2!)
  addBox(parent, cx, by + clearH, frontZ + 0.04, width + 0.14, bandH, 0.58, mats.brickBandWhite, {
    anchorBottom: true,
  });
  // Slight bottom fascia band right above ground plinth on floor 0
  if (floorIdx === 0) {
    addBox(parent, cx, by - 0.12, frontZ + 0.02, width + 0.1, 0.2, 0.5, mats.brickBandWhite, {
      anchorBottom: true,
    });
  }

  // 7 protruding vertical terracotta red-brick piers creating deep diagonal shadows
  for (let i = 0; i <= bayCount; i++) {
    // Skip middle pier between bay 4 and bay 5 on ground floor for the wide 2-bay glazed entrance!
    if (floorIdx === 0 && i === 5) continue;
    const isCorner = i === 0 || i === bayCount;
    const pw = isCorner ? pierW * 1.28 : pierW;
    const px =
      i === 0
        ? xMin + pw * 0.5
        : i === bayCount
          ? xMax - pw * 0.5
          : xMin + i * (bayW + pierW) + pierW * 0.5;
    addBox(parent, px, by, frontZ - recessDepth * 0.5, pw, clearH, recessDepth, mats.brick, {
      anchorBottom: true,
      worldUV: 2.3,
    });
  }

  // Fill each bay according to exact pattern
  for (let b = 0; b < bayCount; b++) {
    const kind = pattern[b];
    const bx = xMin + pierW + b * (bayW + pierW) + bayW * 0.5;

    if (kind === 'lobby_left') {
      // Combined wide 2-bay grand recessed glass entrance (Photo 1 & 2!) framed in crisp white concrete
      const lobbyXMin = xMin + pierW + 4 * (bayW + pierW);
      const lobbyXMax = xMax - pierW * 1.28;
      const lobbyW = lobbyXMax - lobbyXMin;
      const lobbyCX = (lobbyXMin + lobbyXMax) * 0.5;
      const frameT = 0.34;
      // Crisp white concrete portal surround (left, right, top)
      addBox(parent, lobbyXMin + frameT * 0.5, by, frontZ - recessDepth * 0.5, frameT, clearH, recessDepth + 0.08, mats.brickBandWhite, { anchorBottom: true });
      addBox(parent, lobbyXMax - frameT * 0.5, by, frontZ - recessDepth * 0.5, frameT, clearH, recessDepth + 0.08, mats.brickBandWhite, { anchorBottom: true });
      addBox(parent, lobbyCX, by + clearH - frameT, frontZ - recessDepth * 0.5, lobbyW, frameT, recessDepth + 0.08, mats.brickBandWhite, { anchorBottom: true });

      // Framed bilingual "COLLEGE BUILDING / কলেজ বিল্ডিং" architectural signboard over the main lobby
      const signW = 5.12;
      const signH = 0.8; // exact 6.4:1 aspect matching 1024x160 texture
      const signY = by + clearH + 0.12; // 3.76m: spans 3.36..4.16 (above 3.30 lobby glass, below 4.22 floor-1 window sill)
      const signZ = frontZ + 0.37; // flush against the frontZ + 0.33 white fascia band
      addBox(parent, lobbyCX, signY, signZ, signW + 0.14, signH + 0.08, 0.08, mats.darkAluminum);
      batch.add(mats.steelSilver, lobbyCX, signY + signH * 0.5 + 0.045, signZ + 0.01, signW + 0.16, 0.025, 0.1);
      // Short steel support brackets tying the lower edge back to the recessed lobby portal lintel (no floating gap)
      [-signW * 0.36, signW * 0.36].forEach((ox) => {
        batch.add(mats.darkAluminum, lobbyCX + ox, by + clearH - 0.16, frontZ + 0.19, 0.08, 0.24, 0.3);
      });
      const signFace = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), mats.collegeSign);
      signFace.position.set(lobbyCX, signY, signZ + 0.045);
      parent.add(signFace);

      const glassW = lobbyW - frameT * 2;
      const glassH = clearH - frameT;
      const glassZ = frontZ - recessDepth + 0.08;
      const bayLeafW = glassW / 4; // 4 storefront bays: fixed sidelight | auto-left | auto-right | fixed sidelight
      const doorH = 2.18;
      const transomH = glassH - doorH;

      // Fixed left & right clear sidelights so the warm lit College lobby is visible from outside
      const leftSideX = lobbyXMin + frameT + bayLeafW * 0.5;
      const rightSideX = lobbyXMax - frameT - bayLeafW * 0.5;
      addBox(parent, leftSideX, by + doorH * 0.5, glassZ - 0.03, bayLeafW, doorH, 0.04, mats.clearGlass, {
        castShadow: false,
      });
      addBox(parent, rightSideX, by + doorH * 0.5, glassZ - 0.03, bayLeafW, doorH, 0.04, mats.clearGlass, {
        castShadow: false,
      });
      // Fixed upper transom glass spanning all 4 bays
      addBox(parent, lobbyCX, by + doorH + transomH * 0.5, glassZ, glassW, transomH, 0.045, mats.clearGlass, {
        castShadow: false,
      });
      // Outer storefront mullions & horizontal transom track rail
      batch.add(mats.whiteAluminum, lobbyXMin + frameT, by + glassH * 0.5, glassZ + 0.03, 0.07, glassH, 0.1);
      batch.add(mats.whiteAluminum, lobbyXMax - frameT, by + glassH * 0.5, glassZ + 0.03, 0.07, glassH, 0.1);
      batch.add(mats.whiteAluminum, lobbyXMin + frameT + bayLeafW, by + glassH * 0.5, glassZ - 0.02, 0.06, glassH, 0.08);
      batch.add(mats.whiteAluminum, lobbyXMax - frameT - bayLeafW, by + glassH * 0.5, glassZ - 0.02, 0.06, glassH, 0.08);
      batch.add(mats.whiteAluminum, lobbyCX, by + doorH + 0.04, glassZ + 0.03, glassW, 0.1, 0.12);
      // Overhead automatic sliding-door operator housing & motion sensor eye bar
      batch.add(mats.darkAluminum, lobbyCX, by + doorH + 0.11, glassZ + 0.09, bayLeafW * 2.15, 0.14, 0.12);
      batch.add(mats.darkAluminum, lobbyCX, by + doorH + 0.19, glassZ + 0.14, 0.42, 0.07, 0.08);
      const ledMat = sensorLedMat ?? mats.classroomLamp;
      const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.02), ledMat);
      ledStrip.position.set(lobbyCX, by + doorH + 0.19, glassZ + 0.185);
      parent.add(ledStrip);

      // Composite auto-sliding twin glass door leaves (aluminum frame + clear glass + safety stripe + chrome handle)
      const makeDoorLeaf = (handleSide: -1 | 1): THREE.Group => {
        const g = new THREE.Group();
        const lw = bayLeafW;
        const pane = new THREE.Mesh(new THREE.BoxGeometry(lw - 0.1, doorH - 0.12, 0.03), mats.clearGlass);
        pane.position.set(0, doorH * 0.5, 0);
        g.add(pane);
        // Slim silver aluminum perimeter rails (top, bottom, left, right)
        addBox(g, 0, doorH - 0.035, 0, lw, 0.07, 0.065, mats.whiteAluminum, { castShadow: false });
        addBox(g, 0, 0.055, 0, lw, 0.11, 0.065, mats.whiteAluminum, { castShadow: false });
        addBox(g, -lw * 0.5 + 0.03, doorH * 0.5, 0, 0.06, doorH, 0.065, mats.whiteAluminum, { castShadow: false });
        addBox(g, lw * 0.5 - 0.03, doorH * 0.5, 0, 0.06, doorH, 0.065, mats.whiteAluminum, { castShadow: false });
        // Frosted visibility safety stripe at waist height
        addBox(g, 0, 1.05, 0, lw - 0.1, 0.07, 0.038, mats.whitePlaster, { castShadow: false });
        // Brushed chrome vertical push/pull bar handles on both front & rear faces
        const hx = handleSide * (lw * 0.5 - 0.14);
        addBox(g, hx, 1.08, 0.055, 0.032, 0.58, 0.035, mats.steelSilver, { castShadow: false });
        addBox(g, hx, 1.08, -0.055, 0.032, 0.58, 0.035, mats.steelSilver, { castShadow: false });
        return g;
      };
      const leftLeaf = makeDoorLeaf(1);
      const rightLeaf = makeDoorLeaf(-1);
      const leftClosedX = lobbyCX - bayLeafW * 0.5;
      const rightClosedX = lobbyCX + bayLeafW * 0.5;
      leftLeaf.position.set(leftClosedX, by, glassZ + 0.04);
      rightLeaf.position.set(rightClosedX, by, glassZ + 0.04);
      parent.add(leftLeaf, rightLeaf);
      onAutoDoor?.({
        leftLeaf,
        rightLeaf,
        leftClosedX,
        rightClosedX,
        slideDist: bayLeafW - 0.14,
        sensorLedMat: sensorLedMat!,
        triggerX: lobbyCX,
        triggerZ: glassZ,
      });

      // 2 crisp concrete entrance steps with dark granite anti-slip nosing & sleek steel handrails
      addBox(parent, lobbyCX, 0, frontZ + 0.3, lobbyW + 0.4, PLINTH_H * 0.9, 0.55, mats.stepConcrete, { anchorBottom: true });
      addBox(parent, lobbyCX, 0, frontZ + 0.78, lobbyW + 0.7, PLINTH_H * 0.45, 0.48, mats.stepConcrete, { anchorBottom: true });
      batch.add(mats.stairNosing, lobbyCX, PLINTH_H * 0.9 + 0.008, frontZ + 0.55, lobbyW + 0.38, 0.018, 0.06);
      batch.add(mats.stairNosing, lobbyCX, PLINTH_H * 0.45 + 0.008, frontZ + 1.0, lobbyW + 0.68, 0.018, 0.06);
      // Twin brushed stainless-steel side handrails flanking the lobby entrance steps
      [-lobbyW * 0.48, lobbyW * 0.48].forEach((ox) => {
        const hx = lobbyCX + ox;
        batch.add(mats.steelSilver, hx, PLINTH_H * 0.9 + 0.44, frontZ + 0.14, 0.04, 0.88, 0.04);
        batch.add(mats.steelSilver, hx, PLINTH_H * 0.45 + 0.44, frontZ + 0.96, 0.04, 0.88, 0.04);
        batch.add(mats.steelSilver, hx, PLINTH_H * 0.68 + 0.88, frontZ + 0.55, 0.042, 0.042, 0.92, 0.34, 0, 0);
        batch.add(mats.steelSilver, hx, PLINTH_H * 0.68 + 0.54, frontZ + 0.55, 0.025, 0.025, 0.86, 0.34, 0, 0);
      });
      continue;
    }
    if (kind === 'lobby_right') continue;

    if (kind === 'solid') {
      // Flush solid red-brick accent panel (creates authentic staggered pier rhythm)
      addBox(parent, bx, by, frontZ - recessDepth * 0.5, bayW + 0.04, clearH, recessDepth, mats.brick, {
        anchorBottom: true,
        worldUV: 2.3,
      });
      continue;
    }

    if (kind === 'narrow_slot') {
      // Mostly solid red-brick bay with a crisp narrow recessed vertical window slit on left (Photo 1!)
      const slotW = 0.72;
      const slotX = bx - bayW * 0.12;
      const leftFillW = slotX - slotW * 0.5 - (bx - bayW * 0.5);
      const rightFillW = bx + bayW * 0.5 - (slotX + slotW * 0.5);
      if (leftFillW > 0.08) {
        addBox(parent, bx - bayW * 0.5 + leftFillW * 0.5, by, frontZ - recessDepth * 0.5, leftFillW, clearH, recessDepth, mats.brick, { anchorBottom: true, worldUV: 2.3 });
      }
      if (rightFillW > 0.08) {
        addBox(parent, bx + bayW * 0.5 - rightFillW * 0.5, by, frontZ - recessDepth * 0.5, rightFillW, clearH, recessDepth, mats.brick, { anchorBottom: true, worldUV: 2.3 });
      }
      const gz = frontZ - recessDepth + 0.06;
      addBox(parent, slotX, by + clearH * 0.52, gz, slotW, clearH * 0.78, 0.06, mats.windowGlass, { castShadow: false });
      batch.addWindowGrid(mats.whiteAluminum, slotX, by + clearH * 0.52, gz + 0.04, slotW, clearH * 0.78, 1, 3, 'z', 0.04, 0.05);
      // Brick spandrel under slot
      addBox(parent, slotX, by, frontZ - recessDepth * 0.5, slotW, clearH * 0.13, recessDepth, mats.brick, { anchorBottom: true, worldUV: 2.3 });
      continue;
    }

    if (kind === 'door') {
      // Ground-floor dark recessed doorway in Bay 1 (Photo 1 & 2!)
      const doorW = 1.65;
      const sideW = (bayW - doorW) * 0.5;
      addBox(parent, bx - bayW * 0.5 + sideW * 0.5, by, frontZ - recessDepth * 0.5, sideW, clearH, recessDepth, mats.brick, { anchorBottom: true, worldUV: 2.3 });
      addBox(parent, bx + bayW * 0.5 - sideW * 0.5, by, frontZ - recessDepth * 0.5, sideW, clearH, recessDepth, mats.brick, { anchorBottom: true, worldUV: 2.3 });
      addBox(parent, bx, by + 2.35, frontZ - recessDepth * 0.5, doorW, clearH - 2.35, recessDepth, mats.brick, { anchorBottom: true, worldUV: 2.3 });
      const dz = frontZ - recessDepth + 0.06;
      addBox(parent, bx, by, dz, doorW, 2.35, 0.09, mats.woodDoor, { anchorBottom: true });
      batch.add(mats.darkAluminum, bx, by + 1.18, dz + 0.05, 0.06, 2.35, 0.06);
      // Small entrance steps with dark granite nosing & silver door handle
      batch.add(mats.steelSilver, bx + 0.12, by + 1.05, dz + 0.08, 0.03, 0.24, 0.04);
      addBox(parent, bx, 0, frontZ + 0.25, doorW + 0.7, PLINTH_H * 0.85, 0.48, mats.stepConcrete, { anchorBottom: true });
      addBox(parent, bx, 0, frontZ + 0.65, doorW + 0.9, PLINTH_H * 0.42, 0.42, mats.stepConcrete, { anchorBottom: true });
      batch.add(mats.stairNosing, bx, PLINTH_H * 0.85 + 0.008, frontZ + 0.47, doorW + 0.68, 0.018, 0.055);
      batch.add(mats.stairNosing, bx, PLINTH_H * 0.42 + 0.008, frontZ + 0.84, doorW + 0.88, 0.018, 0.055);
      continue;
    }

    // Standard deep recessed brick window bay (full floor-to-band vertical slot feel with thin brick sill!)
    const sillH = 0.22;
    const headH = 0.18;
    const winW = bayW - 0.12;
    const winH = clearH - sillH - headH;
    const winY = by + sillH + winH * 0.5;
    const gz = frontZ - recessDepth + 0.05;

    // Low brick sill & subtle white sill lip
    addBox(parent, bx, by, frontZ - recessDepth * 0.5, bayW + 0.02, sillH, recessDepth, mats.brick, {
      anchorBottom: true,
      worldUV: 2.3,
    });
    batch.add(mats.brickBandWhite, bx, by + sillH + 0.02, frontZ - recessDepth * 0.25, bayW, 0.06, recessDepth * 0.65);

    // Subtle dark shaded recess soffit under slab
    addBox(parent, bx, by + clearH - headH, frontZ - recessDepth * 0.5, bayW + 0.02, headH, recessDepth, mats.darkRecess, {
      anchorBottom: true,
    });

    // Recessed tinted glass + crisp 3x3 light-grey aluminum mullions & vertical louvers
    addBox(parent, bx, winY, gz, winW, winH, 0.06, mats.windowGlass, {
      castShadow: false,
      receiveShadow: false,
    });
    batch.addWindowGrid(mats.whiteAluminum, bx, winY, gz + 0.04, winW, winH, 3, 3, 'z', 0.048, 0.065);
  }
}

function buildBrickSideAndRear(
  parent: THREE.Object3D,
  batch: BoxBatcher,
  mats: MaterialLibrary,
  floorIdx: number,
  sideMat: THREE.Material,
  hollow = false,
): void {
  const { xMin, xMax, width, frontZ, rearZ, depth, recessDepth } = BRICK;
  const by = floorBaseY(floorIdx);
  const cx = (xMin + xMax) * 0.5;
  const cz = (frontZ + rearZ) * 0.5;
  const bandH = 0.36;
  const coreZ = frontZ - recessDepth;
  const coreDepth = coreZ - rearZ;
  const coreCZ = (coreZ + rearZ) * 0.5;

  if (hollow) {
    // Hollow 0.28m structural perimeter walls so visitors can walk freely inside every floor!
    const wt = 0.28;
    // East (+X) cool-grey exterior, warm cream interior
    addBox(
      parent,
      xMax - wt * 0.5 - 0.02,
      by,
      coreCZ,
      wt,
      FLOOR_H,
      coreDepth,
      [sideMat, mats.classroomWall, mats.roofSurface, mats.plinthConcrete, sideMat, sideMat],
      { anchorBottom: true, worldUV: 2.3 },
    );
    // West (-X) terracotta brick exterior, warm cream interior
    addBox(
      parent,
      xMin + wt * 0.5 + 0.02,
      by,
      coreCZ,
      wt,
      FLOOR_H,
      coreDepth,
      [mats.classroomWall, mats.brick, mats.roofSurface, mats.plinthConcrete, mats.brick, mats.brick],
      { anchorBottom: true, worldUV: 2.3 },
    );
    // Rear (-Z) terracotta brick exterior, warm cream interior
    addBox(
      parent,
      cx,
      by,
      rearZ + wt * 0.5 + 0.02,
      width - wt * 2,
      FLOOR_H,
      wt,
      [mats.brick, mats.brick, mats.roofSurface, mats.plinthConcrete, mats.classroomWall, mats.brick],
      { anchorBottom: true, worldUV: 2.3 },
    );
    // Front (+Z) core backing wall behind recessed facade bays (split around the wide ground-floor lobby glass!)
    const frontMats = [
      mats.darkRecess,
      mats.darkRecess,
      mats.roofSurface,
      mats.plinthConcrete,
      mats.darkRecess,
      mats.classroomWall,
    ];
    if (floorIdx === 0) {
      const openMinX = COLLEGE_LOBBY.xMin + COLLEGE_LOBBY.frameT;
      const openMaxX = COLLEGE_LOBBY.xMax - COLLEGE_LOBBY.frameT;
      const leftW = openMinX - (xMin + wt);
      addBox(parent, xMin + wt + leftW * 0.5, by, coreZ - wt * 0.5, leftW, FLOOR_H, wt, frontMats, {
        anchorBottom: true,
        worldUV: 2.3,
      });
      const rightW = xMax - wt - openMaxX;
      if (rightW > 0.06) {
        addBox(parent, openMaxX + rightW * 0.5, by, coreZ - wt * 0.5, rightW, FLOOR_H, wt, frontMats, {
          anchorBottom: true,
          worldUV: 2.3,
        });
      }
      // Upper header strip above the glazed lobby portal
      const clearH = FLOOR_H - bandH - COLLEGE_LOBBY.frameT;
      addBox(parent, COLLEGE_LOBBY.cx, by + clearH, coreZ - wt * 0.5, openMaxX - openMinX, FLOOR_H - clearH, wt, frontMats, {
        anchorBottom: true,
      });
    } else {
      addBox(parent, cx, by, coreZ - wt * 0.5, width - wt * 2, FLOOR_H, wt, frontMats, {
        anchorBottom: true,
        worldUV: 2.3,
      });
    }
  } else {
    // Solid structural box (used only for hidden classic 3-story group)
    const boxMats = [
      sideMat,
      mats.brick,
      mats.roofSurface,
      mats.plinthConcrete,
      mats.darkRecess,
      mats.brick,
    ];
    const coreMesh = addBox(parent, cx, by, coreCZ, width - 0.04, FLOOR_H, coreDepth, boxMats, {
      anchorBottom: true,
      worldUV: 2.3,
    });
    coreMesh.castShadow = true;
    coreMesh.receiveShadow = true;
  }

  // White concrete slab bands wrapping around West (-X) and Rear (-Z) walls
  batch.add(mats.brickBandWhite, xMin - 0.06, by + FLOOR_H - bandH * 0.5, cz, 0.16, bandH, depth + 0.1);
  batch.add(mats.brickBandWhite, cx, by + FLOOR_H - bandH * 0.5, rearZ - 0.06, width + 0.12, bandH, 0.16);
  // Subtle slim drip band on East (+X) cool-grey side wall
  batch.add(mats.brickBandWhite, xMax + 0.04, by + FLOOR_H - 0.12, cz, 0.1, 0.18, depth + 0.08);

  // Iconic upper recessed window on the cool blue-grey +X side wall (visible in Photo 1!)
  if (floorIdx >= 2) {
    const wz = frontZ - 2.4;
    addBox(parent, xMax + 0.03, by + 1.85, wz, 0.08, 1.85, 1.35, mats.windowGlass, { castShadow: false });
    batch.addWindowGrid(mats.darkAluminum, xMax + 0.08, by + 1.85, wz, 1.35, 1.85, 2, 2, 'x', 0.05, 0.08);
  }
  // Rear-half +X side windows (behind the white-building connector)
  for (let wz = -2.0; wz >= rearZ + 3.0; wz -= 4.8) {
    addBox(parent, xMax + 0.055, by + 1.75, wz, 0.06, 1.5, 2.1, mats.windowGlass, { castShadow: false });
    batch.addWindowGrid(mats.whiteAluminum, xMax + 0.095, by + 1.75, wz, 2.1, 1.5, 3, 2, 'x', 0.04, 0.05);
    batch.add(mats.brickBandWhite, xMax + 0.2, by + 2.55, wz, 0.34, 0.09, 2.28);
    batch.add(mats.brickBandWhite, xMax + 0.13, by + 0.96, wz, 0.18, 0.06, 2.22);
  }

  // West (-X) brick facade regular classroom windows with projecting sunshade chajjas & sills
  for (let wz = frontZ - 3.6; wz >= rearZ + 3.2; wz -= 4.8) {
    addBox(parent, xMin - 0.03, by + 1.7, wz, 0.06, 1.58, 2.45, mats.windowGlass, { castShadow: false });
    batch.addWindowGrid(mats.whiteAluminum, xMin - 0.07, by + 1.7, wz, 2.45, 1.58, 3, 2, 'x', 0.04, 0.06);
    batch.add(mats.brickBandWhite, xMin - 0.22, by + 2.54, wz, 0.38, 0.09, 2.66);
    batch.add(mats.brickBandWhite, xMin - 0.12, by + 0.87, wz, 0.18, 0.06, 2.58);
  }

  // Rear (-Z) brick facade classroom windows with projecting sunshade chajjas & sills
  for (let wx = xMin + 3.2; wx <= xMax - 3.2; wx += 4.6) {
    addBox(parent, wx, by + 1.7, rearZ - 0.03, 2.6, 1.58, 0.06, mats.windowGlass, { castShadow: false });
    batch.addWindowGrid(mats.whiteAluminum, wx, by + 1.7, rearZ - 0.07, 2.6, 1.58, 4, 2, 'z', 0.04, 0.06);
    batch.add(mats.brickBandWhite, wx, by + 2.54, rearZ - 0.22, 2.8, 0.09, 0.38);
    batch.add(mats.brickBandWhite, wx, by + 0.87, rearZ - 0.12, 2.72, 0.06, 0.18);
  }
}

export function buildBrickBuilding(
  mats: MaterialLibrary,
  colliders: BoxCollider[],
  proxies: THREE.Object3D[],
  walkSurfaces: WalkSurface[],
): BrickBuildingResult {
  const root = new THREE.Group();
  root.name = 'RedBrickBuilding';

  const sharedGroup = new THREE.Group();
  const classicGroup = new THREE.Group();
  const expandedGroup = new THREE.Group();
  root.add(sharedGroup, classicGroup, expandedGroup);

  const sharedBatch = new BoxBatcher();
  const classicBatch = new BoxBatcher();
  const expandedBatch = new BoxBatcher();

  const { xMin, xMax, width, frontZ, rearZ, depth } = BRICK;
  const cx = (xMin + xMax) * 0.5;
  const cz = (frontZ + rearZ) * 0.5;

  // Plinth base
  addBox(sharedGroup, cx, 0, cz, width + 0.5, PLINTH_H, depth + 0.5, mats.plinthConcrete, {
    anchorBottom: true,
    castShadow: false,
  });

  // (Perimeter & interior wall colliders are registered by buildCollegeInterior so visitors can enter freely!)

  // Recessed enclosed sky-link corridor connecting College Building (+X = -22.8) to Main White Wing (-X = -21.2)
  const gapW = -MAIN.outerHalfW - xMax; // 1.6m
  const gapCX = (xMax + -MAIN.outerHalfW) * 0.5;
  const linkZ = 2.0;
  const linkDepth = 10.5;
  addBox(sharedGroup, gapCX, PLINTH_H, linkZ, gapW + 0.3, FLOOR_H * CLASSIC_FLOORS, linkDepth, mats.brickBandWhite, {
    anchorBottom: true,
  });
  colliders.push({ minX: xMax, maxX: -MAIN.outerHalfW, minZ: linkZ - linkDepth * 0.5, maxZ: linkZ + linkDepth * 0.5, minY: 0, maxY: 17.2 });

  // Automatic sliding-door overhead sensor indicator LED material
  const sensorLedMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: new THREE.Color(0x334155),
    emissiveIntensity: 0.15,
    roughness: 0.35,
  });
  let doorRefs: AutoDoorRefs | null = null;

  // Shared Floors 0 & 1 (hollow interior with automatic glass lobby entrance!)
  for (let f = 0; f < 2; f++) {
    buildBrickSideAndRear(sharedGroup, sharedBatch, mats, f, mats.brickBandWhite, true);
    buildBrickStoryFront(
      sharedGroup,
      sharedBatch,
      mats,
      f,
      CLASSIC_FRONT_PATTERN[f],
      (refs) => {
        doorRefs = refs;
      },
      sensorLedMat,
    );
  }

  // Subtle vertical GCPSC welcome banner hanging on pier 2 (exact 3:8 ratio matching 192x512 canvas)
  const pier2X = xMin + 2 * ((width - BRICK.pierW * 7) / 6 + BRICK.pierW) + BRICK.pierW * 0.5;
  const bannerMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 2.8), mats.banner);
  bannerMesh.position.set(pier2X, floorBaseY(1) + 1.55, frontZ + 0.14);
  classicGroup.add(bannerMesh);
  classicBatch.add(mats.steelDark, pier2X, floorBaseY(1) + 2.96, frontZ + 0.12, 1.18, 0.05, 0.16);
  classicBatch.add(mats.steelDark, pier2X, floorBaseY(1) + 0.14, frontZ + 0.12, 1.18, 0.05, 0.16);

  // =========================================================================
  // CLASSIC 3-STORY EDITION (Matches Photo 1 EXACTLY!)
  // =========================================================================
  buildBrickSideAndRear(classicGroup, classicBatch, mats, 2, mats.brickSideGrey);
  buildBrickStoryFront(classicGroup, classicBatch, mats, 2, CLASSIC_FRONT_PATTERN[2]);

  const classicTopY = floorBaseY(CLASSIC_FLOORS); // 10.70
  // Roof deck & crisp white coping parapet
  addBox(classicGroup, cx, classicTopY, cz, width, 0.24, depth, mats.roofSurface, { anchorBottom: true, worldUV: 5 });
  addBox(classicGroup, cx, classicTopY, frontZ - 0.16, width + 0.12, 0.42, 0.34, mats.brickBandWhite, { anchorBottom: true });
  addBox(classicGroup, cx, classicTopY, rearZ + 0.16, width + 0.12, 0.42, 0.34, mats.brickBandWhite, { anchorBottom: true });
  addBox(classicGroup, xMin + 0.16, classicTopY, cz, 0.34, 0.42, depth, mats.brickBandWhite, { anchorBottom: true });
  addBox(classicGroup, xMax - 0.16, classicTopY, cz, 0.34, 0.42, depth, mats.brickSideGrey, { anchorBottom: true });

  // Iconic short concrete vertical-extension column stubs sticking up from the 3-story brick roof (Photo 1!)
  const stubIndices = [1, 2, 4];
  const bayW = (width - BRICK.pierW * 7) / 6;
  for (const idx of stubIndices) {
    const sx =
      idx === 6
        ? xMax - 0.65
        : xMin + idx * (bayW + BRICK.pierW) + BRICK.pierW * 0.5;
    addBox(classicGroup, sx, classicTopY + 0.42, frontZ - 0.22, 0.72, 0.92, 0.58, mats.plinthConcrete, {
      anchorBottom: true,
    });
    // Tiny dark rebar dowel tips
    classicBatch.add(mats.steelDark, sx - 0.16, classicTopY + 1.48, frontZ - 0.22, 0.03, 0.28, 0.03);
    classicBatch.add(mats.steelDark, sx + 0.16, classicTopY + 1.48, frontZ - 0.22, 0.03, 0.28, 0.03);
  }
  // Subtle mumty & water tank toward rear of brick roof
  addBox(classicGroup, cx + 2.5, classicTopY + 0.24, rearZ + 5.5, 4.8, 2.5, 3.8, mats.brick, { anchorBottom: true, worldUV: 2.3 });
  addBox(classicGroup, cx + 2.5, classicTopY + 2.74, rearZ + 5.5, 5.2, 0.2, 4.2, mats.brickBandWhite, { anchorBottom: true });
  const bt1 = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.35, 16), mats.waterTankBlue);
  bt1.position.set(cx + 2.5, classicTopY + 2.94 + 0.675, rearZ + 5.5);
  bt1.castShadow = true;
  classicGroup.add(bt1);

  // =========================================================================
  // EXPANDED 6-STORY EDITION (Matches Photo 2!)
  // =========================================================================
  for (let i = 0; i < EXPANDED_UPPER_PATTERN.length; i++) {
    const f = 2 + i;
    buildBrickSideAndRear(expandedGroup, expandedBatch, mats, f, mats.brickBandWhite, true);
    buildBrickStoryFront(expandedGroup, expandedBatch, mats, f, EXPANDED_UPPER_PATTERN[i]);
  }
  // Extend link corridor up 2 more floors (seamless with L0-L2 brickBandWhite)
  addBox(expandedGroup, gapCX, floorBaseY(3), linkZ, gapW + 0.3, FLOOR_H * 2, linkDepth, mats.brickBandWhite, {
    anchorBottom: true,
  });

  const expTopY = floorBaseY(EXPANDED_BRICK_FLOORS); // 20.75
  const expDeckY = expTopY + 0.26; // 21.01
  // Split 6-story roof deck cleanly around the lift shaft and interior stairwell flight opening!
  const lf = COLLEGE_LIFT;
  const st = COLLEGE_STAIR;
  const addRoofSlab = (rx0: number, rx1: number, rz0: number, rz1: number) => {
    addBox(expandedGroup, (rx0 + rx1) * 0.5, expTopY, (rz0 + rz1) * 0.5, rx1 - rx0, 0.26, rz1 - rz0, mats.roofSurface, {
      anchorBottom: true,
      worldUV: 5,
    });
  };
  addRoofSlab(xMin, lf.xMin, rearZ, frontZ); // West terrace
  addRoofSlab(lf.xMin, xMax, st.zMax, frontZ); // South-east terrace
  addRoofSlab(lf.xMin, xMax, rearZ, st.zMin); // North-east terrace
  addRoofSlab(lf.xMin, st.xMin, st.zMin, lf.zMin); // Behind lift shaft
  addRoofSlab(lf.xMax, st.xMin, lf.zMin, lf.zMax); // Pier cap between lift & stair
  addRoofSlab(st.xMin, xMax, st.zFlightStart, st.zMax); // Stair exit landing
  addRoofSlab(st.xMax, xMax, st.zMin, st.zFlightStart); // Slim east parapet strip beside stair

  addBox(expandedGroup, cx, expTopY, frontZ - 0.16, width + 0.16, PARAPET_H, 0.36, mats.brickBandWhite, { anchorBottom: true });
  addBox(expandedGroup, cx, expTopY, rearZ + 0.16, width + 0.16, PARAPET_H, 0.36, mats.brickBandWhite, { anchorBottom: true });
  addBox(expandedGroup, xMin + 0.16, expTopY, cz, 0.36, PARAPET_H, depth, mats.brickBandWhite, { anchorBottom: true });
  // Split East parapet around the rooftop connector staircase gateway (z = -11.4..-9.4)
  const gateZMin = ROOF_BRIDGE_STAIR.zNorthLandingMin;
  const gateZMax = ROOF_BRIDGE_STAIR.zEnd;
  const eSouthLen = frontZ - gateZMax;
  addBox(expandedGroup, xMax - 0.16, expTopY, gateZMax + eSouthLen * 0.5, 0.36, PARAPET_H, eSouthLen, mats.brickBandWhite, { anchorBottom: true });
  const eNorthLen = gateZMin - rearZ;
  addBox(expandedGroup, xMax - 0.16, expTopY, rearZ + eNorthLen * 0.5, 0.36, PARAPET_H, eNorthLen, mats.brickBandWhite, { anchorBottom: true });
  // Projecting parapet coping caps catching crisp sunlight
  expandedBatch.add(mats.whitePlaster, cx, expTopY + PARAPET_H + 0.04, frontZ - 0.16, width + 0.28, 0.08, 0.46);
  expandedBatch.add(mats.whitePlaster, cx, expTopY + PARAPET_H + 0.04, rearZ + 0.16, width + 0.28, 0.08, 0.46);
  expandedBatch.add(mats.whitePlaster, xMin + 0.16, expTopY + PARAPET_H + 0.04, cz, 0.46, 0.08, depth + 0.1);
  expandedBatch.add(mats.whitePlaster, xMax - 0.16, expTopY + PARAPET_H + 0.04, gateZMax + eSouthLen * 0.5, 0.46, 0.08, eSouthLen + 0.06);
  expandedBatch.add(mats.whitePlaster, xMax - 0.16, expTopY + PARAPET_H + 0.04, rearZ + eNorthLen * 0.5, 0.46, 0.08, eNorthLen + 0.06);
  // Slim horizontal metal rooftop railing matching Photo 2 top line
  expandedBatch.addHorizontalRailing(
    mats.roofRailing,
    xMin + 0.2,
    frontZ - 0.16,
    xMax - 0.2,
    frontZ - 0.16,
    expTopY + PARAPET_H,
    ROOF_RAIL_H * 0.85,
    3,
    1.9,
  );
  // (Walkable rooftop stair/lift headhouse & twin overhead water tanks are built by buildCollegeInterior!)

  // Clean south-tilted rooftop solar panel array on rear-west half (invisible from front ground elevation)
  for (let row = 0; row < 2; row++) {
    const sz = rearZ + 5.0 + row * 3.8;
    for (let col = 0; col < 3; col++) {
      const sx = xMin + 3.4 + col * 2.5;
      expandedBatch.add(mats.steelDark, sx - 0.9, expDeckY + 0.35, sz - 0.5, 0.06, 0.7, 0.06);
      expandedBatch.add(mats.steelDark, sx + 0.9, expDeckY + 0.35, sz - 0.5, 0.06, 0.7, 0.06);
      expandedBatch.add(mats.steelDark, sx - 0.9, expDeckY + 0.18, sz + 0.5, 0.06, 0.36, 0.06);
      expandedBatch.add(mats.steelDark, sx + 0.9, expDeckY + 0.18, sz + 0.5, 0.06, 0.36, 0.06);
      expandedBatch.add(mats.solarPanel, sx, expDeckY + 0.52, sz, 2.15, 0.05, 1.38, 0.28, 0, 0);
    }
  }
  colliders.push({
    minX: xMin + 2.0,
    maxX: xMin + 9.8,
    minZ: rearZ + 3.8,
    maxZ: rearZ + 10.2,
    minY: expTopY,
    maxY: expTopY + 1.6,
  });

  // Vertical rainwater PVC downpipes with steel clamp brackets along rear exterior corners
  const pipeH = expTopY - PLINTH_H;
  [
    [xMin - 0.08, rearZ + 0.25],
    [xMax - 0.25, rearZ - 0.08],
    [xMin + 0.25, rearZ - 0.08],
  ].forEach(([px, pz]) => {
    expandedBatch.add(mats.plinthConcrete, px, PLINTH_H + pipeH * 0.5, pz, 0.1, pipeH, 0.1);
    for (let cy = PLINTH_H + 1.6; cy < expTopY; cy += FLOOR_H) {
      expandedBatch.add(mats.steelDark, px, cy, pz, 0.145, 0.045, 0.145);
    }
  });

  // Register walkable 6-story College Building Roof deck split cleanly around the stairwell & lift shaft
  walkSurfaces.push(
    { minX: xMin + 0.45, maxX: lf.xMin + 0.05, minZ: rearZ + 0.45, maxZ: frontZ - 0.45, yStart: expDeckY },
    { minX: lf.xMin - 0.05, maxX: xMax - 0.4, minZ: st.zMax - 0.05, maxZ: frontZ - 0.45, yStart: expDeckY },
    { minX: lf.xMin - 0.05, maxX: xMax - 0.4, minZ: rearZ + 0.45, maxZ: st.zMin + 0.05, yStart: expDeckY },
    // Seamless gateway bridge tile connecting the 5F->6F rooftop stair arrival deck to the 6F College roof
    {
      minX: xMax - 0.55,
      maxX: xMax + 0.05,
      minZ: gateZMin + 0.06,
      maxZ: gateZMax - 0.06,
      yStart: expDeckY,
    },
  );

  // Build complete walkable 6-story interior (lobbies, corridors, walk-in lecture rooms, dog-leg stairs & animated lift)
  const interior = buildCollegeInterior(
    expandedGroup,
    expandedBatch,
    mats,
    colliders,
    walkSurfaces,
    doorRefs!,
  );

  // Confirmed 6-story edition active by default
  classicGroup.visible = false;
  expandedGroup.visible = true;

  sharedBatch.flush(sharedGroup, false);
  classicBatch.flush(classicGroup, false);
  expandedBatch.flush(expandedGroup, false);

  // Clickable proxy hitbox
  addZoneProxy(root, proxies, 'brick', cx, 10.7, cz, width, 21.6, depth);

  return {
    root,
    classicGroup,
    expandedGroup,
    interior,
    dispose: () => {
      sensorLedMat.dispose();
      interior.dispose();
    },
  };
}
