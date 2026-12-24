// IA no computador, sem custo: conversa com o Ollama instalado neste PC. Sem Electron aqui, para poder testar com Node.
// Campos conferidos na documentação oficial (github.com/ollama/ollama: docs/api.md, docs/capabilities/thinking.mdx, api/types.go).
const http = require('http');
// Endereço fixo: a mensagem do cliente não sai desta máquina
const HOST = '127.0.0.1', PORTA = 11434;
// Só estes podem ser baixados pela tela; os outros precisam já estar instalados. Tamanho do download na biblioteca do Ollama
const RECOMENDADOS = [{ nome: 'qwen3.5:4b', gb: 3.3 }], FOLGA_GB = 3;
const MIN = 60e3;
// O servidor reserva o lote por 20 minutos; aqui a carga do modelo e a resposta juntas têm de caber em 17
const PRAZO_LOTE = 17 * MIN, PRAZO_CARGA = 10 * MIN, PRAZO_PARADO = 15 * MIN; // conferir o arquivo em disco lento também passa minutos sem dar notícia
const MAX_RESPOSTA = 4e6, MAX_TEXTO = 100e3, MAX_PEDIDO = 400e3;
// Contexto grande não cabe em placa de 4 GB e joga o trabalho para o processador; mudar de tamanho recarrega o modelo, por isso só três
const CONTEXTOS = [8192, 16384, 32768];
// Sem raciocínio, um alerta ocupa uns 140 tokens: teto menor deixa o caso comum caber no contexto pequeno. Na correção, mais folga
const PREVISAO_DIRETA = [1500, 3000];
// Sem trabalho, uma consulta por minuto basta; com mensagem recém-chegada ou fila andando, mais perto (o banco espera 45 s de silêncio)
const RITMO = { parado: MIN, movimento: 20e3, janela: 2 * MIN };
const INSISTIR = [5e3, 15e3, MIN];
const SEM_MODELO = 30 * MIN, DESCANSO = { memoria: 30 * MIN, tempo: 5 * MIN, erro: MIN, fora: 30e3, sistema: MIN };
const FALHAS = ['fora', 'modelo', 'memoria', 'tempo', 'erro'];
// Respostas do servidor que não mudam se o mesmo resultado for mandado de novo
const FINAIS = ['reserva', 'resposta_invalida', 'motor', 'acesso', 'desligada'];
const MENSAGENS = {
  fora: 'O Ollama não está aberto neste computador. Instale ou abra o Ollama e tente de novo.',
  memoria: 'Faltou memória para rodar a IA. Feche outros programas; se continuar, este computador não aguenta o modelo escolhido.',
  tempo: 'A IA demorou demais para responder neste computador.',
  baixa: 'O download parou. Clique em Baixar para continuar de onde estava.',
  versao: 'Atualize o Ollama: a versão instalada não roda este modelo.',
  sistema: 'A resposta ficou pronta, mas o sistema não confirmou o recebimento. A mensagem volta para a fila sozinha.',
  erro: 'O Ollama não conseguiu responder.'
};

