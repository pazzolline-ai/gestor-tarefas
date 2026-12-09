# Gestor de Tarefas — Novo Layout (protótipo)

Protótipo navegável do novo layout do Gestor de Tarefas da Londe & Rodrigues,
com tema escuro, painel "Hoje", Kanban, filtros rápidos e menu inferior no celular.

Para abrir: abra `index.html` no navegador (não precisa de servidor nem de build).

## Módulo Leads · Prospecção

Nova seção na barra lateral, com **5.798 empresas ativas de Anápolis-GO**,
extraídas da base pública do CNPJ (Receita Federal, out/2026), só empresas ativas:

| Segmento | Empresas |
| --- | --- |
| Salão de beleza | 2.383 |
| Restaurante | 1.099 |
| Oficina | 977 |
| Petshop | 446 |
| Farmácia | 313 |
| Padaria | 211 |
| Academia | 183 |
| Mercado / Supermercado | 151 |
| Hotel | 35 |

No total: 5.752 com telefone e 5.099 com e-mail. Os dados estão em
`assets/leads/*.json` e são carregados sob demanda ao trocar de segmento.

Cada empresa tem ficha com CNAE, capital social, início de atividade e situação,
além de botões de ligar e WhatsApp, busca por nome ou CNPJ, filtros "com telefone"
e "com e-mail", funil (Novo → Contatado → Negociando → Fechado/Perdido) e
exportação em CSV da lista filtrada.

Avisos honestos:

- Telefone e e-mail são os declarados no cadastro da Receita e podem estar
  desatualizados — confira antes de abordar.
- Neste protótipo, o andamento no funil fica só na sessão: ao fechar a página,
  volta ao início. No app original, isso passa a salvar de verdade.

## Relação com o app original

Este protótipo vive na pasta `novo-layout/` justamente para não mexer no app
original, que continua na raiz do repositório (`index.html` de ~1,3 MB,
pastas `desktop/`, `mobile/`, `controle/` e `central_das_mei/`). Quando o novo
layout for aprovado, o módulo de Leads deve ser portado para o código do app
original — não basta trocar o `index.html` da raiz por este protótipo.
