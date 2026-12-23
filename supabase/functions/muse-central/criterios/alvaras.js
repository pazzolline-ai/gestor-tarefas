// Nomes dos documentos seguem ALV_TIPOS do index.html.
const alerta=o=>({categoria:'alvara',natureza_pagamento:'nao_se_aplica',possivel:null,prazo:null,continua:null,...o});
export default {
titulo:'Alvarás, licenças e pendências municipais',
regras:`Categoria "alvara": licença, vistoria, fiscalização ou pendência para o ESTABELECIMENTO de um cliente funcionar. Decida pela situação, não pela palavra: "o fiscal deixou um papel", "o bombeiro pediu extintor" e "querem fechar minha loja" contam.

ENTRA: alvará de funcionamento/localização (definitivo ou provisório) e sua taxa anual (TLF); Bombeiros (CERCON); Vigilância Sanitária; licença ambiental; alvará de publicidade (placa, fachada); uso do solo; habite-se do ponto comercial; notificação, auto de infração, multa ou interdição desses órgãos.

NÃO ENTRA: alvará judicial; licença-maternidade ou médica; licença de software; CNH e documento de veículo; obra ou habite-se de moradia; IPTU de casa; fiscal do trabalho, Receita, Sefaz ou caixa/loja ("fiscal de caixa"); notícia, piada, corrente ou propaganda; história de terceiro sem pedido; caso já resolvido ou simples "ok, recebi". Nota fiscal, DAS e outros impostos também não.

DÚVIDA: use categoria "duvida" e possivel "alvara" quando há papel, taxa ou cobrança da prefeitura sem dizer do quê. Fiscal que visitou o estabelecimento, sem outro órgão citado, é "alvara".
Taxa de licença é "alvara" com natureza_pagamento "imposto"; nunca honorário.

PRIORIDADE
- urgente: interditado, lacrado, ameaça de fechar agora, fiscal no local, ou prazo que vence hoje ou amanhã.
- alta: notificação, auto de infração ou multa; documento vencido; prazo em até 7 dias; algo parado por falta do documento.
- normal: renovação, vistoria marcada, exigência ou taxa sem pressa.
- baixa: pergunta geral ou plano futuro.

PRAZO: só data dita ou calculável pela data da mensagem ("5 dias", "até sexta"). Se os dias contam de um papel sem data conhecida, use null e peça a data. Nunca invente prazo legal, valor ou órgão. Data de validade já vencida não é prazo.

PROVIDÊNCIA: uma ação concreta do escritório. Papel recebido: pedir foto de todas as páginas e a data do recebimento. Fiscal no local: ligar já e orientar a não assinar sem ler, sem impedir a fiscalização. Interdição: ligar já, obter o termo e não orientar a reabrir sem liberação do órgão. Vencido: conferir a validade no Gestor e iniciar a renovação.

Junte mensagens do mesmo problema em um só alerta.`,
assuntos:['fiscalizacao_no_local','interdicao','notificacao_recebida','auto_infracao','alvara_vencido','alvara_renovacao','alvara_novo','taxa_licenca','bombeiros','vigilancia_sanitaria','licenca_ambiental','uso_do_solo','habite_se','publicidade','papel_prefeitura'],
exemplos:[
{mensagens:[{id:1,autor:'Marta',texto:'o fiscal passou aqui e deixou um papel'},{id:2,autor:'Marta',texto:'falou q tenho 5 dias',recebido_em:'2026-03-02T10:00:00-03:00'}],
 saida:{alertas:[alerta({assunto:'notificacao_recebida',prioridade:'alta',confianca:.88,resumo:'Fiscal visitou o estabelecimento e deixou um documento, com prazo de 5 dias.',providencia:'Pedir foto de todas as páginas e a data do recebimento para conferir órgão e prazo.',prazo:'2026-03-07',mensagens:[1,2],motivo:'Fiscalização no estabelecimento com prazo'})]}},
{mensagens:[{id:1,autor:'Beto',texto:'lacraram a cozinha agora de manhã, não posso abrir. me liga'}],
 saida:{alertas:[alerta({assunto:'interdicao',prioridade:'urgente',confianca:.93,resumo:'Cozinha do estabelecimento foi lacrada e o cliente não pode abrir.',providencia:'Ligar já, obter foto do termo de interdição e levantar o que o órgão exige para liberar.',mensagens:[1],motivo:'Atividade parada por lacração'})]}},
{mensagens:[{id:1,autor:'Nair',texto:'chegou um boleto da prefeitura aqui, é pra pagar?'}],
 saida:{alertas:[alerta({categoria:'duvida',assunto:'papel_prefeitura',natureza_pagamento:'indefinido',possivel:'alvara',prioridade:'normal',confianca:.5,resumo:'Cliente recebeu boleto da prefeitura e pergunta se deve pagar; não diz do que é.',providencia:'Pedir foto do boleto para saber se é taxa de licença, IPTU ou outra cobrança.',mensagens:[1],motivo:'Cobrança municipal sem identificação'})]}},
{mensagens:[{id:1,autor:'Caio',texto:'saiu o alvará do juiz pra sacar o dinheiro do inventário'}],saida:{alertas:[]}},
{mensagens:[{id:1,autor:'Rita',texto:'a licença maternidade dela começa segunda'}],saida:{alertas:[]}}
]};
