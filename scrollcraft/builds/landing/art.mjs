// Gera as duas pinceladas do logo usadas no fecho da tela inicial.
// As camadas pintadas do hero ficam em src/landing/art/hero (ver BRIEF.md).
// uso: node scrollcraft/builds/landing/art.mjs
import { writeFileSync } from 'node:fs';

/* ---------- fecho: os dois Vs do logo, um de cada lado ---------- */
const logoBrush = `<filter id="brush" x="-8%" y="-40%" width="116%" height="180%"><feTurbulence type="fractalNoise" baseFrequency="0.018 0.06" numOctaves="2" seed="4" result="warp"/><feDisplacementMap in="SourceGraphic" in2="warp" scale="9" xChannelSelector="R" yChannelSelector="G" result="shape"/><feTurbulence type="fractalNoise" baseFrequency="0.005 0.32" numOctaves="2" seed="12" result="streak"/><feColorMatrix in="streak" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -12 0 0 0 8.3" result="gaps"/><feComposite in="shape" in2="gaps" operator="in"/></filter>`;
const vee = (grad, a, b, c1, c2) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${logoBrush}<linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
<g transform="${a}"><path d="M-16 -21 L218.1 -24 L232.1 20 L-8 24 Z" fill="url(#g)" filter="url(#brush)"/></g>
<g transform="${b}"><path d="M-16 -15 L176.5 -18 L190.5 14 L-8 18 Z" fill="url(#g)" filter="url(#brush)"/></g></svg>\n`;
const veeBlue = vee('hx', 'translate(132 158) rotate(69)', 'translate(204 356) rotate(-67.95)', '#2BB6E8', '#7FE9FF');
const veePink = vee('sh', 'translate(380 158) rotate(111)', 'translate(308 356) rotate(-112.05)', '#FF7AB8', '#E0257F');

for (const [name, src] of Object.entries({ 'vee-blue': veeBlue, 'vee-pink': veePink })) {
  writeFileSync(new URL(`../../../src/landing/art/${name}.svg`, import.meta.url), src);
  console.log(name, (src.length / 1024).toFixed(1) + ' KB');
}
