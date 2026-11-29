// Licht/donker: volgt het systeem, tenzij je zelf kiest. De keuze blijft bewaard op dit apparaat.
(() => {
  const root = document.documentElement;
  let saved = null;
  try { saved = localStorage.getItem('rp-theme'); } catch { saved = null; }
  if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
  const current = () => root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const label = (b) => b.setAttribute('aria-label', current() === 'dark' ? 'Licht thema gebruiken' : 'Donker thema gebruiken');
  document.addEventListener('DOMContentLoaded', () => {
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