class ErroMotor extends Error { constructor(codigo) { super('motor:' + codigo); this.codigo = codigo; } }
function codigoDe(status, texto) {
  const t = String(texto || '');
  if (/newer version|requires ollama version/i.test(t)) return 'versao';
  if (/memory|\boom\b|insufficient|unable to allocate|signal: killed/i.test(t)) return 'memoria';
  if (status === 404) return 'modelo';
  return 'erro';
}
// Mesma regra do banco. Sem "/": só a biblioteca oficial; sem "cloud": esses rodam fora do computador
const nomeValido = (n) => typeof n === 'string' && /^[a-z0-9][a-z0-9._-]{0,60}(:[A-Za-z0-9._-]{1,60})?$/.test(n) && !/cloud/i.test(n);
const completo = (n) => n.includes(':') ? n : n + ':latest';
const emGB = (n) => String(n).replace('.', ',') + ' GB';
// O Ollama também lista modelos que rodam na nuvem dele e modelos que não conversam: esses ficam de fora
function listarModelos(tags) {
  return (Array.isArray(tags && tags.models) ? tags.models : []).filter((m) => m && !m.remote_host && !m.remote_model && nomeValido(m.name || m.model) && (!Array.isArray(m.capabilities) || m.capabilities.includes('completion')))
    .map((m) => ({ nome: m.name || m.model, gb: m.size > 0 ? Math.round(m.size / 1e8) / 10 : null })).slice(0, 50);
}
function explicar(erro, nome) {
  if (!erro) return null;
  const r = RECOMENDADOS.find((x) => x.nome === nome);
  if (erro === 'modelo') return 'O modelo ' + nome + ' não está instalado neste computador. ' + (r ? 'Clique em Baixar (' + emGB(r.gb) + ').' : 'Escolha outro da lista.');
  if (erro === 'disco') return 'Não há espaço livre suficiente no disco para baixar o modelo: são precisos ' + emGB(Math.round((RECOMENDADOS[0].gb + FOLGA_GB) * 10) / 10) + ' livres.';
  return MENSAGENS[erro] || MENSAGENS.erro;
}
function calcularContexto(mensagens, previsao) {
  const letras = mensagens.reduce((n, m) => n + m.content.length, 0), precisa = Math.ceil(letras / 3) + previsao + 512;
  return CONTEXTOS.find((c) => c >= precisa) || CONTEXTOS[CONTEXTOS.length - 1];
}
function lerPedido(p) {
  if (!p || typeof p !== 'object' || !Array.isArray(p.messages) || !p.messages.length || p.messages.length > 6) return null;
  const messages = p.messages.map((m) => ({ role: m && m.role, content: m && m.content }));
  if (messages.some((m) => !['system', 'user', 'assistant'].includes(m.role) || typeof m.content !== 'string')) return null;
  if (messages.reduce((n, m) => n + m.content.length, 0) > MAX_PEDIDO || !p.esquema || typeof p.esquema !== 'object') return null;
  const previsao = Number.isInteger(p.max_tokens) && p.max_tokens > 0 ? Math.min(p.max_tokens, 12000) : 6000;
  return { messages, esquema: p.esquema, previsao, modelo: nomeValido(p.modelo) ? completo(p.modelo) : null };
}

