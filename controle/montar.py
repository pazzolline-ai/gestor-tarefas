#!/usr/bin/env python3
"""Monta o Controle a partir do Gestor de Tarefas (index.html).

O Controle é o Gestor idêntico, com dados separados (outra organização no banco,
escolhida pelo cabeçalho x-app: controle) e com o módulo de Pró-labore e folha.
Rodar: python3 controle/montar.py <saida/index.html>
Toda atualização do Gestor entra no Controle na próxima publicação.
"""
import pathlib, sys

raiz = pathlib.Path(__file__).resolve().parent.parent
s = (raiz / 'index.html').read_text(encoding='utf-8')

# Preferências do Controle ficam separadas das do Gestor (mesmo site); o login é o mesmo.
SHIM = ("<script>(function(){var S=Storage.prototype,g=S.getItem,t=S.setItem,r=S.removeItem;"
        "function P(k){k=String(k);return /^gt\\.auth/.test(k)?k:'ctl:'+k}"
        "S.getItem=function(k){return g.call(this,P(k))};S.setItem=function(k,v){return t.call(this,P(k),v)};"
        "S.removeItem=function(k){return r.call(this,P(k))}})();</script>")
MSG = "No Controle, o acesso de novas pessoas é liberado pelo Claude. Peça no chat."

