import * as THREE from "three";
import { FIRST, linger, REACH, smooth, THROUGH } from "./route";

const W = 8.4;
const H = (W * 9) / 16;
const CY = 3.05;
const GAP = 10.5;
const TURN = 0.52;

const VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vP;
  varying vec3 vN;
  void main() {
    vUv = uv;
    vec4 p = modelMatrix * vec4(position, 1.0);
    vP = p.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * p;
  }
`;
const CROWD_VERT = /* glsl */ `
  varying vec3 vP;
  varying vec3 vN;
  void main() {
    vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vP = p.xyz;
    vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * p;
  }
`;
const HEAD = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uPow;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vP;
  varying vec3 vN;
  float haze(vec3 p) { return exp(-max(distance(cameraPosition, p) - 9.0, 0.0) * 0.042); }
  vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
  vec3 enc(vec3 c) {
    float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)) + (g - 0.5) / 255.0;
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
`;
const PICTURE = /* glsl */ `
  ${HEAD}
  void main() {
    vec2 q = abs(vUv - 0.5) * 2.0;
    float mask = smoothstep(1.0, 0.994, q.x) * smoothstep(1.0, 0.99, q.y);
    float open = smoothstep(0.0, 0.22, uPow);
    vec2 uv = vec2((vUv.x - 0.5) / mix(0.35, 1.0, open) + 0.5, vUv.y);
    float inside = step(0.0, uv.x) * step(uv.x, 1.0);
    vec3 c = lin(texture2D(uMap, uv).rgb) * inside;
    gl_FragColor = vec4(enc(c * mask * uPow * haze(vP)), 1.0);
  }
`;
/** The wet floor: the picture again, upside down, softer the deeper it goes. */
const MIRROR = /* glsl */ `
  ${HEAD}
  void main() {
    float deep = 1.0 - vUv.y;
    vec2 w = vP.xz * vec2(1.6, 5.0);
    float n = noise(w + vP.y * 2.2 + uTime * 0.12) - 0.5;
    vec2 uv = vec2(vUv.x + n * 0.05 * (0.4 + vUv.y), vUv.y + n * 0.03);
    vec3 c = lin(textureLod(uMap, clamp(uv, 0.01, 0.99), 2.0 + vUv.y * 4.0).rgb);
    float e = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x);
    gl_FragColor = vec4(enc(c * uPow * e * haze(vP) * (0.42 * pow(deep, 1.4) + 0.02)), 1.0);
  }
`;
const SPILL = /* glsl */ `
  ${HEAD}
  void main() {
    vec2 p = vUv - vec2(0.5, 1.0);
    float d = length(p * vec2(1.5, 1.0));
    vec3 c = lin(textureLod(uMap, vec2(clamp(vUv.x, 0.1, 0.9), 0.4), 7.0).rgb);
    float grain = 0.75 + 0.5 * noise(vP.xz * vec2(3.0, 9.0));
    gl_FragColor = vec4(c * uPow * haze(vP) * 0.34 * grain * pow(max(1.0 - d, 0.0), 2.2), 1.0);
  }
`;
const HALO = /* glsl */ `
  ${HEAD}
  void main() {
    vec2 p = (vUv - 0.5) * vec2(1.7, 2.1);
    vec2 d = max(abs(p) - 0.5, 0.0) * vec2(1.778, 1.0);
    vec3 c = lin(textureLod(uMap, clamp(p + 0.5, 0.05, 0.95), 6.5).rgb);
    vec2 edge = 1.0 - smoothstep(0.34, 0.5, abs(vUv - 0.5));
    gl_FragColor = vec4(c * uPow * haze(vP) * 0.26 * exp(-length(d) * 6.0) * edge.x * edge.y, 1.0);
  }
`;
const CROWD = /* glsl */ `
  ${HEAD}
  uniform vec3 uFrom;
  void main() {
    vec3 v = normalize(cameraPosition - vP);
    vec3 l = normalize(uFrom - vP);
    float rim = pow(1.0 - abs(dot(vN, v)), 2.4) * max(dot(vN, l) + 0.35, 0.0);
    vec3 c = lin(textureLod(uMap, vec2(0.5), 7.0).rgb);
    gl_FragColor = vec4(enc(c * uPow * haze(vP) * rim * 0.6 + vec3(0.0016, 0.0014, 0.0012)), 1.0);
  }
`;

export interface Aim {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
  x: number;
  y: number;
}
interface Stop {
  side: number;
  centre: THREE.Vector3;
  facing: THREE.Vector3;
  uniforms: { uMap: { value: THREE.Texture }; uPow: { value: number } };
}

/** Behind the screen: every film now showing, each on its own screen, in one dark wet-floored passage. */
export class Passage {
  readonly group = new THREE.Group();
  private stops: Stop[] = [];
  key = "";

  constructor(
    private person: THREE.BufferGeometry,
    private seat: THREE.BufferGeometry,
    private time: { value: number },
  ) {
    this.group.visible = false;
  }

