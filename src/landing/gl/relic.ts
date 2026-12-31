// A caixa hextec que acompanha a página. O modelo é licenciado e não pode ser redistribuído: a
// geometria e as texturas chegam num arquivo próprio e cifrado (scripts/relic), e a chave entra só
// no build, por VITE_RELIC_KEY. Sem a chave, ou sem o arquivo, quem chama segue sem a caixa.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, DirectionalLight, EquirectangularReflectionMapping, Group,
  LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, PMREMGenerator, SRGBColorSpace, Texture,
  type Scene, type WebGLRenderer,
} from 'three';

const KEY = import.meta.env.VITE_RELIC_KEY ?? '';

type Sec = [name: string, off: number, len: number];
type Head = { n: number; posScale: number; sec: Sec[] };

async function unpack(url: string) {
  if (KEY.length !== 64 || !globalThis.crypto?.subtle) throw new Error('relic: sem chave');
  const raw = new Uint8Array(await (await fetch(url)).arrayBuffer());
  const kb = new Uint8Array(32);
  for (let i = 0; i < 32; i++) kb[i] = parseInt(KEY.slice(i * 2, i * 2 + 2), 16);
  const key = await crypto.subtle.importKey('raw', kb, 'AES-GCM', false, ['decrypt']);
  const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12) }, key, raw.subarray(12));
  const hl = new DataView(buf).getUint32(0, true), base = 4 + hl;
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))) as Head;
  const at = (name: string) => { const s = head.sec.find((x) => x[0] === name)!; return [base + s[1], s[2]]; };
  const i16 = (n: string) => { const [o, l] = at(n); return new Int16Array(buf, o, l / 2); };
  const i8 = (n: string) => { const [o, l] = at(n); return new Int8Array(buf, o, l); };

  const geo = new BufferGeometry();
  const q = i16('pos'), pos = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) pos[i] = q[i] * head.posScale;
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('normal', new BufferAttribute(i8('nor'), 3, true));
  const [uo, ul] = at('uv');
  geo.setAttribute('uv', new BufferAttribute(new Uint16Array(buf, uo, ul / 2), 2, true));
  geo.setAttribute('aOut', new BufferAttribute(i8('out'), 3, true));
  const [po, pl] = at('ph');
  geo.setAttribute('aPhase', new BufferAttribute(new Uint8Array(buf, po, pl), 1, true));
  const [io, il] = at('idx');
  geo.setIndex(new BufferAttribute(new Uint16Array(buf, io, il / 2), 1));
  geo.computeBoundingSphere();

  const maps = await Promise.all(['a', 'b', 'c', 'd'].map(async (n, i) => {
    const [o, l] = at(n);
    const bmp = await createImageBitmap(new Blob([new Uint8Array(buf, o, l)], { type: 'image/webp' }));
    const t = new Texture(bmp);
    t.flipY = false; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
    if (i === 0 || i === 3) t.colorSpace = SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }));
  return { geo, maps };
}

/** O estúdio em volta da caixa: escuro, com uma luz quente de frente, ciano de um lado e magenta do outro. */
function studio(renderer: WebGLRenderer) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0a0912'; g.fillRect(0, 0, 256, 128);
  const blob = (x: number, y: number, r: number, col: string) => {
    for (const dx of [-256, 0, 256]) {
      const gr = g.createRadialGradient(x + dx, y, 0, x + dx, y, r);
      gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
    }
  };
  blob(196, 26, 58, 'rgba(255,232,186,1)'); // de frente, do alto
  blob(150, 70, 34, 'rgba(255,196,120,0.55)'); // de frente à direita, baixa
  blob(24, 58, 52, 'rgba(76,203,245,0.95)'); // por trás à esquerda
  blob(104, 66, 46, 'rgba(245,83,159,0.85)'); // por trás à direita
  blob(232, 96, 44, 'rgba(120,110,200,0.4)'); // rebatida fria de baixo
  const t = new CanvasTexture(c);
  t.mapping = EquirectangularReflectionMapping; t.colorSpace = SRGBColorSpace;
  const pm = new PMREMGenerator(renderer), env = pm.fromEquirectangular(t).texture;
  pm.dispose(); t.dispose();
  return env;
}

