-- Rodado por muse_central.sh depois de aplicar a migração. Nomes e dados inventados.
\set QUIET on
create schema t; grant usage on schema t to authenticated, service_role, anon;
create function t.ok(d text, c boolean) returns text language plpgsql as $$ begin if c is true then return 'ok - ' || d; end if; raise exception 'FALHOU - %', d; end $$;
create function t.org(l text) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-00000000000' || case l when 'A' then '1' when 'B' then '2' else '3' end)::uuid $$;
create function t.uid(n text) returns uuid language sql immutable as $$ select md5(n)::uuid $$;
-- roda um comando como se fosse a tela (papel, sessão e cabeçalho x-app); devolve o resultado ou "ERRO código mensagem"
create function t.como(q text, a text, cmd text, papel text default 'authenticated') returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claims', case when q = '' then '' else jsonb_build_object('sub', t.uid(q))::text end, true), set_config('request.headers', jsonb_build_object('x-app', a)::text, true), set_config('role', papel, true);
  execute cmd into r;
  perform set_config('role', 'none', true), set_config('request.jwt.claims', '', true), set_config('request.headers', '', true);
  return r;
exception when others then return 'ERRO ' || sqlstate || ' ' || sqlerrm; end $$;
create function t.srv(cmd text) returns text language sql as $$ select t.como('', '', cmd, 'service_role') $$;
create function t.msg(c text, ch text, tx text, em timestamptz default now()) returns jsonb language sql as $$ select jsonb_build_object('plataforma','whatsapp','externo_id','titulo:'||c,'titulo',c,'tipo','grupo','chave',ch,'autor','Fulano','texto',tx,'recebido_em',em) $$;
create function t.conv(c text) returns uuid language sql as $$ select id from public.muse_conversas where externo_id = 'titulo:' || c and org_id = t.org('A') $$;
create function t.envelhecer() returns void language sql as $$ update public.muse_eventos set criado_em = criado_em - interval '2 minutes' $$;
create function t.pegar() returns jsonb language sql as $$ select t.srv($q$select public.muse_lote_pegar(t.org('A'), 'local')$q$)::jsonb $$;
create function t.concluir(l jsonb, a jsonb) returns jsonb language sql as $$ select t.srv(format('select public.muse_lote_concluir(%L, %L, %L)', l->>'reserva', a, '{"tokens_entrada":10,"tokens_saida":5,"ms":100,"modelo":"muse-teste"}'))::jsonb $$;
create function t.al(cat text, ass text, pri text, ids jsonb, mais jsonb default '{}') returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('categoria',cat,'assunto',ass,'prioridade',pri,'confianca',0.9,'resumo','Resumo','providencia','Fazer algo','mensagens',ids) || mais) $$;
-- entra uma mensagem na conversa e já reserva o lote
create function t.lote(c text, ch text, tx text) returns jsonb language plpgsql as $$
begin perform t.srv(format('select public.muse_ingerir(t.org(''A''), %L)', jsonb_build_array(t.msg(c, ch, tx)))); perform t.envelhecer(); return t.pegar(); end $$;
create function t.alerta_novo(o text) returns uuid language sql as $$
  insert into public.muse_alertas(org_id, conversa_id, plataforma, categoria, prioridade, resumo, mensagem) select t.org(o), id, 'whatsapp', 'alvara', 'normal', 'Teste', 'texto original' from public.muse_conversas where org_id = t.org(o) order by criado_em limit 1 returning id $$;
create function t.reservar(q text, a text, al text) returns int language sql as $$ select count(*)::int from jsonb_array_elements(t.como(q, a, 'select public.muse_pulso()')::jsonb->'avisar') x where x->>'id' = al $$;
create function t.confirmar(q text, a text, al text) returns text language sql as $$ select t.como(q, a, format('select public.muse_aviso_confirmar(array[%L]::uuid[])', al)) $$;
-- reserva e, se veio, mostra e confirma: o caminho normal de um aparelho
create function t.avisos(q text, a text, al text) returns int language plpgsql as $$ declare n int := t.reservar(q, a, al); begin if n > 0 then perform t.confirmar(q, a, al); end if; return n; end $$;
create function t.preparar_lotes() returns void language plpgsql as $$
begin
  delete from public.muse_eventos; delete from public.muse_uso; update public.muse_config set pausada_ate = null, limite_dia = 200;
  insert into public.muse_eventos(org_id, conversa_id, chave, texto, recebido_em, criado_em) select t.org('A'), t.conv(c), c || n, 'oi', now() - interval '3 minutes', now() - interval '2 minutes' from unnest(array['c1','c2']) c, generate_series(1,3) n;
end $$;
grant execute on all functions in schema t to authenticated, service_role, anon;

insert into public.orgs(id, nome) values (t.org('A'),'Org A'),(t.org('B'),'Org B'),(t.org('P'),'Painel');
insert into public.membros(user_id, org_id, nome, papel, ativo) values (t.uid('dir'),t.org('A'),'Diretora','diretoria',true),(t.uid('ges'),t.org('A'),'Gestor','gestor',true),(t.uid('col'),t.org('A'),'Colab','colaborador',true),(t.uid('ina'),t.org('A'),'Inativa','diretoria',false),(t.uid('dirB'),t.org('B'),'Diretor B','diretoria',true);
insert into public.membros_ctl(user_id, org_id, nome, papel) values (t.uid('dir'),t.org('P'),'Diretora','diretoria'),(t.uid('soPainel'),t.org('P'),'So Painel','diretoria');
insert into public.operacionais(app, org_id, user_id) values ('gestor',t.org('A'),t.uid('ope'));
insert into public.docs(org_id, col, id, data) values (t.org('A'),'empresas','empA','{"razao":"Padaria São João LTDA"}'),(t.org('A'),'empresas','empA2','{"razao":"Outra"}'),(t.org('B'),'empresas','empB','{"razao":"Da B"}');

