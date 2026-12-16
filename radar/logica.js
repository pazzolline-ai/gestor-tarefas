/* Regras do Radar: sem tela e sem rede, para poder testar sozinho (node testes/logica.test.js). */
(function (raiz) {
  'use strict';

  const NICHOS = [
    ['comida', 'Alimentação', '#FFB23E'], ['saude', 'Saúde', '#4CC3FF'], ['beleza', 'Beleza', '#FF7AB6'],
    ['moda', 'Moda', '#C58BFF'], ['mercado', 'Mercados', '#7ED957'], ['auto', 'Automotivo', '#FF6B5E'],
    ['casa', 'Casa e obra', '#E0A96D'], ['servicos', 'Serviços', '#8FA2FF'], ['educacao', 'Educação', '#39D3B4'],
    ['fitness', 'Academias', '#E8E05A'], ['pet', 'Pet', '#F59BEA'], ['hotel', 'Hospedagem', '#5FD0E0'], ['outros', 'Outros', '#A7A9B4']
  ].map(([id, nome, cor]) => ({ id, nome, cor }));

  const TIPOS = {
    restaurant: ['comida', 'Restaurante'], fast_food: ['comida', 'Lanchonete'], cafe: ['comida', 'Cafeteria'], bar: ['comida', 'Bar'], pub: ['comida', 'Bar'],
    ice_cream: ['comida', 'Sorveteria'], food_court: ['comida', 'Praça de alimentação'], bakery: ['comida', 'Padaria'], pastry: ['comida', 'Confeitaria'], confectionery: ['comida', 'Doceria'],
    clinic: ['saude', 'Clínica'], dentist: ['saude', 'Dentista'], doctors: ['saude', 'Consultório médico'], doctor: ['saude', 'Consultório médico'], pharmacy: ['saude', 'Farmácia'], optician: ['saude', 'Ótica'], physiotherapist: ['saude', 'Fisioterapia'], laboratory: ['saude', 'Laboratório'], psychotherapist: ['saude', 'Psicologia'], hospital: ['saude', 'Hospital'], medical_supply: ['saude', 'Produtos médicos'],
    hairdresser: ['beleza', 'Salão ou barbearia'], beauty: ['beleza', 'Estética'], cosmetics: ['beleza', 'Cosméticos'], perfumery: ['beleza', 'Perfumaria'], tattoo: ['beleza', 'Estúdio de tatuagem'], massage: ['beleza', 'Massagem'],
    clothes: ['moda', 'Loja de roupas'], shoes: ['moda', 'Calçados'], boutique: ['moda', 'Boutique'], jewelry: ['moda', 'Joalheria'], bag: ['moda', 'Bolsas e acessórios'], fashion_accessories: ['moda', 'Acessórios'], tailor: ['moda', 'Costura e ajustes'], fabric: ['moda', 'Tecidos'],
    supermarket: ['mercado', 'Supermercado'], convenience: ['mercado', 'Conveniência'], greengrocer: ['mercado', 'Hortifrúti'], butcher: ['mercado', 'Açougue'], beverages: ['mercado', 'Distribuidora de bebidas'], alcohol: ['mercado', 'Bebidas'], wholesale: ['mercado', 'Atacado'], variety_store: ['mercado', 'Variedades'],
    car_repair: ['auto', 'Oficina'], car_parts: ['auto', 'Autopeças'], tyres: ['auto', 'Pneus'], car: ['auto', 'Veículos'], motorcycle: ['auto', 'Motos'], motorcycle_repair: ['auto', 'Oficina de motos'], car_wash: ['auto', 'Lava a jato'], fuel: ['auto', 'Posto de combustível'], car_rental: ['auto', 'Locadora de veículos'],
    hardware: ['casa', 'Ferragens'], doityourself: ['casa', 'Materiais de construção'], paint: ['casa', 'Tintas'], trade: ['casa', 'Materiais de construção'], furniture: ['casa', 'Móveis'], electrical: ['casa', 'Material elétrico'], glaziery: ['casa', 'Vidraçaria'], carpenter: ['casa', 'Marcenaria'], metal_construction: ['casa', 'Serralheria'], electrician: ['casa', 'Eletricista'], plumber: ['casa', 'Encanador'], houseware: ['casa', 'Utilidades'], interior_decoration: ['casa', 'Decoração'], appliance: ['casa', 'Eletrodomésticos'],
    lawyer: ['servicos', 'Advocacia'], estate_agent: ['servicos', 'Imobiliária'], insurance: ['servicos', 'Seguros'], company: ['servicos', 'Empresa'], it: ['servicos', 'Tecnologia'], architect: ['servicos', 'Arquitetura'], engineer: ['servicos', 'Engenharia'], advertising_agency: ['servicos', 'Publicidade'], travel_agency: ['servicos', 'Agência de viagens'], copyshop: ['servicos', 'Gráfica rápida'], printer: ['servicos', 'Gráfica'], laundry: ['servicos', 'Lavanderia'], dry_cleaning: ['servicos', 'Lavanderia'], photographer: ['servicos', 'Fotografia'], photo: ['servicos', 'Fotografia'], coworking: ['servicos', 'Coworking'], funeral_directors: ['servicos', 'Funerária'], logistics: ['servicos', 'Logística'], mobile_phone: ['servicos', 'Celulares'], computer: ['servicos', 'Informática'], electronics: ['servicos', 'Eletrônicos'], events_venue: ['servicos', 'Espaço de eventos'],
    school: ['educacao', 'Escola'], kindergarten: ['educacao', 'Educação infantil'], language_school: ['educacao', 'Escola de idiomas'], driving_school: ['educacao', 'Autoescola'], music_school: ['educacao', 'Escola de música'], college: ['educacao', 'Faculdade'], prep_school: ['educacao', 'Cursinho'], educational_institution: ['educacao', 'Ensino'], books: ['educacao', 'Livraria'], stationery: ['educacao', 'Papelaria'],
    fitness_centre: ['fitness', 'Academia'], sports_centre: ['fitness', 'Centro esportivo'], dance: ['fitness', 'Dança'], sports: ['fitness', 'Artigos esportivos'],
    pet: ['pet', 'Pet shop'], veterinary: ['pet', 'Veterinária'], pet_grooming: ['pet', 'Banho e tosa'], agrarian: ['pet', 'Agropecuária'],
    hotel: ['hotel', 'Hotel'], motel: ['hotel', 'Motel'], guest_house: ['hotel', 'Pousada'], hostel: ['hotel', 'Hostel'],
    florist: ['outros', 'Floricultura'], gift: ['outros', 'Presentes'], toys: ['outros', 'Brinquedos'], mall: ['outros', 'Shopping']
  };
  // Não são clientes em potencial: órgãos públicos, associações e concorrentes.
  const FORA = new Set(['government', 'ngo', 'political_party', 'association', 'religion', 'diplomatic', 'union', 'accountant', 'tax_advisor', 'vacant', 'yes_vacant']);

  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const num = s => String(s || '').replace(/\D/g, '');
  const pad = n => String(n).padStart(2, '0');
  const isoD = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  function addD(iso, n) { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoD(d); }

  /* ---------- telefone ---------- */
  function limpaFone(x) { let n = num(x).replace(/^0+/, ''); if (n.startsWith('55') && n.length >= 12) n = n.slice(2); return n.length === 10 || n.length === 11 ? n : ''; }
  function fones(bruto) { return String(bruto || '').split(/[;,/]|\s{2,}/).map(limpaFone).filter(Boolean); }
  const ehCelular = n => n.length === 11 && n[2] === '9';
  function melhorFone(bruto) { const l = fones(bruto); return l.find(ehCelular) || l[0] || ''; }
  function fmtFone(n) { n = limpaFone(n) || num(n); return n.length === 11 ? `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}` : n.length === 10 ? `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}` : n; }
  function linkWhats(fone, txt) { const n = limpaFone(fone); return n ? `https://wa.me/55${n}${txt ? '?text=' + encodeURIComponent(txt) : ''}` : ''; }

  /* ---------- geografia ---------- */
  const rad = g => g * Math.PI / 180;
  function distancia(a, b) { const R = 6371000, dl = rad(b.lat - a.lat), dg = rad(b.lon - a.lon); const h = Math.sin(dl / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dg / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
  // 0 = norte, cresce no sentido horário
  function direcao(a, b) { const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat)), x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon)); return (Math.atan2(y, x) + 2 * Math.PI) % (2 * Math.PI); }
  function fmtDist(m) { return m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1).replace('.', ',').replace(',0', '')} km`; }

  /* ---------- OpenStreetMap ---------- */
  function consulta(c, raio) {
    const a = `(around:${Math.round(raio)},${(+c.lat).toFixed(6)},${(+c.lon).toFixed(6)})`;
    const am = 'restaurant|fast_food|cafe|bar|pub|ice_cream|food_court|clinic|dentist|doctors|pharmacy|veterinary|hospital|car_wash|car_rental|fuel|school|kindergarten|language_school|driving_school|music_school|college|prep_school|events_venue|coworking_space';
    return `[out:json][timeout:25];(nwr${a}["shop"]["name"];nwr${a}["office"]["name"];nwr${a}["craft"]["name"];nwr${a}["healthcare"]["name"];nwr${a}["amenity"~"^(${am})$"]["name"];nwr${a}["leisure"~"^(fitness_centre|sports_centre|dance)$"]["name"];nwr${a}["tourism"~"^(hotel|motel|guest_house|hostel)$"]["name"];);out center tags 1200;`;
  }
  function classifica(t) {
    for (const k of ['shop', 'amenity', 'healthcare', 'craft', 'leisure', 'tourism', 'office']) if (t[k] && TIPOS[t[k]]) return { nicho: TIPOS[t[k]][0], tipo: TIPOS[t[k]][1] };
    if (t.healthcare) return { nicho: 'saude', tipo: 'Saúde' };
    if (t.office) return { nicho: 'servicos', tipo: 'Escritório' };
    if (t.craft) return { nicho: 'servicos', tipo: 'Prestador de serviço' };
    return { nicho: 'outros', tipo: t.shop ? 'Loja' : 'Comércio' };
  }
  function leEmpresas(json, centro, raio) {
    const out = [];
    for (const e of (json && json.elements) || []) {
      const t = e.tags || {}, lat = e.lat != null ? e.lat : e.center && e.center.lat, lon = e.lon != null ? e.lon : e.center && e.center.lon;
      const nome = (t.name || '').trim();
      if (!nome || lat == null || lon == null) continue;
      if (FORA.has(t.office) || FORA.has(t.shop) || t['disused:shop'] || t['operator:type'] === 'public' || t['operator:type'] === 'government') continue;
      const p = { lat, lon }, dist = distancia(centro, p);
      if (dist > raio * 1.02) continue;
      const brutos = [t['contact:whatsapp'], t['contact:mobile'], t.mobile, t.phone, t['contact:phone']].filter(Boolean).join(';');
      const igual = out.find(x => norm(x.nome) === norm(nome) && distancia(x, p) < 60);
      const x = Object.assign({
        id: 'osm' + (e.type || 'n')[0] + e.id, nome, lat, lon, dist, ang: direcao(centro, p), fone: melhorFone(brutos),
        site: t.website || t['contact:website'] || t['contact:instagram'] || t['contact:facebook'] || '', email: t.email || t['contact:email'] || '',
        end: [[t['addr:street'], t['addr:housenumber']].filter(Boolean).join(', '), t['addr:suburb'] || t['addr:neighbourhood']].filter(Boolean).join(' – '),
        horario: t.opening_hours || ''
      }, classifica(t));
      if (igual) { for (const k of ['fone', 'site', 'email', 'end', 'horario']) if (!igual[k]) igual[k] = x[k]; continue; }
      out.push(x);
    }
    return out.sort((a, b) => a.dist - b.dist);
  }

  /* ---------- situação da empresa em relação ao funil ---------- */
  const chave = (nome, tel) => [norm(nome).replace(/[^a-z0-9]/g, ''), num(tel).slice(-11)];
  function indice(leads, empresas, descartados) {
    const ix = { lead: new Map(), leadT: new Map(), leadO: new Map(), cli: new Set(), cliT: new Set(), desc: new Set(), descT: new Set() };
    leads.forEach(l => { const [n, t] = chave(l.nome, limpaFone(l.telefone)); if (n) ix.lead.set(n, l.id); if (t) ix.leadT.set(t, l.id); if (l.origemId) ix.leadO.set(l.origemId, l.id); });
    empresas.forEach(e => { [e.razao, e.fantasia].forEach(x => { const n = chave(x)[0]; if (n) ix.cli.add(n); }); [e.telefone, e.whatsapp].forEach(x => fones(x).forEach(f => ix.cliT.add(f))); });
    descartados.forEach(d => { if (d.n) ix.desc.add(d.n); if (d.t) ix.descT.add(d.t); });
    return ix;
  }
  function situacao(x, ix) {
    const [n, t] = chave(x.nome, x.fone);
    if (ix.cli.has(n) || (t && ix.cliT.has(t))) return { k: 'cliente' };
    const id = ix.leadO.get(x.id) || (t && ix.leadT.get(t)) || (!t && ix.lead.get(n)) || ix.lead.get(n);
    if (id) return { k: 'funil', id };
    if (ix.desc.has(n) || (t && ix.descT.has(t))) return { k: 'descartado' };
    return { k: 'novo' };
  }

  /* ---------- mensagens do bot (mesmos modelos do Gestor) ---------- */
  const ETAPAS = [['novo', 'Novo contato', '#8FA2FF'], ['qualif', 'Qualificação', '#4CC3FF'], ['proposta', 'Proposta enviada', '#FFB23E'], ['negoc', 'Negociação', '#C58BFF'], ['ganho', 'Fechado', '#4ADE80'], ['perdido', 'Perdido', '#FF6B5E']];
  const PADROES = [
    { id: 'ab1', tipo: 'abordagem', nome: '1º contato – comércio local', txt: '[[Oi|Olá|Bom dia]], {nome}! [[Tudo bem?|Como vai?]] Aqui é o Lucas, da Londe & Rodrigues Assessoria Contábil, aqui em Anápolis ({endereco}).\n[[Vi o seu negócio|Conheci o trabalho de vocês]] e queria saber: hoje vocês estão satisfeitos com a contabilidade? A gente cuida de impostos, folha, alvarás e abertura, com atendimento rápido pelo WhatsApp.\nPosso te mandar uma proposta sem compromisso?' },
    { id: 'ab2', tipo: 'abordagem', nome: '1º contato – empresa recém-aberta', txt: '[[Oi|Olá]], {nome}! [[Parabéns pela empresa nova!|Vi que vocês abriram a empresa recentemente, parabéns!]] 🎉\nSou da Londe & Rodrigues Assessoria Contábil ({endereco}). Nesse começo é comum surgir dúvida sobre alvará, Simples Nacional e emissão de nota. Se quiser, faço uma conversa rápida e gratuita para deixar tudo certo desde o início.' },
    { id: 'ab3', tipo: 'abordagem', nome: '1º contato – clínicas e saúde', txt: '[[Olá|Oi]], {nome}! Aqui é da Londe & Rodrigues Assessoria Contábil.\nAtendemos várias clínicas e consultórios aqui em Anápolis e ajudamos a [[pagar menos imposto de forma legal|reduzir a carga tributária]] (Fator R, equiparação hospitalar, alvará sanitário e CERCON em dia).\nPosso fazer um diagnóstico gratuito do seu caso?' },
    { id: 'ab4', tipo: 'abordagem', nome: '2º toque (3 dias depois)', txt: '[[Oi|Olá]], {nome}! Passando só para retomar a mensagem de [[outro dia|alguns dias atrás]]. Se fizer sentido, te mando uma proposta rapidinho. Se não for o momento, sem problema! 🙂' },
    { id: 'ab5', tipo: 'abordagem', nome: 'Último toque (7 dias depois)', txt: '{nome}, essa é minha última mensagem para não te incomodar. Fica nosso contato para quando precisar: {telefone} · {endereco}. [[Sucesso aí!|Um abraço!]]' },
    { id: 'recep', nome: 'Recepção', txt: 'Olá, {nome}! Aqui é da Londe & Rodrigues Assessoria Contábil. Obrigado pelo contato! 😊\nPara te atender melhor, me conta: você já tem empresa aberta ou quer abrir uma?' },
    { id: 'end', nome: 'Endereço e horário', txt: 'Nosso escritório fica na {endereco}.\nAtendemos de segunda a sexta, das 8h às 18h.\nLocalização: {mapa}\nTelefones: {telefone}' },
    { id: 'abert', nome: 'Abertura de empresa', txt: 'Para abrir sua empresa, {nome}, precisamos de:\n• RG e CPF dos sócios\n• Comprovante de endereço dos sócios e do local da empresa\n• IPTU do imóvel (inscrição imobiliária)\n• Atividades que vai exercer e capital social\nCom isso em mãos, a gente cuida de tudo: CNPJ, inscrições e alvarás. Quer agendar uma conversa aqui no escritório ({endereco})?' },
    { id: 'prop', nome: 'Follow-up da proposta', txt: 'Oi, {nome}! Tudo bem? Passando para saber se conseguiu ver a nossa proposta. Fico à disposição para tirar qualquer dúvida ou ajustar os serviços.' },
    { id: 'troca', nome: 'Troca de contador', txt: 'Que bom, {nome}! A troca de contador é simples e a gente cuida de tudo com o escritório atual. Me envia o CNPJ da empresa que eu já preparo uma proposta para você.' }
  ];
  // Junta os modelos padrão com os que foram editados no Gestor (documento _agentes)
  function modelos(doc) {
    const salvos = (doc && doc.lista) || [], rem = (doc && doc.removidos) || [], ids = new Set(salvos.map(a => a.id));
    const tipoDe = new Map(PADROES.map(a => [a.id, a.tipo || 'atend']));
    return PADROES.filter(a => !ids.has(a.id) && !rem.includes(a.id) && (a.tipo === 'abordagem' || !salvos.length)).concat(salvos.map(a => Object.assign({ tipo: tipoDe.get(a.id) }, a))).map(a => Object.assign({ tipo: 'atend' }, a));
  }
  function escreve(tpl, l, cfg, sorteio) {
    const rnd = sorteio || Math.random;
    const nome = l.contato ? String(l.contato).trim().split(/\s+/)[0] : (String(l.nome || '').trim() || 'tudo bem');
    const v = { nome, empresa: l.nome || '', endereco: cfg.endereco, telefone: cfg.telefone, mapa: cfg.mapa };
    return String(tpl || '').replace(/\[\[([^\]]+)\]\]/g, (m, o) => { const p = o.split('|'); return p[Math.floor(rnd() * p.length)]; }).replace(/\{(nome|empresa|endereco|telefone|mapa)\}/g, (m, k) => v[k] || '');
  }
  function modeloPara(x, hoje) {
    const ab = x.cnpj && x.cnpj.abertura;
    if (ab && ab >= addD(hoje, -180)) return 'ab2';
    return x.nicho === 'saude' ? 'ab3' : 'ab1';
  }
  function proximoToque(l) { const p = l.seqPasso || 0; return p === 0 ? null : p === 1 ? 'ab4' : p === 2 ? 'ab5' : null; }

  const INTENCOES = [
    { k: 'sair', nome: 'não quer contato', re: /nao (tenho|temos|ha) interesse|sem interesse|nao quero|nao preciso|\bsair\b|pare de|para de mandar|remov[ae]|me tira|nao me (mande|chame)/, txt: 'Tudo bem, {nome}! Obrigado pelo retorno. Não vou mais enviar mensagens. Sucesso para vocês!', etapa: 'perdido', fim: true },
    { k: 'preco', nome: 'preço', re: /preco|valor|quanto (custa|fica|cobra)|honor|mensalidade|orcamento|proposta/, txt: 'O valor depende do tipo de empresa e dos serviços, {nome}. Para te passar uma proposta certinha, me conta: qual o ramo, o regime (MEI, Simples…) e se tem funcionários?', etapa: 'qualif' },
    { k: 'abrir', nome: 'abertura de empresa', re: /\babrir\b.*(empresa|cnpj|mei|firma)|abertura|cnpj novo|montar (uma )?empresa|formalizar|tirar (o )?cnpj/, ag: 'abert', etapa: 'qualif' },
    { k: 'mei', nome: 'MEI', re: /\bmei\b|microempreendedor|desenquadr/, txt: 'Trabalhamos com MEI sim, {nome}! Cuidamos do DAS, da declaração anual e, quando o faturamento cresce, da passagem para ME sem dor de cabeça. Você já é MEI ou quer abrir?', etapa: 'qualif' },
    { k: 'troca', nome: 'troca de contador', re: /trocar|mudar de contador|outro contador|insatisf|contador atual|ja (tenho|temos) (um )?contador/, ag: 'troca', etapa: 'qualif' },
    { k: 'alv', nome: 'alvará', re: /alvar|bombeir|cercon|sanitari|vigilancia/, txt: 'Cuidamos de alvará de funcionamento, CERCON (bombeiros) e alvará sanitário, {nome}, inclusive da renovação. Me diz o CNPJ e o endereço do estabelecimento que eu já vejo o que falta.', etapa: 'qualif' },
    { k: 'ir', nome: 'imposto de renda', re: /imposto de renda|\birpf\b|declaracao/, txt: 'Fazemos a declaração de Imposto de Renda, {nome}! Me manda seus informes de rendimento que eu já te passo o valor e o prazo.', etapa: 'qualif' },
    { k: 'docs', nome: 'documentos', re: /document|o que (precisa|preciso)|quais papeis/, ag: 'abert' },
    { k: 'humano', nome: 'falar com pessoa', re: /falar com (alguem|uma pessoa|atendente|humano)|me liga|pode ligar/, txt: 'Claro, {nome}! Vou pedir para um dos nossos contadores te chamar agora. Se preferir, ligue: {telefone}.', humano: true },
    { k: 'end', nome: 'endereço', re: /endere|onde fica|localiza|como cheg|\bmapa\b/, ag: 'end' },
    { k: 'hor', nome: 'horário', re: /horario|que horas|fecha|atendem (sabado|domingo)/, txt: 'Atendemos de segunda a sexta, das 8h às 18h, aqui na {endereco}. Pelo WhatsApp respondemos rapidinho também! 🙂' },
    { k: 'sim', nome: 'interesse', re: /^(sim|pode|quero|claro|com certeza|manda|me manda|tenho interesse|pode sim)\b|tenho interesse|temos interesse/, txt: 'Que ótimo, {nome}! Para eu preparar a proposta, me passa o CNPJ da empresa (ou o ramo, se ainda vai abrir), se tem funcionários e quantas notas emite por mês, em média.', etapa: 'qualif' },
    { k: 'obg', nome: 'agradecimento', re: /obrigad|valeu|perfeito|beleza/, txt: 'Imagina, {nome}! Qualquer coisa estamos por aqui. 😉' },
    { k: 'oi', nome: 'saudação', re: /^(oi|ola|bom dia|boa tarde|boa noite|opa|e ai)\b/, ag: 'recep' }
  ];
  function responde(msg, l, mods, cfg, sorteio) {
    const m = norm(msg); let hits = INTENCOES.filter(i => i.re.test(m));
    if (hits.some(h => h.fim)) hits = hits.filter(h => h.fim);
    if (hits.length > 1) hits = hits.filter(h => !['oi', 'obg', 'sim'].includes(h.k));
    if (hits.some(h => h.k === 'abrir')) hits = hits.filter(h => h.k !== 'docs' && h.k !== 'mei');
    if (!hits.length) return { txt: escreve('Obrigado pela mensagem, {nome}! Já vou verificar e te respondo em seguida. Se quiser adiantar, me conta se já tem empresa aberta ou se quer abrir uma.', l, cfg, sorteio), etapa: 'qualif', assuntos: [], humano: true, fim: false };
    const partes = hits.slice(0, 3).map(h => h.ag ? (mods.find(a => a.id === h.ag) || PADROES.find(a => a.id === h.ag)).txt : h.txt);
    return { txt: escreve([...new Set(partes)].join('\n\n'), l, cfg, sorteio), etapa: (hits.find(h => h.etapa) || {}).etapa || 'qualif', assuntos: hits.slice(0, 3).map(h => h.nome), humano: hits.some(h => h.humano), fim: hits.some(h => h.fim) };
  }

  /* ---------- mudanças no contato ---------- */
  const ordem = e => ETAPAS.findIndex(x => x[0] === e);
  const comHist = (l, agora, txt) => (l.hist || []).concat([{ em: agora, txt }]).slice(-80);
  function novoLead(x, quem, agora) {
    const c = x.cnpj || {};
    return {
      nome: x.nome, telefone: x.fone ? fmtFone(x.fone) : '', email: x.email || '', cnpj: c.cnpj || '', origem: 'Prospecção', etapa: 'novo', responsavel: quem,
      obs: [x.tipo, x.end, x.site, c.cnpj ? 'CNPJ ' + c.cnpj + ' (' + [c.situacao, c.porte, c.mei ? 'MEI' : c.simples ? 'Simples' : ''].filter(Boolean).join(', ') + ')' : '', (c.socios || []).length ? 'Sócios: ' + c.socios.join(', ') : '', ...Object.values(x.redes || {})].filter(Boolean).join(' · '),
      origemId: x.id, nicho: x.nicho, tipo: x.tipo, lat: x.lat, lon: x.lon, criadoEm: agora, atualizadoEm: agora, hist: [{ em: agora, txt: 'Coletado no Radar (' + fmtDist(x.dist) + ' de distância)' }]
    };
  }
  function registraEnvio(l, txt, modelo, hoje, agora, seq) {
    const n = Object.assign({}, l, { ultimoContato: agora, atualizadoEm: agora, conversa: (l.conversa || []).concat([{ de: modelo ? 'rb' : 'eu', txt, em: agora }]).slice(-60) });
    const toque = modelo && /^ab/.test(modelo) && (l.etapa || 'novo') === 'novo';
    if (toque) { const p = (l.seqPasso || 0) + 1, nx = (seq || [{ dias: 3 }, { dias: 7 }])[p - 1]; n.seqPasso = p; n.seqProx = nx ? addD(hoje, nx.dias) : ''; if (p === 1) n.boasVindasEm = agora; }
    n.hist = comHist(l, agora, toque ? `Radar: ${n.seqPasso}º toque enviado` : 'Mensagem enviada pelo WhatsApp');
    return n;
  }
  function registraResposta(l, txt, agora) {
    const n = Object.assign({}, l, { atualizadoEm: agora, seqProx: '', conversa: (l.conversa || []).concat([{ de: 'cli', txt, em: agora }]).slice(-60), hist: comHist(l, agora, 'Cliente respondeu') });
    if (ordem(l.etapa || 'novo') < 1) { n.etapa = 'qualif'; n.hist = comHist(n, agora, 'Etapa: Qualificação'); }
    return n;
  }
  function mudaEtapa(l, et, agora) { if ((l.etapa || 'novo') === et) return l; const n = Object.assign({}, l, { etapa: et, atualizadoEm: agora, hist: comHist(l, agora, 'Etapa: ' + ETAPAS[ordem(et)][1]) }); if (et === 'ganho' && !l.fechadoEm) n.fechadoEm = agora; if (et === 'perdido' || et === 'ganho') n.seqProx = ''; return n; }
  function estado(l, hoje) {
    if (['ganho', 'perdido'].includes(l.etapa)) return 'fim';
    const u = (l.conversa || []).slice(-1)[0];
    if (u && u.de === 'cli') return 'responder';
    if ((l.seqProx && l.seqProx <= hoje) || (l.proximo && l.proximo <= hoje)) return 'retomar';
    if (!l.ultimoContato && !u) return 'chamar';
    return 'aguardando';
  }
  function cnpjValido(v) { const c = num(v); if (!/^\d{14}$/.test(c) || /^(\d)\1+$/.test(c)) return false; const dv = b => { let s = 0, p = b.length - 7; for (const ch of b) { s += +ch * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; }; return dv(c.slice(0, 12)) === +c[12] && dv(c.slice(0, 13)) === +c[13]; }

  const api = { NICHOS, ETAPAS, PADROES, norm, num, isoD, addD, limpaFone, fones, ehCelular, melhorFone, fmtFone, linkWhats, distancia, direcao, fmtDist, consulta, leEmpresas, chave, indice, situacao, modelos, escreve, modeloPara, proximoToque, responde, novoLead, registraEnvio, registraResposta, mudaEtapa, estado, cnpjValido };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else raiz.RL = api;
})(typeof window !== 'undefined' ? window : globalThis);
