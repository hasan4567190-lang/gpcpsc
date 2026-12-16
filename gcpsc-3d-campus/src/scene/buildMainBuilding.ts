import * as THREE from 'three';
import {
  BALCONY_RAIL_H,
  CLASSIC_FLOORS,
  EXPANDED_MAIN_FLOORS,
  FLOOR_H,
  MAIN,
  PARAPET_H,
  PLINTH_H,
  ROOF_RAIL_H,
  SLAB_T,
  floorBaseY,
} from './constants';
import type { MaterialLibrary } from './materials';
import { addBox, addZoneProxy, BoxBatcher, type BoxCollider, type WalkSurface } from './helpers';
import {
  buildCampusStaircases,
  FRONT_EAST_STAIR,
  REAR_STAIR,
  ROOF_BRIDGE_STAIR,
} from './buildStaircases';

import {
  addDoorFrame,
  addInteriorWindow,
  addSegmentedWall,
  ClassroomSystem,
  furnishRoom,
  type RoomKind,
} from './buildClassrooms';

export interface MainBuildingResult {
  root: THREE.Group;
  classicGroup: THREE.Group;
  expandedGroup: THREE.Group;
  ceilingFans: THREE.Object3D[];
  classrooms: ClassroomSystem;
  dispose: () => void;
}

function addCourtyardWindowWall(
  parent: THREE.Object3D,
  batch: BoxBatcher,
  mats: MaterialLibrary,
  x: number,
  zStart: number,
  zEnd: number,
  baseY: number,
  facingDir: 1 | -1, // +1 faces +X (left wing), -1 faces -X (right wing)
  skipRoomZ?: [number, number],
  solidFrontLobby = false,
): void {
  const totalLen = Math.abs(zEnd - zStart);
  const bayCount = Math.max(1, Math.round(totalLen / 4.2));
  const bayLen = totalLen / bayCount;
  const minZ = Math.min(zStart, zEnd);
  const wallX = x;
  const faceX = x + facingDir * 0.14;

  for (let i = 0; i < bayCount; i++) {
    if (solidFrontLobby && i === bayCount - 1) continue;
    const cz = minZ + (i + 0.5) * bayLen;
    if (skipRoomZ && cz > skipRoomZ[0] && cz < skipRoomZ[1]) continue;

    // Alternating door + window classroom rhythm (every 2 bays = 1 classroom)
    if (i % 2 === 0) {
      // Classroom door (1.15m x 2.25m)
      const doorZ = cz - bayLen * 0.22;
      addBox(parent, faceX, baseY, doorZ, 0.09, 2.25, 1.12, mats.woodDoor, {
        anchorBottom: true,
        castShadow: false,
      });
      // Door frame
      batch.add(mats.darkAluminum, faceX + facingDir * 0.03, baseY + 1.13, doorZ - 0.59, 0.07, 2.3, 0.07);
      batch.add(mats.darkAluminum, faceX + facingDir * 0.03, baseY + 1.13, doorZ + 0.59, 0.07, 2.3, 0.07);
      batch.add(mats.darkAluminum, faceX + facingDir * 0.03, baseY + 2.28, doorZ, 0.07, 0.07, 1.25);
      // Brushed silver door lever handle, cantonment-green room plaque & frosted overhead transom louver
      batch.add(mats.steelSilver, faceX + facingDir * 0.065, baseY + 1.04, doorZ + 0.4, 0.04, 0.04, 0.16);
      batch.add(mats.accentGreen, faceX + facingDir * 0.06, baseY + 1.78, doorZ, 0.025, 0.12, 0.34);
      batch.add(mats.frostedGlass, faceX + facingDir * 0.02, baseY + 2.52, doorZ, 0.05, 0.34, 1.08);
      batch.add(mats.whiteAluminum, faceX + facingDir * 0.045, baseY + 2.52, doorZ, 0.035, 0.03, 1.12);
      batch.add(mats.whiteAluminum, faceX + facingDir * 0.045, baseY + 2.7, doorZ, 0.045, 0.045, 1.2);

      // Small adjacent window
      const winZ = cz + bayLen * 0.24;
      const winW = 1.6;
      const winH = 1.5;
      const winY = baseY + 1.65;
      addBox(parent, faceX, winY, winZ, 0.06, winH, winW, mats.windowGlass, {
        castShadow: false,
        receiveShadow: false,
      });
      batch.addWindowGrid(
        mats.whiteAluminum,
        faceX + facingDir * 0.04,
        winY,
        winZ,
        winW,
        winH,
        3,
        2,
        'x',
        0.04,
        0.05,
      );
    } else {
      // Wide classroom sliding window (3.0m x 1.55m)
      const winW = Math.min(3.15, bayLen - 0.75);
      const winH = 1.55;
      const winY = baseY + 1.65;
      addBox(parent, faceX, winY, cz, 0.06, winH, winW, mats.windowGlass, {
        castShadow: false,
        receiveShadow: false,
      });
      batch.addWindowGrid(
        mats.whiteAluminum,
        faceX + facingDir * 0.04,
        winY,
        cz,
        winW,
        winH,
        5,
        2,
        'x',
        0.04,
        0.05,
      );
    }
    // Subtle sun-drip sill ledge
    batch.add(
      mats.whitePlaster,
      wallX + facingDir * 0.16,
      baseY + 0.87,
      cz,
      0.16,
      0.06,
      bayLen - 0.18,
    );
  }
}

function addOuterFacadeWindowsZ(
  parent: THREE.Object3D,
  batch: BoxBatcher,
  mats: MaterialLibrary,
  xFace: number,
  zStart: number,
  zEnd: number,
  baseY: number,
  facingDir: 1 | -1,
  skipRange?: [number, number],
): void {
  const minZ = Math.min(zStart, zEnd);
  const totalLen = Math.abs(zEnd - zStart);
  const count = Math.max(1, Math.round(totalLen / 4.4));
  const step = totalLen / count;
  for (let i = 0; i < count; i++) {
    const cz = minZ + (i + 0.5) * step;
    if (skipRange && cz > skipRange[0] && cz < skipRange[1]) continue;
    const winW = 2.65;
    const winH = 1.6;
    const winY = baseY + 1.7;
    addBox(parent, xFace + facingDir * 0.04, winY, cz, 0.06, winH, winW, mats.windowGlass, {
      castShadow: false,
      receiveShadow: false,
    });
    batch.addWindowGrid(
      mats.whiteAluminum,
      xFace + facingDir * 0.08,
      winY,
      cz,
      winW,
      winH,
      4,
      2,
      'x',
      0.042,
      0.06,
    );
    // Crisp concrete sunshade (chajja) over window
    batch.add(
      mats.whitePlaster,
      xFace + facingDir * 0.2,
      winY + winH * 0.5 + 0.07,
      cz,
      0.38,
      0.09,
      winW + 0.26,
    );
    // Sill trim
    batch.add(
      mats.whitePlaster,
      xFace + facingDir * 0.09,
      winY - winH * 0.5 - 0.05,
      cz,
      0.16,
      0.07,
      winW + 0.16,
    );
  }
}

function addOuterFacadeWindowsX(
  parent: THREE.Object3D,
  batch: BoxBatcher,
  mats: MaterialLibrary,
  zFace: number,
  xStart: number,
  xEnd: number,
  baseY: number,
  facingDir: 1 | -1,
): void {
  const minX = Math.min(xStart, xEnd);
  const totalLen = Math.abs(xEnd - xStart);
  const count = Math.max(1, Math.round(totalLen / 4.4));
  const step = totalLen / count;
  for (let i = 0; i < count; i++) {
    const cx = minX + (i + 0.5) * step;
    const winW = 2.65;
    const winH = 1.6;
    const winY = baseY + 1.7;
    addBox(parent, cx, winY, zFace + facingDir * 0.04, winW, winH, 0.06, mats.windowGlass, {
      castShadow: false,
      receiveShadow: false,
    });
    batch.addWindowGrid(
      mats.whiteAluminum,
      cx,
      winY,
      zFace + facingDir * 0.08,
      winW,
      winH,
      4,
      2,
      'z',
      0.042,
      0.06,
    );
    batch.add(
      mats.whitePlaster,
      cx,
      winY + winH * 0.5 + 0.07,
      zFace + facingDir * 0.2,
      winW + 0.26,
      0.09,
      0.38,
    );
  }
}

function addSkybridgeLevel(
  parent: THREE.Object3D,
  batch: BoxBatcher,
  mats: MaterialLibrary,
  baseY: number,
  opts: {
    spandrelBottomY: number;
    fasciaMat: THREE.Material;
    spandrelMat: THREE.Material;
    fasciaTopY: number;
    addRoof: boolean;
    addRoofRail: boolean;
    glassSillOffset?: number;
  },
): void {
  const spanW = MAIN.courtHalfW * 2; // 14.8m
  const fz = MAIN.bridgeFrontZ; // 6.2
  const bz = MAIN.bridgeBackZ; // 1.8
  const cz = (fz + bz) * 0.5;
  const depth = MAIN.bridgeDepth; // 4.4
  const sillY = baseY + (opts.glassSillOffset ?? 0.85);
  const headY = baseY + 2.55;
  const glassH = headY - sillY;
  const glassY = (sillY + headY) * 0.5;

  // Walkable corridor floor slab (inset slightly from front/back spandrel faces to avoid Z-fighting)
  addBox(parent, 0, baseY - SLAB_T, cz, spanW + 0.4, SLAB_T, depth - 0.04, mats.corridorTile, {
    anchorBottom: true,
    worldUV: 1.8,
  });
  // Dark granite terrazzo runner border inlay strips along skybridge aisle
  batch.add(mats.stairNosing, 0, baseY + 0.008, cz - 0.92, spanW, 0.012, 0.1);
  batch.add(mats.stairNosing, 0, baseY + 0.008, cz + 0.92, spanW, 0.012, 0.1);

  // Lower spandrel / beam soffit (extends down to spandrelBottomY for the bold portal beam!)
  const beamH = sillY - opts.spandrelBottomY;
  // Front & back beam walls (leaving interior walkable floor clear)
  addBox(parent, 0, opts.spandrelBottomY, fz - 0.14, spanW + 0.1, beamH, 0.28, opts.spandrelMat, {
    anchorBottom: true,
    worldUV: 4,
  });
  addBox(parent, 0, opts.spandrelBottomY, bz + 0.14, spanW + 0.1, beamH, 0.28, opts.spandrelMat, {
    anchorBottom: true,
    worldUV: 4,
  });
  // Solid flat underside soffit box below the floor slab (inset slightly from front/back faces)
  const soffitThickness = baseY - SLAB_T - opts.spandrelBottomY;
  if (soffitThickness > 0.05) {
    addBox(parent, 0, opts.spandrelBottomY, cz, spanW + 0.1, soffitThickness, depth - 0.04, mats.whiteSoffit, {
      anchorBottom: true,
    });
  }

  // Interior windowsill ledges
  batch.add(mats.whitePlaster, 0, sillY + 0.02, fz - 0.22, spanW, 0.06, 0.26);
  batch.add(mats.whitePlaster, 0, sillY + 0.02, bz + 0.22, spanW, 0.06, 0.26);

  // Continuous 16-pane glass ribbon windows (front & back, recessed slightly for shadow line!)
  const frontGlassZ = fz - 0.22;
  const backGlassZ = bz + 0.22;
  const glassGeoF = new THREE.PlaneGeometry(spanW, glassH);
  const glassF = new THREE.Mesh(glassGeoF, mats.clearGlass);
  glassF.position.set(0, glassY, frontGlassZ);
  glassF.renderOrder = 2;
  parent.add(glassF);

  const glassGeoB = new THREE.PlaneGeometry(spanW, glassH);
  const glassB = new THREE.Mesh(glassGeoB, mats.clearGlass);
  glassB.position.set(0, glassY, backGlassZ);
  glassB.renderOrder = 2;
  parent.add(glassB);

  // 16 crisp vertical white aluminum mullions + 2 exact horizontal transom bars (Photo 3!)
  const panes = 16;
  const drawRibbonMullions = (gz: number) => {
    for (let i = 0; i <= panes; i++) {
      const mx = -spanW * 0.5 + (spanW * i) / panes;
      const thick = i % 4 === 0 ? 0.075 : 0.045;
      batch.add(mats.whiteAluminum, mx, glassY, gz, thick, glassH, 0.075);
    }
    // Bottom, lower-quarter, upper-quarter, and top horizontal transom rails
    batch.add(mats.whiteAluminum, 0, sillY + 0.04, gz, spanW, 0.07, 0.08);
    batch.add(mats.whiteAluminum, 0, sillY + glassH * 0.24, gz, spanW, 0.045, 0.065);
    batch.add(mats.whiteAluminum, 0, sillY + glassH * 0.78, gz, spanW, 0.045, 0.065);
    batch.add(mats.whiteAluminum, 0, headY - 0.04, gz, spanW, 0.07, 0.08);
  };
  drawRibbonMullions(frontGlassZ + 0.02);
  drawRibbonMullions(backGlassZ - 0.02);

  // Upper fascia band (golden-ochre in Classic Photo 1/3, terracotta-brick in Expanded Photo 2!)
  const fasciaH = opts.fasciaTopY - headY;
  addBox(parent, 0, headY, fz - 0.14, spanW + 0.08, fasciaH, 0.28, opts.fasciaMat, {
    anchorBottom: true,
    worldUV: 6,
  });
  addBox(parent, 0, headY, bz + 0.14, spanW + 0.08, fasciaH, 0.28, opts.fasciaMat, {
    anchorBottom: true,
    worldUV: 6,
  });

  // Interior recessed ceiling slab, transverse concrete rib beams & warm glowing strip lamps
  addBox(parent, 0, headY, cz, spanW + 0.1, 0.22, depth - 0.4, mats.whiteSoffit, {
    anchorBottom: true,
  });
  [-3.7, 0, 3.7].forEach((bx) => {
    batch.add(mats.whitePlaster, bx, headY - 0.11, cz, 0.28, 0.22, depth - 0.46);
  });
  // Sleek interior brushed stainless-steel safety grab-rails inside glass ribbon walls
  batch.add(mats.steelSilver, 0, sillY + 0.36, frontGlassZ - 0.12, spanW - 0.2, 0.036, 0.036);
  batch.add(mats.steelSilver, 0, sillY + 0.36, backGlassZ + 0.12, spanW - 0.2, 0.036, 0.036);
  for (let i = -3; i <= 3; i++) {
    const gx = i * 2.1;
    batch.add(mats.steelDark, gx, sillY + 0.18, frontGlassZ - 0.12, 0.026, 0.36, 0.026);
    batch.add(mats.steelDark, gx, sillY + 0.18, backGlassZ + 0.12, 0.026, 0.36, 0.026);
  }
  for (let i = -2; i <= 2; i++) {
    batch.add(mats.classroomLamp, i * 2.8, headY - 0.04, cz, 1.35, 0.05, 0.14);
  }

  // Optional roof deck + tubular steel rooftop parapet rail
  if (opts.addRoof) {
    addBox(parent, 0, headY + 0.22, cz, spanW, 0.24, depth - 0.56, mats.roofSurface, {
      anchorBottom: true,
      worldUV: 4,
    });
  }
  if (opts.addRoofRail) {
    batch.addHorizontalRailing(
      mats.roofRailing,
      -MAIN.courtHalfW,
      fz - 0.14,
      MAIN.courtHalfW,
      fz - 0.14,
      opts.fasciaTopY,
      0.86,
      3,
      1.6,
    );
    batch.addHorizontalRailing(
      mats.roofRailing,
      -MAIN.courtHalfW,
      bz + 0.14,
      MAIN.courtHalfW,
      bz + 0.14,
      opts.fasciaTopY,
      0.86,
      3,
      1.6,
    );
  }
}

