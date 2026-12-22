#!/usr/bin/env node
/* Verificação do projeto: monta o Painel, confere a sintaxe e abre os dois apps no navegador, tela por tela.
   Uso: node .claude/equipe/verificar.js            (tudo)
        node .claude/equipe/verificar.js --rapido   (sem navegador)
        node .claude/equipe/verificar.js --fotos=PASTA  (salva capturas do Início e das Tarefas)
   Nada daqui toca o banco: os apps abrem em modo local, com dados de mentira, e a rede externa é bloqueada.
   Saída: uma linha por verificação (OK, FALHOU ou PULADO). Código 0 = nenhuma falha; 1 = falhou; 2 = nada falhou, mas algo foi pulado. */
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm'), http = require('http');
const { spawnSync, execFile } = require('child_process');
const RAIZ = path.resolve(__dirname, '..', '..');
const rapido = process.argv.includes('--rapido');
const fotos = (process.argv.find(a => a.startsWith('--fotos=')) || '').slice(8);
const res = { OK: 0, FALHOU: 0, PULADO: 0 };
const diz = (st, nome, det) => { res[st]++; console.log(`${st.padEnd(7)} ${nome}${det ? '\n        ' + String(det).trim().split('\n').slice(0, 12).join('\n        ') : ''}`) };
const roda = (cmd, args, cwd) => spawnSync(cmd, args, { cwd: cwd || RAIZ, encoding: 'utf8', timeout: 300000 });
const rodaJunto = (cmd, args, cwd) => new Promise(ok => execFile(cmd, args, { cwd, encoding: 'utf8', timeout: 300000 }, (e, stdout, stderr) => ok({ status: e ? 1 : 0, stdout, stderr })));
const python = ['python3', 'python'].find(p => roda(p, ['--version']).status === 0);

// Tudo o que é gerado fica numa pasta temporária: a verificação não muda o repositório.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'verificar-'));
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));

