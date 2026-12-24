// Tudo aqui é simulado: banco, MUSE e Meta. O teste contra um Postgres de verdade está em supabase/testes/integracao.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { criarServico, lerCorpo, modeloValido } from '../servico.js';
import { ALVARA, HONORARIO, ficha } from './ficha.js';

const ORG = '00000000-0000-4000-8000-000000000001', UID = 'u1';
const alerta = (x = {}) => ({ categoria: 'alvara', assunto: 'alvara_vencido', natureza_pagamento: 'nao_se_aplica', possivel: null, prioridade: 'alta', confianca: 0.9, resumo: 'Alvará vencido', providencia: 'Renovar', prazo: null, mensagens: [1], continua: null, motivo: 'x', ...x });
const lote = (n = 1, x = {}) => ({ reserva: 'r' + n, conversa: { id: 'c' + n, plataforma: 'whatsapp', titulo: 'Padaria', tipo: 'grupo', tipo_contato: 'cliente', vinculo: null, empresa_id: null, candidatas: [] }, config: { motor: 'api', nomes_mencao: ['Lucas'], escritorio: 'Teste', confianca_min: 0.7 },
  eventos: [{ id: 1, autor: 'Ana', texto: 'segredo-da-conversa', recebido_em: '2026-12-23T12:00:00Z', extra: {} }], anteriores: [], abertos: [], ...x });
const resposta = (alertas = [alerta()]) => new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ alertas }) }], stop_reason: 'end_turn', usage: { input_tokens: 9, output_tokens: 3 } }));
const item = (x = {}) => ({ plataforma: 'whatsapp', externo_id: 'titulo:padaria', titulo: 'Padaria', tipo: 'grupo', chave: 'wa:12345678', autor: 'Ana', texto: 'oi', recebido_em: '2026-12-23T12:00:00Z', extra: {}, ...x });

function cena(op = {}) {
  const s = { ag: 1e12, chamadas: [], logs: [], esperas: [], fundo: [], musa: [], lotes: op.lotes || [], leituras: 0 };
  const rpcs = {
    muse_acesso: ({ p_app }) => ({ org_id: ORG, pode: true, pode_configurar: p_app === 'gestor', motor: op.motor || 'api', modelo_local: 'qwen3.5:4b' }),
    muse_ingerir: ({ p_itens }) => ({ aceitas: p_itens.length, repetidas: 0, recusadas: 0, excesso: [] }),
    muse_lote_pegar: () => s.lotes.shift() || null, muse_lote_concluir: () => ({ ok: true, criados: 1, atualizados: 0 }), muse_lote_falhar: () => ({ ok: true }),
    muse_uso_contar: () => true, muse_conversa_identificar: () => true, muse_coletor_sinal: () => null, muse_conta_org: ({ p_externo }) => p_externo === '999' ? null : ORG, ...op.rpcs,
  };
  s.de = n => s.chamadas.filter(c => c[0] === n).map(c => c[1]);
  s.srv = criarServico({
    rpc: async (n, a) => { s.chamadas.push([n, a]); if (!rpcs[n]) throw Object.assign(new Error('x'), { code: 'PGRST202' }); return rpcs[n](a); },
    lerEmpresas: async () => { s.leituras++; if (op.semCadastro) throw new Error('fora'); return op.empresas || []; }, lerEquipe: async () => op.equipe || [],
    fetch: async (u, i) => { s.musa.push([String(u), i]); return op.muse ? op.muse(String(u), i) : resposta(); },
    agora: () => s.ag, esperar: async ms => { s.esperas.push(ms); s.ag += ms; }, obterChave: async () => op.chave ?? 'chave-teste', obterModelo: async () => op.modelo ?? 'muse-spark-1.3',
    obterSegredo: n => (op.segredos || { IG_APP_SECRET: 'sig', IG_VERIFY_TOKEN: 'ver', WA_APP_SECRET: 'swa', WA_VERIFY_TOKEN: 'vwa', MUSE_CONTAS_OFICIAIS: JSON.stringify({ 'instagram:100': ORG, 'instagram:999': ORG, 'whatsapp:77': ORG }) })[n] || '', log: x => s.logs.push(x), segundoPlano: p => { s.fundo.push(p); p.catch(() => {}); },
  });
  s.pedir = (acao, x = {}) => s.srv.atender(UID, { acao, app: 'gestor', ...x });
  s.fim = () => Promise.all(s.fundo);
  return s;
}
const assinar = (corpo, seg) => 'sha256=' + createHmac('sha256', seg).update(corpo).digest('hex');
const gancho = (s, canal, json, seg = canal === 'instagram' ? 'sig' : 'swa') => { const b = new TextEncoder().encode(JSON.stringify(json)); return s.srv.receberWebhook(canal, b, assinar(b, seg)); };
const dmIG = (conta, mid = 'm1') => ({ object: 'instagram', entry: [{ id: conta, time: 1766491200, messaging: [{ sender: { id: '55' }, recipient: { id: conta }, timestamp: 1766491200000, message: { mid, text: 'oi' } }] }] });

