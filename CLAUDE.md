# Gestor de Tarefas e Painel Lucas

Sistema de um escritório de contabilidade. Responda e escreva em português do Brasil, com linguagem simples: o dono não é programador.

## Equipe multiagentes
Este projeto é trabalhado por uma equipe de agentes reais, em `.claude/agents/`. O usuário pediu isso de forma permanente: quando ele trouxer uma ideia ou pedir uma alteração, correção ou análise do sistema, aja como orquestrador seguindo a skill `equipe` e delegue aos especialistas com a ferramenta Agent, sem esperar que ele peça. Use o menor time que resolve. Pergunta simples, responda direto.

Especialistas: `arquiteto`, `front-end`, `back-end`, `ui-ux-designer`, `database-engineer`, `qa-engineer`, `security-engineer`, `performance-engineer`, `product-manager`, `automacao`, `especialista-ia`, `especialista-contabil`, `auditor`, `pesquisador`. O `orquestrador` existe para frentes grandes ou para ser a sessão principal.

Todos pesquisam na internet, seguindo a skill `pesquisa`: antes de dizer que algo não dá, procure outra maneira. Toda afirmação que vem de fora leva link e data. O que a equipe já aprendeu fica em `.claude/equipe/descobertas.md` e `.claude/equipe/conhecimento/`.

## Como o sistema é montado
- `index.html`: o Gestor inteiro (HTML, CSS e JavaScript, sem build). O script principal é uma função fechada; as funções não ficam em `window`.
- `controle/`: o Painel Lucas. `controle/montar.py` gera o Painel trocando trechos exatos do `index.html`. Se um trecho mudar, a montagem falha: ajuste a lista `trocas` junto. `APP_PAINEL` liga o que é só do Painel.
- `controle/index.html` é **gerado**. Não edite; o GitHub o refaz depois de cada publicação.
- `radar/`: app de prospecção. `central_das_mei/`: robô fiscal em Python. `desktop/`, `mobile/`: programas do PC e do celular. `simulador/`, `extensao-pgmei/`, `assistente-ponte/`: peças avulsas.
- Dados no Supabase, em **produção**, com dados de clientes. Trate todo acesso como produção.

## Regras
- Juntar na `main` publica na hora para todos. Trabalhe em branch, com PR.
- Peça autorização para: juntar na `main`, mudar o banco, publicar função de servidor, apagar dados e enviar algo a cliente.
- Preserve o que já funciona. Não remova recurso sem o usuário pedir.
- O repositório é público: nada de senha, chave privada, dado de cliente ou descrição de falha de segurança aberta em arquivo, commit ou PR.
- Mudança visível ganha um item no início de `NOVIDADES`, no `index.html`.

## Verificar
`node .claude/equipe/verificar.js` monta o Painel, confere a sintaxe, abre as telas dos dois apps no computador e no celular e roda os testes. Opções: `--rapido` (sem navegador) e `--fotos=PASTA`. Não diga que algo está pronto sem rodar, e conte o que apareceu como PULADO.
