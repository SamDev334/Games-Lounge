// Análise de partida: classificação, PGN, livro, precisão e uma revisão real com o Stockfish.  node tests/review.js
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
global.window = undefined; const dir = path.join(__dirname, '..', 'js');
const E = require('../js/chess-engine.js');
{ const w = {}; new Function('window', fs.readFileSync(path.join(dir, 'chess-book.js'), 'utf8'))(w); globalThis.ChessBook = w.ChessBook; }
const R = require('../js/chess-review.js');
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? 'ok   ' : 'FALHA ') + m); };

// classificação
const base = { legal: 30, isBook: false, isBest: false, best: { cp: 0 }, second: { cp: -10 }, after: { cp: 0 }, prevLoss: 0 };
const cl = o => R.classify(Object.assign({}, base, o)).cls;
ok(cl({ isBest: true }) === 'best', 'melhor lance'); ok(cl({ after: { cp: -8 } }) === 'excellent', 'excelente'); ok(cl({ after: { cp: -40 } }) === 'good', 'bom');
ok(cl({ after: { cp: -80 } }) === 'inaccuracy', 'imprecisão'); ok(cl({ after: { cp: -170 } }) === 'mistake', 'erro'); ok(cl({ after: { cp: -500 } }) === 'blunder', 'capivarada');
ok(cl({ best: { cp: 350 }, after: { cp: 20 }, prevLoss: .3 }) === 'miss', 'chance perdida'); ok(cl({ isBest: true, second: { cp: -300 } }) === 'great', 'ótimo');
ok(cl({ isBest: true, second: { cp: -300 }, recapture: true }) === 'best', 'recaptura óbvia não é "ótimo"'); ok(cl({ isBest: true, sac: {} , best: { cp: 200 }, after: { cp: 200 } }) === 'brilliant', 'brilhante');
ok(cl({ isBest: true, sac: {}, best: { cp: 1200 }, second: { cp: 1100 }, after: { cp: 1200 } }) === 'best', 'sacrifício já ganhando de qualquer jeito não é brilhante');
ok(cl({ legal: 1, isBest: true }) === 'forced', 'forçado'); ok(cl({ best: { mate: 2 }, after: { mate: -3 } }) === 'blunder', 'troca de mates');

ok(cl({ isBook: true, after: { cp: -20 } }) === 'book' && cl({ isBook: true, after: { mate: -1 } }) === 'blunder', 'livro, mas não quando leva mate');

// PGN
const pg = R.parsePGN('[White "A"]\n[Black "B"]\n[Result "1-0"]\n\n1. e4 {[%clk 0:10:00]} e5 2. Nf3 (2. f4 exf4 (2... d5) 3. Nf3) 2... Nc6 $1 3.Bb5 a6!? ; comentário\n4. O-O 1-0');
ok(pg.moves.length === 7 && pg.tags.White === 'A', 'PGN com comentários, variantes e relógio');
let err = ''; try { R.parsePGN('1. e4 e5 2. Ke4'); } catch (e) { err = e.message; } ok(/lance 2\. "Ke4"/.test(err), 'PGN inválido avisa o lance: ' + err);
let e2 = ''; try { R.parsePGN('bom dia'); } catch (e) { e2 = e.message; } ok(!!e2, 'texto que não é PGN: ' + e2);

// livro
const op = R.opening('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 h4'.split(' ')); ok(op.n >= 10 && /Najdorf/.test(op.name), `livro: ${op.name} (${op.n} lances)`);
ok(R.opening(['h4', 'a5', 'h5', 'a4', 'Rh4']).n < 5, 'fora do livro');

