/* ============================================================
   Núcleo: utilidades, configurações, sons, modais e inicialização
   ============================================================ */
(function () {
  'use strict';
  const Core = {};
  window.Core = Core;
  Core.VERSION = '3.0 · 27/12/2026';

  Core.$ = (s, r) => (r || document).querySelector(s);
  Core.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  Core.sleep = ms => new Promise(r => setTimeout(r, ms));
  Core.rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  Core.pick = arr => arr[Math.floor(Math.random() * arr.length)];
  Core.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  Core.shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  /** h('div', {class:'x', onclick:fn, style:{..}, html:'..'}, ...children) */
  Core.h = function (tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) for (const k in props) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(e.dataset, v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      e.append(kid.nodeType ? kid : document.createTextNode(kid));
    }
    return e;
  };

  // ---------- armazenamento ----------
  Core.store = {
    get(k, def) { try { const v = localStorage.getItem('salao.' + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set(k, v) { try { localStorage.setItem('salao.' + k, JSON.stringify(v)); } catch (e) { /* ignora */ } }
  };
  Core.settings = Object.assign({ sound: true, name: 'Você' }, Core.store.get('settings', {}));
  Core.saveSettings = () => Core.store.set('settings', Core.settings);
  Core.stats = Object.assign({}, Core.store.get('stats', {}));
  Core.addStat = (key, n) => { Core.stats[key] = (Core.stats[key] || 0) + (n || 1); Core.store.set('stats', Core.stats); };

  // ---------- sons (sintetizados, sem arquivos) ----------
  let ac = null;
  function ctx() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(freq, dur, type, vol, when, slideTo) {
    const c = ctx(); if (!c) return;
    const t = c.currentTime + (when || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  // buffer de ruído criado uma vez só (sons de peças rápidos e leves, estilo chess.com)
  let NB = null;
  function noiseBuf(c) { if (!NB) { const len = Math.floor(c.sampleRate * .6); NB = c.createBuffer(1, len, c.sampleRate); const d = NB.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; } return NB; }
  /** batida curta de madeira: ruído filtrado + "corpo" grave com envelope muito rápido */
  function knock(freq, body, vol, when, dur) {
    const c = ctx(); if (!c) return;
    const t = c.currentTime + (when || 0); dur = dur || .05;
    const src = c.createBufferSource(); src.buffer = noiseBuf(c);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 1.4;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    src.connect(bp).connect(g).connect(c.destination); src.start(t, Math.random() * .5, dur + .02);
    if (body) {
      const o = c.createOscillator(), og = c.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(body, t); o.frequency.exponentialRampToValueAtTime(body * .55, t + dur * 1.4);
      og.gain.setValueAtTime(vol * .7, t); og.gain.exponentialRampToValueAtTime(.0001, t + dur * 1.5);
      o.connect(og).connect(c.destination); o.start(t); o.stop(t + dur * 1.6);
    }
  }
  /** latido grave (Scooby) */
  function bark(when) {
    const c = ctx(); if (!c) return;
    const t = c.currentTime + (when || 0);
    const o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(230, t); o.frequency.exponentialRampToValueAtTime(120, t + .17);
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(1100, t); lp.frequency.exponentialRampToValueAtTime(500, t + .17);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.32, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + .2);
    o.connect(lp).connect(g).connect(c.destination); o.start(t); o.stop(t + .22);
    knock(650, 0, .35, when, .08);
  }
  const SOUNDS = {
    move() { knock(1500, 190, .55, 0, .045); },
    capture() { knock(2400, 150, .7, 0, .04); knock(1100, 110, .45, .028, .06); },
    check() { knock(1600, 180, .45, 0, .04); tone(988, .1, 'sine', .12, .02); tone(1319, .16, 'sine', .1, .08); },
    castle() { knock(1500, 190, .5, 0, .045); knock(1350, 170, .45, .12, .045); },
    select() { knock(3000, 0, .12, 0, .02); },
    illegal() { tone(190, .1, 'sine', .14, 0, 130); },
    promote() { [660, 880, 1175].forEach((f, i) => tone(f, .12, 'triangle', .12, i * .06)); },
    woof() { bark(0); bark(.24); },
    error() { tone(140, .18, 'sawtooth', .12, 0, 90); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, .22, 'triangle', .18, i * .11)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, .26, 'triangle', .16, i * .14)); },
    draw() { tone(440, .2, 'triangle', .14); tone(440, .2, 'triangle', .14, .22); },
    turn() { tone(880, .06, 'sine', .08); }
  };
  Core.snd = name => { if (Core.settings.sound && SOUNDS[name]) { try { SOUNDS[name](); } catch (e) { /* ignora */ } } };
  document.addEventListener('pointerdown', () => { ctx(); }, { once: true });

  // ---------- modal / toast ----------
  /** modal({title, body: string|Node, buttons:[{text, cls, value}], dismiss:true, ref}) -> Promise<value>  (ref.close(v) fecha) */
  Core.modal = function (o) {
    return new Promise(resolve => {
      const root = Core.$('#modal-root');
      let closed = false;
      const done = v => { if (closed) return; closed = true; back.remove(); resolve(v); };
      if (o.ref) o.ref.close = done;                      // permite fechar pelo código (ex.: o prazo de uma jogada online acabou)
      const btns = (o.buttons || [{ text: 'OK', cls: 'primary', value: true }]).map(b =>
        Core.h('button', { class: 'btn ' + (b.cls || ''), onclick: () => done(b.value) }, b.text));
      const body = Core.h('div', { class: 'body' });
      if (typeof o.body === 'string') body.innerHTML = o.body; else if (o.body) body.append(o.body);
      const box = Core.h('div', { class: 'modal' }, o.title ? Core.h('h3', null, o.title) : null, body, Core.h('div', { class: 'btns' }, btns));
      const back = Core.h('div', { class: 'modal-back', onclick: e => { if (e.target === back && o.dismiss !== false) done(o.dismissValue); } }, box);
      root.append(back);
    });
  };
  Core.toast = function (text, ms) {
    const t = Core.h('div', { class: 'toast' }, text);
    Core.$('#toast-root').append(t);
    setTimeout(() => t.remove(), ms || 2200);
  };

  // ---------- inicialização ----------
  Core.games = {};
  Core.register = (id, def) => { Core.games[id] = def; };
  Core.start = id => { const view = Core.$('#view'); view.innerHTML = ''; Core.games[id].mount(view); };

  // avisa a interface quando o nome ou o som mudam no menu
  const setSubs = new Set();
  Core.onSettings = fn => { setSubs.add(fn); return () => setSubs.delete(fn); };
  Core.emitSettings = () => setSubs.forEach(fn => fn());

  /** Cabeçalho: menu, título e som */
  Core.topbar = function (title) {
    const icon = () => (Core.settings.sound ? '🔊' : '🔇');
    const snd = Core.h('button', { class: 'btn icon', title: 'Som', onclick: () => { Core.settings.sound = !Core.settings.sound; Core.saveSettings(); snd.textContent = icon(); } }, icon());
    const menu = Core.h('button', { class: 'btn icon menu-btn', title: 'Menu', onclick: () => Core.openMenu() }, '☰');
    Core.onSettings(() => { snd.textContent = icon(); });
    const So = Core.Social;
    if (So) So.on(() => {                                        // aviso de convites e pedidos de amizade
      const n = So.requests.length + So.invites.length, b = menu.querySelector('.badge');
      if (b) b.remove();
      if (n) menu.append(Core.h('span', { class: 'badge' }, String(n)));
    });
    return Core.h('div', { class: 'topbar' }, menu, Core.h('h2', null, title), snd);
  };
})();
