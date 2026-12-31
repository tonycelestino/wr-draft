-- Partidas importadas dos prints do jogo e o registro das chamadas de IA que as leram.

-- Uma linha por partida do usuário. Quem escreve é o próprio app, com a sessão do usuário (RLS);
-- a função "matches" (service role) só preenche a análise.
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Identifica a partida pelos números: detalhe = hash do placar; lista = data e placar do jogador.
  fingerprint text not null check (char_length(fingerprint) between 4 and 80),
  -- 'detail': veio dos prints de detalhe (tem `data`); 'list': veio da lista de histórico.
  source text not null check (source in ('detail', 'list')),
  -- Data e hora como o jogo mostra, sem fuso. Só a lista de histórico traz.
  played_at timestamp,
  result text not null check (result in ('win', 'loss', 'remake')),
  lane text check (lane in ('top', 'jungle', 'mid', 'adc', 'support')),
  champion text check (char_length(champion) <= 40),
  kills int not null check (kills between 0 and 99),
  deaths int not null check (deaths between 0 and 99),
  assists int not null check (assists between 0 and 99),
  gold int not null check (gold between 0 and 200000),
  badge text check (badge in ('mvp', 'svp')),
  -- A partida inteira (dez jogadores, itens, linha do tempo). Nunca guarda apelidos de jogadores.
  data jsonb check (data is null or pg_column_size(data) < 20000),
  analysis text check (char_length(analysis) <= 6000),
  analysis_model text,
  analyzed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, fingerprint)
);

create index matches_user_played on public.matches (user_id, played_at desc nulls last, created_at desc);

alter table public.matches enable row level security;

create policy "matches_select_own" on public.matches for select to authenticated using ((select auth.uid()) = user_id);
create policy "matches_insert_own" on public.matches for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "matches_update_own" on public.matches for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "matches_delete_own" on public.matches for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.matches from anon, authenticated;
grant select, delete on public.matches to authenticated;
-- A análise e quem a escreveu ficam fora: só a função preenche.
grant insert (id, user_id, fingerprint, source, played_at, result, lane, champion, kills, deaths, assists, gold, badge, data) on public.matches to authenticated;
grant update (fingerprint, source, played_at, result, lane, champion, kills, deaths, assists, gold, badge, data) on public.matches to authenticated;

-- Só a função "matches" (service role) escreve aqui; o usuário apenas lê as próprias, para ver o saldo do dia.
create table public.match_calls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('read', 'names', 'list', 'analysis')),
  model text not null,
  tokens_in int,
  tokens_out int,
  created_at timestamptz not null default now()
);

create index match_calls_user_kind_created on public.match_calls (user_id, kind, created_at desc);

alter table public.match_calls enable row level security;

create policy "match_calls_select_own" on public.match_calls for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.match_calls from anon, authenticated;
grant select on public.match_calls to authenticated;
