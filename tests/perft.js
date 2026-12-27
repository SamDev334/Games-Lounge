const E = require('../js/chess-engine.js');
const tests = [
  ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 4, 197281],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
];
for (const [fen, d, exp] of tests) {
  const p = new E.Position(fen);
  const t = Date.now(); const n = p.perft(d);
  console.log(n === exp ? 'OK  ' : 'FAIL', d, n, exp, (Date.now() - t) + 'ms', 'fen-roundtrip', p.fen() === fen || p.fen());
}
// busca
const g = new E.Game();
for (let lvl = 0; lvl < 8; lvl += 1) {
  const t = Date.now(); const m = E.pickMove(g, lvl, 800);
  console.log('lvl', lvl, g.san(m), (Date.now() - t) + 'ms');
}
// mate em 1
const g2 = new E.Game('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
const s = new E.Search(g2.pos); const r = s.run({ depth: 4, time: 1000 });
console.log('mate em 1:', g2.san(r.move), r.score);
// SAN
const g3 = new E.Game(); for (const x of ['e4','e5','Nf3','Nc6','Bb5','a6','Ba4','Nf6','O-O']) { const m = g3.parseSAN(x); if(!m||!g3.play(m)) console.log('ERRO SAN', x); }
console.log(g3.history.map(h=>h.san).join(' '), '|', g3.fen());
