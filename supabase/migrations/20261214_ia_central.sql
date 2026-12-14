-- Camada central de IA (multimodelo): provedores, configuração por app, histórico e cofre de chaves.
-- Tudo aqui é lido e escrito só pela função ia-central (service role). O navegador nunca vê chaves.

create table if not exists public.ia_provedores (
  id            text primary key check (id ~ '^[a-z0-9][a-z0-9_-]{1,29}$'),
  nome          text not null,
  adaptador     text not null check (adaptador in ('anthropic','meta','openai')),
  base_url      text not null check (base_url ~ '^https://'),
  modelo        text not null,
  env_chave     text check (env_chave is null or (env_chave ~ '^[A-Z][A-Z0-9_]{2,60}$' and env_chave !~ '^SUPABASE')),
  recursos      jsonb not null default '{}'::jsonb,
  limite_dia    integer check (limite_dia is null or limite_dia > 0),
  ativo         boolean not null default true,
  ordem         integer not null default 100,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.ia_config (
  app            text primary key check (app in ('gestor','controle')),
  principal      text references public.ia_provedores(id) on update cascade,
  secundario     text references public.ia_provedores(id) on update cascade,
  fallback       boolean not null default false,
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid
);

create table if not exists public.ia_requisicoes (
  id             bigserial primary key,
  em             timestamptz not null default now(),
  user_id        uuid,
  app            text,
  tipo           text not null default 'chat',
  provedor       text,
  modelo         text,
  ok             boolean not null,
  codigo         text,
  erro           text,
  ms             integer,
  tokens_entrada integer,
  tokens_saida   integer,
  substituiu     text
);
create index if not exists ia_requisicoes_em on public.ia_requisicoes (em desc);
create index if not exists ia_requisicoes_prov_em on public.ia_requisicoes (provedor, em desc);

alter table public.ia_provedores  enable row level security;
alter table public.ia_config      enable row level security;
alter table public.ia_requisicoes enable row level security;
revoke all on public.ia_provedores, public.ia_config, public.ia_requisicoes from anon, authenticated;
revoke all on sequence public.ia_requisicoes_id_seq from anon, authenticated;

-- Cofre de chaves (Supabase Vault). Só o service role executa.
create or replace function public.ia_chave_ler(p_id text) returns text
language sql security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'ia_chave_' || p_id limit 1
$$;

create or replace function public.ia_chave_existe(p_ids text[]) returns text[]
language sql security definer set search_path = '' as $$
  select coalesce(array_agg(substr(name, 10)), '{}') from vault.secrets where name = any (select 'ia_chave_' || x from unnest(p_ids) x)
$$;

create or replace function public.ia_chave_salvar(p_id text, p_chave text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from vault.secrets where name = 'ia_chave_' || p_id;
  if coalesce(btrim(p_chave), '') = '' then
    if v_id is not null then delete from vault.secrets where id = v_id; end if;
  elsif v_id is null then
    perform vault.create_secret(btrim(p_chave), 'ia_chave_' || p_id, 'Chave de API do provedor de IA ' || p_id);
  else
    perform vault.update_secret(v_id, btrim(p_chave));
  end if;
end $$;

revoke execute on function public.ia_chave_ler(text), public.ia_chave_existe(text[]), public.ia_chave_salvar(text, text) from public, anon, authenticated;
grant execute on function public.ia_chave_ler(text), public.ia_chave_existe(text[]), public.ia_chave_salvar(text, text) to service_role;

-- Provedores iniciais. As chaves que já existem nos segredos das funções continuam valendo.
insert into public.ia_provedores (id, nome, adaptador, base_url, modelo, env_chave, recursos, ordem) values
  ('claude', 'Claude (Anthropic)', 'anthropic', 'https://api.anthropic.com', 'claude-sonnet-5-5', 'ANTHROPIC_API_KEY', '{"web":true,"pdf":true,"imagem":true}', 1),
  ('muse',   'Muse Spark (Meta)',  'meta',      'https://api.meta.ai',       'muse-spark-1.3',    'META_API_KEY',      '{"web":false,"pdf":true,"imagem":true}', 2)
on conflict (id) do nothing;

insert into public.ia_config (app, principal, secundario, fallback) values
  ('gestor',   'claude', 'muse', false),
  ('controle', 'claude', 'muse', false)
on conflict (app) do nothing;
