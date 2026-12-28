// MUSE Central: lógica da coleta do WhatsApp por notificação. Sem Electron aqui, para poder testar com Node.
const { createHash } = require('crypto');
const PREFIXO = '__GTMUSE__', SITE = 'https://web.whatsapp.com';
const MAX_FILA = 1000, MAX_LOTE = 50, MAX_TEXTO = 8000, MAX_TITULO = 200, MAX_CONSOLE = 60000;
const VALIDADE = 7 * 864e5, ESPERA_CONFIG = 10 * 60e3, MAX_AGUARDANDO = 200;
// Um pouco abaixo do limite do servidor (120 por minuto, 30 por conversa): o que passa dele é recusado e se perderia
const POR_MINUTO = 100, POR_CONVERSA = 25;

const chaveNome = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Tira controles e marcas invisíveis de direção; o banco também recusa \u0000 e meio emoji
const limpar = (s, max) => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, max).toWellFormed();
const resumo = (s) => createHash('sha256').update(s).digest('hex');
const siteCerto = (url) => { try { return new URL(url).origin === SITE; } catch (_) { return false; } };

// O segredo muda a cada carregamento e só o quadro principal o recebe: moldura de outro site não consegue imitar
function lerConsole(msg, segredo) {
  if (typeof msg !== 'string' || !segredo || msg.length > MAX_CONSOLE || !msg.startsWith(PREFIXO + segredo)) return null;
  let o; try { o = JSON.parse(msg.slice(PREFIXO.length + segredo.length)); } catch (_) { return null; }
  if (!o || typeof o !== 'object' || typeof o.titulo !== 'string' || typeof o.corpo !== 'string') return null;
  if (o.titulo.length > 1000 || o.corpo.length > MAX_TEXTO) return null;
  return { titulo: o.titulo, corpo: o.corpo, tag: typeof o.tag === 'string' && o.tag.length <= 100 ? o.tag : '' };
}

// O formato da tag não é documentado pelo WhatsApp: só vale como pista quando é exatamente um JID
function lerTag(tag) {
  const m = /^([\d-]{5,40})@(g\.us|c\.us|s\.whatsapp\.net)$/.exec(tag || '');
  if (!m) return { tipo: 'desconhecido', telefone: null };
  if (m[2] === 'g.us') return { tipo: 'grupo', telefone: null };
  return { tipo: 'individual', telefone: /^\d{8,15}$/.test(m[1]) ? m[1] : null };
}

const AVISO_SEM_TEXTO = /^(\d+\s+(novas mensagens|mensagens novas|mensagens n[ãa]o lidas|nova mensagem|new messages?|unread messages)|(verificando|procurando) (se h[áa] )?novas mensagens.*|checking for new messages.*)$/i;
function interpretar({ titulo, corpo, tag }) {
  const t = limpar(titulo, MAX_TITULO), c = limpar(corpo, MAX_TEXTO), chave = chaveNome(t);
  if (!c || !chave || chave === 'whatsapp' || chave === 'whatsapp web' || AVISO_SEM_TEXTO.test(c)) return null;
  let { tipo, telefone } = lerTag(tag), autor = '', texto = c;
  if (tipo === 'desconhecido' && /^\+\d[\d\s().-]{7,20}$/.test(t)) { tipo = 'individual'; telefone = t.replace(/\D/g, ''); }
  // Sem certeza de que é grupo, o texto fica inteiro: "Obs: ..." numa conversa individual não é autor
  if (tipo === 'grupo') { const m = /^~?\s*([^:\n]{1,60}):\s+([\s\S]+)$/.exec(c); if (m) { autor = m[1].trim(); texto = m[2].trim(); } }
  else if (tipo === 'individual') autor = t;
  return { chaveConversa: chave, titulo: t, tipo, telefone, autor, texto };
}

