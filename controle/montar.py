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
    ("mk.app_nome||'Gestor de Tarefas'", "mk.app_nome||'Painel Lucas'", 2),
    ("mk.app_sub||'Londe & Rodrigues'", "mk.app_sub||'Lucas Pazolline'", 1),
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
s = antes + '<script>' + mov + '</script><script>' + acab + '</script><script>' + ico + '</script>' + sep + depois

saida = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else raiz / 'controle' / 'index.html')
saida.parent.mkdir(parents=True, exist_ok=True)
saida.write_text(s, encoding='utf-8')
print('Controle montado:', saida, len(s), 'bytes')
