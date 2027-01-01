// Partidas: lê os prints do Wild Rift e escreve a leitura de uma partida já salva.
// Os prints passam por aqui e não ficam guardados. As chaves ficam só aqui, como segredos da função (ANTHROPIC_API_KEY e OPENROUTER_API_KEY).
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import Anthropic from 'npm:@anthropic-ai/sdk@^1.25.0';
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@^2.121.0';
import { checks, listPrompt, me, namesPrompt, parseJson, READ_SYSTEM, readPrompt, scoreboardIndex, toMatch, toNames, toRows, type MetaLite } from './core.ts';
import type { Catalog } from './facts.ts';
import { askOpenRouter, viaOpenRouter } from './openrouter.ts';
import {
  answerLabel, audit, inputKey, READING_SYSTEM, readingRequest, readingText, storedReading, tidyReport, toReading, type Reading, type ReadingRequest,
} from './reading.ts';
import { RANK_IDS, type CoachMeta } from './sheet.ts';

// Ler números sai igual no modelo menor; reconhecer retrato, não. Todos foram medidos com prints reais.
const READ_MODEL = Deno.env.get('MATCHES_READ_MODEL') ?? 'claude-haiku-5-5';
const NAMES_MODEL = Deno.env.get('MATCHES_NAMES_MODEL') ?? 'claude-sonnet-5-6';
// Com "/" no nome o modelo vai pela OpenRouter; sem, direto pela Anthropic
const ANALYSIS_MODEL = Deno.env.get('MATCHES_ANALYSIS_MODEL') ?? 'openai/gpt-6.1-terra';
/** Escreve a leitura quando o modelo da OpenRouter falha, demora, foge do formato ou cita número que não recebeu. */
const ANALYSIS_BACKUP = 'claude-sonnet-5-6';
/** Nos testes a leitura veio em até 10 segundos; passando disto, a reserva assume. */
const ANALYSIS_WAIT_MS = 25_000;
const META_URL = Deno.env.get('META_URL') ?? 'https://tonycelestino.github.io/wr-draft/data/meta.json';
/** O catálogo de itens mora ao lado do Meta, no site. */
const ITEMS_URL = Deno.env.get('ITEMS_URL') ?? META_URL.replace(/meta\.json$/, 'items.json');
/** Chamadas de cada tipo por usuário a cada 24 horas. */
const DAILY_LIMIT = Number(Deno.env.get('MATCHES_DAILY_LIMIT') ?? 20);

const MAX_IMAGES = { read: 6, list: 4 };
/** Um print reduzido pelo app tem perto de 250 KB; 1,4 milhão de caracteres em base64 é cerca de 1 MB. */
const MAX_IMAGE_CHARS = 1_400_000;
const MEDIA = ['image/jpeg', 'image/png', 'image/webp'] as const;
type Kind = 'read' | 'names' | 'list' | 'analysis';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const fail = (status: number, error: string) => json(status, { error });

let metaCache: { at: number; meta: MetaLite } | null = null;
async function loadMeta(): Promise<MetaLite> {
  if (metaCache && Date.now() - metaCache.at < 3_600_000) return metaCache.meta;
  const res = await fetch(META_URL);
  if (!res.ok) throw new Error(`meta ${res.status}`);
  const meta = (await res.json()) as MetaLite;
  metaCache = { at: Date.now(), meta };
  return meta;
}

let itemsCache: { at: number; items: Catalog | null } | null = null;
/** O catálogo de itens. A leitura sai sem ele (só perde os detalhes dos itens), então falha aqui não derruba o pedido. */
async function loadItems(): Promise<Catalog | null> {
  if (itemsCache && Date.now() - itemsCache.at < 3_600_000) return itemsCache.items;
  let items: Catalog | null = null;
  try {
    const res = await fetch(ITEMS_URL);
    const body = res.ok ? await res.json() : null;
    if (body?.items && typeof body.items === 'object') items = body.items as Catalog;
  } catch (err) {
    console.warn('itens', err instanceof Error ? err.message : err);
  }
  // Sem catálogo, tenta de novo em cinco minutos em vez de uma hora
  itemsCache = { at: items ? Date.now() : Date.now() - 3_300_000, items };
  return items;
}

interface Image {
  type: 'image';
  source: { type: 'base64'; media_type: (typeof MEDIA)[number]; data: string };
}
/** Só imagens em base64, de tipo conhecido e tamanho de print reduzido. null quando alguma não serve. */
function images(input: unknown, max: number): Image[] | null {
  if (!Array.isArray(input) || !input.length || input.length > max) return null;
  const out: Image[] = [];
  for (const raw of input) {
    const media = MEDIA.find((m) => m === raw?.media);
    const data = raw?.data;
    if (!media || typeof data !== 'string' || data.length < 1000 || data.length > MAX_IMAGE_CHARS) return null;
    out.push({ type: 'image', source: { type: 'base64', media_type: media, data } });
  }
  return out;
}

class Refused extends Error {}

