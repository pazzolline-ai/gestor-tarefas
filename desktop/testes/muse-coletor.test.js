const test = require('node:test'), a = require('node:assert/strict');
const m = require('../muse-coletor.js');
const T0 = Date.parse('2026-12-23T12:00:10Z');
const CFG = { ativo: true, modo: 'escolhidas', ligadas: ['padaria do ze', 'grupo aurora'], bloqueadas: [], conta: 'org1' };
// Servidor simulado: guarda por chave, como a restrição única do banco
function cena(op = {}) {
  const s = { ag: T0, disco: op.disco || { t: '' }, gravados: new Map(), chamadas: [], vistas: [], modo: 'ok' };
  s.nova = () => m.criarColetor({ agora: () => s.ag, ler: () => s.disco.t, gravar: (t) => { s.disco.t = t; }, vistas: (l) => { s.vistas = l; },
    enviar: async (l) => { s.chamadas.push(l.length); if (s.modo === 'fora') throw new Error('rede'); if (s.modo === 'nega') return { ok: false, motivo: 'x' };
      for (const i of l) s.gravados.set(i.chave, (s.gravados.get(i.chave) || 0) + 1); if (s.modo === 'sem_confirmar') throw new Error('sem resposta'); return { ok: true }; } });
  s.c = s.nova(); s.c.ligar(true); if (op.cfg !== null) s.c.configurar(op.cfg || CFG);
  s.msg = (titulo, corpo, tag) => s.c.captar({ titulo, corpo, tag });
  return s;
}
test('chaveNome', () => {
  a.equal(m.chaveNome('  Padaria  do ZÉ 🍞 - Matriz! '), 'padaria do ze matriz');
  a.equal(m.chaveNome('Ação/Fiscal_2'), 'acao fiscal 2'); a.equal(m.chaveNome('🍞'), ''); a.equal(m.chaveNome(null), '');
});
test('tag só vale quando é exatamente um JID', () => {
  a.deepEqual(m.lerTag('123456-789@g.us'), { tipo: 'grupo', telefone: null });
  a.deepEqual(m.lerTag('5500900000000@c.us'), { tipo: 'individual', telefone: '5500900000000' });
  a.equal(m.lerTag('5500900000000@s.whatsapp.net').tipo, 'individual');
  for (const t of ['', undefined, 'abc', 'x 123456@c.us', '123456@c.us.mal.com']) a.equal(m.lerTag(t).tipo, 'desconhecido');
});
test('autor só é separado quando é grupo', () => {
  const g = m.interpretar({ titulo: 'Grupo Aurora', corpo: '~ Ana: Oi: tudo bem?\nlinha 2', tag: '123456@g.us' });
  a.deepEqual([g.autor, g.texto, g.tipo], ['Ana', 'Oi: tudo bem?\nlinha 2', 'grupo']);
  const d = m.interpretar({ titulo: 'Padaria', corpo: 'Obs: chegou', tag: '' }); a.deepEqual([d.autor, d.texto, d.tipo], ['', 'Obs: chegou', 'desconhecido']);
  const i = m.interpretar({ titulo: '+55 00 90000-0000', corpo: 'Obs: oi', tag: '' }); a.deepEqual([i.tipo, i.telefone, i.texto], ['individual', '5500900000000', 'Obs: oi']);
  for (const c of ['3 novas mensagens', '2 new messages', '']) a.equal(m.interpretar({ titulo: 'Padaria', corpo: c, tag: '' }), null);
  a.equal(m.interpretar({ titulo: 'WhatsApp', corpo: 'O WhatsApp está aberto', tag: '' }), null);
});
test('console: segredo, formato e tamanho', () => {
  const ok = JSON.stringify({ titulo: 'A', corpo: 'b', tag: 7 });
  a.deepEqual(m.lerConsole('__GTMUSE__s1' + ok, 's1'), { titulo: 'A', corpo: 'b', tag: '' });
  for (const [x, s] of [['__GTMUSE__' + ok, 's1'], ['__GTMUSE__s2' + ok, 's1'], ['__GTMUSE__' + ok, ''], ['__GTMUSE__s1{', 's1'], ['__GTMUSE__s1null', 's1'], ['__GTMUSE__s1{"titulo":1,"corpo":"x"}', 's1'],
    ['__GTMUSE__s1' + JSON.stringify({ titulo: 'A', corpo: 'x'.repeat(8001) }), 's1'], ['__GTMUSE__s1' + JSON.stringify({ titulo: 'A', corpo: 'x'.repeat(70000) }), 's1'], [null, 's1']]) a.equal(m.lerConsole(x, s), null);
});
test('só o endereço exato do WhatsApp Web é aceito', () => {
  a.ok(m.siteCerto('https://web.whatsapp.com/x?y=1'));
  for (const u of ['http://web.whatsapp.com/', 'https://web.whatsapp.com.mal.com/', 'https://web.whatsapp.com@mal.com/', 'https://mal.com/web.whatsapp.com', '', 'about:blank']) a.ok(!m.siteCerto(u));
});
test('desligada por padrão', () => {
  const c = m.criarColetor({ enviar: async () => ({ ok: true }) }); a.equal(c.captar({ titulo: 'Padaria do Zé', corpo: 'oi', tag: '' }), 'desligado'); a.equal(c.tamanho, 0);
});
test('conversa não autorizada nunca entra na fila nem no disco', async () => {
  const s = cena(); a.equal(s.msg('Família', 'segredo-pessoal'), 'nao_autorizada');
  a.equal(s.c.tamanho, 0); a.equal(s.disco.t, ''); await s.c.enviarAgora(); a.equal(s.chamadas.length, 0);
  a.equal(s.vistas[0].titulo, 'Família'); a.ok(!JSON.stringify(s.vistas).includes('segredo-pessoal'));
  const t = cena({ cfg: { ...CFG, modo: 'todas', bloqueadas: ['Família'] } }); a.equal(t.msg('Família', 'x'), 'nao_autorizada'); a.equal(t.msg('Outra', 'x'), 'na_fila');
  const d = cena({ cfg: { ...CFG, ativo: false } }); a.equal(d.msg('Padaria do Zé', 'x'), 'nao_autorizada');
});
test('antes de saber a configuração, espera só na memória', () => {
  const s = cena({ cfg: null }); a.equal(s.msg('Padaria do Zé', 'oi'), 'aguardando'); s.msg('Família', 'x'); a.equal(s.disco.t, '');
  s.c.configurar(null); a.equal(s.c.aguardando, 2); s.c.configurar(CFG); a.equal(s.c.tamanho, 1); a.equal(s.c.aguardando, 0); a.ok(!s.disco.t.includes('Fam'));
  const v = cena({ cfg: null }); v.msg('Padaria do Zé', 'oi'); v.ag += 11 * 60e3; v.c.configurar(CFG); a.equal(v.c.tamanho, 0);
});
test('formato do item e chave', async () => {
  const s = cena(); let item; s.c = m.criarColetor({ agora: () => T0, enviar: async (l) => { item = l[0]; return { ok: true }; } }); s.c.ligar(true); s.c.configurar(CFG);
  s.msg('Grupo Aurora', 'Ana: oi', '123456@g.us'); await s.c.enviarAgora();
  const h = require('crypto').createHash('sha256').update('grupo aurora|Ana|oi|' + Math.floor(T0 / 60e3)).digest('hex');
  a.deepEqual(item, { plataforma: 'whatsapp', externo_id: 'titulo:grupo aurora', titulo: 'Grupo Aurora', tipo: 'grupo', telefone: null, chave: 'wa:' + h, autor: 'Ana', texto: 'oi', recebido_em: '2026-12-23T12:00:10.000Z', extra: {} });
});
test('duplicada não entra duas vezes, nem na virada do minuto', () => {
  const s = cena(); a.equal(s.msg('Padaria do Zé', 'oi'), 'na_fila'); a.equal(s.msg('Padaria do Zé', 'oi'), 'repetida');
  s.ag += 55e3; a.equal(s.msg('Padaria do Zé', 'oi'), 'repetida'); s.ag += 10e3; a.equal(s.msg('Padaria do Zé', 'oi'), 'na_fila'); a.equal(s.c.tamanho, 2);
});
test('queda de rede: guarda, espera crescente e entrega depois', async () => {
  const s = cena(); s.modo = 'fora'; s.msg('Padaria do Zé', 'oi');
  const esperas = []; for (let i = 0; i < 9; i++) { await s.c.enviarAgora(); esperas.push((s.c.liberadoEm - s.ag) / 1e3); await s.c.enviarAgora(); a.equal(s.chamadas.length, i + 1); s.ag = s.c.liberadoEm; }
  a.deepEqual(esperas, [5, 10, 20, 40, 80, 160, 320, 600, 600]); a.equal(s.c.tamanho, 1);
  s.modo = 'nega'; await s.c.enviarAgora(); a.equal(s.c.tamanho, 1); s.ag = s.c.liberadoEm;
  s.modo = 'ok'; await s.c.enviarAgora(); a.equal(s.c.tamanho, 0); a.equal(s.disco.t, ''); a.equal(s.gravados.size, 1);
});
test('confirmação perdida: reenvia com a mesma chave', async () => {
  const s = cena(); s.modo = 'sem_confirmar'; s.msg('Padaria do Zé', 'oi'); await s.c.enviarAgora(); a.equal(s.c.tamanho, 1);
  s.modo = 'ok'; s.ag = s.c.liberadoEm; await s.c.enviarAgora(); a.equal(s.c.tamanho, 0); a.equal(s.gravados.size, 1); a.equal([...s.gravados.values()][0], 2);
});
test('reinício com fila em disco', async () => {
  const s = cena(); s.modo = 'fora'; s.msg('Padaria do Zé', 'oi'); await s.c.enviarAgora();
  const n = cena({ disco: s.disco, cfg: null }); a.equal(n.c.tamanho, 1); await n.c.enviarAgora(); a.equal(n.chamadas.length, 0);
  n.c.configurar(CFG); await n.c.enviarAgora(); a.equal(n.gravados.size, 1); a.equal(n.c.tamanho, 0);
  for (const t of ['{quebrado', '{"v":1,"itens":[null,{"chave":1}]}']) a.equal(cena({ disco: { t }, cfg: null }).c.tamanho, 0);
});
test('autorização retirada, conta trocada, vencida ou desligada: sai da fila e do disco', async () => {
  const novo = () => { const s = cena(); s.msg('Padaria do Zé', 'oi'); a.equal(s.c.tamanho, 1); return s; };
  for (const f of [(s) => s.c.configurar({ ...CFG, ligadas: [] }), (s) => s.c.configurar({ ...CFG, conta: 'org2' }), (s) => s.c.configurar({ ...CFG, ativo: false }), (s) => s.c.ligar(false), (s) => { s.ag += 8 * 864e5; s.c.configurar(CFG); }]) { const s = novo(); f(s); a.equal(s.c.tamanho, 0); a.equal(s.disco.t, ''); await s.c.enviarAgora(); a.equal(s.chamadas.length, 0); }
});
test('desligar durante o envio não ressuscita a fila', async () => {
  let solta; const disco = { t: '' }; const c = m.criarColetor({ agora: () => T0, gravar: (t) => { disco.t = t; }, enviar: () => new Promise((r) => { solta = r; }) });
  c.ligar(true); c.configurar(CFG); c.captar({ titulo: 'Padaria do Zé', corpo: 'oi', tag: '' }); const p = c.enviarAgora(); c.ligar(false); solta({ ok: true }); await p; a.equal(c.tamanho, 0); a.equal(disco.t, '');
});
test('excesso do servidor: só o que não coube volta, um minuto depois', async () => {
  let ag = T0, limite = 2; const lotes = [], disco = { t: '' };
  const c = m.criarColetor({ agora: () => ag, gravar: (t) => { disco.t = t; }, enviar: async (l) => { lotes.push(l.map((i) => i.texto)); return { ok: true, excesso: l.slice(limite).map((i) => i.chave) }; } });
  c.ligar(true); c.configurar(CFG); for (const t of ['a', 'b', 'c', 'd']) c.captar({ titulo: 'Padaria do Zé', corpo: t, tag: '' });
  await c.enviarAgora(); a.deepEqual(lotes, [['a', 'b', 'c', 'd']]); a.equal(c.tamanho, 2); a.equal(JSON.parse(disco.t).itens.length, 2);
  ag += 59e3; await c.enviarAgora(); a.equal(lotes.length, 1);
  ag += 2e3; limite = 9; await c.enviarAgora(); a.deepEqual(lotes[1], ['c', 'd']); a.equal(c.tamanho, 0); a.equal(disco.t, '');
});
test('mensagem que chega durante o envio não se perde', async () => {
  const s = cena(); let p; s.msg('Padaria do Zé', 'um'); p = s.c.enviarAgora(); s.msg('Padaria do Zé', 'dois'); await p; a.equal(s.gravados.size, 2); a.equal(s.c.tamanho, 0);
});
test('respeita o ritmo do servidor e o teto da fila', async () => {
  const s = cena({ cfg: { ...CFG, modo: 'todas' } }); for (let i = 0; i < 40; i++) s.msg('Padaria do Zé', 'm' + i); await s.c.enviarAgora(); a.equal(s.gravados.size, 25);
  s.ag += 61e3; await s.c.enviarAgora(); a.equal(s.gravados.size, 40);
  const t = cena({ cfg: { ...CFG, modo: 'todas' } }); for (let i = 0; i < 1010; i++) t.msg('Cliente ' + i, 'm'); a.equal(t.c.tamanho, 1000); await t.c.enviarAgora(); a.deepEqual(t.chamadas, [50, 50]);
});
test('texto hostil passa como dado', async () => {
  const mal = '");window.__invadiu=1;//</script>\u2028\u0000\u202e\u2068${1}`\ud83d', s = cena(); let l;
  s.c = m.criarColetor({ agora: () => T0, enviar: async (x) => { l = x; return { ok: true }; } }); s.c.ligar(true); s.c.configurar({ ...CFG, modo: 'todas' });
  s.msg('__proto__', mal); await s.c.enviarAgora();
  a.ok(!/[\u0000\u202e\u2068]/.test(l[0].texto) && l[0].texto.isWellFormed());
  const ctx = { r: null, GT: (x) => { ctx.r = x; } }; require('vm').runInNewContext('GT(' + JSON.stringify(l) + ')', ctx);
  a.equal(ctx.__invadiu, undefined); a.equal(JSON.stringify(ctx.r), JSON.stringify(l));
});
test('estado: na dúvida, desconectado', () => {
  a.equal(m.estadoDe({ online: true, painel: true, qr: false }), 'conectado');
  for (const s of [null, undefined, {}, { online: true, painel: false, qr: false }, { online: false, painel: true, qr: false }, { online: true, painel: true, qr: true }, { online: false, painel: true, qr: false }]) a.equal(m.estadoDe(s), 'desconectado');
  a.equal(m.estadoDe({ online: true, painel: false, qr: true }), 'qr');
});
test('sinal só na mudança ou perto de 3 minutos; o que a página não recebeu é repetido', async () => {
  let ag = T0, vai = true; const l = [], s = m.criarSinal({ agora: () => ag, enviar: async (e) => { l.push(e); return vai; } });
  for (let i = 0; i < 7; i++) { await s('conectado'); ag += 60e3; } a.equal(l.length, 3); await s('desconectado'); a.equal(l.length, 4);
  vai = false; await s('conectado'); vai = true; await s('conectado'); await s('conectado'); a.equal(l.length, 6); a.ok(m.REPETIR_SINAL < 3 * 60e3);
});
function conexao() {
  const s = { ag: T0, marcados: [], recargas: 0, avisos: 0 };
  s.c = m.criarConexao({ agora: () => s.ag, recarregar: () => { s.recargas++; s.c.abrindo(); }, avisar: () => { s.avisos++; }, agendar: (f, ms) => { const x = { f, em: s.ag + ms, ms }; s.marcados.push(x); return () => { x.f = null; }; } });
  s.passar = (ms) => { s.ag += ms; for (const x of s.marcados) if (x.f && x.em <= s.ag) { const f = x.f; x.f = null; f(); } };
  s.pendentes = () => s.marcados.filter((x) => x.f).length; return s;
}
const NO_AR = { online: true, painel: true, qr: false }, FORA = { online: true, painel: false, qr: false }, QR = { online: true, painel: false, qr: true };
test('guarda desde quando caiu, e a data não muda enquanto está fora', () => {
  const s = conexao(); s.c.ler(NO_AR); a.deepEqual([s.c.estado, s.c.desde], ['conectado', T0]); s.passar(9 * 60e3); s.c.ler(NO_AR); a.equal(s.c.desde, T0);
  s.passar(60e3); s.c.ler(FORA); const queda = s.ag; a.deepEqual([s.c.estado, s.c.desde], ['desconectado', queda]); s.passar(60e3); s.c.ler(QR); s.passar(60e3); s.c.ler(QR); a.deepEqual([s.c.estado, s.c.desde], ['qr', queda]);
  s.passar(60e3); s.c.ler(NO_AR); a.deepEqual([s.c.estado, s.c.desde], ['conectado', s.ag]);
});
test('recarrega cada vez mais devagar, até 10 minutos; volta ao ritmo curto só depois de 5 minutos no ar', () => {
  const s = conexao(); s.c.ler(NO_AR); const ms = []; for (let i = 0; i < 9; i++) { s.c.queda(); s.c.queda(); a.equal(s.pendentes(), 1); ms.push(s.marcados.at(-1).ms / 1e3); s.passar(s.marcados.at(-1).ms); a.equal(s.recargas, i + 1); } a.deepEqual(ms, [10, 20, 40, 80, 160, 320, 600, 600, 600]);
  s.c.ler(NO_AR); s.c.queda(); a.equal(s.marcados.at(-1).ms, 600e3, 'voltou por um instante só'); s.c.ler(NO_AR); a.equal(s.pendentes(), 0, 'voltou sozinho: não recarrega'); s.passar(6 * 60e3); s.c.ler(NO_AR); s.c.queda(); a.equal(s.marcados.at(-1).ms, 10e3);
});
test('página parada espera 2 minutos; sem internet não recarrega; a própria recarga não conta como queda', () => {
  const s = conexao(); s.c.ler(FORA); s.passar(119e3); s.c.ler(FORA); a.equal(s.recargas, 0); s.passar(1e3); a.equal(s.recargas, 1);
  const n = conexao(); for (let i = 0; i < 30; i++) { n.c.ler({ ...FORA, online: false }); n.passar(60e3); } a.equal(n.recargas, 0); a.equal(n.c.estado, 'desconectado');
  const k = conexao(); k.c.ler(NO_AR); k.c.abrindo(); k.passar(30e3); k.c.ler(FORA); a.equal(k.c.estado, 'conectado'); k.passar(31e3); k.c.ler(FORA); a.equal(k.c.estado, 'desconectado');
});
test('QR Code de novo: para, avisa uma vez e não recarrega mais até alguém ler o código', () => {
  const s = conexao(); s.c.ler(NO_AR); s.c.queda(); s.c.ler(QR); a.equal(s.c.estado, 'desconectado', 'uma leitura só pode ser a tela abrindo'); a.equal(s.pendentes(), 0); s.passar(60e3); s.c.ler(QR); a.deepEqual([s.c.estado, s.avisos], ['qr', 1]);
  // O código vence e some, a janela cai, a internet some: continua parado
  for (let i = 0; i < 60; i++) { s.c.ler([QR, FORA, null, { ...FORA, online: false }][i % 4]); if (i % 7 === 0) s.c.queda(); s.passar(60e3); } a.deepEqual([s.c.estado, s.avisos, s.recargas, s.pendentes()], ['qr', 1, 0, 0]);
  s.c.ler(NO_AR); a.equal(s.c.estado, 'conectado'); s.c.queda(); a.equal(s.pendentes(), 1); s.c.reiniciar(); a.deepEqual([s.pendentes(), s.c.estado], [0, null]);
});
