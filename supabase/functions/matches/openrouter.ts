// Uma chamada de texto pela OpenRouter. Sem SDK e sem nada do Deno, para os testes rodarem no Node.

export interface Answer {
  text: string;
  model: string;
  tokensIn: number;
  tokensOut: number;
  /** Em dólares, como a OpenRouter cobrou; null quando ela não informou. */
  cost: number | null;
}

/** Os modelos da OpenRouter têm a empresa no nome ("openai/…"); os da Anthropic, chamados direto, não. */
export const viaOpenRouter = (model: string) => model.includes('/');

/** Devolve a resposta completa ou lança um erro curto, sem a chave nem o pedido, que pode ir para o log. */
export async function askOpenRouter(key: string, model: string, system: string, prompt: string, maxTokens: number, timeoutMs: number): Promise<Answer> {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      // O esforço medido nos testes
      reasoning: { effort: 'low' },
      // Só provedores que não guardam o pedido para treinar modelos
      provider: { data_collection: 'deny' },
      messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`openrouter ${res.status}`);
  const body = await res.json();
  // Falha do provedor pode vir com status 200 e o erro no corpo
  if (body?.error) throw new Error(`openrouter ${body.error.code ?? 'erro'}`);
  const choice = body?.choices?.[0];
  const text = typeof choice?.message?.content === 'string' ? choice.message.content.trim() : '';
  if (choice?.finish_reason !== 'stop' || !text) throw new Error(`openrouter: resposta interrompida (${choice?.finish_reason ?? 'vazia'})`);
  const usage = body.usage ?? {};
  return { text, model: body.model ?? model, tokensIn: usage.prompt_tokens ?? 0, tokensOut: usage.completion_tokens ?? 0, cost: typeof usage.cost === 'number' ? usage.cost : null };
}
