/* ============================================================
   Hub (menu principal) e inicialização
   ============================================================ */
(function () {
  'use strict';
  const { h } = Core;

  const ART = {
    chess: `<svg viewBox="0 0 220 130"><defs><linearGradient id="hk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2b8"/><stop offset=".5" stop-color="#e5b53c"/><stop offset="1" stop-color="#8a5f10"/></linearGradient></defs>
      <g transform="translate(10 10)">${Array.from({ length: 16 }, (_, i) => `<rect x="${(i % 4) * 28}" y="${Math.floor(i / 4) * 28}" width="28" height="28" fill="${(i + Math.floor(i / 4)) % 2 ? '#8a6a42' : '#e8d3a8'}"/>`).join('')}</g>
      <g transform="translate(105 -4) scale(1.15)" fill="url(#hk)" stroke="#5a3d08" stroke-width="2.5" stroke-linejoin="round">
      <path d="M28 80 C28 62 34 50 46 42 C40 42 34 44 26 52 L22 48 C22 40 28 34 34 30 L34 20 L42 26 C46 20 54 16 62 20 C76 28 78 56 74 80Z"/><rect x="22" y="80" width="56" height="12" rx="4"/><circle cx="41" cy="37" r="2.6" fill="#3a2705" stroke="none"/></g></svg>`,
    truco: `<svg viewBox="0 0 220 130">${[[-22, 40, '4', '♣', '#111'], [0, 78, '7', '♥', '#c3202e'], [22, 116, 'A', '♠', '#111']].map(([r, x, n, s, c]) =>
      `<g transform="translate(${x + 20} 70) rotate(${r})"><rect x="-32" y="-58" width="64" height="94" rx="9" fill="#fbf8ef" stroke="#c9bfa5" stroke-width="2"/><text x="-23" y="-36" font-size="22" font-weight="700" fill="${c}" font-family="Georgia,serif">${n}</text><text x="0" y="-2" font-size="42" text-anchor="middle" fill="${c}">${s}</text></g>`).join('')}</svg>`,
    poker: `<svg viewBox="0 0 220 130"><g transform="translate(40 18) rotate(-12)"><rect width="56" height="80" rx="8" fill="#fbf8ef" stroke="#c9bfa5" stroke-width="2"/><text x="8" y="26" font-size="22" font-weight="700" fill="#111" font-family="Georgia,serif">A</text><text x="28" y="60" font-size="34" text-anchor="middle" fill="#111">♠</text></g>
      <g transform="translate(86 14) rotate(8)"><rect width="56" height="80" rx="8" fill="#fbf8ef" stroke="#c9bfa5" stroke-width="2"/><text x="8" y="26" font-size="22" font-weight="700" fill="#c3202e" font-family="Georgia,serif">K</text><text x="28" y="60" font-size="34" text-anchor="middle" fill="#c3202e">♥</text></g>
      ${[['#d1233f', 150, 100], ['#2563eb', 175, 92], ['#16a34a', 160, 78]].map(([c, x, y]) => `<g transform="translate(${x} ${y})"><ellipse cx="0" cy="6" rx="24" ry="9" fill="#0006"/><ellipse cx="0" cy="0" rx="24" ry="9" fill="${c}" stroke="#fff" stroke-width="2" stroke-dasharray="6 6"/><ellipse cx="0" cy="-3" rx="24" ry="9" fill="${c}" stroke="#fff6" stroke-width="1.5"/></g>`).join('')}</svg>`,
    metropole: `<svg viewBox="0 0 220 130"><rect x="30" y="6" width="160" height="118" rx="8" fill="#0d2231" stroke="#2a5a7a" stroke-width="3"/>
      ${['#8b5a3c', '#6ec6ea', '#e66bb0', '#f29b3b', '#e04646', '#f3d03e', '#3fae5a', '#3a5fd6'].map((c, i) => `<rect x="${36 + i * 18}" y="12" width="16" height="24" fill="#ecf0e6" stroke="#2e4658"/><rect x="${36 + i * 18}" y="12" width="16" height="7" fill="${c}"/><rect x="${36 + i * 18}" y="94" width="16" height="24" fill="#ecf0e6" stroke="#2e4658"/><rect x="${36 + i * 18}" y="111" width="16" height="7" fill="${c}"/>`).join('')}
      <text x="110" y="68" text-anchor="middle" font-size="16" font-weight="800" fill="#e9c46a" font-family="Georgia,serif" letter-spacing="2">METRÓPOLE</text>
      <rect x="86" y="76" width="20" height="20" rx="4" fill="#fff"/><circle cx="96" cy="86" r="2.4" fill="#111"/><rect x="112" y="76" width="20" height="20" rx="4" fill="#fff"/><circle cx="118" cy="82" r="2.2" fill="#111"/><circle cx="126" cy="90" r="2.2" fill="#111"/>
      <text x="62" y="60" font-size="16">🚗</text><text x="146" y="48" font-size="16">🚀</text></svg>`,
    detetive: `<svg viewBox="0 0 220 130"><rect x="40" y="46" width="140" height="74" rx="4" fill="#2a1f2e" stroke="#6b4f7a" stroke-width="2"/><polygon points="30,48 110,8 190,48" fill="#4a3358" stroke="#6b4f7a" stroke-width="2"/>
      ${[0, 1, 2, 3].map(i => `<rect x="${54 + i * 32}" y="62" width="18" height="22" rx="2" fill="${i % 2 ? '#f3d03e' : '#1b1424'}"/>`).join('')}<rect x="98" y="92" width="24" height="28" rx="3" fill="#1b1424"/>
      <circle cx="160" cy="88" r="22" fill="none" stroke="#e9c46a" stroke-width="6"/><line x1="176" y1="104" x2="200" y2="126" stroke="#e9c46a" stroke-width="8" stroke-linecap="round"/><text x="148" y="95" font-size="20" fill="#e9c46a" font-family="Georgia,serif" font-weight="700">?</text></svg>`,
    perfil: `<svg viewBox="0 0 220 130"><g transform="translate(58 6) rotate(-6)"><rect width="104" height="118" rx="10" fill="#fbf8ef" stroke="#c9bfa5" stroke-width="3"/><circle cx="34" cy="36" r="15" fill="#6c8cff"/><path d="M10 82 q24 -36 48 0z" fill="#6c8cff"/><text x="80" y="46" font-size="44" text-anchor="middle" fill="#c3202e" font-family="Georgia,serif" font-weight="700">?</text>${[0, 1, 2, 3, 4].map(i => `<rect x="12" y="${90 + i * 5}" width="${80 - i * 9}" height="2.4" rx="1.2" fill="#b9ae93"/>`).join('')}</g><text x="168" y="30" font-size="22" font-weight="800" fill="#e9c46a" font-family="Georgia,serif">20</text><text x="170" y="112" font-size="16" font-weight="800" fill="#9fb0d8" font-family="Georgia,serif">1</text></svg>`,
    sinuca: `<svg viewBox="0 0 220 130"><defs><radialGradient id="snA" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient></defs><rect x="6" y="10" width="208" height="110" rx="16" fill="#5a3418"/><rect x="18" y="22" width="184" height="86" rx="6" fill="#1f7a4a"/>${[[22, 26], [110, 20], [198, 26], [22, 104], [110, 110], [198, 104]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="#0b0b0b"/>`).join('')}${[[132, 65, '#f2c500', 0, 1], [148, 56, '#1d4fc4', 1, 10], [148, 74, '#d42a2a', 0, 3], [164, 47, '#141414', 0, 8], [164, 65, '#15803d', 1, 14], [164, 83, '#f07a12', 0, 5]].map(([x, y, c, st, n]) => `<g transform="translate(${x} ${y})"><circle r="9" fill="${st ? '#f8f6ef' : c}"/>${st ? `<rect x="-9" y="-4.5" width="18" height="9" fill="${c}"/>` : ''}<circle r="3.8" fill="#fff"/><text y="2.4" font-size="5.5" font-weight="700" text-anchor="middle" fill="#111">${n}</text><circle r="9" fill="url(#snA)"/></g>`).join('')}<g transform="translate(70 65)"><circle r="9" fill="#f8f6ef"/><circle r="9" fill="url(#snA)"/></g><path d="M79 65 L120 65" stroke="#fff" stroke-opacity=".7" stroke-dasharray="3 3"/><path d="M-10 86 L57 69 L58 72 L-9 90z" fill="#c8964f"/><circle cx="58" cy="70.5" r="1.8" fill="#3b74e0"/></svg>`,
    darkstories: `<svg viewBox="0 0 220 130"><circle cx="110" cy="64" r="50" fill="#1b1230" stroke="#7a52c7" stroke-width="3"/><path d="M128 26 a42 42 0 1 0 0 76 a33 33 0 1 1 0 -76z" fill="#e9d8ff"/><circle cx="150" cy="58" r="3" fill="#c9a0ff"/><circle cx="166" cy="78" r="2" fill="#c9a0ff"/><circle cx="60" cy="30" r="2.4" fill="#c9a0ff"/><text x="106" y="84" font-size="50" font-weight="700" fill="#7a52c7" font-family="Georgia,serif" text-anchor="middle">?</text><path d="M30 118 q40 -22 80 0 t80 0" fill="none" stroke="#3b2a5c" stroke-width="3"/></svg>`,
    gamao: `<svg viewBox="0 0 220 130"><rect x="6" y="6" width="208" height="118" rx="8" fill="#5a3a22"/><rect x="12" y="12" width="196" height="106" rx="4" fill="#d9c49a"/>
      ${Array.from({ length: 10 }, (_, i) => `<path d="M${16 + i * 19} 12 l9.5 46 l9.5 -46z" fill="${i % 2 ? '#7a2e2e' : '#222'}"/><path d="M${16 + i * 19} 118 l9.5 -46 l9.5 46z" fill="${i % 2 ? '#222' : '#7a2e2e'}"/>`).join('')}
      ${[[35, 100], [35, 80], [92, 24], [92, 44], [148, 100], [148, 80], [148, 60]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="10" fill="${i < 2 || i > 3 ? '#f4efe3' : '#2a2a30'}" stroke="#0007" stroke-width="2"/>`).join('')}</svg>`
  };

  const CARDS = [
    { id: 'chess', title: 'Xadrez', desc: 'IA com 8 níveis, treinador que analisa e explica cada lance seu, tutorial de aberturas, relógio e 9 temas de tabuleiro.', tags: ['IA 8 níveis', 'Treinador', 'Online'], bg: 'linear-gradient(135deg,#3b2a14,#7a5a2a 60%,#2a1c0b)' },
    { id: 'truco', title: 'Truco Paulista', desc: 'Jogue 1x1 ou em dupla com IAs de personalidades diferentes. Truco, seis, nove e doze!', tags: ['1x1', '2x2', 'Mão de onze'], bg: 'linear-gradient(135deg,#0f3b2a,#1f7a52 60%,#0a2418)' },
    { id: 'poker', title: 'Poker Texas Hold\'em', desc: 'Torneio de mesa com 6 jogadores. Adversários que blefam, calculam odds e mudam de estilo.', tags: ['6 jogadores', 'Blinds crescentes', 'Side pots'], bg: 'linear-gradient(135deg,#3b0f1c,#8a1f3a 60%,#220811)' },
    { id: 'metropole', title: 'Metrópole', desc: 'Estilo Banco Imobiliário em 3D: compre terrenos, construa casas e hotéis, negocie e leve os rivais à falência. De 2 a 6 jogadores.', tags: ['Tabuleiro 3D', 'Casas e hotéis', 'Negociação', 'Online'], bg: 'linear-gradient(135deg,#123a4a,#1f7a8c 60%,#0a2430)' },
    { id: 'detetive', title: 'Detetive', desc: 'Mistério na Mansão Blackwood: descubra quem, com o quê e onde. De 2 a 6 jogadores, contra IAs ou online.', tags: ['2–6 jogadores', 'Online', 'Dedução'], bg: 'linear-gradient(135deg,#2e1f3d,#6b3f8a 60%,#1a1024)' },
    { id: 'perfil', title: 'Perfil', desc: '20 dicas, 20 pontos: descubra a pessoa, o lugar, a coisa ou o ano. Quanto antes acertar, mais pontos. Treino, IAs ou online.', tags: ['20 dicas', '4 categorias', 'Online'], bg: 'linear-gradient(135deg,#4a2a14,#c0702a 60%,#2d1809)' },
    { id: 'darkstories', title: 'Dark Stories', desc: 'Enigmas sombrios resolvidos só com perguntas de Sim ou Não. Investigue sozinho ou com um amigo como narrador.', tags: ['Sim / Não', 'Narrador', 'Online'], bg: 'linear-gradient(135deg,#1a1230,#4b2f86 60%,#0e0a1c)' },
    { id: 'sinuca', title: 'Sinuca', desc: 'Bola 8 como no 8 Ball Pool, com mira de bola-fantasma, efeito e física realista, ou o desafio das 3 Bolas. 1x1 ou duplas, contra IA ou online.', tags: ['Bola 8', '3 Bolas', 'Duplas', 'Online'], bg: 'linear-gradient(135deg,#0f3d26,#1f7a4a 55%,#3a2210)' },
    { id: 'gamao', title: 'Gamão (Bukkagamon)', desc: 'O clássico jogo de dados e estratégia com regras completas e IA em 3 níveis.', tags: ['Backgammon', 'IA 3 níveis', 'Gammon'], bg: 'linear-gradient(135deg,#142a4a,#2c5b9c 60%,#0b1830)' }
  ];

  Core.register('hub', {
    mount(root) {
      const grid = h('div', { class: 'games' }, CARDS.map(c =>
        h('button', { class: 'game-card', style: { '--cg': c.bg }, onclick: () => { Core.snd('select'); Core.go(c.id); } },
          h('div', { class: 'art', html: ART[c.id] }),
          h('h3', null, c.title), h('p', null, c.desc),
          h('div', { class: 'tags' }, c.tags.map(t => h('span', { class: 'chip' }, t))))));

      const nameInput = h('input', { type: 'text', value: Core.settings.name, maxlength: 14, placeholder: 'Seu nome', oninput: e => { Core.settings.name = e.target.value.trim() || 'Você'; Core.saveSettings(); } });
      const sw = h('input', { type: 'checkbox', onchange: e => { Core.settings.sound = e.target.checked; Core.saveSettings(); } });
      sw.checked = Core.settings.sound;
      const st = Core.stats;
      const stats = h('div', { class: 'small muted', html:
        `Vitórias — Xadrez: <b class="gold">${st.chessWin || 0}</b> · Truco: <b class="gold">${st.trucoWin || 0}</b> · Poker: <b class="gold">${st.pokerWin || 0}</b> · Gamão: <b class="gold">${st.gamaoWin || 0}</b> · Metrópole: <b class="gold">${st.metropoleWin || 0}</b> · Detetive: <b class="gold">${st.detetiveWin || 0}</b> · Perfil: <b class="gold">${st.perfilWin || 0}</b> · Dark Stories: <b class="gold">${st.darkWin || 0}</b> · Sinuca: <b class="gold">${st.sinucaWin || 0}</b>` });

      const So = Core.Social;
      const loginBtn = h('button', { class: 'btn', style: { position: 'relative' }, onclick: () => So && So.openPanel({}) });
      const updLogin = () => {
        if (!So || !So.enabled) { loginBtn.style.display = 'none'; return; }
        loginBtn.style.display = '';
        if (So.user && So.me) { const n = So.requests.length + So.invites.length; loginBtn.innerHTML = `${So.me.avatar} ${So.me.name}` + (n ? `<span class="badge">${n}</span>` : ''); }
        else loginBtn.textContent = '👥 Entrar / Amigos';
      };
      this.unsub = So ? So.on(updLogin) : null; updLogin();
      if (So && !So.authReady) setTimeout(updLogin, 1500);

      root.append(h('div', { class: 'hub' },
        h('div', { class: 'row', style: { justifyContent: 'flex-end', minHeight: '38px' } }, loginBtn),
        h('div', { class: 'hub-head' },
          h('div', { class: 'logo' }, 'SALÃO DOS JOGOS'),
          h('p', null, 'Xadrez · Truco · Poker · Gamão · Metrópole · Detetive · Perfil · Dark Stories — tudo no seu navegador'),
          h('div', { class: 'suits' }, '♠ ♥ ♣ ♦')),
        grid,
        h('div', { class: 'settings-bar' },
          h('div', { class: 'panel' }, h('h3', null, 'Jogador'), nameInput),
          h('div', { class: 'panel' }, h('h3', null, 'Som'), h('div', { class: 'row sb' }, h('span', null, 'Efeitos sonoros'), h('label', { class: 'switch' }, sw, h('i')))),
          h('div', { class: 'panel' }, h('h3', null, 'Placar'), stats)),
        h('div', { class: 'footer' }, 'Jogue offline ou entre com Google para jogar online com amigos · Seu progresso fica salvo no seu aparelho', h('div', { class: 'small muted', style: { marginTop: '4px' } }, 'Versão ' + Core.VERSION + ' (todos os amigos precisam estar na mesma versão para jogar online; se algo falhar, recarregue com Ctrl+F5)'))));
    },
    unmount() { if (this.unsub) { this.unsub(); this.unsub = null; } }
  });

  // símbolos flutuantes no fundo
  const fx = Core.$('#bgfx');
  ['♠', '♥', '♣', '♦', '♞', '♜', '♛', '⚀', '⚃', '♚'].forEach((s, i) => {
    const e = document.createElement('span');
    e.textContent = s; e.style.left = (i * 10 + Math.random() * 6) + '%';
    e.style.animationDuration = (28 + Math.random() * 30) + 's'; e.style.animationDelay = (-Math.random() * 40) + 's';
    e.style.fontSize = (28 + Math.random() * 40) + 'px';
    fx.append(e);
  });

  Core.route();
})();