test('acesso: sem sessão, app inválido, sem permissão e a organização nunca vem do corpo', async () => {
  const s = cena();
  assert.equal((await s.srv.atender(null, { acao: 'estado', app: 'gestor' })).status, 401);
  for (const app of [undefined, 'outro', 'Gestor']) assert.equal((await s.pedir('estado', { app })).status, 400);
  for (const c of [null, [], 'x', {}, { acao: 'toString', app: 'gestor' }, { acao: '__proto__', app: 'gestor' }]) assert.equal((await s.srv.atender(UID, c)).status, 400);
  assert.equal(s.chamadas.length, 0);
  await s.pedir('receber', { org: 'outra', org_id: 'outra', p_org: 'outra', itens: [item({ org_id: 'outra' })] });
  assert.equal(s.de('muse_ingerir')[0].p_org, ORG); assert.ok(!JSON.stringify(s.de('muse_ingerir')).includes('outra'));
  assert.deepEqual(s.de('muse_acesso')[0], { p_uid: UID, p_app: 'gestor' });
  for (const a of [{ org_id: ORG, pode: false }, { org_id: null, pode: true }, null]) {
    const n = cena({ rpcs: { muse_acesso: () => a } });
    for (const acao of ['estado', 'receber', 'processar', 'sinal', 'testar', 'lote_local', 'resultado_local', 'falha_local']) assert.equal((await n.pedir(acao, { itens: [item()], estado: 'conectado' })).status, 403);
    assert.equal(n.chamadas.filter(c => c[0] !== 'muse_acesso').length, 0); assert.equal(n.musa.length, 0);
  }
  assert.equal((await s.pedir('testar', { app: 'controle' })).status, 403);
});
test('estado não gasta e não mostra a chave', async () => {
  const s = cena(), r = await s.pedir('estado'); assert.equal(r.corpo.ligada, true); assert.deepEqual(r.corpo.canais, { instagram: true, whatsapp: true }); assert.ok(!JSON.stringify(r).includes('chave-teste')); assert.equal(s.musa.length, 0);
  assert.equal((await cena({ chave: '' }).pedir('estado')).corpo.ligada, false);
});
test('só modelo da MUSE é aceito', async () => {
  for (const m of ['muse-spark-1.3']) assert.ok(modeloValido(m));
  for (const m of ['', null, 'gpt-5', 'claude', 'x-muse-1', 'muse-contributor-1', 'muse-a b']) assert.ok(!modeloValido(m));
  const s = cena({ modelo: 'gpt-5', lotes: [lote()] }); await s.pedir('processar');
  assert.equal(s.musa.length, 0); assert.deepEqual(s.de('muse_lote_falhar')[0], { p_reserva: 'r1', p_codigo: 'modelo', p_definitivo: true, p_espera: 0 });
});
test('receber: limites, itens ruins e excesso repassado', async () => {
  const s = cena({ rpcs: { muse_ingerir: ({ p_itens }) => ({ aceitas: 1, repetidas: 0, recusadas: p_itens.length - 1, excesso: ['wa:22222222'] }) } });
  for (const itens of [undefined, [], 'x', Array(51).fill(item())]) assert.equal((await s.pedir('receber', { itens })).status, 400);
  const r = await s.pedir('receber', { itens: [item({ texto: 'a\u0000b\ud83d' }), item({ chave: 'wa:22222222' }), null, item({ plataforma: 'instagram' }), item({ chave: 'wam:1' }), item({ externo_id: 'tel:55' }), item({ texto: 5 })] });
  assert.deepEqual(r.corpo, { ok: true, aceitas: 1, repetidas: 0, recusadas: 6, excesso: ['wa:22222222'] });
  const g = s.de('muse_ingerir')[0].p_itens; assert.equal(g.length, 2); assert.equal(g[0].texto, 'ab\ufffd');
  await s.fim(); assert.deepEqual(s.esperas, [50e3, 31e3]); assert.equal(s.de('muse_lote_pegar').length >= 2, true);
});
test('várias entregas seguidas dividem a mesma espera', async () => {
  const s = cena(); let solta; const trava = new Promise(r => { solta = r; }); s.srv = null;
  let n = 0; const srv = criarServico({ rpc: async (f) => f === 'muse_acesso' ? { org_id: ORG, pode: true, motor: 'api' } : f === 'muse_ingerir' ? { aceitas: 1 } : null, lerEmpresas: async () => [], lerEquipe: async () => [], fetch: null, agora: () => 5, esperar: () => { n++; return trava; } });
  for (let i = 0; i < 10; i++) await srv.atender(UID, { acao: 'receber', app: 'gestor', itens: [item()] });
  assert.equal(n, 1); solta();
});
test('lote vira alerta e a empresa é identificada antes de concluir', async () => {
  const empresas = [{ id: 'e1', data: { fantasia: 'Outra', grupoWa: 'Padaria' } }], s = cena({ lotes: [lote(1), lote(2)], empresas });
  const r = await s.pedir('processar'); assert.equal(r.corpo.lotes, 2); assert.equal(r.corpo.alertas, 2); assert.equal(s.leituras, 1);
  const ordem = s.chamadas.map(c => [c[0], c[1].p_conversa || c[1].p_reserva]), pos = (f, k) => ordem.findIndex(o => o[0] === f && o[1] === k);
  for (const n of [1, 2]) assert.ok(pos('muse_conversa_identificar', 'c' + n) >= 0 && pos('muse_conversa_identificar', 'c' + n) < pos('muse_lote_concluir', 'r' + n));
  const i = s.de('muse_conversa_identificar')[0]; assert.equal(i.p_empresa, 'e1'); assert.equal(i.p_vinculo, 'grupo');
  assert.deepEqual(s.de('muse_lote_concluir')[0].p_uso, { tokens_entrada: 9, tokens_saida: 3, ms: s.de('muse_lote_concluir')[0].p_uso.ms, modelo: 'muse-spark-1.3' });
  assert.ok(s.musa.every(m => m[0] === 'https://api.meta.ai/v1/messages'));
  s.lotes.push(lote(3)); s.ag += 61e3; await s.pedir('processar'); assert.equal(s.leituras, 2);
});
test('sem certeza a empresa vai marcada como não confirmada; vínculo manual e contato da equipe ficam como estão', async () => {
  const empresas = [{ id: 'e1', data: { grupoWa: 'Padaria' } }], base = lote().conversa;
  const com = async x => { const s = cena({ lotes: [lote(1, { conversa: { ...base, ...x } })], empresas, equipe: [{ id: 'p', data: { nome: 'Bia' } }] }); await s.pedir('processar'); return s; };
  const i = (await com({ tipo: 'desconhecido' })).de('muse_conversa_identificar')[0]; assert.equal(i.p_empresa, 'e1'); assert.equal(i.p_confirmada, false);
  for (const x of [{ vinculo: 'manual' }, { tipo_contato: 'equipe' }, { empresa_id: 'e1', vinculo: 'grupo', empresa_confirmada: true }]) assert.equal((await com(x)).de('muse_conversa_identificar').length, 0);
  assert.match((await com({ tipo: 'individual', titulo: 'Bia' })).musa[0][1].body, /contato\\":\\"equipe/);
});
test('cadastro fora do ar não impede o alerta', async () => {
  const s = cena({ lotes: [lote()], semCadastro: true }); assert.equal((await s.pedir('processar')).corpo.lotes, 1); assert.equal(s.logs[0].etapa, 'identificar');
});
test('no máximo 3 lotes por chamada e 2 ao mesmo tempo, mesmo com chamadas juntas', async () => {
  let junto = 0, maior = 0;
  const s = cena({ lotes: Array.from({ length: 9 }, (_, i) => lote(i)), muse: async () => { maior = Math.max(maior, ++junto); await new Promise(r => setTimeout(r, 5)); junto--; return resposta(); } });
  assert.equal((await s.pedir('processar')).corpo.lotes, 3); assert.equal(maior, 2);
  await Promise.all([s.pedir('processar'), s.pedir('processar')]); assert.equal(maior, 2);
});
test('não começa lote que não cabe no tempo da função', async () => {
  const s = cena({ lotes: [lote()] }); const r = await s.srv.processar(ORG, s.ag - 90e3); assert.equal(r.lotes, 0); assert.equal(s.de('muse_lote_pegar').length, 0);
});
test('falhas da MUSE: código certo, sem insistir e sem outra IA', async () => {
  for (const [op, cod, def] of [[{ chave: '' }, 'chave', true], [{ muse: () => new Response('{}', { status: 401 }) }, 'chave', true], [{ muse: () => new Response('{}', { status: 402 }) }, 'credito', true], [{ muse: () => new Response('{}', { status: 503 }) }, 'fora', false], [{ muse: () => new Response('{}', { status: 429, headers: { 'retry-after': '90' } }) }, 'ocupado', false], [{ muse: () => { throw new Error('rede'); } }, 'fora', false]]) {
    const s = cena({ ...op, lotes: [lote(1), lote(2), lote(3)] }); await s.pedir('processar');
    const f = s.de('muse_lote_falhar'); assert.ok(f.length >= 1 && f.length <= 2); assert.equal(f[0].p_codigo, cod); assert.equal(f[0].p_definitivo, def); if (cod === 'ocupado') assert.equal(f[0].p_espera, 90);
    assert.equal(s.lotes.length >= 1, true); assert.equal(s.de('muse_lote_concluir').length, 0); assert.ok(s.musa.every(m => m[0].startsWith('https://api.meta.ai/')));
  }
});
test('resposta inválida: uma correção, depois falha, e segue para o próximo lote', async () => {
  let n = 0; const s = cena({ lotes: [lote(1), lote(2)], muse: () => ++n <= 4 ? new Response(JSON.stringify({ content: [{ type: 'text', text: 'não sei' }] })) : resposta() }); await s.pedir('processar');
  assert.deepEqual(s.de('muse_lote_falhar').map(f => f.p_codigo), ['resposta_invalida', 'resposta_invalida']); assert.equal(n, 4);
});
test('gravação: repete uma vez, aceita reserva vencida e devolve à fila se o banco cair', async () => {
  let n = 0; const s = cena({ lotes: [lote()], rpcs: { muse_lote_concluir: () => { if (!n++) throw new Error('caiu'); return { ok: true, criados: 1 }; } } }); assert.equal((await s.pedir('processar')).corpo.lotes, 1); assert.equal(s.musa.length, 1);
  const v = cena({ lotes: [lote()], rpcs: { muse_lote_concluir: () => ({ ok: false, motivo: 'reserva_vencida' }) } }), r = await v.pedir('processar'); assert.deepEqual([r.corpo.lotes, r.corpo.vencidos], [0, 1]); assert.equal(v.de('muse_lote_falhar').length, 0);
  const c = cena({ lotes: [lote()], rpcs: { muse_lote_concluir: () => { throw new Error('caiu'); } } }); await c.pedir('processar'); assert.equal(c.de('muse_lote_falhar')[0].p_codigo, 'erro');
});
test('mensagem do próprio escritório entra só como contexto', async () => {
  const eco = { id: 2, autor: 'Escritório', texto: 'resposta nossa', recebido_em: '2026-12-23T12:01:00Z', extra: { eco: true } };
  const s = cena({ lotes: [lote(1, { eventos: [...lote().eventos, eco] }), lote(2, { eventos: [eco] })] }); await s.pedir('processar');
  assert.equal(s.musa.length, 1); const d = JSON.parse(/<dados>\n(.*)\n<\/dados>/s.exec(JSON.parse(s.musa[0][1].body).messages[0].content)[1]);
  assert.deepEqual(d.novas.map(x => x.id), [1]); assert.equal(d.anteriores[0].texto, 'resposta nossa');
  assert.deepEqual(s.de('muse_lote_concluir').find(c => c.p_reserva === 'r2').p_alertas, []);
});
test('registro técnico sem texto, telefone nem mensagem do banco', async () => {
  const s = cena({ lotes: [lote()], rpcs: { muse_lote_concluir: () => { throw Object.assign(new Error('Key (chave)=(segredo-da-conversa) 5531988887777'), { code: '23505' }); } } }); await s.pedir('processar');
  assert.ok(s.logs.length); assert.ok(!/segredo-da-conversa|55319/.test(JSON.stringify(s.logs))); assert.equal(s.logs[0].codigo, '23505');
});
test('sinal grava e processa a fila; testar gasta uma chamada curta', async () => {
  const s = cena({ lotes: [lote()] }); assert.equal((await s.pedir('sinal', { estado: 'x' })).status, 400); assert.equal((await s.pedir('sinal', { estado: 'conectado' })).status, 200); await s.fim(); assert.equal(s.de('muse_lote_concluir').length, 1);
  assert.equal((await s.pedir('testar')).corpo.ok, true); assert.deepEqual((await cena({ muse: () => new Response('{}', { status: 402 }) }).pedir('testar')).corpo, { ok: false, codigo: 'credito' });
});
test('sinal: QR Code, desde quando e data ruim', async () => {
  const s = cena({ motor: 'local' }); await s.pedir('sinal', { estado: 'qr', desde: '2026-12-23T12:00:00-03:00' }); for (const desde of [undefined, 'ontem', 5, 'x'.repeat(50)]) assert.equal((await s.pedir('sinal', { estado: 'desconectado', desde })).status, 200);
  assert.deepEqual(s.de('muse_coletor_sinal')[0], { p_org: ORG, p_estado: 'qr', p_desde: '2026-12-23T15:00:00.000Z' }); await s.pedir('sinal', { estado: 'desconectado', motivo: 'qr' }); assert.equal(s.de('muse_coletor_sinal').at(-1).p_estado, 'qr'); assert.ok(s.de('muse_coletor_sinal').slice(1).every(x => x.p_desde === null)); assert.equal(s.musa.length, 0);
});
test('banco fora: mensagem clara e sem detalhe', async () => {
  const r = await cena({ rpcs: { muse_acesso: () => { throw new Error('senha do banco'); } } }).pedir('estado'); assert.equal(r.status, 503); assert.ok(!JSON.stringify(r).includes('senha'));
});
test('webhook: assinatura antes de tudo, canal e verificação inicial', async () => {
  const s = cena(), b = new TextEncoder().encode(JSON.stringify(dmIG('100')));
  for (const [c, a, st] of [['instagram', null, 401], ['instagram', assinar(b, 'errado'), 401], ['whatsapp', assinar(b, 'sig'), 401], ['outro', assinar(b, 'sig'), 404], ['__proto__', assinar(b, 'sig'), 404]]) assert.equal((await s.srv.receberWebhook(c, b, a)).status, st);
  assert.equal((await cena({ segredos: {} }).srv.receberWebhook('instagram', b, assinar(b, ''))).status, 401);
  const ruim = new TextEncoder().encode('{x'); assert.equal((await s.srv.receberWebhook('instagram', ruim, assinar(ruim, 'sig'))).status, 400); assert.equal(s.chamadas.length, 0);
  const p = t => new URLSearchParams({ 'hub.mode': 'subscribe', 'hub.verify_token': t, 'hub.challenge': '42' });
  assert.deepEqual(s.srv.verificarWebhook('instagram', p('ver')), { status: 200, texto: '42' }); assert.equal(s.srv.verificarWebhook('whatsapp', p('ver')).status, 403); assert.equal(s.srv.verificarWebhook('x', p('ver')).status, 403); assert.equal(cena({ segredos: {} }).srv.verificarWebhook('instagram', p('')).status, 403);
});
test('webhook: grava na organização da conta, ignora conta desconhecida e responde antes de processar', async () => {
  const s = cena(); assert.equal((await gancho(s, 'instagram', dmIG('100'))).status, 200); assert.equal(s.de('muse_ingerir')[0].p_itens[0].chave, 'ig:mensagem:m1'); await s.fim(); assert.ok(s.de('muse_lote_pegar').length);
  const d = cena(); assert.equal((await gancho(d, 'instagram', dmIG('999'))).status, 200); assert.equal(d.de('muse_ingerir').length, 0);
  const w = cena(); assert.equal((await gancho(w, 'whatsapp', { object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: '77' }, contacts: [{ wa_id: '5500900000000', profile: { name: 'Ana' } }], messages: [{ id: 'A1', from: '5500900000000', timestamp: '1766491200', type: 'text', text: { body: 'oi' } }] } }] }] })).status, 200);
  assert.equal(w.de('muse_conta_org')[0].p_plataforma, 'whatsapp'); assert.equal(w.de('muse_ingerir')[0].p_itens[0].externo_id, 'tel:5500900000000');
});
test('webhook: só entra se o servidor confirmar que a conta é daquela organização', async () => {
  const seg = x => ({ segredos: { IG_APP_SECRET: 'sig', ...x } });
  for (const x of [{}, { MUSE_CONTAS_OFICIAIS: '{x' }, { MUSE_CONTAS_OFICIAIS: 'null' }, { MUSE_CONTAS_OFICIAIS: '{"instagram:100":"outra-org"}' }, { MUSE_CONTAS_OFICIAIS: `{"whatsapp:100":"${ORG}"}` }]) {
    const s = cena(seg(x)); assert.equal((await gancho(s, 'instagram', dmIG('100'))).status, 200); assert.equal(s.de('muse_ingerir').length, 0, JSON.stringify(x));
  }
  assert.deepEqual((await cena().pedir('estado')).corpo.contas_oficiais, ['instagram:100', 'instagram:999', 'whatsapp:77']);
});
test('limite do dia: o teste e a correção também contam', async () => {
  const cheio = { rpcs: { muse_uso_contar: () => false } }, s = cena(cheio);
  assert.deepEqual((await s.pedir('testar')).corpo, { ok: false, codigo: 'limite' }); assert.equal(s.musa.length, 0);
  const ruim = () => new Response(JSON.stringify({ content: [{ type: 'text', text: 'não sei' }] })), c = cena({ ...cheio, lotes: [lote()], muse: ruim }); await c.pedir('processar');
  assert.equal(c.musa.length, 1); assert.equal(c.de('muse_lote_falhar')[0].p_codigo, 'resposta_invalida');
  const n = cena({ lotes: [lote()], muse: ruim }); await n.pedir('processar'); assert.equal(n.musa.length, 2); assert.equal(n.de('muse_uso_contar').length, 1); await n.pedir('testar'); assert.equal(n.de('muse_uso_contar').length, 2);
});
test('senha some antes de gravar; o resto da mensagem fica como veio', async () => {
  const s = cena(); await s.pedir('receber', { itens: [item({ texto: 'a senha do portal é gato azul' }), item({ texto: 'cpf 529.982.247-25, ligue (31) 98888-7777' })] });
  assert.deepEqual(s.de('muse_ingerir')[0].p_itens.map(i => i.texto), ['a senha do portal é [senha]', 'cpf 529.982.247-25, ligue (31) 98888-7777']);
});
test('webhook: banco fora ou excesso pede nova entrega à Meta', async () => {
  assert.equal((await gancho(cena({ rpcs: { muse_ingerir: () => { throw new Error('x'); } } }), 'instagram', dmIG('100'))).status, 503);
  assert.equal((await gancho(cena({ rpcs: { muse_ingerir: () => ({ aceitas: 0, excesso: ['x'] }) } }), 'instagram', dmIG('100'))).status, 503);
});
test('menção do Instagram busca o texto só com IG_TOKEN; sem ele fica o descritivo', async () => {
  const m = { object: 'instagram', entry: [{ id: '100', time: 1766491200, changes: [{ field: 'mentions', value: { comment_id: '7', media_id: '8' } }] }] };
  const muse = () => new Response(JSON.stringify({ mentioned_comment: { id: '7', text: 'olha isso @perfil' } })), seg = { IG_APP_SECRET: 'sig', MUSE_CONTAS_OFICIAIS: `{"instagram:100":"${ORG}"}` };
  const s = cena({ muse, segredos: { ...seg, IG_TOKEN: 't' } }); await gancho(s, 'instagram', m); assert.equal(s.de('muse_ingerir')[0].p_itens[0].texto, 'olha isso @perfil');
  const n = cena({ muse, segredos: seg }); await gancho(n, 'instagram', m); assert.equal(n.musa.length, 0); assert.match(n.de('muse_ingerir')[0].p_itens[0].texto, /Marcou o perfil/);
});
test('corpo grande é cortado mesmo sem Content-Length', async () => {
  const r = n => new Request('http://x', { method: 'POST', duplex: 'half', body: new ReadableStream({ pull(c) { if (n-- > 0) c.enqueue(new Uint8Array(100)); else c.close(); } }) });
  assert.equal((await lerCorpo(r(3), 300)).length, 300); assert.equal(await lerCorpo(r(1000), 300), null); assert.equal((await lerCorpo(new Request('http://x'), 10)).length, 0);
});
const RES = '00000000-0000-4000-8000-00000000000a';
const loteLocal = (x = {}) => { const l = lote(1, x); return { ...l, reserva: RES, corrigido: false, config: { ...l.config, motor: 'local', modelo_local: 'granite4.2:3b' } }; };
const local = (op = {}) => cena({ motor: 'local', lotes: [loteLocal()], ...op, rpcs: { muse_lote_reler: ({ p_org, p_reserva }) => p_org === ORG && p_reserva === RES ? loteLocal() : null, muse_lote_corrigir: () => true, ...op.rpcs } });
const certo = ficha(ALVARA);
test('motor local: nenhuma ação, nem o webhook, fala com a internet ou lê a chave, mesmo com chave no ambiente', async () => {
  const s = local({ lotes: [loteLocal(), loteLocal(), loteLocal()] }), r = await s.pedir('estado');
  assert.deepEqual([r.corpo.motor, r.corpo.ligada, r.corpo.modelo], ['local', true, 'qwen3.5:4b']);
  assert.equal((await s.pedir('testar')).status, 409); assert.equal((await s.pedir('processar')).corpo.lotes, 0);
  await s.pedir('receber', { itens: [item()] }); await s.pedir('sinal', { estado: 'conectado' }); await s.pedir('lote_local');
  await s.pedir('resultado_local', { reserva: RES, texto: certo, tentativa: 1 }); await s.pedir('resultado_local', { reserva: RES, texto: 'x', tentativa: 1 }); await s.pedir('falha_local', { reserva: RES, codigo: 'fora' });
  await gancho(s, 'instagram', dmIG('100')); await s.fim();
  assert.equal(s.musa.length, 0);
  // Mesmo que o banco entregasse um lote local ao caminho pago, ele para antes da chamada
  s.lotes.push(loteLocal()); await s.srv.processar(ORG); assert.equal(s.musa.length, 0);
  assert.ok(s.de('muse_lote_pegar').some(p => p.p_motor === 'api') && s.de('muse_lote_pegar').some(p => p.p_motor === 'local'));
});
test('motor da Meta: as ações do computador respondem 409', async () => {
  const s = cena({ lotes: [lote()] }); for (const acao of ['lote_local', 'resultado_local', 'falha_local']) { const r = await s.pedir(acao, { reserva: RES, texto: certo, codigo: 'fora' }); assert.equal(r.status, 409); assert.equal(r.corpo.codigo, 'motor'); }
  assert.equal(s.chamadas.filter(c => c[0] !== 'muse_acesso').length, 0);
});
test('lote_local: pedido mascarado e identificado; lote só com ecos é concluído e passa ao próximo', async () => {
  const eco = { id: 2, autor: 'Escritório', texto: 'nossa', recebido_em: '2026-12-23T12:01:00Z', extra: { eco: true } };
  const s = local({ lotes: [loteLocal({ eventos: [eco] }), loteLocal({ eventos: [{ ...lote().eventos[0], texto: 'CPF 529.982.247-25' }] })], empresas: [{ id: 'e1', data: { razao: 'Empresa Sigilosa', grupoWa: 'Padaria' } }] });
  const { lote: l } = (await s.pedir('lote_local')).corpo; assert.equal(l.reserva, RES); assert.deepEqual(Object.keys(l).sort(), ['pedido', 'reserva']);
  assert.deepEqual(l.pedido.messages.map(m => m.role), ['system', 'user']); assert.equal(l.pedido.modelo, 'granite4.2:3b', 'o modelo do lote, não o da configuração de agora'); assert.equal(l.pedido.esquema.type, 'object');
  const t = JSON.stringify(l); assert.ok(t.includes('[CPF]') && !/529\.982|Sigilosa|Padaria/.test(t));
  assert.deepEqual(s.de('muse_lote_concluir')[0].p_alertas, []); assert.equal(s.de('muse_conversa_identificar').at(-1).p_empresa, 'e1');
  assert.deepEqual((await s.pedir('lote_local')).corpo, { ok: true, lote: null });
});
test('resultado_local: conferido no servidor; modelo do lote, não o que o PC disser, e números limitados', async () => {
  const s = local(), r = await s.pedir('resultado_local', { reserva: RES, texto: certo, tin: 1e99, tout: -5, ms: 'x', modelo: 'gpt', org: 'outra', tentativa: 1 }); assert.deepEqual(r.corpo, { ok: true, criados: 1, atualizados: 0 });
  assert.deepEqual(s.de('muse_lote_concluir')[0].p_uso, { tokens_entrada: 1e7, tokens_saida: 0, ms: 0, modelo: 'granite4.2:3b' }); assert.deepEqual(s.de('muse_lote_reler')[0], { p_org: ORG, p_reserva: RES });
  const e = local(); await e.pedir('resultado_local', { reserva: RES, texto: ficha({ ...HONORARIO, b_quem_recebe: 'agua_luz_internet_aluguel' }) }); assert.deepEqual(e.de('muse_lote_concluir')[0].p_alertas, []);
});
test('resultado_local: reserva de outra organização, inventada ou vencida é recusada', async () => {
  const s = local({ rpcs: { muse_lote_reler: () => null } });
  for (const reserva of [RES, 'x', undefined, { a: 1 }, "' or 1=1"]) { assert.deepEqual((await s.pedir('resultado_local', { reserva, texto: certo })).corpo, { ok: false, codigo: 'reserva' }); assert.equal((await s.pedir('falha_local', { reserva, codigo: 'fora' })).corpo.codigo, 'reserva'); }
  assert.equal(s.de('muse_lote_reler').length, 2); assert.equal(s.de('muse_lote_concluir').length + s.de('muse_lote_falhar').length, 0);
  assert.equal((await local({ rpcs: { muse_lote_concluir: () => ({ ok: false }) } }).pedir('resultado_local', { reserva: RES, texto: certo })).corpo.codigo, 'reserva');
});
test('desligado no meio: o computador recebe "desligada" e nada é gravado', async () => {
  const s = local({ rpcs: { muse_lote_reler: () => ({ ok: false, motivo: 'desligada' }) } });
  assert.deepEqual((await s.pedir('resultado_local', { reserva: RES, texto: certo })).corpo, { ok: false, codigo: 'desligada' }); assert.equal((await s.pedir('falha_local', { reserva: RES, codigo: 'fora' })).corpo.codigo, 'desligada');
  assert.equal(s.de('muse_lote_concluir').length + s.de('muse_lote_falhar').length, 0);
});
test('resultado_local: uma correção só, mesmo que o computador minta a tentativa; texto gigante nem isso', async () => {
  let n = 0; const s = local({ rpcs: { muse_lote_corrigir: () => !n++ } }), r = await s.pedir('resultado_local', { reserva: RES, texto: 'não sei', tentativa: 1 });
  assert.deepEqual(r.corpo.corrigir.messages.map(m => m.role), ['system', 'user', 'assistant', 'user']); assert.equal(r.corpo.corrigir.modelo, 'granite4.2:3b'); assert.equal(s.de('muse_lote_falhar').length, 0);
  assert.equal((await s.pedir('resultado_local', { reserva: RES, texto: 'não sei', tentativa: 1 })).corpo.codigo, 'resposta_invalida'); assert.equal(s.de('muse_lote_falhar')[0].p_definitivo, false);
  for (const texto of ['x'.repeat(100001), 5, null]) { const g = local(); assert.equal((await g.pedir('resultado_local', { reserva: RES, texto })).corpo.codigo, 'resposta_invalida'); assert.equal(g.de('muse_lote_corrigir').length, 0); }
});
test('falha_local: só códigos conhecidos; falta do modelo não gasta tentativa', async () => {
  const s = local(); for (const codigo of ['x', undefined, 'chave']) assert.equal((await s.pedir('falha_local', { reserva: RES, codigo })).status, 400);
  for (const codigo of ['fora', 'modelo', 'memoria', 'tempo', 'erro']) assert.equal((await s.pedir('falha_local', { reserva: RES, codigo })).corpo.ok, true);
  assert.deepEqual(s.de('muse_lote_falhar').filter(f => f.p_definitivo).map(f => f.p_codigo), ['modelo']);
});
