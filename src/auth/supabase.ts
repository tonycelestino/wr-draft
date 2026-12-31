import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/** null enquanto o projeto do Supabase não estiver configurado (.env). */
export const supabase = url && key ? createClient(url, key) : null;

/** Endereço do app sem query nem hash: destino dos links de e-mail e do OAuth. */
export const appUrl = () => window.location.origin + window.location.pathname;
