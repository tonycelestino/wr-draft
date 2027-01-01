// Tira dos dados do app os números que aparecem nos posts de análise: quem lidera cada rota, as joias
// escondidas e o raio-X de um campeão. Usa as mesmas contas do app (src/data.ts, src/engine.ts).
//   node promo/tools/posts-data.mjs            -> promo/posts/data.json
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const root = new URL('../../', import.meta.url).pathname;
const server = await createServer({ root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom' });
const { standings, LANES, fmtDate } = await server.ssrLoadModule('/src/data.ts');
const { laneShare, linksFor } = await server.ssrLoadModule('/src/engine.ts');
const { topOf } = await server.ssrLoadModule('/src/desktop/insight.ts');
const meta = JSON.parse(readFileSync(`${root}public/data/meta.json`, 'utf8'));
const RANK = 'diamond';
const r1 = (n) => Math.round(n * 10) / 10;

const rows = (lane) => [...standings(meta, lane, RANK)].map(([id, s]) => {
  const c = meta.champions[id];
  return { id, name: c.name, lane, tier: s.tier, power: r1(s.power), wr: r1(s.stat.wr), pr: r1(s.stat.pr), br: r1(s.stat.br), share: r1(laneShare(c, lane, RANK) * 100) };
});

const lanes = {};
for (const { id: lane, label } of LANES) {
  const every = rows(lane);
  // joias e armadilhas só contam quem joga de verdade na rota (pelo menos 40% das partidas dele são ali)
  const all = every.filter((r) => r.share >= 40);
  lanes[lane] = {
    label,
    // o mesmo "Topo por rota" da Sala de Comando do app: força no meta (vitória ponderada por presença)
    top: topOf(meta, lane, RANK, 5).map((t) => every.find((r) => r.id === t.champ.id)),
    // joias: ganham muito e quase ninguém pega nem bane
    gems: all.filter((r) => r.wr >= 52 && r.pr >= 1 && r.pr <= 5 && r.br <= 5).sort((a, b) => b.wr - a.wr).slice(0, 3),
    // armadilhas: muito escolhidos e perdendo
    traps: all.filter((r) => r.pr >= 8 && r.wr < 49).sort((a, b) => a.wr - b.wr).slice(0, 3),
  };
}

const xray = (id, lane) => {
  const c = meta.champions[id];
  const s = standings(meta, lane, RANK).get(id);
  const names = (kind) => linksFor(c, lane, kind).links.map((l) => ({ id: l.id, name: meta.champions[l.id]?.name ?? l.id }));
  return { id, name: c.name, title: c.title, lane, tier: s.tier, wr: r1(s.stat.wr), pr: r1(s.stat.pr), br: r1(s.stat.br), dmg: c.dmg, tags: c.tags, counters: names('counters'), synergies: names('synergies') };
};

const out = {
  patch: meta.patch,
  statsDate: meta.statsDate,
  dateLabel: fmtDate(meta.statsDate),
  rank: 'Diamante+',
  champions: Object.keys(meta.champions).length,
  lanes,
  xray: Object.fromEntries(Object.entries(lanes).map(([lane, l]) => [lane, xray(l.top[0].id, lane)])),
};
writeFileSync(`${root}promo/posts/data.json`, `${JSON.stringify(out, null, 1)}\n`);
await server.close();
console.log(`promo/posts/data.json · patch ${out.patch} · ${out.statsDate}`);
