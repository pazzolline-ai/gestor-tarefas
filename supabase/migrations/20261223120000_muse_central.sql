-- MUSE CENTRAL: tabelas próprias (fora de docs, para o texto não ir parar no historico), regras de acesso e funções.
-- Pode rodar mais de uma vez. Só cria coisa nova: não altera nem apaga nada que já existe.
-- Desfazer: supabase/reverter/20261223120000_muse_central.sql
-- Testar:   bash supabase/testes/muse_central.sh (sobe um Postgres temporário; não toca na produção)

-- ===== Tabelas =====
create table if not exists public.muse_config (
  org_id uuid primary key references public.orgs(id) on delete cascade,
  ativo boolean not null default false,
  aceite_em timestamptz, aceite_por uuid,
  modo_conversas text not null default 'escolhidas' check (modo_conversas in ('escolhidas','todas')),
  nomes_mencao text[] not null default '{}',
  escritorio text not null default '',
  perfil_instagram text not null default '',
  retencao_dias int not null default 90 check (retencao_dias between 1 and 365),
  retencao_alerta_dias int not null default 365 check (retencao_alerta_dias between 30 and 1825),
  limite_dia int not null default 200 check (limite_dia between 1 and 5000),
  confianca_min numeric not null default 0.7 check (confianca_min between 0.5 and 0.95),
  silencio_inicio int check (silencio_inicio between 0 and 23),
  silencio_fim int check (silencio_fim between 0 and 23),
  quem_ve text not null default 'diretoria' check (quem_ve in ('diretoria','gestor')),
  pausada_ate timestamptz, ultimo_erro text, ultimo_ok timestamptz,
  coletor_em timestamptz, coletor_estado text check (coletor_estado in ('conectado','desconectado','qr','desligado')),
  atualizado_em timestamptz not null default now(), atualizado_por uuid,
  -- 'local': a IA roda no computador do escritório, sem custo. 'api': serviço pago da Meta, só com autorização registrada
  motor text not null default 'local' check (motor in ('local','api')),
  -- autorização separada para mandar mensagens à Meta: só vale enquanto o motor é 'api' e só para o que chegou depois dela
  aceite_meta_em timestamptz, aceite_meta_por uuid,
  conversas_em timestamptz not null default now(),
  -- modelo do Ollama do escritório; nunca um que rode na nuvem
  modelo_local text not null default 'qwen3.5:4b' constraint muse_config_modelo_local check (modelo_local ~ '^[a-z0-9][a-z0-9._-]{0,60}(:[A-Za-z0-9._-]{1,60})?$' and modelo_local !~* 'cloud'),
  -- ciência do risco de ler o WhatsApp pelo programa do PC (termos do WhatsApp, bloqueio do número): sem ela, nada do programa entra
  aceite_whats_em timestamptz, aceite_whats_por uuid,
  -- desde quando está como está: conectado, ou fora do ar (deslogado também é fora)
  coletor_desde timestamptz,
  constraint muse_config_aceite check (not ativo or aceite_em is not null),
  constraint muse_config_aceite_meta check (motor <> 'api' or aceite_meta_em is not null));

create table if not exists public.muse_contas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  plataforma text not null default 'instagram' check (plataforma in ('instagram','whatsapp')),
  externo_id text not null, nome text not null default '', ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (plataforma, externo_id));

create table if not exists public.muse_conversas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  plataforma text not null check (plataforma in ('whatsapp','instagram')),
  externo_id text not null, titulo text not null default '',
  tipo text not null default 'desconhecido' check (tipo in ('grupo','individual','publicacao','desconhecido')),
  situacao text not null default 'ligada' check (situacao in ('ligada','bloqueada')),
  telefone text, empresa_id text,
  vinculo text check (vinculo in ('manual','telefone','grupo','nome')),
  vinculo_pontos int, candidatas text[] not null default '{}', empresa_confirmada boolean not null default false,
  tipo_contato text not null default 'cliente' check (tipo_contato in ('cliente','equipe','outro')),
  ultima_em timestamptz, autorizado_por uuid, autorizado_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (org_id, plataforma, externo_id), unique (org_id, id));

create table if not exists public.muse_eventos (
  id bigint generated always as identity primary key,
  org_id uuid not null, conversa_id uuid not null, chave text not null,
  autor text not null default '', texto text not null check (length(texto) <= 8000),
  recebido_em timestamptz not null, criado_em timestamptz not null default now(),
  estado text not null default 'fila' check (estado in ('fila','processando','concluido','erro','descartado')),
  tentativas int not null default 0, proxima_em timestamptz, reservado_ate timestamptz, reserva uuid,
  erro_codigo text, extra jsonb not null default '{}'::jsonb,
  -- alertas abertos na ordem em que foram mostrados à IA (A1, A2…) e o modelo escolhido: a resposta do computador chega minutos depois e os dois podem ter mudado
  reserva_abertos uuid[] not null default '{}', reserva_modelo text, corrigido boolean not null default false,
  unique (org_id, chave), unique (org_id, id),
  foreign key (org_id, conversa_id) references public.muse_conversas(org_id, id) on delete cascade);

create table if not exists public.muse_alertas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null, conversa_id uuid not null,
  plataforma text not null check (plataforma in ('whatsapp','instagram')),
  categoria text not null check (categoria in ('mencao','alvara','honorario','duvida')),
  assunto text not null default 'outro' check (assunto ~ '^[a-z0-9_]{1,60}$'),
  possivel text check (possivel in ('mencao','alvara','honorario')),
  prioridade text not null default 'normal' check (prioridade in ('baixa','normal','alta','urgente')),
  status text not null default 'novo' check (status in ('novo','pendente','em_andamento','resolvido','ignorado')),
  contato text not null default '', empresa_id text,
  empresa_origem text check (empresa_origem in ('manual','telefone','grupo','nome')),
  empresa_confirmada boolean not null default false, candidatas text[] not null default '{}',
  resumo text not null default '', providencia text not null default '', motivo text, prazo date, confianca numeric,
  mensagem text, mensagens int not null default 1, link text,
  -- cada trecho com a sua data ({em,t}), para a retenção apagar só o que venceu; mensagem é a junção deles
  trechos jsonb not null default '[]'::jsonb,
  -- já foi honorário em algum momento: nunca volta a falso (ver o gatilho)
  sensivel boolean not null default false,
  -- virou urgente com alguém já cuidando: avisa mesmo em andamento
  reavisar boolean not null default false,
  evento_id bigint, versao int not null default 1, aviso int not null default 1,
  tarefa_id text, contato_id text, modelo text,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now(),
  ultima_mensagem_em timestamptz not null default now(), resolvido_em timestamptz, resolvido_por uuid,
  unique (org_id, id),
  foreign key (org_id, conversa_id) references public.muse_conversas(org_id, id) on delete cascade,
  foreign key (org_id, evento_id) references public.muse_eventos(org_id, id) on delete set null (evento_id));

create table if not exists public.muse_alerta_hist (
  id bigint generated always as identity primary key,
  org_id uuid not null, alerta_id uuid not null,
  acao text not null, de text, para text, usuario uuid, nota text, em timestamptz not null default now(),
  foreign key (org_id, alerta_id) references public.muse_alertas(org_id, id) on delete cascade);

create table if not exists public.muse_entregas (
  org_id uuid not null, alerta_id uuid not null, usuario uuid not null,
  -- aviso, vezes e ultima_em contam só o que foi mostrado de verdade; a reserva é de quem está tentando mostrar agora
  aviso int not null default 0, vezes int not null default 0, ultima_em timestamptz, reservado_aviso int, reservado_ate timestamptz,
  primary key (alerta_id, usuario),
  foreign key (org_id, alerta_id) references public.muse_alertas(org_id, id) on delete cascade);

create table if not exists public.muse_auditoria (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.orgs(id) on delete cascade,
  usuario uuid, acao text not null, alvo_tipo text, alvo_id text,
  detalhe jsonb not null default '{}'::jsonb, em timestamptz not null default now());

create table if not exists public.muse_uso (
  org_id uuid not null references public.orgs(id) on delete cascade, dia date not null,
  chamadas int not null default 0, tokens_entrada bigint not null default 0, tokens_saida bigint not null default 0, ms bigint not null default 0,
  primary key (org_id, dia));

create index if not exists muse_contas_org on public.muse_contas (org_id);
create index if not exists muse_conversas_empresa on public.muse_conversas (org_id, empresa_id);
create index if not exists muse_eventos_conversa on public.muse_eventos (org_id, conversa_id, criado_em);
create index if not exists muse_eventos_chegada on public.muse_eventos (org_id, criado_em);
create index if not exists muse_eventos_recebido on public.muse_eventos (org_id, recebido_em);
create index if not exists muse_eventos_abertos on public.muse_eventos (org_id, estado) where estado <> 'concluido';
create index if not exists muse_eventos_reserva on public.muse_eventos (reserva) where reserva is not null;
create index if not exists muse_alertas_lista on public.muse_alertas (org_id, ultima_mensagem_em desc, id);
create index if not exists muse_alertas_status on public.muse_alertas (org_id, status);
create index if not exists muse_alertas_criado on public.muse_alertas (org_id, criado_em);
create index if not exists muse_alertas_conversa on public.muse_alertas (org_id, conversa_id, categoria);
create index if not exists muse_alertas_empresa on public.muse_alertas (org_id, empresa_id);
create index if not exists muse_alertas_evento on public.muse_alertas (org_id, evento_id);
create index if not exists muse_alerta_hist_alerta on public.muse_alerta_hist (org_id, alerta_id, em);
create index if not exists muse_entregas_alerta on public.muse_entregas (org_id, alerta_id);
create index if not exists muse_auditoria_em on public.muse_auditoria (org_id, em desc);

-- ===== Funções auxiliares (esquema app, fora da API) =====
create or replace function app.muse_pode() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(not app.e_operacional() and case
    when (select c.quem_ve from public.muse_config c where c.org_id = app.minha_org()) = 'gestor' then app.e_gestor()
    else app.e_total() end, false)
$$;

create or replace function app.muse_exige(p_total boolean) returns uuid language plpgsql stable security definer set search_path = '' as $$
declare o uuid := app.minha_org();
begin
  if o is null or not app.muse_pode() then raise exception 'Você não tem acesso à MUSE CENTRAL.' using errcode = '42501'; end if;
  if p_total and not app.e_total() then raise exception 'Somente a diretoria pode fazer isso.' using errcode = '42501'; end if;
  return o;
end $$;

create or replace function app.muse_dia() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create or replace function app.muse_agora() returns text language sql stable set search_path = '' as $$ select to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI') $$;

