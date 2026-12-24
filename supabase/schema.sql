-- Cole tudo no SQL Editor do Supabase e clique em Run. Pode rodar mais de uma vez.
create table if not exists public.registros (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  colecao text not null check (colecao in ('dias','metas','agenda','lanc','meses','conf')),
  id text not null check (length(id) <= 100),
  dados jsonb not null default '{}',
  atualizado timestamptz not null default now(),
  primary key (user_id, colecao, id)
);

-- Cada pessoa só lê e muda as próprias linhas.
alter table public.registros enable row level security;
drop policy if exists "somente a dona" on public.registros;
create policy "somente a dona" on public.registros for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.registros from anon;
grant select, insert, update, delete on public.registros to authenticated;

-- Junta só os campos alterados, para um aparelho não apagar o que o outro salvou.
create or replace function public.mesclar_registro(p_colecao text, p_id text, p_dados jsonb)
returns void language sql security invoker set search_path = '' as $$
  insert into public.registros (colecao, id, dados) values (p_colecao, p_id, p_dados)
  on conflict (user_id, colecao, id)
  do update set dados = public.registros.dados || excluded.dados, atualizado = now();
$$;
revoke all on function public.mesclar_registro(text, text, jsonb) from public, anon;
grant execute on function public.mesclar_registro(text, text, jsonb) to authenticated;

-- Atualização ao vivo entre celular e computador.
do $$ begin
  alter publication supabase_realtime add table public.registros;
exception when duplicate_object then null; end $$;