function addRooftopAssembly(
  parent: THREE.Object3D,
  batch: BoxBatcher,
  mats: MaterialLibrary,
  roofY: number,
  wallMat: THREE.Material,
  leftNotch: boolean,
  walkSurfaces?: WalkSurface[],
): void {
  const { courtHalfW, outerHalfW, verandaW, frontZ, courtBackZ, rearZ, leftNotchW } = MAIN;
  const rightWingCX = (courtHalfW + outerHalfW) * 0.5;
  const wingW = outerHalfW - courtHalfW;
  const wingDepth = frontZ - rearZ;
  const wingCZ = (frontZ + rearZ) * 0.5;
  const rs = REAR_STAIR;
  const rb = ROOF_BRIDGE_STAIR;

  // Helper to lay a split side-wing roof deck with an exact cutout over the rear stairwell shaft
  const addSplitWingRoof = (side: 1 | -1) => {
    const northLen = rs.zMin - rearZ;
    addBox(parent, side * rightWingCX, roofY, rearZ + northLen * 0.5, wingW, 0.26, northLen, mats.roofSurface, {
      anchorBottom: true,
      worldUV: 5,
    });
    const southLen = frontZ - rs.zMax;
    addBox(parent, side * rightWingCX, roofY, rs.zMax + southLen * 0.5, wingW, 0.26, southLen, mats.roofSurface, {
      anchorBottom: true,
      worldUV: 5,
    });
    const shaftD = rs.zMax - rs.zMin;
    const shaftCZ = (rs.zMin + rs.zMax) * 0.5;
    const innerW = rs.xLandingStart - courtHalfW;
    addBox(parent, side * (courtHalfW + innerW * 0.5), roofY, shaftCZ, innerW, 0.26, shaftD, mats.roofSurface, {
      anchorBottom: true,
      worldUV: 5,
    });
    const outerW = outerHalfW - rs.xMax;
    addBox(parent, side * (rs.xMax + outerW * 0.5), roofY, shaftCZ, outerW, 0.26, shaftD, mats.roofSurface, {
      anchorBottom: true,
      worldUV: 5,
    });
  };

  // Right & Left wing roof decks
  if (leftNotch) {
    addBox(parent, rightWingCX, roofY, wingCZ, wingW, 0.26, wingDepth, mats.roofSurface, {
      anchorBottom: true,
      worldUV: 5,
    });
    const notchStartZ = frontZ - 5.4;
    const backLen = notchStartZ - rearZ;
    addBox(parent, -rightWingCX, roofY, rearZ + backLen * 0.5, wingW, 0.26, backLen, mats.roofSurface, {
      anchorBottom: true,
      worldUV: 5,
    });
    const frontLen = frontZ - notchStartZ;
    const narrowW = wingW - leftNotchW;
    const narrowCX = -courtHalfW - narrowW * 0.5;
    addBox(parent, narrowCX, roofY, notchStartZ + frontLen * 0.5, narrowW, 0.26, frontLen, mats.roofSurface, {
      anchorBottom: true,
      worldUV: 5,
    });
    const l2Y = floorBaseY(2);
    batch.addHorizontalRailing(
      mats.roofRailing,
      -outerHalfW + 0.1,
      frontZ - 0.1,
      -outerHalfW + leftNotchW,
      frontZ - 0.1,
      l2Y + 0.5,
      0.7,
      2,
      1.2,
    );
  } else {
    // Expanded 5-story roof: cleanly carved around Rear-East & Rear-West stairwell mumties!
    addSplitWingRoof(1);
    addSplitWingRoof(-1);
  }

  // Rear connecting wing roof deck
  const rearDepth = courtBackZ - rearZ;
  const rearCZ = (courtBackZ + rearZ) * 0.5;
  addBox(parent, 0, roofY, rearCZ, courtHalfW * 2, 0.26, rearDepth, mats.roofSurface, {
    anchorBottom: true,
    worldUV: 5,
  });

  // Solid perimeter parapets (height PARAPET_H) + projecting coping caps + rooftop safety rails
  const pt = 0.24;
  const py = roofY;
  const railBase = roofY + PARAPET_H;

  const addParapet = (x1: number, z1: number, x2: number, z2: number, withRail = true) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    if (Math.abs(dx) >= Math.abs(dz)) {
      addBox(parent, cx, py, cz, len, PARAPET_H, pt, wallMat, { anchorBottom: true });
      batch.add(mats.whitePlaster, cx, railBase + 0.04, cz, len + 0.08, 0.08, 0.36);
    } else {
      addBox(parent, cx, py, cz, pt, PARAPET_H, len, wallMat, { anchorBottom: true });
      batch.add(mats.whitePlaster, cx, railBase + 0.04, cz, 0.36, 0.08, len + 0.08);
    }
    if (withRail) {
      batch.addHorizontalRailing(mats.roofRailing, x1, z1, x2, z2, railBase + 0.08, ROOF_RAIL_H, 4, 1.75);
    }
  };

  const showOuterRails = leftNotch;

  // Right wing outer parapets (clean flush solid parapet on expanded 5-story matching Photo 2)
  addParapet(courtHalfW + 0.12, frontZ - 0.12, outerHalfW - 0.12, frontZ - 0.12, showOuterRails);
  addParapet(outerHalfW - 0.12, frontZ - 0.12, outerHalfW - 0.12, rearZ + 0.12, showOuterRails);
  // Right wing inner courtyard edge
  if (leftNotch) {
    addParapet(courtHalfW + 0.12, frontZ - 0.12, courtHalfW + 0.12, MAIN.bridgeFrontZ - 0.1, true);
    addParapet(courtHalfW + 0.12, MAIN.bridgeBackZ + 0.1, courtHalfW + 0.12, courtBackZ + 0.12, true);
    batch.add(mats.roofRailing, courtHalfW + verandaW, railBase + ROOF_RAIL_H * 0.5, frontZ - 0.12, 0.08, ROOF_RAIL_H, 0.08);
  } else {
    addParapet(courtHalfW + 0.12, frontZ - 0.12, courtHalfW + 0.12, courtBackZ + 0.12, true);
  }

  // Left wing parapets
  const leftFrontXMin = leftNotch ? -outerHalfW + leftNotchW + 0.12 : -outerHalfW + 0.12;
  addParapet(leftFrontXMin, frontZ - 0.12, -courtHalfW - 0.12, frontZ - 0.12, showOuterRails);
  if (leftNotch) {
    const notchZ = frontZ - 5.4;
    addParapet(leftFrontXMin, frontZ - 0.12, leftFrontXMin, notchZ, true);
    addParapet(-outerHalfW + 0.12, notchZ, leftFrontXMin, notchZ, true);
    addParapet(-outerHalfW + 0.12, notchZ, -outerHalfW + 0.12, rearZ + 0.12, false);
    addParapet(-courtHalfW - 0.12, frontZ - 0.12, -courtHalfW - 0.12, MAIN.bridgeFrontZ - 0.1, true);
    addParapet(-courtHalfW - 0.12, MAIN.bridgeBackZ + 0.1, -courtHalfW - 0.12, courtBackZ + 0.12, true);
  } else {
    // Split west outer parapet around the 5F->6F rooftop connector staircase gateway (z = -3.0..-0.8)
    addParapet(-outerHalfW + 0.12, frontZ - 0.12, -outerHalfW + 0.12, rb.zSouthLandingMax, false);
    addParapet(-outerHalfW + 0.12, rb.zStart, -outerHalfW + 0.12, rearZ + 0.12, false);
    // Crisp stainless steel gateway posts & low directional stair plaque (hidden from front lawn)
    batch.add(mats.steelSilver, -outerHalfW + 0.12, roofY + 0.72, rb.zSouthLandingMax + 0.02, 0.06, 1.0, 0.06);
    batch.add(mats.steelSilver, -outerHalfW + 0.12, roofY + 0.72, rb.zStart - 0.02, 0.06, 1.0, 0.06);
    batch.add(mats.steelDark, -outerHalfW + 0.24, roofY + 0.65, rb.zStart - 0.58, 0.04, 0.86, 0.04);
    const roofGateSign = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.3), mats.stairsLeft);
    roofGateSign.position.set(-outerHalfW + 0.28, roofY + 1.02, rb.zStart - 0.58);
    roofGateSign.rotation.y = Math.PI * 0.5;
    parent.add(roofGateSign);

    addParapet(-courtHalfW - 0.12, frontZ - 0.12, -courtHalfW - 0.12, courtBackZ + 0.12, true);
  }

  // Rear wing parapets
  addParapet(-outerHalfW + 0.12, rearZ + 0.12, outerHalfW - 0.12, rearZ + 0.12, false);
  addParapet(-courtHalfW - 0.12, courtBackZ + 0.12, courtHalfW + 0.12, courtBackZ + 0.12, true);

  // Register walkable 5-story U-shaped main roof deck tiles (exact cutouts over Rear mumty shafts!)
  if (!leftNotch && walkSurfaces) {
    const deckY = roofY + 0.26;
    const registerWingRoof = (side: 1 | -1) => {
      const rx = (a: number, b: number): [number, number] =>
        side === 1 ? [a, b] : [-b, -a];
      const [wMin, wMax] = rx(courtHalfW + 0.35, outerHalfW - 0.35);
      walkSurfaces.push({ minX: wMin, maxX: wMax, minZ: rearZ + 0.35, maxZ: rs.zMin + 0.05, yStart: deckY });
      walkSurfaces.push({ minX: wMin, maxX: wMax, minZ: rs.zMax - 0.05, maxZ: frontZ - 0.35, yStart: deckY });
      const [iMin, iMax] = rx(courtHalfW + 0.35, rs.xLandingStart + 0.08);
      walkSurfaces.push({ minX: iMin, maxX: iMax, minZ: rs.zMin - 0.05, maxZ: rs.zMax + 0.05, yStart: deckY });
      const [oMin, oMax] = rx(rs.xMax + 0.15, outerHalfW - 0.35);
      walkSurfaces.push({ minX: oMin, maxX: oMax, minZ: rs.zMin - 0.05, maxZ: rs.zMax + 0.05, yStart: deckY });
    };
    registerWingRoof(1);
    registerWingRoof(-1);
    // Rear connecting roof span
    walkSurfaces.push({
      minX: -(courtHalfW + 0.45),
      maxX: courtHalfW + 0.45,
      minZ: rearZ + 0.35,
      maxZ: courtBackZ - 0.3,
      yStart: deckY,
    });
    // Gateway bridge tile connecting 5F west roof edge onto the 5F->6F rooftop connector stair deck
    walkSurfaces.push({
      minX: -outerHalfW - 0.2,
      maxX: -outerHalfW + 0.45,
      minZ: rb.zStart + 0.02,
      maxZ: rb.zSouthLandingMax - 0.06,
      yStart: deckY,
    });
  }

  // Classic solid decorative mumties (Expanded uses real walkable open-doored mumties in buildCampusStaircases)
  if (leftNotch) {
    const addMumty = (mx: number, mz: number) => {
      addBox(parent, mx, roofY + 0.24, mz, 5.2, 2.7, 4.2, wallMat, { anchorBottom: true, worldUV: 4 });
      addBox(parent, mx, roofY + 2.94, mz, 5.6, 0.22, 4.6, mats.whitePlaster, { anchorBottom: true });
      addBox(parent, mx, roofY + 0.24, mz + 2.12, 1.0, 2.05, 0.08, mats.woodDoor, { anchorBottom: true });
      const tankGeo = new THREE.CylinderGeometry(0.62, 0.62, 1.35, 16);
      const t1 = new THREE.Mesh(tankGeo, mats.waterTankBlue);
      t1.position.set(mx - 1.0, roofY + 3.16 + 0.675, mz);
      t1.castShadow = true;
      parent.add(t1);
      const t2 = new THREE.Mesh(tankGeo, mats.waterTankWhite);
      t2.position.set(mx + 0.8, roofY + 3.16 + 0.675, mz);
      t2.castShadow = true;
      parent.add(t2);
    };
    addMumty(14.5, -23.0);
    addMumty(-14.5, -23.0);
  }
}

