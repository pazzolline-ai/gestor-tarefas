// MUSE CENTRAL de ponta a ponta: servico.js ligado a um Postgres DE VERDADE, temporário, com a migração aplicada.
// A MUSE da Meta e o Ollama do computador são SIMULADOS (servidores HTTP em 127.0.0.1 com respostas prontas): prova o caminho, não a qualidade da IA. Nada toca a produção.
// Com OLLAMA_REAL=qwen3.5:4b roda também um caso no Ollama verdadeiro desta máquina, já instalado (minutos em computador sem placa).
// Rodar: node supabase/testes/integracao.mjs (precisa do Postgres 16+ instalado; sem ele sai como PULADO, código 3)
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { execFile, execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { criarServico } from '../functions/muse-central/servico.js';
import { ALVARA, HONORARIO, ficha } from '../functions/muse-central/testes/ficha.js';
import motorPC from '../../desktop/muse-motor.js';

const AQUI = dirname(fileURLToPath(import.meta.url)), MIGRACAO = join(AQUI, '../migrations/20261223120000_muse_central.sql'), PGS = '/usr/lib/postgresql';
const BIN = existsSync(PGS) ? readdirSync(PGS).sort((a, b) => b - a).map(v => join(PGS, v, 'bin')).find(b => existsSync(join(b, 'initdb'))) : null;
if (!BIN) { console.log('PULADO: Postgres não instalado'); process.exit(3); }
const raiz = process.getuid() === 0, dir = mkdtempSync('/tmp/muse_int.'), env = { ...process.env, PGOPTIONS: '-c client_min_messages=warning' };
const adm = (c, a) => raiz ? execFileSync('runuser', ['-u', 'postgres', '--', join(BIN, c), ...a], { cwd: '/tmp', env, stdio: 'pipe' }) : execFileSync(join(BIN, c), a, { cwd: '/tmp', env, stdio: 'pipe' });
if (raiz) execFileSync('chown', ['postgres', dir]); else chmodSync(dir, 0o700);
process.on('exit', () => { try { adm('pg_ctl', ['-D', dir + '/d', '-m', 'immediate', 'stop']); } catch { /* já parado */ } rmSync(dir, { recursive: true, force: true }); });

const psql = (quem, base, ...a) => ['-h', dir, '-U', quem, '-d', base, '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate', ...a];
const rodar = promisify(execFile);
const sql = async (q, quem = 'admin') => (await rodar(join(BIN, 'psql'), psql(quem, 'muse', '-c', q), { env, maxBuffer: 5e7 })).stdout.trim();
adm('initdb', ['-D', dir + '/d', '-U', 'admin', '-A', 'trust', '-E', 'UTF8', '--locale=C.UTF-8']);
adm('pg_ctl', ['-D', dir + '/d', '-w', '-l', dir + '/log', '-o', `-c listen_addresses='' -c unix_socket_directories='${dir}' -c fsync=off -c wal_level=logical`, 'start']);
execFileSync(join(BIN, 'psql'), psql('admin', 'postgres', '-c', 'create database muse'), { env });
execFileSync(join(BIN, 'psql'), psql('admin', 'muse', '-f', join(AQUI, 'muse_central_base.sql')), { env });
execFileSync(join(BIN, 'psql'), psql('postgres', 'muse', '-1', '-f', MIGRACAO), { env });

const ORG = '00000000-0000-4000-8000-000000000001', OUTRA = '00000000-0000-4000-8000-000000000002', DIR = '00000000-0000-4000-8000-0000000000d1', COL = '00000000-0000-4000-8000-0000000000c1', ALHEIO = '00000000-0000-4000-8000-0000000000d2';
await sql(`insert into public.orgs(id, nome) values ('${ORG}','Org de teste'),('${OUTRA}','Outra org');
  insert into public.membros(user_id, org_id, nome, papel) values ('${DIR}','${ORG}','Diretora','diretoria'),('${COL}','${ORG}','Colab','colaborador'),('${ALHEIO}','${OUTRA}','Diretor da outra','diretoria');
  insert into public.docs(org_id, col, id, data) values ('${ORG}','empresas','padaria','{"razao":"Padaria Aurora LTDA","grupoWa":"Grupo Aurora"}'),('${ORG}','empresas','oficina','{"razao":"Oficina Teste","whatsapp":"(11) 90000-0001"}'),
    ('${ORG}','empresas','mercado','{"razao":"Mercado Teste","grupoWa":"Mercado"}'),('${OUTRA}','empresas','alheia','{"razao":"Alheia","grupoWa":"Grupo Aurora"}');
  insert into public.muse_config(org_id, ativo, aceite_em, nomes_mencao, escritorio, motor, aceite_meta_em, aceite_whats_em) values ('${ORG}', true, now(), '{Lucas}', 'Escritório Teste', 'api', now() - interval '1 day', now());
  insert into public.muse_contas(org_id, plataforma, externo_id, nome) values ('${ORG}','instagram','100','perfil');
  insert into public.muse_conversas(org_id, plataforma, externo_id, titulo, tipo) select '${ORG}','whatsapp','titulo:'||lower(t), t, 'grupo' from unnest(array['Grupo Aurora','Oficina','Mercado']) t;
  update public.muse_conversas set tipo = 'individual', telefone = '5511900000001' where titulo = 'Oficina'`);

/* ---------- MUSE simulada ---------- */
const muse = { modo: 'ok', pedidos: 0, trava: null };
const A = (categoria, assunto, natureza_pagamento = 'nao_se_aplica', x = {}) => ({ categoria, assunto, natureza_pagamento, possivel: null, prioridade: 'alta', confianca: 0.95, resumo: 'Cliente pede retorno sobre o assunto.', providencia: 'Responder.', prazo: null, continua: null, motivo: 'simulado', ...x });
const ROTEIRO = [[/bombeiros/i, () => A('alvara', 'vistoria_bombeiros')], [/honor[áa]rio/i, () => A('honorario', 'boleto_nao_recebido', 'honorario_contabil')],
  // A MUSE simulada erra de propósito: a regra do código tem de barrar a conta de luz
  [/energia/i, () => A('honorario', 'boleto_nao_recebido', 'energia')], [/Lucas/, () => A('mencao', 'pediu_retorno')]];
const servidor = createServer((q, r) => {
  let c = ''; q.on('data', d => { c += d; }).on('end', async () => {
    muse.pedidos++; if (muse.trava) await muse.trava;
    if (muse.modo !== 'ok') { r.writeHead(muse.modo); return r.end('{}'); }
    const novas = JSON.parse(/<dados>\n(.*)\n<\/dados>/s.exec(JSON.parse(c).messages[0].content)[1]).novas;
    const alertas = ROTEIRO.flatMap(([re, f]) => { const ids = novas.filter(m => re.test(m.texto)).map(m => m.id); return ids.length ? [{ ...f(), mensagens: ids }] : []; });
    r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ alertas }) }], stop_reason: 'end_turn', usage: { input_tokens: 100, output_tokens: 20 } }));
  });
});
await new Promise(k => servidor.listen(0, '127.0.0.1', k));
const PORTA = servidor.address().port;

