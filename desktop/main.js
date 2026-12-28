// Gestor de Tarefas — programa para Windows.
// Abre o sistema hospedado, então toda melhoria publicada chega sozinha.
const { app, BrowserWindow, shell, Menu, Tray, nativeImage, dialog, safeStorage } = require('electron');
const fs = require('fs');
const http = require('http');
const { spawn } = require('child_process');
const os = require('os');
const path = require('path');
const { randomBytes } = require('crypto');
const coleta = require('./muse-coletor.js');
const { criarMotor, RECOMENDADOS, FOLGA_GB } = require('./muse-motor.js');
const URL_SISTEMA = 'https://pazzolline-ai.github.io/gestor-tarefas/';
const HOST = new URL(URL_SISTEMA).host;
const PERMITIDOS = [HOST, 'nhrbbsgmipkwqeqqkgjj.supabase.co', 'cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

if (!app.requestSingleInstanceLock()) { app.quit(); }
app.userAgentFallback = app.userAgentFallback + ' GestorPC/' + app.getVersion();
let win, tray, saindo = false;
const ICONE = () => nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png'));
function criar() {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 380, minHeight: 500,
    title: 'Gestor de Tarefas', backgroundColor: '#0e1014', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true }
  });
  Menu.setApplicationMenu(null);
  win.loadURL(URL_SISTEMA);
  // Links externos (WhatsApp, mapas, e-mail) abrem no navegador padrão
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\/web\.whatsapp\.com/.test(url)) { abrirWhats(); return { action: 'deny' }; } if (/^https:\/\/waspeed\.painel\//.test(url)) { abrirWaspeed(); return { action: 'deny' }; } if (/^https:\/\/muse\.painel\//.test(url)) { abrirMuse(); return { action: 'deny' }; } if (/^https:\/\/navegador\.painel\//.test(url)) { let u = ''; try { u = new URL(url).searchParams.get('u') || ''; } catch (_) {} abrirNavegador(u); return { action: 'deny' }; } if (/^https:\/\/muse-coletor\.painel\//.test(url)) { acaoColetor(url); return { action: 'deny' }; } if (/^(https?:|mailto:|webcal:)/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => {
    try { const h = new URL(url).host; if (h && h !== HOST) { e.preventDefault(); if (/^(https?:|mailto:|webcal:)/.test(url)) shell.openExternal(url); } } catch (_) {}
  });
  // Fechar no X deixa o programa na bandeja (perto do relógio) para os avisos continuarem chegando
  win.on('close', (e) => { if (!saindo) { e.preventDefault(); win.hide(); } });
  // Nome e logo escolhidos no sistema viram o título e o ícone da janela
  win.webContents.on('page-favicon-updated', (_e, urls) => {
    const u = (urls || [])[0]; if (!u || !u.startsWith('data:image/')) { win.setIcon(ICONE()); if (tray) tray.setImage(ICONE().resize({ width: 16, height: 16 })); return; }
    const img = nativeImage.createFromDataURL(u); if (img.isEmpty()) return;
    win.setIcon(img); if (tray) tray.setImage(img.resize({ width: 16, height: 16 }));
  });
  win.on('page-title-updated', (_e, t) => { if (tray) tray.setToolTip(t); });
  win.webContents.on('did-finish-load', () => { if (motor) { motor.reenviar(); motor.conferir(); motor.chegouMensagem(); marcarRonda(); } });
  win.webContents.on('did-fail-load', (_e, code) => { if (code !== -3) win.loadFile(path.join(__dirname, 'offline.html')); });
  win.webContents.session.setPermissionRequestHandler((wc, perm, cb) => cb(['notifications', 'clipboard-sanitized-write'].includes(perm)));
  win.webContents.on('before-input-event', (e, i) => {
    if ((i.control && i.key.toLowerCase() === 'r') || i.key === 'F5') { win.webContents.reloadIgnoringCache(); e.preventDefault(); }
    if (i.control && i.shift && i.key.toLowerCase() === 'i') e.preventDefault();
  });
}

