# Descobertas da equipe

Uma linha por descoberta técnica que serve de novo, com data. Quem escreve é o orquestrador.
O repositório é público: nada de dado de cliente, segredo ou falha de segurança ainda aberta.

- 22/12/2026: os apps abrem sem login em modo local quando se tira o bloco de script que define `window.claude`. `GT` e `GT_SENHA` nascem nesse bloco e precisam ser simulados. `.claude/equipe/verificar.js` já faz isso.
- 22/12/2026: `assistente-ponte/ponte.js` não chega ao Painel publicado (o caminho relativo aponta para dentro de `controle/`), e o `site.yml` também não copia a pasta. Efeito: a engrenagem "Configurar IA" da Muse não abre. Ainda não corrigido.
- 22/12/2026: no robô `central_das_mei`, o DAS que abre dentro do navegador não é capturado com Chromium recente (`dasmei/assistido.py`, linhas 219 a 222: chega o HTML do visualizador, não o PDF). O modo download funciona. `test_assistido.py` acusa isso, mas está fora do CI. Falta confirmar no Windows com o PGMEI real.
- 28/12/2026 · Painel: a camada `controle/experiencia.js` + `experiencia.css` + `textos.js` arruma as telas DEPOIS de cada `render()`, movendo os mesmos botões e campos (nunca recria). Tela nova do Gestor aparece sozinha no menu, em "Mais telas"; para dar lugar a ela, ajuste `CTL_MENU`, `CX_GUIA` e, se precisar limpar, `CX_TELA`. Se uma tela mudar, o console mostra "Painel, arrumação da tela".
- 28/12/2026 · Botão novo com `data-*` só funciona se o atributo estiver na lista do `closest('[data-…]')` do ouvinte. "Dados faltando" ficou sem resposta por isso.
- 30/12/2026 · Programa do PC: o Envio de boletos aparece dentro do Painel por um `WebContentsView` desenhado POR CIMA da página (`desktop/main.js`), e a página só informa a área (`bolMedir`, em `index.html`, pela ponte `desktop/ponte.js`). Nada do HTML consegue ficar na frente dele: por isso a área some quando algo cobre o `#bolArea`. Arquivo novo em `desktop/` precisa entrar em `build.files` do `package.json`, senão não vai no instalador.
