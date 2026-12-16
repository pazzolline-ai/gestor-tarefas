/* Tudo o que muda de uma empresa para outra fica aqui. */
window.RADAR_CONFIG = {
  marca: 'Radar de Clientes',
  empresa: 'Londe & Rodrigues',
  endereco: 'Rua PB-15, Qd. 21, Lt. 24, Bairro Parque Brasília, Anápolis-GO, CEP 75.093-700',
  telefone: '(62) 98297-8899 / (62) 99182-9987',
  mapa: 'https://maps.google.com/?q=Rua+PB-15+Qd+21+Lt+24+Parque+Brasilia+Anapolis+GO',
  horario: 'de segunda a sexta, das 8h às 18h',
  // Ponto de partida quando o GPS não está disponível
  cidade: 'Anápolis, GO',
  centro: { lat: -16.3286, lon: -48.9534 },
  raioPadrao: 1000,
  // true = só o dono do sistema entra (mesma regra do Gerador de leads do Gestor)
  soDono: true,
  linkGestor: '../',
  // Banco de dados: o mesmo do Gestor. A chave "anon" é pública; quem protege é o login e as regras do banco.
  supabaseUrl: 'https://nhrbbsgmipkwqeqqkgjj.supabase.co',
  supabaseKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5ocmJic2dtaXBrd3FlcXFrZ2pqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE3OTYxODEsImV4cCI6MjEwNzM3MjE4MX0.o9hUAuGTJTnaW9hhPZ7vLdOjUecdpp6PUCNCHI_T02g',
  sessao: 'gt.auth',
  // Servidores públicos do OpenStreetMap, em ordem de tentativa
  overpass: ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'],
  nominatim: 'https://nominatim.openstreetmap.org/search'
};
