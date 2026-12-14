/* ============================================================================
 * Ponte do Assistente — Gestor de Tarefas (Gestão Lucas)
 * ----------------------------------------------------------------------------
 * O QUE É: adaptador de IA independente de provedor para o Assistente do
 * Gestor. Ele implementa a mesma interface que o Assistente já espera
 * (um objeto com `json(mensagens, opts)` que devolve {resposta, acoes, drive})
 * e é ligado em `asAbrir()`, DEPOIS do caminho do Claude e do GT.ia, ANTES
 * do aviso "não disponível".
 *
 * O QUE NÃO É: o Muse NÃO roda dentro do aplicativo — não existe API/SDK
 * público do Muse para embutir. O Muse mantém o cérebro do Assistente
 * (prompt, regras e ações, em index.html) através do GitHub; as respostas
 * ao vivo vêm do provedor configurado aqui (Ollama local, Anthropic ou
 * OpenAI-compatível). Nenhuma chave é enviada ao repositório: tudo fica
 * só no localStorage deste aparelho.
 *
 * INSTALAÇÃO (no repositório):
 * 1) Copiar esta pasta `assistente-ponte/` para a raiz do repositório.
 * 2) Em index.html, antes do <script> principal, adicionar:
 *      <script src="assistente-ponte/ponte.js"></script>
 * 3) Em `asAbrir()`, depois da linha do GT.ia, adicionar:
 *      if(!AS.sample&&window.ASPonte&&ASPonte.sample)AS.sample=ASPonte.sample();
 * 4) Em `asPainel()`, no cabeçalho, depois do botão #asVoz, adicionar:
 *      <button class="btn ghost sm" id="asCfg" title="Configurar IA" aria-label="Configurar IA">⚙️</button>
 *    e, em asPainel(), depois da linha do #asFechar, adicionar:
 *      $('#asCfg').addEventListener('click',()=>window.ASPonte&&ASPonte.abrirConfig());
 * ========================================================================== */
