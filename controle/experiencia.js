/* ---------- Experiência do Painel Lucas (28/12/2026) ----------
   Entra dentro do sistema pelo montar.py; só no Painel, o Gestor do escritório não muda.
   A regra desta camada: arrumar sem tirar nada. Botões, filtros e campos são MOVIDOS (nunca recriados
   nem apagados), para continuarem com os mesmos cliques, ids e permissões do sistema.
   1) Menu e busca  2) Cabeçalho e ajuda  3) Início  4) Arrumação das telas  5) Formulários  6) Cliques */

/* ================= Peças de montar ================= */
const CX={ab:{},fim:0};                       // o que está aberto ou recolhido, enquanto o Painel está na tela
const cxEl=h=>{const t=document.createElement('template');t.innerHTML=h.trim();return t.content.firstElementChild};
const cxQ=(r,s)=>r?[...r.querySelectorAll(s)]:[];
const cxTxt=e=>String(e&&e.textContent||'').replace(/\s+/g,' ').trim();
const cxPainel=(v,re)=>cxQ(v,':scope>.panel,:scope>*>.panel').find(p=>re.test(cxTxt(p.querySelector('h2'))));
// Seção recolhida: guarda os blocos secundários com um título claro
function cxDobra(nos,key,titulo,op){nos=nos.filter(Boolean);if(!nos.length)return null;op=op||{};
  const ab=key in CX.ab?CX.ab[key]:!!op.aberto;
  const d=cxEl(`<details class="cx-d" data-cxd="${key}" ${ab?'open':''}><summary><b>${titulo}</b>${op.sub?`<span>${op.sub}</span>`:''}${svg('r',2)}</summary><div class="cx-db"></div></details>`);
  nos[0].before(d);const b=d.lastElementChild;nos.forEach(n=>b.appendChild(n));return d}
// Menu "…" com as ações usadas de vez em quando
function cxMais(nos,rotulo){nos=nos.filter(Boolean);if(!nos.length)return null;
  const m=cxEl(`<span class="cx-m"><button type="button" class="btn sm icon cx-mb" data-cxm aria-haspopup="true" aria-expanded="false" aria-label="${rotulo||'Mais opções'}" title="${rotulo||'Mais opções'}">${svg('more')}</button><span class="cx-mp" hidden></span></span>`);
  nos.forEach(n=>m.lastElementChild.appendChild(n));return m}
const cxRot=(b,t)=>{if(!b)return b;b.classList.remove('xbtn','icon','pri','warn');b.classList.add('btn');b.textContent=t;b.style.cssText='';return b};
// Botão "Filtros": mostra quantos estão ligados; os campos aparecem numa faixa logo abaixo
function cxFiltros(bar,nos,key,n){nos=nos.filter(Boolean);if(!nos.length)return null;const ab=!!CX.ab[key];
  const b=cxEl(`<button type="button" class="btn sm cx-fb${n?' on':''}" data-cxf="${key}" aria-expanded="${ab}">${svg('down',2)}Filtros${n?` <em>${n}</em>`:''}</button>`);
  const p=cxEl(`<div class="cx-fp" data-cxfp="${key}" ${ab?'':'hidden'}></div>`);
  nos.forEach(x=>p.appendChild(x));bar.after(p);return b}
const cxCampo=(rot,no)=>{if(!no)return null;const l=cxEl(`<label class="cx-ff"><span>${rot}</span></label>`);l.appendChild(no);return l};
// Filtros de setor e responsável: comandam os mesmos campos que ficavam na barra de cima
function cxSetor(){const ms=MODS.filter(m=>!telaOculta('@'+m[0]));return cxCampo('Setor',cxEl(`<select class="sel" data-cxvai="modFilter">${telaOculta('@')&&UI.mod?'':'<option value="">Todos</option>'}${ms.map(([k,l])=>`<option value="${k}" ${UI.mod===k?'selected':''}>${esc(l)}</option>`).join('')}</select>`))}
function cxResp(){return cxCampo('Responsável',cxEl(`<select class="sel" data-cxvai="respFilter"><option value="">Todos</option>${responsaveis().map(r=>`<option ${UI.resp===r?'selected':''}>${esc(r)}</option>`).join('')}</select>`))}
function cxQuando(iso){const d=dias(String(iso).slice(0,10),hoje());return d<=0?'hoje, '+esc(String(iso).slice(11,16)||''):d===1?'ontem':'há '+d+' dias'}
const cxDia=d=>d===hoje()?'hoje':d===addD(hoje(),1)?'amanhã':DSEM[toD(d).getDay()].toLowerCase()+', '+fmt(d).slice(0,5);
// Datas do ano corrente sem o ano: "24/12", não "24/12/2026"
function cxDatas(no){const y='/'+hoje().slice(0,4),w=document.createTreeWalker(no,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode())if(n.data.includes(y))n.data=n.data.split(y).join('')}

/* ================= 1) Menu ================= */
// '@' é a lista de tarefas. Só a ordem visual muda: quem pode ver o quê continua vindo do sistema (navHtml e telaOculta).
const CTL_MENU=[['','','',['dashboard','@','agenda','empresas']],
 ['cxfin','Financeiro','money',['financeiro','inadimp','waspeed','reembolso']],
 ['cxfis','Fiscal e folha','rel',['dasmei','notas','folha','irpf','obrigacoes','simples']],
 ['cxpro','Processos','shield',['abertura','baixa','alvaras','protocolos','salmat']],
 ['cxven','Vendas','wa',['whats','propostas','prospec','crm']],
 ['cxesc','Escritório','team',['mural','equipe','rendimento','carga','relatorios','acessos']],
 ['','','',['saude','manual']]];
const CX_NOME={tarefas:'Tarefas',cobrancas:'A cobrar',prioridades:'Prioridades',empresas:'Clientes',crm:'Histórico de contatos',whats:'WhatsApp e funil',manual:'Ajuda',baixa:'Baixa de empresa',acessos:'Acessos',waspeed:'Envio de boletos',rendimento:'Rendimento da equipe',notas:'Emissão de nota fiscal',alvaras:'Alvarás'};
const CX_TAR=['tarefas','prioridades','cobrancas'];
function cxGrupo(k){return CTL_MENU.find(g=>g[0]&&g[3].includes(k))}
function ctlMenu(navHtml){
  const t=document.createElement('div');t.innerHTML=navHtml;const bmap={};t.querySelectorAll('button[data-go]').forEach(b=>{bmap[b.dataset.go]=b.outerHTML});
  const verTar=!telaOculta('@')&&!!bmap.tarefas,emTar=CX_TAR.includes(UI.view),usados=new Set(['tarefas','prioridades','cobrancas']);
  const bt=k=>{usados.add(k);if(!bmap[k])return '';const e=cxEl(navBtn(k,bmap)),s=e.querySelector('span:not(.ct)');if(s&&CX_NOME[k])s.textContent=CX_NOME[k];return e.outerHTML};
  const atr=()=>{const h=hoje();return tarefas().filter(x=>x.status!=='concluida'&&atrT(x,h)).length};
  const tar=()=>{const soltas=['prioridades','cobrancas'].map(k=>bmap[k]?cxEl(navBtn(k,bmap)):null).filter(Boolean);
    soltas.forEach(e=>{const s=e.querySelector('span:not(.ct)');if(s)s.textContent=CX_NOME[e.dataset.go];if(verTar)e.hidden=true});   // viram abas dentro de Tarefas
    const n=verTar?atr():0;
    // Quem não vê "todas as tarefas" continua com a entrada de cada setor liberado
    const setores=verTar||!bmap.tarefas?'':MODS.map(m=>'@'+m[0]).filter(k=>NAV_LBL[k]&&!telaOculta(k)).map(k=>navBtn(k,bmap)).join('');
    return (verTar?`<button class="${emTar?'on':''}" data-go="tarefas" data-modgo="">${svg('task')}<span>Tarefas</span>${n?`<span class="ct" title="${plural(n,'tarefa atrasada','tarefas atrasadas')}">${n}</span>`:''}</button>`:setores)+soltas.map(e=>e.outerHTML).join('')};
  const salvo=lsGet('gt.navg',{geral:true})||{},mao=Object.keys(salvo).find(k=>k!=='geral'),cur=cxGrupo(UI.view);
  const grupo=(id,l,ic,html)=>{const op=mao?(mao===id&&salvo[id]):(cur&&cur[0]===id),tem=/class="ct"/.test(html);
    return `<div class="nav-grp cx-g ${op?'open':''}"><button class="nav-gh" data-navg="${id}" aria-expanded="${!!op}">${svg(ic)}<span>${l}</span>${tem?'<i class="cx-pt" title="Tem algo pedindo atenção"></i>':''}<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg></button><div class="nav-gb">${html}</div></div>`};
  const partes=CTL_MENU.map(([id,l,ic,its])=>{const html=its.map(k=>k==='@'?tar():bt(k)).join('');return !html?'':id?grupo(id,l,ic,html):html});
  // Tela nova do Gestor que ainda não tem lugar definido: aparece aqui, nunca some
  const extra=Object.keys(bmap).filter(k=>!usados.has(k)).map(bt).join('');
  if(extra)partes.splice(partes.length-1,0,grupo('cxout','Mais telas','more',extra));
  return partes.join('')}

