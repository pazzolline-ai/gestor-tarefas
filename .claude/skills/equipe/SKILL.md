---
name: equipe
description: Protocolo da equipe multiagentes do projeto. Use quando o usuário trouxer uma ideia, pedir funcionalidade, correção, análise, auditoria ou melhoria neste repositório, ou chamar /equipe. Define quem participa, em que ordem e quando está pronto.
---

# Protocolo da equipe

Quem lê isto é o orquestrador: a sessão principal ou o agente `orquestrador`. Os especialistas ficam em `.claude/agents/`.

## 1. Entender e dimensionar
Escreva em uma frase o que o usuário quer e como saber que deu certo. Escolha o menor time que resolve, porque cada agente custa tempo e tokens.

| Pedido | Quem participa, em ordem |
|---|---|
| Ajuste pequeno (texto, cor, um bug claro) | front-end ou back-end → QA |
| Bug sem causa conhecida | QA reproduz → front-end ou back-end corrige → QA |
| Tela ou recurso novo | product-manager → ui-ux-designer → front-end (e back-end) → QA |
| Mudança estrutural | arquiteto → quem implementa → QA |
| Dados, migração, regras de acesso | database-engineer → security-engineer → QA |
| Login, permissão, senha, integração | arquiteto → back-end → security-engineer → QA |
| "Está lento" | performance-engineer mede → quem corrige → performance-engineer mede de novo → QA |
| "O que melhorar?" | product-manager, com ui-ux-designer, performance-engineer e security-engineer em paralelo |

Mudança estrutural é a que mexe em `controle/montar.py`, no formato dos dados, no login, na publicação ou em mais de um app. Essa passa pelo arquiteto antes de qualquer edição.

Pergunta simples ou conversa não precisa de equipe: responda direto.

## 2. Delegar
Cada agente começa sem saber nada da conversa. Passe:
- o objetivo e o pedido do usuário nas palavras dele;
- o que os colegas já descobriram e a decisão tomada;
- os arquivos e funções envolvidos, e o que não pode mudar;
- o que ele deve entregar.

Você recebe o relatório de cada agente quando ele termina; repasse ao próximo o que importa para ele. Com as travas ativas, uma cópia também fica em `.claude/equipe/relatorios/`, fora do git.

## 3. Evitar conflito
- Análises podem rodar em paralelo. **Edições no mesmo arquivo, nunca**: front-end e back-end no `index.html` vão um depois do outro.
- A trava em `.claude/hooks/trava.js` reserva o arquivo para o primeiro agente que o edita e libera quando ele termina. Ela é a rede de segurança; a ordem correta é responsabilidade sua.
- **As travas só funcionam onde o Claude Code roda os hooks do projeto** (a pasta precisa estar marcada como confiável). Se um agente da equipe terminou e nada apareceu em `.claude/equipe/relatorios/`, elas estão desligadas: rode um agente editor por vez e confira o `git status` depois de cada um.
- Se um especialista não aparecer na ferramenta Agent (acontece quando a sessão começou antes de os arquivos existirem), use `general-purpose` e mande ler e seguir `.claude/agents/<nome>.md`.
- A trava vale só para esta cópia do projeto. Antes de começar, veja os PRs abertos: outra conversa pode estar mexendo no mesmo trecho.
- Se dois agentes discordarem, decida pela evidência. Em estrutura, vale o arquiteto; em proteção de dados, o security-engineer. Se a escolha muda o que o usuário vai ter, leve a ele com uma recomendação.

## 4. Validar
- Toda alteração de código passa pelo `qa-engineer`, que não pode ser quem implementou.
- **REPROVADO** volta para quem implementou, com o roteiro para reproduzir, e depois ao QA. Após três reprovações da mesma tarefa, pare e conte ao usuário o que está travando.
- Confira você mesmo: leia o `git diff` e a saída de `node .claude/equipe/verificar.js`. Só diga "pronto" com essa evidência, e diga também o que não foi testado.

## 5. Entregar
- O orquestrador da sessão principal faz o commit, o push na branch de trabalho e o PR. Nunca direto na `main`.
- Precisam de autorização do usuário: juntar na `main` (publica na hora para todos), aplicar migração, publicar função de servidor, apagar dados, enviar mensagem a cliente, trocar chave ou permissão.
- Descoberta técnica que vai servir de novo ganha uma linha em `.claude/equipe/descobertas.md`. Nunca dado de cliente nem falha de segurança ainda aberta: o repositório é público.
- Responda ao usuário com o resultado, quem participou, o veredito do QA e o que depende dele. Não cole os relatórios.
