import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { validarAssinatura, responderVerificacao, lerWebhook, buscarMencao } from '../instagram.js';

// Formato da documentação da Meta; todos os ids e nomes são inventados.
const CONTA = '17840000000000001', PESSOA = '9000000000000123';
const aviso = (...entry) => ({ object: 'instagram', entry });
const dm = (message, mais = {}) => aviso({ id: CONTA, time: 1766480000000, messaging: [{ sender: { id: PESSOA }, recipient: { id: CONTA }, timestamp: 1766480000123, message: { mid: 'mid.A', ...message }, ...mais }] });
const mudanca = (field, value) => aviso({ id: CONTA, time: 1766480000, changes: [{ field, value }] });
const um = j => { const r = lerWebhook(j); assert.equal(r.length, 1); return r[0]; };

test('assinatura: aceita a certa, em texto ou bytes', async () => {
  const corpo = '{"texto":"\\u00e4 olá"}', a = 'sha256=' + createHmac('sha256', 'segredo-teste').update(corpo).digest('hex');
  assert.equal(await validarAssinatura(corpo, a, 'segredo-teste'), true);
  assert.equal(await validarAssinatura(new TextEncoder().encode(corpo), a, 'segredo-teste'), true);
  assert.equal(await validarAssinatura(corpo + ' ', a, 'segredo-teste'), false);
  assert.equal(await validarAssinatura(corpo, a, 'outro'), false);
});

test('assinatura: ausente ou malformada é falsa, sem lançar', async () => {
  const sha1 = 'sha1=' + createHmac('sha1', 's').update('x').digest('hex');
  for (const c of [null, undefined, '', 'sha256=', 'sha256=zz', 'sha256=' + 'a'.repeat(63), 'sha256=' + 'a'.repeat(64), sha1])
    assert.equal(await validarAssinatura('x', c, 's'), false);
  const semSegredo = 'sha256=' + createHmac('sha256', '').update('x').digest('hex');
  for (const s of ['', null, undefined]) assert.equal(await validarAssinatura('x', semSegredo, s), false);
  assert.equal(await validarAssinatura(null, semSegredo, 's'), false);
});

test('verificação GET devolve o desafio só com o token certo', () => {
  const p = (t, modo = 'subscribe') => new URLSearchParams({ 'hub.mode': modo, 'hub.challenge': '1158201444', 'hub.verify_token': t });
  assert.equal(responderVerificacao(p('abc'), 'abc'), '1158201444');
  assert.equal(responderVerificacao(p('abd'), 'abc'), null);
  assert.equal(responderVerificacao(p('ab'), 'abc'), null);
  assert.equal(responderVerificacao(p('abc', 'outro'), 'abc'), null);
  assert.equal(responderVerificacao(p(''), ''), null);
  assert.equal(responderVerificacao(new URLSearchParams(), undefined), null);
});

test('mensagem de texto', () => {
  assert.deepEqual(um(dm({ text: 'Bom dia, chegou o alvará?' })), { conta_externa: CONTA, item: {
    plataforma: 'instagram', externo_id: 'dm:' + PESSOA, titulo: 'Instagram: conversa 000123', tipo: 'individual', telefone: null,
    chave: 'ig:mensagem:mid.A', autor: 'Contato do Instagram', texto: 'Bom dia, chegou o alvará?',
    recebido_em: '2025-12-23T08:53:20.123Z', extra: { tipo: 'mensagem' },
  } });
});

