-- Imitação mínima da produção para o teste: papéis, privilégios padrão, orgs, membros, docs, historico e funções app.* (copiadas da produção).
create role postgres login createrole createdb; create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema app; create schema extensions; create schema cron;
create extension unaccent schema extensions; create extension pgcrypto schema extensions;
grant usage on schema public, extensions to anon, authenticated, service_role, postgres; grant create on schema public to postgres; grant create on database muse to postgres;
alter schema app owner to postgres; alter schema cron owner to postgres;
grant usage on schema app to authenticated; grant usage on schema auth to anon, authenticated, service_role, postgres;
create function auth.uid() returns uuid language sql stable as $$ select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub', '')::uuid $$;
create table auth.users(id uuid primary key); grant select, references on auth.users to postgres;
create publication supabase_realtime; alter publication supabase_realtime owner to postgres;
set role postgres;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on sequences to authenticated, service_role;
alter default privileges in schema public grant execute on functions to authenticated, service_role;
-- pg_cron não existe no Postgres do teste: só o que a migração usa
create table cron.job(jobid bigint generated always as identity, jobname text unique, schedule text, command text);
create function cron.schedule(text, text, text) returns bigint language sql as $$ insert into cron.job(jobname, schedule, command) values ($1, $2, $3) on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
create function cron.unschedule(bigint) returns boolean language sql as $$ delete from cron.job where jobid = $1 returning true $$;
create table public.orgs(id uuid primary key default gen_random_uuid(), nome text not null);
create table public.membros(user_id uuid primary key, org_id uuid not null references public.orgs(id) on delete cascade, nome text not null, email text not null default '', papel text not null check (papel in ('colaborador','gestor','diretoria')), ativo boolean not null default true, dono boolean not null default false);
create table public.membros_ctl(like public.membros including all);
create table public.operacionais(id uuid primary key default gen_random_uuid(), app text not null, org_id uuid not null, user_id uuid not null, nome text not null default '', ativo boolean not null default true);
create table public.docs(org_id uuid not null references public.orgs(id) on delete cascade, col text not null, id text not null, data jsonb not null default '{}', criado_por uuid, criado_em timestamptz not null default now(), atualizado_por uuid, atualizado_em timestamptz not null default now(), primary key (org_id, col, id));
create table public.historico(id bigint generated always as identity primary key, org_id uuid not null, col text not null, doc_id text not null, acao text not null check (acao in ('criou','alterou','excluiu')), usuario uuid, usuario_nome text, em timestamptz not null default now(), mudancas jsonb not null default '{}', titulo text);
alter table public.docs enable row level security; alter table public.membros enable row level security; alter table public.membros_ctl enable row level security; alter table public.operacionais enable row level security; alter table public.historico enable row level security; alter table public.orgs enable row level security;
create function app.ctx_ctl() returns boolean language sql stable set search_path to '' as $$ select coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-app', '') = 'controle' $$;
create function app.minha_org() returns uuid language sql stable security definer set search_path to 'public', 'app' as $$
  select case when app.ctx_ctl() then (select org_id from public.membros_ctl where user_id = auth.uid() and ativo) else (select org_id from public.membros where user_id = auth.uid() and ativo) end $$;
create function app.e_gestor() returns boolean language sql stable security definer set search_path to 'public', 'app' as $$
  select coalesce(case when app.ctx_ctl() then (select papel in ('gestor','diretoria') from public.membros_ctl where user_id = auth.uid() and ativo) else (select papel in ('gestor','diretoria') from public.membros where user_id = auth.uid() and ativo) end, false) $$;
create function app.e_total() returns boolean language sql stable security definer set search_path to 'public', 'app' as $$
  select coalesce(case when app.ctx_ctl() then (select papel = 'diretoria' or dono from public.membros_ctl where user_id = auth.uid() and ativo) else (select papel = 'diretoria' or dono from public.membros where user_id = auth.uid() and ativo) end, false) $$;
create function app.meu_nome() returns text language sql stable security definer set search_path to 'public', 'app' as $$
  select case when app.ctx_ctl() then (select nome from public.membros_ctl where user_id = auth.uid() and ativo) else (select nome from public.membros where user_id = auth.uid() and ativo) end $$;
create function app.e_operacional() returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.operacionais where user_id = auth.uid()) and not exists (select 1 from public.membros where user_id = auth.uid() and ativo) and not exists (select 1 from public.membros_ctl where user_id = auth.uid() and ativo) $$;
create function app.norm(t text) returns text language sql immutable set search_path to 'public', 'extensions' as $$ select lower(trim(extensions.unaccent(coalesce(t,'')))) $$;
create function app.registrar_historico() returns trigger language plpgsql security definer set search_path to 'public', 'app' as $$
declare mud jsonb := '{}'::jsonb; k text; r public.docs; nomeu text;
begin
  if auth.uid() is null then return null; end if;
  r := coalesce(new, old);
  select nome into nomeu from membros where user_id = auth.uid();
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(old.data) union select jsonb_object_keys(new.data) loop
      if k not in ('hist','atualizadoEm','alertas') and (old.data->k) is distinct from (new.data->k) then mud := mud || jsonb_build_object(k, jsonb_build_object('de', old.data->k, 'para', new.data->k)); end if;
    end loop;
    if mud = '{}'::jsonb then return null; end if;
  end if;
  insert into historico(org_id, col, doc_id, acao, usuario, usuario_nome, mudancas, titulo) values (r.org_id, r.col, r.id, case tg_op when 'INSERT' then 'criou' when 'UPDATE' then 'alterou' else 'excluiu' end, auth.uid(), coalesce(nomeu, 'Sistema'),
    case when tg_op = 'DELETE' then jsonb_build_object('registro', old.data - 'hist') else mud end, coalesce(r.data->>'titulo', r.data->>'fantasia', r.data->>'razao', r.data->>'destino', r.data->>'nome'));
  return null;
end $$;
create trigger registrar_historico after insert or delete or update on public.docs for each row execute function app.registrar_historico();
alter publication supabase_realtime owner to postgres;
reset role;
