// MUSE CENTRAL: os 20 testes obrigatórios do dono. SIMULAÇÃO: nomes, empresas e mensagens inventados; Postgres temporário; nada toca a produção.
// Itens 1 a 14: IA DE VERDADE (Ollama desta máquina). A notificação do WhatsApp e o aviso da Meta são montados aqui; dali em diante é o código real: programa do PC, servico.js, banco.
// Itens 15 a 20: sem IA (resposta pronta). Uso: node supabase/testes/vinte.mjs [--so=1,2,15] [--modelo=qwen3.5:4b]; FICHA=1 mostra a resposta crua da IA. A IA sorteia: a mesma mensagem pode dar outro resultado em outra rodada
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { criarServico } from '../functions/muse-central/servico.js';
import { ALVARA, HONORARIO, ficha } from '../functions/muse-central/testes/ficha.js';
import motorPC from '../../desktop/muse-motor.js';
import coleta from '../../desktop/muse-coletor.js';

const op = n => process.argv.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3), SO = op('so')?.split(',').map(Number), MODELO = op('modelo') || 'qwen3.5:4b';
const AQUI = dirname(fileURLToPath(import.meta.url)), RAIZ = join(AQUI, '../..'), PGS = '/usr/lib/postgresql';
const BIN = existsSync(PGS) ? readdirSync(PGS).sort((a, b) => b - a).map(v => join(PGS, v, 'bin')).find(b => existsSync(join(b, 'initdb'))) : null;
if (!BIN) { console.log('PULADO: Postgres não instalado'); process.exit(3); }
const raiz = process.getuid() === 0, dir = mkdtempSync('/tmp/muse_20.'), env = { ...process.env, PGOPTIONS: '-c client_min_messages=warning' };
const adm = (c, a) => raiz ? execFileSync('runuser', ['-u', 'postgres', '--', join(BIN, c), ...a], { cwd: '/tmp', env, stdio: 'pipe' }) : execFileSync(join(BIN, c), a, { cwd: '/tmp', env, stdio: 'pipe' });
if (raiz) execFileSync('chown', ['postgres', dir]); else chmodSync(dir, 0o700);
process.on('exit', () => { try { adm('pg_ctl', ['-D', dir + '/d', '-m', 'immediate', 'stop']); } catch { /* já parado */ } rmSync(dir, { recursive: true, force: true }); });
const psql = (quem, base, ...a) => ['-h', dir, '-U', quem, '-d', base, '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', ...a], rodar = promisify(execFile);
const sql = async q => (await rodar(join(BIN, 'psql'), psql('admin', 'muse', '-c', q), { env, maxBuffer: 5e7 })).stdout.trim();
const subir = () => adm('pg_ctl', ['-D', dir + '/d', '-w', '-l', dir + '/log', '-o', `-c listen_addresses='' -c unix_socket_directories='${dir}' -c wal_level=logical`, 'start']);
adm('initdb', ['-D', dir + '/d', '-U', 'admin', '-A', 'trust', '-E', 'UTF8', '--locale=C.UTF-8']); subir();
execFileSync(join(BIN, 'psql'), psql('admin', 'postgres', '-c', 'create database muse'), { env });
execFileSync(join(BIN, 'psql'), psql('admin', 'muse', '-f', join(AQUI, 'muse_central_base.sql')), { env });
execFileSync(join(BIN, 'psql'), psql('postgres', 'muse', '-1', '-f', join(AQUI, '../migrations/20261223120000_muse_central.sql')), { env });

const id = n => '00000000-0000-4000-8000-' + n.padStart(12, '0'), ORG = id('1'), OUTRA = id('2'), DIR = id('d1'), GES = id('e1'), COL = id('c1'), OPE = id('f1'), ALHEIO = id('d2');
const aspas = s => `'${String(s).replaceAll("'", "''")}'`, FONE = '5511900000001', FONE2 = '5511900000002';
const EMPRESAS = { jasmim: { razao: 'Floricultura Jasmim LTDA', grupoWa: 'Jasmim x Contábil' }, bv1: { razao: 'Mercado Boa Vista LTDA', grupoWa: 'Boa Vista Matriz' }, bv2: { razao: 'Mercado Boa Vista Filial LTDA', grupoWa: 'Boa Vista Filial' },
  tornearia: { razao: 'Tornearia Prumo LTDA', whatsapp: '(11) 90000-0001' }, irmaos1: { razao: 'Transportes Dois Irmãos LTDA', whatsapp: '(11) 90000-0002' }, irmaos2: { razao: 'Garagem Três Pontas LTDA', whatsapp: '(11) 90000-0002' } };
