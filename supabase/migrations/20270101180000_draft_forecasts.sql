-- A previsão da barra para cada draft, como estava antes da partida. Serve para conferir, com as partidas importadas,
-- se a barra acerta. Quem escreve é o próprio app, com a sessão do usuário (RLS).
create table public.draft_forecasts (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  patch text check (char_length(patch) <= 20),
  rank text not null check (rank in ('diamond', 'master', 'challenger', 'peak')),
  -- A versão das réguas da barra (BAR_VERSION): previsões de versões diferentes não se misturam na conferência.
  version int not null check (version between 1 and 1000),
  -- Pontos do time do usuário, de 0 a 100.
  points numeric(4, 1) not null check (points between 0 and 100),
  lane text not null check (lane in ('top', 'jungle', 'mid', 'adc', 'support')),
  pick text not null check (char_length(pick) <= 40),
  -- Os dois times, com a rota de cada campeão e se ela foi confirmada ou estimada.
  draft jsonb not null check (pg_column_size(draft) < 4000),
  created_at timestamptz not null default now()
);

create index draft_forecasts_user_created on public.draft_forecasts (user_id, created_at desc);

alter table public.draft_forecasts enable row level security;

create policy "draft_forecasts_select_own" on public.draft_forecasts for select to authenticated using ((select auth.uid()) = user_id);
create policy "draft_forecasts_insert_own" on public.draft_forecasts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "draft_forecasts_update_own" on public.draft_forecasts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.draft_forecasts from anon, authenticated;
grant select, insert, update on public.draft_forecasts to authenticated;