// deps: buscarLote() → {reserva,pedido}|null; entregar({reserva,texto,tin,tout,ms,tentativa}); falhar({reserva,codigo});
//       escolha() → nome do modelo escolhido na tela, ou null se a tela não souber dizer;
//       avisar(situacao); espacoLivre() → bytes|null; memoria_gb; placa. requisitar só é trocado nos testes.
function criarMotor({ buscarLote, entregar, falhar, escolha = async () => null, avisar = () => {}, espacoLivre = async () => null, memoria_gb = null, placa = null,
  requisitar = http.request, agora = Date.now, esperar = (ms) => new Promise((ok) => setTimeout(ok, ms)), prazos = {} }) {
  const P = { lote: PRAZO_LOTE, carga: PRAZO_CARGA, parado: PRAZO_PARADO, versao: 5e3, ...prazos };
  const s = { ligado: false, ollama: false, versao: null, modelo: false, modelo_nome: RECOMENDADOS[0].nome, modelos: [], recomendado: { ...RECOMENDADOS[0] }, baixando: null, ocupado: false, memoria_gb, placa, ultimo_ms: null, erro: null };
  const abertas = new Set();
  let trava = false, liberadoEm = 0, vez = 0, movimentoAte = 0, certeza = false;
  const situacao = () => ({ ...s, mensagem: explicar(s.erro, s.modelo_nome) });
  const mudar = (x) => { Object.assign(s, x); try { avisar(situacao()); } catch (_) {} };

  // http puro, e não fetch: o fetch desiste sozinho em 5 minutos sem cabeçalho, e o computador lento passa disso
  function chamar(method, path, corpo, { prazo, parado, linha } = {}) {
    return new Promise((ok, nao) => {
      const dados = corpo ? Buffer.from(JSON.stringify(corpo)) : null;
      let relogio, motivo = 'fora', texto = '', tamanho = 0, status = 0, r;
      const fim = (f, v) => { clearTimeout(relogio); abertas.delete(r); f(v); };
      // O fim da resposta pode já estar na fila do Node: recusa aqui, sem depender da ordem dos eventos
      const parar = (c) => { motivo = c; fim(nao, new ErroMotor(c)); r.destroy(); };
      const armar = (ms) => { clearTimeout(relogio); relogio = setTimeout(() => { motivo = parado ? 'baixa' : 'tempo'; r.destroy(); }, ms); };
      r = requisitar({ host: HOST, port: PORTA, method, path, agent: false, headers: dados ? { 'Content-Type': 'application/json', 'Content-Length': dados.length } : {} }, (res) => {
        status = res.statusCode; res.setEncoding('utf8');
        res.on('data', (d) => {
          if (parado) armar(parado);
          if (!linha || status !== 200) { tamanho += d.length; if (tamanho > MAX_RESPOSTA) { parar('erro'); return; } texto += d; return; }
          texto += d; const l = texto.split('\n'); texto = l.pop();
          if (texto.length > 1e5) { parar('erro'); return; }
          for (const x of l) { if (!x.trim()) continue; let o = null; try { o = JSON.parse(x); } catch (_) { continue; } const e = linha(o); if (e) { parar(e); return; } }
        });
        res.on('error', () => fim(nao, new ErroMotor(motivo))); res.on('close', () => fim(nao, new ErroMotor(motivo)));
        res.on('end', () => {
          let j = null; try { j = JSON.parse(texto || 'null'); } catch (_) {}
          if (linha && status === 200) { if (j) { const e = linha(j); if (e) return fim(nao, new ErroMotor(e)); } return fim(ok, null); }
          if (status !== 200) return fim(nao, new ErroMotor(codigoDe(status, j && j.error)));
          if (!j) return fim(nao, new ErroMotor('erro'));
          fim(ok, j);
        });
      });
      abertas.add(r); r.on('error', () => fim(nao, new ErroMotor(motivo)));
      armar(parado || prazo); r.end(dados || undefined);
    });
  }

  const tem = (n) => s.modelos.some((m) => m.nome === n);
  // O tempo do último teste é de um modelo só: trocou, precisa testar de novo
  const usar = (n) => ({ modelo_nome: n, modelo: tem(n), ...(n !== s.modelo_nome ? { ultimo_ms: null } : {}) });
  // true = o Ollama respondeu. Se o modelo escolhido está instalado fica em s.modelo
  async function conferir() {
    let v, t, n = null; const limpar = { fora: 1, modelo: 1 }, minha = vez;
    try { v = await chamar('GET', '/api/version', null, { prazo: P.versao }); t = await chamar('GET', '/api/tags', null, { prazo: P.versao * 2 }); }
    catch (_) { if (minha === vez) mudar({ ollama: false, versao: null, modelo: false, modelos: [], erro: s.ligado || limpar[s.erro] ? 'fora' : s.erro }); return false; }
    try { n = await escolha(); } catch (_) {}
    s.modelos = listarModelos(t); const u = usar(nomeValido(n) ? completo(n) : s.modelo_nome);
    mudar({ ollama: true, versao: /^[\w.+-]{1,40}$/.test(v.version || '') ? v.version : null, ...u, erro: u.modelo ? (limpar[s.erro] ? null : s.erro) : s.ligado || limpar[s.erro] ? 'modelo' : s.erro });
    // Só a tela sabe com certeza o que foi escolhido; o último lote é um palpite
    certeza = nomeValido(n);
    return true;
  }

  async function conversar({ messages, esquema, previsao }, fim, tentativa = 1) {
    const model = s.modelo_nome, base = { model, stream: false, keep_alive: '30m' };
    const resta = () => { const ms = fim - agora(); if (ms <= 0) throw new ErroMotor('tempo'); return ms; };
    // Última conferência antes de entregar a mensagem: o modelo é mesmo deste computador?
    const f = await chamar('POST', '/api/show', { model }, { prazo: Math.min(P.versao * 2, resta()) });
    if (!tem(model) || f.remote_host || f.remote_model) throw new ErroMotor('modelo');
    // Raciocinar no processador leva minutos por mensagem: só a família MUSE, em que ele não desliga, raciocina
    const pensa = Array.isArray(f.capabilities) && f.capabilities.includes('thinking') ? (/^muse-/.test(model) ? 'low' : false) : undefined;
    const num_predict = pensa === 'low' ? previsao : Math.min(previsao, PREVISAO_DIRETA[tentativa - 1]), num_ctx = calcularContexto(messages, num_predict);
    // Sem mensagens, o Ollama só carrega o modelo: a primeira vez é lenta, e falta de memória aparece aqui
    await chamar('POST', '/api/chat', { ...base, messages: [], options: { num_ctx } }, { prazo: Math.min(P.carga, resta()) });
    // Sem sorteio: a mesma mensagem dá sempre a mesma leitura; só a 2ª tentativa pode variar
    // truncate/shift falsos: melhor falhar do que o Ollama cortar as regras em silêncio
    const j = await chamar('POST', '/api/chat', { ...base, messages, format: esquema, think: pensa, truncate: false, shift: false, options: { num_ctx, num_predict, ...(tentativa === 1 ? { temperature: 0 } : {}) } }, { prazo: resta() });
    if (j.error) throw new ErroMotor(codigoDe(200, j.error));
    if (j.remote_host || j.done !== true || !j.message || typeof j.message.content !== 'string') throw new ErroMotor('erro');
    return { texto: j.message.content.slice(0, MAX_TEXTO), tin: Number(j.prompt_eval_count) || 0, tout: Number(j.eval_count) || 0 };
  }

  // A resposta custou minutos: vale insistir se a página ou a rede falhou na hora de entregar
  async function entregarInsistindo(x, minha) {
    for (let i = 0; ; i++) {
      let r = null; try { r = await entregar(x); } catch (_) {}
      if (r && (r.ok === true || FINAIS.includes(r.codigo))) return r;
      if (i >= INSISTIR.length || minha !== vez) throw new ErroMotor('sistema');
      await esperar(INSISTIR[i]);
    }
  }

  async function tratar(lote, minha) {
    const reserva = lote.reserva, inicio = agora();
    try {
      let pedido = lerPedido(lote.pedido), tin = 0, tout = 0;
      mudar({ ocupado: true });
      for (let tentativa = 1; tentativa <= 2; tentativa++) {
        if (!pedido || minha !== vez) throw new ErroMotor('erro');
        if (pedido.modelo) mudar(usar(pedido.modelo));
        if (!pedido.modelo || !s.modelo) throw new ErroMotor('modelo');
        const c = await conversar(pedido, agora() + P.lote, tentativa); tin += c.tin; tout += c.tout;
        const r = await entregarInsistindo({ reserva, texto: c.texto, tin, tout, ms: agora() - inicio, tentativa }, minha);
        if (r.corrigir) { pedido = lerPedido(r.corrigir); if (tentativa === 2) throw new ErroMotor('erro'); continue; }
        mudar({ ultimo_ms: agora() - inicio, erro: null });
        return;
      }
    } catch (e) {
      const codigo = minha !== vez ? 'fora' : e.codigo || 'erro';
      if (minha === vez) { liberadoEm = agora() + (codigo === 'modelo' && !s.modelo ? SEM_MODELO : DESCANSO[codigo] || MIN); mudar({ erro: codigo }); }
      // Sem confirmação do sistema não dá para avisar a falha: a reserva vence sozinha
      if (codigo !== 'sistema') try { await falhar({ reserva, codigo: FALHAS.includes(codigo) ? codigo : 'erro' }); } catch (_) {}
    } finally { mudar({ ocupado: false }); }
  }

  const comTrava = async (f) => { if (trava) return; trava = true; try { await f(vez); } finally { trava = false; } };
  const pedirLote = async () => { try { const l = await buscarLote(); return l && typeof l.reserva === 'string' ? l : null; } catch (_) { return null; } };
  return {
    situacao, conferir: () => comTrava(conferir),
    // A página recarregou e esqueceu tudo: manda de novo já, mesmo no meio de uma análise
    reenviar() { mudar({}); },
    chegouMensagem() { movimentoAte = agora() + RITMO.janela; },
    proximaRonda: () => agora() < movimentoAte ? RITMO.movimento : RITMO.parado,
    ligar(v) { if (!!v === s.ligado) return; if (!v) this.parar(); liberadoEm = 0; mudar({ ligado: !!v, erro: null }); },
    // Interrompe o que estiver em andamento; fechar a conexão faz o Ollama parar de gerar
    parar() { vez++; for (const r of [...abertas]) r.destroy(); },
    ronda: () => comTrava(async (minha) => {
      const faltava = s.erro === 'modelo' && !s.modelo;
      if (!s.ligado || (agora() < liberadoEm && !faltava) || !await conferir()) return;
      // Faltava o modelo e agora ele está aí: volta já. Se a tela confirma que falta, nem reserva a mensagem
      if (faltava && s.modelo) liberadoEm = 0; else if (agora() < liberadoEm) return;
      if (certeza && !s.modelo) return;
      while (s.ligado && minha === vez && agora() >= liberadoEm) { const l = await pedirLote(); if (!l) return; movimentoAte = agora() + RITMO.janela; await tratar(l, minha); }
    }),
    // nome: o que está escolhido na tela agora, se ela mandou
    testar: (nome) => comTrava(async (minha) => {
      mudar({ ocupado: true, erro: null });
      try {
        const pronto = await conferir(); if (pronto && nomeValido(nome)) mudar(usar(completo(nome)));
        if (!pronto || !s.modelo) { mudar({ erro: pronto ? 'modelo' : 'fora' }); return; }
        const inicio = agora();
        const r = await conversar({ messages: [{ role: 'user', content: 'Teste de conexão. Responda em JSON com "ok" verdadeiro.' }], esquema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] }, previsao: 2000 }, inicio + P.lote);
        let certo = false; try { certo = JSON.parse(r.texto).ok === true; } catch (_) {}
        if (!certo) throw new ErroMotor('erro');
        liberadoEm = 0; mudar({ ultimo_ms: agora() - inicio, erro: null });
      } catch (e) { if (minha === vez) mudar({ erro: e.codigo || 'erro' }); }
      finally { mudar({ ocupado: false }); }
    }),
    // Só é chamada pelo clique do dono. O Ollama continua de onde parou se o download cair
    baixar: () => comTrava(async (minha) => {
      const { nome, gb } = RECOMENDADOS[0];
      if (!await conferir()) { mudar({ erro: 'fora' }); return; }
      if (tem(nome)) return;
      let livre = null; try { livre = await espacoLivre(); } catch (_) {}
      if (!(livre >= (gb + FOLGA_GB) * 1e9)) { mudar({ erro: 'disco' }); return; }
      const partes = new Map(); let pronto = false; mudar({ baixando: 0, erro: null });
      try {
        await chamar('POST', '/api/pull', { model: nome, stream: true }, { parado: P.parado, linha: (o) => {
          if (o.error) return codigoDe(200, o.error) === 'versao' ? 'versao' : /no space|disk/i.test(o.error) ? 'disco' : 'baixa';
          if (o.status === 'success') pronto = true;
          if (typeof o.digest === 'string' && o.total > 0) partes.set(o.digest, [Math.min(o.completed || 0, o.total), o.total]);
          let feito = 0, total = 0; for (const [f, t] of partes.values()) { feito += f; total += t; }
          // Os arquivos aparecem um a um: sem o piso do tamanho conhecido o primeiro, pequeno, já mostraria 100%
          const pc = Math.min(99, Math.floor(100 * feito / Math.max(total, gb * 1e9)));
          if (pc > s.baixando) mudar({ baixando: pc });
          return null;
        } });
        if (!pronto) throw new ErroMotor('baixa');
        mudar({ baixando: 100 }); mudar({ baixando: null }); await conferir();
      } catch (e) { mudar({ baixando: null, erro: minha !== vez ? null : e.codigo === 'fora' || e.codigo === 'erro' ? 'baixa' : e.codigo }); }
    })
  };
}
module.exports = { HOST, PORTA, RECOMENDADOS, FOLGA_GB, PRAZO_LOTE, nomeValido, listarModelos, calcularContexto, codigoDe, lerPedido, criarMotor };