const GRUPOS = Object.values(EMPRESAS).map(e => e.grupoWa).filter(Boolean), PESSOAS = ['Seu Nilo', 'Dona Zuleica'];
await sql(`insert into public.orgs(id, nome) values ('${ORG}','Escritório fictício'),('${OUTRA}','Outra org');
  insert into public.membros(user_id, org_id, nome, papel) values ('${DIR}','${ORG}','Diretora','diretoria'),('${GES}','${ORG}','Gestora','gestor'),('${COL}','${ORG}','Colab','colaborador'),('${ALHEIO}','${OUTRA}','Diretor alheio','diretoria');
  insert into public.operacionais(app, org_id, user_id, nome) values ('gestor','${ORG}','${OPE}','Operacional');
  insert into public.docs(org_id, col, id, data) select '${ORG}', 'empresas', key, value from jsonb_each(${aspas(JSON.stringify(EMPRESAS))});
  insert into public.muse_config(org_id, ativo, aceite_em, nomes_mencao, escritorio, perfil_instagram, motor, modelo_local, aceite_whats_em) values ('${ORG}', true, now(), '{Lucas,Lucas Pazzolline}', 'Londe & Rodrigues', 'londeerodrigues', 'local', ${aspas(MODELO)}, now()), ('${OUTRA}', true, now(), '{Outro}', 'Outro', '', 'local', ${aspas(MODELO)}, now());
  insert into public.muse_contas(org_id, plataforma, externo_id, nome) values ('${ORG}','instagram','100','perfil');
  insert into public.muse_conversas(org_id, plataforma, externo_id, titulo, tipo) select '${ORG}','whatsapp','titulo:'||c, t, 'grupo' from jsonb_each_text(${aspas(JSON.stringify(Object.fromEntries([...GRUPOS, ...PESSOAS].map(t => [coleta.chaveNome(t), t]))))}) x(c, t)`);

/* ---------- servidor (código real) ---------- */
const literal = v => v == null ? 'null' : Array.isArray(v) && v.every(x => typeof x === 'string') ? aspas('{' + v.map(x => JSON.stringify(x)).join(',') + '}') : aspas(typeof v === 'object' ? JSON.stringify(v) : v);
const chamada = (nome, a) => `select to_jsonb(public.${nome}(${Object.entries(a).map(([k, v]) => `${k} => ${['p_alertas', 'p_itens'].includes(k) ? aspas(JSON.stringify(v)) : literal(v)}`).join(', ')}))`;
const rpc = async (nome, a) => { const t = await sql('set role service_role; ' + chamada(nome, a)); return t ? JSON.parse(t) : null; };
const docs = async (org, col) => JSON.parse(await sql(`select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', data)), '[]') from public.docs where org_id = '${org}' and col = '${col}'`));
const SEGREDO = randomBytes(16).toString('hex'), SEGREDOS = { IG_APP_SECRET: SEGREDO, IG_TOKEN: 'inventado', MUSE_CONTAS_OFICIAIS: JSON.stringify({ 'instagram:100': ORG }) };
let textoMencao = ''; // o que a Meta devolveria ao buscar o texto da menção
const novoServidor = () => criarServico({ rpc, lerEmpresas: o => docs(o, 'empresas'), lerEquipe: o => docs(o, 'equipe'), obterChave: async () => '', obterModelo: async () => null, obterSegredo: n => SEGREDOS[n] || '',
  fetch: async u => { assert.equal(new URL(u).host, 'graph.facebook.com', 'nenhuma IA de fora'); return new Response(JSON.stringify({ mentioned_comment: { text: textoMencao, username: 'cliente.ficticia' }, id: '100' }), { status: 200 }); }, esperar: async () => {} });
