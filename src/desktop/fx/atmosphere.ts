// A atmosfera do desktop: uma tela de WebGL atrás dos painéis.
// Fumaça em dois tons (Hextec de um lado, Cintila do outro), um portal hextec gravado em latão
// e brasas subindo. A linha onde as duas cores se encontram acompanha a balança do draft.
//
// WebGL2 puro, sem biblioteca: são dois programas e um alvo de desenho.
// A fumaça é pintada numa textura menor e ampliada (fumaça não tem detalhe fino);
// as brasas vão por cima em resolução cheia.

export type Quality = 'high' | 'low';

export interface Mood {
  /** Onde azul e magenta se encontram, de 0 (esquerda) a 1 (direita). */
  split: number;
  /** Brilho da linha de encontro: 0 fora do draft, 1 na mesa de draft. */
  clash: number;
  /** Quanto de ouro entra na fumaça. */
  warm: number;
}

export interface Atmosphere {
  mood: (m: Partial<Mood>) => void;
  /** Uma onda de luz que parte de um ponto da tela (0 a 1 em cada eixo). */
  pulse: (rgb: [number, number, number], x?: number, y?: number) => void;
  quality: (q: Quality) => void;
  destroy: () => void;
}

interface Opts {
  quality: Quality;
  /** Movimento reduzido: um quadro parado, redesenhado só quando algo muda. */
  still: boolean;
  /** Não mede a taxa de quadros (para comparar e para capturas). */
  force?: boolean;
  /** A máquina não sustenta nem a versão leve, ou o contexto se perdeu. */
  onFail: () => void;
}

const VERT = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const COMMON = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float sdHex(vec2 p, float r) { const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
  p = abs(p); p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy; p -= vec2(clamp(p.x, -k.z * r, k.z * r), r); return length(p) * sign(p.y); }`;

/** A fumaça, o portal e a onda de luz. As cores entram e saem em sRGB direto, iguais às do CSS. */
const SMOKE = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform float uTime, uAspect, uSplit, uClash, uWarm, uPulse, uPx;
uniform vec2 uMouse, uPulsePos; uniform vec3 uPulseCol;
${COMMON}
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + vec2(17.0, 9.0); a *= 0.5; } return s; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0) * 2.0;
  float t = uTime * 0.03;
  vec2 q = p * 1.15 + uMouse * 0.07;
  float n1 = fbm(q * 1.1 + vec2(t, -t * 0.7));
  float n2 = fbm(q * 1.9 + vec2(-t * 1.3, t) + n1 * 1.6);

  // azul à esquerda da linha, magenta à direita; a linha ondula com a fumaça
  float sx = (vUv.x - uSplit) * 2.4 + (n1 - 0.5) * 1.2;
  float side = smoothstep(-0.8, 0.8, sx);
  vec3 col = mix(vec3(0.05, 0.27, 0.46), vec3(0.48, 0.09, 0.31), side);
  col = mix(col, vec3(0.50, 0.35, 0.13), uWarm * 0.6 * smoothstep(0.25, 0.9, n2));
  float dens = smoothstep(0.34, 0.86, n2) * 0.64 + smoothstep(0.5, 0.95, n1) * 0.28;
  float edge = smoothstep(0.05, 1.2, length((vUv - 0.5) * vec2(1.5, 1.9)));
  col *= dens * (0.55 + 0.95 * edge);

  // onde os dois lados se tocam, a faísca da marca vira uma costura de luz
  float seam = exp(-abs(sx) * 3.4) * (0.3 + 0.7 * n2) * uClash;
  col += vec3(1.0, 0.84, 0.52) * seam * 0.2;

  // o portal: dois hexágonos girando em sentidos opostos e um anel de marcações, gastos pela fumaça
  vec2 g = p + uMouse * 0.04;
  float w = uPx * 1.6;
  float h1 = smoothstep(w, 0.0, abs(sdHex(rot(uTime * 0.016) * g, 0.80)));
  float h2 = smoothstep(w, 0.0, abs(sdHex(rot(0.5236 - uTime * 0.024) * (p + uMouse * 0.06), 0.64)));
  float r = length(g), ang = atan(g.y, g.x) + uTime * 0.008;
  float ticks = smoothstep(w, 0.0, abs(r - 0.955) - 0.014) * smoothstep(0.42, 0.36, abs(fract(ang * 11.459) - 0.5));
  float rim = smoothstep(w, 0.0, abs(r - 0.925));
  float gate = (h1 * 0.9 + h2 * 0.55 + ticks * 0.7 + rim * 0.35) * (0.35 + 0.65 * n1);
  col += vec3(0.79, 0.64, 0.36) * gate * (0.17 + 0.1 * uClash);

  // onda de luz: nasce num ponto e abre até sumir
  float pr = length((vUv - uPulsePos) * vec2(uAspect, 1.0));
  float ring = smoothstep(0.09, 0.0, abs(pr - (1.0 - uPulse) * 1.5)) * uPulse;
  col += uPulseCol * (ring * 0.55 + uPulse * uPulse * 0.1 * (0.3 + dens));

  col *= 1.0 - 0.42 * edge * edge;
  o = vec4(vec3(0.043, 0.039, 0.078) + col, 1.0);
}`;

