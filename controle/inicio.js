/* ---------- Início do Painel Lucas (16/12/2026) ----------
   Entra dentro do sistema pelo montar.py; só no Controle, o Gestor do escritório não muda.
   Ordem: o que vence → quem está devendo → guias DAS-MEI → visão do escritório. */
function ctlNada(){return ''}
function ctlGuiasN(){const l=meiLista();return {l,tot:l.length,ok:l.filter(x=>x.d&&(x.d.emitida||x.d.enviada||x.d.paga)).length}}
function ctlEhDas(t){return norm(t.categoria||'')==='das-mei'&&!t.empresaId&&String(t.id||'')==='dasmei-rot-'+dasComp().replace('-','')}
// O texto da rotina guardava a quantidade de MEIs do dia em que foi criada; aqui vale a de agora
function ctlDesc(t){const d=String(t.descricao||'');const n=meiLista().length;return n&&t.status!=='concluida'&&t.origem==='rotina'?d.replace(/guias dos \d+ clientes MEI/,'guias dos '+n+' clientes MEI'):d}
function ctlAviso(t){const o=[];if(!t.responsavel)o.push('Sem responsável');if(ctlEhDas(t)){const g=ctlGuiasN();if(g.tot)o.push(g.ok+' de '+g.tot+' guias emitidas')}return o.join(' · ')}
// Cartões: tira os dois que repetiam o primeiro e põe os honorários atrasados no topo
function ctlCartoes(c){
  if(!finVisivel()||c.length<6)return;
  const gs=finAgrupar(finAtrasados()).sort((a,b)=>b.max-a.max),n=gs.length,nm=g=>g.e&&(g.e.fantasia||g.e.razao||g.e.nome)||'Cliente';
  const tela=priVe('inadimp')?'inadimp':'financeiro';
  const total=gs.reduce((a,g)=>a+(+g.total||0),0),val=n&&!FIN.oculto&&finLiberado()?' · '+esc(brlF(total)):'';
  c.splice(1,2,`<div class="vv-c g2 ctl-hon"><div class="ctl-hon-a"><span class="vv-l">Honorários atrasados${val}</span>${n?`<span class="vv-u">${vvNum('dev',n)} ${n===1?'cliente':'clientes'}</span>`:'<span class="vv-n m">Ninguém devendo</span>'}<span class="vv-bs"><button class="vv-b${n?' pri':''}" data-go="${tela}">${n?'Cobrar clientes':'Ver financeiro'}</button></span></div>${n?`<ul>${gs.slice(0,3).map(g=>`<li><span>${esc(nm(g))}</span><em>${plural(g.max,'dia','dias')}</em></li>`).join('')}${n>3?`<li class="mais">e mais ${n-3}</li>`:''}</ul>`:''}</div>`);
}
function ctlLinha(t){const i=info(t),das=ctlEhDas(t),g=das?ctlGuiasN():null,f=[];
  if(!t.responsavel)f.push('<span class="flag red">Sem responsável</span>');
  if(i.parado)f.push(`<span class="flag amb">Parada há ${plural(i.semUpd,'dia','dias')}</span>`);
  if(g&&g.tot)f.push(`<span class="flag ${g.ok===g.tot?'grn':'amb'}">${g.ok} de ${g.tot} guias emitidas</span>`);
  return `<div class="ctl-ln"><div class="ctl-t" data-open="${t.id}"><b>${esc(t.titulo)}</b><small>${[MODL[modDe(t)],t.empresaId?empNome(t.empresaId):'',t.responsavel].filter(Boolean).map(esc).join(' · ')}</small>${f.length?`<div class="ctl-fl">${f.join('')}</div>`:''}</div><span class="pd-pz ${i.ate===0?'hoje':''}">${i.ate===0?'Hoje':i.ate===1?'Amanhã':'em '+plural(i.ate,'dia','dias')}</span>${!t.responsavel?`<button class="btn sm" data-edit-task="${t.id}">Definir responsável</button>`:i.parado?`<button class="btn sm" data-cobrar="${t.id}">Cobrar</button>`:''}</div>`}
