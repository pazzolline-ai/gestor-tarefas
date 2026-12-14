# Ponte do Assistente — Gestor de Tarefas (Gestão Lucas)

## O que é

O botão **Assistente** do Gestão Lucas já existe, mas hoje ele só funciona
dentro do Claude. Esta ponte faz ele funcionar **sem abrir o Claude**, no
aplicativo do PC, no celular e na web.

## O que NÃO é

- **O Muse não roda dentro do aplicativo.** Não existe API ou SDK público
  do Muse para embutir. O Muse mantém o cérebro do Assistente — o prompt,
  as regras da firma e as ações (criar tarefa, lançar honorário, buscar no
  Drive) — através do GitHub. As respostas ao vivo vêm do provedor que
  você escolher abaixo.
- Nenhuma chave, token ou senha vai para o repositório. A chave fica só no
  seu aparelho (no navegador) ou no servidor local, se você usar a ponte.

## Como funciona

1. O Assistente continua tentando primeiro o Claude, depois o `GT.ia`
   (Supabase), como hoje. Só se nenhum dos dois estiver disponível ele usa
   a ponte.
2. A ponte fala com um destes provedores, que você escolhe na engrenagem
   (⚙️) dentro do painel do Assistente:
   - **Ollama local (grátis, sem chave)** — padrão. A IA roda no seu PC.
   - **Anthropic** — usa a sua chave do Claude.
   - **OpenAI / compatível** — usa a sua chave e URL.
   - **Ponte local** — servidor `node` desta pasta; a chave fica no
     servidor em vez de ficar no navegador.

## Caminho grátis no Windows (Ollama)

1. Baixe e instale o Ollama em https://ollama.com/download/windows
2. Abra o Prompt de Comando e rode:
   ```
   ollama pull llama3.1
   ```
   (é o download do modelo, uma vez só; pode demorar alguns minutos)
3. Deixe o Ollama rodando (ele abre um ícone na bandeja do Windows).
4. Abra o Gestão Lucas, clique em **Assistente** e depois na engrenagem ⚙️.
   Deixe **Ollama local**, endereço `http://localhost:11434`,
   modelo `llama3.1`. Clique em **Testar conexão** — tem que responder
   "Funcionou!".
5. Pronto. Pergunte, por exemplo: *"Quem está com honorário atrasado?"*

> Dica: no PC fraco o Ollama pode ser lento na primeira resposta. Modelos
> menores (ex.: `llama3.1:8b` ou `qwen2.5:7b`) respondem mais rápido. É só
> trocar o nome do modelo na engrenagem — depois de baixar com
> `ollama pull <nome>`.

## Com chave do Claude (Anthropic)

1. Pegue a sua chave em https://console.anthropic.com (API Keys).
2. No Assistente, na engrenagem ⚙️, escolha **Anthropic**, cole a chave no
   campo "Chave da API" e confirme o modelo (padrão `claude-sonnet-4-5`).
3. Clique em **Testar conexão**.

## Com chave OpenAI ou compatível

O mesmo caminho: escolha **OpenAI / compatível**, cole a URL base
(padrão `https://api.openai.com/v1`), o modelo (padrão `gpt-4o-mini`) e
a chave. Funciona também com provedores compatíveis com a API da OpenAI.

## Ponte local (opcional, chave no servidor)

Se preferir não deixar a chave no navegador:

1. Instale o Node.js em https://nodejs.org (versão 18 ou mais nova).
2. Nesta pasta, rode:
   ```
   node server.js
   ```
   Para usar chave no servidor, rode antes (no mesmo Prompt):
   ```
   set ANTHROPIC_API_KEY=sua-chave
   node server.js
   ```
3. No Assistente, na engrenagem ⚙️, escolha **Ponte local** e confirme
   `http://localhost:8787`. Teste com `http://localhost:8787/health`
   no navegador — tem que mostrar `{"ok":true}`.
4. O servidor é só para o seu computador. Não exponha a porta 8787 na
   internet.

## O que mudou no código

- `assistente-ponte/ponte.js` (novo): adaptador independente de provedor +
  tela de configurações dentro do painel do Assistente. Configuração salva
  só em `localStorage` (`cs.iaPonte`).
- `assistente-ponte/server.js` (novo): servidor local opcional, só com
  recursos nativos do Node.
- `index.html` (3 trechos pequenos, sem mudar o resto):
  1. `<script src="assistente-ponte/ponte.js"></script>` antes do script
     principal;
  2. em `asAbrir()`, depois da linha do `GT.ia`:
     `if(!AS.sample&&window.ASPonte&&ASPonte.sample)AS.sample=ASPonte.sample();`
  3. em `asPainel()`, botão ⚙️ no cabeçalho e o clique que abre as
     configurações.
- Nada do comportamento atual foi removido: Claude primeiro, `GT.ia`
  depois, todas as ações, Drive e voz continuam iguais.

## Problemas comuns

| Sintoma | O que fazer |
|---|---|
| "Ollama respondeu com erro" / não conecta | Veja se o Ollama está aberto na bandeja do Windows; rode `ollama list` para ver se o modelo está instalado; se não estiver, `ollama pull llama3.1`. |
| Resposta lenta na primeira pergunta | Normal: o modelo está carregando. As próximas são mais rápidas. |
| "Falta a chave da API" | Escolheu Anthropic/OpenAI sem colar a chave. Cole na engrenagem ⚙️ e salve. |
| "A IA respondeu fora do formato" | O modelo respondeu sem o JSON esperado. Tente de novo; modelos pequenos às vezes falham — troque por um modelo maior. |
| No celular, Ollama não funciona | O Ollama roda no PC. No celular, use Anthropic/OpenAI ou a ponte local com o PC ligado. |
| "CORS" no console do navegador | O provedor bloqueou a chamada direta do navegador. Use a **Ponte local** (`node server.js`) nesse caso. |
| Assistente continua dizendo "Abra pelo Claude" | A ponte não foi carregada: confira se o arquivo `assistente-ponte/ponte.js` foi publicado junto e se o `<script>` foi adicionado no `index.html`. |
