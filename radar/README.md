# Radar de Clientes

App de celular que mostra as empresas em volta de você, guarda as escolhidas no funil do Gestor e abre o WhatsApp com a mensagem pronta.

**Abrir:** https://pazzolline-ai.github.io/gestor-tarefas/radar/ (mesmo login do Gestor). No celular, use "Adicionar à tela de início".

## Arquivos
| Arquivo | O que faz |
|---|---|
| `config.js` | Nome, endereço, telefone, cidade e banco. É o que muda para outro cliente. |
| `logica.js` | Regras: leitura do mapa, distância, mensagens, sequência de contato. |
| `radar.js` | Desenho do radar. |
| `app.js` | Telas, login e gravação. |
| `estilo.css`, `sw.js`, `manifest.webmanifest` | Visual e instalação no celular. |
| `vendor/supabase.js` | Única dependência (supabase-js 2.45.4), já incluída. |

Não precisa compilar. GPS e instalação só funcionam em endereço https ou localhost.

## Rodar no computador
`cd radar && python3 -m http.server 8080` e abra http://localhost:8080

## Testes
`node --test radar/testes/logica.test.js` (regras) e `python3 radar/testes/tela.test.py` (app inteiro no navegador, com banco e mapa simulados; precisa de `pip install playwright`).

## De onde vêm os dados
Empresas e endereços: OpenStreetMap (Overpass e Nominatim, grátis). E-mail, WhatsApp, redes e CNPJ: função `leads` do Supabase, a mesma do Gerador de leads. Contatos: tabela `docs`, coleção `leads`, com as regras de acesso do Gestor.

## Vender para outra empresa
Exige um banco próprio com as mesmas tabelas e a função `leads`. Troque `config.js` e, em `logica.js`, os textos de `PADROES`, que citam a Londe & Rodrigues.
