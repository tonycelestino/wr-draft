// Pintura em WebGL2: as artes dos campeões em camadas (fundo, pinceladas, letreiro, personagem)
// com paralaxe, foco e revelação a pincel; e, por cima de tudo, as pinceladas de transição e a poeira.

import { W, H, gl3, clamp } from './lib.js';

const VS = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const COMMON = `#version 300 es
precision highp float;
uniform vec2 uRes;
out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// Uma pincelada: A = centro.xy, ângulo, comprimento; B = largura, cabeça, cauda, semente.
// dry > 0 deixa o pincel seco (falhas no fim e nas bordas); dry < 0 é tinta cheia, sem afinar.
float stroke(vec2 p, vec4 A, vec4 B, float dry, out float shade) {
  shade = 1.0;
  vec2 d = p - A.xy; float ca = cos(A.z), sa = sin(A.z);
  float u = (d.x * ca + d.y * sa) / A.w + 0.5;
  float v = -d.x * sa + d.y * ca;
  if (u < -0.1 || u > 1.1 || abs(v) > B.x) return 0.0;
  float seed = B.w;
  float flat_ = step(dry, -0.5);
  float wob = (vnoise(vec2(u * 2.6, seed * 5.1)) - 0.5) * 0.28 * B.x * (1.0 - 0.6 * flat_);
  float taper = (0.62 + 0.38 * smoothstep(0.0, 0.1, u)) * (1.0 - 0.3 * smoothstep(0.65, 1.0, u));
  float prof = B.x * mix(taper, 1.0, flat_);
  float vv = (v + wob) / prof;
  float bris = vnoise(vec2(u * A.w * 0.006 + seed, vv * 18.0 + seed * 7.0));
  float fine = vnoise(vec2(u * A.w * 0.02, vv * 60.0 + seed * 3.0));
  float edge = 0.5 - abs(vv) + (bris - 0.5) * 0.14 + (fine - 0.5) * 0.05;
  float rag = (vnoise(vec2(vv * 7.0, seed * 3.1)) - 0.5) * 0.12 + (vnoise(vec2(vv * 34.0, seed)) - 0.5) * 0.05;
  float hd = B.y * 1.3 - 0.15, tl = B.z * 1.3 - 0.15;
  float m = smoothstep(0.0, 0.03, edge)
    * smoothstep(0.0, 0.008, hd - u + rag) * smoothstep(0.0, 0.008, u - tl + rag)
    * mix(smoothstep(0.0, 0.008, u + rag * 0.5) * smoothstep(0.0, 0.008, 1.0 - u + rag), 1.0, flat_);
  float g = max(dry, 0.0) * (smoothstep(0.3, 1.0, u) * 0.55 + (1.0 - smoothstep(0.0, 0.3, 0.5 - abs(vv))) * 0.45);
  m *= smoothstep(g - 0.06, g + 0.06, bris * 0.75 + fine * 0.25 + 0.06);
  shade = 0.8 + 0.34 * bris + 0.1 * fine;
  return m;
}`;

