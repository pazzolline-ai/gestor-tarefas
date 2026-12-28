// MUSE CENTRAL: recebe, guarda, manda a fila para a IA escolhida e grava os alertas.
// Tudo que é de fora (banco, rede, relógio, segredos) entra por criarServico(deps), para testar sem o Deno.
import { chamarMuse, classificar, esconderSenhas, pedidoLocal } from './nucleo.js';
import { interpretarLocal, montarPedidoLocal, pedirCorrecaoLocal } from './local.js';
import { identificar } from './identificacao.js';
import { buscarMencao, lerWebhook, responderVerificacao, validarAssinatura } from './instagram.js';
import { lerWebhookWhatsapp } from './whatsapp.js';

export const MAX_CORPO = { app: 2 * 1024 * 1024, webhook: 3 * 1024 * 1024 };
const MAX_ITENS = 50, MAX_LOTES = 3, PARALELO = 2;
const CACHE_CADASTRO = 60e3;
// Plano grátis encerra a função por volta de 150 s. Um lote pode levar 62 s (duas chamadas de 30 s e o banco).
const PRAZO = 145e3, FOLGA_LOTE = 62e3;
// O banco só libera a conversa após 45 s de silêncio; quem chega até 4 s depois aproveita a mesma espera.
const ESPERAS = [50e3, 31e3], JUNTAR = 4e3;
// Motor local: a IA roda no computador do escritório e o que vem de lá é conferido aqui como dado de fora
const MAX_TEXTO_LOCAL = 100e3, MAX_SO_ECOS = 5;
const FALHAS_LOCAIS = ['fora', 'modelo', 'memoria', 'tempo', 'erro'];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const numero = (v, max) => typeof v === 'number' && v > 0 ? Math.min(max, Math.round(v)) : 0;
const dataISO = v => { const d = typeof v === 'string' && v.length <= 40 ? new Date(v) : null; return d && !isNaN(d) ? d.toISOString() : null; };
const CANAIS = {
  instagram: { segredo: 'IG_APP_SECRET', verificacao: 'IG_VERIFY_TOKEN', ler: lerWebhook },
  whatsapp: { segredo: 'WA_APP_SECRET', verificacao: 'WA_VERIFY_TOKEN', ler: lerWebhookWhatsapp },
};

const erro = (status, codigo, texto) => ({ status, corpo: { ok: false, codigo, erro: texto } });
const ok = corpo => ({ status: 200, corpo });
// \u0000 e meio emoji fazem o Postgres recusar o pacote inteiro, e ele voltaria para sempre
const limpo = (v, max) => String(v ?? '').replace(/\u0000/g, '').slice(0, max).toWellFormed();
export const modeloValido = m => typeof m === 'string' && /^muse-[\w.-]{1,80}$/.test(m) && !/contributor/i.test(m);
// Mensagem do escritório que voltou como cópia: serve de contexto, não gera alerta
const doEscritorio = e => e.extra?.eco === true;

function limparItem(i) {
  return {
    plataforma: i.plataforma, externo_id: limpo(i.externo_id, 301), titulo: limpo(i.titulo, 200), tipo: limpo(i.tipo, 20),
    telefone: i.telefone == null ? null : limpo(i.telefone, 30), chave: limpo(i.chave, 201), autor: limpo(i.autor, 200), texto: limpo(esconderSenhas(limpo(i.texto, 8000)), 8000),
    recebido_em: limpo(i.recebido_em, 40), extra: i.extra && typeof i.extra === 'object' ? JSON.parse(JSON.stringify(i.extra, (_, v) => typeof v === 'string' ? limpo(v, 2000) : v)) : {},
  };
}
// Só o que o programa do PC pode mandar: nunca uma mensagem fingindo vir do canal oficial
const doColetor = i => i && typeof i === 'object' && i.plataforma === 'whatsapp' && typeof i.texto === 'string'
  && /^titulo:./.test(i.externo_id) && /^wa:[\w-]{8,}$/.test(i.chave);

