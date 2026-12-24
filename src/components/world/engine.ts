import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { SeatCategory } from "@/lib/types";
import { buildHall, EYE, type Hall, type HallSpec, type PlacedSeat } from "./hall";
import { Passage, type Aim } from "./passage";
import { beats, REACH, THROUGH } from "./route";
import * as S from "./shaders";
import { world, type Frame, type Shot } from "./store";
import { walkAt, walkTo, type Walk } from "./walk";

const SEAT_COLOR: Record<SeatCategory, string> = {
  classic: "#b9b5ac",
  prime: "#f3b65b",
  recliner: "#ff8f6e",
  wheelchair: "#a6d3a0",
  companion: "#a6d3a0",
};
const UP = new THREE.Vector3(0, 1, 0);
const SHIRTS = ["#8a3b32", "#32526b", "#6d6a4a", "#8d8779", "#4b3a59", "#2f5a4c", "#a0703c"];
const MAX_DPR = 1.75;
const REST_AFTER = 30;
/** The pause mark on the screen, for the interval. */
const INTERVAL_SLIDE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><rect width="1920" height="1080" fill="#3a2410"/><g fill="#ffd9a0"><rect x="850" y="400" width="74" height="280" rx="22"/><rect x="996" y="400" width="74" height="280" rx="22"/></g></svg>',
)}`;

const optimised = (url: string, w: number) =>
  url.startsWith("https://image.tmdb.org/")
    ? `/_next/image?url=${encodeURIComponent(url)}&w=${w}&q=75`
    : url;

function box(w: number, h: number, d: number, r: number, x: number, y: number, z: number, rx = 0) {
  const g = new RoundedBoxGeometry(w, h, d, 2, r);
  g.rotateX(rx);
  g.translate(x, y, z);
  return g;
}
function seatGeometry() {
  return mergeGeometries([
    box(0.5, 0.14, 0.5, 0.06, 0, 0.44, -0.06, 0.06),
    box(0.5, 0.66, 0.13, 0.06, 0, 0.74, 0.24, 0.16),
    box(0.36, 0.17, 0.12, 0.055, 0, 1.03, 0.29, 0.16),
    box(0.07, 0.07, 0.46, 0.03, -0.29, 0.62, -0.02),
    box(0.07, 0.07, 0.46, 0.03, 0.29, 0.62, -0.02),
    box(0.06, 0.6, 0.3, 0.02, -0.29, 0.31, 0.02),
    box(0.06, 0.6, 0.3, 0.02, 0.29, 0.31, 0.02),
  ])!;
}
function personGeometry() {
  const head = new THREE.SphereGeometry(0.1, 14, 12);
  head.scale(0.92, 1.12, 1);
  head.translate(0, 1.13, 0.0);
  const hair = new THREE.SphereGeometry(0.118, 14, 12);
  hair.scale(1, 1.02, 1);
  hair.translate(0, 1.165, 0.035);
  const nape = new THREE.CapsuleGeometry(0.062, 0.1, 3, 10);
  nape.translate(0, 1.02, 0.06);
  const chest = new THREE.CapsuleGeometry(0.15, 0.3, 4, 12);
  chest.scale(1.25, 1, 0.8);
  chest.translate(0, 0.72, 0.08);
  const shoulders = new THREE.CapsuleGeometry(0.088, 0.25, 4, 10);
  shoulders.rotateZ(Math.PI / 2);
  shoulders.translate(0, 0.91, 0.08);
  return mergeGeometries([head, hair, nape, chest, shoulders])!;
}

interface Pose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
}

export class Engine {
  private gl: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.05, 90);
  private film: THREE.WebGLRenderTarget;
  private filmScene = new THREE.Scene();
  private filmCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private filmMat: THREE.ShaderMaterial;
  private u = {
    uFilm: { value: null as THREE.Texture | null },
    uScreen: { value: new THREE.Vector4(12, 6.75, 4.5, 0) },
    uHouse: { value: 0.6 },
    uGain: { value: 2.3 },
    uHalfWidth: { value: 8 },
    uHeight: { value: 8 },
    uWarm: { value: new THREE.Color("#ffb871") },
    uTime: { value: 0 },
    uStill: { value: 0 },
    uPick: { value: 0 },
    uBeam: { value: 1 },
    uBooth: { value: new THREE.Vector3(0, 6, 22) },
    uDpr: { value: 1 },
    uGrow: { value: new THREE.Vector2(1.9, 2.2) },
    uBurn: { value: 0 },
  };
  private group = new THREE.Group();
  private hall: Hall | null = null;
  private seatMesh: THREE.InstancedMesh | null = null;
  private people: THREE.InstancedMesh | null = null;
  private walks: Walk[] = [];
  private luck = new Float32Array(0);
  private here = new Float32Array(0);
  private goal = new Float32Array(0);
  private wait = new Float32Array(0);
  private shown = new Float32Array(0);
  private quiet = 0;
  private turn = new THREE.Vector2();
  private turnTo = new THREE.Vector2();
  private seatGeo = seatGeometry();
  private personGeo = personGeometry();
  private passage = new Passage(this.personGeo, this.seatGeo, this.u.uTime);
  private beat = 0;
  private screen: THREE.Mesh | null = null;
  private filmUrl: string | null = null;
  private filmAge = [0, 0];
  private mixing = false;
  private power = 0;
  private from: Pose | null = null;
  private to: Pose;
  private cur: Pose;
  private flight = 1;
  private flightTime = 1.6;
  private viewKey = "";
  private pointer = new THREE.Vector2();
  private sway = new THREE.Vector2();
  private at = new THREE.Vector2(0.5, 0.5);
  private hover: string | null = null;
  private raf = 0;
  private last = 0;
  private slow = 0;
  private frames = 0;
  private dpr = Math.min(MAX_DPR, devicePixelRatio || 1);
  private still = false;
  private size = { w: 1, h: 1 };
  private loader = new THREE.TextureLoader();
  private tmp = new THREE.Object3D();
  private disposed = false;

  constructor(private canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.gl.autoClear = false;
    this.gl.setClearColor(new THREE.Color().setRGB(10 / 255, 10 / 255, 9 / 255), 1);
    this.film = new THREE.WebGLRenderTarget(1280, 720, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    this.film.texture.anisotropy = 4;
    this.u.uFilm.value = this.film.texture;
    const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    black.needsUpdate = true;
    this.filmMat = new THREE.ShaderMaterial({
      vertexShader: S.FILM_VERT,
      fragmentShader: S.FILM_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uA: { value: black },
        uB: { value: black },
        uMix: { value: 1 },
        uPower: { value: 0 },
        uTime: this.u.uTime,
        uStill: this.u.uStill,
        uAgeAB: { value: new THREE.Vector2() },
      },
    });
    this.filmScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.filmMat));
    this.scene.add(this.group, this.passage.group);
    this.cur = this.to = {
      pos: new THREE.Vector3(0, 4, 14),
      look: new THREE.Vector3(0, 4, 0),
      fov: 40,
    };
  }

  private mat(def: { vertexShader: string; fragmentShader: string }, extra: object = {}) {
    return new THREE.ShaderMaterial({ ...def, uniforms: this.u, ...extra });
  }

  private build(spec: HallSpec) {
    this.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return;
      if (o.geometry !== this.seatGeo && o.geometry !== this.personGeo) o.geometry.dispose();
      (o.material as THREE.Material).dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
    this.group.clear();
    const h = (this.hall = buildHall(spec));
    const { w, h: sh, cy } = h.screen;
    this.u.uScreen.value.set(w, sh, cy, 0);
    this.u.uHalfWidth.value = h.halfWidth;
    this.u.uHeight.value = h.height;
    this.u.uBooth.value.set(0, h.height - 0.9, h.length - 0.1);

    const screen = new THREE.PlaneGeometry(w, sh, 32, 1);
    const pos = screen.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, 0.25 * (pos.getX(i) / (w / 2)) ** 2);
    const screenMesh = new THREE.Mesh(screen, this.mat(S.SCREEN));
    screenMesh.position.set(0, cy, 0);
    this.group.add(screenMesh);
    this.screen = screenMesh;

    const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    const grow = this.u.uGrow.value;
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(w * grow.x, sh * grow.y),
      this.mat(S.GLOW, add),
    );
    glow.position.set(0, cy, 0.3);
    this.group.add(glow);

    const front = 1.6;
    const room = new THREE.BoxGeometry(h.halfWidth * 2, h.height + 1, h.length + front);
    const roomMesh = new THREE.Mesh(room, this.mat(S.ROOM, { side: THREE.BackSide }));
    room.scale(1, 1, 1);
    const normal = room.attributes.normal;
    for (let i = 0; i < normal.count; i++)
      normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
    roomMesh.position.set(0, (h.height + 1) / 2 - 1, (h.length - front) / 2);
    this.group.add(roomMesh);

    const steps = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      this.mat(S.STEP),
      h.rows.length,
    );
    h.rows.forEach((r, i) => {
      const next = h.rows[i + 1]?.z ?? h.length;
      const z0 = r.z - 0.62;
      const depth = Math.max(0.4, next - 0.62 - z0) + (i === h.rows.length - 1 ? 0.7 : 0);
      this.tmp.position.set(0, (r.y - 1) / 2, z0 + depth / 2);
      this.tmp.scale.set(h.halfWidth * 2, r.y + 1, depth);
      this.tmp.rotation.set(0, 0, 0);
      this.tmp.updateMatrix();
      steps.setMatrixAt(i, this.tmp.matrix);
    });
    this.group.add(steps);

    const n = h.seats.length;
    this.seatMesh = new THREE.InstancedMesh(this.seatGeo.clone(), this.mat(S.SEAT), n);
    this.people = new THREE.InstancedMesh(this.personGeo.clone(), this.mat(S.PERSON), n);
    this.seatMesh.frustumCulled = this.people.frustumCulled = steps.frustumCulled = false;
    const tint = new Float32Array(n * 3);
    this.walks = h.seats.map((s) => walkTo(h, s));
    [this.luck, this.here, this.goal, this.wait, this.shown] = Array.from(
      { length: 5 },
      () => new Float32Array(n),
    );
    const col = new THREE.Color();
    h.seats.forEach((s, i) => {
      const turn = Math.atan2(s.px, s.pz + 6) * 0.55;
      this.tmp.position.set(s.px, s.py, s.pz);
      this.tmp.rotation.set(0, turn, 0);
      this.tmp.scale.setScalar(s.category === "recliner" ? 1.08 : 1);
      this.tmp.updateMatrix();
      this.seatMesh!.setMatrixAt(i, this.tmp.matrix);
      const k = Math.abs(Math.sin(i * 78.233) * 43758.5453) % 1;
      this.luck[i] = k;
      this.placePerson(i, 1);
      col
        .set(SHIRTS[Math.floor(k * SHIRTS.length)])

        .toArray(tint, i * 3);
    });
    this.seatMesh.geometry.setAttribute(
      "aLook",
      new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4),
    );
    this.people.geometry.setAttribute("aTint", new THREE.InstancedBufferAttribute(tint, 3));
    this.people.geometry.setAttribute("aSit", new THREE.InstancedBufferAttribute(this.shown, 1));
    this.group.add(this.seatMesh, this.people);
    this.paintSeats(true);

    const slices = 26;
    const beam = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    beam.index = quad.index;
    beam.setAttribute("position", quad.attributes.position);
    beam.setAttribute(
      "aT",
      new THREE.InstancedBufferAttribute(
        Float32Array.from({ length: slices }, (_, i) => ((i + 0.5) / slices) ** 0.8 * 0.96),
        1,
      ),
    );
    beam.instanceCount = slices;
    const beamMesh = new THREE.Mesh(beam, this.mat(S.BEAM, { ...add, side: THREE.DoubleSide }));
    const dust = new THREE.BufferGeometry();
    const seeds = Float32Array.from({ length: 420 * 3 }, () => Math.random());
    dust.setAttribute("position", new THREE.BufferAttribute(new Float32Array(420 * 3), 3));
    dust.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 3));
    const dustMesh = new THREE.Points(dust, this.mat(S.DUST, add));
    beamMesh.frustumCulled = dustMesh.frustumCulled = false;
    this.group.add(beamMesh, dustMesh);
  }

  private placePerson(i: number, p: number) {
    const s = this.hall!.seats[i];
    const k = this.luck[i];
    const at = walkAt(this.hall!, s, this.walks[i], p);
    const seated = Math.atan2(s.px, s.pz + 6) * 0.55 + (k - 0.5) * 0.3;
    this.tmp.position.set(at.x, at.y, at.z);
    this.tmp.rotation.set(0, seated + at.turn, 0);
    this.tmp.scale.set(0.94 + k * 0.12, 0.92 + ((k * 7) % 1) * 0.12, 1);
    this.tmp.updateMatrix();
    this.people!.setMatrixAt(i, this.tmp.matrix);
  }

  /** What is on now: the page's shot, or the interval once nobody has touched anything for a while. */
  private shot(): Shot {
    const s = world.shot();
    return this.resting ? { ...s, house: 0.9, film: INTERVAL_SLIDE } : s;
  }
  private get resting() {
    const s = world.shot();
    return this.quiet > world.idleAfter && s.view === "house" && !s.screening && s.lit !== false;
  }
  /** Someone is here: ends the interval. */
  touch() {
    const was = this.resting;
    this.quiet = 0;
    if (was) this.sync();
    this.wake();
  }

  /** Turns the guest's head while they sit in a seat, in fractions of the viewport. */
  look(dx: number, dy: number) {
    if (world.shot().view !== "seat") return;
    this.turnTo.x = THREE.MathUtils.clamp(this.turnTo.x + dx * 2.2, -1.2, 1.2);
    this.turnTo.y = THREE.MathUtils.clamp(this.turnTo.y + dy * 1.3, -0.55, 0.8);
    this.wake();
  }

  /** Turns the guest's head to an angle in degrees, from the way they hold their phone. */
  tilt(yaw: number, pitch: number) {
    if (world.shot().view !== "seat") return;
    this.turnTo.set(
      THREE.MathUtils.clamp(THREE.MathUtils.degToRad(yaw), -1.2, 1.2),
      THREE.MathUtils.clamp(THREE.MathUtils.degToRad(pitch), -0.55, 0.8),
    );
    this.touch();
  }

  private paintSeats(instant = false) {
    const h = this.hall;
    if (!h || !this.seatMesh) return;
    const look = this.seatMesh.geometry.attributes.aLook as THREE.InstancedBufferAttribute;
    const col = new THREE.Color();
    const rest = this.resting;
    const moved: number[] = [];
    h.seats.forEach((s, i) => {
      col.set(SEAT_COLOR[s.category]);
      const state = s.state === "mine" ? 2 : s.id === this.hover ? 1 : s.state === "free" ? 0 : -1;
      look.setXYZW(i, col.r, col.g, col.b, state);
      const goal = s.state === "taken" && !(rest && this.luck[i] < 0.4) ? 1 : 0;
      if (goal !== this.goal[i]) moved.push(i);
      this.goal[i] = goal;
    });
    look.needsUpdate = true;
    if (instant || this.still) this.here.set(this.goal);
    const spread = Math.min(9, moved.length * 0.09);
    for (const i of moved) this.wait[i] = ((this.luck[i] * 13) % 1) * spread;
  }

  private frameOf(shot: Shot): Frame {
    return (this.size.w / this.size.h < 0.8 && shot.phone) || shot.frame || {};
  }

  private pose(shot: Shot): Pose {
    const h = this.hall!;
    const { w, h: sh, cy } = h.screen;
    const aspect = this.size.w / this.size.h;
    const zoom = this.frameOf(shot).zoom ?? 1;
    const lastRow = h.rows[h.rows.length - 1];
    const fovFor = (dist: number, width: number, height: number) =>
      2 * THREE.MathUtils.radToDeg(Math.atan(Math.max(height / 2, width / 2 / aspect) / dist));
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    switch (shot.view) {
      case "opening":
        return {
          pos: v(1.1, h.height - 1.15, h.length - 0.5),
          look: v(0, cy, 0),
          fov: aspect < 1 ? 62 : 44,
        };
      case "seat": {
        const s = h.seats.find((x) => x.id === shot.seatId);
        if (!s) return this.pose({ ...shot, view: "house" });
        const eye = v(s.px, s.py + EYE, s.pz - 0.06);
        return { pos: eye, look: v(s.px * 0.12, cy - 0.35, 0), fov: aspect < 0.8 ? 84 : 58 };
      }
      case "plan": {
        const midZ = (h.rows[0].z + lastRow.z) / 2;
        const depth = lastRow.z - h.rows[0].z + 3;
        const across = h.halfWidth * 2 - 1.6;
        const half = Math.max(depth * 0.5, across / 2 / aspect) / zoom;
        const dist = half / Math.tan(THREE.MathUtils.degToRad(17)) + 2;
        const tilt = 0.5;
        return {
          pos: v(0, lastRow.y * 0.5 + Math.cos(tilt) * dist, midZ + Math.sin(tilt) * dist),
          look: v(0, lastRow.y * 0.5, midZ - 0.4),
          fov: 34,
        };
      }
      case "screen": {
        const d = Math.min(h.length * 0.7, 13);
        return { pos: v(0, cy, d), look: v(0, cy, 0), fov: fovFor(d, w * 1.12, sh * 1.3) };
      }
      case "audience":
        return {
          pos: v(-h.halfWidth * 0.42, 1.9, 1.5),
          look: v(h.halfWidth * 0.16, lastRow.y * 0.72 + 0.4, lastRow.z),
          fov: aspect < 1 ? 76 : 56,
        };
      case "side":
        return {
          pos: v(h.halfWidth - 0.9, lastRow.y + 1.9, lastRow.z - 1),
          look: v(-w * 0.12, cy - 0.8, 0),
          fov: aspect < 1 ? 64 : 48,
        };
      default: {
        const row = h.rows[Math.max(0, Math.round((h.rows.length - 1) * 0.86))];
        const z = row.z + 0.5;
        return {
          pos: v(0, row.y + 1.62, z),
          look: v(0, cy, 0),
          fov: Math.min(82, fovFor(z, w * (aspect < 1 ? 1.02 : 1.1), sh * 1.34) / zoom),
        };
      }
    }
  }

  /** Reads the store and moves to match it. */
  sync = () => {
    if (this.disposed) return;
    const shot = this.shot();
    if (shot.hall) {
      if (this.hall?.key !== shot.hall.key || this.hall.seats.length !== shot.hall.seats.length) {
        this.build(shot.hall);
        this.viewKey = "";
      } else if (shot.hall !== this.spec) {
        shot.hall.seats.forEach((s, i) => (this.hall!.seats[i].state = s.state));
      }
      this.spec = shot.hall;
    }
    if (!this.hall) return;
    if (!shot.film && !world.status().ready) return world.setStatus({ ready: true });
    this.paintSeats();
    if (shot.film !== undefined && shot.film !== this.filmUrl) this.loadFilm(shot.film);
    const key = `${this.hall.key}|${shot.view}|${shot.seatId ?? ""}|${JSON.stringify(this.frameOf(shot))}`;
    if (key !== this.viewKey) {
      const first = this.viewKey === "" && this.frames < 2;
      this.viewKey = key;
      this.turnTo.set(0, 0);
      this.to = this.pose(shot);
      if (shot.reel && this.passage.key !== shot.reel.join()) {
        this.passage.build(shot.reel, (url, done) =>
          this.loader.load(optimised(url, 1080), (t) =>
            this.disposed ? t.dispose() : (done(t), this.gl.initTexture(t), this.wake()),
          ),
        );
        this.gl.compileAsync(this.passage.group, this.camera, this.scene).catch(() => {});
      }
      const cut = this.cur.pos.z < 0;
      const dist = this.cur.pos.distanceTo(this.to.pos);
      this.flightTime = THREE.MathUtils.clamp(0.7 + dist * 0.11, 0.8, 2.2);
      this.from = { pos: this.cur.pos.clone(), look: this.cur.look.clone(), fov: this.cur.fov };
      this.flight = first || cut || this.still ? 1 : 0;
    }
    this.wake();
  };
  private spec: HallSpec | null = null;

  private loadFilm(url: string | null) {
    this.filmUrl = url;
    if (!url) return;
    const w = this.size.w * this.dpr > 1100 ? 1920 : 1080;
    this.loader.load(optimised(url, w), (t) => {
      if (this.disposed || this.filmUrl !== url) return t.dispose();
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
      const u = this.filmMat.uniforms;
      const old = u.uA.value as THREE.Texture;
      u.uA.value = u.uB.value;
      if (old !== u.uB.value) old.dispose();
      u.uB.value = t;
      this.filmAge = [this.filmAge[1], 0];
      u.uMix.value = this.still ? 1 : 0;
      this.mixing = !this.still;
      if (!world.status().ready) world.setStatus({ ready: true });
      this.wake();
    });
  }

  resize(w: number, h: number) {
    if (!w || !h) return;
    this.size = { w, h };
    this.gl.setPixelRatio(this.dpr);
    this.gl.setSize(w, h, false);
    this.u.uDpr.value = this.dpr;
    this.camera.aspect = w / h;
    this.viewKey = "";
    if (this.hall) {
      this.cur = this.to = this.pose(world.shot());
      this.flight = 1;
    }
    this.sync();
  }

  setStill(still: boolean) {
    this.still = still;
    this.u.uStill.value = still ? 1 : 0;
    this.wake();
  }

  point(x: number, y: number) {
    this.pointer.set((x / this.size.w) * 2 - 1, 1 - (y / this.size.h) * 2);
    if (world.shot().pick) this.setHover(this.seatAt()?.id ?? null);
    this.wake();
  }
  leave() {
    this.pointer.set(0, 0);
    this.setHover(null);
  }
  pickAt(x: number, y: number) {
    this.pointer.set((x / this.size.w) * 2 - 1, 1 - (y / this.size.h) * 2);
    const s = this.seatAt();
    if (s) world.onPick?.(s.id);
  }
  /** Highlights a seat from outside, for example from the 2D plan. */
  highlight(id: string | null) {
    if (this.hover === id) return;
    this.hover = id;
    this.paintSeats();
    this.wake();
  }
  private setHover(id: string | null) {
    if (this.hover === id) return;
    this.highlight(id);
    world.onHover?.(id);
  }

  private seatAt(): PlacedSeat | null {
    if (!this.hall) return null;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(this.pointer, this.camera);
    const c = new THREE.Vector3();
    let best: PlacedSeat | null = null;
    let score = Infinity;
    for (const s of this.hall.seats) {
      c.set(s.px, s.py + 0.68, s.pz + 0.08);
      const d2 = ray.ray.distanceSqToPoint(c);
      if (d2 > 0.14) continue;
      const k = c.distanceTo(ray.ray.origin) + d2 * 12;
      if (k < score) [best, score] = [s, k];
    }
    return best;
  }

  wake() {
    if (!this.raf && !this.disposed && world.visible() && !document.hidden) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
    }
  }
  sleep() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (this.disposed || !world.visible() || document.hidden) return;
    const raw = (now - this.last) / 1000;
    const dt = Math.min(0.05, raw);
    this.last = now;
    this.frames++;
    this.adapt(raw);
    const busy = this.update(dt);
    this.draw();
    const asleep = this.quiet > world.idleAfter + REST_AFTER && this.resting;
    if ((!this.still && !asleep) || busy) this.raf = requestAnimationFrame(this.tick);
  };

  /** Drops resolution on machines that cannot keep up. */
  private adapt(raw: number) {
    if (this.frames < 30 || raw > 0.25) return;
    this.slow = this.slow * 0.95 + (raw > 0.026 ? 1 : 0) * 0.05;
    if (this.slow > 0.7 && this.dpr > 0.8) {
      this.slow = 0;
      this.dpr = Math.max(0.75, this.dpr * 0.78);
      this.gl.setPixelRatio(this.dpr);
      this.gl.setSize(this.size.w, this.size.h, false);
      this.u.uDpr.value = this.dpr;
    }
  }

  private update(dt: number) {
    const waiting = this.resting;
    this.quiet += dt;
    if (this.resting !== waiting) this.sync();
    const shot = this.shot();
    const u = this.u;
    const damp = (a: number, b: number, k: number) =>
      this.still ? b : a + (b - a) * (1 - Math.exp(-dt * k));
    if (!this.still) u.uTime.value += dt;
    u.uHouse.value = damp(u.uHouse.value, shot.house ?? 0, 1.7);
    u.uPick.value = damp(u.uPick.value, shot.pick ? 1 : 0, 3);
    u.uBeam.value = damp(
      u.uBeam.value,
      shot.view === "plan" ? 0.12 : shot.view === "opening" ? 1.5 : 0.8,
      2.4,
    );
    const on = this.filmUrl && world.status().ready && shot.lit !== false ? 1 : 0;
    const t = u.uTime.value;
    const cut = Math.sin(Math.floor(t * 1.7) * 91.7) * 0.5 + 0.5;
    this.power = damp(
      this.power,
      shot.screening ? 0.35 + cut * 0.85 : on,
      shot.screening ? 9 : 1.7,
    );
    const fu = this.filmMat.uniforms;
    fu.uPower.value = this.power;
    this.filmAge[0] += dt;
    this.filmAge[1] += dt;
    fu.uAgeAB.value.set(this.filmAge[0], this.filmAge[1]);
    if (this.mixing) {
      fu.uMix.value = Math.min(1, fu.uMix.value + dt / 1.25);
      this.mixing = fu.uMix.value < 1;
    }

    const sitting = this.walkPeople(dt, shot.view === "seat" ? shot.seatId : null);

    if (this.flight < 1 && this.from) {
      this.flight = Math.min(1, this.flight + dt / this.flightTime);
      const t = this.flight;
      const e = t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2;
      const lift =
        Math.sin(Math.PI * e) * Math.min(1.1, this.from.pos.distanceTo(this.to.pos) * 0.07);
      this.cur = {
        pos: this.from.pos.clone().lerp(this.to.pos, e),
        look: this.from.look.clone().lerp(this.to.look, e),
        fov: THREE.MathUtils.lerp(this.from.fov, this.to.fov, e),
      };
      this.cur.pos.y += lift;
    } else this.cur = this.to;
    const aim = this.ride(shot, dt);

    this.sway.x = damp(this.sway.x, this.pointer.x, 2.2);
    this.sway.y = damp(this.sway.y, this.pointer.y, 2.2);
    const amp =
      this.still || shot.view === "screen" || shot.view === "passage"
        ? 0
        : shot.view === "seat"
          ? 0.5
          : 0.32;
    const breathe = this.still ? 0 : Math.sin(u.uTime.value * 0.4) * 0.012;
    this.camera.position.copy(this.cur.pos);
    const look = this.cur.look.clone();
    if (shot.view === "seat")
      look.add(new THREE.Vector3(this.sway.x * amp * 5, this.sway.y * amp * 3, 0));
    else
      this.camera.position.add(
        new THREE.Vector3(this.sway.x * amp, this.sway.y * amp * 0.35 + breathe, 0),
      );
    this.camera.fov = this.cur.fov;
    const f = this.frameOf(shot);
    this.at.x = damp(this.at.x, aim?.x ?? f.x ?? 0.5, aim ? 14 : 2.6);
    this.at.y = damp(this.at.y, aim?.y ?? f.y ?? 0.5, aim ? 14 : 2.6);
    const { x, y } = this.at;
    this.camera.setViewOffset(
      this.size.w,
      this.size.h,
      (0.5 - x) * this.size.w,
      (0.5 - y) * this.size.h,
      this.size.w,
      this.size.h,
    );
    this.camera.lookAt(look);
    this.turn.x = damp(this.turn.x, this.turnTo.x, 7);
    this.turn.y = damp(this.turn.y, this.turnTo.y, 7);
    this.camera.rotateOnWorldAxis(UP, this.turn.x);
    this.camera.rotateX(this.turn.y);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.measureScreen();
    return this.flight < 1 || this.mixing || sitting;
  }

  /** Follows the scroll through the screen and along the passage. */
  private ride(shot: Shot, dt: number): Aim | null {
    const on = shot.view === "passage" && !!shot.reel?.length;
    if (!on) this.beat = 0;
    const n = shot.reel?.length ?? 0;
    this.beat += (world.progress * beats(n) - this.beat) * (on ? 1 - Math.exp(-dt * 7) : 0);
    const { w, h, cy } = this.hall!.screen;
    const aspect = this.size.w / this.size.h;
    const half = Math.tan(THREE.MathUtils.degToRad(this.to.fov / 2));
    const fill = Math.min(h / 2 / half, w / 2 / (half * aspect)) * 0.93;
    const inside = on && this.beat >= REACH * 0.985;
    this.u.uBurn.value = on
      ? Math.min(1, Math.max(0, (this.beat - REACH) / (THROUGH - REACH) / 0.94))
      : 0;
    this.group.children.forEach(
      (o) => (o.visible = o === this.screen ? this.u.uBurn.value < 1 : !inside),
    );
    this.passage.group.visible = inside;
    if (!on) return null;
    const f = this.frameOf(shot);
    const seat = { ...this.cur, x: f.x ?? 0.5, y: f.y ?? 0.5 };
    const aim = this.passage.aim(this.beat, seat, fill, cy, aspect);
    this.passage.update(this.beat, dt);
    this.cur = { pos: aim.pos, look: aim.look, fov: aim.fov };
    return aim;
  }

  private walkPeople(dt: number, own: string | null | undefined) {
    const seats = this.hall!.seats;
    let moving = false;
    let walked = false;
    for (let i = 0; i < seats.length; i++) {
      if (this.here[i] !== this.goal[i]) {
        moving = true;
        if (this.wait[i] > 0) this.wait[i] -= dt;
        else {
          const step = dt / this.walks[i].seconds;
          this.here[i] =
            this.goal[i] > this.here[i]
              ? Math.min(1, this.here[i] + step)
              : Math.max(0, this.here[i] - step);
          this.placePerson(i, this.here[i]);
          walked = true;
        }
      }
      const show = seats[i].id === own ? 0 : Math.min(1, this.here[i] * 9);
      const d = show - this.shown[i];
      if (!d) continue;
      this.shown[i] =
        this.still || Math.abs(d) < 0.01 ? show : this.shown[i] + d * Math.min(1, dt * 9);
      moving = true;
    }
    if (walked) this.people!.instanceMatrix.needsUpdate = true;
    if (moving) this.people!.geometry.attributes.aSit.needsUpdate = true;
    return moving;
  }

  private measureScreen() {
    const { w, h, cy } = this.hall!.screen;
    const a = new THREE.Vector3(-w / 2, cy + h / 2, 0).project(this.camera);
    const b = new THREE.Vector3(w / 2, cy - h / 2, 0).project(this.camera);
    const px = (n: number) => ((n + 1) / 2) * this.size.w;
    const py = (n: number) => ((1 - n) / 2) * this.size.h;
    world.screenRect = { x: px(a.x), y: py(a.y), w: px(b.x) - px(a.x), h: py(b.y) - py(a.y) };
  }

  private draw() {
    this.gl.setRenderTarget(this.film);
    this.gl.render(this.filmScene, this.filmCam);
    this.gl.setRenderTarget(null);
    this.gl.clear();
    this.gl.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    this.passage.clear();
    this.sleep();
    this.film.dispose();
    this.gl.dispose();
  }
}