(function(){
'use strict';

var CHAVE='cs.iaPonte'; // só no localStorage deste aparelho — nunca vai ao GitHub

function padrao(){
  return {
    provider:'ollama',              // 'ollama' | 'anthropic' | 'openai' | 'ponte'
    ollamaUrl:'http://localhost:11434',
    ollamaModel:'llama3.1',
    anthropicModel:'claude-sonnet-4-5',
    anthropicKey:'',
    openaiUrl:'https://api.openai.com/v1',
    openaiModel:'gpt-4o-mini',
    openaiKey:'',
    ponteUrl:'http://localhost:8787'
  };
}

function ler(){
  try{return Object.assign(padrao(),JSON.parse(localStorage.getItem(CHAVE)||'{}'));}
  catch(e){return padrao();}
}
function salvar(cfg){
  try{localStorage.setItem(CHAVE,JSON.stringify(cfg));}catch(e){}
}

function erro(msg){
  var er=new Error(msg);er.fromFn=true;return er; // fromFn faz o Assistente mostrar a mensagem
}

/* As mensagens chegam como [{role:'user',content:asInstr()}, ...histórico].
 * A primeira é o prompt do sistema disfarçado de usuário: vira 'system'. */
function paraChat(msgs){
  var out=(msgs||[]).map(function(m,i){
    return {role:(i===0?'system':m.role),content:String(m.content||'')};
  });
  return out;
}
function extrairJson(texto){
  var t=String(texto||'');
  var a=t.indexOf('{'),b=t.lastIndexOf('}');
  if(a<0||b<a)return {resposta:t.trim()||'Não consegui responder agora.'};
  try{return JSON.parse(t.slice(a,b+1));}
  catch(e){return {resposta:t.trim()||'Não consegui responder agora.'};}
}
async function lerErro(r){
  var t='';try{t=await r.text();}catch(e){}
  try{var j=JSON.parse(t);return (j&&j.error&&(j.error.message||j.error))||t||('HTTP '+r.status);}
  catch(e){return t||('HTTP '+r.status);}
}

async function chamarOllama(cfg,msgs,signal){
  var r=await fetch(cfg.ollamaUrl.replace(/\/+$/,'')+'/api/chat',{
    method:'POST',signal:signal,
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({model:cfg.ollamaModel,messages:paraChat(msgs),stream:false,options:{temperature:0.2}})
  });
  if(!r.ok)throw erro('Ollama respondeu com erro: '+await lerErro(r)+' — confira se o Ollama está rodando e se o modelo "'+cfg.ollamaModel+'" está instalado (ollama pull '+cfg.ollamaModel+').');
  var j=await r.json();
  return String((j.message&&j.message.content)||'');
}

async function chamarAnthropic(cfg,msgs,signal){
  var chat=paraChat(msgs);
  var system=(chat[0]&&chat[0].role==='system')?chat[0].content:'';
  var resto=chat.slice(system?1:0).map(function(m){return {role:m.role==='system'?'user':m.role,content:m.content};});
  var r=await fetch('https://api.anthropic.com/v1/messages',{
    method:'POST',signal:signal,
    headers:{'Content-Type':'application/json','x-api-key':cfg.anthropicKey,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},
    body:JSON.stringify({model:cfg.anthropicModel,max_tokens:2048,temperature:0.2,system:system,messages:resto})
  });
  if(!r.ok)throw erro('Anthropic respondeu com erro: '+await lerErro(r)+' — confira a chave e o modelo "'+cfg.anthropicModel+'".');
  var j=await r.json();
  return ((j.content||[]).map(function(c){return c.text||'';}).join(''));
}

async function chamarOpenAI(cfg,msgs,signal){
  var r=await fetch(cfg.openaiUrl.replace(/\/+$/,'')+'/chat/completions',{
    method:'POST',signal:signal,
    headers:{'Content-Type':'application/json','Authorization':'Bearer '+cfg.openaiKey},
    body:JSON.stringify({model:cfg.openaiModel,messages:paraChat(msgs),temperature:0.2})
  });
  if(!r.ok)throw erro('O provedor respondeu com erro: '+await lerErro(r)+' — confira a URL, a chave e o modelo "'+cfg.openaiModel+'".');
  var j=await r.json();
  return String((j.choices&&j.choices[0]&&j.choices[0].message&&j.choices[0].message.content)||'');
}

async function chamarPonte(cfg,msgs,signal){
  var r=await fetch(cfg.ponteUrl.replace(/\/+$/,'')+'/chat',{
    method:'POST',signal:signal,
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({provider:cfg.provider==='ponte'?'ollama':cfg.provider,messages:msgs})
  });
  if(!r.ok)throw erro('A ponte local respondeu com erro: '+await lerErro(r)+' — confira se o servidor está rodando (node assistente-ponte/server.js).');
  var j=await r.json();
  return String(j.text||j.resposta||'');
}

function precisaDeChave(cfg){
  if(cfg.provider==='anthropic')return !cfg.anthropicKey;
  if(cfg.provider==='openai')return !cfg.openaiKey;
  return false;
}

/* Interface que o Assistente espera: { json(msgs, opts) } */
function sample(){
  var cfg=ler();
  if(precisaDeChave(cfg))return null; // sem chave não há como responder
  return {json:async function(msgs,o){
    var signal=o&&o.signal;
    var texto='';
    if(cfg.provider==='anthropic')texto=await chamarAnthropic(cfg,msgs,signal);
    else if(cfg.provider==='openai')texto=await chamarOpenAI(cfg,msgs,signal);
    else if(cfg.provider==='ponte')texto=await chamarPonte(cfg,msgs,signal);
    else texto=await chamarOllama(cfg,msgs,signal);
    return extrairJson(texto);
  }};
}

function rotulo(){
  var cfg=ler();
  return {ollama:'Ollama local',anthropic:'Anthropic',openai:'OpenAI / compatível',ponte:'Ponte local'}[cfg.provider]||cfg.provider;
}

async function testar(){
  var s=sample();
  if(!s)throw erro('Falta a chave da API. Cole a chave nas configurações e teste de novo.');
  var r=await s.json([{role:'user',content:'Responda SÓ com este JSON, sem mais nada: {"resposta":"ok"}'}],{});
  if(!r||typeof r.resposta!=='string')throw erro('O provedor respondeu fora do formato esperado.');
  return r.resposta;
}

/* ---- Tela de configurações (dentro do painel do Assistente) ---- */
function abrirConfig(){
  var cfg=ler();
  var velho=document.getElementById('asCfgBox');if(velho)velho.remove();
  var box=document.createElement('div');
  box.id='asCfgBox';
  box.style.cssText='border-top:1px solid var(--line);padding:12px 14px;display:flex;flex-direction:column;gap:8px;background:var(--panel2,#f6f6f6)';
  box.innerHTML=
    '<b style="font-size:13px">Configurar IA do Assistente</b>'+
    '<label style="font-size:12px">Provedor <select id="asCfgProv" class="sel" style="width:100%;margin-top:4px">'+
      '<option value="ollama">Ollama local (grátis, sem chave)</option>'+
      '<option value="anthropic">Anthropic (chave do Claude)</option>'+
      '<option value="openai">OpenAI / compatível</option>'+
      '<option value="ponte">Ponte local (servidor node)</option>'+
    '</select></label>'+
    '<label style="font-size:12px">Endereço / URL <input id="asCfgUrl" class="inp" style="width:100%" placeholder="http://localhost:11434"></label>'+
    '<label style="font-size:12px">Modelo <input id="asCfgModelo" class="inp" style="width:100%"></label>'+
    '<label style="font-size:12px">Chave da API (só neste aparelho) <input id="asCfgChave" class="inp" type="password" style="width:100%" placeholder="cole a chave aqui"></label>'+
    '<label style="font-size:12px">Endereço da ponte local <input id="asCfgPonte" class="inp" style="width:100%" placeholder="http://localhost:8787"></label>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm pri" id="asCfgTestar" type="button">Testar conexão</button>'+
    '<button class="btn sm" id="asCfgSalvar" type="button">Salvar</button>'+
    '<button class="btn sm ghost" id="asCfgFechar" type="button">Fechar</button></div>'+
    '<span id="asCfgMsg" style="font-size:12px;color:var(--dim)">A chave fica guardada só neste aparelho, no navegador. Nada vai para o GitHub. O Muse não roda dentro do aplicativo: ele mantém o prompt e as regras do Assistente; as respostas ao vivo vêm do provedor escolhido aqui.</span>';
  var painel=document.getElementById('asPanel');
  var corpo=document.getElementById('asBody');
  if(painel&&corpo)painel.insertBefore(box,corpo.nextSibling);
  else document.body.appendChild(box);

  var prov=box.querySelector('#asCfgProv'),url=box.querySelector('#asCfgUrl'),
      modelo=box.querySelector('#asCfgModelo'),chave=box.querySelector('#asCfgChave'),
      ponte=box.querySelector('#asCfgPonte'),msg=box.querySelector('#asCfgMsg');
  prov.value=cfg.provider;ponte.value=cfg.ponteUrl;
  function preencher(){
    if(prov.value==='ollama'){url.value=cfg.ollamaUrl;modelo.value=cfg.ollamaModel;chave.value='';}
    else if(prov.value==='anthropic'){url.value='https://api.anthropic.com';modelo.value=cfg.anthropicModel;chave.value=cfg.anthropicKey;}
    else if(prov.value==='openai'){url.value=cfg.openaiUrl;modelo.value=cfg.openaiModel;chave.value=cfg.openaiKey;}
    else{url.value=cfg.ponteUrl;modelo.value=cfg.ollamaModel;chave.value='';}
    url.disabled=(prov.value==='anthropic');
    chave.disabled=(prov.value==='ollama'||prov.value==='ponte');
  }
  prov.addEventListener('change',preencher);preencher();
  function coletar(){
    var c=ler();c.provider=prov.value;c.ponteUrl=ponte.value.trim()||'http://localhost:8787';
    if(prov.value==='ollama'){c.ollamaUrl=url.value.trim()||'http://localhost:11434';c.ollamaModel=modelo.value.trim()||'llama3.1';}
    else if(prov.value==='anthropic'){c.anthropicModel=modelo.value.trim()||'claude-sonnet-4-5';c.anthropicKey=chave.value.trim();}
    else if(prov.value==='openai'){c.openaiUrl=url.value.trim()||'https://api.openai.com/v1';c.openaiModel=modelo.value.trim()||'gpt-4o-mini';c.openaiKey=chave.value.trim();}
    else{c.ponteUrl=url.value.trim()||'http://localhost:8787';}
    return c;
  }
  box.querySelector('#asCfgSalvar').addEventListener('click',function(){
    salvar(coletar());msg.textContent='Salvo. Feche e abra o Assistente de novo para valer.';
  });
  box.querySelector('#asCfgTestar').addEventListener('click',async function(){
    salvar(coletar()); // o teste usa a configuração salva
    msg.textContent='Testando…';
    try{var r=await testar();msg.textContent='Funcionou! Resposta do teste: '+r;}
    catch(e){msg.textContent='Não funcionou: '+(e&&e.message?e.message:e);}
  });
  box.querySelector('#asCfgFechar').addEventListener('click',function(){box.remove();});
}

window.ASPonte={ler:ler,salvar:salvar,sample:sample,rotulo:rotulo,testar:testar,abrirConfig:abrirConfig};
})();
