// Descobre de qual empresa do cadastro é uma conversa. Vínculo manual é do banco e não passa por aqui.
const PARCIAL_MIN=4,PARCIAL_MAX=10;

// DDD + 8 últimos; '' quando não é telefone brasileiro. Endereço @lid é código interno do WhatsApp, não número.
export function chaveTelefone(v){
  let s=String(v??'');
  if(s.includes('@')){if(!/@(s\.whatsapp\.net|c\.us)\s*$/i.test(s))return '';s=s.split(/[:@]/)[0]}
  let d=s.replace(/\D/g,'').replace(/^0+/,'');
  if((d.length===12||d.length===13)&&d.startsWith('55'))d=d.slice(2);
  if(d.length!==10&&d.length!==11)return '';
  return d.length===11&&d[2]==='9'?d.slice(0,2)+d.slice(3):d;
}
export function chaveNome(v){
  return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
}

const semSufixo=n=>n.replace(/(?: (?:ltda|me|mei|eireli|epp|s a))+$/,'');
// Um campo do cadastro pode trazer mais de um número: "(11) 98888-7777 / 3333-4444"
const telefones=v=>String(v??'').split(/[\/,;|\n]|\s(?:ou|e)\s/i).map(t=>({chave:chaveTelefone(t),fixo:ehFixo(t)})).filter(t=>t.chave);
function ehFixo(v){
  let d=String(v??'').split(/[:@]/)[0].replace(/\D/g,'').replace(/^0+/,'');
  if((d.length===12||d.length===13)&&d.startsWith('55'))d=d.slice(2);
  return d.length===10&&/[2-5]/.test(d[2]);
}
const contem=(a,b)=>{const [m,g]=a.length<b.length?[a,b]:[b,a];return m.replace(/ /g,'').length>=PARCIAL_MIN&&` ${g} `.includes(` ${m} `)};
const ids=l=>[...new Set(l.map(x=>x.e.id))];
const nada=(candidatas=[],pontos=0,tipo_contato='cliente')=>({empresa_id:null,vinculo:null,pontos,candidatas,confirmada:false,tipo_contato});

// Quem bate com o nome exato; só se ninguém bater, compara sem LTDA/ME/MEI...
function exatos(lista,titulo,campos){
  const com=f=>lista.filter(x=>campos.some(c=>x[c]&&f(x[c])===f(titulo)));
  const e=com(n=>n);return e.length?e:com(semSufixo);
}
// Uma só empresa ativa no nível → ela. Inativa nunca sai confirmada, nem deixa confirmar quem divide o dado com ela.
function decidir(achadas,vinculo,pontos,podeConfirmar){
  const todas=ids(achadas),ativas=ids(achadas.filter(x=>!x.e.inativa)),alvo=ativas.length?ativas:todas;
  if(alvo.length!==1)return nada(todas);
  return {empresa_id:alvo[0],vinculo,pontos,candidatas:todas.filter(i=>i!==alvo[0]),
    confirmada:!!podeConfirmar&&pontos>=85&&todas.length===1&&ativas.length===1,tipo_contato:'cliente'};
}

export function identificar({conversa,empresas=[],equipe=[]}={}){
  const c=conversa||{},titulo=chaveNome(c.titulo);
  const numeroNoTitulo=!/\p{L}/u.test(String(c.titulo??''))&&chaveTelefone(c.titulo);
  const origem=chaveTelefone(c.telefone)?c.telefone:numeroNoTitulo?c.titulo:'';
  const fone=chaveTelefone(origem),fixo=ehFixo(origem);
  const time=(equipe||[]).map(p=>typeof p==='string'?{nome:p}:p?.data||p||{});
  if(fone&&time.some(p=>[p.whatsapp,p.telefone].some(v=>telefones(v).some(t=>t.chave===fone))))return nada([],0,'equipe');

  const lista=(empresas||[]).filter(e=>e&&e.id!=null&&e.data&&!e.data.exemplo).map(({id,data:d})=>({
    e:{id:String(id),inativa:!!d.inativa},d,fantasia:chaveNome(d.fantasia),razao:chaveNome(d.razao),responsavel:chaveNome(d.responsavel),grupo:chaveNome(d.grupoWa)}));

  // Número igual em campos diferentes de empresas diferentes também é empate: não há dono único.
  let porFone=null,achFone=[];
  if(fone){
    let pontos=0;
    for(const x of lista){
      let p=0;
      for(const [campo,base] of [['whatsapp',95],['telefone',90]])for(const t of telefones(x.d[campo]))if(t.chave===fone){
        // Celular e fixo podem ter os mesmos 8 finais: se um lado é fixo e o outro não, é só sugestão.
        p=Math.max(p,t.fixo!==fixo||(campo==='telefone'&&t.fixo)?75:base);
      }
      if(p){achFone.push({...x,p});if(!x.e.inativa)pontos=Math.max(pontos,p)}
    }
    if(achFone.length)porFone=decidir(achFone,'telefone',pontos||Math.max(...achFone.map(x=>x.p)),true);
  }

  // Conversa individual com o mesmo nome de um grupo não prova nada.
  let porGrupo=null,achGrupo=[];
  if(titulo&&!numeroNoTitulo&&(c.tipo==='grupo'||c.tipo==='desconhecido')){
    achGrupo=exatos(lista,titulo,['grupo']);
    if(achGrupo.length)porGrupo=decidir(achGrupo,'grupo',85,c.tipo==='grupo');
  }

  if(porFone&&porGrupo){
    const f=ids(achFone),g=ids(achGrupo);
    // Número de várias empresas não aponta ninguém, então não derruba o grupo; só confirma se uma delas for a do grupo.
    if(!porFone.empresa_id&&porGrupo.empresa_id)return {...porGrupo,candidatas:[...new Set([...porGrupo.candidatas,...f])].filter(i=>i!==porGrupo.empresa_id),confirmada:porGrupo.confirmada&&f.includes(porGrupo.empresa_id)};
    const diverge=porFone.empresa_id&&porGrupo.empresa_id?porFone.empresa_id!==porGrupo.empresa_id:!f.some(i=>g.includes(i));
    if(diverge)return nada([...new Set([...f,...g])]);
    return porFone.empresa_id&&porGrupo.empresa_id&&porGrupo.pontos>porFone.pontos?porGrupo:porFone;
  }
  if(porFone||porGrupo)return porFone||porGrupo;
  if(!titulo||numeroNoTitulo)return nada();

  if(c.tipo!=='grupo'&&time.some(p=>[p.nome,p.nomeCompleto].some(n=>chaveNome(n)===titulo)))return nada([],0,'equipe');
  for(const [campos,pontos] of [[['fantasia','razao'],70],[['responsavel'],60]]){
    const a=exatos(lista,titulo,campos);if(a.length)return decidir(a,'nome',pontos,false);
  }
  const alvo=semSufixo(titulo);
  const parecidas=lista.filter(x=>['fantasia','razao','responsavel','grupo'].some(k=>x[k]&&contem(alvo,semSufixo(x[k]))))
    .sort((a,b)=>a.e.inativa-b.e.inativa);
  return parecidas.length?nada(ids(parecidas).slice(0,PARCIAL_MAX),40):nada();
}
