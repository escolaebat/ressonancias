// Slide de fotos da landing page: setas, pontos, arrastar (scroll-snap) e troca automática.
// Os eventos ficam no documento, então continuam valendo quando o editor recria o HTML.
(function () {
  if (window.__ebatSlider) return;
  window.__ebatSlider = true;

  var GAP = 12;
  var pausaAte = 0;
  function pausa() { pausaAte = Date.now() + 8000; }

  function pos(tr) {
    var s = tr.firstElementChild;
    var passo = s ? s.getBoundingClientRect().width + GAP : tr.clientWidth;
    return { passo: passo, n: tr.children.length, i: Math.round(tr.scrollLeft / passo) };
  }

  function pontos(raiz) {
    var tr = raiz && raiz.querySelector('[data-slider-track]');
    if (!tr) return;
    var i = pos(tr).i;
    var ds = raiz.querySelectorAll('[data-slider-dot]');
    for (var k = 0; k < ds.length; k++) {
      var on = k === i;
      ds[k].style.width = on ? '28px' : '10px';
      ds[k].style.background = on ? 'linear-gradient(90deg,#F82CED,#A008FF)' : '#393B48';
    }
  }

  function ir(raiz, alvo) {
    var tr = raiz.querySelector('[data-slider-track]');
    if (!tr) return;
    var p = pos(tr);
    var i = ((alvo % p.n) + p.n) % p.n;
    tr.scrollTo({ left: i * p.passo, behavior: 'smooth' });
  }

  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest
      ? e.target.closest('[data-slider-prev],[data-slider-next],[data-slider-dot]')
      : null;
    if (!t) return;
    var raiz = t.closest('[data-slider]');
    var tr = raiz && raiz.querySelector('[data-slider-track]');
    if (!tr) return;
    pausa();
    var i = pos(tr).i;
    if (t.hasAttribute('data-slider-prev')) ir(raiz, i - 1);
    else if (t.hasAttribute('data-slider-next')) ir(raiz, i + 1);
    else ir(raiz, Number(t.getAttribute('data-slider-dot')));
  });

  // scroll não "borbulha": ouve na fase de captura
  document.addEventListener('scroll', function (e) {
    var tr = e.target;
    if (tr && tr.matches && tr.matches('[data-slider-track]')) pontos(tr.closest('[data-slider]'));
  }, true);

  document.addEventListener('pointerdown', pausa, true);
  document.addEventListener('keydown', pausa, true);

  setInterval(function () {
    if (Date.now() < pausaAte) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var raizes = document.querySelectorAll('[data-slider]');
    for (var k = 0; k < raizes.length; k++) {
      var raiz = raizes[k];
      if (raiz.matches(':hover')) continue;
      var r = raiz.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) continue;
      var tr = raiz.querySelector('[data-slider-track]');
      if (tr) ir(raiz, pos(tr).i + 1);
    }
  }, 5000);
})();