trocas = [
    # dados separados do Gestor
    ("<head>", "<head>" + SHIM, 1),
    ("storageKey:'gt.auth'}}", "storageKey:'gt.auth'},global:{headers:{'x-app':'controle'}}}", 1),
    ("siteUrl:'https://pazzolline-ai.github.io/gestor-tarefas/'", "siteUrl:'https://pazzolline-ai.github.io/gestor-tarefas/controle/'", 1),
    ("sb.from('membros')", "sb.from('membros_ctl')", 1),
    ("{event:'*',schema:'public',table:'docs'}", "{event:'*',schema:'public',table:'docs',filter:'org_id=eq.00000000-0000-0000-0000-000000000000'}", 1),
    ("canalOk=st==='SUBSCRIBED'", "canalOk=false", 1),
    ("sb.channel('presenca'", "sb.channel('presenca-controle'", 1),
    ("GT.fn=async(acao,body)=>{", "GT.fn=async(acao,body)=>{body=Object.assign({app:'controle'},body||{});", 1),
    ("GT.linkAgenda=async(novo)=>{", "GT.linkAgenda=async(novo)=>{throw new Error('O link da agenda fica no Gestor de Tarefas.');", 1),
    # app de celular próprio do Controle
    ("releases/latest/download/Gestor-de-Tarefas-Instalador.exe", "releases/download/programa-windows-controle/Controle-Lucas-Instalador.exe", 1),
    ("gestor-tarefas/releases/download/app-android/Gestor-de-Tarefas.apk", "gestor-tarefas/releases/download/app-android-controle/Controle-Lucas.apk", 1),
    # nome
    ("<title>Gestor de Tarefas</title>", "<title>Painel Lucas</title>", 1),
    ("mk.app_nome||'Gestor de Tarefas'", "mk.app_nome||'Painel Lucas'", 1),
    ("o.app_nome||'Gestor de Tarefas'", "o.app_nome||'Painel Lucas'", 2),
    ("o.app_sub||'Londe & Rodrigues'", "o.app_sub||'Lucas Pazolline'", 2),
    # Painel Lucas: Financeiro (honorários e IR) também no espaço principal, onde ficam as MEIs
    ("(k!=='financeiro'||WS==='pessoal')", "(k!=='financeiro'||true)", 1),
    ("(k!=='inadimp'||WS==='pessoal')", "(k!=='inadimp'||true)", 1),
    ("const nFin=WS==='pessoal'?finAtrasados().length:0;", "const nFin=finAtrasados().length;", 1),
    ("${k==='financeiro'&&WS==='pessoal'&&nFin", "${k==='financeiro'&&nFin", 1),
    ("${WS==='pessoal'?`<div class=\"fd full\"><div class=\"sec-t\" style=\"margin:6px 0 0\">Financeiro (honorários)", "${true?`<div class=\"fd full\"><div class=\"sec-t\" style=\"margin:6px 0 0\">Financeiro (honorários)", 1),
    ("const APP_PAINEL=false;", "const APP_PAINEL=true;", 1),
    ("  if(WS!=='pessoal')return `<section class=\"panel\">${empty('O Financeiro fica no espaço Lucas.')}</section>`;\n", "", 1),
    # logo do raio como padrão do Painel
    ("function aplicarMarca(){const o=GT.org||{};", "function aplicarMarca(){const o=Object.assign({},GT.org||{});if(!o.app_logo)o.app_logo='icon-192.png';", 1),
    ("function marcaSalva(){try{return JSON.parse(localStorage.getItem('gt.marca')||'{}')||{}}catch(e){return {}}}", "function marcaSalva(){let r={};try{r=JSON.parse(localStorage.getItem('gt.marca')||'{}')||{}}catch(e){}if(!r.app_logo)r.app_logo='icon-192.png';return r}", 1),
    # Painel: assistente (com voz) visível
    ("#btnAs,.as-panel{display:none!important}", "", 1),
    ('<button class="btn" id="btnAs" hidden ', '<button class="btn" id="btnAs" ', 1),
    # Painel: o assistente se chama Muse (persona própria, voz feminina)
    ('aria-label="Abrir assistente" title="Assistente (Ctrl+J)"', 'aria-label="Abrir a Muse" title="Muse (Ctrl+J)"', 1),
    ('<span class="hide-m">Assistente</span></button>', '<span class="hide-m">Muse</span></button>', 1),
    ('<span class="hide-m">Muse</span></button>\n      <button class="btn" id="btnAs"', '<span class="hide-m">Meta</span></button>\n      <button class="btn" id="btnAs"', 1),
    ('aria-label="Assistente" hidden>', 'aria-label="Muse" hidden>', 1),
    ("<div style=\"flex:1;min-width:0\"><b>Assistente</b>", "<div style=\"flex:1;min-width:0\"><b>Muse</b>", 1),
    ('Você é o Assistente do sistema "Gestor de Tarefas" do escritório de contabilidade Londe & Rodrigues (Anápolis-GO). Fala português do Brasil, de forma direta e curta.',
     'Você é a Muse, a assistente pessoal de IA do Lucas Pazolline (contador em Anápolis-GO) dentro do Painel Lucas, o sistema dele de tarefas, empresas MEI, Imposto de Renda e financeiro. Fala português do Brasil, no feminino, de forma calorosa, direta e curta; trata o Lucas pelo nome e, quando fizer sentido, sugere o próximo passo.', 1),
    ("'Lançado pelo Assistente'", "'Lançado pela Muse'", 1),
    ("txt:'Tarefa criada pelo Assistente'", "txt:'Tarefa criada pela Muse'", 1),
    ("toast('O Assistente não está disponível", "toast('A Muse não está disponível", 1),
    ("const v=vs.find(x=>/pt[-_]BR/i.test(x.lang)&&/Google|Natural|Online|Francisca|Antonio|Luciana|Felipe/i.test(x.name))",
     "const v=vs.find(x=>/pt[-_]BR/i.test(x.lang)&&/Francisca|Luciana|Thalita|Maria|Vitoria|Google portugu/i.test(x.name))||vs.find(x=>/pt[-_]BR/i.test(x.lang)&&/Google|Natural|Online/i.test(x.name))", 1),
    # Início do Painel Lucas: ordem por importância, sem blocos repetidos (funções em controle/inicio.js)
    ("function vDashboard(){\n", (raiz / 'controle' / 'inicio.js').read_text(encoding='utf-8')
     + (raiz / 'controle' / 'textos.js').read_text(encoding='utf-8') + (raiz / 'controle' / 'experiencia.js').read_text(encoding='utf-8')
     + "function vDashboard(){\n", 1),
    ("${versHtml()}${dashTopo(all,ab,cHoje,cAtr,cAg,cConc)}", "${versHtml()}${ctlTopo(dashTopo(all,ab,cHoje,cAtr,cAg,cConc),prox)}", 1),
    ("  ${graficos(all)}\n  <div class=\"grid2\">", "  ${graficos(all)}\n  ${ctlFim({cob,prox,ag,agHtml,concl})}`;\n  return `<div class=\"grid2\">", 1),
    ("  requestAnimationFrame(vvLigar);\n", "  ctlCartoes(c);\n  requestAnimationFrame(vvLigar);\n", 1),
    ("s:t.empresaId&&empresa(t.empresaId)?empNome(t.empresaId):'',at:", "s:[t.empresaId&&empresa(t.empresaId)?empNome(t.empresaId):'',ctlAviso(t)].filter(Boolean).join(' · '),at:", 1),
    # o card do topo já mostra os atrasados; o resumo não repete
    ("+st('Honorários atrasados',brlF(va)", "+ctlNada('Honorários atrasados',brlF(va)", 1),
    # menu Prioridades com o mesmo número do "Ver tudo"
    ("nPri=priUrgentes()", "nPri=priAtivos().length", 1),
    # tarefas da rotina vêm com prioridade "media", que não existia na lista (saía "undefined")
    ("const PRI={normal:'Normal',alta:'Alta',urgente:'Urgente'};", "const PRI=Object.defineProperty({normal:'Normal',alta:'Alta',urgente:'Urgente'},'media',{value:'Normal'});", 1),
    ("const prio=p=>p&&p!=='normal'?", "const prio=p=>p&&p!=='normal'&&p!=='media'?", 1),
    # quantidade de MEIs sempre a atual
    ("guias dos '+meis.length+' clientes MEI", "guias dos clientes MEI", 1),
    ("${t.descricao?`\\n\\n${t.descricao}`:''}", "${t.descricao?`\\n\\n${ctlDesc(t)}`:''}", 1),
    ('<div style="white-space:pre-wrap">${esc(t.descricao)}</div>', '<div style="white-space:pre-wrap">${esc(ctlDesc(t))}</div>', 1),
    # Inadimplência abre no espaço principal (o menu levava a um aviso); continua pedindo a senha do Financeiro
    ("  if(WS!=='pessoal')return `<section class=\"panel\">${empty('A Inadimplência fica no espaço Lucas, junto do Financeiro.')}</section>`;\n", "", 1),
    ("<p>Na primeira entrada do dia aparece o <b>bom dia</b> com o que vence hoje, o que está atrasado e os próximos 3 dias. Clique em <b>Ver minhas tarefas</b> para ir direto ao que é seu.</p>", "<p>A tela <b>Início</b> mostra o que resolver agora. O resumo do dia fica em <b>⋯ → Resumo do dia</b>.</p><p>Em cada tela, o <b>?</b> ao lado do título explica como usar. O botão <b>…</b> guarda as ações menos usadas.</p>", 1),
    ("entra em <b>Cobranças</b>.</p>", "entra em <b>Tarefas → A cobrar</b>.</p>", 1),
    ("const NOVIDADES=[\n", "const NOVIDADES=[\n {id:'2026-12-28-simples',data:'28/12/2026',itens:['Painel mais simples: menu em 5 grupos, tela inicial curta com o que resolver agora e um botão de destaque por tela. Nada foi apagado: o que se usa pouco está no botão \u201c\u2026\u201d, em \u201cFiltros\u201d ou em uma seção que abre com um toque.','Botão \u201c?\u201d ao lado do título de cada tela explica como usar, e ao lado de palavras como DAS e Fator R explica o que significam.','A busca (Ctrl K) agora acha também ações, como trocar a senha ou fazer backup, e o significado das palavras.','Cadastro de cliente em 5 etapas curtas e tarefa nova só com o essencial. CPF, CNPJ, telefone e valores se formatam sozinhos.','Bom dia, novidades e parabéns não abrem mais sozinhos: ficam em \u201cAvisos\u201d, na tela inicial, e no botão \u201c\u2026\u201d do topo.']},\n {id:'2026-12-16-layout',data:'16/12/2026',itens:['🧭 Layout mais limpo: barra de cima em uma linha, menu com um grupo aberto por vez e sem o setor Contábil.','🏠 Início reorganizado: primeiro o que vence, depois quem está devendo, as guias DAS-MEI e a visão do escritório.','Tarefa sem responsável ou parada agora aparece avisada no topo.','Inadimplência abre direto pelo menu, com a senha do Financeiro.']},\n", 1),
    # Layout: sem o setor Contábil (tarefas antigas continuam guardadas e editáveis)
    ("const MODS=MODS_TODOS.filter(m=>m[0]!=='bpo');", "const MODS=MODS_TODOS.filter(m=>m[0]!=='bpo'&&m[0]!=='contabil');const LINK_APK='https://github.com/pazzolline-ai/gestor-tarefas/releases/download/app-android-controle/Controle-Lucas.apk';", 1),
    ("['contabil','Contábil','#3fb67e',['@contabil']],", "", 1),
    ("(tMod==='bpo'?MODS_TODOS:MODS)", "(['bpo','contabil'].includes(tMod)?MODS_TODOS:MODS)", 1),
    # filtro de setor vale só na tela Tarefas; antes acompanhava o Lucas até no Início
    ("mod:(m=>MODL[m]?m:'')(lsGet('cs.mod',''))", "mod:''", 1),
    ("}UI.view=view;if(view==='chat')chatMarcar();", "}UI.view=view;if(view!=='tarefas'&&UI.mod){UI.mod='';lsSet('cs.mod','')}lsSet('gt.navg',{geral:true});if(view==='chat')chatMarcar();", 1),
    ("{UI.mod=ds.mod;lsSet('cs.mod',UI.mod);UI.fCat='';render();return}", "{UI.mod=ds.mod;lsSet('cs.mod',UI.mod);UI.fCat='';if(UI.view==='dashboard'&&ds.mod)go('tarefas');else render();return}", 1),
    ("  const v=$('#view');\n  try{v.innerHTML=({dashboard:", "  document.documentElement.toggleAttribute('data-filtra',!!UI.resp||['tarefas','cobrancas','agenda','relatorios','prioridades'].includes(UI.view));\n  const v=$('#view');\n  try{v.innerHTML=({dashboard:", 1),
    # Inadimplência quebrava quando o cliente já tinha cobrança registrada (função só existia em outra tela)
    ("' · cobrado '+quando(ult)", "' · cobrado '+(d=>d<=0?'hoje':d===1?'ontem':'há '+d+' dias')(dias(String(ult).slice(0,10),hoje()))", 1),
    # menu: um grupo aberto por vez
    ("const op=aberto[id]||(cur&&cur[0]===id);", "const mao=Object.keys(aberto).find(k=>k!=='geral');const op=mao?(mao===id&&aberto[id]):(cur&&cur[0]===id);", 1),
    ("const op=!box.classList.contains('open');a[g.dataset.navg]=op;lsSet('gt.navg',a);", "const op=!box.classList.contains('open');Object.keys(a).forEach(k=>{if(k!=='geral')delete a[k]});a[g.dataset.navg]=op;lsSet('gt.navg',a);box.parentElement.querySelectorAll('.nav-grp.open').forEach(x=>{if(x!==box)x.classList.remove('open')});", 1),
    # Experiência simplificada (controle/experiencia.js): menu por assunto, Início novo, telas e formulários arrumados
    ("  const navG=WS==='pessoal'?navHtml:navAgrupar(navHtml);", "  const navG=WS==='pessoal'?navHtml:ctlMenu(navHtml);", 1),
    ("({dashboard:vDashboard,", "({dashboard:ctlInicio,", 1),
    ("}[UI.view]||vDashboard)()", "}[UI.view]||ctlInicio)()", 1),
    ("try{nmAplicar()}catch(e){}\n", "try{nmAplicar()}catch(e){}try{ctlDepois()}catch(e){console.error(e)}\n", 1),
    ("const f=$('#modalRoot').querySelector('input:not([type=hidden]),select,textarea');", "try{ctlModal()}catch(e){console.error(e)}const f=$('#modalRoot').querySelector('input:not([type=hidden]),select,textarea');", 1),
    # nada abre sozinho na frente do trabalho: vira aviso no Início e continua no menu "…"
    ("lsSet(k,true);festaShow(hj);", "lsSet(k,true);", 1),
    ("festaShow(null,`<div class=\"fe-trofeu\"", "ctlFesta(`<div class=\"fe-trofeu\"", 1),
    ("function bomDiaCheck(){\n", "function bomDiaCheck(){if(!CX.dia)return;\n", 1),
    ("function novidadesCheck(){", "function novidadesCheck(){if(!CX.nov)return;", 1),
    ("    tempoSenhaModal(true)}\n", "    ctlAvisoSenha()}\n", 1),
    ("{lsSet(k,true);ferShow(fs[0])}", "{lsSet(k,true)}", 1),
    # busca por sinônimos, ações e dicionário
    ("hit(l+' '+(NAV_LBL[k]||''))", "hit(l+' '+(NAV_LBL[k]||'')+ctlSin(k))", 1),
    ("telaRow(k,NAV_LBL[k]||l)).join('')", "telaRow(k,CX_NOME[k]||NAV_LBL[k]||l,(CX_GUIA[k]||{}).d)).join('')", 1),
    ("    $('#gsRes').innerHTML=h||'<div class=\"empty\">Nada encontrado.</div>';", "    h+=ctlBusca(q);$('#gsRes').innerHTML=h||'<div class=\"empty\">Nada encontrado. Tente outra palavra, como o nome do cliente ou parte do CNPJ.</div>';", 1),
    ("el.textContent=m;el.classList.toggle('err'", "m=ctlErro(m);el.textContent=m;el.classList.toggle('err'", 1),
    ("tmr=setTimeout(()=>{el.hidden=true},", "tmr=setTimeout(()=>{el.hidden=true},String(m).length>40?Math.max(ms||0,String(m).length*60):", 1),
]
for de, para, n in trocas:
    c = s.count(de)
    if (n is None and c < 1) or (n is not None and c != n):
        sys.exit(f'Controle: trecho do Gestor mudou ({c}x, esperado {n}): {de[:70]}')
    s = s.replace(de, para)

# Movimento (animações de interface) — só no Painel Lucas
mov = (raiz / 'controle' / 'movimento.js').read_text(encoding='utf-8')
antes, sep, depois = s.rpartition('</body></html>')
if not sep:
    sys.exit('Controle: fim do </body> não encontrado')
acab = (raiz / 'controle' / 'acabamento.js').read_text(encoding='utf-8')
ico = (raiz / 'controle' / 'icones.js').read_text(encoding='utf-8')
lay = (raiz / 'controle' / 'layout.js').read_text(encoding='utf-8')
exp = (raiz / 'controle' / 'experiencia.css').read_text(encoding='utf-8')
s = antes + '<script>' + mov + '</script><script>' + acab + '</script><script>' + ico + '</script><script>' + lay + '</script><style id="cx">' + exp + '</style>' + sep + depois

saida = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else raiz / 'controle' / 'index.html')
saida.parent.mkdir(parents=True, exist_ok=True)
saida.write_text(s, encoding='utf-8')
print('Controle montado:', saida, len(s), 'bytes')
