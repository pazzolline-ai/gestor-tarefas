/* Acabamento do Painel Lucas — revisão de design (regras anti-"cara de IA" do Hallmark/Unslop).
   Injetado só no Controle (montar.py). Não mexe no Gestor do escritório.
   1) Sem degradê roxo-azul: destaques usam a cor de acento do tema (--acc), sólida.
   2) Rótulos sem CAIXA ALTA espaçada: texto normal, um passo menor, mais legível no celular.
   3) Nada de "transition: all": só as propriedades que mudam. */
(function () {
  'use strict';
  var css = '' +
    /* 1. Degradês roxo-azul -> acento sólido */
    '.nm-ic,.nm-go{background:var(--acc)!important}' +
    '.nm-go{box-shadow:0 8px 20px -10px var(--acc)!important}' +
    '.nm-bar i,.clk-b i,.clk-lin .bar i{background:var(--acc)!important}' +
    '.next-meet.urg{background:var(--acc)!important}' +
    '.wa-ic[style*="gradient"]{background:var(--acc)!important}' +
    /* 2. Rótulos: sem caixa alta e sem espaçamento de letras */
    '.brand span,.ph h2,.prio,.cal .dw,.kv .l,.sec-t,.ws-tag,.gs-g,.nav-g,.clock-m small,.av-t' +
    '{text-transform:none!important;letter-spacing:0!important}' +
    '.ph h2,.kv .l,.sec-t,.gs-g,.nav-g,.cal .dw{font-size:12px!important}' +
    /* 3. Transição só do que muda */
    '.qd{transition-property:background-color,border-color,color,box-shadow,transform!important}';
  var st = document.createElement('style'); st.id = 'acabamento'; st.textContent = css;
  document.head.appendChild(st);
})();
