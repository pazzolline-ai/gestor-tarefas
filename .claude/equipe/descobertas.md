# Descobertas da equipe

Uma linha por descoberta técnica que serve de novo, com data. Quem escreve é o orquestrador.
O repositório é público: nada de dado de cliente, segredo ou falha de segurança ainda aberta.

- 22/12/2026: os apps abrem sem login em modo local quando se tira o bloco de script que define `window.claude`. `GT` e `GT_SENHA` nascem nesse bloco e precisam ser simulados. `.claude/equipe/verificar.js` já faz isso.
- 22/12/2026: `assistente-ponte/ponte.js` não chega ao Painel publicado (o caminho relativo aponta para dentro de `controle/`), e o `site.yml` também não copia a pasta. Efeito: a engrenagem "Configurar IA" da Muse não abre. Ainda não corrigido.
- 22/12/2026: no robô `central_das_mei`, o DAS que abre dentro do navegador não é capturado com Chromium recente (`dasmei/assistido.py`, linhas 219 a 222: chega o HTML do visualizador, não o PDF). O modo download funciona. `test_assistido.py` acusa isso, mas está fora do CI. Falta confirmar no Windows com o PGMEI real.
- 23/12/2026: o Ollama devolve os campos de um esquema JSON em ordem alfabética, não na ordem escrita. Para o modelo ler antes de decidir, os nomes levam prefixo (`a_leitura`, `b_quem_recebe`...). Modelo pequeno acerta mais preenchendo uma ficha curta, com o código montando a decisão (`supabase/functions/muse-central/local.js`). Nas 93 mensagens de exemplo, `qwen3.5:2b` acertou 47 e `qwen3.5:4b`, 78 na mesma máquina.
