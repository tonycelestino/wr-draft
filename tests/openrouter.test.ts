import { afterEach, describe, expect, it, vi } from 'vitest';
import { askOpenRouter, viaOpenRouter } from '../supabase/functions/matches/openrouter';

const answer = (body: unknown, status = 200) => {
  const f = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', f);
  return f;
};
const ok = { model: 'openai/gpt-6.1-terra-20261026', choices: [{ finish_reason: 'stop', message: { content: ' Observações: … ' } }], usage: { prompt_tokens: 2080, completion_tokens: 235, cost: 0.0013 } };
const ask = (ms = 1000) => askOpenRouter('segredo', 'openai/gpt-6.1-terra', 'sistema', 'pedido', 4000, ms);
afterEach(() => vi.unstubAllGlobals());

describe('análise pela OpenRouter', () => {
  it('só vai pela OpenRouter o modelo com a empresa no nome', () => {
    expect(viaOpenRouter('openai/gpt-6.1-terra')).toBe(true);
    expect(viaOpenRouter('claude-sonnet-5-6')).toBe(false);
  });
  it('pede esforço baixo, recusa provedor que guarda dados e devolve texto, uso e custo', async () => {
    const f = answer(ok);
    expect(await ask()).toEqual({ text: 'Observações: …', model: 'openai/gpt-6.1-terra-20261026', tokensIn: 2080, tokensOut: 235, cost: 0.0013 });
    const init = f.mock.calls[0][1];
    expect(init.headers).toMatchObject({ Authorization: 'Bearer segredo' });
    expect(JSON.parse(String(init.body))).toMatchObject({ model: 'openai/gpt-6.1-terra', max_tokens: 4000, reasoning: { effort: 'low' }, provider: { data_collection: 'deny' } });
  });
  it('status de erro, erro no corpo, texto cortado e texto vazio viram exceção, sem a chave na mensagem', async () => {
    answer({ error: { message: 'segredo' } }, 402);
    await expect(ask()).rejects.toThrow(/^openrouter 402$/);
    answer({ error: { code: 502, message: 'segredo' } });
    await expect(ask()).rejects.toThrow(/^openrouter 502$/);
    answer({ ...ok, choices: [{ finish_reason: 'length', message: { content: 'Observ' } }] });
    await expect(ask()).rejects.toThrow('interrompida (length)');
    answer({ ...ok, choices: [{ finish_reason: 'stop', message: { content: null } }] });
    await expect(ask()).rejects.toThrow('interrompida');
  });
  it('desiste quando passa do tempo', async () => {
    vi.stubGlobal('fetch', (_: string, init: RequestInit) => new Promise((_ok, no) => init.signal!.addEventListener('abort', () => no(init.signal!.reason))));
    await expect(ask(20)).rejects.toThrow();
  });
});