function sintaxe(nome, html) {
  const erros = []; let n = 0;
  for (const m of html.matchAll(/<script(?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/type=["']?(module|application|text\/(?!javascript))/.test(m[1])) continue;
    n++;
    const linha = html.slice(0, m.index).split('\n').length;
    try { new vm.Script(m[2], { filename: nome, lineOffset: linha - 1 }) } catch (e) { erros.push(String(e.stack).split('\n').slice(0, 5).join('\n')) }
  }
  if (!n) erros.push('nenhum script encontrado');
  diz(erros.length ? 'FALHOU' : 'OK', `sintaxe dos ${n} scripts: ${nome}`, erros.join('\n'));
}

// Dados de mentira, no formato de D[...] do modo local.
function semente() {
  const d = n => { const x = new Date(Date.now() + n * 864e5); return new Date(x - x.getTimezoneOffset() * 6e4).toISOString().slice(0, 10) };
  return {
    empresas: { e1: { razao: 'PADARIA TESTE LTDA', fantasia: 'Padaria Teste', cnpj: '11222333000181', regime: 'Simples Nacional', status: 'ativa' }, e2: { razao: 'MEI TESTE', fantasia: 'Mei Teste', cnpj: '11444777000161', regime: 'MEI', status: 'ativa' } },
    tarefas: { t1: { titulo: 'Tarefa atrasada', empresaId: 'e1', status: 'afazer', prioridade: 'alta', prazo: d(-3), criadoEm: d(-9) + 'T10:00' }, t2: { titulo: 'Tarefa de hoje', empresaId: 'e2', status: 'andamento', prioridade: 'normal', prazo: d(0), responsavel: 'Ana', criadoEm: d(-1) + 'T10:00' }, t3: { titulo: 'Tarefa concluída', status: 'concluida', prioridade: 'normal', prazo: d(-1), concluidaEm: d(0) + 'T09:00', criadoEm: d(-5) + 'T10:00' } },
    equipe: { p1: { nome: 'Ana', departamento: 'Fiscal', ativo: true } }, contatos: {}, pagamentos: {}, das: {}
  };
}

async function navegador(apps) {
  let pw; try { pw = require('playwright') } catch (e) { return diz('PULADO', 'telas no navegador', 'O Playwright para Node não está instalado nesta máquina.') }
  let b;
  try { b = await pw.chromium.launch() } catch (e) { return diz('PULADO', 'telas no navegador', 'O Chromium do Playwright não abriu: ' + e.message.split('\n')[0]) }
  const srv = http.createServer((q, r) => {
    const a = apps[q.url.split('/')[1]];
    if (!a || !/\/(index\.html)?$/.test(q.url.split('?')[0])) { r.writeHead(404); return r.end() }
    r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(a.teste);
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${srv.address().port}/`;
  try {
    const casos = Object.entries(apps).flatMap(([id, a]) => [[id, a, 'computador', { width: 1366, height: 800 }], [id, a, 'celular', { width: 390, height: 844 }]]);
    await Promise.all(casos.map(async ([id, a, disp, viewport]) => {
      const ctx = await b.newContext({ viewport }), pg = await ctx.newPage(), erros = [];
      const nome = `${a.nome} no ${disp}`; let onde = 'abertura';
      pg.on('pageerror', e => erros.push(`${onde}: ${e.message}`));
      await ctx.route(u => !u.href.startsWith(base), r => r.abort());
      await pg.addInitScript(([k, v]) => { window.GT = { gestor: () => true, membros: [] }; window.GT_SENHA = { OP: [], min: () => 480, ok: () => false, marcar() {}, limpar() {}, limparTudo() {}, set() {} }; localStorage.setItem(k, v) }, ['cs.local', JSON.stringify(semente())]);
      if (id === 'painel') await pg.addInitScript(v => localStorage.setItem('ctl:cs.local', v), JSON.stringify(semente()));
      try {
        await pg.goto(base + id + '/', { waitUntil: 'domcontentloaded' });
        await pg.waitForFunction(() => { const v = document.querySelector('#view'); return v && v.textContent.trim().length > 40 }, null, { timeout: 15000 });
        if (disp === 'computador' && !(await pg.locator('#view').innerText()).includes('Tarefa')) erros.push('abertura: os dados de teste não apareceram no Início');
        let largas = [];
        for (const t of a.telas) {
          onde = t;
          await pg.evaluate(v => { const x = document.createElement('button'); x.dataset.go = v; document.querySelector('#view').append(x); x.click() }, t);
          await pg.waitForTimeout(60);
          const s = await pg.evaluate(() => ({ txt: document.querySelector('#view').innerText, sobra: document.documentElement.scrollWidth - innerWidth }));
          if (s.txt.includes('Não foi possível abrir esta tela')) erros.push(`${t}: ${s.txt.replace(/\s+/g, ' ').slice(0, 220)}`);
          else if (s.txt.trim().length < 3) erros.push(`${t}: tela vazia`);
          if (s.sobra > 2) largas.push(`${t} (+${s.sobra}px)`);
          if (fotos && ['dashboard', 'tarefas'].includes(t)) { fs.mkdirSync(fotos, { recursive: true }); await pg.waitForTimeout(600); await pg.screenshot({ path: path.join(fotos, `${id}-${disp}-${t}.png`) }) }
        }
        diz(erros.length ? 'FALHOU' : 'OK', `${nome}: ${a.telas.length} telas abertas`, [...new Set(erros)].join('\n'));
        if (largas.length) console.log(`AVISO   ${nome}: conteúdo mais largo que a tela em ${largas.join(', ')}`);
      } catch (e) { diz('FALHOU', nome, [...erros, e.message].join('\n')) }
      await ctx.close();
    }));
  } finally { await b.close(); srv.close() }
}

(async () => {
  const gestor = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8'); let painel = '';
  if (python) {
    const f = path.join(tmp, 'painel.html'), m = roda(python, ['controle/montar.py', f]);
    diz(m.status === 0 ? 'OK' : 'FALHOU', 'montagem do Painel (controle/montar.py)', m.status === 0 ? '' : m.stderr || m.stdout || m.error);
    if (m.status === 0) painel = fs.readFileSync(f, 'utf8');
  } else diz('PULADO', 'montagem do Painel', 'Python não encontrado.');

  sintaxe('index.html (Gestor)', gestor);
  if (painel) sintaxe('Painel montado', painel);
  for (const f of ['sw.js', 'desktop/main.js', 'extensao-pgmei/gestao.js', 'extensao-pgmei/pgmei.js', 'radar/app.js', 'radar/radar.js']) {
    if (!fs.existsSync(path.join(RAIZ, f))) continue;
    const r = roda(process.execPath, ['--check', f]); if (r.status) diz('FALHOU', 'sintaxe: ' + f, r.stderr);
  }

  const rd = roda(process.execPath, ['--test', 'radar/testes/logica.test.js']);
  diz(rd.status === 0 ? 'OK' : 'FALHOU', 'testes do Radar (lógica)', rd.status === 0 ? '' : rd.stdout.slice(-1500));
  const tv = roda(process.execPath, ['--test', '.claude/hooks/trava.test.js']);
  diz(tv.status === 0 ? 'OK' : 'FALHOU', 'testes da trava da equipe', tv.status === 0 ? '' : tv.stdout.slice(-1500));
  // A sessão assistida (test_assistido.py) abre navegador: roda à parte, só na verificação completa. O workflow robo-das.yml não a roda.
  let robo = null;
  if (python) {
    if (roda(python, ['-c', 'import pytest,httpx,cryptography,pypdf,apscheduler,keyring,openpyxl']).status) diz('PULADO', 'testes da Central de DAS MEI', 'Faltam dependências: pip install pytest -r central_das_mei/requirements.txt');
    else robo = rodaJunto(python, ['-m', 'pytest', '-q', '-p', 'no:cacheprovider', '--ignore=tests/test_assistido.py'], path.join(RAIZ, 'central_das_mei'));
  }

  if (rapido) diz('PULADO', 'telas no navegador', 'opção --rapido');
  else {
    // Sem o bloco de login (o que define window.claude) o app entra no modo local; as bibliotecas de CDN saem.
    // GT e GT_SENHA nascem nesse bloco, por isso são simulados em addInitScript. Se surgir outro global assim, simule-o lá.
    const prep = (html, nome) => {
      let tirou = 0;
      const teste = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, s => /^<script[^>]*\ssrc=/.test(s) ? '' : /window\.claude\s*=\s*\{/.test(s) ? (tirou++, '') : s);
      const mapa = (html.match(/v\.innerHTML=\(\{(dashboard:.*?)\}\[UI\.view\]/) || [])[1] || '';
      const telas = [...mapa.matchAll(/(?:^|,)([a-z]+):/g)].map(x => x[1]).filter(t => t !== 'empresa');
      return { nome, teste, telas, ok: tirou === 1 && telas.length > 20 };
    };
    const apps = { gestor: prep(gestor, 'Gestor') }; if (painel) apps.painel = prep(painel, 'Painel');
    const ruim = Object.values(apps).filter(a => !a.ok);
    if (ruim.length) diz('FALHOU', 'preparo do modo local', 'O bloco de login ou a lista de telas do index.html mudou de formato; ajuste este script: ' + ruim.map(a => a.nome).join(', '));
    else await navegador(apps);
  }
  if (robo) { const p = await robo; diz(p.status === 0 ? 'OK' : 'FALHOU', 'testes da Central de DAS MEI (sem a sessão assistida)', p.status === 0 ? p.stdout.trim().split('\n').pop() : p.stdout.slice(-1500)) }
  if (rapido) diz('PULADO', 'sessão assistida do robô', 'opção --rapido');
  else if (robo) {
    const args = ['-m', 'pytest', '-q', '-p', 'no:cacheprovider', 'tests/test_assistido.py'], dir = path.join(RAIZ, 'central_das_mei');
    // O defeito do PDF aberto na tela só aparece com janela; sem monitor, o xvfb-run faz o papel dele.
    const xvfb = process.platform === 'linux' && !process.env.DISPLAY && roda('which', ['xvfb-run']).status === 0;
    if (roda(python, ['-c', 'import playwright']).status) diz('PULADO', 'sessão assistida do robô', 'Falta o Playwright do Python');
    else {
      const p = await (xvfb ? rodaJunto('xvfb-run', ['-a', python, ...args], dir) : rodaJunto(python, args, dir));
      diz(p.status === 0 ? 'OK' : 'FALHOU', 'sessão assistida do robô', p.status === 0 ? p.stdout.trim().split('\n').pop() : p.stdout.slice(-1500));
    }
  }
  console.log(`\nResultado: ${res.OK} OK, ${res.FALHOU} falhou, ${res.PULADO} pulado`);
  process.exit(res.FALHOU ? 1 : res.PULADO ? 2 : 0);
})();
