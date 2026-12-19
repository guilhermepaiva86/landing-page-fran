-- Fase 2 — Imóveis e proprietários (Fran Pereira Corretora)
-- Executar uma vez no Supabase: Dashboard → SQL Editor → colar e rodar.
-- Depende de 01-equipe.sql (função corretora_eh_equipe).
--
-- Projeto compartilhado com o leitor-faturas: tudo aqui usa o prefixo
-- "corretora_" e nada do leitor-faturas é alterado.
--
-- Acesso:
--   corretora_proprietarios ......... só a equipe (dados pessoais, LGPD)
--   corretora_imoveis ............... só a equipe (endereço completo, proprietário)
--   corretora_imoveis_publicos (view) leitura pública, só campos de anúncio
--                                     dos imóveis publicados

-- 1. Proprietários -----------------------------------------------------------
create table if not exists public.corretora_proprietarios (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null check (length(btrim(nome)) between 2 and 120),
  telefone      text check (length(telefone) <= 20),
  email         text check (email = lower(email) and length(email) <= 120),
  observacoes   text check (length(observacoes) <= 2000),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid()
);

-- 2. Imóveis -----------------------------------------------------------------
create table if not exists public.corretora_imoveis (
  id              uuid primary key default gen_random_uuid(),
  codigo          text not null unique check (codigo = upper(codigo) and length(codigo) <= 20),
  slug            text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 100),
  situacao        text not null default 'rascunho'
                  check (situacao in ('rascunho', 'publicado', 'vendido')),
  -- Caminho da página HTML fixa (imóveis antigos). Vazio = usa a página-modelo.
  pagina_fixa     text,
  titulo          text not null check (length(titulo) <= 90),
  tipo            text check (tipo in ('casa', 'apartamento', 'terreno', 'sala-comercial')),
  finalidade      text check (finalidade in ('venda', 'aluguel')),
  localizacao     text,
  preco           numeric(14, 2),
  condominio      numeric(12, 2),
  iptu            numeric(12, 2),
  -- Endereço completo: nunca vai para a view pública
  cep             text,
  rua             text,
  numero          text,
  bairro          text,
  cidade          text,
  uf              text,
  -- { areaConstruida, areaTotal, dimensoes, quartos, suites, banheiros,
  --   vagas, vagasCobertas, pavimentos, pavimentosObs }
  caracteristicas jsonb not null default '{}'::jsonb,
  descricao       text,
  diferenciais    jsonb not null default '[]'::jsonb,  -- ["texto", ...]
  entorno         jsonb not null default '[]'::jsonb,  -- [{ "tempo": "", "local": "" }, ...]
  mapa_url        text,
  -- [{ "caminho": "<id>/<arquivo>.webp", "legenda": "", "alt": "" }, ...] — a 1ª é a capa
  fotos           jsonb not null default '[]'::jsonb,
  video_caminho   text,                                -- "<id>/<arquivo>.mp4" no Storage
  proprietario_id uuid references public.corretora_proprietarios (id) on delete set null,
  publicado_em    timestamptz,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  criado_por      uuid default auth.uid()
);
create index if not exists corretora_imoveis_proprietario_idx
  on public.corretora_imoveis (proprietario_id);

-- 3. Gatilhos: data de atualização, data da 1ª publicação e slug travado ----
create or replace function public.corretora_antes_de_salvar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();

  if tg_table_name = 'corretora_imoveis' then
    if new.situacao = 'publicado' and new.publicado_em is null then
      new.publicado_em := now();
    end if;
    -- Depois de publicado, o endereço da página não muda (links compartilhados)
    if tg_op = 'UPDATE' and old.publicado_em is not null and new.slug <> old.slug then
      raise exception 'O slug não pode mudar depois que o imóvel foi publicado.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists corretora_proprietarios_antes_de_salvar on public.corretora_proprietarios;
create trigger corretora_proprietarios_antes_de_salvar
  before insert or update on public.corretora_proprietarios
  for each row execute function public.corretora_antes_de_salvar();

drop trigger if exists corretora_imoveis_antes_de_salvar on public.corretora_imoveis;
create trigger corretora_imoveis_antes_de_salvar
  before insert or update on public.corretora_imoveis
  for each row execute function public.corretora_antes_de_salvar();

-- 4. RLS: só a equipe lê e escreve nas tabelas -------------------------------
alter table public.corretora_proprietarios enable row level security;
alter table public.corretora_imoveis enable row level security;

revoke all on public.corretora_proprietarios from anon;
revoke all on public.corretora_imoveis from anon;

drop policy if exists "equipe acessa proprietarios" on public.corretora_proprietarios;
create policy "equipe acessa proprietarios" on public.corretora_proprietarios
  for all to authenticated
  using ((select public.corretora_eh_equipe()))
  with check ((select public.corretora_eh_equipe()));

drop policy if exists "equipe acessa imoveis" on public.corretora_imoveis;
create policy "equipe acessa imoveis" on public.corretora_imoveis
  for all to authenticated
  using ((select public.corretora_eh_equipe()))
  with check ((select public.corretora_eh_equipe()));

-- 5. View pública: só campos de anúncio dos imóveis publicados ---------------
-- Roda com as permissões do dono (security_invoker = false), de propósito:
-- o visitante não tem acesso à tabela, só a estas colunas e a estas linhas.
-- (O "Security Advisor" do Supabase avisa sobre isso; neste caso é intencional.)
-- Os imóveis de página fixa ficam de fora: eles já estão no HTML do site.
drop view if exists public.corretora_imoveis_publicos;
create view public.corretora_imoveis_publicos
with (security_invoker = false) as
select
  slug, codigo, titulo, tipo, finalidade, localizacao, bairro, cidade, uf,
  preco, condominio, iptu, caracteristicas, descricao, diferenciais, entorno,
  mapa_url, fotos, video_caminho, publicado_em, atualizado_em
from public.corretora_imoveis
where situacao = 'publicado' and pagina_fixa is null;

revoke all on public.corretora_imoveis_publicos from anon, authenticated;
grant select on public.corretora_imoveis_publicos to anon, authenticated;

-- 6. Os 3 imóveis com página fixa (sem dados pessoais) ------------------------
insert into public.corretora_imoveis
  (codigo, slug, situacao, pagina_fixa, titulo, tipo, finalidade, preco, bairro, cidade, uf)
values
  ('FP-001', 'lote-real-park-ii-vila-oliveira', 'publicado',
   'imoveis/lote-real-park-ii-vila-oliveira.html',
   'Lote no Real Park II', 'terreno', 'venda', 450000, 'Vila Oliveira', 'Mogi das Cruzes', 'SP'),
  ('FP-002', 'casa-condominio-vila-oliveira-3-suites', 'publicado',
   'imoveis/casa-condominio-vila-oliveira-3-suites.html',
   'Casa em Condomínio Fechado', 'casa', 'venda', 1240000, 'Vila Oliveira', 'Mogi das Cruzes', 'SP'),
  ('FP-003', 'casa-real-park-vila-oliveira', 'publicado',
   'imoveis/casa-real-park-vila-oliveira.html',
   'Casa no Real Park Vila Oliveira', 'casa', 'venda', 1700000, 'Vila Oliveira', 'Mogi das Cruzes', 'SP')
on conflict (codigo) do nothing;

-- 7. Conferência ------------------------------------------------------------
select codigo, slug, situacao, pagina_fixa is not null as pagina_fixa
from public.corretora_imoveis order by codigo;