export type RelicState = {
  x: number; y: number; scale: number; alpha: number;
  /** 0 fechada, 1 com a armadura afastada */
  open: number; gold: number; pulse: number; pulseCol: number[]; yaw: number; pitch: number; roll: number;
};
export type Relic = { group: Group; set: (s: RelicState) => void; dispose: () => void };

export async function loadRelic(url: string, renderer: WebGLRenderer, scene: Scene): Promise<Relic> {
  const { geo, maps } = await unpack(url);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  maps[0].anisotropy = maps[1].anisotropy = aniso;
  const uni = { uOpen: { value: 0 }, uGold: { value: 0 }, uGlow: { value: 1 }, uRim: { value: 0.5 } };
  const mat = new MeshStandardMaterial({
    map: maps[0], normalMap: maps[1], roughnessMap: maps[2], metalnessMap: maps[2],
    roughness: 1, metalness: 1, emissiveMap: maps[3], emissive: 0xffffff, transparent: true,
  });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aOut;\nattribute float aPhase;\nuniform float uOpen;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat oT = clamp((uOpen - aPhase * 0.45) / 0.55, 0.0, 1.0);\ntransformed += aOut * 1.27 * oT * oT * (3.0 - 2.0 * oT);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGold;\nuniform float uGlow;\nuniform float uRim;')
      .replace('#include <emissivemap_fragment>', 'vec3 eTex = texture2D(emissiveMap, vEmissiveMapUv).rgb;\nvec3 eCol = mix(vec3(0.22, 0.7, 1.0), vec3(1.0, 0.76, 0.34), uGold);\nfloat eRim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);\ntotalEmissiveRadiance = eCol * (max(eTex.g, eTex.b) * uGlow + eRim * uRim);');
  };
  const mesh = new Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 4;
  const group = new Group();
  group.add(mesh);
  group.visible = false;

  const env = studio(renderer);
  scene.environment = env; scene.environmentIntensity = 4.2;
  const key = new DirectionalLight(0xffe2b8, 5.2), fill = new DirectionalLight(0xcfd8ff, 2.4), cyan = new DirectionalLight(0x4ccbf5, 5), pink = new DirectionalLight(0xf5539f, 4.2);
  key.position.set(2.2, 4, 5); fill.position.set(-2, -0.6, 5); cyan.position.set(-5, 1.6, -2.4); pink.position.set(5, 0.4, -3);
  scene.add(key, fill, cyan, pink);

  return {
    group,
    set(s) {
      group.visible = s.alpha > 0.01;
      if (!group.visible) return;
      group.position.set(s.x, s.y, 0);
      group.scale.setScalar(s.scale);
      group.rotation.set(s.pitch, s.yaw, s.roll);
      mat.opacity = Math.min(1, s.alpha);
      uni.uOpen.value = s.open; uni.uGold.value = s.gold; uni.uGlow.value = 3.2 + s.gold * 3 + s.pulse * 5; uni.uRim.value = 0.45 + s.gold * 0.5 + s.pulse * 1.2;
      key.intensity = 5.2 + s.gold * 2.4; key.color.setRGB(1, 0.89 - s.gold * 0.07, 0.72 - s.gold * 0.26);
      pink.intensity = 4.2 + s.pulse * 9; pink.color.setRGB(s.pulseCol[0], s.pulseCol[1], s.pulseCol[2]);
      cyan.intensity = 5 * (1 - s.gold * 0.45);
    },
    dispose() {
      scene.remove(key, fill, cyan, pink); scene.environment = null;
      env.dispose(); geo.dispose(); mat.dispose();
      maps.forEach((t) => { (t.image as ImageBitmap | null)?.close?.(); t.dispose(); });
    },
  };
}
