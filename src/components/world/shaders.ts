/** Shared GLSL. The film lives in one mip-mapped target, so every surface can ask "what light reaches me?". */
const COMMON = /* glsl */ `
  uniform sampler2D uFilm;
  uniform vec4 uScreen;
  uniform float uHouse;
  uniform float uGain;
  uniform float uHalfWidth;
  uniform vec3 uWarm;

  vec3 filmAt(vec2 uv, float lod) {
    return textureLod(uFilm, clamp(uv, 0.002, 0.998), lod).rgb;
  }

  vec3 screenLight(vec3 p, vec3 n) {
    vec3 sum = vec3(0.0);
    vec2 cell = vec2(uScreen.x / 4.0, uScreen.y / 2.0);
    float area = cell.x * cell.y;
    for (int i = 0; i < 4; i++) {
      for (int j = 0; j < 2; j++) {
        vec2 uv = vec2((float(i) + 0.5) / 4.0, (float(j) + 0.5) / 2.0);
        vec3 s = vec3((uv.x - 0.5) * uScreen.x, uScreen.z + (uv.y - 0.5) * uScreen.y, 0.05);
        vec3 l = s - p;
        float d2 = dot(l, l);
        l *= inversesqrt(d2);
        float wrap = max((dot(n, l) + 0.18) / 1.18, 0.0);
        sum += filmAt(uv, 7.6) * wrap * max(l.z * -1.0, 0.06) * area / (3.14159 * d2 + area);
      }
    }
    return sum * uGain;
  }

  vec3 screenGloss(vec3 p, vec3 n, vec3 v, float lod) {
    vec3 r = reflect(-v, n);
    if (r.z > -0.02) return vec3(0.0);
    vec3 hit = p + r * (-p.z / r.z);
    vec2 uv = vec2(hit.x / uScreen.x + 0.5, (hit.y - uScreen.z) / uScreen.y + 0.5);
    vec2 soft = vec2(0.03) + lod * 0.03;
    vec2 e = smoothstep(-soft, soft, uv) * smoothstep(-soft, soft, 1.0 - uv);
    return filmAt(uv, lod) * e.x * e.y * uGain;
  }

  vec3 encode(vec3 c) {
    c = max(c, 0.0);
    c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
    float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)) + (g - 0.5) / 255.0;
  }
`;

export const FILM_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** The projector: two frames, a slow push-in, and an anamorphic lens that squeezes the next film open. */
export const FILM_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uA;
  uniform sampler2D uB;
  uniform float uMix;
  uniform float uPower;
  uniform float uTime;
  uniform float uStill;
  uniform vec2 uAgeAB;

  vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
  vec3 frame(sampler2D t, vec2 uv, float age) {
    float z = 1.0 - 0.07 * (1.0 - exp(-age * 0.09)) * (1.0 - uStill);
    vec2 drift = vec2(sin(uTime * 0.05), cos(uTime * 0.041)) * 0.008 * (1.0 - uStill);
    return lin(texture2D(t, (uv - 0.5) * z * 0.97 + 0.5 + drift).rgb);
  }
  void main() {
    float open = mix(0.5, 1.0, 1.0 - pow(1.0 - uMix, 3.0));
    vec2 sq = vec2((vUv.x - 0.5) / open + 0.5, vUv.y);
    float edge = smoothstep(0.0, 0.012, sq.x) * smoothstep(0.0, 0.012, 1.0 - sq.x);
    float on = uMix >= 1.0 ? 1.0 : edge * smoothstep(0.0, 0.35, uMix);
    vec3 a = frame(uA, vUv, uAgeAB.x) * (1.0 - smoothstep(0.0, 0.6, uMix));
    vec3 c = mix(a, frame(uB, sq, uAgeAB.y), on);
    float flicker = 1.0 + (1.0 - uStill) * 0.018 * sin(uTime * 41.0) * sin(uTime * 17.3);
    gl_FragColor = vec4(c * uPower * flicker, 1.0);
  }
`;

const WORLD_VERT = /* glsl */ `
  varying vec3 vP;
  varying vec3 vN;
  varying vec2 vUv;
  void main() {
    vec4 p = modelMatrix * vec4(position, 1.0);
    vP = p.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    vUv = uv;
    gl_Position = projectionMatrix * viewMatrix * p;
  }