function buildShowcaseClassroom(
  parent: THREE.Object3D,
  batch: BoxBatcher,
  mats: MaterialLibrary,
  ceilingFans: THREE.Object3D[],
): void {
  // Right wing ground floor: x = 10.0..21.0, z = -9.6..-0.6
  const xMin = MAIN.courtHalfW + MAIN.corridorW; // 10.0
  const xMax = MAIN.outerHalfW; // 21.2
  const zMin = -9.6;
  const zMax = -0.6;
  const cx = (xMin + xMax) * 0.5;
  const cz = (zMin + zMax) * 0.5;
  const w = xMax - xMin;
  const d = zMax - zMin;
  const y0 = PLINTH_H;
  const h = FLOOR_H;
  const t = 0.26;

  // Floor (ceiling is supplied by the L1 white-soffit floor slab above to prevent Z-fighting)
  addBox(parent, cx, y0 - 0.02, cz, w, 0.08, d, mats.corridorTile, { anchorBottom: true, worldUV: 1.8 });

  // North (front teaching wall with greenboard) & South back wall
  addBox(parent, cx, y0, zMin + t * 0.5, w, h, t, mats.classroomWall, { anchorBottom: true });
  addBox(parent, cx, y0, zMax - t * 0.5, w, h, t, mats.classroomWall, { anchorBottom: true });

  // West (corridor-facing) wall with OPEN doorway (z = -2.6..-1.3) and clear-glass window (z = -7.8..-4.2)
  addBox(parent, xMin + t * 0.5, y0, -0.95, t, h, 0.7, mats.whitePlaster, { anchorBottom: true });
  addBox(parent, xMin + t * 0.5, y0 + 2.25, -1.95, t, h - 2.25, 1.3, mats.whitePlaster, { anchorBottom: true });
  addBox(parent, xMin + t * 0.5, y0, -3.4, t, h, 1.6, mats.whitePlaster, { anchorBottom: true });
  // Window spandrel & lintel
  addBox(parent, xMin + t * 0.5, y0, -6.0, t, 0.9, 3.6, mats.whitePlaster, { anchorBottom: true });
  addBox(parent, xMin + t * 0.5, y0 + 2.45, -6.0, t, h - 2.45, 3.6, mats.whitePlaster, { anchorBottom: true });
  addBox(parent, xMin + t * 0.5, y0, -8.7, t, h, 1.8, mats.whitePlaster, { anchorBottom: true });

  // Clear window glass on corridor side
  const cw = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.55), mats.clearGlass);
  cw.rotation.y = Math.PI * 0.5;
  cw.position.set(xMin + t * 0.5, y0 + 1.68, -6.0);
  parent.add(cw);
  batch.addWindowGrid(mats.whiteAluminum, xMin + t * 0.5, y0 + 1.68, -6.0, 3.6, 1.55, 4, 2, 'x', 0.04, 0.06);

  // Open teak classroom door swung inward
  const door = addBox(parent, xMin + 0.72, y0, -1.35, 1.12, 2.22, 0.07, mats.woodDoor, { anchorBottom: true });
  door.rotation.y = -0.25;

  // East (outer) wall with 2 wide clear-glass windows
  addBox(parent, xMax - t * 0.5, y0, -1.5, t, h, 1.8, mats.whitePlaster, { anchorBottom: true });
  addBox(parent, xMax - t * 0.5, y0, -5.1, t, h, 1.4, mats.whitePlaster, { anchorBottom: true });
  addBox(parent, xMax - t * 0.5, y0, -8.7, t, h, 1.8, mats.whitePlaster, { anchorBottom: true });
  [-3.4, -6.8].forEach((wz) => {
    addBox(parent, xMax - t * 0.5, y0, wz, t, 0.9, 2.0, mats.whitePlaster, { anchorBottom: true });
    addBox(parent, xMax - t * 0.5, y0 + 2.5, wz, t, h - 2.5, 2.0, mats.whitePlaster, { anchorBottom: true });
    const ew = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.6), mats.clearGlass);
    ew.rotation.y = Math.PI * 0.5;
    ew.position.set(xMax - t * 0.5, y0 + 1.7, wz);
    parent.add(ew);
    batch.addWindowGrid(mats.whiteAluminum, xMax - t * 0.5, y0 + 1.7, wz, 2.0, 1.6, 3, 2, 'x', 0.04, 0.06);
  });

  // Greenboard + teak trim + teacher podium + desk + chair (exact 2:1 aspect matching 512x256 canvas)
  addBox(parent, cx + 0.3, y0 + 1.82, zMin + 0.31, 3.8, 1.9, 0.06, mats.greenboard, { castShadow: false });
  batch.add(mats.woodDoor, cx + 0.3, y0 + 2.79, zMin + 0.33, 3.92, 0.07, 0.08);
  batch.add(mats.woodDoor, cx + 0.3, y0 + 0.85, zMin + 0.33, 3.92, 0.08, 0.14);
  // Podium
  addBox(parent, cx + 0.3, y0 + 0.06, zMin + 1.25, 5.2, 0.18, 1.7, mats.stepConcrete, { anchorBottom: true });
  // Teacher table
  addBox(parent, cx - 0.6, y0 + 0.96, zMin + 1.55, 1.35, 0.06, 0.68, mats.benchWood);
  batch.add(mats.steelDark, cx - 1.22, y0 + 0.6, zMin + 1.28, 0.05, 0.72, 0.05);
  batch.add(mats.steelDark, cx + 0.02, y0 + 0.6, zMin + 1.28, 0.05, 0.72, 0.05);
  batch.add(mats.steelDark, cx - 1.22, y0 + 0.6, zMin + 1.82, 0.05, 0.72, 0.05);
  batch.add(mats.steelDark, cx + 0.02, y0 + 0.6, zMin + 1.82, 0.05, 0.72, 0.05);
  // Teacher chair
  addBox(parent, cx - 0.6, y0 + 0.68, zMin + 1.0, 0.44, 0.05, 0.42, mats.benchWood);
  addBox(parent, cx - 0.6, y0 + 0.94, zMin + 0.81, 0.44, 0.46, 0.05, mats.benchWood);

  // Student wooden desk & bench pairs (3 columns x 4 rows — batched!)
  const colsX = [12.3, 15.6, 18.8];
  const rowsZ = [-6.2, -4.75, -3.3, -1.95];
  for (const bx of colsX) {
    for (const bz of rowsZ) {
      // High desk (facing north toward board)
      batch.add(mats.benchWood, bx, y0 + 0.78, bz - 0.22, 2.25, 0.045, 0.42);
      batch.add(mats.benchWood, bx, y0 + 0.62, bz - 0.22, 2.1, 0.03, 0.34);
      batch.add(mats.steelDark, bx - 0.98, y0 + 0.41, bz - 0.22, 0.05, 0.74, 0.34);
      batch.add(mats.steelDark, bx + 0.98, y0 + 0.41, bz - 0.22, 0.05, 0.74, 0.34);
      // Seating bench
      batch.add(mats.benchWood, bx, y0 + 0.47, bz + 0.22, 2.25, 0.04, 0.3);
      batch.add(mats.steelDark, bx - 0.98, y0 + 0.25, bz + 0.22, 0.05, 0.42, 0.26);
      batch.add(mats.steelDark, bx + 0.98, y0 + 0.25, bz + 0.22, 0.05, 0.42, 0.26);
    }
  }

  // Ceiling LED tube lights
  [13.0, 18.2].forEach((lx) => {
    [-6.8, -3.2].forEach((lz) => {
      batch.add(mats.classroomLamp, lx, y0 + h - SLAB_T - 0.04, lz, 1.35, 0.04, 0.12);
    });
  });

  // 2 White 3-blade ceiling fans
  const makeFan = (fx: number, fz: number) => {
    const fan = new THREE.Group();
    fan.position.set(fx, y0 + h - SLAB_T - 0.42, fz);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 8), mats.whiteAluminum);
    rod.position.y = 0.21;
    fan.add(rod);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 14), mats.whiteAluminum);
    fan.add(hub);
    const bladeGeo = new THREE.BoxGeometry(0.62, 0.015, 0.11);
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const b = new THREE.Mesh(bladeGeo, mats.whiteAluminum);
      b.position.set(Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38);
      b.rotation.y = -a;
      fan.add(b);
    }
    parent.add(fan);
    ceilingFans.push(fan);
  };
  makeFan(15.6, -5.8);
  makeFan(15.6, -2.8);
}

