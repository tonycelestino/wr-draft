// O mundo em WebGL da tela inicial: uma tela fixa atrás do conteúdo, guiada pela rolagem.
// Três coisas vivem nele: a pintura da cidade em planos com profundidade de verdade,
// a caixa hextec (que guarda a resposta e se abre quando ela chega) e um campo de partículas
// que muda de forma a cada ato.
import {
  ACESFilmicToneMapping, AdditiveBlending, BufferAttribute, BufferGeometry, LinearFilter,
  LinearMipmapLinearFilter, Mesh, PerspectiveCamera, PlaneGeometry, Points, Scene, ShaderMaterial,
  Texture, TextureLoader, Vector3, WebGLRenderer,
} from 'three';
import { loadRelic, type Relic } from './relic';
import * as S from './shaders';
import { allyBase, buildShapes, FX, SHAPE, type Slots } from './shapes';

export type WorldOpts = {
  canvas: HTMLCanvasElement;
  root: HTMLElement;
  /** céu, cidades, primeiro plano: versão deitada e versão em pé */
  art: { wide: string[]; tall: string[] };
  /** a caixa: arquivo completo e arquivo leve (celular) */
  relic: { hi: string; lo: string };
  onReady: () => void;
  onLost: () => void;
};
export type World = { destroy: () => void; step: (n: number) => void };

type Key = { y: number; v: number[] };
type Sec = { top: number; h: number };

const TAN = Math.tan((15 * Math.PI) / 180); // câmera da cidade: 30° de campo
const DEPTH = [120, 30, 12]; // céu, cidades, primeiro plano
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

function sample(keys: Key[], y: number, out: number[]) {
  let a = keys[0], b = keys[0], t = 0;
  if (y >= keys[keys.length - 1].y) a = b = keys[keys.length - 1];
  else if (y > keys[0].y) {
    for (let i = 0; i < keys.length - 1; i++) {
      if (y < keys[i + 1].y) { a = keys[i]; b = keys[i + 1]; t = smooth((y - a.y) / Math.max(1e-3, b.y - a.y)); break; }
    }
  }
  for (let i = 0; i < a.v.length; i++) out[i] = a.v[i] + (b.v[i] - a.v[i]) * t;
  return out;
}

function mat(vertexShader: string, fragmentShader: string, uniforms: Record<string, { value: unknown }>, additive = true) {
  const m = new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthTest: false, depthWrite: false });
  if (additive) m.blending = AdditiveBlending;
  return m;
}

