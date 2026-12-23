// Avalia a MUSE de verdade com os casos inventados. Gasta crédito da Meta: só roda com META_API_KEY no ambiente.
// Uso: META_API_KEY=... node testes/avaliar.mjs [mencoes|alvaras|honorarios]
// IA do computador, sem custo (Ollama aberto nesta máquina): node testes/avaliar.mjs --ollama=qwen3.5:4b [mencoes|alvaras|honorarios] [--passo=4 --resto=1]
import { readdir, readFile } from 'node:fs/promises';
import { request } from 'node:http';
import { fileURLToPath } from 'node:url';

export function julgar(esperado, alertas) {
  const aceitas = new Set([esperado.categoria, ...(esperado.aceita || [])]);
  const vieram = alertas.length ? alertas.map(a => a.categoria) : ['nenhuma'];
  return { certo: vieram.every(c => aceitas.has(c)), honorarioIndevido: vieram.includes('honorario') && !aceitas.has('honorario') };
}

// Mesmo caminho do programa do computador: ficha, resposta e, se vier fora do formato, um pedido de correção
async function classificarLocal(modelo, dados) {
  const { montarPedidoLocal, interpretarLocal, pedirCorrecaoLocal } = await import('../local.js');
  let p = montarPedidoLocal(dados); const uso = { chamadas: 0, tin: 0, tout: 0, ms: 0 };
  const chamar = vez => new Promise((sim, nao) => { // http puro: o fetch do Node desiste em 5 minutos, e em computador sem placa a resposta pode passar disso
    const corpo = JSON.stringify({ model: modelo, messages: [{ role: 'system', content: p.system }, ...p.messages], format: p.esquema, stream: false, think: false, keep_alive: '10m', options: { num_ctx: 16384, num_predict: p.max_tokens, ...(vez ? {} : { temperature: 0 }) } });
    const q = request({ host: '127.0.0.1', port: 11434, path: '/api/chat', method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(corpo) } }, x => {
      let t = ''; x.setEncoding('utf8'); x.on('data', c => t += c); x.on('end', () => { try { const j = JSON.parse(t); if (x.statusCode !== 200) throw new Error(j.error); sim(j); } catch (e) { nao(e); } });
    });
    q.on('error', nao); q.end(corpo);
  });
  for (let vez = 0; ; vez++) {
    const t0 = Date.now(), j = await chamar(vez), texto = j.message?.content || '';
    uso.chamadas++; uso.tin += j.prompt_eval_count || 0; uso.tout += j.eval_count || 0; uso.ms += Date.now() - t0;
    const r = interpretarLocal(texto, { ...dados, confiancaMin: dados.config.confianca_min });
    if (r.ok) return { alertas: r.alertas, uso };
    if (vez) throw Object.assign(new Error('formato'), { codigo: 'formato', detalhe: r.erro, uso });
    p = pedirCorrecaoLocal(p, texto, r.erro);
  }
}

