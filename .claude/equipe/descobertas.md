# Descobertas da equipe

Uma linha por descoberta técnica que serve de novo, com data. Quem escreve é o orquestrador.
O repositório é público: nada de dado de cliente, segredo ou falha de segurança ainda aberta.

- 22/12/2026: os apps abrem sem login em modo local quando se tira o bloco de script que define `window.claude`. `GT` e `GT_SENHA` nascem nesse bloco e precisam ser simulados. `.claude/equipe/verificar.js` já faz isso.
- 22/12/2026: `assistente-ponte/ponte.js` não chega ao Painel publicado (o caminho relativo aponta para dentro de `controle/`), e o `site.yml` também não copia a pasta. Efeito: a engrenagem "Configurar IA" da Muse não abre. Ainda não corrigido.
- 22/12/2026: corrigido o DAS que abria dentro do navegador e se perdia. Como e por quê: `conhecimento/pdf-no-navegador.md`. O defeito só aparece com janela; `verificar.js` usa `xvfb-run` para isso. Passa no Windows com Chrome e Edge; falta conferir com o PGMEI real.
- 22/12/2026: valor digitado em reais se lê com `rcVal` (aceita 1500.50, 1.500,50 e 1.500; vazio dá NaN). Não use `replace(/\./g,'')` direto. As importações de planilha ainda leem o texto "1.500" como 1,50.
- 22/12/2026: honorário do mês é por competência; "Recebido no mês" da Visão geral é por data de pagamento e soma outros serviços. São números diferentes de propósito.
- 22/12/2026: nas conversas na nuvem, as travas de `.claude/settings.json` não barraram um agente em dois testes. O `trava.js` funciona chamado à mão. Lá, use um agente editor por arquivo e confira o `git status`.
- 28/12/2026 · Painel: a camada `controle/experiencia.js` + `experiencia.css` + `textos.js` arruma as telas DEPOIS de cada `render()`, movendo os mesmos botões e campos (nunca recria). Tela nova do Gestor aparece sozinha no menu, em "Mais telas"; para dar lugar a ela, ajuste `CTL_MENU`, `CX_GUIA` e, se precisar limpar, `CX_TELA`. Se uma tela mudar, o console mostra "Painel, arrumação da tela".
- 28/12/2026 · Botão novo com `data-*` só funciona se o atributo estiver na lista do `closest('[data-…]')` do ouvinte. "Dados faltando" ficou sem resposta por isso.
