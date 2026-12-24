-- Tempos com volume (VOLUME=1 no muse_central.sh). Dados inventados. EXPLAIN de cada consulta que passar de 100 ms sai no log.
\echo # volume: 5.000 alertas, 50.000 mensagens, 300 conversas, 200 empresas
delete from public.muse_eventos; delete from public.muse_alertas; delete from public.muse_conversas; delete from public.muse_uso;
update public.muse_config set modo_conversas = 'escolhidas', pausada_ate = null, limite_dia = 5000;
insert into public.docs(org_id, col, id, data) select t.org('A'), 'empresas', 'vol' || n, jsonb_build_object('razao', 'Comércio Exemplo ' || n || ' LTDA', 'fantasia', 'Loja ' || n, 'obs', repeat('x ', 400)) from generate_series(1,200) n;
insert into public.muse_conversas(org_id, plataforma, externo_id, titulo, tipo, empresa_id, autorizado_por) select t.org('A'), case when n % 5 = 0 then 'instagram' else 'whatsapp' end, 'titulo:v' || n, 'Conversa ' || n, 'grupo', 'vol' || (n % 200 + 1), t.uid('dir') from generate_series(1,300) n;
create temp table cv as select id, plataforma, empresa_id, row_number() over (order by externo_id) - 1 as n from public.muse_conversas;
insert into public.muse_eventos(org_id, conversa_id, chave, autor, texto, recebido_em, criado_em, estado)
  select t.org('A'), c.id, 'vol' || g, 'Pessoa ' || g % 50, 'Mensagem de teste número ' || g || repeat(' conteúdo da conversa', 8), now() - g * interval '3 minutes', now() - g * interval '3 minutes', case when g <= 2000 then 'fila' else 'concluido' end from generate_series(1,50000) g join cv c on c.n = g % 300;
insert into public.muse_alertas(org_id, conversa_id, plataforma, categoria, prioridade, status, contato, empresa_id, resumo, providencia, mensagem, ultima_mensagem_em, criado_em, atualizado_em, resolvido_em)
  select t.org('A'), c.id, c.plataforma, (array['mencao','alvara','honorario','duvida'])[g % 4 + 1], (array['baixa','normal','alta','urgente'])[g % 7 % 4 + 1], (array['novo','pendente','em_andamento','resolvido','ignorado','resolvido','resolvido'])[g % 7 + 1], 'Pessoa ' || g, c.empresa_id,
    'Cliente pede retorno sobre a solicitação ' || g, 'Responder ao cliente', repeat('Trecho original da mensagem de teste. ', 40) || g, now() - g * interval '30 minutes', now() - g * interval '30 minutes', now() - g * interval '30 minutes', case when g % 7 in (3,5,6) then now() - g * interval '30 minutes' end from generate_series(1,5000) g join cv c on c.n = g * 7 % 300;
analyze public.muse_eventos; analyze public.muse_alertas; analyze public.muse_conversas; analyze public.docs;
load 'auto_explain'; set auto_explain.log_min_duration = 100; set auto_explain.log_analyze = on; set auto_explain.log_buffers = on; set auto_explain.log_nested_statements = on;
create function t.medir(d text, cmd text, papel text default 'authenticated', limite int default 1000) returns text language plpgsql as $$
declare t0 timestamptz; ms numeric[] := '{}'; r text; i int;
begin
  for i in 1..5 loop t0 := clock_timestamp(); r := t.como(case when papel = 'authenticated' then 'dir' else '' end, 'gestor', cmd, papel); ms := ms || round(extract(epoch from clock_timestamp() - t0) * 1000, 1);
    if r like 'ERRO%' then raise exception 'FALHOU - %: %', d, r; end if; end loop;
  if (select max(x) from unnest(ms) x) > limite then raise exception 'FALHOU - % passou de % ms: %', d, limite, ms; end if;
  return 'tempo - ' || d || ': 1ª ' || ms[1] || ' ms, pior ' || (select max(x) from unnest(ms) x) || ' ms';
end $$;
select t.medir('pulso 7 dias', 'select public.muse_pulso(7)');
select t.medir('pulso 365 dias', 'select public.muse_pulso(365)');
select t.medir('lista sem filtro', 'select public.muse_listar()');
select t.medir('lista com filtros', $$select public.muse_listar('{"status":["novo","pendente"],"categoria":"alvara","plataforma":"whatsapp","prioridade":"alta"}')$$);
select t.medir('lista por empresa', $$select public.muse_listar('{"empresa_id":"vol42"}')$$);
select t.medir('lista por período', format('select public.muse_listar(%L)', jsonb_build_object('de', app.muse_dia() - 60, 'ate', app.muse_dia() - 30)));
select t.medir('busca comum', $$select public.muse_listar('{"busca":"solicitacao"}')$$);
select t.medir('busca sem resultado (pior caso)', $$select public.muse_listar('{"busca":"nada disso existe"}')$$);
select t.medir('busca por empresa e status', $$select public.muse_listar('{"busca":"exemplo 150","status":["novo"]}')$$);
select t.medir('conversas', 'select public.muse_conversas_listar()');
select t.medir('lote_pegar com 2.000 na fila', $$select public.muse_lote_pegar(t.org('A'),'local')$$, 'service_role');
select t.medir('ingerir 50', $$select public.muse_ingerir(t.org('A'), (select jsonb_agg(jsonb_build_object('plataforma','whatsapp','externo_id','titulo:v'||n,'chave',gen_random_uuid(),'texto','oi')) from generate_series(1,50) n))$$, 'service_role');
select t.medir('limpar (1ª apaga cerca de 7.000)', 'select public.muse_limpar()', 'service_role', 5000);