// Stockfish de verdade (o mesmo arquivo que o navegador usa)
function sf() {
  const p = spawn(process.execPath, [path.join(dir, 'stockfish', 'stockfish-19-lite-single.js')], { stdio: ['pipe', 'pipe', 'ignore'] });
  let buf = ''; const w = { postMessage: s => p.stdin.write(s + '\n'), terminate: () => p.kill() };
  p.stdout.on('data', d => { buf += d; const L = buf.split('\n'); buf = L.pop(); L.forEach(l => w.onmessage({ data: l })); });
  return new R.Engine(w).init();
}
const GAMES = {
  opera: ['1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8#', p => p.some(x => x.cls === 'brilliant' && x.color === 0)],
  imortal: ['1. e4 e5 2. f4 exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5 8. Nh4 Qg5 9. Nf5 c6 10. g4 Nf6 11. Rg1 cxb5 12. h4 Qg6 13. h5 Qg5 14. Qf3 Ng8 15. Bxf4 Qf6 16. Nc3 Bc5 17. Nd5 Qxb2 18. Bd6 Bxg1 19. e5 Qxa1+ 20. Ke2 Na6 21. Nxg7+ Kd8 22. Qf6+ Nxf6 23. Be7#', p => p[34].cls === 'blunder' && p[42].san === 'Qf6+' && p[42].cls === 'best'],   // havia outro mate: o sacrifício da dama não conta como brilhante
  pastor: ['1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#', p => p[5].cls === 'blunder' && p[6].san === 'Qxf7#' && p[6].cls === 'best']
};
// descrição dos lances
const says = (moves, fen, o) => { const g = new E.Game(fen); let r; moves.split(' ').forEach(x => { const m = g.parseSAN(x), n = g.history.length; r = R.describe(g.pos, m, Object.assign({ prev: g.history[n - 1] }, o)).map(q => q.t).join('; '); g.play(m); }); return r; };
[['e4 d5 exd5 Qxd5', null, /Recaptura o peão em d5 com a dama/], ['e4 e5 Nf3', null, /Ataque: mira o peão em e5/], ['e4 e5 Nf3 Nc6', null, /Defesa: protege o peão em e5/], ['f3 e5 g4 Qh4', null, /^Xeque-mate!$/],
  ['Nc7+', 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', /Dá xeque.*Garfo/], ['Nd6+', '4k3/8/8/8/4N3/8/8/4RK2 w - - 0 1', /Xeque duplo/], ['Nc5+', '4k3/8/8/8/4N3/8/8/4RK2 w - - 0 1', /Xeque descoberto/], ['exd6', '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', /en passant/]
].forEach(([m, f, re]) => { const t = says(m, f || undefined); ok(re.test(t), `descreve ${m}: ${t}`); });
ok(!/Ataque|Defesa|Garfo|Crava/.test(says('e4 e5 Nf3', undefined, { facts: true })), 'online: sem apontar ameaças');
['8/8/8/8/8/8/8/8 w - -', 'xx', '4k3/8/8/8/8/8/8/4R1K1 w - - 0 1'].forEach(f => { let e = 0; try { R.checkFen(f); } catch (x) { e = 1; } ok(e, 'FEN inválido recusado: ' + f); });
(async () => {
  const engines = await Promise.all([sf(), sf(), sf()]);
  for (const k in GAMES) {
    const g = R.parsePGN(GAMES[k][0]), t = Date.now(), r = await R.analyze({ moves: g.moves, engines, nodes: 120000 });
    console.log(`\n${k}: ${((Date.now() - t) / 1000).toFixed(1)}s, prof. ${r.depth}, ${r.opening.name}, precisão ${r.sides.map(s => s.acc).join(' / ')}, força ${r.sides.map(s => s.rating).join(' / ')}, fases ${JSON.stringify(r.sides.map(s => s.phases))}`);
    r.plies.forEach((p, i) => { if (!['book', 'best', 'excellent'].includes(p.cls) || i > r.plies.length - 3) { const x = R.explain(r, p, k === 'pastor' ? 1 : null); console.log(`  ${Math.floor(i / 2) + 1}${i % 2 ? '...' : '.'} ${p.cls.padEnd(10)} ${R.fmt(r.evals[i])}→${R.fmt(r.evals[i + 1])}  ${x.head} ${x.text}`); } });
    ok(GAMES[k][1](r.plies), k); ok(r.sides.every(s => s.acc == null || (s.acc >= 0 && s.acc <= 100)), k + ': precisão válida');
  }
  engines.forEach(e => e.quit()); console.log(bad ? `\n${bad} FALHA(S)` : '\nAnálise OK'); process.exit(bad ? 1 : 0);
})();