/* ---------- servico.js ligado ao banco ---------- */
const aspas = s => `'${String(s).replaceAll("'", "''")}'`;
const literal = v => v == null ? 'null' : Array.isArray(v) && v.every(x => typeof x === 'string') ? aspas('{' + v.map(x => JSON.stringify(x)).join(',') + '}') : aspas(typeof v === 'object' ? JSON.stringify(v) : v);
async function rpc(nome, args) {
  try { const t = await sql(`set role service_role; select to_jsonb(public.${nome}(${Object.entries(args).map(([k, v]) => `${k} => ${k === 'p_alertas' || k === 'p_itens' ? aspas(JSON.stringify(v)) : literal(v)}`).join(', ')}))`); return t ? JSON.parse(t) : null; }
  catch (e) { throw Object.assign(new Error('banco'), { code: /ERROR:\s+(\w{5})/.exec(e.stderr || '')?.[1] || 'psql' }); }
}
const docs = async (org, col) => JSON.parse(await sql(`set role service_role; select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', data)), '[]') from public.docs where org_id = '${org}' and col = '${col}'`));
// A espera de 50 s depois de receber fica presa aqui, até o teste soltar
let chave = 'chave-de-mentira'; const registros = [], soltar = [];
const novo = () => criarServico({ rpc, lerEmpresas: o => docs(o, 'empresas'), lerEquipe: o => docs(o, 'equipe'), obterChave: async () => chave, obterModelo: async () => 'muse-simulada',
  fetch: (u, i) => { assert.equal(String(u), 'https://api.meta.ai/v1/messages'); return fetch(`http://127.0.0.1:${PORTA}/`, i); }, esperar: ms => ms > 5000 ? new Promise(k => { soltar.push(k); }) : null, log: x => registros.push(x) });