create or replace function app.muse_data(p text) returns date language plpgsql immutable set search_path = '' as $$
begin
  if p !~ '^\d{4}-\d\d-\d\d$' then return null; end if;
  return make_date(left(p,4)::int, substr(p,6,2)::int, right(p,2)::int);
exception when others then return null;
end $$;

create or replace function app.muse_momento(p text) returns timestamptz language plpgsql stable set search_path = '' as $$
begin return p::timestamptz; exception when others then return null; end $$;

create or replace function app.muse_empresa_ok(p_org uuid, p_empresa text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.docs where org_id = p_org and col = 'empresas' and id = p_empresa)
$$;

-- menções e publicações do Instagram: conectar a conta já é a escolha, não precisam ser ligadas uma a uma
create or replace function app.muse_publica(p_plataforma text, p_externo text) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_plataforma = 'instagram' and (p_externo = 'mencoes' or p_externo like 'pub:_%'), false)
$$;

-- busca sem acento; depois do unaccent a comparação "C" basta e custa menos que o app.norm.
-- o COST alto faz o Postgres ler do mais novo para o mais velho e parar quando a página enche, em vez de comparar tudo
create or replace function app.muse_acha(p_texto text, p_busca text) returns boolean language plpgsql immutable cost 2000 set search_path = '' as $$
begin return extensions.unaccent(p_texto) collate "C" ilike p_busca; end $$;

-- tarefa que ainda existe e não foi concluída
create or replace function app.muse_tarefa_viva(p_org uuid, p_id text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.docs where org_id = p_org and col = 'tarefas' and id = p_id and coalesce(data->>'status','') <> 'concluida')
$$;

create or replace function app.muse_auditar(p_org uuid, p_acao text, p_tipo text, p_id text, p_detalhe jsonb default '{}'::jsonb) returns void language sql security definer set search_path = '' as $$
  insert into public.muse_auditoria(org_id, usuario, acao, alvo_tipo, alvo_id, detalhe) values (p_org, auth.uid(), p_acao, p_tipo, p_id, coalesce(p_detalhe, '{}'::jsonb))
$$;

create or replace function app.muse_marcar(p_org uuid, p_alerta uuid, p_acao text, p_de text, p_para text, p_nota text default null) returns void language sql security definer set search_path = '' as $$
  insert into public.muse_alerta_hist(org_id, alerta_id, acao, de, para, usuario, nota) values (p_org, p_alerta, p_acao, p_de, p_para, auth.uid(), nullif(left(btrim(p_nota), 500), ''))
$$;

create or replace function app.muse_nome(p_org uuid, p_uid uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select nome from public.membros where user_id = p_uid and org_id = p_org), (select nome from public.membros_ctl where user_id = p_uid and org_id = p_org))
$$;

create or replace function app.muse_silencio(p_ini int, p_fim int) returns boolean language sql stable set search_path = '' as $$
  select coalesce(case when p_ini = p_fim then false when p_ini < p_fim then h >= p_ini and h < p_fim else h >= p_ini or h < p_fim end, false)
  from (select extract(hour from now() at time zone 'America/Sao_Paulo')::int h) x
$$;

create or replace function app.muse_sensivel() returns trigger language plpgsql set search_path = '' as $$
begin
  new.sensivel := new.sensivel or new.categoria = 'honorario' or coalesce(new.possivel = 'honorario', false);
  if tg_op = 'UPDATE' then new.sensivel := new.sensivel or old.sensivel; end if;
  return new;
end $$;
create or replace trigger muse_sensivel before insert or update on public.muse_alertas for each row execute function app.muse_sensivel();

-- os trechos ainda no prazo, do mais novo para trás até 8.000 letras
create or replace function app.muse_trechos(p jsonb, p_desde timestamptz) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(y.x order by y.em, y.n), '[]'::jsonb) from (
    select x, n, (x->>'em')::timestamptz em, sum(length(x->>'t') + 1) over (order by (x->>'em')::timestamptz desc, n desc) - 1 as soma
      from jsonb_array_elements(p) with ordinality u(x, n) where (x->>'em')::timestamptz >= p_desde) y where y.soma <= 8000
$$;
create or replace function app.muse_juntar(p jsonb) returns text language sql stable set search_path = '' as $$ select string_agg(x->>'t', E'\n' order by n) from jsonb_array_elements(p) with ordinality u(x, n) $$;

-- tira a empresa da conversa e dos alertas abertos; p_tudo inclui o vínculo feito à mão (empresa que não existe mais)
create or replace function app.muse_soltar(p_conversa uuid, p_tudo boolean) returns int language plpgsql security definer set search_path = '' as $$
declare c public.muse_conversas; n int;
begin
  select * into c from public.muse_conversas where id = p_conversa for no key update;
  if c.vinculo is distinct from 'manual' or (p_tudo and c.empresa_id is not null) then
    update public.muse_conversas set empresa_id = null, vinculo = null, vinculo_pontos = null, candidatas = '{}', empresa_confirmada = false where id = c.id;
  end if;
  with m as (
    update public.muse_alertas a set empresa_id = null, empresa_origem = null, empresa_confirmada = false, candidatas = '{}', versao = a.versao + 1, atualizado_em = now()
     where a.org_id = c.org_id and a.conversa_id = c.id and a.status in ('novo','pendente','em_andamento') and (a.empresa_id is not null or a.candidatas <> '{}')
       and case when p_tudo then a.empresa_id = c.empresa_id else a.empresa_origem is distinct from 'manual' end returning a.id
  ), h as (insert into public.muse_alerta_hist(org_id, alerta_id, acao, usuario) select c.org_id, m.id, 'empresa', auth.uid() from m returning 1)
  select count(*) into n from h;
  return n;
end $$;

-- a conversa travada, já sem a empresa que tiver sido apagada do cadastro
create or replace function app.muse_conferida(p_conversa uuid) returns public.muse_conversas language plpgsql security definer set search_path = '' as $$
declare c public.muse_conversas;
begin
  select * into c from public.muse_conversas where id = p_conversa for no key update;
  if c.empresa_id is not null and not app.muse_empresa_ok(c.org_id, c.empresa_id) then
    perform app.muse_soltar(c.id, true); select * into c from public.muse_conversas where id = p_conversa;
  end if;
  return c;
end $$;

-- ===== Funções da tela =====
create or replace function public.muse_estado() returns jsonb language plpgsql security definer set search_path = '' as $$
declare o uuid := app.minha_org();
begin
  if o is null or not app.muse_pode() then return jsonb_build_object('pode', false, 'pode_configurar', false); end if;
  insert into public.muse_config(org_id) values (o) on conflict do nothing;
  return jsonb_build_object('pode', true, 'pode_configurar', app.e_total(), 'agora', now(),
    'config', (select to_jsonb(c) - 'org_id' from public.muse_config c where c.org_id = o),
    'conversas_em', (select c.conversas_em from public.muse_config c where c.org_id = o),
    'contas', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'plataforma', k.plataforma, 'externo_id', k.externo_id, 'nome', k.nome, 'ativo', k.ativo) order by k.criado_em) from public.muse_contas k where k.org_id = o), '[]'::jsonb),
    'fila', (select count(*) from public.muse_eventos e where e.org_id = o and e.estado in ('fila','processando')),
    'fila_erro', (select count(*) from public.muse_eventos e where e.org_id = o and e.estado = 'erro'),
    'uso_hoje', coalesce((select u.chamadas from public.muse_uso u where u.org_id = o and u.dia = app.muse_dia()), 0));
end $$;

create or replace function public.muse_pulso(p_dias int default 7) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  o uuid := app.muse_exige(false); eu uuid := auth.uid(); quieto boolean; av jsonb; r jsonb; r2 jsonb;
  ini timestamptz := (app.muse_dia() - (least(greatest(coalesce(p_dias, 7), 1), 365) - 1))::timestamp at time zone 'America/Sao_Paulo';
begin
  -- tarefa concluída resolve o alerta; tarefa excluída devolve o alerta para pendente
  with alvo as (
    select a.id, a.status, d.id is null as sumiu from public.muse_alertas a
      left join public.docs d on d.org_id = a.org_id and d.col = 'tarefas' and d.id = a.tarefa_id
     where a.org_id = o and a.tarefa_id is not null and a.status in ('novo','pendente','em_andamento') and (d.id is null or d.data->>'status' = 'concluida')
     order by a.id for update of a skip locked
  ), mud as (
    update public.muse_alertas a set status = case when v.sumiu then 'pendente' else 'resolvido' end, tarefa_id = case when v.sumiu then null else a.tarefa_id end,
      resolvido_em = case when v.sumiu then null else now() end, resolvido_por = null, versao = a.versao + 1, atualizado_em = now()
      from alvo v where a.id = v.id returning a.id, v.status as de, a.status as para, v.sumiu
  ) insert into public.muse_alerta_hist(org_id, alerta_id, acao, de, para) select o, m.id, case when m.sumiu then 'tarefa_excluida' else 'tarefa_concluida' end, m.de, m.para from mud m;

  select app.muse_silencio(c.silencio_inicio, c.silencio_fim) into quieto from public.muse_config c where c.org_id = o;
  -- aqui só reserva por 60 segundos; quem conseguir mostrar chama muse_aviso_confirmar. Dois aparelhos ao mesmo tempo não reservam o mesmo aviso
  with cand as (
    select a.id, a.aviso, coalesce(e.aviso, 0) as lido, coalesce(e.vezes, 0) as vezes
      from public.muse_alertas a left join public.muse_entregas e on e.alerta_id = a.id and e.usuario = eu
     where a.org_id = o and (a.status in ('novo','pendente') or (a.status = 'em_andamento' and a.reavisar)) and (a.prioridade = 'urgente' or not coalesce(quieto, false))
       and (e.reservado_ate is null or e.reservado_ate <= now())
       and (coalesce(e.aviso, 0) < a.aviso or (a.status <> 'em_andamento' and e.vezes < 5 and now() >= e.ultima_em + case
             when a.prioridade = 'urgente' then case e.vezes when 1 then interval '30 minutes' when 2 then interval '2 hours' else interval '1 day' end
             when a.prioridade = 'alta' then case e.vezes when 1 then interval '4 hours' else interval '1 day' end end))
     order by array_position(array['urgente','alta','normal','baixa'], a.prioridade), a.ultima_mensagem_em desc limit 20
  ), dado as (
    insert into public.muse_entregas as x (org_id, alerta_id, usuario, aviso, vezes, reservado_aviso, reservado_ate)
      select o, c.id, eu, c.lido, c.vezes, c.aviso, now() + interval '60 seconds' from cand c order by c.id
      on conflict (alerta_id, usuario) do update set reservado_aviso = excluded.reservado_aviso, reservado_ate = excluded.reservado_ate
        where x.aviso = excluded.aviso and x.vezes = excluded.vezes and (x.reservado_ate is null or x.reservado_ate <= now())
      returning x.alerta_id, x.aviso = x.reservado_aviso as reaviso
  ) select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'categoria', a.categoria, 'prioridade', a.prioridade, 'reaviso', d.reaviso)), '[]'::jsonb) into av
      from dado d join public.muse_alertas a on a.id = d.alerta_id;

  select jsonb_build_object(
      'mencoes', count(*) filter (where p and a.categoria = 'mencao' and a.status <> 'ignorado'), 'alvaras', count(*) filter (where p and a.categoria = 'alvara' and a.status <> 'ignorado'),
      'honorarios', count(*) filter (where p and a.categoria = 'honorario' and a.status <> 'ignorado'), 'duvidas', count(*) filter (where p and a.categoria = 'duvida' and a.status <> 'ignorado'),
      'pendentes', count(*) filter (where p and a.status in ('novo','pendente','em_andamento')), 'resolvidos', count(*) filter (where a.status = 'resolvido' and a.resolvido_em >= ini)),
    jsonb_build_object('abertos', count(*) filter (where a.status in ('novo','pendente','em_andamento')), 'novos', count(*) filter (where a.status = 'novo'), 'marca', max(a.atualizado_em))
    into r, r2 from (select b.*, b.criado_em >= ini as p from public.muse_alertas b where b.org_id = o) a;
  return r2 || jsonb_build_object('avisar', av, 'indicadores', r || jsonb_build_object('mensagens', (select count(*) from public.muse_eventos e where e.org_id = o and e.recebido_em >= ini)));