// WhatsApp Web dentro do programa: conecta pelo QR code uma vez e a sessão fica salva
let whats = null, whatsVisto = false;
const UA_CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + process.versions.chrome + ' Safari/537.36';
function abrirWhats() {
  if (!whats || whats.isDestroyed()) criarWhats(false);
  else if (whats.webContents.isCrashed()) whats.loadURL('https://web.whatsapp.com/', { userAgent: UA_CHROME }).catch(() => {});
  whatsVisto = true; if (whats.isMinimized()) whats.restore(); whats.show(); whats.focus();
}
function criarWhats(oculta) {
  whatsVisto = !oculta;
  const b = win ? win.getBounds() : { x: 80, y: 40, width: 1400, height: 900 };
  whats = new BrowserWindow({
    width: Math.min(1100, b.width), height: b.height, x: b.x + Math.max(0, b.width - 1100), y: b.y,
    title: 'WhatsApp', show: !oculta, backgroundColor: '#111b21', autoHideMenuBar: true, icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { partition: 'persist:whatsapp', contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true, backgroundThrottling: !museLigado }
  });
  whats.webContents.setUserAgent(UA_CHROME);
  whats.webContents.session.setPermissionRequestHandler((wc, perm, cb) => cb(['notifications', 'media', 'clipboard-sanitized-write', 'fullscreen'].includes(perm)));
  whats.webContents.setWindowOpenHandler(({ url }) => { if (/^(https?:|mailto:)/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  whats.on('close', (e) => {
    if (saindo) return;
    e.preventDefault(); whats.hide();
    // Sem o freio de segundo plano a página se considera visível mesmo escondida: volta à tela inicial para nenhuma conversa ficar aberta
    if (museLigado && conexao.estado === 'conectado') { conexao.abrindo(); whats.loadURL('https://web.whatsapp.com/', { userAgent: UA_CHROME }).catch(() => {}); }
  });
  // Esta janela só mostra o WhatsApp: qualquer outro endereço abre no navegador padrão
  whats.webContents.on('will-navigate', (e, url) => { if (coleta.siteCerto(url)) return; e.preventDefault(); if (/^(https?:|mailto:)/.test(url)) shell.openExternal(url); });
  whats.webContents.on('will-redirect', (e, url, _i, principal) => { if (principal && !coleta.siteCerto(url)) e.preventDefault(); });
  whats.webContents.on('render-process-gone', caiuWhats);
  whats.webContents.on('did-fail-load', (_e, code, _d, _u, principal) => { if (principal && code !== -3) caiuWhats(); });
  whats.loadURL('https://web.whatsapp.com/', { userAgent: UA_CHROME });
  whats.webContents.on('dom-ready', () => { whats.webContents.executeJavaScript(VIGIA_MENCAO).catch(() => {}); armarMuse(); });
  whats.webContents.on('console-message', (e, _lv, msg) => { const t = typeof msg === 'string' ? msg : (e && e.message) || ''; if (t.startsWith('__GTMENCAO__')) { try { mencaoParaTarefa(JSON.parse(t.slice(12))); } catch (_) {} } else if (t.startsWith(coleta.PREFIXO)) captarMuse(t); });
}

// Muse (agente de IA da Meta) dentro do programa: entra uma vez com a conta Meta e o login fica salvo
let muse = null;
const MUSE_HOSTS = /(^|\.)(muse\.ai|meta\.com|facebook\.com|instagram\.com|fbcdn\.net|whatsapp\.com|accountscenter\.meta\.com)$/;
function abrirMuse() {
  if (muse && !muse.isDestroyed()) { if (muse.isMinimized()) muse.restore(); muse.show(); muse.focus(); return; }
  const b = win ? win.getBounds() : { x: 80, y: 40, width: 1400, height: 900 };
  const w = Math.min(560, b.width);
  const opts = { partition: 'persist:muse', contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true };
  muse = new BrowserWindow({ width: w, height: b.height, x: b.x + Math.max(0, b.width - w), y: b.y,
    title: 'Muse', backgroundColor: '#0e1014', autoHideMenuBar: true, icon: path.join(__dirname, 'build', 'icon.png'), webPreferences: opts });
  muse.webContents.setUserAgent(UA_CHROME);
  muse.webContents.session.setPermissionRequestHandler((wc, perm, cb) => cb(['notifications', 'media', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen'].includes(perm)));
  // Login da Meta pode abrir janelinha: fica na mesma sessão; o resto abre no navegador padrão
  muse.webContents.setWindowOpenHandler(({ url }) => {
    try { if (MUSE_HOSTS.test(new URL(url).host)) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: opts } }; } catch (_) {}
    if (/^(https?:|mailto:)/.test(url)) shell.openExternal(url); return { action: 'deny' };
  });
  muse.on('close', (e) => { if (!saindo) { e.preventDefault(); muse.hide(); } });
  muse.loadURL('https://muse.ai/', { userAgent: UA_CHROME });
}

// Navegador dentro do programa: abas, endereço, voltar/avançar; logins ficam salvos
let nav = null;
function abrirNavegador(u) {
  if (nav && !nav.isDestroyed()) { if (u) nav.webContents.executeJavaScript('nova(' + JSON.stringify(String(u)) + ')').catch(() => {}); if (nav.isMinimized()) nav.restore(); nav.show(); nav.focus(); return; }
  const b = win ? win.getBounds() : { x: 80, y: 40, width: 1400, height: 900 };
  nav = new BrowserWindow({ width: b.width, height: b.height, x: b.x, y: b.y, title: 'Navegador', backgroundColor: '#0e1014', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: true, spellcheck: true } });
  nav.loadFile(path.join(__dirname, 'navegador.html'), u ? { query: { u: String(u) } } : undefined);
  nav.on('close', (e) => { if (!saindo) { e.preventDefault(); nav.hide(); } });
}
app.on('web-contents-created', (_e, wc) => {
  if (wc.getType() !== 'webview') return;
  wc.setUserAgent(UA_CHROME);
  wc.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url) && nav && !nav.isDestroyed()) nav.webContents.executeJavaScript('nova(' + JSON.stringify(url) + ')').catch(() => {}); else if (/^(mailto:|webcal:)/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  wc.session.setPermissionRequestHandler((w, perm, cb) => cb(['notifications', 'media', 'clipboard-sanitized-write', 'fullscreen'].includes(perm)));
});
// Marcaram você num grupo? A notificação do WhatsApp é lida e vira tarefa no sistema
const VIGIA_MENCAO = `(()=>{if(window.__gtMen)return;window.__gtMen=1;const RX=/@\\u2068?\\s?(lucas|voc[eê]|you\\b|pazz)/i;const buf={};
 const cap=(t,o)=>{try{const b=String((o&&o.body)||'');const k=String(t||'');if(!b)return;if(window.__gtMuse)console.log('__GTMUSE__'+window.__gtMuse+JSON.stringify({titulo:k.slice(0,1000),corpo:b.slice(0,8000),tag:String((o&&o.tag)||'').slice(0,100)}));(buf[k]=buf[k]||[]).push(b);if(buf[k].length>20)buf[k].shift();if(RX.test(b))console.log('__GTMENCAO__'+JSON.stringify({chat:k,msg:b,ctx:buf[k].slice(-15)}))}catch(e){}};
 const N=window.Notification;if(N){const W=function(t,o){cap(t,o);return new N(t,o)};W.prototype=N.prototype;Object.defineProperty(W,'permission',{get:()=>N.permission});W.requestPermission=(...a)=>N.requestPermission(...a);window.Notification=W}
 if(window.ServiceWorkerRegistration){const sp=ServiceWorkerRegistration.prototype.showNotification;ServiceWorkerRegistration.prototype.showNotification=function(t,o){cap(t,o);return sp.call(this,t,o)}}})()`;
const vistos = new Map();
function mencaoParaTarefa(o) {
  const k = (o.chat || '') + '|' + (o.msg || ''); const ag = Date.now();
  for (const [x, t] of vistos) if (ag - t > 15 * 60e3) vistos.delete(x);
  if (vistos.has(k)) return; vistos.set(k, ag);
  if (!win || win.isDestroyed()) return;
  win.webContents.executeJavaScript('window.GT_mencaoWhats?window.GT_mencaoWhats(' + JSON.stringify(o) + '):false').then((tit) => {
    if (tit) { try { const { Notification } = require('electron'); new Notification({ title: 'Tarefa criada do WhatsApp', body: String(tit) + ' · ' + (o.chat || '') }).show(); } catch (_) {} }
  }).catch(() => {});
}

// MUSE Central: repassa ao sistema as notificações das conversas autorizadas. Só lê; não envia, não clica, não marca como lida.
// Limite conhecido: o WhatsApp não notifica conversa silenciada, nem a que está aberta com a janela em foco; essas não são coletadas.
let coletor = null, museLigado = false, museSegredo = '', museTempo = null;
const arqMuse = (n) => path.join(app.getPath('userData'), n);
// Sem cofre do sistema para cifrar, a fila fica só na memória
const temCofre = () => safeStorage.isEncryptionAvailable() && !(process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text');
function lerFila() { try { return temCofre() ? safeStorage.decryptString(fs.readFileSync(arqMuse('muse-fila.bin'))) : ''; } catch (_) { return ''; } }
function gravarFila(t) {
  const f = arqMuse('muse-fila.bin');
  if (!t || !temCofre()) { fs.rmSync(f, { force: true }); return; }
  fs.writeFileSync(f + '.tmp', safeStorage.encryptString(t)); fs.renameSync(f + '.tmp', f);
}
// Fala com a página do sistema, e só com ela
function naPagina(codigo, ms = 60e3) {
  const u = win && !win.isDestroyed() ? win.webContents.getURL().split(/[?#]/)[0].replace(/index\.html$/, '') : '';
  if (u !== URL_SISTEMA) return Promise.reject(new Error('sistema fechado'));
  let t; return Promise.race([win.webContents.executeJavaScript(codigo), new Promise((_, n) => { t = setTimeout(() => n(new Error('sem resposta')), ms); })]).finally(() => clearTimeout(t));
}
function iniciarColetor() {
  coletor = coleta.criarColetor({
    ler: lerFila, gravar: gravarFila,
    enviar: async (itens) => { const r = await naPagina('window.GT_museReceber(' + JSON.stringify(itens) + ')'); if (r && r.ok === true && motor) { motor.chegouMensagem(); marcarRonda(); } return r; },
    vistas: (l) => { naPagina('window.GT_museVistas&&void window.GT_museVistas(' + JSON.stringify(l) + ')').catch(() => {}); }
  });
  let salvo = false; try { salvo = JSON.parse(fs.readFileSync(arqMuse('muse-coletor.json'), 'utf8')).ligado === true; } catch (_) {}
  if (salvo) ligarColeta(true);
}
function ligarColeta(v) {
  museLigado = !!v;
  try { fs.writeFileSync(arqMuse('muse-coletor.json'), JSON.stringify({ ligado: museLigado })); } catch (_) {}
  coletor.ligar(museLigado);
  clearInterval(museTempo); museTempo = null; conexao.reiniciar();
  const aberta = whats && !whats.isDestroyed();
  if (museLigado) {
    if (aberta) { whats.webContents.setBackgroundThrottling(false); armarMuse(); } else criarWhats(true);
    let n = 0; museTempo = setInterval(() => { if (n++ % 12 === 0) rondaMuse(); else coletor.enviarAgora(); }, 5e3);
  } else {
    armarMuse(); darSinal('desligado', new Date().toISOString());
    if (aberta) { if (whatsVisto) whats.webContents.setBackgroundThrottling(true); else whats.destroy(); }
  }
  if (tray) montarMenu();
}
function armarMuse() {
  if (!whats || whats.isDestroyed()) return;
  museSegredo = museLigado && coleta.siteCerto(whats.webContents.getURL()) ? randomBytes(16).toString('hex') : '';
  whats.webContents.executeJavaScript('void(window.__gtMuse=' + JSON.stringify(museSegredo) + ')').catch(() => {});
}
function captarMuse(t) {
  if (!museLigado || !coleta.siteCerto(whats.webContents.getURL())) return;
  if (coletor.captar(coleta.lerConsole(t, museSegredo)) === 'na_fila') coletor.enviarAgora();
}
// A cada minuto: lê o que está autorizado, manda o que ficou parado e avisa se o WhatsApp está conectado
const darSinal = coleta.criarSinal({ enviar: (e, desde) => naPagina('window.GT_museSinal?(void window.GT_museSinal(' + JSON.stringify(e) + ',' + JSON.stringify(desde) + '),true):false') });
async function rondaMuse() {
  try { coletor.configurar(await naPagina('window.GT_museConfigColetor()', 20e3)); } catch (_) {}
  coletor.enviarAgora();
  let s = null; try { if (whats && !whats.isDestroyed() && !whats.webContents.isCrashed() && coleta.siteCerto(whats.webContents.getURL())) s = await Promise.race([whats.webContents.executeJavaScript(coleta.SONDA), new Promise((ok) => setTimeout(ok, 5e3))]); } catch (_) {}
  if (!museLigado) return;
  conexao.ler(s); darSinal(conexao.estado, new Date(conexao.desde).toISOString());
}
const conexao = coleta.criarConexao({
  recarregar: () => { if (museLigado && !saindo && whats && !whats.isDestroyed()) whats.loadURL('https://web.whatsapp.com/', { userAgent: UA_CHROME }).catch(() => {}); },
  avisar: () => { try { const { Notification } = require('electron'), n = new Notification({ title: 'WhatsApp desconectado deste computador', body: 'A leitura das mensagens parou. Clique para abrir o WhatsApp e ler o QR Code de novo.' }); n.on('click', abrirWhats); n.show(); } catch (_) {} }
});
function caiuWhats() { if (museLigado && !saindo) conexao.queda(); }
const acaoColetor = coleta.criarPedidos({
  acoes: { ligar: () => ligarColeta(true), desligar: () => ligarColeta(false), abrir: abrirWhats, 'motor-ligar': () => ligarMotor(true), 'motor-desligar': () => ligarMotor(false), 'motor-testar': (modelo) => { if (motor) motor.testar(modelo); }, 'motor-baixar': () => baixarMuse() },
  perguntar: async (message) => { mostrar(); return (await dialog.showMessageBox(win, { type: 'question', buttons: ['Sim', 'Não'], defaultId: 1, cancelId: 1, noLink: true, title: 'MUSE Central', message })).response === 0; }
});

// Pelo menu do relógio a pergunta é a mesma; quem responde "Não" vê a marca voltar
const pedirPeloMenu = (a) => acaoColetor('https://muse-coletor.painel/?acao=' + a).finally(montarMenu);

// IA no computador, sem custo: pega um lote por vez na página, pergunta ao Ollama deste PC e devolve a resposta. Desligado por padrão.
let motor = null, motorTempo = null, rondaEm = 0;
const GB = 1024 ** 3;
// Pasta dos modelos do Ollama; se ainda não existe, vale o disco em que ela será criada
async function espacoLivre() {
  let p = path.resolve(process.env.OLLAMA_MODELS || path.join(app.getPath('home'), '.ollama', 'models'));
  while (!fs.existsSync(p) && path.dirname(p) !== p) p = path.dirname(p);
  const d = await fs.promises.statfs(p); return d.bavail * d.bsize;
}
async function nomeDaPlaca() {
  try {
    const g = await Promise.race([app.getGPUInfo('complete'), new Promise((_, nao) => setTimeout(() => nao(new Error('demorou')), 10e3))]), m = /^ANGLE \([^,]*,\s*([^,]+?)(?:\s+\(0x[\da-f]+\))?(?:\s+Direct3D[^,]*)?,/i.exec((g.auxAttributes && g.auxAttributes.glRenderer) || '');
    return m ? m[1].slice(0, 80) : null;
  } catch (_) { return null; }
}
async function iniciarMotor() {
  const naTela = (f, x) => naPagina('window.' + f + '?window.' + f + '(' + (x === undefined ? '' : JSON.stringify(x)) + '):null');
  motor = criarMotor({
    memoria_gb: Math.round(os.totalmem() / GB), placa: await nomeDaPlaca(), espacoLivre,
    buscarLote: () => naTela('GT_museLote'), escolha: () => naTela('GT_museModelo'), entregar: (x) => naTela('GT_museResultado', x), falhar: (x) => naTela('GT_museFalha', x),
    avisar: (x) => { naPagina('window.GT_museMotor&&void window.GT_museMotor(' + JSON.stringify(x) + ')').catch(() => {}); }
  });
  let salvo = false; try { salvo = JSON.parse(fs.readFileSync(arqMuse('muse-motor.json'), 'utf8')).ligado === true; } catch (_) {}
  if (salvo) ligarMotor(true); else motor.conferir();
}
async function rondaMotor() { motorTempo = null; await motor.ronda(); marcarRonda(); }
// Nunca adia a consulta já marcada: mensagem chegando sem parar não pode deixar a fila esperando
function marcarRonda() {
  const ms = motor.proximaRonda(), em = Date.now() + ms;
  if (!motor.situacao().ligado || (motorTempo && rondaEm <= em)) return;
  clearTimeout(motorTempo); rondaEm = em; motorTempo = setTimeout(rondaMotor, ms);
}
function ligarMotor(v) {
  if (!motor) return;
  try { fs.writeFileSync(arqMuse('muse-motor.json'), JSON.stringify({ ligado: !!v })); } catch (_) {}
  motor.ligar(v); clearTimeout(motorTempo); motorTempo = null;
  if (v) rondaMotor();
  if (tray) montarMenu();
}
async function baixarMuse() {
  const { nome, gb } = RECOMENDADOS[0], virgula = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
  if (!motor || motor.situacao().baixando !== null || motor.situacao().modelos.some((m) => m.nome === nome)) return;
  let livre = null; try { livre = await espacoLivre() / 1e9; } catch (_) {}
  const r = await dialog.showMessageBox(win, { type: 'question', buttons: ['Baixar', 'Cancelar'], defaultId: 1, cancelId: 1, title: 'Baixar a IA do computador',
    message: 'Baixar o modelo ' + nome + ' para este computador? São ' + virgula(gb) + ' GB, sem custo.',
    detail: 'Precisa de ' + virgula(gb + FOLGA_GB) + ' GB livres' + (livre === null ? '' : ' (há ' + virgula(livre) + ' GB)') + '. As mensagens são analisadas aqui mesmo e o computador pode ficar lento durante a análise.' });
  if (r.response === 0) motor.baixar();
}
app.on('second-instance', mostrar);
app.setAppUserModelId('br.com.londerodrigues.gestor');
function mostrar() { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
function criarBandeja() {
  tray = new Tray(ICONE().resize({ width: 16, height: 16 }));
  tray.setToolTip('Gestor de Tarefas');
  montarMenu();
  tray.on('click', mostrar);
}
function montarMenu() {
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir', click: mostrar },
    { label: 'WhatsApp', click: abrirWhats },
    ...(URL_SISTEMA.includes('/controle/') ? [{ label: 'Muse', click: abrirMuse }] : []),
    { label: 'Navegador', click: () => abrirNavegador('') },
    ...(URL_SISTEMA.includes('/controle/') ? [{ label: 'Envio de boletos (WASPEED)', click: abrirWaspeed }] : []),
    { label: 'MUSE Central: coletar neste PC', type: 'checkbox', checked: museLigado, click: (it) => pedirPeloMenu(it.checked ? 'ligar' : 'desligar') },
    { label: 'MUSE Central: analisar neste PC (sem custo)', type: 'checkbox', checked: !!motor && motor.situacao().ligado, click: (it) => pedirPeloMenu(it.checked ? 'motor-ligar' : 'motor-desligar') },
    { label: 'Iniciar junto com o Windows', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin,
      click: (it) => app.setLoginItemSettings({ openAtLogin: it.checked, args: ['--oculto'] }) },
    { type: 'separator' },
    { label: 'Sair', click: () => { saindo = true; app.quit(); } }
  ]));
}
app.whenReady().then(() => {
  if (!app.getLoginItemSettings().openAtLogin && !process.argv.includes('--sem-auto')) app.setLoginItemSettings({ openAtLogin: true, args: ['--oculto'] });
  criar(); criarBandeja();
  if (process.argv.includes('--oculto')) win.hide();
  iniciarColetor(); iniciarMotor();
});
app.on('before-quit', () => { saindo = true; if (motor) motor.parar(); try { if (wsProc && !wsProc.killed) wsProc.kill(); } catch (_) {} });
app.on('window-all-closed', () => {});

// ---------- WASPEED Boletos (envio de boletos pelo WhatsApp, roda no próprio PC) ----------
const WS_URL = 'http://127.0.0.1:8601';
let wsWin = null, wsProc = null;
const wsCfg = () => path.join(app.getPath('userData'), 'waspeed.json');
const wsValida = (p) => !!p && fs.existsSync(path.join(p, 'app.py')) && fs.existsSync(path.join(p, '.venv', 'Scripts', 'python.exe'));
function wsSalvar(p) { try { fs.writeFileSync(wsCfg(), JSON.stringify({ pasta: p })); } catch (_) {} }
function wsPasta() {
  try { const p = JSON.parse(fs.readFileSync(wsCfg(), 'utf8')).pasta; if (wsValida(p)) return p; } catch (_) {}
  const dl = path.join(app.getPath('home'), 'Downloads');
  let cands = [];
  try { cands = fs.readdirSync(dl).filter((n) => /^WASPEED/i.test(n)).map((n) => path.join(dl, n, 'waspeed_boletos')); } catch (_) {}
  const temDados = (p) => (fs.existsSync(path.join(p, 'dados', 'waspeed.db')) ? 1 : 0);
  cands = cands.filter(wsValida).sort((a, b) => temDados(b) - temDados(a));
  if (cands[0]) { wsSalvar(cands[0]); return cands[0]; }
  const r = dialog.showOpenDialogSync(win, { title: 'Onde está o WASPEED? Escolha a pasta que tem o INICIAR.bat', properties: ['openDirectory'] });
  if (r && r[0]) {
    const p = fs.existsSync(path.join(r[0], 'waspeed_boletos', 'app.py')) ? path.join(r[0], 'waspeed_boletos') : r[0];
    if (wsValida(p)) { wsSalvar(p); return p; }
    dialog.showMessageBoxSync(win, { type: 'warning', message: 'Não encontrei o WASPEED instalado nessa pasta.', detail: 'Escolha a pasta que tem o INICIAR.bat e rode o INSTALAR.bat dele uma vez.' });
  }
  return null;
}
function wsNoAr() {
  return new Promise((ok) => {
    const r = http.get(WS_URL + '/_stcore/health', (res) => { res.resume(); ok(res.statusCode === 200); });
    r.on('error', () => ok(false)); r.setTimeout(1500, () => { r.destroy(); ok(false); });
  });
}
function wsJanela() {
  if (wsWin && !wsWin.isDestroyed()) { if (wsWin.isMinimized()) wsWin.restore(); wsWin.show(); wsWin.focus(); return wsWin; }
  wsWin = new BrowserWindow({ width: 1300, height: 880, title: 'WASPEED Boletos', backgroundColor: '#0b0d0e', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'), webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  wsWin.webContents.setWindowOpenHandler(({ url }) => { if (/^(https?:|mailto:)/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  wsWin.on('closed', () => { wsWin = null; });
  return wsWin;
}
async function abrirWaspeed() {
  const w = wsJanela();
  if (await wsNoAr()) { w.loadURL(WS_URL); return; }
  const pasta = wsPasta();
  if (!pasta) { w.close(); return; }
  w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<body style="background:#0b0d0e;color:#e6ebe8;font-family:Segoe UI,sans-serif;display:grid;place-items:center;height:95vh"><div style="text-align:center"><h2>WASPEED <span style="color:#2ecc8f">BOLETOS</span></h2><p>Abrindo… (pode levar alguns segundos)</p></div></body>'));
  try {
    wsProc = spawn(path.join(pasta, '.venv', 'Scripts', 'python.exe'), ['-m', 'streamlit', 'run', 'app.py'], { cwd: pasta, windowsHide: true, stdio: 'ignore' });
    wsProc.on('exit', () => { wsProc = null; });
  } catch (e) { dialog.showMessageBoxSync(win, { type: 'error', message: 'Não consegui abrir o WASPEED.', detail: String(e) }); return; }
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    if (await wsNoAr()) { if (wsWin && !wsWin.isDestroyed()) wsWin.loadURL(WS_URL); return; }
  }
  dialog.showMessageBoxSync(win, { type: 'warning', message: 'O WASPEED demorou para abrir.', detail: 'Abra pelo INICIAR.bat da pasta do WASPEED para ver a mensagem de erro.' });
}
