// Gera o plano de jogo que aparece no vídeo com o mesmo pedido da função `strategy` (mesmo sistema, mesmos fatos
// do draft, mesmo modelo), pelo OpenRouter. Uma chamada; o texto fica em promo/shots/plan.txt.
//   OPENROUTER_API_KEY=… node promo/tools/plan.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { SYSTEM, buildBrief, parseInput } from '../../supabase/functions/strategy/brief.ts';
import { DRAFT } from './draft.mjs';

const meta = JSON.parse(readFileSync(new URL('../../public/data/meta.json', import.meta.url), 'utf8'));
const input = parseInput({ lane: DRAFT.lane, rank: 'diamond', pick: DRAFT.pick, allies: DRAFT.allies, enemies: DRAFT.enemies }, meta);
if (!input) throw new Error('draft inválido');
const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENROUTER_API_KEY ?? 'sk-or-v1-proxy'}` },
  body: JSON.stringify({ model: 'anthropic/claude-opus-5.6', max_tokens: 4000, reasoning: { effort: 'low' }, usage: { include: true }, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: buildBrief(meta, input) }] }),
});
const json = await res.json();
if (!res.ok) throw new Error(JSON.stringify(json));
mkdirSync(new URL('../shots/', import.meta.url), { recursive: true });
writeFileSync(new URL('../shots/plan.txt', import.meta.url), json.choices[0].message.content);
console.log(json.choices[0].message.content);
console.error('uso', JSON.stringify(json.usage));