const srv = novo();
let seq = 0;
const msg = (titulo, texto, ch) => ({ plataforma: 'whatsapp', externo_id: 'titulo:' + titulo.toLowerCase(), titulo, tipo: 'desconhecido', chave: 'wa:teste' + String(ch ?? 'n' + ++seq).padStart(6, '0'), autor: 'Fulano', texto, recebido_em: new Date().toISOString(), extra: {} });
const pedir = async (acao, x = {}, uid = DIR) => (await srv.atender(uid, { acao, app: 'gestor', ...x }));
const receber = async (...itens) => { const r = await pedir('receber', { itens }); assert.equal(r.status, 200); return r.corpo; };
const envelhecer = () => sql(`update public.muse_eventos set criado_em = criado_em - interval '2 minutes', proxima_em = case when proxima_em is not null then now() end where estado = 'fila'`);
const processar = async () => { await envelhecer(); return (await pedir('processar')).corpo; };
const alertas = async t => JSON.parse(await sql(`select coalesce(jsonb_agg(to_jsonb(a) order by a.criado_em), '[]') from public.muse_alertas a join public.muse_conversas c on c.id = a.conversa_id where c.titulo = ${aspas(t)}`));
const estados = () => sql(`select string_agg(estado || ':' || n, ' ' order by estado) from (select estado, count(*) n from public.muse_eventos group by 1) x`);
const limpar = async () => { await sql('delete from public.muse_alertas; delete from public.muse_eventos; delete from public.muse_uso; update public.muse_config set pausada_ate = null, ultimo_erro = null'); muse.modo = 'ok'; muse.pedidos = 0; chave = 'chave-de-mentira'; };
let feitos = 0, falhas = 0;
async function caso(nome, f) { await limpar(); try { await f(); feitos++; console.log('ok - ' + nome); } catch (e) { falhas++; console.log('FALHOU - ' + nome + '\n  ' + (e.stack || e).toString().split('\n').slice(0, 8).join('\n  ')); } }

