// Ficha como o modelo do computador devolve, para os testes
export const ficha = (x = {}) => JSON.stringify({ a_leitura: 'Ana fala do assunto.', b_quem_recebe: 'nao_fala_de_pagamento', c_pagamento: 'nenhum', d_licenca: 'nao', e_licenca_assunto: 'nenhum', f_mencao: 'nao_cita', g_resolvido_ou_propaganda: false, h_prioridade: 'alta', i_certeza: 'alta', j_resumo: 'Cliente pede retorno.', k_providencia: 'Responder.', l_prazo: null, ...x });
export const ALVARA = { d_licenca: 'sim_da_empresa_do_cliente', e_licenca_assunto: 'bombeiros' };
export const HONORARIO = { b_quem_recebe: 'escritorio_de_contabilidade', c_pagamento: 'boleto_nao_recebido' };
