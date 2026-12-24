// O Ollama aqui é SIMULADO: um servidor HTTP local com respostas prontas, no formato da documentação oficial. Não prova a qualidade nem a velocidade do modelo.
const test = require('node:test'), a = require('node:assert/strict'), http = require('http');
const m = require('../muse-motor.js');
const MOD = m.RECOMENDADOS[0].nome, ESQ = { type: 'object', properties: { alertas: { type: 'array' } } };
const lote = (n = 1, modelo = MOD) => ({ reserva: 'r' + n, pedido: { modelo, messages: [{ role: 'system', content: 'regras' }, { role: 'user', content: 'dados ' + n }], esquema: ESQ, max_tokens: 6000, esforco: 'low' } });
async function cena(t, op = {}) {
  const s = { pedidos: [], entregas: [], falhas: [], avisos: [], destinos: new Set(), lotes: op.lotes || [], ag: 1e12, esperas: [],
    versao: '0.99.0', tags: { models: [{ name: 'outro:7b', size: 4.72e9 }, { name: MOD, size: 2.012e9 }] }, show: () => ({ capabilities: ['completion', 'thinking'] }), chat: () => ({ content: '{"alertas":[]}' }), pull: [], fora: false };
  const srv = http.createServer((q, r) => { let c = ''; q.on('data', (d) => { c += d; }).on('end', async () => {
    const j = c ? JSON.parse(c) : null; s.pedidos.push([q.method + ' ' + q.url, j]);
    if (s.fora) return r.destroy();
    const manda = (st, o) => { r.writeHead(st, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (q.url === '/api/version') return manda(200, { version: s.versao });
    if (q.url === '/api/tags') return manda(200, s.tags);
    if (q.url === '/api/show') return manda(200, s.show(j.model));
    if (q.url === '/api/pull') { r.writeHead(200, { 'content-type': 'application/x-ndjson' }); for (const l of s.pull) { r.write(JSON.stringify(l).slice(0, 9)); await new Promise((k) => setTimeout(k, 2)); r.write(JSON.stringify(l).slice(9) + '\n'); if (l.status === 'success') s.tags = { models: [{ name: MOD }] }; } return r.end(); }
    const x = await s.chat(j); if (x === 'nunca') return; if (x === 'cai') return r.destroy();
    if (x.status) return manda(x.status, { error: x.error });
    manda(200, { model: j.model, done: true, done_reason: 'stop', message: { role: 'assistant', content: j.messages.length ? x.content : '' }, prompt_eval_count: 100, eval_count: 20, ...x.mais });
  }); });
  await new Promise((k) => srv.listen(0, '127.0.0.1', k)); const porta = srv.address().port;
  t.after(() => { s.m.parar(); srv.closeAllConnections(); srv.close(); });
  s.m = m.criarMotor({ memoria_gb: 32, placa: 'Placa', agora: () => s.ag, esperar: async (ms) => { s.esperas.push(ms); }, espacoLivre: async () => op.livre ?? 100e9, prazos: op.prazos,
    requisitar: (o, f) => { s.destinos.add(o.host + ':' + o.port); return http.request({ ...o, port: porta }, f); }, avisar: (x) => s.avisos.push(x),
    buscarLote: async () => s.lotes.shift() || null, entregar: async (x) => { s.entregas.push(x); return op.entregar ? op.entregar(x, s) : { ok: true }; }, escolha: op.escolha, falhar: async (x) => { s.falhas.push(x); return { ok: true }; } });
  s.chats = () => s.pedidos.filter((p) => p[0] === 'POST /api/chat' && p[1].messages.length).map((p) => p[1]);
  return s;
}
test('desligado por padrão: não pede lote nem carrega nada', async (t) => {
  const s = await cena(t, { lotes: [lote()] }); a.equal(s.m.situacao().ligado, false); await s.m.ronda(); a.equal(s.pedidos.length, 0); a.equal(s.lotes.length, 1);
});
test('caminho feliz: um por vez, corpo do pedido certo e só 127.0.0.1:11434', async (t) => {
  let junto = 0, maior = 0; const s = await cena(t, { lotes: [lote(1), lote(2)] });
  s.chat = async () => { maior = Math.max(maior, ++junto); await new Promise((k) => setTimeout(k, 5)); junto--; return { content: '{"alertas":[]}' }; };
  s.m.ligar(true); await Promise.all([s.m.ronda(), s.m.ronda(), s.m.testar()]);
  a.equal(maior, 1); a.deepEqual([...s.destinos], ['127.0.0.1:11434']); a.deepEqual(s.entregas.map((e) => e.reserva), ['r1', 'r2']);
  const [c] = s.chats(); a.deepEqual({ ...c, messages: 0 }, { model: MOD, messages: 0, stream: false, keep_alive: '30m', format: ESQ, think: false, truncate: false, shift: false, options: { num_ctx: 8192, num_predict: 1500, temperature: 0 } });
  a.deepEqual({ ...s.entregas[0], ms: 0 }, { reserva: 'r1', texto: '{"alertas":[]}', tin: 100, tout: 20, ms: 0, tentativa: 1 });
  const antes = s.pedidos.find((p) => p[0] === 'POST /api/chat')[1]; a.deepEqual([antes.messages, antes.options.num_ctx], [[], 8192], 'carrega antes, com o mesmo contexto');
  const f = s.m.situacao(); a.deepEqual([f.ollama, f.versao, f.modelo, f.ocupado, f.erro, f.memoria_gb], [true, '0.99.0', true, false, null, 32]); a.ok(s.avisos.some((x) => x.ocupado));
});
test('lista só o que roda aqui: sem nuvem, sem barra, sem modelo que não conversa; com o tamanho', () => {
  const l = (x) => m.listarModelos({ models: [x] }).map((y) => y.nome);
  for (const name of ['gpt-oss:20b-cloud', 'x:Cloud', 'alguem/qwen:2b', 'hf.co/a/b:Q4', '', '../x', null, 5]) a.deepEqual(l({ name }), [], String(name));
  a.deepEqual(l({ name: 'copia:1', remote_host: 'https://ollama.com' }), []); a.deepEqual(l({ name: 'copia:1', remote_model: 'x' }), []); a.deepEqual(l({ name: 'nomic-embed-text:latest', capabilities: ['embedding'] }), []);
  a.deepEqual(m.listarModelos({ models: [{ name: 'qwen3.5:4b', size: 2012012915, capabilities: ['completion'] }, { model: 'granite4.2:3b' }] }), [{ nome: 'qwen3.5:4b', gb: 2 }, { nome: 'granite4.2:3b', gb: null }]); a.deepEqual(m.listarModelos(null), []);
});
test('usa o modelo do lote, só se estiver instalado; senão "modelo" com o nome, sem baixar nada', async (t) => {
  const s = await cena(t, { lotes: [lote(1, 'outro:7b')] }); s.m.ligar(true); await s.m.ronda(); a.ok(s.chats().every((c) => c.model === 'outro:7b')); a.equal(s.entregas.length, 1);
  a.deepEqual([s.m.situacao().modelo_nome, s.m.situacao().modelos, s.m.situacao().recomendado], ['outro:7b', [{ nome: 'outro:7b', gb: 4.7 }, { nome: MOD, gb: 2 }], { nome: MOD, gb: 3.3 }]);
  for (const x of ['falta:1', 'gpt-oss:20b-cloud', 'a/b', null]) { const f = await cena(t, { lotes: [lote(1, x), lote(2)] }); if (x === 'gpt-oss:20b-cloud') f.tags.models.push({ name: x }); f.m.ligar(true); await f.m.ronda(); a.deepEqual(f.falhas, [{ reserva: 'r1', codigo: 'modelo' }]); a.equal(f.pedidos.some((p) => /chat|pull|show/.test(p[0])), false); a.equal(f.lotes.length, 1); if (x === 'falta:1') a.match(f.m.situacao().mensagem, /falta:1 não está instalado.*Escolha outro/); }
  const n = await cena(t, { lotes: [lote()] }); n.show = () => ({ remote_host: 'https://ollama.com' }); n.m.ligar(true); await n.m.ronda(); a.equal(n.chats().length, 0, 'apelido local de modelo da nuvem não recebe a mensagem'); a.equal(n.falhas[0].codigo, 'modelo');
  const d = await cena(t, { lotes: [] }); d.tags = { models: [] }; d.m.ligar(true); await d.m.ronda(); a.match(d.m.situacao().mensagem, /qwen3\.5:4b não está instalado.*Baixar \(3,3 GB\)/);
});
test('quando a tela diz o modelo e ele falta, nem reserva a mensagem; instalado ou trocado, volta na hora', async (t) => {
  let e = 'falta:1'; const s = await cena(t, { lotes: [lote(1, 'falta:1')], escolha: async () => e }); s.m.ligar(true); await s.m.ronda(); a.equal(s.lotes.length, 1); a.equal(s.m.situacao().erro, 'modelo'); a.equal(s.falhas.length, 0);
  s.tags.models.push({ name: 'falta:1' }); await s.m.ronda(); a.equal(s.entregas.length, 1); a.equal(s.m.situacao().erro, null);
  // Sem a tela dizer: descansa depois de devolver o lote, e volta assim que o modelo aparece
  const n = await cena(t, { lotes: [lote(1, 'falta:1'), lote(2, 'falta:1')] }); n.m.ligar(true); await n.m.ronda(); n.ag += 60e3; await n.m.ronda(); a.equal(n.lotes.length, 1); n.tags.models.push({ name: 'falta:1' }); await n.m.ronda(); a.equal(n.entregas.length, 1);
});
test('raciocínio conforme o modelo: desligado se ele tem, ausente se não tem, baixo só na família MUSE', async (t) => {
  for (const [nome, caps, think, prev] of [['a:1', ['thinking'], false, 1500], ['a:1', ['completion'], undefined, 1500], ['a:1', undefined, undefined, 1500], ['muse-glimmer-1.5:30b', ['thinking'], 'low', 6000]]) {
    const s = await cena(t, { lotes: [lote(1, nome)] }); s.tags = { models: [{ name: nome }] }; s.show = () => ({ capabilities: caps }); s.m.ligar(true); await s.m.ronda(); const [c] = s.chats(); a.deepEqual([c.think, c.options.num_predict], [think, prev]); }
});
test('Ollama fechado: não pega lote; quando volta, processa', async (t) => {
  const s = await cena(t, { lotes: [lote()] }); s.fora = true; s.m.ligar(true); await s.m.ronda(); a.equal(s.m.situacao().erro, 'fora'); a.match(s.m.situacao().mensagem, /Ollama/); a.equal(s.lotes.length, 1);
  s.fora = false; await s.m.ronda(); a.equal(s.entregas.length, 1); a.equal(s.m.situacao().erro, null);
});
test('resposta ruim: uma correção e para', async (t) => {
  const s = await cena(t, { lotes: [lote()], entregar: (x) => x.tentativa === 1 ? { ok: true, corrigir: { ...lote().pedido, messages: [...lote().pedido.messages, { role: 'assistant', content: 'x' }, { role: 'user', content: 'refaça' }] } } : { ok: true } });
  s.m.ligar(true); await s.m.ronda(); a.deepEqual(s.entregas.map((e) => [e.tentativa, e.tin]), [[1, 100], [2, 200]]); a.equal(s.chats()[1].messages.length, 4); a.equal(s.chats()[1].options.num_predict, 3000, 'mais folga na correção'); a.equal(s.falhas.length, 0);
  const n = await cena(t, { lotes: [lote()], entregar: () => ({ ok: true, corrigir: lote().pedido }) }); n.m.ligar(true); await n.m.ronda(); a.equal(n.entregas.length, 2); a.equal(n.falhas[0].codigo, 'erro');
});
test('erros do Ollama viram sinal claro e devolvem o lote', async (t) => {
  for (const [x, cod] of [[{ status: 500, error: 'model requires more system memory (24.1 GiB) than is available (9.8 GiB)' }, 'memoria'], [{ status: 500, error: 'llama runner process has terminated: signal: killed' }, 'memoria'], [{ status: 404, error: "model 'x' not found" }, 'modelo'], ['cai', 'fora'], [{ status: 400, error: 'x' }, 'erro'], [{ content: 'x', mais: { remote_host: 'https://ollama.com' } }, 'erro'], [{ content: 'x', mais: { done: false } }, 'erro']]) {
    const s = await cena(t, { lotes: [lote(1), lote(2)] }); s.chat = () => x; s.m.ligar(true); await s.m.ronda();
    a.deepEqual(s.falhas, [{ reserva: 'r1', codigo: cod }]); a.equal(s.m.situacao().erro, cod); a.equal(s.lotes.length, 1, 'descansa antes do próximo'); a.equal(s.entregas.length, 0);
    await s.m.ronda(); a.equal(s.lotes.length, 1); if (cod === 'memoria') { a.match(s.m.situacao().mensagem, /memória/); s.ag += 29 * 60e3; await s.m.ronda(); a.equal(s.lotes.length, 1); }
    s.ag += 2 * 60e3; s.chat = () => ({ content: '{}' }); await s.m.ronda(); a.equal(s.entregas.length, 1); a.equal(s.m.situacao().erro, null);
  }
});
test('primeira carga lenta é esperada; se passar do prazo próprio, avisa "tempo" antes de a reserva vencer', async (t) => {
  a.ok(m.PRAZO_LOTE < 20 * 60e3);
  const s = await cena(t, { lotes: [lote()], prazos: { carga: 2000, lote: 3000 } }); s.chat = async (j) => { if (!j.messages.length) await new Promise((k) => setTimeout(k, 300)); return { content: '{}' }; }; s.m.ligar(true); await s.m.ronda(); a.equal(s.entregas.length, 1);
  const n = await cena(t, { lotes: [lote()], prazos: { carga: 50, lote: 100 } }); n.chat = () => 'nunca'; n.m.ligar(true); await n.m.ronda(); a.equal(n.falhas[0].codigo, 'tempo');
});
test('página ou rede falha na entrega: insiste com a mesma resposta; reserva perdida não insiste', async (t) => {
  let n = 0; const s = await cena(t, { lotes: [lote()], entregar: () => { n++; if (n === 1) throw new Error('rede'); return n === 2 ? { ok: false } : { ok: true }; } }); s.m.ligar(true); await s.m.ronda();
  a.deepEqual(s.esperas, [5000, 15000]); a.equal(s.chats().length, 1); a.equal(s.m.situacao().erro, null);
  const p = await cena(t, { lotes: [lote()], entregar: () => ({ ok: false, codigo: 'reserva' }) }); p.m.ligar(true); await p.m.ronda(); a.equal(p.entregas.length, 1);
  const f = await cena(t, { lotes: [lote()], entregar: () => null }); f.m.ligar(true); await f.m.ronda(); a.equal(f.entregas.length, 4); a.equal(f.m.situacao().erro, 'sistema'); a.equal(f.falhas.length, 0);
});
test('desligar no meio interrompe o Ollama e devolve o lote', async (t) => {
  const s = await cena(t, { lotes: [lote(), lote(2)] }); s.chat = (j) => j.messages.length ? 'nunca' : { content: '' }; s.m.ligar(true); const r = s.m.ronda();
  while (!s.chats().length) await new Promise((k) => setTimeout(k, 5)); s.m.ligar(false); await r;
  a.deepEqual(s.falhas, [{ reserva: 'r1', codigo: 'fora' }]); a.equal(s.lotes.length, 1); a.deepEqual([s.m.situacao().ligado, s.m.situacao().ocupado, s.m.situacao().erro], [false, false, null]);
});
test('pedido estranho não vai para o Ollama', async (t) => {
  for (const pedido of [null, {}, { messages: [] }, { messages: [{ role: 'tool', content: 'x' }], esquema: ESQ }, { messages: [{ role: 'user', content: 'x'.repeat(400001) }], esquema: ESQ }]) {
    const s = await cena(t, { lotes: [{ reserva: 'r1', pedido }] }); s.m.ligar(true); await s.m.ronda(); a.equal(s.chats().length, 0); a.equal(s.falhas[0].codigo, 'erro'); }
  a.equal(m.calcularContexto([{ content: 'x'.repeat(17500) }], 1500), 8192); a.equal(m.calcularContexto([{ content: 'x'.repeat(17500) }], 6000), 16384); a.equal(m.calcularContexto([{ content: 'x'.repeat(40000) }], 6000), 32768); a.equal(m.calcularContexto([{ content: 'x'.repeat(4e5) }], 6000), 32768);
});
test('baixar: confere o disco, mostra o progresso sem voltar e continua desligado', async (t) => {
  const s = await cena(t); s.tags = { models: [] }; s.pull = [{ status: 'pulling manifest' }, { status: 'pulling a', digest: 'a', total: 1e6, completed: 1e6 }, { status: 'pulling b', digest: 'b', total: 3.3e9 }, { status: 'pulling b', digest: 'b', total: 3.3e9, completed: 1.66e9 }, { status: 'verifying sha256 digest' }, { status: 'success' }];
  await s.m.baixar(); a.deepEqual([...new Set(s.avisos.map((x) => x.baixando))], [null, 0, 50, 100]); a.deepEqual([s.m.situacao().modelo, s.m.situacao().ligado, s.m.situacao().erro], [true, false, null]);
  a.deepEqual(s.pedidos.find((p) => p[0] === 'POST /api/pull')[1], { model: MOD, stream: true }); a.deepEqual([...s.destinos], ['127.0.0.1:11434']);
  const d = await cena(t, { livre: 5.6e9 }); d.tags = { models: [] }; await d.m.baixar(); a.equal(d.m.situacao().erro, 'disco'); a.match(d.m.situacao().mensagem, /6,3 GB/); a.ok(!d.pedidos.some((p) => /pull/.test(p[0])));
  for (const [linhas, cod] of [[[{ status: 'pulling manifest' }], 'baixa'], [[{ error: 'pull model manifest: 412: requires a newer version of Ollama' }], 'versao'], [[{ error: 'write: no space left on device' }], 'disco']]) { const f = await cena(t); f.tags = { models: [] }; f.pull = linhas; await f.m.baixar(); a.equal(f.m.situacao().erro, cod); a.equal(f.m.situacao().baixando, null); }
});
test('testar funciona desligado e diz o tempo', async (t) => {
  const s = await cena(t, { lotes: [lote()] }); s.chat = () => ({ content: '{"ok":true}' }); await s.m.testar(); a.deepEqual([s.m.situacao().erro, s.m.situacao().ultimo_ms, s.lotes.length], [null, 0, 1]);
  await s.m.testar('outro:7b'); a.equal(s.chats().at(-1).model, 'outro:7b'); await s.m.testar('x-cloud'); a.equal(s.chats().at(-1).model, 'outro:7b'); await s.m.testar('falta:1'); a.equal(s.m.situacao().erro, 'modelo'); await s.m.testar(MOD);
  s.chat = () => ({ content: 'talvez' }); await s.m.testar(); a.equal(s.m.situacao().erro, 'erro'); s.fora = true; await s.m.testar(); a.equal(s.m.situacao().erro, 'fora');
});
test('ritmo: uma consulta por minuto sem trabalho; 20 s com mensagem nova ou fila andando', async (t) => {
  const s = await cena(t); s.m.ligar(true); await s.m.ronda(); a.equal(s.m.proximaRonda(), 60e3);
  s.m.chegouMensagem(); a.equal(s.m.proximaRonda(), 20e3); s.ag += 2 * 60e3; a.equal(s.m.proximaRonda(), 60e3);
  s.lotes.push(lote()); await s.m.ronda(); a.equal(s.m.proximaRonda(), 20e3);
});
test('página recarregada recebe a situação na hora, mesmo no meio de uma análise', async (t) => {
  const s = await cena(t, { lotes: [lote()] }); let solta; s.chat = (j) => j.messages.length ? new Promise((k) => { solta = () => k({ content: '{}' }); }) : { content: '' };
  s.m.ligar(true); const r = s.m.ronda(); while (!solta) await new Promise((k) => setTimeout(k, 5));
  const n = s.avisos.length; s.m.reenviar(); a.equal(s.avisos.length, n + 1); a.equal(s.avisos.at(-1).ocupado, true); solta(); await r;
});
test('sistema desligou a leitura: não insiste com a mesma resposta', async (t) => {
  const s = await cena(t, { lotes: [lote()], entregar: () => ({ ok: false, codigo: 'desligada' }) }); s.m.ligar(true); await s.m.ronda(); a.equal(s.entregas.length, 1); a.equal(s.m.situacao().erro, null);
});
test('trocar de modelo zera o tempo do último teste; conferir de novo sem trocar, não', async (t) => {
  let e = MOD; const s = await cena(t, { escolha: async () => e }); s.chat = () => { s.ag += 1234; return { content: '{"ok":true}' }; }; await s.m.testar();
  const ms = s.m.situacao().ultimo_ms; a.ok(ms > 0); await s.m.conferir(); a.equal(s.m.situacao().ultimo_ms, ms); e = 'outro:7b'; await s.m.conferir(); a.deepEqual([s.m.situacao().modelo_nome, s.m.situacao().ultimo_ms], ['outro:7b', null]);
});
