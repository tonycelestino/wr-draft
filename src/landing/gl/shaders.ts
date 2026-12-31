// Shaders do mundo da tela inicial. As cores entram e saem em sRGB direto, iguais às do CSS.

export const planeVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** Um plano da pintura. O desfoque é a profundidade de campo: poucos toques, em níveis menores da textura. */
export const cityFrag = /* glsl */ `
uniform sampler2D uMap; uniform float uBlur, uFade; uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec4 c;
  if (uBlur < 0.05) c = texture2D(uMap, vUv);
  else {
    float lod = log2(uBlur + 1.0);
    vec2 o = uTexel * uBlur * 1.3;
    c = texture2D(uMap, vUv, lod) * 0.28;
    c += texture2D(uMap, vUv + o, lod) * 0.18; c += texture2D(uMap, vUv - o, lod) * 0.18;
    c += texture2D(uMap, vUv + vec2(o.x, -o.y), lod) * 0.18; c += texture2D(uMap, vUv + vec2(-o.x, o.y), lod) * 0.18;
  }
  gl_FragColor = c * uFade;
}`;

const noise = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + vec2(17.0, 9.0); a *= 0.5; } return s; }`;

/** Fumaça em dois tons: azul de um lado, magenta do outro. Mais densa nas bordas, limpa onde fica o texto. */
export const nebulaFrag = /* glsl */ `
uniform float uTime, uOpacity, uAspect, uWarm, uPulse; uniform vec3 uPulseCol;
varying vec2 vUv;
${noise}
void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0) * 2.4;
  float t = uTime * 0.035;
  float n1 = fbm(p * 1.1 + vec2(t, -t * 0.7));
  float n2 = fbm(p * 1.9 + vec2(-t * 1.3, t) + n1 * 1.6);
  float side = smoothstep(-0.8, 0.8, (vUv.x - 0.5) * 2.2 + (n1 - 0.5) * 1.3);
  vec3 duo = mix(vec3(0.05, 0.24, 0.42), vec3(0.44, 0.09, 0.29), side);
  vec3 col = mix(duo, vec3(0.46, 0.31, 0.12), uWarm * 0.7);
  float dens = smoothstep(0.36, 0.86, n2) * 0.6 + smoothstep(0.5, 0.95, n1) * 0.25;
  float edge = smoothstep(0.1, 1.15, length((vUv - 0.5) * vec2(1.5, 1.9)));
  col *= dens * (0.42 + 1.0 * edge);
  col += uPulseCol * uPulse * (0.05 + 0.3 * dens);
  gl_FragColor = vec4(col * uOpacity, 1.0);
}`;

export const pointsVert = /* glsl */ `
attribute vec3 aTo, aCFrom, aCTo; attribute vec4 aSeed;
uniform float uMix, uTime, uRise, uSize, uSizeA, uSizeB, uNoiseA, uNoiseB, uRiseA, uRiseB, uKick, uAlpha; uniform vec3 uCenter;
varying vec3 vCol; varying float vAlpha;
vec3 ember(vec3 p) {
  p.y = mod(p.y + uRise * (0.5 + aSeed.x) + 1.3, 2.6) - 1.3;
  p.x += sin(uTime * (0.3 + aSeed.y) + aSeed.z * 6.28) * 0.04;
  return p;
}
void main() {
  vec3 a = position; if (uRiseA > 0.5) a = ember(a);
  vec3 b = aTo; if (uRiseB > 0.5) b = ember(b);
  // cada partícula parte num instante: a forma se desfaz e se refaz em onda
  float m = clamp(uMix * 1.7 - aSeed.w * 0.7, 0.0, 1.0); m = m * m * (3.0 - 2.0 * m);
  vec3 p = mix(a, b, m);
  float mid = sin(m * 3.14159);
  p += vec3(sin(aSeed.x * 40.0 + uTime), cos(aSeed.y * 40.0 + uTime * 1.3), sin(aSeed.z * 40.0)) * mid * 0.22;
  float amp = mix(uNoiseA, uNoiseB, m);
  p += vec3(sin(uTime * (0.6 + aSeed.x) + aSeed.y * 30.0), cos(uTime * (0.5 + aSeed.z) + aSeed.x * 30.0), sin(uTime * 0.4 + aSeed.w * 30.0)) * amp;
  vec3 away = p - uCenter;
  p += normalize(away + 0.0001) * uKick * 0.16 * (0.3 + aSeed.z) / (0.4 + length(away));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float k = 5.0 / max(0.5, -mv.z);
  gl_PointSize = uSize * mix(uSizeA, uSizeB, m) * (0.55 + aSeed.z) * k;
  vCol = mix(aCFrom, aCTo, m);
  float tw = 0.62 + 0.38 * sin(uTime * (1.4 + aSeed.y * 2.0) + aSeed.x * 50.0);
  // perto da câmera a partícula cresce e amolece, como um ponto fora de foco
  vAlpha = tw * uAlpha * clamp(1.5 / (k * k), 0.12, 1.0);
}`;

export const pointsFrag = /* glsl */ `
varying vec3 vCol; varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(vCol, a * a * vAlpha);
}`;

export const gemVert = /* glsl */ `
attribute vec3 aBary;
varying vec3 vN, vV, vB, vWN;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vWN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(-mv.xyz);
  vB = aBary;
  gl_Position = projectionMatrix * mv;
}`;

/** O cristal: azul de um lado, magenta do outro, como os dois Vs do logo. Vira ouro quando a resposta chega. */
export const gemFrag = /* glsl */ `
uniform vec3 uA, uB, uGoldCol; uniform float uGold, uAlpha, uPulse, uInner;
varying vec3 vN, vV, vB, vWN;
void main() {
  vec3 n = normalize(vN);
  float fres = pow(1.0 - abs(dot(n, vV)), 2.2);
  vec3 base = mix(uA, uB, smoothstep(-0.14, 0.14, vWN.x));
  base = mix(base, uGoldCol, uGold);
  vec3 L = normalize(vec3(0.35, 0.8, 0.5));
  float lit = 0.26 + 0.74 * pow(max(dot(n, L), 0.0), 1.4);
  float spec = pow(max(dot(reflect(-vV, n), L), 0.0), 28.0);
  float e = min(vB.x, min(vB.y, vB.z));
  float edge = 1.0 - smoothstep(0.0, 0.04, e);
  vec3 rf = reflect(-vV, n);
  float env = smoothstep(0.55, 1.0, sin(rf.y * 5.0 + rf.x * 3.0 + vWN.z * 2.0) * 0.5 + 0.5);
  vec3 col = base * (lit * 0.85 + env * 0.5) + vec3(1.0, 0.96, 0.86) * (spec * 0.9 + fres * 0.6 + edge * 0.65 + env * 0.18);
  col *= 1.0 + uPulse * 1.4;
  gl_FragColor = vec4(col * uInner, uAlpha);
}`;

/** Os aros de latão em volta do cristal. */
export const hoopFrag = /* glsl */ `
uniform float uAlpha, uPulse;
varying vec3 vN, vV, vB, vWN;
void main() {
  float d = pow(abs(dot(normalize(vN), normalize(vec3(0.3, 0.9, 0.5)))), 1.5);
  vec3 col = mix(vec3(0.42, 0.31, 0.14), vec3(0.97, 0.89, 0.68), d) * (1.0 + uPulse);
  gl_FragColor = vec4(col, uAlpha);
}`;

/** O brilho atrás do cristal: núcleo, cruz de lente e raios que giram devagar. */
export const haloFrag = /* glsl */ `
uniform vec3 uCol; uniform float uAlpha, uTime, uRays, uFlare;
varying vec2 vUv;
float h1(float n) { return fract(sin(n) * 43758.5453); }
float nP(float x, float per) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(mod(i, per)), h1(mod(i + 1.0, per)), f); }
void main() {
  vec2 p = vUv * 2.0 - 1.0; float r = length(p);
  float a = atan(p.y, p.x) / 6.28318 + 0.5;
  float core = exp(-r * r * 22.0) * 1.1 + exp(-r * 5.5) * 0.26;
  float cross = (exp(-abs(p.y) * 80.0) * exp(-abs(p.x) * 3.4) + exp(-abs(p.x) * 80.0) * exp(-abs(p.y) * 4.6)) * uFlare;
  float rays = pow(nP(a * 16.0 + uTime * 0.12, 16.0) * nP(a * 28.0 - uTime * 0.08, 28.0), 1.4) * exp(-r * 2.4) * uRays * 1.7;
  float m = (core + cross + rays) * smoothstep(1.0, 0.7, r);
  gl_FragColor = vec4(uCol * m, uAlpha);
}`;

/** Onda de choque: o anel que parte do cristal quando um pick entra. */
export const ringFrag = /* glsl */ `
uniform vec3 uCol; uniform float uR, uAlpha;
varying vec2 vUv;
void main() {
  float r = length(vUv * 2.0 - 1.0);
  float band = smoothstep(uR - 0.1, uR, r) * smoothstep(uR + 0.015, uR, r);
  gl_FragColor = vec4(uCol * band, uAlpha);
}`;

export const flatFrag = /* glsl */ `
uniform vec3 uCol; uniform float uAlpha;
varying vec2 vUv;
void main() {
  float r = length((vUv - 0.5) * vec2(1.6, 2.0));
  gl_FragColor = vec4(uCol * (0.05 + 0.95 * exp(-r * r * 5.0)), uAlpha);
}`;
