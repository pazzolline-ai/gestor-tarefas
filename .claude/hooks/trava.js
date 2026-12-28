#!/usr/bin/env node
/* Trava da equipe multiagentes (hook do Claude Code). Vale só para os agentes de .claude/agents;
   a sessão principal não é afetada.
   PreToolUse:   reserva de arquivos, papéis e comandos proibidos.
   SubagentStop: libera os arquivos do agente e guarda o relatório dele para os colegas.
   É uma proteção contra acidente, não contra má-fé: um script em Python ou Node ainda consegue gravar arquivo ou
   chamar a internet, e função própria do banco chamada num select não é reconhecida. */
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const RAIZ = fs.realpathSync(path.resolve(__dirname, '..', '..'));
const TRAVAS = path.join(os.tmpdir(), 'equipe-travas-' + crypto.createHash('sha1').update(RAIZ).digest('hex').slice(0, 12));
const VALIDADE = 60 * 60e3; // agente interrompido não segura o arquivo para sempre
const EDITA = ['front-end', 'back-end', 'database-engineer', 'qa-engineer', 'orquestrador', 'automacao', 'especialista-ia', 'auditor'];
const EQUIPE = [...EDITA, 'arquiteto', 'ui-ux-designer', 'security-engineer', 'performance-engineer', 'product-manager', 'especialista-contabil', 'pesquisador'];

const nega = motivo => { process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'Trava da equipe: ' + motivo } })); process.exit(0) };
const le = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch (e) { return null } };

function relativo(arq, cwd) {
  let p = path.resolve(cwd || RAIZ, arq), resto = '';
  while (!fs.existsSync(p) && p !== path.dirname(p)) { resto = path.join(path.basename(p), resto); p = path.dirname(p) }
  const r = path.relative(RAIZ, path.join(fs.realpathSync(p), resto)).split(path.sep).join('/');
  return r.startsWith('..') || path.isAbsolute(r) ? null : r; // null = fora do projeto
}

function reservar(rel, quem, tipo) {
  fs.mkdirSync(TRAVAS, { recursive: true });
  const f = path.join(TRAVAS, crypto.createHash('sha1').update(rel).digest('hex') + '.json');
  const corpo = JSON.stringify({ arquivo: rel, quem, tipo, em: Date.now() });
  for (let i = 0; i < 3; i++) {
    try { fs.writeFileSync(f, corpo, { flag: 'wx' }); return } catch (e) { if (e.code !== 'EEXIST') throw e }
    const t = le(f);
    if (t && t.quem === quem) { fs.writeFileSync(f, corpo); return }
    if (t && Date.now() - t.em < VALIDADE) nega(`${rel} está reservado para o agente ${t.tipo}, que ainda está trabalhando nele. Não contorne pelo terminal: termine e devolva ao orquestrador o que falta fazer nesse arquivo.`);
    fs.rmSync(f, { force: true });
  }
  nega(`não consegui reservar ${rel}; tente de novo.`);
}

function renovar(quem) {
  if (!fs.existsSync(TRAVAS)) return;
  for (const n of fs.readdirSync(TRAVAS)) { const f = path.join(TRAVAS, n), t = le(f); if (t && t.quem === quem) fs.writeFileSync(f, JSON.stringify({ ...t, em: Date.now() })) }
}

