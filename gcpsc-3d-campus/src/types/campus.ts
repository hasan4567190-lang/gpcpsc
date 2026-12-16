export type CampusEdition = 'classic' | 'expanded';
export type NavMode = 'orbit' | 'walk';
export type WalkCameraView = 'third' | 'first';
export type TimeOfDay = 'morning' | 'day' | 'golden' | 'evening';
export type Language = 'bn' | 'en';
export type DockTab = 'places' | 'view' | 'map' | 'photos';

export type CameraPresetId =
  | 'front'
  | 'field'
  | 'tv'
  | 'cricket'
  | 'gate'
  | 'archway'
  | 'brick'
  | 'courtyard'
  | 'stairs'
  | 'skybridge'
  | 'classroom'
  | 'aerial'
  | 'rear'
  | 'elevation';

export interface LocalizedText {
  bn: string;
  en: string;
}

export interface CameraPreset {
  id: CameraPresetId;
  label: LocalizedText;
  shortLabel: LocalizedText;
  position: [number, number, number];
  target: [number, number, number];
  expandedPosition?: [number, number, number];
  expandedTarget?: [number, number, number];
  showInBar: boolean;
}

export interface CampusZoneInfo {
  id: string;
  title: LocalizedText;
  meta: LocalizedText;
  description: LocalizedText;
  presetId: CameraPresetId;
}

export interface WalkFloor {
  index: number; // 0 = ground, 1 = 1st, ... , 99 = roof
  label: LocalizedText;
  maxClassic: boolean;
  spawn: [number, number]; // x, z
  lookAt: [number, number, number];
}

export interface ReferencePhoto {
  id: string;
  src: string;
  title: LocalizedText;
  caption: LocalizedText;
  edition: CampusEdition;
  presetId: CameraPresetId;
  timeOfDay: TimeOfDay;
}

export interface CameraTelemetry {
  x: number;
  z: number;
  yaw: number; // radians
  floorLabel: string;
}

export interface WalkInputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
}

export interface LiftState {
  nearLift: boolean;
  inCab: boolean;
  currentFloor: number; // 0 = GF .. 5 = 6F, 6 = Roof
  targetFloor: number | null;
  moving: boolean;
  doorOpen: number;
}

export interface ActiveRoom {
  id: string;
  code: string;
  building: 'school' | 'college';
  floor: number; // 0 = ground floor .. 5 = 6th floor
  label: LocalizedText;
}

export type FootballMatchHalf = '1H' | 'HT' | '2H' | 'FT';
export type FootballEventKind = 'goal' | 'save' | 'corner' | 'halftime' | 'fulltime';

export interface FootballMatchEvent {
  seq: number;
  kind: FootballEventKind;
  team?: 0 | 1;
  shirtNumber?: number;
}

export interface FootballScoreState {
  red: number;
  blue: number;
  clockSeconds: number; // total elapsed match seconds (0..1200)
  half: FootballMatchHalf;
  event: FootballMatchEvent | null;
}

