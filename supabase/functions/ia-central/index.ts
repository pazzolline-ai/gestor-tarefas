// ============================================================================
// ia-central — camada única de IA do Gestor de Tarefas e do Painel Lucas.
// ----------------------------------------------------------------------------
// O app manda sempre o mesmo pedido (mensagens + anexos). Esta função escolhe
// o provedor ativo, busca a chave no cofre (Supabase Vault) ou nos segredos
// das funções, conversa com o provedor pelo adaptador certo, troca para o
// secundário se o principal falhar (quando ligado), registra consumo e
// histórico e devolve sempre a mesma resposta padronizada:
//   { text, fontes, truncated, provedor, provedor_nome, modelo, substituiu, avisos }
//
// Adaptadores:
//   anthropic  API Messages da Anthropic (Claude)          x-api-key
//   meta       Meta Model API, formato Messages (Muse)     Authorization: Bearer
//   openai     qualquer API compatível com OpenAI          Authorization: Bearer
//              (OpenAI, Gemini, DeepSeek, Groq, OpenRouter, Mistral…)
//
// Ações (campo "acao"): chat (padrão) · status · painel · trocar ·
//   salvar_config · salvar_provedor · remover_provedor · salvar_chave · testar
// Nenhuma ação devolve chave. Chaves só entram (salvar_chave) e nunca saem.
// ============================================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-app',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

type Prov = { id: string; nome: string; adaptador: 'anthropic' | 'meta' | 'openai'; base_url: string; modelo: string; env_chave: string | null; recursos: Record<string, boolean>; limite_dia: number | null; ativo: boolean; ordem: number };
type Anexo = { tipo: string; dados: string };
type Resp = { text: string; fontes: string[]; truncated: boolean; tin: number | null; tout: number | null; avisos: string[] };
class Falha extends Error { constructor(public codigo: string, msg: string, public http = 502) { super(msg); } }

const TIMEOUT_MS = 110_000;
const ADAPTADORES = ['anthropic', 'meta', 'openai'];

// ---------- Adaptadores ----------
function convMsgs(msgs: any[]) {
  const conv = msgs.slice(-40).map((m: any) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', text: String(m.content || '').slice(0, 300000) }));
  while (conv.length && conv[0].role !== 'user') conv.shift();
  // a API exige alternância user/assistant: junta mensagens seguidas do mesmo papel
  const out: { role: string; text: string }[] = [];
  for (const m of conv) { const u = out[out.length - 1]; if (u && u.role === m.role) u.text += '\n\n' + m.text; else out.push({ ...m }); }
  return out;
}

// Separa os anexos que este provedor entende; avisa dos que ficaram de fora.
function filtrarAnexos(p: Prov, anexos: Anexo[], avisos: string[]) {
  const ok: Anexo[] = [];
  for (const a of anexos) {
    const pdf = a.tipo === 'application/pdf';
    if (pdf ? p.recursos.pdf : p.recursos.imagem) ok.push(a);
    else avisos.push(`${p.nome} não lê ${pdf ? 'PDF' : 'imagem'}; o anexo foi ignorado.`);
  }
  return ok;
}

async function http(url: string, init: RequestInit) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try { return await fetch(url, { ...init, signal: ctl.signal }); }
  catch (e) { throw new Falha('indisponivel', (e as Error)?.name === 'AbortError' ? 'demorou demais para responder' : 'não foi possível conectar'); }
  finally { clearTimeout(t); }
}

function classificar(status: number, out: any): Falha {
  const tipo = String(out?.error?.type || out?.error?.code || '');
  const m = String(out?.error?.message || out?.message || '');
  if (status === 401 || status === 403) return new Falha('chave_invalida', 'a chave foi recusada', 503);
  if (/credit|billing|quota|payment|insufficient/i.test(m + tipo)) return new Falha('sem_credito', 'sem créditos na conta do provedor', 503);
  if (status === 429 || /rate|overloaded/i.test(tipo)) return new Falha('ocupado', 'está ocupado agora', 429);
  if (status === 404 && /model/i.test(m)) return new Falha('modelo', 'modelo não encontrado', 502);
  if (status >= 500) return new Falha('indisponivel', 'está fora do ar agora (HTTP ' + status + ')', 502);
  return new Falha('erro', (m || 'respondeu com erro').slice(0, 200) + ' (HTTP ' + status + ')', 502);
}

