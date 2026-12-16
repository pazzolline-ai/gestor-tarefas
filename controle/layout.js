/* Layout do Painel Lucas (16/12/2026). Injetado só no Controle (montar.py); o Gestor do escritório não muda.
   1) Barra de cima em uma linha só. 2) Menu: lista rola, rodapé fica fixo e inteiro.
   3) Abas repetidas do menu somem no computador. 4) Cartões do funil não cortam os botões. */
(function () {
  'use strict';
  var css =
    '@media(min-width:1100px){' +
      'header.top{flex-wrap:nowrap}' +
      'header.top h1{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}' +
      'header.top h1 small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      'header.top>*{flex-shrink:0}header.top>h1{flex:1 1 0;min-width:170px}' +
      'header.top #btnBusca{flex:0 1 235px;min-width:120px;overflow:hidden}' +
      'header.top #btnMuse .hide-m,header.top #btnAs .hide-m,header.top .me-chip>span:not(.avi){display:none}' +
      'header.top #btnMuse,header.top #btnAs{width:40px;padding:0;justify-content:center}' +
      'header.top .me-chip{padding:3px}' +
      /* filtro de responsável só onde filtra lista; se estiver ligado, aparece sempre */
      ':root:not([data-filtra]) header.top #respFilter{display:none}' +
      'header.top #respFilter{max-width:190px}' +
      /* o menu aberto já mostra as mesmas opções */
      ':root:not([data-side="mini"]) #view>.mod-tabs{display:none}' +
      '.side{overflow:hidden!important}' +
      '.side .nav>*{flex-shrink:0}' +
      '.side .nav{flex:1 1 0;min-height:120px;overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:var(--line2) transparent}' +
      '.side .side-foot{flex:none;margin-top:0;border-top:1px solid var(--line);padding:12px 8px 2px}' +
      '.side .side-foot .online-row,.side .side-foot>span:last-child,.side .side-foot>span:empty{display:none}' +
    '}' +
    '@media(min-width:1100px) and (max-width:1500px){:root[data-filtra] header.top #btnBusca kbd,:root[data-filtra] header.top .next-meet .nm-sep,:root[data-filtra] header.top .next-meet .nm-t{display:none}}' +
    '@media(min-width:1100px) and (max-width:1240px){header.top .next-meet .nm-sep,header.top .next-meet .nm-t,header.top #btnBusca kbd{display:none}}' +
    '@media(min-width:1100px) and (max-height:1000px){.side .clock{display:none!important}}' +
    '.wa-card{min-width:0}.wa-card .ac{flex-wrap:wrap}.wa-card .nm{overflow-wrap:anywhere}';
  var st = document.createElement('style'); st.id = 'ctl-layout'; st.textContent = css;
  document.head.appendChild(st);
})();