function ctlProx(prox){return `<section class="pd-card" style="animation-delay:.12s"><div class="ctl-h"><h3>Próximos 7 dias</h3><span>${plural(prox.length,'prazo','prazos')}</span></div>${prox.length?`<div>${prox.slice(0,6).map(ctlLinha).join('')}</div>${prox.length>6?`<button class="btn ghost sm" data-go="tarefas">Ver todos (${prox.length})</button>`:''}`:'<div class="pd-vz">Nenhum prazo nos próximos 7 dias.</div>'}</section>`}
function ctlGuias(){const {l,tot,ok}=ctlGuiasN();if(!tot)return '';
  const falta=l.filter(x=>!(x.d&&(x.d.enviada||x.d.paga))).sort((a,b)=>(a.d&&a.d.emitida?1:0)-(b.d&&b.d.emitida?1:0)),vis=falta.slice(0,6),dv=dias(hoje(),dasVenc());
  const tela=mode==='db'&&WS!=='pessoal';
  return `<section class="pd-card ctl-das"><div class="ctl-h"><h3>Guias DAS-MEI · ${compTxt(l[0].comp)}</h3><span>${dv<0?'venceu em '+fmt(dasVenc()):dv===0?'vence hoje':'vence em '+plural(dv,'dia','dias')+' · '+fmt(dasVenc())}</span></div>
  <div class="ctl-pg"><div class="pd-bar"><i style="width:${Math.round(ok*100/tot)}%"></i></div><b>${ok} de ${tot} emitidas</b></div>
  ${vis.length?`<div>${vis.map(x=>{const em=x.d&&x.d.emitida;return `<div class="ctl-g"><div class="ctl-t"><b>${esc(x.e.fantasia||x.e.razao)}</b><small class="mono">${esc(x.e.cnpj||'CNPJ não cadastrado')}</small></div><span class="flag ${em?'amb':''}">${em?'Falta enviar':'Pendente'}</span><div class="ctl-a">${x.e.cnpj?`<button class="btn ghost sm" data-copy="${esc(x.e.cnpj.replace(/\D/g,''))}">Copiar CNPJ</button>`:''}<a class="btn ghost sm" href="${PGMEI}${x.e.cnpj?'#gt-cnpj='+x.e.cnpj.replace(/\D/g,''):''}" target="_blank" rel="noopener">PGMEI</a>${em?`${x.e.whatsapp?`<a class="wabtn" href="${waLink(x.e.whatsapp,dasMsg(x))}" target="_blank" rel="noopener" title="Enviar no WhatsApp" aria-label="Enviar no WhatsApp">${svg('wa',2)}</a>`:''}<button class="btn sm" data-das="${x.id}|enviada">Enviada</button>`:`<button class="btn sm" data-das="${x.id}|emitida">Emitida</button>`}</div></div>`}).join('')}</div>`:'<div class="pd-vz">Todas as guias foram emitidas e enviadas.</div>'}
  ${tela?`<div><button class="btn ghost sm" data-go="dasmei">${falta.length>6?'Ver as outras '+(falta.length-6):'Abrir Guias DAS-MEI'}</button></div>`:''}</section>`}
// Reaproveita o topo do Gestor e só muda os blocos de lugar; se ele mudar, mostra como veio
function ctlTopo(html,prox){
  try{const tira=re=>{const m=html.match(re);if(!m)throw new Error('bloco não encontrado');html=html.replace(m[0],()=>'');return m[0]};
    const orig=html;
    try{const st=tira(/<section class="pd-stats" aria-label="Resumo">[\s\S]*?<\/section>/);
      const sem=tira(/<section class="pd-card" style="animation-delay:\.15s">[\s\S]*?<\/section>/);
      const ag=tira(/<section class="pd-card" style="animation-delay:\.2s">[\s\S]*?<\/section>/);
      const a='<div class="pd-grid">',b='<aside ',m='<div class="pd-mais">Visão do escritório</div>';
      if(![a,b,m].every(x=>html.split(x).length===2))throw new Error('estrutura mudou');
      return html.replace(a,()=>a+'<div class="ctl-col">').replace(b,()=>ctlProx(prox)+(/>0 prazos<\/span>/.test(sem)?'':sem)+'</div>'+b).replace('</aside>',()=>(ag.includes('pd-ev')?ag:'')+'</aside>').replace(m,()=>ctlGuias()+m+st)
    }catch(e){console.warn('Início do Painel:',e.message);return orig+ctlGuias()}
  }catch(e){return html}}