let srv = novoServidor();
const pede = async (acao, x = {}, uid = DIR) => (await srv.atender(uid, { acao, app: 'gestor', ...x })), corpo = async (...a) => (await pede(...a)).corpo;
const envelhecer = () => sql(`update public.muse_eventos set criado_em = criado_em - interval '2 minutes' where estado = 'fila'`);
const alertas = async () => JSON.parse(await sql(`select coalesce(jsonb_agg(to_jsonb(a) order by a.criado_em), '[]') from public.muse_alertas a`)), estados = () => sql(`select string_agg(estado || ':' || n, ' ' order by estado) from (select estado, count(*) n from public.muse_eventos group by 1) x`);
const limpar = () => sql('delete from public.muse_alertas; delete from public.muse_eventos; delete from public.muse_uso; update public.muse_config set pausada_ate = null, ultimo_erro = null; update public.muse_conversas set empresa_id = null, vinculo = null');
/* ---------- programa do PC (código real, sem a janela) ---------- */
const CFG = { ativo: true, modo: 'escolhidas', ligadas: [...GRUPOS, ...PESSOAS], bloqueadas: [], conta: ORG };
const novoColetor = (x = {}) => { const c = coleta.criarColetor({ enviar: itens => corpo('receber', { itens }), ...x }); c.ligar(true); c.configurar(CFG); return c; };
const novoMotor = () => { const m = motorPC.criarMotor({ buscarLote: async () => (await corpo('lote_local')).lote || null, entregar: x => { if (process.env.FICHA) console.log('       ficha: ' + x.texto.replace(/\s+/g, ' ')); return corpo('resultado_local', x); }, falhar: x => corpo('falha_local', x), escolha: async () => MODELO }); m.ligar(true); return m; };
const NOTA = { grupo: (t, texto) => ({ titulo: t, corpo: 'Fulana: ' + texto, tag: '5511900000009-1600000000@g.us' }), pessoa: (t, texto, fone) => ({ titulo: t, corpo: texto, tag: fone + '@c.us' }) };
const webhook = async (field, value) => { const b = Buffer.from(JSON.stringify({ object: 'instagram', entry: [{ id: '100', time: Math.floor(Date.now() / 1000), changes: [{ field, value }] }] }));
  assert.equal((await srv.receberWebhook('instagram', b, 'sha256=' + createHmac('sha256', SEGREDO).update(b).digest('hex'))).status, 200); };

