import * as THREE from 'three';
import {
  BRICK,
  EXPANDED_BRICK_FLOORS,
  EXPANDED_MAIN_FLOORS,
  MAIN,
  floorBaseY,
} from './constants';
import type { MaterialLibrary } from './materials';
import { addBox, BoxBatcher, type BoxCollider, type WalkSurface } from './helpers';

// Shared stairwell geometry constants (imported by buildMainBuilding for exact slab cutouts)
export const FRONT_EAST_STAIR = {
  xMin: 7.72,
  xMax: 11.24,
  zLandingStart: 5.8,
  zFlightStart: 7.05,
  zFlightEnd: 9.75,
  zMax: 11.0,
  f1XMin: 7.82,
  f1XMax: 9.38,
  f2XMin: 9.6,
  f2XMax: 11.16,
  gapXMin: 9.38,
  gapXMax: 9.6,
  midColX: 9.49,
} as const;

export const REAR_STAIR = {
  zMin: -23.0,
  zMax: -19.2,
  xLandingStart: 10.0,
  xFlightStart: 11.25,
  xFlightEnd: 13.95,
  xMax: 15.25,
  f1ZMin: -21.0,
  f1ZMax: -19.44,
  f2ZMin: -22.76,
  f2ZMax: -21.2,
  gapZMin: -21.2,
  gapZMax: -21.0,
} as const;

export const ROOF_BRIDGE_STAIR = {
  xMin: -22.74,
  xMax: -21.26,
  zStart: -3.0,
  zEnd: -9.4,
  zSouthLandingMax: -0.8,
  zNorthLandingMin: -11.4,
} as const;

export interface FlightSpec {
  axis: 'x' | 'z';
  u0: number;
  u1: number;
  y0: number;
  y1: number;
  tMin: number;
  tMax: number;
  steps: number;
  railLeft?: 'baluster' | 'wall' | 'none';
  railRight?: 'baluster' | 'wall' | 'none';
  railMat?: THREE.Material;
}

/**
 * Adds a fully detailed sloped stair flight (individual treads, dark granite
 * anti-slip nosing strips, continuous concrete waist-slab soffit, side skirting,
 * sloped stainless-steel handrails, vertical balusters, and a smooth WalkSurface).
 */