test('anexos viram texto descritivo; mídia privada fica sem link', () => {
  const foto = um(dm({ attachments: [{ type: 'image', payload: { url: 'https://cdn.exemplo/f.jpg' } }] })).item;
  assert.equal(foto.texto, '[Enviou uma foto]');
  assert.deepEqual(foto.extra, { tipo: 'mensagem' });
  const story = um(dm({ attachments: [{ type: 'story_mention', payload: { url: 'https://cdn.exemplo/s' } }] })).item;
  assert.equal(story.texto, '[Marcou o perfil em um story]');
  assert.deepEqual(story.extra, { tipo: 'mencao_story', link: 'https://cdn.exemplo/s' });
  assert.equal(um(dm({ attachments: [{ type: 'toString' }] })).item.texto, '[Enviou um anexo]');
  assert.equal(um(dm({ attachments: [{ type: 'ephemeral' }] })).item.texto, '[Enviou uma mídia de visualização única]');
  assert.equal(um(dm({ is_unsupported: true })).item.texto, '[Mensagem que o Instagram não permite ler por aqui]');
  assert.equal(um(dm({ attachments: [{ type: 'share', payload: { url: 'javascript:alert(1)' } }] })).item.extra.link, undefined);
});

test('resposta a story; resposta a mensagem comum segue normal', () => {
  const r = um(dm({ text: 'Quanto custa?', reply_to: { story: { url: 'https://cdn.exemplo/s2', id: '1801' } } })).item;
  assert.equal(r.texto, '[Respondeu a um story] Quanto custa?');
  assert.deepEqual(r.extra, { tipo: 'resposta_story', link: 'https://cdn.exemplo/s2' });
  assert.equal(um(dm({ text: 'sim', reply_to: { mid: 'mid.Z' } })).item.texto, 'sim');
});

test('eco, apagada, própria, leitura e reação não viram item', () => {
  for (const m of [{ text: 'x', is_echo: true }, { is_deleted: true }, { text: 'x', is_self: true }]) assert.deepEqual(lerWebhook(dm(m)), []);
  assert.deepEqual(lerWebhook(dm({ text: 'x' }, { sender: { id: CONTA } })), []);
  const base = { sender: { id: PESSOA }, recipient: { id: CONTA }, timestamp: 1 };
  assert.deepEqual(lerWebhook(aviso({ id: CONTA, messaging: [{ ...base, read: { mid: 'a' } }, { ...base, reaction: { mid: 'a', emoji: 'x' } }] })), []);
});

test('comentário nos dois formatos (login pelo Facebook e pelo Instagram)', () => {
  const v = { from: { id: '55501', username: 'padaria_teste' }, media: { id: '18000000000777888', media_product_type: 'FEED' }, text: 'Lucas, me chama' };
  const a = um(mudanca('comments', { ...v, comment_id: '1790' }));
  const b = um(aviso({ id: CONTA, time: 1766480000, field: 'comments', value: { ...v, id: '1790' } }));
  assert.deepEqual(a, b);
  assert.deepEqual(a.item, {
    plataforma: 'instagram', externo_id: 'pub:18000000000777888', titulo: 'Instagram: comentários em publicação 777888', tipo: 'publicacao', telefone: null,
    chave: 'ig:comentario:1790', autor: '@padaria_teste', texto: 'Lucas, me chama', recebido_em: '2025-12-23T08:53:20.000Z', extra: { tipo: 'comentario' },
  });
});

test('comentário ao vivo e do próprio perfil', () => {
  const v = { id: '1791', from: { id: '55501', username: 'fulana' }, media: { id: '1800' }, text: 'oi' };
  const vivo = um(mudanca('live_comments', v)).item;
  assert.equal(vivo.chave, 'ig:ao_vivo:1791');
  assert.equal(vivo.extra.tipo, 'comentario_ao_vivo');
  assert.deepEqual(lerWebhook(mudanca('comments', { ...v, from: { id: CONTA, username: 'perfil' } })), []);
  assert.deepEqual(lerWebhook(mudanca('comments', { ...v, from: { id: '777' }, self_ig_scoped_id: '777' })), []);
});

