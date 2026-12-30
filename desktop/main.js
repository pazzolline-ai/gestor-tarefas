// Gestor de Tarefas — programa para Windows.
// Abre o sistema hospedado, então toda melhoria publicada chega sozinha.
const { app, BrowserWindow, WebContentsView, ipcMain, shell, Menu, Tray, nativeImage, dialog } = require('electron');
const fs = require('fs');
const http = require('http');
const { spawn } = require('child_process');
const path = require('path');
const URL_SISTEMA = 'https://pazzolline-ai.github.io/gestor-tarefas/';
const HOST = new URL(URL_SISTEMA).host;
const PERMITIDOS = [HOST, 'nhrbbsgmipkwqeqqkgjj.supabase.co', 'cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

if (!app.requestSingleInstanceLock()) { app.quit(); }
app.userAgentFallback = app.userAgentFallback + ' GestorPC/' + app.getVersion();
let win, tray, saindo = false;
const COM_BOLETOS = URL_SISTEMA.includes('/controle/'); // o envio de boletos é só do Painel Lucas
const ICONE = () => nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png'));
function criar() {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 380, minHeight: 500,
    title: 'Gestor de Tarefas', backgroundColor: '#0e1014', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true,
      ...(COM_BOLETOS ? { preload: path.join(__dirname, 'ponte.js') } : {}) }
  });
  Menu.setApplicationMenu(null);
  win.loadURL(URL_SISTEMA);
  // Links externos (WhatsApp, mapas, e-mail) abrem no navegador padrão
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\/web\.whatsapp\.com/.test(url)) { abrirWhats(); return { action: 'deny' }; } if (/^https:\/\/waspeed\.painel\//.test(url)) { abrirWaspeed(); return { action: 'deny' }; } if (/^https:\/\/muse\.painel\//.test(url)) { abrirMuse(); return { action: 'deny' }; } if (/^https:\/\/navegador\.painel\//.test(url)) { let u = ''; try { u = new URL(url).searchParams.get('u') || ''; } catch (_) {} abrirNavegador(u); return { action: 'deny' }; } if (/^(https?:|mailto:|webcal:)/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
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
  // Página recarregada ou trocada: a área dos boletos some até a tela pedir de novo
  win.webContents.on('did-start-navigation', (d) => { if (d.isMainFrame && !d.isSameDocument) wsEsconder(); });
  win.webContents.on('did-fail-load', (_e, code) => { if (code !== -3) win.loadFile(path.join(__dirname, 'offline.html')); });
  win.webContents.session.setPermissionRequestHandler((wc, perm, cb) => cb(['notifications', 'clipboard-sanitized-write'].includes(perm)));
  win.webContents.on('before-input-event', (e, i) => {
    if ((i.control && i.key.toLowerCase() === 'r') || i.key === 'F5') { win.webContents.reloadIgnoringCache(); e.preventDefault(); }
    if (i.control && i.shift && i.key.toLowerCase() === 'i') e.preventDefault();
  });
}

