// Roda antes do app. A abertura toca inteira e só sai quando o app já tem tela para mostrar.
// O app, por sua vez, só se monta depois que o logo se formou (wrIntro.formed): montar tudo de
// uma vez disputa a tela com a animação e engole quadros dela quando o app vem pronto do cache.
(function () {
  var intro = document.getElementById('intro');
  var root = document.getElementById('root');
  var KEY = 'wr-draft:intro';
  var FORMED = 1400;
  var state = null;
  try {
    // Uma vez por abertura: recarregar a página ou voltar do login não repete.
    // 'corte': a página se atualizou por trás da marca pronta; falta só a saída.
    state = sessionStorage.getItem(KEY);
    sessionStorage.setItem(KEY, 'vista');
  } catch (e) { /* sem armazenamento: toca sempre */ }

  var formed;
  var api = window.wrIntro = {
    formed: new Promise(function (done) { formed = done; }),
    // Recarrega na hora; com a abertura na tela, espera a marca ficar pronta
    reload: function (go) { go(); },
  };
  if (state && state !== 'corte') { formed(); return intro.remove(); }

  var still = state === 'corte' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  var sound = matchMedia('(prefers-reduced-motion: reduce)').matches ? null : introSound();
  var played = still;
  var started = still;
  var leaving = false;
  var settling = false;
  var renew = null;
  if (still) { intro.classList.add('in-still'); formed(); }

  api.reload = function (go) {
    renew = go;
    check();
  };

  // A tela de carregamento do app (.splash) ainda não é tela; a de erro é
  function ready() {
    return !!root.firstElementChild && !root.querySelector('.splash:not(.splash--error)');
  }
  // Espera o app recém-montado parar de ocupar o aparelho, para o corte sair liso
  function settle(next) {
    var limit = performance.now() + 700;
    var calm = 0;
    var last = performance.now();
    var backup = setTimeout(finish, 900);
    var over = false;
    function finish() {
      if (over) return;
      over = true;
      clearTimeout(backup);
      next();
    }
    requestAnimationFrame(function frame(now) {
      calm = now - last < 40 ? calm + 1 : 0;
      last = now;
      if (calm >= 3 || now > limit) finish();
      else requestAnimationFrame(frame);
    });
  }
  function check() {
    if (leaving || !played) return;
    if (renew) {
      leaving = true;
      try { sessionStorage.setItem(KEY, 'corte'); } catch (e) { /* recarrega sem a saída */ }
      return renew();
    }
    if (!ready()) return intro.classList.add('in-wait');
    if (settling) return;
    settling = true;
    settle(function () {
      settling = false;
      if (renew) check();
      else if (ready()) leave();
      else check();
    });
  }
  function leave() {
    leaving = true;
    watch.disconnect();
    intro.classList.remove('in-wait', 'in-hold', 'in-still');
    intro.classList.add('in-out');
    if (sound) sound.cut();
    setTimeout(function () {
      intro.remove();
      removeEventListener('keydown', tap);
      if (sound) sound.end();
      // Versão nova que chegou durante a saída
      api.reload = function (go) { go(); };
      if (renew) renew();
    }, 860);
  }
  function skip() { start(); played = true; formed(); check(); }
  // O gesto também destrava o som, quando o navegador o segurou
  function tap() { if (sound) sound.unlock(); skip(); }

  // A animação fica parada no primeiro quadro até a página estar pintada e o código, lido
  function start() {
    if (started) return;
    started = true;
    intro.classList.remove('in-hold');
    if (sound) sound.start();
    setTimeout(formed, FORMED);
    setTimeout(skip, 3600);
  }
  function soon() {
    requestAnimationFrame(function () { requestAnimationFrame(start); });
  }

  var watch = new MutationObserver(check);
  watch.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  // A última letra do nome encerra a abertura; o relógio de start() é a reserva
  intro.addEventListener('animationend', function (e) {
    if (e.target.id === 'intro-end') setTimeout(skip, 350);
  });
  // Toque ou tecla pula, sem roubar a tecla dos atalhos do app
  intro.addEventListener('pointerup', tap);
  addEventListener('keydown', tap);
  if (!still) {
    intro.classList.add('in-hold');
    // Com o app em cache, o código é lido antes; com rede lenta, a abertura não espera por ele
    document.addEventListener('DOMContentLoaded', soon);
    setTimeout(soon, 250);
    // Aba escondida não pinta: começa assim mesmo
    setTimeout(start, 1000);
  }
  check();
})();