/* Busca (Ctrl K): acha telas por outros nomes, ações do sistema e o dicionário */
const CX_SIN={dashboard:'inicio home resumo painel',tarefas:'afazeres pendencias lista',prioridades:'urgente critico importante',cobrancas:'cobrar equipe atrasadas',agenda:'calendario compromisso reuniao horario',empresas:'clientes cadastro cnpj ficha carteira',financeiro:'honorarios receber receita dinheiro mensalidade pagamento caixa',inadimp:'devedores atrasados devendo cobrar honorarios',reembolso:'viagem km quilometro combustivel',waspeed:'boletos waspeed enviar cobranca whatsapp',dasmei:'guia mei das pgmei emitir imposto mensal',notas:'nf nota fiscal nfse emitir emissor',folha:'salario pro-labore recibo inss fgts funcionario',irpf:'ir declaracao imposto pessoa fisica',obrigacoes:'prazos fiscais declaracoes calendario fiscal',simples:'aliquota anexo calculadora fator r calcular imposto',abertura:'abrir empresa cnpj novo constituicao',baixa:'fechar encerrar distrato empresa',alvaras:'licenca bombeiro vigilancia prefeitura vencimento',protocolos:'junta orgao pedido processo exigencia',salmat:'maternidade inss beneficio',whats:'whatsapp leads funil contatos conversa vendas campanha',propostas:'orcamento comercial preco',prospec:'leads google maps prospeccao buscar empresas',crm:'contatos retorno historico ligacao relacionamento',mural:'avisos recados aniversario',equipe:'colaboradores pessoas funcionarios usuarios',rendimento:'desempenho produtividade',carga:'sobrecarga contratacao',relatorios:'numeros indicadores excel pdf estatisticas',acessos:'permissao usuario liberar senha',saude:'treino dieta peso agua',manual:'ajuda manual sugestao como usar duvida'};
function ctlSin(k){return ' '+(CX_NOME[k]||'')+' '+(CX_SIN[k]||'')+' '+((CX_GUIA[k]||{}).d||'')}
const CX_ACOES=[['btnNova','Criar tarefa','nova adicionar'],['data-nova-emp','Cadastrar cliente','nova empresa adicionar cnpj'],['btnImport','Importar clientes de planilha','excel csv'],['btnTema','Mudar entre claro e escuro','tema cor aparencia'],['btnSkin','Aparência do sistema','cor tema compacto'],['btnBackup','Backup e restauração','copia seguranca salvar'],['btnSenha','Trocar a senha','senha acesso'],['btnSenhaT','Tempo da senha','bloqueio pedir senha'],['btnPerfil','Meu perfil','foto nome'],['btnPrazos','Prazos padrão','checklist categoria'],['btnRotinas','Rotinas mensais','repetir automatico'],['btnUsers','Usuários do sistema','permissao acesso'],['btnWA','Importar do WhatsApp','conversa mencao'],['btnEnd','Endereço do escritório','localizacao mapa'],['btnMuse','Muse da Meta','ia inteligencia'],['btnAs','Abrir a Muse','assistente ia perguntar'],['btnInstalar','Instalar no celular ou computador','aplicativo app programa'],['btnSug','Enviar sugestão','melhoria ideia'],['btnSair','Sair','logout desconectar'],['cxNov','Ver novidades do sistema','atualizacao mudou'],['cxDia','Resumo do dia','bom dia versiculo']];
function ctlBusca(q){if(!q)return '';const h=t=>norm(t).includes(q);
  const ac=CX_ACOES.filter(([id,l,s])=>{if(!h(l+' '+s))return false;if(id==='data-nova-emp')return podeCadastro();const b=document.getElementById(id);return b&&!b.hidden}).slice(0,5);
  const gl=q.length>1?Object.keys(CX_GLOSS).filter(h).slice(0,3):[];
  return (ac.length?'<div class="gs-g">Ações</div>'+ac.map(([id,l])=>`<div class="row" ${id==='data-nova-emp'?'data-nova-emp':`data-cxacao="${id}"`}><div class="main-t"><div>${l}</div></div>${svg('r',2)}</div>`).join(''):'')
   +(gl.length?'<div class="gs-g">O que significa</div>'+gl.map(k=>`<div class="cx-gl"><b>${esc(k)}</b><span>${esc(CX_GLOSS[k])}</span></div>`).join(''):'')}

/* ================= 2) Cabeçalho, avisos e ajuda ================= */
// Coisas usadas de vez em quando saem da barra de cima e entram no menu "…" (os mesmos botões)
(function(){const m=document.getElementById('menuMais');if(!m)return;
  const mk=(id,ic,t)=>cxEl(`<button class="btn" id="${id}" type="button" role="menuitem">${svg(ic)}${t}</button>`);
  const ini=m.firstChild;['btnNav','btnMuse'].forEach(id=>{const b=document.getElementById(id);if(!b)return;const s=b.querySelector('span');if(s)s.classList.remove('hide-m');if(id==='btnNav'&&!s)b.append('Acessar a web');if(id==='btnMuse'&&s)s.textContent='Muse da Meta';m.insertBefore(b,ini)});
  m.insertBefore(mk('cxDia','cal','Resumo do dia'),ini);m.insertBefore(mk('cxNov','spark','Novidades do sistema'),ini)})();
let CX_FESTA='',CX_SENHA=false;
function ctlFesta(html){CX_FESTA=html;if(UI.view==='dashboard')render()}
function ctlAvisoSenha(){CX_SENHA=true;if(UI.view==='dashboard')render()}
function cxVerNovidades(){const ult=NOVIDADES[0].id;if(lsGet('gt.novidades',null)===ult)lsSet('gt.novidades',(NOVIDADES[1]||{}).id||'');CX.nov=true;novidadesCheck();CX.nov=false;setTimeout(()=>{if(UI.view==='dashboard')render()},50)}
function cxVerDia(){lsSet('gt.bomdia.'+(UID||'')+'.'+hoje(),false);CX.dia=true;bomDiaCheck();CX.dia=false;if(!document.getElementById('bomDia'))toast('O resumo do dia aparece quando você está conectado ao sistema.')}
// O que antes abria janela sozinho agora fica nesta lista, e a pessoa abre se quiser
function ctlAvisos(){const l=[],ad=(tx,b)=>l.push(`<div class="cx-av"><span>${tx}</span>${b||''}</div>`);
  if(mode==='db'&&!canWrite)ad('<b>Seu acesso é só de visualização.</b> Para criar ou alterar, fale com a diretoria.');
  if(mode==='local')ad('<b>Modo local.</b> Os dados ficam salvos só neste navegador.');
  if(CX_FESTA)ad('<b>Você bateu a meta da semana.</b>','<button class="btn sm" data-cxfesta>Ver</button>');
  if(WS!=='pessoal'){const hj=aniversariantes().filter(p=>p.a.dias===0);if(hj.length)ad(`<b>Aniversário hoje:</b> ${hj.map(p=>esc(p.nome)).join(', ')}`,'<button class="btn sm" data-festa>Comemorar</button>');
    const nv=muralNovos();if(nv&&!telaOculta('mural'))ad(`<b>${plural(nv,'aviso novo','avisos novos')}</b> no mural`,'<button class="btn sm" data-go="mural">Ler</button>');
    const eu=equipeLista().find(p=>souEu(p.nome)),d=eu&&rdDoc(eu.nome),n=rdMeusAlertas();
    if(eu&&rdVeAlerta(eu.nome,d))ad('<b>Seu rendimento precisa de atenção.</b> '+esc((d.motivos||[]).join(', ')),'<button class="btn sm" data-go="rendimento">Ver</button>');
    else if(n)ad(`<b>${plural(n,'pessoa precisa','pessoas precisam')} de feedback</b> sobre o rendimento`,'<button class="btn sm" data-go="rendimento">Ver</button>')}
  const v=lsGet('gt.novidades',null);if(mode==='db'){if(v===null)lsSet('gt.novidades',NOVIDADES[0].id);else if(v!==NOVIDADES[0].id)ad('<b>O sistema foi atualizado.</b> Veja o que mudou.','<button class="btn sm" data-cxacao="cxNov">Ver</button>')}
  let semTempo=false;try{semTempo=localStorage.getItem('gt.senhaTempo')==null}catch(e){}
  if(CX_SENHA&&semTempo)ad('<b>Escolha por quanto tempo</b> o sistema lembra a sua senha neste aparelho.','<button class="btn sm" data-cxacao="btnSenhaT">Escolher</button><button class="btn ghost sm" data-cxsenhanao>Agora não</button>');
  return l}
function cxTermos(txt,max){const o=[];for(const k of Object.keys(CX_GLOSS).sort((a,b)=>b.length-a.length)){if(o.length>=max)break;const re=new RegExp('(^|[^A-Za-zÀ-ú0-9-])'+k.replace(/[.*+?^${}()|[\]\\\/]/g,'\\$&')+'($|[^A-Za-zÀ-ú0-9-])');if(re.test(txt)&&!o.some(x=>x.includes(k)))o.push(k)}return o}
function cxAjuda(k){const g=CX_GUIA[k];if(!g)return;const tm=cxTermos(document.getElementById('view').textContent,6);
  openModal(`${mh('Como usar: '+esc(CX_NOME[k]||(VIEWS.find(x=>x[0]===k)||[,k])[1]))}<div class="mb"><p class="cx-aj">${esc(g.d)}</p><ol class="cx-ps">${g.p.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>${tm.length?`<div class="sec-t">Palavras desta tela</div>${tm.map(x=>`<div class="cx-gl"><b>${esc(x)}</b><span>${esc(CX_GLOSS[x])}</span></div>`).join('')}`:''}</div><div class="mf">${telaOculta('manual')?'':'<button class="btn" data-go="manual">Abrir a Ajuda completa</button>'}<button class="btn pri" data-close>Entendi</button></div>`)}
function cxCabeca(){const h=document.getElementById('pageTitle'),g=CX_GUIA[UI.view];if(!h||!g)return;
  const nome=CX_TAR.includes(UI.view)&&!telaOculta('@')?'Tarefas':CX_NOME[UI.view]||(VIEWS.find(x=>x[0]===UI.view)||[,''])[1]||cxTxt(h.firstChild);
  if(h.firstChild&&h.firstChild.nodeType===3)h.firstChild.data=nome;
  let s=h.querySelector('small');if(!s){s=document.createElement('small');h.appendChild(s)}s.textContent=g.d;
  if(!h.querySelector('.cx-aq'))s.before(cxEl(`<button type="button" class="cx-aq" data-cxajuda="${UI.view}" aria-label="Como usar esta tela" title="Como usar esta tela">?</button>`))}
// Abas que juntam as três visões de tarefas em um lugar só
function cxAbasTarefas(v){if(!CX_TAR.includes(UI.view)||telaOculta('@'))return;
  const n={prioridades:priAtivos().length,cobrancas:cobrarList().filter(t=>!t._i.cobradoHoje).length};
  const l=[['tarefas','Todas'],['prioridades','Prioridades'],['cobrancas','A cobrar']].filter(([k])=>!telaOculta(k)&&document.querySelector('#nav [data-go="'+k+'"]'));
  if(l.length>1)v.prepend(cxEl(`<div class="cx-tabs" role="tablist" aria-label="Tarefas">${l.map(([k,t])=>`<button role="tab" aria-selected="${UI.view===k}" class="${UI.view===k?'on':''}" data-go="${k}">${t}${n[k]?`<em>${n[k]}</em>`:''}</button>`).join('')}</div>`))}
function cxRespLigado(v){if(!UI.resp||UI.view==='saude'||UI.view==='manual')return;
  v.prepend(cxEl(`<div class="cx-av cx-chip"><span>Mostrando só o que é de <b>${esc(UI.resp)}</b></span><button class="btn sm" data-cxlimparesp>Mostrar de todos</button></div>`))}

/* ================= 3) Início ================= */
// Junta itens iguais: dez clientes devendo viram uma linha só
function cxJunta(l,min){const g=new Map();l.forEach(x=>{const k=x.tipo;if(!g.has(k))g.set(k,[]);g.get(k).push(x)});const o=[],ja=new Set();
  l.forEach(x=>{const m=g.get(x.tipo),lim=/^(fn|dm)/.test(x.k)?1:min;if(m.length<=lim){o.push(x);return}if(ja.has(x.tipo))return;ja.add(x.tipo);o.push(Object.assign({},x,{itens:m}))});return o}
