// Auto-teste de força: nível alto (tempo curto) contra nível baixo.  node tests/selfplay.js
const E = require('../js/chess-engine.js');
function play(whiteLvl, blackLvl, fastMs) {
  const g = new E.Game();
  for (let ply = 0; ply < 160; ply++) {
    const st = g.status(); if (st.over) return st.kind === 'mate' ? (st.winner === 0 ? '1-0' : '0-1') : '1/2-1/2 (' + st.kind + ')';
    const lvl = g.pos.turn === 0 ? whiteLvl : blackLvl;
    const m = E.pickMove(g, lvl, lvl >= 4 ? fastMs : 0);
    if (!g.play(m)) return 'ILEGAL ' + m;
  }
  return 'limite 160 lances';
}
const t = Date.now();
console.log('Nível 5 (Expert, 150ms) brancas vs Nível 1 (Fácil):', play(5, 1, 150));
console.log('Nível 1 brancas vs Nível 5 pretas:', play(1, 5, 150));
console.log('Nível 4 (Avançado) vs Nível 0 (Iniciante):', play(4, 0, 100));
console.log((Date.now() - t) + 'ms');