/** Uma chamada ao modelo, do começo ao fim. Devolve o texto e o que ela gastou. */
async function ask(client: Anthropic, model: string, system: string, content: (Image | { type: 'text'; text: string })[], maxTokens: number) {
  const stream = client.beta.messages.stream({
    model,
    max_tokens: maxTokens,
    // Esforço baixo foi o medido: os números saem iguais e a resposta chega antes
    output_config: { effort: 'low' },
    // Se o modelo recusar por política, a API tenta de novo num modelo de reserva na mesma chamada (os Haiku não têm reserva)
    ...(model.includes('haiku') ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }),
    system,
    messages: [{ role: 'user', content }],
  });
  const message = await stream.finalMessage();
  if (message.stop_reason !== 'end_turn') throw new Refused(String(message.stop_reason));
  const text = message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim();
  return { text, model: message.model, tokensIn: message.usage.input_tokens, tokensOut: message.usage.output_tokens };
}

/**
 * A leitura da partida, pelo modelo escolhido. Só vale a resposta que vem no formato e não cita número fora dos dados;
 * o modelo da OpenRouter tem reserva, então a pessoa recebe a leitura mesmo quando ele falha.
 */
async function writeReading(client: Anthropic, req: ReadingRequest, told: boolean) {
  const accept = (text: string): Reading | null => {
    const reading = toReading(parseJson(text), { tabs: req.sheet.tabs, told });
    if (!reading) return null;
    const checked = audit(reading, req.sheet.ledger);
    if (checked.dropped.length) console.warn('leitura: frases cortadas por número fora dos dados', checked.dropped.length);
    return checked.reading;
  };
  if (viaOpenRouter(ANALYSIS_MODEL)) {
    const key = Deno.env.get('OPENROUTER_API_KEY');
    try {
      if (!key) throw new Error('falta OPENROUTER_API_KEY');
      const out = await askOpenRouter(key, ANALYSIS_MODEL, READING_SYSTEM, req.prompt, 4000, ANALYSIS_WAIT_MS);
      const reading = accept(out.text);
      if (reading) return { ...out, reading };
      throw new Error('fora do formato');
    } catch (err) {
      console.warn(`leitura: ${ANALYSIS_BACKUP} no lugar de ${ANALYSIS_MODEL}:`, err instanceof Error ? err.message : err);
    }
  }
  const out = await ask(client, viaOpenRouter(ANALYSIS_MODEL) ? ANALYSIS_BACKUP : ANALYSIS_MODEL, READING_SYSTEM, [{ type: 'text', text: req.prompt }], 6000);
  const reading = accept(out.text);
  if (!reading) throw new Refused('fora do formato');
  return { ...out, cost: null as number | null, reading };
}

function modelError(err: unknown): Response {
  if (err instanceof Refused) {
    console.error('anthropic: resposta interrompida', err.message);
    return fail(502, 'model');
  }
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    console.error('anthropic: chave recusada');
    return fail(503, 'not_configured');
  }
  if (err instanceof Anthropic.RateLimitError) return fail(503, 'busy');
  if (err instanceof Anthropic.APIError) {
    console.error('anthropic', err.status, err.message);
    return fail(err.status === 400 || err.status === 413 ? 400 : 502, err.status === 400 || err.status === 413 ? 'image' : 'model');
  }
  console.error('anthropic', err);
  return fail(502, 'model');
}

/**
 * Reserva uma chamada no limite do dia antes de gastar com o modelo: pedidos simultâneos não passam do teto.
 * Devolve o id da reserva, ou a resposta de erro. Chamada que falha devolve a vaga (`release`).
 */
