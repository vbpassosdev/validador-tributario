-- Execute em uma instância local de teste. Todas as alterações são revertidas.
begin;
insert into auth.users(id) values ('ba24f17c-b92f-4ee2-865f-8b48ac88b377'),('879bb3d3-e44b-4181-afe9-54d97e2a9c86');
set local role authenticated;
select set_config('request.jwt.claim.sub','ba24f17c-b92f-4ee2-865f-8b48ac88b377',true);
insert into public.rtc_empresas (nome) values ('Empresa SQL A'),('Empresa SQL B');
select set_config('test.empresa',(select id::text from public.rtc_empresas where nome='Empresa SQL A'),true);
insert into public.rtc_validacoes(empresa_id,id,resumo) values
 (current_setting('test.empresa')::uuid,'ada00000-0000-4000-8000-000000000001','{"id":"ada00000-0000-4000-8000-000000000001","time":1,"kind":"batch","counts":[1,2,3,0],"reasons":[],"reference":"2026-01-01","example":false}');
do $$
begin
 if (select count(*) from public.rtc_validacoes)<>1 then raise exception 'Leitura do titular falhou'; end if;
end $$;
select set_config('request.jwt.claim.sub','879bb3d3-e44b-4181-afe9-54d97e2a9c86',true);
do $$
begin
 if exists(select from public.rtc_empresas) or exists(select from public.rtc_validacoes) then raise exception 'Vazamento entre usuários'; end if;
 delete from public.rtc_validacoes where empresa_id=current_setting('test.empresa')::uuid;
 if found then raise exception 'Exclusão indevida'; end if;
 begin
  insert into public.rtc_validacoes(empresa_id,id,resumo) values
   (current_setting('test.empresa')::uuid,'ada00000-0000-4000-8000-000000000002','{"id":"ada00000-0000-4000-8000-000000000002","time":1,"kind":"batch","counts":[1,2,3,0],"reasons":[],"reference":"2026-01-01","example":false}');
  raise exception 'Gravação indevida';
 exception when insufficient_privilege then null;
 end;
end $$;
set local role anon;
do $$
begin
 begin
  perform 1 from public.rtc_validacoes;
  raise exception 'Acesso anônimo indevido';
 exception when insufficient_privilege then null;
 end;
end $$;
rollback;