export function createWorld({ canvas, root, art, relic: relicUrl, onReady, onLost }: WorldOpts): World {
  const force = /[?&]gl=force/.test(location.search);
  const coarse = matchMedia('(pointer: coarse)').matches;
  const renderer = new WebGLRenderer({ canvas, antialias: !coarse, alpha: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x0b0a14, 1);
  renderer.autoClear = false;
  renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25; // só a caixa usa; os outros materiais escrevem a cor direto
  let dpr = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2);

  const city = new Scene(), hud = new Scene();
  const cityCam = new PerspectiveCamera(30, 1, 0.1, 400);
  const hudCam = new PerspectiveCamera((2 * Math.atan(1 / 5) * 180) / Math.PI, 1, 0.1, 60);
  hudCam.position.set(0, 0, 5);

  // ---------- a cidade ----------
  const unit = new PlaneGeometry(1, 1);
  const planes = DEPTH.map((_, i) => {
    const m = new Mesh(unit, new ShaderMaterial({
      vertexShader: S.planeVert, fragmentShader: S.cityFrag, transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false,
      uniforms: { uMap: { value: null }, uBlur: { value: 0 }, uFade: { value: 0 }, uTexel: { value: [1 / 1920, 1 / 1080] } },
    }));
    m.renderOrder = i;
    city.add(m);
    return m;
  });
  const loader = new TextureLoader();
  const sets: Record<string, Texture[]> = {};
  let orient = '';
  const loadSet = (which: 'wide' | 'tall') => Promise.all(art[which].map((src) => loader.loadAsync(src).then((t) => {
    t.premultiplyAlpha = true; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
    return t;
  }))).then((ts) => { sets[which] = ts; return ts; });

  // ---------- o que mora na frente da cidade ----------
  const full = new PlaneGeometry(2, 2);
  const nebula = new Mesh(full, mat(S.planeVert, S.nebulaFrag, { uTime: { value: 0 }, uOpacity: { value: 0 }, uAspect: { value: 1 }, uWarm: { value: 0 }, uPulse: { value: 0 }, uPulseCol: { value: [0.96, 0.33, 0.62] } }));
  nebula.position.z = -8; nebula.renderOrder = 0;
  const N = coarse ? 4200 : 9000;
  const pGeo = new BufferGeometry();
  const seeds = new Float32Array(N * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  const attr = (n: number) => new BufferAttribute(new Float32Array(N * n), n);
  pGeo.setAttribute('position', attr(3)); pGeo.setAttribute('aTo', attr(3));
  pGeo.setAttribute('aCFrom', attr(3)); pGeo.setAttribute('aCTo', attr(3));
  pGeo.setAttribute('aSeed', new BufferAttribute(seeds, 4));
  const pMat = mat(S.pointsVert, S.pointsFrag, {
    uMix: { value: 0 }, uTime: { value: 0 }, uRise: { value: 0 }, uSize: { value: 2.4 }, uSizeA: { value: 1 }, uSizeB: { value: 1 }, uNoiseA: { value: 0 }, uNoiseB: { value: 0 },
    uRiseA: { value: 0 }, uRiseB: { value: 0 }, uKick: { value: 0 }, uCenter: { value: [0, 0, 0] }, uAlpha: { value: 1 },
  });
  const points = new Points(pGeo, pMat);
  points.frustumCulled = false; points.renderOrder = 2;

  const halo = new Mesh(unit, mat(S.planeVert, S.haloFrag, { uCol: { value: [1, 0.93, 0.76] }, uAlpha: { value: 0 }, uTime: { value: 0 }, uRays: { value: 1 }, uFlare: { value: 1 } }));
  halo.renderOrder = 3;
  const rings = [0, 1, 2].map(() => {
    const m = new Mesh(unit, mat(S.planeVert, S.ringFrag, { uCol: { value: [1, 1, 1] }, uR: { value: 0 }, uAlpha: { value: 0 } }));
    m.renderOrder = 3; m.visible = false; hud.add(m);
    return { m, t: 1 };
  });
  // a luz que escapa da caixa aberta: fica no centro dela e é tampada pelas peças da frente
  const glow = new Mesh(unit, mat(S.planeVert, S.haloFrag, { uCol: { value: [1, 0.8, 0.42] }, uAlpha: { value: 0 }, uTime: { value: 0 }, uRays: { value: 0.5 }, uFlare: { value: 0 } }));
  (glow.material as ShaderMaterial).depthTest = true;
  glow.renderOrder = 5; glow.visible = false;
  const spot = new Vector3();
  let relic: Relic | null = null;
  const flash = new Mesh(full, mat(S.planeVert, S.flatFrag, { uCol: { value: [1, 0.93, 0.78] }, uAlpha: { value: 0 } }));
  flash.position.z = 2; flash.renderOrder = 9;
  hud.add(nebula, points, halo, glow, flash);

  // ---------- medidas, faixas de animação e formas ----------
  let vw = 1, vh = 1, ch = 1, aspect = 1, tall = false;
  let shapes: ReturnType<typeof buildShapes> | null = null;
  let star = [0, 0], cityBox = { hs: 1, img: 16 / 9, top: 1 };
  let tRelic: Key[] = [], tCity: Key[] = [], tEnv: Key[] = [], tShape: { y: number; s: number }[] = [];
  let pair = '';
  const sec: Record<string, Sec> = {};
  const q = (s: string) => root.querySelector<HTMLElement>(s);

  function layout() {
    vw = canvas.clientWidth || innerWidth; ch = canvas.clientHeight || innerHeight; vh = innerHeight;
    aspect = vw / ch; tall = aspect <= 1;
    renderer.setPixelRatio(dpr); renderer.setSize(vw, ch, false);
    cityCam.aspect = hudCam.aspect = aspect; cityCam.updateProjectionMatrix(); hudCam.updateProjectionMatrix();
    for (const name of ['hero', 'how', 'draft', 'sheet', 'facts', 'close']) {
      const el = q(`[data-gl="${name}"]`);
      const r = el?.getBoundingClientRect();
      sec[name] = r ? { top: r.top + scrollY, h: r.height } : { top: 1e7, h: vh };
    }
    // a caixa da pintura, igual à versão em CSS: cobre a tela e sobe um pouco
    const img = tall ? 9 / 16 : 16 / 9, hs = Math.max(1, aspect / img), shift = tall ? 0.03 : 0.13;
    cityBox = { hs, img, top: 1 + shift * 2 * hs };
    const [fx, fy] = tall ? [0.5, 0.473] : [0.498, 0.508];
    star = [(fx - 0.5) * 2 * hs * img, cityBox.top - fy * 2 * hs];
    DEPTH.forEach((d, i) => {
      const k = d * TAN, over = i === 2 ? 1.08 : 1.04;
      const cx = 0, cy = cityBox.top - hs; // centro da caixa em unidades de tela
      planes[i].scale.set(2 * hs * img * k * over, 2 * hs * k * over, 1);
      planes[i].position.set((star[0] + (cx - star[0]) * over) * k, (star[1] + (cy - star[1]) * over) * k, -d);
    });
    const want = tall ? 'tall' : 'wide';
    if (want !== orient && sets[want]) useSet(want);
    else if (want !== orient) loadSet(want).then(() => { if ((aspect <= 1 ? 'tall' : 'wide') === want) useSet(want); }, () => {});

    // onde cada coisa pousa na tela (unidades: meia altura da tela = 1)
    const toHud = (x: number, y: number) => [((x / vw) * 2 - 1) * aspect, 1 - (y / ch) * 2];
    const inStage = (sel: string) => {
      const el = q(sel), st = el?.closest<HTMLElement>('[data-sc-stage]');
      if (!el || !st) return null;
      const a = el.getBoundingClientRect(), b = st.getBoundingClientRect();
      return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height };
    };
    const how = tall ? { x: 0, y: 0.4, s: Math.min(0.46, aspect * 0.9) } : { x: aspect * 0.4, y: 0, s: Math.min(0.78, aspect * 0.44) };
    const pr = inStage('[data-gl-slot="panel"]');
    const panel = pr ? toHud(pr.x + pr.w * (tall ? 0.86 : 0.06), pr.y - ch * (tall ? 0.034 : 0.05)) : [aspect * 0.3, 0.6];
    const mr = inStage('[data-gl-slot="mark"]');
    const mc = mr ? toHud(mr.x + mr.w / 2, mr.y + mr.h / 2) : [0, 0.3];
    const mark = { x: mc[0], y: mc[1], s: mr ? mr.w / ch : 0.3 };
    const dock = tall ? [aspect * 0.72, 0.74] : [aspect * 0.86, 0.72];
    const slots: Slots = { how, mark };
    shapes = buildShapes(N, aspect, slots);
    pair = '';

    const pin = (n: string) => (p: number) => sec[n].top + p * Math.max(1, sec[n].h - vh);
    const H = pin('hero'), W = pin('how'), D = pin('draft'), P = pin('sheet'), C = pin('close');
    const F = (p: number) => sec.facts.top - vh + p * (sec.facts.h + vh);
    const spark = [mark.x, mark.y + mark.s * 0.117];
    const beacon = [how.x, how.y + how.s * 0.62];
    // caixa: x, y, escala, brilho, ouro, raios, abertura, giro, corpo, quanto gira sozinha
    const FACE = -Math.PI / 2, Q = -Math.PI / 4, TURN = Q - Math.PI * 2, GY = 0.3, hw = how.s, base = allyBase(how);
    const atPanel = [panel[0], panel[1], tall ? 0.06 : 0.095, 1, 0, 0.3, 0, Q, 1, 1];
    const atDock = [dock[0], dock[1], 0.06, 1, 0.7, 0.3, 1, Q, 1, 1];
    tRelic = [
      { y: H(0), v: [star[0], star[1], 0.082, 1, 0, 1, 0, Q, 1, 1] },
      { y: H(0.5), v: [star[0], star[1], 0.125, 1, 0, 1, 0, Q, 1, 1] },
      // a gema vira para a câmera e a câmera entra nela
      { y: H(0.82), v: [star[0] * 0.4, star[1] * 0.4 - 0.1, 0.4, 1, 0, 0.8, 0, FACE, 1, 0] },
      { y: H(0.95), v: [0, -GY * 1.7, 1.7, 1, 0, 0.3, 0, FACE, 1, 0] },
      { y: H(1), v: [0, -GY * 2.7, 2.7, 0, 0, 0, 0, FACE, 0, 0] },
      { y: W(0) - vh * 0.45, v: [beacon[0], beacon[1], hw * 0.07, 0, 0, 0.2, 0, Q, 0, 1] },
      // rota: a caixa é o farol acima do mapa
      { y: W(0.04), v: [beacon[0], beacon[1], hw * 0.11, 1, 0, 0.35, 0, Q, 1, 1] },
      { y: W(0.19), v: [beacon[0], beacon[1], hw * 0.11, 1, 0, 0.35, 0, Q, 1, 1] },
      // picks: no centro, entre os dez lugares
      { y: W(0.27), v: [how.x, how.y, hw * 0.22, 1, 0, 0.25, 0, Q, 1, 0] },
      { y: W(0.39), v: [how.x, how.y, hw * 0.22, 1, 0, 0.25, 0, Q - 0.6, 1, 0] },
      // escolha: uma volta inteira enquanto a armadura se afasta
      { y: W(0.47), v: [how.x, how.y, hw * 0.3, 1, 1, 0.9, 1, TURN, 1, 0] },
      { y: W(0.59), v: [how.x, how.y, hw * 0.3, 1, 1, 0.9, 1, TURN - 0.3, 1, 0] },
      // estratégia: vira a peça na base aliada da prancheta
      { y: W(0.67), v: [base[0], base[1], hw * 0.12, 1, 1, 0.45, 1, TURN - 0.3, 1, 0] },
      { y: W(0.79), v: [base[0], base[1], hw * 0.12, 1, 1, 0.45, 1, TURN - 0.5, 1, 0] },
      // victory: de volta ao centro, menor, entre as asas, girando devagar
      { y: W(0.87), v: [how.x, how.y + hw * 0.1, hw * 0.17, 1, 1, 1, 1, TURN - 0.5, 1, 1] },
      { y: W(1), v: [how.x, how.y + hw * 0.1, hw * 0.17, 1, 1, 1, 1, TURN - 0.5, 1, 1] },
      { y: D(0.06), v: atPanel }, { y: D(1), v: atPanel },
      { y: P(0.12), v: atDock }, { y: P(1), v: atDock },
      { y: F(0.4), v: [dock[0], 1.5, 0.05, 0, 0.7, 0, 1, Q, 0, 1] },
      { y: C(0.08), v: [spark[0], spark[1], 0.015, 0, 1, 0.2, 0, Q, 0, 0] },
      { y: C(0.52), v: [spark[0], spark[1], mark.s * 0.16, 1, 1, 1, 0, Q, 0, 0] },
      { y: C(1), v: [spark[0], spark[1], mark.s * 0.16, 1, 1, 1, 0, Q, 0, 0] },
    ];
    // cidade: avanço da câmera, opacidade, desfoque das cidades, desfoque do primeiro plano, opacidade do primeiro plano
    tCity = [
      { y: H(0), v: [0, 1, 2.4, 0, 1] },
      { y: H(0.4), v: [0.45, 1, 0, 3.5, 1] },
      { y: H(0.84), v: [0.92, 0.95, 0, 9, 0] },
      { y: H(1), v: [1.2, 0, 4, 9, 0] },
      { y: C(0), v: [0.5, 0, 7, 9, 0] },
      { y: C(0.7), v: [0.18, 0.34, 5, 9, 0] },
      { y: C(1), v: [0.12, 0.34, 5, 9, 0] },
    ];
    // ambiente: névoa, clarão, tom quente
    tEnv = [
      { y: H(0.7), v: [0, 0, 0] },
      { y: H(0.9), v: [0.3, 0.05, 0] },
      { y: H(1), v: [0.8, 0.42, 0] },
      { y: H(1) + vh * 0.22, v: [1, 0.05, 0] },
      { y: W(0.04), v: [1, 0, 0] },
      { y: W(0.41), v: [1, 0, 0] },
      { y: W(0.47), v: [1, 0.1, 0.8] },
      { y: W(0.6), v: [1, 0, 0.7] },
      { y: W(0.68), v: [1, 0, 0.3] },
      { y: W(0.8), v: [1, 0, 0.3] },
      { y: W(0.86), v: [1, 0.26, 1] },
      { y: W(0.93), v: [1, 0.03, 1] },
      { y: W(1), v: [1, 0, 1] },
      { y: D(0.06), v: [1, 0, 0] },
      { y: D(1), v: [1, 0, 0] },
      { y: P(0.14), v: [0.9, 0, 1] },
      { y: P(1), v: [0.9, 0, 1] },
      { y: F(0.5), v: [0.85, 0, 0.2] },
      { y: C(0.6), v: [0.5, 0, 0] },
    ];
    tShape = [
      { y: H(0), s: SHAPE.EMBERS }, { y: H(0.9), s: SHAPE.EMBERS },
      { y: W(0.05), s: SHAPE.MAP }, { y: W(0.19), s: SHAPE.MAP },
      { y: W(0.27), s: SHAPE.SLOTS }, { y: W(0.39), s: SHAPE.SLOTS },
      { y: W(0.47), s: SHAPE.CORE }, { y: W(0.59), s: SHAPE.CORE },
      { y: W(0.67), s: SHAPE.PLAN }, { y: W(0.79), s: SHAPE.PLAN },
      { y: W(0.87), s: SHAPE.CREST }, { y: W(1), s: SHAPE.CREST },
      { y: D(0.08), s: SHAPE.FIELD }, { y: D(1), s: SHAPE.FIELD },
      { y: P(0.14), s: SHAPE.RIBBON }, { y: P(1), s: SHAPE.RIBBON },
      { y: F(0.55), s: SHAPE.FIELD }, { y: C(0.05), s: SHAPE.FIELD },
      { y: C(0.52), s: SHAPE.LOGO }, { y: C(1), s: SHAPE.LOGO },
    ];
    for (const t of [tRelic, tCity, tEnv, tShape]) t.sort((a, b) => a.y - b.y);
    nebula.scale.set(aspect * 3.2, 3.2, 1); flash.scale.set(aspect * 1.4, 1.4, 1);
    (nebula.material as ShaderMaterial).uniforms.uAspect.value = aspect;
  }

  function useSet(which: string) {
    orient = which;
    sets[which].forEach((t, i) => {
      const u = (planes[i].material as ShaderMaterial).uniforms;
      u.uMap.value = t;
      const im = t.image as { width: number; height: number };
      u.uTexel.value = [1 / im.width, 1 / im.height];
    });
  }

  function setPair(a: number, b: number) {
    if (!shapes) return;
    (pGeo.attributes.position.array as Float32Array).set(shapes.pos[a]);
    (pGeo.attributes.aTo.array as Float32Array).set(shapes.pos[b]);
    (pGeo.attributes.aCFrom.array as Float32Array).set(shapes.col[a]);
    (pGeo.attributes.aCTo.array as Float32Array).set(shapes.col[b]);
    for (const k of ['position', 'aTo', 'aCFrom', 'aCTo']) pGeo.attributes[k].needsUpdate = true;
    const u = pMat.uniforms;
    u.uNoiseA.value = FX[a][0]; u.uNoiseB.value = FX[b][0];
    u.uSizeA.value = FX[a][1]; u.uSizeB.value = FX[b][1];
    u.uRiseA.value = FX[a][2]; u.uRiseB.value = FX[b][2];
  }

  // ---------- o quadro ----------
  let raf = 0, last = 0, time = 0, rise = 0, sy = scrollY, alive = true, ready = false;
  let stepNow = 0;
  let mx = 0, my = 0, tmx = 0, tmy = 0, pulse = 0, gold = 0, goldTo = 0, kick = 0, probe = 0, w0 = 0, wn = 0, spin = 0, boxIn = 0;
  const pulseCol = [0.96, 0.33, 0.62];
  const vC = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], vK = [0, 0, 0, 0, 0], vE = [0, 0, 0];

  function frame(now: number) {
    raf = alive ? requestAnimationFrame(frame) : 0;
    const dt = Math.min(0.05, (now - last) / 1000) || 0.016;
    last = now; time += dt; rise += dt * 0.05;
    const ease = (k: number) => 1 - Math.exp(-dt * k);
    sy += (scrollY - sy) * ease(12);
    mx += (tmx - mx) * ease(4); my += (tmy - my) * ease(4);
    pulse *= Math.exp(-dt * 2.4); kick *= Math.exp(-dt * 3);
    gold += (goldTo - gold) * ease(3);
    sample(tRelic, sy, vC); sample(tCity, sy, vK); sample(tEnv, sy, vE);

    // cidade: a câmera avança na direção da centelha, então ela fica parada na tela
    const k = DEPTH[1] * TAN, adv = vK[0] * 0.2;
    cityCam.position.set(star[0] * k * adv + mx * 0.5, star[1] * k * adv - my * 0.25, -DEPTH[1] * adv);
    city.visible = vK[1] > 0.004;
    planes.forEach((p, i) => {
      const u = (p.material as ShaderMaterial).uniforms;
      u.uFade.value = i === 2 ? vK[1] * vK[4] : vK[1];
      u.uBlur.value = (i === 0 ? vK[2] * 0.4 : i === 1 ? vK[2] : vK[3]) * (dpr > 1 ? 1 : 0.7);
      p.visible = u.uMap.value !== null && u.uFade.value > 0.004;
    });

    hudCam.position.set(mx * 0.16, -my * 0.09, 5); hudCam.lookAt(0, 0, 0);
    const nu = (nebula.material as ShaderMaterial).uniforms;
    nu.uTime.value = time; nu.uOpacity.value = vE[0]; nu.uWarm.value = Math.max(vE[2], gold * 0.7); nu.uPulse.value = pulse; nu.uPulseCol.value = pulseCol;
    nebula.visible = vE[0] > 0.004;
    const fu = (flash.material as ShaderMaterial).uniforms;
    fu.uAlpha.value = vE[1]; flash.visible = vE[1] > 0.004;

    // partículas
    let a = tShape[0].s, b = a, m = 0;
    if (sy >= tShape[tShape.length - 1].y) a = b = tShape[tShape.length - 1].s;
    else for (let i = 0; i < tShape.length - 1; i++) {
      if (sy < tShape[i + 1].y) { a = tShape[i].s; b = tShape[i + 1].s; m = a === b ? 0 : clamp01((sy - tShape[i].y) / Math.max(1, tShape[i + 1].y - tShape[i].y)); break; }
    }
    if (pair !== `${a}>${b}`) { pair = `${a}>${b}`; setPair(a, b); }
    const pu = pMat.uniforms;
    pu.uMix.value = m; pu.uTime.value = time; pu.uRise.value = rise; pu.uKick.value = kick; pu.uSize.value = 3 * dpr * Math.max(0.8, ch / 900);
    pu.uCenter.value = [vC[0], vC[1], 0];

    // a caixa
    const g = Math.max(vC[4], gold), open = Math.max(vC[6], gold), big = clamp01((vC[2] - 0.5) / 1.2);
    if (vC[9] > 0.999) spin = (spin + dt * 0.45) % 6.2832; // só gira sozinha fora das passagens, para a pose marcada não pular
    if (relic && boxIn < 1) boxIn = Math.min(1, boxIn + dt * 1.5); // se chegou depois do mundo, entra aos poucos
    spot.set(vC[0], vC[1] + Math.sin(time * 0.9) * 0.012 * Math.min(1, vC[2] * 6), 0);
    relic?.set({
      x: spot.x, y: spot.y, scale: vC[2] * (1 + pulse * 0.06), alpha: vC[8] * boxIn, open, gold: g, pulse, pulseCol,
      yaw: vC[7] + (spin > Math.PI ? spin - 6.2832 : spin) * vC[9] + mx * 0.3 * (1 - big),
      pitch: (0.42 + Math.sin(time * 0.5) * 0.04 + my * 0.12) * (1 - smooth(big)), roll: Math.sin(time * 0.4) * 0.04 * (1 - big),
    });
    const gu = (glow.material as ShaderMaterial).uniforms, ga = vC[8] * boxIn * open, gs = vC[2] * (3.4 + open * 2.4);
    glow.visible = ga > 0.02; glow.position.copy(spot); glow.scale.set(gs, gs, 1);
    gu.uTime.value = time; gu.uAlpha.value = ga * 0.9;
    const hu = (halo.material as ShaderMaterial).uniforms;
    const hs = Math.min(Math.max(vC[2] * 8.5, 0.3), 3.4) * (1 + pulse * 0.5);
    halo.position.copy(spot); halo.scale.set(hs, hs, 1);
    hu.uTime.value = time; hu.uAlpha.value = vC[3] * (0.75 + pulse * 0.6); hu.uRays.value = vC[5]; hu.uFlare.value = (0.5 + vC[5] * 0.5) * clamp01(1.5 - vC[2] * 1.1);
    hu.uCol.value = [1, 0.93 - g * 0.05, 0.76 - g * 0.2];
    halo.visible = vC[3] > 0.01;
    for (const r of rings) {
      if (r.t >= 1) { r.m.visible = false; continue; }
      r.t += dt / 1.1;
      const e = 1 - Math.pow(1 - Math.min(1, r.t), 3), u = (r.m.material as ShaderMaterial).uniforms;
      u.uR.value = e; u.uAlpha.value = (1 - r.t) * 0.9;
      r.m.visible = true;
    }

    renderer.clear();
    if (city.visible) renderer.render(city, cityCam);
    renderer.render(hud, hudCam);

    if (!ready) { ready = true; onReady(); }
    // aparelho que não acompanha: mede por tempo de relógio (não por número de quadros, que num
    // aparelho lento demoraria demais); primeiro baixa a resolução, depois devolve a versão sem 3D
    if (!force && probe < 2) {
      if (!w0) { w0 = now + (probe ? 500 : 1200); wn = 0; } // folga para compilar shaders e subir as texturas
      else if (now > w0 && ++wn && now - w0 > 2200) {
        const fps = (wn / (now - w0)) * 1000;
        if (fps >= 26) probe = 2;
        else if (probe === 0) { probe = 1; dpr = Math.min(1, dpr * 0.66); w0 = 0; layout(); }
        else { probe = 2; onLost(); }
      }
    }
  }

  const onMove = (e: PointerEvent) => { if (e.pointerType === 'mouse') { tmx = (e.clientX / innerWidth) * 2 - 1; tmy = (e.clientY / innerHeight) * 2 - 1; } };
  const onVis = () => { cancelAnimationFrame(raf); last = performance.now(); w0 = 0; if (!document.hidden && alive) raf = requestAnimationFrame(frame); };
  const onGone = (e: Event) => { e.preventDefault(); onLost(); };
  let lw = 0, lh = 0, lt = 0, pending = 0;
  const relayout = () => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => {
      const w = canvas.clientWidth, h = canvas.clientHeight, t = root.scrollHeight;
      // a barra de endereço do celular muda a altura a toda hora: só refaz quando muda de verdade
      if (w === lw && Math.abs(h - lh) < 120 && t === lt) return;
      lw = w; lh = h; lt = t; layout();
    });
  };
  const ro = new ResizeObserver(relayout);
  ro.observe(root); ro.observe(canvas);
  addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('visibilitychange', onVis);
  canvas.addEventListener('webglcontextlost', onGone);

  layout();
  lw = canvas.clientWidth; lh = canvas.clientHeight; lt = root.scrollHeight;
  // Sem a caixa (build sem a chave, arquivo que não veio) o resto do mundo roda igual. O mundo
  // espera por ela só um pouco: numa rede lenta ele começa antes e a caixa entra quando chegar.
  const box = loadRelic(coarse ? relicUrl.lo : relicUrl.hi, renderer, hud).then((r) => {
    if (!alive) { r.dispose(); return; }
    relic = r; hud.add(r.group);
  }, () => {});
  const soon = new Promise<void>((done) => { setTimeout(done, 2500); });
  Promise.all([loadSet(tall ? 'tall' : 'wide'), Promise.race([box, soon])]).then(() => {
    if (!alive) return;
    useSet(tall ? 'tall' : 'wide');
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }, () => onLost());

  return {
    step(n: number) {
      if (n > stepNow && sy > sec.draft.top - vh && sy < sec.draft.top + sec.draft.h) {
        const best = n >= 6;
        pulse = 1; kick = best ? 1 : 0.5;
        pulseCol[0] = best ? 0.98 : 0.96; pulseCol[1] = best ? 0.8 : 0.33; pulseCol[2] = best ? 0.42 : 0.62;
        const r = rings.find((x) => x.t >= 1) ?? rings[0];
        r.t = 0; r.m.position.copy(spot);
        const s = best ? 2.6 : 1.5; r.m.scale.set(s, s, 1);
        (r.m.material as ShaderMaterial).uniforms.uCol.value = [...pulseCol];
      }
      stepNow = n; goldTo = n >= 6 ? 1 : 0;
    },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf); cancelAnimationFrame(pending);
      ro.disconnect(); relic?.dispose();
      removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('webglcontextlost', onGone);
      Object.values(sets).flat().forEach((t) => t.dispose());
      [city, hud].forEach((s) => s.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); (m.material as ShaderMaterial | undefined)?.dispose?.(); }));
      renderer.dispose();
    },
  };
}