export function addStairFlight(
  batch: BoxBatcher,
  mats: MaterialLibrary,
  walkSurfaces: WalkSurface[],
  spec: FlightSpec,
): void {
  const { axis, u0, u1, y0, y1, tMin, tMax, steps } = spec;
  const dir = Math.sign(u1 - u0);
  const run = Math.abs(u1 - u0);
  const rise = y1 - y0;
  const tread = run / steps;
  const riser = rise / steps;
  const w = tMax - tMin;
  const tc = (tMin + tMax) * 0.5;
  const balMat = spec.railMat ?? mats.creamRailing;

  const place = (
    mat: THREE.Material,
    u: number,
    y: number,
    t: number,
    su: number,
    sy: number,
    st: number,
    pitch = 0,
  ) => {
    if (axis === 'z') {
      // Positive X rotation tilts +Z downward, so negate slope to rise with +Z
      batch.add(mat, t, y, u, st, sy, su, -pitch, 0, 0);
    } else {
      // Positive Z rotation tilts +X upward
      batch.add(mat, u, y, t, su, sy, st, 0, 0, pitch);
    }
  };

  // Individual concrete treads/risers + crisp dark granite anti-slip nosing
  for (let i = 0; i < steps; i++) {
    const uRiser = u0 + dir * i * tread;
    const uMid = uRiser + dir * (tread * 0.5);
    const yTop = y0 + (i + 1) * riser;
    const stepH = riser + 0.14;
    place(mats.stepConcrete, uMid, yTop - stepH * 0.5, tc, tread + 0.015, stepH, w);
    // Crisp dark granite anti-slip bullnose lip on the front edge of each tread
    place(mats.stairNosing, uRiser + dir * 0.028, yTop + 0.008, tc, 0.056, 0.018, w - 0.02);
  }

  // Continuous sloped concrete waist-slab soffit underneath the flight
  const hyp = Math.hypot(run, rise);
  const slope = Math.atan2(rise, run) * dir;
  const uC = (u0 + u1) * 0.5;
  const yC = (y0 + y1) * 0.5;
  place(mats.whiteSoffit, uC, yC - 0.13, tc, hyp + 0.16, 0.18, w - 0.01, slope);

  // Subtle side skirting / stringer bands along both edges
  const addRailSide = (tEdge: number, inwardSign: 1 | -1, kind: 'baluster' | 'wall' | 'none') => {
    const tRail = tEdge + inwardSign * 0.055;
    if (kind === 'none') return;
    const railH = 0.94;
    if (kind === 'wall') {
      // Slim dark skirting along wall + sleek brushed steel wall-mounted handrail
      place(mats.stairNosing, uC, yC + 0.12, tEdge + inwardSign * 0.015, hyp + 0.08, 0.14, 0.024, slope);
      place(mats.steelSilver, uC, yC + railH, tRail, hyp + 0.08, 0.042, 0.042, slope);
      for (let i = 1; i < steps; i += 3) {
        const u = u0 + dir * i * tread;
        const y = y0 + i * riser + railH;
        place(mats.steelDark, u, y - 0.02, tEdge + inwardSign * 0.03, 0.03, 0.03, 0.06);
      }
      return;
    }

    // Sloped curb stringer edge
    place(mats.stairNosing, uC, yC + 0.05, tRail, hyp + 0.08, 0.08, 0.05, slope);
    // Brushed stainless-steel top handrail
    place(mats.steelSilver, uC, yC + railH, tRail, hyp + 0.12, 0.048, 0.048, slope);
    // Two slender intermediate horizontal bars
    place(balMat, uC, yC + railH * 0.72, tRail, hyp + 0.06, 0.024, 0.024, slope);
    place(balMat, uC, yC + railH * 0.42, tRail, hyp + 0.06, 0.024, 0.024, slope);
    // Vertical balusters anchored on every tread edge + bolder newel posts at ends
    for (let i = 0; i <= steps; i++) {
      const u = u0 + dir * i * tread;
      const y = y0 + i * riser;
      const isEnd = i === 0 || i === steps;
      const thick = isEnd ? 0.048 : 0.022;
      place(isEnd ? mats.steelSilver : balMat, u, y + railH * 0.5, tRail, thick, railH, thick);
    }
  };

  addRailSide(tMin, 1, spec.railLeft ?? 'baluster');
  addRailSide(tMax, -1, spec.railRight ?? 'baluster');

  // Register walkable ramp surface (tiny 0.08m overlap bridges smoothly into landings)
  const minU = Math.min(u0, u1) - 0.08;
  const maxU = Math.max(u0, u1) + 0.08;
  const yAtMin = dir > 0 ? y0 : y1;
  const yAtMax = dir > 0 ? y1 : y0;
  if (axis === 'z') {
    walkSurfaces.push({
      minX: tMin - 0.02,
      maxX: tMax + 0.02,
      minZ: minU,
      maxZ: maxU,
      yStart: yAtMin,
      yEnd: yAtMax,
      slopeAxis: 'z',
    });
  } else {
    walkSurfaces.push({
      minX: minU,
      maxX: maxU,
      minZ: tMin - 0.02,
      maxZ: tMax + 0.02,
      yStart: yAtMin,
      yEnd: yAtMax,
      slopeAxis: 'x',
    });
  }
}

export function addFloorPlaque(
  parent: THREE.Object3D,
  mats: MaterialLibrary,
  floorIdx: number,
  x: number,
  y: number,
  z: number,
  rotY: number,
): void {
  const mat = mats.floorSigns[Math.min(Math.max(floorIdx, 0), mats.floorSigns.length - 1)];
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.34), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  parent.add(mesh);
}

export function addFireExtinguisher(
  parent: THREE.Object3D,
  batch: BoxBatcher,
  mats: MaterialLibrary,
  x: number,
  y: number,
  z: number,
): void {
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.44, 10), mats.safetyRed);
  cyl.position.set(x, y + 0.22, z);
  parent.add(cyl);
  batch.add(mats.steelDark, x, y + 0.48, z, 0.06, 0.08, 0.06);
}

