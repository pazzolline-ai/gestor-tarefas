// Gestor de Tarefas — programa para Windows.
// Abre o sistema hospedado, então toda melhoria publicada chega sozinha.
const { app, BrowserWindow, shell, Menu, Tray, nativeImage } = require('electron');
const path = require('path');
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
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\/web\.whatsapp\.com/.test(url)) { abrirWhats(); return { action: 'deny' }; } if (/^https:\/\/navegador\.painel\//.test(url)) { let u = ''; try { u = new URL(url).searchParams.get('u') || ''; } catch (_) {} abrirNavegador(u); return { action: 'deny' }; } if (/^(https?:|mailto:|webcal:)/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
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
    { label: 'Navegador', click: () => abrirNavegador('') },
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
app.on('before-quit', () => { saindo = true; });
app.on('window-all-closed', () => {});
