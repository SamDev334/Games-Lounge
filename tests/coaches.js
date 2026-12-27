/* Testes dos treinadores com personalidade (falas + aberturas/gambitos). Uso: node tests/coaches.js */
const E = require('../js/chess-engine.js');
const C = require('../js/chess-coach.js');
const K = require('../js/chess-coaches.js');
let fails = 0;
const bad = m => { fails++; console.log('✗ ' + m); };

// aberturas e gambitos
const oi = (prev, mv) => K.openingInfo(prev, mv);
let o = oi(['e4', 'e5'], 'f4'); if (o.name !== 'Gambito do Rei' || !o.gambit || !o.isNew) bad('Gambito do Rei: ' + JSON.stringify(o));
o = oi(['d4', 'd5'], 'c4'); if (o.name !== 'Gambito da Dama' || !o.gambit) bad('Gambito da Dama: ' + JSON.stringify(o));
o = oi(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'], 'Bc5'); if (o.name !== 'Giuoco Piano' || o.nextGambit !== 'Gambito Evans') bad('Giuoco/Evans: ' + JSON.stringify(o));
o = oi([], 'e4'); if (o.name !== 'Abertura do Peão do Rei') bad('1.e4: ' + JSON.stringify(o));
o = oi(['e4', 'c5', 'd4', 'cxd4'], 'c3'); if (o.name !== 'Gambito Smith-Morra') bad('Smith-Morra');
console.log('aberturas: ' + K.OPENINGS.length + ' linhas, ' + K.OPENINGS.filter(x => x.gambit).length + ' gambitos');

function scen(name, sans, playedSan) {
  const g = new E.Game(), moves = [];
  for (const s of sans) { const m = g.parseSAN(s); g.play(m); moves.push(m); }
  const played = g.parseSAN(playedSan);
  const d = { fen: E.START, moves, played, depth: 5, time: 500 };
  const rv = C.review(E, d, C.analyzeCore(E, d));
  console.log(`\n=== ${name}: ${playedSan} (${rv.grade}) ===`);
  K.PERSONAS.forEach(P => {
    const out = K.compose(P, rv, { E, name: 'Ana', open: K.openingInfo(sans, rv.playedSan), phase: 'open', moveNo: Math.ceil((sans.length + 1) / 2), said: new Set() });
    if (!out.text || /\{|\}|undefined|null/.test(out.text)) bad(`${P.id}: texto com campo vazio: ${out.text}`);
    if (!out.speak) bad(`${P.id}: sem fala`);
    console.log(`  [${P.name}] ${out.text}`);
  });
  return rv;
}
scen('gambito do rei', ['e4', 'e5'], 'f4');
scen('dama de graça perdida', ['e4', 'e5', 'Nf3', 'Qh4'], 'a3');
scen('captura da dama', ['e4', 'e5', 'Nf3', 'Qh4'], 'Nxh4');
scen('permite mate', ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5'], 'Nf6');
scen('garfo de cavalo', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5'], 'Nxf7');

// comentário do próprio lance do treinador
const g = new E.Game(); g.play(g.parseSAN('e4'));
const mv = g.parseSAN('e5');
const s = K.myMove(K.PERSONAS[0], E, g.pos, mv, g.san(mv), ['e4']);
if (!/e5/.test(s)) bad('myMove: ' + s);
console.log('\nmeu lance (Scooby): ' + s);
console.log(fails ? `\n${fails} falha(s)` : '\nTreinadores OK');
process.exit(fails ? 1 : 0);
