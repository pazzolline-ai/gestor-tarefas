import test from 'node:test';
import assert from 'node:assert/strict';
import { lerWebhookWhatsapp } from '../whatsapp.js';

// Formato da documentação da Meta; todos os ids, nomes e telefones são inventados.
const CONTA = '100000000000001', NUM = '5500900000000', PESSOA = '5500911111234', UID = 'BR.ABC123';
const metadata = { display_phone_number: '+55 00 90000-0000', phone_number_id: CONTA };
const aviso = (field, value) => ({ object: 'whatsapp_business_account', entry: [{ id: '1', changes: [{ field, value: { messaging_product: 'whatsapp', metadata, ...value } }] }] });
const contato = { profile: { name: 'Pessoa Teste' }, wa_id: PESSOA, user_id: UID };
const msg = (type, c, mais = {}) => ({ from: PESSOA, from_user_id: UID, id: 'wamid.A', timestamp: '1766480000', type, [type]: c, ...mais });
const receber = (m, contacts = [contato]) => lerWebhookWhatsapp(aviso('messages', { contacts, messages: [].concat(m) }));
const um = r => { assert.equal(r.length, 1); return r[0].item; };
const texto = (...a) => um(receber(msg(...a))).texto;

test('texto vira item completo', () => {
  assert.deepEqual(receber(msg('text', { body: ' Olá ' })), [{ conta_externa: CONTA, item: {
    plataforma: 'whatsapp', externo_id: 'tel:' + PESSOA, titulo: 'Pessoa Teste', tipo: 'individual', telefone: PESSOA, chave: 'wam:wamid.A',
    autor: 'Pessoa Teste', texto: 'Olá', recebido_em: new Date(1766480000000).toISOString(), extra: { tipo: 'text', usuario_id: UID },
  } }]);
});

test('mídia: legenda e descrição', () => {
  assert.equal(texto('document', { filename: 'nome.pdf' }), '[Documento: nome.pdf]');
  assert.equal(texto('document', { filename: 'nome.pdf', caption: 'segue' }), '[Documento: nome.pdf] segue');
  assert.equal(texto('document', {}), '[Documento]');
  assert.equal(texto('audio', { voice: true }), '[Áudio, sem transcrição]');
  assert.equal(texto('image', {}), '[Imagem]');
  assert.equal(texto('image', { caption: 'a placa' }), '[Imagem] a placa');
});

test('botão, resposta de lista, formulário, local e contato', () => {
  assert.equal(texto('button', { text: 'Sim', payload: 'P' }), 'Sim');
  assert.equal(texto('interactive', { type: 'button_reply', button_reply: { id: '1', title: 'Quero' } }), 'Quero');
  assert.equal(texto('interactive', { type: 'list_reply', list_reply: { id: '1', title: 'A', description: 'B' } }), 'A: B');
  assert.equal(texto('interactive', { type: 'nfm_reply', nfm_reply: { response_json: '{"cpf":"x"}' } }), '[Formulário respondido]');
  assert.equal(texto('location', { name: 'Praça' }), '[Localização] Praça');
  assert.equal(texto('contacts', [{ name: { formatted_name: 'Terceiro' } }]), '[Contato compartilhado]');
});

test('reação, apagamento, sistema e status não viram item', () => {
  for (const t of ['reaction', 'revoke', 'system']) {
    assert.deepEqual(receber(msg(t, { emoji: 'x' })), []);
    assert.deepEqual(receber(msg('unsupported', { type: t })), []);
  }
  assert.deepEqual(lerWebhookWhatsapp(aviso('messages', { statuses: [{ id: 'wamid.S', status: 'read', recipient_id: PESSOA }] })), []);
});