const FS_PLATE = `${COMMON}
uniform sampler2D uCol, uMat, uBg, uMid;
uniform vec2 uImg, uFocus, uAt, uPar, uRimDir;
uniform float uZoom, uFgZoom, uBlurBg, uBlurFg, uMidOn, uAlpha;
uniform vec4 uClip, uBand, uRev, uGrade, uRim;
uniform vec3 uInk, uTint;
uniform int uN;
uniform vec4 uA[6], uB[6], uC[6];
uniform float uD[6];
const float GA = 2.39996323;
// O recorte vem suave demais em alguns personagens: a curva deixa o corpo opaco e a borda macia.
float mt(vec2 q, float lod) { return smoothstep(0.16, 0.46, textureLod(uMat, q, lod).r); }
vec2 disc(int i) { float r = sqrt((float(i) + 0.5) / 14.0); float a = float(i) * GA; return r * vec2(cos(a), sin(a)); }

// Revelação em faixas de pincel: cada faixa tem o seu atraso e a sua ponta irregular.
vec2 bands(vec2 p, float prog, float ang, float seed) {
  vec2 d = p - uRes * 0.5; float ca = cos(ang), sa = sin(ang);
  float al = d.x * ca + d.y * sa, ac = -d.x * sa + d.y * ca;
  float L = abs(uRes.x * ca) + abs(uRes.y * sa);
  float bw = 210.0;
  float acw = ac + (vnoise(vec2(al * 0.004, seed)) - 0.5) * 70.0;
  float k = acw / bw + seed * 3.7;
  float idx = floor(k), fr = fract(k);
  float q = clamp(prog * 1.38 - hash(vec2(idx, seed * 1.7)) * 0.38, 0.0, 1.0);
  q = 1.0 - (1.0 - q) * (1.0 - q);
  float head = mix(-L * 0.5 - 300.0, L * 0.5 + 300.0, q);
  float rag = (vnoise(vec2(fr * 9.0 + idx * 13.0, seed)) - 0.5) * 170.0 + (vnoise(vec2(fr * 42.0, idx + seed)) - 0.5) * 60.0;
  float dist = head - al + rag;
  float m = smoothstep(0.0, 8.0, dist);
  float dryn = vnoise(vec2(al * 0.006 + idx * 3.0, fr * 22.0 + seed * 5.0));
  float gap = clamp(1.0 - dist / 300.0, 0.0, 1.0) * 0.6;
  m *= smoothstep(gap - 0.05, gap + 0.05, dryn + 0.05);
  return vec2(m, m * exp(-max(dist, 0.0) / 110.0));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float xs = p.x + (p.y - uRes.y * 0.5) * uClip.z;
  float wob = (vnoise(vec2(p.y * 0.012, uRev.z * 9.0)) - 0.5) * uClip.w;
  float a = smoothstep(0.0, 2.0, xs - uClip.x + wob) * smoothstep(0.0, 2.0, uClip.y - xs - wob) * uAlpha;
  // Faixa horizontal inclinada (o formato em pé empilha as artes em vez de pôr lado a lado).
  float ys = p.y + (p.x - uRes.x * 0.5) * uBand.z;
  float wobY = (vnoise(vec2(p.x * 0.012, uRev.z * 9.0 + 3.0)) - 0.5) * uBand.w;
  a *= smoothstep(0.0, 2.0, ys - uBand.x + wobY) * smoothstep(0.0, 2.0, uBand.y - ys - wobY);
  if (a <= 0.001) { o = vec4(0.0); return; }
  float front = 0.0;
  if (uRev.x < 1.0) { vec2 r = bands(p, uRev.x, uRev.y, uRev.z); a *= r.x; front = r.y; }
  if (uRev.w > 0.0) { vec2 r = bands(p, uRev.w, uRev.y, uRev.z + 4.0); a *= 1.0 - r.x; }
  if (a <= 0.001) { o = vec4(0.0); return; }

  float S = uZoom, SF = uZoom * uFgZoom;
  vec2 uvB = uFocus + (p - uAt + uPar * 0.5) / (S * uImg);
  vec2 uvF = uFocus + (p - uAt - uPar) / (SF * uImg);

  vec3 bg;
  if (uBlurBg > 0.6) {
    vec2 r = uBlurBg / (S * uImg); float lod = max(0.0, log2(uBlurBg / S * 0.35)); vec3 s = vec3(0.0);
    for (int i = 0; i < 14; i++) s += textureLod(uBg, uvB + disc(i) * r, lod).rgb;
    bg = s / 14.0;
  } else bg = texture(uBg, uvB).rgb;

  for (int i = 0; i < uN; i++) {
    float sh; float m = stroke(p, uA[i], uB[i], uD[i], sh) * uC[i].a;
    bg = mix(bg, uC[i].rgb * sh, m);
  }
  if (uMidOn > 0.0) { vec4 md = texture(uMid, p / uRes) * uMidOn; bg = md.rgb + bg * (1.0 - md.a); }

  vec3 fc; float fa;
  if (uBlurFg > 0.6) {
    vec2 r = uBlurFg / (SF * uImg); float lod = max(0.0, log2(uBlurFg / SF * 0.35)); vec4 s = vec4(0.0);
    for (int i = 0; i < 14; i++) {
      vec2 q = uvF + disc(i) * r; float m = mt(q, lod);
      s += vec4(textureLod(uCol, q, lod + 1.0).rgb * m, m);
    }
    fa = s.a / 14.0; fc = s.rgb / max(s.a, 1e-4);
  } else { fa = mt(uvF, 0.0); fc = texture(uCol, uvF).rgb; }
  vec2 inb = step(vec2(0.0), uvF) * step(uvF, vec2(1.0)); fa *= inb.x * inb.y;
  if (uRim.a > 0.0) {
    float m1 = mt(uvF, 1.5), m2 = mt(uvF - uRimDir / (SF * uImg), 2.0);
    float rim = clamp(m1 - m2, 0.0, 1.0);
    fc += uRim.rgb * rim * rim * uRim.a;
  }
  vec3 col = mix(bg, fc, fa);

  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(l), uGrade.z);
  col = mix(col, uTint * (0.25 + l * 1.5), uGrade.x);
  col *= uGrade.y;
  if (uGrade.w > 0.0) {
    col = mix(col, floor(col * 9.0 + 0.5) / 9.0, 0.28 * uGrade.w);
    col *= 1.0 + (vnoise(p * vec2(0.5, 0.09) + uRev.z) - 0.5) * 0.1 * uGrade.w;
  }
  col = mix(col, uInk, clamp(front * 0.95, 0.0, 1.0));
  o = vec4(col * a, a);
}`;