function lerConfig(c) {
  if (!c || typeof c !== 'object') return null;
  const lista = (l) => new Set((Array.isArray(l) ? l : []).map(chaveNome).filter(Boolean));
  return { ativo: c.ativo === true, modo: c.modo === 'todas' ? 'todas' : 'escolhidas', ligadas: lista(c.ligadas), bloqueadas: lista(c.bloqueadas), conta: c.conta == null ? '' : String(c.conta) };
}
const permitido = (cfg, chave) => !!(cfg && cfg.ativo && chave && !cfg.bloqueadas.has(chave) && (cfg.modo === 'todas' || cfg.ligadas.has(chave)));

function criarEspera(base, max) {
  let n = 0;
  return { proxima: () => Math.min(max, base * 2 ** Math.min(n++, 20)), zerar: () => { n = 0; } };
}

// deps: ler() → texto salvo; gravar(texto) ('' apaga); enviar(itens) → {ok, excesso?: [chaves]}; vistas(lista); agora()
function criarColetor({ ler = () => '', gravar = () => {}, enviar, vistas = () => {}, agora = Date.now }) {
  let ligado = false, cfg = null, conta = null, fila = [], aguardando = [], recentes = new Map(), enviados = [], conhecidas = new Map();
  let enviando = false, liberadoEm = 0, geracao = 0;
  const espera = criarEspera(5e3, 10 * 60e3);
  const salvar = () => { try { gravar(fila.length ? JSON.stringify({ v: 1, conta, itens: fila }) : ''); } catch (_) {} };
  const chaveDe = (i) => String(i.externo_id).replace(/^titulo:/, '');
  function carregar() {
    try {
      const o = JSON.parse(ler() || 'null');
      if (o && o.v === 1 && Array.isArray(o.itens)) {
        conta = typeof o.conta === 'string' ? o.conta : null;
        fila = o.itens.filter((i) => i && typeof i.chave === 'string' && typeof i.texto === 'string' && typeof i.externo_id === 'string' && Date.parse(i.recebido_em)).slice(-MAX_FILA);
      }
    } catch (_) { fila = []; }
  }
  function peneirar() {
    const antes = fila.length, limite = agora() - VALIDADE;
    fila = fila.filter((i) => Date.parse(i.recebido_em) >= limite && (!cfg || permitido(cfg, chaveDe(i))));
    if (fila.length !== antes) salvar();
  }
  function esquecer() { fila = []; aguardando = []; recentes.clear(); conhecidas.clear(); geracao++; salvar(); }
  function guardar(m, em) {
    if (!permitido(cfg, m.chaveConversa)) return 'nao_autorizada';
    const base = m.chaveConversa + '|' + m.autor + '|' + m.texto, r = resumo(base);
    for (const [k, t] of recentes) if (em - t >= 60e3) recentes.delete(k);
    // A mesma notificação pode chegar pelos dois ganchos e cair em minutos diferentes
    if (recentes.has(r)) return 'repetida';
    recentes.set(r, em);
    const chave = 'wa:' + resumo(base + '|' + Math.floor(em / 60e3));
    if (fila.some((i) => i.chave === chave)) return 'repetida';
    fila.push({ plataforma: 'whatsapp', externo_id: 'titulo:' + m.chaveConversa, titulo: m.titulo, tipo: m.tipo, telefone: m.telefone, chave, autor: m.autor, texto: m.texto, recebido_em: new Date(em).toISOString(), extra: {} });
    if (fila.length > MAX_FILA) fila = fila.slice(-MAX_FILA);
    salvar(); return 'na_fila';
  }
  const mostrarVistas = () => { if (ligado && cfg && cfg.ativo && conhecidas.size) vistas([...conhecidas.values()]); };
  return {
    ligar(v) { if (v && !ligado) { ligado = true; carregar(); } else if (!v) { ligado = false; cfg = null; esquecer(); } },
    configurar(c) {
      if (!ligado) return;
      cfg = lerConfig(c); if (!cfg) return;
      // Outra conta entrou neste PC: nada do que era da anterior pode ir para ela
      if (conta !== null && conta !== cfg.conta) esquecer();
      conta = cfg.conta;
      if (!cfg.ativo) { esquecer(); return; }
      peneirar();
      const lista = aguardando; aguardando = [];
      for (const { m, em } of lista) if (agora() - em < ESPERA_CONFIG) guardar(m, em);
      mostrarVistas();
    },
    captar(bruto) {
      if (!ligado) return 'desligado';
      if (cfg && !cfg.ativo) return 'nao_autorizada';
      const m = bruto && interpretar(bruto); if (!m) return 'ignorada';
      const em = agora();
      conhecidas.delete(m.chaveConversa); conhecidas.set(m.chaveConversa, { titulo: m.titulo, tipo: m.tipo, em: new Date(em).toISOString() });
      if (conhecidas.size > 200) conhecidas.delete(conhecidas.keys().next().value);
      // Sistema ainda abrindo: espera só na memória, sem disco, até saber o que está autorizado
      if (!cfg) { aguardando.push({ m, em }); if (aguardando.length > MAX_AGUARDANDO) aguardando.shift(); return 'aguardando'; }
      mostrarVistas();
      return guardar(m, em);
    },
    async enviarAgora() {
      if (enviando || !ligado || !cfg || !cfg.ativo || agora() < liberadoEm) return;
      enviando = true;
      try {
        while (ligado && cfg && cfg.ativo) {
          peneirar();
          const ag = agora(), por = new Map(); enviados = enviados.filter((e) => ag - e.em < 60e3);
          for (const e of enviados) por.set(e.c, (por.get(e.c) || 0) + 1);
          const lote = [], vagas = Math.min(MAX_LOTE, POR_MINUTO - enviados.length);
          for (const i of fila) { if (lote.length >= vagas) break; const n = por.get(i.externo_id) || 0; if (n >= POR_CONVERSA) continue; por.set(i.externo_id, n + 1); lote.push(i); }
          if (!lote.length) return;
          for (const i of lote) enviados.push({ c: i.externo_id, em: ag });
          const g = geracao; let r = null; try { r = await enviar(lote); } catch (_) {}
          if (g !== geracao) return;
          if (!r || r.ok !== true) { liberadoEm = agora() + espera.proxima(); return; }
          espera.zerar(); liberadoEm = 0;
          // "excesso": passou do ritmo do servidor. Só essas ficam, para tentar de novo daqui a um minuto
          const sobra = new Set(Array.isArray(r.excesso) ? r.excesso : []), foram = new Set(lote.map((i) => i.chave).filter((k) => !sobra.has(k)));
          fila = fila.filter((i) => !foram.has(i.chave)); salvar();
          if (foram.size < lote.length) { liberadoEm = agora() + 60e3; return; }
        }
      } finally { enviando = false; }
    },
    get tamanho() { return fila.length; }, get aguardando() { return aguardando.length; }, get liberadoEm() { return liberadoEm; }
  };
}