const CX_PLU={'Honorário atrasado':['clientes com honorário atrasado','Cobrar'],'DAS-MEI vencido':['clientes com guia do MEI vencida','Ver guias'],'Tarefa atrasada':['tarefas atrasadas','Ver tarefas'],'Colaborador com atrasos':['pessoas com tarefas atrasadas','Ver'],'Proposta sem resposta':['propostas sem resposta','Ver propostas'],'Lead esperando retorno':['contatos esperando retorno','Ver contatos'],'Retorno de contato':['clientes para retornar','Ver contatos'],'Urgente':['tarefas urgentes','Ver tarefas'],'Parada esperando o cliente':['tarefas paradas esperando o cliente','Ver tarefas'],'Parada esperando o órgão':['tarefas paradas esperando o órgão','Ver tarefas'],'Prazo chegando e não começou':['tarefas com prazo chegando','Ver tarefas'],'Reajuste de contrato pendente':['contratos para reajustar','Ver'],'Protocolo parado no órgão':['protocolos parados no órgão','Ver']};
function cxNomes(m){const n=[...new Set(m.map(x=>x.tit))];return esc(n.slice(0,3).join(', '))+(n.length>3?' e mais '+(n.length-3):'')}
function cxAgora(x){const tarefa=/^t[aurn]/.test(x.k);
  if(x.itens){const p=CX_PLU[x.tipo]||[x.tipo.toLowerCase(),'Ver'],a=x.acts.find(y=>y[1]==='go');
    return `<div class="cx-it"><i class="pri-dot pri-${x.nv}"></i><div class="cx-tx"><b>${x.itens.length} ${esc(p[0])}</b><small>${cxNomes(x.itens)}</small></div>${a||!telaOculta('prioridades')?`<button class="btn sm" ${a?`data-pri-go="${esc(a[2])}"`:'data-go="prioridades"'}>${p[1]}</button>`:''}</div>`}
  const a=/^tp/.test(x.k)&&x.acts[1]?x.acts[1]:x.acts[0],id=x.acts[0][2],ab=x.acts[0];
  return `<div class="cx-it">${tarefa?`<button class="pd-ck" data-concluir="${esc(id)}" aria-label="Concluir ${esc(x.tit)}" title="Marcar como concluída">${svg('ok')}</button>`:`<i class="pri-dot pri-${x.nv}"></i>`}<div class="cx-tx" data-pri-${ab[1]}="${esc(ab[2])}"><b>${esc(x.tit)}</b><small>${esc([x.tipo+(x.quando?' '+x.quando:''),String(x.sub||'').split(' · ')[0]].filter(Boolean).join(' · '))}</small></div><button class="btn sm" ${a[1]==='cobrar'?`data-cobrar="${esc(a[2])}"`:`data-pri-${a[1]}="${esc(a[2])}"`}>${esc(a[0])}</button></div>`}
function cxPrimeiros(){const p=[['Cadastre um cliente','Digite o CNPJ e o sistema preenche o resto.',D.empresas.size>0,'data-nova-emp','Cadastrar',podeCadastro()],['Crie uma tarefa','Diga o que fazer, para quem e até quando.',D.tarefas.size>0,'data-nova','Criar',true],['Conheça o sistema','Um guia curto de cada tela.',!!lsGet('ctl.viuAjuda',false),'data-go="manual"','Abrir',!telaOculta('manual')]].filter(x=>x[5]);
  if(D.empresas.size&&D.tarefas.size)return '';const ok=p.filter(x=>x[2]).length,prox=p.find(x=>!x[2]);
  return `<section class="cx-card"><div class="cx-ch"><h2>Primeiros passos</h2><span>${ok} de ${p.length}</span></div><div class="cx-pg"><i style="width:${Math.round(ok*100/p.length)}%"></i></div>${p.map((x,i)=>`<div class="cx-it ${x[2]?'feito':''}"><span class="cx-n">${x[2]?svg('ok',2.4):i+1}</span><div class="cx-tx"><b>${x[0]}</b><small>${x[1]}</small></div>${x[2]?'':`<button class="btn sm ${x===prox?'pri':''}" ${x[3]}>${x[4]}</button>`}</div>`).join('')}</section>`}
function ctlInicio(){if(WS==='pessoal')return vDashboard();
  const h=hoje(),dt=new Date(),ab=tarefas().filter(t=>t.status!=='concluida'),atr=ab.filter(t=>atrT(t,h)),hj=ab.filter(t=>t.prazo===h),sem=ab.filter(t=>t.prazo&&t.prazo>=h&&dias(h,t.prazo)<=7);
  const pessoa=agPessoa(),prim=String(meuNome()||pessoa||'').split(' ')[0];
  let comps=[];try{comps=agPlano(pessoa,agSeg(h)).comps.filter(c=>c.data===h).sort((a,b)=>String(a.ini).localeCompare(String(b.ini)))}catch(e){}
  try{proxEventos().filter(e=>e.data===h&&!comps.some(c=>c.id===e.id)).forEach(e=>comps.push(e))}catch(e){}
  const fila=priAtivos(),junta=cxJunta(fila,3),top=junta.slice(0,5);
  // Resumo em uma frase
  const pt=[];if(hj.length)pt.push(plural(hj.length,'tarefa vence hoje','tarefas vencem hoje'));if(atr.length)pt.push(plural(atr.length,'está atrasada','estão atrasadas'));if(comps.length)pt.push('você tem '+plural(comps.length,'compromisso','compromissos'));
  const frase=pt.length?agCap(pt.length>1?pt.slice(0,-1).join(', ')+' e '+pt[pt.length-1]:pt[0])+'.':'Nada vence hoje e nada está atrasado.';
  // Quatro números, cada um leva à tela onde se resolve
  const nu=[`<button class="cx-nu" ${telaOculta('@')?'disabled':'data-go-list="atrasadas"'}><small>Tarefas atrasadas</small><b class="${atr.length?'r':''}">${atr.length}</b><span>${atr.length?'a mais antiga há '+plural(atr.reduce((m,t)=>Math.max(m,info(t).atraso),0),'dia','dias'):'tudo em dia'}</span></button>`,
   `<button class="cx-nu" ${telaOculta('agenda')?'disabled':'data-go="agenda"'}><small>Vencem em 7 dias</small><b>${sem.length}</b><span>${hj.length?plural(hj.length,'vence hoje','vencem hoje'):'nenhuma hoje'}</span></button>`];
  const g=ctlGuiasN();if(g.tot&&priVe('dasmei'))nu.push(`<button class="cx-nu" data-go="dasmei"><small>Guias do MEI emitidas</small><b>${g.ok}<i> de ${g.tot}</i></b><span>${dias(h,dasVenc())<0?'venceram':'vencem'} em ${fmt(dasVenc()).slice(0,5)}</span></button>`);
  if(finVisivel()&&(priVe('inadimp')||priVe('financeiro'))){const gs=finAgrupar(finAtrasados()),n=gs.length,val=n&&!FIN.oculto&&finLiberado()?brlF(gs.reduce((a,x)=>a+(+x.total||0),0)):'';nu.push(`<button class="cx-nu" data-go="${priVe('inadimp')?'inadimp':'financeiro'}"><small>Clientes com honorário atrasado</small><b class="${n?'r':''}">${n}</b><span>${n?val||'toque para cobrar':'ninguém devendo'}</span></button>`)}
  const at=[];if(!telaOculta('@')&&!telaOculta('tarefas'))D.tarefas.forEach((t,id)=>{if((UI.resp&&!respHit(t,UI.resp))||telaOculta('@'+modDe(t)))return;(t.hist||[]).slice(-3).forEach(x=>{if(x&&x.em&&!(x.tipo==='cobranca'&&telaOculta('cobrancas')))at.push({id,t,x})})});at.sort((a,b)=>String(b.x.em).localeCompare(String(a.x.em)));
  const pode=k=>!telaOculta(k)&&!!cxTela(k);
  const atalho=[['data-nova','plus','Nova tarefa',true],['data-nova-emp','bld','Novo cliente',podeCadastro()],['data-go="dasmei"','rel','Emitir guias do MEI',pode('dasmei')],['data-go="inadimp"','money','Cobrar honorários',pode('inadimp')&&priVe('inadimp')],['data-go="irpf"','task','Imposto de Renda',pode('irpf')],['data-go="whats"','wa','WhatsApp e funil',pode('whats')]].filter(x=>x[3]);
  const av=ctlAvisos();
  return `<section class="cx-oi"><p>${agCap(DSEM[dt.getDay()])}, ${dt.getDate()} de ${MESES[dt.getMonth()].toLowerCase()}</p><h2>${pdSaud()}${prim?', '+esc(prim):''}</h2><div>${frase}</div></section>
  ${cxPrimeiros()}
  <section class="cx-nus" aria-label="Resumo">${nu.join('')}</section>
  <div class="cx-2">
    <section class="cx-card"><div class="cx-ch"><h2>Para fazer agora</h2>${fila.length>top.length&&!telaOculta('prioridades')?`<button class="btn ghost sm" data-go="prioridades">Ver tudo (${fila.length})</button>`:''}</div>${top.length?top.map(cxAgora).join(''):`<div class="cx-vz"><b>Tudo em dia.</b><span>Aproveite para adiantar a semana.</span>${telaOculta('agenda')?'':'<button class="btn sm" data-go="agenda">Ver a agenda</button>'}</div>`}</section>
    <div class="cx-col">
      <section class="cx-card"><div class="cx-ch"><h2>Agenda de hoje</h2>${telaOculta('agenda')?'':'<button class="btn ghost sm" data-go="agenda">Abrir</button>'}</div><div id="cxNm"></div>${comps.length?comps.slice(0,4).map(c=>`<div class="cx-it" data-agcomp="${esc(c.id)}" role="button" tabindex="0"><time>${esc(c.ini)}</time><div class="cx-tx"><b>${esc(c.titulo||c.tipo)}</b><small>${esc(c.empresaId&&empresa(c.empresaId)?empNome(c.empresaId):(c.local||c.tipo||''))}</small></div></div>`).join(''):`<div class="cx-vz"><span>Nenhum compromisso hoje.</span><button class="btn sm" data-agnovo="${h}">Marcar compromisso</button></div>`}</section>
      ${av.length?`<section class="cx-card"><div class="cx-ch"><h2>Avisos</h2></div>${av.join('')}</section>`:''}
    </div>
  </div>
  <section class="cx-at" aria-label="Acessos rápidos">${atalho.map(([a,ic,l])=>`<button class="btn" ${a}>${svg(ic)}${l}</button>`).join('')}</section>
  ${at.length?`<details class="cx-d" data-cxd="ini_at" ${CX.ab.ini_at!==false?'open':''}><summary><b>Atividades recentes</b>${svg('r',2)}</summary><div class="cx-db"><section class="cx-card">${at.slice(0,5).map(({id,t,x})=>`<div class="cx-it" data-open="${id}"><div class="cx-tx"><b>${esc(t.titulo)}</b><small>${esc(x.txt||'')}${x.por?' · '+esc(x.por):''}</small></div><span class="cx-q0">${cxQuando(x.em)}</span></div>`).join('')}</section></div></details>`:''}
  <button class="cx-vm" data-cxvermais aria-expanded="${!!CX.ab.ini_mais}"><b>${CX.ab.ini_mais?'Esconder gráficos e detalhes':'Ver gráficos e detalhes'}</b><span>Gráficos, setores, protocolos, empresas aguardando e guias uma a uma</span>${svg('r',2)}</button>
  ${CX.ab.ini_mais?`<div class="cx-antigo"><div class="cx-rb" data-cxresp></div>${vDashboard()}</div>`:''}`}