const FS_OVER = `${COMMON}
uniform int uN;
uniform vec4 uA[14], uB[14], uC[14];
uniform float uD[14];
uniform float uDust, uTime;
uniform vec3 uDustCol;
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec4 acc = vec4(0.0);
  if (uDust > 0.0) {
    for (int i = 0; i < 34; i++) {
      float fi = float(i);
      float z = hash(vec2(fi, 3.1));
      vec2 pos = vec2(hash(vec2(fi, 1.3)) * uRes.x + sin(uTime * (0.3 + z) + fi) * 46.0,
                      mod(hash(vec2(fi, 7.7)) * uRes.y - uTime * (14.0 + 70.0 * z), uRes.y + 120.0) - 60.0);
      float r = mix(1.6, 13.0, z * z * z);
      float m = smoothstep(r, r * 0.25, length(p - pos)) * mix(0.5, 0.07, z * z);
      acc += vec4(uDustCol * m, m) * uDust;
    }
  }
  for (int i = 0; i < uN; i++) {
    float sh; float m = stroke(p, uA[i], uB[i], uD[i], sh) * uC[i].a;
    acc = vec4(uC[i].rgb * sh * m, m) + acc * (1.0 - m);
  }
  o = acc;
}`;

function program(gl, fs) {
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, VS));
  gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(p, i).name.replace('[0]', '');
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

function setup(canvas) {
  canvas.width = W;
  canvas.height = H;
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL2 indisponível');
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.viewport(0, 0, W, H);
  return gl;
}

function strokeUniforms(gl, u, strokes, max) {
  const n = Math.min(strokes.length, max);
  const A = new Float32Array(max * 4), B = new Float32Array(max * 4), C = new Float32Array(max * 4), D = new Float32Array(max);
  for (let i = 0; i < n; i++) {
    const s = strokes[i];
    const c = gl3(s.color ?? 'hextec');
    A.set([s.x, s.y, s.angle ?? 0, s.len], i * 4);
    B.set([s.width, s.head ?? 1, s.tail ?? 0, s.seed ?? 1], i * 4);
    C.set([c[0], c[1], c[2], s.alpha ?? 1], i * 4);
    D[i] = s.dry ?? 0.5;
  }
  gl.uniform1i(u.uN, n);
  gl.uniform4fv(u.uA, A);
  gl.uniform4fv(u.uB, B);
  gl.uniform4fv(u.uC, C);
  gl.uniform1fv(u.uD, D);
}

const PLATE = {
  focus: [0.5, 0.3], at: [W / 2, H * 0.42], zoom: 1.7, par: [0, 0], fgZoom: 1.035,
  blurBg: 0, blurFg: 0, clip: [-1e5, 1e5, 0, 0], band: [-1e5, 1e5, 0, 0], bounds: null,
  reveal: 1, angle: 0, seed: 1, hide: 0, ink: 'hextec',
  tint: 'fuligem', tintAmt: 0, expo: 1, desat: 0, paint: 1,
  rim: 'hextec', rimAmt: 0, rimDir: [7, 2], alpha: 1, strokes: [], mid: 0,
};

