// Gera os planos ilustrados do hero (SVG) na linguagem de pincel da marca.
// Uso: node scrollcraft/builds/landing/art.mjs   (escreve em src/landing/art/)
import { writeFileSync } from 'node:fs';

const W = 1600, H = 1000;
const rng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const HEX = '#4CCBF5', HEX_HI = '#7FE9FF', SHIM = '#F5539F', SHIM_HI = '#FF7AB8', BRASS = '#C9A45C';
const f = (n) => +n.toFixed(1);

const brush = (id, seed, scale = 16) => `<filter id="${id}" x="-5%" y="-60%" width="110%" height="220%"><feTurbulence type="fractalNoise" baseFrequency="0.006 0.05" numOctaves="2" seed="${seed}" result="warp"/><feDisplacementMap in="SourceGraphic" in2="warp" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="shape"/><feTurbulence type="fractalNoise" baseFrequency="0.002 0.16" numOctaves="2" seed="${seed + 17}" result="streak"/><feColorMatrix in="streak" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -10 0 0 0 6" result="gaps"/><feComposite in="shape" in2="gaps" operator="in"/></filter>`;
const ink = (id, seed, scale) => `<filter id="${id}" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="${seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
const stroke = (x, y, len, thick, fill, op, filter, rot = 22) =>
  `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M0 ${-thick} L${len} ${-thick - 4} L${len + 40} ${thick - 2} L-20 ${thick + 4} Z" fill="${fill}" opacity="${op}" filter="url(#${filter})"/></g>`;
const svg = (body, defs = '', anchor = 'xMidYMax') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="${anchor} slice"><defs>${defs}</defs>${body}</svg>\n`;

/* ---------- céu: dois campos de luz e pinceladas largas ---------- */
const sky = svg(
  `<rect width="${W}" height="${H}" fill="#0B0A14"/>
<rect width="${W}" height="${H}" fill="url(#gA)"/><rect width="${W}" height="${H}" fill="url(#gB)"/>
${stroke(700, -40, 900, 110, '#E0257F', 0.5, 'b1')}
${stroke(930, 150, 700, 52, SHIM_HI, 0.4, 'b2')}
${stroke(1010, 30, 560, 14, '#F2DDA4', 0.38, 'b2')}
${stroke(-160, 470, 760, 84, '#1C8FBF', 0.46, 'b2')}
${stroke(-90, 650, 600, 30, HEX_HI, 0.3, 'b1')}`,
  `${brush('b1', 4)}${brush('b2', 33, 14)}
<radialGradient id="gA" cx=".86" cy=".08" r=".8"><stop offset="0" stop-color="#B42C74" stop-opacity=".78"/><stop offset="1" stop-color="#B42C74" stop-opacity="0"/></radialGradient>
<radialGradient id="gB" cx=".12" cy=".72" r=".75"><stop offset="0" stop-color="#1A86B0" stop-opacity=".58"/><stop offset="1" stop-color="#1A86B0" stop-opacity="0"/></radialGradient>`,
  'xMidYMid',
);

/* ---------- cidade ---------- */
// Um prédio art déco: corpo, recuos e um remate (agulha, cúpula ou chaminés).
function building(r, x, w, h, side, near) {
  const base = H + 20, top = base - h;
  const parts = [];
  let cx = x, cw = w, cy = top;
  const steps = side === 'L' ? 1 + Math.floor(r() * 3) : Math.floor(r() * 2);
  let d = `M${f(x)} ${base} L${f(x)} ${f(top)}`;
  const sil = [[x, top]];
  for (let i = 0; i < steps; i++) {
    const inset = cw * (0.12 + r() * 0.1), rise = h * (0.05 + r() * 0.07);
    sil.push([cx + inset, cy], [cx + inset, cy - rise]);
    cx += inset; cw -= inset * 2; cy -= rise;
  }
  const mid = cx + cw / 2;
  const cap = r();
  if (side === 'L' && cap < 0.55) sil.push([mid - 3, cy - h * (0.12 + r() * 0.14)], [mid + 3, cy - h * 0.12]);       // agulha
  else if (side === 'L') sil.push([cx + cw * 0.2, cy - cw * 0.42], [cx + cw * 0.8, cy - cw * 0.42]);                    // cúpula facetada
  else if (cap < 0.6) { const cwid = Math.max(8, cw * 0.16), ch = 40 + r() * 90; sil.push([cx + cw * 0.2, cy], [cx + cw * 0.2, cy - ch], [cx + cw * 0.2 + cwid, cy - ch], [cx + cw * 0.2 + cwid, cy]); } // chaminé
  sil.push([cx + cw, cy]);
  // espelha os recuos do lado direito
  const right = sil.slice(1, 1 + steps * 2).reverse().map(([px, py]) => [2 * (x + w / 2) - px, py]);
  const pts = [...sil, ...right, [x + w, top], [x + w, base]];
  d = `M${f(x)} ${base} ` + pts.map(([px, py]) => `L${f(px)} ${f(py)}`).join(' ') + ' Z';
  parts.push(`<path d="${d}" fill="url(#body${side})"/>`);
  if (near) {
    // luz de recorte: ciano vindo da esquerda, magenta vindo da direita
    parts.push(`<path d="M${f(x)} ${base} L${f(x)} ${f(top)}" stroke="${HEX_HI}" stroke-width="4" opacity="${side === 'L' ? 0.95 : 0.4}"/>`);
    parts.push(`<path d="M${f(x + w)} ${base} L${f(x + w)} ${f(top)}" stroke="${SHIM_HI}" stroke-width="4" opacity="${side === 'L' ? 0.4 : 0.95}"/>`);
    parts.push(`<path d="M${f(x)} ${f(top)} L${f(x + w)} ${f(top)}" stroke="${BRASS}" stroke-width="2" opacity=".5"/>`);
  }
  // janelas: frestas verticais em Piltover, quadrados em Zaun
  const lit = side === 'L' ? HEX_HI : SHIM_HI;
  if (!near) return parts.join('');
  const cols = Math.max(2, Math.floor(w / 26));
  for (let c = 0; c < cols; c++) {
    const wx = x + (w / cols) * (c + 0.5);
    for (let wy = top + 26; wy < base - 60; wy += near ? 44 : 30) {
      if (r() > 0.3) continue;
      const wh = side === 'L' ? (near ? 22 : 13) : near ? 9 : 6, ww = side === 'L' ? (near ? 4 : 2.5) : near ? 9 : 6;
      parts.push(`<rect x="${f(wx - ww / 2)}" y="${f(wy)}" width="${ww}" height="${wh}" fill="${r() > 0.85 ? '#F2DDA4' : lit}" opacity="${f(0.35 + r() * 0.5)}"/>`);
    }
  }
  return parts.join('');
}
function city(seed, near) {
  const r = rng(seed);
  const out = [];
  // Piltover à esquerda: alto e limpo, crescendo em direção ao cânion.
  for (let x = near ? -40 : -20; x < (near ? 655 : 720); ) {
    const w = (near ? 90 : 46) + r() * (near ? 90 : 60);
    const grow = 0.45 + 0.55 * (x / 700);
    const h = (near ? 300 : 380) * grow + r() * (near ? 200 : 260) * grow + (near ? 60 : 120);
    out.push(building(r, x, Math.min(w, (near ? 655 : 720) - x + 10), h, 'L', near));
    x += w + (near ? 8 : -4);
  }
  // Zaun à direita: mais baixo, empilhado, cheio de chaminés.
  for (let x = near ? 945 : 880; x < W + 20; ) {
    const w = (near ? 100 : 56) + r() * (near ? 110 : 70);
    const fall = 1 - 0.3 * ((x - 880) / 720);
    const h = ((near ? 240 : 300) + r() * (near ? 170 : 220)) * fall;
    out.push(building(r, x, w, h, 'R', near));
    x += w + (near ? 6 : -6);
  }
  return out.join('\n');
}
const bodyDefs = (near) => `
<linearGradient id="bodyL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${near ? '#1B1838' : '#3C4D80'}"/><stop offset="1" stop-color="${near ? '#0B0A14' : '#1D1A3A'}"/></linearGradient>
<linearGradient id="bodyR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${near ? '#2A1534' : '#703276'}"/><stop offset="1" stop-color="${near ? '#0B0A14' : '#2A1638'}"/></linearGradient>`;

// Ponte ao longe: onde as duas cidades (e os dois times) se encontram.
const bridgeFar = `<g fill="none" stroke="#3A3260" stroke-width="5">
<path d="M690 742 L910 742"/><path d="M690 742 Q800 640 910 742" stroke-width="3"/>
${[730, 765, 800, 835, 870].map((x) => `<path d="M${x} 742 L${x} ${f(742 - 51 * (1 - ((x - 800) / 110) ** 2))}" stroke-width="2"/>`).join('')}
</g><rect x="690" y="742" width="220" height="${H}" fill="#141228" opacity=".0"/>`;

const far = svg(`<g filter="url(#ink)">${city(11, false)}${bridgeFar}</g>`, `${ink('ink', 9, 3)}${bodyDefs(false)}`);

const bridgeNear = `<g>
<path d="M640 ${H + 20} L640 818 L960 818 L960 ${H + 20} Z" fill="#0D0B17"/>
<path d="M640 818 L960 818" stroke="${BRASS}" stroke-width="5"/>
<path d="M640 818 Q800 668 960 818" fill="none" stroke="${BRASS}" stroke-width="4" opacity=".85"/>
${[670, 705, 740, 775, 825, 860, 895, 930].map((x) => `<path d="M${x} 818 L${x} ${f(818 - 75 * (1 - ((x - 800) / 160) ** 2))}" stroke="${BRASS}" stroke-width="2" opacity=".6"/>`).join('')}
<path d="M640 836 L960 836" stroke="${BRASS}" stroke-width="1.5" opacity=".5"/>
<path d="M640 818 L800 818" stroke="${HEX_HI}" stroke-width="2" opacity=".7" transform="translate(0 -5)"/>
<path d="M800 818 L960 818" stroke="${SHIM_HI}" stroke-width="2" opacity=".7" transform="translate(0 -5)"/>
</g>`;
const mid = svg(`<g filter="url(#ink)">${city(29, true)}${bridgeNear}</g>`, `${ink('ink', 21, 2.2)}${bodyDefs(true)}`);

/* ---------- primeiro plano: duas pinceladas enormes, fora de foco ---------- */
const fgL = svg(`${stroke(-260, 620, 900, 150, '#2BB6E8', 0.92, 'b1', -24)}${stroke(-200, 860, 620, 60, HEX_HI, 0.7, 'b2', -24)}`, `${brush('b1', 7, 22)}${brush('b2', 41, 18)}`, 'xMinYMax');
const fgR = svg(`${stroke(1000, 40, 900, 140, '#E0257F', 0.92, 'b1', 24)}${stroke(1180, -60, 600, 50, SHIM_HI, 0.7, 'b2', 24)}`, `${brush('b1', 15, 22)}${brush('b2', 52, 18)}`, 'xMaxYMin');

/* ---------- fecho: os dois Vs do logo, um de cada lado ---------- */
const logoBrush = `<filter id="brush" x="-8%" y="-40%" width="116%" height="180%"><feTurbulence type="fractalNoise" baseFrequency="0.018 0.06" numOctaves="2" seed="4" result="warp"/><feDisplacementMap in="SourceGraphic" in2="warp" scale="9" xChannelSelector="R" yChannelSelector="G" result="shape"/><feTurbulence type="fractalNoise" baseFrequency="0.005 0.32" numOctaves="2" seed="12" result="streak"/><feColorMatrix in="streak" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -12 0 0 0 8.3" result="gaps"/><feComposite in="shape" in2="gaps" operator="in"/></filter>`;
const vee = (grad, a, b, c1, c2) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${logoBrush}<linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
<g transform="${a}"><path d="M-16 -21 L218.1 -24 L232.1 20 L-8 24 Z" fill="url(#g)" filter="url(#brush)"/></g>
<g transform="${b}"><path d="M-16 -15 L176.5 -18 L190.5 14 L-8 18 Z" fill="url(#g)" filter="url(#brush)"/></g></svg>\n`;
const veeBlue = vee('hx', 'translate(132 158) rotate(69)', 'translate(204 356) rotate(-67.95)', '#2BB6E8', '#7FE9FF');
const veePink = vee('sh', 'translate(380 158) rotate(111)', 'translate(308 356) rotate(-112.05)', '#FF7AB8', '#E0257F');

for (const [name, src] of Object.entries({ sky, far, mid, 'fg-left': fgL, 'fg-right': fgR, 'vee-blue': veeBlue, 'vee-pink': veePink })) {
  writeFileSync(new URL(`../../../src/landing/art/${name}.svg`, import.meta.url), src);
  console.log(name, (src.length / 1024).toFixed(1) + ' KB');
}
