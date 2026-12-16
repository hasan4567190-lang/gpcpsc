import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  BRICK,
  CLASSIC_FLOORS,
  EXPANDED_BRICK_FLOORS,
  EXPANDED_MAIN_FLOORS,
  FLOOR_H,
  GROUNDS,
  MAIN,
  MAIN_GATE,
  PLINTH_H,
  floorBaseY,
} from './constants';
import { createCampusTextures, type TextureBundle } from './textures';
import { createCampusMaterials, type MaterialLibrary } from './materials';
import { buildMainBuilding, type MainBuildingResult } from './buildMainBuilding';
import { buildBrickBuilding, type BrickBuildingResult } from './buildBrickBuilding';
import { COLLEGE_LIFT } from './buildCollegeInterior';
import { buildEnvironment, type EnvironmentResult } from './buildEnvironment';
import { createHumanAssets, type HumanAssets } from './humanAssets';
import { buildCampusPeople, type PeopleResult } from './buildPeople';
import { buildFootballMatch, type FootballMatchResult } from './buildFootballMatch';
import { buildCricketMatch, type CricketMatchResult } from './buildCricketMatch';
import { buildSchoolBuses, type SchoolBusesResult } from './buildSchoolBuses';
import { disposeObjectTree, type BoxCollider, type WalkSurface } from './helpers';
import { AUTO_TOUR_ORDER, PRESET_MAP, WALK_FLOORS } from '../data/campusData';
import type {
  ActiveRoom,
  CameraPresetId,
  CameraTelemetry,
  CampusEdition,
  FootballScoreState,
  LiftState,
  NavMode,
  TimeOfDay,
  WalkCameraView,
  WalkInputState,
} from '../types/campus';

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _vForward = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _vMove = new THREE.Vector3();
const _vUp = new THREE.Vector3(0, 1, 0);
const _vLook = new THREE.Vector3();
const _sunPos = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _ndc = new THREE.Vector2();
const _tvBall = new THREE.Vector3();
const _tvBoardPos = new THREE.Vector3(-13.45, 2.06, 22.15);
const _tvToBoard = new THREE.Vector3();
const _mainForward = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createOutdoorEnvScene(): { scene: THREE.Scene; dispose: () => void } {
  const envScene = new THREE.Scene();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const domeGeo = new THREE.SphereGeometry(40, 24, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 zenith = vec3(0.18, 0.48, 0.86);
        vec3 mid = vec3(0.56, 0.79, 0.97);
        vec3 horizon = vec3(0.95, 0.98, 1.0);
        vec3 ground = vec3(0.24, 0.36, 0.16);
        vec3 col = h >= 0.0
          ? mix(horizon, mix(mid, zenith, pow(clamp(h, 0.0, 1.0), 0.55)), smoothstep(0.0, 0.42, h))
          : mix(horizon * 0.72, ground, 1.0 - smoothstep(-0.35, 0.0, h));
        vec3 sunDir = normalize(vec3(0.46, 0.64, 0.58));
        float sunAmt = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.94, 0.82) * pow(sunAmt, 42.0) * 4.5;
        col += vec3(1.0, 0.92, 0.78) * pow(sunAmt, 6.0) * 0.45;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));
  geos.push(domeGeo);
  mats.push(domeMat);

  // Bright soft cumulus cloud bounce cards around upper hemisphere for natural glass speculars
  const cloudGeo = new THREE.SphereGeometry(1, 10, 8);
  const cloudMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 1.48, 1.52) });
  geos.push(cloudGeo);
  mats.push(cloudMat);
  const cloudRing: [number, number, number, number][] = [
    [0.2, 0.32, 9.5, 2.8],
    [0.95, 0.24, 11.0, 3.0],
    [1.72, 0.38, 8.5, 2.5],
    [2.45, 0.22, 10.5, 2.9],
    [3.18, 0.34, 9.0, 2.6],
    [3.92, 0.28, 11.5, 3.1],
    [4.68, 0.42, 8.0, 2.4],
    [5.48, 0.25, 10.0, 2.8],
    [0.55, 0.62, 12.0, 3.2],
    [2.8, 0.58, 11.0, 3.0],
    [4.95, 0.64, 10.5, 2.9],
  ];
  for (const [az, el, sx, sy] of cloudRing) {
    const m = new THREE.Mesh(cloudGeo, cloudMat);
    const r = 30;
    m.position.set(Math.cos(az) * Math.cos(el) * r, Math.sin(el) * r, Math.sin(az) * Math.cos(el) * r);
    m.scale.set(sx, sy, sx * 0.55);
    m.lookAt(0, 0, 0);
    envScene.add(m);
  }

  // Subtle warm sunlit facade bounce panel on north/south horizon
  const cardGeo = new THREE.PlaneGeometry(34, 10);
  const cardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.92, 0.90, 0.84), side: THREE.DoubleSide });
  const card = new THREE.Mesh(cardGeo, cardMat);
  card.position.set(0, 4, -26);
  envScene.add(card);
  geos.push(cardGeo);
  mats.push(cardMat);

  return {
    scene: envScene,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

export interface EngineCallbacks {
  onSelectZone: (zoneId: string | null) => void;
  onPresetChange: (presetId: CameraPresetId | null) => void;
  onAutoTourChange: (active: boolean) => void;
  onTelemetry: (telemetry: CameraTelemetry) => void;
  onWalkFloorChange?: (floorIndex: number) => void;
  onLiftStateChange?: (state: LiftState) => void;
  onRoomChange?: (room: ActiveRoom | null) => void;
  onFootballScore?: (state: FootballScoreState) => void;
  onContextLost: (lost: boolean) => void;
  onReady: () => void;
}

export class CampusEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private prefersReducedMotion: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private envRT: THREE.WebGLRenderTarget;

  private textures: TextureBundle;
  private materials: MaterialLibrary;
  private mainBuilding: MainBuildingResult;
  private brickBuilding: BrickBuildingResult;
  private environment: EnvironmentResult;
  private humanAssets: HumanAssets;
  private people: PeopleResult;
  private football: FootballMatchResult;
  private cricket: CricketMatchResult;
  private buses: SchoolBusesResult;
  private tvRT: THREE.WebGLRenderTarget;
  private tvCamera: THREE.PerspectiveCamera;
  private tvLookCur = new THREE.Vector3(-13, 1.15, 42);
  private tvCamCur = new THREE.Vector3(-13, 6.4, 69.5);
  private tvAccumSec = 0;
  private tvHasFrame = false;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private courtyardLight: THREE.PointLight;
  private fog: THREE.Fog;

  private colliders: BoxCollider[] = [];
  private walkSurfaces: WalkSurface[] = [];
  private proxies: THREE.Object3D[] = [];
  private raycaster = new THREE.Raycaster();

  private edition: CampusEdition = 'expanded';
  private navMode: NavMode = 'orbit';
  private walkView: WalkCameraView = 'third';
  private timeOfDay: TimeOfDay = 'day';
  private walkFloorIndex = 0;
  private walkX = 2.6;
  private walkY = 0.04;
  private walkZ = 18.8;
  private avatarYaw = Math.PI;
  private walkSpeedSmooth = 0;
  private camDistSmooth = 3.2;
  private camDistTarget = 3.25;
  private camEyeYSmooth = 1.52;
  private inLiftCab = false;
  private lockInLiftCab = false;
  private activeRoomId: string | null = null;
  private lastFootballScoreKey = '';

  // Smooth camera transition state
  private transitionActive = false;
  private targetCamPos = new THREE.Vector3();
  private targetLookPos = new THREE.Vector3();
  private pendingPresetId: CameraPresetId | null = 'front';

  // Auto-tour state
  private autoTourActive = false;
  private autoTourStep = 0;
  private autoTourDwell = 0;

  // First-person walk state (iframe-safe drag-to-look + WASD/arrows/touch)
  private walkYaw = 0;
  private walkPitch = 0;
  private walkInput: WalkInputState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    sprint: false,
  };
  private isPointerDown = false;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerMoved = false;
  private lastHoverCheck = 0;

  // Render pacing & loop state
  private disposed = false;
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private lastTimeMs = performance.now();
  private elapsed = 1.2;
  private lastTelemetryMs = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();
    this.prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#d4ecfa');
    this.fog = new THREE.Fog('#d4ecfa', 132, 345);
    this.scene.fog = this.fog;

    // Procedural outdoor sky/cloud/sun/ground PMREM environment for natural glass & metal reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const outdoorEnv = createOutdoorEnvScene();
    this.envRT = pmrem.fromScene(outdoorEnv.scene, 0.028);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.56;
    outdoorEnv.dispose();
    pmrem.dispose();

    // Camera (38° architectural focal length avoids distortion while framing the full 68.8m campus)
    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.25, 480);
    const initial = PRESET_MAP.front;
    const initPos = initial.expandedPosition ?? initial.position;
    const initTarget = initial.expandedTarget ?? initial.target;
    this.camera.position.set(...initPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...initTarget);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.maxPolarAngle = Math.PI * 0.492;
    this.controls.minPolarAngle = 0.08;
    this.controls.minDistance = 4.0;
    this.controls.maxDistance = 155.0;
    this.controls.screenSpacePanning = false;
    this.controls.panSpeed = 0.85;
    this.controls.rotateSpeed = 0.72;
    this.controls.update();

    // Raycaster strictly queries Layer 1 invisible zone proxy boxes
    this.raycaster.layers.set(1);

    // 3-Point Outdoor Lighting Rig (1 shadow caster <= 3 limit)
    this.hemiLight = new THREE.HemisphereLight('#b5dcff', '#5d843c', 0.88);
    this.hemiLight.position.set(0, 80, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff2d6', 2.38);
    this.sunLight.position.set(48, 62, 54);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shadowRes = this.isSoftwareGl ? 1024 : 4096;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.left = -74;
    this.sunLight.shadow.camera.right = 80;
    this.sunLight.shadow.camera.top = 56;
    this.sunLight.shadow.camera.bottom = -68;
    this.sunLight.shadow.camera.near = 12;
    this.sunLight.shadow.camera.far = 210;
    this.sunLight.shadow.bias = -0.00028;
    this.sunLight.shadow.normalBias = 0.024;
    this.sunLight.shadow.radius = 2.0;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
    this.sunLight.target.position.set(-10, 4, 4);

    // Subtle cool opposite rim/fill to separate shaded brick & rear edges
    this.rimLight = new THREE.DirectionalLight('#bfd9f5', 0.42);
    this.rimLight.position.set(-55, 28, -50);
    this.rimLight.castShadow = false;
    this.scene.add(this.rimLight);

    // Soft warm courtyard accent light (illuminates inner quadrangle in evening mode)
    this.courtyardLight = new THREE.PointLight('#ffd699', 0, 48, 1.4);
    this.courtyardLight.position.set(0, 10.0, -8.0);
    this.scene.add(this.courtyardLight);

    // Procedural Textures, Materials & Full Campus Architecture
    this.textures = createCampusTextures(this.renderer.capabilities.getMaxAnisotropy(), () =>
      this.requestRender(),
    );
    this.materials = createCampusMaterials(this.textures, this.isSoftwareGl);

    this.mainBuilding = buildMainBuilding(this.materials, this.colliders, this.proxies, this.walkSurfaces);
    this.brickBuilding = buildBrickBuilding(this.materials, this.colliders, this.proxies, this.walkSurfaces);
    this.environment = buildEnvironment(this.materials, this.colliders, this.proxies);
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.humanAssets = createHumanAssets(maxAniso);
    this.people = buildCampusPeople(this.materials, this.humanAssets, maxAniso);
    this.football = buildFootballMatch(this.materials, maxAniso, this.colliders, this.humanAssets);
    this.cricket = buildCricketMatch(this.materials, maxAniso, this.colliders, this.humanAssets);
    this.buses = buildSchoolBuses(this.materials, maxAniso, this.colliders);

    this.scene.add(this.environment.root);
    this.scene.add(this.mainBuilding.root);
    this.scene.add(this.brickBuilding.root);
    this.scene.add(this.people.root);
    this.scene.add(this.football.root);
    this.scene.add(this.cricket.root);
    this.scene.add(this.buses.root);

    // Secondary 16:9 live broadcast camera & render target feeding the giant sideline TV board
    const useHalfFloat =
      this.renderer.capabilities.isWebGL2 &&
      (this.renderer.extensions.has('EXT_color_buffer_half_float') ||
        this.renderer.extensions.has('EXT_color_buffer_float'));
    this.tvRT = new THREE.WebGLRenderTarget(384, 216, {
      type: useHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      colorSpace: THREE.LinearSRGBColorSpace,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      depthBuffer: true,
    });
    this.tvCamera = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 165);
    this.football.getBallPosition(_tvBall);
    this.tvLookCur.set(_tvBall.x, 1.15, THREE.MathUtils.clamp(_tvBall.z, 28, 55));
    this.tvCamCur.set(THREE.MathUtils.clamp(_tvBall.x * 0.55 - 5.8, -26, 4), 6.4, 69.5);
    this.tvCamera.position.copy(this.tvCamCur);
    this.tvCamera.lookAt(this.tvLookCur);
    this.football.attachLiveTvTexture(this.tvRT.texture);

    // Match confirmed 6-story Photo 2 cleanly trimmed hedges (no classic marigold strip or umbrella)
    this.environment.marigoldMesh.visible = false;
    this.environment.umbrellaGroup.visible = false;

    this.applyTimeOfDay('day');

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitTelemetry(true);
    this.emitFootballScore(true);
    this.callbacks.onReady();
    this.requestRender();

    // Start gentle continuous loop on hardware GPU (for waving flags, drifting clouds, ceiling fans)
    // On software WebGL, strictly render on demand via coalesced requestRender() + afterDraw()
    if (!this.isSoftwareGl && !this.prefersReducedMotion) {
      this.frameId = requestAnimationFrame(this.gpuLoop);
    }
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('webglcontextlost', this.handleContextLost, false);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.controls.addEventListener('start', this.handleControlsStart);
    this.controls.addEventListener('change', this.handleControlsChange);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLost(false);
    this.requestRender();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.requestRender();
  };

  private handleControlsStart = (): void => {
    if (this.transitionActive) {
      this.transitionActive = false;
      this.callbacks.onPresetChange(null);
    }
    if (this.autoTourActive) {
      this.setAutoTour(false);
    }
  };

  private handleControlsChange = (): void => {
    // Keep orbit target safely above ground
    if (this.controls.target.y < 0.6) this.controls.target.y = 0.6;
    this.requestRender();
    this.emitTelemetry(false);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.isPointerDown = true;
    this.pointerMoved = false;
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (this.navMode === 'walk') {
      this.renderer.domElement.style.cursor = 'grabbing';
      if (this.transitionActive) this.transitionActive = false;
      if (this.autoTourActive) this.setAutoTour(false);
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.isPointerDown) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (
        Math.hypot(e.clientX - this.pointerStartX, e.clientY - this.pointerStartY) > 6
      ) {
        this.pointerMoved = true;
      }
      if (this.navMode === 'walk') {
        this.walkYaw -= dx * 0.0042;
        const minP = this.walkView === 'third' ? -0.68 : -0.78;
        const maxP = this.walkView === 'third' ? 0.34 : 0.85;
        this.walkPitch = THREE.MathUtils.clamp(this.walkPitch - dy * 0.0036, minP, maxP);
        this.syncWalkCamera(0, true);
        this.requestRender();
        this.emitTelemetry(false);
      }
      return;
    }

    // Throttled hover cursor feedback in orbit mode
    if (this.navMode === 'orbit') {
      const now = performance.now();
      if (now - this.lastHoverCheck < 90) return;
      this.lastHoverCheck = now;
      const hit = this.pickZone(e.clientX, e.clientY);
      this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.isPointerDown) return;
    this.isPointerDown = false;
    this.renderer.domElement.style.cursor = this.navMode === 'walk' ? 'grab' : 'grab';
    if (!this.pointerMoved && this.navMode === 'orbit') {
      const zoneId = this.pickZone(e.clientX, e.clientY);
      this.callbacks.onSelectZone(zoneId);
    }
  };

  private pickZone(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.proxies, false);
    if (hits.length === 0) return null;
    return (hits[0].object.userData.zoneId as string) ?? null;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.navMode !== 'walk') return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    let changed = false;
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.walkInput.forward = true;
        changed = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.walkInput.backward = true;
        changed = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.walkInput.left = true;
        changed = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.walkInput.right = true;
        changed = true;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.walkInput.sprint = true;
        break;
    }
    if (changed) {
      e.preventDefault();
      this.requestRender();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.walkInput.forward = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.walkInput.backward = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.walkInput.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.walkInput.right = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.walkInput.sprint = false;
        break;
    }
  };

  // =========================================================================
  // PUBLIC API (called by React HUD)
  // =========================================================================

  public setEdition(edition: CampusEdition): void {
    if (this.edition === edition) return;
    this.edition = edition;
    const isClassic = edition === 'classic';
    this.mainBuilding.classicGroup.visible = isClassic;
    this.mainBuilding.expandedGroup.visible = !isClassic;
    this.brickBuilding.classicGroup.visible = isClassic;
    this.brickBuilding.expandedGroup.visible = !isClassic;
    // Classic highlights bright Photo 3 marigold beds & Photo 1 umbrella; Expanded shows sleek Photo 2 hedges
    this.environment.marigoldMesh.visible = isClassic;
    this.environment.umbrellaGroup.visible = isClassic;
    // Clamp walk floor if returning to classic from floor 3/4
    if (this.navMode === 'walk' && isClassic && this.walkFloorIndex >= 3 && this.walkFloorIndex < 99) {
      this.setWalkFloor(2);
    } else if (this.navMode === 'walk' && this.walkFloorIndex === 99) {
      this.setWalkFloor(99);
    }
    this.requestRender();
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    this.timeOfDay = tod;
    this.applyTimeOfDay(tod);
    this.requestRender();
  }

  private applyTimeOfDay(tod: TimeOfDay): void {
    if (tod === 'day') {
      _sunPos.set(44, 60, 58);
      this.sunLight.color.set('#fff3d9');
      this.sunLight.intensity = 2.42;
      this.hemiLight.color.set('#b8dfff');
      this.hemiLight.groundColor.set('#5a803a');
      this.hemiLight.intensity = 0.78;
      this.rimLight.color.set('#c4dcf6');
      this.rimLight.intensity = 0.42;
      this.courtyardLight.intensity = 0;
      this.renderer.toneMappingExposure = 1.04;
      this.scene.environmentIntensity = 0.56;
      this.materials.setEveningGlow(0);
      this.football.setEveningGlow(0);
      this.cricket.setEveningGlow(0);
      this.buses.setEveningGlow(0);
    } else if (tod === 'morning') {
      _sunPos.set(70, 40, 36);
      this.sunLight.color.set('#fff5e4');
      this.sunLight.intensity = 2.08;
      this.hemiLight.color.set('#d4e8f8');
      this.hemiLight.groundColor.set('#6a8850');
      this.hemiLight.intensity = 0.92;
      this.rimLight.color.set('#d8e6f4');
      this.rimLight.intensity = 0.5;
      this.courtyardLight.intensity = 0;
      this.renderer.toneMappingExposure = 1.06;
      this.scene.environmentIntensity = 0.62;
      this.materials.setEveningGlow(0);
      this.football.setEveningGlow(0);
      this.cricket.setEveningGlow(0);
      this.buses.setEveningGlow(0);
    } else if (tod === 'golden') {
      _sunPos.set(-68, 22, 46);
      this.sunLight.color.set('#ffc476');
      this.sunLight.intensity = 2.55;
      this.hemiLight.color.set('#8db4dc');
      this.hemiLight.groundColor.set('#5c5234');
      this.hemiLight.intensity = 0.58;
      this.rimLight.color.set('#f4b47c');
      this.rimLight.intensity = 0.36;
      this.courtyardLight.intensity = 10;
      this.renderer.toneMappingExposure = 1.02;
      this.scene.environmentIntensity = 0.42;
      this.materials.setEveningGlow(0.32);
      this.football.setEveningGlow(0.32);
      this.cricket.setEveningGlow(0.32);
      this.buses.setEveningGlow(0.32);
    } else {
      // evening
      _sunPos.set(-50, 12, -38);
      this.sunLight.color.set('#9ab4e8');
      this.sunLight.intensity = 0.52;
      this.hemiLight.color.set('#2d4778');
      this.hemiLight.groundColor.set('#1c261f');
      this.hemiLight.intensity = 0.46;
      this.rimLight.color.set('#6d89c2');
      this.rimLight.intensity = 0.28;
      this.courtyardLight.intensity = 72;
      this.renderer.toneMappingExposure = 0.96;
      this.scene.environmentIntensity = 0.2;
      this.materials.setEveningGlow(1.0);
      this.football.setEveningGlow(1.0);
      this.cricket.setEveningGlow(1.0);
      this.buses.setEveningGlow(1.0);
    }

    this.sunLight.position.copy(_sunPos);
    const fogColor = this.environment.applySkyPreset(tod, _sunPos);
    this.fog.color.copy(fogColor);
    (this.scene.background as THREE.Color).copy(fogColor);
    this.tvHasFrame = false;
  }

  public goToPreset(presetId: CameraPresetId, instant = false): void {
    const preset = PRESET_MAP[presetId];
    if (!preset) return;
    if (this.navMode === 'walk') {
      this.setNavMode('orbit', true);
    }
    const useExp = this.edition === 'expanded' && preset.expandedPosition && preset.expandedTarget;
    const pos = useExp ? preset.expandedPosition! : preset.position;
    const tgt = useExp ? preset.expandedTarget! : preset.target;

    // Slight natural FOV widening only for cozy interior/skybridge views
    const nextFov =
      presetId === 'classroom'
        ? 54
        : presetId === 'skybridge'
          ? 50
          : presetId === 'courtyard'
            ? 44
            : presetId === 'field'
              ? 42
              : presetId === 'stairs' || presetId === 'cricket' || presetId === 'gate'
                ? 40
                : presetId === 'tv'
                  ? 38
                  : 38;
    if (this.camera.fov !== nextFov) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    this.targetCamPos.set(...pos);
    this.targetLookPos.set(...tgt);
    this.pendingPresetId = presetId;
    this.callbacks.onPresetChange(presetId);

    if (instant || this.prefersReducedMotion) {
      this.camera.position.copy(this.targetCamPos);
      this.controls.target.copy(this.targetLookPos);
      this.controls.update();
      this.transitionActive = false;
      this.emitTelemetry(true);
      this.requestRender();
      return;
    }

    this.transitionActive = true;
    this.requestRender();
  }

  public navigateToMapPoint(x: number, z: number): void {
    if (this.autoTourActive) this.setAutoTour(false);
    if (this.navMode === 'walk') {
      const resolved =
        this.resolveWalkY(x, z, this.walkY) ??
        this.resolveWalkY(x, z, PLINTH_H + 0.05) ??
        this.resolveWalkY(x, z, 0.04) ??
        this.getGroundElevationAt(x, z);
      this.walkX = x;
      this.walkZ = z;
      this.walkY = resolved;
      this.walkSpeedSmooth = 0;
      this.inLiftCab = false;
      this.lockInLiftCab = false;
      this.syncDetectedWalkFloor(x, this.walkY);
      this.syncWalkCamera(0, true);
      this.emitTelemetry(true);
      this.requestRender();
      return;
    }
    // In orbit mode, glide smoothly above the selected point looking toward the campus center
    this.targetLookPos.set(x, 3.5, z);
    const offsetX = x > 0 ? 18 : -18;
    this.targetCamPos.set(x + offsetX, 16.5, z + 26);
    if (this.camera.fov !== 38) {
      this.camera.fov = 38;
      this.camera.updateProjectionMatrix();
    }
    this.transitionActive = true;
    this.callbacks.onPresetChange(null);
    this.requestRender();
  }

  public setNavMode(mode: NavMode, silent = false): void {
    if (this.navMode === mode) return;
    this.navMode = mode;
    this.transitionActive = false;
    if (mode === 'walk') {
      if (this.autoTourActive) this.setAutoTour(false);
      this.controls.enabled = false;
      this.camera.fov = 56;
      this.camera.updateProjectionMatrix();
      this.setWalkFloor(0);
    } else {
      this.controls.enabled = true;
      this.people.player.root.visible = false;
      this.walkSpeedSmooth = 0;
      this.inLiftCab = false;
      this.lockInLiftCab = false;
      const cleared = this.brickBuilding.interior.update(0, this.walkX, this.walkY, this.walkZ, false);
      if (cleared.liftStateChanged) {
        this.callbacks.onLiftStateChange?.(cleared.liftState);
      }
      if (this.activeRoomId !== null) {
        this.activeRoomId = null;
        this.callbacks.onRoomChange?.(null);
      }
      this.walkInput = { forward: false, backward: false, left: false, right: false, sprint: false };
      this.camera.fov = 38;
      this.camera.updateProjectionMatrix();
      if (!silent) {
        this.goToPreset('front');
      }
    }
    this.requestRender();
  }

  public setWalkView(view: WalkCameraView): void {
    if (this.walkView === view) return;
    this.walkView = view;
    if (view === 'third') {
      this.walkPitch = THREE.MathUtils.clamp(this.walkPitch - 0.12, -0.68, 0.34);
      this.camDistSmooth = 3.2;
    } else {
      this.walkPitch = THREE.MathUtils.clamp(this.walkPitch + 0.1, -0.78, 0.85);
    }
    if (this.navMode === 'walk') {
      this.syncWalkCamera(0, true);
      this.requestRender();
    }
  }

  public callCollegeLift(floorIndex: number): void {
    this.brickBuilding.interior.callLift(floorIndex);
    this.requestRender();
  }

  public resetFootballMatch(): void {
    this.football.resetMatch();
    this.emitFootballScore(true);
    this.tvHasFrame = false;
    this.requestRender();
  }

  public setWalkFloor(floorIndex: number): void {
    this.walkFloorIndex = floorIndex;
    this.inLiftCab = false;
    this.lockInLiftCab = false;
    const def = WALK_FLOORS.find((f) => f.index === floorIndex) ?? WALK_FLOORS[0];
    const [sx, sz] = def.spawn;
    if (floorIndex === 0 || floorIndex === 101 || floorIndex === 102) {
      this.walkY =
        this.resolveWalkY(sx, sz, 0.04) ??
        this.resolveWalkY(sx, sz, PLINTH_H + 0.05) ??
        this.getGroundElevationAt(sx, sz);
    } else if (floorIndex === 99) {
      const top = this.edition === 'classic' ? CLASSIC_FLOORS : EXPANDED_MAIN_FLOORS;
      this.walkY = floorBaseY(top) + 0.26;
    } else if (floorIndex === 100) {
      this.walkY = floorBaseY(EXPANDED_BRICK_FLOORS) + 0.26;
    } else {
      this.walkY = floorBaseY(floorIndex);
    }
    this.walkX = sx;
    this.walkZ = sz;
    this.walkSpeedSmooth = 0;

    const [lx, ly, lz] = def.lookAt;
    const targetY = floorIndex === 99 ? this.walkY + 0.5 : ly;
    _vLook.set(lx - sx, targetY - (this.walkY + 1.62), lz - sz).normalize();
    this.walkYaw = Math.atan2(-_vLook.x, -_vLook.z);
    this.avatarYaw = Math.atan2(_vLook.x, _vLook.z);
    this.walkPitch =
      this.walkView === 'third'
        ? -0.18
        : THREE.MathUtils.clamp(Math.asin(_vLook.y), -0.65, 0.65);
    this.people.player.root.rotation.y = this.avatarYaw;
    this.people.animatePlayer(this.elapsed, 0, 0);
    this.syncWalkCamera(0, true);
    this.callbacks.onWalkFloorChange?.(floorIndex);
    this.emitTelemetry(true);
    this.requestRender();
  }

  public setWalkInput(partial: Partial<WalkInputState>): void {
    Object.assign(this.walkInput, partial);
    if (
      this.walkInput.forward ||
      this.walkInput.backward ||
      this.walkInput.left ||
      this.walkInput.right
    ) {
      this.requestRender();
    }
  }

  public setAutoTour(active: boolean): void {
    if (this.autoTourActive === active) return;
    this.autoTourActive = active;
    this.callbacks.onAutoTourChange(active);
    if (active) {
      if (this.navMode === 'walk') this.setNavMode('orbit', true);
      const currentIdx = this.pendingPresetId
        ? AUTO_TOUR_ORDER.indexOf(this.pendingPresetId)
        : 0;
      this.autoTourStep = (currentIdx >= 0 ? currentIdx + 1 : 0) % AUTO_TOUR_ORDER.length;
      this.autoTourDwell = 0;
      this.goToPreset(AUTO_TOUR_ORDER[this.autoTourStep]);
    }
  }

  private applyWalkOrientation(): void {
    _euler.set(this.walkPitch, this.walkYaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);
  }

  private cameraHitsCollider(x: number, y: number, z: number): boolean {
    const pad = 0.2;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (c.minY !== undefined && y < c.minY + 0.05) continue;
      if (c.maxY !== undefined && y > c.maxY - 0.05) continue;
      if (x + pad > c.minX && x - pad < c.maxX && z + pad > c.minZ && z - pad < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  private syncWalkCamera(dt: number, instant = false): void {
    const pRoot = this.people.player.root;
    pRoot.position.set(this.walkX, this.walkY, this.walkZ);
    if (instant) {
      pRoot.rotation.y = this.avatarYaw;
    } else {
      let diff = (this.avatarYaw - pRoot.rotation.y) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2;
      if (diff < -Math.PI) diff += Math.PI * 2;
      pRoot.rotation.y += diff * Math.min(1, dt * 13);
    }

    if (this.walkView === 'first') {
      pRoot.visible = false;
      const targetY = this.walkY + 1.62;
      this.camEyeYSmooth = instant ? targetY : THREE.MathUtils.damp(this.camEyeYSmooth, targetY, 16, dt);
      this.camera.position.set(this.walkX, this.camEyeYSmooth, this.walkZ);
      this.applyWalkOrientation();
      return;
    }

    // Third-person chase camera with smooth spring-arm wall & ceiling pull-in
    const targetFy = this.walkY + 1.48;
    this.camEyeYSmooth = instant ? targetFy : THREE.MathUtils.damp(this.camEyeYSmooth, targetFy, 16, dt);
    const fx = this.walkX;
    const fy = this.camEyeYSmooth;
    const fz = this.walkZ;

    const cosP = Math.cos(this.walkPitch);
    const dirX = -Math.sin(this.walkYaw) * cosP;
    const dirY = Math.sin(this.walkPitch);
    const dirZ = -Math.cos(this.walkYaw) * cosP;

    const maxDist = this.inLiftCab ? 1.65 : 3.25;
    let safeDist = maxDist;
    for (let d = 0.5; d <= maxDist; d += 0.25) {
      const px = fx - dirX * d;
      const py = fy - dirY * d;
      const pz = fz - dirZ * d;
      if (py < this.walkY + 0.35 || this.cameraHitsCollider(px, py, pz)) {
        safeDist = Math.max(0.45, d - 0.25);
        break;
      }
    }

    this.camDistTarget = safeDist;
    if (instant) {
      this.camDistSmooth = safeDist;
    } else {
      const pullLambda = safeDist < this.camDistSmooth ? 22 : 9;
      this.camDistSmooth = THREE.MathUtils.damp(this.camDistSmooth, safeDist, pullLambda, dt);
    }

    const camX = fx - dirX * this.camDistSmooth;
    let camY = fy - dirY * this.camDistSmooth;
    const camZ = fz - dirZ * this.camDistSmooth;

    // Keep camera cleanly below interior corridor & elevator cab ceilings when inside building footprints
    const insideMain =
      this.walkY < 16.9 &&
      Math.abs(camX) < MAIN.outerHalfW &&
      camZ < MAIN.frontZ &&
      camZ > MAIN.rearZ;
    const insideBrick =
      this.walkY < 20.5 &&
      camX > BRICK.xMin &&
      camX < BRICK.xMax &&
      camZ < BRICK.frontZ &&
      camZ > BRICK.rearZ;
    if (this.inLiftCab && camY > this.walkY + 2.28) {
      camY = this.walkY + 2.28;
    } else if (insideBrick && camY > this.walkY + 2.55) {
      camY = this.walkY + 2.55;
    } else if (insideMain && camY > this.walkY + 2.68) {
      camY = this.walkY + 2.68;
    }
    if (camY < 0.28) camY = 0.28;

    pRoot.visible = this.camDistSmooth >= 0.78;
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(fx, fy, fz);
  }

  private getGroundElevationAt(x: number, z: number): number {
    // Inside main building footprint / front steps / courtyard -> plinth height
    if (Math.abs(x) <= MAIN.outerHalfW + 0.3 && z <= MAIN.frontZ + 1.5 && z >= MAIN.rearZ - 0.3) {
      if (z > MAIN.frontZ + 0.1) {
        // Gentle ramp over the 4 front entrance steps
        const t = THREE.MathUtils.clamp(1 - (z - MAIN.frontZ) / 1.8, 0, 1);
        return PLINTH_H * t;
      }
      return PLINTH_H + 0.05;
    }
    return 0.04;
  }

  private sampleSurfaceY(s: WalkSurface, x: number, z: number): number {
    if (!s.slopeAxis || s.yEnd === undefined) return s.yStart;
    const span = s.slopeAxis === 'z' ? s.maxZ - s.minZ : s.maxX - s.minX;
    if (span <= 0.0001) return s.yStart;
    const t = THREE.MathUtils.clamp(
      (s.slopeAxis === 'z' ? z - s.minZ : x - s.minX) / span,
      0,
      1,
    );
    return s.yStart + (s.yEnd - s.yStart) * t;
  }

  private resolveWalkY(x: number, z: number, curY: number): number | null {
    const MAX_STEP = 0.52;
    let bestY: number | null = null;
    let bestDiff = MAX_STEP + 0.0001;
    for (let i = 0; i < this.walkSurfaces.length; i++) {
      const s = this.walkSurfaces[i];
      if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
      const sy = this.sampleSurfaceY(s, x, z);
      const diff = Math.abs(sy - curY);
      if (diff <= MAX_STEP && diff < bestDiff) {
        bestDiff = diff;
        bestY = sy;
      }
    }
    return bestY;
  }

  private syncDetectedWalkFloor(x: number, footY: number): void {
    const inBrick = x <= -22.8;
    const detected =
      footY >= 20.1 && inBrick
        ? 100
        : !inBrick && footY >= 16.9
          ? 99
          : footY < 1.2 && this.walkZ > 88
            ? 102
            : inBrick && footY < 1.2 && this.walkZ > 11.5
              ? 101
              : Math.max(0, Math.min(inBrick ? 5 : 4, Math.round((footY - PLINTH_H) / FLOOR_H)));
    if (detected !== this.walkFloorIndex) {
      this.walkFloorIndex = detected;
      this.callbacks.onWalkFloorChange?.(detected);
    }
  }

  private collidesAt(x: number, z: number, floorY: number): boolean {
    if (
      x < GROUNDS.walkMinX ||
      x > GROUNDS.walkMaxX ||
      z < GROUNDS.walkMinZ ||
      z > GROUNDS.walkMaxZ
    ) {
      return true;
    }
    // Trim collision radius (0.34m) so pivoting on 1.25m stair landings & classroom doorway feels effortless
    const r = 0.34;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (c.minY !== undefined && floorY < c.minY) continue;
      if (c.maxY !== undefined && floorY > c.maxY) continue;
      if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  private updateWalk(dt: number): boolean {
    if (this.navMode !== 'walk') return false;
    const { forward, backward, left, right, sprint } = this.walkInput;
    const hasInput = forward || backward || left || right;

    if (!hasInput) {
      this.walkSpeedSmooth = THREE.MathUtils.damp(this.walkSpeedSmooth, 0, 14, dt);
      if (this.walkSpeedSmooth < 0.02) this.walkSpeedSmooth = 0;
      const targetY = this.walkY + (this.walkView === 'third' ? 1.48 : 1.62);
      let yawDiff = (this.avatarYaw - this.people.player.root.rotation.y) % (Math.PI * 2);
      if (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      if (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      const settling =
        Math.abs(this.camEyeYSmooth - targetY) > 0.004 ||
        this.walkSpeedSmooth > 0.02 ||
        (this.walkView === 'third' &&
          (Math.abs(this.camDistSmooth - this.camDistTarget) > 0.01 || Math.abs(yawDiff) > 0.01));
      if (settling) {
        this.syncWalkCamera(dt, false);
      }
      this.people.animatePlayer(this.elapsed, dt, this.walkSpeedSmooth);
      return settling;
    }

    const speed = sprint ? 9.8 : 4.8;
    _vForward.set(-Math.sin(this.walkYaw), 0, -Math.cos(this.walkYaw)).normalize();
    _vRight.crossVectors(_vForward, _vUp).normalize();
    _vMove.set(0, 0, 0);
    if (forward) _vMove.add(_vForward);
    if (backward) _vMove.sub(_vForward);
    if (right) _vMove.add(_vRight);
    if (left) _vMove.sub(_vRight);
    if (_vMove.lengthSq() === 0) return false;
    _vMove.normalize();
    this.avatarYaw = Math.atan2(_vMove.x, _vMove.z);
    _vMove.multiplyScalar(speed * dt);

    // Substep horizontal motion so sprinting on steep stairs never tunnels through landings or colliders
    const totalDist = Math.hypot(_vMove.x, _vMove.z);
    const substeps = Math.max(1, Math.ceil(totalDist / 0.28));
    const stepX = _vMove.x / substeps;
    const stepZ = _vMove.z / substeps;

    let nextX = this.walkX;
    let nextZ = this.walkZ;
    let curY = this.walkY;

    if (this.lockInLiftCab) {
      nextX = THREE.MathUtils.clamp(nextX + _vMove.x, COLLEGE_LIFT.cx - 0.85, COLLEGE_LIFT.cx + 0.85);
      nextZ = THREE.MathUtils.clamp(nextZ + _vMove.z, COLLEGE_LIFT.zMin + 0.62, COLLEGE_LIFT.zMax - 0.56);
    } else {
      for (let i = 0; i < substeps; i++) {
        const tryX = THREE.MathUtils.clamp(nextX + stepX, GROUNDS.walkMinX, GROUNDS.walkMaxX);
        const yX = this.resolveWalkY(tryX, nextZ, curY);
        if (yX !== null && !this.collidesAt(tryX, nextZ, yX)) {
          nextX = tryX;
          curY = yX;
        }

        const tryZ = THREE.MathUtils.clamp(nextZ + stepZ, GROUNDS.walkMinZ, GROUNDS.walkMaxZ);
        const yZ = this.resolveWalkY(nextX, tryZ, curY);
        if (yZ !== null && !this.collidesAt(nextX, tryZ, yZ)) {
          nextZ = tryZ;
          curY = yZ;
        }
      }
    }

    const movedDist = Math.hypot(nextX - this.walkX, nextZ - this.walkZ);
    const actualSpeed = dt > 0 ? movedDist / dt : 0;
    this.walkSpeedSmooth = THREE.MathUtils.damp(this.walkSpeedSmooth, actualSpeed, 14, dt);

    this.walkX = nextX;
    this.walkZ = nextZ;
    this.walkY = curY;
    if (this.isSoftwareGl || this.prefersReducedMotion) {
      this.elapsed += dt;
    }
    this.people.animatePlayer(this.elapsed, dt, this.walkSpeedSmooth);
    this.syncWalkCamera(dt, false);
    this.syncDetectedWalkFloor(nextX, curY);
    this.emitTelemetry(false);
    return true;
  }

  private emitTelemetry(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastTelemetryMs < 110) return;
    this.lastTelemetryMs = now;
    let yaw = this.walkYaw;
    if (this.navMode === 'orbit') {
      _vForward.subVectors(this.controls.target, this.camera.position);
      yaw = Math.atan2(-_vForward.x, -_vForward.z);
    }
    this.callbacks.onTelemetry({
      x: this.navMode === 'walk' ? this.walkX : this.camera.position.x,
      z: this.navMode === 'walk' ? this.walkZ : this.camera.position.z,
      yaw,
      floorLabel: String(this.walkFloorIndex),
    });
  }

  private emitFootballScore(force = false): void {
    const key = this.football.getScoreKey();
    if (!force && key === this.lastFootballScoreKey) return;
    this.lastFootballScoreKey = key;
    this.callbacks.onFootballScore?.(this.football.getScoreState());
  }

  private stepSimulation(dt: number): boolean {
    let needsMore = false;

    if (!this.prefersReducedMotion && !this.isSoftwareGl) {
      this.elapsed += dt;
      this.environment.updateAnimation(this.elapsed);
      this.people.update(this.elapsed, dt, true);
      this.football.update(
        this.elapsed,
        dt,
        this.walkX,
        this.walkZ,
        this.navMode === 'walk' && this.walkY < 0.4,
      );
      this.cricket.update(this.elapsed, dt);
      this.buses.update(
        this.elapsed,
        dt,
        this.walkX,
        this.walkZ,
        this.navMode === 'walk' && this.walkY < 1.2,
      );
      this.tvAccumSec += dt;
      this.emitFootballScore(false);
      for (const fan of this.mainBuilding.ceilingFans) {
        fan.rotation.y += dt * 4.2;
      }
      for (const fan of this.brickBuilding.interior.ceilingFans) {
        fan.rotation.y += dt * 4.2;
      }
    }

    // Update Main Gate & College auto-sliding lobby doors on every device (including software WebGL)
    const inWalk = this.navMode === 'walk';
    const peopleProx = this.people.getGateProximity();
    const playerNearMainGate =
      inWalk &&
      this.walkY < 2.2 &&
      Math.abs(this.walkX - MAIN_GATE.cx) < 5.0 &&
      Math.abs(this.walkZ - MAIN_GATE.z) < 6.4;
    if (
      this.environment.updateMainGate(
        dt,
        playerNearMainGate || peopleProx.nearMainGate || this.buses.isBusNearGate(),
      )
    ) {
      needsMore = true;
    }
    const collegeOut = this.brickBuilding.interior.update(
      dt,
      this.walkX,
      this.walkY,
      this.walkZ,
      inWalk,
      peopleProx.nearCollegeDoor,
    );
    this.inLiftCab = collegeOut.liftState.inCab;
    this.lockInLiftCab = collegeOut.lockInCab;
    if (collegeOut.animating) {
      needsMore = true;
    }
    if (collegeOut.liftStateChanged) {
      this.callbacks.onLiftStateChange?.(collegeOut.liftState);
    }

    // Update proximity auto-opening classroom doors for both buildings before updateWalk so colliders clear immediately
    const schoolRoomOut = this.mainBuilding.classrooms.update(dt, this.walkX, this.walkY, this.walkZ, inWalk);
    const collegeRoomOut = this.brickBuilding.interior.classrooms.update(dt, this.walkX, this.walkY, this.walkZ, inWalk);
    if (schoolRoomOut.animating || collegeRoomOut.animating) {
      needsMore = true;
    }
    const foundRoom = schoolRoomOut.activeRoom ?? collegeRoomOut.activeRoom;
    const foundId = foundRoom ? foundRoom.id : null;
    if (foundId !== this.activeRoomId) {
      this.activeRoomId = foundId;
      this.callbacks.onRoomChange?.(foundRoom);
    }

    let rodeLift = false;
    if (this.navMode === 'walk' && collegeOut.rideY !== null) {
      if (Math.abs(this.walkY - collegeOut.rideY) > 0.001) {
        this.walkY = collegeOut.rideY;
        rodeLift = true;
      }
      if (this.lockInLiftCab) {
        const cx = THREE.MathUtils.clamp(this.walkX, COLLEGE_LIFT.cx - 0.85, COLLEGE_LIFT.cx + 0.85);
        const cz = THREE.MathUtils.clamp(this.walkZ, COLLEGE_LIFT.zMin + 0.62, COLLEGE_LIFT.zMax - 0.56);
        if (Math.abs(cx - this.walkX) > 0.001 || Math.abs(cz - this.walkZ) > 0.001) {
          this.walkX = cx;
          this.walkZ = cz;
          rodeLift = true;
        }
      }
    }

    if (this.transitionActive && this.navMode === 'orbit') {
      const lambda = this.isSoftwareGl ? 10.0 : 4.8;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.targetCamPos.x, lambda, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.targetCamPos.y, lambda, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.targetCamPos.z, lambda, dt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.targetLookPos.x, lambda, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.targetLookPos.y, lambda, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.targetLookPos.z, lambda, dt);
      this.controls.update();
      this.emitTelemetry(false);

      const posDist = this.camera.position.distanceTo(this.targetCamPos);
      const tgtDist = this.controls.target.distanceTo(this.targetLookPos);
      const eps = this.isSoftwareGl ? 0.25 : 0.08;
      if (posDist < eps && tgtDist < eps) {
        this.camera.position.copy(this.targetCamPos);
        this.controls.target.copy(this.targetLookPos);
        this.controls.update();
        this.transitionActive = false;
        this.emitTelemetry(true);
      } else {
        needsMore = true;
      }
    } else if (this.navMode === 'orbit') {
      if (this.controls.enableDamping) {
        const moved = this.controls.update();
        if (moved) needsMore = true;
      }
    }

    const walkUpdated = this.updateWalk(dt);
    if (walkUpdated) {
      needsMore = true;
    }
    if (rodeLift) {
      if (!walkUpdated) {
        this.syncWalkCamera(dt, false);
      }
      this.syncDetectedWalkFloor(this.walkX, this.walkY);
      needsMore = true;
    }

    if (this.autoTourActive && !this.transitionActive) {
      this.autoTourDwell += dt;
      if (this.autoTourDwell >= 3.2) {
        this.autoTourDwell = 0;
        this.autoTourStep = (this.autoTourStep + 1) % AUTO_TOUR_ORDER.length;
        this.goToPreset(AUTO_TOUR_ORDER[this.autoTourStep]);
      }
      needsMore = true;
    }

    return needsMore;
  }

  private renderLiveTvFeed(dt: number, force = false): void {
    const wasFirst = !this.tvHasFrame;
    if (!force && !wasFirst) {
      if (this.tvAccumSec < 0.072) return; // ~14 FPS broadcast cadence
      const distSq = this.camera.position.distanceToSquared(_tvBoardPos);
      if (distSq > 108 * 108) return;
      if (distSq > 144) {
        this.camera.getWorldDirection(_mainForward);
        _tvToBoard.subVectors(_tvBoardPos, this.camera.position).normalize();
        if (_mainForward.dot(_tvToBoard) < 0.05) return;
      }
    }

    this.football.getBallPosition(_tvBall);
    const desiredLookX = THREE.MathUtils.clamp(_tvBall.x, -40, 14);
    const desiredLookY = THREE.MathUtils.clamp(1.05 + _tvBall.y * 0.35, 1.0, 2.8);
    const desiredLookZ = THREE.MathUtils.clamp(_tvBall.z, 27, 56);
    const desiredCamX = THREE.MathUtils.clamp(_tvBall.x * 0.55 - 5.8, -26, 4);
    const desiredCamY = 6.4;
    const desiredCamZ = 69.5;

    if (wasFirst || dt <= 0) {
      this.tvLookCur.set(desiredLookX, desiredLookY, desiredLookZ);
      this.tvCamCur.set(desiredCamX, desiredCamY, desiredCamZ);
    } else {
      const stepDt = Math.max(dt, this.tvAccumSec);
      this.tvLookCur.x = THREE.MathUtils.damp(this.tvLookCur.x, desiredLookX, 5.2, stepDt);
      this.tvLookCur.y = THREE.MathUtils.damp(this.tvLookCur.y, desiredLookY, 4.4, stepDt);
      this.tvLookCur.z = THREE.MathUtils.damp(this.tvLookCur.z, desiredLookZ, 5.2, stepDt);
      this.tvCamCur.x = THREE.MathUtils.damp(this.tvCamCur.x, desiredCamX, 3.4, stepDt);
      this.tvCamCur.y = THREE.MathUtils.damp(this.tvCamCur.y, desiredCamY, 3.0, stepDt);
      this.tvCamCur.z = THREE.MathUtils.damp(this.tvCamCur.z, desiredCamZ, 3.0, stepDt);
    }

    const ballDist = Math.hypot(
      this.tvCamCur.x - this.tvLookCur.x,
      this.tvCamCur.z - this.tvLookCur.z,
    );
    const targetFov = THREE.MathUtils.clamp(38 - (ballDist - 18) * 0.36, 26, 36);
    const nextFov =
      wasFirst || dt <= 0
        ? targetFov
        : THREE.MathUtils.damp(this.tvCamera.fov, targetFov, 2.8, Math.max(dt, this.tvAccumSec));
    if (Math.abs(nextFov - this.tvCamera.fov) > 0.05) {
      this.tvCamera.fov = nextFov;
      this.tvCamera.updateProjectionMatrix();
    }

    this.tvCamera.position.copy(this.tvCamCur);
    this.tvCamera.lookAt(this.tvLookCur);
    this.tvCamera.updateMatrixWorld();

    // Hide the TV screen/overlay during capture to guarantee zero WebGL feedback loop,
    // and reuse the main shadow map & hide the off-camera cricket group for speed.
    const prevTarget = this.renderer.getRenderTarget();
    const prevShadowAuto = this.renderer.shadowMap.autoUpdate;
    const prevCricketVis = this.cricket.root.visible;
    const prevBusesVis = this.buses.root.visible;
    this.renderer.shadowMap.autoUpdate = false;
    this.football.setLiveTvVisibleForCapture(false);
    this.cricket.root.visible = false;
    this.buses.root.visible = false;
    try {
      this.renderer.setRenderTarget(this.tvRT);
      this.renderer.clear();
      this.renderer.render(this.scene, this.tvCamera);
      this.tvHasFrame = true;
      // On GPU, schedule an immediate second capture once frame 0 has populated the shadow map
      this.tvAccumSec = wasFirst && !this.isSoftwareGl ? 0.072 : 0;
    } finally {
      this.renderer.setRenderTarget(prevTarget);
      this.renderer.shadowMap.autoUpdate = prevShadowAuto;
      this.football.setLiveTvVisibleForCapture(true);
      this.cricket.root.visible = prevCricketVis;
      this.buses.root.visible = prevBusesVis;
    }
  }

  private gpuLoop = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastTimeMs) / 1000, 0.05);
    this.lastTimeMs = now;
    this.stepSimulation(dt);
    this.renderLiveTvFeed(dt, !this.tvHasFrame);
    this.renderer.render(this.scene, this.camera);
    this.frameId = requestAnimationFrame(this.gpuLoop);
  };

  private afterDraw(cb: () => void): void {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public requestRender(): void {
    if (this.disposed) return;
    if (!this.isSoftwareGl && !this.prefersReducedMotion) return; // continuous GPU loop is already running
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      const now = performance.now();
      const dt = Math.min(Math.max((now - this.lastTimeMs) / 1000, 0.016), 0.1);
      this.lastTimeMs = now;
      const more = this.stepSimulation(dt);
      if (!this.tvHasFrame) {
        this.renderLiveTvFeed(0, true);
      }
      this.renderer.render(this.scene, this.camera);
      const done = () => {
        if (this.disposed) return;
        this.renderBusy = false;
        if (this.renderDirty || more) this.requestRender();
      };
      if (this.isSoftwareGl) this.afterDraw(done);
      else done();
    });
  }

  public getTimeOfDay(): TimeOfDay {
    return this.timeOfDay;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.controls.removeEventListener('start', this.handleControlsStart);
    this.controls.removeEventListener('change', this.handleControlsChange);
    this.controls.dispose();
    this.football.attachLiveTvTexture(null);
    disposeObjectTree(this.scene);
    this.mainBuilding.dispose();
    this.brickBuilding.dispose();
    this.people.dispose();
    this.football.dispose();
    this.cricket.dispose();
    this.buses.dispose();
    this.humanAssets.dispose();
    this.environment.dispose();
    this.materials.dispose();
    this.textures.dispose();
    this.tvRT.dispose();
    this.envRT.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