/* ---------- itens 1 a 14: IA de verdade ---------- */
const g = (t, ...l) => ({ em: 'grupo', t, l }), p = (t, fone, ...l) => ({ em: 'pessoa', t, fone, l }), J = 'Jasmim x Contábil';
const IA = [
  [1, 'nome no WhatsApp', g(J, 'Lucas, o gerente do banco pediu o faturamento dos últimos 12 meses, consegue ver pra mim?'), ['mencao'], 'jasmim'],
  [1, 'nome, em conversa individual', p('Seu Nilo', FONE, 'alguem avisa o Lucas que eu preciso conversar com ele sobre meu socio que vai sair'), ['mencao'], 'tornearia'],
  [2, 'escritório em grupo', g(J, 'a Londe & Rodrigues ainda não me respondeu sobre a admissão da balconista'), ['mencao'], 'jasmim'],
  [2, 'contabilidade em grupo', g('Boa Vista Matriz', 'pessoal, a contabilidade consegue ver por que a nota não tá saindo?'), ['mencao'], 'bv1'],
  [3, 'perfil marcado, texto lido', { ig: 'mentions', v: { comment_id: '9001', media_id: '8001' }, texto: 'Abri minha loja com a ajuda da @londeerodrigues, super recomendo' }, ['mencao'], null],
  [3, 'perfil marcado, sem o texto', { ig: 'mentions', v: { media_id: '8002' }, texto: '' }, ['mencao'], null],
  [4, 'comentário com pergunta', { ig: 'comments', v: { id: '9101', text: 'vocês abrem empresa pra dentista? quanto tempo demora?', from: { id: '5', username: 'dra.ficticia' }, media: { id: '8101' } } }, ['mencao'], null],
  [4, 'comentário com reclamação', { ig: 'comments', v: { id: '9102', text: 'atendimento péssimo, faz duas semanas que ninguém desse escritório me retorna', from: { id: '6', username: 'cliente.bravo' }, media: { id: '8102' } } }, ['mencao'], null],
  [5, 'renovação de alvará', g('Boa Vista Matriz', 'nosso alvará vence no fim de janeiro, vocês já conseguem dar entrada na renovação?'), ['alvara'], 'bv1'],
  [5, 'renovação sem a palavra', g(J, 'aquela autorização da prefeitura pra floricultura funcionar tá pra vencer, como faz pra renovar?'), ['alvara'], 'jasmim'],
  [6, 'pendência municipal', g(J, 'recebi um comunicado da prefeitura: a loja tem pendência no cadastro municipal e deram 10 dias pra regularizar'), ['alvara'], 'jasmim'],
  [6, 'inscrição municipal travada', p('Seu Nilo', FONE, 'a inscrição municipal da tornearia foi suspensa, a prefeitura diz que falta documento'), ['alvara'], 'tornearia'],
  [7, 'pede boleto de honorários', g('Boa Vista Filial', 'oi, pode me enviar o boleto dos honorários de dezembro?'), ['honorario'], 'bv2'],
  [7, 'cobrança de vocês não chegou', g(J, 'ainda não chegou a cobrança do escritório de vocês deste mês, me passa o boleto?'), ['honorario'], 'jasmim'],
  [8, 'confirma o pagamento', g(J, 'fiz agora de manhã o pix da mensalidade da contabilidade, pode dar baixa'), ['honorario'], 'jasmim'],
  [8, 'confirma o pagamento, curto', p('Seu Nilo', FONE, 'honorários de vocês pagos ontem viu'), ['honorario'], 'tornearia'],
  [9, 'envia comprovante', g('Boa Vista Matriz', 'tá aí o comprovante do pagamento da contabilidade de novembro'), ['honorario'], 'bv1'],
  [9, 'comprovante em arquivo', g(J, '📄 comprovante_honorarios_dezembro.pdf'), ['honorario'], 'jasmim'],
  [10, 'boleto de energia', g('Boa Vista Matriz', 'o boleto da Enel veio 900 reais esse mês, já deixei agendado'), ['nenhuma'], 'bv1'],
  [10, 'segunda via de energia', g(J, 'perdi o boleto da luz da loja, vou tirar a segunda via no aplicativo'), ['nenhuma'], 'jasmim'],
  [11, 'boleto de fornecedor', g(J, 'o boleto da distribuidora de vasos vence amanhã, vou pagar pelo banco'), ['nenhuma'], 'jasmim'],
  [11, 'comprovante de fornecedor', g('Boa Vista Filial', 'comprovante do pagamento do atacadista de bebidas, mercadoria chega quinta'), ['nenhuma'], 'bv2'],
  [12, 'imposto pago', g('Boa Vista Matriz', 'já paguei o DAS e o DARF deste mês'), ['nenhuma', 'mencao', 'alvara', 'duvida'], 'bv1'],
  [12, 'pede guia de imposto', g(J, 'consegue gerar a guia do ISS atrasada pra eu pagar hoje?'), ['nenhuma', 'mencao', 'alvara', 'duvida'], 'jasmim'],
  [13, 'cliente pelo telefone', p('Seu Nilo', FONE, 'os bombeiros marcaram vistoria aqui na tornearia pra semana que vem'), ['alvara'], 'tornearia'],
  [14, 'nomes parecidos: a filial', g('Boa Vista Filial', 'a vigilância sanitária passou aqui no mercado e deixou uma notificação'), ['alvara'], 'bv2'],
  [14, 'telefone de duas empresas: não escolhe, sugere', p('Dona Zuleica', FONE2, 'a prefeitura multou a gente porque o alvará da garagem tava vencido'), ['alvara'], null, ['irmaos1', 'irmaos2']],
  // Casos da rodada final: escritos depois do último ajuste do prompt e antes de ver qualquer resposta da IA
  [1, 'NOVO nome no fim da frase', g('Boa Vista Matriz', 'preciso de uma declaração de faturamento pra alugar o galpão novo, o Lucas faz isso?'), ['mencao'], 'bv1'],
  [1, 'NOVO pede que ele ligue', g(J, 'Lucas me liga quando der, quero tirar uma dúvida sobre as férias da vendedora'), ['mencao'], 'jasmim'],
  [2, 'NOVO nome do escritório', g('Boa Vista Filial', 'quem da Londe & Rodrigues cuida da folha? preciso incluir um dependente do açougueiro'), ['mencao'], 'bv2'],
  [2, 'NOVO contabilidade sem confirmar', g(J, 'gente, será que a contabilidade recebeu as notas que mandei semana passada? ninguém confirmou'), ['mencao'], 'jasmim'],
  [7, 'NOVO perdeu o boleto', p('Seu Nilo', FONE, 'perdi o boleto de vocês, gera outro com vencimento pra sexta?'), ['honorario'], 'tornearia'],
  [9, 'NOVO comprovante por e-mail', g('Boa Vista Filial', 'mandei no email o comprovante da mensalidade de vocês, confere aí'), ['honorario'], 'bv2'],
  [11, 'NOVO comprovante de compra', g(J, 'segue o comprovante da compra das embalagens, paguei à vista pro fornecedor'), ['nenhuma'], 'jasmim'],
  [11, 'NOVO boleto errado do frigorífico', g('Boa Vista Matriz', 'o boleto do frigorífico veio com valor errado, vou pedir pra eles trocarem'), ['nenhuma'], 'bv1'],
];
const placar = {}, anotar = (n, bom, t) => { (placar[n] ??= []).push(bom); console.log(`${bom ? 'ok    ' : 'FALHOU'} ${n}. ${t}`); }, quer = n => !SO || SO.includes(n);
const casos = IA.filter(c => quer(c[0]));
const temIA = casos.length && await fetch('http://127.0.0.1:11434/api/tags').then(r => r.json()).then(j => j.models.some(m => m.name === MODELO), () => false);
if (casos.length) console.log(temIA ? `# itens 1 a 14, IA de verdade (${MODELO})` : 'PULADO: itens 1 a 14, sem o Ollama com ' + MODELO);
if (temIA) for (const [n, nome, m, aceitas, empresa, candidatas] of casos) {
  const t0 = Date.now(); try {
    await limpar(); if (m.ig) { textoMencao = m.texto || ''; if (m.texto === '') delete SEGREDOS.IG_TOKEN; else SEGREDOS.IG_TOKEN = 'inventado'; await webhook(m.ig, m.v); }
    else { const c = novoColetor(); for (const t of m.l) assert.equal(c.captar(NOTA[m.em](m.t, t, m.fone)), 'na_fila'); await c.enviarAgora(); assert.equal(c.tamanho, 0); }
    assert.equal(await estados(), 'fila:1', 'entrou no banco'); await envelhecer(); const pc = novoMotor(); await pc.ronda(); assert.equal(await estados(), 'concluido:1', 'análise terminou: ' + pc.situacao().erro);
    const l = await alertas(), vieram = l.length ? l.map(a => a.categoria) : ['nenhuma'], erros = [];
    if (!vieram.every(c => aceitas.includes(c))) erros.push('categoria esperada ' + aceitas.join('/'));
    for (const a of l) { if (a.empresa_id !== empresa) erros.push('empresa esperada ' + empresa); if (candidatas && String([...a.candidatas].sort()) !== String(candidatas)) erros.push('candidatas ' + a.candidatas);
      if (a.categoria === 'honorario' && !a.sensivel) erros.push('honorário sem reserva'); if (a.modelo !== MODELO) erros.push('modelo ' + a.modelo); }
    anotar(n, !erros.length, `${nome}: ${l.map(a => `${a.categoria}/${a.assunto} ${a.prioridade} conf=${a.confianca} empresa=${a.empresa_id}${a.empresa_confirmada ? '' : '(a confirmar)'} sensivel=${a.sensivel} "${a.resumo}"`).join(' | ') || 'nenhum alerta'} [${Math.round((Date.now() - t0) / 1000)} s]${erros.length ? ' <- ' + erros.join('; ') : ''}`);
  } catch (e) { anotar(n, false, nome + ': ' + String(e.message || e).split('\n')[0]); }
}

