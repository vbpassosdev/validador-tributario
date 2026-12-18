-- Um usuário pode gerenciar várias empresas. O nome não concede acesso.
create table public.rtc_empresas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null check (nome = btrim(nome) and char_length(nome) between 1 and 100),
  criada_em timestamptz not null default now()
);
create unique index rtc_empresa_nome on public.rtc_empresas(usuario_id, lower(nome));

create table public.rtc_validacoes (
  empresa_id uuid not null references public.rtc_empresas(id) on delete cascade,
  id uuid not null,
  resumo jsonb not null,
  gravado_em timestamptz not null default now(),
  primary key (empresa_id, id),
  constraint rtc_resumo_valido check (
    jsonb_typeof(resumo)='object' and
    resumo ?& array['id','time','kind','example','counts','reference'] and
    (resumo - array['id','time','kind','example','counts','reference','version','base','reasons','simulated','totals','fields'])='{}'::jsonb and
    resumo->>'id'=id::text and jsonb_typeof(resumo->'id')='string' and
    jsonb_typeof(resumo->'time')='number' and jsonb_typeof(resumo->'example')='boolean' and
    jsonb_typeof(resumo->'reference')='string' and
    jsonb_typeof(resumo->'kind')='string' and
    jsonb_typeof(resumo->'counts')='array' and
    ((resumo->>'kind'='batch' and jsonb_array_length(resumo->'counts')=4 and resumo ? 'reasons')
     or (resumo->>'kind'='xml' and jsonb_array_length(resumo->'counts')=3 and resumo ?& array['fields','totals'])) and
    octet_length(resumo::text) <= 65536
  )
);
alter table public.rtc_empresas enable row level security;
alter table public.rtc_validacoes enable row level security;
revoke all on public.rtc_empresas, public.rtc_validacoes from public, anon, authenticated;
grant select, insert (nome) on public.rtc_empresas to authenticated;
grant select, delete, insert (empresa_id,id,resumo) on public.rtc_validacoes to authenticated;

create policy empresas_visiveis on public.rtc_empresas for select to authenticated
 using (usuario_id = (select auth.uid()));
create policy criar_empresa on public.rtc_empresas for insert to authenticated
 with check (usuario_id = (select auth.uid()));
create policy historico_da_empresa on public.rtc_validacoes for all to authenticated
 using (empresa_id in (select id from public.rtc_empresas where usuario_id=(select auth.uid())))
 with check (empresa_id in (select id from public.rtc_empresas where usuario_id=(select auth.uid())));

