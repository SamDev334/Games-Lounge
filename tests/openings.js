global.window = {};
require('../js/chess-openings.js');
const E = require('../js/chess-engine.js');
let bad = 0;
for (const o of window.ChessOpenings.list) {
  const g = new E.Game();
  for (const [san] of o.moves) {
    const m = g.parseSAN(san);
    if (!m || !g.play(m)) { console.log('ILEGAL', o.id, san, 'em', g.history.map(h => h.san).join(' ')); bad++; break; }
  }
  console.log(o.id, o.moves.length, 'plies', g.history.length === o.moves.length ? 'ok' : 'x');
}
console.log(bad ? 'FALHAS: ' + bad : 'TODAS AS LINHAS LEGAIS');