export function buildMainBuilding(
  mats: MaterialLibrary,
  colliders: BoxCollider[],
  proxies: THREE.Object3D[],
  walkSurfaces: WalkSurface[],
): MainBuildingResult {
  const root = new THREE.Group();
  root.name = 'MainWhiteBuilding';

  const sharedGroup = new THREE.Group();
  sharedGroup.name = 'MainShared';
  const classicGroup = new THREE.Group();
  classicGroup.name = 'MainClassic';
  const expandedGroup = new THREE.Group();
  expandedGroup.name = 'MainExpanded';

  root.add(sharedGroup, classicGroup, expandedGroup);

  const sharedBatch = new BoxBatcher();
  const classicBatch = new BoxBatcher();
  const expandedBatch = new BoxBatcher();
  const ceilingFans: THREE.Object3D[] = [];
  const classrooms = new ClassroomSystem('school');

  const {
    courtHalfW,
    outerHalfW,
    verandaW,
    corridorW,
    frontZ,
    bridgeFrontZ,
    bridgeBackZ,
    courtBackZ,
    rearZ,
    leftNotchW,
    leftLoggiaXMin,
    leftLoggiaXMax,
  } = MAIN;

  const wingW = outerHalfW - courtHalfW; // 13.8
  const rightWingCX = (courtHalfW + outerHalfW) * 0.5; // 14.3
  const wingDepth = frontZ - rearZ; // 39.6
  const wingCZ = (frontZ + rearZ) * 0.5; // -8.6
  const massInnerX = courtHalfW + verandaW; // 11.3
  const massOuterW = outerHalfW - massInnerX; // 9.9
  const massCX = (massInnerX + outerHalfW) * 0.5; // 16.25
  const corrInnerX = courtHalfW + corridorW; // 10.0

  // =========================================================================
  // 1. PLINTH, ENTRANCE STEPS & INNER COURTYARD FLOOR (Shared)
  // =========================================================================
  // Full building plinth base
  addBox(sharedGroup, 0, 0, wingCZ, outerHalfW * 2 + 0.6, PLINTH_H, wingDepth + 0.4, mats.plinthConcrete, {
    anchorBottom: true,
    castShadow: false,
  });

  // Wide front entrance steps (4 clean stone risers with dark granite nosings & 3 ceremonial handrails!)
  const stepCount = 4;
  const stepW = courtHalfW * 2 + 0.4;
  for (let s = 0; s < stepCount; s++) {
    const sh = PLINTH_H * ((s + 1) / stepCount);
    const sz = frontZ + 0.2 + (stepCount - 1 - s) * 0.44 + 0.22;
    const sw = stepW + (stepCount - 1 - s) * 0.35;
    addBox(sharedGroup, 0, 0, sz, sw, sh, 0.46, mats.stepConcrete, {
      anchorBottom: true,
    });
    sharedBatch.add(mats.stairNosing, 0, sh + 0.008, sz + 0.21, sw - 0.04, 0.018, 0.06);
  }
  // 3 sloped brushed stainless-steel ceremonial handrails down the wide entrance steps
  const frontRailSlope = Math.atan2(PLINTH_H, 1.54);
  const frontRailLen = Math.hypot(PLINTH_H, 1.54) + 0.1;
  [-5.6, 0, 5.6].forEach((hx) => {
    sharedBatch.add(mats.steelSilver, hx, PLINTH_H + 0.45, frontZ + 0.32, 0.045, 0.9, 0.045);
    sharedBatch.add(mats.steelSilver, hx, PLINTH_H * 0.5 + 0.45, frontZ + 1.09, 0.036, 0.9, 0.036);
    sharedBatch.add(mats.steelSilver, hx, PLINTH_H * 0.25 + 0.45, frontZ + 1.86, 0.045, 0.9, 0.045);
    sharedBatch.add(mats.steelSilver, hx, PLINTH_H * 0.58 + 0.9, frontZ + 1.09, 0.048, 0.048, frontRailLen, frontRailSlope, 0, 0);
    sharedBatch.add(mats.steelSilver, hx, PLINTH_H * 0.58 + 0.52, frontZ + 1.09, 0.026, 0.026, frontRailLen - 0.08, frontRailSlope, 0, 0);
  });

  // Front entrance portal terrazzo paving (under skybridge)
  addBox(sharedGroup, 0, PLINTH_H + 0.01, (frontZ + bridgeBackZ) * 0.5, courtHalfW * 2, 0.03, frontZ - bridgeBackZ, mats.corridorTile, {
    anchorBottom: true,
    castShadow: false,
    worldUV: 1.8,
  });
  // Crisp terrazzo tiled ground-floor corridor overlays (worldUV-scaled, avoiding stairwell shafts!)
  const feZStart = FRONT_EAST_STAIR.zFlightStart;
  const gTileY = PLINTH_H + 0.015;
  const eCorrLen = feZStart - (courtBackZ - corridorW);
  addBox(sharedGroup, courtHalfW + corridorW * 0.5, gTileY, (courtBackZ - corridorW) + eCorrLen * 0.5, corridorW, 0.025, eCorrLen, mats.corridorTile, {
    anchorBottom: true,
    castShadow: false,
    worldUV: 1.8,
  });
  const wCorrLen = frontZ - (courtBackZ - corridorW);
  addBox(sharedGroup, -(courtHalfW + corridorW * 0.5), gTileY, (courtBackZ - corridorW) + wCorrLen * 0.5, corridorW, 0.025, wCorrLen, mats.corridorTile, {
    anchorBottom: true,
    castShadow: false,
    worldUV: 1.8,
  });
  addBox(sharedGroup, 0, gTileY, courtBackZ - corridorW * 0.5, courtHalfW * 2, 0.025, corridorW, mats.corridorTile, {
    anchorBottom: true,
    castShadow: false,
    worldUV: 1.8,
  });
  const vAlkW = massInnerX - corrInnerX;
  const feLandLen = feZStart - FRONT_EAST_STAIR.zLandingStart;
  addBox(sharedGroup, corrInnerX + vAlkW * 0.5, gTileY, FRONT_EAST_STAIR.zLandingStart + feLandLen * 0.5, vAlkW, 0.025, feLandLen, mats.corridorTile, {
    anchorBottom: true,
    castShadow: false,
    worldUV: 1.8,
  });
  const fwAlkLen = frontZ - FRONT_EAST_STAIR.zLandingStart;
  addBox(sharedGroup, -(corrInnerX + vAlkW * 0.5), gTileY, FRONT_EAST_STAIR.zLandingStart + fwAlkLen * 0.5, vAlkW, 0.025, fwAlkLen, mats.corridorTile, {
    anchorBottom: true,
    castShadow: false,
    worldUV: 1.8,
  });

  // Inner open-air courtyard checkered terrazzo tile floor (slightly offset on Y to prevent Z-fighting)
  const courtDepth = bridgeBackZ - courtBackZ; // 21.0
  const courtCZ = (bridgeBackZ + courtBackZ) * 0.5; // -8.7
  addBox(sharedGroup, 0, PLINTH_H + 0.02, courtCZ, courtHalfW * 2, 0.04, courtDepth, mats.courtyardTile, {
    anchorBottom: true,
    castShadow: false,
  });

  // Courtyard front low cream railing divider visible through archway (Photo 3!), with open side passages
  sharedBatch.addBalusterRailing(
    mats.creamRailing,
    -5.0,
    bridgeBackZ + 0.15,
    5.0,
    bridgeBackZ + 0.15,
    PLINTH_H + 0.02,
    0.96,
    0.26,
  );
  colliders.push({
    minX: -5.1,
    maxX: 5.1,
    minZ: bridgeBackZ - 0.1,
    maxZ: bridgeBackZ + 0.4,
    minY: 0,
    maxY: 2.0,
  });
  // Subtle crisp low cream plinth guardrails along front left & right ground windows (Photo 3!)
  sharedBatch.addHorizontalRailing(
    mats.creamRailing,
    massInnerX - 0.1,
    frontZ + 0.32,
    outerHalfW + 0.2,
    frontZ + 0.32,
    PLINTH_H,
    0.72,
    3,
    1.5,
  );
  sharedBatch.addHorizontalRailing(
    mats.creamRailing,
    -outerHalfW - 0.2,
    frontZ + 0.32,
    -massInnerX + 0.1,
    frontZ + 0.32,
    PLINTH_H,
    0.72,
    3,
    1.5,
  );

  // Subtle decorative border strip inside courtyard
  addBox(sharedGroup, 0, PLINTH_H + 0.065, courtCZ, courtHalfW * 2 - 1.2, 0.01, 0.18, mats.plinthConcrete, {
    castShadow: false,
  });
  addBox(sharedGroup, 0, PLINTH_H + 0.065, courtCZ, 0.18, 0.01, courtDepth - 1.2, mats.plinthConcrete, {
    castShadow: false,
  });

  // 4 Terracotta corner planter boxes with trimmed green boxwood shrubs inside the inner courtyard
  [
    [-6.35, 0.7],
    [6.35, 0.7],
    [-6.35, -18.0],
    [6.35, -18.0],
  ].forEach(([px, pz]) => {
    const py = PLINTH_H + 0.06;
    sharedBatch.add(mats.terracottaPot, px, py + 0.28, pz, 0.96, 0.56, 0.96);
    sharedBatch.add(mats.whitePlaster, px, py + 0.58, pz, 1.06, 0.06, 1.06);
    sharedBatch.add(mats.hedge, px, py + 0.88, pz, 0.82, 0.56, 0.82);
    colliders.push({ minX: px - 0.5, maxX: px + 0.5, minZ: pz - 0.5, maxZ: pz + 0.5, minY: 0, maxY: 1.8 });
  });

  // 6 Wooden-slat waiting benches lining the shaded inner courtyard colonnade
  [-6.65, 6.65].forEach((bx) => {
    const backSign = bx < 0 ? -1 : 1;
    [-2.0, -8.5, -15.0].forEach((bz) => {
      const py = PLINTH_H + 0.06;
      sharedBatch.add(mats.benchWood, bx, py + 0.44, bz, 0.46, 0.05, 1.65);
      sharedBatch.add(mats.benchWood, bx + backSign * 0.2, py + 0.74, bz, 0.05, 0.34, 1.65);
      sharedBatch.add(mats.steelDark, bx, py + 0.22, bz - 0.66, 0.42, 0.44, 0.05);
      sharedBatch.add(mats.steelDark, bx, py + 0.22, bz + 0.66, 0.42, 0.44, 0.05);
      sharedBatch.add(mats.steelDark, bx + backSign * 0.2, py + 0.56, bz - 0.66, 0.04, 0.58, 0.04);
      sharedBatch.add(mats.steelDark, bx + backSign * 0.2, py + 0.56, bz + 0.66, 0.04, 0.58, 0.04);
      colliders.push({ minX: bx - 0.24, maxX: bx + 0.24, minZ: bz - 0.82, maxZ: bz + 0.82, minY: 0, maxY: 1.6 });
    });
  });

  // 2 Teak-framed campus Notice Boards on ground-floor east & west corridor walls
  [
    { x: corrInnerX - 0.08, rotY: -Math.PI * 0.5, dir: -1 },
    { x: -(corrInnerX - 0.08), rotY: Math.PI * 0.5, dir: 1 },
  ].forEach(({ x, rotY, dir }) => {
    const nb = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.31), mats.noticeBoard);
    nb.position.set(x + dir * 0.02, PLINTH_H + 1.72, 3.35);
    nb.rotation.y = rotY;
    sharedGroup.add(nb);
    sharedBatch.add(mats.woodDoor, x, PLINTH_H + 1.72, 3.35, 0.05, 1.43, 2.22);
  });

  // Ground-floor directional stair sign pointing south (+Z, right when looking east) toward Front-East stairs
  const portalStairSign = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.39), mats.stairsRight);
  portalStairSign.position.set(corrInnerX - 0.08, PLINTH_H + 2.66, 4.95);
  portalStairSign.rotation.y = -Math.PI * 0.5;
  sharedGroup.add(portalStairSign);

  // Solid structural utility/service core blocks tucked behind both Rear-East & Rear-West stairwells (L0..L4, maxY 17.2 clears 5F roof)
  // (All 50 walkable classrooms register their own exact per-floor thin-wall & dynamic auto-door colliders below.)
  const adminSplitZ = FRONT_EAST_STAIR.zLandingStart; // 5.8
  const rs = REAR_STAIR;
  colliders.push(
    { minX: rs.xMax, maxX: outerHalfW, minZ: rs.zMin, maxZ: rs.zMax, minY: 0, maxY: 17.2 },
    { minX: corrInnerX, maxX: outerHalfW, minZ: rearZ, maxZ: rs.zMin, minY: 0, maxY: 17.2 },
    { minX: -outerHalfW, maxX: -rs.xMax, minZ: rs.zMin, maxZ: rs.zMax, minY: 0, maxY: 17.2 },
    { minX: -outerHalfW, maxX: -corrInnerX, minZ: rearZ, maxZ: rs.zMin, minY: 0, maxY: 17.2 },
    // L0 Showcase classroom (Room 102) outer, corridor & dividing wall colliders (leaving z = -2.6..-1.3 doorway open)
    { minX: outerHalfW - 0.34, maxX: outerHalfW + 0.04, minZ: -9.6, maxZ: -0.6, minY: 0, maxY: 3.9 },
    { minX: corrInnerX, maxX: outerHalfW, minZ: -9.62, maxZ: -9.32, minY: 0, maxY: 3.9 },
    { minX: corrInnerX, maxX: outerHalfW, minZ: -0.88, maxZ: -0.58, minY: 0, maxY: 3.9 },
    { minX: corrInnerX, maxX: corrInnerX + 0.28, minZ: -9.6, maxZ: -2.6, minY: 0, maxY: 3.9 },
    { minX: corrInnerX, maxX: corrInnerX + 0.28, minZ: -1.3, maxZ: -0.6, minY: 0, maxY: 3.9 },
    // Far-left vertical recessed slot on L2..L4 west front wing (x = -21.2..-19.3)
    { minX: -outerHalfW - 0.04, maxX: -19.26, minZ: adminSplitZ, maxZ: frontZ + 0.04, minY: 7.2, maxY: 17.2 },
  );

  // Register continuous ground-level WalkSurfaces (outer lawn split cleanly around MAIN plinth & front steps!)
  const grassY = 0.04;
  const plinthY = PLINTH_H + 0.05;
  walkSurfaces.push(
    // Full playground & south gate/road apron south of the College Building front lobby steps (z >= 15.18)
    { minX: -80, maxX: 80, minZ: 15.18, maxZ: 122, yStart: grassY },
    // Strip z = 13.18..15.22 split cleanly around College Building & its lobby steps (x = -30.85..-23.75)
    { minX: -80, maxX: -47.55, minZ: 13.18, maxZ: 15.22, yStart: grassY },
    { minX: -47.6, maxX: -30.85, minZ: 14.18, maxZ: 15.22, yStart: grassY },
    { minX: -23.75, maxX: -22.75, minZ: 14.18, maxZ: 15.22, yStart: grassY },
    { minX: -22.8, maxX: 80, minZ: 13.18, maxZ: 15.22, yStart: grassY },
    // Strip z = 11.4..13.22 split around MAIN front steps and College Building footprint
    { minX: -80, maxX: -47.55, minZ: 11.4, maxZ: 13.22, yStart: grassY },
    { minX: -22.8, maxX: -7.5, minZ: 11.4, maxZ: 13.22, yStart: grassY },
    { minX: 7.5, maxX: 80, minZ: 11.4, maxZ: 13.22, yStart: grassY },
    // Rear & side lawns surrounding MAIN and College Building
    { minX: -80, maxX: 80, minZ: -60, maxZ: -28.4, yStart: grassY },
    { minX: -80, maxX: -47.55, minZ: -28.4, maxZ: 11.42, yStart: grassY },
    { minX: -47.6, maxX: -22.75, minZ: -28.4, maxZ: -15.75, yStart: grassY },
    { minX: -22.8, maxX: -21.2, minZ: -28.4, maxZ: 11.42, yStart: grassY },
    { minX: 21.2, maxX: 80, minZ: -28.4, maxZ: 11.4, yStart: grassY },
    // Smooth 4-step front entrance ramp connecting green lawn to the elevated campus plinth
    { minX: -7.5, maxX: 7.5, minZ: 11.3, maxZ: 13.25, yStart: plinthY, yEnd: grassY, slopeAxis: 'z' },
    // Elevated ground plinth & inner courtyard (exact cutouts over all 3 stairwell flight shafts!)
    { minX: -7.5, maxX: 7.5, minZ: -21.8, maxZ: 11.4, yStart: plinthY },
    { minX: 7.4, maxX: 10.05, minZ: -21.8, maxZ: feZStart + 0.07, yStart: plinthY },
    { minX: 10.0, maxX: 11.28, minZ: adminSplitZ - 0.05, maxZ: feZStart + 0.07, yStart: plinthY },
    { minX: -10.05, maxX: -7.4, minZ: -21.8, maxZ: 11.25, yStart: plinthY },
    { minX: -11.3, maxX: -10.0, minZ: adminSplitZ - 0.05, maxZ: 11.25, yStart: plinthY },
    // Walk-in showcase classroom interior floor
    { minX: 9.9, maxX: outerHalfW - 0.5, minZ: -9.3, maxZ: -0.9, yStart: plinthY },
  );

  // =========================================================================
  // 2. RIGHT WING — GROUND FLOOR ADMIN RECEPTION (Real Recessed Interior!)
  // =========================================================================
  const y0 = floorBaseY(0);
  const adminDepth = 5.4;
  const adminZBack = frontZ - adminDepth; // 5.8
  // Floor of reception (north wall at z = 5.8 is built by buildQuadrangleStory with an auto-opening doorway from Room 101!)
  addBox(sharedGroup, massCX, y0, (frontZ + adminZBack) * 0.5, massOuterW, 0.045, adminDepth, mats.corridorTile, {
    anchorBottom: true,
    worldUV: 1.8,
  });
  // East outer wall of reception (unified cool-grey plaster exterior, warm cream interior)
  addBox(
    sharedGroup,
    outerHalfW - 0.14,
    y0,
    (frontZ + adminZBack) * 0.5,
    0.28,
    FLOOR_H,
    adminDepth,
    [mats.whitePlasterExpanded, mats.classroomWall, mats.whitePlasterExpanded, mats.whitePlasterExpanded, mats.whitePlasterExpanded, mats.whitePlasterExpanded],
    { anchorBottom: true },
  );
  // West wall dividing reception from veranda (cool-grey exterior, warm cream interior)
  addBox(
    sharedGroup,
    massInnerX + 0.14,
    y0,
    (frontZ + adminZBack) * 0.5,
    0.28,
    FLOOR_H,
    adminDepth,
    [mats.classroomWall, mats.whitePlasterExpanded, mats.whitePlasterExpanded, mats.whitePlasterExpanded, mats.whitePlasterExpanded, mats.whitePlasterExpanded],
    { anchorBottom: true },
  );
  // Reception counter inside + ceiling strips
  addBox(sharedGroup, massCX + 0.2, y0 + 0.05, adminZBack + 1.8, 3.8, 1.05, 0.65, mats.woodDoor, { anchorBottom: true });
  sharedBatch.add(mats.classroomLamp, massCX - 1.6, y0 + FLOOR_H - 0.4, frontZ - 2.6, 1.6, 0.05, 0.14);
  sharedBatch.add(mats.classroomLamp, massCX + 1.8, y0 + FLOOR_H - 0.4, frontZ - 2.6, 1.6, 0.05, 0.14);

  // Front framing piers & spandrel/lintel around the iconic wide 6-bay dark office glass (seamless cool-grey ground-to-roof!)
  const rwWinXMin = massInnerX + 0.6; // 11.9
  const rwWinXMax = outerHalfW - 0.75; // 20.45
  const rwWinW = rwWinXMax - rwWinXMin; // 8.55
  const rwWinCX = (rwWinXMin + rwWinXMax) * 0.5;
  addBox(sharedGroup, (massInnerX + rwWinXMin) * 0.5, y0, frontZ - 0.2, rwWinXMin - massInnerX, FLOOR_H, 0.4, mats.whitePlasterExpanded, { anchorBottom: true });
  addBox(sharedGroup, (rwWinXMax + outerHalfW) * 0.5, y0, frontZ - 0.2, outerHalfW - rwWinXMax, FLOOR_H, 0.4, mats.whitePlasterExpanded, { anchorBottom: true });
  addBox(sharedGroup, rwWinCX, y0, frontZ - 0.2, rwWinW, 0.42, 0.4, mats.whitePlasterExpanded, { anchorBottom: true });
  addBox(sharedGroup, rwWinCX, y0 + 2.86, frontZ - 0.2, rwWinW, FLOOR_H - 2.86, 0.4, mats.whitePlasterExpanded, { anchorBottom: true });
  // Recessed dark tinted glass + crisp white aluminum 6x2 mullions (exact Photo 3!)
  const rwGlassH = 2.44;
  const rwGlassY = y0 + 0.42 + rwGlassH * 0.5;
  addBox(sharedGroup, rwWinCX, rwGlassY, frontZ - 0.34, rwWinW, rwGlassH, 0.06, mats.lobbyGlass, {
    castShadow: false,
  });
  // Exact 6 vertical columns + top transom bar + lower knee rail
  for (let i = 0; i <= 6; i++) {
    const mx = rwWinXMin + (rwWinW * i) / 6;
    sharedBatch.add(mats.whiteAluminum, mx, rwGlassY, frontZ - 0.3, i % 3 === 0 ? 0.08 : 0.05, rwGlassH, 0.08);
  }
  sharedBatch.add(mats.whiteAluminum, rwWinCX, y0 + 0.42 + rwGlassH * 0.62, frontZ - 0.3, rwWinW, 0.055, 0.08);
  sharedBatch.add(mats.whiteAluminum, rwWinCX, y0 + 0.45, frontZ - 0.3, rwWinW, 0.07, 0.08);
  sharedBatch.add(mats.whiteAluminum, rwWinCX, y0 + 2.84, frontZ - 0.3, rwWinW, 0.07, 0.08);

  // =========================================================================
  // 3. LEFT WING — GROUND FLOOR 4 TALL RECESSED WINDOWS (Photo 1 & 2!)
  // (Hollow walkable Room 105 shell is constructed inside buildQuadrangleStory below.)
  // =========================================================================
  const lwWinXs = [-18.0, -16.4, -14.8, -13.2];
  for (const wx of lwWinXs) {
    addBox(sharedGroup, wx, y0 + 1.5, frontZ + 0.02, 1.15, 2.08, 0.08, mats.windowGlass, {
      castShadow: false,
      receiveShadow: false,
    });
    sharedBatch.addWindowGrid(mats.darkAluminum, wx, y0 + 1.5, frontZ + 0.07, 1.15, 2.08, 2, 3, 'z', 0.045, 0.065);
    sharedBatch.add(mats.whitePlaster, wx, y0 + 0.42, frontZ + 0.09, 1.28, 0.07, 0.16);
  }

  // =========================================================================
  // 4. LEFT WING — 1ST FLOOR (L1) RECESSED FRONT LOGGIA & SOLID CORNER (Photo 1!)
  // (Rear span z = 5.8..9.0 is hollow walkable Room 205 constructed inside buildQuadrangleStory.)
  // =========================================================================
  const y1 = floorBaseY(1);
  const lwLeftW = leftLoggiaXMin - -outerHalfW; // 5.8
  // Solid front-left projecting corner ahead of the loggia line (z = 9.0..11.2)
  addBox(sharedGroup, -outerHalfW + lwLeftW * 0.5, y1, (frontZ + (frontZ - 2.2)) * 0.5, lwLeftW, FLOOR_H, 2.2, mats.whitePlaster, {
    anchorBottom: true,
    worldUV: 5,
  });
  colliders.push({ minX: -outerHalfW, maxX: leftLoggiaXMin, minZ: frontZ - 2.2, maxZ: frontZ, minY: y1 - 0.1, maxY: y1 + FLOOR_H - 0.15 });
  const logW = leftLoggiaXMax - leftLoggiaXMin; // 4.1
  const logCX = (leftLoggiaXMin + leftLoggiaXMax) * 0.5;
  // Loggia floor slab, front solid white parapet (1.05m tall), and overhead slab beam
  addBox(sharedGroup, logCX, y1 - SLAB_T * 0.5, frontZ - 1.1, logW, SLAB_T, 2.2, mats.corridorTile, { worldUV: 1.8 });
  addBox(sharedGroup, logCX, y1, frontZ - 0.14, logW, 1.08, 0.28, mats.whitePlaster, { anchorBottom: true });
  addBox(sharedGroup, logCX, y1 + FLOOR_H - 0.55, frontZ - 0.14, logW + 0.1, 0.55, 0.28, mats.whitePlaster, { anchorBottom: true });
  // Crisp thin horizontal slab edge overhang line at L1 & L2 front of left wing (Photo 1!)
  addBox(sharedGroup, -massCX, y1 - 0.08, frontZ + 0.08, massOuterW + 0.2, 0.2, 0.24, mats.whitePlaster);
  addBox(sharedGroup, -massCX, floorBaseY(2) - 0.08, frontZ + 0.08, massOuterW + 0.2, 0.22, 0.26, mats.whitePlaster);
  // Subtle dark corridor window inside loggia
  addBox(sharedGroup, logCX, y1 + 1.65, frontZ - 2.16, 2.6, 1.5, 0.06, mats.windowGlass, { castShadow: false });
  sharedBatch.addWindowGrid(mats.whiteAluminum, logCX, y1 + 1.65, frontZ - 2.12, 2.6, 1.5, 4, 2, 'z', 0.04, 0.05);

  // =========================================================================
  // 5. RIGHT WING — 1ST & 2ND FLOOR FRONT SOLID SIGN WALL + FLOOR HELPER
  // =========================================================================
  // Shared helper to construct one full story of the quadrangle wings & corridors
  const buildQuadrangleStory = (
    targetGroup: THREE.Group,
    batch: BoxBatcher,
    floorIdx: number,
    wallMat: THREE.Material,
    isExpandedUpper: boolean,
  ) => {
    const by = floorBaseY(floorIdx);
    const bodyW = outerHalfW - corrInnerX; // 11.2
    const bodyCX = (corrInnerX + outerHalfW) * 0.5; // 15.6
    const rearBodyDepth = courtBackZ - corridorW - rearZ; // 6.6
    const rearBodyCZ = rearZ + rearBodyDepth * 0.5; // -25.1
    const bodyZStart = adminZBack; // 5.8
    const bodyZEnd = rearZ; // -28.4
    const corrNorthZ = courtBackZ - corridorW; // -21.8
    const fe = FRONT_EAST_STAIR;
    const isActiveEdition = targetGroup !== classicGroup;
    void isExpandedUpper;

    // --- Floor slabs (corridors & front veranda slabs with exact Front-East stairwell cutout!) ---
    if (floorIdx > 0) {
      // Right corridor slab (stops cleanly at Front-East stair flight edge z = 7.05)
      const rCorrLen = fe.zFlightStart - corrNorthZ;
      addBox(targetGroup, courtHalfW + corridorW * 0.5, by - SLAB_T, corrNorthZ + rCorrLen * 0.5, corridorW, SLAB_T, rCorrLen, mats.corridorTile, {
        anchorBottom: true,
        worldUV: 1.8,
      });
      // Right front veranda split around Front-East stairwell shaft: landing + slim courtyard curb + front fascia tie-beam
      const rLandW = massInnerX - corrInnerX;
      const rLandLen = fe.zFlightStart - fe.zLandingStart;
      addBox(targetGroup, corrInnerX + rLandW * 0.5, by - SLAB_T, fe.zLandingStart + rLandLen * 0.5, rLandW, SLAB_T, rLandLen, mats.corridorTile, {
        anchorBottom: true,
        worldUV: 1.8,
      });
      const rCurbW = fe.xMin - courtHalfW;
      const rCurbLen = frontZ + 0.24 - fe.zFlightStart;
      addBox(targetGroup, courtHalfW + rCurbW * 0.5, by - SLAB_T, fe.zFlightStart + rCurbLen * 0.5, rCurbW, SLAB_T, rCurbLen, mats.whitePlasterExpanded, {
        anchorBottom: true,
      });
      const rTieW = massInnerX - fe.xMin;
      const rTieD = frontZ + 0.24 - 11.02;
      addBox(targetGroup, fe.xMin + rTieW * 0.5, by - SLAB_T, 11.02 + rTieD * 0.5, rTieW, SLAB_T, rTieD, mats.whitePlasterExpanded, {
        anchorBottom: true,
      });

      // Left corridor slab + flush adjacent front-west viewing veranda alcove (zero Z-fighting!)
      const lCorrLen = frontZ + 0.24 - corrNorthZ;
      addBox(targetGroup, -(courtHalfW + corridorW * 0.5), by - SLAB_T, corrNorthZ + lCorrLen * 0.5, corridorW, SLAB_T, lCorrLen, mats.corridorTile, {
        anchorBottom: true,
        worldUV: 1.8,
      });
      const lAlcLen = frontZ + 0.24 - adminZBack;
      addBox(targetGroup, -(corrInnerX + rLandW * 0.5), by - SLAB_T, adminZBack + lAlcLen * 0.5, rLandW, SLAB_T, lAlcLen, mats.corridorTile, {
        anchorBottom: true,
        worldUV: 1.8,
      });
      // Crisp projecting front fascia lip on left veranda
      addBox(targetGroup, -(courtHalfW + verandaW * 0.5), by - SLAB_T, frontZ + 0.2, verandaW, SLAB_T, 0.14, wallMat, {
        anchorBottom: true,
      });

      // Rear corridor slab
      addBox(targetGroup, 0, by - SLAB_T, courtBackZ - corridorW * 0.5, courtHalfW * 2, SLAB_T, corridorW, mats.corridorTile, {
        anchorBottom: true,
        worldUV: 1.8,
      });
    }

    // Solid structural rear-corner service blocks behind both Rear-East & Rear-West stairwell shafts
    const addRearCornerBlocks = (side: 1 | -1) => {
      const shaftD = rs.zMax - rs.zMin;
      const shaftCZ = (rs.zMin + rs.zMax) * 0.5;
      const outerSegW = outerHalfW - rs.xMax;
      addBox(targetGroup, side * (rs.xMax + outerSegW * 0.5), by, shaftCZ, outerSegW, FLOOR_H, shaftD, wallMat, { anchorBottom: true, worldUV: 5 });
      const nLen = rs.zMin - bodyZEnd;
      addBox(targetGroup, side * bodyCX, by, bodyZEnd + nLen * 0.5, bodyW, FLOOR_H, nLen, wallMat, { anchorBottom: true, worldUV: 5 });
    };

    if (!isActiveEdition) {
      // Hidden classic 3-story group retains lightweight solid classroom blocks
      const sLen = bodyZStart - rs.zMax;
      addBox(targetGroup, bodyCX, by, rs.zMax + sLen * 0.5, bodyW, FLOOR_H, sLen, wallMat, { anchorBottom: true, worldUV: 5 });
      addRearCornerBlocks(1);
      addBox(targetGroup, massCX, by, (frontZ + adminZBack) * 0.5, massOuterW, FLOOR_H, adminDepth, mats.whitePlasterExpanded, { anchorBottom: true, worldUV: 5 });
      addBox(targetGroup, -bodyCX, by, rs.zMax + sLen * 0.5, bodyW, FLOOR_H, sLen, wallMat, { anchorBottom: true, worldUV: 5 });
      addRearCornerBlocks(-1);
      addBox(targetGroup, 0, by, rearBodyCZ, corrInnerX * 2, FLOOR_H, rearBodyDepth, wallMat, { anchorBottom: true, worldUV: 5 });
    } else {
      // =====================================================================
      // WALK-IN FURNISHED CLASSROOMS FOR ALL 10 ROOMS ON THIS FLOOR (E0..E3, W0..W3, N1..N2)
      // =====================================================================
      addRearCornerBlocks(1);
      addRearCornerBlocks(-1);

      const wt = 0.26;
      const pt = 0.22;
      const walkY = floorIdx === 0 ? plinthY : by;
      const ceilY = by + FLOOR_H - SLAB_T;
      const slabT = floorIdx === 0 ? 0.045 : SLAB_T;
      const slabY = floorIdx === 0 ? by : by - SLAB_T;
      const slabMats: THREE.Material[] = [
        mats.whiteSoffit,
        mats.whiteSoffit,
        mats.corridorTile,
        mats.whiteSoffit,
        mats.whiteSoffit,
        mats.whiteSoffit,
      ];
      const fNum = floorIdx + 1;
      const code = (slot: number) => `${fNum}${slot < 10 ? '0' : ''}${slot}`;

      // Realistic GCPSC room roster per floor (slot 0=E0, 1=E1, 2=E2, 3=E3, 4=N2, 5=W0, 6=W1, 7=W2, 8=W3, 9=N1)
      const roomMeta = (
        slot: number,
      ): { kind: RoomKind; tag: string; bn: string; en: string } => {
        if (floorIdx === 0 && slot === 0) return { kind: 'none', tag: 'ADMIN', bn: 'প্রশাসনিক অফিস', en: 'Admin Office' };
        if (floorIdx === 0 && slot === 2) return { kind: 'none', tag: 'CLASS', bn: 'মডেল শ্রেণিকক্ষ', en: 'Showcase Classroom' };
        if (floorIdx === 0 && slot === 5) return { kind: 'office', tag: 'STAFF', bn: 'শিক্ষক কক্ষ', en: "Teachers' Room" };
        if (floorIdx === 1 && slot === 5) return { kind: 'office', tag: 'STUDY', bn: 'স্টাডি ও শিক্ষক কক্ষ', en: 'Study & Staff Room' };
        if (floorIdx === 1 && slot === 0) return { kind: 'library', tag: 'LIBRARY', bn: 'স্কুল লাইব্রেরি', en: 'School Library' };
        if (floorIdx === 2 && slot === 0) return { kind: 'computer_lab', tag: 'ICT', bn: 'আইসিটি ল্যাব', en: 'ICT Lab' };
        if (floorIdx === 3 && slot === 0) return { kind: 'science_lab', tag: 'LAB', bn: 'বিজ্ঞান ল্যাব', en: 'Science Lab' };
        if (floorIdx === 4 && slot === 0) return { kind: 'office', tag: 'SEMINAR', bn: 'সেমিনার কক্ষ', en: 'Seminar Room' };
        if (floorIdx === 2 && slot === 3) return { kind: 'science_lab', tag: 'LAB', bn: 'বিজ্ঞান গবেষণাগার', en: 'Science Lab' };
        if (floorIdx === 3 && slot === 8) return { kind: 'computer_lab', tag: 'ICT', bn: 'কম্পিউটার ল্যাব', en: 'Computer Lab' };
        return { kind: 'classroom', tag: 'CLASS', bn: 'শ্রেণিকক্ষ', en: 'Classroom' };
      };

      // Helper for a clean dual-sided corridor window (dark glass on corridor, backlit frosted inside)
      const addCorridorWin = (
        axis: 'x' | 'z',
        wallCenter: number,
        corrSign: 1 | -1,
        center: number,
        winW: number,
        winH = 1.5,
        cols = 4,
      ) => {
        const wy = by + 1.65;
        const outFace = wallCenter + corrSign * (wt * 0.5 + 0.025);
        const gridFace = wallCenter + corrSign * (wt * 0.5 + 0.058);
        if (axis === 'x') {
          batch.add(mats.windowGlass, outFace, wy, center, 0.04, winH, winW);
          batch.addWindowGrid(mats.whiteAluminum, gridFace, wy, center, winW, winH, cols, 2, 'x', 0.04, 0.05);
          batch.add(mats.whitePlaster, outFace + corrSign * 0.04, by + 0.87, center, 0.14, 0.06, winW + 0.16);
        } else {
          batch.add(mats.windowGlass, center, wy, outFace, winW, winH, 0.04);
          batch.addWindowGrid(mats.whiteAluminum, center, wy, gridFace, winW, winH, cols, 2, 'z', 0.04, 0.05);
          batch.add(mats.whitePlaster, center, by + 0.87, outFace + corrSign * 0.04, winW + 0.16, 0.06, 0.14);
        }
        addInteriorWindow(batch, mats, axis, wallCenter - corrSign * (wt * 0.5), -corrSign as 1 | -1, center, wy, winW, winH, cols, 2);
      };

      const addWingFloor = (x0: number, x1: number, z0: number, z1: number) => {
        const w = Math.max(0.2, x1 - x0 - 0.08);
        const d = Math.max(0.2, z1 - z0 - 0.08);
        addBox(targetGroup, (x0 + x1) * 0.5, slabY, (z0 + z1) * 0.5, w, slabT, d, slabMats, {
          anchorBottom: true,
          worldUV: 1.8,
          castShadow: false,
        });
        // Top floor (L4) crisp white ceiling sheet right beneath the roof slab
        if (floorIdx === EXPANDED_MAIN_FLOORS - 1) {
          batch.add(mats.whiteSoffit, (x0 + x1) * 0.5, by + FLOOR_H - SLAB_T * 0.5, (z0 + z1) * 0.5, w, SLAB_T, d);
        }
      };

      const addOuterWall = (
        axis: 'x' | 'z',
        pos: number,
        uMin: number,
        uMax: number,
        outSign: 1 | -1,
        extMat: THREE.Material = wallMat,
      ) => {
        addSegmentedWall({
          parent: targetGroup,
          batch,
          colliders,
          mats,
          axis,
          pos,
          uMin,
          uMax,
          baseY: by,
          height: FLOOR_H,
          thickness: wt,
          negMat: outSign === -1 ? extMat : mats.classroomWall,
          posMat: outSign === 1 ? extMat : mats.classroomWall,
          openings: [],
          worldUV: 5,
        });
      };

      // --- 1. EAST WING FLOOR SLABS & OUTER WALLS ---
      if (floorIdx === 0) {
        addWingFloor(corrInnerX, outerHalfW, -0.6, adminZBack);
        addWingFloor(corrInnerX, outerHalfW, rs.zMax, -9.6);
        addOuterWall('x', outerHalfW - wt * 0.5, -0.6, adminZBack, 1);
        addOuterWall('x', outerHalfW - wt * 0.5, rs.zMax, -9.6, 1);
      } else {
        addWingFloor(corrInnerX, outerHalfW, rs.zMax, adminZBack);
        addOuterWall('x', outerHalfW - wt * 0.5, rs.zMax, adminZBack, 1);
      }

      // East Wing corridor wall (x = corrInnerX + wt/2 = 10.13)
      const eWallX = corrInnerX + wt * 0.5;
      if (floorIdx === 0) {
        addSegmentedWall({
          parent: targetGroup, batch, colliders, mats, axis: 'x', pos: eWallX, uMin: -0.6, uMax: adminZBack,
          baseY: by, height: FLOOR_H, thickness: wt, negMat: wallMat, posMat: mats.classroomWall,
          openings: [{ center: 0.8, width: 1.4 }], skirtingSide: -1,
        });
        addSegmentedWall({
          parent: targetGroup, batch, colliders, mats, axis: 'x', pos: eWallX, uMin: rs.zMax, uMax: -9.6,
          baseY: by, height: FLOOR_H, thickness: wt, negMat: wallMat, posMat: mats.classroomWall,
          openings: [{ center: -11.1, width: 1.4 }], skirtingSide: -1,
        });
        // Skirting along showcase room corridor edge (skipping z = -2.6..-1.3 doorway)
        batch.add(mats.stairNosing, corrInnerX - 0.015, by + 0.055, -0.95, 0.028, 0.11, 0.7);
        batch.add(mats.stairNosing, corrInnerX - 0.015, by + 0.055, -6.1, 0.028, 0.11, 7.0);
      } else {
        addSegmentedWall({
          parent: targetGroup, batch, colliders, mats, axis: 'x', pos: eWallX, uMin: rs.zMax, uMax: adminZBack,
          baseY: by, height: FLOOR_H, thickness: wt, negMat: wallMat, posMat: mats.classroomWall,
          openings: [
            { center: -11.1, width: 1.4 },
            { center: -1.95, width: 1.3 },
            { center: 0.8, width: 1.4 },
          ],
          skirtingSide: -1,
        });
      }

      // East Wing interior partitions (z = -0.6, -9.6, north stairwell wall z = -19.07, south wall z = 5.8)
      if (floorIdx >= 1) {
        addSegmentedWall({
          parent: targetGroup, batch, colliders, mats, axis: 'z', pos: -0.6, uMin: corrInnerX + wt, uMax: outerHalfW - wt,
          baseY: by, height: FLOOR_H, thickness: pt, negMat: mats.classroomWall, posMat: mats.classroomWall, openings: [], batchSolid: true,
        });
        addSegmentedWall({
          parent: targetGroup, batch, colliders, mats, axis: 'z', pos: -9.6, uMin: corrInnerX + wt, uMax: outerHalfW - wt,
          baseY: by, height: FLOOR_H, thickness: pt, negMat: mats.classroomWall, posMat: mats.classroomWall, openings: [], batchSolid: true,
        });
      }
      addSegmentedWall({
        parent: targetGroup, batch, colliders, mats, axis: 'z', pos: rs.zMax + wt * 0.5, uMin: corrInnerX, uMax: outerHalfW,
        baseY: by, height: FLOOR_H, thickness: wt, negMat: mats.classroomWall, posMat: mats.classroomWall, openings: [], batchSolid: true,
      });
      // South wall of E1 facing Front-East stair landing (x = 10.0..11.3, flush north of 5.8 so stair landing keeps full depth!) & connecting doorway to E0
      const splitZ = adminZBack - wt * 0.5;
      addSegmentedWall({
        parent: targetGroup, batch, colliders, mats, axis: 'z', pos: splitZ, uMin: corrInnerX, uMax: massInnerX,
        baseY: by, height: FLOOR_H, thickness: wt, negMat: mats.classroomWall, posMat: mats.whitePlasterExpanded, openings: [],
      });
      addSegmentedWall({
        parent: targetGroup, batch, colliders, mats, axis: 'z', pos: splitZ, uMin: massInnerX, uMax: outerHalfW - wt,
        baseY: by, height: FLOOR_H, thickness: wt, negMat: mats.classroomWall, posMat: mats.classroomWall,
        openings: [{ center: 13.5, width: 1.5 }], batchSolid: true,
      });

      // East Wing Front Block E0 (L0 reception keeps its glazed front; L1..L4 keeps solid cool-grey sign wall!)
      if (floorIdx >= 1) {
        addWingFloor(massInnerX, outerHalfW, adminZBack, frontZ);
        addOuterWall('x', outerHalfW - wt * 0.5, adminZBack, frontZ, 1, mats.whitePlasterExpanded);
        addOuterWall('x', massInnerX + wt * 0.5, adminZBack, frontZ, -1, mats.whitePlasterExpanded);
        addOuterWall('z', frontZ - wt * 0.5, massInnerX, outerHalfW, 1, mats.whitePlasterExpanded);
        addInteriorWindow(batch, mats, 'x', outerHalfW - wt, -1, 7.6, by + 1.65, 1.8, 1.5, 2, 2);
        addInteriorWindow(batch, mats, 'x', outerHalfW - wt, -1, 9.7, by + 1.65, 1.6, 1.5, 2, 2);
      } else {
        // L0 Admin Reception thin shell colliders (visuals built in section 2 above)
        colliders.push(
          { minX: outerHalfW - 0.3, maxX: outerHalfW + 0.04, minZ: adminZBack, maxZ: frontZ + 0.04, minY: 0, maxY: 3.9 },
          { minX: massInnerX - 0.04, maxX: massInnerX + 0.3, minZ: adminZBack, maxZ: frontZ + 0.04, minY: 0, maxY: 3.9 },
          { minX: massInnerX, maxX: outerHalfW, minZ: frontZ - 0.42, maxZ: frontZ + 0.04, minY: 0, maxY: 3.9 },
        );
      }

      // East Wing windows
      if (floorIdx >= 1) addCorridorWin('x', eWallX, -1, 3.6, 2.5, 1.45, 3);
      if (floorIdx >= 1) addCorridorWin('x', eWallX, -1, -6.0, 3.8, 1.5, 4);
      addCorridorWin('x', eWallX, -1, -15.4, 4.0, 1.5, 4);
      addInteriorWindow(batch, mats, 'x', outerHalfW - wt, -1, 2.6, by + 1.65, 2.8, 1.55, 3, 2);
      if (floorIdx >= 1) {
        addInteriorWindow(batch, mats, 'x', outerHalfW - wt, -1, -3.4, by + 1.65, 2.3, 1.55, 3, 2);
        addInteriorWindow(batch, mats, 'x', outerHalfW - wt, -1, -6.8, by + 1.65, 2.3, 1.55, 3, 2);
      }
      addInteriorWindow(batch, mats, 'x', outerHalfW - wt, -1, -12.6, by + 1.65, 2.4, 1.55, 3, 2);
      addInteriorWindow(batch, mats, 'x', outerHalfW - wt, -1, -16.4, by + 1.65, 2.4, 1.55, 3, 2);

      // Register & furnish E0, E1, E2, E3
      const eRooms: {
        slot: number; x0: number; x1: number; z0: number; z1: number;
        axis: 'x' | 'z'; dPos: number; dCenter: number; dW: number; into: 1 | -1; hinge: -1 | 1;
        board: 'n' | 's' | 'e' | 'w'; skipDoor?: boolean;
      }[] = [
        { slot: 0, x0: massInnerX, x1: outerHalfW, z0: adminZBack, z1: frontZ, axis: 'z', dPos: splitZ, dCenter: 13.5, dW: 1.5, into: 1, hinge: -1, board: 's' },
        { slot: 1, x0: corrInnerX, x1: outerHalfW, z0: -0.6, z1: adminZBack, axis: 'x', dPos: eWallX, dCenter: 0.8, dW: 1.4, into: 1, hinge: -1, board: 'n' },
        { slot: 2, x0: corrInnerX, x1: outerHalfW, z0: -9.6, z1: -0.6, axis: 'x', dPos: eWallX, dCenter: -1.95, dW: 1.3, into: 1, hinge: 1, board: 'n', skipDoor: floorIdx === 0 },
        { slot: 3, x0: corrInnerX, x1: outerHalfW, z0: rs.zMax, z1: -9.6, axis: 'x', dPos: eWallX, dCenter: -11.1, dW: 1.4, into: 1, hinge: 1, board: 'n' },
      ];
      for (const r of eRooms) {
        const meta = roomMeta(r.slot);
        const c = code(r.slot);
        const id = `school_${c}`;
        walkSurfaces.push({ minX: r.x0 + 0.08, maxX: r.x1 - 0.08, minZ: r.z0 + 0.08, maxZ: r.z1 - 0.08, yStart: walkY });
        if (!r.skipDoor) {
          addDoorFrame(batch, mats, r.axis, r.dPos, r.dCenter, r.dW, by, wt, -r.into as 1 | -1, 2.22, false);
          classrooms.registerAutoDoor({ axis: r.axis, pos: r.dPos, center: r.dCenter, width: r.dW, intoSign: r.into, hingeEnd: r.hinge }, walkY, colliders, walkSurfaces);
        }
        classrooms.registerPlaque({
          code: c, tag: meta.tag, axis: r.axis,
          facePos: r.dPos - r.into * (wt * 0.5), normalSign: -r.into as 1 | -1,
          center: r.dCenter, y: by + (r.slot === 0 ? 2.48 : 2.52),
        });
        classrooms.registerRoom({
          id, code: c, tag: meta.tag, building: 'school', floor: floorIdx,
          label: { bn: meta.bn, en: meta.en },
          minX: r.x0, maxX: r.x1, minZ: r.z0, maxZ: r.z1, floorY: walkY,
          entryX: r.axis === 'x' ? r.dPos : r.dCenter,
          entryZ: r.axis === 'z' ? r.dPos : r.dCenter,
        });
        furnishRoom(batch, mats, {
          minX: r.x0 + wt, maxX: r.x1 - wt, minZ: r.z0 + wt, maxZ: r.z1 - wt,
          floorY: walkY, ceilY, building: 'school', kind: meta.kind, boardWall: r.board,
          doorX: r.axis === 'x' ? r.dPos + r.into * 0.45 : r.dCenter,
          doorZ: r.axis === 'z' ? r.dPos + r.into * 0.45 : r.dCenter,
        });
      }

      // --- 2. WEST WING FLOOR SLABS & OUTER WALLS ---
      addWingFloor(-outerHalfW, -corrInnerX, rs.zMax, adminZBack);
      addOuterWall('x', -outerHalfW + wt * 0.5, rs.zMax, adminZBack, -1);
      const wWallX = -corrInnerX - wt * 0.5;
      addSegmentedWall({
        parent: targetGroup, batch, colliders, mats, axis: 'x', pos: wWallX, uMin: rs.zMax, uMax: adminZBack,
        baseY: by, height: FLOOR_H, thickness: wt, negMat: mats.classroomWall, posMat: wallMat,
        openings: [
          { center: -11.1, width: 1.4 },
          { center: -1.95, width: 1.3 },
          { center: 0.8, width: 1.4 },
        ],
        skirtingSide: 1,
      });
      // West Wing interior partitions
      addSegmentedWall({
        parent: targetGroup, batch, colliders, mats, axis: 'z', pos: -0.6, uMin: -outerHalfW + wt, uMax: -corrInnerX - wt,
        baseY: by, height: FLOOR_H, thickness: pt, negMat: mats.classroomWall, posMat: mats.classroomWall, openings: [], batchSolid: true,
      });
      addSegmentedWall({
        parent: targetGroup, batch, colliders, mats, axis: 'z', pos: -9.6, uMin: -outerHalfW + wt, uMax: -corrInnerX - wt,
        baseY: by, height: FLOOR_H, thickness: pt, negMat: mats.classroomWall, posMat: mats.classroomWall, openings: [], batchSolid: true,
      });
      addSegmentedWall({
        parent: targetGroup, batch, colliders, mats, axis: 'z', pos: rs.zMax + wt * 0.5, uMin: -outerHalfW, uMax: -corrInnerX,
        baseY: by, height: FLOOR_H, thickness: wt, negMat: mats.classroomWall, posMat: mats.classroomWall, openings: [], batchSolid: true,
      });
      // South wall of W1 (x = -11.3..-10.0 faces front-west veranda, x = -21.2..-11.3 borders W0)
      addSegmentedWall({
        parent: targetGroup, batch, colliders, mats, axis: 'z', pos: splitZ, uMin: -massInnerX, uMax: -corrInnerX,
        baseY: by, height: FLOOR_H, thickness: wt, negMat: mats.classroomWall, posMat: wallMat, openings: [],
      });
      addSegmentedWall({
        parent: targetGroup, batch, colliders, mats, axis: 'z', pos: splitZ, uMin: -outerHalfW, uMax: -massInnerX,
        baseY: by, height: FLOOR_H, thickness: wt, negMat: mats.classroomWall, posMat: mats.classroomWall, openings: [], batchSolid: true,
      });

      // West Wing Front Block W0 (preserves L0 4 recessed windows, L1 recessed loggia, and L2..L4 dark vertical slot!)
      const w0XMin = floorIdx >= 2 ? -19.3 : -outerHalfW;
      const w0ZMax = floorIdx === 1 ? frontZ - 2.2 : frontZ; // 9.0 on L1, 11.2 otherwise
      const w0DoorZ = floorIdx === 1 ? 7.25 : 8.95;
      addWingFloor(w0XMin, -massInnerX, adminZBack, w0ZMax);
      if (floorIdx === 0) {
        // Seal ceiling of Room 105 beneath the L1 solid front-left corner (inset from outer plaster walls)
        batch.add(mats.whiteSoffit, (-outerHalfW + 0.08 + leftLoggiaXMin) * 0.5, by + FLOOR_H - SLAB_T * 0.5, (frontZ - 0.08 + (frontZ - 2.2)) * 0.5, leftLoggiaXMin - (-outerHalfW + 0.08), SLAB_T, 2.12);
      } else if (floorIdx === 1) {
        // Seal ceiling of Room 205 beneath the L2 far-left dark vertical slot (inset from outer plaster walls)
        batch.add(mats.whiteSoffit, (-outerHalfW + 0.08 + -19.3) * 0.5, by + FLOOR_H - SLAB_T * 0.5, (adminZBack + w0ZMax) * 0.5, 1.82, SLAB_T, w0ZMax - adminZBack - 0.08);
      }
      addOuterWall('x', w0XMin + wt * 0.5, adminZBack, w0ZMax, -1);
      addOuterWall('z', w0ZMax - wt * 0.5, w0XMin, -massInnerX, 1);
      addSegmentedWall({
        parent: targetGroup, batch, colliders, mats, axis: 'x', pos: -massInnerX - wt * 0.5, uMin: adminZBack, uMax: w0ZMax,
        baseY: by, height: FLOOR_H, thickness: wt, negMat: mats.classroomWall, posMat: wallMat,
        openings: [{ center: w0DoorZ, width: 1.4 }], skirtingSide: 1,
      });
      // Backlit interior windows inside W0 (keeps outer Photo 2 silhouette untouched)
      addInteriorWindow(batch, mats, 'z', w0ZMax - wt, -1, (w0XMin - massInnerX) * 0.5 - 1.6, by + 1.65, 2.0, 1.5, 2, 2);
      addInteriorWindow(batch, mats, 'z', w0ZMax - wt, -1, (w0XMin - massInnerX) * 0.5 + 1.6, by + 1.65, 2.0, 1.5, 2, 2);

      // West Wing windows
      if (floorIdx >= 1) addCorridorWin('x', wWallX, 1, 3.6, 2.5, 1.45, 3);
      addCorridorWin('x', wWallX, 1, -6.0, 3.8, 1.5, 4);
      addCorridorWin('x', wWallX, 1, -15.4, 4.0, 1.5, 4);
      addInteriorWindow(batch, mats, 'x', -outerHalfW + wt, 1, 2.6, by + 1.65, 2.8, 1.55, 3, 2);
      addInteriorWindow(batch, mats, 'x', -outerHalfW + wt, 1, -3.4, by + 1.65, 2.3, 1.55, 3, 2);
      addInteriorWindow(batch, mats, 'x', -outerHalfW + wt, 1, -6.8, by + 1.65, 2.3, 1.55, 3, 2);
      addInteriorWindow(batch, mats, 'x', -outerHalfW + wt, 1, -12.6, by + 1.65, 2.4, 1.55, 3, 2);
      addInteriorWindow(batch, mats, 'x', -outerHalfW + wt, 1, -16.4, by + 1.65, 2.4, 1.55, 3, 2);

      // Register & furnish W0, W1, W2, W3
      const wRooms: {
        slot: number; x0: number; x1: number; z0: number; z1: number;
        dPos: number; dCenter: number; dW: number; hinge: -1 | 1; board: 'n' | 'w';
      }[] = [
        { slot: 5, x0: w0XMin, x1: -massInnerX, z0: adminZBack, z1: w0ZMax, dPos: -massInnerX - wt * 0.5, dCenter: w0DoorZ, dW: 1.4, hinge: -1, board: 'w' },
        { slot: 6, x0: -outerHalfW, x1: -corrInnerX, z0: -0.6, z1: adminZBack, dPos: wWallX, dCenter: 0.8, dW: 1.4, hinge: -1, board: 'n' },
        { slot: 7, x0: -outerHalfW, x1: -corrInnerX, z0: -9.6, z1: -0.6, dPos: wWallX, dCenter: -1.95, dW: 1.3, hinge: 1, board: 'n' },
        { slot: 8, x0: -outerHalfW, x1: -corrInnerX, z0: rs.zMax, z1: -9.6, dPos: wWallX, dCenter: -11.1, dW: 1.4, hinge: 1, board: 'n' },
      ];
      for (const r of wRooms) {
        const meta = roomMeta(r.slot);
        const c = code(r.slot);
        walkSurfaces.push({ minX: r.x0 + 0.08, maxX: r.x1 - 0.08, minZ: r.z0 + 0.08, maxZ: r.z1 - 0.08, yStart: walkY });
        addDoorFrame(batch, mats, 'x', r.dPos, r.dCenter, r.dW, by, wt, 1, 2.22, false);
        classrooms.registerAutoDoor({ axis: 'x', pos: r.dPos, center: r.dCenter, width: r.dW, intoSign: -1, hingeEnd: r.hinge }, walkY, colliders, walkSurfaces);
        classrooms.registerPlaque({
          code: c, tag: meta.tag, axis: 'x',
          facePos: r.dPos + wt * 0.5, normalSign: 1, center: r.dCenter, y: by + 2.52,
        });
        classrooms.registerRoom({
          id: `school_${c}`, code: c, tag: meta.tag, building: 'school', floor: floorIdx,
          label: { bn: meta.bn, en: meta.en },
          minX: r.x0, maxX: r.x1, minZ: r.z0, maxZ: r.z1, floorY: walkY,
          entryX: r.dPos, entryZ: r.dCenter,
        });
        furnishRoom(batch, mats, {
          minX: r.x0 + wt, maxX: r.x1 - wt, minZ: r.z0 + wt, maxZ: r.z1 - wt,
          floorY: walkY, ceilY, building: 'school', kind: meta.kind, boardWall: r.board,
          doorX: r.dPos - 0.45, doorZ: r.dCenter,
        });
      }

      // --- 3. REAR CONNECTING WING (N1 West & N2 East) ---
      addWingFloor(-corrInnerX, corrInnerX, rearZ, corrNorthZ);
      addOuterWall('z', rearZ + wt * 0.5, -corrInnerX, corrInnerX, -1);
      addSegmentedWall({
        parent: targetGroup, batch, colliders, mats, axis: 'x', pos: -corrInnerX + wt * 0.5, uMin: rearZ, uMax: corrNorthZ,
        baseY: by, height: FLOOR_H, thickness: wt, negMat: mats.classroomWall, posMat: mats.classroomWall, openings: [], batchSolid: true,
      });
      addSegmentedWall({
        parent: targetGroup, batch, colliders, mats, axis: 'x', pos: corrInnerX - wt * 0.5, uMin: rearZ, uMax: corrNorthZ,
        baseY: by, height: FLOOR_H, thickness: wt, negMat: mats.classroomWall, posMat: mats.classroomWall, openings: [], batchSolid: true,
      });
      addSegmentedWall({
        parent: targetGroup, batch, colliders, mats, axis: 'x', pos: 0, uMin: rearZ + wt, uMax: corrNorthZ - wt,
        baseY: by, height: FLOOR_H, thickness: pt, negMat: mats.classroomWall, posMat: mats.classroomWall, openings: [], batchSolid: true,
      });
      const rWallZ = corrNorthZ - wt * 0.5;
      addSegmentedWall({
        parent: targetGroup, batch, colliders, mats, axis: 'z', pos: rWallZ, uMin: -corrInnerX, uMax: corrInnerX,
        baseY: by, height: FLOOR_H, thickness: wt, negMat: mats.classroomWall, posMat: wallMat,
        openings: [
          { center: -1.35, width: 1.4 },
          { center: 1.35, width: 1.4 },
        ],
        skirtingSide: 1,
      });
      // Symmetrical corridor windows (leaving signRW / signRE at x = ±8.2 unobstructed!) + north backlit windows
      addCorridorWin('z', rWallZ, 1, -4.9, 4.2, 1.6, 5);
      addCorridorWin('z', rWallZ, 1, 4.9, 4.2, 1.6, 5);
      addInteriorWindow(batch, mats, 'z', rearZ + wt, 1, -6.4, by + 1.65, 2.5, 1.55, 3, 2);
      addInteriorWindow(batch, mats, 'z', rearZ + wt, 1, -2.8, by + 1.65, 2.2, 1.55, 3, 2);
      addInteriorWindow(batch, mats, 'z', rearZ + wt, 1, 2.8, by + 1.65, 2.2, 1.55, 3, 2);
      addInteriorWindow(batch, mats, 'z', rearZ + wt, 1, 6.4, by + 1.65, 2.5, 1.55, 3, 2);

      const nRooms: { slot: number; x0: number; x1: number; dCenter: number; hinge: -1 | 1; board: 'w' | 'e' }[] = [
        { slot: 9, x0: -corrInnerX, x1: 0, dCenter: -1.35, hinge: 1, board: 'w' },
        { slot: 4, x0: 0, x1: corrInnerX, dCenter: 1.35, hinge: -1, board: 'e' },
      ];
      for (const r of nRooms) {
        const meta = roomMeta(r.slot);
        const c = code(r.slot);
        walkSurfaces.push({ minX: r.x0 + 0.08, maxX: r.x1 - 0.08, minZ: rearZ + 0.08, maxZ: corrNorthZ - 0.08, yStart: walkY });
        addDoorFrame(batch, mats, 'z', rWallZ, r.dCenter, 1.4, by, wt, 1, 2.22, false);
        classrooms.registerAutoDoor({ axis: 'z', pos: rWallZ, center: r.dCenter, width: 1.4, intoSign: -1, hingeEnd: r.hinge }, walkY, colliders, walkSurfaces);
        classrooms.registerPlaque({
          code: c, tag: meta.tag, axis: 'z',
          facePos: rWallZ + wt * 0.5, normalSign: 1, center: r.dCenter, y: by + 2.52,
        });
        classrooms.registerRoom({
          id: `school_${c}`, code: c, tag: meta.tag, building: 'school', floor: floorIdx,
          label: { bn: meta.bn, en: meta.en },
          minX: r.x0, maxX: r.x1, minZ: rearZ, maxZ: corrNorthZ, floorY: walkY,
          entryX: r.dCenter, entryZ: rWallZ,
        });
        furnishRoom(batch, mats, {
          minX: r.x0 + wt, maxX: r.x1 - wt, minZ: rearZ + wt, maxZ: corrNorthZ - wt,
          floorY: walkY, ceilY, building: 'school', kind: meta.kind, boardWall: r.board,
          doorX: r.dCenter, doorZ: rWallZ - 0.45,
        });
      }
    }

    // Crisp architectural portal surround & dark granite skirting along both open Rear stairwell entrances
    [1, -1].forEach((s) => {
      const ex = s * corrInnerX;
      batch.add(mats.whitePlaster, ex, by + FLOOR_H - 0.42, (rs.zMax + corrNorthZ) * 0.5, 0.28, 0.22, corridorW);
      batch.add(mats.darkAluminum, ex - s * 0.04, by + 1.38, rs.zMax - 0.05, 0.08, 2.76, 0.08);
      batch.add(mats.darkAluminum, ex - s * 0.04, by + 1.38, corrNorthZ + 0.05, 0.08, 2.76, 0.08);
      batch.add(mats.darkAluminum, ex - s * 0.04, by + 2.76, (rs.zMax + corrNorthZ) * 0.5, 0.08, 0.08, corridorW);
    });

    // --- Inner Stacked Front Veranda Corner Piers & Columns with Base Plinth & Capital Collars ---
    const colS = 0.56;
    const addCol = (cx: number, cz: number, sx = colS, sz = colS, colMat: THREE.Material = wallMat) => {
      addBox(targetGroup, cx, by, cz, sx, FLOOR_H, sz, colMat, { anchorBottom: true });
      batch.add(mats.plinthConcrete, cx, by + 0.07, cz, sx + 0.08, 0.14, sz + 0.08);
      batch.add(mats.plinthConcrete, cx, by + FLOOR_H - 0.55, cz, sx + 0.08, 0.12, sz + 0.08);
    };

    // Right veranda corner piers (x = 7.4..11.3, z = 11.2 — unified cool-grey ground-to-roof)
    addCol(courtHalfW + colS * 0.5, frontZ - colS * 0.5, colS, colS, mats.whitePlasterExpanded);
    addCol(massInnerX - colS * 0.5, frontZ - colS * 0.5, 0.52, 0.52, mats.whitePlasterExpanded);
    // Left veranda corner piers
    addCol(-(courtHalfW + colS * 0.5), frontZ - colS * 0.5);
    addCol(-(massInnerX - colS * 0.5), frontZ - colS * 0.5, 0.52, 0.52);

    // Deep lintel beam & side recessed door inside front verandas (right side kept clean for Front-East staircase!)
    const vCZ = (frontZ + bridgeFrontZ) * 0.5;
    addBox(targetGroup, courtHalfW + verandaW * 0.5, by + FLOOR_H - 0.55, frontZ - 0.26, verandaW, 0.55, 0.42, mats.whitePlasterExpanded, { anchorBottom: true });
    addBox(targetGroup, -(courtHalfW + verandaW * 0.5), by + FLOOR_H - 0.55, frontZ - 0.26, verandaW, 0.55, 0.42, wallMat, { anchorBottom: true });
    // Left veranda side door + dark transom shadow band (classic only; active edition uses real auto-opening W0 door!)
    if (!isActiveEdition) {
      addBox(targetGroup, -(massInnerX - 0.04), by, vCZ + 0.6, 0.1, 2.25, 1.1, mats.woodDoor, { anchorBottom: true });
      batch.add(mats.steelSilver, -(massInnerX - 0.1), by + 1.04, vCZ + 0.22, 0.04, 0.04, 0.15);
      addBox(targetGroup, -(massInnerX - 0.06), by + FLOOR_H - 0.9, vCZ, 0.14, 0.36, 4.4, mats.darkRecess, { anchorBottom: true });
    }

    // Front veranda horizontal cream tubular railings (right veranda L1+ guarded by mid-landing stair railings!)
    if (floorIdx >= 1) {
      batch.addHorizontalRailing(mats.creamRailing, -massInnerX + 0.48, frontZ + 0.04, -courtHalfW - 0.52, frontZ + 0.04, by, BALCONY_RAIL_H, 4, 1.35);
      // Inner courtyard-facing railings of front projecting verandas
      batch.addBalusterRailing(mats.creamRailing, courtHalfW + 0.22, frontZ - 0.55, courtHalfW + 0.22, bridgeFrontZ + 0.2, by, BALCONY_RAIL_H, 0.24);
      batch.addBalusterRailing(mats.creamRailing, -courtHalfW - 0.22, frontZ - 0.55, -courtHalfW - 0.22, bridgeFrontZ + 0.2, by, BALCONY_RAIL_H, 0.24);
      // Safety balustrade closing the courtyard bridge-bay span on non-skybridge floors (L1 & L4)
      if (floorIdx === 1 || floorIdx === 4) {
        batch.addBalusterRailing(mats.creamRailing, courtHalfW + 0.22, bridgeFrontZ - 0.24, courtHalfW + 0.22, bridgeBackZ + 0.24, by, BALCONY_RAIL_H, 0.25);
        batch.addBalusterRailing(mats.creamRailing, -courtHalfW - 0.22, bridgeFrontZ - 0.24, -courtHalfW - 0.22, bridgeBackZ + 0.24, by, BALCONY_RAIL_H, 0.25);
      }
      // Small terracotta potted shrub decorating the front-left viewing veranda corner
      batch.add(mats.terracottaPot, -10.75, by + 0.22, frontZ - 0.85, 0.52, 0.44, 0.52);
      batch.add(mats.hedge, -10.75, by + 0.62, frontZ - 0.85, 0.48, 0.42, 0.48);
    } else {
      // Ground-floor low veranda front guardrails (Photo 3!)
      batch.addBalusterRailing(mats.creamRailing, courtHalfW + 0.6, frontZ - 0.1, massInnerX - 0.5, frontZ - 0.1, by, 0.78, 0.26);
      batch.addBalusterRailing(mats.creamRailing, -massInnerX + 0.5, frontZ - 0.1, -courtHalfW - 0.6, frontZ - 0.1, by, 0.78, 0.26);
    }

    // --- Courtyard Wrap-Around Columns, Beams, Transverse Ceiling Ribs & Railings ---
    const colZs = [bridgeFrontZ, bridgeBackZ, -2.4, -6.6, -10.8, -15.0, courtBackZ];
    for (const cz of colZs) {
      addCol(courtHalfW + 0.26, cz, 0.48, 0.48);
      addCol(-(courtHalfW + 0.26), cz, 0.48, 0.48);
      // Transverse overhead concrete ceiling rib beams across east & west corridors
      batch.add(mats.whitePlaster, courtHalfW + corridorW * 0.5, by + FLOOR_H - 0.44, cz, corridorW, 0.22, 0.28);
      batch.add(mats.whitePlaster, -(courtHalfW + corridorW * 0.5), by + FLOOR_H - 0.44, cz, corridorW, 0.22, 0.28);
    }
    // Rear wing courtyard center dividing column + quarter columns & ceiling ribs
    addCol(0, courtBackZ + 0.24, 0.72, 0.56);
    addCol(-3.7, courtBackZ + 0.24, 0.42, 0.42);
    addCol(3.7, courtBackZ + 0.24, 0.42, 0.42);
    [-3.7, 0, 3.7].forEach((rx) => {
      batch.add(mats.whitePlaster, rx, by + FLOOR_H - 0.44, courtBackZ - corridorW * 0.5, 0.28, 0.22, corridorW);
    });

    // Overhead lintel beams along courtyard edge
    const cLen = frontZ - courtBackZ;
    const cCZ = (frontZ + courtBackZ) * 0.5;
    addBox(targetGroup, courtHalfW + 0.26, by + FLOOR_H - 0.48, cCZ, 0.44, 0.48, cLen, wallMat, { anchorBottom: true });
    addBox(targetGroup, -(courtHalfW + 0.26), by + FLOOR_H - 0.48, cCZ, 0.44, 0.48, cLen, wallMat, { anchorBottom: true });
    addBox(targetGroup, 0, by + FLOOR_H - 0.48, courtBackZ + 0.24, courtHalfW * 2, 0.48, 0.44, wallMat, { anchorBottom: true });

    // Courtyard corridor vertical-baluster cream railings on L1+ (exact match to Photo 3!)
    if (floorIdx >= 1) {
      batch.addBalusterRailing(mats.creamRailing, courtHalfW + 0.22, bridgeBackZ - 0.24, courtHalfW + 0.22, courtBackZ + 0.24, by, BALCONY_RAIL_H, 0.25);
      batch.addBalusterRailing(mats.creamRailing, -courtHalfW - 0.22, bridgeBackZ - 0.24, -courtHalfW - 0.22, courtBackZ + 0.24, by, BALCONY_RAIL_H, 0.25);
      batch.addBalusterRailing(mats.creamRailing, -courtHalfW + 0.24, courtBackZ + 0.22, courtHalfW - 0.24, courtBackZ + 0.22, by, BALCONY_RAIL_H, 0.25);
    }

    // Courtyard-facing classroom doors, windows & skirting (classic only; active edition places perforated real doorways above!)
    const rearFaceZ = courtBackZ - corridorW;
    if (!isActiveEdition) {
      addCourtyardWindowWall(targetGroup, batch, mats, corrInnerX, courtBackZ, adminZBack, by, -1, undefined, false);
      addCourtyardWindowWall(targetGroup, batch, mats, -corrInnerX, courtBackZ, adminZBack, by, 1, undefined, false);
      const skirtY = by + 0.055;
      const westSkirtLen = adminZBack - courtBackZ;
      batch.add(mats.stairNosing, -corrInnerX + 0.02, skirtY, courtBackZ + westSkirtLen * 0.5, 0.03, 0.11, westSkirtLen);
      batch.add(mats.stairNosing, corrInnerX - 0.02, skirtY, courtBackZ + westSkirtLen * 0.5, 0.03, 0.11, westSkirtLen);
      batch.add(mats.stairNosing, 0, skirtY, corrNorthZ + 0.02, corrInnerX * 2, 0.11, 0.03);
      [-3.75, 3.75].forEach((rx) => {
        addBox(targetGroup, rx, by + 1.65, rearFaceZ + 0.08, 6.2, 1.85, 0.08, mats.windowGlass, {
          castShadow: false,
          receiveShadow: false,
        });
        batch.addWindowGrid(mats.whiteAluminum, rx, by + 1.65, rearFaceZ + 0.13, 6.2, 1.85, 7, 2, 'z', 0.045, 0.06);
      });
    }
    const signRE = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.37), mats.stairsRight);
    signRE.position.set(8.2, by + 2.42, rearFaceZ + 0.1);
    targetGroup.add(signRE);
    const signRW = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.37), mats.stairsLeft);
    signRW.position.set(-8.2, by + 2.42, rearFaceZ + 0.1);
    targetGroup.add(signRW);

    // Outer exterior windows (East +X, West -X, North -Z) so 360° orbit looks completely finished!
    addOuterFacadeWindowsZ(
      targetGroup,
      batch,
      mats,
      outerHalfW,
      rearZ + 1.4,
      frontZ - 6.0,
      by,
      1,
      floorIdx === 0 ? [-9.6, -0.6] : undefined,
    );
    addOuterFacadeWindowsZ(targetGroup, batch, mats, -outerHalfW, rearZ + 1.4, frontZ - 7.8, by, -1);
    addOuterFacadeWindowsX(targetGroup, batch, mats, rearZ, -outerHalfW + 1.6, outerHalfW - 1.6, by, -1);

    // Subtle exterior AC condenser units on outer east facade (L0..L2)
    if (floorIdx <= 2) {
      [2.2, -13.0].forEach((az) => {
        batch.add(mats.whiteAluminum, outerHalfW + 0.18, by + 0.85, az, 0.32, 0.56, 0.78);
        batch.add(mats.acGrille, outerHalfW + 0.35, by + 0.85, az + 0.1, 0.02, 0.42, 0.42);
        batch.add(mats.steelDark, outerHalfW + 0.14, by + 0.54, az - 0.28, 0.28, 0.05, 0.05);
        batch.add(mats.steelDark, outerHalfW + 0.14, by + 0.54, az + 0.28, 0.28, 0.05, 0.05);
      });
    }

    // Subtle horizontal exterior slab drip-band on outer sides & rear
    if (floorIdx > 0) {
      batch.add(mats.whitePlaster, outerHalfW + 0.08, by - 0.08, wingCZ - 2.6, 0.16, 0.16, wingDepth - 5.2);
      batch.add(mats.whitePlaster, -outerHalfW - 0.08, by - 0.08, wingCZ - 3.6, 0.16, 0.16, wingDepth - 7.2);
      batch.add(mats.whitePlaster, 0, by - 0.08, rearZ - 0.08, outerHalfW * 2 + 0.2, 0.16, 0.16);
    }

    // Warm corridor ceiling tube lamps (glow in evening mode!)
    for (let lz = bridgeBackZ - 2.0; lz >= courtBackZ + 1.0; lz -= 4.8) {
      batch.add(mats.classroomLamp, courtHalfW + corridorW * 0.5, by + FLOOR_H - 0.38, lz, 0.14, 0.04, 1.15);
      batch.add(mats.classroomLamp, -(courtHalfW + corridorW * 0.5), by + FLOOR_H - 0.38, lz, 0.14, 0.04, 1.15);
    }
    batch.add(mats.classroomLamp, -3.5, by + FLOOR_H - 0.38, courtBackZ - corridorW * 0.5, 1.2, 0.04, 0.14);
    batch.add(mats.classroomLamp, 3.5, by + FLOOR_H - 0.38, courtBackZ - corridorW * 0.5, 1.2, 0.04, 0.14);

    // Register upper-floor walkable corridor & veranda WalkSurfaces (exact cutout over Front-East stair shaft!)
    if (isActiveEdition && floorIdx >= 1) {
      walkSurfaces.push(
        { minX: 7.48, maxX: 10.05, minZ: corrNorthZ, maxZ: fe.zFlightStart + 0.07, yStart: by },
        { minX: 10.0, maxX: 11.28, minZ: fe.zLandingStart - 0.05, maxZ: fe.zFlightStart + 0.07, yStart: by },
        { minX: -10.05, maxX: -7.48, minZ: corrNorthZ, maxZ: frontZ - 0.15, yStart: by },
        { minX: -11.25, maxX: -10.0, minZ: adminZBack - 0.05, maxZ: frontZ - 0.15, yStart: by },
        { minX: -7.55, maxX: 7.55, minZ: corrNorthZ, maxZ: courtBackZ - 0.12, yStart: by },
      );
    }
  };

  // Build shared lower floors L0, L1 (and L2 base courtyard — front left wing differs between Classic & Expanded)
  buildQuadrangleStory(sharedGroup, sharedBatch, 0, mats.whitePlaster, false);
  buildQuadrangleStory(sharedGroup, sharedBatch, 1, mats.whitePlaster, false);

  // Build furnished walk-in showcase classroom on Right Wing Ground Floor
  buildShowcaseClassroom(sharedGroup, sharedBatch, mats, ceilingFans);

  // =========================================================================
  // 6. CLASSIC 3-STORY EDITION (Matches Photo 1 & Photo 3 EXACTLY!)
  // =========================================================================
  const y2 = floorBaseY(2);
  buildQuadrangleStory(classicGroup, classicBatch, 2, mats.whitePlaster, false);

  // Classic Left Wing L2 front stepped box (with iconic 2.35m far-left corner notch from Photo 1!)
  const frontNarrowW = massOuterW - leftNotchW; // 7.55
  const frontNarrowCX = -massInnerX - frontNarrowW * 0.5; // -15.075
  addBox(classicGroup, frontNarrowCX, y2, (frontZ + adminZBack) * 0.5, frontNarrowW, FLOOR_H, adminDepth, mats.whitePlaster, {
    anchorBottom: true,
    worldUV: 5,
  });
  // Fill subtle L2 side return behind notch if needed (adminZBack = 5.8, notchStartZ = 3.8)
  addBox(classicGroup, -outerHalfW + leftNotchW * 0.5, y2 - 0.1, (frontZ + adminZBack) * 0.5, leftNotchW, 0.52, adminDepth, mats.whitePlaster, {
    anchorBottom: true,
  });
  // Classic Left Wing L2 slight setback recess box matching Photo 1 silhouette
  addBox(classicGroup, -outerHalfW + leftNotchW * 0.5, y2 + 0.42, adminZBack + 0.14, leftNotchW, FLOOR_H - 0.42, 0.28, mats.whitePlaster, {
    anchorBottom: true,
  });

  // Classic Skybridge on L2 with warm GOLDEN-OCHRE fascia & rooftop railing (Photo 1 & 3!)
  addSkybridgeLevel(classicGroup, classicBatch, mats, y2, {
    spandrelBottomY: 6.45,
    fasciaMat: mats.ochreFascia,
    spandrelMat: mats.whitePlaster,
    fasciaTopY: y2 + FLOOR_H + 0.42, // 11.12 (just below wing parapet 11.26)
    addRoof: true,
    addRoofRail: true,
  });

  // Iconic Classic Raised Architectural Nameplate: GAZIPUR CANTONMENT PUBLIC SCHOOL AND COLLEGE (Photo 3!)
  // Exact 1.49:1 aspect ratio matching 1024x688 procedural sign texture (zero letter stretching)
  const signW = 8.94;
  const signH = 6.0;
  const signX = massCX + 0.15;
  const signY = 7.75;
  const signPanel = new THREE.Mesh(new THREE.BoxGeometry(signW, signH, 0.09), mats.signClassic);
  signPanel.position.set(signX, signY, frontZ + 0.045);
  signPanel.castShadow = false;
  signPanel.receiveShadow = true;
  classicGroup.add(signPanel);

  // Classic 3-story roof deck, parapets, tubular steel railings, stair mumties & water tanks
  addRooftopAssembly(classicGroup, classicBatch, mats, floorBaseY(CLASSIC_FLOORS), mats.whitePlaster, true);

  // =========================================================================
  // 7. EXPANDED 5-STORY EDITION (Matches Photo 2!)
  // =========================================================================
  // L2, L3, L4 quadrangle in cool-grey-white architectural plaster (matching Photo 2's vertical extension)
  buildQuadrangleStory(expandedGroup, expandedBatch, 2, mats.whitePlasterExpanded, true);
  buildQuadrangleStory(expandedGroup, expandedBatch, 3, mats.whitePlasterExpanded, true);
  buildQuadrangleStory(expandedGroup, expandedBatch, 4, mats.whitePlasterExpanded, true);

  // Build all 4 fully walkable, richly detailed staircases (Front-East L0->L4, Rear-East/West L0->L5 roof, & 5F->6F roof connector!)
  buildCampusStaircases(expandedGroup, expandedBatch, mats, colliders, walkSurfaces);

  // Expanded Left Wing L2-L4 front solid mass + far-left dark recessed vertical balcony/stair slot (Photo 2!)
  const slotW = 1.9;
  const expLeftSolidW = massOuterW - slotW; // 8.0
  const expLeftSolidCX = -massInnerX - expLeftSolidW * 0.5;
  for (let f = 2; f < EXPANDED_MAIN_FLOORS; f++) {
    const by = floorBaseY(f);
    // (Hollow walkable W0 room occupies x = -19.3..-11.3 inside buildQuadrangleStory above!)
    // Crisp subtle horizontal slab groove
    addBox(expandedGroup, expLeftSolidCX, by - 0.04, frontZ + 0.03, expLeftSolidW + 0.08, 0.09, 0.08, mats.plinthConcrete);
    // Dark recessed vertical slot on far left (-21.2 to -19.3)
    addBox(expandedGroup, -outerHalfW + slotW * 0.5, by, frontZ - 1.4, slotW, FLOOR_H, adminDepth - 1.4, mats.darkRecess, {
      anchorBottom: true,
    });
    addBox(expandedGroup, -outerHalfW + slotW * 0.5, by, frontZ - 0.16, slotW, 0.28, 0.32, mats.whitePlasterExpanded, {
      anchorBottom: true,
    });
    expandedBatch.addHorizontalRailing(
      mats.darkAluminum,
      -outerHalfW + 0.1,
      frontZ - 0.1,
      -outerHalfW + slotW - 0.1,
      frontZ - 0.1,
      by + 0.28,
      0.85,
      3,
      1.0,
    );
  }

  // Expanded 2-Tier Skybridge (L2 grey spandrel + glass + L3 terracotta-brick band + glass + cap — zero Z-overlap!)
  addSkybridgeLevel(expandedGroup, expandedBatch, mats, y2, {
    spandrelBottomY: 6.45,
    fasciaMat: mats.brickFascia,
    spandrelMat: mats.whitePlasterExpanded,
    fasciaTopY: floorBaseY(3),
    addRoof: false,
    addRoofRail: false,
    glassSillOffset: 0.75,
  });
  addSkybridgeLevel(expandedGroup, expandedBatch, mats, floorBaseY(3), {
    spandrelBottomY: floorBaseY(3) + 0.01,
    fasciaMat: mats.brickFascia,
    spandrelMat: mats.brickFascia,
    fasciaTopY: floorBaseY(4) + 0.35,
    addRoof: true,
    addRoofRail: false,
    glassSillOffset: 0.72,
  });

  // Register walkable 2-tier skybridge decks (L2 & L3)
  walkSurfaces.push(
    { minX: -7.55, maxX: 7.55, minZ: 1.9, maxZ: 6.1, yStart: y2 },
    { minX: -7.55, maxX: 7.55, minZ: 1.9, maxZ: 6.1, yStart: floorBaseY(3) },
  );

  // Expanded Raised White Lettering directly on the smooth cool-grey right wing (exact 1024:688 ratio, Photo 2!)
  const expSignPanel = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 5.24), mats.signExpanded);
  expSignPanel.position.set(massCX - 0.55, floorBaseY(4) + 0.15, frontZ + 0.06);
  expSignPanel.receiveShadow = true;
  expSignPanel.renderOrder = 1;
  expandedGroup.add(expSignPanel);

  // Vertical rainwater PVC downpipes along rear exterior corners
  const pipeH = floorBaseY(EXPANDED_MAIN_FLOORS) - PLINTH_H;
  [
    [outerHalfW - 0.22, rearZ - 0.08],
    [-outerHalfW + 0.22, rearZ - 0.08],
    [outerHalfW + 0.08, rearZ + 0.22],
    [-outerHalfW - 0.08, rearZ + 0.22],
  ].forEach(([px, pz]) => {
    expandedBatch.add(mats.plinthConcrete, px, PLINTH_H + pipeH * 0.5, pz, 0.1, pipeH, 0.1);
    for (let cy = PLINTH_H + 1.6; cy < PLINTH_H + pipeH; cy += FLOOR_H) {
      expandedBatch.add(mats.steelDark, px, cy, pz, 0.145, 0.045, 0.145);
    }
  });

  // Expanded 5-story rooftop assembly (with rear stairwell cutouts & rooftop WalkSurfaces)
  addRooftopAssembly(
    expandedGroup,
    expandedBatch,
    mats,
    floorBaseY(EXPANDED_MAIN_FLOORS),
    mats.whitePlasterExpanded,
    false,
    walkSurfaces,
  );

  // Confirmed 6-story campus active by default (5-story main building + 2-tier skybridge)
  classicGroup.visible = false;
  expandedGroup.visible = true;

  // Finalize single InstancedMesh for all 49 auto-opening classroom doors + merged room plaque atlas
  classrooms.finalize(expandedGroup, mats);

  // Flush all instanced railing/mullion/lamp/furniture batches
  sharedBatch.flush(sharedGroup, false);
  classicBatch.flush(classicGroup, false);
  expandedBatch.flush(expandedGroup, false);

  // Clickable raycast zone proxies (Layer 1 — stairs proxy slightly proud so clicking it from front lawn wins)
  addZoneProxy(root, proxies, 'stairs', 9.5, 9.0, 9.1, 3.7, 17.4, 4.6);
  addZoneProxy(root, proxies, 'main_right', rightWingCX, 9.0, wingCZ, wingW, 18.0, wingDepth);
  addZoneProxy(root, proxies, 'main_left', -rightWingCX, 9.0, wingCZ, wingW, 18.0, wingDepth);
  addZoneProxy(root, proxies, 'skybridge', 0, 10.6, (bridgeFrontZ + bridgeBackZ) * 0.5, courtHalfW * 2, 8.2, MAIN.bridgeDepth);
  addZoneProxy(root, proxies, 'courtyard', 0, 1.2, courtCZ, courtHalfW * 2 - 1, 2.0, courtDepth - 1);

  return {
    root,
    classicGroup,
    expandedGroup,
    ceilingFans,
    classrooms,
    dispose: () => {
      classrooms.dispose();
    },
  };
}