function ctlFim(x){const ids=new Set(x.prox.map(t=>t.id)),cob=x.cob.filter(t=>!ids.has(t.id)),prot=protLista().length,vazio=[];
  if(!cob.length)vazio.push('tarefas a cobrar');if(!prot)vazio.push('protocolos em órgãos');if(!x.ag.size)vazio.push('empresas aguardando');
  const p=[];
  if(cob.length)p.push(`<section class="panel cobrar"><div class="ph"><h2>Preciso cobrar</h2><span class="flag red">${cob.length}</span><span class="sp"></span>${cob.length>5?'<button class="btn ghost sm" data-go="cobrancas">Ver todas</button>':''}</div><div class="cb-list">${cob.slice(0,5).map(cbItem).join('')}</div></section>`);
  if(prot)p.push(protPanel());
  if(x.ag.size)p.push(`<section class="panel"><div class="ph"><h2>Empresas aguardando</h2><span class="flag">${x.ag.size}</span></div><div class="rows">${x.agHtml}</div></section>`);
  if(x.concl.length)p.push(`<section class="panel"><div class="ph"><h2>Concluídas recentemente</h2></div><div class="rows">${x.concl.map(rowTask).join('')}</div></section>`);
  return `<div class="ctl-fim">${p.join('')}</div>${vazio.length?`<p class="ctl-vz">Nada em: ${vazio.join(', ')}.</p>`:''}`}
document.head.insertAdjacentHTML('beforeend',`<style id="ctl-inicio">
.ctl-col{display:flex;flex-direction:column;gap:22px;min-width:0}
.ctl-h{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap}.ctl-h span{font-size:12.5px;color:var(--mut)}
.ctl-ln,.ctl-g{display:flex;align-items:center;gap:14px;padding:12px 0;border-top:1px solid var(--line);min-width:0}.ctl-ln:first-child,.ctl-g:first-child{border-top:0}
.ctl-t{flex:1;min-width:0}.ctl-ln .ctl-t{cursor:pointer}.ctl-t b{display:block;font-size:14px;font-weight:600;overflow-wrap:anywhere}.ctl-t small{display:block;font-size:12.5px;color:var(--mut);margin-top:2px}
.ctl-fl{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.ctl-a{display:flex;align-items:center;gap:6px;flex:none}
.ctl-das{margin-top:0}.ctl-pg{display:flex;align-items:center;gap:14px}.ctl-pg .pd-bar{flex:1;margin:0;height:6px}.ctl-pg b{font-size:13px;font-weight:600;white-space:nowrap}
.vv .ctl-hon{flex-direction:row;gap:20px}.ctl-hon-a{display:flex;flex-direction:column;flex:0 0 auto}.ctl-hon-a .vv-bs{padding-top:14px}
.ctl-hon ul{list-style:none;margin:0;padding:0;flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center}
.ctl-hon li{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-top:1px solid var(--vq);font-size:13px}.ctl-hon li:first-child{border-top:0}
.ctl-hon li span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}.ctl-hon li em{font-style:normal;color:#ff8a57;white-space:nowrap}.ctl-hon li.mais{color:var(--vm)}
.ctl-fim{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:22px;align-items:start}
.ctl-vz{margin:0;font-size:13px;color:var(--mut)}
.mod-strip{grid-template-columns:repeat(auto-fit,minmax(150px,1fr))!important}
@media(max-width:760px){.ctl-ln,.ctl-g{flex-wrap:wrap;gap:10px}.ctl-ln .ctl-t{flex:1 1 60%}.ctl-a{width:100%;flex-wrap:wrap}.vv .ctl-hon{flex-direction:column;gap:12px}}
</style>`);
