# Tecnologia: versões, carregamento, modelos de IA e tela

Consultado em 22/12/2026.

- **GitHub Actions** (`automacao`): as 8 ações usadas foram feitas para Node 20, que [saiu dos runners em 23/09/2026](https://blog.github.com/changelog/2026-09-24-node-20-is-no-longer-available-in-github-actions/). O GitHub as roda no Node 24 e a publicação segue funcionando. Atualizar sem urgência, `site.yml` primeiro.
- **Carregamento** (`performance-engineer`): xlsx, jspdf, jszip e autotable somam 1,38 MB (470 KB comprimidos) e carregam na abertura sem precisar. Repetir o padrão de `pdfjsCarregar`. Referência: [web.dev](https://web.dev/articles/efficiently-load-third-party-javascript). O ganho no app ainda não foi medido.
- **Dividir o `index.html`** (`arquiteto`): primeiro passo reversível é tirar o bloco "Usuário operacional" para um script comum, sem módulos. Ajustar junto `montar.py`, `site.yml` e `verificar.js`. Módulos nativos têm [escopo próprio](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules) e exigiriam reescrita.
- **Dinheiro em JavaScript** (`auditor`): somar em `Number` não errou centavo em 20.000 listas de 2.000 valores. O erro real estava na leitura do que se digita: use `rcVal`.
- **Contraste** (`ui-ux-designer`): mínimo de 4,5:1 ([WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)). No tema claro reprovam `--dim` (#7D8494, passa com #696F7D), âmbar (#B25E05, passa com #AB5A05) e verde (#0E8A45, passa com #0D8040). Falta `lang` no `<html>`.
- **Paginação no Supabase** (`database-engineer`): `lerCol` pagina sem ordem; acima de 1.000 registros pode repetir ou pular linha ([PostgreSQL](https://www.postgresql.org/docs/current/queries-limit.html)). Hipótese a confirmar.
- **Modelos de IA** (`especialista-ia`): `claude-sonnet-4-5`, padrão da ponte, consta como [aposentado em 30/11/2026](https://platform.claude.com/docs/en/about-claude/model-deprecations). Conferir [preços](https://platform.claude.com/docs/en/about-claude/pricing) na hora de escolher. O PR 34 centraliza essa escolha.