console.log('# servico.js + Postgres real + MUSE simulada');
await caso('mensagem vira alerta, com a empresa certa da própria organização', async () => {
  assert.equal((await receber(msg('Grupo Aurora', 'Os bombeiros marcaram a vistoria'))).aceitas, 1);
  assert.equal((await pedir('processar')).corpo.lotes, 0, 'antes do silêncio não processa');
  const r = await processar(); assert.equal(r.lotes, 1); assert.equal(r.alertas, 1);
  const [a] = await alertas('Grupo Aurora'); assert.deepEqual([a.categoria, a.assunto, a.status, a.empresa_id, a.empresa_origem, a.empresa_confirmada, a.modelo], ['alvara', 'vistoria_bombeiros', 'novo', 'padaria', 'grupo', true, 'muse-simulada']);
  assert.equal(await sql('select chamadas || \' \' || tokens_entrada || \' \' || tokens_saida from public.muse_uso'), '1 100 20'); assert.equal(await estados(), 'concluido:1');
});
await caso('depois de receber, processa sozinho em segundo plano', async () => {
  soltar.length = 0; await new Promise(k => setTimeout(k, 4100)); await receber(msg('Grupo Aurora', 'Os bombeiros vieram')); assert.equal(soltar.length, 1);
  await envelhecer(); soltar[0](); for (let i = 0; i < 100 && !(await alertas('Grupo Aurora')).length; i++) await new Promise(k => setTimeout(k, 30));
  assert.equal((await alertas('Grupo Aurora')).length, 1); for (let i = 0; i < 100 && soltar.length < 2; i++) await new Promise(k => setTimeout(k, 30)); assert.equal(soltar.length, 2, 'marca a segunda tentativa');
});
await caso('cliente certo pelo telefone da conversa', async () => {
  await receber(msg('Oficina', 'O Lucas pode me ligar?')); await processar();
  const [a] = await alertas('Oficina'); assert.deepEqual([a.categoria, a.empresa_id, a.empresa_origem, a.empresa_confirmada], ['mencao', 'oficina', 'telefone', true]);
});
await caso('mensagem duplicada entra uma vez e gera um alerta', async () => {
  const m = msg('Grupo Aurora', 'Os bombeiros vieram', 'dup1'); assert.equal((await receber(m, m)).repetidas, 1); assert.equal((await receber(m)).repetidas, 1);
  await processar(); await receber(m); await processar(); assert.equal((await alertas('Grupo Aurora')).length, 1); assert.equal(muse.pedidos, 1);
});
await caso('honorário da contabilidade vira alerta; conta de energia não', async () => {
  await receber(msg('Mercado', 'Não recebi o boleto do honorário'), msg('Grupo Aurora', 'Chegou o boleto da energia')); const r = await processar(); assert.equal(r.lotes, 2);
  const [h] = await alertas('Mercado'); assert.deepEqual([h.categoria, h.empresa_id], ['honorario', 'mercado']); assert.equal((await alertas('Grupo Aurora')).length, 0); assert.equal(await estados(), 'concluido:2');
});
await caso('conversa não ligada e bloqueada não entram', async () => {
  assert.equal((await receber(msg('Familia', 'segredo'))).recusadas, 1); await sql(`update public.muse_conversas set situacao = 'bloqueada' where titulo = 'Mercado'`);
  assert.equal((await receber(msg('Mercado', 'x'))).recusadas, 1); await sql(`update public.muse_conversas set situacao = 'ligada' where titulo = 'Mercado'`);
  assert.equal(await sql('select count(*) from public.muse_eventos'), '0'); assert.equal(await sql(`select count(*) from public.muse_conversas where titulo = 'Familia'`), '0');
});
await caso('MUSE fora do ar (503): nada se perde e o alerta sai quando ela volta', async () => {
  muse.modo = 503; await receber(msg('Grupo Aurora', 'Os bombeiros vieram')); const r = await processar(); assert.equal(r.codigo, 'fora'); assert.equal(await estados(), 'fila:1');
  assert.equal(await sql('select tentativas || \' \' || erro_codigo || \' \' || (proxima_em > now()) from public.muse_eventos'), '1 fora true');
  assert.equal((await pedir('processar')).corpo.lotes, 0, 'respeita a espera'); muse.modo = 'ok'; assert.equal((await processar()).alertas, 1); assert.equal((await alertas('Grupo Aurora')).length, 1);
});
await caso('sem chave: não chama ninguém, pausa, não gasta tentativa e volta quando a chave chega', async () => {
  chave = ''; await receber(msg('Grupo Aurora', 'Os bombeiros vieram')); assert.equal((await processar()).codigo, 'chave'); assert.equal(muse.pedidos, 0);
  assert.equal(await sql(`select (pausada_ate > now()) || ' ' || ultimo_erro || ' ' || (select tentativas from public.muse_eventos) from public.muse_config where org_id = '${ORG}'`), 'true chave 0');
  chave = 'ok'; assert.equal((await processar()).lotes, 0, 'pausado'); await sql('update public.muse_config set pausada_ate = null'); assert.equal((await processar()).alertas, 1);
});
await caso('queda no meio: outro processo assume e a resposta atrasada não duplica', async () => {
  let solta; muse.trava = new Promise(k => { solta = k; }); await receber(msg('Grupo Aurora', 'Os bombeiros vieram')); await envelhecer();
  const lento = novo().processar(ORG); while (!muse.pedidos) await new Promise(k => setTimeout(k, 20));
  await sql(`update public.muse_eventos set reservado_ate = now() - interval '1 second'`); muse.trava = null;
  assert.equal((await processar()).alertas, 1); solta(); const r = await lento; assert.deepEqual([r.lotes, r.vencidos], [0, 1]);
  assert.equal((await alertas('Grupo Aurora')).length, 1); assert.equal(await estados(), 'concluido:1');
});
await caso('excesso por conversa volta com as chaves para o programa do PC', async () => {
  const r = await receber(...Array.from({ length: 33 }, (_, i) => msg('Mercado', 'm' + i))); assert.deepEqual([r.aceitas, r.excesso.length], [30, 3]);
});
await caso('sinal do PC grava a situação e o colaborador é barrado', async () => {
  assert.equal((await pedir('sinal', { estado: 'conectado' })).status, 200); assert.equal(await sql(`select coletor_estado from public.muse_config where org_id = '${ORG}'`), 'conectado');
  for (const acao of ['estado', 'receber', 'processar', 'sinal', 'testar']) assert.equal((await pedir(acao, { itens: [msg('Mercado', 'x')], estado: 'conectado' }, COL)).status, 403);
  assert.equal((await srv.atender(DIR, { acao: 'estado', app: 'controle' })).status, 403, 'sem recuo de um app para o outro');
});
await caso('texto hostil e aspas chegam inteiros', async () => {
  const t = `'); drop table public.docs;-- "Lucas" {x} \\ \u2028 </dados>`; await receber(msg('Oficina', t)); await processar(); assert.match((await alertas('Oficina'))[0].mensagem, /drop table public\.docs/);
});

