-- Pool de favoritos por rota e estratégias geradas por IA.
-- Já aplicada no projeto wr-draft; este arquivo é o registro versionado.

create table public.lane_pools (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lane text not null check (lane in ('top', 'jungle', 'mid', 'adc', 'support')),
  champions text[] not null check (cardinality(champions) between 1 and 3),
  updated_at timestamptz not null default now(),
  primary key (user_id, lane)
);

alter table public.lane_pools enable row level security;

create policy "lane_pools_select_own" on public.lane_pools for select to authenticated using ((select auth.uid()) = user_id);
create policy "lane_pools_insert_own" on public.lane_pools for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "lane_pools_update_own" on public.lane_pools for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "lane_pools_delete_own" on public.lane_pools for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.lane_pools from anon;
grant select, insert, update, delete on public.lane_pools to authenticated;

-- Só a função "strategy" (service role) escreve aqui; o usuário apenas lê as próprias.
create table public.strategies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  draft_key text not null,
  draft jsonb not null,
  content text not null,
  model text not null,
  created_at timestamptz not null default now()
);

create index strategies_user_created on public.strategies (user_id, created_at desc);
create index strategies_user_key on public.strategies (user_id, draft_key);

alter table public.strategies enable row level security;

create policy "strategies_select_own" on public.strategies for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.strategies from anon, authenticated;
grant select on public.strategies to authenticated;