// Só leitura da tela. Na dúvida, "desconectado": melhor avisar à toa do que dizer que está lendo sem estar
const SONDA = `(()=>({online:navigator.onLine!==false,qr:!!document.querySelector('[data-ref] canvas,canvas[aria-label*="QR" i]'),painel:!!document.querySelector('#pane-side')}))()`;
const estadoDe = (s) => (!s ? 'desconectado' : s.online === true && s.painel === true && s.qr === false ? 'conectado' : s.qr === true && s.painel === false ? 'qr' : 'desconectado');

const ESTAVEL = 5 * 60e3, CARREGAR = 2 * 60e3, ABRINDO = 60e3;
// Acompanha a conexão: sabe desde quando caiu, recarrega cada vez mais devagar e para de vez quando o WhatsApp pede o QR Code de novo
function criarConexao({ recarregar, avisar = () => {}, agora = Date.now, agendar = (f, ms) => { const t = setTimeout(f, ms); return () => clearTimeout(t); } }) {
  const espera = criarEspera(10e3, 10 * 60e3);
  let estado = null, desde = null, viuQR = false, cancelar = null, abrindoAte = 0;
  const desmarcar = () => { if (cancelar) cancelar(); cancelar = null; };
  // Deslogado também é fora do ar: a data continua sendo a da queda
  const mudar = (e) => { if (estado === null || (e === 'conectado') !== (estado === 'conectado')) desde = agora(); estado = e; };
  const marcar = (minimo) => {
    if (cancelar || estado === 'qr') return;
    cancelar = agendar(() => { cancelar = null; if (estado === 'desconectado') recarregar(); }, Math.max(minimo, espera.proxima()));
  };
  return {
    ler(sonda) {
      const e = estadoDe(sonda);
      if (e === 'conectado') { viuQR = false; desmarcar(); mudar(e); if (agora() - desde > ESTAVEL) espera.zerar(); }
      // Só ler o QR Code tira daqui: ele some e volta sozinho, e recarregar sem parar chamaria a atenção do WhatsApp
      else if (estado === 'qr') return;
      else if (e === 'qr') {
        // A mesma tela pisca enquanto o WhatsApp abre: só vale na segunda leitura
        desmarcar(); if (viuQR) { mudar(e); avisar(); } else { viuQR = true; mudar('desconectado'); }
      } else {
        viuQR = false; if (estado === 'conectado' && agora() < abrindoAte) return;
        // Sem internet, recarregar não ajuda: o WhatsApp volta sozinho
        mudar(e); if (!sonda || sonda.online !== false) marcar(CARREGAR); else desmarcar();
      }
    },
    // A janela caiu ou não abriu
    queda() { if (estado === 'qr') return; mudar('desconectado'); marcar(0); },
    // O próprio programa recarregou: os segundos de abertura não são uma queda
    abrindo() { abrindoAte = agora() + ABRINDO; },
    reiniciar() { desmarcar(); espera.zerar(); estado = null; desde = null; viuQR = false; abrindoAte = 0; },
    get estado() { return estado; }, get desde() { return desde; }
  };
}