test('menção em comentário e em legenda pede a busca do texto', () => {
  const c = um(mudanca('mentions', { comment_id: '1792', media_id: '1801' }));
  assert.equal(c.item.externo_id, 'mencoes');
  assert.equal(c.item.chave, 'ig:mencao:1792');
  assert.equal(c.item.texto, '[Marcou o perfil em um comentário]');
  assert.deepEqual(c.buscar, { tipo: 'comentario', ids: { conta: CONTA, comentario: '1792', midia: '1801' } });
  const m = um(mudanca('mentions', { media_id: '1801' }));
  assert.equal(m.item.chave, 'ig:mencao:1801');
  assert.equal(m.buscar.tipo, 'midia');
});

test('lote com várias entradas, contas e campos desconhecidos', () => {
  const r = lerWebhook(aviso(
    ...dm({ text: 'um' }).entry, null, 7, { id: CONTA }, { time: 1 },
    { id: '17840000000000002', time: 1766480000, novidade: {}, changes: [null, { field: 'story_insights', value: {} }, { field: 'comments' }, { field: 'comments', value: { id: '1', text: 'dois' } }] },
    { id: CONTA, messaging: 'errado', changes: {} }, { id: CONTA, messaging: [null, {}, { message: null }] },
  ));
  assert.deepEqual(r.map(x => [x.conta_externa, x.item.texto]), [[CONTA, 'um'], ['17840000000000002', 'dois']]);
  for (const j of [null, undefined, 1, 'x', [], {}, { object: 'page', entry: [] }, { object: 'instagram' }, { object: 'instagram', entry: {} }]) assert.deepEqual(lerWebhook(j), []);
});

test('texto longo é cortado e data inválida não derruba', () => {
  const r = um(dm({ text: 'a'.repeat(9000) }, { timestamp: 'x' })).item;
  assert.equal(r.texto.length, 8000);
  const sem = um(aviso({ id: CONTA, changes: [{ field: 'comments', value: { id: '1', text: 'a' } }] })).item;
  assert.ok(Math.abs(Date.now() - Date.parse(sem.recebido_em)) < 5000);
});

test('buscarMencao: comentário, legenda e falhas', async () => {
  let url;
  const resp = (corpo, status = 200) => async u => { url = new URL(u); return new Response(JSON.stringify(corpo), { status }); };
  const ids = { conta: CONTA, comentario: '1792', midia: '1801' };
  assert.deepEqual(await buscarMencao({ fetch: resp({ mentioned_comment: { id: '1792', text: 'Fala com @perfil' }, id: CONTA }), token: 't', tipo: 'comentario', ids }), { ok: true, texto: 'Fala com @perfil', autor: null });
  assert.equal(url.origin + url.pathname, 'https://graph.facebook.com/v26.0/' + CONTA);
  assert.equal(url.searchParams.get('fields'), 'mentioned_comment.comment_id(1792){id,text,timestamp}');
  assert.deepEqual(await buscarMencao({ fetch: resp({ mentioned_media: { id: '1801', caption: 'Obrigado perfil', username: 'loja' } }), token: 't', tipo: 'midia', ids }), { ok: true, texto: 'Obrigado perfil', autor: '@loja' });
  const falha = async (f, o = {}) => (await buscarMencao({ fetch: f, token: 't', tipo: 'comentario', ids, ...o })).codigo;
  assert.equal(await falha(resp({ error: { code: 190 } }, 400)), 'token');
  assert.equal(await falha(resp({ error: { code: 4 } }, 400)), 'ocupado');
  assert.equal(await falha(resp({ error: { code: 100 } }, 400)), 'erro');
  assert.equal(await falha(resp({ id: CONTA })), 'sem_texto');
  assert.equal(await falha(async () => new Response('<html>', { status: 502 })), 'erro');
  assert.equal(await falha(async () => { throw new Error('rede'); }), 'erro');
  const nunca = () => assert.fail('não devia chamar');
  assert.equal(await falha(nunca, { token: '' }), 'sem_token');
  assert.equal(await falha(nunca, { ids: { conta: CONTA, comentario: '1){id}' } }), 'dados');
});
