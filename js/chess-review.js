/* ============================================================
   Análise de partida: motor Stockfish, classificação dos lances
   (brilhante, ótimo, melhor… capivarada), precisão, fases e PGN.
   Só a parte de cálculo; a tela fica em chess-review-ui.js.
   Funciona no navegador e no Node (testes).
   ============================================================ */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('./chess-engine.js') : root.ChessEngine;
  const VAL = [0, 1, 3, 3, 5, 9, 0];

  /** ordem usada na tabela do relatório */
  const CLASSES = {
    brilliant: { name: 'Brilhante', color: '#26c2a3' },
    great: { name: 'Ótimo', color: '#749bbf' },
    book: { name: 'Livro', color: '#d5a47d' },
    best: { name: 'Melhor', color: '#81b64c' },
    excellent: { name: 'Excelente', color: '#81b64c' },
    good: { name: 'Bom', color: '#95b776' },
    forced: { name: 'Forçado', color: '#96af8b' },
    inaccuracy: { name: 'Imprecisão', color: '#f7c631' },
    mistake: { name: 'Erro', color: '#ffa459' },
    miss: { name: 'Chance perdida', color: '#ff7769' },
    blunder: { name: 'Capivarada', color: '#fa412d' }
  };

  // ---------- avaliação ----------
  // nota = {cp} ou {mate}, sempre do ponto de vista indicado por quem chama
  const neg = s => (s.mate != null ? { mate: -s.mate, dead: s.dead } : { cp: s.cp ? -s.cp : 0 });
  /** pontos esperados (0 a 1) */
  function ep(s) {
    if (s.mate != null) return s.won || s.mate > 0 ? 1 : 0;
    return 1 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, s.cp))));
  }
  /** número único, na escala usada pelo treinador (mate ≈ 30000) */
  const num = s => (s.mate != null ? (s.won || s.mate > 0 ? 30000 - Math.abs(s.mate) : -30000 + Math.abs(s.mate)) : s.cp);
  function fmt(s) {                                              // do ponto de vista das Brancas
    if (s.result) return s.result;
    if (s.mate != null) return (s.mate < 0 ? '-' : '') + 'M' + Math.abs(s.mate);
    const v = Math.round(s.cp / 10) / 10; return (v > 0 ? '+' : '') + (v === 0 ? '0.0' : v.toFixed(1));
  }

  const uciOf = m => E.sqName(m & 127) + E.sqName((m >> 7) & 127) + ({ 2: 'n', 3: 'b', 4: 'r', 5: 'q' }[(m >> 14) & 7] || '');
  function fromUci(pos, u) {
    const from = E.nameSq(u.slice(0, 2)), to = E.nameSq(u.slice(2, 4)), pr = { n: 2, b: 3, r: 4, q: 5 }[u[4]] || 0;
    for (const m of pos.legalMoves()) if ((m & 127) === from && ((m >> 7) & 127) === to && ((m >> 14) & 7) === pr) return m;
    return 0;
  }

  // ---------- motor (Stockfish em Web Worker) ----------
  class Engine {
    constructor(worker) {
      this.w = worker; this.cur = null; this.waits = [];
      const line = t => {
        if (typeof t !== 'string') return;
        t.split('\n').forEach(l => this.line(l.trim()));
      };
      worker.onmessage = ev => line(ev.data);
      worker.onerror = e => { this.dead = true; if (e && e.preventDefault) e.preventDefault(); this.waits.forEach(x => x.no(new Error('motor'))); this.waits = []; if (this.cur) { this.cur.no(new Error('motor')); this.cur = null; } };
    }
    send(s) { this.w.postMessage(s); }
    wait(word, ms) { return new Promise((ok, no) => { const t = setTimeout(() => no(new Error('o motor não respondeu')), ms); this.waits.push({ word, ok: () => { clearTimeout(t); ok(); }, no: e => { clearTimeout(t); no(e); } }); }); }
    async init() {
      this.send('uci'); await this.wait('uciok', 30000);
      this.send('setoption name MultiPV value 2'); this.send('setoption name Hash value 16');
      this.send('isready'); await this.wait('readyok', 15000);
      return this;
    }
    line(l) {
      const i = this.waits.findIndex(x => l === x.word);
      if (i >= 0) { this.waits.splice(i, 1)[0].ok(); return; }
      const c = this.cur; if (!c) return;
      if (l.startsWith('bestmove')) { this.cur = null; c.ok(c.lines.filter(Boolean)); return; }
      const m = /^info .*?\bdepth (\d+).*? multipv (\d+) score (cp|mate) (-?\d+)( upperbound| lowerbound)?.*? pv (.+)$/.exec(l);
      if (!m || m[5]) return;
      c.lines[+m[2] - 1] = { s: { [m[3]]: +m[4] }, depth: +m[1], pv: m[6].split(' ') };
      if (c.info) c.info(c.lines.filter(Boolean));
    }
    /** -> [{s, depth, pv}] (nota de quem joga). Interrompe a busca anterior, se houver. */
    async go(fen, ucis, nodes, info) {
      while (this.cur) { this.send('stop'); try { await this.cur.p; } catch (e) { break; } }
      if (this.dead) throw new Error('motor');
      const c = { lines: [], info }; c.p = new Promise((ok, no) => { c.ok = ok; c.no = no; }); this.cur = c;
      this.send('ucinewgame');                                  // sem memória da busca anterior: a mesma partida dá sempre o mesmo resultado
      this.send('position fen ' + fen + (ucis.length ? ' moves ' + ucis.join(' ') : ''));
      this.send('go nodes ' + nodes);
      return c.p;
    }
    stop() { if (this.cur) this.send('stop'); }
    quit() { this.dead = true; if (this.cur) { this.cur.no(new Error('cancelado')); this.cur.p.catch(() => { }); this.cur = null; } this.w.terminate(); }
  }
  const URL_SF = 'js/stockfish/stockfish-19-lite-single.js';
  async function newEngine() { const e = new Engine(new Worker(URL_SF)); return e.init().catch(err => { e.quit(); throw err; }); }

  /** motor simples da casa: usado se o Stockfish não puder rodar (ex.: página aberta por file://) */
  function homeEngine() {
    return {
      home: true, quit() { }, stop() { },
      go(fen, ucis) {
        return new Promise(ok => setTimeout(() => {
          const g = new E.Game(fen); ucis.forEach(u => g.pos.make(fromUci(g.pos, u)));
          const r = new E.Search(g.pos).run({ depth: 6, time: 260, noise: 0 });
          if (!r) return ok([]);
          const s = Math.abs(r.score) > 29000 ? { mate: Math.sign(r.score) * Math.max(1, Math.ceil((30000 - Math.abs(r.score)) / 2)) } : { cp: r.score };
          ok([{ s, depth: r.depth, pv: [uciOf(r.move)] }]);
        }, 0));
      }
    };
  }

  // ---------- livro de aberturas ----------
  const norm = s => String(s).replace(/[+#!?]/g, '');
  let BOOK = null;
  function book() {
    if (BOOK) return BOOK;
    const pre = new Set(), names = new Map();
    const add = (moves, name, eco) => { let k = ''; for (const m of moves) { k += (k ? ' ' : '') + norm(m); pre.add(k); } if (name) names.set(k, { name, eco: eco || (names.get(k) || {}).eco || '' }); };
    (root.ChessBook || '').split('\n').forEach(l => { const p = l.split('|'); if (p.length === 3) add(p[2].split(' '), p[1], p[0]); });
    ((root.ChessCoaches && root.ChessCoaches.OPENINGS) || []).forEach(o => add(o.moves, o.name));
    ((root.ChessOpenings && root.ChessOpenings.list) || []).forEach(o => { if (o.cat !== 'trap') add(o.moves.map(m => m[0]), ''); });
    return (BOOK = { pre, names });
  }
  /** quantos lances iniciais são de livro e qual é a abertura */
  function opening(sans) {
    const B = book(); let k = '', n = 0, op = null;
    for (const s of sans) { k += (k ? ' ' : '') + norm(s); if (!B.pre.has(k)) break; n++; if (B.names.has(k)) op = B.names.get(k); }
    return { n, name: op ? op.name : '', eco: op ? op.eco : '' };
  }

  // ---------- sacrifício (para lances brilhantes) ----------
  /** ganho máximo de quem joga ao iniciar trocas na casa `sq` (0 se não compensa) */
  function see(pos, sq) {
    const v = VAL[pos.b[sq] & 7]; let bm = 0, bv = 99;
    for (const m of pos.legalMoves()) if (((m >> 7) & 127) === sq) { const t = VAL[pos.b[m & 127] & 7] || 50; if (t < bv) { bv = t; bm = m; } }
    if (!bm) return 0;
    pos.make(bm); const r = see(pos, sq); pos.unmake();
    return Math.max(0, v - r);
  }
  /** pos = posição DEPOIS do lance m. Retorna {sq, t, loss} da maior peça oferecida, ou null */
  function sacrifice(pos, m, capType) {
    const to = (m >> 7) & 127, promo = (m >> 14) & 7, me = pos.turn ^ 1; let best = null;
    const seen = new Set();
    for (const c of pos.legalMoves()) {
      const sq = (c >> 7) & 127, p = pos.b[sq];
      if (!p || (p >> 3) !== me || (p & 7) < 2 || seen.has(sq)) continue; seen.add(sq);
      let g = see(pos, sq); if (g <= 0) continue;
      if (promo && sq === to) g -= VAL[promo] - 1;              // só o peão foi investido
      const loss = g - VAL[capType];
      if (loss >= 2 && (!best || loss > best.loss)) best = { sq, t: p & 7, loss };
    }
    return best;
  }

  // ---------- classificação ----------
  /** x: {legal, isBook, isBest, best, second, after (notas de quem joga), prevLoss, mate, recapture, freeCapture, sac, sacDoomed} */
  function classify(x) {
    const b = ep(x.best), a = x.isBest ? Math.max(b, ep(x.after)) : ep(x.after), loss = x.isBest ? 0 : Math.max(0, b - a);
    const out = cls => ({ cls, loss });
    if (x.mate) return out(x.sac ? 'brilliant' : 'best');
    if (x.isBook && loss <= 0.10 && !(x.after.mate < 0)) return out('book');   // armadilha conhecida não é “lance de livro”
    if (x.legal === 1) return out('forced');
    if (loss <= 0.02) {
      const s2 = x.second ? ep(x.second) : null;
      if (x.sac && !x.sacDoomed && a >= 0.5 && (s2 == null || s2 < 0.95 || (x.best.mate > 0 && !(x.second.mate > 0)))) return out('brilliant');
      if (x.isBest && s2 != null && b - s2 >= 0.2 && b >= 0.4 && !x.recapture && !x.freeCapture && !x.escape) return out('great');
      return out(x.isBest ? 'best' : 'excellent');
    }
    if (loss <= 0.05) return out('good');
    if (loss <= 0.10) return out('inaccuracy');
    if (x.prevLoss >= 0.10 && a >= 0.45) return out('miss');    // o adversário errou e você não aproveitou
    return out(loss <= 0.20 ? 'mistake' : 'blunder');
  }

  /** julga o lance m na posição pos. o: {lines (busca antes do lance), after (nota depois, de quem jogou), reply (uci), prevLoss, prev, isBook, mate} */
  function judge(pos, m, o) {
    const CO = node ? require('./chess-coach.js') : root.ChessCoach, me = pos.turn, from = m & 127, to = (m >> 7) & 127;
    const capType = ((m >> 17) & 7) === 2 ? 1 : pos.b[to] & 7, L = o.lines || [], best = L[0] ? fromUci(pos, L[0].pv[0]) : m, legal = pos.legalMoves().length;
    const hang = CO.hanging(pos, me), free = capType && !CO.attackers(pos.b, to, me ^ 1).length;
    pos.make(m); const sac = sacrifice(pos, m, capType); pos.unmake();
    const doomed = !!sac && hang.some(q => q.sq === (sac.sq === to ? from : sac.sq)) && (o.reply || '').slice(2, 4) === E.sqName(sac.sq);
    const c = classify({
      legal, isBook: o.isBook, isBest: best === m, best: L[0] ? L[0].s : o.after, second: L[1] && L[1].s, after: o.after, mate: o.mate, prevLoss: o.prevLoss || 0,
      recapture: !!(o.prev && o.prev.cap && o.prev.to === to && capType), freeCapture: !!free, escape: hang.some(q => q.sq === from), sac, sacDoomed: doomed
    });
    return { c, best, sac };
  }

  // ---------- precisão ----------
  const moveAcc = (w0, w1) => (w1 >= w0 ? 100 : Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * (w0 - w1)) - 3.1669 + 1)));
  /** wins: chance das Brancas (0–100) em cada posição; first: cor de quem faz o 1º lance -> [brancas, pretas] */
  function accuracy(wins, first, perMove) {
    const n = wins.length - 1; if (n < 1) return [null, null];
    const size = Math.max(2, Math.min(8, Math.floor(n / 10))), W = [];
    for (let i = 0; i < n; i++) {
      const s = Math.max(0, Math.min(n + 1 - size, i + 2 - size)), w = wins.slice(s, s + size), m = w.reduce((a, b) => a + b, 0) / w.length;
      W.push(Math.max(.5, Math.min(12, Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / w.length))));
    }
    return [0, 1].map(c => {
      let sw = 0, sa = 0, k = 0, h = 0;
      for (let i = 0; i < n; i++) if (((i + first) & 1) === c) { const a = perMove[i]; sw += W[i]; sa += a * W[i]; k++; h += 1 / Math.max(a, 1); }
      return k ? Math.round((sa / sw + k / h) / 2 * 10) / 10 : null;
    });
  }
  const RT = [[0, 100], [40, 200], [50, 350], [60, 600], [70, 950], [75, 1200], [80, 1500], [85, 1850], [90, 2250], [95, 2650], [100, 3100]];
  /** força aproximada demonstrada na partida (estimativa a partir da precisão) */
  function rating(acc, moves) {
    if (acc == null || moves < 8) return null;
    for (let i = 1; i < RT.length; i++) if (acc <= RT[i][0]) { const [a, x] = RT[i - 1], [b, y] = RT[i]; return Math.round((x + (y - x) * (acc - a) / (b - a)) / 50) * 50; }
    return 3100;
  }
  const phaseClass = a => (a >= 95 ? 'best' : a >= 88 ? 'excellent' : a >= 78 ? 'good' : a >= 66 ? 'inaccuracy' : a >= 50 ? 'mistake' : 'blunder');

  // ---------- análise completa ----------
  const START = E.START;
  /** o: {fen, moves (números), engines, nodes, onProgress(0..1), cancelled()} */
  async function analyze(o) {
    const fen = o.fen || START, g = new E.Game(fen), first = g.pos.turn, N = o.moves.length;
    const P = [];                                                // uma ficha por posição
    const ucis = [];
    const card = () => { const st = g.status(), legal = g.pos.legalMoves().length; P.push({ turn: g.pos.turn, legal, over: st.over && st.kind !== 'repetition' && st.kind !== 'fifty' ? st : null, n: ucis.length }); };
    card();
    for (const m of o.moves) { ucis.push(uciOf(m)); if (!g.play(m)) throw new Error('lance inválido na partida'); card(); }
    let next = 0, done = 0;
    const run = async eng => {
      while (next <= N) {
        const i = next++, p = P[i];
        if (o.cancelled && o.cancelled()) throw new Error('cancelado');
        p.lines = p.over ? [] : await eng.go(fen, ucis.slice(0, i), o.nodes || 200000);
        done++; if (o.onProgress) o.onProgress(done / (N + 1));
      }
    };
    await Promise.all(o.engines.map(run));
    if (o.cancelled && o.cancelled()) throw new Error('cancelado');
    // nota de cada posição, de quem joga e das Brancas
    P.forEach((p, i) => {
      if (p.over) p.s = p.over.kind === 'mate' ? { mate: 0 } : { cp: 0 };
      else p.s = p.lines.length ? p.lines[0].s : { cp: 0 };
      p.w = p.turn === 0 ? p.s : neg(p.s);
      if (p.over) p.w = p.over.kind === 'mate' ? { mate: 0, won: p.over.winner === 0, result: p.over.winner === 0 ? '1-0' : '0-1' } : { cp: 0, result: '½-½' };
      p.win = 100 * ep(p.w);
    });
    const op = fen === START ? opening(g.history.map(x => x.san)) : { n: 0, name: '', eco: '' };
    const CO = node ? require('./chess-coach.js') : root.ChessCoach;
    const g2 = new E.Game(fen), plies = [];
    for (let i = 0; i < N; i++) {
      const A = P[i], B = P[i + 1], m = o.moves[i], H = g.history[i];
      const after = B.over && B.over.kind === 'mate' ? { mate: 1 } : neg(B.s);
      const j = judge(g2.pos, m, { lines: A.lines, after, reply: B.lines[0] ? B.lines[0].pv[0] : '', prevLoss: i ? plies[i - 1].loss : 0, prev: g.history[i - 1], isBook: i < op.n, mate: !!(B.over && B.over.kind === 'mate') });
      const { c, best, sac } = j; g2.pos.make(m);
      const w0 = A.turn === 0 ? A.win : 100 - A.win, w1 = A.turn === 0 ? B.win : 100 - B.win;
      plies.push({ i, m, san: H.san, color: A.turn, cls: c.cls, loss: c.loss, best, sac, after, bestS: A.s, line: A.lines[0] ? A.lines[0].pv : [], reply: B.lines[0] ? B.lines[0].pv : [], acc: ['book', 'forced', 'best', 'brilliant', 'great'].includes(c.cls) ? 100 : moveAcc(w0, w1) });
    }
    // fases: abertura -> meio-jogo -> final (pela quantidade de peças)
    const ph = []; { const x = new E.Game(fen); let cur = 0; for (let i = 0; i < N; i++) { let pcs = 0; for (let q = 0; q < 128; q++) { if (q & 0x88) { q += 7; continue; } const t = x.pos.b[q] & 7; if (t > 1 && t < 6) pcs++; } if (pcs <= 6) cur = 2; else if (cur === 0 && (i >= Math.max(20, op.n + 2) || pcs <= 10)) cur = 1; ph.push(cur); x.pos.make(o.moves[i]); } }
    const acc = accuracy(P.map(p => p.win), first, plies.map(p => p.acc));
    const side = c => {
      const mine = plies.filter(p => p.color === c), counts = {}; Object.keys(CLASSES).forEach(k => { counts[k] = 0; }); mine.forEach(p => { counts[p.cls]++; });
      return { acc: acc[c], counts, moves: mine.length, rating: rating(acc[c], mine.length),
        phases: [0, 1, 2].map(f => { const q = mine.filter(p => ph[p.i] === f); return q.length ? phaseClass(q.reduce((a, p) => a + p.acc, 0) / q.length) : null; }) };
    };
    return { fen, first, moves: o.moves.slice(), ucis, evals: P.map(p => p.w), wins: P.map(p => p.win), lines: P.map(p => p.lines), depth: P.map(p => (p.lines[0] ? p.lines[0].depth : 0)).sort((a, b) => a - b)[N >> 1], plies, opening: op, sides: [side(0), side(1)], home: !!o.engines[0].home };
  }

  // ---------- explicação em português ----------
  const IS = {
    brilliant: 'é brilhante!!', great: 'é um ótimo lance!', book: 'é um lance de livro.', best: 'é o melhor lance.', excellent: 'é excelente.', good: 'é um bom lance.', forced: 'é forçado: era o único lance possível.',
    inaccuracy: 'é uma imprecisão.', mistake: 'é um erro.', miss: 'é uma chance perdida.', blunder: 'é uma capivarada.'
  };
  const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);
  /** limpa frases que só valem para quem está jogando a partida */
  const tidy = a => a.filter(t => !/^mantém a melhor/.test(t) && !(/^crava/.test(t) && !/(o rei|a dama|a torre) em/.test(t)))
    .map(t => t.replace(/ e deixa o material em vantagem ou igual$/, '').replace(/ \(você ganha (\d+) ponto\(s\) de material\)/, ' (+$1 de material)'));
  /** frase do treinador para o lance p (de analyze().plies); me = cor do usuário (ou null se ele não jogou a partida) */
  function explain(R, p, me) {
    const CO = node ? require('./chess-coach.js') : root.ChessCoach;
    const who = c => (me == null ? (c ? 'As Pretas' : 'As Brancas') : c === me ? 'Você' : 'O adversário'), vb = (one, many) => (me == null ? many : one);
    const A = who(p.color), O = who(p.color ^ 1);
    const out = { head: `${p.san} ${IS[p.cls]}`, text: '' };
    if (p.cls === 'forced') return out;
    if (p.cls === 'book') { const o = opening(R.plies.slice(0, p.i + 1).map(x => x.san)); out.text = o.name ? `Abertura: ${o.name}.` : 'Uma continuação conhecida da teoria.'; return out; }
    const g = new E.Game(R.fen); for (let i = 0; i <= p.i; i++) g.pos.make(R.moves[i]);
    const reply = p.reply[0] ? fromUci(g.pos, p.reply[0]) : 0;
    let rv = null;
    try { rv = CO.review(E, { fen: R.fen, moves: R.moves.slice(0, p.i), played: p.m }, { best: p.best, bestScore: num(p.bestS), playedScore: num(p.after), reply }); } catch (e) { return out; }
    const S = [], why = tidy(rv.why);
    if (p.cls === 'brilliant') { S.push(p.sac ? `${A} ${vb('entrega', 'entregam')} ${CO.GEN[p.sac.t]} em ${E.sqName(p.sac.sq)}, e aceitar o sacrifício não resolve` : 'Difícil de encontrar'); S.push(...why.slice(0, 1).map(cap)); }
    else if (p.cls === 'great') { S.push('Era o único lance que segurava a posição'); S.push(...why.slice(0, 1).map(cap)); }
    else if (p.cls === 'best' || p.cls === 'excellent' || p.cls === 'good') {
      if (/#$/.test(p.san)) S.push('Xeque-mate! Fim de jogo'); else S.push(...why.slice(0, 2).map(cap));
      if (p.cls === 'good') S.push('Havia um lance um pouco mais forte');
    } else {
      const bm = p.bestS.mate, am = p.after.mate;
      if (p.cls === 'miss' && !(bm > 0)) S.push(`${O} ${vb('tinha errado', 'tinham errado')}, e dava para aproveitar`);
      if (bm > 0 && !(am > 0)) S.push(`${A} ${vb('tinha', 'tinham')} xeque-mate em ${bm}`);
      if (am < 0 && !(bm < 0)) S.push(`Agora ${O[0].toLowerCase() + O.slice(1)} ${vb('tem', 'têm')} xeque-mate em ${-am}`);
      const bad = rv.bad.filter(t => !/xeque-mate/.test(t)).map(t => t.replace(/^o adversário pode responder/, `${O[0].toLowerCase() + O.slice(1)} ${vb('pode', 'podem')} responder`));
      S.push(...bad.slice(0, S.length ? 1 : 2).map(cap));
      if (!S.length && rv.replyFeat) { const w = tidy(CO.whyGood(E, rv.replyFeat, rv.replySan, g.pos)); if (w.length) S.push(`Agora ${O[0].toLowerCase() + O.slice(1)} ${vb('tem', 'têm')} ${rv.replySan}, que ${w[0]}`); }
      if (!S.length) S.push('Existia um lance melhor. Toque em “Melhor” para ver');
    }
    out.text = S.map(t => (/[.!?]$/.test(t) ? t : t + '.')).join(' ');
    return out;
  }
  /** por que o melhor lance é bom */
  function explainBest(R, p) {
    const CO = node ? require('./chess-coach.js') : root.ChessCoach, g = new E.Game(R.fen); for (let i = 0; i < p.i; i++) g.pos.make(R.moves[i]);
    const san = g.san(p.best), why = tidy(CO.whyGood(E, CO.features(E, g.pos, p.best), san, g.pos)).slice(0, 2);
    return { san, head: `${san} é o melhor lance.`, text: (p.bestS.mate > 0 ? `Leva a xeque-mate em ${p.bestS.mate}. ` : '') + why.map(s => cap(s) + (/[.!?]$/.test(s) ? '' : '.')).join(' ') };
  }

  // ---------- o que o lance fez ----------
  /** pos = posição ANTES do lance. o: {prev (lance anterior do histórico), facts (só fatos visíveis, sem apontar ameaças: usado online)}
      -> [{ic, t}] do mais importante ao menos importante */
  function describe(pos, m, o) {
    const CO = node ? require('./chess-coach.js') : root.ChessCoach; o = o || {};
    const was = pos.inCheck(), f = CO.features(E, pos, m), G = CO.GEN, at = q => E.sqName(q), to = at(f.to), out = [], add = (ic, t) => out.push({ ic, t });
    const fem = f.t === 4 || f.t === 5;
    let kinds = 0, direct = false, openFile = false;
    pos.make(m);
    if (f.check) { const k = pos.kp[pos.turn]; kinds = CO.attackers(pos.b, k, pos.turn ^ 1).length; direct = CO.attacksFrom(pos.b, f.to).includes(k); }
    if (f.t === 4) { openFile = true; for (let r = 0; r < 8; r++) if ((pos.b[r * 16 + (f.to & 7)] & 7) === 1) openFile = false; }
    pos.unmake();
    if (f.mate) add('👑', 'Xeque-mate!');
    if (f.castle) add('🏰', ((m >> 17) & 7) === 3 ? 'Roque pequeno: rei protegido e torre em jogo' : 'Roque grande: rei protegido e torre no centro');
    if (f.capType) {
      const re = o.prev && o.prev.cap && o.prev.to === f.to;
      add('⚔️', f.ep ? `Captura o peão en passant em ${to}` : `${re ? 'Recaptura' : 'Captura'} ${G[f.capType]} em ${to}` + (f.t === 5 && f.capType === 5 ? ' e força a troca de damas' : f.t !== f.capType ? ` com ${G[f.t]}` : ''));
    }
    if (f.promo) add('👑', `Promove o peão a ${CO.NAME[f.promo]}`);
    if (f.check && !f.mate) add('⚡', kinds > 1 ? 'Xeque duplo!' : !direct && !f.castle ? 'Xeque descoberto!' : 'Dá xeque');
    if (was) add('🛡️', f.t === 6 ? 'Defesa: o rei foge do xeque' : f.capType ? 'Defesa: elimina a peça que dava xeque' : `Defesa: bloqueia o xeque com ${G[f.t]}`);
    if (!o.facts && !f.mate) {
      if (f.fork) { const h = f.hits.filter(x => x.t === 6 || CO.VAL[x.t] > CO.VAL[f.t] || !x.def).slice(0, 2); add('🍴', `Garfo: ataca ${h.map(x => G[x.t] + ' em ' + at(x.sq)).join(' e ')}`); }
      if (f.pin && f.pin.bt > 3 && f.pin.pt !== 1) add('📌', `Crava ${G[f.pin.pt]} em ${at(f.pin.pinned)} diante d${G[f.pin.bt]}`);
      if (f.threats.length && !f.fork) add('🎯', `Ataque: mira ${G[f.threats[0].t]} em ${at(f.threats[0].sq)}`);
      if (f.fixed.length && !was) add('🛡️', `Defesa: protege ${G[f.fixed[0].t]} em ${at(f.fixed[0].sq)}`);
      if (f.escaped && !was && !f.capType) add('↩️', `Tira ${G[f.t]} do ataque`);
      if (f.passed && !f.promo) add('🚀', 'Avança um peão passado');
    }
    if (f.develops && !f.capType) add('♞', `Desenvolve ${G[f.t]} em ${to}`);
    if (f.centerPawn) add('📍', 'Ocupa o centro com o peão');
    if (f.t === 4 && openFile && !f.capType) add('🛣️', `Leva a torre à coluna aberta (${to[0]})`);
    if (!out.length) add(f.t === 1 ? '♟️' : '➡️', f.t === 1 ? `Avança o peão até ${to}` : `Leva ${G[f.t]} para ${to}`);
    return out;
  }
  /** tipo da linha pelo nome: Abertura, Defesa, Gambito, Ataque ou Sistema */
  const kindOf = n => (/Contragambito/.test(n) ? 'Contragambito' : /Gambito/.test(n) ? 'Gambito' : (/^(Defesa|Ataque|Sistema)/.exec(n) || ['Abertura'])[0]);

  /** [tipo, nome sem repetir o tipo]: 'Defesa Siciliana' -> ['Defesa', 'Siciliana'] */
  const opParts = n => { const k = kindOf(n); return [k, n.startsWith(k + ' ') ? n.slice(k.length + 1) : n]; };

  /** confere um FEN; devolve o FEN completo ou lança Error */
  function checkFen(t) {
    const p = String(t || '').trim().split(/\s+/), rows = (p[0] || '').split('/'), bad = x => { throw new Error('FEN inválido: ' + x + '.'); };
    if (rows.length !== 8 || rows.some(r => !/^[pnbrqkPNBRQK1-8]+$/.test(r) || r.replace(/\d/g, d => '.'.repeat(+d)).length !== 8)) bad('o tabuleiro precisa ter 8 fileiras de 8 casas');
    if ((p[0].match(/K/g) || []).length !== 1 || (p[0].match(/k/g) || []).length !== 1) bad('é preciso ter um rei de cada cor');
    if (/[pP]/.test(rows[0] + rows[7])) bad('há peão na primeira ou na última fileira');
    const fen = [p[0], /^[wb]$/.test(p[1]) ? p[1] : 'w', /^(-|[KQkq]+)$/.test(p[2] || '') ? p[2] : '-', /^[a-h][36]$/.test(p[3] || '') ? p[3] : '-', +p[4] || 0, +p[5] || 1].join(' ');
    const g = new E.Game(fen); if (g.pos.attacked(g.pos.kp[g.pos.turn ^ 1], g.pos.turn)) bad('quem não tem a vez está em xeque');
    return fen;
  }

  // ---------- PGN ----------
  /** -> {fen, moves, tags} ; lança Error com mensagem em português */
  function parsePGN(txt) {
    const tags = {}; let s = String(txt || '').replace(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm, (_, k, v) => { if (!(k in tags)) tags[k] = v; return ''; });
    s = s.replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
    for (let q = ''; q !== s;) { q = s; s = s.replace(/\([^()]*\)/g, ' '); }
    s = s.replace(/\$\d+/g, ' ').replace(/\d+\s*\.(\s*\.\.)?|\u2026/g, ' ');
    let g; try { g = new E.Game(tags.FEN || undefined); g.legal(); } catch (e) { throw new Error('A posição inicial (FEN) do PGN é inválida.'); }
    for (const t of s.split(/\s+/)) {
      if (!t || /^[!?]+$/.test(t) || t === '..' || t === '.') continue;
      if (/^(1-0|0-1|1\/2-1\/2|½-½|\*)$/.test(t)) { if (!tags.Result) tags.Result = t; break; }
      const m = g.parseSAN(t.replace(/^([a-h](?:x[a-h])?[18])([QRBN])/, '$1=$2'));
      if (!m) throw new Error(`Não entendi o lance ${Math.floor(g.history.length / 2) + 1}${g.pos.turn ? '...' : '.'} "${t.slice(0, 12)}".`);
      g.play(m);
    }
    if (!g.history.length) throw new Error('Não encontrei nenhum lance nesse texto.');
    return { fen: tags.FEN || START, moves: g.history.map(x => x.m), tags };
  }

  const api = { CLASSES, ep, num, neg, fmt, uciOf, fromUci, Engine, newEngine, homeEngine, opening, see, sacrifice, classify, judge, accuracy, rating, analyze, explain, explainBest, describe, kindOf, opParts, checkFen, parsePGN };
  if (node) module.exports = api; else root.ChessReview = api;
})(typeof window !== 'undefined' ? window : globalThis);
