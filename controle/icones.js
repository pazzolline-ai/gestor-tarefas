/* Ícones do Painel Lucas — troca emojis usados como ícone por ícones de traço (mesmo estilo dos svg do app).
   Injetado só no Controle (montar.py). Não toca em campos de texto, mensagens de WhatsApp (links),
   notificações do sistema nem no título da aba. Rostos, corações e bolinhas de cor ficam como estão.
   Para voltar aos emojis: localStorage 'icones' = 'emoji'. */
(function () {
  'use strict';
  try { if (localStorage.getItem('icones') === 'emoji') return; } catch (e) {}

  var P = {
    nota: 'M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1ZM8 8h8M8 12h8M8 16h5',
    doc: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8ZM14 2v6h6M16 13H8M16 17H8M10 9H8',
    robo: 'M5 8h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM12 8V4H8M9 13v2M15 13v2',
    trofeu: 'M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M6 4h12v5a6 6 0 0 1-12 0ZM12 15v4M8 22h8M10 19h4',
    chat: 'M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.8-.9L3 21l1.9-5.7A8.4 8.4 0 0 1 12 3a8.5 8.5 0 0 1 9 8.5Z',
    ideia: 'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2V18h6v-1.3c0-.8.4-1.5 1-2A7 7 0 0 0 12 2Z',
    lista: 'M9 2h6a1 1 0 0 1 1 1v2H8V3a1 1 0 0 1 1-1ZM16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 12h6M9 16h4',
    clipe: 'm21.4 11-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5',
    grafico: 'M3 3v18h18M8 17v-5M13 17V8M18 17v-3',
    agenda: 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM16 2v4M8 2v4M3 10h18',
    predio: 'M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18ZM6 12H4a2 2 0 0 0-2 2v8h4M18 9h2a2 2 0 0 1 2 2v11h-4M10 6h4M10 10h4M10 14h4M10 18h4',
    lapis: 'M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z',
    ok: 'M20 6 9 17l-5-5',
    cadeado: 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM7 11V7a5 5 0 0 1 10 0v4',
    chave: 'M7.5 21a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM11.4 11.6 21 2M15.5 7.5l3 3M18.5 4.5l2 2',
    repetir: 'M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5',
    dinheiro: 'M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
    brilho: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9ZM19 3v4M21 5h-4',
    alerta: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0ZM12 9v4M12 17h.01',
    enviar: 'M22 2 11 13M22 2l-7 20-4-9-9-4Z',
    pasta: 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z',
    link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
    celular: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM12 18h.01',
    livro: 'M2 4h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2ZM22 4h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7Z',
    maleta: 'M4 7h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16',
    pessoas: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
    pessoa: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    lixo: 'M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
    sino: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0',
    busca: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.3-4.3',
    som: 'M11 5 6 9H2v6h4l5 4ZM15.5 8.5a5 5 0 0 1 0 7',
    local: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0ZM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    fone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z',
    email: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm18 2-10 7L2 6',
    ajustes: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
    salvar: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2ZM17 21v-8H7v8M7 3v5h8',
    bolo: 'M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1M2 21h20M7 8v3M12 8v3M17 8v3',
    festa: 'M5.8 11.3 2 22l10.7-3.8M4 3h.01M22 8h.01M15 2h.01M22 20h.01M22 2l-2.2.7a2.9 2.9 0 0 0-1.9 3.5c.3 1.2-.7 2.4-2 2.4h-.4M11 13c1.9 1.9 2.8 4.2 2 5s-3.1-.1-5-2-2.8-4.2-2-5 3.1.1 5 2Z',
    escudo: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z',
    globo: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20',
    olho: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    alvo: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
    raio: 'M13 2 3 14h9l-1 8 10-12h-9Z',
    lua: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z',
    sol: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
    camera: 'M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3ZM12 17a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    carrinho: 'M2 2h3l2.7 12.4a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L22 6H6M9 21h.01M18 21h.01',
    etiqueta: 'M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4ZM7.5 7.5h.01',
    casa: 'M3 10 12 3l9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM9 22V12h6v10',
    megafone: 'M3 11v3l15 5V6ZM11.6 16.8a3 3 0 1 1-5.8-1.6',
    calc: 'M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM8 6h8M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01',
    seta: 'M5 12h14M12 5l7 7-7 7',
    fechar: 'M18 6 6 18M6 6l12 12'
  };
  var MAPA = {
    '🧾': 'nota', '📄': 'doc', '📑': 'doc', '📜': 'doc', '📝': 'lapis', '🤖': 'robo',
    '🏆': 'trofeu', '🥇': 'trofeu', '🥈': 'trofeu', '🥉': 'trofeu', '💬': 'chat', '💡': 'ideia',
    '📋': 'lista', '📎': 'clipe', '📊': 'grafico', '📅': 'agenda', '🗓': 'agenda',
    '🏢': 'predio', '🏭': 'predio', '🏗': 'predio', '🏛': 'predio', '✏': 'lapis', '✅': 'ok', '✓': 'ok',
    '🔒': 'cadeado', '🔐': 'cadeado', '🔑': 'chave', '🔁': 'repetir', '🔄': 'repetir',
    '💰': 'dinheiro', '💸': 'dinheiro', '✨': 'brilho', '✦': 'brilho', '⚠': 'alerta', '🚀': 'enviar',
    '🗂': 'pasta', '📁': 'pasta', '🗄': 'pasta', '🔗': 'link', '📲': 'celular', '📱': 'celular',
    '📘': 'livro', '📖': 'livro', '💼': 'maleta', '👥': 'pessoas', '👤': 'pessoa', '🗑': 'lixo',
    '🔔': 'sino', '🔎': 'busca', '🔊': 'som', '🔈': 'som', '📍': 'local', '📌': 'local',
    '📞': 'fone', '✉': 'email', '⚙': 'ajustes', '🛠': 'ajustes', '💾': 'salvar', '🎂': 'bolo',
    '🎉': 'festa', '🎊': 'festa', '🛡': 'escudo', '🌐': 'globo', '🌍': 'globo', '👁': 'olho',
    '🎯': 'alvo', '⚡': 'raio', '🌙': 'lua', '☀': 'sol', '📸': 'camera', '🛒': 'carrinho',
    '🏷': 'etiqueta', '🏠': 'casa', '📣': 'megafone', '🧮': 'calc', '👉': 'seta', '➜': 'seta', '✕': 'fechar'
  };
  var chaves = Object.keys(MAPA).sort(function (a, b) { return b.length - a.length; });
  var RE = new RegExp('(' + chaves.join('|') + ')\\uFE0F?', 'g');
  var PULA = { TEXTAREA: 1, INPUT: 1, SELECT: 1, OPTION: 1, SCRIPT: 1, STYLE: 1, TITLE: 1, SVG: 1, CODE: 1, PRE: 1 };
  var NS = 'http://www.w3.org/2000/svg';

  var st = document.createElement('style'); st.id = 'icones';
  st.textContent = '.ei{width:1.05em;height:1.05em;vertical-align:-.15em;fill:none;stroke:currentColor;stroke-width:2;' +
    'stroke-linecap:round;stroke-linejoin:round;flex:none;display:inline-block}';
  document.head.appendChild(st);

  function icone(nome) {
    var s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ei'); s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(NS, 'path'); p.setAttribute('d', P[nome]); s.appendChild(p);
    return s;
  }
  function pular(n) {
    for (var e = n.parentNode; e && e.nodeType === 1; e = e.parentNode) {
      if (PULA[e.tagName.toUpperCase()] || e.isContentEditable) return true;
    }
    return false;
  }
  function trocaNo(t) {
    var v = t.nodeValue; RE.lastIndex = 0;
    if (!RE.test(v) || pular(t)) return;
    RE.lastIndex = 0;
    var frag = document.createDocumentFragment(), i = 0, m;
    while ((m = RE.exec(v))) {
      if (m.index > i) frag.appendChild(document.createTextNode(v.slice(i, m.index)));
      frag.appendChild(icone(MAPA[m[1]]));
      i = m.index + m[0].length;
    }
    if (i < v.length) frag.appendChild(document.createTextNode(v.slice(i)));
    t.parentNode.replaceChild(frag, t);
  }
  function varre(raiz) {
    if (!raiz) return;
    if (raiz.nodeType === 3) { trocaNo(raiz); return; }
    if (raiz.nodeType !== 1 || PULA[raiz.tagName.toUpperCase()]) return;
    var w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT), lista = [], n;
    while ((n = w.nextNode())) lista.push(n);
    lista.forEach(trocaNo);
  }

  var fila = [], marcado = false;
  function agenda(n) {
    fila.push(n);
    if (marcado) return; marcado = true;
    Promise.resolve().then(function () { marcado = false; var f = fila; fila = []; f.forEach(function (x) { if (x.isConnected) varre(x); }); });
  }
  function inicia() {
    varre(document.body);
    new MutationObserver(function (ms) {
      ms.forEach(function (m) {
        if (m.type === 'characterData') agenda(m.target);
        else m.addedNodes.forEach(agenda);
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (document.body) inicia(); else document.addEventListener('DOMContentLoaded', inicia);
})();
