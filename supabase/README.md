# Servidor (Supabase) — camada central de IA

`functions/ia-central/` é a única porta de entrada da IA do Gestor e do Painel.
O app manda sempre o mesmo pedido; a função escolhe o provedor, pega a chave no
cofre, troca para o secundário se o principal falhar (quando ligado) e registra
consumo e histórico.

| Peça | Onde |
|---|---|
| Provedores (nome, tipo de integração, endereço, modelo, recursos, limite diário) | tabela `ia_provedores` |
| Provedor principal, secundário e troca automática (um por app: `gestor`, `controle`) | tabela `ia_config` |
| Histórico, consumo e erros | tabela `ia_requisicoes` |
| Chaves de API | Supabase Vault (`ia_chave_<id>`), só o service role lê |

As tabelas têm RLS ligado e nenhuma política: o navegador não lê nem grava nada
nelas direto. Tudo passa pela função, que confere o login e o papel (IA para
gestor, diretoria e dono; chaves e provedores só gestor e dono).

Tipos de integração (adaptadores):
- `anthropic` — Claude (API Messages, `x-api-key`)
- `meta` — Muse Spark pela Meta Model API (`https://api.meta.ai/v1/messages`, `Authorization: Bearer`)
- `openai` — qualquer API compatível com OpenAI (`/chat/completions`): OpenAI, Gemini, DeepSeek, Groq, OpenRouter…

Adicionar um provedor novo do tipo `openai` não exige mexer em código: é pela
tela **Menu › Inteligência artificial**. Um tipo de API diferente pede um
adaptador novo em `index.ts`.

Publicar:
```
supabase db push            # aplica migrations/20261214_ia_central.sql
supabase functions deploy ia-central --no-verify-jwt
```
(`--no-verify-jwt` porque a função confere a sessão por conta própria, igual às
funções `ia` e `muse`, que continuam no ar e podem ser apagadas depois.)