`;

export const SCREEN = {
  vertexShader: WORLD_VERT,
  fragmentShader: /* glsl */ `
    ${COMMON}
    varying vec2 vUv;
    uniform float uBurn;
    uniform float uTime;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    float fbm(vec2 p) {
      float sum = 0.0;
      float a = 0.5;
      for (int i = 0; i < 5; i++) {
        sum += a * noise(p);
        p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.3;
        a *= 0.5;
      }
      return sum;
    }
    void main() {
      vec2 q = abs(vUv - 0.5) * 2.0;
      float mask = smoothstep(1.0, 0.992, q.x) * smoothstep(1.0, 0.986, q.y);
      vec3 c = filmAt(vUv, 0.0) * mask * 1.35 + 0.002;
      if (uBurn > 0.0) {
        vec2 p = vUv * vec2(1.778, 1.0);
        vec2 warp = vec2(fbm(p * 3.0 + 7.0), fbm(p * 3.0 + 31.0)) - 0.5;
        float n = fbm(p * 3.4 + warp * 1.6);
        float gone = length(p - vec2(0.889, 0.46)) * 0.9 + (n - 0.5) * 0.75 - uBurn * 1.6 + 0.2;
        if (gone < 0.0) discard;
        float ash = fbm(p * 34.0);
        c *= mix(vec3(1.0), vec3(0.95, 0.5, 0.2), smoothstep(0.3, 0.06, gone));
        c *= smoothstep(0.012, 0.13, gone + (ash - 0.5) * 0.05);
        float live = 0.35 + 1.3 * fbm(p * 22.0 + vec2(uTime * 0.7, -uTime * 0.4));
        c += (vec3(3.4, 0.8, 0.08) * exp(-gone * 210.0) + vec3(0.32, 0.045, 0.004) * exp(-gone * 34.0)) * live;
      }
      gl_FragColor = vec4(encode(c), 1.0);
    }
  `,
};

export const GLOW = {
  vertexShader: WORLD_VERT,
  fragmentShader: /* glsl */ `
    ${COMMON}
    varying vec2 vUv;
    uniform vec2 uGrow;
    void main() {
      vec2 p = (vUv - 0.5) * uGrow;
      vec2 d = max(abs(p) - 0.5, 0.0) * vec2(1.778, 1.0);
      float f = exp(-length(d) * 7.5) * step(0.0001, length(d));
      vec2 edge = 1.0 - smoothstep(0.36, 0.5, abs(vUv - 0.5));
      gl_FragColor = vec4(filmAt(p + 0.5, 6.5) * f * 0.16 * edge.x * edge.y, 1.0);
    }
  `,
};

/** Room shell: slatted acoustic walls, starlit ceiling, wall washers that belong to the house lights. */
export const ROOM = {
  vertexShader: WORLD_VERT,
  fragmentShader: /* glsl */ `
    ${COMMON}
    varying vec3 vP;
    varying vec3 vN;
    uniform float uHeight;
    float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
    void main() {
      vec3 n = normalize(vN);
      vec3 v = normalize(cameraPosition - vP);
      vec3 base = vec3(0.03, 0.028, 0.027);
      vec3 extra = vec3(0.0);
      float ao = smoothstep(0.0, 1.6, vP.y + 0.6);
      if (abs(n.x) > 0.5) {
        float s = vP.z * 3.2;
        float slat = abs(fract(s) - 0.5) * 2.0;
        float w = fwidth(s);
        float groove = mix(smoothstep(0.12, 0.3, slat), 0.75, smoothstep(0.25, 0.9, w));
        n = normalize(n + vec3(0.0, 0.0, (fract(s) - 0.5) * 0.9 * (1.0 - smoothstep(0.2, 0.7, w))));
        base = vec3(0.062, 0.05, 0.043) * groove;
        float bay = abs(fract(vP.z / 3.6) - 0.5) * 3.6;
        float up = vP.y - 2.5;
        extra += uWarm * uHouse * groove * exp(-bay * bay * 1.8) * (up > 0.0 ? exp(-up * 0.75) : exp(up * 1.4)) * 0.3;
      } else if (n.y < -0.5) {
        vec2 g = vP.xz * vec2(1.1, 1.1);
        vec2 id = floor(g);
        vec2 f = fract(g) - vec2(h21(id), h21(id + 7.0)) * 0.7 - 0.15;
        float star = smoothstep(0.045, 0.0, length(f)) * step(0.55, h21(id + 3.0));
        extra += uWarm * star * (0.05 + uHouse * 0.9);
        base = vec3(0.02);
      } else if (n.y > 0.5) {
        base = vec3(0.03, 0.026, 0.027);
      }
      vec3 c = base * (screenLight(vP, n) * 9.0 + uWarm * uHouse * 0.32) * ao;
      if (n.y > 0.5) c += screenGloss(vP, n, v, 4.6) * 0.07;
      gl_FragColor = vec4(encode(c + extra * 0.8), 1.0);
    }
  `,
};

/** Stepped platforms with an aisle light on each nosing. */
export const STEP = {
  vertexShader: /* glsl */ `
    varying vec3 vP;
    varying vec3 vN;
    varying float vTop;
    void main() {
      vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.0);
      vP = p.xyz;
      vN = normal;
      vTop = position.y;
      gl_Position = projectionMatrix * viewMatrix * p;
    }
  `,
  fragmentShader: /* glsl */ `
    ${COMMON}
    varying vec3 vP;
    varying vec3 vN;
    varying float vTop;
    void main() {
      vec3 n = normalize(vN);
      vec3 v = normalize(cameraPosition - vP);
      vec3 c = vec3(0.032, 0.026, 0.027) * (screenLight(vP, n) * 6.0 + uWarm * uHouse * 0.4);
      c += screenGloss(vP, n, v, 5.2) * 0.02 * step(0.5, n.y);
      float lamp = step(0.5, abs(n.z)) * smoothstep(0.475, 0.49, vTop);
      c += uWarm * lamp * smoothstep(uHalfWidth * 0.86, uHalfWidth * 0.9, abs(vP.x)) * step(abs(vP.x), uHalfWidth * 0.93) * 0.45;
      gl_FragColor = vec4(encode(c), 1.0);
    }
  `,
};

export const SEAT = {
  vertexShader: /* glsl */ `
    attribute vec4 aLook;
    varying vec3 vP;
    varying vec3 vN;
    varying vec3 vL;
    varying vec4 vLook;
    void main() {
      vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.0);
      vP = p.xyz;
      vN = normalize(mat3(instanceMatrix) * normal);
      vL = position;
      vLook = aLook;
      gl_Position = projectionMatrix * viewMatrix * p;
    }
  `,
  fragmentShader: /* glsl */ `
    ${COMMON}
    varying vec3 vP;
    varying vec3 vN;
    varying vec3 vL;
    varying vec4 vLook;
    uniform float uPick;
    uniform float uTime;
    void main() {
      vec3 n = normalize(vN);
      vec3 v = normalize(cameraPosition - vP);
      float occ = mix(0.16, 1.0, smoothstep(0.1, 0.95, vL.y));
      float seam = 1.0 - 0.35 * smoothstep(0.03, 0.0, abs(vL.y - 0.74)) * step(0.0, vL.z);
      vec3 leather = mix(vec3(0.085, 0.018, 0.02), vLook.rgb * 0.3, uPick);
      vec3 c = leather * seam * (screenLight(vP, n) * 9.0 * occ + mix(uWarm, vec3(1.0, 0.93, 0.86), uPick) * uHouse * (0.5 + 1.3 * max(n.y, 0.0) + uPick * 1.1));
      float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
      c += screenGloss(vP, n, v, 5.4) * (0.035 + 0.3 * fres) * occ;
      float state = vLook.a;
      float rim = smoothstep(0.72, 1.02, vL.y) * 0.8 + fres * 0.6;
      if (state > 1.5) {
        float pulse = 0.9 + 0.1 * sin(uTime * 3.0);
        c += vec3(1.0, 0.56, 0.17) * (0.2 + rim * 0.75) * pulse;
      } else if (state > 0.5) {
        c += vec3(1.0, 0.9, 0.74) * (0.1 + rim * 0.42);
      } else if (state > -0.5) {
        c += vLook.rgb * rim * 0.15 * uPick;
      } else {
        c = mix(c, vec3(dot(c, vec3(0.3))) * vec3(1.0, 0.8, 0.75), uPick * 0.9);
      }
      gl_FragColor = vec4(encode(c), 1.0);
    }
  `,
};

export const PERSON = {
  vertexShader: /* glsl */ `
    attribute vec3 aTint;
    attribute float aSit;
    uniform float uTime;
    uniform float uStill;
    varying vec3 vP;
    varying vec3 vN;
    varying vec3 vT;
    varying float vH;
    void main() {
      vec3 q = position;
      float seed = aTint.x * 91.0 + aTint.y * 37.0;
      float sway = (1.0 - uStill) * sin(uTime * (0.25 + aTint.z * 0.3) + seed) * 0.018 * smoothstep(0.5, 1.3, q.y);
      q.x += sway;
      q = mix(vec3(0.0, 0.5, 0.1), q, smoothstep(0.0, 0.3, aSit));
      q.y -= (1.0 - aSit) * 0.4;
      vec4 p = modelMatrix * instanceMatrix * vec4(q, 1.0);
      vP = p.xyz;
      vN = normalize(mat3(instanceMatrix) * normal);
      vT = aTint;
      vH = position.y;
      gl_Position = projectionMatrix * viewMatrix * p;
    }
  `,
  fragmentShader: /* glsl */ `
    ${COMMON}
    varying vec3 vP;
    varying vec3 vN;
    varying vec3 vT;
    varying float vH;
    uniform float uPick;
    void main() {
      vec3 n = normalize(vN);
      vec3 v = normalize(cameraPosition - vP);
      vec3 cloth = mix(vec3(0.05), vT * 0.16, 0.7);
      vec3 hair = vec3(0.02, 0.016, 0.014);
      vec3 base = mix(cloth, hair, smoothstep(0.98, 1.03, vH));
      vec3 c = base * (screenLight(vP, n) * 9.0 + uWarm * uHouse * 0.45);
      float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
      c += screenLight(vP, normalize(n + vec3(0.0, 0.3, -0.6))) * fres * 0.75;
      gl_FragColor = vec4(encode(c * mix(1.0, 0.6, uPick)), 1.0);
    }
  `,
};

/** The throw of the projector: soft slices of the film itself, widening from the booth to the screen. */
export const BEAM = {
  vertexShader: /* glsl */ `
    attribute float aT;
    uniform vec3 uBooth;
    uniform vec4 uScreen;
    varying vec2 vUv;
    varying vec3 vP;
    varying float vT;
    void main() {
      vec3 s = vec3(position.x * uScreen.x, uScreen.z + position.y * uScreen.y, 0.0);
      vec3 p = mix(uBooth + vec3(position.xy * 0.12, 0.0), s, aT);
      vUv = position.xy + 0.5;
      vP = p;
      vT = aT;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    ${COMMON}
    varying vec2 vUv;
    varying vec3 vP;
    varying float vT;
    uniform float uTime;
    uniform float uBeam;
    float h31(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float noise(vec3 x) {
      vec3 i = floor(x), f = fract(x);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
    }
    void main() {
      float smoke = noise(vP * 0.7 + vec3(uTime * 0.05, -uTime * 0.03, uTime * 0.09));
      float near = smoothstep(1.2, 5.0, distance(cameraPosition, vP));
      vec2 e = smoothstep(0.0, 0.16, vUv) * smoothstep(0.0, 0.16, 1.0 - vUv);
      vec3 c = filmAt(vUv, 4.4) * (0.35 + smoke) * near * e.x * e.y;
      gl_FragColor = vec4(c * uBeam * mix(0.075, 0.009, sqrt(vT)), 1.0);
    }
  `,
};

export const DUST = {
  vertexShader: /* glsl */ `
    attribute vec3 aSeed;
    uniform vec3 uBooth;
    uniform vec4 uScreen;
    uniform float uTime;
    uniform float uDpr;
    varying vec2 vUv;
    varying float vA;
    void main() {
      float t = fract(aSeed.z + uTime * 0.004);
      vec2 q = fract(aSeed.xy + vec2(sin(uTime * 0.07 + aSeed.z * 40.0), uTime * 0.012 + cos(uTime * 0.05 + aSeed.x * 30.0)) * 0.06);
      vec3 s = vec3((q.x - 0.5) * uScreen.x, uScreen.z + (q.y - 0.5) * uScreen.y, 0.0);
      vec3 p = mix(uBooth, s, 0.15 + t * 0.8);
      vUv = q;
      vec4 mv = viewMatrix * vec4(p, 1.0);
      float d = -mv.z;
      vA = smoothstep(0.4, 1.6, d) * (1.0 - smoothstep(9.0, 16.0, d)) * smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.9, t);
      gl_PointSize = clamp((5.0 + aSeed.x * 8.0) / d, 0.8, 5.0) * uDpr;
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */ `
    ${COMMON}
    varying vec2 vUv;
    varying float vA;
    uniform float uBeam;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      gl_FragColor = vec4((filmAt(vUv, 5.0) + 0.02) * smoothstep(0.5, 0.05, d) * vA * uBeam * 0.5, 1.0);
    }
  `,
};
