/* Movimento do Painel Lucas — 19 princípios de animação de interface.
   Injetado só no Controle (montar.py). Desliga sozinho com "reduzir movimento" do sistema
   ou com localStorage 'movimento' = 'off'. */
(function () {
  'use strict';
  var reduz = matchMedia('(prefers-reduced-motion: reduce)');
  function off() { try { return reduz.matches || localStorage.getItem('movimento') === 'off'; } catch (e) { return reduz.matches; } }
  if (off()) return;

  // Timing (<300ms), slow in/slow out e mola (rubber banding / squash)
  var EASE = 'cubic-bezier(.2,.8,.2,1)', MOLA = 'cubic-bezier(.34,1.56,.64,1)';

  var css = '' +
    ':root{--mv-ease:' + EASE + ';--mv-mola:' + MOLA + '}' +
    /* Comprimir/esticar + antecipação + Doherty: resposta imediata ao toque */
    '.btn,.tile,.xbtn,.pd-ck,.ag-ck,.row,.cb{transition:transform .22s var(--mv-mola),box-shadow .18s var(--mv-ease),background-color .15s var(--mv-ease),border-color .15s var(--mv-ease)!important}' +
    '.btn:active,.xbtn:active,.pd-ck:active,.ag-ck:active{transform:scale(.94,.9)!important;transition-duration:.07s!important}' +
    '.tile:active{transform:scale(.975)!important;transition-duration:.07s!important}' +
    /* Volume: profundidade no hover (luz + sombra) */
    '@media (hover:hover){.tile:hover{transform:translateY(-2px);box-shadow:0 8px 22px rgba(0,0,0,.28)}' +
    '.btn.pri:hover{box-shadow:0 0 0 3px var(--acc-soft,rgba(90,140,255,.25)),0 6px 16px rgba(0,0,0,.25)}}' +
    /* Von Restorff: o principal se destaca */
    '.btn.pri{position:relative}' +
    /* Lei de Fitts: área de toque maior nos botões pequenos, sem mexer no layout */
    '.xbtn,.pd-ck,.ag-ck{position:relative}.xbtn::after,.pd-ck::after,.ag-ck::after{content:"";position:absolute;inset:-8px}' +
    /* Toast com mola (pico e fim: o final é lembrado) */
    '.toast{animation:mvToast .28s var(--mv-mola)!important}' +
    '@keyframes mvToast{from{opacity:0;transform:translate(-50%,14px) scale(.92)}to{opacity:1;transform:translate(-50%,0) scale(1)}}' +
    /* Doherty: barra de progresso se algo passar de 350ms */
    '#mvBar{position:fixed;left:0;top:0;height:2px;width:0;z-index:9999;background:var(--acc,#5a8cff);box-shadow:0 0 8px var(--acc,#5a8cff);opacity:0;transition:width .3s var(--mv-ease),opacity .2s}' +
    /* Exagero + arcos: confete ao concluir */
    '.mv-p{position:fixed;width:7px;height:7px;border-radius:2px;pointer-events:none;z-index:9999}' +
    '@media (prefers-reduced-motion:reduce){.mv-p,#mvBar{display:none}}';
  var st = document.createElement('style'); st.id = 'movimento'; st.textContent = css;
  document.head.appendChild(st);

  // Interrompível: toda animação nova cancela a anterior do mesmo elemento
  function anima(el, kf, op) {
    if (!el.animate) return null;
    if (el._mv) try { el._mv.cancel(); } catch (e) {}
    el._mv = el.animate(kf, op); return el._mv;
  }

  // Origem do toque: guarda onde foi clicado
  var toque = { x: innerWidth / 2, y: innerHeight / 2, t: 0 };
  addEventListener('pointerdown', function (e) { toque = { x: e.clientX, y: e.clientY, t: Date.now() }; }, true);

  function cresceDoToque(el) {
    var r = el.getBoundingClientRect();
    var recente = Date.now() - toque.t < 1200;
    var ox = recente ? Math.max(0, Math.min(r.width, toque.x - r.left)) : r.width / 2;
    var oy = recente ? Math.max(0, Math.min(r.height, toque.y - r.top)) : 0;
    el.style.animation = 'none';
    el.style.transformOrigin = ox + 'px ' + oy + 'px';
    anima(el, [
      { opacity: 0, transform: 'scale(.86)' },
      { opacity: 1, transform: 'scale(1.012)', offset: .7 },   // continuidade: passa um pouco e assenta
      { opacity: 1, transform: 'scale(1)' }
    ], { duration: 260, easing: EASE });
  }

  // Stagger + frequência de uso
  var SEL = '.row,.tile,.cb,.pd-row,.ag-ev,.ck-it';
  var vistas = {}, ultimo = 0, fila = [];
  function stagger() {
    var lista = fila.filter(function (el) { return el.isConnected; }); fila = [];
    if (!lista.length) return;
    var chave = location.hash || 'inicio';
    vistas[chave] = (vistas[chave] || 0) + 1;
    var agora = Date.now(), frequente = agora - ultimo < 1500 || vistas[chave] > 4;
    ultimo = agora;
    if (frequente) return; // muito usado/atualização em tempo real: sem animação
    var vis = lista.filter(function (el) { var r = el.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }).slice(0, 14);
    vis.forEach(function (el, i) {
      anima(el, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
        { duration: 220, delay: i * 22, easing: EASE, fill: 'backwards' });
    });
  }

  new MutationObserver(function (ms) {
    var temLista = false;
    ms.forEach(function (m) {
      m.addedNodes.forEach(function (n) {
        if (n.nodeType !== 1) return;
        var md = n.matches && n.matches('.ov') ? n.querySelector('.md') : null;
        if (md) { cresceDoToque(md); return; }
        if (n.matches && n.matches('.menu')) { cresceDoToque(n); return; }
        if (n.closest && n.closest('.ov,.as-panel')) return;
        if (n.matches && n.matches(SEL)) { fila.push(n); temLista = true; }
        else if (n.querySelectorAll) {
          var a = n.querySelectorAll(SEL);
          if (a.length) { for (var i = 0; i < a.length; i++) fila.push(a[i]); temLista = true; }
        }
      });
    });
    if (temLista) requestAnimationFrame(stagger);
  }).observe(document.body, { childList: true, subtree: true });

  // Exagero, arcos e pico-fim: comemoração ao concluir tarefa
  var CORES = ['#5a8cff', '#2ecc8f', '#ffd166', '#ef476f', '#b388ff'];
  function confete(x, y, n) {
    for (var i = 0; i < n; i++) {
      var p = document.createElement('i'); p.className = 'mv-p';
      p.style.left = x + 'px'; p.style.top = y + 'px'; p.style.background = CORES[i % CORES.length];
      document.body.appendChild(p);
      var ang = -Math.PI / 2 + (Math.random() - .5) * 2.2, v = 60 + Math.random() * 70;
      var dx = Math.cos(ang) * v, dy = Math.sin(ang) * v, g = 140, rot = (Math.random() - .5) * 720;
      var kf = [];
      for (var k = 0; k <= 6; k++) {
        var t = k / 6;
        kf.push({ transform: 'translate(' + (dx * t) + 'px,' + (dy * t + g * t * t) + 'px) rotate(' + rot * t + 'deg)', opacity: t > .7 ? 1 - (t - .7) / .3 : 1 });
      }
      p.animate(kf, { duration: 700 + Math.random() * 250, easing: 'linear' }).onfinish = (function (el) { return function () { el.remove(); }; })(p);
    }
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-concluir]');
    if (b) {
      var r = b.getBoundingClientRect();
      anima(b, [{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 320, easing: MOLA });
      confete(r.left + r.width / 2, r.top + r.height / 2, 16);
      return;
    }
    var c = e.target.closest && e.target.closest('.ck-it input[type=checkbox]');
    if (c && c.checked) { // ação secundária: o item reforça o check
      anima(c.closest('.ck-it'), [{ transform: 'scale(1)' }, { transform: 'scale(1.03)' }, { transform: 'scale(1)' }], { duration: 240, easing: MOLA });
    }
  }, true);

  // Limiar de Doherty: se o servidor demorar >350ms, mostra progresso
  var bar = document.createElement('div'); bar.id = 'mvBar';
  document.body.appendChild(bar);
  var pend = 0, tm = null;
  function mostra() { bar.style.opacity = 1; bar.style.width = '70%'; }
  function fim() {
    if (--pend > 0) return; clearTimeout(tm); tm = null;
    if (bar.style.opacity === '1') { bar.style.width = '100%'; setTimeout(function () { bar.style.opacity = 0; setTimeout(function () { bar.style.width = '0'; }, 200); }, 180); }
  }
  if (window.fetch) {
    var f0 = window.fetch;
    window.fetch = function () {
      pend++; if (!tm) tm = setTimeout(mostra, 350);
      return f0.apply(this, arguments).then(function (r) { fim(); return r; }, function (e) { fim(); throw e; });
    };
  }

  // Efeito elástico: rolou além do topo/fim, estica e volta com mola
  var acum = 0, solta = null;
  addEventListener('wheel', function (e) {
    var c = document.querySelector('.content'); if (!c || e.ctrlKey) return;
    if (e.target.closest && e.target.closest('.ov,.as-panel,.menu')) return;
    var se = document.scrollingElement, noTopo = se.scrollTop <= 0, noFim = se.scrollTop + innerHeight >= se.scrollHeight - 1;
    if (!((noTopo && e.deltaY < 0) || (noFim && e.deltaY > 0))) return;
    acum = Math.max(-40, Math.min(40, acum - e.deltaY * .15));
    c.style.transform = 'translateY(' + (acum * .6) + 'px)';
    clearTimeout(solta);
    solta = setTimeout(function () {
      anima(c, [{ transform: 'translateY(' + (acum * .6) + 'px)' }, { transform: 'none' }], { duration: 380, easing: MOLA });
      c.style.transform = ''; acum = 0;
    }, 90);
  }, { passive: true });
})();
