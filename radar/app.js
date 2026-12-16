/* Radar de Clientes: telas, login e gravação. As regras ficam em logica.js. */
(function () {
  'use strict';
  const C = window.RADAR_CONFIG, L = window.RL;
  const $ = (s, r) => (r || document).querySelector(s), app = $('#app'), folha = $('#folha');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0'), hoje = () => L.isoD(new Date()), agora = () => { const d = new Date(); return L.isoD(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const ler = (k, p) => { try { const v = localStorage.getItem('radar.' + k); return v == null ? p : JSON.parse(v); } catch (e) { return p; } };
  const guarda = (k, v) => { try { v == null ? localStorage.removeItem('radar.' + k) : localStorage.setItem('radar.' + k, JSON.stringify(v)); } catch (e) { /* sem espaço */ } };
  const NIC = new Map(L.NICHOS.map(n => [n.id, n])), ETP = new Map(L.ETAPAS.map(e => [e[0], e]));
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const largo = () => matchMedia('(min-width:900px)').matches;
  const I = {
    radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l6-6.6"/>', conv: '<path d="M20 11.5a7.5 7.5 0 0 1-11 6.6L4 19.5l1.4-4.6A7.5 7.5 0 1 1 20 11.5z"/>',
    ajuste: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', pino: '<path d="M12 21s7-6 7-11.5A7 7 0 0 0 5 9.500C5 15 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>',
    mais: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', volta: '<path d="M15 5l-7 7 7 7"/>', seta: '<path d="M9 5l7 7-7 7"/>', gira: '<path d="M20 11a8 8 0 1 0-2.300 6.200"/><path d="M20 5v6h-6"/>',
    busca: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>', envia: '<path d="M12 19V5M6 11l6-6 6 6"/>', ok: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', cola: '<path d="M9 5H6.500v15h11V5H15"/><rect x="9" y="3" width="6" height="4" rx="1"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>', bot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 8V4.500M9.500 13v1M14.500 13v1"/>'
  };
  const ic = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;

  const S = {
    aba: ler('aba', 'radar'), eu: null, leads: new Map(), empresas: [], esp: {}, ix: null, carregou: false,
    centro: ler('centro', null), raio: ler('raio', C.raioPadrao), res: [], nicho: '', soFone: false, novos: true, estado: 'parado', erro: '', limite: 40, sel: null, ped: 0, cache: new Map(),
    filtro: 'todas', q: '', conv: null, lado: 'nos', sug: null, bot: ler('bot', true)
  };
  let sb = null, radar = null;

  /* ---------- avisos e folha ---------- */
  let tAv; function aviso(t) { const a = $('#aviso'); a.textContent = t; a.classList.add('on'); clearTimeout(tAv); tAv = setTimeout(() => a.classList.remove('on'), 3400); }
  // O botão Voltar do celular fecha a folha ou a conversa em vez de sair do app
  const pilha = []; let espera = null;
  function empilha(fecha) { pilha.push(fecha); history.pushState({ n: pilha.length }, ''); }
  function desce() { return pilha.length ? new Promise(r => { espera = r; history.back(); }) : Promise.resolve(); }
  addEventListener('popstate', () => { const f = pilha.pop(); if (f) f(); const r = espera; espera = null; if (r) r(); });
  let focoAntes = null;
  function abre(html, rotulo) {
    const nova = folha.hidden; if (nova) focoAntes = document.activeElement;
    folha.innerHTML = `<div class="veu" data-a="fecha"></div><div class="fl" role="dialog" aria-modal="true" aria-label="${esc(rotulo)}" tabindex="-1">${html}</div>`; folha.hidden = false;
    if (nova) empilha(() => { folha.hidden = true; folha.innerHTML = ''; S.sel = null; if (radar) radar.marca(null); document.querySelectorAll('.lista .sel').forEach(e => e.classList.remove('sel')); if (focoAntes && focoAntes.isConnected) focoAntes.focus({ preventScroll: true }); });
    $('.fl').focus({ preventScroll: true });
  }
  const fecha = () => folha.hidden ? Promise.resolve() : desce();
  addEventListener('keydown', e => {
    if (folha.hidden) return; if (e.key === 'Escape') { fecha(); return; }
    if (e.key === 'Tab') { const f = [...folha.querySelectorAll('button,a[href],input,textarea,select')].filter(x => !x.disabled && x.offsetParent); if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
  });

  /* ---------- banco ---------- */
  const nomeEu = () => (S.eu && S.eu.nome) || 'Lucas';
  async function coluna(col, campos) { const out = []; for (let de = 0; ; de += 1000) { const { data, error } = await sb.from('docs').select(campos).eq('col', col).order('id').range(de, de + 999); if (error) throw error; out.push(...data); if (data.length < 1000) return out; } }
  async function carrega() {
    const [ls, es] = await Promise.all([coluna('leads', 'id,data'), coluna('empresas', 'id,razao:data->>razao,fantasia:data->>fantasia,telefone:data->>telefone,whatsapp:data->>whatsapp')]);
    S.leads = new Map(); S.esp = {};
    ls.forEach(r => { if (r.id[0] === '_') S.esp[r.id] = r.data; else S.leads.set(r.id, Object.assign({}, r.data, { id: r.id })); });
    S.empresas = es; S.carregou = true; indexa();
  }
  function indexa() { S.ix = L.indice([...S.leads.values()], S.empresas, (S.esp._descartados && S.esp._descartados.lista) || []); S.res.forEach(x => { x.sit = L.situacao(x, S.ix); }); }
  async function grava(linhas) { const { error } = await sb.from('docs').upsert(linhas.map(([id, d]) => { const data = Object.assign({}, d); delete data.id; return { org_id: S.eu.org_id, col: 'leads', id, data }; }), { onConflict: 'org_id,col,id' }); if (error) throw error; }
  async function atual(id) { const { data, error } = await sb.from('docs').select('data').eq('col', 'leads').eq('id', id).maybeSingle(); if (error) throw error; return data && data.data; }
  // Sempre parte do que está no banco, para não apagar o que alguém mudou no Gestor
  async function muda(id, fn) {
    try { const cur = await atual(id); if (!cur) { S.leads.delete(id); indexa(); throw new Error('Este contato foi excluído no Gestor.'); } const n = fn(cur); await grava([[id, n]]); S.leads.set(id, Object.assign({}, n, { id })); indexa(); return true; }
    catch (e) { falha(e); return false; }
  }
  async function mudaEsp(id, fn) { try { const n = fn((await atual(id)) || {}); await grava([[id, n]]); S.esp[id] = n; return true; } catch (e) { falha(e); return false; } }
  function falha(e) { console.error(e); const m = String((e && e.message) || ''); aviso(/row-level|permission/i.test(m) ? 'Seu usuário não pode alterar o funil.' : /fetch|network/i.test(m) ? 'Sem internet. Nada foi gravado, tente de novo.' : m || 'Não deu certo. Tente de novo.'); }
  async function funcao(body) { const r = await sb.functions.invoke('leads', { body }); if (r.error) { let m = ''; try { m = (await r.error.context.json()).erro; } catch (e) { /* sem detalhe */ } throw new Error(m || 'O servidor não respondeu. Tente de novo.'); } return r.data || {}; }
  const mods = () => L.modelos(S.esp._agentes);
  const camp = () => Object.assign({ maxDia: 10, seq: [{ dias: 3, ag: 'ab4' }, { dias: 7, ag: 'ab5' }], log: [] }, S.esp._campanha || {});
  const enviadasHoje = () => (camp().log || []).filter(x => String(x.em).slice(0, 10) === hoje()).length;

  /* ---------- entrada ---------- */
  function telaEntrar(msg) {
    app.innerHTML = `<main class="tela entrar"><canvas id="cvE" aria-hidden="true"></canvas><h1>${esc(C.marca)}</h1><p>Use o mesmo e-mail e senha do Gestor.</p>
      <form id="fE"><label class="rot" for="eE">E-mail</label><input class="cx" id="eE" type="email" autocomplete="username" required><label class="rot" for="eS">Senha</label><input class="cx" id="eS" type="password" autocomplete="current-password" required>
      <p class="erro" role="alert">${esc(msg || '')}</p><button class="bt pri lg">Entrar</button></form></main>`;
    new Radar($('#cvE'), { enfeite: true });
    $('#fE').onsubmit = async e => {
      e.preventDefault(); const b = $('#fE button'), er = $('.erro'); b.disabled = true; b.textContent = 'Entrando…'; er.textContent = '';
      const { error } = await sb.auth.signInWithPassword({ email: $('#eE').value.trim(), password: $('#eS').value });
      if (error) { b.disabled = false; b.textContent = 'Entrar'; er.textContent = /invalid/i.test(error.message) ? 'E-mail ou senha não conferem.' : /fetch|network/i.test(error.message) ? 'Sem internet. Confira a conexão.' : 'Não foi possível entrar: ' + error.message; return; }
      inicia();
    };
  }
  async function inicia() {
    const { data: { session } } = await sb.auth.getSession(); if (!session) return telaEntrar();
    app.innerHTML = '<div class="carga" role="status">Carregando seus contatos…</div>';
    try {
      const { data, error } = await sb.from('membros').select('user_id,org_id,nome,papel,ativo,trocar_senha,dono').eq('user_id', session.user.id).maybeSingle(); if (error) throw error;
      const bloq = m => { app.innerHTML = `<div class="carga"><div class="vazio"><b>Sem acesso</b>${m}<br><button class="bt" data-a="sair">Entrar com outro usuário</button></div></div>`; };
      if (!data || !data.ativo || !['gestor', 'diretoria'].includes(data.papel)) return bloq('O Radar é liberado só para gestor e diretoria.');
      if (C.soDono && !data.dono && !/lucas/i.test(data.nome || '')) return bloq('Esta área é exclusiva do dono do sistema.');
      if (data.trocar_senha) return bloq(`Crie sua senha definitiva no <a href="${esc(C.linkGestor)}">Gestor</a> e volte aqui.`);
      S.eu = data; await carrega(); desenha(); if (S.aba === 'radar') partida(); pendente();
    } catch (e) { console.error(e); app.innerHTML = '<div class="carga"><div class="vazio"><b>Não consegui carregar</b>Confira a internet e tente de novo.<br><button class="bt pri" data-a="recarrega">Tentar de novo</button></div></div>'; }
  }

  /* ---------- casca ---------- */
  const pendentes = () => [...S.leads.values()].filter(l => ['responder', 'retomar'].includes(L.estado(l, hoje()))).length;
  function desenha() {
    if (radar) { radar.fim(); radar = null; }
    const n = pendentes(), ab = (k, t, i) => `<button data-a="aba" data-v="${k}" ${S.aba === k ? 'aria-current="page"' : ''}>${ic(i)}${t}${k === 'conversas' && n ? `<span class="n" aria-label="${n} pedem atenção">${n}</span>` : ''}</button>`;
    app.innerHTML = `<div class="casca ${S.aba === 'conversas' && S.conv ? 'cheia' : ''}"><main class="tela ${S.aba === 'ajustes' ? 'uma' : 'duas'}" id="tela"></main><nav class="abas" aria-label="Principal">${ab('conversas', 'Conversas', 'conv')}${ab('radar', 'Radar', 'radar')}${ab('ajustes', 'Ajustes', 'ajuste')}</nav></div>`;
    ({ radar: vRadar, conversas: vConversas, ajustes: vAjustes })[S.aba]();
  }

  /* ---------- radar ---------- */
  const RAIOS = [300, 500, 1000, 2000, 3000, 5000];
  function visiveis() { return S.res.filter(x => x.sit.k !== 'descartado' && (!S.nicho || x.nicho === S.nicho) && (!S.soFone || x.fone) && (!S.novos || x.sit.k === 'novo')); }
  function vRadar() {
    $('#tela').innerHTML = `<section><div class="topo"><h1>Radar</h1><button class="ib" data-a="gps" aria-label="Usar minha localização e procurar de novo">${ic('gira')}</button></div>
      <div class="radar-top"><button class="local" data-a="local">${ic('pino')}<b id="lcN"></b><span>Trocar</span></button>
      <div class="disco"><canvas id="cv" role="img" aria-label="Radar com as empresas em volta de você. A lista abaixo traz as mesmas empresas."></canvas></div>
      <div class="raios" role="group" aria-label="Raio da busca">${RAIOS.map(r => `<button data-a="raio" data-v="${r}" aria-pressed="${r === S.raio}">${L.fmtDist(r)}</button>`).join('')}</div></div></section>
      <section class="col2"><div class="chips" id="chN" role="group" aria-label="Ramo"></div><div id="lsR"></div></section>`;
    radar = new Radar($('#cv'), { aoTocar: ficha }); pintaRadar();
  }
  function pintaRadar() {
    if (S.aba !== 'radar' || !$('#lsR')) return;
    $('#lcN').textContent = S.centro ? S.centro.nome : 'Escolha o ponto de partida';
    document.querySelectorAll('[data-a=raio]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === S.raio));
    const base = S.res.filter(x => x.sit.k !== 'descartado' && (!S.soFone || x.fone) && (!S.novos || x.sit.k === 'novo')), v = visiveis();
    radar.buscando = S.estado === 'buscando'; radar.dados(v.map(x => ({ id: x.id, dist: x.dist, ang: x.ang, cor: NIC.get(x.nicho).cor, novo: x.sit.k === 'novo' })), S.raio);
    const cont = {}; base.forEach(x => { cont[x.nicho] = (cont[x.nicho] || 0) + 1; });
    const rol = $('#chN').scrollLeft;
    $('#chN').innerHTML = S.res.length ? `<button class="chip" data-a="soFone" aria-pressed="${S.soFone}">Com telefone</button><button class="chip" data-a="novos" aria-pressed="${S.novos}">Só novas</button>` + L.NICHOS.filter(n => cont[n.id] || S.nicho === n.id).map(n => `<button class="chip" style="--c:${n.cor}" data-a="nicho" data-v="${n.id}" aria-pressed="${S.nicho === n.id}"><i></i>${n.nome} <small>${cont[n.id] || 0}</small></button>`).join('') : '';
    $('#chN').scrollLeft = rol;
    const el = $('#lsR');
    if (S.estado === 'buscando') { el.innerHTML = `<div class="resumo" role="status"><span>Procurando empresas em ${L.fmtDist(S.raio)}…</span></div>` + '<div class="esq"></div>'.repeat(5); return; }
    if (S.estado === 'erro') { el.innerHTML = `<div class="vazio" role="alert"><b>A busca não respondeu</b>${esc(S.erro)}<br><button class="bt pri" data-a="repete">Procurar de novo</button></div>`; return; }
    if (!S.centro) { el.innerHTML = `<div class="vazio"><b>De onde começar?</b>Libere a localização para ver as empresas em volta de você, ou digite um endereço.<br><button class="bt pri" data-a="gps">Usar minha localização</button><br><button class="bt txt" data-a="local">Digitar endereço</button></div>`; return; }
    if (!v.length) { el.innerHTML = S.res.length ? '<div class="vazio"><b>Nada com esses filtros</b>Tire um filtro para ver as outras empresas.<br><button class="bt" data-a="limpa">Limpar filtros</button></div>' : `<div class="vazio"><b>Nenhuma empresa em ${L.fmtDist(S.raio)}</b>Aumente o raio ou troque o ponto de partida.</div>`; return; }
    const col = v.filter(x => x.sit.k === 'novo' && x.fone).length;
    el.innerHTML = `<div class="resumo"><span>${plural(v.length, 'empresa', 'empresas')}, ${v.filter(x => x.fone).length} com telefone</span>${col > 1 ? `<button class="bt txt" data-a="lote">Coletar ${col}</button>` : ''}</div>
      <ul class="lista">${v.slice(0, S.limite).map(x => `<li class="${S.sel === x.id ? 'sel' : ''}" data-id="${esc(x.id)}" style="--c:${NIC.get(x.nicho).cor}"><button class="lin" data-a="ficha" data-v="${esc(x.id)}"><span class="av q">${esc(inic(x.nome))}</span><span class="mi"><b>${esc(x.nome)}</b><span>${esc(x.tipo)}, ${L.fmtDist(x.dist)}${x.fone ? '' : ', sem telefone'}</span></span></button>${x.sit.k === 'cliente' ? '<span class="tag" style="--c:var(--verde)">Cliente</span>' : x.sit.k === 'funil' ? '<span class="tag" style="--c:#8fa2ff">No funil</span>' : `<button class="mais" data-a="rapido" data-v="${esc(x.id)}" aria-label="Coletar ${esc(x.nome)}">${ic('mais')}</button>`}</li>`).join('')}</ul>
      ${v.length > S.limite ? '<div style="text-align:center;padding:0 0 24px"><button class="bt" data-a="maisL">Mostrar mais</button></div>' : ''}<p class="nota" style="padding:0 16px 20px">Dados do mapa: © colaboradores do <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></p>`;
  }
  function inic(n) { const p = String(n || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).filter(w => !/^(d[aeo]s?|e|a|o)$/i.test(w)); return ((p[0] || '?')[0] + ((p[1] || '')[0] || '')).toUpperCase(); }
  function partida() { if (S.centro && !S.centro.gps) varre(); else gps(true); }
  function gps(quieto) {
    if (!navigator.geolocation) { if (S.centro) varre(); else if (!quieto) abreLocal('Este aparelho não informa a localização. Digite um endereço.'); return; }
    S.estado = 'buscando'; pintaRadar();
    navigator.geolocation.getCurrentPosition(p => { defCentro({ lat: p.coords.latitude, lon: p.coords.longitude, nome: 'Minha localização', gps: true }); },
      e => { S.estado = 'parado'; if (S.centro) varre(); else pintaRadar(); if (!quieto) abreLocal(e.code === 1 ? 'A localização está bloqueada neste aparelho. Libere nas permissões do navegador ou digite um endereço.' : 'Não consegui a sua localização agora. Digite um endereço.'); },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  }
  function defCentro(c) { S.centro = c; guarda('centro', c); S.res = []; S.nicho = ''; varre(); }
  async function varre(forca) {
    if (!S.centro) return pintaRadar();
    const ped = ++S.ped, raio = S.raio, k = [S.centro.lat.toFixed(3), S.centro.lon.toFixed(3), raio].join('|'), g = S.cache.get(k); S.limite = 40;
    if (g && !forca && Date.now() - g.em < 6e5) { S.res = L.leEmpresas(g.j, S.centro, raio); S.estado = 'pronto'; indexa(); return pintaRadar(); }
    S.estado = 'buscando'; pintaRadar(); let j = null;
    for (const u of C.overpass) {
      const ac = new AbortController(), t = setTimeout(() => ac.abort(), 28000);
      try { const r = await fetch(u, { method: 'POST', body: 'data=' + encodeURIComponent(L.consulta(S.centro, raio)), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ac.signal }); if (r.ok) { const d = await r.json(); if (!(d.remark && /error|timed out/i.test(d.remark) && !(d.elements || []).length)) j = d; } } catch (e) { /* tenta o próximo servidor */ } finally { clearTimeout(t); }
      if (ped !== S.ped) return; if (j) break;
    }
    if (!j) { S.res = []; S.estado = 'erro'; S.erro = navigator.onLine === false ? 'Você está sem internet.' : 'O mapa está ocupado. Espere alguns segundos ou use um raio menor.'; return pintaRadar(); }
    S.cache.set(k, { j, em: Date.now() }); S.res = L.leEmpresas(j, S.centro, raio); S.estado = 'pronto'; indexa(); pintaRadar();
  }
  function abreLocal(msg) {
    abre(`<div class="fl-c"><div class="mi"><h2>Ponto de partida</h2></div><button class="ib pq" data-a="fecha" aria-label="Fechar">${ic('x')}</button></div>
      <div class="fl-m">${msg ? `<p class="nota al">${esc(msg)}</p>` : ''}<form id="fL"><label class="rot" for="lcQ">Rua, bairro ou cidade</label><div class="jt"><input class="cx" id="lcQ" placeholder="Ex.: Av. Brasil, Jundiaí" autocomplete="off" required><button class="bt pri">Buscar</button></div></form><div id="lcR" role="status"></div>
      <button class="op" data-a="centroP" style="margin-top:14px">${ic('pino')}<span class="mi"><b>Centro de ${esc(C.cidade)}</b></span></button><button class="op" data-a="gpsF">${ic('radar')}<span class="mi"><b>Minha localização</b></span></button></div>`, 'Ponto de partida');
    $('#fL').onsubmit = async e => {
      e.preventDefault(); const q = $('#lcQ').value.trim(), r = $('#lcR'); r.innerHTML = '<p class="nota">Procurando…</p>';
      const pede = async t => { const x = await fetch(C.nominatim + '?' + new URLSearchParams({ q: t, format: 'jsonv2', limit: '5', countrycodes: 'br', 'accept-language': 'pt-BR' })); if (!x.ok) throw new Error('http'); return x.json(); };
      try {
        let l = L.norm(q).includes(L.norm(C.cidade.split(',')[0])) ? [] : await pede(q + ', ' + C.cidade); if (!l.length) l = await pede(q);
        S.locais = l.map(x => { const p = x.display_name.split(', '); return { lat: +x.lat, lon: +x.lon, nome: p.slice(0, 2).join(', '), det: p.slice(2, 5).join(', ') }; });
        r.innerHTML = l.length ? S.locais.map((x, i) => `<button class="op" data-a="usaLocal" data-v="${i}">${ic('pino')}<span class="mi"><b>${esc(x.nome)}</b><span>${esc(x.det)}</span></span></button>`).join('') : '<p class="nota al">Não achei esse endereço. Tente só a rua e o bairro.</p>';
      } catch (er) { r.innerHTML = '<p class="nota al">A busca de endereço não respondeu. Tente de novo.</p>'; }
    };
  }

  /* ---------- ficha da empresa ---------- */
  const achar = id => S.res.find(x => x.id === id);
  const fCnpj = c => c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  const urlOk = u => { const s = /^https?:\/\//i.test(u) ? u : 'https://' + u; try { return new URL(s).href; } catch (e) { return ''; } };
  function ficha(id) {
    const x = achar(id); if (!x) return; S.sel = id; radar && radar.marca(id);
    document.querySelectorAll('.lista li').forEach(l => l.classList.toggle('sel', l.dataset.id === id));
    if (!x.modelo) escolhe(x); pintaFicha(x); if (x.site && !x.enr && !x.enrB) completa(x);
  }
  function escolhe(x, m) { x.modelo = m || L.modeloPara(x, hoje()); const a = mods().find(a => a.id === x.modelo) || mods().find(a => a.tipo === 'abordagem') || L.PADROES[0]; x.modelo = a.id; x.txt = L.escreve(a.txt, x, C); x.editado = false; }
  function pintaFicha(x) {
    const n = NIC.get(x.nicho), k = x.sit.k, c = x.cnpj, d = (t, v) => v ? `<div><dt>${t}</dt><dd>${v}</dd></div>` : '', redes = Object.entries(x.redes || {}), rol = $('.fl-m') ? $('.fl-m').scrollTop : 0;
    const url = x.site && urlOk(x.site), lim = enviadasHoje() >= camp().maxDia;
    const corpo = `<div class="fl-c" style="--c:${n.cor}"><span class="av q">${esc(inic(x.nome))}</span><div class="mi"><h2>${esc(x.nome)}</h2><span>${esc(x.tipo)}, a ${L.fmtDist(x.dist)}</span></div><button class="ib pq" data-a="fecha" aria-label="Fechar">${ic('x')}</button></div>
      <div class="fl-m"><dl class="dados">${d('Telefone', x.fone ? `<a href="tel:+55${x.fone}">${L.fmtFone(x.fone)}</a>` : '')}${d('Endereço', `${x.end ? esc(x.end) + '<br>' : ''}<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(x.nome + ' ' + (x.end || '') + ' ' + x.lat + ',' + x.lon)}" target="_blank" rel="noopener">Abrir mapa</a>`)}${d('Site', url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : '')}${d('E-mail', x.email ? `<a href="mailto:${esc(x.email)}">${esc(x.email)}</a>` : '')}
        ${d('Redes', redes.map(([r, u]) => `<a href="${esc(urlOk(u))}" target="_blank" rel="noopener">${esc(r[0].toUpperCase() + r.slice(1))}</a>`).join(', '))}${c ? d('CNPJ', esc(fCnpj(c.cnpj)) + '<br>' + esc([c.situacao, c.porte, c.mei ? 'MEI' : c.simples ? 'Simples Nacional' : '', c.abertura ? 'desde ' + String(c.abertura).slice(0, 4) : ''].filter(Boolean).join(', '))) + d('Sócios', esc((c.socios || []).slice(0, 4).join(', '))) : ''}${d('Horário', esc(x.horario))}</dl>
      ${x.enrB ? '<p class="nota" role="status">Buscando e-mail, WhatsApp e CNPJ no site…</p>' : x.enrE ? `<p class="nota al">${esc(x.enrE)}</p>` : ''}
      ${!x.fone ? `<form id="fF"><label class="rot" for="ffN">Telefone ou WhatsApp</label><div class="jt"><input class="cx" id="ffN" inputmode="tel" placeholder="(62) 9 0000-0000"><button class="bt">Usar</button></div></form><p class="nota">O mapa não tem o número. <a href="https://www.google.com/search?q=${encodeURIComponent(x.nome + ' ' + C.cidade + ' telefone')}" target="_blank" rel="noopener">Procurar no Google</a></p>` : ''}
      ${!c && !x.enrB ? `<form id="fC"><label class="rot" for="fcN">CNPJ, se souber (traz situação, porte e sócios)</label><div class="jt"><input class="cx" id="fcN" inputmode="numeric" placeholder="00.000.000/0000-00"><button class="bt">Consultar</button></div></form>` : ''}
      ${k === 'novo' && S.bot && x.fone ? `<label class="rot" for="fMd">Mensagem do bot</label><select class="cx" id="fMd">${mods().filter(a => a.tipo === 'abordagem').map(a => `<option value="${esc(a.id)}" ${a.id === x.modelo ? 'selected' : ''}>${esc(a.nome)}</option>`).join('')}</select><textarea class="cx" id="fTx" rows="7" style="margin-top:8px" aria-label="Texto da mensagem">${esc(x.txt)}</textarea>${!L.ehCelular(x.fone) ? '<p class="nota al">É um telefone fixo: pode não ter WhatsApp.</p>' : ''}${lim ? `<p class="nota al">Você já enviou ${enviadasHoje()} hoje, o limite das suas regras. Passar disso aumenta o risco de bloqueio do número.</p>` : ''}` : ''}</div>
      <div class="fl-r">${k === 'cliente' ? '<p class="nota" style="margin:8px 0">Já é cliente do escritório.</p>' : k === 'funil' ? `<button class="bt pri" data-a="irConv" data-v="${esc(x.sit.id)}">Abrir conversa</button>` : `<button class="bt so per" data-a="descarta" data-v="${esc(x.id)}">Descartar</button>${S.bot && x.fone ? `<button class="bt pri" data-a="coletaChama" data-v="${esc(x.id)}">${ic('bot')}Coletar e chamar</button>` : `<button class="bt pri" data-a="coleta" data-v="${esc(x.id)}">${ic('mais')}Coletar</button>`}`}</div>`;
    const ant = document.activeElement && folha.contains(document.activeElement) && document.activeElement.id, vals = {}; if (ant) folha.querySelectorAll('input').forEach(i => { vals[i.id] = i.value; });
    abre(corpo, x.nome); $('.fl-m').scrollTop = rol;
    if (ant && $('#' + ant)) { Object.entries(vals).forEach(([i, v]) => { const e = document.getElementById(i); if (e) e.value = v; }); $('#' + ant).focus({ preventScroll: true }); }
    const md = $('#fMd'); if (md) md.onchange = () => { escolhe(x, md.value); $('#fTx').value = x.txt; };
    const tx = $('#fTx'); if (tx) tx.oninput = () => { x.txt = tx.value; x.editado = true; };
    const ff = $('#fF'); if (ff) ff.onsubmit = e => { e.preventDefault(); const f = L.limpaFone($('#ffN').value); if (!f) return aviso('Digite o número com DDD.'); x.fone = f; indexa(); pintaFicha(x); pintaRadar(); };
    const fc = $('#fC'); if (fc) fc.onsubmit = e => { e.preventDefault(); const v = $('#fcN').value; if (!L.cnpjValido(v)) return aviso('Esse CNPJ não confere. Veja os números.'); completa(x, L.num(v)); };
  }
  async function completa(x, cnpj) {
    x.enrB = true; x.enrE = ''; if (S.sel === x.id) pintaFicha(x);
    try {
      const d = await funcao({ acao: 'enriquecer', site: x.site || '', cnpj: cnpj || '' }); x.enr = true; x.redes = d.redes || {}; if (d.cnpj) x.cnpj = d.cnpj; if (!x.email) x.email = (d.emails || [])[0] || '';
      const w = [...(d.was || []), ...((d.cnpj && d.cnpj.telefones) || [])].map(L.limpaFone).filter(Boolean); if (!x.fone || !L.ehCelular(x.fone)) x.fone = w.find(L.ehCelular) || x.fone || w[0] || '';
      if (cnpj && !d.cnpj) x.enrE = 'A Receita não devolveu esse CNPJ agora.'; if (!x.editado) escolhe(x); indexa();
    } catch (e) { x.enrE = e.message; }
    x.enrB = false; if (S.sel === x.id && !folha.hidden) pintaFicha(x); pintaRadar();
  }
  async function coleta(x, idP, lead) {
    if (x.col) return null; x.col = true; const id = idP || uid(), l = lead || L.novoLead(x, nomeEu(), agora());
    try { await grava([[id, l]]); S.leads.set(id, Object.assign({ id }, l)); indexa(); return id; } catch (e) { falha(e); return null; } finally { x.col = false; }
  }

  /* ---------- envio pelo WhatsApp ---------- */
  function abreWhats(fone, txt) { const a = document.createElement('a'); a.href = L.linkWhats(fone, txt); a.target = '_blank'; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove(); }
  // O WhatsApp não avisa o app se a mensagem saiu. Guardamos o pendente e perguntamos na volta.
  function marcaPend(p) { guarda('pend', p); setTimeout(() => { if (!document.hidden) pendente(); }, 1800); }
  let recupera = false;
  async function pendente() {
    const p = ler('pend', null); if (!p || !S.eu || !folha.hidden || recupera) return;
    if (!S.leads.has(p.id)) {
      if (!p.lead) return guarda('pend', null); recupera = true;
      try { if (!await atual(p.id)) await grava([[p.id, p.lead]]); S.leads.set(p.id, Object.assign({ id: p.id }, p.lead)); indexa(); if (S.aba === 'radar') pintaRadar(); selo(); } catch (e) { falha(e); return; } finally { recupera = false; }
      if (!folha.hidden) return;
    }
    const l = S.leads.get(p.id);
    abre(`<div class="fl-c"><div class="mi"><h2>A mensagem para ${esc(l.nome || l.contato)} foi enviada?</h2><span>Assim o app sabe quando lembrar você de chamar de novo.</span></div></div><div class="fl-r"><button class="bt" data-a="pendNao">Não enviei</button><button class="bt pri" data-a="pendSim">${ic('ok')}Enviei</button></div>`, 'Confirmar envio');
  }
  async function confirma(sim) {
    const p = ler('pend', null); await fecha(); if (!p) return; if (!sim) { guarda('pend', null); aviso('Certo. O contato continua na lista para chamar.'); return tudo(); }
    const ok = await muda(p.id, l => { let n = L.registraEnvio(l, p.txt, p.modelo, hoje(), agora(), camp().seq); if (p.etapa && L.ETAPAS.findIndex(e => e[0] === p.etapa) > L.ETAPAS.findIndex(e => e[0] === (n.etapa || 'novo'))) n = L.mudaEtapa(n, p.etapa, agora()); return n; });
    if (!ok) return; guarda('pend', null); const l = S.leads.get(p.id);
    if (/^ab/.test(p.modelo || '')) await mudaEsp('_campanha', c => Object.assign({}, c, { log: (c.log || []).concat([{ em: agora(), lead: p.id }]).slice(-400) }));
    if (p.fim) await descLista([[l.nome, l.telefone, 'Sem interesse']]);
    aviso(l.seqProx ? `Registrado. Lembro você em ${l.seqProx.slice(8)}/${l.seqProx.slice(5, 7)} se não responder.` : 'Registrado na conversa.'); tudo();
  }
  const descLista = it => mudaEsp('_descartados', c => { const l = (c.lista || []).slice(); it.forEach(([nome, tel, mot]) => { const [n, t] = L.chave(nome, tel); if (!l.some(x => (t && x.t === t) || (n && x.n === n))) l.push({ n, t, nome, mot: mot || '', em: hoje() }); }); return { lista: l.slice(-3000) }; });
  function tudo() { if (S.aba === 'radar') { indexa(); pintaRadar(); selo(); } else desenha(); }
  function selo() { const b = $('[data-a=aba][data-v=conversas]'); if (!b) return; const n = pendentes(); let s = $('.n', b); if (!n) { if (s) s.remove(); return; } if (!s) { s = document.createElement('span'); s.className = 'n'; b.append(s); } s.textContent = n; }

  /* ---------- conversas ---------- */
  const FIL = [['todas', 'Todas'], ['responder', 'Responder'], ['retomar', 'Chamar de novo'], ['chamar', 'Para chamar'], ['aguardando', 'Aguardando'], ['fim', 'Encerradas']];
  const ult = l => { const u = (l.conversa || []).slice(-1)[0]; return String((u && u.em) || l.ultimoContato || l.criadoEm || ''); };
  const quando = s => { if (!s) return ''; const d = s.slice(0, 10); return d === hoje() ? s.slice(11, 16) : d === L.addD(hoje(), -1) ? 'Ontem' : d.slice(8) + '/' + d.slice(5, 7); };
  function vConversas() {
    const l = S.conv && S.leads.get(S.conv); if (S.conv && !l) S.conv = null;
    $('#tela').innerHTML = `<section class="${S.conv ? 'so-pc' : ''}"><div class="topo"><h1>Conversas</h1></div><div style="padding:0 16px"><input class="cx" id="cvQ" type="search" placeholder="Buscar contato" aria-label="Buscar contato" value="${esc(S.q)}"></div><div class="chips" id="chC" role="group" aria-label="Situação"></div><div id="lsC"></div></section>
      <section class="col2 conv ${S.conv ? '' : 'so-pc'}" id="cnv"></section>`;
    $('#cvQ').oninput = e => { S.q = e.target.value; pintaLista(); }; pintaLista(); pintaConv();
  }
  function pintaLista() {
    const h = hoje(), t = [...S.leads.values()].map(l => [l, L.estado(l, h)]), ct = {}; t.forEach(([, e]) => { ct[e] = (ct[e] || 0) + 1; });
    const rol = $('#chC').scrollLeft; $('#chC').innerHTML = FIL.filter(([k]) => k === 'todas' || ct[k] || S.filtro === k).map(([k, n]) => `<button class="chip" data-a="filtro" data-v="${k}" aria-pressed="${S.filtro === k}">${n} <small>${k === 'todas' ? t.length : ct[k] || 0}</small></button>`).join(''); $('#chC').scrollLeft = rol;
    const q = L.norm(S.q), peso = { responder: 0, retomar: 1 }, v = t.filter(([l, e]) => (S.filtro === 'todas' || e === S.filtro) && (!q || L.norm([l.nome, l.contato, l.telefone, l.tipo].join(' ')).includes(q))).sort((a, b) => (peso[a[1]] ?? 2) - (peso[b[1]] ?? 2) || ult(b[0]).localeCompare(ult(a[0])));
    $('#lsC').innerHTML = v.length ? `<ul class="lista">${v.slice(0, 200).map(([l, e]) => { const n = NIC.get(l.nicho), u = (l.conversa || []).slice(-1)[0], et = ETP.get(l.etapa || 'novo') || L.ETAPAS[0];
      const pv = u ? (u.de === 'cli' ? '' : 'Você: ') + u.txt.replace(/\s+/g, ' ') : l.tipo || l.servico || l.origem || 'Sem conversa ainda', tg = { responder: ['Responder', 'var(--ac)'], retomar: ['Chamar de novo', '#ffb23e'] }[e] || [et[1], et[2]];
      return `<li class="${S.conv === l.id ? 'sel' : ''}"><button class="lin" data-a="conv" data-v="${esc(l.id)}" style="--c:${n ? n.cor : '#a7a9b4'}"><span class="av">${esc(inic(l.nome || l.contato))}</span><span class="mi"><b>${esc(l.nome || l.contato || 'Sem nome')}</b><span>${esc(pv)}</span></span><span class="dir"><span>${quando(ult(l))}</span><span class="tag" style="--c:${tg[1]}">${tg[0]}</span></span></button></li>`; }).join('')}</ul>`
      : S.leads.size ? '<div class="vazio"><b>Nada por aqui</b>Nenhum contato com esse filtro.</div>' : '<div class="vazio"><b>Sua lista começa no Radar</b>Colete uma empresa e ela aparece aqui.<br><button class="bt pri" data-a="aba" data-v="radar">Abrir o Radar</button></div>';
  }
  function pintaConv() {
    const el = $('#cnv'), l = S.conv && S.leads.get(S.conv); if (!l) { el.innerHTML = '<div class="vazio"><b>Escolha um contato</b>A conversa abre aqui.</div>'; return; }
    const n = NIC.get(l.nicho), ms = l.conversa || [], e = L.estado(l, hoje()), f = L.melhorFone(l.telefone), p = L.proximoToque(l), sg = S.sug;
    el.innerHTML = `<div class="cab"><button class="ib pq so-cel" data-a="sairConv" aria-label="Voltar">${ic('volta')}</button><span class="av" style="--c:${n ? n.cor : '#a7a9b4'};margin:0 8px">${esc(inic(l.nome || l.contato))}</span><div class="mi"><b>${esc(l.nome || l.contato)}</b><span>${f ? L.fmtFone(f) : 'Sem telefone'}</span></div><button class="ib pq" data-a="dados" aria-label="Dados do contato">${ic('info')}</button></div>
      <div class="etp"><label for="cvE">Etapa</label><select id="cvE">${L.ETAPAS.map(x => `<option value="${x[0]}" ${x[0] === (l.etapa || 'novo') ? 'selected' : ''}>${x[1]}</option>`).join('')}</select><span>${l.seqProx ? 'Lembrete ' + quando(l.seqProx) : ''}</span></div>
      <div class="msgs" id="msgs">${ms.length ? ms.map(m => `<div class="b ${m.de === 'cli' ? 'cli' : 'nos'}">${esc(m.txt)}<small>${m.de === 'rb' ? 'Bot, ' : ''}${quando(m.em)}</small></div>`).join('') : '<div class="vazio"><b>Nenhuma mensagem ainda</b>Use a sugestão do bot para fazer o primeiro contato.</div>'}</div>
      ${sg ? `<div class="sug"><header>${ic('bot')}<b>${esc(sg.tit)}</b><span></span><button class="ib pq" data-a="sugX" aria-label="Fechar sugestão">${ic('x')}</button></header><textarea class="cx" id="sgT" aria-label="Resposta do bot">${esc(sg.txt)}</textarea>${sg.humano ? '<p class="nota al" style="margin:0 0 8px">O bot não tem certeza do assunto. Confira antes de enviar.</p>' : ''}<button class="bt pri lg" data-a="sugEnv" ${f ? '' : 'disabled'}>Enviar no WhatsApp</button></div>`
        : e === 'chamar' || (e === 'retomar' && p) ? `<div class="pend"><span>${e === 'chamar' ? 'Ainda não foi chamado.' : 'Sem resposta. Hora de chamar de novo.'}</span><button class="bt pri pq" data-a="toque" data-v="${e === 'chamar' ? '' : p}">Ver mensagem</button></div>` : e === 'responder' ? '<div class="pend"><span>O cliente espera resposta.</span><button class="bt pri pq" data-a="botResp">Bot responder</button></div>' : ''}
      <div class="modo" role="group" aria-label="Quem escreveu"><button data-a="lado" data-v="nos" aria-pressed="${S.lado === 'nos'}">Eu escrevo</button><button data-a="lado" data-v="cli" aria-pressed="${S.lado === 'cli'}">O cliente respondeu</button></div>
      <form class="ent" id="fM">${S.lado === 'cli' ? `<button type="button" class="ib" data-a="cola" aria-label="Colar a mensagem copiada">${ic('cola')}</button>` : ''}<textarea class="cx" id="mTx" rows="1" aria-label="Mensagem" placeholder="${S.lado === 'cli' ? 'Cole aqui o que ele respondeu' : 'Mensagem'}"></textarea><button class="ib on" aria-label="${S.lado === 'cli' ? 'Registrar resposta' : 'Enviar no WhatsApp'}">${ic(S.lado === 'cli' ? 'ok' : 'envia')}</button></form>`;
    const m = $('#msgs'); m.scrollTop = m.scrollHeight;
    $('#cvE').onchange = async ev => { const v = ev.target.value; if (await muda(l.id, x => L.mudaEtapa(x, v, agora()))) aviso('Etapa: ' + ETP.get(v)[1]); desenha(); };
    const t = $('#mTx'); t.oninput = () => { t.style.height = 'auto'; t.style.height = Math.min(130, t.scrollHeight + 2) + 'px'; };
    t.onkeydown = ev => { if (ev.key === 'Enter' && !ev.shiftKey && largo()) { ev.preventDefault(); $('#fM').requestSubmit(); } };
    $('#fM').onsubmit = ev => { ev.preventDefault(); const v = t.value.trim(); if (!v) return; if (S.lado === 'cli') recebe(l.id, v); else envia(l.id, v, ''); };
  }
  function envia(id, txt, modelo, extra) { const l = S.leads.get(id), f = L.melhorFone(l.telefone); if (!f) return aviso('Este contato está sem telefone. Toque em Dados do contato para pôr.'); abreWhats(f, txt); marcaPend(Object.assign({ id, txt, modelo, t: Date.now() }, extra || {})); }
  async function recebe(id, txt) { if (!await muda(id, l => L.registraResposta(l, txt, agora()))) return; S.lado = 'nos'; botResponde(id); desenha(); }
  function botResponde(id) { const l = S.leads.get(id), u = (l.conversa || []).filter(m => m.de === 'cli').slice(-1)[0]; if (!u) return; const r = L.responde(u.txt, l, mods(), C); S.sug = { tit: r.assuntos.length ? 'Assunto: ' + r.assuntos.join(', ') : 'Resposta sugerida', txt: r.txt, humano: r.humano, etapa: r.etapa, fim: r.fim, modelo: 'bot' }; }
  function abreConv(id) { const antes = S.conv; S.conv = id; S.sug = null; S.lado = 'nos'; S.aba = 'conversas'; if (!largo() && !antes) empilha(() => { S.conv = null; S.sug = null; if (S.aba === 'conversas') desenha(); }); desenha(); }
  function dadosContato(l) {
    abre(`<div class="fl-c"><div class="mi"><h2>Dados do contato</h2></div><button class="ib pq" data-a="fecha" aria-label="Fechar">${ic('x')}</button></div><form id="fD" style="display:contents"><div class="fl-m">
      ${[['nome', 'Empresa', 'text'], ['contato', 'Pessoa de contato', 'text'], ['telefone', 'WhatsApp', 'tel'], ['email', 'E-mail', 'email'], ['proximo', 'Próximo retorno', 'date']].map(([k, t, ty]) => `<label class="rot" for="d_${k}">${t}</label><input class="cx" id="d_${k}" type="${ty}" value="${esc(l[k] || '')}" ${k === 'nome' ? 'required' : ''}>`).join('')}<label class="rot" for="d_obs">Anotações</label><textarea class="cx" id="d_obs">${esc(l.obs || '')}</textarea>
      ${(l.hist || []).length ? `<p class="rot">Histórico</p>${l.hist.slice(-12).reverse().map(h => `<p class="nota">${quando(String(h.em))}: ${esc(h.txt)}</p>`).join('')}` : ''}</div><div class="fl-r"><button type="button" class="bt so per" data-a="descLead">Descartar</button><button class="bt pri">Salvar</button></div></form>`, 'Dados do contato');
    $('#fD').onsubmit = async e => { e.preventDefault(); const v = {}; ['nome', 'contato', 'telefone', 'email', 'proximo', 'obs'].forEach(k => { v[k] = $('#d_' + k).value.trim(); }); if (v.telefone && !L.melhorFone(v.telefone)) return aviso('Digite o telefone com DDD.'); if (await muda(l.id, x => Object.assign({}, x, v, { atualizadoEm: agora() }))) { await fecha(); desenha(); aviso('Contato salvo'); } };
  }

  /* ---------- ajustes ---------- */
  function vAjustes() {
    const c = camp(); $('#tela').innerHTML = `<section><div class="topo"><h1>Ajustes</h1></div><p class="gt">Ao coletar</p><div class="grupo"><button class="op" role="switch" aria-checked="${S.bot}" data-a="bot"><span class="mi"><b>Bot escreve e abre o WhatsApp</b><span>Desligado, o botão Coletar só guarda o contato.</span></span><span class="lig"></span></button></div>
      <p class="gt">Envios</p><div class="grupo"><div class="op"><span class="mi"><b>Primeiros contatos hoje</b></span><span class="v">${enviadasHoje()} de ${c.maxDia}</span></div><div class="op"><span class="mi"><b>Lembretes sem resposta</b></span><span class="v">${c.seq.map(s => s.dias + ' dias').join(' e ')}</span></div><a class="op" href="${esc(C.linkGestor)}"><span class="mi"><b>Mudar regras e mensagens</b><span>No Gestor, em WhatsApp: Campanhas e Agentes.</span></span>${ic('seta')}</a></div>
      <p class="gt">Conta</p><div class="grupo"><div class="op"><span class="mi"><b>${esc(nomeEu())}</b><span>${esc(C.empresa)}</span></span></div><button class="op" data-a="sairP" style="color:var(--verm)"><span class="mi"><b>Sair</b></span></button></div></section>`;
  }

  /* ---------- toques ---------- */
  const A = {
    fecha: () => fecha(), aba: async v => { if (pilha.length) { await desce(); } S.conv = null; S.sug = null; S.aba = v; guarda('aba', v); desenha(); if (v === 'radar' && S.estado === 'parado') partida(); },
    recarrega: () => inicia(), gps: () => gps(), gpsF: async () => { await fecha(); gps(); }, local: () => abreLocal(), centroP: async () => { await fecha(); defCentro(Object.assign({ nome: 'Centro de ' + C.cidade }, C.centro)); }, usaLocal: async v => { const x = S.locais[+v]; await fecha(); defCentro({ lat: x.lat, lon: x.lon, nome: x.nome }); },
    raio: v => { S.raio = +v; guarda('raio', S.raio); if (S.centro) varre(); else pintaRadar(); }, repete: () => varre(true), maisL: () => { S.limite += 40; pintaRadar(); },
    nicho: v => { S.nicho = S.nicho === v ? '' : v; S.limite = 40; pintaRadar(); }, soFone: () => { S.soFone = !S.soFone; pintaRadar(); }, novos: () => { S.novos = !S.novos; pintaRadar(); }, limpa: () => { S.nicho = ''; S.soFone = false; S.novos = false; pintaRadar(); },
    ficha: v => ficha(v),
    rapido: async v => { const x = achar(v); if (await coleta(x)) { aviso(x.nome + ' foi para as Conversas'); pintaRadar(); selo(); } },
    coleta: async v => { const x = achar(v); if (await coleta(x)) { await fecha(); aviso('Guardado nas Conversas'); pintaRadar(); selo(); } },
    coletaChama: async v => { // o WhatsApp precisa abrir dentro do toque, antes de gravar
      const x = achar(v); if (x.col) return; const txt = x.txt.trim(); if (!txt) return aviso('Escreva a mensagem.'); abreWhats(x.fone, txt); const id = uid(), lead = L.novoLead(x, nomeEu(), agora());
      // Guardado no aparelho antes de gravar: o celular pode pausar o app quando o WhatsApp abre
      marcaPend({ id, txt, modelo: x.modelo, lead, t: Date.now() }); await coleta(x, id, lead); await fecha(); pintaRadar(); selo();
    },
    descarta: async v => { const x = achar(v); if (await descLista([[x.nome, x.fone, 'Descartado no Radar']])) { indexa(); await fecha(); pintaRadar(); aviso(x.nome + ' não aparece mais'); } },
    lote: () => { const v = visiveis().filter(x => x.sit.k === 'novo' && x.fone); abre(`<div class="fl-c"><div class="mi"><h2>Coletar ${plural(v.length, 'empresa', 'empresas')}?</h2><span>Elas vão para as Conversas, em "Para chamar". Nenhuma mensagem sai agora.</span></div></div><div class="fl-r"><button class="bt" data-a="fecha">Cancelar</button><button class="bt pri" data-a="loteOk">Coletar ${v.length}</button></div>`, 'Coletar várias'); },
    loteOk: async (v, b) => { b.disabled = true; const n = visiveis().filter(x => x.sit.k === 'novo' && x.fone).map(x => [uid(), L.novoLead(x, nomeEu(), agora())]); try { await grava(n); n.forEach(([id, l]) => S.leads.set(id, Object.assign({ id }, l))); indexa(); await fecha(); pintaRadar(); selo(); aviso(plural(n.length, 'contato guardado', 'contatos guardados')); } catch (e) { b.disabled = false; falha(e); } },
    irConv: async v => { await fecha(); abreConv(v); }, pendSim: () => confirma(true), pendNao: () => confirma(false),
    filtro: v => { S.filtro = v; pintaLista(); }, conv: v => abreConv(v), sairConv: () => pilha.length ? desce() : (S.conv = null, desenha()),
    dados: () => dadosContato(S.leads.get(S.conv)), lado: v => { S.lado = v; const t = $('#mTx').value; pintaConv(); $('#mTx').value = t; $('#mTx').focus(); },
    cola: async () => { try { const t = await navigator.clipboard.readText(); if (!t) return aviso('Copie a mensagem no WhatsApp primeiro.'); $('#mTx').value = t; $('#mTx').oninput(); } catch (e) { aviso('Segure o dedo no campo e toque em Colar.'); $('#mTx').focus(); } },
    toque: v => { const l = S.leads.get(S.conv), a = mods().find(m => m.id === (v || L.modeloPara(l, hoje()))) || mods().find(m => m.tipo === 'abordagem'); S.sug = { tit: a.nome, txt: L.escreve(a.txt, l, C), modelo: a.id }; pintaConv(); },
    botResp: () => { botResponde(S.conv); pintaConv(); }, sugX: () => { S.sug = null; pintaConv(); },
    sugEnv: () => { const s = S.sug, t = $('#sgT').value.trim(); if (!t) return; S.sug = null; envia(S.conv, t, s.modelo, { etapa: s.etapa, fim: s.fim }); pintaConv(); },
    descLead: () => { const l = S.leads.get(S.conv); abre(`<div class="fl-c"><div class="mi"><h2>Descartar ${esc(l.nome)}?</h2><span>Vai para Perdido e não aparece mais no Radar.</span></div></div><div class="fl-r"><button class="bt" data-a="fecha">Cancelar</button><button class="bt pri" data-a="descLeadOk">Descartar</button></div>`, 'Descartar contato'); },
    descLeadOk: async () => { const l = S.leads.get(S.conv); if (await muda(l.id, x => L.mudaEtapa(x, 'perdido', agora())) && await descLista([[l.nome, l.telefone, 'Sem interesse']])) { indexa(); await fecha(); desenha(); aviso('Contato descartado'); } },
    bot: () => { S.bot = !S.bot; guarda('bot', S.bot); vAjustes(); },
    sairP: () => abre('<div class="fl-c"><div class="mi"><h2>Sair do sistema?</h2><span>Neste aparelho, o Gestor também vai pedir a senha de novo.</span></div></div><div class="fl-r"><button class="bt" data-a="fecha">Cancelar</button><button class="bt pri" data-a="sair">Sair</button></div>', 'Sair'),
    sair: async () => { await fecha(); await sb.auth.signOut({ scope: 'local' }); guarda('pend', null); S.eu = null; S.leads = new Map(); telaEntrar(); }
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && A[b.dataset.a]) Promise.resolve(A[b.dataset.a](b.dataset.v, b)).catch(falha); });
  let ultima = Date.now();
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden || !S.eu) return; setTimeout(pendente, 350);
    if (Date.now() - ultima > 30000) { ultima = Date.now(); try { await carrega(); const dig = document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName); if (folha.hidden && !dig) tudo(); } catch (e) { /* tenta na próxima volta */ } }
  });

  if (!window.supabase) { app.innerHTML = '<div class="carga"><div class="vazio"><b>Não consegui abrir</b>Recarregue a página.</div></div>'; return; }
  sb = window.supabase.createClient(C.supabaseUrl, C.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: C.sessao } });
  document.title = C.marca; if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  inicia();
})();
