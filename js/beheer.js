// Beheer: prijzen van de webshop aanpassen. Het wachtwoord blijft alleen in dit tabblad (sessionStorage).
(() => {
  const root = document.getElementById('beheer');
  if (!root) return;
  const API = root.dataset.api;
  const $ = (id) => document.getElementById(id);
  const KEY = 'rp-beheer';
  let pw = '';
  try { pw = sessionStorage.getItem(KEY) || ''; } catch { pw = ''; }

  const nl = (n) => String(n ?? 0).replace('.', ',');
  const num = (s) => Number(String(s).trim().replace(/\s/g, '').replace(',', '.'));

  async function call(body) {
    const r = await fetch(API + '/api/admin/prices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + pw },
      body: JSON.stringify(body),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || 'Er ging iets mis'), { status: r.status });
    return d;
  }

  function fill(d) {
    $('p-schakelaar').value = nl(d.products.schermschakelaar.price);
    $('p-install').value = nl(d.install.price);
    $('p-nl').value = nl(d.shipping.NL);
    $('p-be').value = nl(d.shipping.BE);
    $('p-lu').value = nl(d.shipping.LU);
    $('updated').textContent = d.updated ? new Date(d.updated).toLocaleString('nl-NL') : 'nog nooit';
    $('login').hidden = true;
    $('prices').hidden = false;
  }

  async function login() {
    $('login-msg').textContent = 'Bezig…';
    try {
      fill(await call({ check: true }));
      try { sessionStorage.setItem(KEY, pw); } catch { /* niets */ }
      $('login-msg').textContent = '';
    } catch (e) {
      pw = '';
      try { sessionStorage.removeItem(KEY); } catch { /* niets */ }
      $('login-msg').textContent = e.message;
    }
  }

  $('login').addEventListener('submit', (ev) => { ev.preventDefault(); pw = $('pw').value; $('pw').value = ''; login(); });
  $('prices').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const v = {
      products: { schermschakelaar: num($('p-schakelaar').value) },
      install: num($('p-install').value),
      shipping: { NL: num($('p-nl').value), BE: num($('p-be').value), LU: num($('p-lu').value) },
    };
    const all = [v.products.schermschakelaar, v.install, v.shipping.NL, v.shipping.BE, v.shipping.LU];
    if (all.some((n) => !Number.isFinite(n) || n < 0)) { $('save-msg').textContent = 'Vul overal een bedrag in, bijvoorbeeld 149,95 of 0.'; return; }
    $('save-msg').textContent = 'Opslaan…';
    try {
      fill(await call(v));
      $('save-msg').textContent = 'Opgeslagen. De shop toont de nieuwe prijzen meteen.';
    } catch (e) {
      $('save-msg').textContent = e.message;
      if (e.status === 401) { $('prices').hidden = true; $('login').hidden = false; }
    }
  });
  $('logout').addEventListener('click', () => {
    pw = '';
    try { sessionStorage.removeItem(KEY); } catch { /* niets */ }
    $('prices').hidden = true; $('login').hidden = false;
  });
  if (pw) login();
})();