// O sistema considera o PC mudo depois de alguns minutos: repete antes disso, e na hora em que o estado muda
const REPETIR_SINAL = 170e3;
function criarSinal({ enviar, agora = Date.now }) {
  let ultimo = null, em = 0;
  return async (estado, desde = null) => {
    if (estado === ultimo && agora() - em < REPETIR_SINAL) return false;
    // Só conta como dado se a página recebeu
    try { if (await enviar(estado, desde) !== true) return false; } catch (_) { return false; }
    ultimo = estado; em = agora(); return true;
  };
}

// Pedidos que chegam por endereço (muse-coletor.painel): um link qualquer dentro da página poderia usá-los, por isso o programa pergunta antes
const PERGUNTAS = {
  ligar: 'Começar a ler as notificações do WhatsApp neste computador?\n\nO WhatsApp não autoriza programas a ler o WhatsApp Web, e o número pode ser bloqueado. O programa só lê: não envia, não responde e não marca como lida.', desligar: 'Parar de ler as notificações do WhatsApp neste computador?',
  'motor-ligar': 'Ligar a IA neste computador? Ele pode ficar lento enquanto analisa.', 'motor-desligar': 'Desligar a IA neste computador?', 'motor-testar': 'Testar a IA neste computador agora?'
};
// acoes: {nome: função(modelo escrito no endereço, ou null)}; perguntar(texto) → true/false. Quem não está em PERGUNTAS ou não muda nada (abrir) ou já pergunta sozinho (motor-baixar)
function criarPedidos({ acoes, perguntar }) {
  let aberta = false;
  return async (url) => {
    let a = null, modelo = null; try { const q = new URL(url).searchParams; a = q.get('acao'); modelo = q.get('modelo'); } catch (_) {}
    if (aberta || !Object.hasOwn(acoes, a)) return false;
    aberta = true;
    try { if (Object.hasOwn(PERGUNTAS, a) && await perguntar(PERGUNTAS[a]) !== true) return false; await acoes[a](modelo); return true; }
    finally { aberta = false; }
  };
}

module.exports = { criarSinal, criarPedidos, REPETIR_SINAL, PERGUNTAS, PREFIXO, SITE, SONDA, MAX_FILA, MAX_LOTE, chaveNome, siteCerto, lerConsole, lerTag, interpretar, lerConfig, permitido, criarEspera, criarColetor, criarConexao, estadoDe };