const cxTela=k=>document.querySelector('#nav [data-go="'+k+'"]');

/* ================= 6) Cliques e depois de cada tela ================= */
let CX_MENU=null;   // conteúdo do menu "…" aberto: se a tela se redesenhar sozinha, ele reabre no mesmo item
function cxFecha(menos){CX_MENU=null;document.querySelectorAll('.cx-m>.cx-mp:not([hidden])').forEach(p=>{if(p===menos)return;p.hidden=true;p.previousElementSibling.setAttribute('aria-expanded','false')});const t=document.getElementById('cxTip');if(t&&t!==menos)t.remove()}
// Posiciona o menu perto do botão sem sair da tela (a tabela tem rolagem própria e cortaria um menu comum)
function cxPos(p,b){p.style.left='0px';p.style.top='0px';const o=p.getBoundingClientRect(),r=b.getBoundingClientRect(),W=document.documentElement.clientWidth,H=innerHeight;
  const x=Math.max(8,Math.min(r.right-o.width,W-o.width-8));let y=r.bottom+6;if(y+o.height>H-8)y=Math.max(8,r.top-o.height-6);p.style.left=(x-o.left)+'px';p.style.top=(y-o.top)+'px'}
window.addEventListener('click',ev=>{const t=ev.target;if(!t||!t.closest)return;
  const b=t.closest('[data-cxm]');if(b){ev.preventDefault();ev.stopPropagation();const p=b.nextElementSibling,ab=p.hidden;cxFecha();if(ab){CX_MENU={v:UI.view,h:p.innerHTML};p.hidden=false;b.setAttribute('aria-expanded','true');cxPos(p,b);const f=p.querySelector('button,a,input');if(f&&ev.detail===0)f.focus()}return}
  const q=t.closest('[data-cxq]');if(q){ev.preventDefault();ev.stopPropagation();const k=q.dataset.cxq,tinha=document.getElementById('cxTip'),igual=tinha&&tinha.dataset.k===k;cxFecha();if(igual)return;const d=cxEl(`<div id="cxTip" class="cx-tip" role="status" data-k="${esc(k)}"><b>${esc(k)}</b>${esc(CX_GLOSS[k]||'')}</div>`);document.body.appendChild(d);cxPos(d,q);return}
  if(!t.closest('.cx-mp'))cxFecha();else if(!t.closest('select,input,label'))setTimeout(cxFecha,0);
  const s=t.closest('.cx-d>summary');if(s&&!t.closest('button')){ev.stopPropagation();return}
  const f=t.closest('[data-cxf]');if(f){ev.preventDefault();ev.stopPropagation();const k=f.dataset.cxf,p=document.querySelector(`[data-cxfp="${k}"]`);CX.ab[k]=!CX.ab[k];if(p)p.hidden=!CX.ab[k];f.setAttribute('aria-expanded',!!CX.ab[k]);return}
  const a=t.closest('[data-cxajuda],[data-cxacao],[data-cxfesta],[data-cxsenhanao],[data-cxvermais],[data-cxlimparesp],[data-cxtog],[data-cxaba],[data-cxfer]');if(!a)return;ev.preventDefault();ev.stopPropagation();const ds=a.dataset;
  if(ds.cxajuda)return cxAjuda(ds.cxajuda);
  if(ds.cxacao){closeModal();const x=document.getElementById(ds.cxacao);if(x)setTimeout(()=>x.click(),0);return}
  if('cxfesta' in ds){const h=CX_FESTA;CX_FESTA='';render();festaShow(null,h);return}
  if('cxsenhanao' in ds){CX_SENHA=false;try{localStorage.setItem('gt.senhaTempo.adiado',hoje())}catch(e){}render();return}
  if('cxfer' in ds){const f=ferSemana(UI.view==='agenda'?(UI.agSem||agSeg(hoje())):agSeg(hoje()))[+ds.cxfer];if(f)ferShow(f);return}
  if('cxvermais' in ds){CX.ab.ini_mais=!CX.ab.ini_mais;const y=scrollY;render();scrollTo(0,y);return}
  if('cxlimparesp' in ds){UI.resp='';lsSet('cs.resp','');render();return}
  if(ds.cxtog){CX.ab[ds.cxtog]=!CX.ab[ds.cxtog];render();return}
  if(ds.cxaba){const [k,v]=ds.cxaba.split(':');CX.ab[k]=v;render()}},true);
document.addEventListener('toggle',ev=>{const d=ev.target;if(d&&d.dataset&&d.dataset.cxd)CX.ab[d.dataset.cxd]=d.open},true);
document.addEventListener('change',ev=>{const s=ev.target;if(!s||!s.dataset||!s.dataset.cxvai)return;ev.stopPropagation();const o=document.getElementById(s.dataset.cxvai);if(!o)return;o.value=s.value;o.dispatchEvent(new Event('change',{bubbles:true}))},true);
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&(document.querySelector('.cx-mp:not([hidden])')||document.getElementById('cxTip'))){ev.stopPropagation();const ab=document.querySelector('.cx-mp:not([hidden])');cxFecha();if(ab)ab.previousElementSibling.focus();return}
  const t=ev.target;if((ev.key==='Enter'||ev.key===' ')&&t&&t.classList&&(t.classList.contains('cx-it')||t.classList.contains('fer-b'))&&t.getAttribute('role')==='button'){ev.preventDefault();t.click()}},true);
window.addEventListener('scroll',()=>cxFecha(),{passive:true});
document.getElementById('cxNov').addEventListener('click',()=>{fecharMenu();cxVerNovidades()});
document.getElementById('cxDia').addEventListener('click',()=>{fecharMenu();cxVerDia()});
// Erros dizem também como resolver
function ctlErro(m){m=String(m==null?'':m);if(!/^(Não foi possível|Não consegui)[^.:]*\.?$/.test(m))return m;const b=m.replace(/\.$/,'');
  if(/senha/i.test(m))return b+'. Confira a senha e tente de novo.';if(/copiar/i.test(m))return b+'. Selecione o texto e copie com Ctrl C.';if(/microfone|ouvir/i.test(m))return b+'. Veja se o microfone está liberado para este site.';if(/arquivo/i.test(m)&&/ler|abrir/i.test(m))return b+'. Confira se ele abre no seu aparelho e tente de novo.';if(/PDF/.test(m))return b+'. Recarregue a página e tente de novo.';
  return b+'. Confira a internet e tente de novo.'}

// Botões que usam a cor de destaque só para dizer qual filtro está ligado
const CX_ATIVO=['irf','dasf','alvf','obdep','protf','ppf','flf','fgf','irano','sdtab','ga-aba','prfonte','nff','trkf','smf','flt','nftab','irwk','rel-p','pri-go'].map(k=>`:not([data-${k}])`).join('');
function ctlDepois(){const v=document.getElementById('view');if(!v||mode==='loading')return;const aberto=CX_MENU;cxFecha();
  const passo=(n,f)=>{try{f()}catch(e){console.warn('Painel, arrumação da tela ('+n+'):',e&&e.message)}};      // se uma tela mudar no Gestor, ela aparece como veio
  passo('cabeçalho',cxCabeca);
  const f=CX_TELA[UI.view];if(f)passo(UI.view,()=>f(v));
  document.documentElement.toggleAttribute('data-cxpri',!!v.querySelector('.btn.pri'+CX_ATIVO));   // um botão de destaque por tela
  passo('comum',()=>cxComum(v));
  passo('abas',()=>cxAbasTarefas(v));passo('responsável',()=>cxRespLigado(v));
  if(aberto&&aberto.v===UI.view&&!document.getElementById('modalRoot').firstElementChild)passo('menu aberto',()=>{const p=cxQ(v,'.cx-mp').find(x=>x.innerHTML===aberto.h);if(!p)return;p.hidden=false;p.previousElementSibling.setAttribute('aria-expanded','true');cxPos(p,p.previousElementSibling);CX_MENU=aberto})}
function cxComum(v){
  const nm=v.querySelector(':scope>.dash-nm'),al=document.getElementById('cxNm');if(nm&&al){const e=nmProx().e;al.replaceWith(nm);if(telaOculta('agenda'))cxOff(cxQ(nm,'[data-go="agenda"],[data-nmdet]'));cxDobra([nm],'ini_nm','Próxima reunião',{sub:e?esc(cxDia(e.data)+' às '+e.ini):''})}
  // filtro por pessoa nas telas que obedecem a ele (em Tarefas e A cobrar ele fica dentro de "Filtros")
  const rb=v.querySelector('[data-cxresp]');if(rb)rb.append(cxResp());
  if(['agenda','relatorios','prioridades'].includes(UI.view))v.prepend(cxEl('<div class="cx-rb"></div>')),v.firstElementChild.append(cxResp());
  cxQ(v,'.fer-b').forEach((b,i)=>{b.title='Ver a animação do feriado';b.dataset.cxfer=i;b.setAttribute('role','button');b.tabIndex=0});
  // tela com erro: explica e oferece saída
  const er=v.querySelector(':scope>.panel>.ph>h2');if(er&&/^Não foi possível abrir/.test(er.textContent)){const p=er.closest('.panel'),st=p.querySelector('p');p.append(cxEl(`<div class="cx-vz"><span>Tente abrir de novo. Se continuar, recarregue a página.</span><button class="btn pri sm" data-go="${UI.view}">Tentar de novo</button></div>`));if(st)cxDobra([st],'erro','Detalhes técnicos')}
  // explicação ao lado do termo, uma vez por tela
  const ja=new Set();cxQ(v,'th,label:not(.chk),.sec-t,.ph h2,.nfl2,.l,small.cx-ex').forEach(e=>{if(ja.size>=6||e.closest('.cx-antigo,[data-open],.cx-fp')||e.querySelector('input,select,textarea,button')||e.closest('button'))return;const k=cxTermos(e.textContent,1)[0];if(!k||ja.has(k))return;ja.add(k);e.appendChild(cxEl(`<button type="button" class="cx-qm" data-cxq="${esc(k)}" aria-label="O que é ${esc(k)}">?</button>`))})}
/* ================= 4) Arrumação de cada tela ================= */
// Ajudantes: trocar só o texto (o ícone fica), esconder o repetido, juntar explicações no fim, limitar listas longas
const cxDiz=(b,t)=>{if(!b)return b;const n=[...b.childNodes].filter(x=>x.nodeType===3&&x.data.trim()).pop();if(n)n.data=t;else b.append(t);return b};
const cxOff=(...l)=>l.flat().forEach(e=>e&&e.classList.add('cx-off'));
const cxComum1=b=>{if(b)b.classList.remove('pri');return b};
function cxComo(v,nos,titulo){const d=cxDobra(nos,'como_'+UI.view,titulo||'Como funciona');if(d)v.append(d);return d}
const cxTextos=p=>cxQ(p,':scope>div').filter(d=>!d.className&&!d.querySelector('input,select,button,.sec-t')&&cxTxt(d).length>40);
function cxNum(v,sel,n,key){const c=v.querySelector(sel);if(!c)return;const t=[...c.children];if(t.length<=n)return;c.classList.add('cx-3');const ab=!!CX.ab[key];if(!ab)cxOff(t.slice(n));
  c.after(cxEl(`<button type="button" class="btn ghost sm cx-ma" data-cxtog="${key}">${ab?'Mostrar menos números':'Ver mais números'}</button>`))}
