import * as THREE from 'three';
import { getBmwCar } from './cars';
import { Bmw3DHandle, buildBmw3D } from './bmwModel3d';
import { buildTraffic3D, Traffic3DHandle } from './trafficModel3d';
import {
  createBillboardTexture,
  createContactShadowTexture,
  createSignTexture,
  createTrackTextures,
  TrackTextureSet,
} from './textures3d';
import { COUNTRY_ROAD_THEMES, findSegmentAtZ } from './tracks';
import {
  CameraMode,
  CoinItem,
  CountryRoadId,
  PropType,
  RacerState,
  TrackDefinition,
  TrafficCarState,
} from './types';

export const ROAD_HALF_WIDTH = 9.4; // extra-wide 2-lane grand highway (~18.8m wide)
const CURB_WIDTH = 1.2;
const GRASS_HALF_WIDTH = 128;
const VISIBLE_SEGMENTS_AHEAD = 76;
const VISIBLE_SEGMENTS_BEHIND = 10;
const TOTAL_RIBBON_SEGS = VISIBLE_SEGMENTS_AHEAD + VISIBLE_SEGMENTS_BEHIND;
const CURVE_WORLD_SCALE = 0.22;
const HILL_WORLD_SCALE = 0.36;

export interface Render3DFrameState {
  track: TrackDefinition;
  racers: RacerState[];
  coins?: CoinItem[];
  traffic?: TrafficCarState[];
  focusRacerId: string;
  timeSec: number;
  countdownSec: number;
  isDemoMode: boolean;
  screenShake: number;
  localSpeedRatio: number;
  isLocalBoosting: boolean;
  cameraMode?: CameraMode;
}

interface SegmentPose {
  segIdx: number;
  cx: number;
  cy: number;
  cz: number;
  yaw: number;
  rightX: number;
  rightZ: number;
}

interface Particle3D {
  active: boolean;
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  growRate: number;
  baseOpacity: number;
  life: number;
  maxLife: number;
  startScale: number;
}

const MAX_PARTICLES_3D = 96;
const MAX_COINS_POOL = 24;
const MAX_PROPS_PER_TYPE = 34;
const MAX_CROWD = 520;
const MAX_FLAGS = 68;
const MAX_BARRIERS = (VISIBLE_SEGMENTS_AHEAD + VISIBLE_SEGMENTS_BEHIND + 1) * 2;
const BARRIER_DIST = ROAD_HALF_WIDTH + 4.45; // ~13.85m, safely outside max off-road edge (12.97m)

export function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function buildRibbonGeometry(segCount: number): {
  geo: THREE.BufferGeometry;
  pos: Float32Array;
  uv: Float32Array;
} {
  const vertsPerRow = 2;
  const vertCount = (segCount + 1) * vertsPerRow;
  const pos = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let i = 0; i < segCount; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c);
    indices.push(b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(indices);
  return { geo, pos, uv };
}

export class BmwRoad3DRenderer {
  public readonly isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private container: HTMLElement;

  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private currentTrackId: string | null = null;
  private trackTextures: TrackTextureSet | null = null;
  private contactShadowTex: THREE.CanvasTexture;

  // Dynamic curved road & terrain ribbons
  private roadRibbon: { geo: THREE.BufferGeometry; pos: Float32Array; uv: Float32Array };
  private roadMat: THREE.MeshStandardMaterial;
  private curbLeftRibbon: { geo: THREE.BufferGeometry; pos: Float32Array; uv: Float32Array };
  private curbRightRibbon: { geo: THREE.BufferGeometry; pos: Float32Array; uv: Float32Array };
  private curbMat: THREE.MeshStandardMaterial;
  private grassRibbon: { geo: THREE.BufferGeometry; pos: Float32Array; uv: Float32Array };
  private grassMat: THREE.MeshStandardMaterial;

  // Start/finish checkered strip & 3D gantry
  private startStripMesh: THREE.Mesh;
  private startStripMat: THREE.MeshStandardMaterial;
  private gantryGroup: THREE.Group;
  private startLightMats: THREE.MeshStandardMaterial[] = [];

  // Distant mountain horizon ring
  private mountainRing: THREE.Mesh;
  private mountainMat: THREE.MeshStandardMaterial;

  // Car handles mapped by racer ID
  private carHandles = new Map<string, Bmw3DHandle>();
  private carWheelAngles = new Map<string, number>();

  // Traffic vehicle handles mapped by traffic ID
  private trafficHandles = new Map<string, Traffic3DHandle>();
  private trafficWheelAngles = new Map<string, number>();

  // Pooled spinning gold coins
  private coinPool: THREE.Group[] = [];
  private coinGoldMat: THREE.MeshStandardMaterial;

  // Pooled roadside 3D props
  private propPools = new Map<PropType, THREE.Group[]>();
  private billboardMats: Record<'bavaria' | 'mpower' | 'turbo', THREE.MeshStandardMaterial> | null = null;
  private billboardTexCache = new Map<string, [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture]>();
  private billboardTextures: THREE.CanvasTexture[] = [];
  private signTextures: THREE.CanvasTexture[] = [];
  private sharedPropGeos: THREE.BufferGeometry[] = [];
  private sharedPropMats: THREE.Material[] = [];

  // 3D particle pool (tire smoke, dirt spray, sparks)
  private particles: Particle3D[] = [];
  private particleCursor = 0;

  // Instanced trackside audience, waving flags & safety barriers
  private crowdLegsMesh!: THREE.InstancedMesh;
  private crowdTorsosMesh!: THREE.InstancedMesh;
  private crowdHeadsMesh!: THREE.InstancedMesh;
  private crowdArmsMesh!: THREE.InstancedMesh;
  private crowdPolesMesh!: THREE.InstancedMesh;
  private crowdFlagsMesh!: THREE.InstancedMesh;
  private barrierRailsMesh!: THREE.InstancedMesh;
  private instDummy = new THREE.Object3D();
  private instColor = new THREE.Color();

  // Camera damping & preallocated math scratch
  private camPos = new THREE.Vector3(0, 3.8, 8.2);
  private camTarget = new THREE.Vector3(0, 1.1, -12);
  private camFov = 58;
  private lastCamRoll = 0;
  private lastCameraMode: CameraMode = 'chase';
  private poseBuffer: SegmentPose[] = [];
  private _vecA = new THREE.Vector3();
  private _vecB = new THREE.Vector3();

