/* ============================================================
   Análise de partida: telas (início, relatório e revisão lance a lance)
   O cálculo fica em chess-review.js.
   ============================================================ */
(function () {
  'use strict';
  const { h } = Core, E = window.ChessEngine, RV = window.ChessReview, C = RV.CLASSES;
  const BAD = ['inaccuracy', 'mistake', 'miss', 'blunder'];

  // ---------- selos (desenhados aqui, em SVG) ----------
  const T = (s, z) => `<text x="12" y="${12 + z * .36}" font-size="${z}" font-weight="800" text-anchor="middle" fill="#fff" font-family="Outfit,Arial,sans-serif" letter-spacing="-.6">${s}</text>`;
  const GL = {
    brilliant: T('!!', 15), great: T('!', 16), inaccuracy: T('?!', 13.5), mistake: T('?', 15.5), blunder: T('??', 14),
    best: '<path fill="#fff" d="M12 4.6l2.2 4.7 5.1.6-3.8 3.5 1 5.1L12 16l-4.5 2.5 1-5.1L4.7 9.9l5.1-.6z"/>',
    excellent: '<path fill="#fff" d="M6 11h2.6v7H6zM9.8 17.3V11l2.7-5.6c1.4 0 2 .9 1.8 2.1l-.4 2.3h3.4c1 0 1.6.8 1.4 1.7l-1.2 5.1c-.2.8-.8 1.3-1.6 1.3h-4.5c-.6 0-1.2-.2-1.6-.6z"/>',
    good: '<path fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" d="M7 12.6l3.4 3.4L17 8.6"/>',
    book: '<path fill="#fff" d="M5 7.2c2.4-.8 4.6-.6 6.4.5v9.7c-1.8-1.1-4-1.3-6.4-.5zM19 7.2c-2.4-.8-4.6-.6-6.4.5v9.7c1.8-1.1 4-1.3 6.4-.5z"/>',
    forced: '<path fill="#fff" d="M6 10.4h6V7l6 5-6 5v-3.4H6z"/>',
    miss: '<path fill="none" stroke="#fff" stroke-width="2.9" stroke-linecap="round" d="M8.2 8.2l7.6 7.6M15.8 8.2l-7.6 7.6"/>'
  };
  const icon = k => `<svg class="rvi" viewBox="0 0 24 24" aria-label="${C[k].name}"><circle cx="12" cy="12.7" r="11" fill="#0004"/><circle cx="12" cy="12" r="11" fill="${C[k].color}"/>${GL[k]}</svg>`;

  function create(api) {
    const X = { screen: 'home', info: null, R: null, base: 0, var: [], redo: [], cur: null, sel: null, targets: new Map(), eng: null, tok: 0, el: {}, retry: null, job: null };
    const S = () => api.S(), board = () => S().board, active = () => S() && S().mode === 'review';

    // ---------- entrar e sair do modo ----------
    function enter() {
      const s = S();
      if (!X.bar) { X.bar = h('div', { class: 'evbar', title: 'Avaliação do motor' }, h('i'), h('b', { class: 'eb' }), h('b', { class: 'et' })); }
      s.holder.prepend(X.bar);
      if (X.R) { board().setFlipped(X.info.me === 1); show(X.base, X.var, {}); } else blank();
    }
    function leave() {
      stopLine(); api.stopVoice(); X.retry = null; X.sel = null; X.targets = new Map();
      if (X.bar) X.bar.remove();
      const b = board(); b.setBadge(null); b.setArrows([]); b.el.classList.remove('rv');
    }
    function destroy() { X.tok++; if (X.job) X.job.off(); if (X.eng) X.eng.quit(); X.eng = null; window.removeEventListener('keydown', onKey); }
    function blank() {
      const b = board(), g = new E.Game(); b.el.classList.remove('rv'); b.setBadge(null); b.setArrows([]); b.setFlipped(false); b.setPosition(g.pos.b, null, false); b.setMarks({});
      X.cur = null; evalBar({ cp: 0 });
    }

    // ---------- análise ----------
    async function start(info) {
      if (X.job) X.job.off();
      if (X.eng) { X.eng.quit(); X.eng = null; }
      stopLine(); X.info = info; X.R = null; X.retry = null; X.screen = 'load'; X.prog = 0;
      let off = false; const engs = [], job = X.job = { off: () => { off = true; engs.forEach(e => e.quit()); } };
      if (active()) { board().setFlipped(info.me === 1); blankTo(info); api.renderPanel(); }
      const small = window.innerWidth < 700, n = Math.max(1, Math.min(small ? 2 : 3, (navigator.hardwareConcurrency || 2) - 1));
      let R = null, err = null;
      const go = () => RV.analyze({ fen: info.fen, moves: info.moves, engines: engs, nodes: small ? 120000 : 200000, cancelled: () => off, onProgress: p => { X.prog = p; progress(); } });
      try {
        const got = await Promise.allSettled(Array.from({ length: n }, () => RV.newEngine()));
        got.forEach(x => { if (x.status === 'fulfilled') { if (off) x.value.quit(); else engs.push(x.value); } });
        if (off) return;
        if (!engs.length) throw new Error('sem motor');
        R = await go();
      } catch (e) {
        if (off || !S()) return;
        console.warn('Stockfish indisponível, usando o motor da casa:', e.message);
        engs.splice(0).forEach(x => x.quit()); engs.push(RV.homeEngine());
        try { R = await go(); } catch (e2) { err = e2; }
      }
      if (off || !S()) return;
      X.job = null; X.eng = engs.shift() || null; engs.forEach(e => e.quit());
      if (!R) { console.error(err); X.screen = 'home'; Core.toast('Não foi possível analisar esta partida'); if (active()) api.renderPanel(); return; }
      X.R = R; X.g = new E.Game(R.fen); R.moves.forEach(m => X.g.play(m));
      X.screen = 'report'; Core.snd('turn');
      if (active()) { show(R.moves.length, [], {}); if (S().tab === 'review') api.renderPanel(); }
    }
    function blankTo(info) {                                      // mostra a posição final enquanto analisa
      const g = new E.Game(info.fen); info.moves.forEach(m => g.pos.make(m));
      const b = board(); b.el.classList.remove('rv'); b.setBadge(null); b.setArrows([]); b.setPosition(g.pos.b, null, false); b.setMarks({}); evalBar({ cp: 0 }); api.syncTools();
    }
    function progress() { const e = X.el.prog; if (e && e.isConnected) { e.style.width = (X.prog * 100).toFixed(0) + '%'; X.el.pct.textContent = (X.prog * 100).toFixed(0) + '%'; } }
    function cancel() { if (X.job) X.job.off(); X.job = null; X.screen = 'home'; X.info = null; blank(); api.renderPanel(); }

    // ---------- posição mostrada ----------
    /** lance que levou à posição atual: {m, san, color, cls} */
    function lastPly() {
      if (X.var.length) return X.var[X.var.length - 1];
      return X.base ? X.R.plies[X.base - 1] : null;
    }
    function hist() { return X.g.history.slice(0, X.base).concat(X.var.map(v => v.h)); }
    function show(base, vr, o) {
      const R = X.R; o = o || {}; if (!R) return;
      const old = { base: X.base, n: X.var.length, last: lastPly() };
      X.base = Math.max(0, Math.min(R.moves.length, base)); X.var = vr || []; X.sel = null; X.targets = new Map();
      const cur = X.cur = new E.Game(R.fen); for (let i = 0; i < X.base; i++) cur.pos.make(R.moves[i]); X.var.forEach(v => cur.pos.make(v.m));
      const L = lastPly(), b = board(), anim = S().style.anim; let mv = null;
      if (o.anim && anim) {
        if (o.back && old.last) mv = { from: (old.last.m >> 7) & 127, to: old.last.m & 127, flag: 0, color: old.last.color };
        else if (L && !o.back) mv = { from: L.m & 127, to: (L.m >> 7) & 127, flag: E.mFlag(L.m), color: L.color };
      }
      b.setPosition(cur.pos.b, mv, !!mv);
      if (o.sound && L) { const cap = L.h ? L.h.cap : X.g.history[X.base - 1].cap; Core.snd(/[+#]$/.test(L.san) ? 'check' : E.mPromo(L.m) ? 'promote' : cap ? 'capture' : E.mFlag(L.m) >= 3 ? 'castle' : 'move'); }
      b.setArrows([]); paint(); bars(); update(o);
      if (X.var.length || R.free) think(); else { X.tok++; if (X.eng) X.eng.stop(); }
    }
    function paint() {
      const b = board(), L = lastPly(), pos = X.cur.pos, m = { sel: X.sel };
      if (L) m.last = [L.m & 127, (L.m >> 7) & 127];
      if (X.sel != null && S().style.legal) { m.targets = Array.from(X.targets.keys()); m.caps = m.targets.filter(t => pos.b[t]); }
      if (pos.inCheck()) m.check = pos.kp[pos.turn];
      const cls = L && L.cls && X.screen !== 'report' ? L.cls : null;
      b.el.classList.toggle('rv', !!cls); if (cls) b.el.style.setProperty('--rv', C[cls].color);
      b.setMarks(m); b.setBadge(cls ? { sq: (L.m >> 7) & 127, html: icon(cls) } : null);
      evalBar(curEval());
    }
    const curEval = () => { if (!X.R) return { cp: 0 }; if (!X.var.length) return X.R.evals[X.base]; for (let i = X.var.length - 1; i >= 0; i--) if (X.var[i].w) return X.var[i].w; return X.R.evals[X.base]; };
    function evalBar(w) {
      if (!X.bar) return;
      const p = 100 * RV.ep(w), white = p >= 50, fl = board().flipped, txt = w.result || (w.mate != null ? 'M' + Math.abs(w.mate) : Math.abs(w.cp / 100).toFixed(1));
      X.bar.classList.toggle('flip', fl); X.bar.firstChild.style.height = Math.max(w.mate != null || w.result ? 0 : 4, Math.min(w.mate != null || w.result ? 100 : 96, p)) + '%';
      const bot = X.bar.querySelector('.eb'), top = X.bar.querySelector('.et'), atBot = white !== fl;
      bot.textContent = atBot ? txt : ''; top.textContent = atBot ? '' : txt;
      bot.className = 'eb ' + (white ? 'onw' : 'onb'); top.className = 'et ' + (white ? 'onw' : 'onb');
    }
    function bars() {
      const s = S(); if (!s || !active()) return;
      const bottom = s.board.flipped ? 1 : 0;
      [[s.topBar, bottom ^ 1], [s.botBar, bottom]].forEach(([bar, c]) => {
        bar.innerHTML = ''; bar.classList.remove('turn');
        const nm = X.info ? X.info.names[c] : (c ? 'Pretas' : 'Brancas'), ac = X.R && X.R.sides[c].acc;
        bar.append(h('div', { class: 'av ' + (c ? 'blk' : 'wht') }, face(c)), h('div', { class: 'grow' }, h('div', { class: 'nm' }, nm), h('div', { class: 'cap', html: X.R ? api.captured(c, hist()) : '' })),
          ac != null ? h('div', { class: 'rv-acc sm ' + (c ? 'b' : 'w') }, ac.toFixed(1)) : '');
      });
    }
    const face = c => (!X.info || X.info.me == null ? (c ? '♟' : '♙') : X.info.me === c ? '🙂' : /^IA/.test(X.info.names[c]) ? '🤖' : '👤');

    // ---------- navegação ----------
    function go(i, o) { if (X.R.free) { jump(i); return; } X.redo = []; stopLine(); api.stopVoice(); X.retry = null; if (X.screen === 'report') { X.screen = 'step'; show(i, [], {}); api.renderPanel(); talk(); return; } show(i, [], o); talk(); }
    function next() {
      if (!X.R) return; stopLine();
      if (X.redo.length) { const v = X.redo.shift(); show(X.base, X.var.concat([v]), { anim: true, sound: true }); return; }
      if (X.R.free) return;
      if (X.ret != null && X.var.length) { const r = X.ret; X.ret = null; go(r, {}); return; }
      if (X.var.length || X.base >= X.R.moves.length) return;
      go(X.base + 1, { anim: true, sound: true });
    }
    function prev() {
      if (!X.R) return; stopLine();
      if (X.var.length) { const v = X.var.slice(0, -1); X.redo.unshift(X.var[X.var.length - 1]); if (!v.length && X.ret != null) { const r = X.ret; X.ret = null; go(r, {}); return; } X.retry = null; show(X.base, v, { anim: true, back: true }); return; }
      if (X.base) go(X.base - 1, { anim: true, back: true });
    }
    /** mesa de análise: vai para depois do lance n da linha */
    function jump(n) { stopLine(); const all = X.var.concat(X.redo); n = Math.max(0, Math.min(all.length, n)); X.redo = all.slice(n); show(0, all.slice(0, n), {}); }
    const last = () => { X.ret = null; if (X.R.free) jump(1e4); else go(X.R.moves.length); };
    function onKey(e) {
      if (!active() || !X.R || X.screen === 'load' || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName) || document.querySelector('#modal-root > *')) return;
      const f = { ArrowRight: next, ArrowLeft: prev, ArrowUp: () => go(0), ArrowDown: last }[e.key];
      if (f) { e.preventDefault(); f(); }
    }
    window.addEventListener('keydown', onKey);

    // ---------- variantes: mexer as peças durante a revisão ----------
    const pick = sq => { const map = new Map(); for (const m of X.cur.pos.legalMoves()) if ((m & 127) === sq) { const to = (m >> 7) & 127; if (!map.has(to)) map.set(to, []); map.get(to).push(m); } X.sel = sq; X.targets = map; Core.snd('select'); paint(); };
    function onDown(sq) {
      if (!X.R || (X.screen !== 'step' && X.screen !== 'free') || X.busy) return null;
      if (X.sel != null && X.targets.has(sq)) return null;
      const p = X.cur.pos.b[sq];
      if (p && (p >> 3) === X.cur.pos.turn) { stopLine(); pick(sq); return 'drag'; }
      if (X.sel != null) { X.sel = null; X.targets = new Map(); paint(); }
      return null;
    }
    function onTap(sq) { if (X.sel != null && X.targets.has(sq)) attempt(sq); }
    function onDrop(from, to) { if (X.sel === from && X.targets.has(to)) { attempt(to); return true; } return false; }
    async function attempt(to) {
      const ms = X.targets.get(to); let m = ms[0];
      if (ms.length > 1) { const pr = await api.askPromotion(X.cur.pos.turn); m = ms.find(x => ((x >> 14) & 7) === pr) || ms[0]; }
      if (X.retry) { tryMove(m); return; }
      if (X.redo.length && X.redo[0].m === m) { next(); return; }
      if (!X.var.length && X.R.moves[X.base] === m) { go(X.base + 1, { anim: true, sound: true }); return; }
      if (!X.var.length) X.ret = null;
      push(m);
    }
    /** faz o lance m na posição atual e devolve a ficha da variante */
    function mk(m) {
      const pos = X.cur.pos, g = new E.Game(pos.fen()), color = pos.turn; g.play(m); const x = g.history[0], L = lastPly(), ps = X.R.plies.slice(0, X.base).map(q => q.san).concat(X.var.map(q => q.san));
      const std = X.R.fen === E.START, a = std ? RV.opening(ps) : { name: '' }, b = std ? RV.opening(ps.concat([x.san])) : { n: 0, name: '' };
      return { m, san: x.san, color, h: x, items: RV.describe(pos, m, { prev: L && (L.h || X.g.history[X.base - 1]) }), op: b, fresh: !!b.name && b.name !== a.name, book: b.n > ps.length };
    }
    function push(m, extra) { X.solved = null; X.redo = []; const v = Object.assign(mk(m), extra); api.stopVoice(); show(X.base, X.var.concat([v]), { anim: true, sound: true }); return v; }
    /** avalia com o motor, ao vivo, a posição mostrada (e os lances da variante que ainda não têm nota) */
    async function think() {
      const tok = ++X.tok, R = X.R, vr = X.var, eng = X.eng; if (!eng) { update({}); return; }
      const nodes = 300000, ok = () => tok === X.tok && S() && X.R === R, uc = k => R.ucis.slice(0, X.base).concat(vr.slice(0, k).map(q => RV.uciOf(q.m)));
      try {
        if (!R.lines[X.base] || !R.lines[X.base].length) {          // posição inicial da mesa
          const t0 = new E.Game(R.fen).pos.turn, set = L => { if (!ok() || !L[0]) return; R.lines[X.base] = L; R.evals[X.base] = t0 === 0 ? L[0].s : RV.neg(L[0].s); if (!vr.length) { evalBar(curEval()); drawLines(); } };
          if (new E.Game(R.fen).legal().length) set(await eng.go(R.fen, uc(0), vr.length ? 120000 : nodes, set));
        }
        const g = new E.Game(R.fen); for (let i = 0; i < X.base; i++) g.play(R.moves[i]);
        for (let k = 0; k < vr.length; k++) {
          if (!ok()) return;
          const v = vr[k], end = k === vr.length - 1, before = k ? vr[k - 1].lines : R.lines[X.base];
          if (v.done) { g.play(v.m); continue; }
          const prev = g.history[g.history.length - 1]; g.play(v.m); const st = g.status(), dead = st.over && ['mate', 'stalemate', 'material'].includes(st.kind), turn = g.pos.turn;
          let lines = [];
          if (!dead) {
            const set = L => { if (!ok() || !L[0]) return; v.lines = L; v.w = turn === 0 ? L[0].s : RV.neg(L[0].s); if (end) { evalBar(v.w); drawLines(); } };
            lines = await eng.go(R.fen, uc(k + 1), end ? nodes : 120000, set); if (!ok()) return; set(lines);
          } else v.w = st.kind === 'mate' ? { mate: 0, won: st.winner === 0, result: st.winner === 0 ? '1-0' : '0-1' } : { cp: 0, result: '½-½' };
          v.lines = lines; v.done = true;
          const mate = dead && st.kind === 'mate', after = mate ? { mate: 1 } : dead ? { cp: 0 } : lines[0] ? RV.neg(lines[0].s) : { cp: 0 };
          g.undo(); const j = RV.judge(g.pos, v.m, { lines: before, after, reply: lines[0] ? lines[0].pv[0] : '', mate, prev, isBook: v.book, prevLoss: k ? vr[k - 1].loss : 0 }); g.play(v.m);
          v.loss = j.c.loss; if (!v.cls) v.cls = j.c.cls;
          if (active()) { if (end) paint(); update({}); }
        }
      } catch (e) { if (ok() && !/cancelado|motor/.test(e.message)) console.error(e); }
    }
    // “Tentar de novo”: achar um lance melhor que o jogado
    function retry(i) { stopLine(); api.stopVoice(); X.ret = i + 1; X.retry = { i, msg: '' }; show(i, [], { anim: true, back: true }); update({}); }
    async function tryMove(m) {
      const r = X.retry, p = X.R.plies[r.i], best = m === p.best, v = mk(m);
      X.busy = true; if (best) { v.cls = 'best'; }
      X.retry = r; show(X.base, [v], { anim: true, sound: true });
      if (!best) { const t0 = Date.now(); while (!v.done && Date.now() - t0 < 6000 && X.retry === r && S()) await Core.sleep(60); }
      if (!S() || X.retry !== r) { X.busy = false; return; }
      if (best || (v.done && v.loss <= .05 && m !== p.m)) { X.busy = false; X.retry = null; X.solved = best ? `Isso! ${v.san} é o melhor lance.` : `${v.san} também é um bom lance!`; Core.snd('promote'); update({}); return; }
      r.msg = `${v.san} não resolve. Tente outro lance.`; Core.snd('illegal'); board().shake(); await Core.sleep(900); X.busy = false;
      if (S() && X.retry === r && active()) show(r.i, [], { anim: true, back: true });
    }
    function showBest(i) { stopLine(); api.stopVoice(); X.retry = null; X.ret = i + 1; show(i, [], {}); push(X.R.plies[i].best, { cls: 'best', best: i }); say(RV.explainBest(X.R, X.R.plies[i])); }
    // reproduz uma linha do motor sobre o tabuleiro
    let lineIv = null;
    function stopLine() { clearInterval(lineIv); lineIv = null; }
    function playLine(ucis, max) {
      stopLine(); if (!X.var.length) X.ret = X.base; const q = ucis.slice(0, max || 6);
      const step = () => { if (!active() || !q.length) return stopLine(); const m = RV.fromUci(X.cur.pos, q.shift()); if (!m) return stopLine(); push(m); if (!q.length) stopLine(); };
      step(); if (q.length) lineIv = setInterval(step, 1100);
    }
    const lineSan = (ucis, n) => { const g = new E.Game(X.cur.pos.fen()), out = []; let no = Math.floor((X.base + X.var.length + X.R.first) / 2) + 1; ucis.slice(0, n).forEach((u, k) => { const m = RV.fromUci(g.pos, u); if (!m) return; const w = g.pos.turn === 0; g.play(m); out.push((w ? no + '. ' : k === 0 ? no + '... ' : '') + g.history[g.history.length - 1].san); if (!w) no++; }); return out.join(' '); };

    // ---------- treinador ----------
    const clean = t => t.replace(/!!/g, '!').replace(/[“”]/g, '');
    function say(x) { if (S().rvVoice) api.speak(clean(x.head + ' ' + (x.text || ''))); }
    function words() {                                             // o que o treinador diz sobre a posição atual
      const R = X.R, L = lastPly();
      if (X.retry) return { cls: null, head: 'Sua vez: encontre um lance melhor', text: X.retry.msg || `No lugar de ${R.plies[X.retry.i].san}. Mova a peça no tabuleiro.` };
      if (X.var.length) {
        if (X.solved) return { cls: L.cls || 'best', head: X.solved, text: '' };
        if (L.best != null) return Object.assign({ cls: 'best' }, RV.explainBest(R, R.plies[L.best]));
        return { cls: L.cls, head: L.cls ? `${L.san}: ${C[L.cls].name}` : `${L.san}: analisando…`, text: (L.fresh ? `${L.op.name}. ` : '') + L.items.slice(0, 3).map(x => x.t + (/[.!]$/.test(x.t) ? '' : '.')).join(' ') };
      }
      if (R.free) return { cls: null, head: 'Mesa de análise', text: 'Mova as peças dos dois lados. A cada lance eu digo a abertura, o que ele fez e a nota do Stockfish.' };
      if (!L) return { cls: null, head: 'Vamos rever a partida!', text: 'Toque em Próximo, use as setas do teclado ou clique em um lance. Você também pode mover as peças para testar ideias.' };
      return Object.assign({ cls: L.cls }, RV.explain(R, L, X.info.me));
    }
    function talk() { X.solved = null; if (X.screen !== 'step') return; update({}); if (X.base) say(words()); }

    // ---------- telas ----------
    function panel(root) { X.el = {}; ({ home, load, report, step, free })[X.screen](root); }
    const coach = (...kids) => h('div', { class: 'rv-coach' }, h('div', { class: 'rv-face', html: api.avatar() }), h('div', { class: 'rv-bub' }, ...kids));

    function home(root) {
      const cur = api.current(), games = api.games(), ta = h('textarea', { class: 'rv-pgn', rows: 4, placeholder: 'Cole aqui o PGN de uma partida (do Chess.com, do Lichess ou daqui)' }), msg = h('div', { class: 'small bad' });
      const load = () => { try { const p = RV.parsePGN(ta.value), t = p.tags; start({ d: Date.now(), names: [t.White || 'Brancas', t.Black || 'Pretas'], me: null, result: t.Result || '*', fen: p.fen, moves: p.moves }); } catch (e) { msg.textContent = '⚠ ' + e.message; } };
      const when = d => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      const known = cur && games.some(g => g.moves.join() === cur.moves.join());
      root.append(h('div', { class: 'panel' }, h('h3', null, 'Análise de partida'),
        coach(h('div', null, 'Escolha uma partida e eu mostro a precisão, os lances brilhantes, os erros e o que seria melhor.')),
        cur && !known ? h('button', { class: 'btn primary block', style: { marginTop: '12px' }, onclick: () => { if (!S().over && S().clock) return Core.toast('Termine a partida com relógio antes de analisar'); start(cur); } }, '🔍 Analisar a partida atual') : null));
      const voice = h('div', { class: 'panel' }, h('h3', null, `Voz da análise · ${api.coachName()}`), api.voiceBox());
      const fi = h('input', { type: 'text', placeholder: 'Posição em FEN (opcional)' }), fm = h('div', { class: 'small bad' });
      const canCur = cur && !(!S().over && S().clock);
      root.append(h('div', { class: 'panel' }, h('h3', null, 'Mesa de análise'), h('div', { class: 'small muted', style: { marginBottom: '10px' } }, 'Tabuleiro livre: mova os dois lados e veja, lance a lance, a abertura ou defesa, o que o lance fez e a nota do Stockfish.'), fi, fm,
        h('div', { class: 'rv-btns', style: { marginTop: '8px' } }, h('button', { class: 'btn sm good', onclick: () => { try { startFree(fi.value.trim() ? RV.checkFen(fi.value) : null); } catch (e) { fm.textContent = '⚠ ' + e.message; } } }, '▶ Abrir a mesa'),
          canCur ? h('button', { class: 'btn sm', onclick: () => startFree(cur.fen, cur.moves, cur.me === 1) }, 'Da partida atual') : null)));
      if (games.length) root.append(h('div', { class: 'panel' }, h('h3', null, 'Partidas recentes'), h('div', { class: 'rv-games' }, games.map(g =>
        h('button', { class: 'rv-game', onclick: () => start(g) }, h('span', { class: 'rs ' + (g.result === '½-½' ? 'd' : (g.result === '1-0') === (g.me === 0) ? 'w' : 'l') }, g.result === '½-½' ? '=' : (g.result === '1-0') === (g.me === 0) ? '+' : '−'),
          h('span', { class: 'grow' }, h('b', null, `${g.names[0]} × ${g.names[1]}`), h('small', null, `${g.result} · ${Math.ceil(g.moves.length / 2)} lances · ${when(g.d)}`)), h('span', { class: 'gold' }, 'Analisar'))))));
      root.append(h('div', { class: 'panel' }, h('h3', null, 'Outra partida'), ta, msg, h('button', { class: 'btn block', style: { marginTop: '8px' }, onclick: load }, 'Analisar PGN')));
      root.append(voice);
    }
    // ---------- mesa de análise ----------
    async function startFree(fen, moves, flip) {
      if (X.job) { X.job.off(); X.job = null; } stopLine(); api.stopVoice();
      const g = new E.Game(fen || E.START);
      const R = X.R = { free: true, fen: g.startFen, first: g.pos.turn, moves: [], ucis: [], evals: [{ cp: 0 }], wins: [50], lines: [null], plies: [], opening: {}, sides: [{ acc: null }, { acc: null }] };
      X.g = g; X.info = { names: ['Brancas', 'Pretas'], me: null, result: '*' }; X.retry = null; X.ret = null; X.redo = []; X.base = 0; X.var = []; X.cur = new E.Game(R.fen); X.screen = 'free';
      (moves || []).forEach(m => { const v = mk(m); X.var = X.var.concat([v]); X.cur.pos.make(m); });
      board().setFlipped(!!flip); show(0, X.var, {}); api.renderPanel(); if (X.var.length > 10) jump(X.var.length);
      if (!X.eng) { const e = await RV.newEngine().catch(() => RV.homeEngine()); if (X.eng || !S()) { e.quit(); return; } X.eng = e; if (X.R === R) think(); }
    }
    /** tabela: lance, nota, avaliação e o que ele fez */
    function table(list, cur, click) {
      const box = h('div', { class: 'rv-tb' }, h('div', { class: 'tr th' }, h('span', null, 'Lance'), h('span', null, 'Nota'), h('span', null, 'Aval.'), h('span', null, 'O que fez')));
      list.forEach((v, i) => { const n = i + X.R.first; box.append(h('button', { class: 'tr' + (i === cur ? ' cur' : ''), onclick: () => click(i + 1) },
        h('b', null, `${Math.floor(n / 2) + 1}${n % 2 ? '…' : '.'} ${v.san}`), h('span', { class: 'ic', title: v.cls ? C[v.cls].name : '', html: v.cls ? icon(v.cls) : '…' }), h('span', { class: 'ev' }, v.w ? RV.fmt(v.w) : '…'),
        h('span', { class: 'ds' }, v.fresh ? h('em', null, `📖 ${v.op.name}`) : null, v.items.slice(0, 2).map(x => h('span', null, `${x.ic} ${x.t}`))))); });
      if (!list.length) box.append(h('div', { class: 'small muted', style: { padding: '12px 6px' } }, 'Faça um lance no tabuleiro para começar.'));
      return box;
    }
    const keepIn = (m, e) => { if (!e) { m.scrollTop = 0; return; } const y = e.offsetTop; if (y < m.scrollTop + 28 || y > m.scrollTop + m.clientHeight - 48) m.scrollTop = y - m.clientHeight / 2; };
    function free(root) {
      X.el.bub = h('div', { class: 'rv-box' }); X.el.op = h('div', { class: 'rv-op' }); X.el.lines = h('div', { class: 'rv-lines' }); X.el.tb = h('div', { class: 'rv-tw' });
      const cp = (t, m) => { const ok = () => Core.toast(m); if (navigator.clipboard) navigator.clipboard.writeText(t).then(ok, () => Core.toast(t, 5000)); else Core.toast(t, 5000); };
      const b = (t, f) => h('button', { class: 'btn sm', onclick: f }, t);
      root.append(h('div', { class: 'panel rv-step' }, X.el.bub, X.el.op, X.el.lines, h('h3', { style: { margin: '12px 0 6px' } }, 'Tabela de análise'), X.el.tb,
        h('div', { class: 'rv-btns', style: { marginTop: '10px' } }, b('＋ Limpar', () => startFree()), b('📋 FEN', () => cp(X.cur.pos.fen(), 'FEN copiado!')),
          b('📊 Relatório', () => { const all = X.var.concat(X.redo); if (all.length < 2) return Core.toast('Faça pelo menos 2 lances'); start({ d: Date.now(), names: ['Brancas', 'Pretas'], me: null, result: '*', fen: X.R.fen, moves: all.map(v => v.m) }); }),
          b('← Sair da mesa', () => { X.tok++; X.screen = 'home'; X.R = null; X.info = null; X.redo = []; blank(); api.renderPanel(); }))));
      update({});
    }
    function updateFree() {
      const w = words(), box = X.el.bub, L = lastPly(); if (!box || !X.el.tb || !box.isConnected) return; box.innerHTML = '';
      const p = L && L.lines && X.var.length > 1 ? X.var[X.var.length - 2].lines : X.R.lines[0], bu = L && p && p[0] && RV.uciOf(L.m) !== p[0].pv[0] ? p[0].pv[0] : null;
      box.append(coach(h('div', { class: 'rv-head' }, w.cls ? h('span', { class: 'ic', html: icon(w.cls) }) : null, h('b', { class: 'grow', style: w.cls ? { color: C[w.cls].color } : {} }, w.head), h('span', { class: 'rv-ev ' + (RV.ep(curEval()) >= .5 ? 'w' : 'b') }, RV.fmt(curEval()))), h('div', { class: 'rv-txt' }, w.text)));
      if (bu && L.done && !['book', 'forced', 'best'].includes(L.cls)) box.append(h('div', { class: 'rv-btns' }, h('button', { class: 'btn sm grow', onclick: () => { const m0 = X.var.slice(0, -1); show(0, m0, {}); push(RV.fromUci(X.cur.pos, bu)); } }, '★ Jogar o melhor no lugar')));
      const op = L && L.op.name ? L.op : null; X.el.op.innerHTML = ''; if (op) X.el.op.append(h('small', null, RV.opParts(op.name)[0]), h('b', null, RV.opParts(op.name)[1]), op.eco ? h('span', null, op.eco) : '');
      X.el.op.classList.toggle('hide', !op); drawLines();
      const old = X.el.tb.firstChild, y = old ? old.scrollTop : 0, t = table(X.var.concat(X.redo), X.var.length - 1, jump); X.el.tb.replaceChildren(t); t.scrollTop = y; keepIn(t, t.querySelector('.cur'));
    }

    function load(root) {
      root.append(h('div', { class: 'panel' }, h('h3', null, 'Análise de partida'), coach(h('div', null, 'Estou revendo cada lance com o Stockfish…')),
        h('div', { class: 'rv-prog' }, X.el.prog = h('i')), h('div', { class: 'row sb small muted' }, h('span', null, 'Analisando'), X.el.pct = h('b', null, '0%')),
        h('button', { class: 'btn ghost block', style: { marginTop: '10px' }, onclick: cancel }, 'Cancelar')));
      progress();
    }
    function graph() {
      const R = X.R, n = Math.max(1, R.moves.length), W = R.wins, x = i => (i / n * 100).toFixed(2);
      const pts = W.map((w, i) => `${x(i)},${(100 - w).toFixed(1)}`).join(' ');
      const g = h('div', { class: 'rv-graph', title: 'Clique para ir ao lance', onclick: e => { const r = g.getBoundingClientRect(); go(Math.round((e.clientX - r.left) / r.width * n)); } });
      g.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="0,100 ${pts} 100,100" fill="#f3f3f1"/><line x1="0" x2="100" y1="50" y2="50" stroke="#8886" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>` +
        R.plies.filter(p => ['brilliant', 'great', 'mistake', 'miss', 'blunder'].includes(p.cls)).map(p => `<s style="left:${x(p.i + 1)}%;top:${(100 - W[p.i + 1]).toFixed(1)}%;background:${C[p.cls].color}"></s>`).join('') + '<u></u>';
      X.el.cursor = g.lastChild; return g;
    }
    function report(root) {
      const R = X.R, I = X.info, [w, b] = R.sides;
      const main = I.me != null ? R.sides[I.me] : null, best = main && (main.counts.brilliant ? `Você achou ${main.counts.brilliant === 1 ? 'um lance brilhante' : main.counts.brilliant + ' lances brilhantes'}! ` : main.counts.great ? `Você teve ${main.counts.great === 1 ? 'um ótimo lance' : main.counts.great + ' ótimos lances'}. ` : '');
      const bad = main ? main.counts.mistake + main.counts.miss + main.counts.blunder : 0;
      const txt = main ? `${best}${bad ? `Vamos ver ${bad === 1 ? 'o momento que pesou' : 'os ' + bad + ' momentos que pesaram'} na partida.` : 'Partida muito sólida, quase sem erros!'}` : 'Aqui está o resumo da partida. Vamos ver os momentos decisivos.';
      const line = (l, a, z, cls) => h('div', { class: 'rv-row ' + (cls || '') }, h('span', { class: 'l' }, l), a, z);
      const num = (k, s, side) => h('b', { class: side, style: { color: C[k].color } }, String(s.counts[k]));
      const who = (c, s) => h('div', { class: 'rv-who' }, h('div', { class: 'av ' + (c ? 'blk' : 'wht') }, face(c)), h('b', null, I.names[c]), h('div', { class: 'rv-acc ' + (c ? 'b' : 'w') }, s.acc == null ? '–' : s.acc.toFixed(1)));
      const table = h('div', { class: 'rv-table' });
      Object.keys(C).forEach(k => { if (k === 'forced' && !(w.counts[k] + b.counts[k])) return; table.append(h('div', { class: 'rv-row' }, h('span', { class: 'l' }, C[k].name), num(k, w, 'a'), h('span', { class: 'ic', html: icon(k) }), num(k, b, 'z'))); });
      const ph = ['Abertura', 'Meio-jogo', 'Final'].map((t, i) => line(t, h('span', { class: 'a ic', html: w.phases[i] ? icon(w.phases[i]) : '–' }), [h('span', { class: 'ic' }), h('span', { class: 'z ic', html: b.phases[i] ? icon(b.phases[i]) : '–' })]));
      root.append(h('div', { class: 'panel rv-rep' }, h('div', { class: 'row sb' }, h('h3', null, 'Análise de partida'), h('button', { class: 'btn sm ghost', onclick: () => { X.screen = 'home'; X.R = null; X.info = null; blank(); api.renderPanel(); } }, 'Outra partida')),
        coach(h('div', null, txt)), graph(),
        h('div', { class: 'rv-vs' }, h('span', { class: 'l small muted' }, 'Precisão'), who(0, w), h('span', { class: 'rv-res' }, I.result === '*' ? '×' : I.result), who(1, b)),
        table, h('div', { class: 'rv-table' }, w.rating && b.rating ? line('Força na partida*', h('b', { class: 'a pill' }, String(w.rating)), [h('span', { class: 'ic' }), h('b', { class: 'z pill' }, String(b.rating))]) : null, ph),
        h('button', { class: 'btn good lg block', style: { marginTop: '14px' }, onclick: () => { X.screen = 'step'; go(1); api.renderPanel(); } }, 'Começar a revisão'),
        h('div', { class: 'small muted rv-note' }, (R.opening.name ? `${R.opening.name}${R.opening.eco ? ' (' + R.opening.eco + ')' : ''}. ` : '') + (R.home ? 'Analisado com o motor simples da casa, porque o Stockfish não pôde ser carregado. ' : `Stockfish 19 Lite, profundidade ${R.depth}. `) + (w.rating && b.rating ? '*Estimativa a partir da precisão desta partida.' : ''))));
      cursor();
    }
    function step(root) {
      const R = X.R, mv = h('div', { class: 'rv-moves' });
      X.el.bub = h('div', { class: 'rv-box' }); X.el.lines = h('div', { class: 'rv-lines' }); X.el.vr = h('div', { class: 'rv-var hide' }); X.el.moves = mv; X.el.mv = [];
      let row = null;
      R.plies.forEach((p, i) => {
        if (!row || p.color === 0) { row = h('div', { class: 'mrow' }, h('span', { class: 'mn' }, (Math.floor((i + R.first) / 2) + 1) + '.')); mv.append(row); if (p.color === 1) row.append(h('span', { class: 'mv' }, '…')); }
        const mark = !['book', 'best', 'excellent', 'good', 'forced'].includes(p.cls);
        const e = h('button', { class: 'mv' + (mark ? ' mk' : ''), style: mark ? { color: C[p.cls].color } : {}, onclick: () => { X.ret = null; go(i + 1); } }, h('span', { class: 'ic', html: icon(p.cls) }), p.san);
        row.append(e); X.el.mv.push(e);
      });
      X.el.tw = h('div', { class: 'rv-tw hide' });
      const swap = h('button', { class: 'btn sm grow', onclick: () => { X.tab = !X.tab; look(); update({}); } }), look = () => { mv.classList.toggle('hide', X.tab); X.el.tw.classList.toggle('hide', !X.tab); swap.textContent = X.tab ? '☰ Lista' : '▦ Tabela'; };
      root.append(h('div', { class: 'panel rv-step' }, X.el.bub, X.el.vr, X.el.lines, graph(), mv, X.el.tw,
        h('div', { class: 'row', style: { marginTop: '10px' } }, h('button', { class: 'btn sm grow', onclick: () => { stopLine(); api.stopVoice(); X.retry = null; X.screen = 'report'; show(R.moves.length, [], {}); api.renderPanel(); } }, '📊 Relatório'), swap, h('button', { class: 'btn sm grow', onclick: copy }, '📋 PGN'))));
      look();
      update({});
    }
    function copy() {
      const I = X.info; let t = `[White "${I.names[0]}"]\n[Black "${I.names[1]}"]\n[Result "${I.result.replace('½-½', '1/2-1/2')}"]\n` + (X.R.fen !== E.START ? `[SetUp "1"]\n[FEN "${X.R.fen}"]\n` : '') + '\n';
      X.R.plies.forEach((p, i) => { t += (p.color === 0 ? Math.floor((i + X.R.first) / 2) + 1 + '. ' : i === 0 ? '1... ' : '') + p.san + ({ brilliant: '!!', great: '!', inaccuracy: '?!', mistake: '?', miss: '?', blunder: '??' }[p.cls] || '') + ' '; });
      t += I.result.replace('½-½', '1/2-1/2'); const ok = () => Core.toast('PGN copiado com as anotações!');
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(ok, () => Core.toast('Não foi possível copiar')); else Core.toast('Não foi possível copiar');
    }
    function cursor() { if (X.el.cursor) { X.el.cursor.style.left = X.base / Math.max(1, X.R.moves.length) * 100 + '%'; } }
    function drawLines() {
      const box = X.el.lines; if (!box || !box.isConnected) return; box.innerHTML = '';
      if (X.retry) return;
      const L = X.var.length ? X.var[X.var.length - 1].lines : X.R.lines[X.base], tn = X.cur.pos.turn;
      (L || []).slice(0, 2).forEach(l => { const w = tn === 0 ? l.s : RV.neg(l.s); box.append(h('button', { class: 'rv-line', title: 'Ver esta linha no tabuleiro', onclick: () => playLine(l.pv, 8) }, h('b', { class: RV.ep(w) >= .5 ? 'w' : 'b' }, RV.fmt(w)), h('span', null, lineSan(l.pv, 9)))); });
    }
    function update() {
      if (X.screen === 'report') { cursor(); return; }
      if (X.screen === 'free') { updateFree(); return; }
      const box = X.el.bub; if (!box || !box.isConnected || !X.R) return;
      const R = X.R, L = lastPly(), w = words(), main = !X.var.length && L, bad = main && BAD.includes(L.cls), notBest = main && L.m !== L.best && L.cls !== 'forced';
      box.innerHTML = '';
      const B = (t, f, c) => h('button', { class: 'btn sm grow ' + (c || ''), onclick: f }, t), i = X.base - 1;
      const back = X.var.length || X.retry;
      box.append(coach(h('div', { class: 'rv-head' }, w.cls ? h('span', { class: 'ic', html: icon(w.cls) }) : null, h('b', { class: 'grow', style: w.cls ? { color: C[w.cls].color } : {} }, w.head), X.retry ? null : h('span', { class: 'rv-ev ' + (RV.ep(curEval()) >= .5 ? 'w' : 'b') }, RV.fmt(curEval()))), w.text ? h('div', { class: 'rv-txt' }, w.text) : null),
        h('div', { class: 'rv-btns' },
          notBest ? B('★ Melhor', () => showBest(i)) : null, bad ? B('↻ Tentar de novo', () => retry(i)) : null, bad && L.reply.length ? B('▸ Continuação', () => playLine(L.reply, 5)) : null,
          X.retry ? B('Mostrar', () => showBest(X.retry.i)) : null,
          back ? B(X.ret != null ? 'Continuar ▶' : '↩ Voltar à partida', () => { const r = X.ret; X.ret = null; go(r != null ? r : X.base); }, 'good') : B(X.base < R.moves.length ? 'Próximo ▶' : '📊 Relatório', X.base < R.moves.length ? next : () => { X.screen = 'report'; show(R.moves.length, [], {}); api.renderPanel(); }, 'good')));
      X.el.vr.classList.toggle('hide', !X.var.length);
      if (X.var.length) { let t = ''; X.var.forEach((v, k) => { const n = X.base + k + R.first; t += (v.color === 0 ? `${Math.floor(n / 2) + 1}. ` : k === 0 ? `${Math.floor(n / 2) + 1}... ` : '') + v.san + ' '; }); X.el.vr.textContent = 'Variante: ' + t; }
      drawLines(); cursor();
      if (X.tab) {
        if (!R.rows) { const g = new E.Game(R.fen), std = R.fen === E.START, sans = R.plies.map(p => p.san); let nm = ''; R.rows = R.plies.map((p, k) => { const items = RV.describe(g.pos, p.m, { prev: g.history[k - 1] }); g.play(p.m); const op = std ? RV.opening(sans.slice(0, k + 1)) : { name: '' }, fresh = !!op.name && op.name !== nm; nm = op.name || nm; return { san: p.san, cls: p.cls, w: R.evals[k + 1], items, op, fresh }; }); }
        const t = table(R.rows, X.var.length ? -1 : X.base - 1, k => { X.ret = null; go(k); }), old = X.el.tw.firstChild, y = old ? old.scrollTop : 0; X.el.tw.replaceChildren(t); t.scrollTop = y; keepIn(t, t.querySelector('.cur'));
      }
      const cur = X.el.mv[X.base - 1]; X.el.mv.forEach(e => e.classList.toggle('cur', e === cur && !X.var.length));
      if (cur) { const m = X.el.moves, y = cur.offsetTop; if (y < m.scrollTop + 4 || y > m.scrollTop + m.clientHeight - 34) m.scrollTop = y - m.clientHeight / 2; } else X.el.moves.scrollTop = 0;
    }
    function tools(t) {
      const tb = (ic, lab, fn) => h('button', { class: 'ct', title: lab, onclick: fn }, h('span', { class: 'ci' }, ic), h('small', null, lab)), on = !!X.R;
      t.classList.toggle('hide', !on); if (!on) return;
      t.append(tb('⏮', 'Início', () => { X.ret = null; go(0); }), tb('◀', 'Voltar', () => { if (X.screen === 'report') go(X.R.moves.length - 1); else prev(); }), tb('▶', 'Avançar', () => { if (X.screen === 'report') go(1); else next(); }), tb('⏭', 'Fim', last),
        tb('⇅', 'Girar', () => { board().setFlipped(!board().flipped); bars(); evalBar(curEval()); }),
        X.R.free ? '' : tb(S().rvVoice ? '🔊' : '🔇', 'Voz', () => { S().rvVoice = !S().rvVoice; api.save(); if (!S().rvVoice) api.stopVoice(); api.syncTools(); }));
    }
    return { enter, leave, destroy, start, startFree, panel, tools, bars, onDown, onTap, onDrop, X, go, next, prev };
  }
  window.ChessReviewUI = { create, icon };
})();