async function chamarMessages(p: Prov, chave: string, msgs: any[], anexos: Anexo[], web: boolean, avisos: string[]): Promise<Resp> {
  const conv = convMsgs(msgs).map((m) => ({ role: m.role, content: [{ type: 'text', text: m.text }] as any[] }));
  const ax = filtrarAnexos(p, anexos, avisos);
  const comAnexos = JSON.parse(JSON.stringify(conv));
  if (ax.length) {
    const ult = [...comAnexos].reverse().find((m: any) => m.role === 'user');
    if (ult) ult.content = [...ax.map((a) => a.tipo === 'application/pdf'
      ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: a.dados } }
      : { type: 'image', source: { type: 'base64', media_type: a.tipo, data: a.dados } }), ...ult.content];
  }
  const headers: Record<string, string> = { 'content-type': 'application/json', 'anthropic-version': '2023-06-01' };
  if (p.adaptador === 'anthropic') headers['x-api-key'] = chave; else headers['Authorization'] = 'Bearer ' + chave;
  const url = p.base_url.replace(/\/+$/, '').replace(/\/v1$/, '') + '/v1/messages';
  const pesquisa = web && !!p.recursos.web;
  const montar = (messages: any, tools: boolean) => {
    const b: any = { model: p.modelo, max_tokens: 8000, messages };
    if (tools) b.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5, user_location: { type: 'approximate', city: 'Anápolis', region: 'Goiás', country: 'BR', timezone: 'America/Sao_Paulo' } }];
    return JSON.stringify(b);
  };
  let r = await http(url, { method: 'POST', headers, body: montar(comAnexos, pesquisa) });
  let out: any = await r.json().catch(() => ({}));
  // compatibilidade: se o provedor recusar a pesquisa na web ou os anexos, tenta sem eles
  if (!r.ok && r.status === 400 && (pesquisa || ax.length)) {
    r = await http(url, { method: 'POST', headers, body: montar(conv, false) });
    out = await r.json().catch(() => ({}));
    if (r.ok) { if (pesquisa) avisos.push(`${p.nome} respondeu sem pesquisar na web.`); if (ax.length) avisos.push(`${p.nome} não aceitou os anexos; respondeu só pelo texto.`); }
  }
  if (!r.ok) throw classificar(r.status, out);
  const blocks = Array.isArray(out.content) ? out.content : [];
  const text = blocks.filter((c: any) => c.type === 'text').map((c: any) => c.text).join('');
  const fontes: string[] = [];
  for (const b of blocks) for (const c of (b.citations || [])) if (c.url && !fontes.includes(c.url)) fontes.push(c.url);
  return { text, fontes: fontes.slice(0, 6), truncated: out.stop_reason === 'max_tokens', tin: out.usage?.input_tokens ?? null, tout: out.usage?.output_tokens ?? null, avisos };
}

async function chamarOpenAI(p: Prov, chave: string, msgs: any[], anexos: Anexo[], web: boolean, avisos: string[]): Promise<Resp> {
  const conv: any[] = convMsgs(msgs).map((m) => ({ role: m.role, content: m.text }));
  const ax = filtrarAnexos(p, anexos, avisos);
  if (ax.length) {
    const ult = [...conv].reverse().find((m: any) => m.role === 'user');
    if (ult) ult.content = [{ type: 'text', text: ult.content }, ...ax.map((a) => a.tipo === 'application/pdf'
      ? { type: 'file', file: { filename: 'anexo.pdf', file_data: `data:application/pdf;base64,${a.dados}` } }
      : { type: 'image_url', image_url: { url: `data:${a.tipo};base64,${a.dados}` } })];
  }
  if (web && p.recursos.web === false) { /* sem pesquisa na web neste provedor: segue só com o texto */ }
  const url = p.base_url.replace(/\/+$/, '') + '/chat/completions';
  const r = await http(url, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + chave }, body: JSON.stringify({ model: p.modelo, messages: conv }) });
  const out: any = await r.json().catch(() => ({}));
  if (!r.ok) throw classificar(r.status, out);
  const ch = out.choices?.[0];
  let text = ch?.message?.content ?? '';
  if (Array.isArray(text)) text = text.map((c: any) => c.text || '').join('');
  return { text: String(text || ''), fontes: [], truncated: ch?.finish_reason === 'length', tin: out.usage?.prompt_tokens ?? null, tout: out.usage?.completion_tokens ?? null, avisos };
}