  build(films: string[], load: (url: string, done: (t: THREE.Texture) => void) => void) {
    this.clear();
    this.key = films.join();
    const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    black.needsUpdate = true;
    const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    const it = new THREE.Object3D();
    this.stops = films.map((url, i) => {
      const side = i % 2 ? -1 : 1;
      const hall = new THREE.Group();
      hall.position.set(side * 4.7, 0, -12 - i * GAP);
      hall.rotation.y = -side * TURN;
      const uniforms = { uMap: { value: black as THREE.Texture }, uPow: { value: 0 } };
      const facing = new THREE.Vector3(-side * Math.sin(TURN), 0, Math.cos(TURN));
      const mat = (fragmentShader: string, extra: object = {}, vertexShader = VERT) =>
        new THREE.ShaderMaterial({
          vertexShader,
          fragmentShader,
          uniforms: {
            ...uniforms,
            uTime: this.time,
            uFrom: { value: hall.position.clone().setY(CY) },
          },
          ...extra,
        });
      const plane = (w: number, h: number, y: number, z: number, m: THREE.Material) => {
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
        mesh.position.set(0, y, z);
        hall.add(mesh);
        return mesh;
      };
      plane(W * 1.7, H * 2.1, CY, -0.05, mat(HALO, add));
      plane(W, H, CY, 0, mat(PICTURE));
      plane(W, H, -CY, 0, mat(MIRROR, { side: THREE.DoubleSide })).scale.y = -1;
      plane(W * 1.9, 10, 0.01, 5, mat(SPILL, add)).rotation.x = -Math.PI / 2;

      const rows = [2.7, 3.75];
      const across = 9;
      const crowd = mat(CROWD, {}, CROWD_VERT);
      const wood = mat(CROWD);
      rows.forEach((z, r) => {
        const step = new THREE.Mesh(
          new THREE.BoxGeometry(across * 0.72 + 0.5, 0.62 + r * 0.16, 1.02),
          wood,
        );
        step.position.set(0, 0.2 + r * 0.08, z + 0.02);
        hall.add(step);
      });
      const seats = new THREE.InstancedMesh(this.seat, crowd, rows.length * across);
      const people = new THREE.InstancedMesh(this.person, crowd, rows.length * across);
      let taken = 0;
      rows.forEach((z, r) => {
        for (let k = 0; k < across; k++) {
          const luck = Math.abs(Math.sin((i * 31 + r * 17 + k) * 12.9898) * 43758.5453) % 1;
          it.position.set((k - (across - 1) / 2) * 0.72, r * 0.16, z);
          it.rotation.set(0, 0, 0);
          it.scale.setScalar(1);
          it.updateMatrix();
          seats.setMatrixAt(r * across + k, it.matrix);
          if (luck > 0.62) continue;
          it.rotation.y = (luck - 0.3) * 0.8;
          it.scale.set(1, 0.92 + luck * 0.2, 1);
          it.updateMatrix();
          people.setMatrixAt(taken++, it.matrix);
        }
      });
      people.count = taken;
      seats.frustumCulled = people.frustumCulled = false;
      hall.add(seats, people);
      this.group.add(hall);
      load(url, (t) => {
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.anisotropy = 4;
        uniforms.uMap.value = t;
      });
      return { side, centre: hall.position.clone().setY(CY), facing, uniforms };
    });
  }

  private aimAt(i: number, aspect: number): Aim {
    const s = this.stops[Math.min(this.stops.length - 1, Math.max(0, i))];
    const tall = aspect < 0.8;
    const fov = tall ? 60 : 44;
    const wide = tall ? 1.02 : aspect < 1.4 ? 0.66 : 0.6;
    const reach = W / 2 / wide / (Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect);
    const pos = s.centre.clone().addScaledVector(s.facing, Math.min(reach, 12));
    pos.y = tall ? 1.9 : 1.75;
    return {
      pos,
      look: s.centre.clone().setY(tall ? 2.7 : 2.6),
      fov,
      x: tall ? 0.5 : 0.5 + s.side * 0.15,
      y: tall ? 0.38 : 0.5,
    };
  }

  /** The camera for a beat, starting from where the guest sat. `fill` is where the screen fills the view. */
  aim(beat: number, seat: Aim, fill: number, cy: number, aspect: number): Aim {
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const mix = (a: Aim, b: Aim, t: number): Aim => ({
      pos: a.pos.clone().lerp(b.pos, t),
      look: a.look.clone().lerp(b.look, t),
      fov: a.fov + (b.fov - a.fov) * t,
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    });
    const at: Aim = { pos: v(0, cy, fill), look: v(0, cy, -6), fov: seat.fov, x: 0.5, y: 0.5 };
    if (beat < REACH) {
      const t = beat / REACH;
      return mix(seat, at, t * t * (1.6 - 0.6 * t));
    }
    const first = this.aimAt(0, aspect);
    const past: Aim = { ...at, pos: v(0, 2.5, -1.2), look: v(0, 2.7, -14), fov: first.fov + 6 };
    if (beat < THROUGH) return mix(at, past, (beat - REACH) / (THROUGH - REACH));
    if (beat < FIRST) return mix(past, first, smooth(THROUGH, FIRST, beat));
    const q = Math.min(this.stops.length - 1, linger(beat - FIRST));
    const i = Math.floor(q);
    const drift = Math.max(0, beat - FIRST - (this.stops.length - 1));
    const a = mix(this.aimAt(i, aspect), this.aimAt(i + 1, aspect), q - i);
    a.pos.addScaledVector(this.stops[Math.round(q)].facing, -drift * 1.6);
    return a;
  }

  update(beat: number, dt: number) {
    this.stops.forEach((s, i) => {
      const near = 1 - Math.min(1, Math.abs(beat - FIRST - i) / 0.9);
      const to = 0.5 + 0.62 * near;
      s.uniforms.uPow.value += (to - s.uniforms.uPow.value) * (1 - Math.exp(-dt * 5));
    });
  }

  clear() {
    this.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      if (o.geometry !== this.person && o.geometry !== this.seat) o.geometry.dispose();
      (o.material as THREE.Material).dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
    this.stops.forEach((s) => s.uniforms.uMap.value.dispose());
    this.stops = [];
    this.group.clear();
  }
}
