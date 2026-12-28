// Abre o main.js com um Electron de mentira: prova a ligação entre as peças, não a janela de verdade nem o WhatsApp de verdade.
const test = require('node:test'), a = require('node:assert/strict'), Module = require('module'), fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm'), { EventEmitter } = require('events');
const coleta = require('../muse-coletor.js');
async function abrirPrograma(t, pagina = () => null) {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: Date.parse('2026-12-23T12:00:00Z') });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gt-main-')), http = require('http'); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  t.mock.method(http, 'request', (o) => { a.equal(o.host, '127.0.0.1'); const r = new EventEmitter(); r.end = () => process.nextTick(() => r.emit('error', new Error('fechado'))); r.destroy = () => {}; return r; });
  const vazio = () => new Proxy(function () {}, { get: (_, k) => k === 'then' ? undefined : vazio(), apply: () => vazio(), construct: () => vazio() });
  const s = { dir, perguntas: [], codigos: [], janelas: [], avisos: [], menus: [], resposta: 1, sonda: null };
  class Janela extends EventEmitter {
    constructor(op) {
      super(); s.janelas.push(this); Object.assign(this, { op, codigos: [], usos: new Set(), cargas: [], visivel: op.show !== false });
      const wc = Object.assign(new EventEmitter(), { session: { setPermissionRequestHandler() {} }, setUserAgent() {}, setBackgroundThrottling() {}, isCrashed: () => false, setWindowOpenHandler: (f) => { this.abrir = f; }, getURL: () => this.url || '',
        executeJavaScript: async (c) => { this.codigos.push(c); if (this === s.janelas[0]) { s.codigos.push(c); return pagina(c); } return c === coleta.SONDA ? s.sonda : null; } });
      this.cru = wc; this.wc = new Proxy(wc, { get: (o, k) => { this.usos.add(k); return Reflect.get(o, k); } });
    }
    get webContents() { return this.wc; } loadURL(u) { this.url = u; this.cargas.push(u); return Promise.resolve(); } isDestroyed() { return false; } isMinimized() { return false; } getBounds() { return { x: 0, y: 0, width: 1400, height: 900 }; }
    show() { this.visivel = true; } hide() { this.visivel = false; } focus() {} destroy() {} setIcon() {}
  }
  const app = Object.assign(new EventEmitter(), { requestSingleInstanceLock: () => true, setAppUserModelId() {}, getVersion: () => '1.8.0', whenReady: () => Promise.resolve(), getLoginItemSettings: () => ({ openAtLogin: true }), getPath: () => dir, getGPUInfo: async () => ({}), quit() {} });
  class Notification extends EventEmitter { constructor(o) { super(); s.avisos.push(o); } show() {} }
  const electron = { app, BrowserWindow: Janela, Notification, shell: {}, Menu: { setApplicationMenu() {}, buildFromTemplate: (l) => { s.menus.push(l); return l; } }, Tray: vazio(), nativeImage: vazio(), safeStorage: { isEncryptionAvailable: () => false }, dialog: { showMessageBox: async (_w, o) => { s.perguntas.push(o); return { response: s.resposta }; } } };
  const original = Module._load; Module._load = function (n, ...r) { return n === 'electron' ? electron : original.call(this, n, ...r); }; t.after(() => { Module._load = original; });
  delete require.cache[require.resolve('../main.js')]; require('../main.js');
  s.passar = async () => { for (let i = 0; i < 30; i++) await new Promise((k) => setImmediate(k)); };
  s.tempo = async (ms) => { for (; ms > 0; ms -= 5e3) { t.mock.timers.tick(5e3); await s.passar(); } };
  s.link = async (acao) => { s.janelas[0].abrir({ url: 'https://muse-coletor.painel/?acao=' + acao }); await s.passar(); };
  s.ligado = (f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).ligado; } catch (_) { return null; } };
  await s.passar(); return s;
}
test('link pede confirmação antes de ligar, desligar ou testar; a página recebe a situação a cada carga', async (t) => {
  const s = await abrirPrograma(t), { link, ligado, perguntas, codigos, janelas } = s, coletor = 'muse-coletor.json', motor = 'muse-motor.json';
  for (const x of ['ligar', 'motor-ligar', 'motor-desligar', 'desligar', 'motor-testar&modelo=qwen3.5:4b']) await link(x);
  a.equal(perguntas.length, 5); a.deepEqual([ligado(coletor), ligado(motor)], [null, null], 'quem responde "Não" não muda nada');
  a.match(perguntas[0].message, /bloqueado/, 'o risco aparece antes de ligar');
  a.ok(perguntas.every((p) => p.defaultId === 1 && p.cancelId === 1)); await link('inventada'); await link('constructor'); a.equal(perguntas.length, 5);
  const item = () => s.menus.at(-1).find((i) => /coletar/.test(i.label)); item().click({ checked: true }); await s.passar(); a.equal(perguntas.length, 6, 'pelo menu também pergunta'); a.deepEqual([ligado(coletor), item().checked], [null, false]);
  s.resposta = 0; await link('ligar'); await link('motor-ligar'); a.deepEqual([ligado(coletor), ligado(motor)], [true, true]);
  codigos.length = 0; janelas[0].cru.emit('did-finish-load'); a.ok(codigos.some((c) => /GT_museMotor/.test(c)), 'na hora, sem esperar o Ollama');
  await s.passar(); await link('motor-desligar'); await link('desligar'); a.deepEqual([ligado(coletor), ligado(motor)], [false, false]);
});
const NO_AR = { online: true, painel: true, qr: false }, QR = { online: true, painel: false, qr: true };
// O que a página do sistema responderia
const sistema = (cfg, recebidos) => (c) => /GT_museConfigColetor/.test(c) ? cfg : /GT_museReceber/.test(c) ? (recebidos.push(...JSON.parse(c.slice(c.indexOf('(') + 1, -1))), { ok: true }) : /GT_museSinal/.test(c) ? true : null;
test('só leitura: na janela do WhatsApp o programa não envia, não abre conversa e não marca como lida', async (t) => {
  const recebidos = [], s = await abrirPrograma(t, sistema({ ativo: true, modo: 'escolhidas', ligadas: ['grupo aurora'], bloqueadas: [], conta: 'o' }, recebidos));
  s.resposta = 0; s.sonda = NO_AR; await s.link('ligar'); const w = s.janelas[1]; a.equal(s.janelas.length, 2, 'uma janela só, sem segunda sessão'); a.equal(w.op.webPreferences.partition, 'persist:whatsapp'); a.equal(w.visivel, false);
  w.cru.emit('dom-ready'); await s.tempo(5e3);
  // A página do WhatsApp aqui é de mentira e anota qualquer toque que não seja procurar um elemento
  const toques = [], linhas = [], mostradas = [], anota = (nome) => new Proxy(function () {}, { get: (_, k) => { toques.push(nome + '.' + String(k)); return undefined; }, set: (_, k) => { toques.push(nome + '.' + String(k) + '='); return true; }, apply: () => { toques.push(nome + '()'); } });
  const Notification = class { constructor(titulo, o) { mostradas.push([titulo, o]); } }; Notification.permission = 'granted';
  const janela = { Notification, console: { log: (x) => linhas.push(x) }, navigator: new Proxy({}, { get: (_, k) => { if (k !== 'onLine') toques.push('navigator.' + String(k)); return true; } }),
    document: new Proxy({}, { get: (_, k) => k === 'querySelector' ? () => anota('elemento') : void toques.push('document.' + String(k)), set: (_, k) => { toques.push('document.' + String(k) + '='); return true; } }) };
  for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'indexedDB', 'localStorage', 'sessionStorage', 'dispatchEvent', 'open', 'require', 'Store', 'webpackChunkwhatsapp_web_client', 'setTimeout', 'setInterval', 'MutationObserver', 'KeyboardEvent', 'MouseEvent']) janela[k] = anota(k);
  janela.window = janela; vm.createContext(janela); const antes = Object.keys(janela);
  for (const c of new Set(w.codigos)) vm.runInContext(c, janela);
  const aviso = { body: 'Ana: o alvará venceu', tag: '123456@g.us' }; new janela.Notification('Grupo Aurora', aviso); new janela.Notification('Família', { body: 'particular' });
  a.deepEqual(toques, []); a.deepEqual(Object.keys(janela).filter((k) => !antes.includes(k)).sort(), ['__gtMen', '__gtMuse']); a.equal(mostradas[0][1], aviso, 'a notificação segue igual para a pessoa');
  for (const l of linhas) w.cru.emit('console-message', {}, 1, l); await s.tempo(3 * 60e3);
  a.deepEqual(recebidos.map((i) => [i.titulo, i.autor, i.texto]), [['Grupo Aurora', 'Ana', 'o alvará venceu']], 'só a conversa escolhida');
  // Nada de teclado, mouse, depurador ou leitura da sessão: só estes usos da janela
  const pode = ['setUserAgent', 'session', 'setWindowOpenHandler', 'on', 'executeJavaScript', 'getURL', 'isCrashed', 'setBackgroundThrottling']; a.deepEqual([...w.usos].filter((k) => !pode.includes(k) && !String(k).startsWith('_events')), []);
  a.equal(w.codigos.filter((c) => c !== coleta.SONDA && !/^void\(window\.__gtMuse=/.test(c)).length, 1, 'além da sonda e do segredo, só o vigia das notificações'); a.deepEqual(w.cargas, ['https://web.whatsapp.com/']); a.equal(w.visivel, false);
  // A pessoa abriu uma conversa e fechou a janela: volta à tela inicial, para nada ficar aberto por trás
  await s.link('abrir'); a.equal(w.visivel, true); w.emit('close', { preventDefault() {} }); a.deepEqual([w.visivel, w.cargas.length], [false, 2]);
});
test('caiu e pediu o QR Code: a página sabe desde quando, sai um aviso e as recargas param', async (t) => {
  const s = await abrirPrograma(t, sistema({ ativo: true, modo: 'todas', ligadas: [], bloqueadas: [], conta: 'o' }, [])), sinais = () => s.codigos.filter((c) => /GT_museSinal/.test(c)).map((c) => /GT_museSinal\((.*)\),true/.exec(c)[1].split(',').map((x) => JSON.parse(x)));
  s.resposta = 0; s.sonda = NO_AR; await s.link('ligar'); await s.tempo(5e3); a.deepEqual(sinais().at(-1), ['conectado', '2026-12-23T12:00:05.000Z']); const w = s.janelas[1];
  s.sonda = null; await s.tempo(60e3); a.deepEqual(sinais().at(-1), ['desconectado', '2026-12-23T12:01:05.000Z']); await s.tempo(2 * 60e3); a.equal(w.cargas.length, 2);
  s.sonda = QR; await s.tempo(2 * 60e3); a.deepEqual(sinais().at(-1), ['qr', '2026-12-23T12:01:05.000Z']); a.equal(s.avisos.length, 1); a.match(s.avisos[0].body, /QR Code/);
  const n = w.cargas.length; await s.tempo(30 * 60e3); w.cru.emit('render-process-gone'); await s.tempo(15 * 60e3); a.equal(w.cargas.length, n); a.equal(s.avisos.length, 1);
  s.sonda = NO_AR; await s.tempo(60e3); a.equal(sinais().at(-1)[0], 'conectado');
});
