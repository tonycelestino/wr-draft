// Estratégia pós-draft: confere o usuário, monta o pedido com o meta público e devolve o texto do Claude em streaming.
// A chave da Anthropic fica só aqui, como segredo da função (ANTHROPIC_API_KEY).
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import Anthropic from 'npm:@anthropic-ai/sdk@^1.25.0';
import { createClient } from 'npm:@supabase/supabase-js@^2.121.0';
import { buildBrief, draftKey, parseInput, SYSTEM, type Meta } from './brief.ts';

const MODEL = Deno.env.get('STRATEGY_MODEL') ?? 'claude-opus-5-6';
const META_URL = Deno.env.get('META_URL') ?? 'https://tonycelestino.github.io/wr-draft/data/meta.json';
const DAILY_LIMIT = Number(Deno.env.get('STRATEGY_DAILY_LIMIT') ?? 30);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Expose-Headers': 'x-strategy-cache',
};
const fail = (status: number, error: string) => new Response(JSON.stringify({ error }), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const text = (body: BodyInit, cache: 'hit' | 'miss') =>
  new Response(body, { headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'x-strategy-cache': cache } });

// O meta muda uma vez por dia; uma cópia em memória por uma hora poupa 200 KB por chamada.
let metaCache: { at: number; meta: Meta } | null = null;
async function loadMeta(): Promise<Meta> {
  if (metaCache && Date.now() - metaCache.at < 3_600_000) return metaCache.meta;
  const res = await fetch(META_URL);
  if (!res.ok) throw new Error(`meta ${res.status}`);
  const meta = (await res.json()) as Meta;
  metaCache = { at: Date.now(), meta };
  return meta;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return fail(405, 'method');

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const { data: auth } = await admin.auth.getUser(token);
  const user = auth?.user;
  if (!user) return fail(401, 'auth');

  let meta: Meta;
  try {
    meta = await loadMeta();
  } catch (err) {
    console.error('meta', err);
    return fail(503, 'meta');
  }
  const input = parseInput(await req.json().catch(() => null), meta);
  if (!input) return fail(400, 'input');
  const key = draftKey(input, meta.patch);

  // O mesmo draft não é cobrado duas vezes
  const { data: saved } = await admin.from('strategies').select('content').eq('user_id', user.id).eq('draft_key', key).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (saved?.content) return text(saved.content, 'hit');

  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count, error: countError } = await admin.from('strategies').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', since);
  if (countError) return fail(503, 'storage');
  if ((count ?? 0) >= DAILY_LIMIT) return fail(429, 'limit');

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) return fail(503, 'not_configured');

  const client = new Anthropic({ apiKey });
  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 4000,
    // Texto curto e com prazo (a tela de carregamento): esforço baixo responde mais rápido
    output_config: { effort: 'low' },
    // Se o modelo principal recusar por política, a API tenta de novo num modelo de reserva na mesma chamada
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: SYSTEM,
    messages: [{ role: 'user', content: buildBrief(meta, input) }],
  });

  // Espera o primeiro evento antes de responder: chave inválida ou limite da API viram erro HTTP, não um texto vazio.
  const events = stream[Symbol.asyncIterator]();
  let first: Awaited<ReturnType<typeof events.next>>;
  try {
    first = await events.next();
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      console.error('anthropic: chave recusada');
      return fail(503, 'not_configured');
    }
    if (err instanceof Anthropic.RateLimitError) return fail(503, 'busy');
    if (err instanceof Anthropic.APIError) {
      console.error('anthropic', err.status, err.message);
      return fail(502, 'model');
    }
    console.error('anthropic', err);
    return fail(502, 'model');
  }

  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (chunk: string) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          open = false; // o cliente fechou a tela; a geração continua para ficar salva
        }
      };
      try {
        for (let step = first; !step.done; step = await events.next()) {
          const event = step.value;
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') send(event.delta.text);
        }
        const message = await stream.finalMessage();
        const content = message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim();
        console.log('strategy', JSON.stringify({ model: message.model, stop: message.stop_reason, in: message.usage.input_tokens, out: message.usage.output_tokens }));
        if (message.stop_reason === 'end_turn' && content) {
          const { error } = await admin.from('strategies').insert({ user_id: user.id, draft_key: key, draft: input, content, model: message.model });
          if (error) console.error('strategies insert', error.message);
        }
      } catch (err) {
        console.error('stream', err);
      } finally {
        if (open) controller.close();
      }
    },
  });
  return text(body, 'miss');
});
