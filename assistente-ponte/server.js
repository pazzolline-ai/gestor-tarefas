/* ============================================================================
 * Ponte local do Assistente — Gestor de Tarefas (Gestão Lucas)
 * ----------------------------------------------------------------------------
 * Servidorzinho opcional, só com recursos nativos do Node (sem instalar nada).
 * Ele recebe o pedido do aplicativo e repassa ao provedor configurado, para
 * a chave da API ficar no servidor em vez de ficar no navegador.
 *
 * COMO RODAR (Windows):
 *   1) Instale o Node.js (https://nodejs.org) — versão 18 ou mais nova.
 *   2) Nesta pasta, rode:  node server.js
 *   3) No Assistente, na engrenagem, escolha "Ponte local" e confirme o
 *      endereço http://localhost:8787
 *
 * CONFIGURAÇÃO (variáveis de ambiente — sem elas, a chave pode ir no pedido,
 * mas prefira o ambiente):
 *   PORT=8787                  porta do servidor (padrão 8787)
 *   ANTHROPIC_API_KEY=...      chave do Claude (se usar provider anthropic)
 *   OPENAI_API_KEY=...         chave OpenAI (se usar provider openai)
 *   OPENAI_BASE_URL=...        URL base OpenAI-compatível (padrão api.openai.com)
 *   OLLAMA_URL=...             endereço do Ollama (padrão http://localhost:11434)
 *
 * ROTAS:
 *   GET  /health  -> {"ok":true}
 *   POST /chat    -> {"provider":"ollama|anthropic|openai","messages":[...]}
 *                    responde {"text":"..."} (texto puro do provedor; o
 *                    aplicativo extrai o JSON {resposta, acoes, drive}).
 *
 * SEGURANÇA: este servidor é para rodar SÓ no seu computador (localhost).
 * Não exponha a porta 8787 na internet: quem tiver acesso a ela pode usar
 * a sua chave. O Muse NÃO roda aqui dentro — as respostas vêm do provedor.
 * ========================================================================== */
'use strict';
const http = require('http');

const PORT = Number(process.env.PORT || 8787);
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || '';
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';
const OPENAI_BASE_URL = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
const OLLAMA_URL = (process.env.OLLAMA_URL || 'http://localhost:11434').replace(/\/+$/, '');

function enviar(res, codigo, obj) {
  const corpo = JSON.stringify(obj);
  res.writeHead(codigo, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  });
  res.end(corpo);
}

// A primeira mensagem é o prompt do sistema disfarçado de usuário.
function paraChat(messages) {
  return (messages || []).map((m, i) => ({
    role: i === 0 ? 'system' : m.role,
    content: String(m.content || ''),
  }));
}

async function chamarOllama(messages, model) {
  const r = await fetch(OLLAMA_URL + '/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: model || 'llama3.1', messages: paraChat(messages), stream: false, options: { temperature: 0.2 } }),
  });
  if (!r.ok) throw new Error('Ollama: HTTP ' + r.status + ' — ' + (await r.text()).slice(0, 300));
  const j = await r.json();
  return String((j.message && j.message.content) || '');
}

async function chamarAnthropic(messages, model, apiKey) {
  if (!apiKey) throw new Error('Falta ANTHROPIC_API_KEY no servidor.');
  const chat = paraChat(messages);
  const system = chat[0] && chat[0].role === 'system' ? chat[0].content : '';
  const resto = chat.slice(system ? 1 : 0).map((m) => ({ role: m.role === 'system' ? 'user' : m.role, content: m.content }));
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: model || 'claude-sonnet-4-5', max_tokens: 2048, temperature: 0.2, system, messages: resto }),
  });
  if (!r.ok) throw new Error('Anthropic: HTTP ' + r.status + ' — ' + (await r.text()).slice(0, 300));
  const j = await r.json();
  return (j.content || []).map((c) => c.text || '').join('');
}

async function chamarOpenAI(messages, model, apiKey) {
  if (!apiKey) throw new Error('Falta OPENAI_API_KEY no servidor.');
  const r = await fetch(OPENAI_BASE_URL + '/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
    body: JSON.stringify({ model: model || 'gpt-4o-mini', messages: paraChat(messages), temperature: 0.2 }),
  });
  if (!r.ok) throw new Error('OpenAI: HTTP ' + r.status + ' — ' + (await r.text()).slice(0, 300));
  const j = await r.json();
  return String((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '');
}

const servidor = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return enviar(res, 204, {});
  if (req.method === 'GET' && req.url === '/health') return enviar(res, 200, { ok: true });
  if (req.method !== 'POST' || req.url !== '/chat') return enviar(res, 404, { erro: 'Use POST /chat' });

  let corpo = '';
  req.on('data', (p) => { corpo += p; if (corpo.length > 500000) req.destroy(); });
  req.on('end', async () => {
    let entrada = {};
    try { entrada = JSON.parse(corpo || '{}'); } catch (e) { return enviar(res, 400, { erro: 'JSON inválido' }); }
    try {
      let texto = '';
      if (entrada.provider === 'anthropic') texto = await chamarAnthropic(entrada.messages, entrada.model, entrada.apiKey || ANTHROPIC_API_KEY);
      else if (entrada.provider === 'openai') texto = await chamarOpenAI(entrada.messages, entrada.model, entrada.apiKey || OPENAI_API_KEY);
      else texto = await chamarOllama(entrada.messages, entrada.model);
      enviar(res, 200, { text: texto });
    } catch (e) {
      enviar(res, 500, { erro: e.message || 'Falha na ponte' });
    }
  });
});

servidor.listen(PORT, '127.0.0.1', () => {
  console.log('Ponte do Assistente rodando em http://localhost:' + PORT + '  (GET /health)');
});
