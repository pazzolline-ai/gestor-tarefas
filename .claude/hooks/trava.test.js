/* Rode: node --test .claude/hooks/trava.test.js */
const test = require('node:test'), A = require('node:assert'), { spawnSync } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os');
// Cópia numa pasta própria: o teste não mexe nas travas nem nos relatórios de verdade.
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'trava-teste-')), js = path.join(raiz, '.claude/hooks/trava.js');
fs.mkdirSync(path.dirname(js), { recursive: true }); fs.copyFileSync(path.join(__dirname, 'trava.js'), js); fs.writeFileSync(path.join(raiz, 'index.html'), '');
test.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
const roda = d => spawnSync(process.execPath, [js], { input: JSON.stringify({ cwd: raiz, hook_event_name: 'PreToolUse', ...d }), encoding: 'utf8' });
const nega = d => { const r = roda(d); A.equal(r.status, 0, r.stderr); return r.stdout.includes('"deny"') };
const ed = (tipo, id, arq) => ({ agent_type: tipo, agent_id: id, tool_name: 'Edit', tool_input: { file_path: arq } });
const sh = (c, tipo = 'qa-engineer') => ({ agent_type: tipo, agent_id: 'x', tool_name: 'Bash', tool_input: { command: c } });
const sql = q => ({ agent_type: 'database-engineer', agent_id: 'x', tool_name: 'mcp__Supabase__execute_sql', tool_input: { query: q } });

