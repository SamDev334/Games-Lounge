/* ============================================================
   METRÓPOLE — jogo de negociação de imóveis no estilo do
   Banco Imobiliário brasileiro (2 a 6 jogadores, contra IAs).
   Regras principais:
   · 22 terrenos + 6 companhias, 40 casas no tabuleiro;
   · casas e hotéis se constroem DIRETO no terreno que você possui
     (não precisa completar região);
   · Sorte ou Revés, Imposto de Renda, Lucros e Dividendos, Prisão.
   ============================================================ */
(function () {
  'use strict';
  const { h, sleep, rand, pick, shuffle } = Core;
  const fmt = n => '$' + Math.round(n).toLocaleString('pt-BR');
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  class Abort extends Error { }
  let M = null;

  // ---------------- dados do tabuleiro ----------------
  const GR = {
    brown: { c: '#8b5a3c', n: 'Marrom' }, lblue: { c: '#6ec6ea', n: 'Azul-claro' },
    pink: { c: '#e66bb0', n: 'Rosa' }, orange: { c: '#f29b3b', n: 'Laranja' },
    red: { c: '#e04646', n: 'Vermelho' }, yellow: { c: '#f3d03e', n: 'Amarelo' },
    green: { c: '#3fae5a', n: 'Verde' }, dblue: { c: '#3a5fd6', n: 'Azul-escuro' }
  };
  const T = [];
  const def = (i, o) => { T[i] = Object.assign({ i }, o); };
  const rd = x => (x < 30 ? Math.max(1, Math.round(x)) : Math.round(x / 5) * 5);
  const RM = [.07, .33, .9, 2.2, 3.2, 4.2];                               // multiplicadores de aluguel (terreno, 1-4 casas, hotel)
  const prop = (i, n, s, g, p, k) => def(i, { n, s, t: 'prop', g, p, hc: Math.max(30, Math.round(p * .5 / 10) * 10), r: RM.map(m => rd(p * m * (k || 1))) });
  const comp = (i, n, s, ic, p) => def(i, { n, s, t: 'comp', ic, p });
  const sr = i => def(i, { n: 'Sorte ou Revés', s: 'Sorte ou Revés', t: 'sr', ic: '🎲' });

  def(0, { n: 'Ponto de Partida', s: 'Partida', t: 'start', ic: '🏁' });
  prop(1, 'Leblon', 'Leblon', 'lblue', 100, 1.1);
  sr(2);
  prop(3, 'Av. Presidente Vargas', 'Pres. Vargas', 'brown', 60, .9);
  prop(4, 'Av. N. S. de Copacabana', 'N.S. Copaca­bana', 'brown', 60, 1);
  comp(5, 'Companhia Ferroviária', 'Ferro­viária', '🚂', 200);
  prop(6, 'Av. Brigadeiro Faria Lima', 'Faria Lima', 'red', 240, 1);
  comp(7, 'Companhia de Viação', 'Viação', '🚌', 200);
  prop(8, 'Av. Rebouças', 'Rebouças', 'red', 220, 1);
  prop(9, 'Av. 9 de Julho', '9 de Julho', 'red', 220, .95);
  def(10, { n: 'Prisão', s: 'Prisão', t: 'jail', ic: '🚓' });
  prop(11, 'Av. Europa', 'Av. Europa', 'orange', 200, 1.05);
  sr(12);
  prop(13, 'Rua Augusta', 'R. Augusta', 'orange', 180, 1);
  prop(14, 'Av. Pacaembu', 'Pacaem­bu', 'orange', 180, .95);
  comp(15, 'Companhia de Táxi', 'Táxi', '🚕', 150);
  sr(16);
  prop(17, 'Interlagos', 'Inter­lagos', 'dblue', 350, .95);
  def(18, { n: 'Lucros e Dividendos', s: 'Lucros', t: 'divi', amt: 200, ic: '💰' });
  prop(19, 'Morumbi', 'Morumbi', 'dblue', 400, 1.05);
  def(20, { n: 'Parada Livre', s: 'Parada Livre', t: 'park', ic: '🅿️' });
  prop(21, 'Flamengo', 'Flamengo', 'lblue', 120, 1.05);
  prop(22, 'Botafogo', 'Botafogo', 'lblue', 100, 1);
  def(23, { n: 'Imposto de Renda', s: 'Imp. Renda', t: 'tax', amt: 200, ic: '💸' });
  comp(24, 'Companhia de Navegação', 'Nave­gação', '⛴️', 150);
  prop(25, 'Av. Brasil', 'Av. Brasil', 'pink', 160, .95);
  prop(26, 'Av. Paulista', 'Av. Paulista', 'pink', 140, 1.05);
  prop(27, 'Jardim Europa', 'Jd. Europa', 'pink', 140, 1);
  sr(28);
  prop(29, 'Copacabana', 'Copaca­bana', 'yellow', 260, 1.05);
  def(30, { n: 'Vá para a Prisão', s: 'Vá p/ Prisão', t: 'gojail', ic: '👮' });
  prop(31, 'Av. Vieira Souto', 'Vieira Souto', 'green', 320, 1);
  prop(32, 'Av. Atlântica', 'Av. Atlân­tica', 'green', 300, .98);
  comp(33, 'Companhia de Aviação', 'Aviação', '✈️', 200);
  prop(34, 'Ipanema', 'Ipanema', 'green', 300, 1.1);
  prop(35, 'Jardim Paulista', 'Jd. Paulista', 'yellow', 280, 1);
  sr(36);
  prop(37, 'Brooklin', 'Brooklin', 'yellow', 260, .95);
  comp(38, 'Companhia de Táxi Aéreo', 'Táxi Aéreo', '🚁', 200);
  sr(39);

  // tema visual (ilustração + ícone) de cada terreno
  const THEMES = { beach: ['🏖️', 'Praia'], avenue: ['🛣️', 'Avenida'], skyline: ['🏙️', 'Centro financeiro'], mansion: ['🏡', 'Bairro nobre'], stadium: ['🏟️', 'Estádio'], track: ['🏎️', 'Autódromo'], bay: ['⛵', 'Baía'], park: ['🌳', 'Parque'] };
  const TILE_THEME = { 1: 'beach', 3: 'avenue', 4: 'beach', 6: 'skyline', 8: 'avenue', 9: 'avenue', 11: 'mansion', 13: 'avenue', 14: 'stadium', 17: 'track', 19: 'stadium', 21: 'park', 22: 'bay', 25: 'avenue', 26: 'skyline', 27: 'mansion', 29: 'beach', 31: 'beach', 32: 'beach', 34: 'beach', 35: 'mansion', 37: 'skyline' };
  Object.keys(TILE_THEME).forEach(i => { T[i].th = TILE_THEME[i]; T[i].ic = THEMES[TILE_THEME[i]][0]; });
  const WIN = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c || '#ffe58a'}"/>`;
  const ART = {
    beach: c => `<rect width="200" height="70" fill="#7ec8f2"/><circle cx="162" cy="17" r="11" fill="#ffd45e"/><path d="M0 44 Q25 36 50 44 T100 44 T150 44 T200 44 V70 H0Z" fill="#2a8fd0"/><path d="M0 55 Q30 49 60 55 T120 55 T180 55 T240 55 V70 H0Z" fill="#f3dfa2"/><path d="M40 62 Q45 42 38 26" stroke="#7a4a1e" stroke-width="3" fill="none"/><path d="M38 26 q-14 -2 -20 8 M38 26 q10 -10 22 -4 M38 26 q-8 -12 -20 -8 M38 26 q12 -2 18 10" stroke="#2f9e44" stroke-width="3.2" fill="none" stroke-linecap="round"/><rect x="110" y="30" width="14" height="16" fill="#f1ebdd"/><rect x="126" y="24" width="12" height="22" fill="${c}"/><rect x="140" y="32" width="16" height="14" fill="#f1ebdd"/>${WIN(113, 34, 3, 4)}${WIN(129, 29, 3, 4)}${WIN(129, 37, 3, 4)}`,
    avenue: c => `<rect width="200" height="70" fill="#9bb8d6"/><rect x="0" y="40" width="200" height="30" fill="#4a4f59"/><path d="M0 62 L200 62" stroke="#f4d03f" stroke-width="2" stroke-dasharray="10 8"/><rect x="6" y="14" width="26" height="32" fill="${c}"/><rect x="36" y="24" width="22" height="22" fill="#d9d2c0"/><rect x="146" y="10" width="24" height="36" fill="#cfd6e4"/><rect x="174" y="22" width="22" height="24" fill="${c}"/>${[0, 1, 2].map(i => WIN(10 + i * 8, 18, 4, 5) + WIN(10 + i * 8, 28, 4, 5) + WIN(150 + i * 7, 15, 3, 5) + WIN(150 + i * 7, 27, 3, 5)).join('')}<rect x="70" y="50" width="26" height="9" rx="3" fill="#e04646"/><rect x="76" y="46" width="14" height="6" rx="2" fill="#f1f1f1"/><circle cx="76" cy="60" r="3" fill="#111"/><circle cx="90" cy="60" r="3" fill="#111"/><rect x="120" y="52" width="22" height="8" rx="3" fill="#f3d03e"/>`,
    skyline: c => `<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b3a6b"/><stop offset="1" stop-color="#e98a6a"/></linearGradient></defs><rect width="200" height="70" fill="url(#sk)"/><circle cx="30" cy="16" r="8" fill="#ffe9b0"/>${[[8, 34, 16], [26, 22, 20], [48, 38, 14], [64, 12, 22], [90, 28, 18], [112, 18, 24], [140, 32, 16], [158, 8, 20], [182, 26, 18]].map(([x, y, w], i) => `<rect x="${x}" y="${y}" width="${w}" height="${70 - y}" fill="${i % 3 === 0 ? c : '#26324f'}" opacity=".95"/>` + [0, 1, 2, 3].map(k => WIN(x + 3, y + 4 + k * 9, 3, 4) + WIN(x + w - 7, y + 4 + k * 9, 3, 4)).join('')).join('')}`,
    mansion: c => `<rect width="200" height="70" fill="#a8d8f0"/><rect y="52" width="200" height="18" fill="#58b368"/><rect x="54" y="26" width="92" height="30" fill="#f4ead2"/><path d="M46 28 L100 6 L154 28Z" fill="${c}"/><rect x="92" y="38" width="16" height="18" fill="#7a4a1e"/>${WIN(62, 32, 12, 10)}${WIN(126, 32, 12, 10)}<rect x="30" y="34" width="6" height="22" fill="#7a4a1e"/><circle cx="33" cy="30" r="14" fill="#2f9e44"/><rect x="164" y="38" width="6" height="18" fill="#7a4a1e"/><circle cx="167" cy="34" r="12" fill="#3fae5a"/>`,
    stadium: c => `<rect width="200" height="70" fill="#27355f"/><ellipse cx="100" cy="46" rx="86" ry="22" fill="#5a6577"/><ellipse cx="100" cy="46" rx="74" ry="17" fill="${c}" opacity=".8"/><ellipse cx="100" cy="48" rx="58" ry="11" fill="#3fae5a"/><rect x="96" y="38" width="8" height="20" fill="none" stroke="#fff" stroke-width="1.2"/><circle cx="100" cy="48" r="5" fill="none" stroke="#fff" stroke-width="1.2"/><rect x="10" y="8" width="3" height="34" fill="#cfd6e4"/><rect x="187" y="8" width="3" height="34" fill="#cfd6e4"/><rect x="5" y="5" width="13" height="7" fill="#fff6c9"/><rect x="182" y="5" width="13" height="7" fill="#fff6c9"/>`,
    track: c => `<rect width="200" height="70" fill="#58b368"/><path d="M20 50 Q10 18 60 20 T120 22 Q190 20 178 48 Q170 62 130 56 T70 60 Q30 66 20 50Z" fill="none" stroke="#3b3f48" stroke-width="12" stroke-linejoin="round"/><path d="M20 50 Q10 18 60 20 T120 22 Q190 20 178 48 Q170 62 130 56 T70 60 Q30 66 20 50Z" fill="none" stroke="#fff" stroke-width="1.4" stroke-dasharray="5 5"/><rect x="108" y="14" width="4" height="16" fill="#fff"/><rect x="108" y="14" width="4" height="4" fill="#111"/><rect x="108" y="22" width="4" height="4" fill="#111"/><rect x="84" y="14" width="14" height="7" rx="2" fill="${c}"/><circle cx="88" cy="23" r="2.4" fill="#111"/><circle cx="95" cy="23" r="2.4" fill="#111"/>`,
    bay: c => `<rect width="200" height="70" fill="#bde3f7"/><path d="M0 46 Q50 40 100 46 T200 46 V70 H0Z" fill="#2a8fd0"/><path d="M96 46 Q112 6 150 18 Q170 24 176 46Z" fill="#6a8f5a"/><rect x="146" y="14" width="3" height="10" fill="#cfd6e4"/><path d="M40 54 L70 54 L64 62 L46 62Z" fill="#f1ebdd"/><path d="M55 54 L55 30 L70 52Z" fill="${c}"/><path d="M53 54 L53 36 L42 52Z" fill="#fff"/><circle cx="24" cy="14" r="9" fill="#ffd45e"/>`,
    park: c => `<rect width="200" height="70" fill="#a8d8f0"/><rect y="44" width="200" height="26" fill="#58b368"/><ellipse cx="100" cy="56" rx="40" ry="8" fill="#6fc3ea"/>${[[22, 36], [50, 40], [150, 34], [176, 40]].map(([x, y]) => `<rect x="${x - 2}" y="${y + 8}" width="4" height="14" fill="#7a4a1e"/><circle cx="${x}" cy="${y}" r="13" fill="#2f9e44"/>`).join('')}<rect x="84" y="36" width="32" height="4" fill="${c}"/><rect x="86" y="40" width="3" height="8" fill="#555"/><rect x="111" y="40" width="3" height="8" fill="#555"/>`
  };
  const artSvg = (th, c) => `<svg viewBox="0 0 200 70" preserveAspectRatio="xMidYMid slice">${(ART[th] || ART.avenue)(c || '#6c8cff')}</svg>`;
  const artBox = t => h('div', { class: 'tile-art', html: artSvg(t.th, GR[t.g] ? GR[t.g].c : '#6c8cff') });

  const GT = {}; T.forEach(t => { if (t.g) (GT[t.g] = GT[t.g] || []).push(t.i); });
  const COMPS = T.filter(t => t.t === 'comp').map(t => t.i);
  const COMP_MULT = [0, 8, 16, 26, 38, 52, 70];                          // aluguel da companhia = dados × multiplicador (por qtd. possuída)
  const isOwnable = t => t.t === 'prop' || t.t === 'comp';
  const gridPos = i => (i <= 10 ? [11, 11 - i] : i <= 20 ? [21 - i, 1] : i <= 30 ? [1, i - 19] : [i - 29, 11]);

  // ---------------- Sorte ou Revés (um único baralho) ----------------
  const CARDS = [
    { k: 's', tx: 'Você acertou na Mega-Sena! Receba $200.', t: 'gain', n: 200 },
    { k: 's', tx: 'Seu time foi campeão! Receba $50 de cada jogador.', t: 'eachPay', n: 50 },
    { k: 's', tx: 'Avance até o Ponto de Partida e receba $200.', t: 'moveTo', i: 0 },
    { k: 's', tx: 'Herança de um tio do interior: receba $100.', t: 'gain', n: 100 },
    { k: 's', tx: 'Você foi promovido no emprego! Receba $150.', t: 'gain', n: 150 },
    { k: 's', tx: 'Saída livre da Prisão! Guarde esta carta.', t: 'jailcard' },
    { k: 's', tx: 'Vendeu o carro velho: receba $80.', t: 'gain', n: 80 },
    { k: 's', tx: 'Avance até Interlagos. Se passar pelo Ponto de Partida, receba $200.', t: 'moveTo', i: 17 },
    { k: 's', tx: 'Restituição do Imposto de Renda: receba $120.', t: 'gain', n: 120 },
    { k: 's', tx: 'Seu aplicativo viralizou! Receba $250.', t: 'gain', n: 250 },
    { k: 's', tx: 'Avance até a companhia mais próxima. Se tiver dono, pague o DOBRO do aluguel.', t: 'nearest' },
    { k: 's', tx: 'Sua banda tocou no Rock in Rio: receba $100.', t: 'gain', n: 100 },
    { k: 's', tx: 'Passeio em Ipanema! Avance até lá. Se passar pelo Ponto de Partida, receba $200.', t: 'moveTo', i: 34 },
    { k: 's', tx: 'Ganhou o concurso de culinária: receba $60.', t: 'gain', n: 60 },
    { k: 's', tx: 'Vá até o Leblon. Se passar pelo Ponto de Partida, receba $200.', t: 'moveTo', i: 1 },
    { k: 'r', tx: 'Multa por excesso de velocidade: pague $80.', t: 'lose', n: 80 },
    { k: 'r', tx: 'Vá direto para a Prisão. Não passe pelo Ponto de Partida.', t: 'jail' },
    { k: 'r', tx: 'Mensalidade da escola: pague $150.', t: 'lose', n: 150 },
    { k: 'r', tx: 'Reformas nos seus imóveis: pague $25 por casa e $100 por hotel.', t: 'repairs', a: 25, b: 100 },
    { k: 'r', tx: 'Perdeu a aposta no jogo de futebol: pague $50 a cada jogador.', t: 'payEach', n: 50 },
    { k: 'r', tx: 'Volte 3 casas.', t: 'back', n: 3 },
    { k: 'r', tx: 'Conta do hospital: pague $100.', t: 'lose', n: 100 },
    { k: 'r', tx: 'Imposto sobre patrimônio: pague 10% do seu dinheiro (máx. $300).', t: 'pct' },
    { k: 'r', tx: 'Jantar com os amigos: pague $60.', t: 'lose', n: 60 },
    { k: 'r', tx: 'Roubaram seu celular: pague $120.', t: 'lose', n: 120 },
    { k: 'r', tx: 'Taxa de condomínio atrasada: pague $90.', t: 'lose', n: 90 },
    { k: 'r', tx: 'Obras da prefeitura: pague $40 por casa e $115 por hotel.', t: 'repairs', a: 40, b: 115 },
    { k: 'r', tx: 'A enchente alagou o térreo: pague $200.', t: 'lose', n: 200 },
    { k: 'r', tx: 'Pneu furado e guincho: pague $70.', t: 'lose', n: 70 },
    { k: 'r', tx: 'Multa ambiental: pague $150.', t: 'lose', n: 150 }
  ];

  const TOKENS = ['🚗', '🚀', '🎩', '🐶', '🛵', '🚁'];
  const PCOL = ['#6c8cff', '#f87171', '#4ade80', '#fbbf24', '#c084fc', '#22d3ee'];
  const PERSONAS = [
    { name: 'Magnata', emoji: '🦈', aggr: .9, caution: .2, trade: .5, desc: 'Compra tudo e constrói cedo' },
    { name: 'Contador', emoji: '🦉', aggr: .4, caution: .85, trade: .3, desc: 'Guarda reserva alta' },
    { name: 'Negociante', emoji: '🦊', aggr: .6, caution: .5, trade: .95, desc: 'Vive propondo trocas' },
    { name: 'Tartaruga', emoji: '🐢', aggr: .3, caution: .9, trade: .2, desc: 'Cautelosa e paciente' },
    { name: 'Especulador', emoji: '🚀', aggr: .8, caution: .4, trade: .7, desc: 'Compra barato, vende caro' },
    { name: 'Equilibrado', emoji: '🤖', aggr: .55, caution: .55, trade: .55, desc: 'Estilo balanceado' }
  ];

  // ---------------- estado ----------------
  const alive = () => M.players.filter(p => !p.bankrupt);
  const owned = p => T.filter(t => isOwnable(t) && M.props[t.i].owner === p.id);
  const nOwned = (pid, list) => list.filter(j => M.props[j].owner === pid).length;
  const mortVal = t => t.p / 2;
  const unmortCost = t => Math.ceil(t.p / 2 * 1.1);
  function netWorth(p) {
    let v = p.cash - p.debt;
    owned(p).forEach(t => { const pr = M.props[t.i]; v += pr.mort ? t.p / 2 : t.p; if (t.t === 'prop') v += pr.h * t.hc; });
    return v;
  }
  function rentOf(i, dice, mult) {
    const t = T[i], pr = M.props[i]; if (pr.owner < 0 || pr.mort) return 0;
    if (t.t === 'prop') return t.r[pr.h];
    return dice * COMP_MULT[nOwned(pr.owner, COMPS)] * (mult || 1);
  }
  const bldCount = p => owned(p).reduce((a, t) => { if (t.t === 'prop') { const k = M.props[t.i].h; if (k === 5) a.H++; else a.h += k; } return a; }, { h: 0, H: 0 });
  const rentLabel = h => (h === 0 ? 'terreno' : h === 5 ? 'hotel' : h + (h === 1 ? ' casa' : ' casas'));

  // ---------------- montagem ----------------
  function mount(root) {
    M = { root, tok: {}, speed: 1, is3d: Core.store.get('metro.3d', true), skill: Core.store.get('metro.skill', 1), N: Core.store.get('metro.n', 4), cash: Core.store.get('metro.cash2', 2500), limit: Core.store.get('metro.limit', 60), spectator: false, live: new Set(), dlgRef: {}, asks: [], waiters: {}, notes: [] };
    root.append(Core.topbar('METRÓPOLE', h('button', { class: 'btn icon', title: 'Regras', onclick: showRules }, '?')));
    M.box = h('div', { class: 'mp' }); root.append(M.box);
    M.P = Party.create({
      game: 'metropole', title: '🏙 Sala da Metrópole', key: 'metro.room', max: 5, box: M.box, createLabel: '🏙 Criar sala e convidar',
      extra: friends => ({ n: Math.min(6, Math.max(M.N, friends.length + 1)) }),
      onHostStart: hostStart, onGuestStart: guestStart, onPub: onPub, onAct: onAct, onLeft: () => { if (M) { M.mode = null; showSetup(); } }
    });
    showSetup();
    if (Core.pendingRoom && Core.pendingRoom.game === 'metropole') { const inv = Core.pendingRoom; Core.pendingRoom = null; M.P.join(inv); }
  }
  function unmount() { if (M) { M.tok = {}; Object.values(M.waiters || {}).forEach(w => clearTimeout(w.t)); M.P.destroy(); } M = null; }

  function showRules() {
    Core.modal({
      title: 'Regras de Metrópole', buttons: [{ text: 'Entendi', cls: 'primary', value: 1 }],
      body: h('div', { class: 'small', style: { lineHeight: 1.55 }, html:
        '<b>Objetivo:</b> deixar os adversários falidos e ser o último de pé (ou, no modo por rodadas, ter o maior patrimônio).<br>' +
        '<b>Turno:</b> role 2 dados e ande. Dobles = jogue de novo; 3 dobles seguidos = Prisão.<br>' +
        '<b>Terrenos e companhias:</b> ao cair numa propriedade livre, compre pelo preço ou ela vai a <b>leilão</b>. Cair numa de outro jogador = pagar aluguel.<br>' +
        '<b>Construção:</b> você pode construir <b>casas</b> (até 4) e depois um <b>hotel</b> direto em cada terreno que possui, sem precisar completar região. Cada casa/hotel aumenta muito o aluguel daquele terreno. Você pode construir ao <b>cair na sua propriedade</b> ou pelo botão 🏗 Gerenciar. Não há limite de casas ou hotéis. Com dinheiro sobrando, use <b>🏨 Hotel direto</b>: você paga as casas que faltam e já recebe o hotel.<br>' +
        '<b>Companhias:</b> o aluguel é o valor dos dados × um multiplicador que cresce com o número de companhias do dono (são 6).<br>' +
        '<b>Negociação:</b> venda, compre ou troque propriedades e dinheiro com qualquer jogador. Se a IA recusar, ela faz uma <b>contraproposta</b> com o valor que aceitaria.<br>' +
        '<b>Hipoteca:</b> receba metade do preço (terreno sem construções); para resgatar pague metade + 10%. Hipotecadas não rendem aluguel.<br>' +
        '<b>Empréstimo:</b> no Banco você pega até $500; paga 10% de juros a cada passagem pelo Ponto de Partida.<br>' +
        '<b>Ponto de Partida:</b> receba $200 a cada volta. <b>Lucros e Dividendos:</b> receba $200. <b>Imposto de Renda:</b> pague $200.<br>' +
        '<b>Prisão:</b> saia pagando $50, usando a carta, ou tirando dobles (3 tentativas, depois paga). Preso ainda cobra aluguel e negocia.<br>' +
        '<b>Falência:</b> sem como pagar (mesmo vendendo tudo), você sai e seus bens vão ao credor (ou ao banco).<br>' +
        '<b>Sorte ou Revés:</b> cartas com prêmios, multas, movimentos e a “Saída livre da Prisão”.' })
    });
  }

  function showSetup() {
    M.tok = {}; M.mode = null; M.ui = null; M.box.innerHTML = '';
    const seg = (arr, key, store) => {
      const wrap = h('div', { class: 'seg full' });
      arr.forEach(([k, t]) => wrap.append(h('button', { class: M[key] === k ? 'active' : '', onclick: e => { M[key] = k; Core.store.set(store, k); Core.$$('button', wrap).forEach(b => b.classList.remove('active')); e.currentTarget.classList.add('active'); } }, t)));
      return wrap;
    };
    const spec = h('input', { type: 'checkbox', onchange: e => { M.spectator = e.target.checked; } });
    M.box.append(h('div', { class: 'tr-setup' },
      h('div', { class: 'panel' }, h('h3', null, 'Quantos jogadores?'), seg([[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']], 'N', 'metro.n'), h('div', { class: 'small muted', style: { marginTop: '6px' } }, 'Você + IAs. O padrão de 4 jogadores é o mais equilibrado.')),
      h('div', { class: 'panel' }, h('h3', null, 'Dinheiro inicial'), seg([[1500, '$1.500'], [2500, '$2.500'], [4000, '$4.000']], 'cash', 'metro.cash2')),
      h('div', { class: 'panel' }, h('h3', null, 'Duração'), seg([[0, 'Até falir'], [40, '40 rodadas'], [60, '60 rodadas']], 'limit', 'metro.limit'),
        h('div', { class: 'small muted', style: { marginTop: '6px' } }, 'Com limite de rodadas vence quem tiver o maior patrimônio (dinheiro + imóveis + construções − dívidas).')),
      h('div', { class: 'panel' }, h('h3', null, 'Habilidade das IAs'), seg([[0.6, 'Fácil'], [1, 'Normal'], [1.4, 'Difícil']], 'skill', 'metro.skill')),
      h('div', { class: 'panel' }, h('h3', null, 'Os rivais'), h('div', { class: 'small muted', style: { lineHeight: 1.7 } }, PERSONAS.map(p => `${p.emoji} ${p.name} — ${p.desc}`).join(' · ')),
        h('label', { class: 'row small', style: { marginTop: '10px' } }, h('span', { class: 'switch' }, spec, h('i')), h('span', null, 'Modo espectador (só IAs jogam)'))),
      h('button', { class: 'btn primary lg block', onclick: startGame }, '▶ Começar partida'),
      (() => { const l = M.P.lobbyEl(); return l ? h('div', null, l) : null; })(),
      h('div', { class: 'small muted center' }, 'Online: convide até 5 amigos. Vagas livres (conforme “Quantos jogadores?”) viram IAs.'),
      h('button', { class: 'btn block', onclick: showRules }, '📖 Ver regras')));
  }

  function startGame() {
    M.mode = 'offline'; M.tok = {}; const tok = M.tok;
    initGame(M.N, M.spectator ? [] : [{ name: Core.settings.name, face: '🙂', uid: '' }]);
    buildUI(); renderState();
    runGame(tok).catch(e => { if (!(e instanceof Abort)) console.error(e); });
  }
  /** humans: [{name, face, uid}] ocupam os primeiros lugares; o resto vira IA */
  function initGame(N, humans) {
    const pool = shuffle(PERSONAS), players = [];
    for (let i = 0; i < N; i++) {
      const hu = humans[i], st = hu ? null : pool.pop();
      players.push({ id: i, name: hu ? hu.name : st.name, emoji: TOKENS[i], face: hu ? hu.face || '🙂' : st.emoji, color: PCOL[i], human: !!hu, uid: hu ? hu.uid || '' : '', ai: st, cash: M.cash, debt: 0, pos: 0, jail: 0, jailCards: 0, bankrupt: false, lastTrade: -9 });
    }
    M.N = N; M.asks = []; M.waiters = {}; M.askSeq = 0; M.notes = []; M.noteSeq = 0; M.cardEv = null; M.overPub = null; M.tradeBusy = false;
    M.players = players; M.props = T.map(() => ({ owner: -1, h: 0, mort: false }));
    M.turn = 0; M.round = 1; M.doubles = 0; M.dice = [0, 0]; M.speed = 1; M.log = []; M.lastHumanOffer = -9; M.nTrades = 0; M.nBuilt = 0; M.nBank = 0; M.offers = {};
    M.deck = shuffle(CARDS.slice());
  }

  // ---------------- interface ----------------
  function buildUI() {
    M.box.innerHTML = '';
    const board = h('div', { class: 'mp-board' });
    M.tileEls = T.map(t => {
      const [r, c] = gridPos(t.i);
      const side = [0, 10, 20, 30].includes(t.i) ? 'c' : t.i < 10 ? 'b' : t.i < 20 ? 'l' : t.i < 30 ? 't' : 'r';
      const el = h('div', { class: `tile s-${side} t-${t.t}`, style: { gridRow: r, gridColumn: c }, onclick: () => showTile(t.i) },
        t.g ? h('i', { class: 'band', style: { background: GR[t.g].c } }) : null,
        h('span', { class: 'tn' }, t.ic ? t.ic + ' ' : '', t.s),
        t.p ? h('span', { class: 'tp' }, '$' + t.p) : (t.amt ? h('span', { class: 'tp' }, '$' + t.amt) : null),
        h('div', { class: 'tk' }), h('em', { class: 'own' }));
      board.append(el); return el;
    });
    M.ui = {
      dice: h('div', { class: 'mp-dice' }), msg: h('div', { class: 'mp-msg' }), info: h('div', { class: 'mp-info' }),
      players: h('div', { class: 'mp-players' }), log: h('div', { class: 'mp-log' }), ctl: h('div', { class: 'mp-ctl' })
    };
    board.append(h('div', { class: 'mp-center' }, h('div', { class: 'mp-title' }, 'METRÓPOLE'), M.ui.info, M.ui.dice, M.ui.msg));
    M.stage = h('div', { class: 'mp-stage ' + (M.is3d ? 'd3' : 'flat') }, board);
    M.box.append(M.stage, M.ui.ctl, M.ui.players, M.ui.log,
      h('div', { class: 'row', style: { justifyContent: 'center' } }, M.mode === 'host' || M.mode === 'guest' ? h('button', { class: 'btn sm danger', onclick: () => M.P.leave(true) }, '⎋ Sair') : h('button', { class: 'btn sm', onclick: showSetup }, '⚙ Novo jogo'),
        h('button', { class: 'btn sm', onclick: e => { M.is3d = !M.is3d; Core.store.set('metro.3d', M.is3d); M.stage.className = 'mp-stage ' + (M.is3d ? 'd3' : 'flat'); e.currentTarget.textContent = M.is3d ? '▦ 2D' : '🧊 3D'; renderState(); } }, M.is3d ? '▦ 2D' : '🧊 3D'), h('button', { class: 'btn sm', onclick: showRules }, '📖 Regras'), h('button', { class: 'btn sm', onclick: () => { M.speed = M.speed > .5 ? .25 : 1; Core.toast(M.speed < 1 ? 'Velocidade rápida' : 'Velocidade normal'); } }, '⏩ Velocidade')));
  }
  const dieEl = v => {
    const pat = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }[v] || [];
    const d = h('div', { class: 'die' });
    for (let i = 0; i < 9; i++) d.append(h('i', { class: pat.includes(i) ? 'on' : '' }));
    return d;
  };
  const bx = (cls, color) => `<span class="bx ${cls}" style="--oc:${color}"><i class="f lf"></i><i class="f fr"></i><i class="f rt"></i><i class="f tp"></i>${cls === 'house' ? '<span class="bx roof"><i class="f lf"></i><i class="f fr"></i><i class="f rt"></i><i class="f tp"></i></span>' : '<span class="bx cap"><i class="f lf"></i><i class="f fr"></i><i class="f rt"></i><i class="f tp"></i></span>'}</span>`;
  function bandHtml(n, color) {
    if (!n) return '';
    if (!M.is3d) return n === 5 ? '<b class="hotel"></b>' : '<b class="hs"></b>'.repeat(n);
    return n === 5 ? bx('hotel', color) : bx('house', color).repeat(n);
  }
  function renderState() {
    if (!M || !M.ui) return;
    T.forEach(t => {
      const el = M.tileEls[t.i], pr = M.props[t.i];
      el.classList.toggle('mort', !!pr.mort);
      if (isOwnable(t)) {
        const o = pr.owner >= 0 ? M.players[pr.owner] : null;
        el.style.setProperty('--oc', o ? o.color : 'transparent'); el.classList.toggle('owned', !!o);
        if (t.g) { const b = el.querySelector('.band'); b.innerHTML = bandHtml(pr.h, o ? o.color : '#888'); }
      }
      const tk = el.querySelector('.tk'); tk.innerHTML = '';
    });
    alive().forEach(p => {
      const tk = M.tileEls[p.pos].querySelector('.tk');
      tk.append(h('u', { class: 'tok' + (M.turn === p.id ? ' cur' : ''), style: { '--pc': p.color }, title: p.name }, p.emoji));
    });
    M.ui.info.textContent = `Rodada ${M.round}${M.limit ? ' / ' + M.limit : ''} · Vez: ${M.players[M.turn].name} · 🏠${M.players.reduce((a, p) => a + bldCount(p).h, 0)} 🏨${M.players.reduce((a, p) => a + bldCount(p).H, 0)}`;
    M.ui.dice.innerHTML = ''; if (M.dice[0]) { M.ui.dice.append(dieEl(M.dice[0]), dieEl(M.dice[1])); }
    M.ui.players.innerHTML = '';
    M.players.forEach(p => {
      const dots = h('div', { class: 'pdots' });
      owned(p).forEach(t => dots.append(h('i', { class: M.props[t.i].mort ? 'mort' : '', title: t.n, style: { background: t.g ? GR[t.g].c : '#ffd166' } }, M.props[t.i].h ? (M.props[t.i].h === 5 ? 'H' : M.props[t.i].h) : '')));
      M.ui.players.append(h('button', { class: 'mp-pl' + (M.turn === p.id ? ' turn' : '') + (p.bankrupt ? ' out' : ''), onclick: () => showPlayer(p) },
        h('div', { class: 'pt', style: { background: p.color } }, p.emoji),
        h('div', { class: 'grow' }, h('b', null, p.name + (isMe(p) ? ' (você)' : p.uid ? ' 🌐' : '')), h('div', { class: 'pcash' }, p.bankrupt ? 'Faliu' : fmt(p.cash) + (p.debt ? ` · dívida ${fmt(p.debt)}` : '')), dots),
        p.jail ? h('span', { class: 'chip' }, '🚓') : null, p.jailCards ? h('span', { class: 'chip' }, '🎟' + p.jailCards) : null));
    });
    if (M.mode === 'host') pubSchedule();
  }
  function say(t) {
    M.log.push(t); if (M.log.length > 40) M.log.shift();
    renderLog();
    if (M.mode === 'host') pubSchedule();
  }
  function renderLog() {
    if (!M.ui || !M.log.length) return;
    M.ui.msg.textContent = M.log[M.log.length - 1]; M.ui.log.innerHTML = ''; M.log.slice(-5).reverse().forEach((l, i) => M.ui.log.append(h('div', { class: i ? 'old' : '' }, l)));
  }
  const wait = async ms => { const tok = M.tok; await sleep(ms * M.speed); if (!M || M.tok !== tok) throw new Abort(); };

  function showTile(i) {
    const t = T[i], pr = M.props[i], o = pr.owner >= 0 ? M.players[pr.owner] : null;
    const body = h('div', null);
    if (t.g) {
      body.append(artBox(t), h('div', { class: 'tcard-head', style: { background: GR[t.g].c } }, t.n), h('div', { class: 'small muted', style: { marginBottom: '6px' } }, THEMES[t.th][1] + ' · ' + THEMES[t.th][0]));
      [['Aluguel do terreno', 0], ['Com 1 casa', 1], ['Com 2 casas', 2], ['Com 3 casas', 3], ['Com 4 casas', 4], ['Com hotel', 5]].forEach(([a, k]) =>
        body.append(h('div', { class: 'row sb small' + (o && pr.h === k ? ' good-t' : '') }, h('span', null, a), h('b', null, fmt(t.r[k])))));
      body.append(h('div', { class: 'row sb small muted', style: { marginTop: '6px' } }, h('span', null, 'Preço de cada casa / hotel'), h('span', null, fmt(t.hc))));
    } else if (t.t === 'comp') body.append(h('div', { class: 'tcard-head', style: { background: '#6a5a1f' } }, t.ic + ' ' + t.n),
      h('p', { class: 'small' }, 'Aluguel = valor dos dados × multiplicador, conforme quantas companhias o dono possui: ' + COMP_MULT.slice(1).map((m, k) => `${k + 1} → ${m}×`).join(' · ') + '.'));
    else body.append(h('div', { class: 'tcard-head', style: { background: '#33406a' } }, (t.ic || '') + ' ' + t.n), h('p', { class: 'small' }, { start: 'Receba $200 ao passar por aqui.', tax: `Pague ${fmt(t.amt || 0)} ao banco.`, divi: `Receba ${fmt(t.amt || 0)} de lucros e dividendos.`, sr: 'Compre uma carta de Sorte ou Revés.', jail: 'Apenas visitando (ou preso).', park: 'Descanso. Nada acontece.', gojail: 'Vá direto para a Prisão!' }[t.t] || ''));
    if (isOwnable(t)) {
      body.append(h('div', { class: 'small', style: { marginTop: '8px' } }, `Preço: ${fmt(t.p)} · Hipoteca: ${fmt(mortVal(t))}`));
      body.append(h('div', { class: 'small', style: { marginTop: '4px' } }, o ? `Dono: ${o.emoji} ${o.name}${pr.mort ? ' (hipotecada)' : ''}${pr.h ? ' · ' + rentLabel(pr.h) : ''}` : 'Sem dono'));
    }
    Core.modal({ title: '', body, buttons: [{ text: 'Fechar', cls: 'primary', value: 1 }] });
  }
  function showPlayer(p) {
    if (isMe(p)) { openManage(p, { view: true }); return; }
    const list = owned(p);
    const body = h('div', null, h('div', { class: 'small' }, `${p.emoji} ${p.name} · ${fmt(p.cash)}${p.debt ? ` · dívida ${fmt(p.debt)}` : ''} · patrimônio ${fmt(netWorth(p))}`),
      h('div', { style: { marginTop: '8px' } }, list.length ? list.map(t => h('div', { class: 'row small', style: { padding: '3px 0' } }, h('i', { class: 'sw', style: { background: t.g ? GR[t.g].c : '#ffd166' } }), h('span', { class: 'grow' }, t.n), h('span', { class: 'muted' }, (M.props[t.i].mort ? 'hipotecada ' : '') + (M.props[t.i].h ? rentLabel(M.props[t.i].h) : '')))) : h('div', { class: 'muted small' }, 'Sem propriedades.')));
    Core.modal({ title: p.name, body, buttons: [{ text: 'Fechar', cls: 'primary', value: 1 }] });
  }

  // ---------------- controle do jogo ----------------
  function humanChoice() { const tok = M.tok; return new Promise(res => { M.pending = { res, tok }; }); }
  function resolveH(v) { if (M.pending && M.pending.tok === M.tok) { const p = M.pending; M.pending = null; p.res(v); } }
  function setCtl(mode, p) {
    const c = M.ui.ctl; c.innerHTML = '';
    if (mode === 'wait') { c.append(h('div', { class: 'muted small center grow' }, '⏳ Aguardando os adversários…')); return; }
    c.append(h('button', { class: 'btn primary lg block', onclick: () => resolveH(mode) }, mode === 'roll' ? (M.doubles ? '🎲 Rolar de novo' : '🎲 Rolar dados') : '⏭ Encerrar turno'),
      h('div', { class: 'row', style: { gap: '8px', width: '100%' } },
        h('button', { class: 'btn grow', onclick: () => openManage(p) }, '🏗 Gerenciar'), h('button', { class: 'btn grow', onclick: () => openTrade(p) }, '🤝 Negociar'), h('button', { class: 'btn grow', onclick: () => openBank(p) }, '🏦 Banco')));
  }

  async function runGame(tok) {
    while (true) {
      const p = M.players[M.turn];
      if (!p.bankrupt) await takeTurn(p);
      if (alive().length <= 1) break;
      const prev = M.turn;
      do { M.turn = (M.turn + 1) % M.N; } while (M.players[M.turn].bankrupt);
      if (M.turn <= prev) { M.round++; if (M.limit && M.round > M.limit) break; }
      if (!M.players.some(q => q.human && !q.bankrupt) && !M.spectator) M.speed = Math.min(M.speed, .2);
    }
    await endGame();
  }
  async function endGame() {
    const rank = M.players.slice().sort((a, b) => (b.bankrupt ? -1e9 : netWorth(b)) - (a.bankrupt ? -1e9 : netWorth(a)));
    const w = rank[0], youWon = isMe(w);
    renderState(); setCtl('wait');
    Core.snd(youWon ? 'win' : 'lose'); if (youWon) Core.addStat('metropoleWin');
    const body = h('div', null, h('div', null, M.limit && alive().length > 1 ? 'Fim das rodadas! Maior patrimônio vence.' : 'Último investidor de pé!'),
      h('div', { style: { marginTop: '8px' } }, rank.map((p, i) => h('div', { class: 'row sb small', style: { padding: '3px 0' } }, h('span', null, `${i + 1}º ${p.emoji} ${p.name}`), h('b', null, p.bankrupt ? 'faliu' : fmt(netWorth(p)))))));
    M.result = rank.map(p => ({ name: p.name, worth: p.bankrupt ? null : netWorth(p) })); M.winner = w.name; M.endRound = M.round;
    if (M.mode === 'host') { M.asks = []; M.overPub = { text: M.limit && alive().length > 1 ? 'Fim das rodadas! Maior patrimônio vence.' : 'Último investidor de pé!', win: w.id, rank: rank.map(p => ({ n: p.name, e: p.emoji, w: p.bankrupt ? null : netWorth(p) })) }; await pubNow(); }
    const online = M.mode === 'host';
    const v = await Core.modal({ title: youWon ? 'Você venceu! 🏆' : `${w.name} venceu!`, body, buttons: online ? [{ text: 'Sair da sala', cls: 'primary', value: 'leave' }] : [{ text: 'Menu', cls: 'ghost', value: 'm' }, { text: 'Jogar de novo', cls: 'primary', value: 'r' }] });
    if (!M) return;
    if (v === 'leave') M.P.leave(false); else if (v === 'r') showSetup(); else Core.go('');
  }

  async function takeTurn(p) {
    M.doubles = 0; renderState();
    say(`Vez de ${p.name}${p.jail ? ' (preso)' : ''}.`);
    if (!p.human) await aiPre(p);
    if (p.bankrupt) return;
    let again;
    do {
      again = false;
      let dice = null, fromJail = false;
      if (p.jail > 0) {
        const r = await jailTurn(p); if (p.bankrupt) return;
        if (r.stay) break;
        if (r.dice) { dice = r.dice; fromJail = true; }
      }
      if (!dice) { await waitRoll(p); dice = await doRoll(p); }
      const dbl = dice[0] === dice[1];
      if (dbl && !fromJail) { M.doubles++; if (M.doubles === 3) { say(`${p.name} tirou 3 dobles seguidos: Prisão!`); await sendToJail(p); break; } }
      await moveBy(p, dice[0] + dice[1]);
      if (p.bankrupt) return;
      if (p.jail > 0) break;
      if (dbl && !fromJail) { again = true; say(`Dobles! ${p.name} joga de novo.`); await wait(500); }
    } while (again);
    if (p.bankrupt) return;
    if (isRemote(p)) await askRemote(p, 'turn', { end: 1 }, 60000, 'end');
    else if (p.human) { setCtl('end', p); await humanChoice(); setCtl('wait'); }
    else await aiPost(p);
  }
  async function waitRoll(p) {
    if (isRemote(p)) { renderState(); await askRemote(p, 'turn', { roll: 1, dbl: M.doubles ? 1 : 0 }, 60000, 'roll'); return; }
    if (p.human) { renderState(); setCtl('roll', p); await humanChoice(); setCtl('wait'); } else await wait(450);
  }
  async function doRoll(p) {
    M.dice = [rand(1, 6), rand(1, 6)]; Core.snd('dice');
    M.ui.dice.innerHTML = ''; M.ui.dice.append(dieEl(M.dice[0]), dieEl(M.dice[1]));
    say(`${p.name} tirou ${M.dice[0]} e ${M.dice[1]}.`); await wait(650);
    return M.dice.slice();
  }
  async function passStart(p) {
    p.cash += 200; let msg = `${p.name} passou pelo Ponto de Partida: +$200`;
    if (p.debt > 0) { const i = Math.ceil(p.debt * .1); if (p.cash >= i) { p.cash -= i; msg += ` · juros −${fmt(i)}`; } else { p.debt += i; msg += ` · juros somados à dívida`; } }
    say(msg); Core.snd('chip');
  }
  async function moveBy(p, steps) {
    for (let k = 0; k < steps; k++) { p.pos = (p.pos + 1) % 40; if (p.pos === 0) await passStart(p); renderState(); await wait(110); }
    await land(p, M.dice[0] + M.dice[1]);
  }
  async function moveTo(p, target, collect) {
    let guard = 0;
    while (p.pos !== target && guard++ < 41) { p.pos = (p.pos + 1) % 40; if (p.pos === 0 && collect !== false) await passStart(p); renderState(); await wait(90); }
  }
  async function sendToJail(p) { p.pos = 10; p.jail = 1; M.doubles = 0; renderState(); Core.snd('knock'); await wait(500); }

  async function land(p, diceSum, opt) {
    opt = opt || {};
    const t = T[p.pos];
    if (isOwnable(t)) {
      const pr = M.props[t.i];
      if (pr.owner < 0) await offerBuy(p, t.i);
      else if (pr.owner !== p.id && !pr.mort) {
        const rent = rentOf(t.i, diceSum, opt.mult);
        const o = M.players[pr.owner];
        say(`${p.name} paga ${fmt(rent)} de aluguel a ${o.name} (${t.n}${pr.h ? ', ' + rentLabel(pr.h) : ''}).`);
        await pay(p, o.id, rent);
      } else if (pr.owner === p.id) {
        say(`${p.name} está em casa (${t.n}).`);
        if (t.t === 'prop') { if (p.human) await humanBuildPrompt(p, t.i); else await aiBuild(p, t.i); }
      }
    } else if (t.t === 'tax') { say(`${p.name} paga ${fmt(t.amt)} de Imposto de Renda.`); await pay(p, -1, t.amt); }
    else if (t.t === 'divi') { p.cash += t.amt; say(`${p.name} recebe ${fmt(t.amt)} de Lucros e Dividendos.`); Core.snd('chip'); renderState(); await wait(400); }
    else if (t.t === 'sr') await drawCard(p);
    else if (t.t === 'gojail') { say(`${p.name} vai preso!`); await sendToJail(p); }
    else await wait(250);
  }

  // ---------------- cartas ----------------
  async function drawCard(p) {
    const c = M.deck.shift();
    if (c.t !== 'jailcard') M.deck.push(c);
    Core.snd('card');
    const title = c.k === 's' ? '🍀 SORTE' : '⚡ REVÉS';
    if (isRemote(p)) { M.cardEv = { id: ++M.noteSeq, seat: p.id, title, tx: c.tx }; say(`${p.name} comprou ${title}: ${c.tx}`); await wait(2200); }
    else if (p.human) await Core.modal({ title, body: h('div', { class: 'cardtxt' }, c.tx), buttons: [{ text: 'OK', cls: 'primary', value: 1 }], dismiss: false });
    else { say(`${p.name} comprou ${title}: ${c.tx}`); await wait(1700); }
    await applyCard(p, c);
  }
  async function applyCard(p, c) {
    switch (c.t) {
      case 'gain': p.cash += c.n; say(`${p.name} recebe ${fmt(c.n)}.`); Core.snd('chip'); break;
      case 'lose': await pay(p, -1, c.n); break;
      case 'pct': await pay(p, -1, Math.min(300, Math.round(p.cash * .1))); break;
      case 'moveTo': await moveTo(p, c.i, true); await land(p, M.dice[0] + M.dice[1]); break;
      case 'back': p.pos = (p.pos - c.n + 40) % 40; renderState(); await wait(400); await land(p, M.dice[0] + M.dice[1]); break;
      case 'jail': await sendToJail(p); break;
      case 'jailcard': p.jailCards++; say(`${p.name} guarda a carta “Saída livre da Prisão”.`); break;
      case 'eachPay': for (const o of alive()) if (o.id !== p.id) { await pay(o, p.id, c.n); } break;
      case 'payEach': for (const o of alive()) if (o.id !== p.id && !p.bankrupt) await pay(p, o.id, c.n); break;
      case 'repairs': { let hs = 0, ht = 0; owned(p).forEach(t => { if (t.t === 'prop') { const k = M.props[t.i].h; if (k === 5) ht++; else hs += k; } }); const tot = hs * c.a + ht * c.b; say(`${p.name}: ${hs} casas e ${ht} hotéis = ${fmt(tot)}.`); await pay(p, -1, tot); break; }
      case 'nearest': {
        let tgt = p.pos;
        for (let k = 1; k <= 40; k++) { const q = (p.pos + k) % 40; if (COMPS.includes(q)) { tgt = q; break; } }
        await moveTo(p, tgt, true);
        await land(p, M.dice[0] + M.dice[1], { mult: 2 }); break;
      }
      default: break;
    }
  }

  // ---------------- dinheiro ----------------
  async function pay(p, toId, amount) {
    amount = Math.round(amount); if (amount <= 0) return true;
    if (p.cash < amount) { await raiseFunds(p, amount, toId); if (p.bankrupt) return false; }
    p.cash -= amount; if (toId >= 0) M.players[toId].cash += amount;
    renderState(); Core.snd('chip'); await wait(250); return true;
  }
  function liquidPotential(p) {
    let v = p.cash;
    owned(p).forEach(t => { const pr = M.props[t.i]; if (t.t === 'prop') v += pr.h * t.hc / 2; if (!pr.mort) v += mortVal(t); });
    return v;
  }
  async function raiseFunds(p, need, toId) {
    if (liquidPotential(p) < need) { await declareBankrupt(p, toId); return; }
    if (isRemote(p)) {
      while (p.cash < need) {
        const r = await askRemote(p, 'raise', { need, to: toId }, 90000, 'auto');
        if (r === 'b') { await declareBankrupt(p, toId); return; }
        if (r === 'auto') { aiRaise(p, need); break; }
        if (p.cash < need) notify(p, `Você ainda precisa de ${fmt(need - p.cash)}.`);
      }
    } else if (p.human) {
      while (p.cash < need) {
        const ui = manageNode(p, need);
        const r = await Core.modal({ title: `Levantar dinheiro: ${fmt(need)}`, body: ui.node, dismiss: false, buttons: [{ text: 'Declarar falência', cls: 'danger', value: 'b' }, { text: 'Pagar', cls: 'primary', value: 'p' }] });
        if (r === 'b') { await declareBankrupt(p, toId); return; }
        if (p.cash < need) Core.toast(`Você ainda precisa de ${fmt(need - p.cash)}.`);
      }
    } else aiRaise(p, need);
    if (p.cash < need) await declareBankrupt(p, toId);
  }
  async function declareBankrupt(p, toId) {
    const cred = toId >= 0 ? M.players[toId] : null;
    M.nBank = (M.nBank || 0) + 1;
    say(`💥 ${p.name} FALIU${cred ? ` (credor: ${cred.name})` : ''}!`); Core.snd('lose');
    owned(p).forEach(t => { if (t.t === 'prop') M.props[t.i].h = 0; });
    if (cred) {
      cred.cash += p.cash; cred.jailCards += p.jailCards;
      owned(p).forEach(t => { const pr = M.props[t.i]; pr.owner = cred.id; if (pr.mort) { const fee = Math.ceil(mortVal(t) * .1); cred.cash -= Math.min(cred.cash, fee); } });
    } else owned(p).forEach(t => { const pr = M.props[t.i]; pr.owner = -1; pr.mort = false; });
    p.cash = 0; p.debt = 0; p.bankrupt = true; p.jailCards = 0; p.jail = 0;
    renderState(); await wait(1200);
  }

  // ---------------- compra e leilão ----------------
  async function offerBuy(p, i) {
    const t = T[i]; let choice;
    if (p.human) choice = await humanBuy(p, i); else choice = aiWantsBuy(p, i) ? 'buy' : 'auction';
    if (choice === 'buy' && p.cash >= t.p) {
      p.cash -= t.p; M.props[i].owner = p.id; say(`${p.name} comprou ${t.n} por ${fmt(t.p)}.`); Core.snd('chip'); renderState(); await wait(500);
    } else await auction(i, p);
  }
  function humanBuy(p, i) {
    if (isRemote(p)) return askRemote(p, 'buy', { i }, 45000, 'auction');
    return buyDialog(p, i);
  }
  async function buyDialog(p, i) {
    const t = T[i];
    while (true) {
      if (M.mode === 'guest' && !M.dlg) return undefined;           // o prazo acabou enquanto gerenciava
      const body = h('div', null, t.g ? artBox(t) : null, h('div', { class: 'tcard-head', style: { background: t.g ? GR[t.g].c : '#6a5a1f' } }, (t.ic || '') + ' ' + t.n),
        h('p', null, `Preço: ${fmt(t.p)} · Seu dinheiro: ${fmt(p.cash)}`),
        t.g ? h('div', { class: 'small muted' }, `Aluguel ${fmt(t.r[0])} · com hotel ${fmt(t.r[5])} · cada casa ${fmt(t.hc)}`) : h('div', { class: 'small muted' }, 'Aluguel: dados × multiplicador (cresce com o nº de companhias).'));
      const btns = [];
      if (p.cash >= t.p) btns.push({ text: `Comprar ${fmt(t.p)}`, cls: 'primary', value: 'buy' });
      else btns.push({ text: '🏗 Levantar dinheiro', cls: 'blue', value: 'manage' });
      btns.push({ text: 'Leilão', cls: 'ghost', value: 'auction' });
      const r = await Core.modal({ title: 'Propriedade livre!', body, buttons: btns, dismiss: false, ref: M.dlgRef });
      if (r === 'manage') { await openManage(p); continue; }
      return r || 'auction';
    }
  }
  async function auction(i, starter) {
    const t = T[i]; say(`Leilão de ${t.n}!`);
    const order = []; for (let k = 1; k <= M.N; k++) { const q = M.players[(starter.id + k) % M.N]; if (!q.bankrupt) order.push(q); }
    const active = order.map(q => q.id);
    let bid = 0, leader = -1, idx = 0; const passed = new Set();
    for (let guard = 0; guard < 400; guard++) {
      const q = order[idx % order.length]; idx++;
      if (passed.has(q.id) || q.id === leader) { if (leader >= 0 && active.filter(id => !passed.has(id)).length <= 1) break; if (leader < 0 && passed.size === active.length) break; continue; }
      let nb = q.human ? await humanBid(q, i, bid, leader) : aiBid(q, i, bid);
      if (nb > bid && nb <= q.cash) { bid = nb; leader = q.id; say(`${q.name} oferece ${fmt(bid)}.`); await wait(500); }
      else passed.add(q.id);
      const remaining = active.filter(id => !passed.has(id));
      if (leader >= 0 && remaining.length <= 1) break;
      if (leader < 0 && passed.size === active.length) break;
    }
    if (leader >= 0) {
      const w = M.players[leader]; w.cash -= bid; M.props[i].owner = leader;
      say(`${w.name} arrematou ${t.n} por ${fmt(bid)}!`); Core.snd('chip');
    } else say(`Ninguém quis ${t.n}. Fica sem dono.`);
    renderState(); await wait(600);
  }
  async function humanBid(p, i, bid, leader) {
    if (isRemote(p)) return +(await askRemote(p, 'bid', { i, bid, leader }, 25000, 0)) || 0;
    return bidDialog(p, i, bid, leader);
  }
  async function bidDialog(p, i, bid, leader) {
    const t = T[i];
    const opts = [10, 50, 100].filter(n => bid + n <= p.cash);
    const body = h('div', null, h('div', { class: 'tcard-head', style: { background: t.g ? GR[t.g].c : '#6a5a1f' } }, t.n),
      h('p', null, `Lance atual: ${bid ? fmt(bid) + ' (' + M.players[leader].name + ')' : 'nenhum'} · Preço de tabela: ${fmt(t.p)}`), h('div', { class: 'small muted' }, `Seu dinheiro: ${fmt(p.cash)}`));
    const buttons = opts.map(n => ({ text: `+${n}`, cls: 'primary', value: bid + n })); buttons.push({ text: 'Passar', cls: 'ghost', value: 0 });
    if (!opts.length && bid === 0 && p.cash >= 10) buttons.unshift({ text: `Dar ${fmt(Math.min(p.cash, 10))}`, cls: 'primary', value: Math.min(p.cash, 10) });
    return (await Core.modal({ title: 'Leilão', body, buttons, dismiss: false, ref: M.dlgRef })) || 0;
  }

  // ---------------- prisão ----------------
  async function jailTurn(p) {
    let choice = p.human ? await humanJail(p) : aiJail(p);
    if (choice === 'card' && p.jailCards > 0) { p.jailCards--; p.jail = 0; say(`${p.name} usou a carta e saiu da Prisão.`); return { free: true }; }
    if (choice === 'pay' && p.cash >= 50) { await pay(p, -1, 50); p.jail = 0; say(`${p.name} pagou $50 e saiu da Prisão.`); return { free: true }; }
    const d = await doRoll(p);
    if (d[0] === d[1]) { p.jail = 0; say(`${p.name} tirou dobles e saiu da Prisão!`); return { dice: d }; }
    p.jail++;
    if (p.jail > 3) { say(`${p.name} cumpriu a pena: paga $50 e sai.`); await pay(p, -1, 50); if (p.bankrupt) return {}; p.jail = 0; return { dice: d }; }
    say(`${p.name} continua preso (${p.jail - 1}/3).`); await wait(700); return { stay: true };
  }
  async function humanJail(p) {
    if (isRemote(p)) return askRemote(p, 'jail', {}, 30000, 'roll');
    setCtl('wait');
    return jailDialog(p);
  }
  async function jailDialog(p) {
    const btns = [{ text: 'Tentar dobles', cls: 'ghost', value: 'roll' }];
    if (p.cash >= 50) btns.unshift({ text: 'Pagar $50', cls: 'primary', value: 'pay' });
    if (p.jailCards) btns.unshift({ text: 'Usar carta 🎟', cls: 'good', value: 'card' });
    return (await Core.modal({ title: '🚓 Você está na Prisão', body: `Tentativa ${p.jail} de 3. Pague $50, use uma carta ou tente tirar dobles.`, buttons: btns, dismiss: false, ref: M.dlgRef })) || 'roll';
  }

  // ---------------- construção / hipoteca (direto no terreno) ----------------
  function canBuild(p, i) {
    const t = T[i], pr = M.props[i]; if (t.t !== 'prop' || pr.owner !== p.id || pr.mort || pr.h >= 5) return false;
    return p.cash >= t.hc;
  }
  function doBuild(p, i) { const pr = M.props[i], hc = T[i].hc; M.nBuilt = (M.nBuilt || 0) + 1; pr.h++; p.cash -= hc; }
  /** hotel direto: paga as casas que faltam (5 − casas atuais) e já recebe o hotel */
  const hotelCost = i => (5 - M.props[i].h) * T[i].hc;
  function canHotel(p, i) {
    const t = T[i], pr = M.props[i];
    return t.t === 'prop' && pr.owner === p.id && !pr.mort && pr.h < 5 && p.cash >= hotelCost(i);
  }
  function doHotel(p, i) { const pr = M.props[i]; M.nBuilt = (M.nBuilt || 0) + (5 - pr.h); p.cash -= hotelCost(i); pr.h = 5; }
  function canSell(p, i) {
    const t = T[i], pr = M.props[i]; if (t.t !== 'prop' || pr.owner !== p.id || pr.h <= 0) return false;
    return true;
  }
  function doSell(p, i) { const pr = M.props[i]; pr.h--; p.cash += T[i].hc / 2; }
  function canMortgage(p, i) { const t = T[i], pr = M.props[i]; return pr.owner === p.id && !pr.mort && (t.t !== 'prop' || pr.h === 0); }
  function doMortgage(p, i) { M.props[i].mort = true; p.cash += mortVal(T[i]); }
  function canUnmortgage(p, i) { const pr = M.props[i]; return pr.owner === p.id && pr.mort && p.cash >= unmortCost(T[i]); }
  function doUnmortgage(p, i) { M.props[i].mort = false; p.cash -= unmortCost(T[i]); }

  /** Ao cair no próprio terreno o jogador pode construir */
  async function humanBuildPrompt(p, i) {
    const t = T[i];
    for (let guard = 0; guard < 6; guard++) {
      const pr = M.props[i];
      if (!canBuild(p, i)) {
        if (guard === 0 && pr.h < 5 && !pr.mort && M.props[i].owner === p.id && p.cash < t.hc) notify(p, `Sem dinheiro para construir (${fmt(t.hc)}).`);
        return;
      }
      const r = isRemote(p) ? await askRemote(p, 'build', { i }, 30000, 'no') : await buildDialog(p, i);
      if (!r || r === 'no') return;
      if (r === 'hotel' && canHotel(p, i)) { const hh = pr.h; doHotel(p, i); say(`${p.name} construiu um hotel em ${t.n}!`); if (hh === 5) return; }
      else if (canBuild(p, i)) { const hotel = pr.h === 4; doBuild(p, i); say(`${p.name} construiu ${hotel ? 'um hotel' : 'uma casa'} em ${t.n}.`); }
      else return;
      Core.snd('chip'); renderState(); await wait(350);
    }
  }
  /** pergunta (local) se constrói no terreno i: 'no' | 'house' | 'hotel' */
  async function buildDialog(p, i) {
    const t = T[i], pr = M.props[i];
    {
      const hotel = pr.h === 4;
      const body = h('div', null, artBox(t), h('div', { class: 'tcard-head', style: { background: GR[t.g].c } }, t.n),
        h('p', null, `Hoje: ${rentLabel(pr.h)} · aluguel ${fmt(t.r[pr.h])}`),
        h('p', null, `Depois: ${rentLabel(pr.h + 1)} · aluguel `, h('b', { class: 'good-t' }, fmt(t.r[pr.h + 1]))),
        h('div', { class: 'small muted' }, `Custo ${fmt(t.hc)} · Seu dinheiro ${fmt(p.cash)}`));
      const btns = [{ text: 'Agora não', cls: 'ghost', value: 'no' }];
      if (pr.h <= 3 && canHotel(p, i)) { body.append(h('p', { class: 'small', style: { marginTop: '6px' } }, `🏨 Hotel direto: ${fmt(hotelCost(i))} — aluguel `, h('b', { class: 'good-t' }, fmt(t.r[5])))); btns.push({ text: `🏨 Hotel direto ${fmt(hotelCost(i))}`, cls: 'blue', value: 'hotel' }); }
      btns.push({ text: `${hotel ? '🏨' : '🏠'} ${hotel ? 'Hotel' : 'Casa'} ${fmt(t.hc)}`, cls: 'primary', value: 'house' });
      return (await Core.modal({ title: hotel ? '🏨 Construir hotel?' : '🏠 Construir?', body, dismiss: false, buttons: btns, ref: M.dlgRef })) || 'no';
    }
  }

  /** Painel de gerenciamento (usado no menu e ao levantar dinheiro) */
  function manageNode(p, need) {
    const node = h('div', { class: 'mng' });
    const render = () => {
      node.innerHTML = '';
      node.append(h('div', { class: 'row sb', style: { marginBottom: '8px' } }, h('b', null, `Dinheiro: ${fmt(p.cash)}`), need ? h('b', { class: p.cash >= need ? 'good-t' : 'bad' }, `Precisa: ${fmt(need)}`) : h('span', { class: 'muted small' }, `Seus imóveis: 🏠${bldCount(p).h} 🏨${bldCount(p).H}`)));
      const list = owned(p);
      if (!list.length) node.append(h('p', { class: 'muted small' }, 'Você ainda não tem propriedades.'));
      const groups = {};
      list.forEach(t => { const k = t.g || 'comp'; (groups[k] = groups[k] || []).push(t); });
      Object.keys(groups).forEach(k => {
        const col = GR[k] ? GR[k].c : '#ffd166';
        node.append(h('div', { class: 'mg-head', style: { borderLeftColor: col } }, GR[k] ? GR[k].n : 'Companhias'));
        groups[k].forEach(t => {
          const pr = M.props[t.i];
          const nextR = t.t === 'prop' && pr.h < 5 ? ` → ${fmt(t.r[pr.h + 1])}` : '';
          node.append(h('div', { class: 'mg-row' },
            h('div', { class: 'grow' }, h('b', null, t.n), h('div', { class: 'small muted' }, (pr.mort ? '🔒 hipotecada' : t.t === 'prop' ? `${rentLabel(pr.h)} · aluguel ${fmt(t.r[pr.h])}${nextR}` : `${t.ic} aluguel ${COMP_MULT[nOwned(p.id, COMPS)]}× dados`))),
            t.t === 'prop' && !pr.mort && pr.h < 5 ? h('button', { class: 'btn sm' + (canBuild(p, t.i) ? '' : ' disabled'), onclick: () => { if (canBuild(p, t.i)) { op(p, 'build', t.i); render(); } } }, `${pr.h === 4 ? '🏨' : '🏠'} ${fmt(t.hc)}`) : null,
            t.t === 'prop' && !pr.mort && pr.h < 4 ? h('button', { class: 'btn sm blue' + (canHotel(p, t.i) ? '' : ' disabled'), title: 'Paga as casas que faltam e já recebe o hotel', onclick: () => { if (canHotel(p, t.i)) { op(p, 'hotel', t.i); render(); } } }, `🏨 Hotel direto ${fmt(hotelCost(t.i))}`) : null,
            t.t === 'prop' && pr.h ? h('button', { class: 'btn sm' + (canSell(p, t.i) ? '' : ' disabled'), onclick: () => { if (canSell(p, t.i)) { op(p, 'sell', t.i); render(); } } }, `Vender +${fmt(t.hc / 2)}`) : null,
            pr.mort ? h('button', { class: 'btn sm good' + (canUnmortgage(p, t.i) ? '' : ' disabled'), onclick: () => { if (canUnmortgage(p, t.i)) { op(p, 'unmort', t.i); render(); } } }, `Resgatar ${fmt(unmortCost(t))}`)
              : h('button', { class: 'btn sm' + (canMortgage(p, t.i) ? '' : ' disabled'), onclick: () => { if (canMortgage(p, t.i)) { op(p, 'mort', t.i); render(); } } }, `Hipotecar +${fmt(mortVal(t))}`)));
        });
      });
    };
    render();
    return { node, render };
  }
  async function openManage(p, o) {
    if (M.manageOpen) return; M.manageOpen = true;
    const ui = manageNode(p, 0);
    M.live.add(ui.render);                                   // convidado: o painel se atualiza quando o anfitrião confirma
    await Core.modal({ title: o && o.view ? 'Seu patrimônio' : '🏗 Gerenciar propriedades', body: ui.node, buttons: [{ text: 'Fechar', cls: 'primary', value: 1 }] });
    M.live.delete(ui.render);
    M.manageOpen = false; renderState();
  }
  /** construir, vender, hipotecar, empréstimo… (no convidado vira um pedido ao anfitrião, que confere e aplica) */
  function op(p, kind, i, n) {
    if (M.mode === 'guest') { M.P.send({ type: kind, b: i || 0, c: n || 0 }); return true; }
    i = Math.round(+i || 0); n = Math.round(+n || 0);
    const okI = i >= 0 && i < 40 && isOwnable(T[i]);
    let ok = false;
    if (kind === 'build' && okI && canBuild(p, i)) { doBuild(p, i); ok = true; if (p.uid) say(`${p.name} construiu em ${T[i].n}.`); }
    else if (kind === 'hotel' && okI && canHotel(p, i)) { doHotel(p, i); ok = true; if (p.uid) say(`${p.name} construiu um hotel em ${T[i].n}!`); }
    else if (kind === 'sell' && okI && canSell(p, i)) { doSell(p, i); ok = true; }
    else if (kind === 'mort' && okI && canMortgage(p, i)) { doMortgage(p, i); ok = true; }
    else if (kind === 'unmort' && okI && canUnmortgage(p, i)) { doUnmortgage(p, i); ok = true; }
    else if (kind === 'loan' && [100, 200, 500].includes(n) && p.debt + n <= LOAN_MAX) { p.debt += n; p.cash += n; ok = true; }
    else if (kind === 'repay' && [100, 200, 500].includes(n) && p.debt >= n && p.cash >= n) { p.debt -= n; p.cash -= n; ok = true; }
    else if (kind === 'payall' && p.debt > 0 && p.cash >= p.debt) { p.cash -= p.debt; p.debt = 0; ok = true; }
    if (ok) { if (kind === 'build' || kind === 'hotel') Core.snd('chip'); renderState(); }
    return ok;
  }

  // ---------------- banco (empréstimos) ----------------
  const LOAN_MAX = 500;
  async function openBank(p) {
    const body = h('div', null);
    const render = () => {
      body.innerHTML = '';
      body.append(h('div', { class: 'row sb' }, h('span', null, 'Dinheiro'), h('b', null, fmt(p.cash))), h('div', { class: 'row sb' }, h('span', null, 'Dívida com o banco'), h('b', { class: p.debt ? 'bad' : '' }, fmt(p.debt))),
        h('p', { class: 'small muted' }, `Limite de empréstimo: ${fmt(LOAN_MAX)}. Juros de 10% da dívida a cada passagem pelo Ponto de Partida.`),
        h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '8px' } },
          [100, 200, 500].map(n => h('button', { class: 'btn sm' + (p.debt + n <= LOAN_MAX ? '' : ' disabled'), onclick: () => { if (p.debt + n <= LOAN_MAX) { op(p, 'loan', 0, n); render(); } } }, `Pegar ${fmt(n)}`)),
          [100, 200, 500].map(n => h('button', { class: 'btn sm good' + (p.debt >= n && p.cash >= n ? '' : ' disabled'), onclick: () => { if (p.debt >= n && p.cash >= n) { op(p, 'repay', 0, n); render(); } } }, `Pagar ${fmt(n)}`)),
          h('button', { class: 'btn sm good' + (p.debt > 0 && p.cash >= p.debt ? '' : ' disabled'), onclick: () => { if (p.debt > 0 && p.cash >= p.debt) { op(p, 'payall'); render(); } } }, 'Quitar tudo')));
    };
    render();
    M.live.add(render);
    await Core.modal({ title: '🏦 Banco', body, buttons: [{ text: 'Fechar', cls: 'primary', value: 1 }] });
    M.live.delete(render);
  }

  // ============================================================
  //  AVALIAÇÃO ECONÔMICA (usada pela IA para comprar, vender e negociar)
  // ============================================================
  const HIT = .175;                                         // chance de um adversário cair numa casa específica em cada turno (≈ 7/40)
  const oppCount = pid => Math.max(1, alive().filter(o => o.id !== pid).length);
  const horizon = () => (M.limit ? clamp(M.limit - M.round, 1, 4) : 4);
  const cashMult = q => 1 + clamp((350 - q.cash) / 350, 0, 1) * .45 + (q.debt ? .08 : 0) + (q.ai ? q.ai.caution * .12 : 0);   // dinheiro vale mais para quem está apertado
  const potential = q => clamp((q.cash - 300) / 1500, 0, 1);                                                                    // quem tem caixa consegue construir
  const compInc = (n, opp) => (n <= 0 ? 0 : n * 7 * COMP_MULT[n] * HIT * opp);
  /** quanto a propriedade i vale para o jogador q (em dinheiro) */
  function worth(q, i) {
    const t = T[i], pr = M.props[i], opp = oppCount(q.id), H = horizon();
    let v;
    if (t.t === 'prop') {
      const hh = pr.h;
      v = t.p + hh * t.hc * .8 + t.r[hh] * HIT * opp * H;
      if (hh < 5) v += (t.r[Math.min(5, hh + 2)] - t.r[hh]) * HIT * opp * H * .06 * (.4 + potential(q));
    } else {
      const own = pr.owner === q.id, n = nOwned(q.id, COMPS) + (own ? 0 : 1);
      v = t.p + (compInc(n, opp) - compInc(n - 1, opp)) * H;
    }
    if (pr.mort) v *= .72;
    return v * (q.ai ? .93 + q.ai.aggr * .14 : 1);
  }
  /** receio de entregar uma propriedade a um rival que está na frente */
  function denial(q, o, i) {
    const avg = alive().reduce((a, x) => a + netWorth(x), 0) / alive().length;
    let d = .03 + (netWorth(o) > avg * 1.25 ? .08 : 0);
    if (T[i].t === 'comp' && nOwned(o.id, COMPS) >= 2) d += .06;
    return d;
  }
  const mrg = q => clamp(.035 + (M.skill - 1) * .06 - ((q.ai ? q.ai.trade : .5) - .5) * .03, -.02, .12);
  const minCash = () => 30;

  /** a IA q aceita? get = o que q recebe; give = o que q entrega; o = outro jogador */
  function aiEval(q, o, get, getCash, give, giveCash) {
    const cm = cashMult(q);
    let getV = getCash * cm, giveV = giveCash * cm;
    get.forEach(i => { getV += worth(q, i); });
    give.forEach(i => { giveV += worth(q, i) * (1 + denial(q, o, i)); });
    const margin = Math.max(getV, giveV) * mrg(q), u = getV - giveV;
    const empty = !(get.length + give.length + getCash + giveCash);
    const cashAfter = q.cash + getCash - giveCash;
    const fees = get.reduce((a, i) => a + (M.props[i].mort ? Math.ceil(mortVal(T[i]) * .1) : 0), 0);
    return { ok: !empty && u >= margin && cashAfter - fees >= minCash() && q.cash >= giveCash && o.cash >= getCash, u, margin, cm, getV, giveV };
  }
  /** se a IA recusou, calcula quanto dinheiro a mais ela aceitaria (ou null se não há acordo possível) */
  function aiCounter(q, o, get, getCash, give, giveCash) {
    let e = aiEval(q, o, get, getCash, give, giveCash);
    let net = getCash - giveCash, extra = 0;
    for (let k = 0; k < 8 && !e.ok; k++) {
      extra += Math.max(10, Math.ceil((e.margin - e.u) / e.cm / 10) * 10);
      const n2 = net + extra, g2 = Math.max(0, n2), v2 = Math.max(0, -n2);
      e = aiEval(q, o, get, g2, give, v2);
      if (g2 > o.cash || v2 > q.cash - minCash()) return null;
    }
    if (!e.ok) return null;
    const n2 = net + extra;
    if (extra > Math.max(60, Math.max(e.getV, e.giveV) * 1.6)) return null;
    return { getCash: Math.max(0, n2), giveCash: Math.max(0, -n2), extra };
  }
  function execTrade(a, b, aGive, aCash, bGive, bCash) {
    M.nTrades = (M.nTrades || 0) + 1;
    aGive.forEach(i => { M.props[i].owner = b.id; }); bGive.forEach(i => { M.props[i].owner = a.id; });
    a.cash += bCash - aCash; b.cash += aCash - bCash;
    [[aGive, b], [bGive, a]].forEach(([lst, to]) => lst.forEach(i => { if (M.props[i].mort) to.cash -= Math.min(to.cash, Math.ceil(mortVal(T[i]) * .1)); }));
    renderState(); Core.snd('chip');
  }
  const describeItems = (ids, cash) => { const a = ids.map(i => T[i].n + (M.props[i].h ? ` (${rentLabel(M.props[i].h)})` : '')); if (cash) a.push(fmt(cash)); return a.length ? a.join(' + ') : 'nada'; };

  // ---------------- negociação (jogador humano) ----------------
  async function openTrade(p) {
    if (M.tradeBusy) { Core.toast('Aguarde a resposta da proposta anterior.'); return; }
    const others = alive().filter(q => q.id !== p.id);
    if (!others.length) return;
    const pick1 = await Core.modal({ title: '🤝 Negociar com…', body: 'Escolha o adversário:', buttons: others.map(q => ({ text: `${q.emoji} ${q.name}`, cls: 'primary', value: q.id })).concat([{ text: 'Cancelar', cls: 'ghost', value: -1 }]) });
    if (pick1 < 0) return;
    const q = M.players[pick1];
    const give = new Set(), take = new Set(); let myCash = 0, hisCash = 0;
    const body = h('div', { class: 'trade' });
    const render = () => {
      body.innerHTML = '';
      const col = (title, who, set, cashGet, cashSet) => {
        const c = h('div', { class: 'tr-col' }, h('b', null, title), h('div', { class: 'small muted' }, 'Dinheiro: ' + fmt(who.cash)));
        const list = owned(who);
        if (!list.length) c.append(h('div', { class: 'muted small' }, 'sem propriedades'));
        list.forEach(t => c.append(h('button', { class: 'tr-it' + (set.has(t.i) ? ' on' : ''), onclick: () => { if (set.has(t.i)) set.delete(t.i); else set.add(t.i); render(); } }, h('i', { class: 'sw', style: { background: t.g ? GR[t.g].c : '#ffd166' } }), h('span', { class: 'grow' }, t.s), h('span', { class: 'muted' }, (M.props[t.i].h ? (M.props[t.i].h === 5 ? '🏨' : '🏠' + M.props[t.i].h) : '') + (M.props[t.i].mort ? '🔒' : '')))));
        const st = n => h('button', { class: 'btn sm', onclick: () => { cashSet(clamp(cashGet() + n, 0, who.cash)); render(); } }, (n > 0 ? '+' : '−') + Math.abs(n));
        c.append(h('div', { class: 'tr-cash' }, h('b', null, fmt(cashGet())), h('div', { class: 'row', style: { gap: '4px', justifyContent: 'center' } }, st(-100), st(-10), st(10), st(100))));
        return c;
      };
      body.append(h('div', { class: 'tr-cols' }, col('Você oferece', p, give, () => myCash, v => { myCash = v; }), col(`${q.name} entrega`, q, take, () => hisCash, v => { hisCash = v; })),
        h('div', { class: 'small muted', style: { marginTop: '8px' } }, q.human ? `${q.name} é um jogador de verdade: a proposta aparece na tela dele para aceitar ou recusar.` : 'Dica: para saber quanto a IA pede por uma propriedade, marque-a do lado dela, deixe seu dinheiro em $0 e proponha — ela responde com uma contraproposta.'));
    };
    render();
    const r = await Core.modal({ title: `🤝 Proposta para ${q.name}`, body, buttons: [{ text: 'Cancelar', cls: 'ghost', value: false }, { text: 'Propor', cls: 'primary', value: true }], dismiss: false });
    if (!r) return;
    if (!give.size && !take.size && !myCash && !hisCash) { Core.toast('Proposta vazia'); return; }
    const G = Array.from(give), Tk = Array.from(take);
    if (M.mode === 'guest') { M.P.send({ type: 'trade', b: q.id, s: [G.join('.'), Tk.join('.'), myCash, hisCash].join('|') }); Core.toast('Proposta enviada…'); return; }
    await settleTrade(p, q, G, myCash, Tk, hisCash);
  }
  /** resolve uma proposta de p para q (q pode ser IA, o anfitrião ou um convidado) */
  async function settleTrade(p, q, G, myCash, Tk, hisCash) {
    const valid = (gc, hc) => !p.bankrupt && !q.bankrupt && G.every(i => M.props[i] && M.props[i].owner === p.id) && Tk.every(i => M.props[i] && M.props[i].owner === q.id) && p.cash >= gc && q.cash >= hc;
    if (!G.length && !Tk.length && !myCash && !hisCash) { notify(p, 'Proposta vazia'); return; }
    if (!valid(myCash, hisCash)) { notify(p, 'Proposta inválida (dinheiro ou propriedades mudaram).'); return; }
    M.tradeBusy = true;
    try {
      if (q.human) {                                         // jogador de verdade: ele decide
        say(`🤝 ${p.name} fez uma proposta a ${q.name}…`);
        const ok = await offerTo(q, p, `${p.name} propõe:`, describeItems(Tk, hisCash), describeItems(G, myCash), '🤝 Proposta recebida');
        if (ok && valid(myCash, hisCash)) { execTrade(p, q, G, myCash, Tk, hisCash); say(`🤝 ${p.name} e ${q.name} fecharam negócio.`); notify(p, `${q.name} aceitou!`); }
        else { say(`${q.name} recusou a proposta de ${p.name}.`); notify(p, `${q.name} recusou a proposta.`); }
        return;
      }
      const res = aiEval(q, p, G, myCash, Tk, hisCash);
      await wait(500);
      if (res.ok) { execTrade(p, q, G, myCash, Tk, hisCash); say(`🤝 ${q.name} aceitou a troca!`); notify(p, `${q.name} aceitou!`); return; }
      const c = aiCounter(q, p, G, myCash, Tk, hisCash);
      if (c && c.getCash <= p.cash) {
        const ok = await offerTo(p, q, `${q.name} recusou a proposta, mas aceita este acordo:`, describeItems(G, c.getCash), describeItems(Tk, c.giveCash), `${q.emoji} Contraproposta de ${q.name}`);
        if (ok && valid(c.getCash, c.giveCash)) { execTrade(p, q, G, c.getCash, Tk, c.giveCash); say(`🤝 ${p.name} e ${q.name} fecharam negócio.`); notify(p, 'Negócio fechado!'); }
        else say(`${p.name} recusou a contraproposta de ${q.name}.`);
      } else { say(`${q.name} recusou a proposta.`); notify(p, `${q.name} recusou: o valor está longe do que ele aceitaria.`); }
    } finally { if (M) M.tradeBusy = false; }
  }
  /** pergunta a um humano (anfitrião ou convidado) se aceita um acordo; giveTxt/getTxt do ponto de vista dele */
  async function offerTo(target, from, verb, giveTxt, getTxt, title) {
    if (isRemote(target)) return (await askRemote(target, 'offer', { f: from.id, verb, give: giveTxt, get: getTxt, title }, 30000, 'no')) === 'yes';
    return !!(await offerDialog(from, verb, giveTxt, getTxt, title));
  }
  function offerDialog(from, verb, giveTxt, getTxt, title) {
    const body = h('div', null, h('p', null, `${from ? from.emoji + ' ' : ''}`, verb),
      h('div', { class: 'small' }, h('b', null, 'Você entrega: '), giveTxt),
      h('div', { class: 'small', style: { marginTop: '4px' } }, h('b', null, 'Você recebe: '), getTxt));
    return Core.modal({ title: title || '🤝 Proposta', body, buttons: [{ text: 'Recusar', cls: 'ghost', value: false }, { text: 'Aceitar', cls: 'primary', value: true }], dismiss: false, ref: M.dlgRef });
  }

  // ---------------- IA: iniciativa de negócios ----------------
  /** procura o melhor negócio possível para p (comprar, vender ou trocar) */
  function aiFindDeal(p) {
    const cmP = cashMult(p), deals = [], reserveP = reserve(p);
    const others = alive().filter(o => o.id !== p.id);
    const pOwned = owned(p);
    others.forEach(o => {
      const cmO = cashMult(o), oOwned = owned(o);
      // COMPRAR de o
      oOwned.forEach(x => {
        const wP = worth(p, x.i), wO = worth(o, x.i) * (1 + denial(o, p, x.i));
        const lo = wO * 1.05 / cmO, hi = wP * .97 / cmP;
        if (hi - lo < 25) return;
        const c = Math.ceil((lo + (hi - lo) * .35) / 10) * 10;
        if (p.cash - c < reserveP * .4 || c < 40) return;
        deals.push({ kind: 'buy', o, get: [x.i], give: [], cashIn: 0, cashOut: c, score: hi - lo });
      });
      // VENDER para o
      pOwned.forEach(y => {
        const wP = worth(p, y.i) * (1 + denial(p, o, y.i)), wO = worth(o, y.i);
        const lo = wP * 1.05 / cmP, hi = wO * .97 / cmO;
        if (hi - lo < 25) return;
        const c = Math.floor((lo + (hi - lo) * .55) / 10) * 10;
        if (o.cash - c < (o.human ? 60 : 40) || c < 40) return;
        deals.push({ kind: 'sell', o, get: [], give: [y.i], cashIn: c, cashOut: 0, score: (hi - lo) * (cmP > 1.15 ? 1.6 : .8) });
      });
      // TROCAR propriedades (com acerto em dinheiro)
      oOwned.forEach(x => pOwned.forEach(y => {
        if (T[x.i].t !== T[y.i].t) return;
        const uP = worth(p, x.i) - worth(p, y.i) * (1 + denial(p, o, y.i)), uO = worth(o, y.i) - worth(o, x.i) * (1 + denial(o, p, x.i));
        // p paga c a o (c<0 = recebe): uP − c·cmP ≥ 0.03·|uP| e uO + c·cmO ≥ 0.05·|uO|
        const cMax = (uP - Math.abs(uP) * .03) / cmP, cMin = (Math.abs(uO) * .05 - uO) / cmO;
        if (cMax - cMin < 25) return;
        const c = Math.round((cMin + (cMax - cMin) * .4) / 10) * 10;
        const out = Math.max(0, c), inn = Math.max(0, -c);
        if (out > p.cash - reserveP * .4 || inn > o.cash - 40) return;
        deals.push({ kind: 'swap', o, get: [x.i], give: [y.i], cashIn: inn, cashOut: out, score: (cMax - cMin) * .7 });
      }));
    });
    deals.sort((a, b) => b.score - a.score);
    return deals.length ? deals[0] : null;
  }
  async function aiInitiative(p) {
    if (M.round - p.lastTrade < 2 || M.round < 2) return;
    if (Math.random() > .15 + p.ai.trade * .6) return;
    const d = aiFindDeal(p); if (!d) return;
    const o = d.o;
    // com humano: no máximo uma oferta por rodada, para não encher a tela
    if (o.human && M.lastHumanOffer === M.round) return;
    p.lastTrade = M.round;
    M.offers = M.offers || {}; M.offers[d.kind + (o.human ? '_h' : '_a')] = (M.offers[d.kind + (o.human ? '_h' : '_a')] || 0) + 1;
    if (o.human) {
      M.lastHumanOffer = M.round;
      const verb = d.kind === 'buy' ? `quer comprar de você` : d.kind === 'sell' ? 'quer vender para você' : 'propõe uma troca';
      // ponto de vista do humano: entrega o que a IA quer receber (get) + paga cashIn; recebe o que a IA entrega (give) + cashOut
      const hGive = d.get, hGetItems = d.give, hPay = d.cashIn, hRecv = d.cashOut;
      const r = await offerTo(o, p, `${p.name} ${verb}:`, describeItems(hGive, hPay), describeItems(hGetItems, hRecv), '🤝 Proposta recebida');
      const still = hGive.every(i => M.props[i].owner === o.id) && hGetItems.every(i => M.props[i].owner === p.id);
      if (r && still && hPay <= o.cash && hRecv <= p.cash) {
        execTrade(p, o, hGetItems, hRecv, hGive, hPay);              // p é "a", o (humano) é "b"
        say(`🤝 ${o.name} fechou negócio com ${p.name}.`);
      } else say(`${o.name} recusou a oferta de ${p.name}.`);
    } else {
      const res = aiEval(o, p, d.give, d.cashOut, d.get, d.cashIn);
      if (res.ok) {
        execTrade(p, o, d.give, d.cashOut, d.get, d.cashIn);
        say(`🤝 ${p.name} e ${o.name} negociaram: ${describeItems(d.give, d.cashOut)} ⇄ ${describeItems(d.get, d.cashIn)}.`); await wait(1000);
      }
    }
  }

  // ---------------- IA: reservas, compra, leilão, construção ----------------
  const hitProb = (pid, i) => {                           // chance de algum adversário cair em i logo
    let s = 0;
    alive().forEach(o => { if (o.id === pid) return; const d = (i - o.pos + 40) % 40; if (d >= 2 && d <= 12) s += (6 - Math.abs(d - 7)) / 36; else s += .02; });
    return s;
  };
  function riskAhead(p) {                                 // maior aluguel que o jogador pode encontrar nas próximas casas
    let mx = 0;
    for (let d = 2; d <= 12; d++) {
      const i = (p.pos + d) % 40, pr = M.props[i];
      if (pr.owner >= 0 && pr.owner !== p.id && !pr.mort) mx = Math.max(mx, rentOf(i, 7, 1));
    }
    return Math.min(1200, mx);
  }
  const reserve = p => {
    const base = (70 + p.ai.caution * 230) * (M.skill < 1 ? 1.25 : M.skill > 1 ? .85 : 1);
    return Math.min(900, base + riskAhead(p) * (.35 + p.ai.caution * .35));
  };
  function aiWantsBuy(p, i) {
    const t = T[i]; if (M.skill < 1 && Math.random() < .2) return false;
    if (p.cash < t.p) { if (!aiFundPurchase(p, i)) return false; }
    const w = worth(p, i), ratio = w / t.p;
    const early = M.round <= 12 || T.filter(x => isOwnable(x) && M.props[x.i].owner < 0).length > 12;
    const after = p.cash - t.p, res = reserve(p) * (early ? .3 : .75) * (1 - p.ai.aggr * .35);
    // companhia que dá maioria / terreno caro que um rival cobiçaria: vale mais
    return ratio >= 1.12 ? after >= res * .4 : after >= res;
  }
  /** hipoteca imóveis simples para conseguir comprar algo muito bom */
  function aiFundPurchase(p, i) {
    const t = T[i]; if (p.ai.aggr < .55 || M.skill < 1) return false;
    if (worth(p, i) / t.p < 1.15) return false;
    const mortgageable = owned(p).filter(x => canMortgage(p, x.i)).sort((a, b) => worth(p, a.i) / a.p - worth(p, b.i) / b.p);
    let have = p.cash; const pick = [];
    for (const x of mortgageable) { if (have >= t.p + reserve(p) * .3) break; have += mortVal(x); pick.push(x); }
    if (have < t.p + reserve(p) * .3 || !pick.length) return false;
    pick.forEach(x => doMortgage(p, x.i)); renderState(); return true;
  }
  function aiBid(p, i, bid) {
    const t = T[i];
    let maxBid = worth(p, i) * (.8 + p.ai.aggr * .3) * (M.skill < 1 ? .8 : M.skill > 1 ? 1.05 : 1);
    maxBid = Math.min(maxBid, p.cash - reserve(p) * .35);
    const inc = Math.max(10, Math.round(t.p * .05 / 10) * 10);
    if (bid === 0) { const open = Math.floor(Math.min(Math.max(10, Math.round(t.p * .4 / 10) * 10), maxBid) / 10) * 10; return open >= 10 ? open : 0; }
    const nb = bid + inc;
    return nb <= maxBid ? nb : 0;
  }
  function aiJail(p) {
    if (p.jailCards) return 'card';
    const unowned = T.filter(t => isOwnable(t) && M.props[t.i].owner < 0).length;
    if (p.cash > 350 && unowned > 6 && riskAhead(p) < 250) return 'pay';
    if (owned(p).length >= 4 && p.cash > 600 && riskAhead(p) < 150) return 'pay';
    return 'roll';
  }
  /** vende o que for menos prejudicial para levantar dinheiro */
  function aiRaise(p, need) {
    let guard = 0;
    while (p.cash < need && guard++ < 120) {
      const acts = [];
      owned(p).forEach(t => {
        const pr = M.props[t.i];
        if (t.t === 'prop' && canSell(p, t.i) && pr.h > 0) acts.push({ loss: (t.r[pr.h] - t.r[pr.h - 1]) / (t.hc / 2), run: () => doSell(p, t.i) });
        if (canMortgage(p, t.i)) acts.push({ loss: (t.t === 'prop' ? t.r[0] * 1.5 : 7 * COMP_MULT[nOwned(p.id, COMPS)] * .5) / mortVal(t) + (t.t === 'prop' ? 0.05 : 0), run: () => doMortgage(p, t.i) });
      });
      if (!acts.length) break;
      acts.sort((a, b) => a.loss - b.loss); acts[0].run();
    }
    renderState();
  }
  async function aiPre(p) {
    // quita dívida com folga, resgata hipotecas, constrói, propõe negócios
    if (p.debt > 0 && p.cash > p.debt + reserve(p) + 200) { p.cash -= p.debt; p.debt = 0; }
    await aiBuild(p);
    if (!p.bankrupt) await aiInitiative(p);
  }
  async function aiPost(p) { await aiBuild(p); }
  /** resgata hipotecas e constrói onde o retorno é maior (pode limitar a um terreno) */
  async function aiBuild(p, only) {
    const res = reserve(p) * (1 - p.ai.aggr * .4);
    owned(p).filter(t => M.props[t.i].mort).sort((a, b) => b.p - a.p).forEach(t => { if (p.cash - unmortCost(t) >= res) doUnmortgage(p, t.i); });
    const props = () => owned(p).filter(t => t.t === 'prop' && (only == null || t.i === only));
    // empréstimo para construir quando há bom retorno e pouco caixa
    if (p.ai.aggr > .55 && M.skill >= 1 && p.debt === 0 && p.cash < res + 150 && props().some(t => canBuild({ cash: 999, id: p.id }, t.i) && !M.props[t.i].mort)) { p.debt = 300; p.cash += 300; }
    let built = 0;
    for (let guard = 0; guard < 10; guard++) {
      let best = null;
      props().forEach(t => {
        if (!canBuild(p, t.i) || p.cash - t.hc < res) return;
        const pr = M.props[t.i];
        const roi = (t.r[pr.h + 1] - t.r[pr.h]) / t.hc * (.45 + hitProb(p.id, t.i) * 1.6);
        const sc = roi;
        if (!best || sc > best.sc) best = { i: t.i, sc };
      });
      if (!best) break;
      const pr = M.props[best.i], tt = T[best.i];
      if (pr.h >= 1 && pr.h <= 3 && p.cash - hotelCost(best.i) >= res * 1.3 + 100 && p.ai.aggr > .45) { doHotel(p, best.i); built += 5 - pr.h; }
      else { doBuild(p, best.i); built++; }
    }
    if (built) { say(`${p.name} construiu ${built} melhoria(s).`); Core.snd('chip'); renderState(); await wait(700); }
  }

  // ============================================================
  //  ONLINE — o anfitrião roda a partida; cada convidado decide pelo próprio aparelho
  // ============================================================
  const myUid = () => (Core.Social && Core.Social.user && Core.Social.user.uid) || '';
  /** este aparelho controla o jogador p? */
  function isMe(p) { if (!p || !M) return false; return M.mode === 'guest' ? !!p.uid && p.uid === myUid() : !!p.human && !p.uid; }
  const isRemote = p => !!(M && M.mode === 'host' && p && p.uid);
  const myPlayer = () => M.players && M.players.find(isMe);
  function notify(p, text) {
    if (isRemote(p)) { M.notes.push({ id: ++M.noteSeq, seat: p.id, t: text }); if (M.notes.length > 6) M.notes.shift(); pubSchedule(); }
    else if (p && p.human && !p.uid && M.mode !== 'guest') Core.toast(text, 2800);
  }
  /** anfitrião: pergunta algo ao convidado (aparece no aparelho dele); passa o prazo = resposta padrão */
  function askRemote(p, kind, d, ms, def) {
    const id = ++M.askSeq, tok = M.tok;
    M.asks.push({ id, seat: p.id, kind, d: d || {}, until: Date.now() + ms });
    pubNow();
    return new Promise(res => {
      const fin = v => {
        if (!M || !M.waiters[id]) return;
        const w = M.waiters[id]; delete M.waiters[id]; clearTimeout(w.t); clearInterval(w.iv);
        M.asks = M.asks.filter(x => x.id !== id); pubSchedule(); res(v);
      };
      const w = { uid: p.uid, kind, fin };
      w.t = setTimeout(() => fin(def), ms + 1500);
      w.iv = setInterval(() => { if (!M || M.tok !== tok) { clearInterval(w.iv); clearTimeout(w.t); return; } if (M.P.online[p.uid] === false) fin(def); }, 2000);   // caiu: segue o jogo
      M.waiters[id] = w;
    });
  }
  function pubObj() {
    return {
      N: M.N, limit: M.limit, round: M.round, turn: M.turn, dice: M.dice, log: M.log.slice(-6),
      players: M.players.map(p => ({ id: p.id, name: p.name, emoji: p.emoji, face: p.face, color: p.color, human: p.human ? 1 : 0, uid: p.uid || '', cash: p.cash, debt: p.debt, pos: p.pos, jail: p.jail, jailCards: p.jailCards, bankrupt: p.bankrupt ? 1 : 0 })),
      props: M.props.map(pr => [pr.owner, pr.h, pr.mort ? 1 : 0]),
      asks: M.asks, card: M.cardEv || null, notes: M.notes, over: M.overPub || null
    };
  }
  const pubSchedule = () => { if (M && M.mode === 'host') M.P.publish(pubObj); };
  const pubNow = () => (M && M.mode === 'host' ? M.P.publishNow(pubObj()) : Promise.resolve());

  async function hostStart({ uids, players, me }) {
    M.mode = 'host'; M.tok = {}; const tok = M.tok; M.spectator = false;
    const N = Math.min(6, Math.max(M.N, uids.length + 1));
    const humans = [{ name: me.name, face: me.avatar, uid: '' }].concat(uids.map(u => ({ name: players[u].name, face: players[u].avatar, uid: u })));
    initGame(N, humans);
    buildUI(); renderState(); setCtl('wait');
    if (!(await M.P.begin(pubObj()))) { M.P.leave(false); return; }
    runGame(tok).catch(e => { if (!(e instanceof Abort)) console.error(e); });
  }
  /** anfitrião recebeu algo de um convidado */
  function onAct(uid, a) {
    if (!M || M.mode !== 'host' || !M.players) return;
    const p = M.players.find(q => q.uid === uid); if (!p) return;
    if (a.type === 'ans') { const w = M.waiters[a.a]; if (w && w.uid === uid) w.fin(a.v != null ? a.v : a.b); return; }
    if (p.bankrupt) return;
    // gerenciar, banco e negociar: só quando o jogo está esperando por ele (como no jogo local)
    const open = M.asks.some(x => x.seat === p.id && (x.kind === 'turn' || x.kind === 'raise' || x.kind === 'buy'));
    if (!open) { notify(p, 'Só dá para fazer isso na sua vez.'); return; }
    if (a.type === 'trade') {
      if (M.tradeBusy) { notify(p, 'Aguarde a proposta anterior.'); return; }
      const q = M.players[a.b], parts = String(a.s || '').split('|');
      if (!q || q.id === p.id || q.bankrupt || parts.length !== 4) return;
      const ids = x => (x ? x.split('.').map(Number).filter(i => i >= 0 && i < 40 && isOwnable(T[i])) : []);
      const G2 = Array.from(new Set(ids(parts[0]))), Tk = Array.from(new Set(ids(parts[1])));
      const mc = Math.max(0, Math.round(+parts[2] || 0)), hc = Math.max(0, Math.round(+parts[3] || 0));
      settleTrade(p, q, G2, mc, Tk, hc).catch(e => { if (!(e instanceof Abort)) console.error(e); });
      return;
    }
    if (!op(p, a.type, a.b, a.c)) notify(p, 'Não foi possível fazer isso agora.');
  }

  // ----- convidado -----
  function guestStart() {
    M.mode = 'guest'; M.tok = {}; M.players = null; M.ui = null; M.asks = []; M.seenAsk = {}; M.seenNote = M.seenNote || 0; M.overShown = false; M.lastCard = 0;
    M.box.innerHTML = ''; M.box.append(h('div', { class: 'muted center', style: { padding: '30px' } }, 'Conectando à partida…'));
  }
  function onPub(pub) {
    if (!M || M.mode !== 'guest' || !pub || !pub.players) return;
    M.N = pub.N; M.limit = pub.limit; M.round = pub.round; M.turn = pub.turn; M.dice = pub.dice || [0, 0]; M.log = pub.log || [];
    M.players = M.players || [];
    pub.players.forEach((q, i) => { M.players[i] = Object.assign(M.players[i] || {}, q, { human: !!q.human, bankrupt: !!q.bankrupt }); });
    M.players.length = pub.players.length;
    M.props = M.props && M.props.length === T.length ? M.props : T.map(() => ({ owner: -1, h: 0, mort: false }));
    (pub.props || []).forEach((x, i) => { M.props[i].owner = x[0]; M.props[i].h = x[1]; M.props[i].mort = !!x[2]; });
    M.asks = (pub.asks || []).map(a => Object.assign({ d: {} }, a, { d: a.d || {} }));
    if (!M.ui) buildUI();
    renderState(); renderLog(); guestCtl();
    M.live.forEach(f => { try { f(); } catch (e) { /* ok */ } });
    const me = myPlayer();
    (pub.notes || []).forEach(n => { if (n.id > M.seenNote) { M.seenNote = n.id; if (me && n.seat === me.id) Core.toast(n.t, 3000); } });
    if (pub.card && me && pub.card.seat === me.id && pub.card.id !== M.lastCard) { M.lastCard = pub.card.id; Core.snd('card'); Core.modal({ title: pub.card.title, body: h('div', { class: 'cardtxt' }, pub.card.tx), buttons: [{ text: 'OK', cls: 'primary', value: 1 }] }); }
    // perguntas em janela (compra, leilão, prisão, construir, proposta)
    const ids = new Set(M.asks.map(a => a.id));
    if (M.dlg && !ids.has(M.dlg.id)) { const r = M.dlgRef; M.dlg = null; if (r.close) r.close(undefined); }
    const next = me && M.asks.find(a => a.seat === me.id && a.kind !== 'turn' && a.kind !== 'raise' && !M.seenAsk[a.id]);
    if (next && !M.dlg) guestDialog(next, me);
    if (pub.over && !M.overShown) { M.overShown = true; guestOver(pub.over); }
  }
  function answer(a, v) { M.P.send(typeof v === 'number' ? { type: 'ans', a: a.id, b: v } : { type: 'ans', a: a.id, v: String(v) }); }
  async function guestDialog(a, me) {
    M.seenAsk[a.id] = 1; M.dlg = a; M.dlgRef = {};
    let v;
    try {
      if (a.kind === 'buy') v = await buyDialog(me, a.d.i);
      else if (a.kind === 'bid') v = await bidDialog(me, a.d.i, a.d.bid, a.d.leader);
      else if (a.kind === 'jail') v = await jailDialog(me);
      else if (a.kind === 'build') v = await buildDialog(me, a.d.i);
      else if (a.kind === 'offer') v = (await offerDialog(M.players[a.d.f], a.d.verb, a.d.give, a.d.get, a.d.title)) ? 'yes' : 'no';
    } finally { M.dlgRef = {}; }
    const still = M.dlg === a; M.dlg = null;
    if (still && v !== undefined) answer(a, v);
    // havia outra pergunta na fila?
    const me2 = myPlayer(), next = me2 && M.asks.find(x => x.seat === me2.id && x.kind !== 'turn' && x.kind !== 'raise' && !M.seenAsk[x.id]);
    if (next) guestDialog(next, me2);
  }
  /** barra de controle do convidado: rolar / encerrar / gerenciar / negociar / banco, ou levantar dinheiro */
  function guestCtl() {
    const c = M.ui.ctl, me = myPlayer();
    const turn = me && M.asks.find(a => a.seat === me.id && a.kind === 'turn');
    const raise = me && M.asks.find(a => a.seat === me.id && a.kind === 'raise');
    const key = (turn ? 't' + turn.id : '') + (raise ? 'r' + raise.id + ':' + me.cash : '') + (me && me.bankrupt ? 'x' : '');
    if (M.ctlKey === key && c.childElementCount) return; M.ctlKey = key;
    c.innerHTML = '';
    if (turn) {
      const roll = !!turn.d.roll;
      c.append(h('button', { class: 'btn primary lg block', onclick: e => { e.currentTarget.disabled = true; answer(turn, roll ? 'roll' : 'end'); } }, roll ? (turn.d.dbl ? '🎲 Rolar de novo' : '🎲 Rolar dados') : '⏭ Encerrar turno'),
        h('div', { class: 'row', style: { gap: '8px', width: '100%' } },
          h('button', { class: 'btn grow', onclick: () => openManage(me) }, '🏗 Gerenciar'), h('button', { class: 'btn grow', onclick: () => openTrade(me) }, '🤝 Negociar'), h('button', { class: 'btn grow', onclick: () => openBank(me) }, '🏦 Banco')));
    } else if (raise) {
      const need = raise.d.need;
      c.append(h('div', { class: 'small center', style: { padding: '4px 0' } }, `💸 Você precisa pagar ${fmt(need)} e tem ${fmt(me.cash)}. Venda construções, hipoteque ou peça empréstimo.`),
        h('div', { class: 'row', style: { gap: '8px', width: '100%' } },
          h('button', { class: 'btn grow', onclick: () => openManage(me) }, '🏗 Gerenciar'), h('button', { class: 'btn grow', onclick: () => openBank(me) }, '🏦 Banco')),
        h('div', { class: 'row', style: { gap: '8px', width: '100%' } },
          h('button', { class: 'btn danger grow', onclick: async () => { const ok = await Core.modal({ title: 'Declarar falência?', body: 'Você sai da partida e seus bens vão ao credor.', buttons: [{ text: 'Cancelar', cls: 'ghost', value: false }, { text: 'Falir', cls: 'danger', value: true }] }); if (ok) answer(raise, 'b'); } }, 'Declarar falência'),
          h('button', { class: 'btn primary grow' + (me.cash >= need ? '' : ' disabled'), onclick: () => { if (me.cash >= need) answer(raise, 'p'); else Core.toast(`Faltam ${fmt(need - me.cash)}.`); } }, `Pagar ${fmt(need)}`)));
    } else {
      const cur = M.players[M.turn];
      c.append(h('div', { class: 'muted small center grow' }, me && me.bankrupt ? 'Você faliu — acompanhando a partida.' : cur ? `⏳ Vez de ${cur.emoji} ${cur.name}…` : '⏳'));
    }
  }
  async function guestOver(o) {
    const me = myPlayer(), youWon = me && o.win === me.id;
    Core.snd(youWon ? 'win' : 'lose'); if (youWon) Core.addStat('metropoleWin');
    const body = h('div', null, h('div', null, o.text), h('div', { style: { marginTop: '8px' } }, (o.rank || []).map((r, i) => h('div', { class: 'row sb small', style: { padding: '3px 0' } }, h('span', null, `${i + 1}º ${r.e} ${r.n}`), h('b', null, r.w == null ? 'faliu' : fmt(r.w))))));
    await Core.modal({ title: youWon ? 'Você venceu! 🏆' : `${(o.rank && o.rank[0] && o.rank[0].n) || ''} venceu!`, body, buttons: [{ text: 'Sair da sala', cls: 'primary', value: 1 }], dismiss: false });
    if (M) M.P.leave(false);
  }

  Core.register('metropole', { mount, unmount, joinRoom: inv => { if (M) M.P.join(inv); } });
  window.MetropoleDebug = { render: () => renderState(), state: () => M, T, GT, worth, aiEval, aiCounter, aiFindDeal, rentOf, netWorth, COMP_MULT,
    hookP: P => { M.P = P; }, hostStart: o => hostStart(o), guestStart: () => guestStart(), onPub: p => onPub(p), onAct: (u, a) => onAct(u, a), answer: (a, v) => answer(a, v), myPlayer: () => myPlayer() };
})();
