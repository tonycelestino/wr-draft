import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/** null enquanto o projeto do Supabase não estiver configurado (.env). */
export const supabase = url && key ? createClient(url, key) : null;

/** Endereço do app sem query nem hash: destino dos links de e-mail e do OAuth. */
export const appUrl = () => window.location.origin + window.location.pathname;

/** Endereço das funções do servidor e a chave publicável que elas exigem no cabeçalho. */
export const functionsUrl = url ? `${url}/functions/v1` : null;
export const publishableKey = key ?? null;

/**
 * O provedor está ligado no projeto? Sem essa checagem, um provedor desligado leva
 * o usuário a uma página de erro crua do servidor. Na dúvida (sem rede), deixa seguir.
 */
export async function providerEnabled(provider: string): Promise<boolean> {
  try {
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key ?? '' } });
    const settings = await res.json();
    return settings?.external?.[provider] !== false;
  } catch {
    return true;
  }
}
