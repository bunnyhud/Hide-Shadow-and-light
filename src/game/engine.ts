import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  canPlaceHidingSpot,
  hasLineOfSight,
  raycastWalls2D,
  resolveCircleWallCollision,
} from '../shared/collision';
import {
  DECOR_TREES,
  getZoneName,
  HIDE_INTERACT_RANGE,
  MAP_LANTERNS,
  MAP_WALLS,
  SPAWN_POINTS,
} from '../shared/mapData';
import {
  BEAM_TINT_HEX,
  DEFAULT_SKIN,
  type HidingSpot,
  type HidingSpotKind,
  type PlayerSkin,
  type PlayerState,
  type QualityTier,
  type RoomSettings,
  type RoomSnapshot,
} from '../shared/types';
import { GameAudio } from './audio';
import {
  buildCharacterRig,
  buildClockTowerLandmark,
  buildHidingSpotMesh,
  buildTreeMesh,
  type CharacterRig,
} from './models';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';

export interface HudTelemetry {
  zoneName: string;
  flashlightOn: boolean;
  battery: number;
  hiddenInSpot: boolean;
  nearSpotId: string | null;
  nearSpotKind: HidingSpotKind | null;
  nearCustomSpotId: string | null;
  canCatchNow: boolean;
  buildMode: boolean;
  buildValid: boolean;
  cameraMode: 'third' | 'first';
  fps: number;
  seekerDistance: number | null;
}

export interface EngineCallbacks {
  onMoveSample: (sample: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    speed: number;
    crouching: boolean;
    flashlightOn: boolean;
    battery: number;
  }) => void;
  onHideRequest: (spotId: string | null) => void;
  onCatchRequest: () => void;
  onPlaceSpotRequest: (kind: HidingSpotKind, x: number, z: number, yaw: number, color: string) => void;
  onRemoveSpotRequest: (spotId: string) => void;
  onHudUpdate: (hud: HudTelemetry) => void;
  onPauseRequest: () => void;
  onVoiceToggleRequest: () => void;
}

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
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

export class GameEngine {
  private container: HTMLElement;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private callbacks: EngineCallbacks;
  public audio: GameAudio;

  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextureSet;

  private hemiLight!: THREE.HemisphereLight;
  private moonLight!: THREE.DirectionalLight;
  private playerSpot!: THREE.SpotLight;
  private playerSpotTarget!: THREE.Object3D;
  private playerHalo!: THREE.PointLight;
  private remoteSpotPool: Array<{ light: THREE.SpotLight; target: THREE.Object3D }> = [];
  private lanternLights: THREE.PointLight[] = [];
  private dustPoints!: THREE.Points;

  private localRig!: CharacterRig;
  private remoteRigs = new Map<string, { rig: CharacterRig; targetX: number; targetZ: number; targetYaw: number; targetPitch: number; speed: number; lastWalk: number }>();
  private spotMeshes = new Map<string, THREE.Group>();
  private ghostMesh: THREE.Group | null = null;
  private ghostKind: HidingSpotKind = 'crate';
  private ghostColor = '#6e5239';

  // Local player physics state
  private px = SPAWN_POINTS[0].x;
  private py = 0;
  private pz = SPAWN_POINTS[0].z;
  private vy = 0;
  private yaw = SPAWN_POINTS[0].yaw;
  private pitch = -0.04;
  private speed = 0;
  private crouching = false;
  private flashlightOn = true;
  private battery = 100;
  private walkDist = 0;
  private footstepAccum = 0;
  private squashY = 1;
  private cameraTrauma = 0;
  private cameraMode: 'third' | 'first' = 'third';

  // World & game state mirrors
  private mode: 'title' | 'playing' | 'paused' | 'gameover' = 'title';
  private titleTime = 0;
  private youId = '';
  private localName = 'Игрок';
  private localSkin: PlayerSkin = DEFAULT_SKIN;
  private localRole: PlayerState['role'] = 'hider';
  private hiddenSpotId: string | null = null;
  private room: RoomSnapshot | null = null;
  private darknessLevel: RoomSettings['darknessLevel'] = 'night';
  private qualityTier: QualityTier = 'auto';
  private buildMode = false;
  private buildValid = false;
  private buildX = 0;
  private buildZ = 0;

  // Input state
  private heldKeys = new Set<string>();
  private joyX = 0;
  private joyY = 0;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Timing & pacing
  private frameId = 0;
  private disposed = false;
  private lastFrameMs = performance.now();
  private lastNetSyncMs = 0;
  private lastHudSyncMs = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.audio = new GameAudio();
    this.isSoftwareGl = detectSoftwareGl();