test('reserva renovada enquanto o agente trabalha', () => {
  const pasta = () => fs.readdirSync(os.tmpdir()).filter(n => n.startsWith('equipe-travas-')).map(n => path.join(os.tmpdir(), n)).flatMap(p => fs.readdirSync(p).map(n => path.join(p, n)));
  nega(ed('front-end', 'z', 'index.html'));
  const f = pasta().find(x => JSON.parse(fs.readFileSync(x)).quem === 'z'), velha = Date.now() - 50 * 60e3;
  fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f)), em: velha }));
  roda({ agent_type: 'front-end', agent_id: 'z', tool_name: 'Bash', tool_input: { command: 'ls' } });
  A.ok(JSON.parse(fs.readFileSync(f)).em > velha);
  fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f)), em: Date.now() - 61 * 60e3 }));
  A.equal(nega(ed('back-end', 'y', 'index.html')), false); // vencida: outro agente assume
  roda({ hook_event_name: 'SubagentStop', agent_type: 'back-end', agent_id: 'y' });
});
test('um arquivo por agente, liberado no fim', () => {
  A.equal(nega(ed('front-end', 'a', 'index.html')), false);
  A.equal(nega(ed('front-end', 'a', path.join(raiz, 'index.html'))), false);
  A.equal(nega(ed('back-end', 'b', 'index.html')), true);
  A.equal(nega(ed('back-end', 'b', 'sw.js')), false);
  A.equal(roda({ hook_event_name: 'SubagentStop', agent_type: 'front-end', agent_id: 'a', last_assistant_message: 'feito' }).status, 0);
  A.equal(nega(ed('back-end', 'b', 'index.html')), false);
  const rel = path.join(raiz, '.claude/equipe/relatorios'); A.ok(fs.readdirSync(rel).some(n => n.endsWith('front-end.md')));
});
test('a trava conhece todos os agentes', () => {
  const pasta = path.join(__dirname, '..', 'agents');
  for (const f of fs.readdirSync(pasta)) {
    const s = fs.readFileSync(path.join(pasta, f), 'utf8'), tipo = s.match(/^name: (.+)$/m)[1], ferramentas = s.match(/^tools: (.+)$/m)[1].split(', ');
    A.equal(nega(sh('git push', tipo)), true, tipo);
    A.equal(nega(ed(tipo, 'k-' + tipo, 'radar/testes/' + tipo + '.test.js')), !ferramentas.includes('Edit') || tipo === 'orquestrador', tipo);
    for (const w of ['WebSearch', 'WebFetch']) A.ok(ferramentas.includes(w), tipo + ' sem ' + w);
    A.match(s, /^skills: .*pesquisa/m);
  }
});
test('cada um no seu papel', () => {
  A.equal(nega(ed('auditor', 'd', 'index.html')), true);
  A.equal(nega(ed('arquiteto', 'c', 'radar/app.js')), true);
  A.equal(nega(ed('qa-engineer', 'd', 'radar/app.js')), true);
  A.equal(nega(ed('qa-engineer', 'd', 'radar/testes/novo.test.js')), false);
  A.equal(nega(ed('front-end', 'e', 'controle/index.html')), true);
  A.equal(nega(ed('front-end', 'e', '.claude/settings.json')), true);
  A.equal(nega(ed('orquestrador', 'f', 'radar/app.js')), true);
  A.equal(nega(ed('arquiteto', 'c', path.join(os.tmpdir(), 'rascunho.js'))), false);
});
test('comandos que publicam, apagam ou gravam', () => {
  for (const c of ['git push origin main', 'cd x && git commit -m a', 'git -C . reset --hard', 'timeout 60 git push origin HEAD', 'if git push; then echo a; fi', 'time git push', '/usr/bin/git push', "bash -c 'git push origin main'", "GIT_SSH_COMMAND='ssh -i k' git push", 'echo "$(git push)"', 'git pull --rebase', 'git branch -D x', 'git branch nova', 'git worktree remove --force x', 'git fetch origin main:main', 'git stash', 'git checkout -- index.html', 'git -c a=b commit -m x',
    'gh pr merge 3', 'gh pr -R a/b merge 3', 'gh api -X PUT repos/a/b/pulls/1/merge', 'gh api -XPOST repos/a/b/issues', 'gh api repos/a/b/issues -f title=x', 'gh api -X GET x && gh api -X PUT repos/a/b/pulls/1/merge', 'gh issue create', 'gh pr comment 3', 'gh pr review --approve', 'gh run rerun 1', 'gh variable set a',
    'supabase db push', 'npx supabase@latest functions deploy x', 'npx -y supabase@latest db push', 'supabase --debug functions deploy x', "psql $URL -c 'delete from docs'", 'curl -X POST https://ref.supabase.co/functions/v1/ia', 'curl -s -d "{}" https://ref.supabase.co/rest/v1/docs', 'curl -X DELETE "https://ref.supabase.co/rest/v1/docs?id=eq.1"',
    "sed -i 's/a/b/' index.html", "sed -i 's/a/b/' index.html && node .claude/equipe/verificar.js --fotos=/tmp/fotos", "cp index.html /tmp/bk.html; sed -i 's/a/b/' index.html", "sed --in-place 's/a/b/' index.html", "sed -i -e 's/a/b/' index.html",
    'rm -rf controle', 'rm -rf /tmp/fotos controle', 'rm -rf /tmp/fotos && rm -rf controle', 'rm --recursive controle', 'rm index.html', 'rm -rf ~', 'rm -rf /', 'find controle -delete', 'find . -name "*.js" -exec rm {} +',
    'echo a > index.html', 'cat <<EOF > sw.js\nx\nEOF', 'cp /tmp/a.html index.html', 'mv index.html /tmp/', 'cat a | tee sw.js', 'npm publish']) A.equal(nega(sh(c)), true, c);
});
test('comandos de leitura e rascunho passam', () => {
  for (const c of ['git diff', 'git log --oneline', 'git show HEAD:index.html', 'git merge-base main HEAD', 'git diff $(git merge-base origin/main HEAD)', 'git stash list', 'git log --grep merge', 'git branch -a', 'git fetch origin main', 'git show HEAD:index.html > /tmp/antes.html',
    'gh api repos/a/b/pulls', 'gh api -X GET search/code -f q=x', 'gh pr view 3', 'gh pr diff 3 | grep -F esc', "gh api graphql -f query='query{viewer{login}}'",
    'grep -rn "git push" .github', "grep -rn 'rm -rf' .", "grep -rn 'supabase functions' .", 'supabase migration list', 'curl -s https://x.supabase.co/rest/v1/', 'curl -d a=1 http://127.0.0.1:8080/x',
    'node .claude/equipe/verificar.js --fotos=/tmp/fotos 2>&1 | tail -5', 'python3 -m pytest -q 2>/dev/null', 'python3 controle/montar.py /tmp/p.html', 'T=$(mktemp -d); rm -rf "$T"', 'rm -rf /tmp/fotos', 'cp index.html /tmp/bk.html', 'cp index.html /tmp/copia.html && sed -i "s/a/b/" /tmp/copia.html', "sed -n '1,9p' index.html", "cat > /tmp/t.js <<'EOF'\ngit push\nrm -rf controle\nEOF\nnode /tmp/t.js", 'find . -name "*.js"', "awk '$1 > 3' x.txt"]) A.equal(nega(sh(c)), false, c);
});
test('banco só para leitura', () => {
  for (const q of ['delete from docs', 'select 1; drop table docs', 'with x as (update docs set a=1 returning *) select * from x', '-- select\ntruncate docs', 'select * into copia from docs', "select net.http_post('x')", 'select cron.unschedule(1)', "select setval('s',1)", 'select * from vault.decrypted_secrets', "select '--'; delete from docs"]) A.equal(nega(sql(q)), true, q);
  for (const q of ['select count(*) from docs;', "select 1 where 'update' = 'x'", 'explain select 1', "select string_agg(a, ';') from b", '(select 1) union (select 2)', 'select a as comment from b offset 3']) A.equal(nega(sql(q)), false, q);
  A.equal(nega({ ...sql(''), tool_name: 'mcp__Supabase__apply_migration' }), true);
  A.equal(nega({ ...sql(''), tool_name: 'mcp__Supabase__list_tables' }), false);
});
test('sessão principal e outros agentes ficam livres', () => {
  A.equal(nega({ tool_name: 'Bash', tool_input: { command: 'git push' } }), false);
  A.equal(nega({ ...sh('git push'), agent_type: 'general-purpose' }), false);
});
