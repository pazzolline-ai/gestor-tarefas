#!/usr/bin/env bash
# Testa a migração da MUSE CENTRAL num Postgres temporário (16 ou mais novo). Não toca na produção.
# Uso: bash supabase/testes/muse_central.sh   (VOLUME=1 mede também os tempos com 5.000 alertas e 50.000 mensagens)
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(dirname "$AQUI")"; NOME=20261223120000_muse_central.sql
BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"; [ -x "$BIN/initdb" ] || BIN="$(dirname "$(command -v initdb || echo /nada/initdb)")"
[ -x "$BIN/initdb" ] || { echo "PULADO: Postgres não instalado"; exit 3; }
DIR="$(mktemp -d /tmp/muse_pg.XXXXXX)"; QUEM=(); [ "$(id -u)" = 0 ] && { chown postgres "$DIR"; QUEM=(runuser -u postgres --); }
fim() { cd /; "${QUEM[@]}" "$BIN/pg_ctl" -D "$DIR/d" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap fim EXIT
cd /tmp; export PGOPTIONS="-c client_min_messages=warning"
"${QUEM[@]}" "$BIN/initdb" -D "$DIR/d" -U admin -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
"${QUEM[@]}" "$BIN/pg_ctl" -D "$DIR/d" -w -l "$DIR/log" -o "-c listen_addresses='' -c unix_socket_directories='$DIR' -c wal_level=logical -c fsync=off" start >/dev/null
Q() { local u=$1; shift; "$BIN/psql" -h "$DIR" -U "$u" -d muse -X -q -v ON_ERROR_STOP=1 "$@"; }
"$BIN/psql" -h "$DIR" -U admin -d postgres -X -q -c "create database muse"
Q admin -f "$AQUI/muse_central_base.sql"
# como em produção: quem aplica é o papel postgres, que não é superusuário
estrutura() { "$BIN/pg_dump" -h "$DIR" -U admin -s -n public -n app -n cron muse | grep -v '^\\' ; Q admin -Atc "select * from cron.job order by 1"; Q admin -Atc "select * from pg_publication_tables order by 1,2,3"; }
estrutura > "$DIR/antes"
Q postgres -1 -f "$RAIZ/migrations/$NOME" ; estrutura > "$DIR/v1"
Q postgres -1 -f "$RAIZ/migrations/$NOME" ; estrutura > "$DIR/v2"
cmp -s "$DIR/v1" "$DIR/v2" && echo "ok - migração roda duas vezes sem mudar nada" || { echo "FALHOU - segunda aplicação mudou a estrutura"; diff "$DIR/v1" "$DIR/v2" | head -20; exit 1; }
Q admin -At -f "$AQUI/muse_central.sql"

echo "# concorrência (sessões de verdade)"
V() { Q admin -Atc "$1"; }
igual() { if [ "$2" = "$3" ]; then echo "ok - $1"; else echo "FALHOU - $1 (esperado $3, veio $2)"; exit 1; fi; }
V "select t.preparar_lotes()" >/dev/null
for n in 1 2 3 4; do Q admin -Atc "set role service_role; begin; select coalesce(public.muse_lote_pegar(t.org('A'),'local')->'conversa'->>'id','nada'); select pg_sleep(1); commit" | grep . > "$DIR/p$n" & done; wait
igual "4 sessões ao mesmo tempo, 2 conversas: cada uma sai uma vez" "$(cat "$DIR"/p[1-4] | grep -v nada | sort | uniq -c | awk '{print $1}' | tr '\n' ' ')" "1 1 "
igual "o limite diário conta só os lotes entregues" "$(V "select chamadas from public.muse_uso where org_id=t.org('A')")" "2"
V "select t.preparar_lotes()" >/dev/null
for r in $(seq 1 6); do for n in $(seq 1 8); do Q admin -Atc "set role service_role; select coalesce(public.muse_lote_pegar(t.org('A'),'local')->>'reserva','nada')" > "$DIR/r$r.$n" & done; wait; done
igual "48 pedidos em rajada: nenhuma conversa em dois lotes" "$(cat "$DIR"/r*.* | grep -vc nada)" "2"
AL=$(V "select t.alerta_novo('A')")
for n in $(seq 1 8); do Q admin -Atc "select t.como('dir','gestor',format('select public.muse_criar_tarefa(%L)','$AL'))" > "$DIR/t$n" & done; wait
igual "8 cliques ao mesmo tempo criam uma tarefa só" "$(V "select count(*) from public.docs where col='tarefas' and data->>'alertaId'='$AL'") $(sort -u "$DIR"/t[1-8] | wc -l)" "1 1"
for r in $(seq 1 5); do
  AL=$(V "select t.alerta_novo('A')")
  for n in $(seq 1 6); do Q admin -Atc "select t.avisos('dir','gestor','$AL')" > "$DIR/a$n" & done; wait
  igual "6 aparelhos juntos recebem um aviso só (rodada $r)" "$(cat "$DIR"/a[1-6] | paste -sd+ | bc 2>/dev/null || cat "$DIR"/a[1-6] | awk '{s+=$1} END {print s}')" "1"
done
for n in $(seq 1 6); do Q admin -Atc "set role service_role; select public.muse_ingerir(t.org('A'), jsonb_build_array(t.msg('c1','mesma-chave','oi')))->>'aceitas'" > "$DIR/i$n" & done; wait
igual "a mesma mensagem enviada 6 vezes ao mesmo tempo entra uma vez" "$(awk '{s+=$1} END {print s}' "$DIR"/i[1-6])" "1"

if [ "${VOLUME:-}" = 1 ]; then Q admin -At -f "$AQUI/muse_central_volume.sql"; echo "# planos acima de 100 ms"; sed -n '/duration: .* plan:/,/^[0-9-]* [0-9:.]* UTC .*\(CONTEXT\|STATEMENT\)/p' "$DIR/log" | cut -c1-260 | head -400; fi
V "drop schema t cascade" 2>/dev/null
Q postgres -1 -f "$RAIZ/reverter/$NOME"; Q postgres -1 -f "$RAIZ/reverter/$NOME" ; estrutura > "$DIR/depois"
cmp -s "$DIR/antes" "$DIR/depois" && echo "ok - reversão deixa o banco como era e roda duas vezes" || { echo "FALHOU - sobrou algo da reversão"; diff "$DIR/antes" "$DIR/depois" | head -20; exit 1; }
echo "TUDO CERTO"
