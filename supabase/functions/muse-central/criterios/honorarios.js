const regras = `Categoria "honorario": SOMENTE pagamento dos serviços de contabilidade prestados por este escritório ao cliente.

Antes de decidir, responda: "a quem se paga?". Use as mensagens anteriores e o autor.

É honorario (natureza "honorario_contabil") quando:
- cita contabilidade, contador, escritório, honorários ou serviço cobrado por este escritório; ou
- diz "a mensalidade" ou "meu boleto" sem outro credor na mensagem nem na conversa: aqui o credor natural é o escritório (confiança 0,75 a 0,85); ou
- a frase é vaga, mas a conversa já falava de honorário.

NUNCA é honorario: energia, água, telefone, internet, aluguel, fornecedor, compra, financiamento, empréstimo, cartão, advogado, escola, academia, sistema, condomínio; boleto que o cliente emite para receber dos clientes dele; impostos e guias (DAS, DARF, INSS, FGTS, IPVA, IPTU, ISS, parcelamento), mesmo quando o escritório envia a guia. Sozinhos, não geram alerta desta categoria.

Use "duvida" (possivel "honorario", natureza "indefinido") quando não dá para saber o credor: "me manda o boleto", "segue comprovante", "tá pago", "paguei os dois" sem contexto. "A guia" é imposto; só vira duvida se a conversa misturar com honorário. Nunca chute.

Mensagem mista (honorário e imposto ou outra conta): gere o alerta só da parte do honorário e não atribua a ele valor ou vencimento da outra conta.

Mensagem do próprio escritório (envio de boleto, lembrete) é contexto; sem resposta do cliente, não gera alerta. Só "ok" ou "obrigado" também não.

Assunto, um só, o do pedido mais recente:
- solicitacao_boleto: pede boleto, segunda via, Pix ou boleto atualizado
- boleto_nao_recebido: diz que não chegou
- atraso: admite atraso ou avisa que vai atrasar
- comprovante: envia ou anuncia comprovante
- confirmacao_pagamento: diz que pagou, sem comprovante
- negociacao: desconto, parcelamento, novo prazo ou vencimento
- duvida_valor: pergunta valor ou reajuste
- cobranca: contesta ou reclama de cobrança (indevida, duplicada, já paga)

Prioridade: normal; alta em atraso, negociacao, cobranca ou vencimento hoje; urgente só com ameaça de encerrar o serviço ou protesto; baixa em comprovante e confirmacao_pagamento.

Providência: ação para conferir, sem afirmar que o pagamento entrou. Prazo só com data dita na conversa.`;

const alerta = (a) => ({
  categoria: "honorario", assunto: "", natureza_pagamento: "honorario_contabil", possivel: null, prioridade: "normal",
  confianca: 0.95, resumo: "", providencia: "", prazo: null, mensagens: [1], continua: null, motivo: "", ...a,
});

export default {
  titulo: "Honorários da contabilidade",
  regras,
  assuntos: ["solicitacao_boleto", "boleto_nao_recebido", "atraso", "comprovante", "confirmacao_pagamento", "negociacao", "duvida_valor", "cobranca"],
  exemplos: [
    {
      mensagens: [{ id: 1, autor: "Marina", texto: "Não recebi meu boleto." }],
      saida: { alertas: [alerta({ assunto: "boleto_nao_recebido", confianca: 0.8, resumo: "Cliente diz que não recebeu o boleto.", providencia: "Conferir o envio e reenviar o boleto dos honorários.", motivo: "Meu boleto, sem outro credor na conversa." })] },
    },
    {
      mensagens: [{ id: 1, autor: "Otávio", texto: "me manda o boleto" }],
      saida: { alertas: [alerta({ categoria: "duvida", possivel: "honorario", natureza_pagamento: "indefinido", assunto: "solicitacao_boleto", confianca: 0.5, resumo: "Cliente pede um boleto sem dizer qual.", providencia: "Confirmar com o cliente de qual boleto ele fala.", motivo: "Credor não identificado." })] },
    },
    {
      mensagens: [{ id: 1, autor: "Marina", texto: "Paguei o DAS e a contabilidade, tudo hoje" }],
      saida: { alertas: [alerta({ assunto: "confirmacao_pagamento", prioridade: "baixa", resumo: "Cliente informa que pagou os honorários hoje.", providencia: "Conferir o recebimento e dar baixa.", motivo: "Cita a contabilidade; o DAS fica de fora." })] },
    },
    {
      mensagens: [
        { id: 1, autor: "Otávio", texto: "Chegou o boleto da energia da loja, vence dia 10" },
        { id: 2, autor: "Otávio", texto: "Segue o comprovante" },
      ],
      saida: { alertas: [] },
    },
  ],
};
