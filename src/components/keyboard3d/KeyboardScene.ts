import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

import type {
  ColorwayId,
  KeyboardModelId,
} from "../../store/settings/ISettingsStore";
import { COLORWAYS } from "./colorways";
import type { KeyClass } from "./layout";
import { LegendAtlas } from "./legendAtlas";
import { type KeyboardModel, MODELS } from "./models";

export type KeyTone = "ok" | "bad";

export type StageMode = "showcase-idle" | "showcase-running";

export interface KeyboardSceneOptions {
  colorway: ColorwayId;
  model: KeyboardModelId;
  volume: number;
  mode: StageMode;
}

interface KeyEntry {
  cls: KeyClass;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  under: THREE.MeshBasicMaterial;
  halo: THREE.MeshBasicMaterial;
  underMesh: THREE.Mesh;
  haloMesh: THREE.Mesh;
  baseY: number;
  down: boolean;
  glow: number;
}

const BOARD_W = 16;
const PLATE_Y = 0.02;
const CAP_DEPTH = 0.9;
const KEY_GAP = 0.1;
const rowZ = (r: number) => r + (r > 0 ? 0.3 : 0);
const BOARD_D = rowZ(5) + 1;
const LOOK_AT = new THREE.Vector3(0, -0.2, 0.4);
const FIT_STEPS = 36;
const FIT_MARGIN = 1.08;
const FIT_FLOOR = 0.8;
const ZOOM_MIN = 0.8;
const ZOOM_MAX = 1.8;
const AMBER = new THREE.Color(0xf5a623);
const RED = new THREE.Color(0xf43f5e);