function cxLimite(linhas,n,key){if(linhas.length<=n+2)return;const ab=!!CX.ab[key];if(!ab)cxOff(linhas.slice(n));
  linhas[linhas.length-1].after(cxEl(`<button type="button" class="btn ghost sm cx-ma" data-cxtog="${key}">${ab?'Mostrar menos':'Mostrar todos ('+linhas.length+')'}</button>`))}
function cxCnpj(no){cxQ(no,'.mono').forEach(e=>{const n=[...e.childNodes].find(x=>x.nodeType===3);if(n&&/^\s*\d{14}\s*$/.test(n.data))n.data=maskCNPJ(n.data.trim())})}
// Abas de filtro com zero itens só atrapalham; a que está ligada continua
const cxZeros=(v,sel)=>cxQ(v,sel).forEach(b=>{const s=b.querySelector('small,span');if(s&&cxTxt(s)==='0'&&!b.classList.contains('pri')&&!b.classList.contains('on'))cxOff(b)});
const cxPerigo=b=>{if(b)b.classList.add('cx-pe');return b};
function cxLinhaMais(l,sels){const nos=sels.map(([s,t,p])=>{const b=l.querySelector(s);if(!b)return null;if(t)cxRot(b,t);if(p)cxPerigo(b);return b});const m=cxMais(nos);return m}
const CX_TELA={
 tarefas(v){
  const qa=v.querySelector(':scope>.qa');if(qa)cxDobra([qa],'tar_txt','Adicionar por texto',{sub:'Escreva tudo em uma linha, sem abrir o formulário'});
  const b=v.querySelector(':scope>.bar');if(!b)return;
  const seg=b.querySelector('.seg'),bs=b.querySelector('.search'),sel=['fStatus','fCat','fPri','fDep'].map(i=>document.getElementById(i));
  const chk=['fConcl','fArq'].map(i=>{const e=document.getElementById(i);return e&&e.closest('label')});
  cxDiz(b.querySelector('[data-modo="kanban"]'),'Quadro');
  if(bs)b.prepend(bs);if(seg&&bs)bs.after(seg);
  const n=sel.filter(s=>s&&s.value).length+(UI.mod?1:0)+(UI.resp?1:0)+chk.filter(c=>c&&c.querySelector('input').checked).length;
  const f=cxFiltros(b,[cxCampo('Situação',sel[0]),cxCampo('Tipo de tarefa',sel[1]),cxCampo('Prioridade',sel[2]),cxCampo('Departamento',sel[3]),cxSetor(),cxResp(),...chk],'tar',n);
  const m=cxMais([cxRot(b.querySelector('[data-txt-lista]'),'Copiar ou enviar a lista'),cxRot(b.querySelector('[data-pdf="lista"]'),'Baixar PDF da lista')]);
  if(f)b.append(f);if(m)b.append(m);
  cxQ(v,'.tlist').forEach(t=>{t.classList.add('cx-tar');cxQ(t,'th').forEach(h=>{if(/^Responsável/.test(cxTxt(h)))h.textContent='Responsável';else if(cxTxt(h)==='Status')h.textContent='Situação'});cxQ(t,'tbody tr').forEach(r=>{const tt=cxTxt(r.querySelector('.tt')),c=r.querySelector('td:first-child .cat');if(c&&tt.includes(cxTxt(c)))cxOff(c);
    cxQ(r,'.date').forEach(cxDatas);const at=r.children[5],si=r.children[4];if(at&&si&&/dia/.test(cxTxt(at)))si.append(cxEl(`<div class="cx-up hide-m${at.style.color?' p':''}" title="Última atualização da tarefa">atualizada há ${esc(cxTxt(at))}</div>`));
    const x=r.querySelector('[data-del-task]');if(x){const p=x.parentElement;const w=cxMais([cxPerigo(cxRot(x,'Excluir tarefa'))]);p.append(w)}})})},
 cobrancas(v){
  const ac=cxPainel(v,/^Acompanhamento/),pc=cxPainel(v,/^Preciso cobrar/),at=cxPainel(v,/precisam de atenção/),hi=cxPainel(v,/^Histórico de cobranças/);
  if(pc){const ph=pc.querySelector('.ph');if(!ph.querySelector('.sp'))ph.append(cxEl('<span class="sp"></span>'));const f=cxFiltros(ph,[cxSetor(),cxResp()],'cob',(UI.mod?1:0)+(UI.resp?1:0));if(f)ph.append(f);
   const m=ac&&cxMais([cxRot(ac.querySelector('[data-pdf]'),'Baixar relatório em PDF')]);if(m)ph.append(m);
   cxQ(pc,'[data-cobrar]').forEach(b=>{b.classList.remove('warn');b.title='Registra a cobrança no histórico da tarefa'});cxQ(pc,'.meta .mono').forEach(cxDatas);
   cxLimite(cxQ(pc,'.cb-list>.cb'),8,'cob_l');v.prepend(pc)}
  if(ac)cxDobra([ac],'cob_ac','Resumo em números');if(at)cxDobra([at],'cob_at','Tarefas que precisam de atenção',{sub:'Atrasadas, paradas, urgentes ou aguardando'});if(hi)cxDobra([hi],'cob_hi','Histórico de cobranças')},
 prioridades(v){
  cxOff(v.querySelector('.pri-top'));
  const nome={'Crítico':'Resolver hoje','Importante':'Esta semana','Atenção':'Acompanhar'};
  cxQ(v,':scope>.pri-g').forEach((g,gi)=>{const h=g.querySelector('.ph h2'),lst=g.querySelector('.pri-lst');if(!h||!lst)return;const k=cxTxt(h);if(nome[k])cxDiz(h,nome[k]);
   const por=new Map();cxQ(lst,':scope>.pri-r').forEach(r=>{const t=cxTxt(r.querySelector('.pri-k>span:last-child'));if(!por.has(t))por.set(t,[]);por.get(t).push(r)});
   por.forEach((rs,t)=>{if(rs.length<=3)return;const go=rs[0].querySelector('[data-pri-go]'),d=cxDobra(rs,'pri_'+gi+'_'+norm(t).replace(/\W/g,''),`${rs.length} · ${esc(t)}`,{sub:cxNomes(rs.map(r=>({tit:cxTxt(r.querySelector('.pri-t b'))})))});
    if(d&&go)d.querySelector('summary').lastElementChild.before(cxEl(`<button type="button" class="btn sm" data-pri-go="${esc(go.dataset.priGo)}">${esc(cxTxt(go))}</button>`))})});
  const u=cxPainel(v,/^Acompanhar/);if(u&&cxQ(v,':scope>.pri-g').length>1)cxDobra([u],'pri_ac','Acompanhar',{sub:cxTxt(u.querySelector('.ph .flag'))+' itens sem pressa'});
  const n=v.querySelector('.pri-nota');if(n)cxComo(v,[n])},
 empresas(v){
  const b=v.querySelector(':scope>.bar');if(b){const seg=b.querySelector('.seg'),sv=document.getElementById('empServ');
   const cp=seg?cxQ(seg,'button').filter(x=>!x.classList.contains('on')&&x.dataset.empInat!=='ativas'&&x.dataset.empInat!=='todas'):[];
   cxZeros(b,'.seg button');
   const f=cxFiltros(b,[cxCampo('Serviço contratado',sv)],'emp',sv&&sv.value?1:0),sp=b.querySelector(':scope>span');if(f&&sp)sp.before(f);
   const falta=b.querySelector('[data-empfalta]'),sm=b.querySelector('[data-selmode]'),ligado=sm&&!/^Selecionar/.test(cxTxt(sm));
   const m=cxMais([falta&&!falta.classList.contains('pri')&&!falta.classList.contains('on')?falta:null,b.querySelector('[data-importar]')&&cxRot(b.querySelector('[data-importar]'),'Importar de planilha'),b.querySelector('[data-exp-emp]')&&cxRot(b.querySelector('[data-exp-emp]'),'Baixar lista em Excel'),ligado?null:cxPerigo(sm)]);
   if(falta)falta.classList.remove('icon');const nv=b.querySelector('[data-nova-emp]');if(m)nv?nv.before(m):b.append(m);cxDiz(nv,'Novo cliente')}
  const g=v.querySelector('.emp-grid');if(g){g.classList.add('cx-lst');cxCnpj(g);const lim=s=>norm(s).replace(/\b(ltda|me|epp|eireli|mei|sa|slu)\b/g,'').replace(/[^a-z0-9]/g,'');
   cxQ(g,'.ec').forEach(e=>{const fn=e.querySelector('.fn');if(fn&&lim(cxTxt(fn))===lim(cxTxt(e.querySelector('.rz'))))cxOff(fn);cxQ(e,'.ft .flag').forEach(x=>{if(/^0 abertas?$/.test(cxTxt(x)))cxOff(x);else if(/^\d+ abertas?$/.test(cxTxt(x)))x.append(/^1 /.test(cxTxt(x))?' tarefa':' tarefas')});
    cxQ(e,'.ft .flag').forEach(x=>{const m=/^(\d+) abertas? tarefas?$/.exec(cxTxt(x));if(m)x.textContent=plural(+m[1],'tarefa aberta','tarefas abertas')})})}},
 empresa(v){
  const b=v.querySelector('.hero .bar');if(b){const q=s=>b.querySelector(s);cxDiz(q('[data-nova-emp-task]'),'Nova tarefa');
   const m=cxMais([q('[data-contato]'),q('[data-prox]')&&cxDiz(q('[data-prox]'),'Marcar próximo contato'),q('[data-nf]')&&cxRot(q('[data-nf]'),'Emitir nota fiscal'),q('[data-endereco]')&&cxDiz(q('[data-endereco]'),'Enviar endereço do escritório'),q('[data-pdf]')&&cxDiz(q('[data-pdf]'),'Baixar ficha em PDF'),q('[data-inativar]')&&cxDiz(q('[data-inativar]'),/Reativar/.test(cxTxt(q('[data-inativar]')))?'Reativar cliente':'Marcar como inativo'),cxPerigo(q('[data-del-emp]')&&cxDiz(q('[data-del-emp]'),'Excluir cliente'))]);if(m)b.append(m)}
  const vt=v.querySelector(':scope>div>[data-go="empresas"]');cxDiz(vt,'Clientes');cxCnpj(v);
  const hi=cxPainel(v,/^Histórico/)||cxQ(v,'.panel').find(p=>/^Histórico/.test(cxTxt(p.querySelector('h2'))));if(hi)cxDobra([hi],'emp_hi','Histórico');
  const cc=cxQ(v,'.panel').find(p=>/^Tarefas concluídas/.test(cxTxt(p.querySelector('h2'))));if(cc)cxDobra([cc],'emp_cc','Tarefas concluídas',{sub:cxTxt(cc.querySelector('.ph .flag'))})},
 irpf(v){
  const p=v.querySelector(':scope>.panel');if(!p)return;const ph=p.querySelector('.ph');cxOff(ph.querySelector('h2'),cxQ(ph,':scope>.flag'));
  const m=cxMais([cxRot(ph.querySelector('[data-irpdf]'),'Baixar relatório em PDF')]),nv=ph.querySelector('[data-irnovo]');if(m&&nv)nv.before(m);cxDiz(nv,'Nova declaração');
  const t=p.querySelector('.irtiles');if(t){const c=[...t.children];if(c.length===7){t.prepend(c[1],c[3],c[6]);cxDiz(c[1].querySelector('.l'),'Aguardando documentos');cxNum(p,'.irtiles',3,'ir_n')}}
  cxZeros(p,'[data-irf]');
  const ind=p.querySelector('.irind');if(ind){const d=cxDobra([ind],'ir_ind','De onde vieram os clientes');p.append(d)}
  const av={docs:'Recebi os documentos',elaborando:'Começar declaração',entregue:'Marcar transmitida'};
  cxQ(p,'.irrow').forEach(r=>{const a=r.querySelector('.irc5 .pri[data-irav]'),q=s=>r.querySelector(s),st=(/Avançar para: (.*)/.exec(a&&a.title||'')||[])[1];
   if(a&&st){const k=IR_ORD.find(x=>IRPF_ST[x]&&IRPF_ST[x][0]===st);if(av[k])cxDiz(a,av[k]);cxComum1(a)}
   const rc=q('[data-irreceber]');if(rc)cxRot(rc,'Registrar pagamento').classList.add('sm');
   const c4=q('.irc4');if(c4){const sn=c4.querySelector('[data-irsenha]'),ab=UI.irV&&sn&&sn.dataset.irsenha===UI.irV;
    const w=cxMais([c4.querySelector('[data-copy]')&&cxRot(c4.querySelector('[data-copy]'),'Copiar CPF'),sn&&cxRot(sn,ab?'Esconder senha do gov.br':'Mostrar senha do gov.br'),c4.querySelector('[data-irdados]')&&cxRot(c4.querySelector('[data-irdados]'),'Ver e copiar os dados'),c4.querySelector('[data-ired]')&&cxRot(c4.querySelector('[data-ired]'),'Editar'),q('.irc5 [data-irav$="|voltar"]')&&cxRot(q('.irc5 [data-irav$="|voltar"]'),'Voltar uma etapa')]);
    cxOff(cxQ(c4,':scope>button:disabled,:scope>span.btn'),cxQ(r,'.irc5>span.btn'));if(w)c4.append(w)}});
  cxComo(v,cxTextos(p).slice(0,1))},
 dasmei(v){
  const p=cxPainel(v,/^Guias DAS-MEI/);if(!p)return;const h=p.querySelector('.ph h2');cxDiz(h,cxTxt(h).replace(/^Guias DAS-MEI · /,'').replace(/^./,c=>c.toUpperCase()));
  cxQ(p,'[data-dasmes]').forEach(b=>{b.title=+b.dataset.dasmes<0?'Mês anterior':'Próximo mês';b.setAttribute('aria-label',b.title)});
  cxComo(v,cxTextos(p));cxZeros(p,'[data-dasf]');cxCnpj(p);
  cxQ(p,'.rows>.row').forEach(r=>{const a=r.querySelector('[data-dasm]:not([data-dasm$="voltar"])');if(a){const k=a.dataset.dasm.split('|')[1];cxDiz(a,'Marcar '+k);cxComum1(a)}
   const pg=[...r.querySelectorAll('a.btn')].find(x=>cxTxt(x)==='PGMEI');cxDiz(pg,'Abrir PGMEI');
   const s=r.querySelector('.sub'),n=s&&[...s.childNodes].find(x=>x.nodeType===3);if(n)n.data=n.data.replace(/^\d{14}/,maskCNPJ);
   const cp=r.querySelector('[data-copy]'),dz=r.querySelector('[data-dasm$="voltar"]');const m=cxMais([cp,dz&&cxDiz(dz,'Voltar um passo')]);if(m)r.append(m)})},
 notas(v){
  const p=v.querySelector(':scope>.panel');if(!p)return;cxOff(p.querySelector('.ph h2'),p.querySelector('.ph>.flag'));const a=p.querySelector('.ph a.pri');cxDiz(a,'Abrir Emissor Nacional');
  cxQ(p,'.nfs:not(.nfhd)').forEach(r=>{const ed=r.querySelector('[data-edit-emp]'),nm=['CPF','Senha gov.br','CNPJ'];cxQ(r,'.nfc').forEach((c,i)=>{c.dataset.rot=nm[i]||'';if(c.classList.contains('vazio')&&ed){c.replaceWith(Object.assign(cxEl(`<button type="button" class="nfc cx-cad" data-edit-emp="${esc(ed.dataset.editEmp)}" data-rot="${nm[i]}">Cadastrar</button>`)))}});if(ed){ed.textContent='';ed.innerHTML=svg('edit')}});
  cxComo(v,cxTextos(p).slice(0,1))},
 financeiro(v){
  const b=v.querySelector(':scope>.bar');const nm={geral:'Resumo',pj:'Honorários',pf:'Imposto de Renda',rec:'Por tipo'};
  if(b&&b.querySelector('[data-fintab]')){const l=cxQ(b,'[data-fintab]'),t=cxEl('<div class="cx-tabs" role="tablist" aria-label="Financeiro"></div>');
   const nr=b.querySelector('[data-nr-novo]');const res=[...b.children].filter(x=>!l.includes(x)&&x.tagName==='BUTTON'&&x!==nr);l.forEach(x=>{const on=x.classList.contains('pri');cxRot(x,nm[x.dataset.fintab]||cxTxt(x));x.className=on?'on':'';x.setAttribute('role','tab');x.setAttribute('aria-selected',on);t.append(x)});
   v.prepend(t);t.append(cxEl('<span class="sp" style="flex:1"></span>'));
   const im=res.map(x=>{const d=x.dataset;return cxRot(x,'finOlho' in d?(FIN.oculto?'Mostrar valores':'Esconder valores'):'finLock' in d?'Bloquear o Financeiro':x.title||cxTxt(x)||x.getAttribute('aria-label'))});
   if(nr){nr.classList.add('pri');t.append(nr)}const m=cxMais(im);if(m)t.append(m);if(![...b.children].some(x=>/^(BUTTON|A|SELECT)$/.test(x.tagName)))b.remove()}
  const f6=v.querySelector('.irtiles.fg6');if(f6)cxNum(v,'.irtiles.fg6',3,'fin_n');const f5=v.querySelector('.tiles.fin5');if(f5&&f5.children.length===5){const c=[...f5.children];f5.prepend(c[1],c[3],c[4]);cxNum(v,'.tiles.fin5',3,'fin_h')}
  cxQ(v,'.irlist').forEach((l,i)=>cxLimite(cxQ(l,':scope>.fgrow'),5,'fin_l'+i));
  cxQ(v,'[data-fin-pago],[data-irpago],[data-irreceber]').forEach(x=>{if(/Marcar pago|Receber/.test(cxTxt(x)))cxDiz(x,'Registrar pagamento')});
  cxQ(v,'.panel .ph h2').forEach(h=>{const t=cxTxt(h);if(/^Todas as inadimplências/.test(t))cxDiz(h,'Quem está devendo');else if(/^Pessoa Jurídica · a receber/.test(t))cxDiz(h,'Honorários a receber')});
  const at=cxPainel(v,/^Pagamentos atrasados/);if(at)cxDobra([at],'fin_at','Pagamentos atrasados',{sub:cxTxt(at.querySelector('.ph .flag'))+' em aberto · '+cxTxt(at.querySelector('.ph b'))});
  const gr=v.querySelector('.fin-charts');if(gr)cxDobra([gr],'fin_gr','Gráficos do mês');
  cxQ(v,'.fgrow .sub').forEach(cxMeses)},
 inadimp(v){
  const p=v.querySelector(':scope>.panel');if(!p||!p.querySelector('.tiles'))return;cxOff(p.querySelector('.ph h2'));
  const t=[...p.querySelector('.tiles').children];p.querySelector('.tiles').removeAttribute('style');p.querySelector('.tiles').classList.add('cx-3','cx-dn');cxDiz(t[0]&&t[0].querySelector('.l'),'Clientes com honorário atrasado');cxDiz(t[1]&&t[1].querySelector('.l'),'Honorários em aberto');cxDiz(t[2]&&t[2].querySelector('.l'),'Imposto de Renda a receber');cxOff(t[3]);
  if(t[3]&&cxTxt(t[3].querySelector('.n'))==='cadastrar'&&finVisivel())p.querySelector('.tiles').after(cxEl('<div class="cx-av cx-dn"><span><b>Cadastre sua chave Pix</b> para ela ir junto nas mensagens de cobrança.</span><button class="btn sm" data-pix>Cadastrar</button></div>'));
  cxComo(v,cxTextos(p).slice(0,1));
  cxQ(p,'.sec-t').forEach(s=>{if(/^Pessoa Jurídica/.test(cxTxt(s)))cxDiz(s,'Honorários de empresas');else if(/^Pessoa Física/.test(cxTxt(s)))cxDiz(s,'Imposto de Renda')});
  cxQ(p,'.rows>.row').forEach(r=>{cxQ(r,'.sub').forEach(cxMeses);const pg=r.querySelector('[data-fin-pago],[data-irpago]'),rg=r.querySelector('button[data-cobreg]');
   if(pg){const m=/^Pagar (\S+)/.exec(cxTxt(pg));if(m)pg.title='Registra o pagamento do mês mais antigo ('+m[1]+')';cxDiz(pg,'Registrar pagamento')}
   if(rg&&!r.querySelector('.wabtn')&&!telaOculta('empresas'))rg.before(cxEl(`<button type="button" class="btn sm" data-edit-emp="${esc(rg.dataset.cobreg)}">Cadastrar WhatsApp</button>`));
   if(rg)r.append(cxMais([cxDiz(rg,'Anotar que já cobrei')]))})},
 whats(v){
  const he=v.querySelector(':scope>.wa-hero'),b=v.querySelector(':scope>.bar'),k=v.querySelector('.tiles.wa-k');if(!b)return;
  const q=s=>he&&he.querySelector(s),d={funil:'Contatos',camp:'Campanhas',agentes:'Mensagens prontas'};Object.keys(d).forEach(x=>cxDiz(b.querySelector(`[data-watab="${x}"]`),d[x]));
  const ld=b.querySelector('[data-ldselmode]'),desc=ld&&/Limpar funil/.test(cxTxt(ld)),rb=q('[data-robotg]'),wb=q('[data-waweb]'),nv=q('[data-leadnovo]');
  const m=cxMais([rb&&cxDiz(rb,(/ligado/i.test(cxTxt(rb))&&!/desligado/i.test(cxTxt(rb))?'Robô ligado (desligar)':'Robô desligado (ligar)')),desc?cxPerigo(cxDiz(ld,'Descartar vários contatos')):null]);
  if(wb)b.append(cxComum1(wb));if(m)b.append(m);if(nv){cxDiz(nv,'Novo contato');nv.classList.add('pri');b.append(nv)}
  if(he)he.remove();
  if(k){k.classList.add('cx-3','cx-dn')}
  cxQ(v,'.wa-card').forEach(c=>{const a=c.querySelector('.ac');if(!a)return;const s=x=>a.querySelector(x),w=cxMais([s('[data-robo]')&&cxRot(s('[data-robo]'),'Resposta do robô'),s('[data-leadmv][data-d="1"]')&&cxRot(s('[data-leadmv][data-d="1"]'),'Avançar etapa'),s('[data-leadmv][data-d="-1"]')&&cxRot(s('[data-leadmv][data-d="-1"]'),'Voltar etapa'),s('[data-leaddesc]')&&cxPerigo(cxRot(s('[data-leaddesc]'),'Descartar contato'))]);cxComum1(s('[data-leadwa]'));if(w)a.append(w)})},
 alvaras(v){
  cxOff(v.querySelector(':scope>.reminder'));const p=v.querySelector(':scope>.panel');if(!p)return;const ph=p.querySelector('.ph');
  cxZeros(p,'[data-alvf]');const pd=ph.querySelector('[data-alvimppdf]'),lt=ph.querySelector('[data-alvimp]'),nv=ph.querySelector('[data-alvnovo]');
  const m=cxMais([pd&&cxRot(pd,'Importar de PDFs'),lt&&cxRot(lt,'Importar em lote')]);if(m)nv?nv.before(m):ph.append(m);
  const sem=p.querySelector('.alv-sem');if(sem){const d=cxDobra([sem],'alv_sem',cxTxt(sem.querySelector('.alv-semh b')));p.append(d)}
  cxQ(p,':scope>.tw .tlist tbody tr').forEach(r=>{const urg=/venc(ido|e|endo)/i.test(cxTxt(r.children[4])),rn=r.querySelector('[data-alvren]'),ax=r.querySelector('[data-alvanx]'),ed=r.querySelector('[data-alved]'),td=(rn||ax||ed||{}).parentElement;if(!td)return;const w=cxMais([urg?(cxComum1(rn),null):rn&&cxRot(rn,'Renovar'),ax&&cxRot(ax,cxTxt(ax)?ax.title||'Anexos':'Anexos'),ed&&cxRot(ed,'Editar')]);if(w)td.append(w)});
  cxComo(v,cxTextos(v))},
 obrigacoes(v){
  const p=v.querySelector(':scope>.panel');if(!p)return;const ph=p.querySelector('.ph');cxZeros(p,'[data-obdep]');
  const im=ph.querySelector('[data-obimp]'),nv=ph.querySelector('[data-obnova]'),sel=!!CX.ab.ob_sel;const tem=p.querySelector('#obAll,[data-obsel]');
  const m=cxMais([im&&cxRot(im,'Importar em lote'),tem?cxEl(`<button type="button" class="btn" data-cxtog="ob_sel">${sel?'Parar de selecionar':'Selecionar várias'}</button>`):null]);if(m)nv?nv.before(m):ph.append(m);
  const t=p.querySelector('.tlist');if(t){if(tem&&!sel&&!t.querySelector('[data-obsel]:checked'))t.classList.add('cx-ss');const th=cxQ(t,'th');th.forEach(h=>{if(cxTxt(h)==='Gera sozinha para')h.textContent='Criada automaticamente para'});
   cxQ(t,'tbody td').forEach(d=>{const x=cxTxt(d);if(/^\d+d$/.test(x)){d.textContent=plural(parseInt(x),'dia antes','dias antes');d.style.whiteSpace='nowrap'}else if(/\((prorroga|antecipa)\)/.test(x)){const n=[...d.childNodes].find(y=>y.nodeType===3&&/\((prorroga|antecipa)\)/.test(y.data));if(n)n.data=n.data.replace('(prorroga)','ou próximo dia útil').replace('(antecipa)','ou dia útil anterior')}})}
  cxComo(v,cxTextos(v))},
 simples(v){const he=v.querySelector(':scope>.wa-hero');if(he)v.append(cxDobra([he],'sn_cmp','Comparar com o CNPJ técnico',{sub:'Simulador da reforma tributária'}));
  const e=document.getElementById('snE'),g=v.querySelector('.sn-guia');if(e&&g)g.before(e.closest('.fd'))},
 agenda(v){
  const nm=v.querySelector('.ag-nm'),w=v.querySelector('.ag-w');if(nm&&w){const e=nmProx().e;w.classList.remove('has-nm');w.classList.add('cx-sem-nm');w.before(nm);cxDobra([nm],'ag_nm','Próxima reunião',{sub:e?esc(e.titulo+', '+cxDia(e.data)+' às '+e.ini):'nenhuma marcada'})}
  const gb=v.querySelector(':scope>.gbar');if(gb&&!gb.querySelector('button,a,input'))cxOff(gb);
  const ad=v.querySelector('.ag-add');if(ad){ad.classList.remove('ag-rb','ag-big');ad.classList.add('btn','pri','sm');ad.append('Compromisso')}
  cxQ(v,'.ag-side .ag-card').forEach(c=>{const h=cxTxt(c.querySelector('h2'));if(/^Distribuição/.test(h))cxDobra([c],'ag_dist','Distribuição de tempo');else if(/^Meus calendários/.test(h))cxDobra([c],'ag_cal','O que aparece na agenda')})},
 relatorios(v){
  const b=v.querySelector(':scope>.bar'),x=b&&b.querySelector('[data-rel-xls]'),pd=b&&b.querySelector('[data-rel-pdf]');if(b)b.append(cxMais([pd&&cxRot(pd,'Baixar em PDF'),x&&cxRot(x,'Baixar em Excel')],'Baixar'));
  cxNum(v,'.rl-k',3,'rel_n');const ex=cxPainel(v,/^Entrada × saída/);if(ex)cxDiz(ex.querySelector('h2'),'Tarefas criadas e concluídas');
  const ps=[[/^Por responsável/,'Por pessoa'],[/^Por categoria/,'Por tipo de tarefa'],[/^Empresas com mais/,'Por cliente']].map(([r,l])=>[cxPainel(v,r),l]).filter(a=>a[0]);
  if(ps.length>1){const at=Math.min(+(CX.ab.rel||0),ps.length-1);ps[0][0].before(cxEl(`<div class="cx-tabs" role="tablist" aria-label="Detalhar">${ps.map((a,i)=>`<button role="tab" aria-selected="${i===at}" class="${i===at?'on':''}" data-cxaba="rel:${i}">${a[1]}</button>`).join('')}</div>`));ps.forEach((a,i)=>{if(i!==at)cxOff(a[0])})}
  cxComo(v,cxTextos(v))},
 protocolos(v){const p=v.querySelector(':scope>.panel');if(!p)return;cxZeros(p,'[data-protf]');const e=p.querySelector('[data-protf="exigencia"]'),a=p.querySelector('[data-protf="abertos"]');if(e&&a)a.after(e);cxQ(p,'th').forEach(h=>{if(cxTxt(h)==='Parado há')h.textContent='Aberto há'})},
 abertura(v){cxTrk(v)},baixa(v){cxTrk(v)},
 salmat(v){cxTrk(v);cxQ(v,'.rows>.row').forEach(r=>{const c=r.querySelector('[data-copy]'),e=r.querySelector('[data-smed]');const m=cxMais([c&&cxRot(c,'Copiar CPF'),e]);if(m)r.append(m)})},
 folha(v){const ph=v.querySelector(':scope>.ph');if(!ph)return;const i=ph.querySelector('[data-flimp]'),t=ph.querySelector('[data-flpar]'),n=ph.querySelector('[data-flnew]');const m=cxMais([i&&cxRot(i,'Importar de planilha'),t&&cxRot(t,'Tabelas de INSS e IR')]);if(m)n?n.before(m):ph.append(m);cxDiz(n,'Nova pessoa');
  const k=v.querySelector('.pp-k');if(k&&!v.querySelector('.panel table tbody tr'))cxOff(k);const pz=[...v.children].filter(e=>e.tagName==='P');if(pz.length)cxComo(v,pz,'De onde vêm as tabelas')},
 reembolso(v){const b=v.querySelector(':scope>.bar');if(!b)return;const q=s=>b.querySelector(s),n=q('[data-rb-nova]');const m=cxMais([q('[data-rb-pdfmes]'),q('[data-rb-veic]'),q('[data-rb-cfg]')]);if(m)n?n.before(m):b.append(m);
  },
 propostas(v){
  cxNum(v,'.pp-k',2,'pp_n');cxZeros(v,'[data-ppf]');const c=v.querySelector('[data-ppcfg]'),n=v.querySelector('[data-ppnovo]');const m=cxMais([c&&cxRot(c,'Dados do escritório na proposta')]);if(m&&n)n.before(m);
  cxQ(v,'.pp-t tbody tr').forEach(r=>{const l=r.lastElementChild,env=l.querySelector('[data-ppenv]'),rs=l.querySelector('[data-ppres]');const w=cxMais([l.querySelector('[data-pppdf]')&&cxRot(l.querySelector('[data-pppdf]'),'Baixar PDF'),rs&&env?cxDiz(env,'Enviar de novo'):null,l.querySelector('[data-pped]')&&cxRot(l.querySelector('[data-pped]'),'Editar')]);if(rs)cxDiz(rs,'Registrar resposta');if(w)l.append(w)});
  cxComo(v,cxTextos(v))},
 crm(v){const g=v.querySelector('.grid2'),l=cxQ(v,'.panel').find(p=>/^Lembretes/.test(cxTxt(p.querySelector('h2'))));if(l&&g){cxDiz(l.querySelector('h2'),'Retornos combinados');g.prepend(l)}
  cxQ(v,'[data-del-ct]').forEach(x=>{const p=x.parentElement;p.append(cxMais([cxPerigo(cxRot(x,'Excluir registro'))]))})},
 equipe(v){const g=v.querySelector('.emp-grid');if(g)g.classList.add('cx-eq');cxQ(v,'.rows>.row').forEach(r=>{const m=cxLinhaMais(r,[['[data-eq-desl]','Desligar da equipe'],['[data-eq-del]','Excluir pessoa',1]]);const e=r.querySelector('[data-eq-edit]');if(e&&!cxTxt(e))e.append('Editar');if(m)r.append(m)})},
 saude(v){const t=v.querySelector(':scope>.tiles');if(t)cxDobra([t],'sd_n','Resumo da semana')},
 manual(v){lsSet('ctl.viuAjuda',true);
  const s=cxPainel(v,/Sugestões/),m=cxPainel(v,/Manual/),n=cxPainel(v,/Novidades/);if(m)v.prepend(m);
  const g=cxEl(`<section class="panel"><div class="ph"><h2>O que cada palavra significa</h2></div><div class="cx-gls">${Object.keys(CX_GLOSS).sort((a,b)=>a.localeCompare(b,'pt')).map(k=>`<div class="cx-gl"><b>${esc(k)}</b><span>${esc(CX_GLOSS[k])}</span></div>`).join('')}</div></section>`);
  (m||v.firstElementChild).after(g);cxDobra([g],'mn_gl','Dicionário',{sub:'DAS, Fator R, pró-labore e outras palavras do sistema'});if(s)v.append(s);
  if(n){v.append(n);cxDiz(n.querySelector('h2'),'Novidades');const c=n.querySelector('.ph').nextElementSibling;if(c)cxLimite([...c.children],3,'mn_nv')}},
 carga(v){const p=cxPainel(v,/^Termômetro/),s=p&&p.querySelector('.stats');if(s)cxDobra([s],'cg_n','Ver os números');const e=cxPainel(v,/^Entrada × saída/);if(e)cxDiz(e.querySelector('h2'),'Serviço que entra e que sai');cxComo(v,cxTextos(v))},
 rendimento(v){cxComo(v,cxTextos(v))},
 prospec(v){const he=v.querySelector(':scope>.wa-hero');if(!he)return;const a=he.querySelector('a.btn'),x=he.querySelector('.sub');const b=cxEl('<div class="bar"><span class="sp" style="flex:1"></span></div>');if(a)b.append(cxComum1(a));he.before(b);const d=x&&cxEl('<section class="panel cx-pd"></section>');if(d){d.append(x);cxComo(v,[d])}he.remove()}
};
// Meses em atraso: muitos meses viram "de mar a dez/26"
function cxMeses(s){const n=[...s.childNodes].find(x=>x.nodeType===3&&/^\s*[a-zç]{3}\/\d\d( · [a-zç]{3}\/\d\d){2,}/i.test(x.data));if(!n)return;const l=n.data.match(/[a-zç]{3}\/\d\d/gi);s.title=l.join(', ');n.data=n.data.replace(/^\s*[a-zç]{3}\/\d\d( · [a-zç]{3}\/\d\d)+/i,'de '+l[l.length-1]+' a '+l[0])}
// Abertura, baixa e salário-maternidade usam a mesma lista por etapas
function cxTrk(v){const p=v.querySelector(':scope>.panel');if(!p)return;cxZeros(p,'[data-trkf],[data-smf]');cxOff(p.querySelector('.ph h2'));cxQ(p,'.ph .pri').forEach(b=>cxDiz(b,cxTxt(b).replace(/^\+\s*/,'')));cxComo(v,cxTextos(p))}

