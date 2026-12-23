// Instagram oficial (Meta): confere a assinatura do webhook e traduz os avisos para o formato de muse_ingerir.
// Formatos: developers.facebook.com/documentation/instagram-platform/webhooks/examples
const enc = new TextEncoder();
const MAX_TEXTO = 8000;
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const lista = v => Array.isArray(v) ? v : [];
const txt = v => typeof v === 'string' ? v.trim() : '';
// Os ids passam do limite seguro de número do JavaScript: se vierem como número, já perderam precisão.
const id = v => typeof v === 'string' ? v.trim() : Number.isSafeInteger(v) ? String(v) : '';
const fim = v => v.slice(-6);

function iguais(a, b) {
  let dif = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) dif |= (a[i] || 0) ^ b[i];
  return dif === 0;
}

// corpoBruto: os bytes exatamente como chegaram (Uint8Array/ArrayBuffer) ou o texto cru, nunca o JSON remontado.
export async function validarAssinatura(corpoBruto, cabecalho, segredo) {
  const m = /^sha256=([0-9a-f]{64})$/i.exec(txt(cabecalho));
  if (!m || !txt(segredo) || corpoBruto == null) return false;
  try {
    const corpo = typeof corpoBruto === 'string' ? enc.encode(corpoBruto) : corpoBruto;
    const chave = await crypto.subtle.importKey('raw', enc.encode(segredo.trim()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const certo = new Uint8Array(await crypto.subtle.sign('HMAC', chave, corpo));
    return iguais(Uint8Array.from(m[1].match(/../g), h => parseInt(h, 16)), certo);
  } catch { return false; }
}

// Verificação inicial (GET): devolve o hub.challenge a responder em texto puro, ou null (responder 403).
export function responderVerificacao(params, tokenEsperado) {
  const desafio = params.get('hub.challenge'), token = params.get('hub.verify_token');
  if (params.get('hub.mode') !== 'subscribe' || !desafio || !token || !tokenEsperado) return null;
  return iguais(enc.encode(token), enc.encode(tokenEsperado)) ? desafio : null;
}

// Mensagens trazem milissegundos; entry.time dos comentários vem em segundos.
function quando(...valores) {
  for (const v of valores) {
    const n = Number(v);
    if (!(n > 0)) continue;
    const d = new Date(n < 1e11 ? n * 1000 : n);
    if (!isNaN(d)) return d.toISOString();
  }
  return new Date().toISOString();
}

function linkSeguro(u) {
  try { return new URL(u).protocol === 'https:' ? u : ''; } catch { return ''; }
}

const ANEXO = {
  image: '[Enviou uma foto]', video: '[Enviou um vídeo]', audio: '[Enviou um áudio]', file: '[Enviou um arquivo]',
  story_mention: '[Marcou o perfil em um story]', story: '[Compartilhou um story]', ig_story: '[Compartilhou um story]',
  share: '[Compartilhou uma publicação]', ig_post: '[Compartilhou uma publicação]',
  reel: '[Compartilhou um reel]', ig_reel: '[Compartilhou um reel]',
  ephemeral: '[Enviou uma mídia de visualização única]',
};
const anexoTexto = t => Object.hasOwn(ANEXO, t) ? ANEXO[t] : '[Enviou um anexo]';
// Foto, áudio e arquivo de conversa privada ficam sem link: não há por que guardar endereço de mídia pessoal.
const COM_LINK = new Set(['story_mention', 'story', 'ig_story', 'share', 'ig_post', 'reel', 'ig_reel']);

function montar({ externo_id, titulo, tipo, chave, autor, texto, em, extraTipo, link }) {
  const extra = { tipo: extraTipo };
  if (linkSeguro(link)) extra.link = link;
  return {
    plataforma: 'instagram', externo_id, titulo, tipo, telefone: null, chave, autor,
    texto: texto.slice(0, MAX_TEXTO), recebido_em: em, extra,
  };
}

function lerMensagem(conta, ev, horaEntrada) {
  const e = obj(ev), m = obj(e.message), de = id(obj(e.sender).id), mid = id(m.mid);
  if (!de || !mid || de === conta || m.is_echo || m.is_self || m.is_deleted) return null;
  const partes = [], texto = txt(m.text);
  let link = '', extraTipo = 'mensagem';
  const story = m.reply_to && obj(m.reply_to).story;
  if (story) { partes.push('[Respondeu a um story]'); extraTipo = 'resposta_story'; link = txt(obj(story).url); }
  for (const a of lista(m.attachments).map(obj)) {
    const t = txt(a.type).toLowerCase();
    if (!partes.includes(anexoTexto(t))) partes.push(anexoTexto(t));
    if (t === 'story_mention') extraTipo = 'mencao_story';
    if (!link && COM_LINK.has(t)) link = txt(obj(a.payload).url);
  }
  if (texto) partes.push(texto);
  if (!partes.length) partes.push(m.is_unsupported ? '[Mensagem que o Instagram não permite ler por aqui]' : '[Mensagem sem texto]');
  return { conta_externa: conta, item: montar({
    externo_id: 'dm:' + de, titulo: 'Instagram: conversa ' + fim(de), tipo: 'individual', chave: 'ig:mensagem:' + mid,
    autor: 'Contato do Instagram', texto: partes.join(' '), em: quando(e.timestamp, horaEntrada), extraTipo, link,
  }) };
}

function lerComentario(conta, valor, hora, aoVivo) {
  const v = obj(valor), de = obj(v.from), autorId = id(de.id), midia = id(obj(v.media).id);
  const cid = id(v.comment_id) || id(v.id); // o nome do campo muda conforme o tipo de login do app
  const proprio = id(v.self_ig_scoped_id) || id(de.self_ig_scoped_id);
  if (!cid || (autorId && (autorId === conta || autorId === proprio))) return null;
  const usuario = txt(de.username) || txt(v.username), anuncio = txt(obj(v.media).ad_title) || txt(v.ad_title);
  const onde = aoVivo ? 'transmissão ao vivo' : anuncio ? 'anúncio ' + anuncio.slice(0, 80) : 'publicação';
  return { conta_externa: conta, item: montar({
    externo_id: 'pub:' + (midia || 'desconhecida'), titulo: `Instagram: comentários em ${onde}${midia ? ' ' + fim(midia) : ''}`,
    tipo: 'publicacao', chave: (aoVivo ? 'ig:ao_vivo:' : 'ig:comentario:') + cid,
    autor: usuario ? '@' + usuario : 'Alguém no Instagram', texto: txt(v.text) || '[Comentário sem texto]',
    em: quando(hora), extraTipo: aoVivo ? 'comentario_ao_vivo' : 'comentario',
  }) };
}

// O aviso de menção só traz ids; o texto vem depois, por buscarMencao.
function lerMencao(conta, valor, hora) {
  const v = obj(valor), comentario = id(v.comment_id), midia = id(v.media_id);
  if (!comentario && !midia) return null;
  return {
    conta_externa: conta,
    item: montar({
      externo_id: 'mencoes', titulo: 'Instagram: menções ao perfil', tipo: 'publicacao',
      chave: 'ig:mencao:' + (comentario || midia), autor: 'Alguém no Instagram',
      texto: comentario ? '[Marcou o perfil em um comentário]' : '[Marcou o perfil em uma publicação]',
      em: quando(hora), extraTipo: comentario ? 'mencao_comentario' : 'mencao_publicacao',
    }),
    buscar: { tipo: comentario ? 'comentario' : 'midia', ids: { conta, comentario: comentario || null, midia: midia || null } },
  };
}

export function lerWebhook(json) {
  const saida = [], corpo = obj(json);
  if (corpo.object !== 'instagram') return saida;
  for (const entrada of lista(corpo.entry).map(obj)) {
    const conta = id(entrada.id);
    if (!conta) continue;
    for (const ev of lista(entrada.messaging)) saida.push(lerMensagem(conta, ev, entrada.time));
    // No login pelo Instagram, field/value vêm direto na entrada; no login pelo Facebook, dentro de changes.
    const mudancas = lista(entrada.changes).map(obj);
    if (entrada.field) mudancas.push(entrada);
    for (const { field, value } of mudancas) {
      if (field === 'comments' || field === 'live_comments') saida.push(lerComentario(conta, value, entrada.time, field === 'live_comments'));
      else if (field === 'mentions') saida.push(lerMencao(conta, value, entrada.time));
      else if (field === 'messages') saida.push(lerMensagem(conta, value, entrada.time));
    }
  }
  return saida.filter(Boolean);
}

// Busca o texto da menção (exige IG_TOKEN do login pelo Facebook). Nunca lança: sem texto, fica o descritivo do item.
// {ok:true, texto, autor|null} | {ok:false, codigo:'sem_token'|'dados'|'token'|'ocupado'|'sem_texto'|'erro'}
export async function buscarMencao({ fetch, token, tipo, ids, versao = 'v26.0', timeoutMs = 8000 }) {
  if (!txt(token)) return { ok: false, codigo: 'sem_token' };
  const { conta, comentario, midia } = obj(ids), deComentario = tipo === 'comentario', alvo = deComentario ? comentario : midia;
  if (!/^\d+$/.test(conta || '') || !/^\d+$/.test(alvo || '')) return { ok: false, codigo: 'dados' };
  const url = new URL(`https://graph.facebook.com/${versao}/${conta}`);
  url.searchParams.set('fields', deComentario
    ? `mentioned_comment.comment_id(${alvo}){id,text,timestamp}`
    : `mentioned_media.media_id(${alvo}){id,caption,username,timestamp}`);
  url.searchParams.set('access_token', token.trim());
  try {
    const r = await fetch(url.href, { signal: AbortSignal.timeout(timeoutMs), redirect: 'error' });
    const j = obj(await r.json().catch(() => null)), erro = obj(j.error);
    if (!r.ok || j.error) {
      const codigo = erro.code === 190 || r.status === 401 ? 'token' : r.status === 429 || [4, 17, 32, 613].includes(erro.code) ? 'ocupado' : 'erro';
      return { ok: false, codigo };
    }
    const d = obj(deComentario ? j.mentioned_comment : j.mentioned_media), texto = txt(deComentario ? d.text : d.caption);
    if (!texto) return { ok: false, codigo: 'sem_texto' };
    return { ok: true, texto: texto.slice(0, MAX_TEXTO), autor: txt(d.username) ? '@' + txt(d.username) : null };
  } catch { return { ok: false, codigo: 'erro' }; } // a mensagem do erro pode conter o endereço com o token: não repassar
}