end $$;

-- o aviso foi mostrado de verdade. Sem isto, 60 segundos depois ele volta a ser oferecido, neste ou em outro aparelho
create or replace function public.muse_aviso_confirmar(p_ids uuid[]) returns int language plpgsql security definer set search_path = '' as $$
declare o uuid := app.muse_exige(false); n int;
begin
  update public.muse_entregas x set vezes = case when x.aviso < x.reservado_aviso then 1 else x.vezes + 1 end, aviso = x.reservado_aviso, ultima_em = now(), reservado_ate = null
    where (x.alerta_id, x.usuario) in (select e.alerta_id, e.usuario from public.muse_entregas e where e.org_id = o and e.usuario = auth.uid() and e.alerta_id = any (p_ids) order by e.alerta_id for update) and x.reservado_ate is not null;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.muse_listar(p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  o uuid := app.muse_exige(false); st text[]; b text; de timestamptz; ate timestamptz; cem timestamptz; cid uuid; itens jsonb; prox text; emps text[];
begin
  p := coalesce(p, '{}'::jsonb);
  if jsonb_typeof(p->'status') = 'array' then select array_agg(x) into st from jsonb_array_elements_text(p->'status') x;
  elsif coalesce(p->>'status','') <> '' then st := array[p->>'status']; end if;
  de := app.muse_data(p->>'de')::timestamp at time zone 'America/Sao_Paulo';
  ate := (app.muse_data(p->>'ate') + 1)::timestamp at time zone 'America/Sao_Paulo';
  if btrim(coalesce(p->>'busca','')) <> '' then b := '%' || replace(replace(replace(app.norm(left(p->>'busca', 100)), '\', '\\'), '%', '\%'), '_', '\_') || '%';
    select coalesce(array_agg(d.id), '{}') into emps from public.docs d where d.org_id = o and d.col = 'empresas' and app.norm(concat_ws(' ', d.data->>'razao', d.data->>'fantasia')) like b;
  end if;
  if coalesce(p->>'cursor','') <> '' then
    cem := app.muse_momento(split_part(p->>'cursor', '|', 1));
    if cem is null or split_part(p->>'cursor', '|', 2) !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then raise exception 'Página inválida. Atualize a lista.' using errcode = '22023'; end if;
    cid := split_part(p->>'cursor', '|', 2)::uuid;
  end if;
  -- escolhe a página só com id e data, para não ordenar os textos
  with pg as (
    select a.id, a.ultima_mensagem_em
      from public.muse_alertas a join public.muse_conversas c on c.org_id = a.org_id and c.id = a.conversa_id
     where a.org_id = o and (st is null or a.status = any (st))
       and (coalesce(p->>'categoria','') = '' or a.categoria = p->>'categoria') and (coalesce(p->>'plataforma','') = '' or a.plataforma = p->>'plataforma')
       and (coalesce(p->>'empresa_id','') = '' or a.empresa_id = p->>'empresa_id') and (coalesce(p->>'prioridade','') = '' or a.prioridade = p->>'prioridade')
       and (de is null or a.ultima_mensagem_em >= de) and (ate is null or a.ultima_mensagem_em < ate)
       and (cem is null or a.ultima_mensagem_em < cem or (a.ultima_mensagem_em = cem and a.id > cid))
       and (b is null or a.empresa_id = any (emps)
         or app.muse_acha(concat_ws(' ', a.resumo, a.providencia, a.contato, a.mensagem, replace(a.assunto, '_', ' '), c.titulo), b))
     order by a.ultima_mensagem_em desc, a.id limit 51
  ), l as (
    select a.*, c.titulo as conversa_titulo, c.telefone as conversa_telefone, row_number() over (order by a.ultima_mensagem_em desc, a.id) as n
      from pg join public.muse_alertas a on a.id = pg.id join public.muse_conversas c on c.org_id = a.org_id and c.id = a.conversa_id
  ) select coalesce(jsonb_agg(to_jsonb(l) - 'org_id' - 'n' - 'trechos' || jsonb_build_object('mensagem', left(l.mensagem, 300)) order by l.n) filter (where l.n <= 50), '[]'::jsonb),
      case when count(*) > 50 then max(to_jsonb(l.ultima_mensagem_em)#>>'{}' || '|' || l.id) filter (where l.n = 50) end into itens, prox from l;
  return jsonb_build_object('itens', itens, 'proximo', prox);
end $$;

create or replace function public.muse_detalhe(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o uuid := app.muse_exige(false); r jsonb;
begin
  select jsonb_build_object('alerta', to_jsonb(a) - 'org_id' - 'trechos' || jsonb_build_object('conversa_titulo', c.titulo, 'conversa_telefone', c.telefone), 'conversa', to_jsonb(c) - 'org_id',
      'hist', coalesce((select jsonb_agg(to_jsonb(h) - 'org_id' - 'alerta_id' || jsonb_build_object('usuario_nome', app.muse_nome(o, h.usuario)) order by h.em desc, h.id desc) from public.muse_alerta_hist h where h.org_id = o and h.alerta_id = a.id), '[]'::jsonb))
    into r from public.muse_alertas a join public.muse_conversas c on c.org_id = a.org_id and c.id = a.conversa_id where a.org_id = o and a.id = p_id;
  if r is null then raise exception 'Alerta não encontrado.' using errcode = 'P0002'; end if;
  return r;
end $$;

create or replace function app.muse_travar(p_org uuid, p_id uuid) returns public.muse_alertas language plpgsql security definer set search_path = '' as $$
declare a public.muse_alertas;
begin
  select * into a from public.muse_alertas where org_id = p_org and id = p_id for no key update;
  if a.id is null then raise exception 'Alerta não encontrado.' using errcode = 'P0002'; end if;
  return a;
end $$;

create or replace function public.muse_alerta_status(p_id uuid, p_para text, p_nota text default null, p_versao int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare o uuid := app.muse_exige(false); a public.muse_alertas; fim boolean := coalesce(p_para in ('resolvido','ignorado'), false);
begin
  if p_para is null or p_para not in ('novo','pendente','em_andamento','resolvido','ignorado') then raise exception 'Situação inválida.' using errcode = '22023'; end if;
  a := app.muse_travar(o, p_id);
  if p_versao is not null and p_versao <> a.versao then raise exception 'Este alerta mudou enquanto você olhava. Atualize e tente de novo.' using errcode = '55000'; end if;
  if a.status <> p_para or btrim(coalesce(p_nota,'')) <> '' then
    -- reabrir com a tarefa antiga já concluída faria a sincronização resolver o alerta de novo
    update public.muse_alertas x set status = p_para, reavisar = false, versao = x.versao + 1, atualizado_em = now(),
      resolvido_em = case when fim then coalesce(x.resolvido_em, now()) end, resolvido_por = case when fim then coalesce(x.resolvido_por, auth.uid()) end,
      tarefa_id = case when fim or app.muse_tarefa_viva(o, x.tarefa_id) then x.tarefa_id end
      where x.id = a.id;
    perform app.muse_marcar(o, a.id, 'status', a.status, p_para, p_nota);
  end if;
  return (select to_jsonb(x) - 'org_id' - 'trechos' from public.muse_alertas x where x.id = a.id);
end $$;

create or replace function public.muse_alerta_reclassificar(p_id uuid, p_categoria text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare o uuid := app.muse_exige(false); a public.muse_alertas;
begin
  if p_categoria is null or p_categoria not in ('mencao','alvara','honorario','nenhuma') then raise exception 'Categoria inválida.' using errcode = '22023'; end if;
  a := app.muse_travar(o, p_id);
  if p_categoria = 'nenhuma' then
    update public.muse_alertas set status = 'ignorado', resolvido_em = now(), resolvido_por = auth.uid(), versao = versao + 1, atualizado_em = now() where id = a.id;
  else
    update public.muse_alertas set categoria = p_categoria, possivel = null, versao = versao + 1, atualizado_em = now() where id = a.id;
  end if;
  perform app.muse_marcar(o, a.id, 'reclassificado', a.categoria, p_categoria);
  return (select to_jsonb(x) - 'org_id' - 'trechos' from public.muse_alertas x where x.id = a.id);
end $$;

create or replace function public.muse_vincular(p_conversa uuid, p_empresa text default null, p_tipo_contato text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare o uuid := app.muse_exige(false); c public.muse_conversas; n int; emp text := nullif(btrim(p_empresa), '');
begin
  if p_tipo_contato is not null and p_tipo_contato not in ('cliente','equipe','outro') then raise exception 'Tipo de contato inválido.' using errcode = '22023'; end if;
  if emp is not null and not app.muse_empresa_ok(o, emp) then raise exception 'Empresa não encontrada no cadastro.' using errcode = '22023'; end if;
  select * into c from public.muse_conversas where org_id = o and id = p_conversa for no key update;
  if c.id is null then raise exception 'Conversa não encontrada.' using errcode = 'P0002'; end if;
  -- só o tipo de contato: não vira vínculo manual vazio. Desfazer é p_empresa e p_tipo_contato nulos
  if emp is null and p_tipo_contato is not null then
    update public.muse_conversas set tipo_contato = p_tipo_contato where id = c.id;
    -- quem não é cliente não fica com a empresa que o sistema sugeriu
    n := case when p_tipo_contato = 'cliente' then 0 else app.muse_soltar(c.id, false) end;
    perform app.muse_auditar(o, 'tipo_contato', 'conversa', c.id::text, jsonb_build_object('de', c.tipo_contato, 'para', p_tipo_contato, 'alertas', n));
    return jsonb_build_object('ok', true, 'alertas', n);
  end if;
  -- desfazer também é decisão manual: sem isso o vínculo automático errado voltaria na próxima mensagem
  update public.muse_conversas set empresa_id = emp, vinculo = 'manual', empresa_confirmada = emp is not null, vinculo_pontos = null, candidatas = '{}', tipo_contato = coalesce(p_tipo_contato, tipo_contato) where id = c.id;
  with m as (
    update public.muse_alertas a set empresa_id = emp, empresa_origem = case when emp is not null then 'manual' end, empresa_confirmada = emp is not null, candidatas = '{}', versao = a.versao + 1, atualizado_em = now()
     where a.org_id = o and a.conversa_id = c.id and a.status in ('novo','pendente','em_andamento')
       and case when a.empresa_id is not distinct from emp then emp is not null and not a.empresa_confirmada else a.empresa_origem is distinct from 'manual' or a.empresa_id is not distinct from c.empresa_id end returning a.id
  ), h as (insert into public.muse_alerta_hist(org_id, alerta_id, acao, para, usuario) select o, m.id, 'empresa', emp, auth.uid() from m returning 1)
  select count(*) into n from h;
  perform app.muse_auditar(o, 'vincular', 'conversa', c.id::text, jsonb_build_object('de', c.empresa_id, 'para', emp, 'tipo_contato', p_tipo_contato, 'alertas', n));
  return jsonb_build_object('ok', true, 'alertas', n);
end $$;

create or replace function public.muse_alerta_empresa(p_id uuid, p_empresa text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare o uuid := app.muse_exige(false); a public.muse_alertas; emp text := nullif(btrim(p_empresa), '');
begin
  if emp is not null and not app.muse_empresa_ok(o, emp) then raise exception 'Empresa não encontrada no cadastro.' using errcode = '22023'; end if;
  a := app.muse_travar(o, p_id);
  update public.muse_alertas set empresa_id = emp, empresa_origem = 'manual', empresa_confirmada = emp is not null, candidatas = '{}', versao = versao + 1, atualizado_em = now() where id = a.id;
  perform app.muse_marcar(o, a.id, 'empresa', a.empresa_id, emp);
  return (select to_jsonb(x) - 'org_id' - 'trechos' from public.muse_alertas x where x.id = a.id);
end $$;

create or replace function public.muse_conversas_salvar(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare o uuid := app.muse_exige(true); i jsonb; n int := 0; b int := 0; cid uuid;
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 500 then raise exception 'Envie de 1 a 500 conversas por vez.' using errcode = '22023'; end if;
  -- a configuração é sempre a primeira trava, aqui e em quem grava: uma função não espera pela outra
  insert into public.muse_config as x (org_id) values (o) on conflict (org_id) do update set conversas_em = now();
  for i in select x from jsonb_array_elements(p) x order by x->>'plataforma', x->>'externo_id' loop
    if coalesce(i->>'plataforma','') not in ('whatsapp','instagram') or coalesce(i->>'situacao','') not in ('ligada','bloqueada') or btrim(coalesce(i->>'externo_id','')) = '' or length(i->>'externo_id') > 300
       or (i->>'plataforma' = 'whatsapp' and i->>'externo_id' !~ '^(titulo:.|tel:\d{8,15}$|(usr|grupo):\S)') then raise exception 'Conversa inválida.' using errcode = '22023'; end if;
    insert into public.muse_conversas as c (org_id, plataforma, externo_id, titulo, tipo, situacao, autorizado_por, autorizado_em)
      values (o, i->>'plataforma', i->>'externo_id', left(coalesce(i->>'titulo',''), 200), case when i->>'tipo' in ('grupo','individual','publicacao') then i->>'tipo' else 'desconhecido' end, i->>'situacao', auth.uid(), now())
      on conflict (org_id, plataforma, externo_id) do update set situacao = excluded.situacao, titulo = coalesce(nullif(excluded.titulo, ''), c.titulo),
        tipo = case when excluded.tipo = 'desconhecido' then c.tipo else excluded.tipo end, autorizado_por = excluded.autorizado_por, autorizado_em = excluded.autorizado_em
      returning c.id into cid;
    if i->>'situacao' = 'bloqueada' then b := b + 1; delete from public.muse_eventos where org_id = o and conversa_id = cid and estado <> 'concluido'; end if;
    n := n + 1;
  end loop;
  perform app.muse_auditar(o, 'conversas', 'conversa', null, jsonb_build_object('ligadas', n - b, 'bloqueadas', b));
  return jsonb_build_object('ok', true, 'salvas', n);
end $$;

create or replace function public.muse_conversas_listar() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o uuid := app.muse_exige(false);
begin
  return coalesce((select jsonb_agg(to_jsonb(c) - 'org_id' || jsonb_build_object('abertos', coalesce(k.n, 0)) order by c.ultima_em desc nulls last, c.titulo)
    from (select * from public.muse_conversas where org_id = o order by ultima_em desc nulls last limit 2000) c
    left join (select conversa_id, count(*) n from public.muse_alertas where org_id = o and status in ('novo','pendente','em_andamento') group by 1) k on k.conversa_id = c.id), '[]'::jsonb);
end $$;

create or replace function public.muse_config_salvar(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  o uuid := app.muse_exige(true); c public.muse_config; k text; motor_de text; whats_de boolean; nd int := 0; dono uuid; ct jsonb; pl text;
  ok text[] := array['ativo','aceite','modo_conversas','nomes_mencao','escritorio','perfil_instagram','retencao_dias','retencao_alerta_dias','limite_dia','confianca_min','silencio_inicio','silencio_fim','quem_ve','conta_instagram','conta_whatsapp','motor','aceite_custo','aceite_meta','modelo_local','aceite_whats'];
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Configuração inválida.' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop if not k = any (ok) then raise exception 'Configuração desconhecida: %.', left(k, 40) using errcode = '22023'; end if; end loop;
  insert into public.muse_config(org_id) values (o) on conflict do nothing;
  select * into c from public.muse_config where org_id = o for no key update;
  motor_de := c.motor;
  if p ? 'motor' then
    if coalesce(p->>'motor','') not in ('local','api') then raise exception 'Escolha onde a IA vai rodar.' using errcode = '22023'; end if;
    if p->>'motor' = 'api' and c.motor <> 'api' then
      if (p->'aceite_custo') is distinct from 'true'::jsonb or (p->'aceite_meta') is distinct from 'true'::jsonb then raise exception 'Para usar o serviço pago da Meta, autorize o custo e o envio das mensagens à Meta.' using errcode = '22023'; end if;
      c.aceite_meta_em := clock_timestamp(); c.aceite_meta_por := auth.uid();
    end if;
    c.motor := p->>'motor';
  end if;
  if p ? 'modelo_local' then
    c.modelo_local := btrim(p->>'modelo_local');
    if c.modelo_local is null or c.modelo_local !~ '^[a-z0-9][a-z0-9._-]{0,60}(:[A-Za-z0-9._-]{1,60})?$' or c.modelo_local ~* 'cloud' then raise exception 'Escolha um modelo instalado no computador. Modelo que roda na nuvem não é aceito.' using errcode = '22023'; end if;
  end if;
  whats_de := c.aceite_whats_em is not null;
  if p ? 'aceite_whats' then
    if jsonb_typeof(p->'aceite_whats') <> 'boolean' then raise exception 'Confira os valores preenchidos.' using errcode = '22023'; end if;
    if p->'aceite_whats' = 'true'::jsonb then c.aceite_whats_em := coalesce(c.aceite_whats_em, now()); c.aceite_whats_por := coalesce(c.aceite_whats_por, auth.uid());
    else c.aceite_whats_em := null; c.aceite_whats_por := null; end if;
  end if;
  begin
    if p ? 'aceite' then
      if (p->>'aceite')::boolean then c.aceite_em := coalesce(c.aceite_em, now()); c.aceite_por := coalesce(c.aceite_por, auth.uid());
      else c.aceite_em := null; c.aceite_por := null; c.ativo := false; c.motor := 'local'; end if;
    end if;
    if p ? 'ativo' then c.ativo := coalesce((p->>'ativo')::boolean, false); end if;
    if p ? 'modo_conversas' then c.modo_conversas := p->>'modo_conversas'; end if;
    if p ? 'quem_ve' then c.quem_ve := p->>'quem_ve'; end if;
    if p ? 'escritorio' then c.escritorio := left(btrim(coalesce(p->>'escritorio','')), 120); end if;
    if p ? 'perfil_instagram' then c.perfil_instagram := left(ltrim(btrim(coalesce(p->>'perfil_instagram','')), '@'), 60); end if;
    if p ? 'nomes_mencao' then select coalesce(array_agg(distinct left(btrim(x), 60)) filter (where length(btrim(x)) >= 2), '{}') into c.nomes_mencao from jsonb_array_elements_text(p->'nomes_mencao') x; end if;
    if p ? 'retencao_dias' then c.retencao_dias := (p->>'retencao_dias')::int; end if;
    if p ? 'retencao_alerta_dias' then c.retencao_alerta_dias := (p->>'retencao_alerta_dias')::int; end if;
    if p ? 'limite_dia' then c.limite_dia := (p->>'limite_dia')::int; end if;
    if p ? 'confianca_min' then c.confianca_min := (p->>'confianca_min')::numeric; end if;
    if p ? 'silencio_inicio' then c.silencio_inicio := nullif(p->>'silencio_inicio','')::int; end if;
    if p ? 'silencio_fim' then c.silencio_fim := nullif(p->>'silencio_fim','')::int; end if;
  exception when others then raise exception 'Confira os valores preenchidos.' using errcode = '22023';
  end;
  if c.ativo and c.aceite_em is null then raise exception 'Para ligar, primeiro autorize a leitura das mensagens pela IA.' using errcode = '22023'; end if;
  if cardinality(c.nomes_mencao) > 20 then raise exception 'Informe no máximo 20 nomes.' using errcode = '22023'; end if;
  if (c.silencio_inicio is null) <> (c.silencio_fim is null) then raise exception 'Informe o início e o fim do horário de silêncio.' using errcode = '22023'; end if;
  if c.motor = 'local' then c.aceite_meta_em := null; c.aceite_meta_por := null; end if;
  begin
    update public.muse_config set ativo = c.ativo, aceite_meta_em = c.aceite_meta_em, aceite_meta_por = c.aceite_meta_por, aceite_em = c.aceite_em, aceite_por = c.aceite_por, modo_conversas = c.modo_conversas, nomes_mencao = c.nomes_mencao, escritorio = c.escritorio, perfil_instagram = c.perfil_instagram,
      retencao_dias = c.retencao_dias, retencao_alerta_dias = c.retencao_alerta_dias, limite_dia = c.limite_dia, confianca_min = c.confianca_min, silencio_inicio = c.silencio_inicio, silencio_fim = c.silencio_fim, quem_ve = c.quem_ve, motor = c.motor, modelo_local = c.modelo_local, aceite_whats_em = c.aceite_whats_em, aceite_whats_por = c.aceite_whats_por,
      atualizado_em = now(), atualizado_por = auth.uid() where org_id = o;
  exception when check_violation or not_null_violation then raise exception 'Valor fora do permitido.' using errcode = '22023';
  end;
  if c.motor <> motor_de then
    -- a pausa do motor antigo (chave, crédito) não vale para o novo. O que chegou antes da autorização não vai à Meta; na volta ao computador, o reservado retorna à fila
    if c.motor = 'api' then
      update public.muse_eventos set estado = 'descartado', reserva = null, reservado_ate = null, proxima_em = null where org_id = o and estado in ('fila','processando','erro'); get diagnostics nd = row_count;
    else update public.muse_eventos set estado = 'fila', reserva = null, reservado_ate = null, proxima_em = null where org_id = o and estado = 'processando'; end if;
    update public.muse_config set pausada_ate = null, ultimo_erro = null where org_id = o;
    perform app.muse_auditar(o, 'motor', 'config', null, jsonb_build_object('de', motor_de, 'para', c.motor, 'aceite_custo', c.motor = 'api', 'aceite_meta', c.motor = 'api', 'descartadas', nd));
  end if;
  if not c.ativo then delete from public.muse_eventos where org_id = o and estado <> 'concluido'; end if;
  if whats_de <> (c.aceite_whats_em is not null) then
    -- sem o aceite, o que o programa do PC leu e ainda não foi analisado também sai
    if whats_de then delete from public.muse_eventos e using public.muse_conversas k where e.org_id = o and e.estado <> 'concluido' and k.org_id = o and k.id = e.conversa_id and k.plataforma = 'whatsapp' and k.externo_id like 'titulo:%'; end if;
    perform app.muse_auditar(o, 'aceite_whats', 'config', null, jsonb_build_object('aceito', not whats_de));
  end if;
  foreach pl in array array['instagram','whatsapp'] loop
    ct := p->('conta_' || pl);
    if ct is null then continue; end if;
    if coalesce(ct->>'externo_id','') !~ '^\d{5,30}$' then raise exception 'Identificador da conta do % inválido.', case pl when 'whatsapp' then 'WhatsApp' else 'Instagram' end using errcode = '22023'; end if;
    dono := null;
    insert into public.muse_contas as x (org_id, plataforma, externo_id, nome, ativo) values (o, pl, ct->>'externo_id', left(coalesce(ct->>'nome',''), 120), coalesce(ct->>'ativo','true') <> 'false')
      on conflict (plataforma, externo_id) do update set nome = excluded.nome, ativo = excluded.ativo where x.org_id = o returning x.org_id into dono;
    if dono is null then raise exception 'Esta conta do % já está ligada a outro escritório.', case pl when 'whatsapp' then 'WhatsApp' else 'Instagram' end using errcode = '22023'; end if;
  end loop;
  perform app.muse_auditar(o, 'config', 'config', null, jsonb_build_object('campos', (select jsonb_agg(x) from jsonb_object_keys(p) x), 'ativo', c.ativo));
  return public.muse_estado() || jsonb_build_object('descartadas', nd);
end $$;

create or replace function public.muse_criar_tarefa(p_id uuid, p jsonb default '{}'::jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare o uuid := app.muse_exige(false); a public.muse_alertas; tid text; agora text := app.muse_agora(); eu text := coalesce(app.meu_nome(), ''); rot text; ds text; pz text;
begin
  a := app.muse_travar(o, p_id);
  if a.tarefa_id is not null and exists (select 1 from public.docs where org_id = o and col = 'tarefas' and id = a.tarefa_id) then return a.tarefa_id; end if;
  pz := coalesce(p->>'prazo', a.prazo::text, '');
  if pz <> '' and app.muse_data(pz) is null then raise exception 'Prazo inválido.' using errcode = '22023'; end if;
  if coalesce(p->>'prioridade','') not in ('','normal','alta','urgente','baixa') then raise exception 'Prioridade inválida.' using errcode = '22023'; end if;
  rot := case a.categoria when 'mencao' then 'Retornar contato' when 'alvara' then 'Alvará ou licença' when 'honorario' then 'Honorários' else 'Conferir mensagem' end;
  -- o responsável pode ser colaborador: assunto de honorário fica só na MUSE CENTRAL
  ds := case when a.sensivel then 'Assunto recebido por mensagem. Os detalhes estão na MUSE CENTRAL.'
    else left(concat_ws(E'\n', nullif(a.resumo, ''), 'Providência: ' || nullif(a.providencia, ''), 'Criada a partir de um alerta da MUSE CENTRAL.'), 1000) end;
  tid := 'muse' || left(replace(gen_random_uuid()::text, '-', ''), 20);
  insert into public.docs(org_id, col, id, data) values (o, 'tarefas', tid, jsonb_build_object(
    'modulo', 'societario', 'titulo', coalesce(nullif(left(btrim(coalesce(p->>'titulo','')), 140), ''), rot), 'categoria', case when a.categoria = 'alvara' then 'ALVARAS' else 'Outros' end,
    'empresaId', case when app.muse_empresa_ok(o, a.empresa_id) then a.empresa_id else '' end, 'solicitante', 'Cliente', 'departamento', 'Cliente', 'responsavel', coalesce(nullif(left(btrim(coalesce(p->>'responsavel','')), 80), ''), eu),
    'prazo', pz, 'prioridade', replace(coalesce(nullif(p->>'prioridade',''), a.prioridade), 'baixa', 'normal'), 'status', 'afazer', 'descricao', ds, 'obs', '',
    'criadoEm', agora, 'atualizadoEm', agora, 'concluidoEm', '', 'origem', 'muse', 'alertaId', a.id, 'criadoPor', eu, 'criadoUid', coalesce(auth.uid()::text, ''),
    'hist', jsonb_build_array(jsonb_build_object('em', agora, 'tipo', 'criada', 'txt', 'Tarefa criada a partir de um alerta da MUSE CENTRAL', 'por', eu))));
  update public.muse_alertas set tarefa_id = tid, status = 'em_andamento', reavisar = false, resolvido_em = null, resolvido_por = null, versao = versao + 1, atualizado_em = now() where id = a.id;
  perform app.muse_marcar(o, a.id, 'tarefa', a.status, 'em_andamento');
  return tid;
end $$;

create or replace function public.muse_registrar_historico(p_id uuid) returns text language plpgsql security definer set search_path = '' as $$
declare o uuid := app.muse_exige(false); a public.muse_alertas; cid text;
begin
  a := app.muse_travar(o, p_id);
  if a.sensivel then raise exception 'Honorário não vai para o histórico, porque toda a equipe lê o histórico.' using errcode = '22023'; end if;
  if a.categoria = 'duvida' then raise exception 'Escolha a categoria do alerta antes de registrar no histórico.' using errcode = '22023'; end if;
  if a.empresa_id is null or not app.muse_empresa_ok(o, a.empresa_id) then raise exception 'Vincule o alerta a uma empresa antes de registrar.' using errcode = '22023'; end if;
  if not a.empresa_confirmada then raise exception 'Confirme a empresa do alerta antes de registrar no histórico.' using errcode = '22023'; end if;
  if a.contato_id is not null and exists (select 1 from public.docs where org_id = o and col = 'contatos' and id = a.contato_id) then return a.contato_id; end if;
  cid := 'muse' || left(replace(gen_random_uuid()::text, '-', ''), 20);
  insert into public.docs(org_id, col, id, data) values (o, 'contatos', cid, jsonb_build_object('empresaId', a.empresa_id, 'data', to_char(a.ultima_mensagem_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'),
    'tipo', case when a.plataforma = 'whatsapp' then 'WhatsApp' else 'Solicitação' end,
    'desc', case a.categoria when 'alvara' then 'Mensagem do cliente sobre alvará, licença ou pendência na prefeitura' else 'Mensagem do cliente pedindo retorno do escritório' end || ' (' || replace(a.assunto, '_', ' ') || ').',
    'responsavel', coalesce(app.meu_nome(), ''), 'criadoEm', app.muse_agora(), 'origem', 'muse', 'alertaId', a.id));
  update public.muse_alertas set contato_id = cid, versao = versao + 1, atualizado_em = now() where id = a.id;
  perform app.muse_marcar(o, a.id, 'historico', null, null);
  return cid;
end $$;

create or replace function public.muse_excluir(p_tipo text, p_id text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare o uuid := app.muse_exige(true); u uuid; nc int := 0; na int := 0; ne int := 0; nb int := 0; ids uuid[]; todas boolean;
begin
  if p_tipo is null or p_tipo not in ('conversa','alerta','empresa','tudo') then raise exception 'Escolha o que excluir.' using errcode = '22023'; end if;
  if p_tipo <> 'tudo' and btrim(coalesce(p_id,'')) = '' then raise exception 'Escolha o que excluir.' using errcode = '22023'; end if;
  if p_tipo in ('conversa','alerta') then
    if p_id !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then raise exception 'Registro não encontrado.' using errcode = 'P0002'; end if;
    u := p_id::uuid;
  end if;
  if p_tipo = 'alerta' then
    delete from public.muse_alertas where org_id = o and id = u; get diagnostics na = row_count;
    if na = 0 then raise exception 'Alerta não encontrado.' using errcode = 'P0002'; end if;
  else
    update public.muse_config set conversas_em = now() where org_id = o;
    select array_agg(c.id) into ids from (select id from public.muse_conversas where org_id = o and (p_tipo = 'tudo' or (p_tipo = 'conversa' and id = u) or (p_tipo = 'empresa' and empresa_id = p_id)) order by id for update) c;
    if p_tipo = 'conversa' and ids is null then raise exception 'Conversa não encontrada.' using errcode = 'P0002'; end if;
    delete from public.muse_alertas where org_id = o and (conversa_id = any (ids) or (p_tipo = 'empresa' and empresa_id = p_id)); get diagnostics na = row_count;
    delete from public.muse_eventos where org_id = o and conversa_id = any (ids); get diagnostics ne = row_count;
    -- no modo "todas" (e nas publicações do Instagram, em qualquer modo), apagar o bloqueio faria a conversa voltar a ser lida: fica só a linha do bloqueio, sem telefone nem empresa
    select modo_conversas = 'todas' into todas from public.muse_config where org_id = o;
    update public.muse_conversas set telefone = null, empresa_id = null, vinculo = null, empresa_confirmada = false, vinculo_pontos = null, candidatas = '{}', ultima_em = null
      where org_id = o and id = any (ids) and situacao = 'bloqueada' and (coalesce(todas, false) or app.muse_publica(plataforma, externo_id)); get diagnostics nb = row_count;
    delete from public.muse_conversas where org_id = o and id = any (ids) and not (situacao = 'bloqueada' and (coalesce(todas, false) or app.muse_publica(plataforma, externo_id))); get diagnostics nc = row_count;
  end if;
  perform app.muse_auditar(o, 'excluir', p_tipo, p_id, jsonb_build_object('conversas', nc, 'alertas', na, 'mensagens', ne, 'bloqueios_mantidos', nb));
  return jsonb_build_object('ok', true, 'conversas', nc, 'alertas', na, 'mensagens', ne, 'bloqueios_mantidos', nb);
end $$;

create or replace function public.muse_auditoria_listar() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o uuid := app.muse_exige(true);
begin
  return coalesce((select jsonb_agg(to_jsonb(x) - 'org_id' || jsonb_build_object('usuario_nome', app.muse_nome(o, x.usuario)) order by x.em desc, x.id desc)
    from (select * from public.muse_auditoria where org_id = o order by em desc, id desc limit 200) x), '[]'::jsonb);
end $$;

create or replace function public.muse_reprocessar() returns int language plpgsql security definer set search_path = '' as $$
declare o uuid := app.muse_exige(false); n int;
begin
  update public.muse_eventos set estado = 'fila', tentativas = 0, proxima_em = null, erro_codigo = null where org_id = o and estado = 'erro'; get diagnostics n = row_count;
  update public.muse_config set pausada_ate = null where org_id = o;
  perform app.muse_auditar(o, 'reprocessar', 'fila', null, jsonb_build_object('mensagens', n));
  return n;
end $$;

-- ===== Funções do servidor (só service_role) =====
create or replace function public.muse_acesso(p_uid uuid, p_app text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o uuid; pap text; tot boolean; v boolean;
begin
  if p_app = 'controle' then select org_id, papel, papel = 'diretoria' or dono into o, pap, tot from public.membros_ctl where user_id = p_uid and ativo;
  elsif p_app = 'gestor' then select org_id, papel, papel = 'diretoria' or dono into o, pap, tot from public.membros where user_id = p_uid and ativo; end if;
  tot := coalesce(tot, false);
  v := tot or (coalesce(pap = 'gestor', false) and exists (select 1 from public.muse_config where org_id = o and quem_ve = 'gestor'));
  return jsonb_build_object('org_id', o, 'pode', v, 'pode_configurar', tot, 'motor', coalesce((select motor from public.muse_config where org_id = o), 'local'), 'modelo_local', (select modelo_local from public.muse_config where org_id = o));
end $$;

create or replace function public.muse_conta_org(p_plataforma text, p_externo text) returns uuid language sql stable security definer set search_path = '' as $$
  select org_id from public.muse_contas where plataforma = p_plataforma and externo_id = p_externo and ativo
$$;

create or replace function public.muse_ingerir(p_org uuid, p_itens jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  cfg public.muse_config; i jsonb; c public.muse_conversas; em timestamptz; n int; tot int; insta boolean;
  ac int := 0; rep int := 0; rec int := 0; exc jsonb := '[]'::jsonb;
begin
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) > 100 then raise exception 'Envie até 100 mensagens por vez.' using errcode = '22023'; end if;
  select * into cfg from public.muse_config where org_id = p_org for share;
  if cfg.org_id is null or not cfg.ativo then return jsonb_build_object('aceitas', 0, 'repetidas', 0, 'recusadas', jsonb_array_length(p_itens), 'excesso', '[]'::jsonb); end if;
  insta := exists (select 1 from public.muse_contas where org_id = p_org and plataforma = 'instagram' and ativo);
  perform pg_advisory_xact_lock(hashtextextended('muse_ingerir:' || p_org, 0));
  select count(*) into tot from public.muse_eventos where org_id = p_org and criado_em > now() - interval '1 minute';
  for i in select x from jsonb_array_elements(p_itens) x loop
    em := least(coalesce(app.muse_momento(i->>'recebido_em'), now()), now());
    if coalesce(i->>'plataforma','') not in ('whatsapp','instagram') or btrim(coalesce(i->>'externo_id','')) = '' or length(i->>'externo_id') > 300
       or btrim(coalesce(i->>'chave','')) = '' or length(i->>'chave') > 200 or btrim(coalesce(i->>'texto','')) = '' or em < now() - make_interval(days => cfg.retencao_dias) or (cfg.motor = 'api' and em < cfg.aceite_meta_em) then rec := rec + 1; continue; end if;
    -- 'titulo:' só vem da leitura pelo programa do PC, que tem aceite próprio
    if cfg.aceite_whats_em is null and i->>'plataforma' = 'whatsapp' and i->>'externo_id' like 'titulo:%' then rec := rec + 1; continue; end if;
    c := null;
    select * into c from public.muse_conversas where org_id = p_org and plataforma = i->>'plataforma' and externo_id = i->>'externo_id';
    if (c.id is null and cfg.modo_conversas <> 'todas' and not (insta and app.muse_publica(i->>'plataforma', i->>'externo_id'))) or c.situacao = 'bloqueada' then rec := rec + 1; continue; end if;
    if exists (select 1 from public.muse_eventos where org_id = p_org and chave = i->>'chave') then rep := rep + 1; continue; end if;
    select count(*) into n from public.muse_eventos where org_id = p_org and conversa_id = c.id and criado_em > now() - interval '1 minute';
    if tot >= 120 or n >= 30 then rec := rec + 1; exc := exc || to_jsonb(i->>'chave'); continue; end if;
    insert into public.muse_conversas as x (org_id, plataforma, externo_id, titulo, tipo, telefone, ultima_em)
      values (p_org, i->>'plataforma', i->>'externo_id', left(coalesce(i->>'titulo',''), 200), case when i->>'tipo' in ('grupo','individual','publicacao') then i->>'tipo' else 'desconhecido' end, nullif(left(btrim(coalesce(i->>'telefone','')), 30), ''), em)
      on conflict (org_id, plataforma, externo_id) do update set ultima_em = greatest(x.ultima_em, excluded.ultima_em), titulo = coalesce(nullif(excluded.titulo, ''), x.titulo),
        tipo = case when x.tipo = 'desconhecido' then excluded.tipo else x.tipo end, telefone = coalesce(x.telefone, excluded.telefone)
      returning * into c;
    if c.situacao = 'bloqueada' then rec := rec + 1; continue; end if;
    insert into public.muse_eventos(org_id, conversa_id, chave, autor, texto, recebido_em, extra)
      values (p_org, c.id, i->>'chave', left(coalesce(i->>'autor',''), 200), left(i->>'texto', 8000), em, case when jsonb_typeof(i->'extra') = 'object' and length((i->'extra')::text) <= 4000 then i->'extra' else '{}'::jsonb end)
      on conflict (org_id, chave) do nothing;
    if found then ac := ac + 1; tot := tot + 1; else rep := rep + 1; end if;
  end loop;
  return jsonb_build_object('aceitas', ac, 'repetidas', rep, 'recusadas', rec, 'excesso', exc);
end $$;

-- toda pergunta à MUSE passa por aqui (lote, correção e teste); false = o limite do dia acabou
create or replace function public.muse_uso_contar(p_org uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  insert into public.muse_uso as u (org_id, dia, chamadas) select p_org, app.muse_dia(), 1 from public.muse_config where org_id = p_org
    on conflict (org_id, dia) do update set chamadas = u.chamadas + 1 where u.chamadas < (select limite_dia from public.muse_config where org_id = p_org);
  return found;
end $$;

-- o lote como o servidor o vê: serve para reservar e para reler quando a resposta vem do computador
create or replace function app.muse_lote_montar(p_org uuid, p_reserva uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare cfg public.muse_config; k uuid; ab uuid[]; cor boolean; modl text;
begin
  select e.conversa_id, e.reserva_abertos, e.corrigido, e.reserva_modelo into k, ab, cor, modl from public.muse_eventos e where e.reserva = p_reserva and e.org_id = p_org and e.estado = 'processando' limit 1;
  if k is null then return null; end if;
  select * into cfg from public.muse_config where org_id = p_org;
  if not cfg.ativo or cfg.aceite_em is null or not exists (select 1 from public.muse_conversas where id = k and situacao = 'ligada') then return jsonb_build_object('ok', false, 'motivo', 'desligada'); end if;
  return jsonb_build_object('reserva', p_reserva, 'corrigido', cor,
    'conversa', (select to_jsonb(c) - 'autorizado_por' - 'autorizado_em' - 'criado_em' from public.muse_conversas c where c.org_id = p_org and c.id = k),
    'config', jsonb_build_object('org_id', p_org, 'motor', cfg.motor, 'modelo_local', coalesce(modl, cfg.modelo_local), 'nomes_mencao', cfg.nomes_mencao, 'escritorio', cfg.escritorio, 'perfil_instagram', cfg.perfil_instagram, 'confianca_min', cfg.confianca_min),
    'eventos', (select jsonb_agg(jsonb_build_object('id', e.id, 'chave', e.chave, 'autor', e.autor, 'texto', e.texto, 'recebido_em', e.recebido_em, 'extra', e.extra, 'tentativas', e.tentativas) order by e.recebido_em, e.id) from public.muse_eventos e where e.reserva = p_reserva and e.org_id = p_org and e.estado = 'processando'),
    'anteriores', coalesce((select jsonb_agg(jsonb_build_object('id', y.id, 'autor', y.autor, 'texto', y.texto, 'recebido_em', y.recebido_em) order by y.recebido_em, y.id) from
      (select * from public.muse_eventos e where e.org_id = p_org and e.conversa_id = k and e.estado = 'concluido' and (cfg.motor = 'local' or e.recebido_em >= cfg.aceite_meta_em) order by e.recebido_em desc, e.id desc limit 8) y), '[]'::jsonb),
    -- alerta apagado no meio do caminho fica com id nulo, para não mudar a posição dos outros
    'abertos', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'categoria', a.categoria, 'assunto', a.assunto, 'prioridade', a.prioridade, 'status', a.status, 'resumo', a.resumo, 'prazo', a.prazo) order by u.n)
      from unnest(ab) with ordinality u(id, n) left join public.muse_alertas a on a.org_id = p_org and a.id = u.id), '[]'::jsonb));
end $$;

create or replace function public.muse_lote_pegar(p_org uuid, p_motor text default 'api') returns jsonb language plpgsql security definer set search_path = '' as $$
declare cfg public.muse_config; k uuid; c public.muse_conversas; ids bigint[]; r uuid;
begin
  select * into cfg from public.muse_config where org_id = p_org;
  -- quem decide o motor é o banco: com 'local', o caminho pago não recebe lote nenhum
  if cfg.org_id is null or not cfg.ativo or cfg.motor is distinct from p_motor or cfg.pausada_ate > now() then return null; end if;
  -- quem pegou e não terminou no prazo da reserva perde a vez; isso conta como tentativa para um lote ruim não girar para sempre
  update public.muse_eventos e set tentativas = e.tentativas + 1, estado = case when e.tentativas + 1 >= 5 then 'erro' else 'fila' end, erro_codigo = 'reserva_vencida', reserva = null, reservado_ate = null, proxima_em = null
    where e.id in (select v.id from public.muse_eventos v where v.org_id = p_org and v.estado = 'processando' and v.reservado_ate < now() order by v.id for update skip locked);
  for k in
    select e.conversa_id from public.muse_eventos e join public.muse_conversas s on s.org_id = e.org_id and s.id = e.conversa_id and s.situacao = 'ligada'
     where e.org_id = p_org and e.estado = 'fila' and (e.proxima_em is null or e.proxima_em <= now())
     group by e.conversa_id having max(e.criado_em) <= now() - interval '45 seconds' or min(e.criado_em) <= now() - interval '5 minutes' or count(*) >= 20
     order by min(e.criado_em) limit 50
  loop
    c := null;
    select * into c from public.muse_conversas where org_id = p_org and id = k and situacao = 'ligada' for no key update skip locked;
    if c.id is null then continue; end if;
    -- confere de novo já com a conversa travada: outra sessão pode ter acabado de reservar
    if exists (select 1 from public.muse_eventos where org_id = p_org and conversa_id = k and estado = 'processando') then continue; end if;
    select array_agg(x.id) into ids from (select e.id from public.muse_eventos e where e.org_id = p_org and e.conversa_id = k and e.estado = 'fila' and (e.proxima_em is null or e.proxima_em <= now())
      order by e.recebido_em, e.id limit 20 for update skip locked) x;
    if ids is null then continue; end if;
    if not public.muse_uso_contar(p_org) then return null; end if;
    perform app.muse_conferida(k);
    r := gen_random_uuid();
    -- no computador a resposta demora mais que no serviço da Meta
    update public.muse_eventos set estado = 'processando', reserva = r, reservado_ate = now() + case when cfg.motor = 'local' then interval '20 minutes' else interval '2 minutes' end, corrigido = false, reserva_modelo = cfg.modelo_local,
      reserva_abertos = coalesce((select array_agg(y.id order by y.ultima_mensagem_em desc, y.id) from
        (select a.id, a.ultima_mensagem_em from public.muse_alertas a where a.org_id = p_org and a.conversa_id = k and a.status in ('novo','pendente','em_andamento') and (cfg.motor = 'local' or a.criado_em >= cfg.aceite_meta_em) order by a.ultima_mensagem_em desc, a.id limit 20) y), '{}') where id = any (ids);
    return app.muse_lote_montar(p_org, r);
  end loop;
  return null;
end $$;

create or replace function public.muse_lote_reler(p_org uuid, p_reserva uuid) returns jsonb language sql stable security definer set search_path = '' as $$ select app.muse_lote_montar(p_org, p_reserva) $$;

-- mais um prazo para a única correção permitida por lote; false = já usou, a reserva não vale mais, foi desligada ou o limite do dia acabou
create or replace function public.muse_lote_corrigir(p_org uuid, p_reserva uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.muse_eventos where reserva = p_reserva and org_id = p_org and estado = 'processando' and not corrigido order by id for update;
  if not found or app.muse_lote_montar(p_org, p_reserva) ? 'motivo' or not public.muse_uso_contar(p_org) then return false; end if;
  update public.muse_eventos set corrigido = true, reservado_ate = now() + interval '20 minutes' where reserva = p_reserva and org_id = p_org and estado = 'processando';
  return true;
end $$;

create or replace function public.muse_lote_concluir(p_reserva uuid, p_alertas jsonb, p_uso jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  cfg public.muse_config; c public.muse_conversas; cid uuid; o uuid; j jsonb; a public.muse_alertas; ids bigint[]; tre jsonb; sens boolean; qtd int; ult timestamptz; ev bigint; aut text; lk text;
  cat text; ass text; pri text; pz date; vivo boolean; reab boolean; sobe boolean; st text; novo uuid; cri int := 0; atu int := 0; ord text[] := array['baixa','normal','alta','urgente'];
begin
  select conversa_id, org_id into cid, o from public.muse_eventos where reserva = p_reserva and estado = 'processando' limit 1;
  -- mesma ordem de travas da configuração e da exclusão (configuração, conversa, mensagens, alertas), para uma não esperar pela outra
  select * into cfg from public.muse_config where org_id = o for no key update;
  c := app.muse_conferida(cid);
  perform 1 from public.muse_eventos where reserva = p_reserva and estado = 'processando' order by id for update;
  if c.id is null or not found then return jsonb_build_object('ok', false, 'motivo', 'reserva_vencida', 'criados', 0, 'atualizados', 0); end if;
  if not cfg.ativo or cfg.aceite_em is null or c.situacao <> 'ligada' then return jsonb_build_object('ok', false, 'motivo', 'desligada', 'criados', 0, 'atualizados', 0); end if;
  for j in select x from jsonb_array_elements(case when jsonb_typeof(p_alertas) = 'array' then p_alertas else '[]'::jsonb end) x limit 20 loop
    cat := j->>'categoria';
    if cat is null or cat not in ('mencao','alvara','honorario','duvida') then continue; end if;
    ass := case when j->>'assunto' ~ '^[a-z0-9_]{1,60}$' then j->>'assunto' else 'outro' end;
    pri := case when j->>'prioridade' = any (ord) then j->>'prioridade' else 'normal' end;
    pz := app.muse_data(j->>'prazo');
    select array_agg(e.id) into ids from public.muse_eventos e where e.reserva = p_reserva and e.id::text in (select jsonb_array_elements_text(case when jsonb_typeof(j->'mensagens') = 'array' then j->'mensagens' else '[]'::jsonb end));
    if ids is null then select array[max(e.id)] into ids from public.muse_eventos e where e.reserva = p_reserva; end if;
    sens := cat = 'honorario' or coalesce(j->>'possivel' = 'honorario', false) or coalesce(j->>'natureza_pagamento' = 'honorario_contabil', false);
    select jsonb_agg(jsonb_build_object('em', e.recebido_em, 't', left(case when e.autor <> '' then e.autor || ': ' else '' end || e.texto, 8000)) order by e.recebido_em, e.id), count(*), max(e.recebido_em), (array_agg(e.id order by e.recebido_em, e.id))[1],
      coalesce((array_agg(e.autor order by e.recebido_em, e.id) filter (where e.autor <> ''))[1], ''), (array_agg(e.extra->>'link' order by e.recebido_em, e.id) filter (where e.extra->>'link' ~ '^https://[^\s"<>]+$'))[1]
      into tre, qtd, ult, ev, aut, lk from public.muse_eventos e where e.id = any (ids);
    a := null;
    if coalesce(j->>'continua','') <> '' then select * into a from public.muse_alertas where org_id = c.org_id and conversa_id = c.id and id::text = j->>'continua' for no key update; end if;
    -- outro assunto (honorário em cima de menção, por exemplo) vira alerta próprio
    if a.id is not null and a.categoria <> cat and 'duvida' not in (a.categoria, cat) then a := null; end if;
    if a.id is null then
      select * into a from public.muse_alertas where org_id = c.org_id and conversa_id = c.id and categoria = cat and assunto = ass and status = 'resolvido' and resolvido_em > now() - interval '48 hours' order by resolvido_em desc limit 1 for no key update;
    end if;
    if a.id is not null and a.status = 'resolvido' and a.resolvido_em <= now() - interval '48 hours' then a := null; end if;
    if a.id is null then
      insert into public.muse_alertas(org_id, conversa_id, plataforma, categoria, assunto, possivel, prioridade, contato, empresa_id, empresa_origem, empresa_confirmada, candidatas, resumo, providencia, motivo, prazo, confianca, trechos, mensagem, sensivel, mensagens, link, evento_id, modelo, ultima_mensagem_em)
        values (c.org_id, c.id, c.plataforma, cat, ass, case when j->>'possivel' in ('mencao','alvara','honorario') then j->>'possivel' end, pri, aut, c.empresa_id, case when c.empresa_id is not null then c.vinculo end,
          c.empresa_id is not null and c.empresa_confirmada, c.candidatas, left(coalesce(j->>'resumo',''), 240), left(coalesce(j->>'providencia',''), 200), left(j->>'motivo', 160), pz,
          case when jsonb_typeof(j->'confianca') = 'number' then least(greatest((j->>'confianca')::numeric, 0), 1) end, app.muse_trechos(tre, '-infinity'), app.muse_juntar(app.muse_trechos(tre, '-infinity')), sens, qtd, lk, ev, left(p_uso->>'modelo', 80), ult) returning id into novo;
      perform app.muse_marcar(c.org_id, novo, 'criado', null, 'novo');
      cri := cri + 1; continue;
    end if;
    vivo := a.tarefa_id is null or app.muse_tarefa_viva(c.org_id, a.tarefa_id);
    reab := a.status = 'resolvido' or (a.status <> 'ignorado' and not vivo);
    st := case when reab then 'pendente' else a.status end;
    sobe := a.status <> 'ignorado' and (reab or cat = 'mencao' or array_position(ord, pri) > array_position(ord, a.prioridade) or (pz is not null and a.prazo is null));
    tre := app.muse_trechos(a.trechos || tre, now() - make_interval(days => cfg.retencao_dias));
    update public.muse_alertas x set status = st, sensivel = x.sensivel or sens, reavisar = st = 'em_andamento' and (x.reavisar or (pri = 'urgente' and x.prioridade <> 'urgente')), resolvido_em = case when reab then null else x.resolvido_em end, resolvido_por = case when reab then null else x.resolvido_por end, tarefa_id = case when vivo then x.tarefa_id end,
      categoria = case when x.categoria = 'duvida' then cat else x.categoria end, assunto = case when x.categoria = 'duvida' then ass else x.assunto end,
      prioridade = case when array_position(ord, pri) > array_position(ord, x.prioridade) then pri else x.prioridade end, prazo = coalesce(pz, x.prazo),
      resumo = coalesce(nullif(left(j->>'resumo', 240), ''), x.resumo), providencia = coalesce(nullif(left(j->>'providencia', 200), ''), x.providencia),
      trechos = tre, mensagem = app.muse_juntar(tre), mensagens = x.mensagens + qtd, link = coalesce(x.link, lk), modelo = coalesce(left(p_uso->>'modelo', 80), x.modelo),
      ultima_mensagem_em = greatest(x.ultima_mensagem_em, ult), versao = x.versao + 1, aviso = x.aviso + case when sobe then 1 else 0 end, atualizado_em = now() where x.id = a.id;
    perform app.muse_marcar(c.org_id, a.id, case when reab then 'reaberto' else 'atualizado' end, a.status, st);
    atu := atu + 1;
  end loop;
  update public.muse_eventos set estado = 'concluido', reserva = null, reservado_ate = null, proxima_em = null, erro_codigo = null where reserva = p_reserva;
  insert into public.muse_uso as u (org_id, dia, tokens_entrada, tokens_saida, ms) values (c.org_id, app.muse_dia(),
      coalesce((coalesce(p_uso->>'tokens_entrada', p_uso->>'tin'))::numeric, 0)::bigint, coalesce((coalesce(p_uso->>'tokens_saida', p_uso->>'tout'))::numeric, 0)::bigint, coalesce((p_uso->>'ms')::numeric, 0)::bigint)
    on conflict (org_id, dia) do update set tokens_entrada = u.tokens_entrada + excluded.tokens_entrada, tokens_saida = u.tokens_saida + excluded.tokens_saida, ms = u.ms + excluded.ms;
  update public.muse_config set ultimo_ok = now(), ultimo_erro = null where org_id = c.org_id;
  return jsonb_build_object('ok', true, 'criados', cri, 'atualizados', atu);
end $$;

create or replace function public.muse_lote_falhar(p_reserva uuid, p_codigo text, p_definitivo boolean default false, p_espera int default 0) returns jsonb language plpgsql security definer set search_path = '' as $$
declare o uuid; n int; cod text := coalesce(nullif(left(regexp_replace(lower(coalesce(p_codigo,'')), '[^a-z0-9_]', '', 'g'), 40), ''), 'erro');
begin
  select org_id into o from public.muse_eventos where reserva = p_reserva and estado = 'processando' limit 1;
  perform 1 from public.muse_config where org_id = o for no key update;
  if coalesce(p_definitivo, false) then
    update public.muse_eventos set estado = 'fila', reserva = null, reservado_ate = null, proxima_em = null, erro_codigo = cod where reserva = p_reserva and estado = 'processando';
  else
    update public.muse_eventos e set tentativas = e.tentativas + 1, estado = case when e.tentativas >= 4 then 'erro' else 'fila' end, reserva = null, reservado_ate = null, erro_codigo = cod,
      proxima_em = case when e.tentativas < 4 then now() + greatest((array[interval '30 seconds', interval '2 minutes', interval '10 minutes', interval '1 hour'])[e.tentativas + 1], make_interval(secs => least(greatest(coalesce(p_espera, 0), 0), 86400))) end
      where e.reserva = p_reserva and e.estado = 'processando';
  end if;
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('ok', false, 'mensagens', 0); end if;
  update public.muse_config set ultimo_erro = cod, pausada_ate = case when p_definitivo then now() + interval '10 minutes' else pausada_ate end where org_id = o;
  return jsonb_build_object('ok', true, 'mensagens', n);
end $$;

create or replace function public.muse_conversa_identificar(p_conversa uuid, p_empresa text, p_vinculo text, p_pontos int default null, p_candidatas text[] default '{}', p_confirmada boolean default null) returns boolean language plpgsql security definer set search_path = '' as $$
declare c public.muse_conversas; cand text[]; ok boolean := p_empresa is not null and coalesce(p_confirmada, p_vinculo in ('telefone','grupo'), false);
begin
  c := app.muse_conferida(p_conversa);
  if c.id is null or c.vinculo is not distinct from 'manual' or c.tipo_contato <> 'cliente' then return false; end if;
  if p_empresa is not null and (p_vinculo is null or p_vinculo not in ('telefone','grupo','nome') or not app.muse_empresa_ok(c.org_id, p_empresa)) then return false; end if;
  select coalesce(array_agg(x), '{}') into cand from (select x from unnest(p_candidatas) x where app.muse_empresa_ok(c.org_id, x) limit 10) y;
  update public.muse_conversas set empresa_id = p_empresa, vinculo = case when p_empresa is not null then p_vinculo end, vinculo_pontos = p_pontos, candidatas = cand, empresa_confirmada = ok where id = c.id;
  update public.muse_alertas a set empresa_id = p_empresa, empresa_origem = case when p_empresa is not null then p_vinculo end, empresa_confirmada = ok, candidatas = cand, versao = a.versao + 1, atualizado_em = now()
    where a.org_id = c.org_id and a.conversa_id = c.id and a.status in ('novo','pendente','em_andamento') and a.empresa_origem is distinct from 'manual' and (a.empresa_id is distinct from p_empresa or a.candidatas is distinct from cand or a.empresa_confirmada <> ok);
  return true;
end $$;

-- p_desde vem do relógio do PC: data no futuro ou velha demais vira agora
create or replace function public.muse_coletor_sinal(p_org uuid, p_estado text, p_desde timestamptz default null) returns void language sql security definer set search_path = '' as $$
  update public.muse_config set coletor_em = now(), coletor_estado = case when p_estado in ('conectado','qr','desligado') then p_estado else 'desconectado' end,
    -- continua do mesmo lado (no ar ou fora): vale a data que já estava; computador que ficou mudo não pode dizer que seguiu conectado
    coletor_desde = case when coletor_desde is not null and (coletor_estado = 'desligado') = (p_estado = 'desligado') and (coletor_estado = 'conectado') = (p_estado = 'conectado') and not (p_estado = 'conectado' and coletor_em < now() - interval '10 minutes') then coletor_desde
      when p_desde between now() - interval '30 days' and now() then p_desde else now() end
   where org_id = p_org
$$;

create or replace function public.muse_limpar() returns jsonb language plpgsql security definer set search_path = '' as $$
declare e int; m int; a int; c int;
begin
  delete from public.muse_eventos x using public.muse_config k where k.org_id = x.org_id and x.recebido_em < now() - make_interval(days => k.retencao_dias); get diagnostics e = row_count;
  update public.muse_alertas x set trechos = v.t, mensagem = app.muse_juntar(v.t), motivo = case when x.criado_em >= v.ini then x.motivo end
    from (select l.id, z.ini, app.muse_trechos(l.trechos, z.ini) t from public.muse_alertas l join public.muse_config k on k.org_id = l.org_id, lateral (select now() - make_interval(days => k.retencao_dias) ini) z
      where (l.criado_em < z.ini and l.motivo is not null) or (l.trechos#>>'{0,em}')::timestamptz < z.ini) v where v.id = x.id; get diagnostics m = row_count;
  -- alerta parado também vence: aberto conta da última mensagem; fechado, da última mudança
  delete from public.muse_alertas x using public.muse_config k where k.org_id = x.org_id and case when x.status in ('resolvido','ignorado') then x.atualizado_em else x.ultima_mensagem_em end < now() - make_interval(days => k.retencao_alerta_dias); get diagnostics a = row_count;
  -- conversa que entrou sozinha (modo "todas"), sem decisão de ninguém e sem nada dentro
  delete from public.muse_conversas x using public.muse_config k where k.org_id = x.org_id and x.autorizado_por is null and x.situacao = 'ligada' and x.vinculo is distinct from 'manual' and x.ultima_em < now() - make_interval(days => k.retencao_alerta_dias)
    and not exists (select 1 from public.muse_alertas l where l.org_id = x.org_id and l.conversa_id = x.id) and not exists (select 1 from public.muse_eventos l where l.org_id = x.org_id and l.conversa_id = x.id); get diagnostics c = row_count;
  return jsonb_build_object('mensagens', e, 'textos', m, 'alertas', a, 'conversas', c);
end $$;

-- ===== Permissões: REVOKE explícito, para não depender das permissões padrão =====
do $$
declare t text; f regprocedure;
begin
  foreach t in array array['muse_config','muse_contas','muse_conversas','muse_eventos','muse_alertas','muse_alerta_hist','muse_entregas','muse_auditoria','muse_uso'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on table public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
    execute format('drop policy if exists "muse ve" on public.%I', t);
    execute format('create policy "muse ve" on public.%I for select to authenticated using (org_id = (select app.minha_org()) and (select %s))', t,
      case t when 'muse_auditoria' then 'app.muse_pode() and app.e_total()' when 'muse_entregas' then 'app.muse_pode()) and usuario = (select auth.uid()' else 'app.muse_pode()' end);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','app') and p.proname like 'muse\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
revoke all on sequence public.muse_eventos_id_seq, public.muse_alerta_hist_id_seq, public.muse_auditoria_id_seq from public, anon, authenticated;

grant execute on function app.muse_pode() to authenticated;
grant execute on function public.muse_estado(), public.muse_pulso(int), public.muse_aviso_confirmar(uuid[]), public.muse_listar(jsonb), public.muse_detalhe(uuid), public.muse_alerta_status(uuid, text, text, int), public.muse_alerta_reclassificar(uuid, text),
  public.muse_vincular(uuid, text, text), public.muse_alerta_empresa(uuid, text), public.muse_conversas_salvar(jsonb), public.muse_conversas_listar(), public.muse_config_salvar(jsonb), public.muse_criar_tarefa(uuid, jsonb),
  public.muse_registrar_historico(uuid), public.muse_excluir(text, text), public.muse_auditoria_listar(), public.muse_reprocessar() to authenticated;
grant execute on function public.muse_acesso(uuid, text), public.muse_uso_contar(uuid), public.muse_conta_org(text, text), public.muse_ingerir(uuid, jsonb), public.muse_lote_pegar(uuid, text), public.muse_lote_reler(uuid, uuid), public.muse_lote_corrigir(uuid, uuid), public.muse_lote_concluir(uuid, jsonb, jsonb), public.muse_lote_falhar(uuid, text, boolean, int),
  public.muse_conversa_identificar(uuid, text, text, int, text[], boolean), public.muse_coletor_sinal(uuid, text, timestamptz), public.muse_limpar() to service_role;

-- ===== Tempo real e limpeza diária (só onde existirem) =====
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime' and not puballtables)
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'muse_alertas') then
    alter publication supabase_realtime add table public.muse_alertas;
  end if;
  -- 06:17 UTC = 03:17 em São Paulo; agendar com o mesmo nome substitui, não duplica
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    perform cron.schedule('muse-limpar', '17 6 * * *', 'select public.muse_limpar()');
  end if;
end $$;