export function criarServico({ rpc, lerEmpresas, lerEquipe, fetch, agora = Date.now, obterChave, obterModelo, obterSegredo = _nome => '', log = _dados => {},
  esperar = ms => new Promise(r => setTimeout(r, ms)), segundoPlano = p => { p.catch(() => {}); } }) {
  const cadastro = new Map(), agendados = new Map(), ocupados = new Map();
  // Código e etapa apenas: a mensagem do erro pode trazer texto ou telefone
  const anotar = (etapa, e, org) => log({ etapa, org: org || null, codigo: String(e?.codigo || e?.code || 'erro').replace(/[^\w-]/g, '').slice(0, 40), detalhe: e?.name === 'ErroMuse' ? e.detalhe : null });

  function lerCadastro(org) {
    const c = cadastro.get(org);
    if (c && agora() - c.em < CACHE_CADASTRO) return c.dados;
    const dados = Promise.all([lerEmpresas(org), lerEquipe(org)]).then(([empresas, equipe]) => ({ empresas, equipe }));
    if (cadastro.size >= 20) cadastro.clear();
    cadastro.set(org, { em: agora(), dados });
    dados.catch(() => { if (cadastro.get(org)?.dados === dados) cadastro.delete(org); });
    return dados;
  }

  // O alerta nasce com a empresa da conversa, por isso a identificação vem antes de concluir.
  async function identificarConversa(org, conversa) {
    if (conversa.vinculo === 'manual' || (conversa.tipo_contato && conversa.tipo_contato !== 'cliente')) return conversa;
    const r = identificar({ conversa, ...await lerCadastro(org) });
    const vinculo = r.empresa_id ? r.vinculo : null, confirmada = !!r.empresa_id && r.confirmada === true;
    const mudou = (conversa.empresa_id ?? null) !== r.empresa_id || (conversa.vinculo ?? null) !== vinculo || (conversa.empresa_confirmada ?? false) !== confirmada
      || [...(conversa.candidatas || [])].sort().join('|') !== [...r.candidatas].sort().slice(0, 10).join('|');
    if (mudou) await rpc('muse_conversa_identificar', { p_conversa: conversa.id, p_empresa: r.empresa_id, p_vinculo: vinculo, p_pontos: r.pontos, p_candidatas: r.candidatas.slice(0, 10), p_confirmada: confirmada });
    return r.tipo_contato === 'equipe' ? { ...conversa, tipo_contato: 'equipe' } : conversa;
  }

  async function falhar(org, reserva, e) {
    const doNucleo = e?.name === 'ErroMuse';
    try { await rpc('muse_lote_falhar', { p_reserva: reserva, p_codigo: doNucleo ? e.codigo : 'erro', p_definitivo: doNucleo && !!e.definitivo, p_espera: doNucleo ? Math.ceil(e.espera || 0) : 0 }); }
    catch (x) { anotar('falhar', x, org); } // sem banco agora: a reserva vence e as mensagens voltam para a fila
  }

  const contar = async org => await rpc('muse_uso_contar', { p_org: org }) === true;

  async function lerModelo() {
    const m = await obterModelo();
    return modeloValido(m) ? m : null;
  }

  // O que o próprio escritório escreveu entra só como contexto
  const separar = lote => ({ novos: lote.eventos.filter(e => !doEscritorio(e)), anteriores: [...(lote.anteriores || []), ...lote.eventos.filter(doEscritorio)], abertos: lote.abertos || [] });
  const pedidoDe = (lote, conversa) => { const { novos, anteriores, abertos } = separar(lote); return montarPedidoLocal({ config: lote.config, conversa, eventos: novos, anteriores, abertos, hoje: new Date(agora()) }); };
  // O modelo é o que o banco gravou ao reservar o lote; o que o computador disser não conta
  const pedidoPC = (lote, pedido) => ({ ...pedidoLocal(pedido), modelo: lote.config.modelo_local });
  const identificarSemParar = (org, conversa) => identificarConversa(org, conversa).catch(e => { anotar('identificar', e, org); return conversa; });
  // Repetir é seguro: se a primeira gravou e só a resposta se perdeu, a reserva já não existe e o banco recusa.
  async function concluir(org, reserva, alertas, uso) {
    const fim = { p_reserva: reserva, p_alertas: alertas, p_uso: uso };
    let g; try { g = await rpc('muse_lote_concluir', fim); } catch (e) { anotar('concluir', e, org); await esperar(1000); g = await rpc('muse_lote_concluir', fim); }
    if (!g?.ok) anotar('concluir', { codigo: 'reserva_vencida' }, org);
    return g?.ok ? g : null;
  }

  // Só o serviço da Meta passa por aqui. true = pode seguir para o próximo lote
  async function tratarLote(org, lote, r) {
    const { reserva } = lote;
    try {
      if (lote.config?.motor !== 'api') throw new Error('motor');
      const conversa = await identificarSemParar(org, lote.conversa), { novos, anteriores, abertos } = separar(lote);
      let alertas = [], uso = {};
      if (novos.length) {
        const chave = await obterChave(), modelo = await lerModelo();
        const c = await classificar({ fetch, chave, modelo, config: lote.config, conversa, eventos: novos, anteriores, abertos, hoje: new Date(agora()), podeCorrigir: () => contar(org) });
        alertas = c.alertas; uso = { tokens_entrada: c.uso.tin, tokens_saida: c.uso.tout, ms: c.uso.ms, modelo };
      }
      const g = await concluir(org, reserva, alertas, uso);
      if (!g) { r.vencidos++; return true; }
      r.lotes++; r.alertas += (g.criados || 0) + (g.atualizados || 0);
      return true;
    } catch (e) {
      anotar('lote', e, org); await falhar(org, reserva, e);
      r.falhas++; r.codigo = e?.name === 'ErroMuse' ? e.codigo : 'erro';
      return r.codigo === 'resposta_invalida'; // MUSE fora, sem chave ou banco com problema: não insiste agora
    }
  }

  async function processar(org, inicio = agora()) {
    const r = { lotes: 0, alertas: 0, falhas: 0, vencidos: 0, codigo: null };
    let pegos = 0, parar = false;
    const trabalhar = async () => {
      while (!parar && pegos < MAX_LOTES && agora() - inicio + FOLGA_LOTE <= PRAZO) {
        if ((ocupados.get(org) || 0) >= PARALELO) return;
        ocupados.set(org, (ocupados.get(org) || 0) + 1); pegos++;
        try {
          let lote; try { lote = await rpc('muse_lote_pegar', { p_org: org, p_motor: 'api' }); } catch (e) { anotar('pegar', e, org); r.codigo = 'erro'; r.falhas++; parar = true; return; }
          if (!lote?.reserva) { parar = true; return; }
          if (!await tratarLote(org, lote, r)) parar = true;
        } finally { const n = ocupados.get(org) - 1; n > 0 ? ocupados.set(org, n) : ocupados.delete(org); }
      }
    };
    await Promise.all(Array.from({ length: PARALELO }, trabalhar));
    return r;
  }

  // Chegou mensagem: espera o silêncio da conversa e processa; a segunda vez pega quem ainda estava escrevendo.
  function agendar(org) {
    const inicio = agora(), a = agendados.get(org);
    if (a && inicio - a.inicio <= JUNTAR) return a.promessa;
    const promessa = (async () => { for (const ms of ESPERAS) { await esperar(ms); await processar(org, inicio); } })()
      .catch(e => anotar('agendar', e, org)).finally(() => { if (agendados.get(org)?.promessa === promessa) agendados.delete(org); });
    agendados.set(org, { inicio, promessa });
    segundoPlano(promessa);
    return promessa;
  }

  async function ingerir(org, itens) {
    const t = { aceitas: 0, repetidas: 0, recusadas: 0, excesso: [] };
    for (let i = 0; i < itens.length; i += MAX_ITENS) {
      const r = await rpc('muse_ingerir', { p_org: org, p_itens: itens.slice(i, i + MAX_ITENS).map(limparItem) });
      for (const k of ['aceitas', 'repetidas', 'recusadas']) t[k] += r?.[k] || 0;
      t.excesso.push(...(r?.excesso || []));
    }
    return t;
  }

  // Quem recebe por qual conta é escrito por quem administra o servidor: {"instagram:ID":"org_id"}. Digitar o número na tela não basta
  function donos() {
    try { const o = JSON.parse(obterSegredo('MUSE_CONTAS_OFICIAIS') || '{}'); return new Map(o && typeof o === 'object' ? Object.entries(o) : []); }
    catch { anotar('contas_oficiais', { codigo: 'json' }); return new Map(); }
  }
  const canais = () => Object.fromEntries(Object.entries(CANAIS).map(([k, c]) => [k, !!obterSegredo(c.segredo) && !!obterSegredo(c.verificacao)]));
  const soApi = () => erro(409, 'motor', 'A análise está no modo sem custo, no computador. O teste é feito pelo programa do computador.');
  const soLocal = () => erro(409, 'motor', 'A análise não está no modo que roda no computador.');
  // A organização vem da sessão: reserva de outra organização não é encontrada
  const reler = (org, reserva) => UUID.test(reserva) ? rpc('muse_lote_reler', { p_org: org, p_reserva: reserva }) : null;
  const semReserva = lote => ok({ ok: false, codigo: lote?.motivo === 'desligada' ? 'desligada' : 'reserva' });

  const ACOES = {
    async estado({ org_id, motor, modelo_local }) {
      const contas_oficiais = [...donos()].filter(([, o]) => o === org_id).map(([k]) => k);
      if (motor !== 'api') return ok({ ok: true, motor: 'local', ligada: true, modelo: modelo_local || null, canais: canais(), contas_oficiais });
      const [chave, modelo] = await Promise.all([obterChave(), lerModelo()]);
      return ok({ ok: true, motor: 'api', ligada: !!chave && !!modelo, modelo, canais: canais(), contas_oficiais });
    },
    async receber({ org_id, motor }, { itens }) {
      if (!Array.isArray(itens) || !itens.length || itens.length > MAX_ITENS) return erro(400, 'itens', `Envie de 1 a ${MAX_ITENS} mensagens por vez.`);
      const bons = itens.filter(doColetor);
      const r = await ingerir(org_id, bons.map(i => ({ ...i, extra: {} })));
      r.recusadas += itens.length - bons.length;
      if (motor === 'api' && (r.aceitas || r.repetidas)) agendar(org_id); // repetida também: a primeira entrega pode ter caído antes de processar
      return ok({ ok: true, ...r });
    },
    async processar({ org_id, motor }) {
      if (motor !== 'api') return ok({ ok: true, motor: 'local', lotes: 0, alertas: 0, falhas: 0, vencidos: 0, codigo: null }); // quem processa é o computador
      const p = processar(org_id);
      segundoPlano(p); // continua mesmo se a pessoa fechar a tela
      return ok({ ok: true, ...await p });
    },
    async sinal({ org_id, motor }, { estado, motivo, desde }) {
      if (estado === 'desconectado' && motivo === 'qr') estado = 'qr'; // o WhatsApp pediu o QR Code de novo
      if (!['conectado', 'desconectado', 'qr', 'desligado'].includes(estado)) return erro(400, 'estado', 'Situação inválida.');
      await rpc('muse_coletor_sinal', { p_org: org_id, p_estado: estado, p_desde: dataISO(desde) });
      if (motor === 'api') segundoPlano(processar(org_id));
      return ok({ ok: true });
    },
    // O computador pede trabalho: recebe o texto já mascarado, sem nada do cadastro
    async lote_local({ org_id, motor }) {
      if (motor !== 'local') return soLocal();
      for (let i = 0; i < MAX_SO_ECOS; i++) {
        const lote = await rpc('muse_lote_pegar', { p_org: org_id, p_motor: 'local' });
        if (!lote?.reserva) break;
        try {
          const conversa = await identificarSemParar(org_id, lote.conversa);
          if (separar(lote).novos.length) return ok({ ok: true, lote: { reserva: lote.reserva, pedido: pedidoPC(lote, pedidoDe(lote, conversa)) } });
          await concluir(org_id, lote.reserva, [], {});
        } catch (e) { await falhar(org_id, lote.reserva, e); throw e; }
      }
      return ok({ ok: true, lote: null });
    },
    async resultado_local({ org_id, motor }, { reserva, texto, tin, tout, ms }) {
      if (motor !== 'local') return soLocal();
      const lote = await reler(org_id, reserva);
      if (!lote?.reserva) return semReserva(lote);
      const { novos, abertos } = separar(lote);
      const lido = typeof texto === 'string' && texto.length <= MAX_TEXTO_LOCAL ? interpretarLocal(texto, { config: lote.config, conversa: lote.conversa, eventos: novos, abertos, confiancaMin: lote.config.confianca_min }) : { ok: false, erro: 'tamanho' };
      if (lido.ok) {
        const g = await concluir(org_id, reserva, lido.alertas, { tokens_entrada: numero(tin, 1e7), tokens_saida: numero(tout, 1e7), ms: numero(ms, 36e5), modelo: lote.config.modelo_local });
        return g ? ok({ ok: true, criados: g.criados || 0, atualizados: g.atualizados || 0 }) : semReserva();
      }
      // Quem garante uma correção só é o banco, não o número da tentativa que veio do computador
      if (lido.erro !== 'tamanho' && await rpc('muse_lote_corrigir', { p_org: org_id, p_reserva: reserva }))
        return ok({ ok: true, corrigir: pedidoPC(lote, pedirCorrecaoLocal(pedidoDe(lote, await identificarSemParar(org_id, lote.conversa)), limpo(texto, 20000), lido.erro)) });
      anotar('local', { codigo: 'resposta_invalida' }, org_id);
      await rpc('muse_lote_falhar', { p_reserva: reserva, p_codigo: 'resposta_invalida', p_definitivo: false, p_espera: 0 });
      return ok({ ok: false, codigo: 'resposta_invalida' });
    },
    async falha_local({ org_id, motor }, { reserva, codigo }) {
      if (motor !== 'local') return soLocal();
      if (!FALHAS_LOCAIS.includes(codigo)) return erro(400, 'codigo', 'Pedido inválido.');
      const lote = await reler(org_id, reserva);
      if (!lote?.reserva) return semReserva(lote);
      // Modelo que falta não é culpa da mensagem: não gasta tentativa. As outras gastam, para uma mensagem que derruba o programa não travar a fila.
      await rpc('muse_lote_falhar', { p_reserva: reserva, p_codigo: codigo, p_definitivo: codigo === 'modelo', p_espera: 0 });
      return ok({ ok: true });
    },
    async testar({ org_id, pode_configurar, motor }) {
      if (!pode_configurar) return erro(403, 'acesso', 'Somente a diretoria pode fazer isso.');
      if (motor !== 'api') return soApi();
      try {
        const modelo = await lerModelo(), chave = await obterChave();
        if (chave && modelo && !await contar(org_id)) return ok({ ok: false, codigo: 'limite' });
        const r = await chamarMuse({ fetch, chave, modelo, pedido: { max_tokens: 1024, messages: [{ role: 'user', content: 'Teste de conexão. Responda apenas: ok' }] } });
        return ok({ ok: true, modelo, ms: r.ms });
      } catch (e) {
        anotar('testar', e, org_id);
        return ok({ ok: false, codigo: e?.name === 'ErroMuse' ? e.codigo : 'erro' });
      }
    },
  };

  // uid vem da sessão conferida pelo index.ts; a organização vem sempre do banco, nunca do corpo.
  async function atender(uid, corpo) {
    if (!uid) return erro(401, 'sessao', 'Sua sessão terminou. Entre de novo.');
    if (!corpo || typeof corpo !== 'object' || !Object.hasOwn(ACOES, corpo.acao)) return erro(400, 'acao', 'Pedido inválido.');
    if (corpo.app !== 'gestor' && corpo.app !== 'controle') return erro(400, 'app', 'Pedido inválido.');
    try {
      const acesso = await rpc('muse_acesso', { p_uid: uid, p_app: corpo.app });
      if (!acesso?.org_id || acesso.pode !== true) return erro(403, 'acesso', 'Você não tem acesso à MUSE CENTRAL.');
      return await ACOES[corpo.acao](acesso, corpo);
    } catch (e) {
      anotar(corpo.acao, e);
      return erro(503, 'servidor', 'O servidor não conseguiu concluir. Tente de novo.');
    }
  }

  function verificarWebhook(canal, params) {
    const c = Object.hasOwn(CANAIS, canal) ? CANAIS[canal] : null;
    const desafio = c && responderVerificacao(params, obterSegredo(c.verificacao));
    return desafio ? { status: 200, texto: desafio } : { status: 403, texto: '' };
  }

  // bruto: os bytes como chegaram. Resposta diferente de 200 faz a Meta entregar de novo; repetir não duplica.
  async function receberWebhook(canal, bruto, assinatura) {
    const c = Object.hasOwn(CANAIS, canal) ? CANAIS[canal] : null;
    if (!c) return { status: 404, texto: '' };
    if (!await validarAssinatura(bruto, assinatura, obterSegredo(c.segredo))) return { status: 401, texto: '' };
    let lidos; try { lidos = c.ler(JSON.parse(new TextDecoder().decode(bruto))); } catch { return { status: 400, texto: '' }; }
    try {
      const contas = new Map(), porOrg = new Map(), certos = donos();
      for (const { conta_externa } of lidos) {
        if (contas.has(conta_externa)) continue;
        const dono = certos.get(`${canal}:${conta_externa}`);
        contas.set(conta_externa, dono && await rpc('muse_conta_org', { p_plataforma: canal, p_externo: conta_externa }) === dono ? dono : null);
      }
      const token = canal === 'instagram' ? obterSegredo('IG_TOKEN') : '';
      let buscas = 0;
      await Promise.all(lidos.map(async ({ conta_externa, item, buscar }) => {
        const org = contas.get(conta_externa);
        if (!org) return;
        if (!porOrg.has(org)) porOrg.set(org, []);
        porOrg.get(org).push(item);
        if (!buscar || !token || buscas++ >= 10) return;
        const m = await buscarMencao({ fetch, token, ...buscar, timeoutMs: 3000 }); // a Meta espera pouco pela resposta
        if (m.ok) { item.texto = m.texto; if (m.autor) item.autor = m.autor; } else anotar('mencao', { codigo: m.codigo }, org);
      }));
      let excesso = false;
      for (const [org, itens] of porOrg) {
        const r = await ingerir(org, itens);
        if (r.aceitas || r.repetidas) agendar(org);
        if (r.excesso.length) excesso = true;
      }
      return excesso ? { status: 503, texto: '' } : { status: 200, texto: 'ok' };
    } catch (e) { anotar('webhook', e); return { status: 503, texto: '' }; }
  }

  return { atender, processar, agendar, verificarWebhook, receberWebhook };
}

// Lê o corpo sem confiar no Content-Length. null = passou do limite.
export async function lerCorpo(req, max) {
  if (Number(req.headers.get('content-length')) > max) return null;
  if (!req.body) return new Uint8Array(0);
  const partes = []; let n = 0;
  for (const leitor = req.body.getReader(); ;) {
    const { done, value } = await leitor.read();
    if (done) break;
    n += value.byteLength;
    if (n > max) { leitor.cancel().catch(() => {}); return null; }
    partes.push(value);
  }
  const tudo = new Uint8Array(n); let i = 0;
  for (const p of partes) { tudo.set(p, i); i += p.byteLength; }
  return tudo;
}
