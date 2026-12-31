// Excluir a própria conta. Apagar o usuário exige a service role, que só existe aqui; as tabelas
// (favoritos, estratégias, partidas e o registro das chamadas de IA) saem junto, por "on delete cascade".
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@^2.121.0';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'method' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const { data: auth } = await admin.auth.getUser(token);
  const user = auth?.user;
  if (!user) return json(401, { error: 'auth' });

  // A palavra que a pessoa digitou na tela vem junto: um pedido solto não apaga nada
  const body = await req.json().catch(() => null);
  if (body?.confirm !== 'EXCLUIR') return json(400, { error: 'input' });

  // Só a própria conta: o id vem da sessão, nunca do pedido
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    console.error('account delete', error.message);
    return json(503, { error: 'storage' });
  }
  return json(200, { deleted: true });
});
