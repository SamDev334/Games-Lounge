/* Firebase falso em memória, só para testes (não é carregado pelo site).
   Implementa o subconjunto usado por js/social.js e pelo xadrez online. */
(function () {
  const TS = { '.sv': 'timestamp' };
  const data = {};
  const listeners = [];
  const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const parts = p => p.split('/').filter(Boolean);
  function getAt(path) { let n = data; for (const k of parts(path)) { if (n == null || typeof n !== 'object') return null; n = n[k]; } return n === undefined ? null : n; }
  function write(path, v) {
    const ks = parts(path);
    let n = data;
    for (let i = 0; i < ks.length - 1; i++) { if (n[ks[i]] == null || typeof n[ks[i]] !== 'object') n[ks[i]] = {}; n = n[ks[i]]; }
    const last = ks[ks.length - 1];
    const resolve = x => { if (x && typeof x === 'object') { if (x['.sv']) return Date.now(); for (const k in x) x[k] = resolve(x[k]); } return x; };
    const cv = resolve(clone(v));
    if (cv === null || cv === undefined) delete n[last]; else n[last] = cv;
    prune();
    setTimeout(notify, 0);
  }
  function prune() { /* remove objetos vazios */ const walk = o => { for (const k of Object.keys(o)) { if (o[k] && typeof o[k] === 'object') { walk(o[k]); if (!Object.keys(o[k]).length) delete o[k]; } } }; walk(data); }
  const snap = (path, v) => ({ key: parts(path).pop() || null, val: () => clone(v), exists: () => v !== null && v !== undefined, child: c => snap(path + '/' + c, v && v[c] !== undefined ? v[c] : null) });
  function notify() {
    for (const l of listeners.slice()) {
      const cur = getAt(l.path);
      if (l.ev === 'value') { const j = JSON.stringify(cur); if (j !== l.last) { l.last = j; l.cb(snap(l.path, clone(cur))); } }
      else if (l.ev === 'child_added') {
        const keys = cur && typeof cur === 'object' ? Object.keys(cur) : [];
        keys.sort((a, b) => (isNaN(a) || isNaN(b) ? a.localeCompare(b) : a - b));
        keys.forEach(k => { if (!l.known.has(k)) { l.known.add(k); l.cb(snap(l.path + '/' + k, clone(cur[k]))); } });
      } else if (l.ev === 'child_removed') {
        const keys = new Set(cur && typeof cur === 'object' ? Object.keys(cur) : []);
        for (const k of Array.from(l.known)) if (!keys.has(k)) { l.known.delete(k); l.cb(snap(l.path + '/' + k, null)); }
      }
    }
  }
  function Ref(path) {
    this.path = path; this.key = parts(path).pop() || null;
  }
  Ref.prototype = {
    child(p) { return new Ref(this.path + '/' + p); },
    set(v) { write(this.path, v); return Promise.resolve(); },
    remove() { write(this.path, null); return Promise.resolve(); },
    update(obj) { for (const k in obj) write(this.path + '/' + k, obj[k]); return Promise.resolve(); },
    push() { return new Ref(this.path + '/-N' + Math.random().toString(36).slice(2, 10)); },
    get() { return Promise.resolve(snap(this.path, clone(getAt(this.path)))); },
    on(ev, cb) {
      const cur = getAt(this.path);
      const l = { path: this.path, ev, cb, last: undefined, known: new Set() };
      if (this.path === '.info/connected') { setTimeout(() => cb(snap(this.path, true)), 0); listeners.push(l); return cb; }
      listeners.push(l);
      if (ev === 'child_added') { l.known = new Set(); setTimeout(notify, 0); } else if (ev === 'child_removed') { l.known = new Set(cur && typeof cur === 'object' ? Object.keys(cur) : []); } else setTimeout(notify, 0);
      return cb;
    },
    off(ev, cb) { for (let i = listeners.length - 1; i >= 0; i--) { const l = listeners[i]; if (l.path === this.path && (!ev || l.ev === ev) && (!cb || l.cb === cb)) listeners.splice(i, 1); } },
    onDisconnect() { return { set: () => Promise.resolve(), remove: () => Promise.resolve() }; }
  };
  let authCb = null;
  const auth = {
    onAuthStateChanged(cb) { authCb = cb; setTimeout(() => cb(null), 0); },
    signInWithPopup() { return Promise.resolve(); }, signInWithRedirect() { return Promise.resolve(); }, signOut() { if (authCb) authCb(null); return Promise.resolve(); }
  };
  const fb = {
    apps: [], initializeApp() { fb.apps.push({}); },
    auth: Object.assign(() => auth, { GoogleAuthProvider: function () { } }),
    database: Object.assign(() => ({ ref: p => new Ref(p || '') }), { ServerValue: { TIMESTAMP: TS } })
  };
  window.__fake = { data, write, getAt, loginAs: u => authCb(u), notify };
  window.firebase = fb;
})();
