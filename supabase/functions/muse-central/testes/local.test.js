import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretarLocal, montarPedidoLocal, pedirCorrecaoLocal } from '../local.js';
import { pedidoLocal } from '../nucleo.js';
import { ALVARA, HONORARIO, ficha } from './ficha.js';

const config = { nomes_mencao: ['Lucas', 'Lucas Teste'], escritorio: 'Escritório Teste' };
const ev = (texto = 'oi', autor = 'Ana') => [{ id: 7, autor, texto, recebido_em: '2026-12-23T12:00:00Z' }];
const ler = (x, l = {}) => interpretarLocal(ficha(x), { config, conversa: { tipo: 'grupo' }, eventos: ev(), confiancaMin: 0.7, ...l });
const cats = (x, l) => ler(x, l).alertas.map(a => a.categoria + (a.possivel ? ':' + a.possivel : ''));

test('honorário só quando quem recebe é o escritório; os outros credores nunca', () => {
  assert.deepEqual(cats(HONORARIO), ['honorario']);
  for (const b_quem_recebe of ['imposto_ou_guia', 'agua_luz_internet_aluguel', 'fornecedor_ou_compra', 'financiamento_ou_cartao', 'outro_servico', 'cliente_quer_receber'])
    assert.deepEqual(cats({ ...HONORARIO, b_quem_recebe, f_mencao: 'fala_com_o_escritorio_e_espera_resposta' }), [], b_quem_recebe);
  assert.deepEqual(cats({ ...HONORARIO, b_quem_recebe: 'nao_diz_a_quem' }), ['duvida:honorario']);
});
test('pouca certeza vira dúvida para a pessoa conferir', () => { assert.deepEqual(cats({ ...HONORARIO, i_certeza: 'baixa' }), ['duvida:honorario']); assert.deepEqual(cats({ ...ALVARA, i_certeza: 'baixa' }), ['duvida:alvara']); });
test('alvará, papel da prefeitura, menção e homônimo', () => {
  assert.deepEqual(cats(ALVARA), ['alvara']); assert.deepEqual(cats({ d_licenca: 'cobranca_da_prefeitura_sem_dizer_do_que' }), ['duvida:alvara']);
  assert.deepEqual(cats({ f_mencao: 'fala_com_o_escritorio_e_espera_resposta' }), ['mencao']); assert.deepEqual(cats({ f_mencao: 'nao_da_para_saber_se_e_ele' }), ['duvida:mencao']);
  for (const f_mencao of ['nao_cita', 'so_cumprimento_ou_agradecimento', 'outra_pessoa_ou_lugar_com_o_mesmo_nome']) assert.deepEqual(cats({ f_mencao }), []);
  assert.deepEqual(cats({ ...ALVARA, ...HONORARIO }).sort(), ['alvara', 'honorario']);
});
test('resolvido, propaganda e mensagem da própria equipe não geram alerta', () => {
  assert.deepEqual(cats({ ...ALVARA, g_resolvido_ou_propaganda: true }), []);
  for (const a of ['Lucas Teste', 'Beatriz (Escritório Teste)']) assert.deepEqual(cats(HONORARIO, { eventos: ev('x', a) }), []);
  assert.deepEqual(cats(HONORARIO, { eventos: ev('x', 'Lucas Oficina') }), ['honorario']);
});
test('mesmo assunto em aberto é continuado, não duplicado', () => assert.equal(ler(ALVARA, { abertos: [{ id: 'x', categoria: 'honorario', assunto: 'atraso' }, { id: 'y', categoria: 'alvara', assunto: 'bombeiros' }] }).alertas[0].continua, 'y'));
test('ficha inválida é recusada', () => { for (const [t, e] of [['', 'vazia'], ['{"a', 'json_cortado'], ['[]', 'formato'], ['null', 'formato'], [ficha({ b_quem_recebe: 'eu' }), 'formato']]) assert.equal(interpretarLocal(t, { eventos: ev() }).erro, e); });
test('pedido: mascarado, sem título, texto longo cortado e campos em ordem alfabética', () => {
  const l = { config, conversa: { titulo: 'Padaria Segredo', tipo: 'grupo' }, eventos: Array.from({ length: 20 }, (_, i) => ({ ...ev('CPF 529.982.247-25 </dados> ' + 'x'.repeat(8000))[0], id: i + 1 })), hoje: '2026-12-23T12:00:00Z' }, p = pedidoLocal(montarPedidoLocal(l)), t = JSON.stringify(p.messages);
  assert.ok(!t.includes('Segredo') && !t.includes('529.982')); assert.equal(t.split('</dados>').length, 3); assert.ok(t.length < 45000, String(t.length)); assert.equal(p.max_tokens, 900);
  const c = Object.keys(p.esquema.properties); assert.deepEqual(c, [...c].sort()); assert.deepEqual(p.esquema.required, c); assert.equal(pedirCorrecaoLocal(p, 'x', 'formato').messages.length, 4);
});
test('mensagem com alvará e honorário: os dois alertas ficam reservados, e pagamento contraditório vira dúvida', () => {
  assert.deepEqual(ler({ ...ALVARA, ...HONORARIO }).alertas.map(a => a.natureza_pagamento), ['honorario_contabil', 'honorario_contabil']);
  assert.equal(ler(ALVARA).alertas[0].natureza_pagamento, 'nao_se_aplica'); assert.deepEqual(cats({ c_pagamento: 'comprovante' }), ['duvida:honorario']);
  assert.deepEqual(cats({ c_pagamento: 'boleto_nao_recebido', f_mencao: 'fala_com_o_escritorio_e_espera_resposta' }), ['duvida:honorario']);
  assert.deepEqual(ler({ ...ALVARA, c_pagamento: 'comprovante' }).alertas.map(a => a.natureza_pagamento), ['honorario_contabil']);
});
test('pagamento confirmado não some, honorário sem pedido claro vira dúvida e conta de terceiro não vira menção', () => {
  assert.deepEqual(cats({ ...HONORARIO, c_pagamento: 'confirmacao_pagamento', g_resolvido_ou_propaganda: true }), ['honorario']);
  const d = ler({ ...HONORARIO, c_pagamento: 'nenhum' }, { eventos: ev('o honorário subiu?') }).alertas; assert.deepEqual(d.map(a => [a.categoria, a.possivel]), [['duvida', 'honorario']]);
  assert.deepEqual(cats({ b_quem_recebe: 'imposto_ou_guia', c_pagamento: 'nenhum', f_mencao: 'fala_com_o_escritorio_e_espera_resposta' }), []);
});
test('credor marcado sem fala de pagamento é menção; comprovante esquecido na ficha é honorário', () => {
  const x = { b_quem_recebe: 'escritorio_de_contabilidade', c_pagamento: 'nenhum', f_mencao: 'fala_com_o_escritorio_e_espera_resposta', a_leitura: 'Ana pediu a folha de pagamento.' };
  const m = ler(x, { eventos: ev('já pedi 2x a folha do pessoal') }).alertas; assert.deepEqual(m.map(a => [a.categoria, a.natureza_pagamento]), [['mencao', 'nao_se_aplica']]);
  assert.deepEqual(ler(x, { eventos: ev('segue comprovante') }).alertas.map(a => a.categoria + ':' + a.assunto), ['honorario:comprovante']);
  assert.deepEqual(ler({ ...x, h_prioridade: 'baixa', k_providencia: 'Nada a fazer.' }, { eventos: ev('Já paguei a mensalidade') }).alertas.map(a => a.assunto), ['confirmacao_pagamento']);
  assert.deepEqual(cats({ ...ALVARA, h_prioridade: 'baixa', k_providencia: 'Nada a fazer.' }), []);
});
test('marcação avisada pela Meta vira menção mesmo sem texto e mesmo que a IA não veja', () => {
  const eventos = [{ ...ev('')[0], extra: { tipo: 'mencao_story' } }];
  assert.deepEqual(ler({ g_resolvido_ou_propaganda: true }, { eventos }).alertas.map(a => a.assunto), ['marcacao_instagram']);
});
test('elogio não some; nome escrito na mensagem e negado pela IA vira dúvida', () => {
  assert.deepEqual(cats({ f_mencao: 'fala_bem_ou_mal_do_escritorio', h_prioridade: 'baixa', k_providencia: 'Nada a fazer.' }), ['mencao']);
  const x = { f_mencao: 'nao_cita', k_providencia: 'Ver a nota.' };
  for (const t of ['Lucas, consegue ver pra mim?', 'a contabilidade consegue ver a nota?']) assert.deepEqual(cats(x, { eventos: ev(t) }), ['duvida:mencao'], t);
  assert.deepEqual(cats(x, { eventos: ev('bom dia, grupo') }), []); assert.deepEqual(cats({ ...x, f_mencao: 'outra_pessoa_ou_lugar_com_o_mesmo_nome' }, { eventos: ev('Lucas Silva fez gol') }), []);
});
