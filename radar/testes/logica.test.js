const test = require('node:test'), A = require('node:assert'), R = require('../logica.js');
const cfg = { endereco: 'RUA X', telefone: '(62) 3000-0000', mapa: 'http://m' }, C = { lat: -16.3286, lon: -48.9534 }, H = '2026-12-15', G = '2026-12-15T10:00:00.000Z';
test('telefones em vários formatos', () => {
  A.equal(R.melhorFone('+55 62 3321-0000;+55 62 99999-1111'), '62999991111');
  A.equal(R.melhorFone('(62) 3321-0000'), '6233210000'); A.equal(R.melhorFone('062 99999-1111'), '62999991111'); A.equal(R.melhorFone('190'), '');
  A.equal(R.melhorFone('55 99999-1111'), '55999991111'); A.equal(R.fmtFone('62999991111'), '(62) 99999-1111');
  A.equal(R.linkWhats('(62) 99999-1111', 'a b&c'), 'https://wa.me/5562999991111?text=a%20b%26c');
});
test('distância e direção', () => {
  A.ok(Math.abs(R.distancia(C, { lat: C.lat + 0.009, lon: C.lon }) - 1000) < 5);
  A.ok(R.direcao(C, { lat: C.lat + .01, lon: C.lon }) < .001);
  A.ok(Math.abs(R.direcao(C, { lat: C.lat, lon: C.lon + .01 }) - Math.PI / 2) < .01);
  A.equal(R.fmtDist(234), '230 m'); A.equal(R.fmtDist(1500), '1,5 km'); A.equal(R.fmtDist(2000), '2 km');
});
test('leitura do mapa: filtra, junta repetidos e ordena', () => {
  const j = { elements: [
    { type: 'node', id: 1, lat: C.lat + .002, lon: C.lon, tags: { name: 'Pão Bom', shop: 'bakery' } },
    { type: 'way', id: 2, center: { lat: C.lat + .00201, lon: C.lon }, tags: { name: 'Pao Bom', building: 'yes', shop: 'bakery', phone: '+55 62 99999-1111' } },
    { type: 'node', id: 3, lat: C.lat, lon: C.lon + .001, tags: { name: 'Clínica Vida', amenity: 'clinic' } },
    { type: 'node', id: 4, lat: C.lat, lon: C.lon, tags: { name: 'Prefeitura', office: 'government' } },
    { type: 'node', id: 5, lat: C.lat, lon: C.lon, tags: { name: 'Contador Y', office: 'accountant' } },
    { type: 'node', id: 6, lat: C.lat, lon: C.lon, tags: { shop: 'clothes' } },
    { type: 'node', id: 7, lat: C.lat + .05, lon: C.lon, tags: { name: 'Longe', shop: 'pet' } }] };
  const r = R.leEmpresas(j, C, 1000);
  A.deepEqual(r.map(x => x.nome), ['Clínica Vida', 'Pão Bom']); A.equal(r[1].fone, '62999991111'); A.equal(r[0].nicho, 'saude');
  A.deepEqual(R.leEmpresas({}, C, 1000), []);
});
test('situação: cliente, funil, descartado, novo', () => {
  const ix = R.indice([{ id: 'l1', nome: 'Bar do Zé', telefone: '(62) 98888-0000' }], [{ razao: 'PADARIA SOL LTDA', fantasia: 'Padaria Sol', telefone: '(62) 3333-1111' }], [{ n: 'lojafeia', t: '' }]);
  A.equal(R.situacao({ id: 'a', nome: 'Padaria Sol', fone: '' }, ix).k, 'cliente'); A.equal(R.situacao({ id: 'a', nome: 'Outra', fone: '6233331111' }, ix).k, 'cliente');
  A.deepEqual(R.situacao({ id: 'a', nome: 'BAR DO ZE', fone: '' }, ix), { k: 'funil', id: 'l1' }); A.equal(R.situacao({ id: 'a', nome: 'Loja Feia', fone: '' }, ix).k, 'descartado'); A.equal(R.situacao({ id: 'a', nome: 'Nova', fone: '' }, ix).k, 'novo');
});
test('mensagens: variáveis, sorteio e escolha do modelo', () => {
  A.equal(R.escreve('[[Oi|Olá]], {nome}! {endereco}', { nome: 'Mega Pizza' }, cfg, () => 0), 'Oi, Mega Pizza! RUA X');
  A.equal(R.escreve('{nome}', { nome: 'Mega', contato: 'Ana Paula' }, cfg), 'Ana');
  for (const p of R.PADROES) A.ok(!/[\[\]{}]/.test(R.escreve(p.txt, { nome: 'X' }, cfg)), p.id);
  A.equal(R.modeloPara({ nicho: 'saude' }, H), 'ab3'); A.equal(R.modeloPara({ nicho: 'pet' }, H), 'ab1'); A.equal(R.modeloPara({ nicho: 'saude', cnpj: { abertura: '2026-11-01' } }, H), 'ab2');
  const m = R.modelos({ lista: [{ id: 'ab1', nome: 'Meu', txt: 'novo' }], removidos: ['ab2'] }); A.equal(m.find(a => a.id === 'ab1').txt, 'novo'); A.equal(m.find(a => a.id === 'ab1').tipo, 'abordagem'); A.ok(!m.some(a => a.id === 'ab2'));
});
test('bot entende a resposta do cliente', () => {
  const q = t => R.responde(t, { nome: 'Z' }, R.modelos(), cfg);
  A.deepEqual(q('Bom dia, quanto custa?').assuntos, ['preço']); A.deepEqual(q('Não tenho interesse, obrigado').assuntos, ['não quer contato']); A.equal(q('não tenho interesse').etapa, 'perdido');
  A.deepEqual(q('quero abrir um MEI').assuntos, ['abertura de empresa']); A.deepEqual(q('Sim, pode mandar').assuntos, ['interesse']); A.deepEqual(q('já tenho contador').assuntos, ['troca de contador']); A.ok(q('asdf').humano);
});
test('sequência de contato e conversa', () => {
  let l = R.novoLead({ id: 'osmn1', nome: 'Z', fone: '62999991111', dist: 300, tipo: 'Bar', nicho: 'comida', lat: 1, lon: 2 }, 'Lucas', G);
  A.equal(l.telefone, '(62) 99999-1111'); A.equal(R.estado(l, H), 'chamar');
  l = R.registraEnvio(l, 'oi', 'ab1', H, G); A.equal(l.seqPasso, 1); A.equal(l.seqProx, '2026-12-18'); A.equal(R.estado(l, H), 'aguardando'); A.equal(R.estado(l, '2026-12-18'), 'retomar'); A.equal(R.proximoToque(l), 'ab4');
  const l2 = R.registraEnvio(l, 'oi2', 'ab4', '2026-12-18', G); A.equal(l2.seqProx, '2026-12-25'); const l3 = R.registraEnvio(l2, 'x', 'ab5', '2026-12-25', G); A.equal(l3.seqProx, ''); A.equal(R.proximoToque(l3), null);
  l = R.registraResposta(l, 'quero', G); A.equal(l.etapa, 'qualif'); A.equal(l.seqProx, ''); A.equal(R.estado(l, H), 'responder');
  l = R.registraEnvio(l, 'ok', '', H, G); A.equal(l.seqPasso, 1); A.equal(R.estado(l, H), 'aguardando');
  l = R.mudaEtapa(l, 'ganho', G); A.equal(l.fechadoEm, G); A.equal(R.estado(l, H), 'fim');
});
test('CNPJ e consulta', () => { A.ok(R.cnpjValido('11.222.333/0001-81')); A.ok(!R.cnpjValido('11.222.333/0001-80')); A.match(R.consulta(C, 300), /around:300,-16\.328600,-48\.953400/); });
