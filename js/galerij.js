// Fotogalerij: swipen of pijltjes, puntjes onderaan, en kleurknoppen die de foto's per kleur wisselen.
(() => {
  document.querySelectorAll('.galerij').forEach((g) => {
    const strip = g.querySelector('.strip'), dots = g.querySelector('.dots');
    const slides = () => [...strip.children];
    const cur = () => Math.round(strip.scrollLeft / strip.clientWidth);
    const go = (i) => { const n = slides().length; strip.scrollTo({ left: ((i + n) % n) * strip.clientWidth, behavior: 'smooth' }); };
    const mark = () => [...dots.children].forEach((d, i) => d.setAttribute('aria-current', i === cur() ? 'true' : 'false'));
    slides().forEach((_, i) => {
      const d = document.createElement('button'); d.type = 'button'; d.setAttribute('aria-label', 'Foto ' + (i + 1));
      d.addEventListener('click', () => go(i)); dots.append(d);
    });
    g.querySelector('.prev').addEventListener('click', () => go(cur() - 1));
    g.querySelector('.next').addEventListener('click', () => go(cur() + 1));
    strip.addEventListener('scroll', () => requestAnimationFrame(mark), { passive: true });
    strip.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') go(cur() - 1); if (e.key === 'ArrowRight') go(cur() + 1); });
    mark();
    // kleurknoppen: <button data-kleur="zwart">; foto's met data-k="wit" wisselen mee
    g.querySelectorAll('[data-kleur]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.kleur;
      g.querySelectorAll('[data-kleur]').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      g.querySelectorAll('img[data-k]').forEach((im) => {
        im.src = im.src.replace(/rp-slim-(wit|zwart|zand)-/, 'rp-slim-' + k + '-');
        im.alt = im.alt.replace(/\b(wit|zwart|zand)\b/, k);
      });
    }));
  });
})();
// Animaties die als GIF doorlopen (stil, herhalend). Wie minder beweging wil, krijgt ze stilstaand met knoppen.
(() => {
  const rustig = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('video.lus').forEach((v) => {
    if (rustig) { v.pause(); v.removeAttribute('autoplay'); v.controls = true; return; }
    v.muted = true;
    const p = v.play(); if (p) p.catch(() => {});   // sommige browsers starten pas na een tik
  });
})();