// WhatsApp Web dentro do programa: conecta pelo QR code uma vez e a sessão fica salva
let whats = null;
const UA_CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + process.versions.chrome + ' Safari/537.36';
function abrirWhats() {
  if (whats && !whats.isDestroyed()) { if (whats.isMinimized()) whats.restore(); whats.show(); whats.focus(); return; }
  const b = win ? win.getBounds() : { x: 80, y: 40, width: 1400, height: 900 };
  whats = new BrowserWindow({
    width: Math.min(1100, b.width), height: b.height, x: b.x + Math.max(0, b.width - 1100), y: b.y,
    title: 'WhatsApp', backgroundColor: '#111b21', autoHideMenuBar: true, icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { partition: 'persist:whatsapp', contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true }
  });
  whats.webContents.setUserAgent(UA_CHROME);
  whats.webContents.session.setPermissionRequestHandler((wc, perm, cb) => cb(['notifications', 'media', 'clipboard-sanitized-write', 'fullscreen'].includes(perm)));
  whats.webContents.setWindowOpenHandler(({ url }) => { if (/^(https?:|mailto:)/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  whats.on('close', (e) => { if (!saindo) { e.preventDefault(); whats.hide(); } });
  whats.loadURL('https://web.whatsapp.com/', { userAgent: UA_CHROME });
  whats.webContents.on('dom-ready', () => { whats.webContents.executeJavaScript(VIGIA_MENCAO).catch(() => {}); });
  whats.webContents.on('console-message', (e, _lv, msg) => { const t = typeof msg === 'string' ? msg : (e && e.message) || ''; if (t.startsWith('__GTMENCAO__')) { try { mencaoParaTarefa(JSON.parse(t.slice(12))); } catch (_) {} } });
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
 const cap=(t,o)=>{try{const b=String((o&&o.body)||'');const k=String(t||'');if(!b)return;(buf[k]=buf[k]||[]).push(b);if(buf[k].length>20)buf[k].shift();if(RX.test(b))console.log('__GTMENCAO__'+JSON.stringify({chat:k,msg:b,ctx:buf[k].slice(-15)}))}catch(e){}};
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
app.on('second-instance', mostrar);
app.setAppUserModelId('br.com.londerodrigues.gestor');
function mostrar() { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
function criarBandeja() {
  tray = new Tray(ICONE().resize({ width: 16, height: 16 }));
  tray.setToolTip('Gestor de Tarefas');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir', click: mostrar },
    { label: 'WhatsApp', click: abrirWhats },
    ...(URL_SISTEMA.includes('/controle/') ? [{ label: 'Muse', click: abrirMuse }] : []),
    { label: 'Navegador', click: () => abrirNavegador('') },
    ...(URL_SISTEMA.includes('/controle/') ? [{ label: 'Envio de boletos', click: abrirWaspeed }] : []),
    { label: 'Iniciar junto com o Windows', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin,
      click: (it) => app.setLoginItemSettings({ openAtLogin: it.checked, args: ['--oculto'] }) },
    { type: 'separator' },
    { label: 'Sair', click: () => { saindo = true; app.quit(); } }
  ]));
  tray.on('click', mostrar);
}
app.whenReady().then(() => {
  if (!app.getLoginItemSettings().openAtLogin && !process.argv.includes('--sem-auto')) app.setLoginItemSettings({ openAtLogin: true, args: ['--oculto'] });
  criar(); criarBandeja();
  if (process.argv.includes('--oculto')) win.hide();
});
app.on('before-quit', () => { saindo = true; try { if (wsProc && !wsProc.killed) wsProc.kill(); } catch (_) {} });
app.on('window-all-closed', () => {});

// ---------- Envio de boletos pelo WhatsApp (roda no próprio PC) ----------
// Nome antigo: WASPEED. A pasta, o banco e a porta continuam com o nome de antes.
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
  const r = dialog.showOpenDialogSync(win, { title: 'Onde está o Envio de Boletos? Escolha a pasta que tem o INICIAR.bat', properties: ['openDirectory'] });
  if (r && r[0]) {
    const p = fs.existsSync(path.join(r[0], 'waspeed_boletos', 'app.py')) ? path.join(r[0], 'waspeed_boletos') : r[0];
    if (wsValida(p)) { wsSalvar(p); return p; }
    dialog.showMessageBoxSync(win, { type: 'warning', message: 'Não encontrei o Envio de Boletos nessa pasta.', detail: 'Escolha a pasta que tem o INICIAR.bat e rode o INSTALAR.bat dele uma vez.' });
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
  wsWin = new BrowserWindow({ width: 1300, height: 880, title: 'Envio de Boletos', backgroundColor: '#0b0d0e', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'), webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  wsWin.webContents.setWindowOpenHandler(({ url }) => { if (/^(https?:|mailto:)/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  wsWin.on('closed', () => { wsWin = null; });
  return wsWin;
}
// Liga o programa uma vez só, mesmo que a tela e a janela peçam ao mesmo tempo.
// Devolve 'pronto', 'sem-programa' ou 'erro'.
let wsLigando = null;
function wsLigar() {
  if (!wsLigando) wsLigando = wsLigarAgora().finally(() => { wsLigando = null; });
  return wsLigando;
}
async function wsLigarAgora() {
  if (await wsNoAr()) return 'pronto';
  const pasta = wsPasta();
  if (!pasta) return 'sem-programa';
  if (!wsProc) {
    try {
      const pr = spawn(path.join(pasta, '.venv', 'Scripts', 'python.exe'), ['-m', 'streamlit', 'run', 'app.py'], { cwd: pasta, windowsHide: true, stdio: 'ignore' });
      wsProc = pr;
      const fim = () => { if (wsProc === pr) wsProc = null; if (wsEstado === 'pronto') wsCaiu(); };
      pr.on('exit', fim); pr.on('error', fim);
    } catch (_) { return 'erro'; }
  }
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    if (await wsNoAr()) return 'pronto';
    if (!wsProc) return 'erro';
  }
  return 'erro';
}
async function abrirWaspeed() {
  const w = wsJanela();
  if (w.webContents.getURL().startsWith(WS_URL) && await wsNoAr()) return;
  w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<body style="background:#0b0d0e;color:#e6ebe8;font-family:Segoe UI,sans-serif;display:grid;place-items:center;height:95vh"><div style="text-align:center"><h2>Envio de Boletos</h2><p>Abrindo… (pode levar alguns segundos)</p></div></body>'));
  const r = await wsLigar();
  if (w.isDestroyed()) return;
  if (r === 'pronto') { w.loadURL(WS_URL); return; }
  w.close();
  if (r === 'erro') dialog.showMessageBoxSync(win, { type: 'warning', message: 'O Envio de Boletos não abriu.', detail: 'Abra pelo INICIAR.bat da pasta do programa para ver a mensagem de erro.' });
}

// O mesmo programa dentro da janela do Painel: a tela "Envio de boletos" diz onde é a área dela
// e o programa aparece ali. Sair da tela só esconde: o envio em andamento continua.
let wsArea = null, wsEstado = '', wsTentar = true;
function wsAvisar(e) { wsEstado = e; if (win && !win.isDestroyed()) win.webContents.send('boletos:estado', e); }
function wsEsconder() { if (wsArea) { wsArea.visivel = false; wsArea.setVisible(false); } }
// O programa parou ou a área travou: some a página morta e a tela mostra o botão de tentar de novo
function wsCaiu() { if (wsArea) wsArea.pronta = false; wsEsconder(); if (!saindo) wsAvisar('erro'); }
// O programa pode ter sido aberto pelo INICIAR.bat, e aí ninguém avisa quando ele fecha: é preciso perguntar.
// Três faltas seguidas, para não confundir programa ocupado com programa fechado.
let wsVendo = false;
async function wsConferir(espera) {
  if (wsVendo || wsEstado !== 'pronto') return;
  wsVendo = true;
  try {
    for (let i = 0; i < 3; i++) {
      if (await wsNoAr()) return;
      await new Promise((r) => setTimeout(r, espera));
    }
    if (wsEstado === 'pronto') wsCaiu();
  } finally { wsVendo = false; }
}
setInterval(() => { if (wsArea && wsArea.pronta && wsArea.visivel) wsConferir(2000); }, 5000);
function wsDoPainel(e) {
  try {
    if (!win || e.sender !== win.webContents || e.senderFrame !== win.webContents.mainFrame) return false;
    const u = new URL(e.senderFrame.url), b = new URL(URL_SISTEMA);
    return u.origin === b.origin && u.pathname.startsWith(b.pathname);
  } catch (_) { return false; }
}
function wsCriarArea() {
  const v = new WebContentsView({ webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
  v.setBackgroundColor('#0b0d0e'); v.setVisible(false);
  const wc = v.webContents;
  wc.setWindowOpenHandler(({ url }) => { if (/^(https?:|mailto:)/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  wc.on('will-navigate', (e, url) => { let o = ''; try { o = new URL(url).origin; } catch (_) {} if (o !== WS_URL) e.preventDefault(); });
  wc.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && ((i.control && i.key.toLowerCase() === 'r') || i.key === 'F5')) { wc.reload(); e.preventDefault(); } });
  // Programa desligado por fora: volta para o aviso da tela, com o botão de tentar de novo
  wc.on('did-fail-load', (_e, code, _d, _u, principal) => { if (principal && code !== -3) wsCaiu(); });
  wc.on('render-process-gone', () => wsCaiu());
  wc.on('did-finish-load', () => { if (wsEstado === 'abrindo') { wsArea.pronta = true; wsAvisar('pronto'); } });
  win.contentView.addChildView(v);
  return v;
}
async function wsAbrirArea() {
  if (wsEstado === 'abrindo') return;
  wsTentar = false; if (wsArea) wsArea.pronta = false; wsEsconder(); wsAvisar('abrindo');
  const r = await wsLigar();
  if (!win || win.isDestroyed()) return;
  if (r !== 'pronto') { wsAvisar(r); return; }
  if (!wsArea) wsArea = wsCriarArea();
  wsArea.webContents.loadURL(WS_URL + '/?painel=1').catch(() => {});
}
ipcMain.on('boletos:area', (e, r) => {
  if (!COM_BOLETOS || !wsDoPainel(e)) return;
  if (!r) { wsEsconder(); return; }
  const n = ['x', 'y', 'width', 'height'].map((k) => Number(r[k]));
  if (n.some((v) => !Number.isFinite(v))) return;
  if (wsTentar) wsAbrirArea(); else if (r.novo) { wsAvisar(wsEstado); wsConferir(400); }
  if (!wsArea || !wsArea.pronta) return;
  const z = win.webContents.getZoomFactor(), [lj, aj] = win.getContentSize();
  const x = Math.max(0, Math.round(n[0] * z)), y = Math.max(0, Math.round(n[1] * z));
  const width = Math.min(lj - x, Math.round(n[2] * z)), height = Math.min(aj - y, Math.round(n[3] * z));
  if (width < 200 || height < 150) { wsEsconder(); return; }
  wsArea.setBounds({ x, y, width, height }); wsArea.visivel = true; wsArea.setVisible(true);
});
ipcMain.on('boletos:tentar', (e) => { if (COM_BOLETOS && wsDoPainel(e)) wsAbrirArea(); });
ipcMain.on('boletos:janela', (e) => { if (COM_BOLETOS && wsDoPainel(e)) abrirWaspeed(); });