/**
 * Builds all 4 fully walkable, richly detailed staircases across the confirmed 6-story campus:
 *  1. Front-East open twin-column dog-leg staircase (L0 -> L4, matches Photo 2 silhouette)
 *  2. Rear-East enclosed sunlit dog-leg staircase (L0 -> L5 Main Rooftop)
 *  3. Rear-West enclosed sunlit dog-leg staircase (L0 -> L5 Main Rooftop)
 *  4. Rear-West rooftop connector staircase (5-story Main Roof -> 6-story Brick Roof)
 */
export function buildCampusStaircases(
  parent: THREE.Group,
  batch: BoxBatcher,
  mats: MaterialLibrary,
  colliders: BoxCollider[],
  walkSurfaces: WalkSurface[],
): void {
  const mainRoofDeckY = floorBaseY(EXPANDED_MAIN_FLOORS) + 0.26; // 17.66
  const brickRoofDeckY = floorBaseY(EXPANDED_BRICK_FLOORS) + 0.26; // 21.01

  // =========================================================================
  // 1. FRONT-EAST MAIN DOG-LEG STAIRCASE (L0 -> L4, visible in Photo 2!)
  // =========================================================================
  const fe = FRONT_EAST_STAIR;
  const feCX = (fe.xMin + fe.xMax) * 0.5;
  const feW = fe.xMax - fe.xMin;
  const feMidCZ = (fe.zFlightEnd + fe.zMax) * 0.5;
  const feMidD = fe.zMax - fe.zFlightEnd;

  // Ground-floor concrete base slab inside shaft (underneath flights)
  addBox(parent, feCX, floorBaseY(0) - 0.04, (fe.zLandingStart + fe.zMax) * 0.5, feW, 0.04, fe.zMax - fe.zLandingStart, mats.corridorTile, {
    anchorBottom: true,
    worldUV: 1.8,
  });

  // Under-stair neat painted dwarf partition on ground floor below Flight 2 (prevents walking under mid-landing)
  addBox(parent, (fe.gapXMin + fe.xMax) * 0.5, floorBaseY(0), (fe.zFlightStart + fe.zMax) * 0.5, fe.xMax - fe.gapXMin, 1.38, fe.zMax - fe.zFlightStart, mats.whitePlasterExpanded, {
    anchorBottom: true,
    worldUV: 4,
  });
  colliders.push({
    minX: fe.gapXMin,
    maxX: fe.xMax,
    minZ: fe.zFlightStart,
    maxZ: fe.zMax,
    minY: 0,
    maxY: 2.0,
  });
  // Ground-floor under-flight side barrier along outer edge of Flight 1 so visitors enter cleanly at z = 7.05
  colliders.push({
    minX: MAIN.courtHalfW,
    maxX: fe.f1XMin - 0.02,
    minZ: fe.zFlightStart + 0.4,
    maxZ: fe.zMax,
    minY: 0,
    maxY: 2.4,
  });

  for (let f = 0; f < EXPANDED_MAIN_FLOORS - 1; f++) {
    const y0 = floorBaseY(f);
    const y1 = floorBaseY(f + 1);
    const yMid = (y0 + y1) * 0.5;

    // Flight 1 (Lower): rises +Z toward the open sunlit playground
    addStairFlight(batch, mats, walkSurfaces, {
      axis: 'z',
      u0: fe.zFlightStart,
      u1: fe.zFlightEnd,
      y0,
      y1: yMid,
      tMin: fe.f1XMin,
      tMax: fe.f1XMax,
      steps: 10,
      railLeft: 'baluster',
      railRight: 'baluster',
    });

    // Mid-landing slab with dark granite edge trim & under-slab LED strip
    addBox(parent, feCX, yMid - 0.22, feMidCZ, feW, 0.22, feMidD, mats.corridorTile, {
      anchorBottom: true,
      worldUV: 1.8,
    });
    // Crisp white-grey front fascia edge on mid-landing
    addBox(parent, feCX, yMid - 0.22, fe.zMax - 0.04, feW, 0.22, 0.08, mats.whitePlasterExpanded, {
      anchorBottom: true,
    });
    batch.add(mats.stairNosing, feCX, yMid + 0.008, fe.zFlightEnd + 0.03, feW - 0.04, 0.016, 0.06);
    batch.add(mats.classroomLamp, feCX, yMid - 0.25, feMidCZ - 0.1, 1.25, 0.04, 0.12);
    // Mid-landing front safety handrail overlooking the green playground
    batch.addBalusterRailing(mats.creamRailing, fe.xMin + 0.08, fe.zMax - 0.08, fe.xMax - 0.08, fe.zMax - 0.08, yMid, 0.96, 0.24);
    // Inner courtyard edge handrail on mid-landing
    batch.addBalusterRailing(mats.creamRailing, fe.xMin + 0.08, fe.zFlightEnd, fe.xMin + 0.08, fe.zMax - 0.08, yMid, 0.96, 0.24);
    walkSurfaces.push({
      minX: fe.xMin + 0.02,
      maxX: fe.xMax - 0.02,
      minZ: fe.zFlightEnd - 0.06,
      maxZ: fe.zMax - 0.08,
      yStart: yMid,
    });

    // Flight 2 (Upper): rises -Z along the solid east sign wall (creates Photo 2's iconic diagonal stairs!)
    addStairFlight(batch, mats, walkSurfaces, {
      axis: 'z',
      u0: fe.zFlightEnd,
      u1: fe.zFlightStart,
      y0: yMid,
      y1,
      tMin: fe.f2XMin,
      tMax: fe.f2XMax,
      steps: 10,
      railLeft: 'baluster',
      railRight: 'wall',
    });

    // Narrow central stairwell divider collider so walker pivots cleanly across mid-landing
    colliders.push({
      minX: fe.gapXMin - 0.04,
      maxX: fe.gapXMax + 0.04,
      minZ: fe.zFlightStart + 0.05,
      maxZ: fe.zFlightEnd - 0.05,
      minY: y0 - 0.1,
      maxY: y1 - 0.1,
    });
    // Front mid-landing divider column (keeps the front twin-column Photo 2 silhouette!)
    addBox(parent, fe.midColX, y0, MAIN.frontZ - 0.16, 0.34, y1 - y0, 0.28, mats.whitePlasterExpanded, {
      anchorBottom: true,
    });
  }
  // Extend front twin-column divider through L4 to roof slab
  addBox(parent, fe.midColX, floorBaseY(4), MAIN.frontZ - 0.16, 0.34, floorBaseY(5) - floorBaseY(4), 0.28, mats.whitePlasterExpanded, {
    anchorBottom: true,
  });

  // Floor plaques & wall-mounted fire extinguisher on each Front-East landing (L0..L4)
  for (let f = 0; f < EXPANDED_MAIN_FLOORS; f++) {
    const by = floorBaseY(f);
    addFloorPlaque(parent, mats, f, MAIN.courtHalfW + MAIN.verandaW - 0.06, by + 1.85, 6.42, -Math.PI * 0.5);
    addFireExtinguisher(parent, batch, mats, MAIN.courtHalfW + MAIN.verandaW - 0.18, by + 0.72, 6.02);
    // Landing LED strip lamp
    batch.add(mats.classroomLamp, feCX, by + 2.96, 6.45, 1.4, 0.04, 0.12);
    // Dark granite skirting along east wall at landing
    batch.add(mats.stairNosing, MAIN.courtHalfW + MAIN.verandaW - 0.02, by + 0.06, 6.45, 0.03, 0.12, 1.28);
  }
  // Top L4 safety balustrade guarding the open stairwell edge where Flight 1 ends
  const yTopFE = floorBaseY(4);
  batch.addBalusterRailing(mats.creamRailing, fe.xMin + 0.05, fe.zFlightStart - 0.02, fe.gapXMax, fe.zFlightStart - 0.02, yTopFE, 0.98, 0.22);
  batch.add(mats.steelSilver, (fe.xMin + fe.gapXMax) * 0.5, yTopFE + 0.99, fe.zFlightStart - 0.02, fe.gapXMax - fe.xMin, 0.045, 0.045);

  // =========================================================================
  // 2 & 3. REAR-EAST & REAR-WEST ENCLOSED DOG-LEG STAIRCASES (L0 -> L5 ROOF!)
  // =========================================================================
  const buildRearStair = (side: 1 | -1) => {
    const rs = REAR_STAIR;
    const xLandS = side * rs.xLandingStart; // ±10.0
    const xFlS = side * rs.xFlightStart; // ±11.25
    const xFlE = side * rs.xFlightEnd; // ±13.95
    const xEnd = side * rs.xMax; // ±15.25
    const shaftCX = (xLandS + xEnd) * 0.5;
    const shaftW = rs.xMax - rs.xLandingStart;
    const shaftCZ = (rs.zMin + rs.zMax) * 0.5;
    const shaftD = rs.zMax - rs.zMin;
    const midCX = (xFlE + xEnd) * 0.5;
    const midW = rs.xMax - rs.xFlightEnd;

    // Ground-floor tiled base inside shaft
    addBox(parent, shaftCX, floorBaseY(0) - 0.04, shaftCZ, shaftW, 0.04, shaftD, mats.corridorTile, {
      anchorBottom: true,
      worldUV: 1.8,
    });

    // Clean interior white plaster liners inside the stairwell shaft (L0 -> L5 roof)
    const totalH = mainRoofDeckY - floorBaseY(0);
    addBox(parent, shaftCX, floorBaseY(0), rs.zMin + 0.03, shaftW, totalH, 0.06, mats.classroomWall, { anchorBottom: true });
    addBox(parent, shaftCX, floorBaseY(0), rs.zMax - 0.03, shaftW, totalH, 0.06, mats.classroomWall, { anchorBottom: true });
    addBox(parent, xEnd - side * 0.03, floorBaseY(0), shaftCZ, 0.06, totalH, shaftD, mats.classroomWall, { anchorBottom: true });
    // Tall soft backlit frosted architectural stairwell light panel on the far wall (keeps stairwells bright!)
    addBox(parent, xEnd - side * 0.075, floorBaseY(0) + 1.0, shaftCZ, 0.04, totalH - 1.4, 1.45, mats.frostedGlass, {
      anchorBottom: true,
      castShadow: false,
    });
    batch.addWindowGrid(mats.whiteAluminum, xEnd - side * 0.1, floorBaseY(0) + 1.0 + (totalH - 1.4) * 0.5, shaftCZ, 1.45, totalH - 1.4, 2, 8, 'x', 0.04, 0.05);

    // Under-stair partition on ground floor beneath Flight 2 (north half)
    addBox(parent, (xFlS + xEnd) * 0.5, floorBaseY(0), (rs.zMin + rs.gapZMax) * 0.5, rs.xMax - rs.xFlightStart, 1.38, rs.gapZMax - rs.zMin, mats.classroomWall, {
      anchorBottom: true,
    });
    colliders.push({
      minX: Math.min(xFlS, xEnd),
      maxX: Math.max(xFlS, xEnd),
      minZ: rs.zMin,
      maxZ: rs.gapZMax,
      minY: 0,
      maxY: 2.0,
    });

    for (let f = 0; f < EXPANDED_MAIN_FLOORS; f++) {
      const y0 = floorBaseY(f);
      // Top flight lands completely flush on the 5-story rooftop deck (17.66)
      const y1 = f === EXPANDED_MAIN_FLOORS - 1 ? mainRoofDeckY : floorBaseY(f + 1);
      const yMid = (y0 + y1) * 0.5;
      const steps = f === EXPANDED_MAIN_FLOORS - 1 ? 11 : 10;

      // Flight 1 (Lower, south half): rises outward away from corridor
      addStairFlight(batch, mats, walkSurfaces, {
        axis: 'x',
        u0: xFlS,
        u1: xFlE,
        y0,
        y1: yMid,
        tMin: rs.f1ZMin,
        tMax: rs.f1ZMax,
        steps,
        railLeft: 'baluster',
        railRight: 'wall',
      });

      // Mid-landing slab
      addBox(parent, midCX, yMid - 0.22, shaftCZ, midW, 0.22, shaftD - 0.12, mats.corridorTile, {
        anchorBottom: true,
        worldUV: 1.8,
      });
      batch.add(mats.stairNosing, xFlE + side * 0.03, yMid + 0.008, shaftCZ, 0.06, 0.016, shaftD - 0.2);
      batch.add(mats.classroomLamp, midCX, yMid - 0.25, shaftCZ, 0.14, 0.04, 1.3);
      walkSurfaces.push({
        minX: Math.min(xFlE - side * 0.06, xEnd - side * 0.08),
        maxX: Math.max(xFlE - side * 0.06, xEnd - side * 0.08),
        minZ: rs.zMin + 0.08,
        maxZ: rs.zMax - 0.08,
        yStart: yMid,
      });

      // Flight 2 (Upper, north half): rises back toward corridor
      addStairFlight(batch, mats, walkSurfaces, {
        axis: 'x',
        u0: xFlE,
        u1: xFlS,
        y0: yMid,
        y1,
        tMin: rs.f2ZMin,
        tMax: rs.f2ZMax,
        steps,
        railLeft: 'wall',
        railRight: 'baluster',
      });

      // Central gap divider collider so walker loops cleanly around mid-landing
      colliders.push({
        minX: Math.min(xFlS + side * 0.05, xFlE - side * 0.05),
        maxX: Math.max(xFlS + side * 0.05, xFlE - side * 0.05),
        minZ: rs.gapZMin - 0.04,
        maxZ: rs.gapZMax + 0.04,
        minY: y0 - 0.1,
        maxY: y1 - 0.1,
      });
    }

    // Entry landing slabs (L1..L5) + floor plaques + LED strips + open-doored rooftop mumty on L5
    const landCX = (xLandS + xFlS) * 0.5;
    const landW = rs.xFlightStart - rs.xLandingStart;
    for (let f = 0; f <= EXPANDED_MAIN_FLOORS; f++) {
      const by = f === EXPANDED_MAIN_FLOORS ? mainRoofDeckY : floorBaseY(f);
      if (f >= 1) {
        addBox(parent, landCX, by - 0.34, shaftCZ, landW, 0.34, shaftD, mats.corridorTile, {
          anchorBottom: true,
          worldUV: 1.8,
        });
      }
      walkSurfaces.push({
        minX: Math.min(xLandS - side * 0.08, xFlS + side * 0.06),
        maxX: Math.max(xLandS - side * 0.08, xFlS + side * 0.06),
        minZ: rs.zMin + 0.08,
        maxZ: rs.zMax - 0.08,
        yStart: f === 0 ? by + 0.03 : by,
      });
      // Floor plaque on the facing corner wall right where the climber steps off Flight 2
      addFloorPlaque(parent, mats, f, xLandS + side * 0.06, by + 1.82, -22.38, side === 1 ? Math.PI * 0.5 : -Math.PI * 0.5);
      // Warm LED strip light & dark skirting
      batch.add(mats.classroomLamp, landCX, by + 2.86, shaftCZ, 0.14, 0.04, 1.35);
      batch.add(mats.stairNosing, landCX, by + 0.06, rs.zMin + 0.075, landW, 0.12, 0.03);
      batch.add(mats.stairNosing, landCX, by + 0.06, rs.zMax - 0.075, landW, 0.12, 0.03);
      if (f < EXPANDED_MAIN_FLOORS) {
        addFireExtinguisher(parent, batch, mats, xLandS + side * 0.22, by + 0.72, rs.zMax - 0.16);
      }
    }

    // Safety railing on L5 mumty landing guarding the open south-half stairwell drop
    batch.addBalusterRailing(mats.creamRailing, xFlS, rs.gapZMin, xFlS, rs.zMax - 0.08, mainRoofDeckY, 0.98, 0.22);
    batch.add(mats.steelSilver, xFlS, mainRoofDeckY + 0.99, (rs.gapZMin + rs.zMax) * 0.5, 0.045, 0.045, rs.zMax - rs.gapZMin);

    // Walkable Open-Doored Rooftop Staircase Mumty (head-house) crowning the shaft on L5!
    const mH = 2.85;
    const mT = 0.24;
    const mW = shaftW + 0.36;
    const mD = shaftD + 0.4;
    const mCX = shaftCX + side * 0.08;
    // Roof slab overhang (chajja)
    addBox(parent, mCX, mainRoofDeckY + mH, shaftCZ, mW + 0.45, 0.24, mD + 0.45, mats.whitePlasterExpanded, { anchorBottom: true });
    // North, South, and Far Outer walls
    addBox(parent, mCX, mainRoofDeckY, rs.zMin - 0.08, mW, mH, mT, mats.whitePlasterExpanded, { anchorBottom: true, worldUV: 4 });
    addBox(parent, mCX, mainRoofDeckY, rs.zMax + 0.08, mW, mH, mT, mats.whitePlasterExpanded, { anchorBottom: true, worldUV: 4 });
    addBox(parent, xEnd + side * 0.14, mainRoofDeckY, shaftCZ, mT, mH, mD, mats.whitePlasterExpanded, { anchorBottom: true, worldUV: 4 });
    // Entry wall (x = ±9.95) with generous OPEN 2.2m doorway (z = -21.7..-19.5) onto the 5-story roof!
    const doorZMin = -21.7;
    const doorZMax = -19.5;
    const entryX = xLandS - side * 0.06;
    addBox(parent, entryX, mainRoofDeckY, (rs.zMin - 0.2 + doorZMin) * 0.5, mT, mH, doorZMin - (rs.zMin - 0.2), mats.whitePlasterExpanded, { anchorBottom: true });
    addBox(parent, entryX, mainRoofDeckY, (doorZMax + rs.zMax + 0.2) * 0.5, mT, mH, rs.zMax + 0.2 - doorZMax, mats.whitePlasterExpanded, { anchorBottom: true });
    addBox(parent, entryX, mainRoofDeckY + 2.3, (doorZMin + doorZMax) * 0.5, mT, mH - 2.3, doorZMax - doorZMin, mats.whitePlasterExpanded, { anchorBottom: true });
    // Crisp dark door frame & swung-open teak door leaf welcoming visitors onto the roof
    batch.add(mats.darkAluminum, entryX - side * 0.08, mainRoofDeckY + 1.15, doorZMin, 0.08, 2.3, 0.08);
    batch.add(mats.darkAluminum, entryX - side * 0.08, mainRoofDeckY + 1.15, doorZMax, 0.08, 2.3, 0.08);
    batch.add(mats.darkAluminum, entryX - side * 0.08, mainRoofDeckY + 2.3, (doorZMin + doorZMax) * 0.5, 0.08, 0.08, doorZMax - doorZMin + 0.12);
    const openDoor = addBox(parent, entryX - side * 0.56, mainRoofDeckY, doorZMin - 0.06, 1.05, 2.24, 0.07, mats.woodDoor, { anchorBottom: true });
    openDoor.rotation.y = side === 1 ? 0.18 : -0.18;

    // Rooftop mumty wall colliders (leaving the open doorway z = -21.7..-19.5 clear!)
    colliders.push({ minX: Math.min(xLandS, xEnd) - 0.2, maxX: Math.max(xLandS, xEnd) + 0.25, minZ: rs.zMin - 0.2, maxZ: rs.zMin + 0.08, minY: mainRoofDeckY - 0.2, maxY: mainRoofDeckY + 3.2 });
    colliders.push({ minX: Math.min(xLandS, xEnd) - 0.2, maxX: Math.max(xLandS, xEnd) + 0.25, minZ: rs.zMax - 0.08, maxZ: rs.zMax + 0.2, minY: mainRoofDeckY - 0.2, maxY: mainRoofDeckY + 3.2 });
    colliders.push({ minX: xEnd - (side === 1 ? 0.08 : 0.25), maxX: xEnd + (side === 1 ? 0.25 : 0.08), minZ: rs.zMin - 0.2, maxZ: rs.zMax + 0.2, minY: mainRoofDeckY - 0.2, maxY: mainRoofDeckY + 3.2 });
    colliders.push({ minX: entryX - 0.14, maxX: entryX + 0.14, minZ: rs.zMin - 0.2, maxZ: doorZMin, minY: mainRoofDeckY - 0.2, maxY: mainRoofDeckY + 3.2 });

    // Overhead water tanks raised on a sleek dark steel stand frame + vertical PVC supply pipe
    const tankBaseY = mainRoofDeckY + mH + 0.24;
    batch.add(mats.steelDark, mCX, tankBaseY + 0.36, shaftCZ, 3.2, 0.06, 1.3);
    [-1.4, 0, 1.4].forEach((dx) => {
      [-0.55, 0.55].forEach((dz) => {
        batch.add(mats.steelDark, mCX + dx, tankBaseY + 0.18, shaftCZ + dz, 0.07, 0.36, 0.07);
      });
    });
    const tGeo = new THREE.CylinderGeometry(0.64, 0.64, 1.38, 16);
    const t1 = new THREE.Mesh(tGeo, mats.waterTankBlue);
    t1.position.set(mCX - 0.85, tankBaseY + 0.39 + 0.69, shaftCZ);
    t1.castShadow = true;
    parent.add(t1);
    const t2 = new THREE.Mesh(tGeo, mats.waterTankWhite);
    t2.position.set(mCX + 0.85, tankBaseY + 0.39 + 0.69, shaftCZ);
    t2.castShadow = true;
    parent.add(t2);
  };

  buildRearStair(1);
  buildRearStair(-1);

  // =========================================================================
  // 4. ROOFTOP CONNECTOR STAIR (5-Story Main Roof -> 6-Story Brick Roof!)
  // =========================================================================
  // Tucked cleanly inside the 1.6m link gap on the rear side (invisible from Photo 2 front!)
  const rb = ROOF_BRIDGE_STAIR;
  const rbCX = (rb.xMin + rb.xMax) * 0.5; // -22.0
  const rbW = rb.xMax - rb.xMin; // 1.48

  // South departure deck bridging from Main 5F roof (x = -21.2) onto the link roof (y = 17.66)
  const sLen = rb.zSouthLandingMax - rb.zStart;
  addBox(parent, rbCX, mainRoofDeckY - 0.26, (rb.zStart + rb.zSouthLandingMax) * 0.5, rbW + 0.24, 0.26, sLen, mats.roofSurface, {
    anchorBottom: true,
    worldUV: 4,
  });
  // Guard south landing end (leaving zStart open for climbing up the flight and +X open to Main 5F roof)
  batch.addHorizontalRailing(mats.roofRailing, rb.xMin + 0.04, rb.zSouthLandingMax - 0.04, rb.xMax - 0.04, rb.zSouthLandingMax - 0.04, mainRoofDeckY, 0.96, 3, 0.75);
  walkSurfaces.push({
    minX: rb.xMin,
    maxX: -MAIN.outerHalfW + 0.15,
    minZ: rb.zStart - 0.06,
    maxZ: rb.zSouthLandingMax - 0.06,
    yStart: mainRoofDeckY,
  });

  // 20-step gentle straight flight climbing north (-Z) from 17.66 to 21.01
  addStairFlight(batch, mats, walkSurfaces, {
    axis: 'z',
    u0: rb.zStart,
    u1: rb.zEnd,
    y0: mainRoofDeckY,
    y1: brickRoofDeckY,
    tMin: rb.xMin + 0.02,
    tMax: rb.xMax - 0.02,
    steps: 20,
    railLeft: 'wall',
    railRight: 'baluster',
    railMat: mats.roofRailing,
  });

  // North arrival deck stepping cleanly west (-X) onto the 6-story Red-Brick Roof (y = 21.01)
  const nLen = rb.zEnd - rb.zNorthLandingMin;
  addBox(parent, rbCX, brickRoofDeckY - 0.24, (rb.zEnd + rb.zNorthLandingMin) * 0.5, rbW + 0.26, 0.24, nLen, mats.roofSurface, {
    anchorBottom: true,
    worldUV: 4,
  });
  // Steel support struts anchoring the elevated arrival deck to the brick & main walls
  batch.add(mats.steelDark, rb.xMax - 0.08, (mainRoofDeckY + brickRoofDeckY) * 0.5, rb.zNorthLandingMin + 0.12, 0.12, brickRoofDeckY - mainRoofDeckY, 0.12);
  batch.add(mats.steelDark, rb.xMax - 0.08, (mainRoofDeckY + brickRoofDeckY) * 0.5, rb.zEnd - 0.12, 0.12, brickRoofDeckY - mainRoofDeckY, 0.12);
  batch.addHorizontalRailing(mats.roofRailing, rb.xMax - 0.05, rb.zNorthLandingMin + 0.05, rb.xMax - 0.05, rb.zEnd, brickRoofDeckY, 0.96, 3, 0.95);
  batch.addHorizontalRailing(mats.roofRailing, rb.xMin + 0.05, rb.zNorthLandingMin + 0.05, rb.xMax - 0.05, rb.zNorthLandingMin + 0.05, brickRoofDeckY, 0.96, 3, 0.75);
  walkSurfaces.push({
    minX: BRICK.xMax - 0.2,
    maxX: rb.xMax - 0.04,
    minZ: rb.zNorthLandingMin + 0.06,
    maxZ: rb.zEnd + 0.06,
    yStart: brickRoofDeckY,
  });
}
