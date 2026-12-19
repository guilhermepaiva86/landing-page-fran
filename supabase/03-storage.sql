-- Fase 3 — Fotos e vídeos dos imóveis no Storage (Fran Pereira Corretora)
-- Executar uma vez no Supabase: Dashboard → SQL Editor → colar e rodar.
-- Depende de 01-equipe.sql (função corretora_eh_equipe).
--
-- Bucket público para leitura (as fotos aparecem no site), mas só a equipe
-- envia, troca ou apaga arquivos. Caminho dos arquivos: <id do imóvel>/<arquivo>.

-- 1. Bucket: até 50 MB por arquivo (limite do plano gratuito), só imagens e MP4
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'corretora-imoveis', 'corretora-imoveis', true, 52428800,
  array['image/webp', 'image/jpeg', 'image/png', 'video/mp4']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 2. Políticas: a equipe lista, envia, troca e apaga arquivos deste bucket
drop policy if exists "corretora equipe le arquivos" on storage.objects;
create policy "corretora equipe le arquivos" on storage.objects
  for select to authenticated
  using (bucket_id = 'corretora-imoveis' and (select public.corretora_eh_equipe()));

drop policy if exists "corretora equipe envia arquivos" on storage.objects;
create policy "corretora equipe envia arquivos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'corretora-imoveis' and (select public.corretora_eh_equipe()));

drop policy if exists "corretora equipe troca arquivos" on storage.objects;
create policy "corretora equipe troca arquivos" on storage.objects
  for update to authenticated
  using (bucket_id = 'corretora-imoveis' and (select public.corretora_eh_equipe()))
  with check (bucket_id = 'corretora-imoveis' and (select public.corretora_eh_equipe()));

drop policy if exists "corretora equipe apaga arquivos" on storage.objects;
create policy "corretora equipe apaga arquivos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'corretora-imoveis' and (select public.corretora_eh_equipe()));

-- 3. Conferência: o bucket e as 4 políticas
select id, public, file_size_limit from storage.buckets where id = 'corretora-imoveis';
select policyname, cmd from pg_policies
where schemaname = 'storage' and tablename = 'objects' and policyname like 'corretora%'
order by policyname;