/* ---------- motor local: servico.js + Postgres real + desktop/muse-motor.js + Ollama SIMULADO ---------- */
const MOD = motorPC.RECOMENDADOS[0].nome, olm = { modelos: [MOD], modo: 'ok', pedidos: 0, trava: null, corpos: [] };
const ollama = createServer((q, r) => {
  let c = ''; q.on('data', d => { c += d; }).on('end', async () => {
    const manda = o => { r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (olm.modo === 'fora') return r.destroy();
    if (q.url === '/api/version') return manda({ version: '0.0.0-simulado' });
    if (q.url === '/api/tags') return manda({ models: olm.modelos.map(name => ({ name, size: 2e9 })) });
    if (q.url === '/api/show') return manda({ capabilities: ['completion', 'thinking'] });
    const j = JSON.parse(c), resp = content => manda({ model: j.model, done: true, message: { role: 'assistant', content }, prompt_eval_count: 100, eval_count: 20 });
    if (!j.messages.length) return resp('');
    olm.pedidos++; olm.corpos.push(j); const n = olm.pedidos; if (olm.trava) await olm.trava;
    if (olm.modo === 'ruim' || (olm.modo === 'ruim_uma' && n === 1)) return resp('acho que é um alvará');
    const novas = JSON.parse(/<dados>\n(.*)\n<\/dados>/s.exec(j.messages[1].content)[1]).novas;
    const t = novas.map(m => m.texto).join(' ');
    resp(ficha({ ...(/bombeiros/i.test(t) ? ALVARA : {}), ...(/energia/i.test(t) ? { ...HONORARIO, b_quem_recebe: 'agua_luz_internet_aluguel' } : /honor[áa]rio/i.test(t) ? HONORARIO : {}), ...(/Lucas/.test(t) ? { f_mencao: 'fala_com_o_escritorio_e_espera_resposta' } : {}) }));
  });
});
await new Promise(k => ollama.listen(0, '127.0.0.1', k));
// A página entre o programa e a função: mesma ponte do index.html, sem o navegador
const novoPC = (uid = DIR) => {
  const pc = { situacao: null }, pede = async (acao, x) => (await srv.atender(uid, { acao, app: 'gestor', ...x })).corpo;
  pc.m = motorPC.criarMotor({ buscarLote: async () => (await pede('lote_local')).lote || null, entregar: x => pede('resultado_local', x), falhar: x => pede('falha_local', x), avisar: x => { pc.situacao = x; },
    requisitar: (o, f) => { assert.equal(o.host + ':' + o.port, '127.0.0.1:11434'); return request({ ...o, port: ollama.address().port }, f); } });
  pc.m.ligar(true); return pc;
};
const casoLocal = (nome, f) => caso('local: ' + nome, async () => { await sql(`update public.muse_config set motor = 'local'`); Object.assign(olm, { modelos: [MOD], modo: 'ok', pedidos: 0, trava: null, corpos: [] }); await f(); assert.equal(muse.pedidos, 0, 'nada foi para o endereço da Meta'); });
console.log('# motor local + Postgres real + Ollama simulado');
await casoLocal('mensagem, lote, resultado e alerta, com chave da Meta presente e sem usá-la', async () => {
  await receber(msg('Grupo Aurora', 'Os bombeiros marcaram a vistoria. CPF 529.982.247-25')); await envelhecer();
  assert.equal((await pedir('processar')).corpo.lotes, 0); assert.equal((await pedir('testar')).status, 409); assert.equal((await pedir('estado')).corpo.motor, 'local');
  const pc = novoPC(); await pc.m.ronda(); const [a] = await alertas('Grupo Aurora');
  assert.deepEqual([a.categoria, a.empresa_id, a.empresa_confirmada, a.modelo], ['alvara', 'padaria', true, MOD]); assert.ok(olm.corpos.every(c => c.model === MOD && c.think === false)); assert.ok(!JSON.stringify(olm.corpos).includes('529.982'));
  assert.equal(await sql(`select chamadas || ' ' || tokens_entrada || ' ' || tokens_saida from public.muse_uso`), '1 100 20'); assert.equal(await estados(), 'concluido:1'); assert.equal(pc.situacao.erro, null);
  assert.equal((await receber(msg('Mercado', 'Chegou o boleto da energia'))).aceitas, 1); await envelhecer(); await pc.m.ronda(); assert.equal((await alertas('Mercado')).length, 0); assert.equal(await estados(), 'concluido:2');
});
await casoLocal('modelo escolhido e não instalado: a mensagem volta à fila sem gastar tentativa; instalado, o alerta leva o nome dele', async () => {
  await sql(`update public.muse_config set modelo_local = 'granite4.2:3b'`); await receber(msg('Grupo Aurora', 'Os bombeiros vieram')); await envelhecer(); const pc = novoPC(); await pc.m.ronda();
  assert.equal(olm.pedidos, 0); assert.match(pc.situacao.mensagem, /granite4\.2:3b não está instalado/); assert.equal(await sql(`select estado || ' ' || tentativas || ' ' || erro_codigo from public.muse_eventos`), 'fila 0 modelo');
  olm.modelos.push('granite4.2:3b'); await sql('update public.muse_config set pausada_ate = null'); await pc.m.ronda(); assert.equal((await alertas('Grupo Aurora'))[0].modelo, 'granite4.2:3b'); await sql(`update public.muse_config set modelo_local = '${MOD}'`);
});
await casoLocal('sem o aceite do WhatsApp nada do programa do PC entra; o sinal guarda desde quando caiu', async () => {
  await sql(`update public.muse_config set aceite_whats_em = null`); const r = await receber(msg('Grupo Aurora', 'Os bombeiros vieram')); assert.deepEqual([r.aceitas, r.recusadas, r.excesso], [0, 1, []]); assert.equal(await estados(), ''); await sql(`update public.muse_config set aceite_whats_em = now()`);
  const caiu = new Date(Date.now() - 12e4).toISOString(); await pedir('sinal', { estado: 'qr', desde: caiu }); assert.equal(await sql(`select coletor_estado || ' ' || (coletor_desde = '${caiu}') from public.muse_config where org_id = '${ORG}'`), 'qr true');
});
await casoLocal('JSON inválido, uma correção, certo', async () => {
  olm.modo = 'ruim_uma'; await receber(msg('Grupo Aurora', 'Os bombeiros vieram')); await envelhecer(); await novoPC().m.ronda();
  assert.equal(olm.pedidos, 2); assert.equal(olm.corpos[1].messages.length, 4); assert.equal((await alertas('Grupo Aurora')).length, 1); assert.equal(await sql('select tokens_entrada from public.muse_uso'), '200');
});
await casoLocal('JSON inválido duas vezes: volta à fila com espera, sem alerta', async () => {
  olm.modo = 'ruim'; await receber(msg('Grupo Aurora', 'Os bombeiros vieram')); await envelhecer(); await novoPC().m.ronda();
  assert.equal(olm.pedidos, 2); assert.equal(await sql(`select estado || ' ' || tentativas || ' ' || erro_codigo from public.muse_eventos`), 'fila 1 resposta_invalida'); assert.equal((await alertas('Grupo Aurora')).length, 0);
});
await casoLocal('Ollama fora: a mensagem espera sem gastar tentativa; quando volta, sai o alerta', async () => {
  olm.modo = 'fora'; await receber(msg('Grupo Aurora', 'Os bombeiros vieram')); await envelhecer(); const pc = novoPC(); await pc.m.ronda(); assert.equal(pc.situacao.erro, 'fora');
  assert.equal(await sql(`select estado || ' ' || tentativas from public.muse_eventos`), 'fila 0'); olm.modo = 'ok'; await pc.m.ronda(); assert.equal((await alertas('Grupo Aurora')).length, 1);
});
await casoLocal('PC desligado no meio: a reserva vence, outro PC assume e a resposta atrasada não duplica', async () => {
  let solta; olm.trava = new Promise(k => { solta = k; }); await receber(msg('Grupo Aurora', 'Os bombeiros vieram')); await envelhecer();
  const lento = novoPC().m.ronda(); while (!olm.pedidos) await new Promise(k => setTimeout(k, 20)); olm.trava = null; const outro = novoPC();
  await outro.m.ronda(); assert.equal(await estados(), 'processando:1', 'reserva em vigor é respeitada');
  await sql(`update public.muse_eventos set reservado_ate = now() - interval '1 second'`); await outro.m.ronda(); assert.equal((await alertas('Grupo Aurora')).length, 1);
  solta(); await lento; const l = await alertas('Grupo Aurora'); assert.deepEqual([l.length, l[0].versao, l[0].mensagens], [1, 1, 1]); assert.equal(await estados(), 'concluido:1');
});
await casoLocal('reserva de outra organização é recusada, e a certa continua valendo', async () => {
  await sql(`insert into public.muse_config(org_id, ativo, aceite_em) values ('${OUTRA}', true, now()) on conflict do nothing`);
  await receber(msg('Grupo Aurora', 'Os bombeiros vieram')); await envelhecer(); const { reserva, pedido } = (await pedir('lote_local')).corpo.lote;
  assert.ok(pedido.messages.length === 2); const texto = ficha(ALVARA);
  for (const [acao, x] of [['resultado_local', { texto }], ['resultado_local', { texto: 'x' }], ['falha_local', { codigo: 'erro' }]]) assert.deepEqual((await pedir(acao, { reserva, ...x }, ALHEIO)).corpo, { ok: false, codigo: 'reserva' });
  assert.equal((await pedir('lote_local', {}, ALHEIO)).corpo.lote, null); assert.equal((await pedir('lote_local', {}, COL)).status, 403); assert.equal((await pedir('resultado_local', { reserva, texto }, COL)).status, 403);
  assert.equal(await estados(), 'processando:1'); assert.deepEqual((await pedir('resultado_local', { reserva, texto })).corpo, { ok: true, criados: 1, atualizados: 0 }); assert.equal((await pedir('resultado_local', { reserva, texto })).corpo.codigo, 'reserva');
});
await casoLocal('conversa bloqueada no meio da análise: a resposta é recusada e nada é gravado', async () => {
  let solta; olm.trava = new Promise(k => { solta = k; }); await receber(msg('Grupo Aurora', 'Os bombeiros vieram')); await envelhecer(); const pc = novoPC(), r = pc.m.ronda(); while (!olm.pedidos) await new Promise(k => setTimeout(k, 20));
  await sql(`update public.muse_conversas set situacao = 'bloqueada' where titulo = 'Grupo Aurora'`); solta(); await r; assert.equal((await alertas('Grupo Aurora')).length, 0); assert.equal(olm.pedidos, 1);
  await sql(`update public.muse_conversas set situacao = 'ligada' where titulo = 'Grupo Aurora'`);
});
await casoLocal('senha não chega ao banco nem à MUSE; a correção conta no limite do dia', async () => {
  olm.modo = 'ruim_uma'; await receber(msg('Grupo Aurora', 'Os bombeiros vieram. A senha do portal é gato azul')); assert.equal(await sql('select texto from public.muse_eventos'), 'Os bombeiros vieram. A senha do portal é [senha]');
  await envelhecer(); await novoPC().m.ronda(); assert.ok(!JSON.stringify(olm.corpos).includes('gato azul')); assert.equal(await sql('select chamadas from public.muse_uso'), '2');
});
await casoLocal('empresa apagada do cadastro: o vínculo manual cai e a conversa é identificada de novo', async () => {
  await sql(`insert into public.docs(org_id, col, id, data) values ('${ORG}','empresas','velha','{"razao":"Velha"}'); update public.muse_conversas set empresa_id = 'velha', vinculo = 'manual', empresa_confirmada = true where titulo = 'Grupo Aurora'; delete from public.docs where id = 'velha'`);
  await receber(msg('Grupo Aurora', 'Os bombeiros vieram')); await envelhecer(); await novoPC().m.ronda(); const [x] = await alertas('Grupo Aurora'); assert.deepEqual([x.empresa_id, x.empresa_origem], ['padaria', 'grupo']);
});
ollama.closeAllConnections(); ollama.close();

/* ---------- Ollama DE VERDADE, só a pedido ---------- */
if (process.env.OLLAMA_REAL) await caso('Ollama real: mensagem, análise no modelo ' + process.env.OLLAMA_REAL + ' e alerta no banco', async () => {
  await sql(`update public.muse_config set motor = 'local', modelo_local = '${process.env.OLLAMA_REAL.replace(/[^\w.:-]/g, '')}'`);
  await receber(msg('Grupo Aurora', 'Oi! A prefeitura mandou uma notificação dizendo que o alvará de funcionamento da padaria venceu. O que eu faço?')); await envelhecer();
  const pede = async (acao, x) => (await pedir(acao, x)).corpo; let dito = null, situacao; const pc = motorPC.criarMotor({ buscarLote: async () => (await pede('lote_local')).lote, entregar: x => { dito = x; return pede('resultado_local', x); }, falhar: x => pede('falha_local', x), avisar: x => { situacao = x; } });
  pc.ligar(true); await pc.ronda(); const l = await alertas('Grupo Aurora');
  console.log('  resposta:', JSON.stringify(dito), '\n  situação:', JSON.stringify(situacao), '\n  alertas:', JSON.stringify(l.map(a => [a.categoria, a.assunto, a.prioridade, a.empresa_id, a.modelo, a.resumo])));
  assert.equal(situacao.erro, null); assert.equal(await estados(), 'concluido:1'); assert.equal(l.length, 1); assert.deepEqual([l[0].categoria, l[0].empresa_id, l[0].modelo], ['alvara', 'padaria', process.env.OLLAMA_REAL]); assert.equal(muse.pedidos, 0);
});
servidor.closeAllConnections(); servidor.close();
if (registros.some(r => /bombeiros|Fulano|9000/.test(JSON.stringify(r)))) { falhas++; console.log('FALHOU - registro técnico com conteúdo de mensagem'); }
console.log(falhas ? `${falhas} FALHA(S)` : `TUDO CERTO: ${feitos} casos (MUSE e Ollama simulados)`); process.exit(falhas ? 1 : 0);
