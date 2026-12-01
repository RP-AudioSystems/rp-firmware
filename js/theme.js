// Licht/donker: volgt het systeem, tenzij je zelf kiest. De keuze blijft bewaard op dit apparaat.
(() => {
  const root = document.documentElement;
  let saved = null;
  try { saved = localStorage.getItem('rp-theme'); } catch { saved = null; }
  if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
  const current = () => root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const label = (b) => b.setAttribute('aria-label', current() === 'dark' ? 'Licht thema gebruiken' : 'Donker thema gebruiken');
  root.classList.add('hasmenu');
  document.addEventListener('DOMContentLoaded', () => {
    // menuknop op de telefoon
    const m = document.getElementById('menu'), top = document.querySelector('header.top');
    if (m && top) {
      m.hidden = false;
      const set = (open) => { top.classList.toggle('open', open); m.setAttribute('aria-expanded', String(open)); m.querySelector('span').textContent = open ? 'Sluiten' : 'Menu'; };
      m.addEventListener('click', () => set(!top.classList.contains('open')));
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
      document.addEventListener('click', (e) => { if (!top.contains(e.target)) set(false); });
    }
    // aantal in het winkelwagentje bij de Shop-knop
    const cnt = document.querySelector('.shopbtn .cnt');
    if (cnt) {
      const upd = () => {
        let n = 0;
        try { const c = JSON.parse(localStorage.getItem('rp-cart') || 'null'); (c && Array.isArray(c.items) ? c.items : []).forEach((it) => { n += Math.max(1, Number(it.qty) || 1); }); } catch { n = 0; }
        cnt.textContent = n > 99 ? '99+' : String(n); cnt.hidden = n === 0;
        cnt.parentElement.setAttribute('aria-label', n ? `Shop, ${n} in je winkelwagen` : 'Shop');
      };
      upd(); document.addEventListener('rp-cart', upd); addEventListener('storage', upd);
    }
    const b = document.getElementById('theme');
    if (!b) return;
    b.hidden = false;
    label(b);
    b.addEventListener('click', () => {
      const next = current() === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      try { localStorage.setItem('rp-theme', next); } catch { /* niets */ }
      label(b);
    });
  });
})();
