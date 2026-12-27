/* ============================================================
   Xadrez: interface (tabuleiro, estilos, jogo vs IA, tutorial)
   ============================================================ */
(function () {
  'use strict';
  const { h, $, sleep } = Core;
  const E = window.ChessEngine;
  const OP = window.ChessOpenings;

  // ---------------- peças em SVG (viewBox 100x100) ----------------
  const BASE = '<rect x="22" y="78" width="56" height="12" rx="5"/>';
  const PIECES = {
    1: `<circle cx="50" cy="29" r="12"/><path d="M50 41C41 41 37 48 41 54C35 58 31 69 29 78L71 78C69 69 65 58 59 54C63 48 59 41 50 41Z"/>${BASE}<path class="d" d="M40 54H60"/>`,
    2: `<path d="M27 78C27 61 33 50 45 42C39 42 33 44 25 52L21 47C21 39 27 33 33 29L33 18L42 25C46 19 54 15 62 19C77 27 79 56 74 78Z"/>${BASE}<circle class="e" cx="42" cy="35" r="2.8"/><path class="d" d="M26 49L31 51M52 27C60 30 66 40 66 52"/>`,
    3: `<circle cx="50" cy="15" r="5.5"/><path d="M50 22C65 31 71 44 62 55L38 55C29 44 35 31 50 22Z"/><path d="M33 55H67V63H33Z"/><path d="M42 63H58L67 78H33Z"/>${BASE}<path class="d" d="M45 33L55 45"/>`,
    4: `<path d="M26 14H38V23H44V14H56V23H62V14H74V38H26Z"/><path d="M32 38H68L64 49H36Z"/><path d="M36 49H64L68 78H32Z"/>${BASE}<path class="d" d="M38 58H62"/>`,
    5: `<circle cx="19" cy="30" r="5"/><circle cx="35" cy="21" r="5"/><circle cx="50" cy="17" r="5"/><circle cx="65" cy="21" r="5"/><circle cx="81" cy="30" r="5"/><path d="M26 78L19 33L35 55L36 25L45 53L50 22L55 53L64 25L65 55L81 33L74 78Z"/>${BASE}<path class="d" d="M32 66H68"/>`,
    6: `<path d="M45 6H55V14H63V23H55V31H45V23H37V14H45Z"/><path d="M50 33C71 33 80 46 71 58C77 66 75 72 72 78H28C25 72 23 66 29 58C20 46 29 33 50 33Z"/>${BASE}<path class="d" d="M33 58H67M50 40V52"/>`
  };
  const GLYPH = { 1: '♟', 2: '♞', 3: '♝', 4: '♜', 5: '♛', 6: '♚' };
  const pieceSvg = t => `<svg viewBox="0 0 100 100">${PIECES[t]}</svg>`;

  const THEMES = [
    ['walnut', 'Madeira Nobre'], ['tournament', 'Torneio Verde'], ['ocean', 'Oceano'], ['marble', 'Mármore'],
    ['neon', 'Neon Cyber'], ['parchment', 'Pergaminho'], ['candy', 'Candy'], ['ice', 'Gelo'], ['obsidian', 'Obsidiana'],
    ['green', 'Verde Clube'], ['brown', 'Marrom Clássico'], ['slate', 'Ardósia'], ['purple', 'Lavanda'], ['coral', 'Coral'], ['sand', 'Deserto'],
    ['emerald', 'Esmeralda'], ['cherry', 'Cerejeira'], ['night', 'Noite Estrelada']
  ];
  const PIECESETS = [['lichess', 'Clássico Lichess'], ['classic', 'Clássico'], ['flat', 'Moderno'], ['gold', 'Ouro & Prata'], ['gems', 'Gemas'], ['neon', 'Neon'], ['glyph', 'Tipográfico'],
    ['wood', 'Madeira Entalhada'], ['marble', 'Mármore'], ['bronze', 'Bronze & Prata'], ['ice', 'Cristal de Gelo'], ['ruby', 'Rubi & Ônix'], ['pastel', 'Pastel'], ['outline', 'Contorno']];

  // ---------------- cliente da IA (Web Worker com plano B) ----------------
  const AI = {
    worker: null, id: 0, pending: new Map(),
    ensure() {
      if (this.worker || this.failed) return;
      try {
        this.worker = new Worker('js/chess-worker.js');
        this.worker.onmessage = ev => { const p = this.pending.get(ev.data.id); if (p) { this.pending.delete(ev.data.id); p(ev.data); } };
        this.worker.onerror = () => { this.worker = null; this.failed = true; const ps = Array.from(this.pending.values()); this.pending.clear(); ps.forEach(f => f(null)); };
      } catch (e) { this.failed = true; }
    },
    cancel() { if (this.worker) { this.worker.terminate(); this.worker = null; } this.pending.clear(); },
    think(game, opts) {
      this.ensure();
      const moves = game.history.map(x => x.m);
      if (this.worker) {
        const id = ++this.id;
        return new Promise(res => {
          this.pending.set(id, d => {
            if (d) res(d.move); else res(this.sync(game, opts));
          });
          this.worker.postMessage({ id, fen: game.startFen, moves, opts });
        });
      }
      return new Promise(res => setTimeout(() => res(this.sync(game, opts)), 30));
    },
    sync(game, opts) { const r = new E.Search(game.pos).run(opts); return r ? r.move : 0; }
  };

  // ---------------- cliente do treinador (worker próprio, em paralelo à IA) ----------------
  const Coach = {
    worker: null, id: 0, pending: new Map(),
    ensure() {
      if (this.worker || this.failed) return;
      try {
        this.worker = new Worker('js/chess-worker.js');
        this.worker.onmessage = ev => { const p = this.pending.get(ev.data.id); if (p) { this.pending.delete(ev.data.id); p(ev.data); } };
        this.worker.onerror = () => { this.worker = null; this.failed = true; const ps = Array.from(this.pending.values()); this.pending.clear(); ps.forEach(f => f(null)); };
      } catch (e) { this.failed = true; }
    },
    cancel() { if (this.worker) { this.worker.terminate(); this.worker = null; } this.pending.clear(); },
    analyze(d) {
      this.ensure();
      const sync = () => { try { return window.ChessCoach.analyzeCore(E, Object.assign({}, d, { depth: Math.min(d.depth, 4), time: 500 })); } catch (e) { return null; } };
      if (this.worker) {
        const id = ++this.id;
        return new Promise(res => { this.pending.set(id, m => res(m ? m.res : sync())); this.worker.postMessage(Object.assign({ kind: 'analyze', id }, d)); });
      }
      return new Promise(res => setTimeout(() => res(sync()), 30));
    }
  };

  // ---------------- tabuleiro ----------------
  const DRAW = { orange: '#ffa000', red: '#f0412f', green: '#6fbf2f', blue: '#3aa8f0' };
  class BoardView {
    constructor(cb) {
      this.cb = cb || {};
      this.flipped = false; this.els = new Map(); this.sqEls = new Map();
      this.el = h('div', { class: 'board', 'data-theme': 'walnut', 'data-pieces': 'classic' });
      this.inner = h('div', { class: 'bd-inner' });
      this.grid = h('div', { class: 'bd-grid' });
      this.layer = h('div', { class: 'bd-pieces' });
      this.arrows = h('div', { class: 'bd-arrows' });
      this.files = h('div', { class: 'bd-files' }); this.ranks = h('div', { class: 'bd-ranks' });
      this.badges = h('div', { class: 'bd-badges' });
      this.draws = h('div', { class: 'bd-draws' }); this.drawList = []; this.drawMode = null;
      this.inner.append(this.grid, this.arrows, this.layer, this.draws, this.badges);
      this.el.append(this.files, this.ranks, this.inner);
      this.buildSquares();
      this.bindPointer();
    }
    colRow(sq) { const c = sq & 7, r = sq >> 4; return this.flipped ? [7 - c, 7 - r] : [c, r]; }
    buildSquares() {
      this.grid.innerHTML = ''; this.sqEls.clear();
      for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
        const sq = this.flipped ? (7 - row) * 16 + (7 - col) : row * 16 + col;
        const r = sq >> 4, c = sq & 7;
        const d = h('div', { class: 'sq ' + (((r + c) & 1) ? 'd' : 'l') });
        this.sqEls.set(sq, d); this.grid.append(d);
      }
      const F = 'abcdefgh';
      this.files.innerHTML = ''; this.ranks.innerHTML = '';
      for (let i = 0; i < 8; i++) {
        this.files.append(h('span', null, this.flipped ? F[7 - i] : F[i]));
        this.ranks.append(h('span', null, this.flipped ? i + 1 : 8 - i));
      }
    }
    setFlipped(f) {
      if (this.flipped === f) return;
      this.flipped = f; this.buildSquares();
      this.els.forEach((el, sq) => this.place(el, sq));
      if (this.marks) this.setMarks(this.marks);
      if (this.arrowList) this.setArrows(this.arrowList);
      if (this.badge) this.setBadge(this.badge);
      this.paintDraws();
    }
    place(el, sq) { const [c, r] = this.colRow(sq); el.style.left = c * 12.5 + '%'; el.style.top = r * 12.5 + '%'; }
    create(sq, p) {
      const el = h('div', { class: 'pc t' + (p & 7) + ((p >> 3) ? ' b' : ' w'), 'data-p': p, 'data-g': GLYPH[p & 7] + '︎', html: pieceSvg(p & 7) });
      this.place(el, sq); this.layer.append(el); this.els.set(sq, el); return el;
    }
    removeEl(el, fade) { if (fade) { el.classList.add(fade === 'eaten' ? 'eaten' : 'gone'); setTimeout(() => el.remove(), fade === 'eaten' ? 170 : 220); } else el.remove(); }
    setPosition(b, move, animate) {
      const els = this.els, dr = this.dropped; this.dropped = null;
      if (this.drawList.length || this.drawing) { for (let q = 0; q < 128; q++) { if (q & 0x88) { q += 7; continue; } const e = els.get(q); if ((e ? +e.dataset.p : 0) !== b[q]) { this.clearDraws(); break; } } }   // a posição mudou: as setas valiam para a anterior
      if (dr && move && move.from === dr.from && move.to === dr.to && els.get(move.from) === dr.el) {
        // lance feito ARRASTANDO: a peça já está na casa; a capturada "é engolida" na hora
        const cap = els.get(move.to); if (cap && cap !== dr.el) { this.removeEl(cap, 'eaten'); els.delete(move.to); }
        if (move.flag === 2) { const cs = move.to + (move.color === 0 ? 16 : -16); const ce = els.get(cs); if (ce) { this.removeEl(ce, 'eaten'); els.delete(cs); } }
        els.delete(move.from); els.set(move.to, dr.el);
        const rk = (a, z) => { const r = els.get(a); if (r) { els.delete(a); els.set(z, r); this.place(r, z); } };
        if (move.flag === 3) rk(move.to + 1, move.to - 1); else if (move.flag === 4) rk(move.to - 2, move.to + 1);
        move = null;
      } else if (dr && dr.el.isConnected && els.get(dr.from) === dr.el) this.place(dr.el, dr.from);   // o lance não aconteceu: volta para a casa
      if (move && animate) {
        const mover = els.get(move.from);
        if (mover) {
          mover.classList.add('moving'); setTimeout(() => mover.classList.remove('moving'), 280);
          const cap = els.get(move.to); if (cap) { setTimeout(() => this.removeEl(cap, 'eaten'), 120); els.delete(move.to); }
          if (move.flag === 2) { const cs = move.to + (move.color === 0 ? 16 : -16); const ce = els.get(cs); if (ce) { this.removeEl(ce, true); els.delete(cs); } }
          els.delete(move.from); els.set(move.to, mover); this.place(mover, move.to);
          const rk = (a, z) => { const r = els.get(a); if (r) { els.delete(a); els.set(z, r); this.place(r, z); } };
          if (move.flag === 3) rk(move.to + 1, move.to - 1); else if (move.flag === 4) rk(move.to - 2, move.to + 1);
        }
      }
      for (const [sq, el] of Array.from(els)) if (+el.dataset.p !== b[sq]) { el.remove(); els.delete(sq); }
      for (let sq = 0; sq < 128; sq++) { if (sq & 0x88) { sq += 7; continue; } if (b[sq] && !els.has(sq)) this.create(sq, b[sq]); }
    }
    setMarks(m) {
      this.marks = m;
      const targets = new Set(m.targets || []), caps = new Set(m.caps || []);
      this.sqEls.forEach((d, sq) => {
        const base = d.classList.contains('l') ? 'sq l' : 'sq d';
        let c = base;
        if (m.last && (sq === m.last[0] || sq === m.last[1])) c += ' last';
        if (m.hint && (sq === m.hint[0] || sq === m.hint[1])) c += ' hint';
        if (m.sel === sq) c += ' sel';
        if (m.check === sq) c += ' check';
        if (targets.has(sq)) c += caps.has(sq) ? ' target cap' : ' target';
        d.className = c;
      });
    }
    setArrows(list) {
      this.arrowList = list;
      const pts = sq => { const [c, r] = this.colRow(sq); return [c + .5, r + .5]; };
      let s = '<svg viewBox="0 0 8 8">';
      for (const a of list) {
        const [x1, y1] = pts(a.from), [x2, y2] = pts(a.to);
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
        const hx = x2 - ux * .12, hy = y2 - uy * .12, bx = x2 - ux * .42, by = y2 - uy * .42;
        const px = -uy * .2, py = ux * .2;
        s += `<g class="${a.anim ? 'ar anim' : 'ar'}" fill="${a.color || '#4aa3ff'}" stroke="${a.color || '#4aa3ff'}" opacity=".85"><line pathLength="1" x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke-width=".16" stroke-linecap="round"/><polygon stroke="none" points="${hx},${hy} ${bx + px},${by + py} ${bx - px},${by - py}"/></g>`;
      }
      this.arrows.innerHTML = s + '</svg>';
    }
    // ---- setas e círculos desenhados pelo jogador (só nesta tela: nada é calculado nem enviado ao adversário) ----
    clearDraws() { this.drawing = null; if (this.drawList.length || this.draws.innerHTML) { this.drawList = []; this.paintDraws(); } if (this.cb.onDraw) this.cb.onDraw(); }
    addDraw(d) {
      const i = this.drawList.findIndex(x => x.from === d.from && x.to === d.to), old = this.drawList[i];
      if (old) this.drawList.splice(i, 1);
      if (!old || old.color !== d.color) this.drawList.push(d);      // repetir o mesmo desenho apaga
      this.paintDraws(); if (this.cb.onDraw) this.cb.onDraw();
    }
    paintDraws() {
      const list = this.drawing && this.drawing.to >= 0 ? this.drawList.concat([this.drawing]) : this.drawList;
      if (!list.length) { this.draws.innerHTML = ''; return; }
      const P = q => { const [c, r] = this.colRow(q); return [c + .5, r + .5]; };
      this.draws.innerHTML = '<svg viewBox="0 0 8 8">' + list.map(d => {
        const [x1, y1] = P(d.from), [x2, y2] = P(d.to), dx = x2 - x1, dy = y2 - y1;
        if (d.from === d.to) return `<circle cx="${x1}" cy="${y1}" r=".45" fill="none" stroke="${d.color}" stroke-width=".07" opacity=".9"/>`;
        // salto de cavalo: seta em "L"; o resto, em linha reta
        const kn = Math.abs(dx * dy) === 2, mx = kn && Math.abs(dy) > Math.abs(dx) ? x1 : x2, my = kn ? (mx === x1 ? y2 : y1) : 0;
        const sx = kn ? mx : x1, sy = kn ? my : y1, ln = Math.hypot(x2 - sx, y2 - sy), ux = (x2 - sx) / ln, uy = (y2 - sy) / ln;
        const s1x = kn ? mx - x1 : dx, s1y = kn ? my - y1 : dy, l1 = Math.hypot(s1x, s1y), ax = x1 + s1x / l1 * .34, ay = y1 + s1y / l1 * .34, bx = x2 - ux * .36, by = y2 - uy * .36;
        return `<g opacity=".8" fill="${d.color}"><path d="M${ax} ${ay}${kn ? `L${mx} ${my}` : ''}L${bx} ${by}" fill="none" stroke="${d.color}" stroke-width=".21"/><polygon points="${x2},${y2} ${bx - uy * .26},${by + ux * .26} ${bx + uy * .26},${by - ux * .26}"/></g>`;
      }).join('') + '</svg>';
    }
    startDraw(e, sq) {
      const auto = !this.drawMode, color = this.drawMode || (e.shiftKey ? DRAW.green : e.ctrlKey ? DRAW.red : e.altKey ? DRAW.blue : '');
      this.drawing = { from: sq, to: sq, id: e.pointerId, pick: color, auto, color: color || DRAW.red };
      try { this.inner.setPointerCapture(e.pointerId); } catch (er) { /* ok */ }
      this.paintDraws();
    }
    moveDraw(e) {
      const d = this.drawing, to = this.sqFromEvent(e); if (to === d.to) return;
      d.to = to; d.color = d.pick || (to === d.from ? DRAW.red : DRAW.orange); this.paintDraws();
    }
    endDraw(e) {
      const d = this.drawing; this.drawing = null;
      if (e.type === 'pointerup' && d.to >= 0) this.addDraw({ from: d.from, to: d.to, color: d.color }); else this.paintDraws();
    }
    /** selo no canto da casa (análise de partida). b = {sq, html} ou null */
    setBadge(b) {
      this.badge = b; this.badges.innerHTML = ''; if (!b) return;
      const [c, r] = this.colRow(b.sq);
      this.badges.append(h('div', { class: 'bdg', style: { left: (c + 1) * 12.5 + '%', top: r * 12.5 + '%' }, html: b.html }));
    }
    sqFromEvent(e) {
      const r = this.inner.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width * 8, y = (e.clientY - r.top) / r.height * 8;
      if (x < 0 || y < 0 || x >= 8 || y >= 8) return -1;
      const col = Math.floor(x), row = Math.floor(y);
      return this.flipped ? (7 - row) * 16 + (7 - col) : row * 16 + col;
    }
    unlift(el, landed) {
      el.classList.remove('lift');
      if (landed) { el.classList.add('land'); setTimeout(() => el.classList.remove('land'), 260); }
    }
    bindPointer() {
      const inner = this.inner;
      const lift = d => { if (d.lifted) return; const el = this.els.get(d.sq); if (!el) return; d.lifted = true; el.classList.add('lift'); };
      inner.addEventListener('pointerdown', e => {
        const sq = this.sqFromEvent(e); if (sq < 0 || this.drawing) return;
        if (e.button === 2 || (this.drawMode && e.button === 0)) { e.preventDefault(); if (!this.down) this.startDraw(e, sq); return; }
        if (e.button > 0) return;
        this.clearDraws();                                          // clique normal limpa os desenhos
        const kind = this.cb.onDown ? this.cb.onDown(sq) : null;
        const d = this.down = { sq, x: e.clientX, y: e.clientY, drag: false, canDrag: kind === 'drag', id: e.pointerId, lifted: false };
        // só "levanta" se o jogador SEGURAR a peça (toque rápido continua sendo seleção)
        if (d.canDrag) d.hold = setTimeout(() => { if (this.down === d) lift(d); }, 170);
      });
      inner.addEventListener('contextmenu', e => e.preventDefault());
      inner.addEventListener('pointermove', e => {
        if (this.drawing && e.pointerId === this.drawing.id) { this.moveDraw(e); return; }
        const d = this.down; if (!d || !d.canDrag) return;
        const el = this.els.get(d.sq); if (!el) return;
        if (!d.drag && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) {
          d.drag = true; lift(d); el.classList.add('drag'); try { inner.setPointerCapture(d.id); } catch (er) { /* ok */ }
        }
        if (d.drag) {
          const r = inner.getBoundingClientRect(), s = r.width / 8, lift2 = e.pointerType === 'touch' ? s * .42 : s * .08;
          el.style.left = (e.clientX - r.left - s / 2) + 'px'; el.style.top = (e.clientY - r.top - s / 2 - lift2) + 'px';
          const over = this.sqFromEvent(e);
          if (over !== d.over) { if (d.overEl) d.overEl.classList.remove('hover'); d.over = over; d.overEl = over >= 0 && over !== d.sq ? this.sqEls.get(over) : null; if (d.overEl) d.overEl.classList.add('hover'); }
        }
      });
      const up = e => {
        if (this.drawing && e.pointerId === this.drawing.id) { this.endDraw(e); return; }
        const d = this.down; if (!d) return; this.down = null; clearTimeout(d.hold);
        if (d.overEl) d.overEl.classList.remove('hover');
        const el = this.els.get(d.sq);
        if (d.drag) {
          const to = this.sqFromEvent(e);
          // a peça já "pousa" na casa ANTES do lance ser processado (assim ela assume a casa, sem deslizar)
          if (el && to >= 0 && to !== d.sq) { this.dropped = { from: d.sq, to, el }; el.classList.remove('drag'); el.classList.add('nomove'); this.place(el, to); void el.offsetWidth; el.classList.remove('nomove'); }
          const ok = to >= 0 && to !== d.sq && this.cb.onDrop ? !!this.cb.onDrop(d.sq, to) : false;
          if (el) {
            el.classList.remove('drag');
            if (ok) this.unlift(el, true);
            else { if (this.dropped && this.dropped.el === el) this.dropped = null; this.place(el, d.sq); this.unlift(el); if (to >= 0 && to !== d.sq) Core.snd('illegal'); }
          }
        } else {
          if (d.lifted && el) this.unlift(el);
          if (e.type === 'pointerup') { const sq = this.sqFromEvent(e); if (sq >= 0 && this.cb.onTap) this.cb.onTap(sq); }
        }
      };
      inner.addEventListener('pointerup', up);
      inner.addEventListener('pointercancel', up);
    }
    /** destaca casas por um instante (ex.: peças em perigo) */
    flash(squares, cls) {
      (squares || []).forEach(q => { const d = this.sqEls.get(q); if (!d) return; d.classList.remove(cls); void d.offsetWidth; d.classList.add(cls); setTimeout(() => d.classList.remove(cls), 2200); });
    }
    setStyle(theme, pieces, coords) {
      this.el.dataset.theme = theme; this.el.dataset.pieces = pieces;
      this.el.classList.toggle('nocoords', !coords);
    }
    /** entrada das peças (onda suave, fileira por fileira) */
    intro() {
      this.el.classList.remove('intro'); void this.el.offsetWidth;
      this.els.forEach((el, sq) => { const [c, r] = this.colRow(sq); el.style.animationDelay = ((r < 4 ? r : 7 - r) * 60 + c * 16) + 'ms'; });
      this.el.classList.add('intro'); clearTimeout(this.introT);
      this.introT = setTimeout(() => { this.el.classList.remove('intro'); this.els.forEach(el => { el.style.animationDelay = ''; }); }, 1200);
    }
    shake() { this.el.classList.remove('shake'); void this.el.offsetWidth; this.el.classList.add('shake'); }
  }

  // ---------------- módulo principal ----------------
  let S = null; // estado da tela
  const LV = E.LEVELS;

  function bookMove(game, lvIdx) {
    const lv = LV[lvIdx];
    if (Math.random() > lv.book || game.history.length > 14) return 0;
    const hs = game.history.map(x => x.san);
    const cands = [];
    for (const o of OP.list) {
      if (o.cat === 'trap') continue;
      const ms = o.moves.map(m => m[0]);
      if (ms.length <= hs.length) continue;
      let ok = true;
      for (let i = 0; i < hs.length; i++) if (ms[i] !== hs[i].replace(/[+#]/g, '')) { ok = false; break; }
      if (ok) cands.push(ms[hs.length]);
    }
    if (!cands.length) return 0;
    return game.parseSAN(Core.pick(cands));
  }

  /** aplica o estilo ao tabuleiro e às peças fora dele (capturadas e promoção) */
  function applyStyle() { S.board.setStyle(S.style.theme, S.style.pieces, S.style.coords); S.root.dataset.set = S.style.pieces; }

  function mount(root) {
    const saved = Core.store.get('chess', {});
    S = {
      root, mode: 'play', tab: 'play', tc: saved.tc != null ? saved.tc : '0', clock: null, clkEls: {}, reportedT: null, game: new E.Game(), level: saved.level != null ? saved.level : 3, humanColor: 0, colorPref: saved.color || 'w',
      sel: null, targets: new Map(), over: false, thinking: false, token: 0, last: null, hint: null,
      style: Object.assign({ theme: 'walnut', pieces: 'classic', coords: true, legal: true, anim: true, live: true, grade: true }, saved.style),
      tut: { op: null, step: 0, practice: false, side: 'w', fails: 0, correct: 0, tries: 0, auto: false, done: false },
      started: false, coach: false, coachLog: [], coachGen: 0, persona: saved.persona || 'scooby', voiceOn: saved.voice !== false, rvVoice: saved.rvoice != null ? saved.rvoice : saved.voice !== false, saidOpen: new Set()
    };
    S.board = new BoardView({ onDown: onDown, onTap: onTap, onDrop: onDrop, onDraw: () => S && S.drawBar && renderDraw() });
    applyStyle();

    S.topBar = h('div', { class: 'cbar top' }); S.botBar = h('div', { class: 'cbar bottom' });
    S.status = h('div', { class: 'cstatus' });
    S.holder = h('div', { class: 'board-holder' }, S.board.el);
    S.panel = h('div', { class: 'cside-body' });
    S.tabs = h('div', { class: 'seg full ctabs' }, h('i', { class: 'ind' }),
      [['play', '♟', 'Jogar'], ['coach', '🧑‍🏫', 'Treinador'], ['review', '🔍', 'Análise'], ['tutorial', '🎓', 'Aberturas'], ['style', '🎨', 'Estilos'], ['online', '🌐', 'Online']].map(([k, ic, t]) =>
        h('button', { dataset: { k }, class: k === 'play' ? 'active' : '', onclick: () => setMode(k) }, h('span', { class: 'ti' }, ic), h('span', { class: 'tl' }, t))));
    S.tools = h('div', { class: 'ctools' });

    root.append(
      Core.topbar('XADREZ'),
      h('div', { class: 'chess-wrap' },
        h('div', { class: 'chess-main' }, S.topBar, S.holder, S.botBar, S.status, S.liveBar = h('div', { class: 'livebar hide' }), S.drawBar = h('div', { class: 'drawbar hide' }), S.tools, S.stage = h('div', { class: 'coach-stage hide' })),
        S.side = h('div', { class: 'chess-side' }, S.tabs, S.panel)));

    S.rv = window.ChessReviewUI.create({
      S: () => S, askPromotion, captured: capturedHtml, setMode, renderPanel: () => renderPanel(), syncTools: () => renderTools(), save: saveChess,
      avatar: () => CC().AV[S.persona], coachName: () => persona().name, voiceBox: () => { setTimeout(() => S && renderVoiceBox()); return (S.voiceBox = h('div', { class: 'voicebox' })); }, stopVoice: () => CC().Voice.stop(),
      speak: t => { const V = CC().Voice; V.on = true; V.speak(t, persona(), {}); },
      current: () => (S.game.history.length > 1 ? gameInfo() : null), games: () => Core.store.get('chess.games', [])
    });
    newGame(true);
    const wrap = root.querySelector('.chess-wrap'); if (wrap) { wrap.classList.add('enter'); setTimeout(() => wrap.classList.remove('enter'), 1400); }
    requestAnimationFrame(() => S && syncTabs());
    // em telas largas o balão do treinador fica no topo da coluna lateral (sempre visível)
    S.placeStage = () => { if (!S) return; const wide = window.innerWidth >= 900, main = root.querySelector('.chess-main'); if (wide && S.stage.parentNode !== S.side) S.side.prepend(S.stage); else if (!wide && S.stage.parentNode !== main) main.append(S.stage); };
    S.placeStage();
    S.onResize = () => { if (S) { syncTabs(); S.placeStage(); } }; window.addEventListener('resize', S.onResize); window.addEventListener('resize', renderLive);
    renderPanel();
    S.clockIv = setInterval(clockTick, 100);
    if (window.ChessCoaches) S.unVoice = window.ChessCoaches.Voice.on(() => S && renderVoiceBox());
    if (Core.Social) S.unSocial = Core.Social.on(() => { if (S && S.tab === 'online') renderPanel(); });
    S.unSet = Core.onSettings(() => S && updateBars());
  }

  function unmount() {
    if (S) {
      window.removeEventListener('resize', S.onResize); window.removeEventListener('resize', renderLive);
      S.token++; AI.cancel(); Coach.cancel(); clearInterval(S.autoTimer); clearInterval(S.clockIv); clearInterval(S.typeIv); window.ChessCoaches && window.ChessCoaches.Voice.stop();
      S.rv.destroy(); if (S.liveEng) S.liveEng.quit();
      if (S.unSet) S.unSet();
      if (S.unSocial) S.unSocial();
      if (S.unVoice) S.unVoice();
      if (S.online) cleanupOnline();
    }
    S = null;
  }

  function syncTabs() {
    Core.$$('button', S.tabs).forEach(b => b.classList.toggle('active', b.dataset.k === S.tab));
    const act = S.tabs.querySelector('button.active'), ind = S.tabs.querySelector('.ind');
    if (act && ind) { ind.style.width = act.offsetWidth + 'px'; ind.style.transform = `translateX(${act.offsetLeft}px)`; }
  }
  // ---------- setas de análise do jogador ----------
  function toggleDraw(on) {
    const b = S.board; if (on === undefined) on = !b.drawMode;
    b.drawMode = on ? (S.drawColor = S.drawColor || DRAW.orange) : null; b.el.classList.toggle('drawing', on);
    if (on && S.sel != null && S.mode !== 'review' && S.mode !== 'tutorial') deselect();
    renderDraw(); renderTools();
  }
  function renderDraw() {
    const bar = S.drawBar, b = S.board; bar.classList.toggle('hide', !b.drawMode); if (!b.drawMode) return;
    bar.innerHTML = '';
    bar.append(h('span', { class: 'grow small' }, 'Arraste para fazer uma seta, toque para circular'),
      ...Object.values(DRAW).map(c => h('button', { class: 'dcol' + (S.drawColor === c ? ' on' : ''), title: 'Cor', style: { background: c }, onclick: () => { S.drawColor = b.drawMode = c; renderDraw(); } })),
      h('button', { class: 'btn sm' + (b.drawList.length ? '' : ' disabled'), onclick: () => b.clearDraws() }, 'Limpar'), h('button', { class: 'btn sm primary', onclick: () => toggleDraw(false) }, 'Pronto'));
  }
  const drawTool = tb => tb('✏️', 'Setas', () => toggleDraw(), S.board.drawMode ? 'on' : '');
  function setMode(k) {
    // "Estilos" é só um painel: não muda o modo de jogo (o jogo continua jogável)
    if (k === 'style') { S.tab = 'style'; syncTabs(); renderPanel(); return; }
    const coach = k === 'coach'; if (coach) k = 'play';              // o Treinador é o modo "jogar" com análise ligada
    if (S.online && k !== 'online') { Core.toast('Saia da partida online primeiro (botão Sair).'); return; }
    S.coach = coach;
    const tab = coach ? 'coach' : k;
    if (S.mode === k) { if (S.tab !== tab) { S.tab = tab; syncTabs(); renderPanel(); S.stage.classList.toggle('hide', !S.coach); if (S.coach && !S.greeted) coachGreet(); } return; }
    S.token++; AI.cancel(); S.thinking = false; clearInterval(S.autoTimer); S.tut.auto = false;
    if (S.mode === 'review') S.rv.leave();
    S.mode = k; S.tab = tab; toggleDraw(false); S.board.clearDraws();
    S.stage.classList.toggle('hide', !S.coach);
    if (S.coach && !S.greeted) setTimeout(() => S && coachGreet(), 150);
    syncTabs();
    S.root.classList.toggle('mode-tut', k === 'tutorial'); S.root.classList.toggle('mode-review', k === 'review');
    if (k === 'play') { restorePlayBoard(); }
    else if (k === 'tutorial') { if (S.tut.op) tutSetStep(S.tut.step, false, true); else { resetBoard(new E.Game()); } }
    else if (k === 'online') { if (!S.online) restorePlayBoard(); }
    else if (k === 'review') S.rv.enter();
    renderPanel();
  }

  // ---------- relógio de xadrez ----------
  const TCS = [
    ['0', 'Sem tempo', 'livre'],
    ['60+0', '1 min', 'Bullet'], ['60+1', '1 | 1', 'Bullet'],
    ['180+0', '3 min', 'Blitz'], ['180+2', '3 | 2', 'Blitz'], ['300+0', '5 min', 'Blitz'], ['300+3', '5 | 3', 'Blitz'],
    ['600+0', '10 min', 'Rápida'], ['600+5', '10 | 5', 'Rápida'], ['900+10', '15 | 10', 'Rápida'],
    ['1200+0', '20 min', 'Clássica'], ['1800+0', '30 min', 'Clássica']
  ];
  const parseTc = k => { if (!k || k === '0') return null; const [b, i] = String(k).split('+').map(Number); return b > 0 ? { base: b, inc: i || 0 } : null; };
  const tcLabel = tc => { if (!tc) return 'sem relógio'; const m = tc.base / 60; return tc.inc ? `${m} | ${tc.inc}` : `${m} min`; };
  const makeClock = tc => (tc ? { tc, t: [tc.base * 1000, tc.base * 1000], last: Date.now() } : null);
  function fmtClock(ms) {
    ms = Math.max(0, ms); const s = ms / 1000;
    if (s < 20) return Math.floor(s / 60) + ':' + (s % 60).toFixed(1).padStart(4, '0');
    const t = Math.ceil(s); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  }
  function clockCounting() {
    return !S.over && S.game.history.length >= 1 && ((S.mode === 'play' && !S.online) || (S.mode === 'online' && S.online && S.online.live));
  }
  function updateClockUI() {
    const c = S && S.clock; if (!c || !S.clkEls) return;
    const counting = clockCounting();
    [0, 1].forEach(col => {
      const el = S.clkEls[col]; if (!el || !el.isConnected) return;
      el.textContent = fmtClock(c.t[col]);
      el.classList.toggle('run', counting && S.game.pos.turn === col);
      el.classList.toggle('low', c.t[col] < 30000);
      el.classList.toggle('crit', c.t[col] < 10000);
    });
  }
  function clockTick() {
    const c = S && S.clock; if (!c) return;
    const now = Date.now(), dt = now - c.last; c.last = now;
    if (clockCounting()) {
      const col = S.game.pos.turn;
      const t0 = c.t[col]; c.t[col] = Math.max(0, t0 - dt);
      if (col === S.humanColor && t0 >= 10000 && c.t[col] < 10000 && c.tc.base > 20) Core.snd('lowtime');   // aviso dos 10 segundos
      if (c.t[col] === 0) onFlag(col);
    }
    updateClockUI();
  }
  function hasMatingMaterial(color) {
    let minors = 0; const b = S.game.pos.b;
    for (let q = 0; q < 128; q++) {
      if (q & 0x88) { q += 7; continue; }
      const p = b[q]; if (!p || (p >> 3) !== color) continue;
      const t = p & 7; if (t === 1 || t === 4 || t === 5) return true; if (t === 2 || t === 3) minors++;
    }
    return minors >= 2;
  }
  function onFlag(col) {
    const O = S.online;
    if (!O) {
      if (S.over) return;
      S.token++; AI.cancel(); S.thinking = false;
      const winner = col ^ 1;
      finish(hasMatingMaterial(winner) ? { over: true, kind: 'time', winner } : { over: true, kind: 'timemat', winner: -1 });
      return;
    }
    const me = myUid();
    if (col === O.myColor) { if (!O.sentTime) { O.sentTime = true; O.room.child('result').set({ type: 'time', by: me }); } }
    else if (!O.flagAt) O.flagAt = Date.now();
    else if (Date.now() - O.flagAt > 3500 && !O.sentTime) { O.sentTime = true; O.room.child('result').set({ type: 'time', by: O.oppUid }); }
  }
  /** chamado depois de cada lance (color = quem jogou; reported = tempo informado pelo jogador online) */
  function clockMoved(color, reported) {
    const c = S.clock; if (!c) return;
    const n = S.game.history.length, now = Date.now();
    if (reported != null) c.t[color] = reported;
    else if (n >= 2) c.t[color] = Math.max(0, c.t[color] - (now - c.last)) + c.tc.inc * 1000;
    c.last = now; updateClockUI();
  }
  function tcPicker() {
    const wrap = h('div', { class: 'tc-grid tc-row' });
    TCS.forEach(([k, big, cat]) => wrap.append(h('button', {
      class: 'tc-item' + (S.tc === k ? ' active' : ''),
      onclick: e => { S.tc = k; saveChess(); Core.$$('.tc-item', wrap).forEach(x => x.classList.remove('active')); e.currentTarget.classList.add('active'); S.onCfg && S.onCfg(); }
    }, h('b', null, big), h('span', null, cat))));
    return wrap;
  }

  // ---------- jogo contra a IA ----------
  function newGame(initial, fromGame) {
    S.token++; AI.cancel(); S.thinking = false;
    S.colorPref = S.colorPref || 'w';
    S.humanColor = S.colorPref === 'r' ? Core.rand(0, 1) : (S.colorPref === 'b' ? 1 : 0);
    if (fromGame) { S.game = fromGame; S.humanColor = fromGame.humanColor; }
    else S.game = new E.Game();
    S.over = false; S.sel = null; S.targets = new Map(); S.last = null; S.hint = null;
    S.coachLog = []; S.coachGen++; Coach.cancel(); S.saidOpen = new Set(); S.coachWait = null;
    if (S.coach) setTimeout(() => S && S.coach && coachGreet(), 200);
    S.clock = makeClock(parseTc(S.tc)); if (!initial && !fromGame) Core.snd('start');
    const hl = S.game.history[S.game.history.length - 1];
    if (hl) S.last = [hl.from, hl.to];
    S.board.setFlipped(S.humanColor === 1);
    S.board.setPosition(S.game.pos.b, null, false);
    S.board.intro();
    refreshMarks(); updateBars(); updateStatus();
    if (S.panel && S.mode === 'play' && S.tab !== 'style') renderPanel();
    if (!initial || true) maybeAI();
  }
  function restorePlayBoard() {
    S.board.setFlipped(S.humanColor === 1);
    S.board.setPosition(S.game.pos.b, null, false);
    S.board.setArrows([]); refreshMarks(); updateBars(); updateStatus(); maybeAI();
  }
  function resetBoard(g) { S.board.setFlipped(false); S.board.setPosition(g.pos.b, null, false); S.board.setMarks({}); S.board.setArrows([]); }

  function humanTurn() {
    const ok = (S.mode === 'play' && !S.online) || (S.mode === 'online' && S.online && S.online.live);
    return ok && !S.over && !S.thinking && S.game.pos.turn === S.humanColor;
  }

  function refreshMarks() {
    const pos = S.game.pos, m = { last: S.last, hint: S.hint, sel: S.sel };
    if (S.sel != null && S.style.legal) { m.targets = Array.from(S.targets.keys()); m.caps = m.targets.filter(t => pos.b[t] || S.targets.get(t).some(x => ((x >> 17) & 7) === 2)); }
    if (pos.inCheck()) m.check = pos.kp[pos.turn];
    S.board.setMarks(m);
  }
  function select(sq) {
    const pos = S.game.pos, map = new Map();
    for (const m of S.game.legal()) if ((m & 127) === sq) { const to = (m >> 7) & 127; if (!map.has(to)) map.set(to, []); map.get(to).push(m); }
    S.sel = sq; S.targets = map; Core.snd('select'); refreshMarks();
  }
  function deselect() { S.sel = null; S.targets = new Map(); refreshMarks(); }

  function onDown(sq) {
    if (S.mode === 'tutorial') return tutDown(sq);
    if (S.mode === 'review') return S.rv.onDown(sq);
    if (!humanTurn()) return null;
    if (S.sel != null && S.targets.has(sq)) return null;
    const p = S.game.pos.b[sq];
    if (p && (p >> 3) === S.humanColor) { select(sq); return 'drag'; }
    if (S.sel != null) deselect();
    return null;
  }
  function onTap(sq) {
    if (S.mode === 'tutorial') return tutTap(sq);
    if (S.mode === 'review') return S.rv.onTap(sq);
    if (!humanTurn()) return;
    if (S.sel != null && S.targets.has(sq)) attempt(S.sel, sq);
  }
  function onDrop(from, to) {
    if (S.mode === 'tutorial') return tutDrop(from, to);
    if (S.mode === 'review') return S.rv.onDrop(from, to);
    if (!humanTurn()) return false;
    if (from !== to && S.targets.has(to)) { attempt(from, to); return true; }
    return false;
  }
  async function attempt(from, to) {
    let ms = S.targets.get(to) || S.game.pos.legalMoves().filter(m => (m & 127) === from && ((m >> 7) & 127) === to);
    if (!ms.length) return;
    let m = ms[0];
    if (ms.length > 1) { const pr = await askPromotion(S.humanColor); m = ms.find(x => ((x >> 14) & 7) === pr) || ms[0]; }
    humanPlay(m);
  }
  function askPromotion(color) {
    return new Promise(res => {
      const box = h('div', { class: 'promo' },
        h('div', { class: 'promo-t' }, 'Promover para:'),
        h('div', { class: 'promo-row' }, [5, 4, 3, 2].map(t =>
          h('button', { class: 'pc-btn t' + t + (color ? ' b' : ' w'), html: pieceSvg(t), onclick: () => { box.remove(); res(t); } }))));
      S.holder.append(h('div', { class: 'promo-back' }, box));
      const back = S.holder.lastChild;
      box.addEventListener('click', e => e.stopPropagation());
      box.querySelectorAll('.pc-btn').forEach(b => b.addEventListener('click', () => back.remove()));
    });
  }
  function humanPlay(m) {
    if (S.online) { sendMove(m); return; }
    const pre = S.coach ? { fen: S.game.startFen, moves: S.game.history.map(x => x.m), played: m, gen: S.coachGen } : null;
    if (!S.game.play(m)) return;
    S.hint = null; S.sel = null; S.targets = new Map(); S.board.setArrows([]);
    afterMove();
    if (pre) coachRequest(pre);
  }
  // ---------- treinadores com personalidade (palco, fala, voz, animações) ----------
  const CC = () => window.ChessCoaches;
  const persona = () => CC().byId(S.persona);
  const playerName = () => { const n = (Core.settings.name || '').trim(); return !n || /^voc[eê]$/i.test(n) ? 'campeão' : n; };
  function renderStage(msg) {
    const st = S.stage; if (!st) return;
    const P = persona();
    st.innerHTML = '';
    st.style.setProperty('--cc', P.color);
    const av = h('div', { class: 'cs-av', html: CC().AV[P.id] });
    const text = h('div', { class: 'cs-text' });
    const badge = msg && msg.badge ? h('span', { class: 'cs-badge g-' + (msg.cls || 'good') }, msg.badge) : null;
    const tools = h('div', { class: 'cs-tools' },
      h('button', { class: 'btn sm', title: 'Repetir a fala', onclick: () => { if (S.stageMsg) speak(S.stageMsg.speak || S.stageMsg.text); } }, '🔊'),
      msg && msg.best != null ? h('button', { class: 'btn sm', onclick: () => showBest(msg.best) }, '👁 Melhor lance') : null,
      msg && msg.retry ? h('button', { class: 'btn sm primary', onclick: coachRetry }, '↶ Tentar de novo') : null);
    st.append(av, h('div', { class: 'cs-bubble' }, h('div', { class: 'cs-name' }, h('b', null, P.name), badge), text, msg && msg.sub ? h('div', { class: 'cs-sub' }, msg.sub) : null, tools));
    S.stageAv = av;
    // texto aparecendo como se estivesse sendo dito
    clearInterval(S.typeIv);
    const full = msg ? msg.text : ''; let k = 0;
    S.typeIv = setInterval(() => { k = Math.min(full.length, k + 3); text.textContent = full.slice(0, k); if (k >= full.length) clearInterval(S.typeIv); }, 18);
    if (msg && msg.mood) { av.classList.add(msg.mood === 'happy' ? 'hop' : msg.mood === 'sad' ? 'sad' : 'nod'); }
    if (msg && msg.mood === 'happy' && msg.confetti) burst(st);
  }
  function burst(host) {
    const cols = ['#ffd166', '#06d6a0', '#ef476f', '#118ab2', '#f78c6b', '#c9a0ff'];
    for (let i = 0; i < 22; i++) {
      const c = h('i', { class: 'cf', style: { background: cols[i % cols.length], left: (8 + Math.random() * 20) + '%', '--dx': (Math.random() * 220 - 60) + 'px', '--dy': (-60 - Math.random() * 90) + 'px', '--r': (Math.random() * 720 - 360) + 'deg', animationDelay: (Math.random() * .12) + 's' } });
      host.append(c); setTimeout(() => c.remove(), 1300);
    }
  }
  function speak(text) {
    const P = persona(), V = CC().Voice; V.on = S.voiceOn;
    const go = () => V.speak(text, P, { start: () => S && S.stageAv && S.stageAv.classList.add('talk'), end: () => S && S.stageAv && S.stageAv.classList.remove('talk') });
    if (P.bark && S.voiceOn) { Core.snd('woof'); setTimeout(go, 420); } else go();
  }
  /** situação da voz natural (Piper) do treinador escolhido */
  function renderVoiceBox() {
    const box = S && S.voiceBox; if (!box || !box.isConnected) return;
    const K = CC(), V = K.Voice, P = persona(), st = V.status(P);
    const nm = P.voice.piper ? K.PIPER[P.voice.piper].name : '';
    box.innerHTML = '';
    const test = h('button', { class: 'btn sm', onclick: () => speak(K.fill(P.hi[0], { nome: playerName() })) }, '▶ Ouvir');
    if (st === 'ready') { V.warm(P); box.append(...[h('div', { class: 'vb ok' }, `🎙️ Voz natural instalada · ${nm} (Piper)`), V.slow() ? h('div', { class: 'small muted' }, 'Seu aparelho está demorando para gerar a voz natural; por enquanto uso a voz do aparelho para não atrasar o jogo.') : null, test].filter(Boolean)); }
    else if (st === 'loading') {
      const pct = Math.round(V.progress(P) * 100);
      box.append(h('div', { class: 'vb' }, `⬇️ Baixando a voz natural ${nm}… ${pct}%`), h('div', { class: 'vbar' }, h('i', { style: { width: pct + '%' } })));
    } else if (st === 'missing') box.append(
      h('div', { class: 'vb' }, '🎙️ Voz natural (neural, código aberto)'),
      h('div', { class: 'small muted' }, `Baixe uma vez (~${K.PIPER[P.voice.piper].mb} MB) e ela fica guardada neste navegador. Até lá, uso a voz do aparelho.`),
      h('div', { class: 'row', style: { gap: '6px', marginTop: '6px' } }, h('button', { class: 'btn sm primary', onclick: () => V.download(P) }, `⬇️ Baixar voz ${nm}`), test));
    else if (st === 'female') box.append(h('div', { class: 'vb' }, '🎙️ Voz natural do seu aparelho'),
      h('div', { class: 'small muted' }, 'Este treinador usa a voz do seu aparelho. No Edge/Windows (vozes "Natural") e no Android (Google) a voz soa bem humana.'), test);
    else box.append(h('div', { class: 'small muted' }, 'Este navegador não suporta a voz natural; usando a voz do aparelho.'), test);
    if (V.loadErr) box.append(h('div', { class: 'small bad', style: { marginTop: '4px' } }, 'Não foi possível baixar a voz: ' + V.loadErr));
  }
  function coachSay(msg) {
    S.stageMsg = msg; renderStage(msg);
    if (msg.speak !== false) speak(msg.speak || msg.text);
  }
  function coachGreet() {
    S.greeted = true;
    const P = persona();
    coachSay({ text: CC().fill(Core.pick(P.hi), { nome: playerName() }) + ' ' + `Vou jogar no nível ${LV[S.level].name}.`, mood: 'happy' });
  }
  function showBest(m) {
    S.hint = [m & 127, (m >> 7) & 127];
    S.board.setArrows([{ from: S.hint[0], to: S.hint[1], color: '#2fbf6c', anim: true }]); refreshMarks();
  }
  function piecesLeft() { let n = 0; const b = S.game.pos.b; for (let q = 0; q < 128; q++) { if (q & 0x88) { q += 7; continue; } if (b[q]) n++; } return n; }
  function coachTalkReview(entry, pre) {
    const K = CC(); if (!K || !entry.grade) return;
    const g = new E.Game(pre.fen); pre.moves.forEach(m => g.play(m));
    const prevSans = g.history.map(x => x.san);
    const open = K.openingInfo(prevSans, entry.playedSan);
    const ctx = { E, name: playerName(), open, phase: K.phaseOf(entry.moveNo, piecesLeft()), moveNo: entry.moveNo, said: S.saidOpen };
    const out = K.compose(persona(), entry, ctx);
    entry.talk = out.text;
    const bad = ['inaccuracy', 'mistake', 'blunder'].includes(entry.grade);
    coachSay({ text: out.text, speak: out.speak, mood: out.mood, confetti: entry.grade === 'best' || (entry.fp && (entry.fp.fork || entry.fp.mate)), badge: `${entry.icon} ${entry.title}`, cls: entry.cls, best: bad ? entry.best : null, retry: bad && !S.clock });
    if (bad && entry.best) setTimeout(() => S && showBest(entry.best), 500);
    if (entry.grade === 'blunder') S.board.shake();
    const danger = (entry.fp && entry.fp.leftHanging || []).map(x => x.sq);
    if (danger.length) S.board.flash(danger, 'danger');
  }
  function coachTalkMyMove(move, san, posBefore, prevSans) {
    const K = CC(); if (!K || !S.stageMsg) return;
    try {
      const line = K.myMove(persona(), E, posBefore, move, san, prevSans);
      S.stageMsg.sub = line; renderStage(Object.assign({}, S.stageMsg, { mood: null, confetti: false }));
    } catch (e) { /* sem comentário */ }
  }

  // ---------- treinador: análise passo a passo dos SEUS lances ----------
  async function coachRequest(pre) {
    const hl = S.game.history[S.game.history.length - 1];
    const entry = { pending: true, san: hl.san, n: Math.ceil(S.game.history.length / 2) };
    S.coachLog.push(entry); renderCoach();
    let release; S.coachWait = new Promise(r => { release = r; });
    if (S.stage && !S.stage.classList.contains('hide')) { const st = S.stage.querySelector('.cs-text'); if (st) { clearInterval(S.typeIv); st.textContent = 'Hmm, deixa eu analisar ' + hl.san + '…'; } }
    const d = { fen: pre.fen, moves: pre.moves, played: pre.played, depth: 6, time: 1100 };
    const book = bookName(pre);
    const res = await Coach.analyze(d);
    if (!S || pre.gen !== S.coachGen) return;
    let rv = null;
    try { rv = res ? window.ChessCoach.review(E, Object.assign({}, d, { book }), res) : null; } catch (e) { console.error(e); }
    Object.assign(entry, rv || { failed: true, lines: ['Não consegui analisar este lance.'], title: 'Sem análise', icon: '🤔', cls: 'good', eval: '', acc: 0, loss: 0 });
    entry.pending = false; entry.open = true;
    S.coachLog.forEach(x => { if (x !== entry) x.open = false; });
    renderCoach();
    try { coachTalkReview(entry, pre); } catch (e) { console.error(e); }
    setTimeout(release, 900);                                   // dá tempo de ler/ouvir antes da resposta do treinador
  }
  /** nome da abertura se o lance jogado é de livro (segue alguma linha do tutorial de aberturas) */
  function bookName(pre) {
    try {
      const g = new E.Game(pre.fen); for (const m of pre.moves) g.play(m);
      const hs = g.history.map(x => x.san.replace(/[+#]/g, '')), played = g.san(pre.played).replace(/[+#]/g, '');
      if (hs.length > 16) return '';
      for (const o of OP.list) {
        if (o.cat === 'trap') continue;
        const ms = o.moves.map(m => m[0].replace(/[+#]/g, ''));
        if (ms.length <= hs.length || ms[hs.length] !== played) continue;
        if (hs.every((s, i) => ms[i] === s)) return hs.length < 4 ? 'um começo clássico, usado em várias aberturas' : o.name;
      }
    } catch (e) { /* sem livro */ }
    return '';
  }
  function renderCoach() {
    const box = S && S.coachEl; if (!box || !box.isConnected) return;
    box.innerHTML = '';
    const log = S.coachLog;
    if (!log.length) { box.append(h('div', { class: 'small muted', style: { lineHeight: 1.5 } }, 'Jogue normalmente. Depois de cada lance seu, o treinador compara com o melhor lance do motor e explica o que foi bom, o que foi ruim e o que seria melhor.')); return; }
    const last = log[log.length - 1];
    const card = h('div', { class: 'coach-card g-' + (last.cls || 'pending') });
    if (last.pending) card.append(h('div', { class: 'cc-head' }, h('span', { class: 'cc-badge' }, '⏳ Analisando ' + last.san + '…')));
    else {
      const ev = Math.max(-600, Math.min(600, last.evalNum || 0));
      card.append(
        h('div', { class: 'cc-head' }, h('span', { class: 'cc-badge' }, `${last.icon} ${last.title}`), h('span', { class: 'cc-eval' }, last.eval)),
        h('div', { class: 'cc-bar' }, h('i', { style: { width: (50 + ev / 12) + '%' } })),
        h('div', { class: 'cc-move small muted' }, `Seu lance: `, h('b', null, last.san), last.bestSan && last.bestSan !== last.san ? [' · Melhor: ', h('b', null, last.bestSan)] : null, ` · precisão ${last.acc}%`),
        h('ul', { class: 'cc-why' }, (last.lines || []).map(t => h('li', null, t))),
        last.best && last.best !== last.played ? h('div', { class: 'row', style: { gap: '8px' } },
          h('button', { class: 'btn sm grow', onclick: () => { const m = last.best; S.hint = [m & 127, (m >> 7) & 127]; S.board.setArrows([{ from: S.hint[0], to: S.hint[1], color: '#2fbf6c' }]); refreshMarks(); } }, '👁 Ver o melhor lance'),
          h('button', { class: 'btn sm grow primary', onclick: coachRetry }, '↶ Tentar de novo')) : null);
    }
    box.append(card);
    const done = log.filter(x => !x.pending && x.grade);
    if (done.length) {
      const sm = window.ChessCoach.summary(done);
      box.append(h('div', { class: 'cc-sum small' }, `Precisão média: `, h('b', null, sm.acc + '%'), ` · ⭐${sm.counts.best} ✅${sm.counts.excellent} 👍${sm.counts.good} ⚠️${sm.counts.inaccuracy} ❌${sm.counts.mistake} 💥${sm.counts.blunder}`));
      const list = h('div', { class: 'cc-list' });
      log.slice(0, -1).slice().reverse().forEach(x => {
        if (x.pending) return;
        const row = h('div', { class: 'cc-row g-' + x.cls, onclick: () => { x.open = !x.open; renderCoach(); } },
          h('div', { class: 'cc-rh' }, h('span', null, `${x.n}. ${x.san}`), h('span', null, `${x.icon} ${x.title}`)),
          x.open ? h('ul', { class: 'cc-why' }, (x.lines || []).map(t => h('li', null, t))) : null);
        list.append(row);
      });
      box.append(list);
    }
  }
  function coachSummaryText() {
    const done = S.coachLog.filter(x => !x.pending && x.grade);
    if (!done.length) return '';
    const sm = window.ChessCoach.summary(done);
    return `Treinador: precisão média ${sm.acc}% em ${sm.n} lances — ${sm.counts.best + sm.counts.excellent} ótimos, ${sm.counts.good} bons, ${sm.counts.inaccuracy} imprecisões, ${sm.counts.mistake + sm.counts.blunder} erros.`;
  }
  function coachRetry() {
    if (S.mode !== 'play' || S.online) return;
    if (S.clock) { Core.toast('Tentar de novo não está disponível em partidas com relógio'); return; }
    undo();
  }
  function afterMove() {
    const g = S.game, hl = g.history[g.history.length - 1];
    clockMoved(hl.color, S.reportedT); S.reportedT = null;
    S.last = [hl.from, hl.to]; S.hint = null;
    S.board.setPosition(g.pos.b, { from: hl.from, to: hl.to, flag: E.mFlag(hl.m), color: hl.color }, S.style.anim);
    const flag = E.mFlag(hl.m);
    if (/[+#]$/.test(hl.san)) Core.snd('check'); else if (E.mPromo(hl.m)) Core.snd('promote'); else if (hl.cap) Core.snd('capture'); else if (flag === 3 || flag === 4) Core.snd('castle'); else Core.snd('move');
    refreshMarks(); updateBars(); updateStatus(); updateMoves();
    if (g.history.length <= 2) { const fd = S.panel && S.panel.querySelector('.cfold'); if (fd && fd.open) fd.open = false; }   // partida começou: recolhe os ajustes
    const st = g.status();
    if (st.over) { S.over = true; updateStatus(); setTimeout(() => finish(st), 450); return; }
    maybeAI();
  }
  function maybeAI() {
    if (S.mode !== 'play' || S.over || S.online) return;
    if (S.game.pos.turn !== S.humanColor) aiMove();
  }
  async function aiMove() {
    const tok = ++S.token; S.thinking = true; updateStatus(); updateBars();
    await sleep(320);
    if (tok !== S.token) return;
    let m = bookMove(S.game, S.level);
    if (m) await sleep(250 + Math.random() * 450);
    else {
      const lv = LV[S.level];
      const legal = S.game.legal();
      if (lv.blunder && Math.random() < lv.blunder) { m = Core.pick(legal); await sleep(300); }
      else {
        let time = lv.time, depth = lv.depth;
        if (S.clock) { const rem = S.clock.t[S.humanColor ^ 1]; time = Math.max(40, Math.min(time, rem / 30)); if (rem < 4000) depth = Math.min(depth, 2); }
        m = await AI.think(S.game, { depth, time, noise: lv.noise });
      }
    }
    if (tok !== S.token || !S || S.mode !== 'play') return;
    if (S.coach && S.coachWait) { await Promise.race([S.coachWait, sleep(5000)]); if (tok !== S.token || !S || S.mode !== 'play') return; }
    S.thinking = false;
    const prevSans = S.game.history.map(x => x.san), posCopy = new E.Game(S.game.startFen);
    S.game.history.forEach(x => posCopy.play(x.m));
    if (!m || !S.game.play(m)) { S.thinking = false; updateStatus(); return; }
    afterMove();
    if (S.coach) coachTalkMyMove(m, S.game.history[S.game.history.length - 1].san, posCopy.pos, prevSans);
  }

  // ---------- partidas para análise ----------
  function gameInfo(st) {
    const o = S.online, so = Core.Social, me = S.humanColor, names = ['', ''];
    names[me] = o && so && so.me ? so.me.name : Core.settings.name;
    names[me ^ 1] = o ? o.oppName : S.coach ? persona().name : 'IA · ' + LV[S.level].name;
    const res = st || (S.over ? S.lastSt : null);
    return { d: Date.now(), names, me, result: res ? (res.winner === 0 ? '1-0' : res.winner === 1 ? '0-1' : '½-½') : '*', fen: S.game.startFen, moves: S.game.history.map(x => x.m) };
  }
  function saveGame(st) {
    if (S.game.history.length < 2) return;
    const g = gameInfo(st), list = Core.store.get('chess.games', []).filter(x => x.moves.join() !== g.moves.join());
    list.unshift(g); Core.store.set('chess.games', list.slice(0, 12));
  }
  function reviewCurrent() {
    if (S.game.history.length < 2) { Core.toast('Jogue alguns lances antes de analisar'); return; }
    if (!S.over && S.clock) { Core.toast('Termine a partida com relógio antes de analisar'); return; }
    const g = gameInfo(); setMode('review'); S.rv.start(g);
  }

  function finish(st) {
    S.lastSt = st; saveGame(st); const info = gameInfo(st);
    let title, msg, snd;
    const you = S.humanColor;
    if (st.kind === 'mate') {
      if (st.winner === you) { title = 'Xeque-mate! Você venceu 🏆'; msg = S.online ? `Boa partida contra ${S.online.oppName}.` : 'Excelente partida contra o nível ' + LV[S.level].name + '.'; snd = 'win'; Core.addStat('chessWin'); }
      else { title = S.online ? `Xeque-mate. ${S.online.oppName} venceu` : 'Xeque-mate. A IA venceu'; msg = S.online ? 'Boa partida!' : 'Tente de novo ou diminua o nível para treinar.'; snd = 'lose'; }
    } else if (st.kind === 'time') {
      const win = st.winner === you;
      title = win ? 'Vitória no tempo! ⏱' : 'Tempo esgotado ⏱'; msg = win ? (S.online ? `${S.online.oppName} ficou sem tempo.` : 'A IA ficou sem tempo.') : 'Seu tempo acabou.'; snd = win ? 'win' : 'lose'; if (win) Core.addStat('chessWin');
    } else if (st.kind === 'resign') {
      title = st.winner === you ? 'Vitória!' : 'Você desistiu'; msg = st.winner === you ? (S.online ? `${S.online.oppName} desistiu.` : 'A IA abandonou.') : 'Partida encerrada.'; snd = st.winner === you ? 'win' : 'lose';
    } else {
      title = 'Empate'; snd = 'draw';
      msg = { stalemate: 'Rei afogado: o jogador da vez não tem lances legais.', material: 'Material insuficiente para dar mate.', fifty: 'Regra dos 50 lances sem captura ou lance de peão.', repetition: 'Tripla repetição de posição.', agreed: 'Empate por acordo.', timemat: 'Tempo esgotado, mas o adversário não tem material para dar mate.' }[st.kind] || '';
    }
    S.over = true; S.lastResult = title; updateStatus();
    Core.snd(snd);
    const online = !!S.online;
    if (online) { S.online.live = false; updateOnlineStatus(); }
    if (S.coach) { const t = coachSummaryText(); if (t) msg = msg + '\n\n' + t; const P = persona(), kind = st.winner === you ? 'win' : st.winner === -1 || st.winner == null ? 'draw' : 'lose'; coachSay({ text: CC().fill(P.end[kind], { nome: playerName() }) + (t ? ' ' + t.replace(/^Treinador: /, '') : ''), mood: kind === 'win' ? 'happy' : kind === 'lose' ? 'sad' : 'neutral', confetti: kind === 'win' }); }
    Core.modal({ title, body: h('div', { style: { whiteSpace: 'pre-line' } }, msg), buttons: [{ text: '🔍 Analisar partida', cls: 'good', value: 'a' }, { text: 'Ver tabuleiro', cls: 'ghost', value: 'r' }, online ? { text: 'Voltar ao lobby', cls: 'primary', value: 'l' } : { text: 'Nova partida', cls: 'primary', value: 'n' }] })
      .then(async v => { if (!S) return; if (v === 'n') newGame(); else if (v === 'l') leaveOnline(false); else if (v === 'a') { if (S.online) await leaveOnline(false); if (S) { setMode('review'); S.rv.start(info); } } });
  }

  // ---------- barras de jogador / status / lances ----------
  const NAMES = ['', 'P', 'N', 'B', 'R', 'Q', 'K'];
  function capturedHtml(color, history) {
    // peças capturadas PELO jogador "color"
    const hist = (history || S.game.history).filter(x => x.color === color && x.cap);
    const order = { 5: 0, 4: 1, 3: 2, 2: 3, 1: 4 };
    const caps = hist.map(x => x.cap).sort((a, b) => order[a & 7] - order[b & 7]);
    return caps.map(p => `<span class="mini pc t${p & 7} ${(p >> 3) ? 'b' : 'w'}">${pieceSvg(p & 7)}</span>`).join('');
  }
  function material(color) {
    let s = 0; const b = S.game.pos.b;
    for (let q = 0; q < 128; q++) { if (q & 0x88) { q += 7; continue; } const p = b[q]; if (p && (p & 7) !== 6 && (p >> 3) === color) s += E.PV[p & 7] / 100; }
    return s;
  }
  function updateBars() {
    if (!S || S.mode === 'tutorial') return;
    if (S.mode === 'review') { S.rv.bars(); return; }
    const bottomColor = S.board.flipped ? 1 : 0, topColor = bottomColor ^ 1;
    const fill = (bar, color) => {
      const isYou = color === S.humanColor;
      const lv = LV[S.level], o = S.online, so = Core.Social;
      const diff = material(color) - material(color ^ 1);
      bar.innerHTML = '';
      bar.append(
        (!isYou && S.coach && !o) ? h('div', { class: 'av coachav ' + (color ? 'blk' : 'wht'), html: CC().AV[S.persona] }) : h('div', { class: 'av ' + (color ? 'blk' : 'wht') }, isYou ? (o && so && so.me ? so.me.avatar : '🙂') : (o ? o.oppAvatar : '🤖')),
        h('div', { class: 'grow' },
          h('div', { class: 'nm' }, isYou ? (o && so && so.me ? so.me.name : Core.settings.name) : (o ? o.oppName : S.coach ? `${persona().name} · ${lv.name}` : `IA · ${lv.name}`), (!isYou && S.thinking && !o) ? h('span', { class: 'dots' }, ' pensando') : null),
          h('div', { class: 'cap', html: capturedHtml(color) + (diff > 0 ? `<b class="adv">+${diff}</b>` : '') })),
        h('div', { class: 'sub' }, isYou ? (color ? 'Pretas' : 'Brancas') : (o ? (o.oppOnline ? '🟢 online' : '⚪ offline') : `~${lv.elo} Elo`)),
        ...(S.clock ? [S.clkEls[color] = h('div', { class: 'clk' }, fmtClock(S.clock.t[color]))] : []));
      bar.classList.toggle('turn', S.game.pos.turn === color && !S.over);
    };
    fill(S.topBar, topColor); fill(S.botBar, bottomColor);
    updateClockUI();
  }
  function updateStatus() {
    if (!S) return;
    let t;
    const pos = S.game.pos;
    if (S.over) t = S.lastResult || 'Fim de jogo';
    else if (S.thinking) t = '🤖 IA pensando…';
    else if (S.online && !S.online.live) t = '⏳ Aguardando ' + S.online.oppName + '…';
    else if (S.mode === 'play' || S.online) t = (pos.turn === S.humanColor ? 'Sua vez' : (S.online ? 'Vez de ' + S.online.oppName : 'Vez da IA')) + (pos.inCheck() ? ' — XEQUE!' : '');
    else t = '';
    S.status.innerHTML = '';
    if (t) S.status.append(h('i', { class: 'dot ' + (pos.turn ? 'b' : 'w') }), h('span', null, t));
    S.status.classList.toggle('alert', !S.over && pos.inCheck());
    S.status.classList.toggle('mine', !S.over && !S.thinking && t && pos.turn === S.humanColor && (S.mode === 'play' || !!S.online));
    S.status.classList.toggle('empty', !t);
  }
  // ---------- comentário de cada lance durante a partida ----------
  /** mantém uma nota por lance: o que ele fez, a abertura e (só contra a IA) a classificação do Stockfish */
  function syncNotes() {
    const RV = window.ChessReview, hs = S.game.history; let N = S.notes;
    if (!N || N.game !== S.game) N = S.notes = { game: S.game, list: [], lines: [] };
    while (N.list.length && (N.list.length > hs.length || N.list[N.list.length - 1].m !== hs[N.list.length - 1].m)) N.list.pop();
    N.lines.length = Math.min(N.lines.length, N.list.length + 1);
    if (N.list.length < hs.length) {
      const pos = new E.Game(S.game.startFen).pos, std = S.game.startFen === E.START, sans = hs.map(x => x.san), k0 = N.list.length; hs.slice(0, k0).forEach(x => pos.make(x.m));
      for (let i = k0; i < hs.length; i++) {
        const op = std ? RV.opening(sans.slice(0, i + 1)) : { n: 0, name: '' }, old = i ? N.list[i - 1].op.name : '';
        N.list.push({ m: hs[i].m, san: hs[i].san, color: hs[i].color, items: RV.describe(pos, hs[i].m, { prev: hs[i - 1], facts: !!S.online }), op, fresh: !!op.name && op.name !== old, book: op.n > i });
        pos.make(hs[i].m);
      }
    }
    renderLive(); gradeLoop();
  }
  const canGrade = () => S && S.mode === 'play' && !S.online && !S.coach && S.style.live && S.style.grade;   // nunca em partidas online
  async function gradeLoop() {
    if (S.grading || !canGrade() || S.noEng || !S.notes.list.length) return;
    const s = S, RV = window.ChessReview; s.grading = true;
    try {
      if (!s.liveEng) { const e = await RV.newEngine().catch(() => null); if (S !== s) { if (e) e.quit(); return; } if (!e) { s.noEng = true; return; } s.liveEng = e; }
      for (;;) {
        if (S !== s || !canGrade()) return;
        const N = s.notes, i = N.lines.length; if (i > N.list.length || !N.list.length) return;
        const g = new E.Game(N.game.startFen); N.list.slice(0, i).forEach(x => g.play(x.m));
        const st = g.status(), dead = st.over && ['mate', 'stalemate', 'material'].includes(st.kind), last = N.list[i - 1];
        const L = dead ? [] : await s.liveEng.go(N.game.startFen, N.list.slice(0, i).map(x => RV.uciOf(x.m)), 90000);
        if (S !== s) return;
        if (s.notes !== N || N.lines.length !== i || (i && N.list[i - 1] !== last)) continue;   // desfez ou recomeçou enquanto calculava
        N.lines.push(L);
        if (i) {
          const mate = dead && st.kind === 'mate', x = N.list[i - 1], pr = N.list[i - 2]; g.undo();
          const j = RV.judge(g.pos, x.m, { lines: N.lines[i - 1], after: mate ? { mate: 1 } : L[0] ? RV.neg(L[0].s) : { cp: 0 }, reply: L[0] ? L[0].pv[0] : '', mate, prev: g.history[i - 2], isBook: x.book, prevLoss: pr ? pr.loss : 0 });
          x.cls = j.c.cls; x.loss = j.c.loss; paintMoves(); if (i === N.list.length) renderLive();
        }
      }
    } catch (e) { console.warn('Nota dos lances indisponível:', e.message); s.noEng = true; if (s.liveEng) { s.liveEng.quit(); s.liveEng = null; } } finally { s.grading = false; }
  }
  function renderLive() {
    const bar = S.liveBar; if (!bar) return;
    const wide = innerWidth >= 900, ref = wide ? S.tabs : S.status; if (bar.previousSibling !== ref) ref.after(bar);   // no computador fica ao lado do tabuleiro, sempre à vista
    const N = S.notes, x = N && N.list[N.list.length - 1], on = !!x && S.style.live && (S.mode === 'play' || !!S.online), RV = window.ChessReview;
    bar.classList.toggle('hide', !on); if (S.mode !== 'review') S.board.setBadge(null); if (!on) return;
    const cls = x.cls && canGrade() ? x.cls : null, C = RV.CLASSES, mine = x.color === S.humanColor;
    if (bar.note !== x) { bar.note = x; bar.classList.remove('pop'); void bar.offsetWidth; bar.classList.add('pop'); }
    bar.innerHTML = '';
    bar.append(h('span', { class: 'lb-ic', html: cls ? window.ChessReviewUI.icon(cls) : '' }, cls ? null : x.items[0].ic),
      h('div', { class: 'grow' }, h('div', { class: 'lb-t' }, h('b', null, `${mine ? 'Você' : S.online ? S.online.oppName : S.coach ? persona().name : 'IA'}: ${x.san}`), cls ? h('i', { style: { color: C[cls].color } }, C[cls].name) : null),
        h('div', { class: 'lb-d' }, x.items.slice(0, 3).map(q => h('span', null, `${q.ic} ${q.t}`))),
        x.op.name ? h('div', { class: 'lb-o' + (x.fresh ? ' new' : '') }, h('small', null, RV.opParts(x.op.name)[0]), RV.opParts(x.op.name)[1]) : null));
    if (cls && ['brilliant', 'great', 'mistake', 'miss', 'blunder'].includes(cls)) S.board.setBadge({ sq: (x.m >> 7) & 127, html: window.ChessReviewUI.icon(cls) });
  }
  function paintMoves() {                                          // selos na lista de lances
    if (!S.movesEl || !S.notes) return; const RV = window.ChessReview;
    Core.$$('.mv[data-i]', S.movesEl).forEach(e => { const x = S.notes.list[+e.dataset.i], k = x && x.cls && canGrade() ? x.cls : ''; if (e.dataset.c === k) return; e.dataset.c = k; const o = e.querySelector('.ic'); if (o) o.remove(); if (k) { e.prepend(h('span', { class: 'ic', html: window.ChessReviewUI.icon(k) })); e.title = RV.CLASSES[k].name; } });
  }

  function updateMoves() {
    syncNotes();
    if (!S.movesEl) return;
    S.movesEl.innerHTML = '';
    const hs = S.game.history;
    for (let i = 0; i < hs.length; i += 2) {
      S.movesEl.append(h('span', { class: 'mn' }, (i / 2 + 1) + '.'), h('span', { class: 'mv' + (i === hs.length - 1 ? ' cur' : ''), 'data-i': i }, hs[i].san),
        hs[i + 1] ? h('span', { class: 'mv' + (i + 1 === hs.length - 1 ? ' cur' : ''), 'data-i': i + 1 }, hs[i + 1].san) : h('span'));
    }
    paintMoves(); S.movesEl.scrollTop = S.movesEl.scrollHeight;
  }

  // ---------- painéis ----------
  function renderPanel() {
    S.panel.innerHTML = '';
    if (S.tab === 'style') panelStyle(); else if (S.mode === 'play') panelPlay(); else if (S.mode === 'tutorial') panelTutorial(); else if (S.mode === 'review') S.rv.panel(S.panel); else panelOnline();
    S.topBar.classList.toggle('hide', S.mode === 'tutorial'); S.botBar.classList.toggle('hide', S.mode === 'tutorial');
    renderTools();
    if (S.mode === 'play' || S.mode === 'online') { updateBars(); updateMoves(); } else if (S.mode === 'review') updateBars();
    if (S.mode === 'review' || S.mode === 'tutorial') renderLive();
    updateStatus();
  }
  function renderTools() {
    const t = S.tools; if (!t) return;
    t.innerHTML = '';
    const tb = (ic, lab, fn, cls) => h('button', { class: 'ct ' + (cls || ''), title: lab, onclick: fn }, h('span', { class: 'ci' }, ic), h('small', null, lab));
    if (S.mode === 'review') { t.classList.remove('hide'); S.rv.tools(t); if (S.rv.X.R) t.append(drawTool(tb)); return; }
    const flip = () => tb('⇅', 'Girar', () => { S.board.setFlipped(!S.board.flipped); updateBars(); });
    const show = S.mode === 'play' || !!S.online;
    t.classList.toggle('hide', !show); if (!show) return;
    if (S.online) { t.append(drawTool(tb), flip()); return; }      // online: só desenho e girar, sem ajuda do motor
    t.append(tb('＋', 'Nova', () => newGame()), tb('↶', 'Voltar', undo), tb('💡', 'Dica', hint), drawTool(tb), flip(),
      tb('🤝', 'Empate', offerDraw), tb('🔍', 'Análise', () => reviewCurrent()), tb('📋', 'PGN', copyPGN), tb('🏳', 'Desistir', resign, 'danger'));
  }
  function saveChess() { Core.store.set('chess', { level: S.level, color: S.colorPref, style: S.style, tc: S.tc, persona: S.persona, voice: S.voiceOn, rvoice: S.rvVoice }); }

  function panelPlay() {
    const lv = LV[S.level];
    const lvLabel = h('div', { class: 'lvl-label' });
    const setLbl = () => { const l = LV[S.level]; lvLabel.innerHTML = `<b>Nível ${S.level + 1}</b> · ${l.name} <span class="muted">(~${l.elo} Elo)</span>`; };
    setLbl();
    const slider = h('input', { type: 'range', min: 0, max: LV.length - 1, value: S.level, oninput: e => { S.level = +e.target.value; setLbl(); saveChess(); updateBars(); S.onCfg && S.onCfg(); } });
    const colorSeg = h('div', { class: 'seg full' }, [['w', '⚪ Brancas'], ['r', '🎲 Sorteio'], ['b', '⚫ Pretas']].map(([k, t]) =>
      h('button', { class: S.colorPref === k ? 'active' : '', onclick: e => { S.colorPref = k; saveChess(); Core.$$('button', colorSeg).forEach(b => b.classList.remove('active')); e.currentTarget.classList.add('active'); S.onCfg && S.onCfg(); } }, t)));
    S.movesEl = h('div', { class: 'moves' });
    if (S.coach) {
      const K = CC();
      const pick = h('div', { class: 'cp-grid' }, K.PERSONAS.map(P => h('button', { class: 'cp' + (S.persona === P.id ? ' on' : ''), style: { '--cc': P.color }, onclick: () => { S.persona = P.id; saveChess(); renderPanel(); S.stage.classList.remove('hide'); coachGreet(); } },
        h('div', { class: 'cp-av', html: K.AV[P.id] }), h('b', null, P.name), h('small', null, P.desc))));
      const lvls = h('div', { class: 'cp-lv' }, LV.slice(0, 7).map((l, i) => h('button', { class: 'btn sm' + (S.level === i ? ' primary' : ''), onclick: () => { S.level = i; saveChess(); renderPanel(); updateBars(); } }, l.name)));
      const vs = h('input', { type: 'checkbox', onchange: e => { S.voiceOn = e.target.checked; saveChess(); if (!S.voiceOn) K.Voice.stop(); } }); vs.checked = S.voiceOn;
      S.coachEl = h('div', { class: 'coach' });
      S.panel.append(h('div', { class: 'panel' }, h('h3', null, '🧑‍🏫 Aula com treinador'),
        h('div', { class: 'small muted', style: { marginBottom: '8px' } }, 'Jogue contra o treinador: a cada lance seu ele explica o que você fez, diz se foi certo, aponta aberturas e gambitos e mostra o melhor caminho.'),
        pick, h('div', { class: 'small muted', style: { margin: '10px 0 6px' } }, 'Nível do treinador:'), lvls,
        h('label', { class: 'row small', style: { marginTop: '10px' } }, h('span', { class: 'switch' }, vs, h('i')), h('span', null, '🔊 Voz do treinador')),
        S.voiceBox = h('div', { class: 'voicebox' }),
        h('button', { class: 'btn primary block', style: { marginTop: '10px' }, onclick: () => newGame() }, '▶ Nova aula')),
        h('div', { class: 'panel' }, h('h3', null, '📜 Histórico da aula'), S.coachEl));
      renderCoach(); renderVoiceBox();
    }
    const tcName = () => (TCS.find(t => t[0] === S.tc) || TCS[0])[1];
    const sumTxt = () => `${LV[S.level].name} · ${S.colorPref === 'w' ? 'Brancas' : S.colorPref === 'b' ? 'Pretas' : 'Sorteio'} · ${tcName()}`;
    const sumEl = h('span', { class: 'cf-s' }, sumTxt());
    S.onCfg = () => { sumEl.textContent = sumTxt(); };
    const inGame = S.game.history.length > 0 && !S.over;
    const fold = h('details', { class: 'cfold panel' },
      h('summary', null, h('span', { class: 'cf-t' }, S.coach ? 'Ajustes da aula' : 'Nova partida'), sumEl, h('i', { class: 'cf-ch' })),
      h('div', { class: 'cf-body' },
        S.coach ? null : h('div', null, lvLabel, slider, h('div', { class: 'row sb small muted', style: { marginTop: '2px' } }, h('span', null, 'Iniciante'), h('span', null, 'Máximo'))),
        h('div', { class: 'cf-lab' }, 'Cor das peças'), colorSeg,
        h('div', { class: 'cf-lab' }, 'Tempo'), tcPicker(),
        S.coach ? null : h('button', { class: 'btn primary block', style: { marginTop: '12px' }, onclick: () => newGame() }, inGame ? '↻ Recomeçar com estes ajustes' : '▶ Começar partida')));
    if (!inGame) fold.open = true;
    S.panel.append(fold, h('div', { class: 'panel cmoves' }, h('h3', null, 'Lances'), S.movesEl));
    updateMoves();
  }
  async function undo() {
    if (S.mode !== 'play' || !S.game.history.length) return;
    if (S.clock) { Core.toast('Desfazer não está disponível em partidas com relógio'); return; }
    S.token++; AI.cancel(); S.thinking = false;
    S.over = false;
    const h0 = S.game.history.slice();
    S.game.undo();
    if (S.game.history.length && S.game.pos.turn !== S.humanColor) S.game.undo();
    if (S.coach) {                                                  // tira do treinador os lances (seus) que foram desfeitos
      const gone = h0.slice(S.game.history.length).filter(x => x.color === S.humanColor).length;
      S.coachLog.length = Math.max(0, S.coachLog.length - gone); S.coachGen++; renderCoach();
    }
    const hl = S.game.history[S.game.history.length - 1];
    S.last = hl ? [hl.from, hl.to] : null; S.hint = null; S.sel = null; S.targets = new Map();
    S.board.setArrows([]); S.board.setPosition(S.game.pos.b, null, false);
    refreshMarks(); updateBars(); updateStatus(); updateMoves(); Core.snd('select');
    maybeAI();
  }
  async function hint() {
    if (!humanTurn()) { Core.toast('Aguarde sua vez'); return; }
    Core.toast('Analisando…', 1000);
    const tok = ++S.token;
    const m = await AI.think(S.game, { depth: 6, time: 1200, noise: 0 });
    if (tok !== S.token || !S || !m) return;
    S.hint = [m & 127, (m >> 7) & 127]; S.board.setArrows([{ from: S.hint[0], to: S.hint[1], color: '#2fbf6c' }]); refreshMarks();
  }
  async function offerDraw() {
    if (!humanTurn()) return;
    const tok = ++S.token;
    const lv = LV[S.level];
    const r = new E.Search(S.game.pos).run({ depth: Math.min(4, lv.depth), time: 500, noise: 0 });
    // r.score é da perspectiva de quem joga (o humano). IA aceita se estiver pior.
    const accept = r && r.score >= 60 && S.game.history.length > 20;
    if (tok !== S.token) return;
    if (accept) finish({ over: true, kind: 'agreed', winner: -1 }); else Core.toast('A IA recusou o empate');
  }
  function copyPGN() {
    const hs = S.game.history; let pgn = '';
    for (let i = 0; i < hs.length; i++) pgn += (i % 2 === 0 ? (i / 2 + 1) + '. ' : '') + hs[i].san + ' ';
    const done = () => Core.toast('PGN copiado!');
    if (navigator.clipboard) navigator.clipboard.writeText(pgn.trim()).then(done, () => Core.modal({ title: 'PGN', body: pgn || '(vazio)' })); else Core.modal({ title: 'PGN', body: pgn || '(vazio)' });
  }
  async function resign() {
    if (S.over || !S.game.history.length) return;
    const v = await Core.modal({ title: 'Desistir?', body: 'Você perderá esta partida.', buttons: [{ text: 'Cancelar', cls: 'ghost', value: false }, { text: 'Desistir', cls: 'danger', value: true }] });
    if (v) { S.token++; AI.cancel(); S.thinking = false; finish({ over: true, kind: 'resign', winner: S.humanColor ^ 1 }); }
  }

  // ---------- estilos ----------
  function miniBoard(theme, pieces) {
    const b = h('div', { class: 'board mini-board', 'data-theme': theme, 'data-pieces': pieces || 'classic' });
    const inner = h('div', { class: 'bd-inner' });
    const grid = h('div', { class: 'bd-grid' });
    for (let i = 0; i < 64; i++) grid.append(h('div', { class: 'sq ' + (((i >> 3) + i) & 1 ? 'd' : 'l') }));
    inner.append(grid);
    if (pieces) {
      const layer = h('div', { class: 'bd-pieces' });
      [[2, 1, 6, 0], [5, 1, 2, 1], [1, 5, 5, 0], [4, 4, 4, 1]].forEach(([c, r, t, col]) => {
        const e = h('div', { class: 'pc t' + t + (col ? ' b' : ' w'), 'data-g': GLYPH[t] + '︎', html: pieceSvg(t) });
        e.style.left = c * 12.5 + '%'; e.style.top = r * 12.5 + '%'; layer.append(e);
      });
      inner.append(layer);
    }
    b.append(inner); return b;
  }
  function soundPanel() {
    const cfg = Core.settings, grid = h('div', { class: 'snd-grid' });
    const test = async () => { await Core.loadSounds(); Core.snd('move'); setTimeout(() => Core.snd('capture'), 420); setTimeout(() => Core.snd('check'), 900); };
    const draw = () => grid.replaceChildren(...Core.SOUND_PACKS.map(([k, n, d]) => h('button', { class: 'snd' + ((cfg.sounds || 'classic') === k ? ' active' : ''), onclick: () => { cfg.sounds = k; Core.saveSettings(); draw(); test(); } }, h('b', null, n), h('small', null, d))));
    draw();
    const T = [['move', 'Lance'], ['capture', 'Captura'], ['check', 'Xeque'], ['castle', 'Roque'], ['promote', 'Promoção'], ['start', 'Início'], ['lowtime', 'Pouco tempo'], ['win', 'Vitória'], ['lose', 'Derrota'], ['draw', 'Empate']];
    return h('div', { class: 'panel' }, h('h3', null, 'Sons'), cfg.sound ? null : h('div', { class: 'small bad', style: { marginBottom: '8px' } }, 'O som está desligado. Ligue no 🔇 do topo.'), grid,
      h('label', { class: 'row', style: { margin: '14px 0 10px' } }, h('span', null, 'Volume'), h('input', { type: 'range', min: 0, max: 100, value: Math.round((cfg.volume == null ? 1 : cfg.volume) * 100), oninput: e => { cfg.volume = e.target.value / 100; }, onchange: () => { Core.saveSettings(); Core.snd('capture'); } })),
      h('div', { class: 'small muted', style: { marginBottom: '6px' } }, 'Ouvir cada som:'), h('div', { class: 'rv-btns' }, T.map(([k, n]) => h('button', { class: 'btn sm', onclick: async () => { await Core.loadSounds(); Core.snd(k); } }, n))));
  }
  function panelStyle() {
    const apply = () => { applyStyle(); saveChess(); };
    const themeGrid = h('div', { class: 'style-grid' }, THEMES.map(([k, n]) => {
      const b = h('button', { class: 'style-item' + (S.style.theme === k ? ' active' : ''), onclick: () => { S.style.theme = k; apply(); Core.$$('.style-item', themeGrid).forEach(x => x.classList.remove('active')); b.classList.add('active'); } },
        miniBoard(k, null), h('span', null, n));
      return b;
    }));
    const pieceGrid = h('div', { class: 'style-grid' }, PIECESETS.map(([k, n]) => {
      const b = h('button', { class: 'style-item' + (S.style.pieces === k ? ' active' : ''), onclick: () => { S.style.pieces = k; apply(); Core.$$('.style-item', pieceGrid).forEach(x => x.classList.remove('active')); b.classList.add('active'); } },
        miniBoard(S.style.theme, k), h('span', null, n));
      return b;
    }));
    const tog = (label, key, extra) => {
      const c = h('input', { type: 'checkbox', onchange: e => { S.style[key] = e.target.checked; apply(); if (extra) extra(); } });
      c.checked = S.style[key];
      return h('div', { class: 'row sb', style: { padding: '6px 0' } }, h('span', null, label), h('label', { class: 'switch' }, c, h('i')));
    };
    S.panel.append(
      h('div', { class: 'panel' }, h('h3', null, 'Tabuleiro'), themeGrid),
      h('div', { class: 'panel' }, h('h3', null, 'Peças'), pieceGrid),
      h('div', { class: 'panel' }, h('h3', null, 'Opções'),
        tog('Coordenadas (a–h, 1–8)', 'coords'),
        tog('Mostrar lances legais', 'legal', () => S.board.setMarks && refreshMarks()),
        tog('Animar movimento das peças', 'anim'),
        tog('Comentar cada lance (abertura, captura, ataque, defesa)', 'live', () => syncNotes()),
        tog('Nota do Stockfish em cada lance (só contra a IA)', 'grade', () => { syncNotes(); paintMoves(); })),
      soundPanel());
  }

  // ---------- tutorial ----------
  function panelTutorial() {
    const T = S.tut;
    if (!T.op) {
      // lista
      S.panel.append(h('div', { class: 'panel' }, h('h3', null, 'Princípios da abertura'),
        h('div', { class: 'principles' }, OP.principles.map((p, i) => h('div', { class: 'princ' }, h('b', null, (i + 1) + '. ' + p.t), h('span', null, p.d))))));
      for (const c of OP.cats) {
        const items = OP.list.filter(o => o.cat === c.id);
        S.panel.append(h('div', { class: 'panel' }, h('h3', null, c.name),
          h('div', { class: 'op-list' }, items.map(o =>
            h('button', { class: 'op-item', onclick: () => openOpening(o) },
              h('div', { class: 'grow' }, h('b', null, o.name), h('div', { class: 'small muted' }, o.eco + ' · aluno joga de ' + (o.side === 'w' ? 'Brancas' : 'Pretas'))),
              h('span', { class: 'chip ' + o.lvl }, o.lvl))))));
      }
      return;
    }
    const op = T.op;
    T.stepEl = h('div', { class: 'tut-step' });
    T.commentEl = h('div', { class: 'tut-comment' });
    T.movesEl = h('div', { class: 'tut-moves' });
    const nav = h('div', { class: 'tut-nav' },
      h('button', { class: 'btn icon', title: 'Início', onclick: () => tutSetStep(0, false) }, '⏮'),
      h('button', { class: 'btn icon', title: 'Voltar', onclick: () => tutSetStep(T.step - 1, false) }, '◀'),
      h('button', { class: 'btn primary', id: 'tut-play', onclick: tutToggleAuto }, T.auto ? '⏸ Pausar' : '▶ Reproduzir'),
      h('button', { class: 'btn icon', title: 'Avançar', onclick: () => tutSetStep(T.step + 1, true) }, '▶'),
      h('button', { class: 'btn icon', title: 'Fim', onclick: () => tutSetStep(op.moves.length, false) }, '⏭'));
    const modeSeg = h('div', { class: 'seg full' },
      h('button', { class: T.practice ? '' : 'active', onclick: () => tutMode(false) }, '👁 Assistir'),
      h('button', { class: T.practice ? 'active' : '', onclick: () => tutMode(true) }, '🎯 Praticar'));
    const sideSeg = h('div', { class: 'seg full', style: { marginTop: '8px' } },
      h('button', { class: T.side === 'w' ? 'active' : '', onclick: () => { T.side = 'w'; tutMode(true); } }, '⚪ Brancas'),
      h('button', { class: T.side === 'b' ? 'active' : '', onclick: () => { T.side = 'b'; tutMode(true); } }, '⚫ Pretas'));
    T.practiceUI = h('div', { class: T.practice ? '' : 'hide' }, sideSeg,
      h('div', { class: 'row', style: { marginTop: '8px' } },
        h('button', { class: 'btn sm grow', onclick: tutHint }, '💡 Mostrar lance'),
        h('button', { class: 'btn sm grow', onclick: () => tutMode(true) }, '↻ Reiniciar')));
    S.panel.append(
      h('div', { class: 'panel' }, h('div', { class: 'row sb', style: { marginBottom: '10px' } }, h('button', { class: 'btn sm ghost', onclick: closeOpening }, '← Aberturas'), h('b', { class: 'gold' }, op.name), h('span', { class: 'chip ' + op.lvl }, op.lvl)), modeSeg, T.practiceUI, h('div', { style: { height: '10px' } }), T.stepEl, T.commentEl, nav, T.movesEl),
      h('div', { class: 'panel' },
        h('h2', { class: 'op-title' }, op.name), h('div', { class: 'small muted' }, op.eco),
        h('p', { class: 'op-desc' }, op.desc),
        h('div', { class: 'plan' }, h('b', null, '🎯 Plano: '), op.plan)));
    tutRefreshUI();
  }
  function openOpening(o) {
    const T = S.tut; T.op = o; T.step = 0; T.practice = false; T.side = o.side; T.auto = false; T.done = false;
    S.board.setFlipped(false);
    S.tutGame = new E.Game();
    resetTutBoard();
    renderPanel(); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function closeOpening() { clearInterval(S.autoTimer); S.tut.op = null; S.tut.auto = false; resetBoard(new E.Game()); renderPanel(); }
  function resetTutBoard() {
    S.tutGame = new E.Game(); S.board.setPosition(S.tutGame.pos.b, null, false); S.board.setMarks({}); S.board.setArrows([]);
  }
  function tutRebuild(step) {
    S.tutGame = new E.Game();
    for (let i = 0; i < step; i++) { const m = S.tutGame.parseSAN(S.tut.op.moves[i][0]); S.tutGame.play(m); }
  }
  function tutSetStep(n, animate, force) {
    const T = S.tut, op = T.op; if (!op) return;
    n = Core.clamp(n, 0, op.moves.length);
    if (n === T.step && !force) { return; }
    if (animate && n === T.step + 1 && S.tutGame && S.tutGame.history.length === T.step) {
      const m = S.tutGame.parseSAN(op.moves[T.step][0]); S.tutGame.play(m);
      const hl = S.tutGame.history[S.tutGame.history.length - 1];
      S.board.setPosition(S.tutGame.pos.b, { from: hl.from, to: hl.to, flag: E.mFlag(hl.m), color: hl.color }, true);
      T.step = n;
      Core.snd(hl.cap ? 'capture' : 'move');
    } else {
      tutRebuild(n); T.step = n; S.board.setPosition(S.tutGame.pos.b, null, false);
    }
    const hl = S.tutGame.history[S.tutGame.history.length - 1];
    S.board.setMarks({ last: hl ? [hl.from, hl.to] : null, check: S.tutGame.pos.inCheck() ? S.tutGame.pos.kp[S.tutGame.pos.turn] : undefined });
    S.board.setArrows([]);
    tutRefreshUI();
  }
  function tutRefreshUI() {
    const T = S.tut, op = T.op; if (!op || !T.stepEl) return;
    const n = T.step, total = op.moves.length;
    T.stepEl.innerHTML = `Lance <b>${n}</b> de ${total}` + `<div class="bar"><i style="width:${total ? n / total * 100 : 0}%"></i></div>`;
    if (n === 0) T.commentEl.innerHTML = T.practice ? '<b>Sua vez de jogar!</b> Faça o primeiro lance da abertura.' : 'Pressione <b>Reproduzir</b> ou <b>▶</b> para ver o primeiro lance.';
    else {
      const [san, com] = op.moves[n - 1];
      const num = Math.ceil(n / 2), dots = n % 2 ? '.' : '...';
      T.commentEl.innerHTML = `<div class="mvbig">${num}${dots} ${san}</div><div>${com}</div>`;
    }
    if (T.practice && !T.done) {
      const mine = tutMyTurn();
      if (mine && n < total) T.commentEl.innerHTML += `<div class="your-turn">⮕ Sua vez: jogue o lance da teoria.</div>`;
    }
    T.movesEl.innerHTML = '';
    for (let i = 0; i < total; i++) {
      if (i % 2 === 0) T.movesEl.append(h('span', { class: 'mn' }, (i / 2 + 1) + '.'));
      T.movesEl.append(h('button', { class: 'mv' + (i === n - 1 ? ' cur' : '') + (i >= n ? ' future' : ''), onclick: () => { stopAuto(); tutSetStep(i + 1, false); } }, T.practice && i >= n ? '?' : op.moves[i][0]));
    }
    const pb = $('#tut-play'); if (pb) pb.textContent = T.auto ? '⏸ Pausar' : (n >= total ? '↻ Rever' : '▶ Reproduzir');
  }
  function stopAuto() { clearInterval(S.autoTimer); S.tut.auto = false; const pb = $('#tut-play'); if (pb) pb.textContent = '▶ Reproduzir'; }
  function tutToggleAuto() {
    const T = S.tut;
    if (T.practice) { tutMode(false); }
    if (T.auto) { stopAuto(); return; }
    if (T.step >= T.op.moves.length) tutSetStep(0, false);
    T.auto = true;
    const tick = () => {
      if (!S || S.mode !== 'tutorial') return;
      if (T.step >= T.op.moves.length) { stopAuto(); tutRefreshUI(); return; }
      tutSetStep(T.step + 1, true);
    };
    tick(); S.autoTimer = setInterval(tick, 2600);
    tutRefreshUI();
  }
  function tutMode(practice) {
    const T = S.tut; stopAuto();
    T.practice = practice; T.done = false; T.fails = 0; T.correct = 0; T.tries = 0;
    S.board.setFlipped(practice && T.side === 'b');
    tutRebuild(0); T.step = 0; S.board.setPosition(S.tutGame.pos.b, null, false); S.board.setMarks({}); S.board.setArrows([]);
    renderPanel();
    if (practice) tutOpponentAdvance();
  }
  function tutMyTurn() { const T = S.tut; return T.practice && ((T.step % 2 === 0) === (T.side === 'w')); }
  async function tutOpponentAdvance() {
    const T = S.tut, op = T.op;
    while (S && T.practice && T.op === op && !T.done && T.step < op.moves.length && !tutMyTurn()) {
      await sleep(650);
      if (!S || !T.practice || T.op !== op) return;
      tutSetStep(T.step + 1, true);
    }
    if (S && T.practice && T.step >= op.moves.length && !T.done) tutFinish();
    else tutRefreshUI();
  }
  function tutFinish() {
    const T = S.tut; T.done = true; Core.snd('win');
    tutRefreshUI();
    const pct = T.tries ? Math.round(T.correct / T.tries * 100) : 100;
    Core.modal({
      title: 'Linha concluída! 🎓',
      body: `Você completou a <b>${T.op.name}</b>.<br>Acertos de primeira: <b>${T.correct}</b> de <b>${T.tries}</b> (${pct}%).<br><br>Quer testar na prática contra a IA a partir desta posição?`,
      buttons: [{ text: 'Repetir', cls: 'ghost', value: 'r' }, { text: 'Jogar contra a IA', cls: 'primary', value: 'p' }]
    }).then(v => { if (!S) return; if (v === 'r') tutMode(true); else if (v === 'p') playFromTutorial(); });
  }
  function playFromTutorial() {
    const T = S.tut, g = new E.Game();
    for (let i = 0; i < T.step; i++) g.play(g.parseSAN(T.op.moves[i][0]));
    g.humanColor = T.side === 'b' ? 1 : 0;
    S.mode = 'play'; S.tab = 'play'; S.root.classList.remove('mode-tut');
    syncTabs();
    newGame(false, g); renderPanel(); updateMoves();
  }
  function tutHint() {
    const T = S.tut; if (!T.practice || !tutMyTurn() || T.step >= T.op.moves.length) return;
    const m = S.tutGame.parseSAN(T.op.moves[T.step][0]);
    S.board.setArrows([{ from: m & 127, to: (m >> 7) & 127, color: '#2fbf6c' }]);
    T.hinted = true;
  }
  function tutDown(sq) {
    const T = S.tut; if (!T.op || !T.practice || T.done || !tutMyTurn()) return null;
    const p = S.tutGame.pos.b[sq], col = T.side === 'w' ? 0 : 1;
    if (p && (p >> 3) === col) {
      T.sel = sq; const map = new Map();
      for (const m of S.tutGame.legal()) if ((m & 127) === sq) map.set((m >> 7) & 127, 1);
      T.targets = map;
      S.board.setMarks({ last: S.board.marks && S.board.marks.last, sel: sq, targets: S.style.legal ? Array.from(map.keys()) : [], caps: Array.from(map.keys()).filter(t => S.tutGame.pos.b[t]) });
      Core.snd('select');
      return 'drag';
    }
    return null;
  }
  function tutTap(sq) { const T = S.tut; if (T.sel != null && T.targets && T.targets.has(sq)) tutTry(T.sel, sq); }
  function tutDrop(from, to) { const T = S.tut; if (from !== to && T.targets && T.targets.has(to)) { tutTry(from, to); return true; } return false; }
  async function tutTry(from, to) {
    const T = S.tut, op = T.op;
    const want = S.tutGame.parseSAN(op.moves[T.step][0]);
    T.sel = null;
    let ms = S.tutGame.legal().filter(m => (m & 127) === from && ((m >> 7) & 127) === to);
    if (!ms.length) return;
    let m = ms[0];
    if (ms.length > 1) { const pr = await askPromotion(T.side === 'b' ? 1 : 0); m = ms.find(x => ((x >> 14) & 7) === pr) || ms[0]; }
    if (m === want) {
      T.tries++; if (!T.failedThis) T.correct++; T.failedThis = false; T.hinted = false;
      tutSetStep(T.step + 1, true); Core.snd('select');
      if (T.step >= op.moves.length) { tutFinish(); return; }
      tutOpponentAdvance();
    } else {
      T.failedThis = true; T.hinted = true;
      S.board.setMarks({ last: S.board.marks && S.board.marks.last }); S.board.shake(); Core.snd('error');
      T.commentEl.innerHTML = `<div class="bad">❌ Esse não é o lance da teoria.</div><div>Pense no objetivo da abertura e tente de novo. Use <b>💡 Mostrar lance</b> se precisar.</div>`;
      tutRebuildBoardOnly();
    }
  }
  function tutRebuildBoardOnly() { S.board.setPosition(S.tutGame.pos.b, null, false); }

  // ======================= ONLINE (Firebase) =======================
  const So = () => Core.Social;
  function myUid() { return So().user.uid; }

  function panelOnline() {
    const so = So();
    const box = h('div', { class: 'panel' }); S.panel.append(box);
    box.append(h('h3', null, 'Jogar online com amigos'));
    if (!so || !so.enabled) { box.append(h('p', { class: 'muted' }, 'O modo online não está disponível agora (sem conexão com o serviço).')); return; }
    if (!so.authReady) { box.append(h('p', { class: 'muted' }, 'Conectando…')); return; }
    if (!so.user || !so.me) {
      box.append(h('p', null, 'Entre com sua conta Google para adicionar amigos e jogar xadrez em tempo real, de qualquer lugar.'),
        h('button', { class: 'btn primary block', onclick: () => so.openPanel({}) }, '🔐 Entrar / Criar conta'));
      return;
    }
    if (S.online) { panelRoom(box); return; }
    S.onlineColor = S.onlineColor || 'r';
    const colorSeg = h('div', { class: 'seg full' }, [['w', '⚪ Brancas'], ['r', '🎲 Sorteio'], ['b', '⚫ Pretas']].map(([k, t]) =>
      h('button', { class: S.onlineColor === k ? 'active' : '', onclick: e => { S.onlineColor = k; Core.$$('button', colorSeg).forEach(b => b.classList.remove('active')); e.currentTarget.classList.add('active'); } }, t)));
    const me = so.me;
    box.append(
      h('div', { class: 'olrow' }, h('div', { class: 'av' }, me.avatar), h('div', { class: 'grow' }, h('b', null, me.name), h('div', { class: 'small muted' }, 'Código: ', h('b', { class: 'gold' }, me.code))),
        h('button', { class: 'btn sm', onclick: () => so.openPanel({ invite: challenge }) }, '👥 Amigos' + ((so.requests.length) ? ` (${so.requests.length})` : ''))),
      h('div', { style: { height: '10px' } }), h('div', { class: 'small muted', style: { marginBottom: '6px' } }, 'Suas peças ao desafiar:'), colorSeg,
      h('div', { class: 'small muted', style: { margin: '10px 0 6px' } }, 'Tempo de jogo:'), tcPicker());
    const saved = Core.store.get('chess.room', null);
    if (saved) box.append(h('div', { class: 'plan', style: { marginTop: '12px' } }, 'Você tem uma partida online em andamento. ',
      h('button', { class: 'btn sm primary', onclick: resumeRoom }, '↻ Retomar'), ' ', h('button', { class: 'btn sm ghost', onclick: () => { Core.store.set('chess.room', null); renderPanel(); } }, 'Descartar')));
    const friends = Array.from(so.friends.values()).sort((a, b) => (b.online - a.online) || a.name.localeCompare(b.name));
    const list = h('div', { style: { marginTop: '12px' } });
    if (!friends.length) list.append(h('p', { class: 'muted small' }, 'Você ainda não tem amigos adicionados. Toque em "Amigos" para adicionar com o código.'));
    friends.forEach(f => list.append(h('div', { class: 'f-row' },
      h('div', { class: 'av' }, f.avatar), h('span', { class: 'dot-st ' + (f.online ? 'on' : '') }),
      h('div', { class: 'grow' }, h('b', null, f.name), h('div', { class: 'small muted' }, f.online ? 'online' : 'offline')),
      h('button', { class: 'btn sm primary' + (f.online ? '' : ' disabled'), onclick: () => challenge(f) }, '⚔ Desafiar'))));
    box.append(list);
  }

  function panelRoom(box) {
    const O = S.online;
    O.statusEl = h('div', { class: 'small muted' });
    box.append(
      h('div', { class: 'olrow' }, h('div', { class: 'av' }, O.oppAvatar), h('div', { class: 'grow' }, h('b', null, O.oppName), O.statusEl, h('div', { class: 'small muted' }, '⏱ ' + tcLabel(O.tc)))),
      h('div', { class: 'ctl-grid', style: { marginTop: '12px' } },
        h('button', { class: 'btn sm danger', onclick: resignOnline }, '🏳 Desistir'),
        h('button', { class: 'btn sm', onclick: offerDrawOnline }, '🤝 Empate'),
        (O.leaveBtn = h('button', { class: 'btn sm', onclick: () => leaveOnline(true) }, '← Voltar'))));
    S.movesEl = h('div', { class: 'moves' });
    S.panel.append(h('div', { class: 'panel' }, h('h3', null, 'Lances'), S.movesEl));
    updateMoves(); updateOnlineStatus();
  }
  function updateOnlineStatus() {
    const O = S && S.online; if (!O || !O.statusEl) return;
    if (O.leaveBtn) O.leaveBtn.textContent = S.over ? '← Voltar' : (O.live ? '⎋ Sair' : '✕ Cancelar');
    O.statusEl.textContent = S.over ? 'Partida encerrada' : (!O.live ? '⏳ Aguardando o convite ser aceito…' : (O.oppOnline ? '🟢 online' : '⚪ offline (reconectando?)'));
  }

  async function challenge(f) {
    const so = So(); if (!so || !so.user) return;
    if (S.online) { Core.toast('Termine a partida atual primeiro'); return; }
    if (S.mode !== 'online') setMode('online');
    if (!f.online) { Core.toast(f.name + ' está offline'); return; }
    const me = myUid(), db = so.db;
    const hostColor = S.onlineColor === 'b' ? 1 : S.onlineColor === 'w' ? 0 : Core.rand(0, 1);
    const tc = parseTc(S.tc);
    const rid = db.ref('rooms').push().key;
    try {
      await db.ref('rooms/' + rid).set(Object.assign({ game: 'chess', host: me, guest: f.uid, hostColor, hostName: so.me.name, hostAvatar: so.me.avatar, guestName: f.name, guestAvatar: f.avatar, created: so.TS, status: 'waiting' }, tc ? { tc } : {}));
      await so.sendInvite(f.uid, 'chess', rid);
    } catch (e) { console.error(e); Core.toast('Não foi possível criar a partida (verifique as regras do banco).', 4000); return; }
    startOnline({ rid, role: 'host', hostColor, oppUid: f.uid, oppName: f.name, oppAvatar: f.avatar, tc });
    Core.toast('Convite enviado para ' + f.name);
  }
  async function joinRoom(inv) {
    const so = So();
    if (!so || !so.user) { Core.toast('Entre na sua conta para aceitar o convite'); return; }
    if (S.online) { Core.toast('Você já está em uma partida online'); return; }
    try {
      const snap = await so.db.ref('rooms/' + inv.room).get();
      if (!snap.exists()) { Core.toast('Convite expirado'); return; }
      const r = snap.val();
      if (r.guest !== so.user.uid) { Core.toast('Convite inválido'); return; }
      startOnline({ rid: inv.room, role: 'guest', hostColor: r.hostColor, oppUid: r.host, oppName: r.hostName || 'Amigo', oppAvatar: r.hostAvatar || '🙂', tc: r.tc || null });
    } catch (e) { console.error(e); Core.toast('Convite inválido ou expirado'); }
  }
  async function resumeRoom() {
    const saved = Core.store.get('chess.room', null), so = So(); if (!saved || !so.user) return;
    try {
      const snap = await so.db.ref('rooms/' + saved.rid).get();
      if (!snap.exists()) { Core.store.set('chess.room', null); Core.toast('A partida não existe mais'); renderPanel(); return; }
      const r = snap.val(), me = so.user.uid, host = r.host === me;
      startOnline({ rid: saved.rid, role: host ? 'host' : 'guest', hostColor: r.hostColor, oppUid: host ? r.guest : r.host, oppName: (host ? r.guestName : r.hostName) || 'Amigo', oppAvatar: (host ? r.guestAvatar : r.hostAvatar) || '🙂', tc: r.tc || null });
    } catch (e) { Core.store.set('chess.room', null); Core.toast('Não foi possível retomar a partida'); renderPanel(); }
  }

  function startOnline(info) {
    const so = So(), db = so.db;
    S.token++; AI.cancel(); S.thinking = false;
    S.aiSave = { game: S.game, humanColor: S.humanColor, over: S.over, last: S.last, lastResult: S.lastResult, clock: S.clock };
    const myColor = info.role === 'host' ? info.hostColor : info.hostColor ^ 1;
    const O = S.online = { rid: info.rid, role: info.role, myColor, oppUid: info.oppUid, oppName: info.oppName, oppAvatar: info.oppAvatar, live: false, oppOnline: false, refs: [], drawOffered: false, tc: info.tc || null };
    S.clock = makeClock(info.tc || null);
    S.game = new E.Game(); S.humanColor = myColor; S.over = false; S.sel = null; S.targets = new Map(); S.last = null; S.hint = null; S.lastResult = '';
    if (S.mode !== 'online') S.mode = 'online';
    S.tab = 'online'; syncTabs(); S.root.classList.remove('mode-tut');
    S.board.setFlipped(myColor === 1); S.board.setPosition(S.game.pos.b, null, false); S.board.setArrows([]); refreshMarks();
    Core.store.set('chess.room', { rid: info.rid, role: info.role });
    const room = O.room = db.ref('rooms/' + info.rid);
    const on = (ref, ev, fn) => { ref.on(ev, fn, e => console.error(e)); O.refs.push([ref, ev, fn]); };
    renderPanel(); updateBars(); updateStatus();
    room.child('moves').get().then(snap => {
      if (!S || S.online !== O) return;
      const mv = snap.val() || {};
      Object.keys(mv).map(Number).sort((a, b) => a - b).forEach(n => { if (n === S.game.history.length) { S.game.play(mv[n].m); if (S.clock && mv[n].t != null) S.clock.t[n % 2] = mv[n].t; } });
      if (S.clock) S.clock.last = Date.now();
      syncBoardFromGame();
      on(room.child('moves'), 'child_added', s => applyRemote(+s.key, s.val()));
      on(room.child('moves'), 'child_removed', () => { if (!S.over) resync(); });
      on(room.child('status'), 'value', s => {
        if (s.val() === 'playing' && !O.live) {
          O.live = true; Core.snd('start');
          if (O.role === 'host') Core.toast(O.oppName + ' entrou! Boa partida.');
          updateBars(); updateStatus(); updateOnlineStatus();
        }
      });
      on(room.child('result'), 'value', s => handleResult(s.val()));
      on(room.child('drawOffer'), 'value', s => handleDraw(s.val()));
      on(db.ref('presence/' + O.oppUid), 'value', s => { const v = s.val(); O.oppOnline = !!(v && v.online); if (S && S.online === O) { updateBars(); updateOnlineStatus(); } });
      if (O.role === 'guest') room.child('status').set('playing').catch(e => console.error(e));
    }).catch(e => { console.error(e); Core.toast('Erro ao entrar na sala'); if (S && S.online === O) leaveOnline(false); });
  }
  function syncBoardFromGame() {
    const hl = S.game.history[S.game.history.length - 1];
    S.last = hl ? [hl.from, hl.to] : null;
    S.board.setPosition(S.game.pos.b, null, false);
    const st = S.game.status(); if (st.over) { S.over = true; S.lastResult = st.kind === 'mate' ? 'Xeque-mate' : 'Empate'; }
    refreshMarks(); updateBars(); updateStatus(); updateMoves();
  }
  function applyRemote(n, val) {
    const O = S && S.online; if (!O || S.over || !val) return;
    const g = S.game;
    if (n < g.history.length) return;
    if (n > g.history.length) { resync(); return; }
    const me = myUid(), expected = g.pos.turn === O.myColor ? me : O.oppUid;
    if (val.by !== expected) return;
    if (!g.play(val.m)) { Core.toast('Lance inválido recebido'); return; }
    S.sel = null; S.targets = new Map(); S.hint = null; S.board.setArrows([]);
    S.reportedT = val.t != null ? val.t : null; O.flagAt = null;
    afterMove();
  }
  function sendMove(m) {
    const O = S.online, n = S.game.history.length;
    S.sel = null; S.targets = new Map(); S.hint = null; S.board.setArrows([]);
    const rec = { by: myUid(), m };
    if (S.clock) { const c = S.clock, col = O.myColor; rec.t = Math.round(Math.max(0, c.t[col] - (Date.now() - c.last)) + (n >= 1 ? c.tc.inc * 1000 : 0)); }
    O.room.child('moves/' + n).set(rec).catch(e => { console.error(e); Core.toast('Falha ao enviar o lance'); });
  }
  async function resync() {
    const O = S.online; if (!O) return;
    const snap = await O.room.child('moves').get();
    if (!S || S.online !== O) return;
    const g = new E.Game(), mv = snap.val() || {};
    Object.keys(mv).map(Number).sort((a, b) => a - b).forEach(n => { if (n === g.history.length) g.play(mv[n].m); });
    S.game = g; syncBoardFromGame();
  }
  function handleResult(res) {
    const O = S && S.online; if (!O || S.over || !res) return;
    if (res.type === 'resign') finish({ over: true, kind: 'resign', winner: res.by === myUid() ? O.myColor ^ 1 : O.myColor });
    else if (res.type === 'draw') finish({ over: true, kind: 'agreed', winner: -1 });
    else if (res.type === 'time') finish({ over: true, kind: 'time', winner: res.by === myUid() ? O.myColor ^ 1 : O.myColor });
  }
  function handleDraw(v) {
    const O = S && S.online; if (!O || S.over) return;
    const me = myUid();
    if (!v) { if (O.drawOffered) { O.drawOffered = false; Core.toast('Empate recusado'); } return; }
    if (v === me) { O.drawOffered = true; return; }
    Core.modal({ title: 'Proposta de empate', body: `${O.oppName} propõe empate. Aceitar?`, buttons: [{ text: 'Recusar', cls: 'ghost', value: false }, { text: 'Aceitar', cls: 'primary', value: true }] }).then(ok => {
      if (!S || S.online !== O || S.over) return;
      if (ok) O.room.child('result').set({ type: 'draw', by: me }); else O.room.child('drawOffer').remove();
    });
  }
  async function resignOnline() {
    const O = S.online; if (!O || !O.live || S.over) return;
    const ok = await Core.modal({ title: 'Desistir?', body: 'Você perderá esta partida.', buttons: [{ text: 'Cancelar', cls: 'ghost', value: false }, { text: 'Desistir', cls: 'danger', value: true }] });
    if (ok && S && S.online === O && !S.over) O.room.child('result').set({ type: 'resign', by: myUid() });
  }
  function offerDrawOnline() {
    const O = S.online; if (!O || !O.live || S.over) return;
    O.room.child('drawOffer').set(myUid()).then(() => Core.toast('Empate proposto')).catch(() => Core.toast('Erro ao propor empate'));
  }
  function cleanupOnline() {
    const O = S && S.online; if (!O) return;
    O.refs.forEach(([ref, ev, fn]) => { try { ref.off(ev, fn); } catch (e) { /* ok */ } });
    O.refs = [];
  }
  async function leaveOnline(ask) {
    const O = S.online; if (!O) return;
    if (ask && O.live && !S.over) {
      const ok = await Core.modal({ title: 'Sair da partida?', body: 'Sair agora conta como desistência.', buttons: [{ text: 'Continuar jogando', cls: 'ghost', value: false }, { text: 'Sair', cls: 'danger', value: true }] });
      if (!ok || !S || S.online !== O) return;
    }
    const me = So().user && So().user.uid;
    try {
      if (O.live && !S.over && me) await O.room.child('result').set({ type: 'resign', by: me });
      if (O.role === 'host' && (!O.live || S.over)) { await O.room.remove(); await So().db.ref('invites/' + O.oppUid + '/' + me).remove(); }
    } catch (e) { console.error(e); }
    cleanupOnline(); Core.store.set('chess.room', null);
    const sv = S.aiSave; S.online = null;
    if (sv) { S.game = sv.game; S.humanColor = sv.humanColor; S.over = sv.over; S.last = sv.last; S.lastResult = sv.lastResult; S.clock = sv.clock || null; }
    S.sel = null; S.targets = new Map(); S.hint = null;
    S.board.setFlipped(S.humanColor === 1); S.board.setPosition(S.game.pos.b, null, false); S.board.setArrows([]);
    refreshMarks(); updateBars(); updateStatus(); renderPanel();
  }

  window.ChessDebug = { state: () => S, play: m => humanPlay(m), setMode: k => setMode(k) };
  Core.register('chess', { mount, unmount, joinRoom: inv => { if (S) { if (S.mode !== 'online') setMode('online'); joinRoom(inv); } } });

})();
