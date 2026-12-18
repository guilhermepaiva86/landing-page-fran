-- Fase 0 — Equipe autorizada da área logada (Fran Pereira Corretora)
-- Executar uma vez no Supabase: Dashboard → SQL Editor → colar e rodar.
--
-- O projeto do Supabase é compartilhado com o leitor-faturas. Tudo o que é da
-- corretora usa o prefixo "corretora_" para não se misturar com as tabelas
-- dele (lancamentos, usuarios_permitidos, ...). Este arquivo não altera nada
-- do leitor-faturas.
--
-- Os e-mails autorizados ficam na tabela abaixo, e NÃO neste arquivo (o
-- repositório é público). Para liberar alguém, rode no SQL Editor:
--   insert into public.corretora_equipe (email) values ('pessoa@exemplo.com');
-- e crie o usuário em Authentication → Users → Add user → Create new user.

-- 1. Lista de e-mails da equipe (invisível pela API: RLS ligado e sem políticas)
create table if not exists public.corretora_equipe (
  email text primary key check (email = lower(email)),
  criado_em timestamptz not null default now()
);
alter table public.corretora_equipe enable row level security;
revoke all on public.corretora_equipe from anon, authenticated;

-- 2. Função que diz se o usuário logado faz parte da equipe.
--    Usada nas políticas de RLS das próximas tabelas e, pelo site, para
--    decidir se mostra os menus da área logada.
create or replace function public.corretora_eh_equipe()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.corretora_equipe
    where email = lower(auth.jwt() ->> 'email')
  );
$$;
revoke execute on function public.corretora_eh_equipe() from public, anon;
grant execute on function public.corretora_eh_equipe() to authenticated;

-- 3. Conferência: deve retornar a tabela com RLS ligado e a função
select 'tabela' as objeto, relname as nome, relrowsecurity as rls_ligado
from pg_class where oid = 'public.corretora_equipe'::regclass
union all
select 'função', proname, null
from pg_proc where proname = 'corretora_eh_equipe';
