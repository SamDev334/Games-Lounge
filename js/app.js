/* ============================================================
   Inicialização: abre direto no xadrez + menu (nome, som, placar, amigos)
   ============================================================ */
(function () {
  'use strict';
  const { h } = Core;

  /** Menu do botão ☰ no cabeçalho */
  Core.openMenu = function () {
    const So = Core.Social, ref = {};
    const nameInput = h('input', { type: 'text', value: Core.settings.name, maxlength: 14, placeholder: 'Seu nome', oninput: e => { Core.settings.name = e.target.value.trim() || 'Você'; Core.saveSettings(); } });
    const sw = h('input', { type: 'checkbox', onchange: e => { Core.settings.sound = e.target.checked; Core.saveSettings(); } });
    sw.checked = Core.settings.sound;
    const wins = Core.stats.chessWin || 0;
    const body = h('div', { class: 'menu-body' },
      h('label', { class: 'menu-f' }, h('span', { class: 'small muted' }, 'Seu nome'), nameInput),
      h('div', { class: 'row sb' }, h('span', null, 'Efeitos sonoros'), h('label', { class: 'switch' }, sw, h('i'))),
      h('div', { class: 'row sb' }, h('span', null, 'Suas vitórias'), h('b', { class: 'gold' }, String(wins))),
      So && So.enabled ? h('button', { class: 'btn block', onclick: () => { ref.close(); So.openPanel({}); } }, So.user && So.me ? `${So.me.avatar} ${So.me.name} · Amigos` : '👥 Entrar / Amigos') : null,
      h('div', { class: 'small muted' }, 'Versão ' + Core.VERSION + '. Para jogar online, você e seu amigo precisam da mesma versão; se algo falhar, recarregue com Ctrl+F5.'));
    Core.modal({ title: 'Menu', body, ref, buttons: [{ text: 'Fechar', cls: 'primary' }] }).then(() => {
      Core.emitSettings();                                       // nome e som podem ter mudado
    });
  };

  // símbolos flutuantes no fundo
  const fx = Core.$('#bgfx');
  ['♟', '♜', '♞', '♝', '♛', '♚', '♙', '♖', '♘', '♕'].forEach((s, i) => {
    const e = document.createElement('span');
    e.textContent = s + '\uFE0E'; e.style.left = (i * 10 + Math.random() * 6) + '%';
    e.style.animationDuration = (28 + Math.random() * 30) + 's'; e.style.animationDelay = (-Math.random() * 40) + 's';
    e.style.fontSize = (28 + Math.random() * 40) + 'px';
    fx.append(e);
  });

  Core.start('chess');
})();