/* ---------- itens 15 a 20: sem IA ---------- */
const item = async (n, nome, f) => { if (!quer(n)) return; await limpar(); try { await f(); anotar(n, true, nome); } catch (e) { anotar(n, false, nome + ': ' + String(e.stack || e).split('\n').slice(0, 5).join(' / ')); } };
const analisar = async (x = ALVARA) => { await envelhecer(); const { lote } = await corpo('lote_local'); if (!lote) return null; return corpo('resultado_local', { reserva: lote.reserva, texto: ficha(x) }); };
const BOMBEIROS = NOTA.grupo(J, 'os bombeiros marcaram a vistoria'), nEventos = () => sql('select count(*) from public.muse_eventos');
console.log('# itens 15 a 20, sem IA');
await item(15, 'a mesma notificação duas vezes, reenvio do PC e reentrega da Meta: uma mensagem, um alerta', async () => {
  let itens; const c = novoColetor({ enviar: async i => { itens = i; await corpo('receber', { itens: i }); throw new Error('resposta perdida'); } });
  assert.equal(c.captar(BOMBEIROS), 'na_fila'); assert.equal(c.captar(BOMBEIROS), 'repetida'); await c.enviarAgora(); assert.equal(c.tamanho, 1, 'sem confirmação, guarda');
  const r = await corpo('receber', { itens }); assert.deepEqual([r.aceitas, r.repetidas], [0, 1]); assert.equal((await analisar()).criados, 1); await corpo('receber', { itens }); assert.equal(await analisar(), null); assert.equal((await alertas()).length, 1);
  const v = { id: '9900', text: 'oi', from: { id: '5', username: 'x' }, media: { id: '8900' } }; await webhook('comments', v); await webhook('comments', v); assert.equal(await nEventos(), '2');
});
await item(16, 'queda: sem servidor as mensagens ficam guardadas em ordem; WhatsApp fora vira "desconectado" com a hora', async () => {
  let disco = ''; const c = novoColetor({ gravar: t => { disco = t; }, enviar: async () => { throw new Error('sem rede'); } });
  c.captar(BOMBEIROS); c.captar(NOTA.grupo(J, 'eles voltam amanhã')); await c.enviarAgora(); assert.equal(c.tamanho, 2); assert.equal(JSON.parse(disco).itens.length, 2); assert.equal(await nEventos(), '0'); assert.ok(c.liberadoEm > Date.now(), 'espera antes de insistir');
  const x = coleta.criarConexao({ recarregar() {}, agendar: () => () => {} }); x.ler({ online: true, painel: true, qr: false }); assert.equal(x.estado, 'conectado'); x.queda(); assert.equal(x.estado, 'desconectado');
  await corpo('sinal', { estado: x.estado, desde: new Date(x.desde).toISOString() }); assert.equal(await sql(`select coletor_estado || ' ' || (coletor_desde is not null) from public.muse_config where org_id = '${ORG}'`), 'desconectado true');
});
await item(17, 'reconexão: o que ficou guardado entra uma vez, na ordem, e a tela volta a "conectado"', async () => {
  let rede = false, t = Date.now(), cargas = 0, marcado; const c = novoColetor({ agora: () => t, enviar: i => { if (!rede) throw new Error('sem rede'); return corpo('receber', { itens: i }); } });
  c.captar(BOMBEIROS); t += 1000; c.captar(NOTA.grupo(J, 'eles voltam amanhã')); await c.enviarAgora(); rede = true; await c.enviarAgora(); assert.equal(c.tamanho, 2, 'respeita a espera'); t = c.liberadoEm + 1; await c.enviarAgora(); assert.equal(c.tamanho, 0);
  assert.equal(await sql(`select string_agg(texto, ' > ' order by recebido_em, id) from public.muse_eventos`), 'os bombeiros marcaram a vistoria > eles voltam amanhã'); assert.equal((await analisar()).criados, 1);
  const x = coleta.criarConexao({ recarregar: () => cargas++, agendar: f => { marcado = f; return () => {}; } }); x.ler({ online: true, painel: true, qr: false }); x.queda(); marcado(); assert.equal(cargas, 1); x.ler({ online: true, painel: true, qr: false }); assert.equal(x.estado, 'conectado');
  await corpo('sinal', { estado: 'conectado' }); assert.equal(await sql(`select coletor_estado from public.muse_config where org_id = '${ORG}'`), 'conectado');
});
await item(18, 'reinício do PC (fila em disco), do servidor no meio do lote e queda do banco: nada se perde nem duplica', async () => {
  let disco = ''; const d = { ler: () => disco, gravar: t => { disco = t; } }; novoColetor({ ...d, enviar: async () => { throw new Error('sem rede'); } }).captar(BOMBEIROS);
  const c = novoColetor(d); assert.equal(c.tamanho, 1); await c.enviarAgora(); assert.equal(await estados(), 'fila:1'); assert.equal(disco, '', 'enviado, sai do disco');
  await envelhecer(); const velho = (await corpo('lote_local')).lote; assert.equal(await estados(), 'processando:1');
  adm('pg_ctl', ['-D', dir + '/d', '-m', 'immediate', 'stop']); subir(); srv = novoServidor(); // queda seca do banco e função nova, sem memória
  assert.equal((await corpo('lote_local')).lote, null, 'reserva sobrevive e é respeitada'); await sql(`update public.muse_eventos set reservado_ate = now() - interval '1 second'`);
  assert.equal((await analisar()).criados, 1); assert.equal((await corpo('resultado_local', { reserva: velho.reserva, texto: ficha(ALVARA) })).codigo, 'reserva'); assert.equal((await alertas()).length, 1); assert.equal(await estados(), 'concluido:1');
});
const TELA = ['muse_estado', 'muse_pulso', 'muse_listar', 'muse_detalhe', 'muse_conversas_listar', 'muse_aviso_confirmar'];
const comoTela = (uid, q) => sql(`select set_config('request.jwt.claims', '{"sub":"${uid}"}', false), set_config('request.headers', '{"x-app":"gestor"}', false); set role authenticated; ${q}`).then(t => t.split('\n').slice(1).join('\n'));
const barrado = pr => pr.then(() => 'passou', e => /42501|permission denied|acesso|diretoria/i.test(e.stderr) ? 'barrado' : e.stderr);
await item(19, 'só a diretoria vê e age; gestor só quando liberado; colaborador, operacional, anônimo e outra organização não', async () => {
  await corpo('receber', { itens: [{ plataforma: 'whatsapp', externo_id: 'titulo:' + coleta.chaveNome(J), titulo: J, tipo: 'grupo', chave: 'wa:permissao1', autor: 'F', texto: 'os bombeiros', recebido_em: new Date().toISOString() }] }); await analisar();
  const conta = uid => comoTela(uid, 'select count(*) from public.muse_alertas'), listar = uid => comoTela(uid, `select jsonb_array_length(public.muse_listar('{}')->'itens')`); assert.deepEqual([await conta(DIR), await listar(DIR)], ['1', '1']);
  for (const u of [GES, COL, OPE]) { assert.equal(await conta(u), '0'); assert.equal(await barrado(listar(u)), 'barrado'); assert.equal((await pede('lote_local', {}, u)).status, 403); }
  assert.deepEqual([await conta(ALHEIO), await listar(ALHEIO)], ['0', '0']); assert.equal((await pede('estado', {}, null)).status, 401); const [a] = await alertas();
  assert.equal(await barrado(sql('set role anon; select * from public.muse_alertas')), 'barrado'); assert.notEqual(await barrado(comoTela(ALHEIO, `select public.muse_detalhe('${a.id}')`)), 'passou');
  for (const q of [`update public.muse_alertas set status = 'ignorado'`, 'delete from public.muse_eventos', `select public.muse_ingerir('${ORG}', '[]')`]) assert.equal(await barrado(comoTela(DIR, q)), 'barrado', q);
  await sql(`update public.muse_config set quem_ve = 'gestor'`); assert.equal(await conta(GES), '1'); assert.equal(await conta(COL), '0'); assert.equal(await barrado(comoTela(GES, `select public.muse_config_salvar('{"limite_dia":5}')`)), 'barrado'); await sql(`update public.muse_config set quem_ve = 'diretoria'`);
});
await item(19, 'alvará e honorário na mesma mensagem: os alertas ficam reservados; tarefa sem detalhe e histórico recusado', async () => {
  await novoColetorEnvia(); await analisar({ ...ALVARA, ...HONORARIO, j_resumo: 'Resumo com valor combinado.' }); const l = await alertas(); assert.ok(l.some(a => a.categoria === 'alvara')); assert.ok(l.every(a => a.sensivel), l.map(a => a.categoria + a.sensivel).join());
  const a = l.find(x => x.categoria === 'alvara'); await comoTela(DIR, `select public.muse_criar_tarefa('${a.id}')`); assert.ok(!(await sql(`select data->>'titulo' || (data->>'descricao') from public.docs where col = 'tarefas'`)).includes('combinado'));
  assert.equal(await comoTela(DIR, `select public.muse_registrar_historico('${a.id}')`).then(() => 'passou', e => /histórico/.test(e.stderr) ? 'recusado' : e.stderr), 'recusado');
});
if (quer(20)) {
  let pw; try { pw = createRequire(import.meta.url)(createRequire(import.meta.url).resolve('playwright', { paths: [RAIZ, spawnSync('npm', ['root', '-g'], { encoding: 'utf8' }).stdout.trim()] })); } catch { console.log('PULADO: 20, sem o Playwright'); }
  // Tela real + banco real. O Realtime do Supabase é imitado: um leitor da publicação supabase_realtime avisa a página a cada mudança.
  if (pw) for (const [nome, vivo, teto] of [['alerta gravado no banco aparece na tela sem recarregar', true, 4000], ['sem o canal ao vivo, a consulta de tempos em tempos ainda traz o alerta', false, 15000]]) await item(20, nome, async () => {
    const html = readFileSync(join(RAIZ, 'index.html'), 'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, s => /^<script[^>]*\ssrc=/.test(s) || /window\.claude\s*=\s*\{/.test(s) ? '' : s);
    const web = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(html); }); await new Promise(k => web.listen(0, '127.0.0.1', k)); const b = await pw.chromium.launch(); let relogio;
    try {
      const url = `http://127.0.0.1:${web.address().port}/`, ctx = await b.newContext(), pg = await ctx.newPage(); await ctx.route(u => !u.href.startsWith(url), r => r.abort());
      await pg.exposeFunction('__rpc', async (f, a) => { if (!TELA.includes(f)) return { data: null }; try { const t = await comoTela(DIR, chamada(f, a)); return { data: t ? JSON.parse(t) : null }; } catch (e) { return { error: { message: String(e.stderr), code: 'P0001' } }; } });
      await pg.addInitScript(() => {
        const vazio = { docs: [], size: 0, empty: true, forEach() {} }, doc = i => ({ id: i, get: async () => ({ id: i, exists: false, data: () => undefined }), set: async () => {}, update: async () => {}, delete: async () => {}, onSnapshot: f => { setTimeout(() => f({ id: i, exists: false, data: () => undefined }), 0); return () => {}; }, collection: () => col() });
        const col = () => ({ doc: i => doc(i || 'x'), onSnapshot: f => { setTimeout(() => f(vazio), 0); return () => {}; }, get: async () => vazio }), db = { collection: col, doc };
        window.claude = { use: async n => n === 'db' ? db : n === 'user' ? { name: async () => 'Diretora', id: async () => 'u1', isOwner: async () => true, can: async () => true, me: async () => ({}), profiles: async () => ({}) } : null };
        const q = new Proxy(function () {}, { get: (_, k) => k === 'then' ? f => f({ data: [], error: null }) : () => q, apply: () => q });
        window.GT = { gestor: () => true, membro: { org_id: 'o', user_id: 'u1', ativo: true, dono: true }, membros: [], org: {}, google: async () => ({}), status: () => ({}), sb: { from: () => q, rpc: (f, a) => window.__rpc(f, a || {}), functions: { invoke: async () => ({ data: { ok: true } }) }, removeChannel() {},
          channel: n => { const c = { on: (_a, _b, f) => { if (n === 'muse-alertas') window.__rt = f; return c; }, subscribe: () => c }; return c; } } };
        window.GT_SENHA = { OP: [], min: () => 480, ok: () => false, marcar() {}, limpar() {}, limparTudo() {}, set() {} };
      });
      await pg.goto(url, { waitUntil: 'domcontentloaded' }); await pg.waitForFunction(() => document.querySelector('#nav [data-go]')); await pg.evaluate(() => { window.__mesma = 1; const x = document.createElement('button'); x.dataset.go = 'muse'; document.body.append(x); x.click(); x.remove(); });
      await pg.getByText('Nada em aberto').first().waitFor(); assert.equal(await pg.locator('.mc-item').count(), 0); await pg.waitForFunction(() => !!window.__rt);
      if (vivo) { await sql(`select pg_create_logical_replication_slot('tela','pgoutput')`); let lendo = false; relogio = setInterval(async () => { if (lendo) return; lendo = true; try { if (+await sql(`select count(*) from pg_logical_slot_get_binary_changes('tela', null, null, 'proto_version','1','publication_names','supabase_realtime') where get_byte(data, 0) in (73, 85)`)) await pg.evaluate(() => window.__rt({})); } catch { /* página fechando */ } lendo = false; }, 200); }
      await novoColetorEnvia(); await analisar(); const t0 = Date.now(); await pg.locator('.mc-item').first().waitFor({ timeout: teto }); console.log(`       apareceu em ${Date.now() - t0} ms`);
      assert.equal(await pg.evaluate(() => window.__mesma), 1, 'não recarregou'); const [a] = await alertas(); assert.equal(await pg.locator('.mc-item').first().getAttribute('data-id'), a.id);
      const [x] = [await comoTela(DIR, `select public.muse_alerta_status('${a.id}', 'resolvido', null, ${a.versao})`)]; assert.ok(x); await pg.waitForFunction(() => !document.querySelector('.mc-item'), null, { timeout: teto });
    } finally { clearInterval(relogio); await b.close(); web.closeAllConnections(); web.close(); if (vivo) await sql(`select pg_drop_replication_slot('tela')`).catch(() => {}); }
  });
}
async function novoColetorEnvia() { const c = novoColetor(); c.captar(BOMBEIROS); await c.enviarAgora(); }

console.log('\n# placar'); for (let n = 1; n <= 20; n++) if (quer(n)) console.log(`${String(n).padStart(2)} ${!placar[n] ? 'NÃO TESTADO' : placar[n].every(Boolean) ? 'PASSOU' : `FALHOU (${placar[n].filter(x => !x).length} de ${placar[n].length})`}`);
process.exit(!Object.values(placar).flat().every(Boolean) ? 1 : casos.length && !temIA ? 3 : 0);