/** A tela de trás: as artes dos campeões. */
export function createBack(canvas) {
  const gl = setup(canvas);
  const { p, u } = program(gl, FS_PLATE);
  const plates = {};
  const tex = (src, mips) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  };
  const mid = tex(new ImageData(2, 2), false);

  return {
    async load(id, base) {
      const get = async (url) => createImageBitmap(await (await fetch(url)).blob());
      const [col, mat, bg] = await Promise.all([get(`${base}/${id}.jpg`), get(`${base}/${id}.m.png`), get(`${base}/${id}.bg.jpg`)]);
      plates[id] = { col: tex(col, true), mat: tex(mat, true), bg: tex(bg, true), w: bg.width, h: bg.height };
    },
    clear() {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
    /** Desenha a arte de um campeão. `mid` é um canvas 2D (letreiro) que entra entre o fundo e o personagem. */
    plate(id, opts) {
      const o = { ...PLATE, ...opts };
      const pl = plates[id];
      if (!pl || o.alpha <= 0.001 || o.reveal <= 0 || o.hide >= 1) return;
      // Mantém o enquadramento dentro da imagem, para nunca mostrar a borda.
      const [bx0, bx1, by0, by1] = o.bounds ?? [0, W, 0, H];
      const pad = 26 + Math.hypot(o.par[0], o.par[1]);
      const sx = o.zoom * pl.w, sy = o.zoom * pl.h;
      const fx = clamp(o.focus[0], (o.at[0] - bx0 + pad) / sx, 1 - (bx1 - o.at[0] + pad) / sx);
      const fy = clamp(o.focus[1], (o.at[1] - by0 + pad) / sy, 1 - (by1 - o.at[1] + pad) / sy);
      gl.useProgram(p);
      gl.uniform2f(u.uRes, W, H);
      gl.uniform2f(u.uImg, pl.w, pl.h);
      gl.uniform2f(u.uFocus, fx, fy);
      gl.uniform2f(u.uAt, o.at[0], o.at[1]);
      gl.uniform2f(u.uPar, o.par[0], o.par[1]);
      gl.uniform2f(u.uRimDir, o.rimDir[0], o.rimDir[1]);
      gl.uniform1f(u.uZoom, o.zoom);
      gl.uniform1f(u.uFgZoom, o.fgZoom);
      gl.uniform1f(u.uBlurBg, o.blurBg);
      gl.uniform1f(u.uBlurFg, o.blurFg);
      gl.uniform1f(u.uAlpha, o.alpha);
      gl.uniform4f(u.uClip, ...o.clip);
      gl.uniform4f(u.uBand, ...o.band);
      gl.uniform4f(u.uRev, o.reveal, o.angle, o.seed, o.hide);
      gl.uniform4f(u.uGrade, o.tintAmt, o.expo, o.desat, o.paint);
      gl.uniform4f(u.uRim, ...gl3(o.rim), o.rimAmt);
      gl.uniform3f(u.uInk, ...gl3(o.ink));
      gl.uniform3f(u.uTint, ...gl3(o.tint));
      strokeUniforms(gl, u, o.strokes, 6);
      const bind = (unit, t, loc) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.uniform1i(loc, unit);
      };
      bind(0, pl.col, u.uCol);
      bind(1, pl.mat, u.uMat);
      bind(2, pl.bg, u.uBg);
      bind(3, mid, u.uMid);
      if (o.mid) {
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, o.mid);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      }
      gl.uniform1f(u.uMidOn, o.mid ? (o.midAlpha ?? 1) : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}

/** A tela da frente: pinceladas de transição e poeira de luz. */
export function createFront(canvas) {
  const gl = setup(canvas);
  const { p, u } = program(gl, FS_OVER);
  return {
    draw(strokes, { dust = 0, dustColor = 'ouro', time = 0 } = {}) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!strokes.length && dust <= 0) return;
      gl.useProgram(p);
      gl.uniform2f(u.uRes, W, H);
      gl.uniform1f(u.uDust, dust);
      gl.uniform1f(u.uTime, time);
      gl.uniform3f(u.uDustCol, ...gl3(dustColor));
      strokeUniforms(gl, u, strokes, 14);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