async function reserve(admin: SupabaseClient, user: string, kind: Kind, model: string): Promise<string | Response> {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count, error } = await admin.from('match_calls').select('id', { count: 'exact', head: true }).eq('user_id', user).eq('kind', kind).gte('created_at', since);
  if (error) return fail(503, 'storage');
  if ((count ?? 0) >= DAILY_LIMIT) return fail(429, 'limit');
  const { data, error: insertError } = await admin.from('match_calls').insert({ user_id: user, kind, model }).select('id').single();
  if (insertError || !data) return fail(503, 'storage');
  return data.id as string;
}
const release = (admin: SupabaseClient, id: string) => admin.from('match_calls').delete().eq('id', id);
const settle = (admin: SupabaseClient, id: string, used: { model: string; tokensIn: number; tokensOut: number }) =>
  admin.from('match_calls').update({ model: used.model, tokens_in: used.tokensIn, tokens_out: used.tokensOut }).eq('id', id);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return fail(405, 'method');

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const { data: auth } = await admin.auth.getUser(token);
  const user = auth?.user;
  if (!user) return fail(401, 'auth');

  const body = await req.json().catch(() => null);
  const action: unknown = body?.action;
  if (action !== 'read' && action !== 'names' && action !== 'list' && action !== 'analyze') return fail(400, 'input');

  let meta: MetaLite;
  try {
    meta = await loadMeta();
  } catch (err) {
    console.error('meta', err);
    return fail(503, 'meta');
  }
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) return fail(503, 'not_configured');
  const client = new Anthropic({ apiKey });

  // ---- Leitura de uma partida que já está salva ----
  if (action === 'analyze') {
    if (typeof body.id !== 'string') return fail(400, 'input');
    const { data: row, error } = await admin.from('matches').select('id, data, analysis, reading, report').eq('id', body.id).eq('user_id', user.id).maybeSingle();
    if (error) return fail(503, 'storage');
    if (!row) return fail(404, 'not_found');
    const before = storedReading(row.reading);
    const redo = body.redo === true;
    const cached = () => json(200, { analysis: row.analysis, reading: before, report: row.report ?? null, cached: true });
    // Quem só abre a partida recebe o que já está salvo. A análise antiga só vira leitura nova a pedido.
    if (row.analysis && !redo) return cached();
    // A linha foi escrita pelo navegador: passa pela mesma conferência da leitura dos prints antes de virar texto para o modelo
    const match = toMatch(row.data, meta);
    if (!match || !me(match)) return fail(400, 'input');
    // O relato e a resposta ao treinador só entram num pedido de refazer. Relato não enviado fica como está; vazio, sai.
    const report = redo && body.report !== undefined ? tidyReport(body.report) : tidyReport(row.report);
    const answered = redo ? answerLabel(before, body.answer) : null;
    const key = inputKey(match, report, answered);
    // A mesma partida, com os mesmos campeões, o mesmo relato e a mesma resposta, não é lida duas vezes
    if (row.analysis && before?.key === key) return cached();
    const rank = RANK_IDS.find((r) => r === body.rank) ?? 'diamond';

    const slot = await reserve(admin, user.id, 'analysis', ANALYSIS_MODEL);
    if (slot instanceof Response) return slot;
    try {
      // O arquivo do Meta é o inteiro: tem as taxas de vitória e os guias de itens que a folha de fatos usa
      const request = readingRequest(match, meta as unknown as CoachMeta, await loadItems(), rank, { report, answered });
      const out = await writeReading(client, request, !!report || !!answered);
      const reading: Reading = { ...out.reading, used: { report: !!report, answer: answered?.label ?? null }, key };
      const analysis = readingText(reading);
      console.log('matches', JSON.stringify({ kind: 'analysis', model: out.model, in: out.tokensIn, out: out.tokensOut, usd: out.cost, report: !!report, answer: !!answered }));
      await settle(admin, slot, out);
      const { error: saveError } = await admin.from('matches')
        .update({ analysis, reading, report, analysis_model: out.model, analyzed_at: new Date().toISOString() }).eq('id', row.id).eq('user_id', user.id);
      if (saveError) console.error('matches update', saveError.message);
      return json(200, { analysis, reading, report, cached: false });
    } catch (err) {
      await release(admin, slot);
      return modelError(err);
    }
  }

  // ---- Nomes dos dez campeões, a partir do print do placar ----
  if (action === 'names') {
    const shots = images([body.image], 1);
    if (!shots) return fail(400, 'image');
    const slot = await reserve(admin, user.id, 'names', NAMES_MODEL);
    if (slot instanceof Response) return slot;
    try {
      const out = await ask(client, NAMES_MODEL, READ_SYSTEM, [...shots, { type: 'text', text: namesPrompt(meta) }], 4000);
      console.log('matches', JSON.stringify({ kind: 'names', model: out.model, in: out.tokensIn, out: out.tokensOut }));
      await settle(admin, slot, out);
      return json(200, { champions: toNames(parseJson(out.text), meta) ?? Array(10).fill(null) });
    } catch (err) {
      await release(admin, slot);
      return modelError(err);
    }
  }

  // ---- Leitura dos prints: uma partida (read) ou a lista de histórico (list) ----
  const shots = images(body.images, MAX_IMAGES[action]);
  if (!shots) return fail(400, 'image');
  // A lista precisa do nome do campeão em cada linha: vai para o modelo que reconhece retrato
  const model = action === 'read' ? READ_MODEL : NAMES_MODEL;
  const slot = await reserve(admin, user.id, action, model);
  if (slot instanceof Response) return slot;
  try {
    const out = await ask(client, model, READ_SYSTEM, [...shots, { type: 'text', text: action === 'read' ? readPrompt() : listPrompt(meta) }], action === 'read' ? 20_000 : 8000);
    console.log('matches', JSON.stringify({ kind: action, model: out.model, images: shots.length, in: out.tokensIn, out: out.tokensOut }));
    await settle(admin, slot, out);
    const raw = parseJson(out.text);
    if (action === 'list') return json(200, { rows: toRows(raw, meta) });
    const match = toMatch(raw, meta);
    // Os prints não eram de uma partida (ou faltou o placar): nada a salvar, mas a chamada foi feita
    if (!match) return fail(422, 'unreadable');
    return json(200, { match, scoreboard: scoreboardIndex(raw, shots.length), checks: checks(match) });
  } catch (err) {
    await release(admin, slot);
    return modelError(err);
  }
});