test('não suportada e tipo desconhecido viram descrição', () => {
  assert.match(texto('unsupported', { type: 'poll_creation' }, { errors: [{ code: 131051 }] }), /^\[Mensagem que o WhatsApp/);
  assert.match(texto('constructor', {}), /^\[Mensagem que o WhatsApp/);
});

test('sem telefone: usa o id de usuário e não inventa telefone', () => {
  const i = um(receber(msg('text', { body: 'oi' }, { from: undefined }), [{ profile: { username: 'pessoa.teste' }, user_id: UID }]));
  assert.equal(i.externo_id, 'usr:' + UID);
  assert.equal(i.telefone, null);
  assert.equal(i.titulo, '@pessoa.teste');
});

test('wa_id do contato vale sobre o remetente; vários contatos não se misturam', () => {
  assert.equal(um(receber(msg('text', { body: 'a' }, { from: '550011111234', from_user_id: undefined }))).externo_id, 'tel:' + PESSOA);
  const outro = { profile: { name: 'Outra' }, wa_id: '5500922222222', user_id: 'BR.Z' };
  const r = receber([msg('text', { body: 'a' }), msg('text', { body: 'b' }, { id: 'wamid.B', from: outro.wa_id, from_user_id: 'BR.Z' })], [outro, contato]);
  assert.deepEqual(r.map(x => x.item.titulo), ['Pessoa Teste', 'Outra']);
  assert.equal(um(receber(msg('text', { body: 'a' }), [outro])).externo_id, 'tel:' + PESSOA);
});

test('grupo: conversa do grupo, autor é a pessoa', () => {
  const i = um(receber(msg('text', { body: 'oi' }, { group_id: 'G123456789' })));
  assert.deepEqual([i.externo_id, i.tipo, i.telefone, i.autor], ['grupo:G123456789', 'grupo', null, 'Pessoa Teste']);
});

test('eco do escritório entra na conversa do cliente', () => {
  const eco = { from: NUM, to: PESSOA, to_user_id: UID, id: 'wamid.E', timestamp: '1766480000', type: 'text', text: { body: 'Boa tarde' } };
  const i = um(lerWebhookWhatsapp(aviso('smb_message_echoes', { message_echoes: [eco] })));
  assert.deepEqual([i.externo_id, i.autor, i.extra.eco, i.titulo], ['tel:' + PESSOA, 'Escritório', true, '']);
  assert.deepEqual(lerWebhookWhatsapp(aviso('smb_message_echoes', { message_echoes: [{ ...eco, type: 'revoke', revoke: { original_message_id: 'x' } }] })), []);
  assert.equal(um(lerWebhookWhatsapp(aviso('smb_message_echoes', { contacts: [{ user_id: UID }], message_echoes: [{ ...eco, to: undefined }] }))).externo_id, 'usr:' + UID);
});

test('edição traz o texto novo e aponta a original', () => {
  const i = um(receber(msg('edit', { original_message_id: 'wamid.O', message: { type: 'image', image: { caption: 'nova' } } })));
  assert.equal(i.texto, '[Mensagem editada] [Imagem] nova');
  assert.deepEqual([i.chave, i.extra.original, i.extra.tipo], ['wam:wamid.A', 'wam:wamid.O', 'image']);
});

test('histórico: fora por padrão; ligado, separa cliente e escritório', () => {
  const j = aviso('history', { history: [{ metadata: { phase: 0 }, threads: [{ id: PESSOA, context: { wa_id: PESSOA, user_id: UID }, messages: [
    msg('text', { body: 'a' }), { from: NUM, id: 'wamid.H', timestamp: '1766480001', type: 'text', text: { body: 'b' } }] }] }, { errors: [{ code: 2593109 }] }] });
  assert.deepEqual(lerWebhookWhatsapp(j), []);
  const r = lerWebhookWhatsapp(j, { historico: true }).map(x => x.item);
  assert.deepEqual(r.map(i => [i.externo_id, !!i.extra.eco, i.extra.historico]), [['tel:' + PESSOA, false, true], ['tel:' + PESSOA, true, true]]);
});

test('nunca lança com entrada estranha', () => {
  const lixo = [null, undefined, 0, 'x', [], {}, [null], { a: null }];
  for (const l of lixo) {
    assert.deepEqual(lerWebhookWhatsapp(l), []);
    assert.deepEqual(lerWebhookWhatsapp({ object: 'whatsapp_business_account', entry: l }), []);
    for (const f of ['messages', 'smb_message_echoes', 'history', 'campo_novo'])
      assert.deepEqual(lerWebhookWhatsapp(aviso(f, { messages: l, message_echoes: l, history: l, contacts: l }), { historico: true }), []);
    for (const t of ['text', 'image', 'document', 'audio', 'button', 'interactive', 'edit', 'unsupported', 'novo', l])
      assert.equal(receber({ ...msg('text', l), type: t, [String(t)]: l }, l).length, 1);
  }
  assert.equal(texto('text', { body: 'a'.repeat(9000) }).length, 8000);
  assert.ok(!isNaN(new Date(um(receber(msg('text', { body: 'a' }, { timestamp: 'x' }))).recebido_em)));
});
