// Gera o arquivo da caixa 3D da tela inicial: geometria soldada e quantizada + texturas, tudo cifrado.
// Os originais (FBX e texturas) são licenciados e ficam fora do repositório; só o resultado entra.
//
//   node scripts/relic/pack.mjs <caixa.fbx> <pasta-das-texturas-webp> <saida.bin>
//
// A chave vem de VITE_RELIC_KEY (64 dígitos hexadecimais), a mesma do build. As texturas a.webp
// (cor), b.webp (relevo), c.webp (oclusão/rugosidade/metal) e d.webp (luz própria) saem de
// scripts/relic/textures.py. Formato: [IV 12][AES-256-GCM de: u32 tamanho do cabeçalho, cabeçalho
// JSON, seções alinhadas em 4 bytes]. Quem lê é src/landing/gl/relic.ts.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createCipheriv, randomBytes } from 'node:crypto';
import { basename, join } from 'node:path';

const [fbxFile, texDir, outFile] = process.argv.slice(2);
const keyHex = process.env.VITE_RELIC_KEY ?? '';
if (!fbxFile || !texDir || !outFile) { console.error('uso: pack.mjs <caixa.fbx> <pasta-das-texturas> <saida.bin>'); process.exit(1); }
if (!/^[0-9a-f]{64}$/i.test(keyHex)) { console.error('defina VITE_RELIC_KEY com 64 dígitos hexadecimais'); process.exit(1); }

// o leitor de FBX do three pede um <img> para as texturas que o arquivo cita; aqui elas não interessam
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }) };
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
const src = readFileSync(fbxFile);
const root = new FBXLoader().parse(src.buffer.slice(src.byteOffset, src.byteOffset + src.byteLength), '');
root.updateMatrixWorld(true);
const parts = [];
root.traverse((o) => {
  if (!o.isMesh) return;
  const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
  g.applyMatrix4(o.matrixWorld);
  parts.push({ name: o.name, pos: g.attributes.position.array, nor: g.attributes.normal.array, uv: g.attributes.uv.array });
});

// centro na origem, maior meia-medida = 1
const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
for (const pt of parts) for (let i = 0; i < pt.pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pt.pos[i + k]); hi[k] = Math.max(hi[k], pt.pos[i + k]); }
const c = lo.map((v, k) => (v + hi[k]) / 2), half = Math.max(...lo.map((v, k) => (hi[k] - v) / 2)), sc = 1 / half;

// para onde cada peça da armadura vai quando a caixa se abre (x, y, z) e com que atraso (0..1)
const sgn = (v) => (v >= 0 ? 1 : -1);
const open = (name, x, z) => {
  if (name.startsWith('bot1')) return [sgn(x) * 0.42, -0.1, sgn(z) * 0.42, 0.35]; // cantoneiras de baixo
  if (name.startsWith('bot2')) return [0, -0.42, 0, 0.55]; // aro de baixo
  if (name.startsWith('top2')) return [0, 0.46, 0, 0.3]; // aro de cima
  if (name.startsWith('top1')) return [sgn(x) * 0.3, 0.74, sgn(z) * 0.3, 0.12]; // cantoneiras de cima
  if (name.startsWith('krepeg')) return [0, 1.05, 0, 0]; // as duas barras do topo
  if (name.startsWith('zamok')) return [0.62, 0.5, 0, 0.05]; // a trava em volta da gema
  return [0, 0, 0, 0]; // o cubo fica
};

const verts = [], index = [], seen = new Map(), tris = {};
for (const pt of parts) {
  tris[pt.name] = pt.pos.length / 9;
  for (let i = 0, j = 0; i < pt.pos.length; i += 3, j += 2) {
    const P = [0, 1, 2].map((k) => (pt.pos[i + k] - c[k]) * sc), N = [pt.nor[i], pt.nor[i + 1], pt.nor[i + 2]];
    const U = [pt.uv[j], 1 - pt.uv[j + 1]]; // V invertido: as texturas entram sem flipY
    const O = open(pt.name, P[0], P[2]);
    const v = [...P.map((x) => Math.round(x * 20000)), ...N.map((x) => Math.round(x * 127)), ...U.map((x) => Math.round(x * 65535)), ...O.slice(0, 3).map((x) => Math.round(x * 100)), Math.round(O[3] * 255)];
    const id = v.join(',');
    let at = seen.get(id);
    if (at === undefined) { at = verts.length; seen.set(id, at); verts.push(v); }
    index.push(at);
  }
}
if (verts.length > 65535) throw new Error('vértices demais para índice de 16 bits: ' + verts.length);

const n = verts.length;
const pos = new Int16Array(n * 3), nor = new Int8Array(n * 3), uv = new Uint16Array(n * 2), out = new Int8Array(n * 3), ph = new Uint8Array(n);
verts.forEach((v, i) => { pos.set(v.slice(0, 3), i * 3); nor.set(v.slice(3, 6), i * 3); uv.set(v.slice(6, 8), i * 2); out.set(v.slice(8, 11), i * 3); ph[i] = v[11]; });
const tex = readdirSync(texDir).filter((f) => f.endsWith('.webp')).sort().map((f) => [basename(f, '.webp'), readFileSync(join(texDir, f))]);
const raw = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
const secs = [['pos', raw(pos)], ['nor', raw(nor)], ['uv', raw(uv)], ['out', raw(out)], ['ph', raw(ph)], ['idx', raw(new Uint16Array(index))], ...tex];

const head = { n, tris: index.length / 3, posScale: 1 / 20000, sec: [] }, body = [];
let off = 0;
for (const [name, buf] of secs) {
  const pad = (4 - (off % 4)) % 4;
  if (pad) { body.push(Buffer.alloc(pad)); off += pad; }
  head.sec.push([name, off, buf.length]); body.push(buf); off += buf.length;
}
const hj = Buffer.from(JSON.stringify(head)), hpad = (4 - (hj.length % 4)) % 4, hl = Buffer.alloc(4);
hl.writeUInt32LE(hj.length + hpad);
const iv = randomBytes(12), ci = createCipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv);
const enc = Buffer.concat([iv, ci.update(Buffer.concat([hl, hj, Buffer.alloc(hpad, 0x20), ...body])), ci.final(), ci.getAuthTag()]);
writeFileSync(outFile, enc);
console.log(JSON.stringify({ vertices: n, triangulos: index.length / 3, porPeca: tris, bytes: enc.length, texturas: Object.fromEntries(tex.map(([k, v]) => [k, v.length])) }));
