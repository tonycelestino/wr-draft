// A partida de demonstração do vídeo: uma virada de Ekko no meio, com o mesmo draft de draft.mjs.
// Os números são inventados; a análise é escrita pelo modelo do app, com o pedido da função `matches`.
//   NODE_USE_ENV_PROXY=1 node promo/tools/match.mjs   → promo/shots/analysis.txt
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { ANALYSIS_SYSTEM, analysisPrompt, toMatch } from '../../supabase/functions/matches/core.ts';
import { DRAFT } from './draft.mjs';

const meta = JSON.parse(readFileSync(new URL('../../public/data/meta.json', import.meta.url), 'utf8'));
// Barão, Selva, Meio, Dragão, Suporte: aliados e depois inimigos
const IDS = ['Jayce', 'Vi', 'Ekko', 'Caitlyn', 'Lulu', 'Ambessa', 'Warwick', 'Orianna', 'Jinx', 'Leona'];
const KDA = [[4, 5, 6], [6, 4, 11], [9, 2, 8], [5, 4, 7], [0, 4, 17], [6, 5, 4], [5, 6, 7], [2, 6, 6], [5, 4, 5], [1, 3, 12]];
const GOLD = [11800, 11200, 13900, 12600, 8400, 12100, 10900, 10400, 11900, 7300];
const DMG = [14200, 9800, 21400, 17900, 3100, 15600, 11200, 13800, 16400, 2900];
const TAKEN = [19800, 24100, 12300, 9400, 8700, 22600, 26800, 10100, 8900, 18200];
const FROM = [[1900, 6100, 300, 1600], [2600, 1800, 4700, 700], [3900, 6200, 600, 1500], [2400, 6800, 200, 1700], [900, 700, 0, 800], [2700, 6000, 400, 900], [2300, 1700, 4600, 300], [1100, 6300, 100, 600], [2500, 6500, 200, 700], [700, 500, 0, 400]];
const sum = (a) => a.reduce((x, y) => x + y, 0);
const pct = (list, i) => Math.round((list[i] / sum(list.slice(i < 5 ? 0 : 5, i < 5 ? 5 : 10))) * 100);

export const MATCH = (() => {
  const m = toMatch({
    result: 'win', ak: 24, ek: 19, duration: '21:38', mode: 'RANKED',
    players: KDA.map(([k, d, a], i) => ({ me: i === 2, k, d, a, g: GOLD[i], s: [82, 88, 117, 91, 79, 84, 80, 66, 83, 71][i], b: i === 2 ? 'mvp' : null, dmg: DMG[i], dmgp: pct(DMG, i), tk: TAKEN[i], hl: [900, 2100, 1800, 600, 7400, 2600, 6900, 3100, 400, 1200][i], hlp: 20, tf: [58, 71, 75, 54, 71, 53, 63, 42, 53, 68][i], gp: pct(GOLD, i), gf: FROM[i] })),
    items: [{ n: 'Dusk and Dawn', c: 3000 }, { n: 'Boots of Mana', c: 1000 }, { n: "Nashor's Tooth", c: 3000 }, { n: "Rabadon's Deathcap", c: 3400 }, { n: "Zhonya's Hourglass", c: 3100 }],
    tl: {
      ag: sum(GOLD.slice(0, 5)), eg: sum(GOLD.slice(5)),
      lead: [-0.1, -0.4, -0.9, -1.3, -1.8, -2.4, -2.9, -3.4, -3.8, -3.1, -2.2, -1.4, -0.3, 0.8, 1.5, 1.2, 2.4, 3.1, 3.9, 4.6, 5.3],
      ak: ['3:40', '9:12', '9:20', '10:48', '12:31', '12:36', '13:50', '16:44', '16:52', '19:30', '21:05', '21:12'],
      ek: ['2:15', '4:50', '5:31', '6:40', '8:02', '8:10', '15:20', '18:05'],
      ao: ['10:55', '13:58', '17:10', '19:48'], eo: ['5:45', '8:30'],
    },
  }, meta);
  m.players.forEach((p, i) => (p.champion = IDS[i]));
  return m;
})();

/** As linhas guardadas: a partida detalhada e o histórico que alimenta o retrospecto. */
export function rows(analysis) {
  const me = MATCH.players[2];
  const list = [
    ['Ekko', 'win', 7, 3, 9, 12400, null, '2026-12-30T22:05:00'], ['Viktor', 'win', 6, 1, 11, 13100, 'mvp', '2026-12-30T21:30:00'], ['Ekko', 'loss', 4, 6, 5, 10200, null, '2026-12-29T23:10:00'],
    ['Viktor', 'win', 8, 2, 7, 12900, null, '2026-12-29T22:31:00'], ['Mel', 'loss', 3, 7, 4, 9600, null, '2026-12-28T21:48:00'], ['Ekko', 'win', 11, 4, 6, 14200, 'mvp', '2026-12-28T21:02:00'],
    ['Viktor', 'loss', 2, 5, 9, 10800, 'svp', '2026-12-27T20:40:00'], ['Ekko', 'win', 5, 2, 12, 11900, null, '2026-12-27T20:05:00'],
  ];
  return [
    { id: 'm1', user_id: 'promo', fingerprint: 'f1', source: 'detail', played_at: '2026-12-31T21:14:00', result: 'win', lane: 'mid', champion: 'Ekko', kills: me.kills, deaths: me.deaths, assists: me.assists, gold: me.gold, badge: 'mvp', data: MATCH, analysis, created_at: '2026-12-31T22:00:00Z' },
    ...list.map(([champion, result, kills, deaths, assists, gold, badge, played_at], i) => ({ id: `l${i}`, user_id: 'promo', fingerprint: `l${i}`, source: 'list', played_at, result, lane: 'mid', champion, kills, deaths, assists, gold, badge, data: null, analysis: null, created_at: played_at + 'Z' })),
  ];
}
export { DRAFT };

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENROUTER_API_KEY ?? 'sk-or-v1-proxy'}` },
    body: JSON.stringify({ model: 'openai/gpt-6.1-terra', max_tokens: 4000, usage: { include: true }, messages: [{ role: 'system', content: ANALYSIS_SYSTEM }, { role: 'user', content: analysisPrompt(MATCH, meta) }] }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(json));
  mkdirSync(new URL('../shots/', import.meta.url), { recursive: true });
  writeFileSync(new URL('../shots/analysis.txt', import.meta.url), json.choices[0].message.content);
  console.log(json.choices[0].message.content);
  console.error('uso', JSON.stringify(json.usage));
}