  constructor(container: HTMLElement) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const width = Math.max(320, container.clientWidth || window.innerWidth);
    const height = Math.max(200, container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.dataset.testid = 'game-canvas';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x9a5850, 0.0046);

    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.4, 420);

    // Balanced 3-point outdoor PBR lighting rig (warm key + cool sky/ground fill + crisp rim)
    this.hemiLight = new THREE.HemisphereLight(0xaad0f5, 0x2a3b2c, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffebd2, 2.35);
    this.sunLight.position.set(28, 36, -24);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.shadow.camera.left = -36;
    this.sunLight.shadow.camera.right = 36;
    this.sunLight.shadow.camera.top = 56;
    this.sunLight.shadow.camera.bottom = -28;
    this.sunLight.shadow.radius = 4;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x88b4f0, 0.72);
    this.rimLight.position.set(-22, 14, 30);
    this.scene.add(this.rimLight);

    this.contactShadowTex = createContactShadowTexture();

    // Build dynamic curved ribbon geometries
    this.roadRibbon = buildRibbonGeometry(TOTAL_RIBBON_SEGS);
    this.roadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.04,
      bumpScale: 0.045,
    });
    const roadMesh = new THREE.Mesh(this.roadRibbon.geo, this.roadMat);
    roadMesh.receiveShadow = true;
    roadMesh.frustumCulled = false;
    this.scene.add(roadMesh);

    this.curbLeftRibbon = buildRibbonGeometry(TOTAL_RIBBON_SEGS);
    this.curbRightRibbon = buildRibbonGeometry(TOTAL_RIBBON_SEGS);
    this.curbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.04,
    });
    const curbL = new THREE.Mesh(this.curbLeftRibbon.geo, this.curbMat);
    const curbR = new THREE.Mesh(this.curbRightRibbon.geo, this.curbMat);
    curbL.receiveShadow = true;
    curbR.receiveShadow = true;
    curbL.frustumCulled = false;
    curbR.frustumCulled = false;
    this.scene.add(curbL, curbR);

    this.grassRibbon = buildRibbonGeometry(TOTAL_RIBBON_SEGS);
    this.grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0.0,
    });
    const grassMesh = new THREE.Mesh(this.grassRibbon.geo, this.grassMat);
    grassMesh.receiveShadow = true;
    grassMesh.frustumCulled = false;
    this.scene.add(grassMesh);

    // Checkered Start/Finish Strip
    const stripGeo = new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, 3.8);
    stripGeo.rotateX(-Math.PI * 0.5);
    this.startStripMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.startStripMesh = new THREE.Mesh(stripGeo, this.startStripMat);
    this.startStripMesh.receiveShadow = true;
    this.startStripMesh.visible = false;
    this.scene.add(this.startStripMesh);

    // 3D Start/Finish Gantry with M-Stripe header & live 3-2-1-GO lights
    this.gantryGroup = this.buildStartGantry();
    this.gantryGroup.visible = false;
    this.scene.add(this.gantryGroup);

    // Ring of distant alpine mountain peaks matching track fog
    const { mesh: mRing, mat: mMat } = this.buildMountainRing();
    this.mountainRing = mRing;
    this.mountainMat = mMat;
    this.scene.add(this.mountainRing);

    // Build PBR gold collectible coin pool
    this.coinGoldMat = new THREE.MeshStandardMaterial({
      color: 0xffc933,
      metalness: 0.96,
      roughness: 0.16,
      emissive: new THREE.Color(0x9a5b00),
      emissiveIntensity: 0.48,
      envMapIntensity: 1.5,
    });
    this.initCoinPool();

    // Build 3D roadside prop pools
    this.initPropPools();

    // Build instanced trackside audience, flags & barriers on both sides of the road
    this.initCrowd();

    // Build 3D particle pool
    this.initParticles();

    // Pre-allocate pose buffer
    for (let i = 0; i <= TOTAL_RIBBON_SEGS; i++) {
      this.poseBuffer.push({ segIdx: 0, cx: 0, cy: 0, cz: 0, yaw: 0, rightX: 1, rightZ: 0 });
    }
  }

  public getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public scheduleAfterDraw(cb: () => void): number {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      return window.setTimeout(cb, 80);
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    let timerId = 0;
    const poll = () => {
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        timerId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        timerId = window.setTimeout(cb, 80);
      }
    };
    timerId = window.setTimeout(poll, 5);
    return timerId;
  }

  public handleResize() {
    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(200, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private getCountryBillboardTextures(
    country?: CountryRoadId
  ): [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture] {
    const key = country ?? 'default';
    const existing = this.billboardTexCache.get(key);
    if (existing) return existing;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const labels: [string, string, string] =
      country === 'india'
        ? ['DELHI GT', 'NH-48', 'MUMBAI']
        : country === 'japan'
        ? ['TOKYO', 'SHUTO EX', 'DRIFT']
        : country === 'usa'
        ? ['ROUTE 66', 'NEVADA', 'V8 POWER']
        : country === 'china'
        ? ['BEIJING', 'DRAGON', 'SHANGHAI']
        : ['BAVARIA', 'M POWER', 'TURBO'];
    const tuple: [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture] = [
      createBillboardTexture(labels[0], maxAniso, country),
      createBillboardTexture(labels[1], maxAniso, country),
      createBillboardTexture(labels[2], maxAniso, country),
    ];
    this.billboardTexCache.set(key, tuple);
    this.billboardTextures.push(...tuple);
    return tuple;
  }

  private applyTrackEnvironment(track: TrackDefinition) {
    const trackKey = `${track.id}:${track.difficulty}:${track.dragDistanceM ?? 0}:${track.country ?? 'default'}`;
    if (this.currentTrackId === trackKey && this.trackTextures) return;
    this.currentTrackId = trackKey;
    this.clearParticles();

    if (this.trackTextures) {
      this.trackTextures.dispose();
    }
    this.trackTextures = createTrackTextures(this.renderer, track);

    const countryTheme = track.country ? COUNTRY_ROAD_THEMES[track.country] : undefined;
    const fogDensity = countryTheme?.fogDensity ?? (track.id === 'autobahn' ? 0.0044 : 0.0042);

    this.scene.environment = this.trackTextures.envMap;
    this.scene.background = this.trackTextures.skyMap;
    this.scene.fog = new THREE.FogExp2(track.palette.fog, fogDensity);

    this.roadMat.map = this.trackTextures.asphaltMap;
    this.roadMat.roughnessMap = this.trackTextures.asphaltRoughnessMap;
    this.roadMat.bumpMap = this.trackTextures.asphaltBumpMap;
    this.roadMat.needsUpdate = true;

    this.curbMat.map = this.trackTextures.rumbleMap;
    this.curbMat.needsUpdate = true;

    this.grassMat.map = this.trackTextures.grassMap;
    this.grassMat.roughnessMap = this.trackTextures.grassRoughnessMap;
    this.grassMat.needsUpdate = true;

    this.startStripMat.map = this.trackTextures.checkerMap;
    this.startStripMat.needsUpdate = true;

    this.mountainMat.color.set(track.palette.mountainFar);

    if (this.billboardMats) {
      const [t0, t1, t2] = this.getCountryBillboardTextures(track.country);
      this.billboardMats.bavaria.map = t0;
      this.billboardMats.mpower.map = t1;
      this.billboardMats.turbo.map = t2;
      this.billboardMats.bavaria.needsUpdate = true;
      this.billboardMats.mpower.needsUpdate = true;
      this.billboardMats.turbo.needsUpdate = true;
    }

    if (track.country === 'india') {
      // Warm golden-hour Indian highway sunlight
      this.hemiLight.color.set(0xffe0b5);
      this.hemiLight.groundColor.set(0x573f28);
      this.hemiLight.intensity = 1.05;
      this.sunLight.color.set(0xffdfa3);
      this.sunLight.intensity = 2.7;
      this.sunLight.position.set(30, 32, -34);
      this.renderer.toneMappingExposure = 1.1;
    } else if (track.country === 'japan') {
      // Moody Shuto Expressway cherry-blossom twilight with crisp cool rim
      this.hemiLight.color.set(0xc084fc);
      this.hemiLight.groundColor.set(0x1f2338);
      this.hemiLight.intensity = 0.85;
      this.sunLight.color.set(0xffb3d1);
      this.sunLight.intensity = 1.85;
      this.sunLight.position.set(22, 26, -32);
      this.renderer.toneMappingExposure = 1.24;
    } else if (track.country === 'usa') {
      // Bright Route 66 red-rock desert daylight
      this.hemiLight.color.set(0xbde0ff);
      this.hemiLight.groundColor.set(0x824e30);
      this.hemiLight.intensity = 1.15;
      this.sunLight.color.set(0xfff5de);
      this.sunLight.intensity = 2.85;
      this.sunLight.position.set(-26, 46, -24);
      this.renderer.toneMappingExposure = 1.06;
    } else if (track.country === 'china') {
      // Imperial crimson-gold dusk glow
      this.hemiLight.color.set(0xff9e7d);
      this.hemiLight.groundColor.set(0x2a1818);
      this.hemiLight.intensity = 0.88;
      this.sunLight.color.set(0xffcb6b);
      this.sunLight.intensity = 2.25;
      this.sunLight.position.set(26, 22, -36);
      this.renderer.toneMappingExposure = 1.18;
    } else if (track.difficulty === 'Drag') {
      // Dramatic warm sunset glow over the Munich Drag Strip
      this.hemiLight.color.set(0xffb88c);
      this.hemiLight.groundColor.set(0x2a2433);
      this.hemiLight.intensity = 0.92;
      this.sunLight.color.set(0xffd280);
      this.sunLight.intensity = 2.75;
      this.sunLight.position.set(28, 22, -40);
      this.renderer.toneMappingExposure = 1.16;
    } else if (track.id === 'autobahn') {
      this.hemiLight.color.set(0x4b74b8);
      this.hemiLight.groundColor.set(0x161d28);
      this.hemiLight.intensity = 0.72;
      this.sunLight.color.set(0xc9ddff);
      this.sunLight.intensity = 1.45;
      this.sunLight.position.set(22, 28, -28);
      this.renderer.toneMappingExposure = 1.24;
    } else if (track.id === 'nurburg') {
      this.hemiLight.color.set(0xcbe0f2);
      this.hemiLight.groundColor.set(0x3a523c);
      this.hemiLight.intensity = 1.05;
      this.sunLight.color.set(0xfff8eb);
      this.sunLight.intensity = 2.45;
      this.sunLight.position.set(-24, 42, -22);
      this.renderer.toneMappingExposure = 1.08;
    } else {
      // Black Forest golden alpine dusk
      this.hemiLight.color.set(0xe8a790);
      this.hemiLight.groundColor.set(0x213d28);
      this.hemiLight.intensity = 0.88;
      this.sunLight.color.set(0xffcf8b);
      this.sunLight.intensity = 2.65;
      this.sunLight.position.set(34, 24, -28);
      this.renderer.toneMappingExposure = 1.12;
    }
  }

  private buildMountainRing() {
    const segs = 64;
    const radius = 260;
    const pos: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      const ridgeH =
        24 + Math.abs(Math.sin(a * 5.0) * 32) + Math.abs(Math.cos(a * 11.0 + 1.2) * 16);
      pos.push(x, -18, z);
      pos.push(x, ridgeH, z);
      if (i < segs) {
        const b = i * 2;
        indices.push(b, b + 2, b + 1);
        indices.push(b + 1, b + 2, b + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: 0x3d3350,
      roughness: 1.0,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    return { mesh, mat };
  }

  private buildStartGantry(): THREE.Group {
    const g = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x222936,
      metalness: 0.78,
      roughness: 0.34,
    });
    const postGeo = new THREE.BoxGeometry(0.65, 10.6, 0.65);
    const beamGeo = new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 2.8, 1.85, 0.85);
    this.sharedPropGeos.push(postGeo, beamGeo);
    this.sharedPropMats.push(steelMat);

    const postL = new THREE.Mesh(postGeo, steelMat);
    postL.position.set(-ROAD_HALF_WIDTH - 1.35, 5.3, 0);
    postL.castShadow = true;
    const postR = new THREE.Mesh(postGeo, steelMat);
    postR.position.set(ROAD_HALF_WIDTH + 1.35, 5.3, 0);
    postR.castShadow = true;

    const beam = new THREE.Mesh(beamGeo, steelMat);
    beam.position.set(0, 9.8, 0);
    beam.castShadow = true;
    g.add(postL, postR, beam);

    // M-stripe header across top of gantry
    const stripeCols = [0x0093d0, 0x1d3c8c, 0xd9252a];
    const sw = (ROAD_HALF_WIDTH * 2 + 2.8) / 3;
    const sGeo = new THREE.BoxGeometry(sw, 0.34, 0.92);
    this.sharedPropGeos.push(sGeo);
    stripeCols.forEach((col, i) => {
      const sm = new THREE.MeshStandardMaterial({ color: col, roughness: 0.25, metalness: 0.3 });
      this.sharedPropMats.push(sm);
      const stripe = new THREE.Mesh(sGeo, sm);
      stripe.position.set(-sw + i * sw, 10.56, 0);
      g.add(stripe);
    });

    // Live 3-2-1-GO starting signal lamps
    const bulbGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.22, 14);
    bulbGeo.rotateX(Math.PI * 0.5);
    this.sharedPropGeos.push(bulbGeo);
    this.startLightMats = [];
    for (let i = 0; i < 3; i++) {
      const lm = new THREE.MeshStandardMaterial({
        color: 0x22e56b,
        emissive: new THREE.Color(0x22e56b),
        emissiveIntensity: 2.2,
        roughness: 0.2,
      });
      this.startLightMats.push(lm);
      this.sharedPropMats.push(lm);
      const bulb = new THREE.Mesh(bulbGeo, lm);
      bulb.position.set((i - 1) * 1.4, 9.55, 0.45);
      g.add(bulb);
    }

    return g;
  }

  private initCoinPool() {
    const discGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.14, 18);
    discGeo.rotateZ(Math.PI * 0.5);
    const rimGeo = new THREE.TorusGeometry(0.66, 0.09, 8, 20);
    rimGeo.rotateY(Math.PI * 0.5);
    this.sharedPropGeos.push(discGeo, rimGeo);

    for (let i = 0; i < MAX_COINS_POOL; i++) {
      const cg = new THREE.Group();
      const disc = new THREE.Mesh(discGeo, this.coinGoldMat);
      disc.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, this.coinGoldMat);
      cg.add(disc, rim);
      cg.scale.setScalar(1.32);
      cg.visible = false;
      this.scene.add(cg);
      this.coinPool.push(cg);
    }
  }

  private initPropPools() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Shared prop geometries & PBR materials
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 2.2, 8);
    const cone1Geo = new THREE.ConeGeometry(2.15, 3.6, 8);
    const cone2Geo = new THREE.ConeGeometry(1.65, 3.0, 8);
    const cone3Geo = new THREE.ConeGeometry(1.15, 2.4, 8);
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x4d3626, roughness: 0.96 });
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x1b4628, roughness: 0.9 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x225532, roughness: 0.88 });

    const lampPoleGeo = new THREE.CylinderGeometry(0.11, 0.15, 6.4, 8);
    const lampArmGeo = new THREE.BoxGeometry(1.8, 0.14, 0.14);
    const lampBulbGeo = new THREE.BoxGeometry(0.65, 0.16, 0.32);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b4452, metalness: 0.82, roughness: 0.32 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffe4ad,
      emissive: new THREE.Color(0xffb84d),
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });

    const boardPostGeo = new THREE.CylinderGeometry(0.12, 0.12, 4.4, 8);
    const boardFaceGeo = new THREE.BoxGeometry(6.8, 2.15, 0.26);
    const [bTexBav, bTexMP, bTexTurbo] = this.getCountryBillboardTextures(undefined);

    // Country landmark geometries & PBR materials
    const palmTrunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 6.2, 7);
    const palmFrondGeo = new THREE.BoxGeometry(0.62, 0.12, 3.2);
    const palmMat = new THREE.MeshStandardMaterial({ color: 0x2f7a2d, roughness: 0.86 });
    const palmBarkMat = new THREE.MeshStandardMaterial({ color: 0x7a5634, roughness: 0.94 });

    const sakuraClusterGeo = new THREE.DodecahedronGeometry(1.45, 0);
    const sakuraMat1 = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.84 });
    const sakuraMat2 = new THREE.MeshStandardMaterial({ color: 0xfbcfe8, roughness: 0.82 });

    const cactusStemGeo = new THREE.CylinderGeometry(0.32, 0.38, 4.6, 8);
    const cactusArmGeo = new THREE.CylinderGeometry(0.2, 0.24, 1.5, 7);
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x3b7a44, roughness: 0.9 });

    const archPillarGeo = new THREE.CylinderGeometry(0.32, 0.38, 9.6, 10);
    const archBeamGeo = new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 4.4, 0.9, 0.9);
    const archRoofGeo = new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 5.6, 0.42, 1.65);
    const lanternGeo = new THREE.SphereGeometry(0.46, 8, 8);
    const archRedMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45, metalness: 0.2 });
    const archGoldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32, metalness: 0.72 });
    const lanternGlowMat = new THREE.MeshStandardMaterial({
      color: 0xff6b4a,
      emissive: new THREE.Color(0xff4500),
      emissiveIntensity: 2.2,
      roughness: 0.25,
    });

    const tireGeo = new THREE.TorusGeometry(0.46, 0.18, 8, 12);
    tireGeo.rotateX(Math.PI * 0.5);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.92 });

    const standBaseGeo = new THREE.BoxGeometry(5.6, 3.2, 12);
    const standRoofGeo = new THREE.BoxGeometry(6.8, 0.35, 13.2);
    const standMat = new THREE.MeshStandardMaterial({ color: 0x262f3d, roughness: 0.72, metalness: 0.25 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xd9252a, roughness: 0.42, metalness: 0.3 });

    const signPostGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.3, 6);
    const signFaceGeo = new THREE.BoxGeometry(1.5, 1.0, 0.12);
    const signL = createSignTexture('<', '#141923', '#f59e0b', maxAniso);
    const signR = createSignTexture('>', '#141923', '#f59e0b', maxAniso);
    const sign100 = createSignTexture('100', '#f4f1ea', '#11161f', maxAniso);
    const sign50 = createSignTexture('50', '#f4f1ea', '#d9252a', maxAniso);
    this.signTextures.push(signL, signR, sign100, sign50);

    const hwyPostGeo = new THREE.BoxGeometry(0.45, 9.8, 0.45);
    const hwyBeamGeo = new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 2.6, 1.1, 0.5);

    this.sharedPropGeos.push(
      trunkGeo,
      cone1Geo,
      cone2Geo,
      cone3Geo,
      palmTrunkGeo,
      palmFrondGeo,
      sakuraClusterGeo,
      cactusStemGeo,
      cactusArmGeo,
      archPillarGeo,
      archBeamGeo,
      archRoofGeo,
      lanternGeo,
      lampPoleGeo,
      lampArmGeo,
      lampBulbGeo,
      boardPostGeo,
      boardFaceGeo,
      tireGeo,
      standBaseGeo,
      standRoofGeo,
      signPostGeo,
      signFaceGeo,
      hwyPostGeo,
      hwyBeamGeo
    );
    this.sharedPropMats.push(
      barkMat,
      leafMat1,
      leafMat2,
      palmMat,
      palmBarkMat,
      sakuraMat1,
      sakuraMat2,
      cactusMat,
      archRedMat,
      archGoldMat,
      lanternGlowMat,
      poleMat,
      bulbMat,
      tireMat,
      standMat,
      roofMat
    );

    const makeBoardMat = (tex: THREE.CanvasTexture) => {
      const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.15 });
      this.sharedPropMats.push(m);
      return m;
    };
    const matBav = makeBoardMat(bTexBav);
    const matMP = makeBoardMat(bTexMP);
    const matTurbo = makeBoardMat(bTexTurbo);
    this.billboardMats = { bavaria: matBav, mpower: matMP, turbo: matTurbo };

    const boardMats: Record<string, THREE.Material> = {
      'billboard-bavaria': matBav,
      'billboard-mpower': matMP,
      'billboard-turbo': matTurbo,
      'sign-arrow-l': makeBoardMat(signL),
      'sign-arrow-r': makeBoardMat(signR),
      'marker-100': makeBoardMat(sign100),
      'marker-50': makeBoardMat(sign50),
    };

    const createPropMesh = (type: PropType): THREE.Group => {
      const g = new THREE.Group();
      if (type === 'pine') {
        const trunk = new THREE.Mesh(trunkGeo, barkMat);
        trunk.position.y = 1.1;
        trunk.castShadow = true;
        const c1 = new THREE.Mesh(cone1Geo, leafMat1);
        c1.position.y = 3.2;
        c1.castShadow = true;
        const c2 = new THREE.Mesh(cone2Geo, leafMat2);
        c2.position.y = 5.0;
        c2.castShadow = true;
        const c3 = new THREE.Mesh(cone3Geo, leafMat1);
        c3.position.y = 6.5;
        c3.castShadow = true;
        g.add(trunk, c1, c2, c3);
      } else if (type === 'palm') {
        // India coastal/highway palm tree
        const trunk = new THREE.Mesh(palmTrunkGeo, palmBarkMat);
        trunk.position.set(0, 3.0, 0);
        trunk.rotation.z = 0.08;
        trunk.castShadow = true;
        g.add(trunk);
        for (let f = 0; f < 6; f++) {
          const ang = (f / 6) * Math.PI * 2;
          const frond = new THREE.Mesh(palmFrondGeo, palmMat);
          frond.position.set(
            0.22 + Math.sin(ang) * 1.4,
            5.85,
            Math.cos(ang) * 1.4
          );
          frond.rotation.set(0.32, ang, 0);
          frond.castShadow = true;
          g.add(frond);
        }
      } else if (type === 'tree-sakura') {
        // Japan cherry-blossom sakura tree
        const trunk = new THREE.Mesh(trunkGeo, barkMat);
        trunk.scale.set(1.15, 1.5, 1.15);
        trunk.position.y = 1.6;
        trunk.castShadow = true;
        const b1 = new THREE.Mesh(sakuraClusterGeo, sakuraMat1);
        b1.position.set(0, 4.35, 0);
        b1.scale.set(1.45, 0.95, 1.3);
        const b2 = new THREE.Mesh(sakuraClusterGeo, sakuraMat2);
        b2.position.set(-1.1, 3.9, 0.45);
        b2.scale.set(0.95, 0.8, 0.95);
        const b3 = new THREE.Mesh(sakuraClusterGeo, sakuraMat2);
        b3.position.set(1.05, 4.0, -0.35);
        b3.scale.set(1.0, 0.82, 0.95);
        g.add(trunk, b1, b2, b3);
      } else if (type === 'cactus') {
        // USA Route 66 desert saguaro cactus
        const stem = new THREE.Mesh(cactusStemGeo, cactusMat);
        stem.position.y = 2.3;
        stem.castShadow = true;
        const armL = new THREE.Mesh(cactusArmGeo, cactusMat);
        armL.position.set(-0.62, 2.55, 0);
        armL.rotation.z = 0.25;
        const armR = new THREE.Mesh(cactusArmGeo, cactusMat);
        armR.position.set(0.62, 3.05, 0);
        armR.rotation.z = -0.22;
        g.add(stem, armL, armR);
      } else if (type === 'lantern-arch') {
        // China imperial red/gold highway arch with glowing lanterns
        const pl = new THREE.Mesh(archPillarGeo, archRedMat);
        pl.position.set(-ROAD_HALF_WIDTH - 1.55, 4.8, 0);
        const pr = new THREE.Mesh(archPillarGeo, archRedMat);
        pr.position.set(ROAD_HALF_WIDTH + 1.55, 4.8, 0);
        const beam = new THREE.Mesh(archBeamGeo, archRedMat);
        beam.position.set(0, 9.25, 0);
        const roof = new THREE.Mesh(archRoofGeo, archGoldMat);
        roof.position.set(0, 9.9, 0);
        g.add(pl, pr, beam, roof);
        for (const lx of [-6.2, 0, 6.2]) {
          const lant = new THREE.Mesh(lanternGeo, lanternGlowMat);
          lant.position.set(lx, 8.2, 0);
          g.add(lant);
        }
      } else if (type === 'lamp') {
        const pole = new THREE.Mesh(lampPoleGeo, poleMat);
        pole.position.y = 3.2;
        pole.castShadow = true;
        const arm = new THREE.Mesh(lampArmGeo, poleMat);
        arm.position.set(0.75, 6.25, 0);
        const bulb = new THREE.Mesh(lampBulbGeo, bulbMat);
        bulb.position.set(1.38, 6.12, 0);
        g.add(pole, arm, bulb);
      } else if (type === 'tire-stack') {
        for (let t = 0; t < 3; t++) {
          const ring = new THREE.Mesh(tireGeo, tireMat);
          ring.position.y = 0.2 + t * 0.34;
          ring.castShadow = true;
          g.add(ring);
        }
      } else if (type === 'grandstand') {
        // Grounded stepped concrete seating + vertical steel columns supporting roof canopy
        const tier1 = new THREE.Mesh(standBaseGeo, standMat);
        tier1.scale.set(1.0, 0.52, 1.0);
        tier1.position.y = 0.84;
        tier1.castShadow = true;
        tier1.receiveShadow = true;

        const tier2 = new THREE.Mesh(standBaseGeo, standMat);
        tier2.scale.set(0.68, 0.9, 0.98);
        tier2.position.set(0, 1.95, 0);
        tier2.castShadow = true;
        tier2.receiveShadow = true;

        const roof = new THREE.Mesh(standRoofGeo, roofMat);
        roof.position.y = 5.2;
        roof.castShadow = true;

        // 4 steel support pillars connecting roof cleanly down to the base
        for (const pz of [-5.4, 5.4]) {
          for (const px of [-2.4, 2.4]) {
            const col = new THREE.Mesh(boardPostGeo, poleMat);
            col.scale.set(1.4, 1.18, 1.4);
            col.position.set(px, 2.6, pz);
            col.castShadow = true;
            g.add(col);
          }
        }
        g.add(tier1, tier2, roof);

        // Seated cheering spectators packed onto both stepped grandstand rows
        const gsBodyGeo = new THREE.BoxGeometry(0.46, 0.72, 0.42);
        const gsHeadGeo = new THREE.SphereGeometry(0.18, 5, 5);
        const gsShirtHex = [0x0093d0, 0xd9252a, 0xf1f5f9, 0x1d3c8c, 0xf59e0b, 0x38bdf8, 0x15803d, 0x991b1b];
        const gsSkinHex = [0xf1c7a5, 0xdca47a, 0xb87a52, 0x8c5636];
        this.sharedPropGeos.push(gsBodyGeo, gsHeadGeo);
        const gsShirtMats = gsShirtHex.map((hex) => {
          const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.88, envMapIntensity: 0.35 });
          this.sharedPropMats.push(m);
          return m;
        });
        const gsSkinMats = gsSkinHex.map((hex) => {
          const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.82, envMapIntensity: 0.3 });
          this.sharedPropMats.push(m);
          return m;
        });
        for (let row = 0; row < 2; row++) {
          const rowY = row === 0 ? 2.08 : 3.76;
          for (let side = -1; side <= 1; side += 2) {
            const rx = side * (row === 0 ? 2.52 : 1.15);
            for (let s = 0; s < 8; s++) {
              const sz = -4.6 + s * 1.32;
              const pick = (s * 3 + row * 5 + (side > 0 ? 2 : 0)) % gsShirtMats.length;
              const torso = new THREE.Mesh(gsBodyGeo, gsShirtMats[pick]);
              torso.position.set(rx, rowY, sz);
              const head = new THREE.Mesh(gsHeadGeo, gsSkinMats[(s + row) % gsSkinMats.length]);
              head.position.set(rx, rowY + 0.52, sz);
              g.add(torso, head);
            }
          }
        }
      } else if (type === 'gantry-highway') {
        const pl = new THREE.Mesh(hwyPostGeo, poleMat);
        pl.position.set(-ROAD_HALF_WIDTH - 1.25, 4.9, 0);
        const pr = new THREE.Mesh(hwyPostGeo, poleMat);
        pr.position.set(ROAD_HALF_WIDTH + 1.25, 4.9, 0);
        const bm = new THREE.Mesh(hwyBeamGeo, poleMat);
        bm.position.set(0, 9.3, 0);
        g.add(pl, pr, bm);
      } else if (type.startsWith('billboard-')) {
        const p1 = new THREE.Mesh(boardPostGeo, poleMat);
        p1.position.set(-2.2, 2.2, 0);
        const p2 = new THREE.Mesh(boardPostGeo, poleMat);
        p2.position.set(2.2, 2.2, 0);
        const face = new THREE.Mesh(boardFaceGeo, boardMats[type]);
        face.position.y = 4.6;
        face.castShadow = true;
        g.add(p1, p2, face);
      } else {
        const post = new THREE.Mesh(signPostGeo, poleMat);
        post.position.y = 1.15;
        const face = new THREE.Mesh(signFaceGeo, boardMats[type] || boardMats['sign-arrow-r']);
        face.position.y = 2.4;
        g.add(post, face);
      }
      return g;
    };

    const allTypes: PropType[] = [
      'pine',
      'palm',
      'tree-sakura',
      'cactus',
      'lantern-arch',
      'lamp',
      'billboard-bavaria',
      'billboard-mpower',
      'billboard-turbo',
      'marker-100',
      'marker-50',
      'tire-stack',
      'grandstand',
      'sign-arrow-l',
      'sign-arrow-r',
      'gantry-highway',
    ];
    for (const t of allTypes) {
      const cap =
        t === 'pine' || t === 'palm' || t === 'tree-sakura' || t === 'cactus'
          ? MAX_PROPS_PER_TYPE
          : t === 'lamp' || t === 'tire-stack'
          ? 20
          : t === 'grandstand' || t === 'gantry-highway' || t === 'lantern-arch'
          ? 6
          : 10;
      const pool: THREE.Group[] = [];
      for (let i = 0; i < cap; i++) {
        const m = createPropMesh(t);
        m.visible = false;
        this.scene.add(m);
        pool.push(m);
      }
      this.propPools.set(t, pool);
    }
  }

  private initCrowd() {
    const legGeo = new THREE.BoxGeometry(0.38, 0.62, 0.24);
    const torsoGeo = new THREE.BoxGeometry(0.5, 0.72, 0.28);
    const headGeo = new THREE.SphereGeometry(0.19, 6, 5);
    const armGeo = new THREE.BoxGeometry(0.14, 0.5, 0.14);
    const poleGeo = new THREE.CylinderGeometry(0.025, 0.025, 2.35, 5);
    const flagGeo = new THREE.BoxGeometry(0.92, 0.54, 0.04);
    const barrierGeo = new THREE.BoxGeometry(0.26, 0.68, 1.0);

    const clothMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.35,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.0,
      envMapIntensity: 0.3,
    });
    const flagMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.45,
      metalness: 0.7,
    });
    const barrierMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.58,
      metalness: 0.32,
      envMapIntensity: 0.45,
    });

    this.sharedPropGeos.push(legGeo, torsoGeo, headGeo, armGeo, poleGeo, flagGeo, barrierGeo);
    this.sharedPropMats.push(clothMat, skinMat, flagMat, poleMat, barrierMat);

    const makeInst = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      count: number,
      castShadow = false
    ) => {
      const m = new THREE.InstancedMesh(geo, mat, count);
      m.frustumCulled = false;
      m.castShadow = castShadow;
      m.receiveShadow = true;
      m.count = 0;
      this.scene.add(m);
      return m;
    };

    this.crowdLegsMesh = makeInst(legGeo, clothMat, MAX_CROWD);
    this.crowdTorsosMesh = makeInst(torsoGeo, clothMat, MAX_CROWD, true);
    this.crowdHeadsMesh = makeInst(headGeo, skinMat, MAX_CROWD);
    this.crowdArmsMesh = makeInst(armGeo, clothMat, MAX_CROWD * 2);
    this.crowdPolesMesh = makeInst(poleGeo, poleMat, MAX_FLAGS);
    this.crowdFlagsMesh = makeInst(flagGeo, flagMat, MAX_FLAGS);
    this.barrierRailsMesh = makeInst(barrierGeo, barrierMat, MAX_BARRIERS);
  }

  private initParticles() {
    const geo = new THREE.SphereGeometry(0.32, 6, 6);
    this.sharedPropGeos.push(geo);
    for (let i = 0; i < MAX_PARTICLES_3D; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe6edf2,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      });
      this.sharedPropMats.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        active: false,
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 0,
        growRate: 1.4,
        baseOpacity: 0.65,
        life: 0,
        maxLife: 0.4,
        startScale: 1,
      });
    }
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    color: number,
    maxLife: number,
    startScale: number,
    gravity = 0,
    growRate = 1.4,
    baseOpacity = 0.65
  ) {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES_3D;
    p.active = true;
    p.life = 0;
    p.maxLife = maxLife;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.gravity = gravity;
    p.growRate = growRate;
    p.baseOpacity = baseOpacity;
    p.startScale = startScale;
    p.mesh.position.set(x, y, z);
    p.mesh.scale.setScalar(startScale);
    const mat = p.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(color);
    mat.opacity = baseOpacity;
    p.mesh.visible = true;
  }

  public triggerTakedownExplosion(worldX: number, worldY: number, worldZ: number, dir = 1) {
    const sparkPalette = [0xffffff, 0xfff08a, 0xffaa22, 0xff5a12, 0xff3300];
    // Core flash + fiery embers arcing outward under gravity
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 4.5 + Math.random() * 11.5;
      const color = i < 3 ? sparkPalette[0] : sparkPalette[1 + (i % 4)];
      this.spawnParticle(
        worldX + (Math.random() - 0.5) * 1.4,
        worldY + 0.55 + Math.random() * 0.7,
        worldZ + (Math.random() - 0.5) * 1.8,
        Math.cos(angle) * spd + dir * 4.5,
        4.5 + Math.random() * 9.5,
        Math.sin(angle) * spd + 2.5,
        color,
        0.38 + Math.random() * 0.34,
        i < 3 ? 1.9 : 0.42 + Math.random() * 0.55,
        18,
        i < 3 ? 2.2 : -0.45,
        0.95
      );
    }

    // Thick billowing dark/charcoal smoke puffs rising from the crash
    const smokePalette = [0x1c1e22, 0x2d3036, 0x454952, 0x2b1d14];
    for (let i = 0; i < 12; i++) {
      this.spawnParticle(
        worldX + (Math.random() - 0.5) * 2.0,
        worldY + 0.45 + Math.random() * 0.85,
        worldZ + (Math.random() - 0.5) * 2.2,
        (Math.random() - 0.5) * 5.0 + dir * 2.2,
        2.4 + Math.random() * 3.8,
        2.0 + Math.random() * 5.5,
        smokePalette[i % smokePalette.length],
        0.72 + Math.random() * 0.48,
        1.15 + Math.random() * 0.8,
        -1.6,
        2.4,
        0.72
      );
    }
  }

  public triggerTakedownForRacer(racerId: string, dir = 1) {
    const handle = this.carHandles.get(racerId);
    if (!handle || !handle.group.visible) return;
    const pos = handle.group.position;
    this.triggerTakedownExplosion(pos.x, pos.y, pos.z, dir);
  }

  public triggerTakedownForTraffic(trafficId: string, dir = 1) {
    const handle = this.trafficHandles.get(trafficId);
    if (!handle || !handle.group.visible) return;
    const pos = handle.group.position;
    this.triggerTakedownExplosion(pos.x, pos.y, pos.z, dir);
  }

  public clearParticles() {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.active = false;
      p.life = 0;
      p.mesh.visible = false;
    }
    this.particleCursor = 0;
  }

  public updateParticles(dt: number, localRacer: RacerState | undefined) {
    const safeDt = Math.min(dt, 0.05);
    for (let i = 0; i < MAX_PARTICLES_3D; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += safeDt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= p.gravity * safeDt;
      p.mesh.position.x += p.vx * safeDt;
      p.mesh.position.y += p.vy * safeDt;
      p.mesh.position.z += p.vz * safeDt;
      const frac = p.life / p.maxLife;
      const scale = Math.max(0.08, p.startScale * (1 + frac * p.growRate));
      p.mesh.scale.setScalar(scale);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - frac) * p.baseOpacity;
    }

    if (!localRacer) return;
    const lx = localRacer.x * ROAD_HALF_WIDTH;

    if (localRacer.isDrifting) {
      const side = Math.random() > 0.5 ? -0.95 : 0.95;
      this.spawnParticle(
        lx + side,
        0.25,
        1.5,
        (Math.random() - 0.5) * 2.2 - localRacer.driftFactor * 1.6,
        1.1 + Math.random() * 0.9,
        5 + Math.random() * 3,
        0xdce3ea,
        0.42,
        0.75
      );
    }

    if (localRacer.isOffRoad && localRacer.speed > 18) {
      const side = Math.random() > 0.5 ? -0.95 : 0.95;
      this.spawnParticle(
        lx + side,
        0.2,
        1.4,
        (Math.random() - 0.5) * 3.0,
        1.6 + Math.random() * 1.4,
        4 + Math.random() * 3,
        Math.random() > 0.5 ? 0x614c33 : 0x386632,
        0.34,
        0.55
      );
    }

    if (localRacer.bumpTimer > 0.55) {
      this.spawnParticle(
        lx + (Math.random() - 0.5) * 1.4,
        0.75,
        -0.5 + (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 5.0,
        2.5 + Math.random() * 2,
        (Math.random() - 0.5) * 4,
        0xffb347,
        0.24,
        0.42
      );
    }
  }

  private getOrCreateCarHandle(racer: RacerState, isLocal: boolean): Bmw3DHandle {
    const existing = this.carHandles.get(racer.id);
    const desiredCop = Boolean(racer.isCop);
    if (
      existing &&
      existing.carId === racer.carId &&
      existing.isCop === desiredCop &&
      existing.label === racer.name
    ) {
      return existing;
    }
    if (existing) {
      this.scene.remove(existing.group);
      existing.dispose();
    }
    const handle = buildBmw3D(getBmwCar(racer.carId), this.contactShadowTex, {
      isCop: desiredCop,
      label: racer.name,
      isLocal,
      isSoftwareGl: this.isSoftwareGl,
    });
    this.scene.add(handle.group);
    this.carHandles.set(racer.id, handle);
    return handle;
  }

  private buildRibbonGeometryFromPoses(
    ribbon: { geo: THREE.BufferGeometry; pos: Float32Array; uv: Float32Array },
    poses: SegmentPose[],
    leftOff: number,
    rightOff: number,
    yOffset: number,
    uvVScale: number,
    baseZOffset: number
  ) {
    const pos = ribbon.pos;
    const uv = ribbon.uv;
    for (let i = 0; i <= TOTAL_RIBBON_SEGS; i++) {
      const p = poses[i];
      const pi = i * 6;
      pos[pi] = p.cx + p.rightX * leftOff;
      pos[pi + 1] = p.cy + yOffset;
      pos[pi + 2] = p.cz + p.rightZ * leftOff;
      pos[pi + 3] = p.cx + p.rightX * rightOff;
      pos[pi + 4] = p.cy + yOffset;
      pos[pi + 5] = p.cz + p.rightZ * rightOff;

      const ui = i * 4;
      const vCoord = (baseZOffset + i) * uvVScale;
      uv[ui] = 0;
      uv[ui + 1] = vCoord;
      uv[ui + 2] = 1;
      uv[ui + 3] = vCoord;
    }
    ribbon.geo.attributes.position.needsUpdate = true;
    ribbon.geo.attributes.uv.needsUpdate = true;
    ribbon.geo.computeVertexNormals();
  }

  private samplePoseForZ(
    track: TrackDefinition,
    focusZ: number,
    fracInSeg: number,
    targetZ: number,
    poses: SegmentPose[],
    focusPoseIndex: number
  ): { x: number; y: number; z: number; yaw: number; rightX: number; rightZ: number } | null {
    const halfLen = track.totalLength * 0.5;
    let dz = targetZ - focusZ;
    if (dz > halfLen) dz -= track.totalLength;
    if (dz < -halfLen) dz += track.totalLength;

    // Include fracInSeg so interpolated car/coin poses stay locked cleanly on the road with zero segment jump
    const segFloat = focusPoseIndex + fracInSeg + dz / track.segmentLength;
    if (segFloat < 0 || segFloat >= TOTAL_RIBBON_SEGS) return null;

    const i0 = Math.floor(segFloat);
    const t = segFloat - i0;
    const p0 = poses[i0];
    const p1 = poses[i0 + 1];

    return {
      x: p0.cx + (p1.cx - p0.cx) * t,
      y: p0.cy + (p1.cy - p0.cy) * t,
      z: p0.cz + (p1.cz - p0.cz) * t,
      yaw: p0.yaw + (p1.yaw - p0.yaw) * t,
      rightX: p0.rightX + (p1.rightX - p0.rightX) * t,
      rightZ: p0.rightZ + (p1.rightZ - p0.rightZ) * t,
    };
  }

  public render(state: Render3DFrameState) {
    const { track, racers, focusRacerId, timeSec, countdownSec, isDemoMode, screenShake, isLocalBoosting } =
      state;
    const focusRacer = racers.find((r) => r.id === focusRacerId) ?? racers[0];
    if (!focusRacer) return;

    this.applyTrackEnvironment(track);

    const segLen = track.segmentLength;
    const numSegs = track.segments.length;
    const focusSeg = findSegmentAtZ(track, focusRacer.z);
    const fracInSeg = (((focusRacer.z % segLen) + segLen) % segLen) / segLen;
    const focusWorldY =
      (focusSeg.p1.y + (focusSeg.p2.y - focusSeg.p1.y) * fracInSeg) * HILL_WORLD_SCALE;

    // 1. Build mathematically exact curved-world segment poses anchored with focus car at z = 0, y = 0
    const focusPoseIdx = VISIBLE_SEGMENTS_BEHIND;
    const startSegIdx = (focusSeg.index - focusPoseIdx + numSegs) % numSegs;

    // Anchor p1 of the current segment at cz = +fracInSeg * segLen, cy = exact elevation relative to car
    let accX = 0;
    let accZ = fracInSeg * segLen;
    let heading = 0; // 0 points strictly along -Z

    const focusBasePose = this.poseBuffer[focusPoseIdx];
    focusBasePose.segIdx = focusSeg.index;
    focusBasePose.cx = 0;
    focusBasePose.cy = focusSeg.p1.y * HILL_WORLD_SCALE - focusWorldY;
    focusBasePose.cz = accZ;
    focusBasePose.yaw = 0;
    focusBasePose.rightX = 1;
    focusBasePose.rightZ = 0;

    // Integrate forward from focusPoseIdx + 1 .. TOTAL_RIBBON_SEGS
    for (let i = focusPoseIdx + 1; i <= TOTAL_RIBBON_SEGS; i++) {
      const prevSegIdx = (startSegIdx + i - 1) % numSegs;
      const segIdx = (startSegIdx + i) % numSegs;
      const prevSeg = track.segments[prevSegIdx];
      const seg = track.segments[segIdx];
      accX += Math.sin(heading) * segLen;
      accZ -= Math.cos(heading) * segLen;
      heading += prevSeg.curve * CURVE_WORLD_SCALE * 0.048;
      const pose = this.poseBuffer[i];
      pose.segIdx = segIdx;
      pose.cx = accX;
      pose.cy = seg.p1.y * HILL_WORLD_SCALE - focusWorldY;
      pose.cz = accZ;
      pose.yaw = -heading;
      pose.rightX = Math.cos(heading);
      pose.rightZ = Math.sin(heading);
    }

    // Integrate backward from focusPoseIdx - 1 .. 0 (exact inverse of forward step!)
    accX = 0;
    accZ = fracInSeg * segLen;
    heading = 0;
    for (let i = focusPoseIdx - 1; i >= 0; i--) {
      const segIdx = (startSegIdx + i) % numSegs;
      const seg = track.segments[segIdx];
      heading -= seg.curve * CURVE_WORLD_SCALE * 0.048;
      accX -= Math.sin(heading) * segLen;
      accZ += Math.cos(heading) * segLen;
      const pose = this.poseBuffer[i];
      pose.segIdx = segIdx;
      pose.cx = accX;
      pose.cy = seg.p1.y * HILL_WORLD_SCALE - focusWorldY;
      pose.cz = accZ;
      pose.yaw = -heading;
      pose.rightX = Math.cos(heading);
      pose.rightZ = Math.sin(heading);
    }

    // 2. Update curved PBR road, rumble curbs, and wide horizon grass terrain ribbons
    const uvShift = startSegIdx;
    this.buildRibbonGeometryFromPoses(
      this.roadRibbon,
      this.poseBuffer,
      -ROAD_HALF_WIDTH,
      ROAD_HALF_WIDTH,
      0,
      0.25,
      uvShift
    );
    this.buildRibbonGeometryFromPoses(
      this.curbLeftRibbon,
      this.poseBuffer,
      -ROAD_HALF_WIDTH - CURB_WIDTH,
      -ROAD_HALF_WIDTH,
      0.025,
      0.55,
      uvShift
    );
    this.buildRibbonGeometryFromPoses(
      this.curbRightRibbon,
      this.poseBuffer,
      ROAD_HALF_WIDTH,
      ROAD_HALF_WIDTH + CURB_WIDTH,
      0.025,
      0.55,
      uvShift
    );
    this.buildRibbonGeometryFromPoses(
      this.grassRibbon,
      this.poseBuffer,
      -GRASS_HALF_WIDTH,
      GRASS_HALF_WIDTH,
      -0.06,
      0.16,
      uvShift
    );

    // 3. Place pooled roadside props & Start/Finish Gantry cleanly on ground
    const usedCounts = new Map<PropType, number>();
    let gantryPlaced = false;
    let stripPlaced = false;

    for (let i = 1; i < TOTAL_RIBBON_SEGS - 1; i++) {
      const p = this.poseBuffer[i];
      const seg = track.segments[p.segIdx];

      if (seg.index === 1 && !gantryPlaced) {
        gantryPlaced = true;
        this.gantryGroup.visible = true;
        this.gantryGroup.position.set(p.cx, p.cy, p.cz);
        this.gantryGroup.rotation.set(0, p.yaw, 0);
        for (let l = 0; l < 3; l++) {
          const lm = this.startLightMats[l];
          if (countdownSec > 0) {
            const on = 3 - l <= countdownSec;
            lm.color.setHex(on ? 0xff2a2a : 0x3b1518);
            lm.emissive.setHex(on ? 0xff2a2a : 0x1a080a);
            lm.emissiveIntensity = on ? 3.2 : 0.2;
          } else {
            lm.color.setHex(0x22e56b);
            lm.emissive.setHex(0x22e56b);
            lm.emissiveIntensity = 2.6;
          }
        }
      }

      const dragFinishIdx =
        track.difficulty === 'Drag'
          ? Math.round((14 + (track.dragDistanceM ?? 400)) / track.segmentLength)
          : -1;
      if ((seg.index === 0 || (dragFinishIdx > 0 && seg.index === dragFinishIdx)) && !stripPlaced) {
        stripPlaced = true;
        this.startStripMesh.visible = true;
        this.startStripMesh.position.set(p.cx, p.cy + 0.02, p.cz);
        this.startStripMesh.rotation.set(0, p.yaw, 0);
      }

      for (const prop of seg.props) {
        const pool = this.propPools.get(prop.type);
        if (!pool) continue;
        const idx = usedCounts.get(prop.type) ?? 0;
        if (idx >= pool.length) continue;
        usedCounts.set(prop.type, idx + 1);
        const mesh = pool[idx];
        mesh.visible = true;
        const sideSign = Math.sign(prop.offset) || 1;
        let baseOffset = prop.offset;
        if (prop.type === 'grandstand') {
          baseOffset = sideSign * 2.42;
        } else if (prop.type === 'pine' || prop.type === 'palm' || prop.type === 'tree-sakura' || prop.type === 'cactus') {
          baseOffset = sideSign * Math.max(Math.abs(prop.offset), 1.95);
        } else if (prop.type.startsWith('billboard-')) {
          baseOffset = sideSign * Math.max(Math.abs(prop.offset), 1.88);
        } else if (prop.type === 'tire-stack') {
          baseOffset = sideSign * 1.24;
        } else if (prop.type === 'lamp') {
          baseOffset = sideSign * 1.34;
        }
        const latWorld = prop.type === 'lantern-arch' ? 0 : baseOffset * (ROAD_HALF_WIDTH + 0.55);
        mesh.position.set(p.cx + p.rightX * latWorld, p.cy - 0.05, p.cz + p.rightZ * latWorld);
        // Flip lamp arms inward toward road
        if (prop.type === 'lamp') {
          mesh.rotation.set(0, p.yaw + (prop.offset > 0 ? Math.PI : 0), 0);
        } else if (prop.type === 'pine' || prop.type === 'palm' || prop.type === 'tree-sakura' || prop.type === 'cactus') {
          const scaleVar = 0.88 + ((seg.index * 13) % 7) * 0.05;
          mesh.scale.setScalar(scaleVar);
          mesh.rotation.set(0, (seg.index * 1.7) % (Math.PI * 2), 0);
        } else {
          mesh.rotation.set(0, p.yaw, 0);
        }
      }
    }

    // Hide unused pooled props
    for (const [type, pool] of this.propPools.entries()) {
      const used = usedCounts.get(type) ?? 0;
      for (let i = used; i < pool.length; i++) {
        pool[i].visible = false;
      }
    }
    if (!gantryPlaced) this.gantryGroup.visible = false;
    if (!stripPlaced) this.startStripMesh.visible = false;

    // 3b. Populate sleek trackside barriers + cheering spectators & waving flags along BOTH sides of the track
    const shirtPalette = [
      0x0093d0, // BMW sky blue
      0xd9252a, // Motorsport crimson
      0xf1f5f9, // Crisp white
      0x1d3c8c, // Bavarian navy
      0xf59e0b, // Warm amber
      0x15803d, // Alpine green
      0x334155, // Slate jacket
      0xbe123c, // Rose red
      0x38bdf8, // Light blue
      0xe2e8f0, // Silver hoodie
    ];
    const pantPalette = [0x1e293b, 0x334155, 0x1e3a5f, 0x3f3f46, 0x57534e];
    const skinPalette = [0xf1c7a5, 0xdca47a, 0xb87a52, 0x8c5636, 0xf6d5bc];
    const flagPalette =
      track.country === 'india'
        ? [0xff9933, 0xf8fafc, 0x138808, 0xff9933, 0x138808]
        : track.country === 'japan'
        ? [0xf8fafc, 0xdc2626, 0xf9a8d4, 0xf8fafc, 0xdc2626]
        : track.country === 'usa'
        ? [0x1d4ed8, 0xf8fafc, 0xdc2626, 0x1d4ed8, 0xdc2626]
        : track.country === 'china'
        ? [0xdc2626, 0xfacc15, 0xdc2626, 0xf59e0b, 0xdc2626]
        : [0x0093d0, 0xd9252a, 0xf4f1ea, 0x1d3c8c, 0xf59e0b];

    let crowdIdx = 0;
    let armIdx = 0;
    let flagIdx = 0;
    let barrierIdx = 0;
    const dummy = this.instDummy;
    const col = this.instColor;

    // Keep trackside crowd dense near camera (up to 48 segments ahead) and behind
    const crowdEndIdx = Math.min(TOTAL_RIBBON_SEGS - 1, focusPoseIdx + 54);
    for (let i = 1; i < crowdEndIdx; i++) {
      const p = this.poseBuffer[i];
      const nextP = this.poseBuffer[i + 1];
      const seg = track.segments[p.segIdx];
      const midX = (p.cx + nextP.cx) * 0.5;
      const midY = (p.cy + nextP.cy) * 0.5;
      const midZ = (p.cz + nextP.cz) * 0.5;

      // Low red/white motorsport barrier separating the off-road shoulder from spectators
      for (const side of [-1, 1]) {
        if (barrierIdx < MAX_BARRIERS) {
          const bLat = side * BARRIER_DIST;
          dummy.position.set(midX + p.rightX * bLat, midY + 0.31, midZ + p.rightZ * bLat);
          dummy.rotation.set(0, p.yaw, 0);
          dummy.scale.set(1, 1, segLen + 0.16);
          dummy.updateMatrix();
          this.barrierRailsMesh.setMatrixAt(barrierIdx, dummy.matrix);
          col.setHex((seg.index + (side > 0 ? 1 : 0)) % 2 === 0 ? 0xf1f5f9 : 0xd9252a);
          this.barrierRailsMesh.setColorAt(barrierIdx, col);
          barrierIdx++;
        }

        // Front & staggered raised second row of cheering spectators facing inward toward the track
        const seedBase = seg.index * 31 + (side > 0 ? 97 : 13);
        const rows = i < focusPoseIdx + 32 ? 2 : 1; // 2 dense rows near player, 1 row far ahead for speed
        for (let row = 0; row < rows; row++) {
          const perRow = row === 0 ? 2 : 2;
          for (let k = 0; k < perRow; k++) {
            if (crowdIdx >= MAX_CROWD) break;
            const hash = (seedBase + row * 17 + k * 43) % 1000;
            // Subtle deterministic organic scatter so people never form stiff robotic grids
            const jitterAlong = ((hash % 100) / 100 - 0.5) * (segLen * 0.72);
            const jitterOut = (((hash * 7) % 100) / 100) * 0.65;
            const dist = BARRIER_DIST + 1.05 + row * 1.45 + jitterOut;
            const lat = side * dist;

            const tFrac = 0.5 + jitterAlong / segLen;
            const sx = p.cx + (nextP.cx - p.cx) * tFrac + p.rightX * lat;
            const sy = p.cy + (nextP.cy - p.cy) * tFrac + (row === 1 ? 0.34 : 0);
            const sz = p.cz + (nextP.cz - p.cz) * tFrac + p.rightZ * lat;

            const phase = (hash % 628) * 0.01;
            const cheerSpeed = 4.5 + (hash % 30) * 0.14;
            const jump = Math.max(0, Math.sin(timeSec * cheerSpeed + phase)) * (row === 0 ? 0.24 : 0.18);
            const scaleH = 0.9 + ((hash % 23) / 23) * 0.22;
            const faceYaw = p.yaw + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);

            // Legs
            dummy.position.set(sx, sy + 0.31 * scaleH, sz);
            dummy.rotation.set(0, faceYaw, 0);
            dummy.scale.set(scaleH, scaleH, scaleH);
            dummy.updateMatrix();
            this.crowdLegsMesh.setMatrixAt(crowdIdx, dummy.matrix);
            col.setHex(pantPalette[hash % pantPalette.length]);
            this.crowdLegsMesh.setColorAt(crowdIdx, col);

            // Torso (with jacket/shirt color)
            const torsoY = sy + (0.94 + jump) * scaleH;
            dummy.position.set(sx, torsoY, sz);
            dummy.updateMatrix();
            this.crowdTorsosMesh.setMatrixAt(crowdIdx, dummy.matrix);
            const shirtHex = shirtPalette[(hash * 3) % shirtPalette.length];
            col.setHex(shirtHex);
            this.crowdTorsosMesh.setColorAt(crowdIdx, col);

            // Head
            dummy.position.set(sx, torsoY + 0.52 * scaleH, sz);
            dummy.scale.set(scaleH, scaleH, scaleH);
            dummy.updateMatrix();
            this.crowdHeadsMesh.setMatrixAt(crowdIdx, dummy.matrix);
            col.setHex(skinPalette[(hash * 5) % skinPalette.length]);
            this.crowdHeadsMesh.setColorAt(crowdIdx, col);

            // Raised cheering arms attached snugly to the shoulders
            const wave = Math.sin(timeSec * (cheerSpeed + 2.0) + phase) * 0.24;
            for (const armSide of [-1, 1]) {
              if (armIdx < MAX_CROWD * 2) {
                const armOffX = Math.cos(faceYaw) * armSide * 0.28 * scaleH;
                const armOffZ = -Math.sin(faceYaw) * armSide * 0.28 * scaleH;
                dummy.position.set(sx + armOffX, torsoY + 0.26 * scaleH, sz + armOffZ);
                dummy.rotation.set(0, faceYaw, armSide * (0.22 + wave));
                dummy.scale.set(scaleH, scaleH, scaleH);
                dummy.updateMatrix();
                this.crowdArmsMesh.setMatrixAt(armIdx, dummy.matrix);
                col.setHex(shirtHex);
                this.crowdArmsMesh.setColorAt(armIdx, col);
                armIdx++;
              }
            }

            // Periodic waving BMW / Grand Prix flags anchored cleanly to the pole top
            if (flagIdx < MAX_FLAGS && (hash % 13 === 0)) {
              const sway = Math.sin(timeSec * 3.8 + phase) * 0.16;
              const poleBaseY = torsoY + 0.15;
              dummy.position.set(sx, poleBaseY + 1.15, sz);
              dummy.rotation.set(0, p.yaw, sway);
              dummy.scale.set(1, 1, 1);
              dummy.updateMatrix();
              this.crowdPolesMesh.setMatrixAt(flagIdx, dummy.matrix);

              // Exact tip offset from pole center rotated by sway along track-right axis
              const tipDx = -Math.sin(sway) * 1.08;
              const tipDy = Math.cos(sway) * 1.08;
              const clothForwardX = Math.sin(p.yaw) * 0.44;
              const clothForwardZ = Math.cos(p.yaw) * 0.44;
              dummy.position.set(
                sx + p.rightX * tipDx + clothForwardX,
                poleBaseY + 1.15 + tipDy - 0.18,
                sz + p.rightZ * tipDx + clothForwardZ
              );
              dummy.rotation.set(0, p.yaw + Math.PI * 0.5 + sway * 0.8, 0);
              dummy.updateMatrix();
              this.crowdFlagsMesh.setMatrixAt(flagIdx, dummy.matrix);
              col.setHex(flagPalette[(hash * 7) % flagPalette.length]);
              this.crowdFlagsMesh.setColorAt(flagIdx, col);
              flagIdx++;
            }

            crowdIdx++;
          }
        }
      }
    }

    this.crowdLegsMesh.count = crowdIdx;
    this.crowdTorsosMesh.count = crowdIdx;
    this.crowdHeadsMesh.count = crowdIdx;
    this.crowdArmsMesh.count = armIdx;
    this.crowdPolesMesh.count = flagIdx;
    this.crowdFlagsMesh.count = flagIdx;
    this.barrierRailsMesh.count = barrierIdx;

    this.crowdLegsMesh.instanceMatrix.needsUpdate = true;
    this.crowdTorsosMesh.instanceMatrix.needsUpdate = true;
    this.crowdHeadsMesh.instanceMatrix.needsUpdate = true;
    this.crowdArmsMesh.instanceMatrix.needsUpdate = true;
    this.crowdPolesMesh.instanceMatrix.needsUpdate = true;
    this.crowdFlagsMesh.instanceMatrix.needsUpdate = true;
    this.barrierRailsMesh.instanceMatrix.needsUpdate = true;

    if (this.crowdLegsMesh.instanceColor) this.crowdLegsMesh.instanceColor.needsUpdate = true;
    if (this.crowdTorsosMesh.instanceColor) this.crowdTorsosMesh.instanceColor.needsUpdate = true;
    if (this.crowdHeadsMesh.instanceColor) this.crowdHeadsMesh.instanceColor.needsUpdate = true;
    if (this.crowdArmsMesh.instanceColor) this.crowdArmsMesh.instanceColor.needsUpdate = true;
    if (this.crowdFlagsMesh.instanceColor) this.crowdFlagsMesh.instanceColor.needsUpdate = true;
    if (this.barrierRailsMesh.instanceColor) this.barrierRailsMesh.instanceColor.needsUpdate = true;

    // 4. Place spinning metallic gold PBR coins along the wide 2-lane highway
    let coinIdx = 0;
    if (state.coins) {
      for (const coin of state.coins) {
        if (!coin.active || coinIdx >= this.coinPool.length) continue;
        const pose = this.samplePoseForZ(
          track,
          focusRacer.z,
          fracInSeg,
          coin.z,
          this.poseBuffer,
          focusPoseIdx
        );
        if (!pose) continue;
        const cg = this.coinPool[coinIdx++];
        cg.visible = true;
        const latWorld = coin.x * ROAD_HALF_WIDTH;
        const bob = Math.sin(timeSec * 4.2 + coin.id) * 0.16;
        cg.position.set(pose.x + pose.rightX * latWorld, pose.y + 1.1 + bob, pose.z + pose.rightZ * latWorld);
        cg.rotation.set(0, timeSec * 3.4 + coin.id * 0.7, 0);
      }
    }
    for (let i = coinIdx; i < this.coinPool.length; i++) {
      this.coinPool[i].visible = false;
    }

    // 5. Update 3D BMW vehicle models (local player + AI + online multiplayer)
    const activeIds = new Set<string>();
    const flashRed = Math.floor(timeSec * 12) % 2 === 0;

    for (const r of racers) {
      activeIds.add(r.id);
      const isLocal = r.id === focusRacer.id;
      const pose = isLocal
        ? {
            x: 0,
            y: 0,
            z: 0,
            yaw: 0,
            rightX: 1,
            rightZ: 0,
          }
        : this.samplePoseForZ(track, focusRacer.z, fracInSeg, r.z, this.poseBuffer, focusPoseIdx);

      const handle = this.getOrCreateCarHandle(r, isLocal);
      if (!pose) {
        handle.group.visible = false;
        continue;
      }
      handle.group.visible = true;

      const latWorld = r.x * ROAD_HALF_WIDTH;
      const wx = pose.x + pose.rightX * latWorld;
      const wz = pose.z + pose.rightZ * latWorld;
      const isKnocked = (r.knockdownTimer ?? 0) > 0;
      const ky = isKnocked ? Math.max(0, r.knockdownY ?? 0) : 0;
      const offRoadBounce = !isKnocked && r.isOffRoad && r.speed > 12 ? Math.sin(timeSec * 20 + r.z * 0.25) * 0.025 : 0;
      handle.group.position.set(wx, pose.y + ky + offRoadBounce, wz);

      if (isKnocked) {
        handle.group.rotation.set(
          r.knockdownPitch ?? 0,
          pose.yaw + (r.knockdownYaw ?? 0),
          r.knockdownRoll ?? 0
        );
        handle.bodyPivot.rotation.set(0, 0, 0);
        // Hide the local-space contact shadow so it never spins vertically; real sun shadows track the flipping car
        handle.shadowPlane.visible = false;

        // Emit continuous fiery sparks & billowing smoke behind the tumbling BMW
        if (Math.random() < 0.72) {
          const sparkHex = Math.random() < 0.45 ? 0xffbb22 : Math.random() < 0.7 ? 0xff5a12 : 0x2a2d33;
          const isSmoke = sparkHex === 0x2a2d33;
          this.spawnParticle(
            wx + (Math.random() - 0.5) * 1.4,
            pose.y + ky + 0.5 + (Math.random() - 0.5) * 0.6,
            wz + (Math.random() - 0.5) * 1.4,
            (Math.random() - 0.5) * 4.5 + (r.knockdownDir ?? 1) * 1.5,
            isSmoke ? 2.4 + Math.random() * 2.2 : 2.5 + Math.random() * 5.0,
            4.5 + Math.random() * 4.0,
            sparkHex,
            isSmoke ? 0.62 : 0.34,
            isSmoke ? 1.05 : 0.38,
            isSmoke ? -1.4 : 16,
            isSmoke ? 2.1 : -0.35,
            isSmoke ? 0.62 : 0.9
          );
        }
      } else {
        handle.group.rotation.set(
          0,
          pose.yaw - r.driftFactor * 0.24 - r.steerVisual * 0.055,
          0
        );
        handle.shadowPlane.visible = true;
        handle.shadowPlane.position.set(0, 0.045, 0);
        handle.shadowPlane.rotation.set(0, 0, 0);
        handle.shadowPlane.scale.setScalar(1);
        handle.shadowMat.opacity = 0.72;

        // Subtle dynamic body roll during cornering / drifting
        handle.bodyPivot.rotation.z = THREE.MathUtils.clamp(
          r.steerVisual * 0.045 + r.driftFactor * 0.055,
          -0.1,
          0.1
        );
        handle.bodyPivot.rotation.x = r.isBraking ? 0.032 : r.isBoosting ? -0.025 : 0;
      }

      // Spin all 4 wheels proportional to speed & steer front wheels
      const prevAngle = this.carWheelAngles.get(r.id) ?? 0;
      const nextAngle = prevAngle - r.speed * 0.085;
      this.carWheelAngles.set(r.id, nextAngle);
      for (const w of handle.wheels) {
        w.rotation.x = nextAngle;
      }
      for (const fp of handle.frontWheelPivots) {
        fp.rotation.y = -r.steerVisual * 0.34;
      }

      // Brake light flare & nitro flame cones
      handle.tailLightMat.emissiveIntensity = r.isBraking ? 4.4 : 1.35;
      const showFlame = r.isBoosting;
      for (const fm of handle.flameMeshes) {
        fm.visible = showFlame;
        if (showFlame) {
          const pulse = 0.78 + Math.sin(timeSec * 42) * 0.28;
          fm.scale.set(1, 1, pulse);
        }
      }

      // Flashing German POLIZEI red/blue lightbar
      if (handle.copBar) {
        handle.copBar.redMat.emissiveIntensity = flashRed ? 4.8 : 0.3;
        handle.copBar.blueMat.emissiveIntensity = flashRed ? 0.3 : 4.8;
        if (handle.copBar.light) {
          handle.copBar.light.color.setHex(flashRed ? 0xff2233 : 0x2288ff);
        }
      }
    }

    // Remove departed multiplayer cars
    for (const [id, handle] of this.carHandles.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(handle.group);
        handle.dispose();
        this.carHandles.delete(id);
        this.carWheelAngles.delete(id);
      }
    }

    // 5b. Update pooled 3D civilian traffic vehicles when Traffic mode is enabled
    const activeTrafficIds = new Set<string>();
    if (state.traffic && state.traffic.length > 0) {
      for (const tc of state.traffic) {
        activeTrafficIds.add(tc.id);
        const pose = this.samplePoseForZ(
          track,
          focusRacer.z,
          fracInSeg,
          tc.z,
          this.poseBuffer,
          focusPoseIdx
        );
        let tHandle = this.trafficHandles.get(tc.id);
        if (!tHandle || tHandle.kind !== tc.kind || tHandle.color !== tc.color) {
          if (tHandle) {
            this.scene.remove(tHandle.group);
            tHandle.dispose();
          }
          tHandle = buildTraffic3D(tc, this.contactShadowTex, this.isSoftwareGl);
          this.scene.add(tHandle.group);
          this.trafficHandles.set(tc.id, tHandle);
        }
        if (!pose) {
          tHandle.group.visible = false;
          continue;
        }
        tHandle.group.visible = true;
        const latWorld = tc.x * ROAD_HALF_WIDTH;
        const wx = pose.x + pose.rightX * latWorld;
        const wz = pose.z + pose.rightZ * latWorld;
        const isKnocked = (tc.knockdownTimer ?? 0) > 0;
        const ky = isKnocked ? Math.max(0, tc.knockdownY ?? 0) : 0;
        tHandle.group.position.set(wx, pose.y + ky, wz);
        if (isKnocked) {
          tHandle.group.rotation.set(
            tc.knockdownPitch ?? 0,
            pose.yaw + (tc.knockdownYaw ?? 0),
            tc.knockdownRoll ?? 0
          );
          tHandle.shadowPlane.visible = false;
          if (Math.random() < 0.55) {
            this.spawnParticle(
              wx + (Math.random() - 0.5) * 1.2,
              pose.y + ky + 0.5,
              wz + (Math.random() - 0.5) * 1.2,
              (Math.random() - 0.5) * 4,
              2.2 + Math.random() * 3.5,
              3.5 + Math.random() * 3.0,
              Math.random() < 0.5 ? 0xffbb22 : 0x2d3036,
              0.42,
              0.55,
              12,
              0.8,
              0.78
            );
          }
        } else {
          tHandle.group.rotation.set(0, pose.yaw, 0);
          tHandle.shadowPlane.visible = true;
        }
        const prevAngle = this.trafficWheelAngles.get(tc.id) ?? 0;
        const nextAngle = prevAngle - tc.speed * 0.085;
        this.trafficWheelAngles.set(tc.id, nextAngle);
        for (const w of tHandle.wheels) {
          w.rotation.x = nextAngle;
        }
      }
    }
    for (const [id, th] of this.trafficHandles.entries()) {
      if (!activeTrafficIds.has(id)) {
        this.scene.remove(th.group);
        th.dispose();
        this.trafficHandles.delete(id);
        this.trafficWheelAngles.delete(id);
      }
    }

    // 6. Camera placement: Hero showcase orbit on Title Screen, 6 switchable 3D camera angles in race
    const focusLat = focusRacer.x * ROAD_HALF_WIDTH;
    const camMode: CameraMode = isDemoMode ? 'chase' : state.cameraMode ?? 'chase';
    const modeChanged = !isDemoMode && camMode !== this.lastCameraMode;
    this.lastCameraMode = camMode;

    const baseFov =
      isDemoMode
        ? 56
        : camMode === 'far'
        ? 68
        : camMode === 'hood'
        ? 72
        : camMode === 'bumper'
        ? 78
        : camMode === 'overhead'
        ? 56
        : camMode === 'side'
        ? 58
        : 64;
    const desiredFov = baseFov + (isLocalBoosting ? 9 : 0);
    this.camFov = modeChanged ? desiredFov : this.camFov + (desiredFov - this.camFov) * 0.1;
    if (Math.abs(this.camera.fov - this.camFov) > 0.05) {
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
    }

    if (isDemoMode) {
      const orbitA = Math.sin(timeSec * 0.28) * 0.3;
      this._vecA.set(
        focusLat + Math.sin(orbitA) * 5.8 + 1.4,
        3.05 + Math.sin(timeSec * 0.4) * 0.18,
        8.8 + Math.cos(orbitA) * 1.4
      );
      this._vecB.set(focusLat + 0.15, 1.0, -12.0);
    } else {
      const shakeX = screenShake > 0 ? (Math.random() - 0.5) * screenShake * 0.38 : 0;
      const shakeY = screenShake > 0 ? (Math.random() - 0.5) * screenShake * 0.24 : 0;
      const boostPull = isLocalBoosting ? 0.45 : 0;

      switch (camMode) {
        case 'far':
          this._vecA.set(
            focusLat - focusRacer.driftFactor * 1.4 + shakeX,
            5.35 + shakeY,
            12.8 - boostPull
          );
          this._vecB.set(focusLat + focusRacer.steerVisual * 1.1, 1.0, -22.0);
          break;
        case 'hood':
          // Positioned forward over the BMW hood edge so you see down the nose cleanly
          this._vecA.set(focusLat + shakeX * 0.4, 1.38 + shakeY * 0.35, -1.15);
          this._vecB.set(focusLat + focusRacer.steerVisual * 2.1, 1.02, -34.0);
          break;
        case 'bumper':
          // Ultra-low asphalt-skimming speed camera
          this._vecA.set(focusLat + shakeX * 0.35, 0.72 + shakeY * 0.25, -2.55);
          this._vecB.set(focusLat + focusRacer.steerVisual * 2.4, 0.78, -36.0);
          break;
        case 'overhead':
          // High helicopter / retro bird's-eye view overlooking the full 18.8m track
          this._vecA.set(
            focusLat * 0.65 + shakeX * 0.5,
            21.5 + shakeY * 0.4,
            11.0
          );
          this._vecB.set(focusLat * 0.72, 0.4, -10.5);
          break;
        case 'side':
          // Low rear-quarter TV action camera showing clearcoat PBR paint & spinning alloy wheels
          this._vecA.set(
            focusLat + 6.4 + shakeX * 0.4,
            2.35 + shakeY * 0.3,
            6.8 - boostPull * 0.5
          );
          this._vecB.set(focusLat + 0.15, 0.95, -7.5);
          break;
        case 'chase':
        default:
          this._vecA.set(
            focusLat - focusRacer.driftFactor * 1.15 + shakeX,
            3.65 + shakeY,
            9.4 - boostPull
          );
          this._vecB.set(focusLat + focusRacer.steerVisual * 0.9, 1.15, -18.0);
          break;
      }
    }

    const posLerp = modeChanged ? 1.0 : camMode === 'hood' || camMode === 'bumper' ? 0.65 : 0.18;
    const tgtLerp = modeChanged ? 1.0 : camMode === 'hood' || camMode === 'bumper' ? 0.65 : 0.22;
    this.camPos.lerp(this._vecA, posLerp);
    this.camTarget.lerp(this._vecB, tgtLerp);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    // Subtle cinematic banking roll during high-speed cornering (suppressed overhead)
    const targetRoll =
      camMode === 'overhead'
        ? 0
        : -focusRacer.steerVisual * (camMode === 'hood' || camMode === 'bumper' ? 0.032 : 0.025);
    this.lastCamRoll += (targetRoll - this.lastCamRoll) * 0.14;
    this.camera.rotation.z += this.lastCamRoll;

    // Keep shadow frustum tightly centered around the player car for crisp soft shadows
    this.sunLight.target.position.set(focusLat, 0, -14);
    this.sunLight.target.updateMatrixWorld();
    if (track.id === 'nurburg') {
      this.sunLight.position.set(focusLat - 22, 40, -34);
    } else if (track.id === 'autobahn') {
      this.sunLight.position.set(focusLat + 20, 28, -38);
    } else {
      this.sunLight.position.set(focusLat + 30, 24, -36);
    }

    // Keep mountain ring centered around player camera
    this.mountainRing.position.set(focusLat, -4, -10);

    this.renderer.render(this.scene, this.camera);
  }

  public dispose() {
    this.trackTextures?.dispose();
    this.contactShadowTex.dispose();
    for (const h of this.carHandles.values()) {
      this.scene.remove(h.group);
      h.dispose();
    }
    this.carHandles.clear();
    for (const th of this.trafficHandles.values()) {
      this.scene.remove(th.group);
      th.dispose();
    }
    this.trafficHandles.clear();
    this.roadRibbon.geo.dispose();
    this.curbLeftRibbon.geo.dispose();
    this.curbRightRibbon.geo.dispose();
    this.grassRibbon.geo.dispose();
    this.roadMat.dispose();
    this.curbMat.dispose();
    this.grassMat.dispose();
    this.startStripMesh.geometry.dispose();
    this.startStripMat.dispose();
    this.mountainRing.geometry.dispose();
    this.mountainMat.dispose();
    this.coinGoldMat.dispose();
    for (const g of this.sharedPropGeos) g.dispose();
    for (const m of this.sharedPropMats) m.dispose();
    for (const t of this.billboardTextures) t.dispose();
    for (const t of this.signTextures) t.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