async function principal() {
  const chave = process.env.META_API_KEY, op = n => process.argv.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3), local = op('ollama');
  if (!chave && !local) { console.log('PULADO: sem META_API_KEY no ambiente, a MUSE real não foi avaliada.'); return; }
  const { classificar } = await import('../nucleo.js');
  const modelo = local || process.env.MUSE_MODELO || 'muse-spark-1.3', so = process.argv.slice(2).find(a => !a.startsWith('--'));
  const pasta = new URL('./casos/', import.meta.url), casos = [];
  for (const f of (await readdir(pasta)).filter(f => f.endsWith('.json') && (!so || f === so + '.json')).sort())
    for (const c of JSON.parse(await readFile(new URL(f, pasta), 'utf8'))) casos.push(c);
  const passo = +op('passo') || 1; casos.splice(0, casos.length, ...casos.filter((_, i) => i % passo === (+op('resto') || 0)));
  if (!casos.length) { console.log('Nenhum caso encontrado.'); process.exitCode = 1; return; }
  const config = { nomes_mencao: ['Lucas', 'Lucas Pazzolline'], escritorio: 'Londe & Rodrigues', perfil_instagram: 'londeerodrigues', confianca_min: 0.7 };
  console.log(`${local ? 'IA do computador' : 'MUSE'} ${modelo}: ${casos.length} casos`);
  const uso = { chamadas: 0, tin: 0, tout: 0, ms: 0 }, notas = [];
  const somar = u => { for (const k in uso) uso[k] += u?.[k] || 0; };
  let proximo = 0;
  await Promise.all(Array.from({ length: local ? 1 : 4 }, async () => {
    while (proximo < casos.length) {
      const caso = casos[proximo++], agora = Date.now();
      const eventos = caso.mensagens.map((m, i) => ({ id: i + 1, ...m, recebido_em: new Date(agora - (caso.mensagens.length - i) * 60000).toISOString() }));
      try {
        const dados = { config, conversa: { plataforma: caso.conversa.tipo === 'publicacao' ? 'instagram' : 'whatsapp', ...caso.conversa }, eventos, anteriores: [], abertos: [], hoje: new Date() };
        const r = local ? await classificarLocal(modelo, dados) : await classificar({ chave, modelo, timeoutMs: 60000, ...dados });
        somar(r.uso); notas.push({ caso, alertas: r.alertas, ...julgar(caso.esperado, r.alertas) });
      } catch (e) {
        if (!e.codigo) throw e;
        somar(e.uso); notas.push({ caso, falha: [e.codigo, e.status, e.detalhe].filter(Boolean).join(' ') });
        if (e.definitivo) proximo = casos.length; // chave, crédito ou modelo: insistir não adianta
      }
    }
  }));
  const grupos = {};
  for (const n of notas) { const g = grupos[n.caso.esperado.categoria] ??= { certos: 0, total: 0 }; g.total++; if (n.certo) g.certos++; }
  console.log('\nAcerto por categoria esperada');
  for (const [k, g] of Object.entries(grupos).sort()) console.log(`  ${k.padEnd(10)} ${g.certos}/${g.total} (${Math.round(100 * g.certos / g.total)}%)`);
  const indevidos = notas.filter(n => n.honorarioIndevido), falhas = notas.filter(n => n.falha), errados = notas.filter(n => !n.certo && !n.falha);
  const outroAssunto = notas.filter(n => n.certo && n.alertas.length && n.caso.esperado.assunto && !n.alertas.some(a => a.assunto === n.caso.esperado.assunto));
  const lista = (titulo, l, f) => { console.log(`\n${titulo}: ${l.length}`); for (const n of l) console.log(`  ${n.caso.id}: ${f(n)}`); };
  const veio = n => n.alertas.map(a => `${a.categoria}/${a.assunto} ${a.confianca} (${a.motivo})`).join('; ') || 'nenhuma';
  lista('Honorário indevido (falso positivo)', indevidos, veio);
  lista('Alertas perdidos (não avisou nada)', errados.filter(n => !n.alertas.length), n => `esperado ${n.caso.esperado.categoria}`);
  lista('Erros de classificação', errados, n => `esperado ${n.caso.esperado.categoria}, veio ${veio(n)}`);
  lista('Assunto diferente do esperado (não conta como erro)', outroAssunto, n => `esperado ${n.caso.esperado.assunto}, veio ${veio(n)}`);
  lista('Falhas de chamada', falhas, n => n.falha);
  if (notas.length < casos.length) console.log(`\nNÃO avaliados: ${casos.length - notas.length}`);
  const custo = (uso.tin * 1.25 + uso.tout * 4.25) / 1e6; // US$ por milhão, tabela de dez/2026
  console.log(`\nUso: ${uso.chamadas} chamadas, ${uso.tin} tokens de entrada, ${uso.tout} de saída, média ${Math.round(uso.ms / Math.max(1, uso.chamadas))} ms, ${local ? 'sem custo' : `custo estimado US$ ${custo.toFixed(4)} (só Muse Spark)`}`);
  if (falhas.length || errados.length || notas.length < casos.length) process.exitCode = 1;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await principal();
