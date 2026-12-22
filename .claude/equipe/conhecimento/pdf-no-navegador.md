# Capturar PDF que abre dentro do navegador (Playwright)

22/12/2026, `pesquisador`, `back-end` e `qa-engineer`. Usado em `central_das_mei/dasmei/assistido.py`.

Com janela, o Chrome entrega o HTML do visualizador no lugar do PDF. Comparação em 7 situações (mesma aba, nova aba, POST, `window.open`, iframe, blob), servidor local, Chrome for Testing 159:

| Opção | PDF obtido | Observação |
|---|---|---|
| `response.body()` | 1/7 | era o que o robô usava |
| **CDP `Fetch` na sessão do navegador** | **7/7** | escolhida; o pedido continua um só e sai do navegador |
| CDP por página | 4/7 | perde as abas novas |
| Preferência no perfil | 6/7 | falha em iframe |
| `route.fetch` | 6/7 | cabeçalhos mudam |

- Toda resposta pausada tem de ser liberada, senão a página trava.
- `Fetch.continueResponse` é experimental ([Fetch.pdl](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/domains/Fetch.pdl)).
- A política [RemoteDebuggingAllowed](https://learn.microsoft.com/en-ie/deployedge/microsoft-edge-browser-policies/remotedebuggingallowed), se desligada na máquina, deve impedir a sessão inteira.
- Testado também no Windows com Chrome e Edge instalados, contra site simulado (`.github/workflows/teste-robo.yml`). Não testado: o PGMEI real.