function chamar(p: Prov, chave: string, msgs: any[], anexos: Anexo[], web: boolean): Promise<Resp> {
  const avisos: string[] = [];
  return p.adaptador === 'openai' ? chamarOpenAI(p, chave, msgs, anexos, web, avisos) : chamarMessages(p, chave, msgs, anexos, web, avisos);
}

// ---------- Servidor ----------
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ code: 'bad_request', erro: 'Método inválido' }, 405);
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
  if (!token) return json({ code: 'not_granted', erro: 'Sessão expirada. Entre novamente.' }, 401);
  const { data: quem } = await admin.auth.getUser(token);
  if (!quem?.user) return json({ code: 'not_granted', erro: 'Sessão expirada. Entre novamente.' }, 401);
  const uid = quem.user.id;

  let body: any = {};
  try { body = await req.json(); } catch { return json({ code: 'bad_request', erro: 'Dados inválidos' }, 400); }
  const app = body.app === 'controle' || req.headers.get('x-app') === 'controle' ? 'controle' : 'gestor';

  // Permissões: as mesmas da IA de antes (gestor, diretoria ou dono). Configurar chaves e provedores: gestor ou dono.
  const tab = app === 'controle' ? 'membros_ctl' : 'membros';
  let { data: eu } = await admin.from(tab).select('papel,ativo,dono,nome').eq('user_id', uid).maybeSingle();
  if (!eu && app === 'controle') ({ data: eu } = await admin.from('membros').select('papel,ativo,dono,nome').eq('user_id', uid).maybeSingle());
  const usaIA = !!(eu && eu.ativo && (eu.dono || ['gestor', 'diretoria'].includes(eu.papel)));
  const config = !!(eu && eu.ativo && (eu.dono || eu.papel === 'gestor'));
  if (!usaIA) return json({ code: 'not_granted', erro: 'A IA está liberada só para gestor e diretoria.' }, 403);

  const acao = String(body.acao || 'chat');
  const carregar = async () => {
    const [{ data: provs }, { data: cfg }] = await Promise.all([
      admin.from('ia_provedores').select('*').order('ordem').order('nome'),
      admin.from('ia_config').select('*').eq('app', app).maybeSingle(),
    ]);
    return { provs: (provs || []) as Prov[], cfg: cfg || { app, principal: null, secundario: null, fallback: false } };
  };
  const chaveDe = async (p: Prov) => {
    const { data } = await admin.rpc('ia_chave_ler', { p_id: p.id });
    if (data) return { chave: String(data), origem: 'cofre' };
    const env = p.env_chave && !/^SUPABASE/.test(p.env_chave) ? Deno.env.get(p.env_chave) : '';
    return env ? { chave: env, origem: 'segredo' } : { chave: '', origem: '' };
  };
  const comChave = async (provs: Prov[]) => {
    const { data } = await admin.rpc('ia_chave_existe', { p_ids: provs.map((p) => p.id) });
    const cof = new Set<string>(data || []);
    return provs.map((p) => {
      const seg = !!(p.env_chave && !/^SUPABASE/.test(p.env_chave) && Deno.env.get(p.env_chave));
      return { id: p.id, nome: p.nome, adaptador: p.adaptador, base_url: p.base_url, modelo: p.modelo, env_chave: p.env_chave, recursos: p.recursos, limite_dia: p.limite_dia, ativo: p.ativo, ordem: p.ordem, chave: cof.has(p.id) ? 'cofre' : seg ? 'segredo' : '' };
    });
  };
  const usoHoje = async (id: string) => {
    const ini = new Date(); ini.setUTCHours(3, 0, 0, 0); if (ini.getTime() > Date.now()) ini.setUTCDate(ini.getUTCDate() - 1); // meia-noite de Brasília
    const { count } = await admin.from('ia_requisicoes').select('id', { count: 'exact', head: true }).eq('provedor', id).eq('ok', true).gte('em', ini.toISOString());
    return count || 0;
  };
  const registrar = (x: Record<string, unknown>) => admin.from('ia_requisicoes').insert({ user_id: uid, app, ...x }).then(() => {}, () => {});

  // ---------- chat ----------
  if (acao === 'chat' || acao === 'testar') {
    const { provs, cfg } = await carregar();
    const teste = acao === 'testar';
    const msgs = teste ? [{ role: 'user', content: 'Teste de conexão. Responda só com a palavra: ok' }] : (Array.isArray(body.messages) ? body.messages : []);
    if (!msgs.length) return json({ code: 'bad_request', erro: 'Mensagem vazia' }, 400);
    const anexos: Anexo[] = teste ? [] : (Array.isArray(body.anexos) ? body.anexos.slice(0, 10) : []);
    const web = !teste && body.web !== false;

    const porId = new Map(provs.map((p) => [p.id, p]));
    const primeiro = String((teste ? body.id : body.provedor) || cfg.principal || '');
    const fila = [primeiro];
    if (!teste && cfg.fallback && cfg.secundario && cfg.secundario !== primeiro) fila.push(cfg.secundario);

    const falhas: { id: string; nome: string; motivo: string; codigo: string }[] = [];
    for (const id of fila) {
      const p = porId.get(id);
      if (!p) { falhas.push({ id, nome: id || 'Nenhum', motivo: 'não está cadastrado', codigo: 'sem_provedor' }); continue; }
      if (!ADAPTADORES.includes(p.adaptador)) { falhas.push({ id, nome: p.nome, motivo: 'tipo de integração desconhecido', codigo: 'erro' }); continue; }
      if (!p.ativo && !teste) { falhas.push({ id, nome: p.nome, motivo: 'está desligado', codigo: 'desligado' }); continue; }
      const { chave } = await chaveDe(p);
      if (!chave) { falhas.push({ id, nome: p.nome, motivo: 'falta a chave da API', codigo: 'sem_chave' }); continue; }
      if (p.limite_dia && !teste && (await usoHoje(p.id)) >= p.limite_dia) { falhas.push({ id, nome: p.nome, motivo: `chegou ao limite de ${p.limite_dia} pedidos hoje`, codigo: 'limite' }); continue; }
      const t0 = Date.now();
      try {
        const r = await chamar(p, chave, msgs, anexos, web);
        const subst = falhas.length ? falhas[0].id : null;
        await registrar({ tipo: teste ? 'teste' : 'chat', provedor: p.id, modelo: p.modelo, ok: true, ms: Date.now() - t0, tokens_entrada: r.tin, tokens_saida: r.tout, substituiu: subst });
        if (!teste) admin.from('uso_ia').insert({ user_id: uid, tokens_entrada: r.tin, tokens_saida: r.tout }).then(() => {}, () => {});
        const avisos = [...r.avisos];
        if (subst) avisos.unshift(`${falhas[0].nome} ${falhas[0].motivo}. Quem respondeu foi ${p.nome}.`);
        return json({ text: r.text, fontes: r.fontes, truncated: r.truncated, provedor: p.id, provedor_nome: p.nome, modelo: p.modelo, substituiu: subst, substituiu_nome: subst ? falhas[0].nome : null, avisos, ms: Date.now() - t0 });
      } catch (e) {
        const f = e instanceof Falha ? e : new Falha('erro', String((e as Error)?.message || e).slice(0, 200));
        await registrar({ tipo: teste ? 'teste' : 'chat', provedor: p.id, modelo: p.modelo, ok: false, codigo: f.codigo, erro: f.message, ms: Date.now() - t0 });
        falhas.push({ id, nome: p.nome, motivo: f.message, codigo: f.codigo });
      }
    }
    const f = falhas[falhas.length - 1] || { nome: 'A IA', motivo: 'não está configurada', codigo: 'sem_provedor' };
    const lista = falhas.map((x) => `${x.nome} ${x.motivo}`).join('; ');
    const dica = cfg.fallback || teste ? '' : (cfg.secundario ? ' Ligue a troca automática nas configurações da IA para usar o secundário.' : '');
    const code = f.codigo === 'ocupado' ? 'rate_limited' : ['sem_chave', 'chave_invalida', 'sem_credito', 'desligado', 'sem_provedor'].includes(f.codigo) ? 'sampling_disabled' : 'error';
    return json({ code, codigo: f.codigo, erro: `A IA não respondeu: ${lista}.${dica}`, falhas }, f.codigo === 'ocupado' ? 429 : 503);
  }

  // ---------- status (para o seletor do Assistente) ----------
  if (acao === 'status' || acao === 'painel') {
    const { provs, cfg } = await carregar();
    const lista = await comChave(provs);
    const base = { app, principal: cfg.principal, secundario: cfg.secundario, fallback: cfg.fallback, pode_configurar: config, provedores: config ? lista : lista.map(({ base_url: _b, env_chave: _e, ...r }) => r) };
    if (acao === 'status') return json(base);
    if (!config) return json({ code: 'not_granted', erro: 'Só gestor ou dono gerencia a IA.' }, 403);
    const d30 = new Date(Date.now() - 30 * 864e5).toISOString();
    const { data: reqs } = await admin.from('ia_requisicoes').select('em,user_id,app,tipo,provedor,modelo,ok,codigo,erro,ms,tokens_entrada,tokens_saida,substituiu').gte('em', d30).order('em', { ascending: false }).limit(3000);
    const ini = new Date(); ini.setUTCHours(3, 0, 0, 0); if (ini.getTime() > Date.now()) ini.setUTCDate(ini.getUTCDate() - 1);
    const uso: Record<string, any> = {};
    for (const r of reqs || []) {
      const u = (uso[r.provedor || '?'] ||= { hoje: 0, d30: 0, erros30: 0, tin: 0, tout: 0, ms: 0, n_ms: 0, ultimo_ok: null, ultimo_erro: null, trocas: 0 });
      if (r.ok) { u.d30++; if (r.em >= ini.toISOString()) u.hoje++; u.tin += r.tokens_entrada || 0; u.tout += r.tokens_saida || 0; if (r.ms) { u.ms += r.ms; u.n_ms++; } if (!u.ultimo_ok) u.ultimo_ok = r.em; if (r.substituiu) u.trocas++; }
      else { u.erros30++; if (!u.ultimo_erro) u.ultimo_erro = { em: r.em, erro: r.erro, codigo: r.codigo }; }
    }
    const ids = [...new Set((reqs || []).slice(0, 80).map((r) => r.user_id).filter(Boolean))];
    const nomes: Record<string, string> = {};
    if (ids.length) for (const t of ['membros', 'membros_ctl']) { const { data } = await admin.from(t).select('user_id,nome').in('user_id', ids); for (const m of data || []) nomes[m.user_id] ||= m.nome; }
    const historico = (reqs || []).slice(0, 80).map((r) => ({ ...r, pessoa: nomes[r.user_id] || '' }));
    const erros = (reqs || []).filter((r) => !r.ok).slice(0, 30).map((r) => ({ ...r, pessoa: nomes[r.user_id] || '' }));
    return json({ ...base, uso, historico, erros });
  }

  // ---------- trocar a IA ativa (seletor do Assistente) ----------
  if (acao === 'trocar') {
    const { provs } = await carregar();
    const p = provs.find((x) => x.id === body.id);
    if (!p || !p.ativo) return json({ code: 'bad_request', erro: 'Esse provedor não está disponível.' }, 400);
    const [c] = await comChave([p]);
    if (!c.chave) return json({ code: 'sampling_disabled', erro: `${p.nome} ainda não tem chave da API. Cadastre nas configurações da IA.` }, 400);
    const { error } = await admin.from('ia_config').upsert({ app, principal: p.id, atualizado_em: new Date().toISOString(), atualizado_por: uid });
    if (error) return json({ code: 'error', erro: error.message }, 500);
    return json({ ok: true, principal: p.id, nome: p.nome });
  }

  if (!config) return json({ code: 'not_granted', erro: 'Só gestor ou dono gerencia a IA.' }, 403);

  if (acao === 'salvar_config') {
    const { provs } = await carregar();
    const ok = (id: unknown) => id === null || id === '' || provs.some((p) => p.id === id);
    if (!ok(body.principal) || !ok(body.secundario)) return json({ code: 'bad_request', erro: 'Provedor inválido.' }, 400);
    const { error } = await admin.from('ia_config').upsert({ app, principal: body.principal || null, secundario: body.secundario || null, fallback: !!body.fallback, atualizado_em: new Date().toISOString(), atualizado_por: uid });
    if (error) return json({ code: 'error', erro: error.message }, 500);
    return json({ ok: true });
  }

  if (acao === 'salvar_provedor') {
    const p = body.provedor || {};
    const id = String(p.id || '').toLowerCase().trim();
    if (!/^[a-z0-9][a-z0-9_-]{1,29}$/.test(id)) return json({ code: 'bad_request', erro: 'Identificador inválido (use letras minúsculas, números e hífen).' }, 400);
    if (!ADAPTADORES.includes(p.adaptador)) return json({ code: 'bad_request', erro: 'Tipo de integração inválido.' }, 400);
    const base_url = String(p.base_url || '').trim().replace(/\/+$/, '');
    if (!/^https:\/\/[a-z0-9.-]+(:\d+)?(\/[\w./-]*)?$/i.test(base_url)) return json({ code: 'bad_request', erro: 'O endereço da API precisa começar com https://' }, 400);
    const env = p.env_chave ? String(p.env_chave).trim().toUpperCase() : null;
    if (env && (!/^[A-Z][A-Z0-9_]{2,60}$/.test(env) || /^SUPABASE/.test(env))) return json({ code: 'bad_request', erro: 'Nome de segredo inválido.' }, 400);
    const r = p.recursos || {};
    const row = { id, nome: String(p.nome || id).slice(0, 60), adaptador: p.adaptador, base_url, modelo: String(p.modelo || '').trim().slice(0, 100), env_chave: env, recursos: { web: !!r.web, pdf: !!r.pdf, imagem: !!r.imagem }, limite_dia: p.limite_dia ? Math.max(1, parseInt(p.limite_dia)) : null, ativo: p.ativo !== false, ordem: parseInt(p.ordem) || 100, atualizado_em: new Date().toISOString() };
    if (!row.modelo) return json({ code: 'bad_request', erro: 'Informe o modelo.' }, 400);
    const { error } = await admin.from('ia_provedores').upsert(row);
    if (error) return json({ code: 'error', erro: error.message }, 500);
    return json({ ok: true, id });
  }

  if (acao === 'remover_provedor') {
    const id = String(body.id || '');
    if (!/^[a-z0-9][a-z0-9_-]{1,29}$/.test(id)) return json({ code: 'bad_request', erro: 'Provedor inválido.' }, 400);
    const { data: usados } = await admin.from('ia_config').select('app').or(`principal.eq.${id},secundario.eq.${id}`);
    if (usados && usados.length) return json({ code: 'bad_request', erro: 'Esse provedor está em uso como principal ou secundário. Troque antes de remover.' }, 400);
    await admin.rpc('ia_chave_salvar', { p_id: id, p_chave: '' });
    const { error } = await admin.from('ia_provedores').delete().eq('id', id);
    if (error) return json({ code: 'error', erro: error.message }, 500);
    return json({ ok: true });
  }

  if (acao === 'salvar_chave') {
    const id = String(body.id || '');
    const { data: p } = await admin.from('ia_provedores').select('id').eq('id', id).maybeSingle();
    if (!p) return json({ code: 'bad_request', erro: 'Provedor não encontrado.' }, 400);
    const chave = String(body.chave || '').trim();
    if (chave && (chave.length < 8 || chave.length > 500 || /\s/.test(chave))) return json({ code: 'bad_request', erro: 'Essa chave não parece válida.' }, 400);
    const { error } = await admin.rpc('ia_chave_salvar', { p_id: id, p_chave: chave });
    if (error) return json({ code: 'error', erro: error.message }, 500);
    return json({ ok: true, chave: chave ? 'cofre' : '' });
  }

  return json({ code: 'bad_request', erro: 'Ação desconhecida.' }, 400);
});
