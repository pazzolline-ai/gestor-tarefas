// WhatsApp oficial (Cloud API e coexistência): traduz os avisos da Meta para o formato de muse_ingerir.
// Assinatura e verificação inicial são as mesmas do Instagram: use validarAssinatura e responderVerificacao de instagram.js.
// Formatos: developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages
const MAX_TEXTO = 8000;
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const lista = v => Array.isArray(v) ? v : [];
const txt = v => typeof v === 'string' ? v.trim() : '';
const id = v => typeof v === 'string' ? v.trim() : Number.isSafeInteger(v) ? String(v) : '';
const fone = v => { const d = id(v).replace(/\D/g, ''); return d.length >= 8 && d.length <= 15 ? d : ''; };
const junta = (...p) => p.filter(Boolean).join(' ');

// Horário em segundos (texto) na Meta; aceita milissegundos por garantia.
function quando(v) {
  const n = Number(id(v)), d = new Date(n < 1e11 ? n * 1000 : n);
  return n > 0 && !isNaN(d) ? d.toISOString() : new Date().toISOString();
}

const MIDIA = { image: '[Imagem]', video: '[Vídeo]', sticker: '[Figurinha]' };
// Não são mensagens novas: reação, apagamento e avisos do sistema (troca de número, entrada em grupo).
const SEM_ITEM = new Set(['reaction', 'revoke', 'system']);

function descrever(m, tipo) {
  const c = obj(m[tipo]), legenda = txt(c.caption);
  if (tipo === 'text') return txt(c.body);
  if (Object.hasOwn(MIDIA, tipo)) return junta(MIDIA[tipo], legenda);
  if (tipo === 'audio' || tipo === 'voice') return '[Áudio, sem transcrição]';
  if (tipo === 'document') {
    const nome = txt(c.filename).replace(/[[\]\s]+/g, ' ').trim().slice(0, 200);
    return junta(nome ? `[Documento: ${nome}]` : '[Documento]', legenda);
  }
  if (tipo === 'button') return txt(c.text) || txt(c.payload);
  if (tipo === 'interactive') {
    const r = obj(c.button_reply || c.list_reply);
    return [txt(r.title), txt(r.description)].filter(Boolean).join(': ') || (c.nfm_reply ? '[Formulário respondido]' : '[Resposta de botão]');
  }
  if (tipo === 'location') return junta('[Localização]', txt(c.name), txt(c.address));
  // Nome e telefone de terceiros não são copiados.
  if (tipo === 'contacts') return '[Contato compartilhado]';
  if (tipo === 'order') return junta('[Pedido do catálogo]', txt(c.text));
  if (tipo === 'media_placeholder') return '[Mídia antiga, não disponível]';
  return '[Mensagem que o WhatsApp não permite ler por aqui]';
}

function acharContato(contatos, tel, usuario) {
  const c = contatos.find(x => (usuario && id(x.user_id) === usuario) || (tel && fone(x.wa_id) === tel));
  if (c) return c;
  // O wa_id pode diferir do remetente (nono dígito): com um só contato no aviso, é ele, salvo se for outro usuário.
  const u = contatos.length === 1 ? contatos[0] : null;
  return u && !(usuario && id(u.user_id)) ? u : {};
}

function lerMensagem({ conta, numero, contatos }, bruto, eco, historico) {
  const m = obj(bruto), mid = id(m.id);
  let tipo = txt(m.type).toLowerCase(), corpo = m, extra = {};
  if (!mid || SEM_ITEM.has(tipo)) return null;
  if (tipo === 'unsupported' && SEM_ITEM.has(txt(obj(m.unsupported).type))) return null;
  if (!eco && numero && fone(m.from) === numero) eco = true;
  if (tipo === 'edit') {
    const e = obj(m.edit);
    corpo = obj(e.message);
    tipo = txt(corpo.type).toLowerCase() || (corpo.text ? 'text' : '');
    if (SEM_ITEM.has(tipo)) return null;
    extra.editada = true;
    if (id(e.original_message_id)) extra.original = 'wam:' + id(e.original_message_id);
  }

  const usuario = id(eco ? m.to_user_id : m.from_user_id), telAviso = fone(eco ? m.to : m.from);
  const contato = acharContato(contatos, telAviso, usuario), perfil = obj(contato.profile);
  const tel = fone(contato.wa_id) || telAviso, uid = usuario || id(contato.user_id), grupo = id(m.group_id);
  // Quem adotou nome de usuário pode chegar sem telefone: a conversa passa a ser a do id de usuário da Meta.
  const externo_id = grupo ? 'grupo:' + grupo : tel ? 'tel:' + tel : uid ? 'usr:' + uid : '';
  if (!externo_id) return null;

  const nome = (txt(perfil.name) || (txt(perfil.username) && '@' + txt(perfil.username))).slice(0, 120);
  // No eco sem nome o título vai vazio para não trocar o nome já gravado na conversa.
  const titulo = grupo ? 'WhatsApp: grupo ' + grupo.slice(-6) : nome || (eco ? '' : 'WhatsApp: contato ' + (tel || uid).slice(-4));
  const texto = descrever(corpo, tipo) || '[Mensagem sem texto]';
  extra = { tipo: tipo || 'mensagem', ...extra };
  if (eco) extra.eco = true;
  if (historico) extra.historico = true;
  if (uid && !grupo) extra.usuario_id = uid;
  return { conta_externa: conta, item: {
    plataforma: 'whatsapp', externo_id, titulo, tipo: grupo ? 'grupo' : 'individual', telefone: grupo ? null : tel || null,
    chave: 'wam:' + mid, autor: eco ? 'Escritório' : nome || 'Contato do WhatsApp',
    texto: junta(extra.editada && '[Mensagem editada]', texto).slice(0, MAX_TEXTO), recebido_em: quando(m.timestamp), extra,
  } };
}

// historico: o aviso "history" traz até 180 dias de conversas de uma vez. Fica fora por padrão, para não gerar alerta
// nem gasto com assunto antigo; quem ligar recebe os itens com extra.historico = true.
export function lerWebhookWhatsapp(json, { historico = false } = {}) {
  const saida = [], corpo = obj(json);
  if (corpo.object !== 'whatsapp_business_account') return saida;
  for (const entrada of lista(corpo.entry).map(obj)) for (const { field, value } of lista(entrada.changes).map(obj)) {
    const v = obj(value), meta = obj(v.metadata), conta = id(meta.phone_number_id);
    if (!conta) continue;
    const base = { conta, numero: fone(meta.display_phone_number), contatos: lista(v.contacts).map(obj) };
    if (field === 'messages') for (const m of lista(v.messages)) saida.push(lerMensagem(base, m, false));
    else if (field === 'smb_message_echoes') for (const m of lista(v.message_echoes)) saida.push(lerMensagem(base, m, true));
    else if (field === 'history' && historico) for (const h of lista(v.history).map(obj)) for (const t of lista(h.threads).map(obj)) {
      const c = obj(t.context), dono = { wa_id: id(c.wa_id) || id(t.id), user_id: c.user_id, profile: { username: c.username } };
      for (const m of lista(t.messages).map(obj)) {
        const eco = base.numero ? fone(m.from) === base.numero : !!(m.to || m.to_user_id);
        // A conversa é a da thread, mesmo quando a mensagem do escritório não diz o destinatário.
        saida.push(lerMensagem({ ...base, contatos: [dono] }, eco ? { ...m, to: m.to || dono.wa_id, to_user_id: m.to_user_id || c.user_id } : m, eco, true));
      }
    }
  }
  return saida.filter(Boolean);
}
