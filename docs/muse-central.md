# MUSE Central

Tela do Gestor e do Painel que lê as conversas escolhidas do WhatsApp e do Instagram e separa o que pede atenção: menções ao dono ou ao escritório, alvarás e pendências municipais, e honorários da contabilidade. O que a IA não sabe com certeza vai para "Em dúvida", para uma pessoa conferir.

Começa desligada. Nada é lido até a diretoria autorizar.

## Como funciona

1. **Leitura.** O programa do PC (`desktop/muse-coletor.js`) lê as notificações do WhatsApp que já está conectado nele pelo QR Code. Só lê: não envia, não responde e não marca como lida. O Instagram chega pelo aviso oficial da Meta (webhook).
2. **Fila.** A função `supabase/functions/muse-central` confere a sessão, descarta repetidas, esconde senhas reconhecidas e guarda no banco só as conversas autorizadas.
3. **Análise.** O programa do PC pega um lote por vez e pergunta ao Ollama do próprio computador (`desktop/muse-motor.js`). O modelo preenche uma ficha curta; quem decide o alerta a partir da ficha é o código (`local.js`).
4. **Alerta.** O servidor confere a resposta, procura o cliente no cadastro que já existe (telefone, grupo, nome) e grava. A tela se atualiza sozinha.

A MUSE da Meta pela internet também está pronta no código, mas é paga. Fica desligada e pede duas autorizações na tela.

## Instalar

Cada passo mexe em produção e precisa da autorização do dono.

1. **Exportar o banco.** O plano gratuito do Supabase não faz cópia automática.
2. **Banco:** aplicar `supabase/migrations/20261223120000_muse_central.sql`. Só cria tabelas e funções `muse_*`; não altera nem apaga o que existe. Pode rodar duas vezes.
3. **Função:** publicar `muse-central` com `--no-verify-jwt`. O aviso da Meta chega sem sessão; a sessão das telas é conferida dentro da função.
4. **Telas:** juntar o PR na `main`.
5. **Programa do PC:** gerar e instalar a versão 1.8.0.
6. **IA:** instalar o Ollama (https://ollama.com/download) e, em MUSE Central > Configurações > Inteligência, baixar o modelo (Qwen 3.5 de 4B, cerca de 3,3 GB, licença Apache 2.0) e clicar em Testar.
7. **Ligar**, no programa do PC, em MUSE Central:
   - Configurações > Inteligência: **Ligar neste computador** (a análise vem desligada);
   - Configurações > Leitura do WhatsApp: ler o aviso, autorizar e **Ligar leitura neste computador**;
   - Conversas: escolher quais serão lidas;
   - Configurações: ligar o módulo.

**Desfazer:** `supabase/reverter/20261223120000_muse_central.sql` remove só o que é da MUSE Central, com os alertas junto.

### Instagram

Exige conta profissional e um app no painel da Meta. Segredos no servidor: `IG_APP_SECRET`, `IG_VERIFY_TOKEN`, `IG_TOKEN` e `MUSE_CONTAS_OFICIAIS`. O endereço do webhook é o da função com `?canal=instagram`. A conta também precisa ser cadastrada no banco, em `muse_contas`, por `muse_config_salvar` com `conta_instagram`. Isso é feito por quem cuida do servidor; a tela só mostra o resultado. Sem isso, a tela mostra "Nenhuma conta conectada".

## Quem vê e por quanto tempo

- Vê a diretoria; os gestores, só se a diretoria liberar. Colaborador não vê.
- Honorário não vai para o histórico do cliente, e a tarefa criada a partir dele sai sem os detalhes, porque a equipe lê os dois.
- Mensagens e alertas vencem no prazo escolhido em Configurações. A limpeza roda todo dia às 3h17, pelo `pg_cron` do Supabase.
- Dá para excluir um alerta, uma conversa, uma empresa ou tudo. Fica registrado quem excluiu, sem o texto.

## Testar

| O quê | Comando |
|---|---|
| Função | `cd supabase/functions/muse-central && node --test testes/*.test.js` |
| Programa do PC | `cd desktop && node --test testes/*.test.js` |
| Banco (Postgres temporário) | `bash supabase/testes/muse_central.sh` |
| Função e banco juntos | `node supabase/testes/integracao.mjs` |
| Os 20 testes pedidos (mensagens inventadas; itens 1 a 14 com a IA real no Ollama, 15 a 20 com resposta pronta) | `node supabase/testes/vinte.mjs` |
| Acerto do modelo | `node supabase/functions/muse-central/testes/avaliar.mjs --ollama=MODELO` |
| Telas | `node .claude/equipe/verificar.js` |

