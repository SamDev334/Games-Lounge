/* ============================================================
   SINUCA — Bola 8 (estilo 8 Ball Pool) e 3 Bolas
   · física própria (passo fixo, só aritmética + raiz quadrada:
     o mesmo lance dá o mesmo resultado em qualquer navegador,
     o que permite o online sincronizado)
   · mira com bola-fantasma, taco animado, força, efeito (spin),
     bola na mão, caçapa cantada para a bola 8
   · 1x1 ou duplas (2x2): contra IA, no mesmo aparelho ou online
   ============================================================ */
(function () {
  'use strict';
  const { h, sleep, rand, pick, shuffle } = Core;
  const TAU = Math.PI * 2;
  let G = null;

  // ======================= MESA =======================
  const W = 1000, H = 500, R = 12.4, FR = 54;                 // área de jogo, raio da bola, moldura
  const CM = 42, SM = 26;                                      // bocas das caçapas
  const HEAD_X = W * 0.25, FOOT_X = W * 0.75;
  const POCKETS = [
    { x: -3, y: -3, r: 27 }, { x: W / 2, y: -12, r: 24 }, { x: W + 3, y: -3, r: 27 },
    { x: -3, y: H + 3, r: 27 }, { x: W / 2, y: H + 12, r: 24 }, { x: W + 3, y: H + 3, r: 27 }
  ];
  const sg = (x1, y1, x2, y2) => ({ x1, y1, x2, y2 });
  const CUSH = [
    sg(CM, 0, W / 2 - SM, 0), sg(W / 2 + SM, 0, W - CM, 0), sg(CM, H, W / 2 - SM, H), sg(W / 2 + SM, H, W - CM, H),
    sg(0, CM, 0, H - CM), sg(W, CM, W, H - CM),
    sg(CM, 0, CM - 14, -18), sg(0, CM, -18, CM - 14), sg(W - CM, 0, W - CM + 14, -18), sg(W, CM, W + 18, CM - 14),
    sg(CM, H, CM - 14, H + 18), sg(0, H - CM, -18, H - CM + 14), sg(W - CM, H, W - CM + 14, H + 18), sg(W, H - CM, W + 18, H - CM + 14),
    sg(W / 2 - SM, 0, W / 2 - SM + 5, -18), sg(W / 2 + SM, 0, W / 2 + SM - 5, -18), sg(W / 2 - SM, H, W / 2 - SM + 5, H + 18), sg(W / 2 + SM, H, W / 2 + SM - 5, H + 18)
  ];
  const COLORS = ['#f8f6ef', '#f2c500', '#1d4fc4', '#d42a2a', '#5d2b8e', '#f07a12', '#15803d', '#7c1d1d', '#141414'];
  const colorOf = n => COLORS[n === 0 ? 0 : n > 8 ? n - 8 : n];
  const isSolid = n => n >= 1 && n <= 7, isStripe = n => n >= 9 && n <= 15;
  const TABLES = { verde: ['#1f7a4a', '#155c37'], azul: ['#1f5f9a', '#164878'], vinho: ['#8a2338', '#661a2a'], grafite: ['#3b4250', '#2a2f39'] };

  // ======================= FÍSICA =======================
  const FA = 120, FB = 0.62, EB = 0.95, EC = 0.78, DT = 1 / 480, VMAX = 2300;
  function newEv() { return { first: null, rail: false, potted: [], pocketOf: {}, cue: false, hits: [] }; }
  /** um passo fixo de simulação; ev registra o que aconteceu (regras e sons) */
  function step(st, ev) {
    const bs = st.balls, n = bs.length;
    for (let i = 0; i < n; i++) {
      const b = bs[i]; if (b.p || (b.vx === 0 && b.vy === 0)) continue;
      const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy), ns = sp - (FA + FB * sp) * DT;
      if (ns <= 2) { b.vx = 0; b.vy = 0; continue; }
      const k = ns / sp; b.vx *= k; b.vy *= k;
      b.x += b.vx * DT; b.y += b.vy * DT; b.roll = (b.roll || 0) + ns * DT;
    }
    // bola com bola
    for (let i = 0; i < n; i++) {
      const a = bs[i]; if (a.p) continue;
      for (let j = i + 1; j < n; j++) {
        const b = bs[j]; if (b.p) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
        if (d2 >= 4 * R * R) continue;
        let d = Math.sqrt(d2); if (d < 1e-6) d = 1e-6;
        const nx = dx / d, ny = dy / d, ov = (2 * R - d) / 2;
        a.x -= nx * ov; a.y -= ny * ov; b.x += nx * ov; b.y += ny * ov;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel <= 0) continue;
        const cue = a.n === 0 ? a : b.n === 0 ? b : null;
        let cs = 0, cux = 0, cuy = 0;
        if (cue && st.spinY && ev.first === null) { cs = Math.sqrt(cue.vx * cue.vx + cue.vy * cue.vy); if (cs > 0) { cux = cue.vx / cs; cuy = cue.vy / cs; } }
        const jj = rel * (1 + EB) / 2;
        a.vx -= jj * nx; a.vy -= jj * ny; b.vx += jj * nx; b.vy += jj * ny;
        if (cue && ev.first === null) {
          ev.first = (cue === a ? b : a).n;
          if (st.spinY) { cue.vx += cux * cs * st.spinY * 0.55; cue.vy += cuy * cs * st.spinY * 0.55; st.spinY = 0; }   // bola seguindo / voltando
        }
        ev.hits.push(['b', rel]);
      }
    }
    // tabelas
    for (let i = 0; i < n; i++) {
      const b = bs[i]; if (b.p) continue;
      if (b.x > R + 2 && b.x < W - R - 2 && b.y > R + 2 && b.y < H - R - 2) continue;
      for (let s = 0; s < CUSH.length; s++) {
        const c = CUSH[s], ex = c.x2 - c.x1, ey = c.y2 - c.y1, l2 = ex * ex + ey * ey;
        let t = ((b.x - c.x1) * ex + (b.y - c.y1) * ey) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = c.x1 + ex * t, qy = c.y1 + ey * t, dx = b.x - qx, dy = b.y - qy, d2 = dx * dx + dy * dy;
        if (d2 >= R * R) continue;
        let d = Math.sqrt(d2); if (d < 1e-6) d = 1e-6;
        const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny;
        b.x = qx + nx * R; b.y = qy + ny * R;
        if (vn >= 0) continue;
        b.vx -= (1 + EC) * vn * nx; b.vy -= (1 + EC) * vn * ny;
        const tx = -ny, ty = nx, vt = b.vx * tx + b.vy * ty;
        b.vx -= tx * vt * 0.08; b.vy -= ty * vt * 0.08;
        if (b.n === 0 && st.spinX) {                              // efeito lateral muda o ângulo de saída
          const th = st.spinX * 0.3, cc = 1 - th * th / 2;
          const vx = b.vx * cc - b.vy * th, vy = b.vx * th + b.vy * cc; b.vx = vx; b.vy = vy; st.spinX *= 0.5;
        }
        if (ev.first !== null) ev.rail = true;
        ev.hits.push(['c', -vn]);
      }
    }
    // caçapas
    for (let i = 0; i < n; i++) {
      const b = bs[i]; if (b.p) continue;
      let pk = -1;
      for (let k = 0; k < 6; k++) { const P = POCKETS[k], dx = b.x - P.x, dy = b.y - P.y; if (dx * dx + dy * dy < P.r * P.r) { pk = k; break; } }
      if (pk < 0 && (b.x < -R * 1.3 || b.x > W + R * 1.3 || b.y < -R * 1.3 || b.y > H + R * 1.3)) {
        let best = 1e9; for (let k = 0; k < 6; k++) { const P = POCKETS[k], dd = (b.x - P.x) * (b.x - P.x) + (b.y - P.y) * (b.y - P.y); if (dd < best) { best = dd; pk = k; } }
      }
      if (pk >= 0) {
        b.p = true; b.pk = pk; b.sink = 1; b.svx = b.vx; b.svy = b.vy; b.vx = 0; b.vy = 0;
        ev.potted.push(b.n); ev.pocketOf[b.n] = pk; if (b.n === 0) ev.cue = true;
        ev.hits.push(['p', 1]);
      }
    }
  }
  const moving = st => st.balls.some(b => !b.p && (b.vx !== 0 || b.vy !== 0));
  /** dispara o lance (valores já arredondados: iguais em todos os aparelhos) */
  function launch(st, shot) {
    const cue = st.balls.find(b => b.n === 0);
    if (shot.cx != null) { cue.x = shot.cx; cue.y = shot.cy; cue.p = false; cue.sink = 0; }
    cue.vx = shot.dx * shot.pow * VMAX; cue.vy = shot.dy * shot.pow * VMAX;
    st.spinY = shot.sy; st.spinX = shot.sx;
  }
  /** simula um lance inteiro sem desenhar (usado pela IA) */
  function simulate(st, shot) {
    const s2 = { balls: st.balls.map(b => ({ n: b.n, x: b.x, y: b.y, vx: 0, vy: 0, p: b.p })), spinX: 0, spinY: 0 };
    launch(s2, shot);
    const ev = newEv();
    for (let k = 0; k < 480 * 14 && moving(s2); k++) step(s2, ev);
    return { ev, st: s2 };
  }
  const encShot = s => [s.dx, s.dy].map(v => v.toFixed(6)).concat([s.pow.toFixed(4), s.sx.toFixed(3), s.sy.toFixed(3), s.cx == null ? '' : s.cx.toFixed(2), s.cy == null ? '' : s.cy.toFixed(2), s.called == null ? '' : s.called]).join(',');
  function decShot(str) {
    const a = String(str).split(',');
    let dx = +a[0], dy = +a[1]; const l = Math.sqrt(dx * dx + dy * dy) || 1; dx /= l; dy /= l;
    return { dx, dy, pow: Math.max(0, Math.min(1, +a[2] || 0)), sx: Math.max(-1, Math.min(1, +a[3] || 0)), sy: Math.max(-1, Math.min(1, +a[4] || 0)), cx: a[5] === '' ? null : +a[5], cy: a[6] === '' ? null : +a[6], called: a[7] === '' || a[7] == null ? null : +a[7] };
  }
  const roundShot = s => decShot(encShot(s));

  // ======================= RACK =======================
  function mkBall(n, x, y) {
    const u = rnd3(), v = perp(u);
    return { n, x, y, vx: 0, vy: 0, p: false, sink: 0, nv: u, qv: v, roll: 0 };
  }
  function rnd3() { const z = Math.random() * 2 - 1, a = Math.random() * TAU, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a), z]; }
  function perp(u) { const t = Math.abs(u[0]) < .9 ? [1, 0, 0] : [0, 1, 0]; const c = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]]; const l = Math.hypot(...c); return c.map(x => x / l); }
  function rack8() {
    const balls = [mkBall(0, HEAD_X, H / 2)];
    const sol = shuffle([1, 2, 3, 4, 5, 6, 7]), str = shuffle([9, 10, 11, 12, 13, 14, 15]);
    // 5 fileiras: 8 no centro, cantos de trás um liso e um listrado
    const layout = [], dx = 2 * R * 0.866 + 0.3;
    for (let row = 0; row < 5; row++) for (let k = 0; k <= row; k++) layout.push([FOOT_X + row * dx, H / 2 + (k - row / 2) * (2 * R + 0.3), row, k]);
    const order = new Array(15).fill(0);
    const idx8 = layout.findIndex(l => l[2] === 2 && l[3] === 1), c1 = layout.findIndex(l => l[2] === 4 && l[3] === 0), c2 = layout.findIndex(l => l[2] === 4 && l[3] === 4);
    order[idx8] = 8; order[0] = sol.pop();
    if (Math.random() < .5) { order[c1] = sol.pop(); order[c2] = str.pop(); } else { order[c1] = str.pop(); order[c2] = sol.pop(); }
    const rest = shuffle(sol.concat(str));
    for (let i = 0; i < 15; i++) if (!order[i]) order[i] = rest.pop();
    layout.forEach((l, i) => balls.push(mkBall(order[i], l[0], l[1])));
    return balls;
  }
  function rack3() {
    const dx = 2 * R * 0.866 + 0.3;
    return [mkBall(0, HEAD_X, H / 2), mkBall(1, FOOT_X, H / 2), mkBall(2, FOOT_X + dx, H / 2 - R - .15), mkBall(3, FOOT_X + dx, H / 2 + R + .15)];
  }

  // ======================= SONS =======================
  const AU = { ac: null, nb: null, last: {} };
  function actx() {
    if (!AU.ac) { try { AU.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (AU.ac.state === 'suspended') AU.ac.resume();
    if (!AU.nb) { const c = AU.ac, len = Math.floor(c.sampleRate * .5); AU.nb = c.createBuffer(1, len, c.sampleRate); const d = AU.nb.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; }
    return AU.ac;
  }
  function tick(freq, q, vol, dur, when, body) {
    const c = actx(); if (!c) return;
    const t = c.currentTime + (when || 0);
    const s = c.createBufferSource(); s.buffer = AU.nb;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(f).connect(g).connect(c.destination); s.start(t, Math.random() * .4, dur + .02);
    if (body) { const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(body, t); o.frequency.exponentialRampToValueAtTime(body * .6, t + dur * 2); og.gain.setValueAtTime(vol * .6, t); og.gain.exponentialRampToValueAtTime(.0001, t + dur * 2); o.connect(og).connect(c.destination); o.start(t); o.stop(t + dur * 2.2); }
  }
  function sfx(kind, v) {
    if (!Core.settings.sound) return;
    const now = performance.now(); if (now - (AU.last[kind] || 0) < 28) return; AU.last[kind] = now;
    v = Math.max(.05, Math.min(1, v || .5));
    if (kind === 'ball') { tick(3400, 1.6, .18 + .55 * v, .035, 0, 900); }
    else if (kind === 'cush') tick(380, .8, .12 + .35 * v, .06, 0, 120);
    else if (kind === 'pocket') { tick(240, .7, .5, .09, 0, 90); tick(1600, 2, .18, .03, .07); tick(1300, 2, .12, .03, .13); }
    else if (kind === 'cue') { tick(2600, 1.2, .25 + .45 * v, .03, 0, 320); }
  }

  // ======================= MONTAGEM / TELAS =======================
  function mount(root) {
    G = { root, cfg: { mode: Core.store.get('sn.mode', '8ball'), fmt: Core.store.get('sn.fmt', '1x1'), opp: Core.store.get('sn.opp', 'ai'), lvl: Core.store.get('sn.lvl', 1), table: Core.store.get('sn.table', 'verde') }, raf: 0, tok: {} };
    root.append(Core.topbar('SINUCA', h('button', { class: 'btn icon', title: 'Regras', onclick: showRules }, '?')));
    G.box = h('div', { class: 'sn' }); root.append(G.box);
    G.P = Party.create({
      game: 'sinuca', title: '🎱 Sala da Sinuca', key: 'sn.room', max: 3, box: G.box, createLabel: '🎱 Criar sala e convidar',
      extra: friends => ({ n: friends.length >= 2 || G.cfg.fmt === '2x2' ? 4 : 2, mode: G.cfg.mode }),
      onHostStart: hostStart, onGuestStart: guestStart, onPub: onPub, onAct: onAct, onLeft: () => { if (G) { G.mode = null; showSetup(); } }
    });
    G.onResize = () => { if (G && G.cv) { layout(); clearTimeout(G.fitT); G.fitT = setTimeout(fitScroll, 250); } };
    window.addEventListener('resize', G.onResize);
    G.onVis = () => { G.lastT = 0; };
    document.addEventListener('visibilitychange', G.onVis);
    showSetup();
    if (Core.pendingRoom && Core.pendingRoom.game === 'sinuca') { const inv = Core.pendingRoom; Core.pendingRoom = null; G.P.join(inv); }
  }
  function unmount() {
    if (!G) return;
    cancelAnimationFrame(G.raf); clearInterval(G.bgT); window.removeEventListener('resize', G.onResize); document.removeEventListener('visibilitychange', G.onVis);
    G.tok = {}; G.P.destroy(); G = null;
  }
  function showRules() {
    Core.modal({
      title: 'Regras da Sinuca', buttons: [{ text: 'Entendi', cls: 'primary', value: 1 }],
      body: h('div', { class: 'small', style: { lineHeight: 1.55 }, html:
        '<b>🎱 Bola 8</b> (como no 8 Ball Pool):<br>' +
        '• A abertura é feita de trás da linha de saída. Depois dela a mesa fica <b>aberta</b>: a primeira bola encaçapada legalmente define o seu grupo (<b>lisas 1–7</b> ou <b>listradas 9–15</b>).<br>' +
        '• Encaçapou bola do seu grupo sem falta? Joga de novo. Senão, passa a vez.<br>' +
        '• <b>Falta</b> (o adversário ganha <b>bola na mão</b> para colocar a branca onde quiser): branca na caçapa; não acertar nenhuma bola; acertar primeiro uma bola que não é sua (ou a 8 antes da hora); nenhuma bola tocar a tabela depois do choque e nada cair.<br>' +
        '• Depois de limpar o seu grupo, <b>cante a caçapa</b> e encaçape a <b>bola 8</b> para vencer. Perde quem encaçapar a 8 antes da hora, em outra caçapa ou junto com uma falta.<br>' +
        '• Se a 8 cair na abertura, ela volta para a marca e o jogo segue.<br><br>' +
        '<b>🔺 3 Bolas</b>: cada jogador tem uma vez para encaçapar as bolas 1, 2 e 3 com o <b>menor número de tacadas</b>. Falta (branca na caçapa ou não acertar nada) soma +1 tacada e dá bola na mão atrás da linha de saída. Vence o menor total (nas duplas, a soma da dupla).<br><br>' +
        '<b>Como jogar:</b> toque/arraste na mesa para mirar (◀ ▶ para ajuste fino), puxe a barra de <b>força</b> e solte para tacar. O botão de <b>efeito</b> escolhe onde o taco bate na branca (por cima = segue, por baixo = volta, lados = efeito na tabela). Com bola na mão, arraste a branca.' })
    });
  }
  function showSetup() {
    G.tok = {}; cancelAnimationFrame(G.raf); clearInterval(G.bgT); G.mode = null; G.S = null; G.cv = null; G.box.innerHTML = '';
    const seg = (arr, key, store) => {
      const wrap = h('div', { class: 'seg full' });
      arr.forEach(([k, t]) => wrap.append(h('button', { class: G.cfg[key] === k ? 'active' : '', onclick: e => { G.cfg[key] = k; Core.store.set(store, k); Core.$$('button', wrap).forEach(b => b.classList.remove('active')); e.currentTarget.classList.add('active'); } }, t)));
      return wrap;
    };
    const lobby = G.P.lobbyEl();
    G.box.append(h('div', { class: 'tr-setup' },
      h('div', { class: 'sn-hero', html: heroSvg() }),
      h('div', { class: 'panel' }, h('h3', null, 'Modo de jogo'), seg([['8ball', '🎱 Bola 8'], ['3ball', '🔺 3 Bolas']], 'mode', 'sn.mode')),
      h('div', { class: 'panel' }, h('h3', null, 'Formato'), seg([['1x1', '1 x 1'], ['2x2', 'Duplas 2 x 2']], 'fmt', 'sn.fmt'),
        h('h3', { style: { marginTop: '12px' } }, 'Adversários'), seg([['ai', '🤖 IA'], ['local', '👥 Mesmo aparelho']], 'opp', 'sn.opp'),
        h('h3', { style: { marginTop: '12px' } }, 'Nível da IA'), seg([[0, 'Fácil'], [1, 'Normal'], [2, 'Difícil']], 'lvl', 'sn.lvl'),
        h('h3', { style: { marginTop: '12px' } }, 'Cor da mesa'), seg([['verde', 'Verde'], ['azul', 'Azul'], ['vinho', 'Vinho'], ['grafite', 'Grafite']], 'table', 'sn.table')),
      h('button', { class: 'btn primary lg block', onclick: () => startOffline() }, '▶ Jogar'),
      lobby ? h('div', null, lobby) : null,
      h('div', { class: 'small muted center' }, 'Online: convide 1 amigo (1x1) ou até 3 (duplas). Vagas livres viram IAs.'),
      h('button', { class: 'btn block', onclick: showRules }, '📖 Regras')));
  }
  function heroSvg() {
    const b = (x, y, n) => { const c = colorOf(n), st = isStripe(n); return `<g transform="translate(${x} ${y})"><circle r="15" fill="${st ? '#f8f6ef' : c}"/>${st ? `<path d="M-15 -7 h30 v14 h-30z" fill="${c}" clip-path="circle(15px)"/>` : ''}<circle r="6.5" fill="#fff"/><text y="3.5" text-anchor="middle" font-size="9" font-weight="700" fill="#111">${n}</text><circle r="15" fill="url(#snsh)"/></g>`; };
    return `<svg viewBox="0 0 320 110"><defs><radialGradient id="snsh" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient></defs>
      <rect x="6" y="8" width="308" height="94" rx="18" fill="#5a3418"/><rect x="18" y="20" width="284" height="70" rx="8" fill="#1f7a4a"/>
      ${[[24, 26], [160, 18], [296, 26], [24, 84], [160, 92], [296, 84]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="#111"/>`).join('')}
      ${b(200, 55, 1)}${b(226, 40, 11)}${b(226, 70, 3)}${b(252, 25, 14)}${b(252, 55, 8)}${b(252, 85, 6)}
      <g transform="translate(90 55)"><circle r="15" fill="#f8f6ef"/><circle r="15" fill="url(#snsh)"/></g>
      <path d="M-20 70 L72 58 L73 61 L-19 74z" fill="#c8964f"/><text x="160" y="106" text-anchor="middle" font-size="0">.</text></svg>`;
  }

  // ======================= PARTIDA =======================
  const PERS = [{ n: 'Taco Fino', e: '🎩' }, { n: 'Mestre Bilhar', e: '🦉' }, { n: 'Zé Caçapa', e: '🐊' }, { n: 'Rainha da Mesa', e: '👑' }, { n: 'Robô Snook', e: '🤖' }];
  function makePlayers(cfg) {
    const ps = [], ai = shuffle(PERS);
    const me = { name: Core.settings.name || 'Você', av: '🙂', kind: 'human' };
    const four = cfg.fmt === '2x2';
    if (cfg.opp === 'local') {
      for (let i = 0; i < (four ? 4 : 2); i++) ps.push({ name: i === 0 ? me.name : 'Jogador ' + (i + 1), av: ['🙂', '😎', '🤠', '🦊'][i], kind: 'human' });
    } else {
      ps.push(me);
      for (let i = 1; i < (four ? 4 : 2); i++) { const p = ai.pop(); ps.push({ name: p.n, av: p.e, kind: 'ai' }); }
    }
    // ordem de jogo: A1, B1, A2, B2 (as duplas se alternam)
    return ps.map((p, i) => Object.assign(p, { team: i % 2, seat: i }));
  }
  function newState(cfg, players) {
    const S = {
      mode: cfg.mode, lvl: cfg.lvl, table: cfg.table, players, turn: 0, turnId: 1, phase: 'aim', groups: [null, null],
      balls: cfg.mode === '8ball' ? rack8() : rack3(), bih: true, kitchen: true, brk: true, called: null, spinX: 0, spinY: 0,
      strokes: players.map(() => 0), done: players.map(() => false), msg: '', over: null, shotId: 0, potted: [[], []], log: []
    };
    if (cfg.mode === '3ball') S.msg = `${players[0].name}: encaçape as 3 bolas no menor número de tacadas.`;
    else S.msg = `${players[0].name} abre a partida. Posicione a branca atrás da linha.`;
    return S;
  }
  function startOffline() {
    G.mode = 'offline'; G.tok = {};
    const players = makePlayers(G.cfg);
    G.S = newState(G.cfg, players);
    buildUI(); beginTurn();
  }
  const curP = () => G.S.players[G.S.turn];
  /** este aparelho controla o jogador da vez? */
  function myTurn() {
    const p = curP(); if (!p || G.S.phase !== 'aim') return false;
    if (G.mode === 'guest') return p.uid === (Core.Social.user && Core.Social.user.uid);
    return p.kind === 'human' && !p.uid;
  }
  function groupOf(team) { return G.S.groups[team]; }
  const inGroup = (n, g) => (g === 'solid' ? isSolid(n) : g === 'stripe' ? isStripe(n) : false);
  function remaining(team) { const g = groupOf(team); if (!g) return 7; return G.S.balls.filter(b => !b.p && inGroup(b.n, g)).length; }
  function onEight(team) { return G.S.mode === '8ball' && groupOf(team) && remaining(team) === 0; }

  function beginTurn() {
    const S = G.S; if (!S || S.over) return;
    S.phase = 'aim'; S.called = null;
    const cue = S.balls.find(b => b.n === 0);
    if (cue.p) { cue.p = false; cue.sink = 0; cue.x = HEAD_X; cue.y = H / 2; placeFree(cue); S.bih = true; }
    G.aim = G.aim || { dx: 1, dy: 0 }; G.power = 0; G.spin = { x: 0, y: 0 };
    if (!G.aimSet || myTurn()) autoAim();
    renderHUD();
    if (G.mode !== 'guest') pubNow();
    const p = curP();
    if (G.mode !== 'guest' && p.kind === 'ai') aiTurn(G.tok);
  }
  /** mira inicial: na bola legal mais próxima */
  function autoAim() {
    const S = G.S, cue = S.balls.find(b => b.n === 0);
    const tg = legalTargets().map(n => S.balls.find(b => b.n === n)).filter(Boolean).sort((a, b) => dist(a, cue) - dist(b, cue))[0];
    if (tg) { const d = dist(tg, cue) || 1; G.aim = { dx: (tg.x - cue.x) / d, dy: (tg.y - cue.y) / d }; }
    G.aimSet = true;
  }
  const dist = (a, b) => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
  function legalTargets() {
    const S = G.S, team = curP().team;
    const live = S.balls.filter(b => !b.p && b.n !== 0).map(b => b.n);
    if (S.mode === '3ball') return live;
    const g = groupOf(team);
    if (!g) return live.filter(n => n !== 8);
    const mine = live.filter(n => inGroup(n, g));
    return mine.length ? mine : [8];
  }
  /** põe a bola numa posição livre (sem sobrepor outras) */
  function placeFree(b) {
    const S = G.S;
    for (let k = 0; k < 200; k++) {
      const ok = S.balls.every(o => o === b || o.p || dist(o, b) >= 2 * R + .5);
      if (ok) return;
      b.x = Math.max(R, Math.min((S.kitchen ? HEAD_X : W) - R, b.x + (Math.random() - .5) * 30)); b.y = Math.max(R, Math.min(H - R, b.y + (Math.random() - .5) * 30));
    }
  }
  function validCue(x, y) {
    const S = G.S;
    if (x < R || x > W - R || y < R || y > H - R) return false;
    if (S.kitchen && x > HEAD_X) return false;
    return S.balls.every(o => o.n === 0 || o.p || (o.x - x) * (o.x - x) + (o.y - y) * (o.y - y) >= (2 * R + .5) * (2 * R + .5));
  }

  // ----- tacada -----
  function takeShot(shot) {
    const S = G.S; if (S.phase !== 'aim') return;
    shot = roundShot(shot);
    S.shotId++; S.lastShot = shot; S.called = shot.called;
    if (G.mode === 'host' || G.mode === 'offline') { G.startBalls = S.balls.map(b => [b.n, b.x, b.y, b.p ? 1 : 0]); }
    runShot(shot);
    if (G.mode === 'host') pubNow();
  }
  /** anima o lance (todos os aparelhos rodam a mesma física) */
  function runShot(shot) {
    const S = G.S;
    S.phase = 'moving'; S.bih = false;
    if (S.mode === '3ball') S.strokes[S.turn]++;
    G.anim = { t: 0, shot, strike: 1 };                       // taco avançando
    G.ev = newEv(); G.acc = 0;
    sfx('cue', shot.pow);
    G.pendingLaunch = shot;
    renderHUD();
  }
  function physicsFrame(dt) {
    const S = G.S;
    if (G.pendingLaunch) {
      G.anim.strike -= dt / .1;
      if (G.anim.strike > 0) return;
      launch(S, G.pendingLaunch); G.pendingLaunch = null;
    }
    const spd = G.speed || 1;
    G.acc += Math.min(dt, .05) * spd;
    let steps = 0;
    while (G.acc >= DT && steps < 40 * spd) {
      step(S, G.ev); G.acc -= DT; steps++;
      const hs = G.ev.hits; if (hs.length) { hs.forEach(([k, v]) => sfx(k === 'b' ? 'ball' : k === 'c' ? 'cush' : 'pocket', k === 'p' ? 1 : v / 900)); hs.length = 0; }
    }
    rollBalls(S, dt);
    const sinking = S.balls.some(b => b.p && b.sink > 0);
    if (!moving(S) && !sinking && !G.pendingLaunch) { G.acc = 0; shotDone(); }
  }
  /** aba em segundo plano (sem quadros): conclui o lance na hora com a mesma física */
  function bgTick() {
    if (!G || !G.S || !G.cv) return;
    if (performance.now() - G.lastFrame < 600) return;
    const S = G.S; if (S.phase !== 'moving' && !G.pendingLaunch) return;
    if (G.pendingLaunch) { launch(S, G.pendingLaunch); G.pendingLaunch = null; }
    for (let k = 0; k < 480 * 20 && moving(S); k++) step(S, G.ev);
    G.ev.hits.length = 0; S.balls.forEach(b => { b.sink = 0; });
    G.acc = 0; shotDone();
  }
  function shotDone() {
    const S = G.S;
    S.phase = 'settle';
    if (G.mode === 'guest') { renderHUD(); if (G.lastPub && G.lastPub.phase !== 'moving') onPub(G.lastPub); return; }   // o anfitrião decide as regras
    resolve(G.ev);
    S.turnId++;
    if (S.over) { pubNow(); renderHUD(); finish(); return; }
    beginTurn();
  }

  // ======================= REGRAS =======================
  function say(t) { G.S.msg = t; G.S.log.push(t); if (G.S.log.length > 30) G.S.log.shift(); }
  function nextPlayer() { const S = G.S; S.turn = (S.turn + 1) % S.players.length; }
  function respot8() {
    const S = G.S, b8 = S.balls.find(b => b.n === 8);
    b8.p = false; b8.sink = 0; b8.x = FOOT_X; b8.y = H / 2;
    for (let k = 0; k < 40 && !S.balls.every(o => o === b8 || o.p || dist(o, b8) >= 2 * R + .5); k++) b8.x += R / 2;
  }
  function resolve(ev) {
    const S = G.S, p = curP(), team = p.team;
    if (S.mode === '3ball') return resolve3(ev);
    const g = groupOf(team), brk = S.brk;
    S.brk = false; S.kitchen = false;
    const objs = ev.potted.filter(n => n !== 0 && n !== 8);
    objs.forEach(n => { const t = isSolid(n) ? 'solid' : 'stripe'; const owner = S.groups[0] === t ? 0 : S.groups[1] === t ? 1 : -1; S.potted[owner >= 0 ? owner : team].push(n); });
    let foul = '';
    if (ev.cue) foul = 'a branca caiu na caçapa';
    else if (ev.first === null) foul = 'não acertou nenhuma bola';
    else if (!g && ev.first === 8 && !brk) foul = 'acertou a bola 8 primeiro com a mesa aberta';
    else if (g) {
      const hadGroup = S.balls.filter(b => inGroup(b.n, g) && (!b.p || objs.includes(b.n))).length > 0;
      if (hadGroup && !inGroup(ev.first, g)) foul = `acertou primeiro uma bola que não é ${g === 'solid' ? 'lisa' : 'listrada'}`;
      if (!hadGroup && ev.first !== 8) foul = 'precisava acertar a bola 8 primeiro';
    }
    if (!foul && !ev.rail && !ev.potted.length) foul = 'nenhuma bola tocou a tabela depois do choque';
    // bola 8
    if (ev.potted.includes(8)) {
      if (brk) { respot8(); say('A bola 8 caiu na abertura e voltou para a marca.'); }
      else {
        const clearedBefore = g && S.balls.filter(b => inGroup(b.n, g)).every(b => b.p && !objs.includes(b.n));
        const ok = !foul && clearedBefore && (S.called == null || S.called === ev.pocketOf[8]);
        const why = foul ? 'com falta' : !clearedBefore ? 'antes de limpar o grupo' : 'em outra caçapa';
        endGame(ok ? team : 1 - team, ok ? `${p.name} encaçapou a bola 8! 🏆` : `${p.name} encaçapou a 8 ${why}.`);
        return;
      }
    }
    if (foul) {
      say(`Falta de ${p.name}: ${foul}. Bola na mão para o adversário.`);
      nextPlayer(); S.bih = true; return;
    }
    // define grupos (mesa aberta, depois da abertura)
    if (!g && !brk && objs.length) {
      const t = isSolid(objs[0]) ? 'solid' : 'stripe';
      S.groups[team] = t; S.groups[1 - team] = t === 'solid' ? 'stripe' : 'solid';
      say(`${p.name} fica com as ${t === 'solid' ? 'lisas (1–7)' : 'listradas (9–15)'}.`);
      return;                                               // continua jogando
    }
    const mineIn = objs.some(n => (brk && !g) || inGroup(n, groupOf(team)));
    if (mineIn) { say(`${p.name} encaçapou e joga de novo.`); return; }
    say(objs.length ? `${p.name} encaçapou bola do adversário. Passa a vez.` : `${p.name} não encaçapou. Vez de ${S.players[(S.turn + 1) % S.players.length].name}.`);
    nextPlayer();
  }
  function resolve3(ev) {
    const S = G.S, p = curP();
    S.brk = false; S.kitchen = false;
    ev.potted.filter(n => n !== 0).forEach(n => S.potted[p.team].push(n));
    let foul = ev.cue ? 'a branca caiu' : ev.first === null ? 'não acertou nenhuma bola' : '';
    if (foul) { S.strokes[S.turn]++; S.bih = true; S.kitchen = true; say(`Falta (${foul}): +1 tacada para ${p.name}. Bola na mão atrás da linha.`); }
    const left = S.balls.filter(b => b.n !== 0 && !b.p).length;
    if (left === 0) {
      S.done[S.turn] = true;
      say(`${p.name} terminou em ${S.strokes[S.turn]} tacada(s)!`);
      const nx = S.done.findIndex(d => !d);
      if (nx < 0) {
        const team = [0, 1].map(t => S.players.filter(q => q.team === t).reduce((a, q) => a + S.strokes[q.seat], 0));
        if (S.players.length === 2) { const a = S.strokes[0], b = S.strokes[1]; endGame(a === b ? -1 : a < b ? 0 : 1, a === b ? `Empate: ${a} tacadas cada!` : `${S.players[a < b ? 0 : 1].name} venceu com ${Math.min(a, b)} tacadas!`); }
        else endGame(team[0] === team[1] ? -1 : team[0] < team[1] ? 0 : 1, team[0] === team[1] ? `Empate: ${team[0]} x ${team[1]} tacadas.` : `Dupla ${team[0] < team[1] ? 'A' : 'B'} venceu: ${team[0]} x ${team[1]} tacadas!`);
        return;
      }
      // próximo jogador: nova arrumação
      S.turn = nx; S.balls = rack3(); S.bih = true; S.kitchen = true; S.brk = true;
      say(`Vez de ${S.players[nx].name}: encaçape as 3 bolas!`);
      return;
    }
    if (!foul && ev.potted.length) say(`${p.name}: ${S.strokes[S.turn]} tacada(s), faltam ${left}.`);
    else if (!foul) say(`${p.name}: ${S.strokes[S.turn]} tacada(s). Continue.`);
  }
  function endGame(winTeam, text) {
    const S = G.S;
    S.phase = 'over'; S.over = { win: winTeam, text }; say(text);
  }
  function finish() {
    const S = G.S, o = S.over;
    const meTeam = G.mode === 'guest' ? (S.players.find(p => p.uid === (Core.Social.user && Core.Social.user.uid)) || {}).team : S.players.find(p => p.kind === 'human' && !p.uid) ? S.players.find(p => p.kind === 'human' && !p.uid).team : -2;
    const local = G.mode === 'offline' && G.cfg.opp === 'local';
    const won = o.win === meTeam && !local;
    if (won) Core.addStat('sinucaWin');
    Core.snd(o.win === -1 ? 'draw' : won || local ? 'win' : 'lose');
    setTimeout(async () => {
      if (!G || !G.S || G.S.over !== o) return;
      const online = G.mode === 'host' || G.mode === 'guest';
      const winners = o.win >= 0 ? S.players.filter(p => p.team === o.win).map(p => p.name).join(' e ') : '';
      const r = await Core.modal({ title: o.win === -1 ? 'Empate!' : won ? 'Você venceu! 🏆' : local ? `${winners} venceu! 🏆` : meTeam === 0 || meTeam === 1 ? 'Você perdeu' : 'Fim de jogo',
        body: h('div', null, h('p', null, o.text), S.mode === '3ball' ? h('div', { class: 'small muted' }, S.players.map(p => `${p.av} ${p.name}: ${S.strokes[p.seat]} tacadas`).join(' · ')) : null),
        buttons: online ? [{ text: 'Sair da sala', cls: 'primary', value: 'leave' }] : [{ text: 'Menu', cls: 'ghost', value: 'm' }, { text: 'Jogar de novo', cls: 'primary', value: 'r' }], dismiss: false });
      if (!G) return;
      if (r === 'leave') G.P.leave(false); else if (r === 'r') startOffline(); else showSetup();
    }, 900);
  }

  // ======================= IA =======================
  function aiPlan() {
    const S = G.S, team = curP().team, lvl = S.lvl;
    if (S.brk) {
      const apex = S.balls.filter(b => b.n !== 0 && !b.p).sort((a, b) => a.x - b.x)[0];
      const cx = HEAD_X - 6, cy = H / 2 + (Math.random() - .5) * 120;
      const ok = validCue(cx, cy);
      const fx = ok ? cx : S.balls[0].x, fy = ok ? cy : S.balls[0].y;
      const dx = apex.x - fx, dy = apex.y - fy + (Math.random() - .5) * [6, 3, 1][lvl], l = Math.sqrt(dx * dx + dy * dy);
      return { dx: dx / l, dy: dy / l, pow: S.mode === '3ball' ? .55 + Math.random() * .2 : .9 + Math.random() * .1, sx: 0, sy: S.mode === '3ball' ? 0 : -.1, cx: S.bih ? fx : null, cy: S.bih ? fy : null, called: null };
    }
    const cue0 = S.balls.find(b => b.n === 0);
    const targets = legalTargets().map(n => S.balls.find(b => b.n === n)).filter(Boolean);
    const cands = [];
    const clear = (ax, ay, bx, by, ignore, rad) => S.balls.every(o => {
      if (o.p || ignore.includes(o.n)) return true;
      const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey || 1; let t = ((o.x - ax) * ex + (o.y - ay) * ey) / l2; t = Math.max(0, Math.min(1, t));
      const qx = ax + ex * t, qy = ay + ey * t; return (o.x - qx) * (o.x - qx) + (o.y - qy) * (o.y - qy) >= rad * rad;
    });
    const cuePos = S.bih ? null : cue0;
    targets.forEach(t => POCKETS.forEach((P, pi) => {
      const px = P.x + (P.x < 0 ? R : P.x > W ? -R : 0), py = P.y + (P.y < 0 ? R : P.y > H ? -R : 0);
      const tx = px - t.x, ty = py - t.y, tl = Math.sqrt(tx * tx + ty * ty) || 1, ux = tx / tl, uy = ty / tl;
      const gx = t.x - ux * 2 * R, gy = t.y - uy * 2 * R;
      if (!clear(t.x, t.y, px, py, [t.n, 0], 2 * R)) return;
      let cx, cy;
      if (cuePos) { cx = cuePos.x; cy = cuePos.y; }
      else {                                               // bola na mão: coloca a branca atrás da fantasma
        cx = gx - ux * 140; cy = gy - uy * 140;
        if (S.kitchen) cx = Math.min(cx, HEAD_X - R);
        cx = Math.max(R + 2, Math.min(W - R - 2, cx)); cy = Math.max(R + 2, Math.min(H - R - 2, cy));
        if (!validCue(cx, cy)) return;
      }
      const ax = gx - cx, ay = gy - cy, al = Math.sqrt(ax * ax + ay * ay) || 1, dx = ax / al, dy = ay / al;
      const cut = dx * ux + dy * uy; if (cut < 0.25) return;
      if (!clear(cx, cy, gx, gy, [t.n, 0], 2 * R - 1)) return;
      const score = cut * 2 - (al + tl) / 900;
      cands.push({ t: t.n, pi, dx, dy, cx: cuePos ? null : cx, cy: cuePos ? null : cy, score, dist: al + tl / Math.max(.3, cut) });
    }));
    cands.sort((a, b) => b.score - a.score);
    let best = null, bestV = -1e9;
    const tryShots = cands.slice(0, lvl >= 2 ? 7 : 4);
    for (const c of tryShots) for (const pow of [Math.min(1, .28 + c.dist / 1500), Math.min(1, .45 + c.dist / 1300), .85]) {
      const shot = { dx: c.dx, dy: c.dy, pow, sx: 0, sy: 0, cx: c.cx, cy: c.cy, called: c.t === 8 ? c.pi : null };
      const r = simulate({ balls: S.balls.map(b => Object.assign({}, b, (c.cx != null && b.n === 0) ? { x: c.cx, y: c.cy, p: false } : {})) }, shot);
      const v = evalOutcome(r, team, shot);
      if (v > bestV) { bestV = v; best = shot; }
    }
    if (!best || bestV < 0) {                               // jogada de segurança: toca na bola legal mais próxima
      const cue = S.bih ? { x: S.kitchen ? HEAD_X - 40 : W / 2, y: H / 2 } : cue0;
      const tg = targets.slice().sort((a, b) => dist(a, cue) - dist(b, cue))[0];
      if (tg) { const d = dist(tg, cue) || 1; best = { dx: (tg.x - cue.x) / d, dy: (tg.y - cue.y) / d, pow: .4, sx: 0, sy: 0, cx: S.bih ? cue.x : null, cy: S.bih ? cue.y : null, called: tg.n === 8 ? 0 : null }; }
      else best = { dx: -1, dy: 0, pow: .5, sx: 0, sy: 0, cx: null, cy: null, called: null };
      if (S.bih && !validCue(best.cx, best.cy)) { best.cx = HEAD_X - 60; best.cy = H / 2 + 40; }
    }
    // erro humano conforme o nível
    const err = [0.035, 0.016, 0.006][lvl] * (Math.random() * 2 - 1);
    const ex = best.dx - best.dy * err, ey = best.dy + best.dx * err, el = Math.sqrt(ex * ex + ey * ey);
    best.dx = ex / el; best.dy = ey / el;
    return best;
  }
  function evalOutcome(r, team, shot) {
    const S = G.S, ev = r.ev, g = S.groups[team];
    let v = 0;
    if (ev.cue || ev.first === null) return -50;
    if (S.mode === '3ball') return ev.potted.filter(n => n !== 0).length * 20;
    if (ev.potted.includes(8)) {
      const cleared = g && S.balls.filter(b => inGroup(b.n, g)).every(b => b.p);
      return cleared && ev.pocketOf[8] === shot.called && !ev.cue ? 1000 : -1000;
    }
    const legalFirst = g ? (remaining(team) ? inGroup(ev.first, g) : ev.first === 8) : ev.first !== 8;
    if (!legalFirst) return -40;
    ev.potted.forEach(n => { v += !g ? 15 : inGroup(n, g) ? 15 : -8; });
    if (!ev.rail && !ev.potted.length) v -= 30;
    return v;
  }
  async function aiTurn(tok) {
    await sleep(500);
    if (!G || G.tok !== tok || G.S.phase !== 'aim') return;
    const shot = aiPlan();
    if (shot.cx != null) { const cue = G.S.balls.find(b => b.n === 0); cue.x = shot.cx; cue.y = shot.cy; }
    // gira a mira suavemente até o alvo e puxa o taco (animação como a de um jogador)
    const a0 = Math.atan2(G.aim.dy, G.aim.dx); let a1 = Math.atan2(shot.dy, shot.dx); while (a1 - a0 > Math.PI) a1 -= TAU; while (a1 - a0 < -Math.PI) a1 += TAU;
    // animação por quadros que sempre termina (mesmo com a aba em segundo plano)
    const tween = (dur, fn) => new Promise(res => {
      const T = performance.now(); let done = false;
      const end = () => { if (!done) { done = true; if (G && G.tok === tok) fn(1); res(); } };
      const f = () => { if (done) return; if (!G || G.tok !== tok) { done = true; return res(); } const k = Math.min(1, (performance.now() - T) / dur); fn(k); if (k < 1) requestAnimationFrame(f); else end(); };
      f(); setTimeout(end, dur + 250);
    });
    await tween(700, k => { const e = k * k * (3 - 2 * k), a = a0 + (a1 - a0) * e; G.aim = { dx: Math.cos(a), dy: Math.sin(a) }; sendAim(); });
    if (!G || G.tok !== tok) return;
    G.aim = { dx: shot.dx, dy: shot.dy }; G.S.called = shot.called;
    await tween(450, k => { G.power = shot.pow * k; sendAim(); });
    await sleep(150);
    if (!G || G.tok !== tok || G.S.phase !== 'aim') return;
    G.power = 0;
    takeShot(shot);
  }

  // ======================= INTERFACE =======================
  function buildUI() {
    G.box.innerHTML = '';
    G.hud = h('div', { class: 'sn-hud' });
    G.cv = h('canvas', { class: 'sn-cv' });
    G.msgEl = h('div', { class: 'sn-msg' });
    G.power = 0; G.aim = G.aim || { dx: 1, dy: 0 }; G.spin = G.spin || { x: 0, y: 0 };
    const pw = h('div', { class: 'sn-pow' }, h('div', { class: 'sn-pow-track' }, h('i', { class: 'sn-pow-fill' }), h('b', { class: 'sn-pow-cue' })), h('small', null, 'FORÇA'));
    G.powEl = pw;
    G.spinBtn = h('button', { class: 'sn-spin', title: 'Efeito', onclick: openSpin }, h('i'));
    const fine = (d, t) => {
      const b = h('button', { class: 'sn-fine', title: 'Ajuste fino da mira' }, t);
      let iv = 0, n = 0;
      const stop = () => { clearInterval(iv); iv = 0; };
      b.addEventListener('pointerdown', e => { e.preventDefault(); rotAim(d); n = 0; stop(); iv = setInterval(() => { n++; rotAim(d * (n > 12 ? 4 : 1)); }, 70); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, stop));
      return b;
    };
    G.stage = h('div', { class: 'sn-stage' }, G.cv, pw, G.spinBtn, h('div', { class: 'sn-fines' }, fine(-1, '◀'), fine(1, '▶')), G.msgEl);
    G.box.append(G.hud, G.stage,
      h('div', { class: 'row', style: { justifyContent: 'center', gap: '8px' } },
        h('button', { class: 'btn sm', onclick: showRules }, '📖 Regras'),
        G.mode === 'host' || G.mode === 'guest' ? h('button', { class: 'btn sm danger', onclick: () => G.P.leave(true) }, '⎋ Sair') : h('button', { class: 'btn sm', onclick: showSetup }, '⚙ Novo jogo')));
    bindInput(); layout(); requestAnimationFrame(() => { if (G && G.cv) { layout(); fitScroll(); } });
    cancelAnimationFrame(G.raf); G.lastT = 0;
    clearInterval(G.bgT); G.bgT = setInterval(bgTick, 400); G.lastFrame = performance.now();
    const loop = t => { if (!G || !G.cv) return; G.raf = requestAnimationFrame(loop); G.lastFrame = performance.now(); const dt = G.lastT ? Math.min(.05, (t - G.lastT) / 1000) : 0; G.lastT = t; if (G.S && (G.S.phase === 'moving' || G.pendingLaunch)) physicsFrame(dt); else if (G.S) rollBalls(G.S, dt); draw(dt); };
    G.raf = requestAnimationFrame(loop);
  }
  function rotAim(d) { if (!myTurn()) return; const a = Math.atan2(G.aim.dy, G.aim.dx) + d * 0.0026; G.aim = { dx: Math.cos(a), dy: Math.sin(a) }; sendAim(); }
  /** celular/tablet pequeno: mesa maior (largura toda, moldura fina, controles por cima da moldura) */
  function isCompact() {
    const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    return window.innerWidth < 600 || (coarse && Math.min(window.innerWidth, window.innerHeight) < 620);
  }
  function layout() {
    const compact = isCompact(), VF = compact ? 38 : FR;
    G.compact = compact; G.vf = VF;
    G.stage.classList.toggle('compact', compact);
    const avail = (G.stage.clientWidth || G.box.clientWidth || window.innerWidth) - (compact ? 0 : 48);
    const cw = Math.max(200, Math.min(avail, 1100));
    const vertical = window.innerHeight > window.innerWidth * 1.1 && cw < 700;
    G.vertical = vertical;
    const TW = W + 2 * VF, TH = H + 2 * VF;
    const cssW = cw, cssH = vertical ? cw * TW / TH : cw * TH / TW;
    const topH = (document.querySelector('.topbar') || {}).offsetHeight || 56;
    const maxH = compact
      ? window.innerHeight - topH - (vertical ? (G.hud ? G.hud.offsetHeight : 60) + 14 : 8)   // usa a tela toda
      : window.innerHeight * (vertical ? .74 : .72);
    const k = cssH > maxH ? Math.max(.4, maxH / cssH) : 1;
    const w2 = cssW * k, h2 = cssH * k, dpr = Math.min(2, window.devicePixelRatio || 1);
    G.cv.style.width = w2 + 'px'; G.cv.style.height = h2 + 'px'; G.cv.width = Math.round(w2 * dpr); G.cv.height = Math.round(h2 * dpr);
    G.s = vertical ? w2 / TH : w2 / TW; G.dpr = dpr;
    G.stage.classList.toggle('vert', vertical);
    G.stage.style.setProperty('--frame', (VF * G.s) + 'px');
    G.tableImg = null;
  }
  /** no celular deitado, rola a página para a mesa ocupar a tela */
  function fitScroll() {
    if (!G || !G.compact || G.vertical || !G.stage) return;
    const topH = (document.querySelector('.topbar') || {}).offsetHeight || 56;
    const y = G.stage.getBoundingClientRect().top + window.scrollY - topH - 4;
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  }
  function setT(ctx) {
    const s = G.s * G.dpr, VF = G.vf || FR;
    if (G.vertical) ctx.setTransform(0, s, -s, 0, (H + VF) * s, VF * s);
    else ctx.setTransform(s, 0, 0, s, VF * s, VF * s);
  }
  function toWorld(e) {
    const r = G.cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, s = G.s, VF = G.vf || FR;
    return G.vertical ? { x: py / s - VF, y: H + VF - px / s } : { x: px / s - VF, y: py / s - VF };
  }

  // ----- mesa desenhada uma vez (madeira, feltro, diamantes, caçapas) -----
  function tableImage() {
    if (G.tableImg) return G.tableImg;
    const q = G.s * G.dpr, TW = W + 2 * FR, TH = H + 2 * FR;
    const c = document.createElement('canvas'); c.width = Math.ceil(TW * q); c.height = Math.ceil(TH * q);
    const x = c.getContext('2d'); x.scale(q, q); x.translate(FR, FR);
    const [felt, felt2] = TABLES[G.S.table] || TABLES.verde;
    // moldura de madeira
    const wood = x.createLinearGradient(0, -FR, 0, H + FR); wood.addColorStop(0, '#6b3d1d'); wood.addColorStop(.5, '#4a2812'); wood.addColorStop(1, '#6b3d1d');
    rr(x, -FR, -FR, TW, TH, 26); x.fillStyle = wood; x.fill();
    x.save(); rr(x, -FR, -FR, TW, TH, 26); x.clip();
    for (let i = 0; i < 140; i++) { x.strokeStyle = `rgba(${Math.random() < .5 ? '255,220,170' : '30,12,4'},${.04 + Math.random() * .05})`; x.lineWidth = .6 + Math.random() * 1.4; x.beginPath(); const yy = -FR + Math.random() * TH; x.moveTo(-FR, yy); x.bezierCurveTo(TW * .3 - FR, yy + (Math.random() - .5) * 14, TW * .7 - FR, yy + (Math.random() - .5) * 14, TW - FR, yy + (Math.random() - .5) * 8); x.stroke(); }
    x.restore();
    x.strokeStyle = 'rgba(255,230,190,.25)'; x.lineWidth = 2; rr(x, -FR + 3, -FR + 3, TW - 6, TH - 6, 24); x.stroke();
    // tabelas (borracha forrada)
    const RB = 20;
    x.fillStyle = felt2; x.fillRect(-RB, -RB, W + 2 * RB, H + 2 * RB);
    const bev = x.createLinearGradient(0, -RB, 0, 0); bev.addColorStop(0, 'rgba(0,0,0,.35)'); bev.addColorStop(1, 'rgba(255,255,255,.12)');
    x.fillStyle = bev; x.fillRect(-RB, -RB, W + 2 * RB, RB);
    // feltro
    const fg = x.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * .62); fg.addColorStop(0, shade(felt, 18)); fg.addColorStop(1, shade(felt, -12));
    x.fillStyle = fg; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 9000; i++) { x.fillStyle = Math.random() < .5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)'; x.fillRect(Math.random() * W, Math.random() * H, .9, .9); }
    // sombra interna das tabelas
    const sh = (x0, y0, x1, y1) => { const gr = x.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(0,0,0,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); return gr; };
    x.fillStyle = sh(0, 0, 0, 14); x.fillRect(0, 0, W, 14); x.fillStyle = sh(0, H, 0, H - 14); x.fillRect(0, H - 14, W, 14);
    x.fillStyle = sh(0, 0, 14, 0); x.fillRect(0, 0, 14, H); x.fillStyle = sh(W, 0, W - 14, 0); x.fillRect(W - 14, 0, 14, H);
    // linha de saída e marcas
    x.strokeStyle = 'rgba(255,255,255,.16)'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(HEAD_X, 0); x.lineTo(HEAD_X, H); x.stroke();
    x.fillStyle = 'rgba(255,255,255,.35)'; [[HEAD_X, H / 2], [FOOT_X, H / 2]].forEach(([a, b]) => { x.beginPath(); x.arc(a, b, 2.4, 0, TAU); x.fill(); });
    // diamantes
    x.fillStyle = '#f4e6c8';
    for (let i = 1; i < 8; i++) if (i !== 4) { const dx = W * i / 8; dia(x, dx, -RB - 15); dia(x, dx, H + RB + 15); }
    for (let i = 1; i < 4; i++) { const dy = H * i / 4; dia(x, -RB - 15, dy); dia(x, W + RB + 15, dy); }
    // caçapas
    POCKETS.forEach(P => {
      const rim = x.createRadialGradient(P.x, P.y, P.r * .6, P.x, P.y, P.r + 9); rim.addColorStop(0, '#2b2b2b'); rim.addColorStop(.7, '#111'); rim.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = rim; x.beginPath(); x.arc(P.x, P.y, P.r + 9, 0, TAU); x.fill();
      const hole = x.createRadialGradient(P.x - 4, P.y - 4, 2, P.x, P.y, P.r + 2); hole.addColorStop(0, '#000'); hole.addColorStop(1, '#1c1c1c');
      x.fillStyle = hole; x.beginPath(); x.arc(P.x, P.y, P.r + 1, 0, TAU); x.fill();
    });
    G.tableImg = c; return c;
  }
  function rr(x, a, b, w, hh, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + hh, r); x.arcTo(a + w, b + hh, a, b + hh, r); x.arcTo(a, b + hh, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  function dia(x, a, b) { x.beginPath(); x.moveTo(a, b - 5); x.lineTo(a + 3.5, b); x.lineTo(a, b + 5); x.lineTo(a - 3.5, b); x.closePath(); x.fill(); }
  function shade(hex, p) { const n = parseInt(hex.slice(1), 16); const f = v => Math.max(0, Math.min(255, v + p)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }

  // ----- bolas: esfera 3D que rola (número e faixa giram com o movimento) -----
  function rot(v, ax, ay, ang) {                          // gira v em torno do eixo (ax, ay, 0)
    const c = Math.cos(ang), s = Math.sin(ang), dot = v[0] * ax + v[1] * ay;
    return [v[0] * c + (ay * v[2]) * s + ax * dot * (1 - c), v[1] * c + (-ax * v[2]) * s + ay * dot * (1 - c), v[2] * c + (ax * v[1] - ay * v[0]) * s];
  }
  function rollBalls(S, dt) {
    S.balls.forEach(b => {
      if (b.p) { if (b.sink > 0) b.sink = Math.max(0, b.sink - dt / .28); return; }
      const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy); if (sp < 1) return;
      const ang = sp * dt / R, ax = -b.vy / sp, ay = b.vx / sp;
      b.nv = rot(b.nv, ax, ay, ang); b.qv = rot(b.qv, ax, ay, ang);
    });
  }
  function drawBall(x, b, px, py, r) {
    const n = b.n, col = colorOf(n);
    x.save();
    x.beginPath(); x.arc(px, py, r, 0, TAU); x.clip();
    x.fillStyle = n === 0 ? '#f8f6ef' : isStripe(n) ? '#f8f6ef' : col; x.fillRect(px - r, py - r, 2 * r, 2 * r);
    if (isStripe(n)) {
      // faixa colorida: pinta tudo e devolve as duas "calotas" brancas
      x.fillStyle = col; x.fillRect(px - r, py - r, 2 * r, 2 * r);
      [1, -1].forEach(sgn => cap(x, px, py, r, b.qv[0] * sgn, b.qv[1] * sgn, b.qv[2] * sgn, col));
    }
    if (n !== 0) {
      const v = b.nv;
      [1, -1].forEach(sgn => {
        const vx = v[0] * sgn, vy = v[1] * sgn, vz = v[2] * sgn; if (vz <= 0.05 || (sgn < 0 && !isStripe(n))) return;
        x.save(); x.translate(px + vx * r * .97, py + vy * r * .97); x.rotate(Math.atan2(vy, vx)); x.scale(Math.max(.08, vz), 1);
        x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, r * .46, 0, TAU); x.fill();
        x.rotate(Math.PI / 2); x.fillStyle = '#111'; x.font = `700 ${r * .58}px Outfit, Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 0, r * .03);
        x.restore();
      });
    } else {
      // bolinha vermelha de referência na branca (mostra a rotação)
      const v = b.nv; if (v[2] > .1) { x.fillStyle = 'rgba(200,40,40,.85)'; x.beginPath(); x.ellipse(px + v[0] * r * .9, py + v[1] * r * .9, r * .14, r * .14 * Math.max(.2, v[2]), Math.atan2(v[1], v[0]), 0, TAU); x.fill(); }
    }
    x.restore();
    // brilho e sombra de esfera
    const g1 = x.createRadialGradient(px - r * .38, py - r * .42, r * .05, px, py, r * 1.05);
    g1.addColorStop(0, 'rgba(255,255,255,.75)'); g1.addColorStop(.18, 'rgba(255,255,255,.18)'); g1.addColorStop(.55, 'rgba(255,255,255,0)'); g1.addColorStop(1, 'rgba(0,0,0,.42)');
    x.fillStyle = g1; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill();
  }
  function cap(x, px, py, r, qx, qy, qz, col) {
    const K = .45, rho = Math.sqrt(1 - K * K), qh = Math.sqrt(qx * qx + qy * qy);
    const ang = qh > 1e-4 ? Math.atan2(qy, qx) : 0;
    x.save(); x.translate(px, py); x.rotate(ang);
    const u0 = K * qh * r, uLine = qh > 1e-4 ? r * K / qh : 1e9;
    x.fillStyle = '#f8f6ef';
    if (uLine < r) x.fillRect(uLine, -r, r * 2, r * 2);
    if (qz >= 0) { x.beginPath(); x.ellipse(u0, 0, Math.max(.01, rho * qz * r), rho * r, 0, 0, TAU); x.fill(); }
    else if (uLine < r) { x.fillStyle = col; x.beginPath(); x.ellipse(u0, 0, Math.max(.01, rho * -qz * r), rho * r, 0, 0, TAU); x.fill(); }
    x.restore();
  }
  function shadow(x, px, py, r) {
    const g = x.createRadialGradient(px + r * .25, py + r * .35, r * .2, px + r * .25, py + r * .35, r * 1.35);
    g.addColorStop(0, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.beginPath(); x.arc(px + r * .25, py + r * .35, r * 1.35, 0, TAU); x.fill();
  }

  // ----- quadro -----
  function draw() {
    const S = G.S, cv = G.cv; if (!S || !cv) return;
    const x = cv.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height);
    setT(x);
    x.drawImage(tableImage(), -FR, -FR, W + 2 * FR, H + 2 * FR);
    const live = S.balls.filter(b => !b.p);
    live.forEach(b => shadow(x, b.x, b.y, R));
    // bolas caindo nas caçapas
    S.balls.forEach(b => {
      if (!b.p || !(b.sink > 0)) return;
      const P = POCKETS[b.pk], k = b.sink;
      const px = P.x + (b.x - P.x) * k * .6, py = P.y + (b.y - P.y) * k * .6;
      x.globalAlpha = Math.min(1, k * 1.4); drawBall(x, b, px, py, R * (.55 + .45 * k)); x.globalAlpha = 1;
    });
    live.forEach(b => drawBall(x, b, b.x, b.y, R));
    // caçapa cantada
    if (S.phase === 'aim' && S.mode === '8ball' && onEight(curP().team)) {
      POCKETS.forEach((P, i) => { x.strokeStyle = i === S.called ? '#ffd166' : 'rgba(255,255,255,.35)'; x.lineWidth = i === S.called ? 4 : 2; x.setLineDash(i === S.called ? [] : [5, 5]); x.beginPath(); x.arc(P.x, P.y, P.r + 6, 0, TAU); x.stroke(); });
      x.setLineDash([]);
    }
    // bola na mão
    const cue = S.balls.find(b => b.n === 0);
    if (S.phase === 'aim' && S.bih && !cue.p) {
      x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 2; x.setLineDash([4, 4]); x.beginPath(); x.arc(cue.x, cue.y, R + 7, 0, TAU); x.stroke(); x.setLineDash([]);
      if (S.kitchen) { x.fillStyle = 'rgba(255,255,255,.05)'; x.fillRect(0, 0, HEAD_X, H); }
    }
    // mira e taco
    const aim = remoteAim() || (S.phase === 'aim' ? { dx: G.aim.dx, dy: G.aim.dy, pow: G.power } : null);
    if (aim && !cue.p) { guide(x, cue, aim); cueStick(x, cue, aim.dx, aim.dy, aim.pow); }
    if (G.pendingLaunch && G.anim) cueStick(x, cue, G.anim.shot.dx, G.anim.shot.dy, Math.max(0, G.anim.strike) * G.anim.shot.pow);
  }
  function remoteAim() {
    const S = G.S; if (S.phase !== 'aim' || myTurn() || !G.rAim) return null;
    return G.rAim;
  }
  /** linha de mira com bola-fantasma (estilo 8 Ball Pool) */
  function guide(x, cue, aim) {
    const S = G.S, dx = aim.dx, dy = aim.dy;
    let tMin = 2000, hit = null;
    S.balls.forEach(o => {
      if (o.p || o.n === 0) return;
      const fx = o.x - cue.x, fy = o.y - cue.y, t = fx * dx + fy * dy; if (t <= 0) return;
      const d2 = fx * fx + fy * fy - t * t, rr2 = 4 * R * R; if (d2 > rr2) return;
      const tt = t - Math.sqrt(rr2 - d2); if (tt < tMin) { tMin = tt; hit = o; }
    });
    // até a tabela
    const tw = Math.min(dx > 0 ? (W - R - cue.x) / dx : dx < 0 ? (R - cue.x) / dx : 1e9, dy > 0 ? (H - R - cue.y) / dy : dy < 0 ? (R - cue.y) / dy : 1e9);
    const T = Math.min(tMin, tw), gx = cue.x + dx * T, gy = cue.y + dy * T;
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(cue.x + dx * R, cue.y + dy * R); x.lineTo(gx, gy); x.stroke();
    x.beginPath(); x.arc(gx, gy, R, 0, TAU); x.stroke();
    if (hit) {
      const nx = (hit.x - gx) / (2 * R), ny = (hit.y - gy) / (2 * R), legal = legalTargets().includes(hit.n);
      const L = 60 + 90 * Math.max(0, nx * dx + ny * dy);
      x.strokeStyle = legal ? 'rgba(255,255,255,.9)' : 'rgba(255,90,90,.9)'; x.lineWidth = 2;
      x.beginPath(); x.moveTo(hit.x, hit.y); x.lineTo(hit.x + nx * L, hit.y + ny * L); x.stroke();
      if (!legal) { x.beginPath(); x.moveTo(gx - 6, gy - 6); x.lineTo(gx + 6, gy + 6); x.moveTo(gx + 6, gy - 6); x.lineTo(gx - 6, gy + 6); x.stroke(); }
      let tx = -ny, ty = nx; if (tx * dx + ty * dy < 0) { tx = -tx; ty = -ty; }
      const L2 = 40 + 60 * (1 - Math.abs(nx * dx + ny * dy));
      x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(gx, gy); x.lineTo(gx + tx * L2, gy + ty * L2); x.stroke();
      if (S.mode === '8ball' && hit.n === 8 && onEight(curP().team) && myTurn() && G.autoCall !== false) {
        // canta automaticamente a caçapa para onde a 8 vai (dá para trocar tocando em outra)
        let bp = null, bd = 1e9; POCKETS.forEach((P, i) => { const vx = P.x - hit.x, vy = P.y - hit.y, l = Math.sqrt(vx * vx + vy * vy), c = (vx * nx + vy * ny) / l; const sc = (1 - c) * 1000 + l * .1; if (c > .8 && sc < bd) { bd = sc; bp = i; } });
        if (bp != null && !G.manualCall) S.called = bp;
      }
    }
  }
  function cueStick(x, cue, dx, dy, pow) {
    const back = R + 5 + pow * 95, len = 470;
    const sx = cue.x - dx * back, sy = cue.y - dy * back, ex = cue.x - dx * (back + len), ey = cue.y - dy * (back + len);
    const nx = -dy, ny = dx;
    x.save();
    x.globalAlpha = .35; x.strokeStyle = '#000'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(sx + 6, sy + 8); x.lineTo(ex + 6, ey + 8); x.stroke(); x.globalAlpha = 1;
    const w0 = 2.6, w1 = 6.2;
    const gr = x.createLinearGradient(sx, sy, ex, ey); gr.addColorStop(0, '#f4ead2'); gr.addColorStop(.04, '#f4ead2'); gr.addColorStop(.05, '#d9a55a'); gr.addColorStop(.62, '#b37a3a'); gr.addColorStop(.64, '#2b1a10'); gr.addColorStop(.7, '#c89b55'); gr.addColorStop(.72, '#2b1a10'); gr.addColorStop(1, '#1a0f08');
    x.fillStyle = gr; x.beginPath(); x.moveTo(sx + nx * w0, sy + ny * w0); x.lineTo(ex + nx * w1, ey + ny * w1); x.lineTo(ex - nx * w1, ey - ny * w1); x.lineTo(sx - nx * w0, sy - ny * w0); x.closePath(); x.fill();
    x.fillStyle = '#3b74e0'; x.beginPath(); x.arc(sx, sy, w0 + .2, 0, TAU); x.fill();
    x.restore();
  }

  // ----- placar -----
  function renderHUD() {
    const S = G.S; if (!S || !G.hud) return;
    G.hud.innerHTML = '';
    const team = t => h('div', { class: 'sn-team' + (curP().team === t && !S.over ? ' on' : '') },
      S.players.filter(p => p.team === t).map(p => h('div', { class: 'sn-pl' + (S.turn === p.seat && !S.over ? ' turn' : '') }, h('span', { class: 'av' }, p.av), h('b', null, p.name), S.mode === '3ball' ? h('i', { class: 'sn-str' }, S.strokes[p.seat] + (S.done[p.seat] ? ' ✓' : '')) : null)),
      S.mode === '8ball' ? h('div', { class: 'sn-grp' }, groupIcons(t)) : null);
    G.hud.append(team(0), h('div', { class: 'sn-vs' }, S.mode === '3ball' ? '🔺' : 'VS'), team(1));
    G.msgEl.textContent = S.msg || ''; G.msgEl.classList.remove('pop'); void G.msgEl.offsetWidth; G.msgEl.classList.add('pop');
    G.stage.classList.toggle('mine', myTurn());
    updSpin();
  }
  function groupIcons(t) {
    const S = G.S, g = S.groups[t];
    if (!g) return h('small', { class: 'muted' }, S.mode === '8ball' ? 'mesa aberta' : '');
    const nums = g === 'solid' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
    return nums.map(n => { const b = S.balls.find(x => x.n === n), gone = !b || b.p; return h('span', { class: 'mb' + (gone ? ' gone' : '') + (isStripe(n) ? ' st' : ''), style: '--c:' + colorOf(n) }, n); }).concat(onEight(t) ? [h('span', { class: 'mb e8', style: '--c:#141414' }, 8)] : []);
  }

  // ----- entrada: mira, bola na mão, força, efeito -----
  function bindInput() {
    const cv = G.cv;
    cv.addEventListener('pointerdown', e => {
      if (!myTurn()) return;
      const p = toWorld(e), S = G.S, cue = S.balls.find(b => b.n === 0);
      actx();
      if (S.mode === '8ball' && onEight(curP().team)) {
        const pk = POCKETS.findIndex(P => (P.x - p.x) * (P.x - p.x) + (P.y - p.y) * (P.y - p.y) < 45 * 45);
        if (pk >= 0) { S.called = pk; G.manualCall = true; Core.snd('select'); return; }
      }
      if (S.bih && (cue.x - p.x) * (cue.x - p.x) + (cue.y - p.y) * (cue.y - p.y) < (R * 3) * (R * 3)) { G.drag = 'cue'; cv.setPointerCapture(e.pointerId); return; }
      G.drag = 'aim'; cv.setPointerCapture(e.pointerId); aimAt(p);
    });
    cv.addEventListener('pointermove', e => {
      if (!G.drag || !myTurn()) return;
      const p = toWorld(e), S = G.S, cue = S.balls.find(b => b.n === 0);
      if (G.drag === 'cue') { if (validCue(p.x, p.y)) { cue.x = p.x; cue.y = p.y; sendAim(); } }
      else aimAt(p);
    });
    const up = () => { G.drag = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    // força: arrastar para baixo puxa o taco; soltar dá a tacada
    const tr = G.powEl.querySelector('.sn-pow-track');
    const setPow = e => { const r = tr.getBoundingClientRect(); G.power = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)); updPow(); sendAim(); };
    tr.addEventListener('pointerdown', e => { if (!myTurn()) return; actx(); G.powDrag = true; tr.setPointerCapture(e.pointerId); setPow(e); });
    tr.addEventListener('pointermove', e => { if (G.powDrag) setPow(e); });
    const rel = () => {
      if (!G.powDrag) return; G.powDrag = false;
      const pw = G.power; G.power = 0; updPow();
      if (pw < .03 || !myTurn()) return;
      const S = G.S, cue = S.balls.find(b => b.n === 0);
      if (S.mode === '8ball' && onEight(curP().team) && S.called == null) { Core.toast('Toque numa caçapa para cantar a bola 8'); return; }
      const shot = { dx: G.aim.dx, dy: G.aim.dy, pow: pw, sx: G.spin.x, sy: -G.spin.y, cx: S.bih ? cue.x : null, cy: S.bih ? cue.y : null, called: S.mode === '8ball' && onEight(curP().team) ? S.called : null };
      G.manualCall = false;
      if (G.mode === 'guest') { G.P.send({ type: 'shot', a: G.S.turnId, s: encShot(shot) }); G.waitHost = true; Core.toast('Tacada enviada…', 900); }
      else takeShot(shot);
    };
    tr.addEventListener('pointerup', rel); tr.addEventListener('pointercancel', rel);
  }
  function updPow() { const f = G.powEl.querySelector('.sn-pow-fill'), c = G.powEl.querySelector('.sn-pow-cue'); f.style.height = (G.power * 100) + '%'; c.style.top = (G.power * 100) + '%'; }
  function aimAt(p) {
    const cue = G.S.balls.find(b => b.n === 0), dx = p.x - cue.x, dy = p.y - cue.y, l = Math.sqrt(dx * dx + dy * dy);
    if (l < 3) return; G.aim = { dx: dx / l, dy: dy / l }; sendAim();
  }
  function openSpin() {
    if (!myTurn()) return;
    const pad = h('div', { class: 'sn-spinpad' }, h('i', { class: 'dot' }));
    const put = () => { pad.querySelector('.dot').style.left = (50 + G.spin.x * 38) + '%'; pad.querySelector('.dot').style.top = (50 + G.spin.y * 38) + '%'; };
    pad.addEventListener('pointerdown', e => {
      const r = pad.getBoundingClientRect(), mv = ev => { let sx = ((ev.clientX - r.left) / r.width - .5) / .38, sy = ((ev.clientY - r.top) / r.height - .5) / .38; const l = Math.sqrt(sx * sx + sy * sy); if (l > 1) { sx /= l; sy /= l; } G.spin = { x: sx, y: sy }; put(); updSpin(); };
      mv(e); pad.setPointerCapture(e.pointerId); pad.onpointermove = mv; pad.onpointerup = () => { pad.onpointermove = null; };
    });
    put();
    Core.modal({ title: 'Efeito na branca', body: h('div', { class: 'center' }, pad, h('div', { class: 'small muted', style: { marginTop: '8px' } }, 'Por cima: a branca segue · por baixo: volta · lados: muda o ângulo na tabela.')), buttons: [{ text: 'Sem efeito', cls: 'ghost', value: 'z' }, { text: 'Pronto', cls: 'primary', value: 1 }] })
      .then(v => { if (v === 'z') { G.spin = { x: 0, y: 0 }; updSpin(); } });
  }
  function updSpin() { const d = G.spinBtn && G.spinBtn.querySelector('i'); if (d) { d.style.left = (50 + G.spin.x * 34) + '%'; d.style.top = (50 + G.spin.y * 34) + '%'; } }

  // ======================= ONLINE =======================
  let aimT = 0;
  function sendAim() {
    if (G.mode !== 'host' && G.mode !== 'guest') return;
    const now = Date.now(); if (now - aimT < 150) { clearTimeout(G.aimLate); G.aimLate = setTimeout(sendAim, 160); return; } aimT = now;
    if (G.mode === 'host') { pubSchedule(); return; }
    if (!G.S || G.S.phase !== 'aim') return;
    const cue = G.S.balls.find(b => b.n === 0);
    G.P.send({ type: 'aim', a: G.S.turnId, s: [G.aim.dx.toFixed(4), G.aim.dy.toFixed(4), G.power.toFixed(3), cue.x.toFixed(1), cue.y.toFixed(1)].join(',') });
  }
  function pubObj() {
    const S = G.S, cue = S.balls.find(b => b.n === 0);
    return {
      mode: S.mode, table: S.table, turn: S.turn, turnId: S.turnId, phase: S.phase === 'settle' ? 'moving' : S.phase, groups: S.groups.map(g => g || ''), bih: S.bih ? 1 : 0, kitchen: S.kitchen ? 1 : 0, brk: S.brk ? 1 : 0,
      called: S.called == null ? -1 : S.called, msg: S.msg, strokes: S.strokes, done: S.done.map(d => (d ? 1 : 0)), over: S.over || null, shotId: S.shotId,
      balls: (S.phase === 'moving' && G.startBalls ? G.startBalls : S.balls.map(b => [b.n, b.x, b.y, b.p ? 1 : 0])),
      shot: S.phase === 'moving' && S.lastShot ? encShot(S.lastShot) : '',
      aim: S.phase === 'aim' ? (curP().uid ? (G.rAimStr || '') : [G.aim.dx.toFixed(4), G.aim.dy.toFixed(4), G.power.toFixed(3), cue.x.toFixed(1), cue.y.toFixed(1)].join(',')) : '',
      players: S.players.map(p => ({ n: p.name, e: p.av, t: p.team, u: p.uid || '', k: p.kind }))
    };
  }
  const pubNow = () => (G.mode === 'host' ? G.P.publishNow(pubObj()) : Promise.resolve());
  const pubSchedule = () => { if (G.mode === 'host') G.P.publish(pubObj); };
  async function hostStart({ uids, players, me }) {
    G.mode = 'host'; G.tok = {};
    const four = uids.length >= 2 || G.cfg.fmt === '2x2', ai = shuffle(PERS), seats = [];
    seats.push({ name: me.name, av: me.avatar, kind: 'human', uid: '' });
    uids.forEach(u => seats.push({ name: players[u].name, av: players[u].avatar, kind: 'remote', uid: u }));
    while (seats.length < (four ? 4 : 2)) { const p = ai.pop(); seats.push({ name: p.n, av: p.e, kind: 'ai', uid: '' }); }
    // duplas: anfitrião + 1º amigo na dupla A quando houver 3+ humanos
    const ps = seats.map((p, i) => Object.assign(p, { team: i % 2, seat: i }));
    G.S = newState(G.cfg, ps);
    buildUI();
    if (!(await G.P.begin(pubObj()))) { G.P.leave(false); return; }
    beginTurn();
  }
  function guestStart() { G.mode = 'guest'; G.S = null; G.box.innerHTML = ''; G.box.append(h('div', { class: 'muted center', style: { padding: '30px' } }, 'Conectando à mesa…')); }
  function onPub(pub) {
    if (!G || G.mode !== 'guest') return;
    G.lastPub = pub;
    const fresh = !G.S;
    if (fresh) {
      const ps = (pub.players || []).map((p, i) => ({ name: p.n, av: p.e, team: p.t, seat: i, uid: p.u, kind: p.k }));
      G.S = newState({ mode: pub.mode, lvl: 1, table: pub.table || 'verde' }, ps);
      buildUI();
    }
    const S = G.S;
    // novo lance: anima a mesma física a partir da mesma posição
    if (pub.phase === 'moving' && pub.shot && pub.shotId !== G.seenShot) {
      G.seenShot = pub.shotId; G.waitHost = false;
      S.turn = pub.turn; S.groups = (pub.groups || ['', '']).map(g => g || null); S.msg = pub.msg;
      applyBalls(pub.balls);
      S.phase = 'aim'; S.lastShot = decShot(pub.shot); runShot(S.lastShot);
      return;
    }
    if (S.phase === 'moving' || G.pendingLaunch) return;     // aplica quando a animação terminar
    S.turn = pub.turn; S.turnId = pub.turnId; S.groups = (pub.groups || ['', '']).map(g => g || null); S.bih = !!pub.bih; S.kitchen = !!pub.kitchen; S.brk = !!pub.brk;
    S.called = pub.called >= 0 ? pub.called : null; S.msg = pub.msg; S.strokes = pub.strokes || S.strokes; S.done = (pub.done || []).map(Boolean); S.over = pub.over || null;
    if (pub.shotId) G.seenShot = Math.max(G.seenShot || 0, pub.shotId);
    if (pub.phase !== 'moving') {
      applyBalls(pub.balls); S.phase = pub.phase;
      if (pub.aim) { const a = pub.aim.split(',').map(Number); G.rAim = { dx: a[0], dy: a[1], pow: a[2] }; const cue = S.balls.find(b => b.n === 0); if (!myTurn() && S.bih) { cue.x = a[3]; cue.y = a[4]; } } else G.rAim = null;
    }
    if (pub.phase === 'aim' && myTurn() && G.lastTurnSeen !== pub.turnId) { G.lastTurnSeen = pub.turnId; autoAim(); Core.snd('turn'); }
    renderHUD();
    if (S.over && !G.overShown) { G.overShown = true; finish(); }
  }
  function applyBalls(list) {
    const S = G.S;
    (list || []).forEach(([n, x, y, p]) => { const b = S.balls.find(o => o.n === n) || (S.balls.push(mkBall(n, x, y)), S.balls[S.balls.length - 1]); b.x = x; b.y = y; b.vx = 0; b.vy = 0; if (p && !b.p) b.sink = 0; b.p = !!p; });
    S.balls = S.balls.filter(b => list.some(l => l[0] === b.n));
  }
  function onAct(uid, a) {
    const S = G.S; if (!S || S.phase !== 'aim') return;
    const p = curP(); if (p.uid !== uid || a.a !== S.turnId) return;
    if (a.type === 'aim') {
      const v = String(a.s || '').split(',').map(Number); if (v.length < 5) return;
      G.rAim = { dx: v[0], dy: v[1], pow: v[2] }; G.rAimStr = a.s;
      if (S.bih && validCue(v[3], v[4])) { const cue = S.balls.find(b => b.n === 0); cue.x = v[3]; cue.y = v[4]; }
      pubSchedule();
    } else if (a.type === 'shot') {
      const shot = decShot(a.s);
      if (shot.cx != null && !(S.bih && validCue(shot.cx, shot.cy))) { shot.cx = null; shot.cy = null; }
      if (!S.bih) { shot.cx = null; shot.cy = null; }
      G.rAim = null; G.rAimStr = '';
      takeShot(shot);
    }
  }

  Core.register('sinuca', { mount, unmount, joinRoom: inv => { if (G) G.P.join(inv); } });
  window.SinucaDebug = { state: () => G && G.S, G: () => G, step, simulate, launch, newEv, POCKETS, W, H, R, takeShot: s => takeShot(s), speed: k => { G.speed = k; }, hookP: P => { G.P = P; }, hostStart: o => hostStart(o), guestStart: () => guestStart(), onPub: p => onPub(p), onAct: (u, a) => onAct(u, a), myTurn: () => myTurn(),
    shoot: shot => { if (G.mode === 'guest') G.P.send({ type: 'shot', a: G.S.turnId, s: encShot(shot) }); else takeShot(shot); }, auto: () => { G.S.players.forEach(p => { p.kind = 'ai'; }); if (G.S.phase === 'aim') aiTurn(G.tok); }, legalTargets: () => legalTargets(), aiPlan: () => aiPlan() };
})();