/* ================= 5) Formulários ================= */
// Tarefa e cliente mostram primeiro o essencial. Os campos são os mesmos: só mudam de lugar na janela.
function ctlModal(){cxFecha();const r=document.getElementById('modalRoot'),h=r.querySelector('.mh h3');if(!h)return;
  const passo=f=>{try{f()}catch(e){console.warn('Painel, arrumação da janela:',e&&e.message)}};
  const ok=document.getElementById('okBtn');
  if(ok&&cxTxt(h)==='Confirmar'){const l=cxTxt(ok);if(l&&l!=='Confirmar')h.textContent=l+'?';const m=r.querySelector('.mb');if(m){const d=document.createElement('div');d.append(...m.childNodes);m.append(d)}}   // a frase inteira em um bloco só
  const tf=document.getElementById('tf'),ef=document.getElementById('ef');if(tf)passo(()=>cxFormTarefa(tf));if(ef&&WS!=='pessoal')passo(()=>cxFormCliente(ef,h))}
const cxFd=id=>{const e=document.getElementById(id);return e&&e.closest('.fd')};
function cxFormTarefa(f){const g=f.querySelector('.fg'),ed=!!f.querySelector('[data-del-task]'),tem=ed&&['t_desc','t_obs'].some(i=>(document.getElementById(i)||{}).value);
  const lm=f.querySelector('label[for="t_mod"]');if(lm)lm.textContent='Setor';const lr=f.querySelector('label[for="t_resp"]');if(lr)lr.textContent='Quem vai fazer';
  const lt=f.querySelector('label[for="t_tit"]');if(lt)lt.textContent='O que precisa ser feito';const ls=f.querySelector('label[for="t_st"]');if(ls)ls.textContent='Situação';
  const p=['t_tit','t_emp','t_mod','t_cat','t_resp','t_prazo'].concat(ed?['t_st']:[]).map(cxFd).filter(Boolean);
  const o=[...g.children].filter(x=>!p.includes(x));g.prepend(...p);if(!o.length)return;
  const d=cxDobra(o,tem?'tf_com':'tf','Mais opções',{sub:'Prioridade, quem pediu, descrição e observações',aberto:tem});d.classList.add('fd','full');const c=d.querySelector('.cx-db');c.className='fg cx-fg'}
