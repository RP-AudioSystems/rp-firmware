// Herroepen: bestelnummer, naam en e-mail, dan één bevestigknop. De server mailt de bevestiging.
(() => {
  const root = document.getElementById('wd');
  if (!root) return;
  const API = root.dataset.api;
  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search).get('bestelling');
  if (q) $('wd-ref').value = q;

  $('wd-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const ref = $('wd-ref').value.trim().toUpperCase().replace(/\s/g, '');
    const name = $('wd-name').value.trim();
    const email = $('wd-email').value.trim();
    if (!/^RP-\d{4,7}-[A-Z]{2}$/.test(ref)) { $('wd-msg').textContent = 'Vul je bestelnummer in zoals het in je bevestigingsmail staat, bijvoorbeeld RP-1001-AB.'; return; }
    if (name.length < 2) { $('wd-msg').textContent = 'Vul je naam in.'; return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { $('wd-msg').textContent = 'Vul een geldig e-mailadres in.'; return; }
    $('wd-go').disabled = true;
    $('wd-msg').textContent = 'Versturen…';
    try {
      const r = await fetch(API + '/api/withdraw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref, name, email }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Er ging iets mis');
      $('wd-when').textContent = new Date(d.at).toLocaleString('nl-NL', { dateStyle: 'long', timeStyle: 'short' });
      $('wd-ref-done').textContent = ref;
      $('wd-form').hidden = true;
      $('wd-done').hidden = false;
    } catch (e) {
      $('wd-msg').textContent = e.message + '. Lukt het niet? Mail dan naar info@rpproducts.nl.';
      $('wd-go').disabled = false;
    }
  });
})();