function roundedRect(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function makeGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  if (g) {
    const grd = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.5, "rgba(255,255,255,.45)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}

export class KeyboardScene {
  onKnobWheel: ((delta: number) => void) | null = null;
  onContextLost: (() => void) | null = null;

  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(28, 2, 0.1, 200);
  private readonly controls: OrbitControls;
  private readonly sun: THREE.DirectionalLight;
  private readonly caseMat = new THREE.MeshStandardMaterial();
  private readonly plateMat = new THREE.MeshStandardMaterial({
    metalness: 0.5,
    roughness: 0.6,
  });
  private readonly atlas = new LegendAtlas(() => this.wake());
  private readonly legendMat: THREE.MeshStandardMaterial;
  private readonly glowTex = makeGlowTexture();
  private readonly capCache = new Map<string, RoundedBoxGeometry>();
  private readonly keys: KeyEntry[] = [];
  private readonly byCode = new Map<string, KeyEntry>();
  private readonly knob = new THREE.Group();
  private readonly clock = new THREE.Clock();
  private readonly raycaster = new THREE.Raycaster();
  private readonly camGoal = new THREE.Vector3();
  private readonly targetGoal = new THREE.Vector3();
  private readonly fitCenter = new THREE.Vector3();
  private readonly fitOffset = new THREE.Vector3();
  private readonly fitCorners: THREE.Vector3[] = [];
  private zoom = 1;
  private readonly timers = new Set<number>();
  private readonly resizeObserver: ResizeObserver;
  private colorway: ColorwayId;
  private mode: StageMode;
  private readonly model: KeyboardModel;
  private sideLightMat: THREE.MeshStandardMaterial | null = null;
  private knobTarget = 0;
  private camAnim = 0;
  private raf = 0;
  private framed = false;
  private disposed = false;

  constructor(container: HTMLElement, opts: KeyboardSceneOptions) {
    this.container = container;
    this.colorway = opts.colorway;
    this.mode = opts.mode;
    this.model = MODELS[opts.model];

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setClearColor(0x000000, 0);
    const canvas = this.renderer.domElement;
    canvas.tabIndex = -1;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.outline = "none";
    container.appendChild(canvas);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    room.dispose();

    this.scene.add(new THREE.HemisphereLight(0xdfe7f2, 0x0b0f14, 0.55));
    this.sun = new THREE.DirectionalLight(0xfff4e6, 2.4);
    this.sun.position.set(-7, 14, 9);
    this.sun.castShadow = true;
    Object.assign(this.sun.shadow.camera, {
      left: -13,
      right: 13,
      top: 10,
      bottom: -10,
      near: 1,
      far: 50,
    });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 5;
    this.scene.add(this.sun);
    const rim = new THREE.DirectionalLight(0x9fc6ff, 0.6);
    rim.position.set(9, 5, -10);
    this.scene.add(rim);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 120),
      new THREE.ShadowMaterial({ opacity: 0.55 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = this.model.groundY;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const board = new THREE.Group();
    board.rotation.x = this.model.boardTilt;
    this.scene.add(board);

    this.legendMat = new THREE.MeshStandardMaterial({
      map: this.atlas.texture,
      transparent: true,
      roughness: 0.6,
      depthWrite: false,
    });
    this.buildCase(board);
    this.buildKeys(board);
    board.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(board);
    box.getCenter(this.fitCenter);
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z])
          this.fitCorners.push(new THREE.Vector3(x, y, z).sub(this.fitCenter));

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = 1.25;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 200;
    this.controls.autoRotateSpeed = 0.6;
    this.controls.addEventListener("start", this.onControlsStart);
    this.controls.addEventListener("change", this.onControlsChange);

    canvas.addEventListener("wheel", this.onWheel, {
      capture: true,
      passive: false,
    });
    canvas.addEventListener("dblclick", this.onDoubleClick);
    canvas.addEventListener("webglcontextlost", this.onContextLostEvent);
    document.addEventListener("visibilitychange", this.onVisibility);

    this.applyQuality();
    this.setColorway(opts.colorway);
    this.setVolume(opts.volume);
    this.knob.rotation.y = this.knobTarget;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  press(code: string, tone: KeyTone) {
    const k = this.byCode.get(code);
    if (!k) return;
    k.down = true;
    this.light(k, tone, 1);
    if (this.mode === "showcase-idle") this.ripple(k);
    this.wake();
  }

  release(code: string) {
    const k = this.byCode.get(code);
    if (!k) return;
    k.down = false;
    this.wake();
  }

  releaseAll() {
    for (const k of this.keys) k.down = false;
    this.wake();
  }

  setMode(mode: StageMode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.applyQuality();
    this.frameCamera(false);
    this.wake();
  }

  setColorway(id: ColorwayId) {
    this.colorway = id;
    const c = COLORWAYS[id];
    this.caseMat.color.setHex(c.case);
    this.caseMat.metalness = c.caseMetal;
    this.caseMat.roughness = c.caseRough;
    this.plateMat.color.setHex(c.plate);
    this.sideLightMat?.color.setHex(c.acc);
    this.sideLightMat?.emissive.setHex(c.acc);
    this.renderer.toneMappingExposure = c.exposure;
    this.scene.environmentIntensity = c.env;
    this.sun.intensity = c.sun;
    const blending = c.light ? THREE.NormalBlending : THREE.AdditiveBlending;
    for (const k of this.keys) {
      k.mat.color.setHex(
        k.cls === "acc" ? c.acc : k.cls === "mod" ? c.mod : c.alpha
      );
      k.under.blending = blending;
      k.halo.blending = blending;
      k.under.needsUpdate = true;
      k.halo.needsUpdate = true;
    }
    this.atlas.draw({
      alpha: c.legendAlpha,
      mod: c.legendMod,
      acc: c.legendAcc,
    });
    this.wake();
  }

  setVolume(v: number) {
    this.knobTarget = THREE.MathUtils.degToRad(135 - v * 2.7);
    this.wake();
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.framed || this.mode !== "showcase-idle")
      this.frameCamera(!this.framed);
    else if (this.camAnim <= 0) this.fitToView(1);
    this.framed = true;
    this.renderer.render(this.scene, this.camera);
    this.wake();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers.clear();
    this.resizeObserver.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener("wheel", this.onWheel, { capture: true });
    canvas.removeEventListener("dblclick", this.onDoubleClick);
    canvas.removeEventListener("webglcontextlost", this.onContextLostEvent);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.controls.removeEventListener("start", this.onControlsStart);
    this.controls.removeEventListener("change", this.onControlsChange);
    this.controls.dispose();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        geometries.add(o.geometry);
        const list: THREE.Material[] = Array.isArray(o.material)
          ? o.material
          : [o.material];
        list.forEach((m) => materials.add(m));
      }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    this.atlas.dispose();
    this.glowTex.dispose();
    this.scene.environment?.dispose();
    this.sun.shadow.dispose();
    this.renderer.forceContextLoss();
    this.renderer.dispose();
    canvas.remove();
  }

  private readonly onControlsStart = () => {
    this.controls.autoRotate = false;
    this.camAnim = 0;
    this.wake();
  };

  private readonly onControlsChange = () => this.wake();

  private readonly onDoubleClick = () => {
    this.frameCamera(false);
    this.wake();
  };

  private readonly onVisibility = () => {
    if (!document.hidden) this.wake();
  };

  private readonly onContextLostEvent = (e: Event) => {
    e.preventDefault();
    this.onContextLost?.();
  };

  private readonly onWheel = (e: WheelEvent) => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    if (this.raycaster.intersectObject(this.knob, true).length === 0) {
      if (this.mode !== "showcase-idle") return;
      e.preventDefault();
      this.zoom = THREE.MathUtils.clamp(
        this.zoom * (e.deltaY > 0 ? 1.1 : 1 / 1.1),
        ZOOM_MIN,
        ZOOM_MAX
      );
      this.wake();
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    this.onKnobWheel?.(e.deltaY < 0 ? 4 : -4);
  };

  private readonly tick = () => {
    this.raf = 0;
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const emissive = COLORWAYS[this.colorway].light ? 0.55 : 0.9;
    let busy = false;
    for (const k of this.keys) {
      const target = k.baseY - (k.down ? this.model.travel : 0);
      const y = k.mesh.position.y;
      if (Math.abs(target - y) > 0.0005) {
        k.mesh.position.y =
          y + (target - y) * Math.min(1, dt * (k.down ? 70 : 20));
        busy = true;
      } else {
        k.mesh.position.y = target;
      }
      if (k.glow > 0) {
        k.glow = Math.max(0, k.glow - dt * (k.down ? 0.3 : 2.2));
        busy = true;
      }
      k.mat.emissiveIntensity = k.glow * emissive;
      k.under.opacity = k.glow;
      k.halo.opacity = k.glow * 0.4;
      k.underMesh.visible = k.glow > 0;
      k.haloMesh.visible = k.glow > 0;
    }
    const kr = this.knob.rotation.y;
    if (Math.abs(this.knobTarget - kr) > 0.001) {
      this.knob.rotation.y = kr + (this.knobTarget - kr) * Math.min(1, dt * 12);
      busy = true;
    }
    if (this.camAnim > 0) {
      this.camAnim -= dt;
      const t = Math.min(1, dt * 4);
      this.camera.position.lerp(this.camGoal, t);
      this.controls.target.lerp(this.targetGoal, t);
      if (this.camAnim <= 0) {
        this.camera.position.copy(this.camGoal);
        this.controls.target.copy(this.targetGoal);
      }
      this.camera.lookAt(this.controls.target);
      busy = true;
    }
    if (this.controls.update() || this.controls.autoRotate) busy = true;
    if (
      this.mode === "showcase-idle" &&
      this.camAnim <= 0 &&
      this.fitToView(dt)
    )
      busy = true;
    this.renderer.render(this.scene, this.camera);
    if (busy && !document.hidden && !this.raf)
      this.raf = requestAnimationFrame(this.tick);
  };

  private wake() {
    if (this.raf || this.disposed) return;
    this.clock.getDelta();
    this.raf = requestAnimationFrame(this.tick);
  }

  private applyQuality() {
    const showcase = this.mode === "showcase-idle";
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, showcase ? 2 : 1.5)
    );
    const size = showcase ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }

  private fitDistance(width: number) {
    const v = THREE.MathUtils.degToRad(this.camera.fov);
    const hfov = 2 * Math.atan(Math.tan(v / 2) * this.camera.aspect);
    return Math.max(
      width / 2 / Math.tan(hfov / 2),
      (7.2 / Math.tan(v / 2) / 2) * 1.1
    );
  }

  private fitAt(polar: number, az: number, tanV: number, tanH: number) {
    const sp = Math.sin(polar);
    const cp = Math.cos(polar);
    const sa = Math.sin(az);
    const ca = Math.cos(az);
    let need = 0;
    for (const c of this.fitCorners) {
      const x = c.x * ca - c.z * sa;
      const y = -cp * sa * c.x + sp * c.y - cp * ca * c.z;
      const z = sp * sa * c.x + cp * c.y + sp * ca * c.z;
      need = Math.max(need, Math.abs(x) / tanH + z, Math.abs(y) / tanV + z);
    }
    return need;
  }

  private fitRadius(polar: number, az: number) {
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    const tanH = tanV * this.camera.aspect;
    let sweep = 0;
    for (let i = 0; i < FIT_STEPS; i++)
      sweep = Math.max(
        sweep,
        this.fitAt(polar, (i / FIT_STEPS) * Math.PI * 2, tanV, tanH)
      );
    return (
      Math.max(this.fitAt(polar, az, tanV, tanH), FIT_FLOOR * sweep) *
      FIT_MARGIN
    );
  }

  private fitToView(dt: number) {
    const offset = this.fitOffset
      .copy(this.camera.position)
      .sub(this.controls.target);
    const dist = offset.length();
    if (!dist) return false;
    const polar = Math.acos(THREE.MathUtils.clamp(offset.y / dist, -1, 1));
    const az = Math.atan2(offset.x, offset.z);
    const want = this.fitRadius(polar, az) * this.zoom;
    if (Math.abs(want - dist) < 0.005) return false;
    const next = dist + (want - dist) * Math.min(1, dt * 8);
    this.camera.position
      .copy(this.controls.target)
      .addScaledVector(offset, next / dist);
    return true;
  }

  private frameCamera(instant: boolean) {
    const idle = this.mode === "showcase-idle";
    const polar = THREE.MathUtils.degToRad(idle ? 40 : 28);
    const az = THREE.MathUtils.degToRad(idle ? -22 : 0);
    if (idle) this.zoom = 1;
    this.targetGoal.copy(idle ? this.fitCenter : LOOK_AT);
    const d = idle ? this.fitRadius(polar, az) : this.fitDistance(18);
    this.camGoal
      .set(
        d * Math.sin(polar) * Math.sin(az),
        d * Math.cos(polar),
        d * Math.sin(polar) * Math.cos(az)
      )
      .add(this.targetGoal);
    this.controls.autoRotate = idle;
    this.controls.enableZoom = false;
    this.controls.enabled = idle;
    if (instant) {
      this.controls.target.copy(this.targetGoal);
      this.camera.position.copy(this.camGoal);
      this.camera.lookAt(this.targetGoal);
      this.camAnim = 0;
    } else {
      this.camAnim = 1.2;
    }
  }

  private light(k: KeyEntry, tone: KeyTone, strength: number) {
    const c = tone === "bad" ? RED : AMBER;
    k.mat.emissive.copy(c);
    k.under.color.copy(c);
    k.halo.color.copy(c);
    k.glow = Math.max(k.glow, strength);
  }

  private ripple(src: KeyEntry) {
    const p = src.mesh.position;
    for (const k of this.keys) {
      if (k === src) continue;
      const d = Math.hypot(k.mesh.position.x - p.x, k.mesh.position.z - p.z);
      if (d > 3.2) continue;
      const id = window.setTimeout(() => {
        this.timers.delete(id);
        this.light(k, "ok", 0.55 * (1 - d / 3.2));
        this.wake();
      }, d * 70);
      this.timers.add(id);
    }
  }

  private capGeometry(w: number, h: number): RoundedBoxGeometry {
    const id = `${w}_${h}`;
    const cached = this.capCache.get(id);
    if (cached) return cached;
    const g = new RoundedBoxGeometry(w, h, CAP_DEPTH, 3, this.model.capRadius);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = (pos.getY(i) + h / 2) / h;
      pos.setX(i, pos.getX(i) * (1 - t * ((2 * this.model.capTaperX) / w)));
      pos.setZ(
        i,
        pos.getZ(i) * (1 - t * ((2 * this.model.capTaperZ) / CAP_DEPTH))
      );
    }
    pos.needsUpdate = true;
    this.capCache.set(id, g);
    return g;
  }

  private buildCase(board: THREE.Group) {
    const { margin, baseHeight, baseRadius, ringDepth, sideLights } =
      this.model;
    const base = new THREE.Mesh(
      new RoundedBoxGeometry(
        BOARD_W + 2 * margin,
        baseHeight,
        BOARD_D + 2 * margin,
        6,
        baseRadius
      ),
      this.caseMat
    );
    base.position.y = -baseHeight / 2;
    base.castShadow = true;
    base.receiveShadow = true;
    board.add(base);

    const outer = roundedRect(
      BOARD_W + 2 * margin - 0.12,
      BOARD_D + 2 * margin - 0.12,
      0.26
    );
    outer.holes.push(roundedRect(BOARD_W + 0.22, BOARD_D + 0.22, 0.12));
    const ringGeo = new THREE.ExtrudeGeometry(outer, {
      depth: ringDepth,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 4,
      curveSegments: 12,
    });
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, this.caseMat);
    ring.position.y = -0.02;
    ring.castShadow = true;
    ring.receiveShadow = true;
    board.add(ring);

    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(BOARD_W + 0.2, 0.04, BOARD_D + 0.2),
      this.plateMat
    );
    plate.position.y = PLATE_Y - 0.02;
    plate.receiveShadow = true;
    board.add(plate);

    if (sideLights) this.buildSideLights(board);
  }

  private buildSideLights(board: THREE.Group) {
    this.sideLightMat = new THREE.MeshStandardMaterial({
      emissiveIntensity: 1.4,
      roughness: 0.4,
    });
    const geometry = new RoundedBoxGeometry(0.11, 0.05, 2.4, 3, 0.025);
    const x = BOARD_W / 2 + this.model.margin / 2 + 0.03;
    for (const side of [-1, 1]) {
      const bar = new THREE.Mesh(geometry, this.sideLightMat);
      bar.position.set(side * x, this.model.ringDepth + 0.05, 0);
      board.add(bar);
    }
  }

  private buildKnob(board: THREE.Group, x: number, z: number) {
    this.knob.position.set(x, PLATE_Y, z);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.42, 0.62, 64),
      new THREE.MeshStandardMaterial({
        color: 0xc9ced6,
        metalness: 1,
        roughness: 0.22,
      })
    );
    body.position.y = 0.31;
    body.castShadow = true;
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.4, 0.04, 64),
      new THREE.MeshStandardMaterial({
        color: 0xaeb4bd,
        metalness: 1,
        roughness: 0.35,
      })
    );
    top.position.y = 0.64;
    const indicator = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.02, 0.2),
      new THREE.MeshStandardMaterial({
        color: 0xf5a623,
        emissive: 0xf5a623,
        emissiveIntensity: 2.2,
      })
    );
    indicator.position.set(0, 0.665, -0.2);
    this.knob.add(body, top, indicator);
    board.add(this.knob);
  }

  private buildKeys(board: THREE.Group) {
    this.model.layout.forEach((row, r) => {
      let cursor = 0;
      for (const item of row) {
        if (item.kind === "spacer") {
          cursor += item.units;
          continue;
        }
        const units = item.kind === "knob" ? 1 : item.units;
        const x = cursor + units / 2 - BOARD_W / 2;
        const z = rowZ(r) + 0.5 - BOARD_D / 2;
        cursor += units;
        if (item.kind === "knob") {
          this.buildKnob(board, x, z);
          continue;
        }
        const w = units - KEY_GAP;
        const h = this.model.rowHeight[r];
        const mat = new THREE.MeshStandardMaterial({
          roughness: 0.62,
          metalness: 0,
          emissive: 0x000000,
        });
        const mesh = new THREE.Mesh(this.capGeometry(w, h), mat);
        const baseY = PLATE_Y + this.model.capLift + h / 2;
        mesh.position.set(x, baseY, z);
        mesh.rotation.x = this.model.rowTilt[r];
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        board.add(mesh);

        const cell = this.atlas.register({
          label: item.label,
          shift: item.shift,
          cls: item.cls,
        });
        const legendGeo = new THREE.PlaneGeometry(0.5, 0.5);
        this.atlas.applyUv(legendGeo, cell);
        const legend = new THREE.Mesh(legendGeo, this.legendMat);
        legend.rotation.x = -Math.PI / 2;
        legend.position.set(
          units > 1.3 ? -(w / 2 - 0.11) + 0.27 : 0,
          h / 2 + 0.003,
          -0.02
        );
        mesh.add(legend);

        const under = new THREE.MeshBasicMaterial({
          map: this.glowTex,
          color: AMBER,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const underMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(w + 0.7, 1.6),
          under
        );
        underMesh.visible = false;
        underMesh.rotation.x = -Math.PI / 2;
        underMesh.position.set(x, PLATE_Y + 0.006, z);
        board.add(underMesh);

        const halo = new THREE.MeshBasicMaterial({
          map: this.glowTex,
          color: AMBER,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: false,
        });
        const haloMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(w + 1.1, 1.9),
          halo
        );
        haloMesh.visible = false;
        haloMesh.rotation.x = -Math.PI / 2;
        haloMesh.position.set(x, baseY + h / 2 + 0.05, z);
        haloMesh.renderOrder = 10;
        board.add(haloMesh);

        const entry: KeyEntry = {
          cls: item.cls,
          mesh,
          mat,
          under,
          halo,
          underMesh,
          haloMesh,
          baseY,
          down: false,
          glow: 0,
        };
        this.keys.push(entry);
        this.byCode.set(item.code, entry);
      }
    });
  }
}
