// MUSE CENTRAL: porta de entrada (HTTP, sessão, segredos). A lógica está em servico.js.
// Publicar com verify_jwt=false: o webhook da Meta não tem sessão. A sessão das telas é conferida aqui.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { criarServico, lerCorpo, MAX_CORPO } from './servico.js';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-app',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const env = (n: string) => (Deno.env.get(n) || '').trim();
const json = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const texto = (status: number, corpo: string) => new Response(corpo, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' } });

const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
const prazo = () => AbortSignal.timeout(15000);
const falha = (e: { code?: string }) => Object.assign(new Error('banco'), { code: e.code || 'banco' });

async function rpc(nome: string, args: Record<string, unknown>) {
  const { data, error } = await admin.rpc(nome, args).abortSignal(prazo());
  if (error) throw falha(error);
  return data;
}
async function lerDocs(org: string, col: string, campos: string) {
  const saida: { id: string; data: Record<string, unknown> }[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await admin.from('docs').select('id,' + campos).eq('org_id', org).eq('col', col).order('id').range(de, de + 999).abortSignal(prazo());
    if (error) throw falha(error);
    for (const { id, ...resto } of data as unknown as { id: string }[]) saida.push({ id, data: resto });
    if (data.length < 1000) return saida;
  }
}
const campos = (l: string[]) => l.map(c => `${c}:data->${c}`).join(',');

const servico = criarServico({
  rpc,
  lerEmpresas: (org: string) => lerDocs(org, 'empresas', campos(['razao', 'fantasia', 'telefone', 'whatsapp', 'responsavel', 'grupoWa', 'inativa', 'exemplo'])),
  lerEquipe: (org: string) => lerDocs(org, 'equipe', campos(['nome', 'nomeCompleto', 'telefone', 'whatsapp'])),
  fetch: (...a: Parameters<typeof fetch>) => fetch(...a),
  async obterChave() {
    // O cofre é da IA Central; onde ela não foi instalada, a chave vem só dos segredos da função.
    const { data, error } = await admin.rpc('ia_chave_ler', { p_id: 'muse' }).abortSignal(prazo());
    if (error && error.code !== 'PGRST202') throw falha(error);
    return (typeof data === 'string' && data.trim()) || env('META_API_KEY') || env('MODEL_API_KEY');
  },
  async obterModelo() {
    if (env('MUSE_CENTRAL_MODELO')) return env('MUSE_CENTRAL_MODELO');
    const { data, error } = await admin.from('ia_provedores').select('modelo').eq('id', 'muse').abortSignal(prazo()).maybeSingle();
    if (error && error.code !== 'PGRST205') throw falha(error);
    return data?.modelo || '';
  },
  obterSegredo: env,
  log: (x: unknown) => console.warn('muse-central', JSON.stringify(x)),
  segundoPlano(p: Promise<unknown>) {
    const s = p.catch(() => {});
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(s);
  },
});

Deno.serve(async (req: Request) => {
  try {
    const url = new URL(req.url), canal = url.searchParams.get('canal');
    if (canal !== null) {
      if (req.method === 'GET') { const r = servico.verificarWebhook(canal, url.searchParams); return texto(r.status, r.texto); }
      if (req.method !== 'POST') return texto(405, '');
      const bruto = await lerCorpo(req, MAX_CORPO.webhook);
      if (!bruto) return texto(413, '');
      const r = await servico.receberWebhook(canal, bruto, req.headers.get('x-hub-signature-256'));
      return texto(r.status, r.texto);
    }
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    if (req.method !== 'POST') return json(405, { ok: false, codigo: 'metodo', erro: 'Pedido inválido.' });
    const semSessao = () => json(401, { ok: false, codigo: 'sessao', erro: 'Sua sessão terminou. Entre de novo.' });
    const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') || '')?.[1];
    if (!token) return semSessao();
    const { data, error } = await admin.auth.getUser(token);
    if (error && (!error.status || error.status >= 500)) return json(503, { ok: false, codigo: 'servidor', erro: 'Não deu para conferir seu acesso agora. Tente de novo.' });
    if (error || !data?.user) return semSessao();
    const bruto = await lerCorpo(req, MAX_CORPO.app);
    if (!bruto) return json(413, { ok: false, codigo: 'tamanho', erro: 'O envio passou do tamanho permitido.' });
    let corpo; try { corpo = JSON.parse(new TextDecoder().decode(bruto)); } catch { return json(400, { ok: false, codigo: 'json', erro: 'Pedido inválido.' }); }
    const r = await servico.atender(data.user.id, corpo);
    return json(r.status, r.corpo);
  } catch {
    console.warn('muse-central', JSON.stringify({ etapa: 'http', codigo: 'erro' }));
    return json(500, { ok: false, codigo: 'servidor', erro: 'O servidor não conseguiu concluir. Tente de novo.' });
  }
});
