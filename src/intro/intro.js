// Roda antes do app. A abertura sai quando terminou de tocar E o app já tem tela para mostrar.
(function () {
  var intro = document.getElementById('intro');
  var root = document.getElementById('root');
  var KEY = 'wr-draft:intro';
  var seen = false;
  try {
    // Uma vez por abertura: recarregar a página ou voltar do login não repete
    seen = !!sessionStorage.getItem(KEY);
    sessionStorage.setItem(KEY, '1');
  } catch (e) { /* sem armazenamento: toca sempre */ }
  if (seen) return intro.remove();

  var played = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var leaving = false;
  // A tela de carregamento do app (.splash) ainda não é tela; a de erro é
  function ready() {
    return !!root.firstElementChild && !root.querySelector('.splash:not(.splash--error)');
  }
  function check() {
    if (leaving || !played) return;
    if (!ready()) return intro.classList.add('in-wait');
    leaving = true;
    watch.disconnect();
    intro.classList.remove('in-wait');
    intro.classList.add('in-out');
    setTimeout(function () { intro.remove(); removeEventListener('keydown', skip); }, 760);
  }
  function skip() { played = true; check(); }

  var watch = new MutationObserver(check);
  watch.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  // A última letra do nome encerra a abertura; o relógio é a reserva, se a aba estiver escondida
  intro.addEventListener('animationend', function (e) {
    if (e.target.id === 'intro-end') setTimeout(skip, 180);
  });
  setTimeout(skip, 2600);
  // Toque ou tecla pula, sem roubar a tecla dos atalhos do app
  intro.addEventListener('pointerdown', skip);
  addEventListener('keydown', skip);
  check();
})();