// Divide a linha de comando em trechos simples (fora das aspas) e cada trecho em palavras.
function trechos(c) {
  const L = [[]]; let p = '', tem = false, q = '';
  const fim = () => { if (tem) L[L.length - 1].push(p); p = ''; tem = false }, novo = () => { fim(); L.push([]) };
  c = c.replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\n|$)/g, '$3'); // corpo de heredoc não é comando
  for (let i = 0; i < c.length; i++) {
    const x = c[i];
    if (q) { if (x === q) q = ''; else if (q === '"' && x === '$' && c[i + 1] === '(') { L.push(...trechos(sub(c, i + 1))); p += '$X'; i = fecha(c, i + 1) } else { if (x === '\\' && q === '"') i++; p += c[i] ?? '' } continue }
    if (x === "'" || x === '"') { q = x; tem = true } else if (x === '\\') { p += c[++i] ?? ''; tem = true }
    else if (x === '$' && c[i + 1] === '(') { L.splice(L.length - 1, 0, ...trechos(sub(c, i + 1))); p += '$X'; tem = true; i = fecha(c, i + 1) }
    else if (x === '>') { if (/^\d$|^&$/.test(p)) { p = ''; tem = false } fim(); if (c[i + 1] === '>') i++; if (c[i + 1] === '&') { i++; while (/[\d-]/.test(c[i + 1] || '')) i++ } else L[L.length - 1].push('\0>') }
    else if (x === '&' && c[i + 1] === '>') { p = '&'; tem = true }
    else if (/[;&|\n()`]/.test(x)) novo(); else if (/\s/.test(x)) fim(); else { p += x; tem = true }
  }
  fim(); return L.filter(t => t.length);
}
function fecha(c, i) { let n = 0; for (; i < c.length; i++) { if (c[i] === '(') n++; if (c[i] === ')' && !--n) return i } return c.length }
const sub = (c, i) => c.slice(i + 1, fecha(c, i));

const GIT_LE = /^(diff|show|log|status|grep|blame|annotate|ls-files|ls-tree|ls-remote|rev-parse|rev-list|merge-base|cat-file|describe|shortlog|check-ignore|for-each-ref|name-rev|diff-tree|diff-index|diff-files|count-objects|archive|clone|init|help|version|--version|--help)$/;
const TROCA = 'commit, push e troca de versão são do orquestrador na sessão principal. Para comparar, use git diff, git show, git log ou git merge-base.';

// Devolve o motivo para negar, ou nada.
function comando(txt, cwd, nivel) {
  if (nivel > 3) return;
  for (let w of trechos(txt)) {
    // redirecionamentos
    const dest = []; w = w.filter((x, k) => { if (w[k - 1] === '\0>') { dest.push(x); return false } return x !== '\0>' });
    const dentro = x => { if (/^\$|^\/dev\//.test(x)) return false; const r = relativo(x.replace(/^~(?=\/|$)/, os.homedir()), cwd); return r !== null && !/^\.claude\/equipe\/relatorios\//.test(r) };
    const temporario = x => {
      if (/^\$/.test(x)) return true; // variável: não dá para saber o valor, confia
      if (/^~/.test(x) || dentro(x)) return false;
      const p = path.resolve(cwd, x); return [os.tmpdir(), '/tmp', '/private/tmp', '/var/folders'].some(t => p.startsWith(t + path.sep));
    };
    if (dest.some(dentro)) return 'grave no projeto com a ferramenta Edit ou Write, que reserva o arquivo. No terminal, só em /tmp.';
    // o que vem antes do comando de verdade
    for (let mudou = true; mudou && w.length;) {
      mudou = false;
      if (/^\w+=/.test(w[0]) || /^(if|then|else|elif|do|while|until|!|\{|time|sudo|command|exec|nohup|builtin)$/.test(w[0])) { w = w.slice(1); mudou = true }
      else if (/^(env|timeout|nice|xargs|stdbuf|npx|pnpx|bunx)$/.test(path.basename(w[0]))) { let k = 1; while (k < w.length && (/^-/.test(w[k]) || /^\w+=/.test(w[k]) || /^\d+[smhd]?$/.test(w[k]) || /^-[nPIks]$/.test(w[k - 1]))) k++; w = w.slice(k); mudou = true }
    }
    if (!w.length) continue;
    const c = path.basename(w[0]).replace(/\.exe$/, ''), a = w.slice(1), livres = a.filter(x => !/^-/.test(x));
    if (c === 'cd') { if (livres[0] && !/\$/.test(livres[0])) cwd = path.resolve(cwd, livres[0].replace(/^~(?=\/|$)/, os.homedir())); continue }
    if (/^(ba|z|da)?sh$/.test(c) && a.some(x => /^-\w*c$/.test(x))) { const m = comando(a[a.findIndex(x => /^-\w*c$/.test(x)) + 1] || '', cwd, nivel + 1); if (m) return m; continue }
    if (c === 'eval') { const m = comando(a.join(' '), cwd, nivel + 1); if (m) return m; continue }

    if (c === 'git') {
      let k = 0, onde = cwd; while (k < a.length && /^-/.test(a[k]) && !/^--(version|help)$/.test(a[k])) { if (a[k] === '-C') onde = path.resolve(cwd, a[k + 1] || ''); k += /^(-C|-c|--git-dir|--work-tree|--namespace)$/.test(a[k]) ? 2 : 1 }
      const s = a[k], r = a.slice(k + 1), f = r.filter(x => !/^-/.test(x));
      if (!s) continue;
      if (relativo('.', onde) === null && s !== 'push') continue; // repositório de rascunho, fora do projeto
      const ok = GIT_LE.test(s)
        || (s === 'branch' && !r.some(x => /^-([dDmMcCfu]|-(delete|move|copy|force|set-upstream|unset|edit))/.test(x)) && (!f.length || r.some(x => /^(--list|-l|--contains|--merged|--no-merged)/.test(x))))
        || (s === 'fetch' && !f.some(x => /:/.test(x) && !/:\/\//.test(x)))
        || (s === 'stash' && /^(list|show)$/.test(f[0] || '')) || (s === 'worktree' && f[0] === 'list')
        || (s === 'remote' && (!f[0] || /^(show|get-url)$/.test(f[0]))) || (s === 'tag' && (!f.length || r.some(x => /^(-l|--list|--contains)/.test(x))))
        || (s === 'config' && r.some(x => /^(--get|--list|-l)/.test(x))) || (s === 'reflog' && !/^(delete|expire)$/.test(f[0] || ''));
      if (!ok) return TROCA;
    } else if (c === 'gh') {
      const f = a.filter((x, k) => !/^-/.test(x) && !/^(-R|--repo|--hostname)$/.test(a[k - 1] || ''));
      if (f[0] === 'api') {
        const k = a.findIndex(x => /^(-X|--method)/.test(x)), met = k < 0 ? '' : (a[k].replace(/^(-X|--method)=?/, '') || a[k + 1] || '').toUpperCase();
        const corpo = a.some(x => /^(-f|-F|--field|--raw-field|--input)/.test(x));
        if (f.includes('graphql') ? a.some(x => /\bmutation\b/.test(x)) : met ? met !== 'GET' : corpo) return 'os especialistas só leem o GitHub.';
      } else if (f.length && !/^(search|status|help|version)$/.test(f[0]) && !/^(view|list|diff|checks|status|watch|download)$/.test(f[1] || '')) return 'os especialistas só leem o GitHub.';
    } else if (/^supabase(@.*)?$/.test(c)) {
      if (!/^(help|status)$/.test(livres[0] || 'help') && !livres.includes('list') && !a.includes('--help')) return 'mudança no Supabase precisa de autorização do usuário, pelo orquestrador.';
    } else if (/^(psql|pg_restore)$/.test(c)) return 'o banco é de produção: use a ferramenta de consulta do Supabase, só para leitura.';
    else if (/^(curl|wget|http|https|xh)$/.test(c)) {
      const met = a.findIndex(x => /^(-X|--request|--method)/.test(x)), m = met < 0 ? '' : (a[met].replace(/^(-X|--request|--method)=?/, '') || a[met + 1] || '').toUpperCase();
      const escreve = (m && !/^(GET|HEAD|OPTIONS)$/.test(m)) || a.some(x => /^(-d|-F|-T|--data|--form|--json|--upload-file|--post-|--body-)/.test(x)) || (/^(http|https|xh)$/.test(c) && a.some(x => /^(POST|PUT|PATCH|DELETE)$/i.test(x)));
      if (escreve && !a.some(x => /^(https?:\/\/)?(localhost|127\.0\.0\.1)[:/]/.test(x))) return 'esta chamada envia dados para fora. Teste com um servidor simulado em 127.0.0.1; chamada real de escrita precisa de autorização do usuário.';
    } else if (/^(sed|perl)$/.test(c) && a.some(x => /^(-[a-zA-Z]*i|--in-place)/.test(x))) {
      if (livres.some((x, k) => (k > 0 || a.includes('-e') || a.includes('-f')) && !temporario(x) && !(a[a.indexOf(x) - 1] === '-e'))) return 'edite com a ferramenta Edit, que reserva o arquivo. No terminal, só em cópias dentro de /tmp.';
    } else if (/^(rm|unlink|shred|truncate)$/.test(c)) { if (livres.some(x => !temporario(x) && !/^\/dev\//.test(x))) return 'apagar arquivos só dentro de /tmp.' }
    else if (c === 'find' && (a.includes('-delete') || a.some((x, k) => /^-exec/.test(x) && /^(rm|sed|mv)$/.test(a[k + 1] || '')))) { const k = a.findIndex(x => /^[-(!]/.test(x)), ini = a.slice(0, k); if (!ini.length || ini.some(x => !temporario(x))) return 'apagar ou alterar arquivos em lote só dentro de /tmp.' }
    else if (/^(cp|mv|install|rsync|ln)$/.test(c)) { if (livres.length > 1 && (dentro(livres[livres.length - 1]) || (c === 'mv' && livres.some(dentro)))) return 'grave no projeto com a ferramenta Edit ou Write, que reserva o arquivo. No terminal, copie só para /tmp.' }
    else if (c === 'tee' && livres.some(dentro)) return 'grave no projeto com a ferramenta Edit ou Write, que reserva o arquivo.';
    else if (/^(npm|pnpm|yarn|bun)$/.test(c) && livres.includes('publish')) return 'publicar é do orquestrador, com autorização do usuário.';
    else if (/^(npm|pnpm|yarn|bun)$/.test(c) && /^(exec|dlx|x)$/.test(livres[0] || '')) { const m = comando(a.slice(a.indexOf(livres[0]) + 1).filter((x, k) => k || x !== '--').join(' '), cwd, nivel + 1); if (m) return m }
  }
}

function antes(d) {
  const tipo = d.agent_type, t = d.tool_name, i = d.tool_input || {};
  if (/^(Edit|Write|NotebookEdit)$/.test(t)) {
    const rel = relativo(i.file_path || i.notebook_path || '', d.cwd);
    if (rel === null) return; // rascunho fora do projeto
    if (!EDITA.includes(tipo)) nega(`${tipo} só analisa. Descreva a mudança no relatório para quem implementa.`);
    if (rel === 'controle/index.html') nega('controle/index.html é gerado por controle/montar.py. Edite o index.html ou os módulos de controle/.');
    if (/^\.claude\/(hooks|agents|skills)\/|^\.claude\/settings|^CLAUDE\.md$/.test(rel)) nega('a configuração da equipe só muda na sessão principal, a pedido do usuário.');
    if (/^(qa-engineer|auditor)$/.test(tipo) && !/(^|\/)(tests|testes)\/|^\.claude\/equipe\//.test(rel)) nega(tipo + ' só edita testes. Descreva o problema e devolva para quem implementa.');
    if (tipo === 'orquestrador' && !/^\.claude\/equipe\//.test(rel)) nega('o orquestrador delega; quem edita o código é o especialista.');
    renovar(d.agent_id);
    return reservar(rel, d.agent_id, tipo);
  }
  if (t === 'Bash' || t === 'PowerShell') { renovar(d.agent_id); const m = comando(String(i.command || ''), d.cwd || RAIZ, 0); if (m) nega(m); return }
  if (/^mcp__.*supabase.*__/i.test(t)) {
    const op = t.split('__').pop();
    if (op === 'execute_sql') {
      const q = String(i.query || '').replace(/'(?:[^']|'')*'|--[^\n]*|\/\*[\s\S]*?\*\//g, x => x[0] === "'" ? "''" : ' ').trim().replace(/;\s*$/, '');
      if (!/^[(\s]*(select|with|explain|show)\b/i.test(q) || q.includes(';')
        || /\b(insert|update|delete|drop|alter|create|truncate|grant|revoke|merge|call|copy|do|set|refresh|vacuum|into|setval|nextval|pg_terminate_backend|pg_cancel_backend|dblink\w*|lo_\w+)\b|\b(net|cron|vault|pgmq)\s*\./i.test(q)) nega('o banco é de produção: só uma consulta de leitura por vez, sem chamar função que altera dados nem ler o cofre. Escreva a mudança em supabase/migrations/ para o usuário autorizar.');
    } else if (!/^(list_|get_|search_docs$|query_logs$)/.test(op)) nega('o banco é de produção: os especialistas só leem.');
  }
}

function depois(d) {
  if (fs.existsSync(TRAVAS)) for (const n of fs.readdirSync(TRAVAS)) { const f = path.join(TRAVAS, n), t = le(f); if (t && t.quem === d.agent_id) fs.rmSync(f, { force: true }) }
  const txt = String(d.last_assistant_message || '').trim() || '(O Claude Code não informou o texto deste relatório; peça ao orquestrador.)';
  const pasta = path.join(RAIZ, '.claude', 'equipe', 'relatorios'); fs.mkdirSync(pasta, { recursive: true });
  fs.writeFileSync(path.join(pasta, `${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}-${d.agent_type}.md`), txt + '\n');
  const todos = fs.readdirSync(pasta).filter(n => n.endsWith('.md')).sort(); todos.slice(0, -40).forEach(n => fs.rmSync(path.join(pasta, n), { force: true }));
}

let ent = ''; process.stdin.setEncoding('utf8');
process.stdin.on('data', x => ent += x).on('end', () => {
  let d; try { d = JSON.parse(ent) } catch (e) { process.exit(0) }
  if (!d.agent_id || !EQUIPE.includes(d.agent_type)) process.exit(0); // sessão principal ou agente de fora da equipe
  try { d.hook_event_name === 'SubagentStop' ? depois(d) : antes(d) } catch (e) { console.error('trava.js: ' + e.message); process.exit(d.hook_event_name === 'SubagentStop' ? 1 : 2) } // na dúvida, não deixa passar
});