/** Leva a fumaça à tela e põe o granulado de filme, que também desfaz o degrau das cores escuras. */
const BLIT = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex; uniform float uTime;
${COMMON}
void main() {
  vec3 c = texture(uTex, vUv).rgb;
  float g = hash(gl_FragCoord.xy + fract(uTime) * 97.0) - 0.5;
  o = vec4(c + g * 0.028, 1.0);
}`;

/** Brasas. A posição sai só da semente e do tempo: nada é guardado entre um quadro e outro. */
const EMBER_VERT = `#version 300 es
in vec4 aSeed;
uniform float uTime, uSplit, uScale; uniform vec2 uMouse;
out vec3 vCol; out float vAlpha, vBig;
void main() {
  float depth = 0.25 + aSeed.z * 0.75;
  float big = step(0.972, aSeed.w);
  float y = fract(aSeed.y + uTime * (0.010 + 0.026 * aSeed.w) * (0.4 + depth));
  float x = aSeed.x + sin(uTime * (0.15 + aSeed.w * 0.3) + aSeed.z * 40.0) * 0.012 * (1.0 + depth * 2.0);
  vec2 pos = vec2(x, y) * 2.0 - 1.0;
  pos += uMouse * vec2(-0.03, 0.03) * depth * 2.0;
  gl_Position = vec4(pos, 0.0, 1.0);
  gl_PointSize = mix(1.3 + 2.7 * depth * depth, 22.0 + 44.0 * aSeed.z, big) * uScale;
  vec3 sideCol = mix(vec3(0.30, 0.80, 0.96), vec3(0.96, 0.33, 0.62), smoothstep(-0.12, 0.12, x - uSplit));
  vCol = mix(sideCol, vec3(0.95, 0.87, 0.64), step(0.58, fract(aSeed.x * 37.0)));
  float tw = 0.55 + 0.45 * sin(uTime * (1.2 + aSeed.y * 2.0) + aSeed.x * 50.0);
  vAlpha = tw * smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.8, y) * mix(0.5 * depth + 0.12, 0.055, big);
  vBig = big;
}`;

/** As pequenas são pontos de luz; as grandes, fora de foco, saem hexagonais como numa lente. */
const EMBER_FRAG = `#version 300 es
precision highp float;
in vec3 vCol; in float vAlpha, vBig; out vec4 o;
${COMMON}
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float a;
  if (vBig > 0.5) { float d = sdHex(c, 0.78); a = smoothstep(0.07, -0.07, d) * (0.5 + 0.5 * smoothstep(-0.32, 0.0, d)); }
  else { a = smoothstep(1.0, 0.0, length(c)); a *= a; }
  o = vec4(vCol * a * vAlpha, 1.0);
}`;

const TIER = {
  high: { dpr: 1.5, smoke: 0.5, embers: 1500 },
  low: { dpr: 1, smoke: 0.34, embers: 600 },
} as const;
const MAX_EMBERS = TIER.high.embers;

function program(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, type0(vs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
  const u: Record<string, WebGLUniformLocation | null> = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(p, i)!.name;
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}
// o único atributo de cada programa fica sempre no índice 0
const type0 = (vs: string) => (vs.includes('aSeed') ? 'aSeed' : 'aPos');

export function createAtmosphere(canvas: HTMLCanvasElement, opts: Opts): Atmosphere | null {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  let smoke: ReturnType<typeof program>, blit: ReturnType<typeof program>, ember: ReturnType<typeof program>;
  try {
    smoke = program(gl, VERT, SMOKE);
    blit = program(gl, VERT, BLIT);
    ember = program(gl, EMBER_VERT, EMBER_FRAG);
  } catch {
    return null;
  }

  // um triângulo que cobre a tela
  const tri = gl.createVertexArray();
  gl.bindVertexArray(tri);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const seeds = new Float32Array(MAX_EMBERS * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  const dust = gl.createVertexArray();
  gl.bindVertexArray(dust);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.disable(gl.DEPTH_TEST);

  let quality = opts.quality;
  let w = 1, h = 1, sw = 1, sh = 1, cssH = 1;
  function resize() {
    const t = TIER[quality];
    const dpr = Math.min(devicePixelRatio || 1, t.dpr);
    cssH = canvas.clientHeight || innerHeight;
    w = Math.max(1, Math.round((canvas.clientWidth || innerWidth) * dpr));
    h = Math.max(1, Math.round(cssH * dpr));
    canvas.width = w;
    canvas.height = h;
    sw = Math.max(1, Math.round(w * t.smoke));
    sh = Math.max(1, Math.round(h * t.smoke));
    gl!.bindTexture(gl!.TEXTURE_2D, tex);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA8, sw, sh, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null);
  }

  const target: Mood = { split: 0.5, clash: 0, warm: 0.5 };
  const now: Mood = { ...target };
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const wave = { k: 0, x: 0.5, y: 0.5, rgb: [1, 0.87, 0.64] as [number, number, number] };
  // movimento reduzido: um instante fixo em que a fumaça já tem forma
  let time = opts.still ? 41 : Math.random() * 60;

  function draw() {
    gl!.bindVertexArray(tri);
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, fbo);
    gl!.viewport(0, 0, sw, sh);
    gl!.disable(gl!.BLEND);
    gl!.useProgram(smoke.p);
    gl!.uniform1f(smoke.u.uTime, time);
    gl!.uniform1f(smoke.u.uAspect, w / h);
    gl!.uniform1f(smoke.u.uSplit, now.split);
    gl!.uniform1f(smoke.u.uClash, now.clash);
    gl!.uniform1f(smoke.u.uWarm, now.warm);
    gl!.uniform1f(smoke.u.uPx, 2 / sh);
    gl!.uniform2f(smoke.u.uMouse, mouse.x, mouse.y);
    gl!.uniform1f(smoke.u.uPulse, wave.k);
    gl!.uniform2f(smoke.u.uPulsePos, wave.x, wave.y);
    gl!.uniform3f(smoke.u.uPulseCol, wave.rgb[0], wave.rgb[1], wave.rgb[2]);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);

    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
    gl!.viewport(0, 0, w, h);
    gl!.useProgram(blit.p);
    gl!.activeTexture(gl!.TEXTURE0);
    gl!.bindTexture(gl!.TEXTURE_2D, tex);
    gl!.uniform1i(blit.u.uTex, 0);
    gl!.uniform1f(blit.u.uTime, opts.still ? 0 : time);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);

    gl!.bindVertexArray(dust);
    gl!.enable(gl!.BLEND);
    gl!.blendFunc(gl!.ONE, gl!.ONE);
    gl!.useProgram(ember.p);
    gl!.uniform1f(ember.u.uTime, time);
    gl!.uniform1f(ember.u.uSplit, now.split);
    gl!.uniform1f(ember.u.uScale, h / 900);
    gl!.uniform2f(ember.u.uMouse, mouse.x, mouse.y);
    gl!.drawArrays(gl!.POINTS, 0, TIER[quality].embers);
  }

  let raf = 0, last = 0, skip = 0, dead = false;
  // medição: só conta quadro com a janela em foco, quando o navegador entrega a taxa cheia
  let frames = 0, spent = 0, strikes = 0;
  function measure(dt: number) {
    if (opts.force) return;
    frames++;
    spent += dt;
    if (frames < 120) return;
    const avg = spent / frames;
    frames = spent = 0;
    strikes = avg > 0.027 ? strikes + 1 : 0;
    if (strikes < 2) return;
    strikes = 0;
    if (quality === 'high') {
      quality = 'low';
      resize();
    } else {
      api.destroy();
      opts.onFail();
    }
  }
  function frame(t: number) {
    raf = requestAnimationFrame(frame);
    const focused = document.hasFocus();
    // sem foco (a pessoa está no jogo), a cena cai para um terço dos quadros e deixa a placa livre
    if (!focused && skip++ % 3) return;
    const dt = Math.min(0.1, last ? (t - last) / 1000 : 0.016);
    last = t;
    time += dt;
    const k = 1 - Math.exp(-dt * 2.6);
    now.split += (target.split - now.split) * k;
    now.clash += (target.clash - now.clash) * k;
    now.warm += (target.warm - now.warm) * k;
    mouse.x += (mouse.tx - mouse.x) * k;
    mouse.y += (mouse.ty - mouse.y) * k;
    wave.k = Math.max(0, wave.k - dt * 0.75);
    draw();
    if (focused) measure(dt);
    else frames = spent = 0;
  }
  const still = () => {
    Object.assign(now, target);
    draw();
  };

  const onMove = (e: PointerEvent) => {
    mouse.tx = (e.clientX / innerWidth) * 2 - 1;
    mouse.ty = 1 - (e.clientY / innerHeight) * 2;
  };
  const ro = new ResizeObserver(() => {
    resize();
    if (opts.still) still();
  });
  const onLost = (e: Event) => {
    e.preventDefault();
    api.destroy();
    opts.onFail();
  };

  const api: Atmosphere = {
    mood(m) {
      Object.assign(target, m);
      if (opts.still && !dead) still();
    },
    pulse(rgb, x = 0.5, y = 0.5) {
      if (opts.still) return;
      wave.k = 1;
      wave.x = x;
      wave.y = 1 - y;
      wave.rgb = rgb;
    },
    quality(q) {
      if (dead || q === quality) return;
      quality = q;
      resize();
      if (opts.still) still();
    },
    destroy() {
      if (dead) return;
      dead = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeEventListener('pointermove', onMove);
      canvas.removeEventListener('webglcontextlost', onLost);
    },
  };

  resize();
  ro.observe(canvas);
  canvas.addEventListener('webglcontextlost', onLost);
  if (opts.still) still();
  else {
    addEventListener('pointermove', onMove, { passive: true });
    raf = requestAnimationFrame(frame);
  }
  return api;
}