    this.initScene();
    this.bindEvents();
    this.scheduleNextFrame();
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
  }

  public setMode(mode: 'title' | 'playing' | 'paused' | 'gameover'): void {
    const prev = this.mode;
    this.mode = mode;
    if (mode !== 'playing') {
      this.heldKeys.clear();
      this.joyX = 0;
      this.joyY = 0;
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } else if (prev === 'title') {
      this.heldKeys.clear();
      this.flashlightOn = true;
    }
  }

  public setQualityTier(tier: QualityTier): void {
    this.qualityTier = tier;
    this.applyQualitySettings();
  }

  public setLocalProfile(name: string, skin: PlayerSkin): void {
    this.localName = name;
    const prevKey = this.localRig?.skinKey;
    this.localSkin = skin;
    const nextKey = JSON.stringify({ ...skin, isSeeker: this.localRole === 'seeker' });
    if (this.scene && prevKey !== nextKey) {
      this.scene.remove(this.localRig.root);
      this.localRig = buildCharacterRig(skin, this.textures, this.localRole === 'seeker');
      this.localRig.root.position.set(this.px, this.py, this.pz);
      this.localRig.root.rotation.y = this.yaw;
      this.scene.add(this.localRig.root);
      this.playerSpot.color.setHex(
        this.localRole === 'seeker' ? 0xffc8b0 : BEAM_TINT_HEX[skin.beamTint],
      );
    }
  }

  public setJoystick(x: number, y: number): void {
    this.joyX = Math.max(-1, Math.min(1, x));
    this.joyY = Math.max(-1, Math.min(1, y));
  }

  public applyLookDelta(dx: number, dy: number, sensitivity = 0.0046): void {
    if (this.mode !== 'playing') return;
    this.yaw -= dx * sensitivity;
    this.pitch = Math.max(-0.85, Math.min(0.65, this.pitch - dy * sensitivity));
  }

  public toggleFlashlight(): void {
    if (this.battery <= 1 && !this.flashlightOn) return;
    this.flashlightOn = !this.flashlightOn;
    this.audio.playFlashlightClick(this.flashlightOn);
    this.sendMoveNow();
  }

  public toggleCameraMode(): void {
    this.cameraMode = this.cameraMode === 'third' ? 'first' : 'third';
  }

  public toggleCrouch(): void {
    this.crouching = !this.crouching;
  }

  public triggerJump(): void {
    if (this.mode !== 'playing' || this.hiddenSpotId) return;
    if (this.py <= 0.01) {
      this.vy = 6.2;
      this.squashY = 1.18;
      this.audio.playFootstep('stone');
    }
  }

  public triggerPrimaryAction(): void {
    if (this.mode !== 'playing') return;
    if (this.buildMode) {
      this.confirmBuildSpot();
      return;
    }
    if (this.localRole === 'seeker') {
      this.callbacks.onCatchRequest();
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.35);
      return;
    }
    if (this.hiddenSpotId) {
      this.audio.playHideToggle(false);
      this.callbacks.onHideRequest(null);
      return;
    }
    const near = this.findNearestSpot(HIDE_INTERACT_RANGE);
    if (near && (!near.occupantId || near.occupantId === this.youId)) {
      this.audio.playHideToggle(true);
      this.callbacks.onHideRequest(near.id);
    }
  }

  public setBuildMode(active: boolean, kind?: HidingSpotKind, color?: string): void {
    if (kind) this.ghostKind = kind;
    if (color) this.ghostColor = color;
    this.buildMode = active;
    this.rebuildGhostMesh();
  }

  public confirmBuildSpot(): void {
    if (!this.buildMode || !this.buildValid) return;
    this.callbacks.onPlaceSpotRequest(
      this.ghostKind,
      this.buildX,
      this.buildZ,
      this.yaw,
      this.ghostColor,
    );
    this.audio.playSpotPlace();
    this.buildMode = false;
    this.rebuildGhostMesh();
  }

  public removeNearestCustomSpot(): void {
    const near = this.findNearestSpot(HIDE_INTERACT_RANGE + 0.8);
    if (near && near.custom) {
      this.callbacks.onRemoveSpotRequest(near.id);
    }
  }

  public addShake(amount: number): void {
    this.cameraTrauma = Math.min(1, this.cameraTrauma + amount);
  }

  public syncRoom(room: RoomSnapshot | null, youId: string): void {
    const prevPhase = this.room?.phase;
    this.room = room;
    this.youId = youId;
    if (!room) {
      // Clear remote rigs
      for (const entry of this.remoteRigs.values()) {
        this.scene.remove(entry.rig.root);
      }
      this.remoteRigs.clear();
      return;
    }

    if (room.settings.darknessLevel !== this.darknessLevel) {
      this.darknessLevel = room.settings.darknessLevel;
      this.applyDarknessPreset();
    }

    const me = room.players.find((p) => p.id === youId);
    if (me) {
      const roleChanged = me.role !== this.localRole;
      this.localRole = me.role;
      this.hiddenSpotId = me.hiddenSpotId;
      if (roleChanged) {
        this.setLocalProfile(this.localName, this.localSkin);
      }
      // Snap on phase change / round start / server correction
      if (prevPhase !== room.phase || Math.hypot(me.x - this.px, me.z - this.pz) > 8) {
        this.px = me.x;
        this.pz = me.z;
        this.yaw = me.yaw;
      }
      if (me.hiddenSpotId) {
        this.px = me.x;
        this.pz = me.z;
        this.flashlightOn = false;
      }
    }

    // Sync hiding spot meshes
    const activeSpotIds = new Set<string>();
    for (const spot of room.hidingSpots) {
      activeSpotIds.add(spot.id);
      const existing = this.spotMeshes.get(spot.id);
      if (!existing) {
        const mesh = buildHidingSpotMesh(spot, this.textures, false);
        mesh.userData.color = spot.color;
        this.spotMeshes.set(spot.id, mesh);
        this.scene.add(mesh);
      } else {
        existing.position.set(spot.x, 0, spot.z);
        existing.rotation.y = spot.yaw;
      }
    }
    for (const [id, mesh] of this.spotMeshes.entries()) {
      if (!activeSpotIds.has(id)) {
        this.scene.remove(mesh);
        this.spotMeshes.delete(id);
      }
    }

    // Sync remote players
    const activePlayerIds = new Set<string>();
    for (const p of room.players) {
      if (p.id === youId) continue;
      activePlayerIds.add(p.id);
      const key = JSON.stringify({ ...p.skin, isSeeker: p.role === 'seeker' });
      let entry = this.remoteRigs.get(p.id);
      if (!entry || entry.rig.skinKey !== key) {
        if (entry) this.scene.remove(entry.rig.root);
        const rig = buildCharacterRig(p.skin, this.textures, p.role === 'seeker');
        rig.root.position.set(p.x, p.y, p.z);
        rig.root.rotation.y = p.yaw;
        this.scene.add(rig.root);
        entry = {
          rig,
          targetX: p.x,
          targetZ: p.z,
          targetYaw: p.yaw,
          targetPitch: p.pitch,
          speed: p.speed,
          lastWalk: 0,
        };
        this.remoteRigs.set(p.id, entry);
      } else {
        entry.targetX = p.x;
        entry.targetZ = p.z;
        entry.targetYaw = p.yaw;
        entry.targetPitch = p.pitch;
        entry.speed = p.speed;
      }
      entry.rig.root.visible = !p.hiddenSpotId && p.role !== 'spectator';
      entry.rig.beamMesh.visible = p.flashlightOn && !p.hiddenSpotId;
      entry.rig.lensMat.emissiveIntensity = p.flashlightOn ? 2.2 : 0.08;
      entry.rig.speakingRing.visible = p.speaking && !p.hiddenSpotId;
    }
    for (const [id, entry] of this.remoteRigs.entries()) {
      if (!activePlayerIds.has(id)) {
        this.scene.remove(entry.rig.root);
        this.remoteRigs.delete(id);
      }
    }
  }

  private initScene(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#090e18');
    this.scene.fog = new THREE.FogExp2('#090e18', 0.026);

    // Zero-dependency Studio PMREM environment map for crisp metallic reflections on flashlights & hardware
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(64, width / height, 0.12, 160);
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Atmospheric Darkness Lighting Rig (equal tension for both Hiders & Seekers)
    this.hemiLight = new THREE.HemisphereLight('#476285', '#0c1018', 0.22);
    this.scene.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight('#7ea8dc', 0.28);
    this.moonLight.position.set(28, 44, -22);
    if (!this.isSoftwareGl) {
      this.moonLight.castShadow = true;
      this.moonLight.shadow.mapSize.set(1024, 1024);
      this.moonLight.shadow.camera.left = -48;
      this.moonLight.shadow.camera.right = 48;
      this.moonLight.shadow.camera.top = 48;
      this.moonLight.shadow.camera.bottom = -48;
      this.moonLight.shadow.camera.near = 5;
      this.moonLight.shadow.camera.far = 110;
      this.moonLight.shadow.bias = -0.0005;
      this.moonLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.moonLight);

    // Primary player flashlight (dynamic SpotLight with soft penumbra & punchy beam contrast!)
    this.playerSpot = new THREE.SpotLight(0xffe8bd, 155, 38, 0.48, 0.52, 1.35);
    this.playerSpotTarget = new THREE.Object3D();
    this.scene.add(this.playerSpotTarget);
    this.playerSpot.target = this.playerSpotTarget;
    if (!this.isSoftwareGl) {
      this.playerSpot.castShadow = true;
      this.playerSpot.shadow.mapSize.set(512, 512);
      this.playerSpot.shadow.bias = -0.0005;
      this.playerSpot.shadow.camera.near = 0.4;
      this.playerSpot.shadow.camera.far = 38;
    }
    this.scene.add(this.playerSpot);

    // Faint personal ambient halo so players never feel blinded when turning flashlight off
    this.playerHalo = new THREE.PointLight('#6d8cb5', 1.4, 5.2, 2);
    this.scene.add(this.playerHalo);

    // Pool of 3 dynamic remote flashlight spotlights (smooth performance on Android & iOS!)
    for (let i = 0; i < 3; i++) {
      const spot = new THREE.SpotLight(0xffe2b0, 32, 22, 0.42, 0.6, 1.6);
      const target = new THREE.Object3D();
      this.scene.add(target);
      spot.target = target;
      spot.visible = false;
      this.scene.add(spot);
      this.remoteSpotPool.push({ light: spot, target });
    }

    this.buildWorld();
    this.buildAtmosphereParticles();

    // Local player character
    this.localRig = buildCharacterRig(this.localSkin, this.textures, false);
    this.localRig.root.position.set(this.px, 0, this.pz);
    this.localRig.root.rotation.y = this.yaw;
    this.scene.add(this.localRig.root);

    this.applyDarknessPreset();
    this.applyQualitySettings();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildWorld(): void {
    // Extended ground plane beyond walls so no void edge ever shows
    const groundGeo = new THREE.PlaneGeometry(180, 180);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.cobbleMap,
      bumpMap: this.textures.cobbleBump,
      bumpScale: 0.12,
      roughness: 0.78,
      metalness: 0.08,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Slightly raised central plaza medallion ring for clear landmark orientation
    const plazaMat = new THREE.MeshStandardMaterial({
      color: 0x3b4454,
      roughness: 0.65,
      metalness: 0.18,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const plazaRing = new THREE.Mesh(new THREE.RingGeometry(13.2, 14.0, 48), plazaMat);
    plazaRing.rotation.x = -Math.PI / 2;
    plazaRing.position.set(0, 0.025, 0);
    this.scene.add(plazaRing);

    // Shared wall materials
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.stoneMap,
      bumpMap: this.textures.stoneBump,
      bumpScale: 0.14,
      roughness: 0.88,
      metalness: 0.06,
    });
    const tallStoneMap = this.textures.stoneMap.clone();
    tallStoneMap.repeat.set(1, 5);
    tallStoneMap.needsUpdate = true;
    const tallStoneMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tallStoneMap,
      roughness: 0.88,
      metalness: 0.06,
    });
    const brickMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.brickMap,
      bumpMap: this.textures.brickBump,
      bumpScale: 0.16,
      roughness: 0.9,
      metalness: 0.04,
    });
    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.concreteMap,
      bumpMap: this.textures.concreteBump,
      bumpScale: 0.09,
      roughness: 0.82,
      metalness: 0.08,
    });
    const hedgeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.hedgeMap,
      roughness: 0.95,
      metalness: 0.02,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.woodMap,
      roughness: 0.86,
      metalness: 0.04,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x3b4352,
      roughness: 0.72,
      metalness: 0.15,
    });

    // Build all walls from shared MAP_WALLS single source of truth
    for (const w of MAP_WALLS) {
      let mat: THREE.Material = w.h >= 10 && w.material === 'stone' ? tallStoneMat : stoneMat;
      if (w.material === 'brick') mat = brickMat;
      else if (w.material === 'concrete') mat = concreteMat;
      else if (w.material === 'hedge') mat = hedgeMat;
      else if (w.material === 'wood') mat = woodMat;
      else if (w.material === 'container') {
        mat = new THREE.MeshStandardMaterial({
          color: w.color ?? '#4a5d68',
          bumpMap: this.textures.containerBump,
          bumpScale: 0.18,
          roughness: 0.48,
          metalness: 0.62,
        });
      } else if (w.material === 'fence') {
        mat = new THREE.MeshStandardMaterial({
          color: 0x39414c,
          roughness: 0.42,
          metalness: 0.72,
        });
      }

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w.w, w.h, w.d), mat);
      mesh.position.set(w.x, w.h * 0.5, w.z);
      mesh.castShadow = !this.isSoftwareGl;
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      // Architectural coping capstone on stone/brick walls for silhouette richness
      if (w.material === 'stone' || w.material === 'brick') {
        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(w.w + 0.16, 0.22, w.d + 0.16),
          capMat,
        );
        cap.position.set(w.x, w.h + 0.1, w.z);
        this.scene.add(cap);
      }
    }

    // Iconic Clock Tower landmark
    this.scene.add(buildClockTowerLandmark(this.textures));

    // Trees around outer estate
    for (const t of DECOR_TREES) {
      const tree = buildTreeMesh(t.scale);
      tree.position.set(t.x, 0, t.z);
      this.scene.add(tree);
    }

    // Warm night lanterns & sconces
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x202630, roughness: 0.35, metalness: 0.8 });
    for (const ln of MAP_LANTERNS) {
      if (ln.y < 6) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, ln.y, 8), poleMat);
        pole.position.set(ln.x, ln.y * 0.5, ln.z);
        this.scene.add(pole);
      }
      const shade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.16, 0.18, 8),
        poleMat,
      );
      shade.position.set(ln.x, ln.y + 0.18, ln.z);
      this.scene.add(shade);

      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 10, 8),
        new THREE.MeshStandardMaterial({
          color: ln.color,
          emissive: ln.color,
          emissiveIntensity: 2.8,
          roughness: 0.18,
        }),
      );
      bulb.position.set(ln.x, ln.y, ln.z);
      this.scene.add(bulb);

      if (ln.hasLight) {
        const pLight = new THREE.PointLight(ln.color, ln.intensity, ln.distance, 1.65);
        pLight.position.set(ln.x, ln.y - 0.1, ln.z);
        this.scene.add(pLight);
        this.lanternLights.push(pLight);
      }
    }

    // Starlit night moon positioned cleanly inside upper-right sky
    const moonDisc = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 24),
      new THREE.MeshBasicMaterial({ color: '#d6e5fa', fog: false }),
    );
    moonDisc.position.set(32, 30, -72);
    moonDisc.lookAt(0, 0, 0);
    this.scene.add(moonDisc);
  }

  private buildAtmosphereParticles(): void {
    const count = 280;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 96;
      positions[i * 3 + 1] = 0.6 + Math.random() * 8.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 96;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: this.textures.dustSprite,
      color: 0xb7cce8,
      size: 0.34,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustPoints);
  }

  private applyDarknessPreset(): void {
    const cfg =
      this.darknessLevel === 'deep'
        ? { bg: '#04060b', fog: 0.044, hemi: 0.09, moon: 0.12, env: 0.08, spot: 175, lanternMult: 0.9, halo: 1.1 }
        : this.darknessLevel === 'twilight'
          ? { bg: '#111927', fog: 0.02, hemi: 0.44, moon: 0.52, env: 0.36, spot: 115, lanternMult: 1.2, halo: 2.2 }
          : { bg: '#070b14', fog: 0.031, hemi: 0.17, moon: 0.24, env: 0.16, spot: 155, lanternMult: 1.05, halo: 1.4 };

    this.scene.background = new THREE.Color(cfg.bg);
    this.scene.environmentIntensity = cfg.env;
    (this.scene.fog as THREE.FogExp2).color.set(cfg.bg);
    (this.scene.fog as THREE.FogExp2).density = cfg.fog;
    this.hemiLight.intensity = cfg.hemi;
    this.moonLight.intensity = cfg.moon;
    this.playerSpot.intensity = cfg.spot;
    this.playerHalo.intensity = cfg.halo;
    this.lanternLights.forEach((l, i) => {
      const base = MAP_LANTERNS.filter((x) => x.hasLight)[i]?.intensity ?? 12;
      l.intensity = base * cfg.lanternMult;
    });
  }

  private applyQualitySettings(): void {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.dustPoints.visible = true;
      return;
    }
    const dpr = window.devicePixelRatio || 1;
    if (this.qualityTier === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.dustPoints.visible = false;
    } else if (this.qualityTier === 'medium') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.35));
      this.renderer.shadowMap.enabled = true;
      this.dustPoints.visible = true;
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
      this.dustPoints.visible = true;
    }
  }

  private rebuildGhostMesh(): void {
    if (this.ghostMesh) {
      this.scene.remove(this.ghostMesh);
      this.ghostMesh = null;
    }
    if (!this.buildMode) return;
    this.ghostMesh = buildHidingSpotMesh(
      {
        id: 'ghost',
        kind: this.ghostKind,
        x: this.buildX,
        z: this.buildZ,
        yaw: this.yaw,
        color: this.ghostColor,
        custom: true,
        ownerId: null,
        occupantId: null,
      },
      this.textures,
      true,
    );
    this.scene.add(this.ghostMesh);
  }

  private findNearestSpot(maxDist: number): HidingSpot | null {
    if (!this.room) return null;
    let best: HidingSpot | null = null;
    let bestDist = maxDist;
    for (const spot of this.room.hidingSpots) {
      const d = Math.hypot(spot.x - this.px, spot.z - this.pz);
      if (d < bestDist) {
        bestDist = d;
        best = spot;
      }
    }
    return best;
  }

  private hasCatchableTarget(): boolean {
    if (!this.room || this.room.phase !== 'seeking' || this.localRole !== 'seeker') return false;
    for (const p of this.room.players) {
      if (p.id === this.youId || p.role !== 'hider' || p.caught) continue;
      const d = Math.hypot(p.x - this.px, p.z - this.pz);
      if (d <= (p.hiddenSpotId ? 2.75 : 3.2) && hasLineOfSight(this.px, this.pz, p.x, p.z)) {
        return true;
      }
    }
    return false;
  }

  private getNearestSeekerDist(): number | null {
    if (!this.room || this.localRole !== 'hider') return null;
    let min = Infinity;
    for (const p of this.room.players) {
      if (p.role === 'seeker' && p.id !== this.youId) {
        const d = Math.hypot(p.x - this.px, p.z - this.pz);
        if (d < min) min = d;
      }
    }
    return Number.isFinite(min) ? min : null;
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleWindowBlur);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  private handleResize = (): void => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleWindowBlur = (): void => {
    this.heldKeys.clear();
    this.joyX = 0;
    this.joyY = 0;
    this.isDraggingLook = false;
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const code = e.code;
    if (this.mode !== 'playing') return;

    if (!e.repeat) {
      if (code === 'KeyF') this.toggleFlashlight();
      else if (code === 'KeyE') this.triggerPrimaryAction();
      else if (code === 'KeyC') this.toggleCameraMode();
      else if (code === 'KeyB') this.setBuildMode(!this.buildMode);
      else if (code === 'KeyX') this.removeNearestCustomSpot();
      else if (code === 'KeyV') this.callbacks.onVoiceToggleRequest();
      else if (code === 'KeyP' || code === 'Escape') {
        if (this.buildMode) this.setBuildMode(false);
        else this.callbacks.onPauseRequest();
      } else if (code === 'Space') {
        e.preventDefault();
        if (this.localRole === 'seeker' && this.hasCatchableTarget()) {
          this.triggerPrimaryAction();
        } else {
          this.triggerJump();
        }
      } else if (code === 'ShiftLeft' || code === 'ControlLeft') {
        this.crouching = true;
      }
    }

    this.heldKeys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
    if (e.code === 'ShiftLeft' || e.code === 'ControlLeft') {
      this.crouching = false;
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.mode !== 'playing') return;
    if (e.button === 0 && e.pointerType === 'mouse') {
      this.isDraggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.mode !== 'playing') return;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.applyLookDelta(e.movementX, e.movementY, 0.0028);
      return;
    }
    if (this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.applyLookDelta(dx, dy, 0.0048);
    }
  };

  private handlePointerUp = (): void => {
    this.isDraggingLook = false;
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.tick();
      });
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastFrameMs) / 1000);
    this.lastFrameMs = now;
    const dt = Math.min(rawDt, 0.05);

    this.fpsAccum += rawDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.6) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    // Subtle floating dust animation
    if (this.dustPoints.visible) {
      this.dustPoints.rotation.y += dt * 0.012;
      this.dustPoints.position.y = Math.sin(now * 0.0005) * 0.28;
    }

    if (this.mode === 'title') {
      this.updateTitleTour(dt);
    } else {
      this.updatePlayer(dt, this.mode === 'playing');
      this.updateRemotePlayers(dt);
      this.updateCamera(dt);
      this.updateFlashlightRig();
    }

    this.renderer.render(this.scene, this.camera);

    if (now - this.lastNetSyncMs >= 85 && this.mode === 'playing') {
      this.lastNetSyncMs = now;
      this.sendMoveNow();
    }

    if (now - this.lastHudSyncMs >= 110) {
      this.lastHudSyncMs = now;
      this.pushHudTelemetry();
      this.drawMinimap();
    }

    this.scheduleNextFrame();
  }

  private sendMoveNow(): void {
    this.callbacks.onMoveSample({
      x: this.px,
      y: this.py,
      z: this.pz,
      yaw: this.yaw,
      pitch: this.pitch,
      speed: this.speed,
      crouching: this.crouching,
      flashlightOn: this.flashlightOn,
      battery: Math.round(this.battery),
    });
  }

  private updateTitleTour(dt: number): void {
    this.titleTime += dt;
    const angle = 0.28 + Math.sin(this.titleTime * 0.22) * 0.36;
    const dist = 24 + Math.cos(this.titleTime * 0.18) * 3.5;
    this.camera.position.set(
      Math.sin(angle) * dist,
      6.4 + Math.sin(this.titleTime * 0.35) * 0.8,
      -18 + Math.cos(angle) * dist + 14,
    );
    this.camera.lookAt(0, 6.2, -18);

    // Dramatic sweeping flashlight beam across courtyard on title screen
    this.localRig.root.position.set(-2.4, 0, 6.5);
    this.localRig.root.rotation.y = Math.sin(this.titleTime * 0.55) * 0.55;
    this.localRig.beamMesh.visible = true;
    this.playerSpot.position.set(-2.4, 1.5, 6.2);
    this.playerSpotTarget.position.set(
      Math.sin(this.titleTime * 0.55) * -14,
      2.2 + Math.sin(this.titleTime * 0.9) * 1.1,
      -18,
    );
    this.playerSpot.visible = true;
    this.playerHalo.position.set(-2.4, 2.0, 6.5);
  }

  private updatePlayer(dt: number, acceptInput: boolean): void {
    let forward = 0;
    let strafe = 0;
    if (acceptInput) {
      if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) forward += 1;
      if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) forward -= 1;
      if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) strafe += 1;
      if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) strafe -= 1;

      // Mobile virtual analog joystick input
      strafe += this.joyX;
      forward -= this.joyY;

      // Keyboard turning backup (Q / R) for accessibility
      if (this.heldKeys.has('KeyQ')) this.yaw += 1.9 * dt;
    }

    const inputLen = Math.hypot(forward, strafe);
    if (inputLen > 1) {
      forward /= inputLen;
      strafe /= inputLen;
    }

    if (this.hiddenSpotId) {
      forward = 0;
      strafe = 0;
    }

    const maxSpeed = this.crouching ? 3.2 : this.localRole === 'seeker' ? 6.4 : 5.8;
    const moveDirX = -Math.sin(this.yaw) * forward + Math.cos(this.yaw) * strafe;
    const moveDirZ = -Math.cos(this.yaw) * forward - Math.sin(this.yaw) * strafe;
    const targetSpeed = Math.min(1, inputLen) * maxSpeed;

    this.speed = THREE.MathUtils.damp(this.speed, targetSpeed, 12, dt);

    if (inputLen > 0.04) {
      const next = resolveCircleWallCollision(
        this.px + moveDirX * maxSpeed * dt,
        this.pz + moveDirZ * maxSpeed * dt,
      );
      const moved = Math.hypot(next.x - this.px, next.z - this.pz);
      this.px = next.x;
      this.pz = next.z;
      this.walkDist += moved;
      this.footstepAccum += moved;
      if (this.footstepAccum >= 2.15 && this.py <= 0.02) {
        this.footstepAccum = 0;
        this.audio.playFootstep('stone');
      }
    }

    // Gravity & squash-stretch landing
    if (this.py > 0 || this.vy > 0) {
      this.vy -= 17.5 * dt;
      this.py += this.vy * dt;
      if (this.py <= 0) {
        this.py = 0;
        this.vy = 0;
        this.squashY = 0.82;
        this.audio.playFootstep('stone');
      }
    }
    this.squashY = THREE.MathUtils.damp(this.squashY, 1, 14, dt);

    // Battery drain/slow recharge (risk-reward flashlight stealth!)
    if (this.flashlightOn && !this.hiddenSpotId) {
      this.battery = Math.max(0, this.battery - dt * 0.65);
      if (this.battery <= 0.2) {
        this.flashlightOn = false;
        this.audio.playFlashlightClick(false);
      }
    } else {
      this.battery = Math.min(100, this.battery + dt * 2.2);
    }

    // Seeker proximity heartbeat tension for Hiders
    const seekerDist = this.getNearestSeekerDist();
    if (acceptInput && seekerDist !== null && this.room?.phase === 'seeking') {
      const tension = Math.max(0, 1 - seekerDist / 22);
      this.audio.updateHeartbeat(dt, tension);
    }

    // Update local character rig transform & distance-synced gait
    this.localRig.root.position.set(this.px, this.py, this.pz);
    this.localRig.root.rotation.y = this.yaw;
    this.localRig.root.visible = !this.hiddenSpotId && this.cameraMode === 'third';
    const invSquash = 1 / Math.sqrt(Math.max(0.5, this.squashY));
    this.localRig.bodyGroup.scale.set(
      invSquash,
      this.crouching ? this.squashY * 0.78 : this.squashY,
      invSquash,
    );
    const swing = Math.sin(this.walkDist * 2.4) * Math.min(0.62, this.speed * 0.12);
    this.localRig.leftLeg.rotation.x = swing;
    this.localRig.rightLeg.rotation.x = -swing;
    this.localRig.leftArm.rotation.x = -swing * 0.65;
    this.localRig.flashlightGroup.rotation.x = this.pitch;
    this.localRig.beamMesh.visible = this.flashlightOn && !this.hiddenSpotId;
    this.localRig.lensMat.emissiveIntensity = this.flashlightOn ? 2.2 : 0.08;

    // Update build-mode ghost preview
    if (this.buildMode && this.ghostMesh && this.room) {
      this.buildX = this.px - Math.sin(this.yaw) * 3.0;
      this.buildZ = this.pz - Math.cos(this.yaw) * 3.0;
      this.ghostMesh.position.set(this.buildX, 0, this.buildZ);
      this.ghostMesh.rotation.y = this.yaw;
      const check = canPlaceHidingSpot(this.buildX, this.buildZ, this.room.hidingSpots);
      this.buildValid = check.ok;
      this.ghostMesh.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
          if (mat && mat.emissive) {
            mat.emissive.setHex(check.ok ? 0x2e8b57 : 0xb33b3b);
            mat.emissiveIntensity = 0.55;
          }
        }
      });
    }
  }

  private updateRemotePlayers(dt: number): void {
    const spotPoolUsed: Array<{ x: number; y: number; z: number; yaw: number; pitch: number; color: number; dist: number }> = [];

    for (const [id, entry] of this.remoteRigs.entries()) {
      const p = entry.rig.root.position;
      const prevX = p.x;
      const prevZ = p.z;
      p.x = THREE.MathUtils.damp(p.x, entry.targetX, 11, dt);
      p.z = THREE.MathUtils.damp(p.z, entry.targetZ, 11, dt);
      const moved = Math.hypot(p.x - prevX, p.z - prevZ);
      entry.lastWalk += moved;

      let diff = entry.targetYaw - entry.rig.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      entry.rig.root.rotation.y += diff * Math.min(1, dt * 11);

      const swing = Math.sin(entry.lastWalk * 2.4) * Math.min(0.62, entry.speed * 0.12);
      entry.rig.leftLeg.rotation.x = swing;
      entry.rig.rightLeg.rotation.x = -swing;
      entry.rig.leftArm.rotation.x = -swing * 0.6;
      entry.rig.flashlightGroup.rotation.x = entry.targetPitch;

      const remoteState = this.room?.players.find((pl) => pl.id === id);
      if (remoteState && remoteState.flashlightOn && !remoteState.hiddenSpotId) {
        const dist = Math.hypot(p.x - this.px, p.z - this.pz);
        if (dist < 28) {
          spotPoolUsed.push({
            x: p.x,
            y: 1.35,
            z: p.z,
            yaw: entry.rig.root.rotation.y,
            pitch: entry.targetPitch,
            color: remoteState.role === 'seeker' ? 0xffc8b0 : BEAM_TINT_HEX[remoteState.skin.beamTint],
            dist,
          });
        }
      }
    }

    spotPoolUsed.sort((a, b) => a.dist - b.dist);
    for (let i = 0; i < this.remoteSpotPool.length; i++) {
      const slot = this.remoteSpotPool[i];
      const item = spotPoolUsed[i];
      if (!item) {
        slot.light.visible = false;
      } else {
        slot.light.visible = true;
        slot.light.color.setHex(item.color);
        slot.light.position.set(item.x, item.y, item.z);
        slot.target.position.set(
          item.x - Math.sin(item.yaw) * 10,
          item.y + Math.sin(item.pitch) * 6,
          item.z - Math.cos(item.yaw) * 10,
        );
      }
    }
  }

  private updateCamera(dt: number): void {
    const eyeHeight = this.crouching ? 1.18 : 1.56;
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);

    if (this.cameraMode === 'first' || this.hiddenSpotId) {
      const targetPos = _vec3A.set(this.px, this.py + (this.hiddenSpotId ? 1.28 : eyeHeight), this.pz);
      this.camera.position.lerp(targetPos, 1 - Math.exp(-18 * dt));
      const lookTarget = _vec3B.set(
        this.camera.position.x + fx * 10,
        this.camera.position.y + Math.sin(this.pitch) * 10,
        this.camera.position.z + fz * 10,
      );
      this.camera.lookAt(lookTarget);
    } else {
      // Third-person over-shoulder camera with wall pull-in raycast!
      const anchorX = this.px;
      const anchorY = this.py + eyeHeight + 0.35;
      const anchorZ = this.pz;
      const desiredBack = 4.4;
      const desiredX = anchorX - fx * desiredBack + Math.cos(this.yaw) * 0.45;
      const desiredZ = anchorZ - fz * desiredBack - Math.sin(this.yaw) * 0.45;
      const tHit = raycastWalls2D(anchorX, anchorZ, desiredX, desiredZ, MAP_WALLS, 1.0);
      const safeT = Math.max(0.18, tHit * 0.88);
      const camX = anchorX + (desiredX - anchorX) * safeT;
      const camZ = anchorZ + (desiredZ - anchorZ) * safeT;
      const camY = Math.max(0.85, anchorY + 0.9 - Math.sin(this.pitch) * 1.4);

      _vec3A.set(camX, camY, camZ);
      this.camera.position.lerp(_vec3A, 1 - Math.exp(-14 * dt));
      _vec3B.set(
        anchorX + fx * 9,
        anchorY + Math.sin(this.pitch) * 7,
        anchorZ + fz * 9,
      );
      this.camera.lookAt(_vec3B);
    }

    // Decaying trauma shake on catch / impact
    if (this.cameraTrauma > 0.001) {
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.8);
      const s = this.cameraTrauma * this.cameraTrauma * 0.14;
      this.camera.rotation.z += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
    }
  }

  private updateFlashlightRig(): void {
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const fy = Math.sin(this.pitch);

    this.playerSpot.visible = this.flashlightOn && !this.hiddenSpotId;
    this.playerSpot.position.set(this.px + Math.cos(this.yaw) * 0.25, this.py + (this.crouching ? 1.15 : 1.42), this.pz - Math.sin(this.yaw) * 0.25);
    _vec3C.set(
      this.px + fx * 14,
      this.py + 1.3 + fy * 11,
      this.pz + fz * 14,
    );
    this.playerSpotTarget.position.copy(_vec3C);
    this.playerHalo.position.set(this.px, this.py + 1.6, this.pz);
  }

  private pushHudTelemetry(): void {
    const near = this.findNearestSpot(HIDE_INTERACT_RANGE);
    this.callbacks.onHudUpdate({
      zoneName: getZoneName({ x: this.px, z: this.pz }),
      flashlightOn: this.flashlightOn,
      battery: Math.round(this.battery),
      hiddenInSpot: Boolean(this.hiddenSpotId),
      nearSpotId: near ? near.id : null,
      nearSpotKind: near ? near.kind : null,
      nearCustomSpotId: near && near.custom ? near.id : null,
      canCatchNow: this.hasCatchableTarget(),
      buildMode: this.buildMode,
      buildValid: this.buildValid,
      cameraMode: this.cameraMode,
      fps: this.currentFps,
      seekerDistance: this.getNearestSeekerDist(),
    });
  }

  private drawMinimap(): void {
    const canvas = this.minimapCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.width;
    const scale = size / 112;
    const toX = (wx: number) => size * 0.5 + wx * scale;
    const toY = (wz: number) => size * 0.5 + wz * scale;

    ctx.fillStyle = 'rgba(8, 12, 20, 0.92)';
    ctx.fillRect(0, 0, size, size);

    // Draw walls
    ctx.fillStyle = 'rgba(130, 150, 180, 0.55)';
    for (const w of MAP_WALLS) {
      ctx.fillRect(
        toX(w.x - w.w * 0.5),
        toY(w.z - w.d * 0.5),
        Math.max(1.5, w.w * scale),
        Math.max(1.5, w.d * scale),
      );
    }

    // Draw hiding spots
    const spots = this.room?.hidingSpots ?? [];
    for (const s of spots) {
      ctx.fillStyle = s.custom ? '#e2a447' : 'rgba(120, 175, 145, 0.55)';
      ctx.fillRect(toX(s.x) - 1.5, toY(s.z) - 1.5, 3, 3);
    }

    // Draw visible remote players (speaking players or very close players)
    if (this.room) {
      for (const p of this.room.players) {
        if (p.id === this.youId || p.hiddenSpotId) continue;
        const d = Math.hypot(p.x - this.px, p.z - this.pz);
        const visible =
          this.room.phase === 'lobby' ||
          p.speaking ||
          (d < 16 && hasLineOfSight(this.px, this.pz, p.x, p.z));
        if (!visible) continue;
        ctx.fillStyle = p.role === 'seeker' ? '#e8584b' : p.speaking ? '#7cc4e8' : '#cbd5e1';
        ctx.beginPath();
        ctx.arc(toX(p.x), toY(p.z), 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Flashlight cone for self
    const sx = toX(this.px);
    const sy = toY(this.pz);
    const dirAngle = Math.atan2(-Math.cos(this.yaw), -Math.sin(this.yaw));
    if (this.flashlightOn && !this.hiddenSpotId) {
      ctx.fillStyle = 'rgba(255, 224, 160, 0.28)';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.arc(sx, sy, 22, dirAngle - 0.42, dirAngle + 0.42);
      ctx.closePath();
      ctx.fill();
    }

    // Player chevron
    ctx.fillStyle = this.localRole === 'seeker' ? '#e8584b' : '#f2c166';
    ctx.beginPath();
    ctx.arc(sx, sy, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleWindowBlur);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.resizeObserver?.disconnect();
    this.audio.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
