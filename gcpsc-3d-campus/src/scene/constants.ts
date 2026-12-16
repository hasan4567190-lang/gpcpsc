// Single source of truth for GCPSC campus architectural dimensions (1 unit = 1 meter)
// Coordinate convention:
//   +Z = South / Front (facing green playground & viewer)
//   -Z = North / Rear (inner courtyard & back lawn)
//   -X = West / Left (red-brick academic block)
//   +X = East / Right (main white wing with GCPSC signage)
//    Y = 0 is the green playground grass surface.

export const PLINTH_H = 0.65;
export const FLOOR_H = 3.35;
export const SLAB_T = 0.34;
export const PARAPET_H = 0.56;
export const ROOF_RAIL_H = 0.92;
export const BALCONY_RAIL_H = 1.02;

export const CLASSIC_FLOORS = 3;
export const EXPANDED_MAIN_FLOORS = 5;
export const EXPANDED_BRICK_FLOORS = 6;

// Main White Quadrangle Building (centered on X = 0)
export const MAIN = {
  // Inner clear courtyard X bounds
  courtHalfW: 7.4, // total courtyard width = 14.8m
  wingW: 13.8, // each side wing width (3.9m veranda bay + 9.9m main classroom mass)
  verandaW: 3.9, // inner stacked front veranda bay width
  corridorW: 2.6, // wrap-around courtyard corridor depth
  outerHalfW: 7.4 + 13.8, // 21.2m (total main building width = 42.4m)

  // Z extents
  frontZ: 11.2, // front face of left & right wing corner piers
  bridgeFrontZ: 6.2, // skybridge front face (recessed 5.0m behind front veranda piers)
  bridgeDepth: 4.4, // skybridge walkable depth
  bridgeBackZ: 1.8, // skybridge rear face / front of open-air courtyard
  courtBackZ: -19.2, // rear courtyard edge (courtyard depth = 21.0m)
  rearWingDepth: 9.2, // rear connecting wing depth
  rearZ: -28.4, // outermost north facade

  // Left wing 2nd-floor setback notch on far-left corner (visible in Photo 1)
  leftNotchW: 2.35,
  // Left wing 1st-floor recessed front loggia span (between solid left wall & inner veranda)
  leftLoggiaXMin: -15.4,
  leftLoggiaXMax: -11.3,
} as const;

// Red-Brick Academic / College Building (to the left of Main White Building)
export const BRICK = {
  xMax: -22.8, // 1.6m shadow/link gap from MAIN left wall (-21.2)
  width: 24.8,
  xMin: -22.8 - 24.8, // -47.6
  frontZ: 14.2, // projects 3.0m forward of MAIN frontZ for exact Photo 1 & 2 depth
  depth: 30.0,
  rearZ: 14.2 - 30.0, // -15.8
  bays: 6,
  recessDepth: 0.52,
  pierW: 0.84,
} as const;

// Campus perimeter & playground bounds
export const GROUNDS = {
  size: 460,
  walkwayY: 0.04,
  wallXMin: -72,
  wallXMax: 60,
  wallZMin: -52,
  wallZMax: 78,
  walkMinX: -66,
  walkMaxX: 58,
  walkMinZ: -44,
  walkMaxZ: 118.5,
} as const;

// Foreground football pitch & goalpost dimensions (matches buildEnvironment.ts)
export const FOOTBALL_FIELD = {
  minX: -44,
  maxX: 18,
  minZ: 24,
  maxZ: 60,
  cx: -13,
  cz: 42,
  width: 62,
  depth: 36,
  goalW: 6.2,
  goalH: 2.35,
  goalD: 1.6,
  markerPoleX: 14.5,
  markerPoleZ: 28.0,
} as const;

// East-side campus cricket oval (clear lawn between east walkway palms & east compound wall)
export const CRICKET_FIELD = {
  cx: 46.0,
  cz: 44.0,
  rx: 11.2,
  rz: 20.4,
  pitchLen: 14.4,
  pitchW: 2.3,
  stumpHalfZ: 6.3,
} as const;

// South compound main entrance gate & exterior BOF cantonment road
export const MAIN_GATE = {
  cx: 28.5,
  z: 108,
  halfClearW: 3.44,
  roadZ: 114.5,
} as const;

export function floorBaseY(floorIndex: number): number {
  return PLINTH_H + floorIndex * FLOOR_H;
}

export function classicRoofY(): number {
  return PLINTH_H + CLASSIC_FLOORS * FLOOR_H;
}

export function expandedMainRoofY(): number {
  return PLINTH_H + EXPANDED_MAIN_FLOORS * FLOOR_H;
}

export function expandedBrickRoofY(): number {
  return PLINTH_H + EXPANDED_BRICK_FLOORS * FLOOR_H;
}