const CX_ETAPAS=[['Empresa','Digite o CNPJ e o sistema preenche quase tudo sozinho.',['e_rz','e_fn','e_resp','e_reg','e_fx']],
 ['Contato','Para avisar o cliente e enviar as guias.',['e_tel','e_wa','e_em','e_gw','e_eg']],
 ['Serviços','O que o escritório faz por este cliente e quanto ele paga.',['e_srvO','e_das','e_hon','e_dia','e_forma','e_ini','e_abert','e_base','e_fatmei']],
 ['Documentos','Dados usados em notas, guias e contratos.',['e_cpf','e_sg','e_ie','e_im','e_end','e_mun','e_ramo']],
 ['Outros','Só se precisar. Pode deixar em branco.',[]]];
function cxFormCliente(f,h){const mb=f.querySelector('.mb'),g=mb.querySelector('.fg'),novo=/^Nova/.test(cxTxt(h)),n=CX_ETAPAS.length;h.textContent=novo?'Novo cliente':'Editar cliente';
  const pas=CX_ETAPAS.map(([t,x],i)=>cxEl(`<section class="cx-pa" ${i?'hidden':''}><h4>${t}</h4><p>${x}</p><div class="fg"></div></section>`)),cx=pas.map(p=>p.querySelector('.fg'));
  [...g.children].forEach(c=>{let i=CX_ETAPAS.findIndex(e=>e[2].some(id=>{const x=document.getElementById(id);return x&&c.contains(x)}));if(i<0)i=/^Financeiro/.test(cxTxt(c))?2:n-1;cx[i].append(c)});
  const cn=mb.querySelector('.gd-box');if(cn)cx[0].before(cn);
  const tit=cxQ(cx[2],'.sec-t')[0];if(tit)tit.textContent='Honorário';
  const et=cxEl(`<div class="cx-et" role="group" aria-label="Etapas do cadastro">${CX_ETAPAS.map((e,i)=>`<button type="button" data-et="${i}">${e[0]}</button>`).join('')}</div>`);
  g.remove();mb.prepend(et);mb.append(...pas);
  const mf=f.querySelector('.mf'),sv=mf.querySelector('[type=submit]'),vo=cxEl('<button type="button" class="btn" data-et="-">Voltar</button>'),co=cxEl('<button type="button" class="btn" data-et="+">Continuar</button>');sv.before(vo,co);const ca=mf.querySelector('[data-close]');if(ca)ca.classList.add('cx-ca');sv.textContent=novo?'Salvar cliente':'Salvar';
  let at=0;const ir=(i,foco)=>{at=Math.max(0,Math.min(n-1,i));pas.forEach((p,k)=>{p.hidden=k!==at});cxQ(et,'button').forEach((b,k)=>{b.className=k===at?'on':k<at?'ok':'';b.setAttribute('aria-current',k===at?'step':'false')});vo.hidden=!at;co.hidden=at===n-1;mb.scrollTop=0;
    if(foco&&innerWidth>760){const c=pas[at].querySelector('input,select,textarea');if(c)c.focus()}};ir(0);
  f.addEventListener('click',ev=>{const b=ev.target.closest('[data-et]');if(!b)return;const k=b.dataset.et;ir(k==='+'?at+1:k==='-'?at-1:+k,true)});
  f.addEventListener('invalid',ev=>{const i=pas.findIndex(p=>p.contains(ev.target));if(i>=0&&pas[at]!==pas[i]&&!pas[at].querySelector(':invalid'))ir(i)},true)}

