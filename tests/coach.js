/* Testes do treinador de xadrez. Uso: node tests/coach.js */
const E = require('../js/chess-engine.js');
const C = require('../js/chess-coach.js');
let fails = 0;
const bad = m => { fails++; console.log('✗ ' + m); };

function scenario(name, sans, playedSan, check) {
  const g = new E.Game();
  const moves = [];
  for (const s of sans) { const m = g.parseSAN(s); if (!m) { bad(name + ': lance inválido ' + s); return; } g.play(m); moves.push(m); }
  const played = g.parseSAN(playedSan);
  if (!played) { bad(name + ': lance jogado inválido ' + playedSan); return; }
  const d = { fen: E.START, moves, played, depth: 5, time: 600 };
  const res = C.analyzeCore(E, d);
  const rv = C.review(E, d, res);
  console.log(`\n[${name}] ${rv.icon} ${rv.title} · seu ${rv.playedSan} · melhor ${rv.bestSan} · aval ${rv.eval} · precisão ${rv.acc}%`);
  rv.lines.forEach(l => console.log('   • ' + l));
  const t = check(rv, res);
  if (t) bad(name + ': ' + t);
}

// 1) abertura normal
scenario('abertura sólida', ['e4', 'e5'], 'Nf3', rv => (['best', 'excellent', 'good'].includes(rv.grade) ? '' : 'esperava lance bom, veio ' + rv.grade));
// 2) deixar passar a dama de graça (2...Qh4?? 3.Nxh4)
scenario('captura perdida', ['e4', 'e5', 'Nf3', 'Qh4'], 'a3', rv => (['mistake', 'blunder'].includes(rv.grade) && /captura|desprotegid|material/.test(rv.lines.join(' ')) ? '' : 'esperava erro explicando a captura perdida: ' + rv.grade + ' / ' + rv.lines.join(' | ')));
// 3) capturar a dama de graça é o melhor
scenario('captura certa', ['e4', 'e5', 'Nf3', 'Qh4'], 'Nxh4', rv => (rv.grade === 'best' && /dama|captura/.test(rv.lines[0]) ? '' : 'esperava melhor lance capturando a dama: ' + rv.grade + ' ' + rv.lines[0]));
// 4) permitir mate do pastor (4.Qxf7#)
scenario('permite mate', ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5'], 'Nf6', rv => (rv.grade === 'blunder' && /mate/.test(rv.lines.join(' ')) ? '' : 'esperava erro grave por permitir mate: ' + rv.grade + ' / ' + rv.lines.join(' | ')));
// 5) deixar uma peça pendurada
scenario('peça pendurada', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'], 'Ng5', rv => (rv.grade !== 'best' ? '' : 'Ng5 ameaça f7 mas não deveria ser o melhor'));

// 6) resumo
const sm = C.summary([{ grade: 'best', acc: 100 }, { grade: 'blunder', acc: 20 }]);
if (sm.acc !== 60 || sm.counts.best !== 1 || sm.counts.blunder !== 1) bad('resumo incorreto');

console.log(fails ? `\n${fails} falha(s)` : '\nTreinador OK');
process.exit(fails ? 1 : 0);