\echo # acesso
select t.ok('anon não executa nenhuma função nem lê nenhuma tabela', not exists (select 1 from pg_proc p where p.proname like 'muse\_%' and has_function_privilege('anon', p.oid, 'execute')) and not exists (select 1 from pg_class c where c.relnamespace='public'::regnamespace and c.relkind = 'r' and c.relname like 'muse\_%' and has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate,references,trigger')));
select t.ok('tela só tem SELECT nas 9 tabelas, todas com RLS', (select count(*) = 9 and bool_and(relrowsecurity and has_table_privilege('authenticated', oid, 'select') and not has_table_privilege('authenticated', oid, 'insert,update,delete,truncate,references,trigger')) from pg_class where relnamespace='public'::regnamespace and relkind='r' and relname like 'muse\_%'));
select t.ok('funções do servidor são só do service_role', (select count(*) = 12 and bool_and(not has_function_privilege('authenticated', oid, 'execute') and has_function_privilege('service_role', oid, 'execute')) from pg_proc where pronamespace='public'::regnamespace and proname in ('muse_acesso','muse_ingerir','muse_lote_pegar','muse_lote_concluir','muse_lote_falhar','muse_conversa_identificar','muse_coletor_sinal','muse_limpar','muse_conta_org','muse_lote_reler','muse_lote_corrigir','muse_uso_contar')));
select t.ok('funções da tela são só da tela', (select count(*) = 17 and bool_and(not has_function_privilege('service_role', oid, 'execute')) from pg_proc where pronamespace='public'::regnamespace and proname like 'muse\_%' and has_function_privilege('authenticated', oid, 'execute')));
select t.ok('no esquema app, a tela só chama muse_pode', (select array_agg(proname::text) = '{muse_pode}' from pg_proc where pronamespace='app'::regnamespace and proname like 'muse\_%' and has_function_privilege('authenticated', oid, 'execute')));
select t.ok('todas as funções têm search_path vazio', not exists (select 1 from pg_proc where proname like 'muse\_%' and not coalesce(proconfig @> array['search_path=""'], false)));
select t.ok('service_role segue sem acesso ao esquema app', not has_schema_privilege('service_role','app','usage'));
select t.ok('diretoria vê e configura', t.como('dir','gestor','select public.muse_estado()')::jsonb @> '{"pode":true,"pode_configurar":true,"config":{"ativo":false,"quem_ve":"diretoria"},"contas":[],"fila":0,"fila_erro":0,"uso_hoje":0}');
select t.ok(q || ' não vê (quem_ve = diretoria)', t.como(q,'gestor','select public.muse_estado()')::jsonb = '{"pode":false,"pode_configurar":false}' and t.como(q,'gestor','select public.muse_pulso()') like 'ERRO 42501%' and t.como(q,'gestor','select public.muse_listar()') like 'ERRO 42501%' and t.como(q,'gestor','select count(*) from public.muse_config') = '0') from unnest(array['ges','col','ina','ope','ninguem']) q;
select t.ok('anon barrado na chamada', t.como('','gestor','select public.muse_estado()','anon') like 'ERRO 42501%');
select t.ok('escrita direta na tabela é barrada', t.como('dir','gestor','update public.muse_config set ativo = true returning 1') like 'ERRO 42501%');

\echo # configuração e conversas
select t.ok('não liga sem autorizar o envio', t.como('dir','gestor',$$select public.muse_config_salvar('{"ativo":true}')$$) like 'ERRO 22023 Para ligar%');
select t.ok('valor fora da faixa, texto no lugar de número e campo desconhecido são recusados', t.como('dir','gestor',$$select public.muse_config_salvar('{"limite_dia":0}')$$) like 'ERRO 22023 Valor%') as x \gset
select t.ok('valor fora da faixa, texto no lugar de número e campo desconhecido são recusados', t.como('dir','gestor',$$select public.muse_config_salvar('{"limite_dia":"abc"}')$$) like 'ERRO 22023 Confira%') as x \gset
select t.ok('valor fora da faixa, texto no lugar de número e campo desconhecido são recusados', t.como('dir','gestor',$$select public.muse_config_salvar('{"org_id":"x"}')$$) like 'ERRO 22023 Config%');
select t.ok('liga com aceite e registra quem autorizou', (t.como('dir','gestor',$$select public.muse_config_salvar('{"aceite":true,"ativo":true,"nomes_mencao":["Lucas"," Lucas "],"quem_ve":"gestor"}')$$)::jsonb->'config') @> jsonb_build_object('ativo',true,'aceite_por',t.uid('dir'),'nomes_mencao',array['Lucas']));
select t.ok('com quem_ve = gestor: gestor vê, mas não configura; colaborador e operacional seguem fora', t.como('ges','gestor','select public.muse_estado()')::jsonb @> '{"pode":true,"pode_configurar":false}') as x \gset
select t.ok('com quem_ve = gestor: gestor vê, mas não configura; colaborador e operacional seguem fora', t.como('ges','gestor',$$select public.muse_config_salvar('{"limite_dia":5}')$$) like 'ERRO 42501%') as x \gset
select t.ok('com quem_ve = gestor: gestor vê, mas não configura; colaborador e operacional seguem fora', t.como('ges','gestor',$$select public.muse_excluir('tudo')$$) like 'ERRO 42501%') as x \gset
select t.ok('com quem_ve = gestor: gestor vê, mas não configura; colaborador e operacional seguem fora', t.como('ges','gestor','select public.muse_auditoria_listar()') like 'ERRO 42501%') as x \gset
select t.ok('com quem_ve = gestor: gestor vê, mas não configura; colaborador e operacional seguem fora', t.como('col','gestor','select public.muse_pulso()') like 'ERRO 42501%') as x \gset
select t.ok('com quem_ve = gestor: gestor vê, mas não configura; colaborador e operacional seguem fora', t.como('ope','gestor','select public.muse_pulso()') like 'ERRO 42501%') as x \gset
select t.ok('com quem_ve = gestor: gestor vê, mas não configura; colaborador e operacional seguem fora', t.como('ina','gestor','select public.muse_pulso()') like 'ERRO 42501%');
select t.ok('muse_acesso separa Gestor e Painel sem recuo', t.srv(format('select public.muse_acesso(%L,''gestor'')',t.uid('soPainel')))::jsonb = '{"org_id":null,"pode":false,"pode_configurar":false,"motor":"local","modelo_local":null}') as x \gset
select t.ok('muse_acesso separa Gestor e Painel sem recuo', t.srv(format('select public.muse_acesso(%L,''controle'')',t.uid('soPainel')))::jsonb @> jsonb_build_object('org_id',t.org('P'),'pode',true)) as x \gset
select t.ok('muse_acesso separa Gestor e Painel sem recuo', t.srv(format('select public.muse_acesso(%L,''outro'')',t.uid('dir')))::jsonb @> '{"pode":false}') as x \gset
select t.ok('muse_acesso separa Gestor e Painel sem recuo', t.srv(format('select public.muse_acesso(%L,''gestor'')',t.uid('ges')))::jsonb @> '{"pode":true,"pode_configurar":false}') as x \gset
select t.ok('muse_acesso separa Gestor e Painel sem recuo', t.srv(format('select public.muse_acesso(%L,''gestor'')',t.uid('ina')))::jsonb @> '{"pode":false}') as x \gset
select t.ok('muse_acesso separa Gestor e Painel sem recuo', t.srv(format('select public.muse_acesso(%L,''gestor'')',t.uid('col')))::jsonb @> '{"pode":false}') as x \gset
select t.ok('muse_acesso separa Gestor e Painel sem recuo', t.srv(format('select public.muse_acesso(%L,''gestor'')',t.uid('ope')))::jsonb @> '{"pode":false}');
select t.ok('conversa não autorizada não entra', t.srv($$select public.muse_ingerir(t.org('A'), jsonb_build_array(t.msg('c1','k0','oi')))$$)::jsonb @> '{"aceitas":0,"recusadas":1}');
select t.ok('salva conversas em lote; gestor não autoriza', t.como('dir','gestor',$$select public.muse_conversas_salvar('[{"plataforma":"whatsapp","externo_id":"titulo:c1","titulo":"c1","tipo":"grupo","situacao":"ligada"},{"plataforma":"whatsapp","externo_id":"titulo:c2","titulo":"c2","situacao":"ligada"},{"plataforma":"whatsapp","externo_id":"titulo:cx","titulo":"cx","situacao":"bloqueada"}]')$$)::jsonb @> '{"salvas":3}') as x \gset
select t.ok('salva conversas em lote; gestor não autoriza', t.como('ges','gestor',$$select public.muse_conversas_salvar('[]')$$) like 'ERRO 42501%') as x \gset
select t.ok('salva conversas em lote; gestor não autoriza', jsonb_array_length(t.como('ges','gestor','select public.muse_conversas_listar()')::jsonb) = 3);

select t.ok('começa no computador (sem custo); serviço pago exige os dois aceites (custo e envio à Meta), e só a diretoria muda', t.como('dir','gestor','select public.muse_estado()')::jsonb#>>'{config,motor}' = 'local'
  and t.como('dir','gestor',$$select public.muse_config_salvar('{"motor":"api"}')$$) like 'ERRO 22023 Para usar o serviço pago%' and t.como('dir','gestor',$$select public.muse_config_salvar('{"motor":"api","aceite_custo":true}')$$) like 'ERRO 22023 Para usar%' and t.como('dir','gestor',$$select public.muse_config_salvar('{"motor":"api","aceite_custo":true,"aceite_meta":"true"}')$$) like 'ERRO 22023 Para usar%'
  and t.como('dir','gestor',$$select public.muse_config_salvar('{"motor":"outro"}')$$) like 'ERRO 22023 Escolha onde%' and t.como('ges','gestor',$$select public.muse_config_salvar('{"motor":"api","aceite_custo":true,"aceite_meta":true}')$$) like 'ERRO 42501%');
select t.ok('identificador do WhatsApp oficial sem telefone e de grupo é aceito', t.como('dir','gestor',$$select public.muse_conversas_salvar('[{"plataforma":"whatsapp","externo_id":"usr:BR.1","situacao":"ligada"},{"plataforma":"whatsapp","externo_id":"grupo:9","situacao":"ligada"}]')$$)::jsonb @> '{"salvas":2}' and t.como('dir','gestor',$$select public.muse_conversas_salvar('[{"plataforma":"whatsapp","externo_id":"grupo:","situacao":"ligada"}]')$$) like 'ERRO 22023%');
delete from public.muse_conversas where externo_id ~ '^(usr|grupo):';

\echo # modelo do computador e aceite do WhatsApp
select t.ok('começa com o modelo recomendado; a hora do servidor vem junto', (select x#>>'{config,modelo_local}' = 'qwen3.5:4b' and (x->>'agora')::timestamptz between now() - interval '1 minute' and now() + interval '1 minute' from (select t.como('dir','gestor','select public.muse_estado()')::jsonb x) y));
select t.ok('modelo da nuvem, com barra, vazio, nulo ou estranho é recusado', bool_and(t.como('dir','gestor',format('select public.muse_config_salvar(%L)', jsonb_build_object('modelo_local', m))) like 'ERRO 22023 Escolha um modelo%')) from unnest(array['gpt-oss:20b-cloud','qwen:Cloud','alguem/qwen:2b','',null,'QWEN:2b','a b','x:','x:y:z','../x','https://a.b',repeat('a',62)]) m;
select t.ok('troca o modelo; gestor não troca; a tabela também recusa', t.como('dir','gestor',$$select public.muse_config_salvar('{"modelo_local":"granite4.2:3b"}')$$)::jsonb#>>'{config,modelo_local}' = 'granite4.2:3b' and t.como('ges','gestor',$$select public.muse_config_salvar('{"modelo_local":"x:1"}')$$) like 'ERRO 42501%' and t.srv($$update public.muse_config set modelo_local = 'x-cloud' returning 1$$) like 'ERRO 23514%');
select t.ok('sem o aceite do WhatsApp, o que o programa do PC lê é recusado, em qualquer modo', t.srv($$select public.muse_ingerir(t.org('A'), jsonb_build_array(t.msg('c1','aw1','oi')))$$)::jsonb @> '{"aceitas":0,"recusadas":1,"excesso":[]}') as x \gset
update public.muse_config set modo_conversas = 'todas' where org_id = t.org('A');
select t.ok('sem o aceite do WhatsApp, o que o programa do PC lê é recusado, em qualquer modo', t.srv($$select public.muse_ingerir(t.org('A'), jsonb_build_array(t.msg('c1','aw1','oi'), t.msg('nova','aw2','oi')))$$)::jsonb @> '{"aceitas":0,"recusadas":2}' and t.conv('nova') is null) as x \gset
select t.ok('sem o aceite do WhatsApp, o que o programa do PC lê é recusado, em qualquer modo', t.srv($$select public.muse_ingerir(t.org('A'), jsonb_build_array(t.msg('c1','aw3','oficial') || '{"externo_id":"tel:5500900000009"}'))$$)::jsonb @> '{"aceitas":1}');
update public.muse_config set modo_conversas = 'escolhidas' where org_id = t.org('A'); delete from public.muse_eventos; delete from public.muse_conversas where externo_id like 'tel:%';
select t.ok('aceite do WhatsApp: só verdadeiro ou falso, só a diretoria, com quem e quando', t.como('dir','gestor',$$select public.muse_config_salvar('{"aceite_whats":"sim"}')$$) like 'ERRO 22023%' and t.como('ges','gestor',$$select public.muse_config_salvar('{"aceite_whats":true}')$$) like 'ERRO 42501%' and t.como('dir','gestor','select public.muse_estado()')::jsonb#>>'{config,aceite_whats_em}' is null
  and (select x->>'aceite_whats_em' is not null and x->>'aceite_whats_por' = t.uid('dir')::text from (select t.como('dir','gestor',$$select public.muse_config_salvar('{"aceite_whats":true}')$$)::jsonb->'config' x) y)) as x \gset
select t.ok('aceite do WhatsApp: só verdadeiro ou falso, só a diretoria, com quem e quando', exists (select 1 from public.muse_auditoria where acao = 'aceite_whats' and usuario = t.uid('dir') and detalhe = '{"aceito":true}'));
select t.srv($$select public.muse_ingerir(t.org('A'), jsonb_build_array(t.msg('c1','aw4','oi')))$$) as x \gset
select t.ok('retirar o aceite apaga o que ainda não foi analisado; salvar outra coisa não mexe nele', :'x'::jsonb @> '{"aceitas":1}' and t.como('dir','gestor',$$select public.muse_config_salvar('{"limite_dia":200}')$$)::jsonb#>>'{config,aceite_whats_em}' is not null and (select count(*) = 1 from public.muse_eventos)) as x \gset
select t.ok('retirar o aceite apaga o que ainda não foi analisado; salvar outra coisa não mexe nele', t.como('dir','gestor',$$select public.muse_config_salvar('{"aceite_whats":false}')$$)::jsonb#>>'{config,aceite_whats_por}' is null) as x \gset
select t.ok('retirar o aceite apaga o que ainda não foi analisado; salvar outra coisa não mexe nele', not exists (select 1 from public.muse_eventos));
select t.como('dir','gestor',$$select public.muse_config_salvar('{"aceite_whats":true}')$$) as x \gset

\echo # entrada de mensagens
select t.ok('aceita, conta repetida e recusa inválida, bloqueada e velha demais', t.srv($$select public.muse_ingerir(t.org('A'), jsonb_build_array(t.msg('c1','k1','oi'),t.msg('c1','k1','oi'),t.msg('cx','k2','oi'),t.msg('c1','k3',''),t.msg('c1','k4','x',now()-interval '100 days'),'{"plataforma":"sms"}'::jsonb))$$)::jsonb = '{"aceitas":1,"repetidas":1,"recusadas":4,"excesso":[]}');
select t.ok('mais de 30 por minuto na conversa vira excesso, com as chaves para reenviar', (select r @> '{"aceitas":29,"recusadas":6}' and jsonb_array_length(r->'excesso') = 6 from (select t.srv($$select public.muse_ingerir(t.org('A'), (select jsonb_agg(t.msg('c1','r'||n,'oi') order by n) from generate_series(1,35) n))$$)::jsonb r) x));
select t.ok('org desligada recusa tudo', t.srv($$select public.muse_ingerir(t.org('B'), jsonb_build_array(t.msg('c1','k1','oi')))$$)::jsonb @> '{"aceitas":0,"recusadas":1}');
update public.muse_config set modo_conversas = 'todas' where org_id = t.org('A');
select t.ok('modo todas cria a conversa, mas respeita a bloqueada', t.srv($$select public.muse_ingerir(t.org('A'), jsonb_build_array(t.msg('nova','n1','oi'),t.msg('cx','n2','oi')))$$)::jsonb @> '{"aceitas":1,"recusadas":1}') as x \gset
select t.ok('modo todas cria a conversa, mas respeita a bloqueada', t.conv('nova') is not null);
update public.muse_config set modo_conversas = 'escolhidas' where org_id = t.org('A');
delete from public.muse_eventos;

\echo # fila
select t.srv($$select public.muse_ingerir(t.org('A'), jsonb_build_array(t.msg('c1','f1','primeira',now()-interval '3 minutes'),t.msg('c1','f2','segunda')))$$) is null as x \gset
select t.ok('espera 45 segundos de silêncio', t.pegar() is null);
select t.envelhecer() \gset
select t.pegar() as l \gset
select t.ok('lote traz conversa, config e mensagens em ordem', (:'l'::jsonb#>>'{eventos,0,texto}') = 'primeira' and jsonb_array_length(:'l'::jsonb->'eventos') = 2 and :'l'::jsonb#>>'{conversa,titulo}' = 'c1' and :'l'::jsonb#>'{config,nomes_mencao}' = '["Lucas"]' and :'l'::jsonb->'anteriores' = '[]' and :'l'::jsonb->'abertos' = '[]');
select t.ok('conversa reservada não sai de novo', t.pegar() is null);
select t.como('dir','gestor',$$select public.muse_config_salvar('{"modelo_local":"qwen3.5:4b"}')$$) as x \gset
select t.ok('o lote guarda o modelo com que saiu, mesmo que a escolha mude no meio', :'l'::jsonb#>>'{config,modelo_local}' = 'granite4.2:3b' and t.srv(format('select public.muse_lote_reler(t.org(''A''), %L)', :'l'::jsonb->>'reserva'))::jsonb#>>'{config,modelo_local}' = 'granite4.2:3b' and (t.srv(format('select public.muse_acesso(%L,''gestor'')',t.uid('dir')))::jsonb)->>'modelo_local' = 'qwen3.5:4b');
select t.ok('falha comum volta à fila com espera de 30s', t.srv(format('select public.muse_lote_falhar(%L,''fora'')', :'l'::jsonb->>'reserva'))::jsonb @> '{"ok":true,"mensagens":2}') as x \gset
select t.ok('falha comum volta à fila com espera de 30s', (select bool_and(estado='fila' and tentativas=1 and proxima_em between now()+interval '25 seconds' and now()+interval '30 seconds') from public.muse_eventos)) as x \gset
select t.ok('falha comum volta à fila com espera de 30s', t.pegar() is null);
do $$ declare l jsonb; e interval[] := array['2 minutes','10 minutes','1 hour']::interval[]; i int; begin
  for i in 1..3 loop update public.muse_eventos set proxima_em = null; l := t.pegar(); perform t.srv(format('select public.muse_lote_falhar(%L,''fora'')', l->>'reserva'));
    if not (select bool_and(estado='fila' and proxima_em - now() between e[i] - interval '5 seconds' and e[i] + interval '5 seconds') from public.muse_eventos) then raise exception 'FALHOU - espera %', e[i]; end if; end loop;
  update public.muse_eventos set proxima_em = null; l := t.pegar(); perform t.srv(format('select public.muse_lote_falhar(%L,''fora'')', l->>'reserva')); end $$;
select t.ok('esperas de 2min, 10min e 1h; na quinta falha vira erro', (select bool_and(estado='erro' and erro_codigo='fora' and tentativas=5) from public.muse_eventos));
select t.ok('estado mostra o erro e reprocessar devolve à fila', t.como('ges','gestor','select public.muse_estado()')::jsonb @> '{"fila_erro":2}') as x \gset
select t.ok('estado mostra o erro e reprocessar devolve à fila', t.como('ges','gestor','select public.muse_reprocessar()') = '2');
select t.pegar() as l \gset
select t.ok('p_espera maior que o padrão é respeitado', t.srv(format('select public.muse_lote_falhar(%L,''ocupado'',false,300)', :'l'::jsonb->>'reserva')) is not null) as x \gset
select t.ok('p_espera maior que o padrão é respeitado', (select bool_and(proxima_em > now()+interval '4 minutes') from public.muse_eventos));
update public.muse_eventos set proxima_em = null, tentativas = 0;
select t.pegar() as l \gset
select t.ok('falha definitiva não gasta tentativa e pausa a org por 10 min', t.srv(format('select public.muse_lote_falhar(%L,''chave'',true)', :'l'::jsonb->>'reserva')) is not null) as x \gset
select t.ok('falha definitiva não gasta tentativa e pausa a org por 10 min', (select bool_and(estado='fila' and tentativas=0) from public.muse_eventos)) as x \gset
select t.ok('falha definitiva não gasta tentativa e pausa a org por 10 min', t.pegar() is null) as x \gset
select t.ok('falha definitiva não gasta tentativa e pausa a org por 10 min', (select pausada_ate > now()+interval '9 minutes' and ultimo_erro='chave' from public.muse_config where org_id=t.org('A')));
update public.muse_config set pausada_ate = null;
select t.pegar() as l \gset
update public.muse_eventos set reservado_ate = now() - interval '1 second';
select t.pegar() as l2 \gset
select t.ok('reserva vencida é liberada, conta tentativa e a reserva antiga não conclui mais', :'l'::jsonb->>'reserva' <> :'l2'::jsonb->>'reserva') as x \gset
select t.ok('reserva vencida é liberada, conta tentativa e a reserva antiga não conclui mais', (select bool_and(tentativas=1) from public.muse_eventos)) as x \gset
select t.ok('reserva vencida é liberada, conta tentativa e a reserva antiga não conclui mais', t.concluir(:'l'::jsonb, '[]') @> '{"ok":false}');
select t.ok('concluir grava o alerta com contato, trecho e uso', t.concluir(:'l2'::jsonb, t.al('alvara','renovacao','normal',jsonb_build_array(:'l2'::jsonb#>'{eventos,1,id}'))) @> '{"ok":true,"criados":1}') as x \gset
select t.ok('concluir grava o alerta com contato, trecho e uso', (select mensagem='Fulano: segunda' and mensagens=1 and contato='Fulano' and status='novo' and modelo='muse-teste' and aviso=1 from public.muse_alertas)) as x \gset
select t.ok('concluir grava o alerta com contato, trecho e uso', (select tokens_entrada=10 and chamadas>0 from public.muse_uso)) as x \gset
select t.ok('concluir grava o alerta com contato, trecho e uso', (select bool_and(estado='concluido') from public.muse_eventos));
select t.ok('concluir de novo não duplica', t.concluir(:'l2'::jsonb, t.al('alvara','renovacao','normal','[]')) @> '{"ok":false}') as x \gset
select t.ok('concluir de novo não duplica', (select count(*)=1 from public.muse_alertas));
select id as al from public.muse_alertas \gset
select t.lote('c1','g1','terceira') as l \gset
select t.ok('próximo lote traz anteriores e abertos', jsonb_array_length(:'l'::jsonb->'anteriores') = 2 and :'l'::jsonb#>>'{abertos,0,id}' = :'al');
select t.ok('continua soma na mesma linha; sem novidade não sobe o aviso', t.concluir(:'l'::jsonb, t.al('alvara','renovacao','normal','[]',jsonb_build_object('continua',:'al'))) @> '{"atualizados":1,"criados":0}') as x \gset
select t.ok('continua soma na mesma linha; sem novidade não sobe o aviso', (select mensagens=2 and versao=2 and aviso=1 and mensagem like '%segunda%terceira' from public.muse_alertas));
select t.ok('prioridade maior ou prazo novo sobe o aviso', t.concluir(t.lote('c1','g2','x'), t.al('alvara','renovacao','alta','[]',jsonb_build_object('continua',:'al'))) @> '{"atualizados":1}') as x \gset
select t.ok('prioridade maior ou prazo novo sobe o aviso', (select aviso=2 and prioridade='alta' from public.muse_alertas)) as x \gset
select t.ok('prioridade maior ou prazo novo sobe o aviso', t.concluir(t.lote('c1','g3','x'), t.al('alvara','renovacao','baixa','[]',jsonb_build_object('continua',:'al','prazo','2027-01-10'))) is not null) as x \gset
select t.ok('prioridade maior ou prazo novo sobe o aviso', (select aviso=3 and prioridade='alta' and prazo='2027-01-10' from public.muse_alertas));
select t.ok('categoria inválida é descartada; prazo impossível vira vazio', t.concluir(t.lote('c1','g4','x'), t.al('boleto','x','alta','[]') || t.al('duvida','A B!','sei la','[]','{"prazo":"2026-02-31","possivel":"honorario"}')) @> '{"criados":1}') as x \gset
select t.ok('categoria inválida é descartada; prazo impossível vira vazio', (select assunto='outro' and prioridade='normal' and prazo is null and possivel='honorario' from public.muse_alertas where categoria='duvida'));
delete from public.muse_alertas where categoria='duvida';
select t.como('dir','gestor',format('select public.muse_alerta_status(%L,''resolvido'')',:'al')) is null as x \gset
select t.ok('resolvido há menos de 48h reabre como pendente', t.concluir(t.lote('c1','g5','de novo'), t.al('alvara','renovacao','normal','[]')) @> '{"atualizados":1,"criados":0}') as x \gset
select t.ok('resolvido há menos de 48h reabre como pendente', (select status='pendente' and resolvido_em is null from public.muse_alertas where id=:'al'));
update public.muse_alertas set status='resolvido', resolvido_em = now() - interval '49 hours' where id=:'al';
select t.ok('depois de 48h cria outro', t.concluir(t.lote('c1','g6','de novo'), t.al('alvara','renovacao','normal','[]')) @> '{"criados":1}');
update public.muse_config set limite_dia = (select chamadas from public.muse_uso);
select t.ok('limite diário segura a fila', t.lote('c1','h1','x') is null) as x \gset
select t.ok('limite diário segura a fila', (select count(*)=1 from public.muse_eventos where estado='fila'));
update public.muse_config set limite_dia = 200;
select t.ok('bloquear a conversa apaga o que estava na fila', t.como('dir','gestor',$$select public.muse_conversas_salvar('[{"plataforma":"whatsapp","externo_id":"titulo:c1","situacao":"bloqueada"}]')$$) not like 'ERRO%') as x \gset
select t.ok('bloquear a conversa apaga o que estava na fila', not exists (select 1 from public.muse_eventos where estado='fila')) as x \gset
select t.ok('bloquear a conversa apaga o que estava na fila', t.pegar() is null);
select t.como('dir','gestor',$$select public.muse_conversas_salvar('[{"plataforma":"whatsapp","externo_id":"titulo:c1","situacao":"ligada"}]')$$) is null as x \gset

\echo # motor local
delete from public.muse_eventos; delete from public.muse_alertas;
select t.srv($$select public.muse_ingerir(t.org('A'), jsonb_build_array(t.msg('c1','ml1','oi')))$$) is null as x \gset
select t.envelhecer() \gset
select t.ok('com o motor local, o caminho pago não recebe lote', t.srv($$select public.muse_lote_pegar(t.org('A'))$$) is null and t.srv($$select public.muse_lote_pegar(t.org('A'),'api')$$) is null and not exists (select 1 from public.muse_eventos where estado <> 'fila'));
insert into public.muse_alertas(org_id, conversa_id, plataforma, categoria, resumo, ultima_mensagem_em) select t.org('A'), t.conv('c1'), 'whatsapp', 'alvara', 'aberto ' || n, now() - n * interval '1 hour' from generate_series(1,2) n;
select t.pegar() as l \gset
select t.ok('reserva local dura 20 minutos', (select reservado_ate between now()+interval '19 minutes' and now()+interval '21 minutes' from public.muse_eventos where chave='ml1'));
create function t.reler(o text, r text) returns jsonb language sql as $$ select t.srv(format('select public.muse_lote_reler(t.org(%L), %L)', o, r))::jsonb $$;
select t.ok('reler devolve o mesmo lote; outra org e reserva inventada não veem nada', t.reler('A', :'l'::jsonb->>'reserva') = :'l'::jsonb and t.reler('B', :'l'::jsonb->>'reserva') is null and t.reler('A', gen_random_uuid()::text) is null);
update public.muse_alertas set status = 'ignorado', ultima_mensagem_em = now() where resumo = 'aberto 2';
select t.ok('alerta que mudou no meio não troca a ordem mostrada à MUSE', (select array_agg(x->>'id') from jsonb_array_elements(t.reler('A', :'l'::jsonb->>'reserva')->'abertos') x) = (select array_agg(x->>'id') from jsonb_array_elements(:'l'::jsonb->'abertos') x)) as x \gset
delete from public.muse_alertas where resumo = 'aberto 1';
select t.ok('alerta que mudou no meio não troca a ordem mostrada à MUSE', t.reler('A', :'l'::jsonb->>'reserva')#>>'{abertos,1,resumo}' = 'aberto 2' and t.reler('A', :'l'::jsonb->>'reserva')#>>'{abertos,0,id}' is null);
select t.ok('uma correção por lote, só para a própria org', t.srv(format('select public.muse_lote_corrigir(t.org(''B''), %L)', :'l'::jsonb->>'reserva')) = 'false' and t.srv(format('select public.muse_lote_corrigir(t.org(''A''), %L)', :'l'::jsonb->>'reserva')) = 'true' and t.srv(format('select public.muse_lote_corrigir(t.org(''A''), %L)', :'l'::jsonb->>'reserva')) = 'false');
update public.muse_config set pausada_ate = now() + interval '5 minutes', ultimo_erro = 'modelo' where org_id = t.org('A');
select t.srv($$select public.muse_ingerir(t.org('A'), jsonb_build_array(t.msg('c2','ml2','na fila')))$$) as x \gset
insert into public.muse_eventos(org_id, conversa_id, chave, texto, recebido_em, estado) values (t.org('A'), t.conv('c1'), 'ml3', 'ja lida', now() - interval '1 hour', 'concluido');
select t.como('dir','gestor',$$select public.muse_config_salvar('{"motor":"api","aceite_custo":true,"aceite_meta":true}')$$) as x \gset
select t.ok('trocar para o serviço pago: registra os dois aceites, tira a pausa e descarta o que chegou antes, com a contagem', :'x'::jsonb @> '{"descartadas":2,"fila":0,"config":{"motor":"api"}}' and :'x'::jsonb#>>'{config,aceite_meta_em}' is not null and :'x'::jsonb#>>'{config,aceite_meta_por}' = t.uid('dir')::text
  and (select count(*) = 2 and bool_and(reserva is null) from public.muse_eventos where estado = 'descartado') and (select pausada_ate is null and ultimo_erro is null from public.muse_config where org_id=t.org('A')) and exists (select 1 from public.muse_auditoria where acao='motor' and usuario=t.uid('dir') and detalhe @> '{"de":"local","para":"api","aceite_custo":true,"aceite_meta":true}'));
select t.ok('mensagem de antes do aceite é recusada mesmo que chegue depois; a nova entra', t.srv($$select public.muse_ingerir(t.org('A'), jsonb_build_array(t.msg('c1','ml4','atrasada', now() - interval '5 minutes'), t.msg('c1','ml5','nova', now() + interval '1 minute')))$$)::jsonb @> '{"aceitas":1,"recusadas":1}');
update public.muse_eventos set recebido_em = (select aceite_meta_em + interval '1 second' from public.muse_config where org_id = t.org('A')) where chave = 'ml5'; select t.envelhecer() \gset
select t.pegar() is null as sem_pc \gset
update public.muse_alertas set status = 'novo' where conversa_id = t.conv('c1');
select t.srv($$select public.muse_lote_pegar(t.org('A'))$$) as l \gset
select t.ok('no serviço pago o computador não recebe lote e a reserva é de 2 minutos', :'sem_pc' and (select reservado_ate < now() + interval '3 minutes' from public.muse_eventos where estado = 'processando'));
select t.ok('mensagem e alerta de antes do aceite não vão nem como contexto', :'l'::jsonb#>>'{eventos,0,chave}' = 'ml5' and :'l'::jsonb->'anteriores' = '[]' and :'l'::jsonb->'abertos' = '[]' and exists (select 1 from public.muse_alertas where conversa_id = t.conv('c1') and status = 'novo'));
select t.ok('voltar para o computador não pede nada', t.como('dir','gestor',$$select public.muse_config_salvar('{"motor":"local"}')$$)::jsonb#>>'{config,motor}' = 'local') as x \gset
select t.ok('voltar para o computador não pede nada', (select aceite_meta_em is null from public.muse_config where org_id = t.org('A')));
delete from public.muse_eventos;

\echo # desligar, bloquear e limite
select t.lote('c1','s1','x') as l \gset
update public.muse_conversas set situacao = 'bloqueada' where id = t.conv('c1');
select t.ok('conversa que deixou de ser lida: reler, corrigir e concluir recusam', t.reler('A', :'l'::jsonb->>'reserva') = '{"ok":false,"motivo":"desligada"}' and t.srv(format('select public.muse_lote_corrigir(t.org(''A''), %L)', :'l'::jsonb->>'reserva')) = 'false' and t.concluir(:'l'::jsonb, t.al('alvara','bloq','normal','[]')) @> '{"ok":false,"motivo":"desligada"}');
update public.muse_conversas set situacao = 'ligada' where id = t.conv('c1'); update public.muse_config set ativo = false where org_id = t.org('A');
select t.ok('módulo desligado: concluir recusa e nenhum alerta nasce', t.concluir(:'l'::jsonb, t.al('alvara','bloq','normal','[]')) @> '{"ok":false,"motivo":"desligada"}') as x \gset
select t.ok('módulo desligado: concluir recusa e nenhum alerta nasce', not exists (select 1 from public.muse_alertas where assunto = 'bloq'));
update public.muse_config set ativo = true where org_id = t.org('A');
select conversas_em as antes from public.muse_config where org_id = t.org('A') \gset
select t.como('dir','gestor',$$select public.muse_conversas_salvar('[{"plataforma":"whatsapp","externo_id":"titulo:c1","situacao":"bloqueada"}]')$$) as x \gset
select t.ok('bloquear apaga também o que está sendo analisado e muda conversas_em', not exists (select 1 from public.muse_eventos where conversa_id = t.conv('c1')) and (t.como('dir','gestor','select public.muse_estado()')::jsonb->>'conversas_em')::timestamptz > :'antes'::timestamptz);
select t.como('dir','gestor',$$select public.muse_conversas_salvar('[{"plataforma":"whatsapp","externo_id":"titulo:c1","situacao":"ligada"}]')$$) as x \gset
select t.lote('c1','s2','x') as l \gset
select t.como('dir','gestor',$$select public.muse_config_salvar('{"ativo":false}')$$) as x \gset
select t.ok('desligar apaga a fila e o que está sendo analisado', :'l'::jsonb ? 'reserva' and not exists (select 1 from public.muse_eventos));
select t.como('dir','gestor',$$select public.muse_config_salvar('{"ativo":true}')$$) as x \gset
select t.lote('c1','s3','x') as l \gset
update public.muse_config set limite_dia = (select chamadas + 1 from public.muse_uso where org_id = t.org('A')) where org_id = t.org('A');
select t.ok('teste e correção contam no limite do dia', t.srv($$select public.muse_uso_contar(t.org('A'))$$) = 'true' and t.srv($$select public.muse_uso_contar(t.org('A'))$$) = 'false' and t.srv(format('select public.muse_lote_corrigir(t.org(''A''), %L)', :'l'::jsonb->>'reserva')) = 'false') as x \gset
select t.ok('teste e correção contam no limite do dia', (select not corrigido from public.muse_eventos)) as x \gset
update public.muse_config set limite_dia = 200; select chamadas as ch from public.muse_uso where org_id = t.org('A') \gset
select t.ok('teste e correção contam no limite do dia', t.srv(format('select public.muse_lote_corrigir(t.org(''A''), %L)', :'l'::jsonb->>'reserva')) = 'true') as x \gset
select t.ok('teste e correção contam no limite do dia', (select chamadas = :ch + 1 from public.muse_uso where org_id = t.org('A')));
delete from public.muse_eventos;

\echo # avisos
delete from public.muse_alertas;
select t.alerta_novo('A') as al \gset
select t.ok('avisa uma vez por usuário, não por aparelho', t.avisos('dir','gestor',:'al') = 1 and t.avisos('dir','gestor',:'al') = 0 and t.avisos('ges','gestor',:'al') = 1);
update public.muse_entregas set ultima_em = now() - interval '30 days';
select t.ok('prioridade normal não reavisa', t.avisos('dir','gestor',:'al') = 0);
update public.muse_alertas set aviso = 2, prioridade = 'urgente';
select t.ok('aviso novo sai de novo', t.avisos('dir','gestor',:'al') = 1);
create function t.voltar(i interval) returns void language sql as $$ update public.muse_entregas set ultima_em = now() - i $$;
create function t.seq(al text, passos interval[]) returns int[] language plpgsql as $$ declare i interval; r int[] := '{}'; begin foreach i in array passos loop perform t.voltar(i); r := r || t.avisos('dir','gestor',al); end loop; return r; end $$;
select t.ok('urgente: 30min, 2h, diário, no máximo 5', t.seq(:'al', array['29 min','31 min','119 min','121 min','23 hours','25 hours','25 hours','25 hours']::interval[]) = array[0,1,0,1,0,1,1,0]);
update public.muse_alertas set aviso = 3, prioridade = 'alta';
select t.ok('alta: 4h e depois diário', t.seq(:'al', array['1 min','239 min','241 min','23 hours','25 hours']::interval[]) = array[1,0,1,0,1]);
update public.muse_alertas set aviso = 4;
update public.muse_config set silencio_inicio = extract(hour from now() at time zone 'America/Sao_Paulo')::int, silencio_fim = (extract(hour from now() at time zone 'America/Sao_Paulo')::int + 2) % 24;
select t.ok('silêncio segura o que não é urgente', t.avisos('dir','gestor',:'al') = 0);
update public.muse_alertas set prioridade = 'urgente';
select t.ok('silêncio deixa passar urgente', t.avisos('dir','gestor',:'al') = 1);
update public.muse_alertas set prioridade = 'alta', aviso = 5;
update public.muse_config set silencio_inicio = null, silencio_fim = null;
select t.ok('acabou o silêncio, o aviso segurado sai', t.avisos('dir','gestor',:'al') = 1);
update public.muse_alertas set status = 'em_andamento', aviso = 6;
select t.ok('em andamento não avisa', t.avisos('dir','gestor',:'al') = 0);
delete from public.muse_alertas; select t.alerta_novo('A') as al \gset
select t.ok('aviso reservado não sai em outro aparelho nem conta como entregue', t.reservar('dir','gestor',:'al') = 1 and t.reservar('dir','gestor',:'al') = 0 and t.reservar('ges','gestor',:'al') = 1);
update public.muse_entregas set reservado_ate = now() - interval '1 second';
select t.ok('sem confirmação volta depois de 60 s, e o segundo aparelho mostra', t.reservar('dir','gestor',:'al') = 1) as x \gset
select t.ok('sem confirmação volta depois de 60 s, e o segundo aparelho mostra', t.confirmar('col','gestor',:'al') like 'ERRO 42501%' and t.confirmar('dirB','gestor',:'al') = '0' and t.confirmar('dir','gestor',:'al') = '1' and t.confirmar('dir','gestor',:'al') = '0');
update public.muse_entregas set reservado_ate = now() - interval '1 second' where reservado_ate is not null;
select t.ok('confirmado não volta; quem não confirmou recebe de novo', t.reservar('dir','gestor',:'al') = 0 and t.reservar('ges','gestor',:'al') = 1);
delete from public.muse_alertas;
select t.concluir(t.lote('c1','u1','oi'), t.al('alvara','vira','normal','[]')) as x \gset
select id as al from public.muse_alertas \gset
select t.avisos('dir','gestor',:'al') as x \gset
select t.como('dir','gestor',format('select public.muse_alerta_status(%L,''em_andamento'')',:'al')) as x \gset
select t.concluir(t.lote('c1','u2','oi'), t.al('alvara','vira','alta','[]',jsonb_build_object('continua',:'al'))) as x \gset
select t.ok('em andamento que só fica alto não avisa', t.avisos('dir','gestor',:'al') = 0);
select t.concluir(t.lote('c1','u3','fiscal interditou'), t.al('alvara','vira','urgente','[]',jsonb_build_object('continua',:'al'))) as x \gset
select t.ok('em andamento que vira urgente avisa uma vez', (select status = 'em_andamento' from public.muse_alertas) and t.avisos('dir','gestor',:'al') = 1 and t.avisos('dir','gestor',:'al') = 0) as x \gset
update public.muse_entregas set ultima_em = now() - interval '2 days';
select t.ok('em andamento que vira urgente avisa uma vez', t.avisos('dir','gestor',:'al') = 0);
delete from public.muse_eventos; delete from public.muse_uso;

\echo # tela
delete from public.muse_alertas;
select t.alerta_novo('A') as al \gset
select t.ok('indicadores', (select p @> '{"abertos":1,"novos":1}' and p->'indicadores' @> '{"alvaras":1,"mencoes":0,"pendentes":1,"resolvidos":0}' and p->>'marca' is not null from (select t.como('dir','gestor','select public.muse_pulso(1)')::jsonb p) x));
select t.ok('versão velha é recusada', t.como('dir','gestor',format('select public.muse_alerta_status(%L,''pendente'',null,9)',:'al')) like 'ERRO 55000%') as x \gset
select t.ok('versão velha é recusada', t.como('dir','gestor',format('select public.muse_alerta_status(%L,''pendente'',''nota'',1)',:'al'))::jsonb @> '{"status":"pendente","versao":2}');
select t.ok('detalhe traz histórico com nome', t.como('dir','gestor',format('select public.muse_detalhe(%L)',:'al'))::jsonb#>>'{hist,0,usuario_nome}' = 'Diretora');
select t.ok('empresa de outra org é recusada (conversa e alerta)', t.como('dir','gestor',format('select public.muse_vincular(%L,''empB'')',t.conv('c1'))) like 'ERRO 22023 Empresa%') as x \gset
select t.ok('empresa de outra org é recusada (conversa e alerta)', t.como('dir','gestor',format('select public.muse_alerta_empresa(%L,''empB'')',:'al')) like 'ERRO 22023 Empresa%') as x \gset
select t.ok('empresa de outra org é recusada (conversa e alerta)', t.srv(format('select public.muse_conversa_identificar(%L,''empB'',''telefone'',90)',t.conv('c1'))) = 'false');
select t.ok('identificação automática atualiza a conversa e o alerta', t.srv(format('select public.muse_conversa_identificar(%L,''empA'',''nome'',60,array[''empA2'',''empB''])',t.conv('c1'))) = 'true') as x \gset
select t.ok('identificação automática atualiza a conversa e o alerta', (select empresa_id='empA' and not empresa_confirmada and candidatas='{empA2}' from public.muse_alertas));
select t.ok('p_confirmada decide: telefone com dúvida é sugestão, sem ela vale a regra do vínculo', t.srv(format('select public.muse_conversa_identificar(%L,''empA'',''telefone'',60,''{}'',false)',t.conv('c1'))) = 'true') as x \gset
select t.ok('p_confirmada decide: telefone com dúvida é sugestão, sem ela vale a regra do vínculo', (select not a.empresa_confirmada and a.empresa_origem='telefone' and not c.empresa_confirmada and c.vinculo='telefone' from public.muse_alertas a join public.muse_conversas c on c.id=a.conversa_id)) as x \gset
select t.srv(format('select public.muse_conversa_identificar(%L,''empA'',''telefone'',90)',t.conv('c1'))) as x \gset
select t.ok('p_confirmada decide: telefone com dúvida é sugestão, sem ela vale a regra do vínculo', (select a.empresa_confirmada and c.empresa_confirmada from public.muse_alertas a join public.muse_conversas c on c.id=a.conversa_id));
select t.ok('vínculo manual vale mais que o automático, inclusive desfeito', t.como('dir','gestor',format('select public.muse_vincular(%L,''empA2'')',t.conv('c1')))::jsonb @> '{"alertas":1}') as x \gset
select t.ok('vínculo manual vale mais que o automático, inclusive desfeito', t.srv(format('select public.muse_conversa_identificar(%L,''empA'',''telefone'',100)',t.conv('c1'))) = 'false') as x \gset
select t.ok('vínculo manual vale mais que o automático, inclusive desfeito', (select empresa_id='empA2' and empresa_confirmada from public.muse_alertas)) as x \gset
select t.ok('vínculo manual vale mais que o automático, inclusive desfeito', t.como('dir','gestor',format('select public.muse_vincular(%L,null)',t.conv('c1'))) not like 'ERRO%') as x \gset
select t.ok('vínculo manual vale mais que o automático, inclusive desfeito', (select empresa_id is null from public.muse_alertas)) as x \gset
select t.ok('vínculo manual vale mais que o automático, inclusive desfeito', t.srv(format('select public.muse_conversa_identificar(%L,''empA'',''telefone'',100)',t.conv('c1'))) = 'false');
select t.ok('empresa só do alerta não muda a conversa nem é trocada depois por ela', t.como('dir','gestor',format('select public.muse_alerta_empresa(%L,''empA'')',:'al'))::jsonb @> '{"empresa_id":"empA"}') as x \gset
select t.ok('empresa só do alerta não muda a conversa nem é trocada depois por ela', (select empresa_id is null from public.muse_conversas where id=t.conv('c1'))) as x \gset
select t.ok('empresa só do alerta não muda a conversa nem é trocada depois por ela', t.como('dir','gestor',format('select public.muse_vincular(%L,''empA2'')',t.conv('c1')))::jsonb @> '{"alertas":0}') as x \gset
select t.ok('empresa só do alerta não muda a conversa nem é trocada depois por ela', (select empresa_id='empA' from public.muse_alertas));
insert into public.muse_alertas(org_id, conversa_id, plataforma, categoria, resumo, ultima_mensagem_em) select t.org('A'), t.conv('c2'), 'whatsapp', 'mencao', 'Item 100% ' || n, now() - interval '3 days' - (n/3) * interval '1 minute' from generate_series(1,120) n;
do $$ declare c text; r jsonb; ids text[] := '{}'; p int := 0; begin loop r := t.como('dir','gestor',format('select public.muse_listar(%L)', jsonb_build_object('cursor',c)))::jsonb; ids := ids || array(select x->>'id' from jsonb_array_elements(r->'itens') x); p := p + 1; c := r->>'proximo'; exit when c is null or p > 5; end loop;
  if p <> 3 or cardinality(ids) <> 121 or (select count(distinct x) from unnest(ids) x) <> 121 then raise exception 'FALHOU - paginação % %', p, cardinality(ids); end if; end $$;
select t.ok('lista página a página sem repetir nem pular (empates inclusive)', true);
create function t.qtd(f jsonb) returns int language sql as $$ select jsonb_array_length(t.como('dir','gestor',format('select public.muse_listar(%L)', f))::jsonb->'itens') $$;
select t.ok('filtros e busca sem acento, pelo nome da empresa e com % literal', t.qtd('{"categoria":"alvara"}')=1 and t.qtd('{"status":["resolvido"]}')=0 and t.qtd('{"status":["novo","pendente"],"empresa_id":"empA"}')=1 and t.qtd('{"busca":"sao joao"}')=1 and t.qtd('{"busca":"100%"}')=50 and t.qtd('{"busca":"ITÉM 100% 7"}')=11 and t.qtd('{"busca":"1_0%"}')=0 and t.qtd(jsonb_build_object('de',app.muse_dia()))=1 and t.qtd(jsonb_build_object('ate',app.muse_dia()-10))=0 and t.qtd('{"plataforma":"instagram"}')=0 and t.qtd('{"prioridade":"urgente"}')=0);
select t.ok('cursor adulterado dá erro simples', t.como('dir','gestor',$$select public.muse_listar('{"cursor":"x|y"}')$$) like 'ERRO 22023%');
delete from public.muse_alertas where categoria = 'mencao';

\echo # tarefa e histórico
select t.como('dir','gestor',format('select public.muse_criar_tarefa(%L,%L)',:'al','{"titulo":"Ver alvará","prazo":"2027-01-10","responsavel":"Colab","prioridade":"alta"}')) as tid \gset
select t.ok('cria a tarefa no formato do Gestor, sem o texto original', (select data @> jsonb_build_object('modulo','societario','titulo','Ver alvará','empresaId','empA','status','afazer','origem','muse','alertaId',:'al','prazo','2027-01-10','prioridade','alta','responsavel','Colab','concluidoEm','') and data->>'criadoEm' ~ '^\d{4}-\d\d-\d\dT\d\d:\d\d$' and data::text not like '%texto original%' from public.docs where col='tarefas' and id=:'tid') and (select status='em_andamento' and tarefa_id=:'tid' from public.muse_alertas));
select t.ok('clique repetido devolve a mesma e não sobrescreve', t.como('dir','gestor',format('select public.muse_criar_tarefa(%L,''{"titulo":"Outro"}'')',:'al')) = :'tid') as x \gset
select t.ok('clique repetido devolve a mesma e não sobrescreve', (select count(*)=1 and min(data->>'titulo')='Ver alvará' from public.docs where col='tarefas'));
select t.ok('prazo impossível é recusado', t.como('dir','gestor',format('select public.muse_criar_tarefa(%L,''{"prazo":"2027-02-31"}'')',t.alerta_novo('A'))) like 'ERRO 22023%');
update public.docs set data = data || '{"status":"concluida"}' where col='tarefas';
select t.como('dir','gestor','select public.muse_pulso()') is null as x \gset
select t.ok('tarefa concluída resolve o alerta', (select status='resolvido' and resolvido_em is not null from public.muse_alertas where id=:'al'));
select t.ok('reaberto à mão, não volta sozinho para resolvido', t.como('dir','gestor',format('select public.muse_alerta_status(%L,''pendente'')',:'al'))::jsonb @> '{"tarefa_id":null}') as x \gset
select t.ok('reaberto à mão, não volta sozinho para resolvido', t.como('dir','gestor','select public.muse_pulso()') is not null) as x \gset
select t.ok('reaberto à mão, não volta sozinho para resolvido', (select status='pendente' from public.muse_alertas where id=:'al'));
select t.como('dir','gestor',format('select public.muse_criar_tarefa(%L)',:'al')) as tid \gset
delete from public.docs where col='tarefas' and id=:'tid';
select t.como('dir','gestor','select public.muse_pulso()') is null as x \gset
select t.ok('tarefa excluída devolve o alerta para pendente', (select status='pendente' and tarefa_id is null from public.muse_alertas where id=:'al'));
update public.muse_alertas set empresa_confirmada = false where id=:'al';
select t.ok('histórico exige empresa confirmada', t.como('dir','gestor',format('select public.muse_registrar_historico(%L)',:'al')) like 'ERRO 22023 Confirme a empresa%');
update public.muse_alertas set empresa_confirmada = true where id=:'al';
select t.como('dir','gestor',format('select public.muse_registrar_historico(%L)',:'al')) as cid \gset
select t.ok('histórico do cliente: texto neutro, uma vez só', (select data->>'empresaId'='empA' and data->>'tipo'='WhatsApp' and data::text not like '%texto original%' and data::text not like '%Teste%' from public.docs where col='contatos' and id=:'cid')) as x \gset
select t.ok('histórico do cliente: texto neutro, uma vez só', t.como('dir','gestor',format('select public.muse_registrar_historico(%L)',:'al')) = :'cid') as x \gset
select t.ok('histórico do cliente: texto neutro, uma vez só', (select count(*)=1 from public.docs where col='contatos'));
select t.ok('histórico recusa dúvida e honorário', t.como('dir','gestor',format('select public.muse_alerta_reclassificar(%L,''honorario'')',:'al'))::jsonb @> '{"categoria":"honorario"}') as x \gset
select t.ok('histórico recusa dúvida e honorário', t.como('dir','gestor',format('select public.muse_registrar_historico(%L)',:'al')) like 'ERRO 22023 Honor%');
select t.como('dir','gestor',format('select public.muse_criar_tarefa(%L)',:'al')) as tid \gset
select t.ok('tarefa de honorário não leva o resumo', (select data->>'descricao' not like '%Teste%' from public.docs where col='tarefas' and id = :'tid'));
select t.como('dir','gestor',format('select public.muse_alerta_reclassificar(%L,''mencao'')',:'al')) as x \gset
delete from public.docs where col='tarefas' and id = :'tid'; select t.como('dir','gestor',format('select public.muse_criar_tarefa(%L)',:'al')) as tid \gset
select t.ok('foi honorário um dia: reclassificar não libera tarefa com resumo nem histórico', :'x'::jsonb @> '{"categoria":"mencao","sensivel":true}' and (select data->>'descricao' not like '%Teste%' from public.docs where col='tarefas' and id = :'tid') and t.como('dir','gestor',format('select public.muse_registrar_historico(%L)',:'al')) like 'ERRO 22023 Honor%');
delete from public.muse_alertas where assunto like 'h_'; update public.muse_alertas set categoria = 'mencao', tarefa_id = null, status = 'novo' where id = :'al';
select t.concluir(t.lote('c1','h1','oi'), t.al('mencao','h1','normal','[]')) as x \gset
select id as m1 from public.muse_alertas where assunto = 'h1' \gset
select t.concluir(t.lote('c1','h2','deve 900'), t.al('honorario','h2','alta','[]',jsonb_build_object('continua',:'m1','resumo','Deve 900'))) as x \gset
select t.ok('honorário em cima de menção cria alerta novo e não toca na menção', :'x'::jsonb @> '{"criados":1,"atualizados":0}' and (select resumo = 'Resumo' and mensagens = 1 and not sensivel from public.muse_alertas where id = :'m1') and (select sensivel from public.muse_alertas where assunto = 'h2'));
select t.concluir(t.lote('c1','h3','x'), t.al('duvida','h3','normal','[]','{"possivel":"honorario"}') || t.al('duvida','h4','normal','[]','{"natureza_pagamento":"honorario_contabil"}') || t.al('duvida','h5','normal','[]')) as x \gset
select t.ok('dúvida com possível ou natureza de honorário nasce sensível; as outras não', (select string_agg(assunto || sensivel, ' ' order by assunto) = 'h3true h4true h5false' from public.muse_alertas where assunto in ('h3','h4','h5')));
select t.concluir(t.lote('c1','h6','x'), t.al('honorario','h6','normal','[]',jsonb_build_object('continua',(select id from public.muse_alertas where assunto='h5')))) as x \gset
select t.ok('dúvida que vira honorário continua no mesmo alerta e fica sensível', :'x'::jsonb @> '{"atualizados":1}' and (select sensivel and categoria='honorario' from public.muse_alertas where assunto = 'h6'));
delete from public.muse_alertas where assunto like 'h_'; delete from public.muse_eventos;
update public.muse_conversas set telefone = '5500900000000' where id = t.conv('c1');
select t.ok('lista e detalhe trazem sensivel, empresa_confirmada e telefone, sem os trechos internos', (select x ? 'sensivel' and x ? 'empresa_confirmada' and x ? 'conversa_telefone' and not x ? 'trechos' from (select t.como('dir','gestor','select public.muse_listar()')::jsonb#>'{itens,0}' x) y) and (select x ? 'sensivel' and x ? 'empresa_confirmada' and x ? 'conversa_telefone' and not x ? 'trechos' from (select t.como('dir','gestor',format('select public.muse_detalhe(%L)',:'al'))::jsonb->'alerta' x) y));
delete from public.muse_alertas; select t.alerta_novo('A') as al \gset
select t.ok('histórico exige empresa', t.como('dir','gestor',format('select public.muse_registrar_historico(%L)',:'al')) like 'ERRO 22023 Vincule%');
select t.ok('reclassificar como nenhuma ignora o alerta', t.como('dir','gestor',format('select public.muse_alerta_reclassificar(%L,''nenhuma'')',:'al'))::jsonb @> '{"status":"ignorado"}');
select t.ok('nada do texto original chegou ao historico geral', not exists (select 1 from public.historico where mudancas::text like '%texto original%'));

\echo # isolamento
select t.ok(q || '/' || a || ' não enxerga nem altera nada da org A', t.como(q,a,'select public.muse_listar()')::jsonb = '{"itens":[],"proximo":null}' and t.como(q,a,'select public.muse_conversas_listar()') = '[]' and t.como(q,a,'select (select count(*) from public.muse_alertas)+(select count(*) from public.muse_eventos)+(select count(*) from public.muse_conversas)+(select count(*) from public.muse_alerta_hist)') = '0'
  and t.como(q,a,format('select public.muse_detalhe(%L)',:'al')) like 'ERRO P0002%' and t.como(q,a,format('select public.muse_alerta_status(%L,''novo'')',:'al')) like 'ERRO P0002%' and t.como(q,a,format('select public.muse_criar_tarefa(%L)',:'al')) like 'ERRO P0002%' and t.como(q,a,format('select public.muse_vincular(%L,null)',t.conv('c1'))) like 'ERRO P0002%'
  and t.como(q,a,format('select public.muse_excluir(''alerta'',%L)',:'al')) like 'ERRO P0002%' and t.como(q,a,format('select public.muse_excluir(''conversa'',%L)',t.conv('c1'))) like 'ERRO P0002%') from (values ('dirB','gestor'),('dir','controle'),('soPainel','controle')) v(q,a);
select t.ok('quem é só do Painel não entra pelo Gestor', t.como('soPainel','gestor','select public.muse_estado()')::jsonb @> '{"pode":false}');
select t.ok('leitura direta: dono da org vê, colaborador não', t.como('dir','gestor','select count(*) > 0 from public.muse_alertas') = 'true') as x \gset
select t.ok('leitura direta: dono da org vê, colaborador não', t.como('col','gestor','select count(*) from public.muse_alertas') = '0');
select t.ok('alerta não aponta para conversa de outra org', t.como('','','insert into public.muse_alertas(org_id,conversa_id,plataforma,categoria) values (t.org(''B''),'||quote_literal(t.conv('c1'))||',''whatsapp'',''mencao'')','service_role') like 'ERRO 23503%');
select t.ok('conta do Instagram de uma org não é tomada por outra', t.como('dir','gestor',$$select public.muse_config_salvar('{"conta_instagram":{"externo_id":"123456","nome":"x"}}')$$)::jsonb#>>'{contas,0,externo_id}' = '123456') as x \gset
select t.ok('conta do Instagram de uma org não é tomada por outra', t.como('dirB','gestor',$$select public.muse_config_salvar('{"conta_instagram":{"externo_id":"123456"}}')$$) like 'ERRO 22023 Esta conta%');

\echo # contas oficiais e vínculo
create function t.ig(ex text, ch text, pl text default 'instagram') returns jsonb language sql as $$ select t.srv(format('select public.muse_ingerir(t.org(''A''), %L)', jsonb_build_array(jsonb_build_object('plataforma',pl,'externo_id',ex,'titulo',ex,'tipo','publicacao','chave',ch,'texto','oi'))))::jsonb $$;
create function t.org_da(pl text, ex text) returns text language sql as $$ select t.srv(format('select public.muse_conta_org(%L,%L)', pl, ex)) $$;
select t.ok('conta do Instagram ativa: menções e publicações entram sem ligar uma a uma', t.ig('mencoes','m1') @> '{"aceitas":1}' and t.ig('pub:99','m2') @> '{"aceitas":1}');
select t.ok('a exceção não vale para conversa privada, publicação sem número nem WhatsApp', t.ig('dm:1','m3') @> '{"recusadas":1}' and t.ig('pub:','m4') @> '{"recusadas":1}' and t.ig('mencoes','m5','whatsapp') @> '{"recusadas":1}' and t.ig('pub:99','m6','whatsapp') @> '{"recusadas":1}');
select t.como('dir','gestor',$$select public.muse_conversas_salvar('[{"plataforma":"instagram","externo_id":"mencoes","situacao":"bloqueada"},{"plataforma":"instagram","externo_id":"pub:77","situacao":"bloqueada"}]')$$) is null as x \gset
select t.ok('bloqueio prevalece sobre a exceção', t.ig('mencoes','m7') @> '{"recusadas":1}' and t.ig('pub:77','m8') @> '{"recusadas":1}');
select t.como('dir','gestor',format('select public.muse_excluir(''conversa'',%L)',(select id from public.muse_conversas where externo_id='pub:77'))) as x \gset
select t.ok('excluir publicação bloqueada mantém só o bloqueio, em qualquer modo', :'x'::jsonb @> '{"conversas":0,"bloqueios_mantidos":1}' and t.ig('pub:77','m9') @> '{"recusadas":1}');
select t.ok('muse_conta_org acha a org só pela plataforma certa', t.org_da('instagram','123456') = t.org('A')::text and t.org_da('whatsapp','123456') is null and t.org_da('instagram','000000') is null);
select t.ok('conta de WhatsApp convive com a do Instagram e pode ter o mesmo número', jsonb_array_length(t.como('dir','gestor',$$select public.muse_config_salvar('{"conta_whatsapp":{"externo_id":"123456","nome":"Fixo"}}')$$)::jsonb->'contas') = 2 and t.org_da('whatsapp','123456') = t.org('A')::text);
select t.ok('conta de WhatsApp: número inválido e conta de outra org são recusados', t.como('dir','gestor',$$select public.muse_config_salvar('{"conta_whatsapp":{"externo_id":"abc"}}')$$) like 'ERRO 22023 Identificador da conta do WhatsApp%' and t.como('dirB','gestor',$$select public.muse_config_salvar('{"conta_whatsapp":{"externo_id":"123456"}}')$$) like 'ERRO 22023 Esta conta do WhatsApp%' and t.org_da('whatsapp','123456') = t.org('A')::text);
select t.como('dir','gestor',$$select public.muse_config_salvar('{"conta_instagram":{"externo_id":"123456","ativo":false},"conta_whatsapp":{"externo_id":"123456","ativo":false}}')$$) is null as x \gset
select t.ok('conta desligada: não acha a org e publicação nova é recusada', t.org_da('instagram','123456') is null and t.org_da('whatsapp','123456') is null and t.ig('pub:55','m10') @> '{"recusadas":1}');
select t.ok('conversa do WhatsApp oficial só entra depois de ligada', t.ig('tel:5511900000000','w1','whatsapp') @> '{"recusadas":1}' and t.como('dir','gestor',$$select public.muse_conversas_salvar('[{"plataforma":"whatsapp","externo_id":"tel:5511900000000","tipo":"individual","situacao":"ligada"}]')$$) not like 'ERRO%' and t.ig('tel:5511900000000','w1','whatsapp') @> '{"aceitas":1}' and t.como('dir','gestor',$$select public.muse_conversas_salvar('[{"plataforma":"whatsapp","externo_id":"tel:abc","situacao":"ligada"}]')$$) like 'ERRO 22023%');
delete from public.muse_alertas; update public.muse_conversas set empresa_id = null, vinculo = null where id = t.conv('c1');
select t.alerta_novo('A') as al \gset
update public.muse_alertas set conversa_id = t.conv('c1');
select t.srv(format('select public.muse_conversa_identificar(%L,''empA'',''nome'',60)',t.conv('c1'))) as x \gset
select t.ok('fornecedor ou equipe perde a empresa sugerida, na conversa e nos abertos, e a sugestão não volta', t.como('dir','gestor',format('select public.muse_vincular(%L,null,''outro'')',t.conv('c1')))::jsonb @> '{"alertas":1}') as x \gset
select t.ok('fornecedor ou equipe perde a empresa sugerida, na conversa e nos abertos, e a sugestão não volta', (select empresa_id is null and vinculo is null and tipo_contato='outro' from public.muse_conversas where id=t.conv('c1')) and (select empresa_id is null and versao=3 from public.muse_alertas) and t.srv(format('select public.muse_conversa_identificar(%L,''empA'',''nome'',60)',t.conv('c1'))) = 'false');
select t.como('dir','gestor',format('select public.muse_vincular(%L,null,''cliente'')',t.conv('c1'))) as x \gset
select t.srv(format('select public.muse_conversa_identificar(%L,''empA'',''nome'',60)',t.conv('c1'))) as x \gset
select t.ok('voltar para cliente não confirma sugestão; vínculo manual fica ao mudar o tipo', (select empresa_id='empA' and not empresa_confirmada from public.muse_alertas));
select t.ok('vincular à mesma empresa confirma o alerta aberto, uma vez só', t.como('dir','gestor',format('select public.muse_vincular(%L,''empA'',''cliente'')',t.conv('c1')))::jsonb @> '{"alertas":1}' and t.como('dir','gestor',format('select public.muse_vincular(%L,''empA'')',t.conv('c1')))::jsonb @> '{"alertas":0}') as x \gset
select t.ok('vincular à mesma empresa confirma o alerta aberto, uma vez só', (select empresa_confirmada and empresa_origem='manual' and versao=5 from public.muse_alertas));
select t.como('dir','gestor',format('select public.muse_vincular(%L,null,''equipe'')',t.conv('c1'))) as x \gset
select t.ok('voltar para cliente não confirma sugestão; vínculo manual fica ao mudar o tipo', (select empresa_id='empA' and vinculo='manual' from public.muse_conversas where id=t.conv('c1')) and (select empresa_id='empA' from public.muse_alertas));
select t.como('dir','gestor',format('select public.muse_vincular(%L,''empA'',''cliente'')',t.conv('c1'))) as x \gset
select t.ok('desfazer é explícito', t.como('dir','gestor',format('select public.muse_vincular(%L)',t.conv('c1')))::jsonb @> '{"alertas":1}') as x \gset
select t.ok('desfazer é explícito', (select empresa_id is null and vinculo='manual' from public.muse_conversas where id=t.conv('c1')) and (select empresa_id is null and not empresa_confirmada from public.muse_alertas));
insert into public.docs(org_id, col, id, data) values (t.org('A'),'empresas','some','{"razao":"Vai sumir"}');
select t.como('dir','gestor',format('select public.muse_vincular(%L,''some'')',t.conv('c1'))) as x \gset
delete from public.docs where col = 'empresas' and id = 'some';
select t.como('dir','gestor',format('select public.muse_criar_tarefa(%L)',:'al')) as tid \gset
select t.ok('tarefa não recebe empresa que não existe mais', (select data->>'empresaId' = '' from public.docs where col='tarefas' and id=:'tid'));
delete from public.muse_eventos;
select t.lote('c1','e1','oi') as l \gset
select t.ok('empresa apagada: o próximo lote desfaz até o vínculo manual', :'l'::jsonb#>>'{conversa,empresa_id}' is null and :'l'::jsonb#>>'{conversa,vinculo}' is null and (select empresa_id is null and not empresa_confirmada from public.muse_alertas where id=:'al'));
delete from public.docs where col='tarefas'; delete from public.muse_eventos;
delete from public.muse_conversas where plataforma = 'instagram' or externo_id like 'tel:%';

\echo # retenção e exclusão
delete from public.muse_eventos; delete from public.muse_alertas;
insert into public.muse_eventos(org_id, conversa_id, chave, texto, recebido_em, estado) values (t.org('A'),t.conv('c1'),'v1','velha',now()-interval '91 days','concluido'),(t.org('A'),t.conv('c1'),'v2','nova',now(),'concluido');
insert into public.muse_alertas(org_id, conversa_id, plataforma, categoria, status, resumo, trechos, mensagem, motivo, ultima_mensagem_em, atualizado_em, criado_em, evento_id)
  select t.org('A'),t.conv('c1'),'whatsapp','alvara',s,r,tr,app.muse_juntar(tr),'porque',now()-u,now()-u,now()-c,(select id from public.muse_eventos where chave='v1') from (values
    ('novo','misto',interval '1 day',interval '91 days',jsonb_build_array(jsonb_build_object('em',now()-interval '91 days','t','trecho velho'),jsonb_build_object('em',now()-interval '1 day','t','trecho novo'))),
    ('resolvido','fechado velho',interval '366 days',interval '366 days','[]'), ('novo','aberto parado',interval '366 days',interval '366 days','[]'),
    ('em_andamento','aberto antigo',interval '91 days',interval '91 days',jsonb_build_array(jsonb_build_object('em',now()-interval '91 days','t','x'))), ('novo','recente',interval '1 day',interval '1 day',jsonb_build_array(jsonb_build_object('em',now()-interval '1 day','t','oi')))) v(s,r,u,c,tr);
select t.ok('limpeza: mensagem vencida e alerta fechado ou parado há mais de um ano saem', t.srv('select public.muse_limpar()')::jsonb @> '{"mensagens":1,"alertas":2}') as x \gset
select t.ok('limpeza: mensagem vencida e alerta fechado ou parado há mais de um ano saem', (select count(*)=1 from public.muse_eventos) and (select count(evento_id)=0 and array_agg(resumo order by resumo) = '{"aberto antigo",misto,recente}' from public.muse_alertas));
select t.ok('retenção é pela data de cada trecho: sai só o vencido, mesmo com mensagem nova no alerta', (select string_agg(coalesce(mensagem,'-') || '/' || coalesce(motivo,'-'), ' ' order by resumo) = '-/- trecho novo/- oi/porque' from public.muse_alertas));
select t.ok('segunda limpeza não mexe em nada', t.srv('select public.muse_limpar()')::jsonb = '{"mensagens":0,"textos":0,"alertas":0,"conversas":0}');
update public.muse_alertas set trechos = jsonb_build_array(jsonb_build_object('em',now()-interval '91 days','t','vencido')) || trechos, mensagem = 'vencido' where resumo = 'recente';
select t.concluir(t.lote('c1','r1','mais uma'), t.al('alvara','x','normal','[]',jsonb_build_object('continua',(select id from public.muse_alertas where resumo='recente')))) as x \gset
select t.ok('mensagem nova no alerta também poda o que venceu', (select mensagem = E'oi\nFulano: mais uma' from public.muse_alertas where resumo = 'Resumo'));
delete from public.muse_eventos where chave = 'r1';
select t.ok('limpeza agendada uma vez só', (select count(*)=1 and min(command)='select public.muse_limpar()' from cron.job));
select t.ok('muse_alertas no tempo real, e só ela', (select array_agg(tablename::text) = '{muse_alertas}' from pg_publication_tables where pubname='supabase_realtime'));
select t.alerta_novo('A') as al \gset
select t.ok('exclui um alerta', t.como('dir','gestor',format('select public.muse_excluir(''alerta'',%L)',:'al'))::jsonb @> '{"alertas":1}') as x \gset
select t.ok('exclui um alerta', not exists (select 1 from public.muse_alertas where id=:'al'));
select t.como('dir','gestor',format('select public.muse_vincular(%L,''empA'')',t.conv('c1'))) is null as x \gset
select t.ok('exclui por empresa: conversa, mensagens e alertas', t.como('dir','gestor',$$select public.muse_excluir('empresa','empA')$$)::jsonb @> '{"conversas":1,"mensagens":1}') as x \gset
select t.ok('exclui por empresa: conversa, mensagens e alertas', t.conv('c1') is null) as x \gset
select t.ok('exclui por empresa: conversa, mensagens e alertas', t.conv('c2') is not null);
update public.muse_config set modo_conversas='todas' where org_id=t.org('A');
select t.ok('excluir tudo no modo todas mantém só o bloqueio', t.como('dir','gestor',$$select public.muse_excluir('tudo')$$)::jsonb @> '{"bloqueios_mantidos":1}') as x \gset
select t.ok('excluir tudo no modo todas mantém só o bloqueio', (select array_agg(titulo)='{cx}' from public.muse_conversas where org_id=t.org('A'))) as x \gset
select t.ok('excluir tudo no modo todas mantém só o bloqueio', not exists (select 1 from public.muse_eventos)) as x \gset
select t.ok('excluir tudo no modo todas mantém só o bloqueio', not exists (select 1 from public.muse_alertas));
update public.muse_config set modo_conversas='escolhidas';
select t.ok('fora do modo todas não sobra nada', t.como('dir','gestor',$$select public.muse_excluir('tudo')$$) not like 'ERRO%') as x \gset
select t.ok('fora do modo todas não sobra nada', not exists (select 1 from public.muse_conversas));
select t.ok('auditoria registra sem texto de mensagem', jsonb_array_length(t.como('dir','gestor','select public.muse_auditoria_listar()')::jsonb) > 5) as x \gset
select t.ok('auditoria registra sem texto de mensagem', not exists (select 1 from public.muse_auditoria where detalhe::text ~* 'texto|fulano|segunda'));
select t.ok('sinal do coletor', coalesce(t.srv($$select public.muse_coletor_sinal(t.org('A'),'conectado')$$),'') = '') as x \gset
select t.ok('sinal do coletor', (select coletor_estado='conectado' and coletor_em is not null and coletor_desde is not null from public.muse_config where org_id=t.org('A')));
create function t.sinal(e text, d interval) returns text language sql as $$ select t.srv(format('select public.muse_coletor_sinal(t.org(''A''),%L,%L)', e, now() + d)) $$;
create function t.desde(e text, d interval) returns boolean language sql as $$ select coletor_estado = e and coletor_desde between now() + d - interval '5 seconds' and now() + d + interval '5 seconds' from public.muse_config where org_id = t.org('A') $$;
select t.sinal('desconectado', '-7 minutes') as x \gset
select t.ok('guarda desde quando caiu', t.desde('desconectado', '-7 minutes')) as x \gset
select t.sinal('qr', '-1 minute') as x \gset
select t.ok('guarda desde quando caiu', t.desde('qr', '-7 minutes')) as x \gset
select t.sinal('conectado', '3 hours') as x \gset
select t.ok('guarda desde quando caiu', t.desde('conectado', '0'));
update public.muse_config set coletor_em = now() - interval '1 day', coletor_desde = now() - interval '9 days' where org_id = t.org('A');
select t.sinal('conectado', '-1 minute') as x \gset
select t.ok('computador que ficou mudo não diz que seguiu conectado; data absurda vira agora', t.desde('conectado', '-1 minute')) as x \gset
select t.sinal('desconectado', '-40 days') as x \gset
select t.ok('computador que ficou mudo não diz que seguiu conectado; data absurda vira agora', t.desde('desconectado', '0'));
select t.sinal('desligado', '-1 minute') as x \gset
select t.ok('desligar de propósito não vira queda', (select coletor_estado = 'desligado' from public.muse_config where org_id = t.org('A')));
select t.como('dir','gestor',$$select public.muse_conversas_salvar('[{"plataforma":"whatsapp","externo_id":"titulo:c1","titulo":"c1","situacao":"ligada"},{"plataforma":"whatsapp","externo_id":"titulo:c2","titulo":"c2","situacao":"ligada"}]')$$) is null as x \gset