// Máscaras: arrumam só o que a pessoa acabou de digitar, ao sair do campo
const CX_TEL=['q_wa','pp_w','ld_t','e_tel','e_wa','ir_tel','trk_tel','sm_tel','rc_w'],CX_DOC=['pp_c','trk_cnpj','sm_cpf','rc_j','e_cpf','ld_cn','fl_cnpj'],CX_VAL=['e_hon','e_fatmei','fp_v','rc_v','pn_v','irp_v','ir_valor','ir_pgv','trk_val'];
function cxAviso(e,t){const p=e.closest('.fd')||e.parentElement;let a=p.querySelector('.cx-er');if(!t){if(a)a.remove();e.removeAttribute('aria-invalid');return}if(!a){a=cxEl('<small class="cx-er" role="status"></small>');p.append(a)}a.textContent=t;e.setAttribute('aria-invalid','true')}
function cxArruma(e){const v=e.value.trim(),d=v.replace(/\D/g,'');if(!v)return cxAviso(e,'');
  if(CX_TEL.includes(e.id)){if(/[a-z]/i.test(v)||v[0]==='+'||d[0]==='0'||d.length>11)return cxAviso(e,'');
    if(d.length===11)e.value=`(${d.slice(0,2)}) ${d[2]} ${d.slice(3,7)}-${d.slice(7)}`;else if(d.length===10)e.value=`(${d.slice(0,2)}) ${d.slice(2,6)}-${d.slice(6)}`;
    return cxAviso(e,d.length<10?'Falta o DDD ou algum número. Ex.: (62) 9 9999-9999':'')}
  if(CX_DOC.includes(e.id)){if(d.length===14){e.value=maskCNPJ(d);return cxAviso(e,cnpjValido(d)?'':'Confira o CNPJ: os números não batem.')}if(d.length===11&&e.id!=='trk_cnpj'){e.value=maskCPF(d);return cxAviso(e,cpfOk(d)?'':'Confira o CPF: os números não batem.')}
    return cxAviso(e,/[a-z]/i.test(v)?'':'Número incompleto. CPF tem 11 números e CNPJ tem 14.')}
  if(CX_VAL.includes(e.id)){const n=rcNum(v.replace(/[^\d,.-]/g,''));if(isNaN(n))return cxAviso(e,'Digite só o valor. Ex.: 350,00');e.value=n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});cxAviso(e,'')}}
document.addEventListener('change',ev=>{const e=ev.target;if(e&&e.id&&e.tagName==='INPUT'&&e.closest('#modalRoot'))cxArruma(e)},true);
