-- ATENÇÃO: APAGA todas as mensagens, alertas, configurações e auditoria da MUSE CENTRAL. Não tem volta.
-- Tarefas e contatos já criados a partir de alertas ficam em docs (são do Gestor). Pode rodar mais de uma vez.
do $$
declare f regprocedure;
begin
  if to_regclass('cron.job') is not null then perform cron.unschedule(jobid) from cron.job where jobname = 'muse-limpar'; end if;
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'muse_alertas') then
    alter publication supabase_realtime drop table public.muse_alertas;
  end if;
  drop table if exists public.muse_entregas, public.muse_alerta_hist, public.muse_alertas, public.muse_eventos, public.muse_conversas, public.muse_contas, public.muse_auditoria, public.muse_uso cascade;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where p.proname like 'muse\_%' and n.nspname in ('public','app') loop
    execute format('drop function if exists %s cascade', f);
  end loop;
  drop table if exists public.muse_config cascade;
end $$;
