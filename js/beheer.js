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

  async function call(body, path = '/api/admin/prices') {
    const r = await fetch(API + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + pw },
      body: JSON.stringify(body),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || 'Er ging iets mis'), { status: r.status });
    return d;
  }

  function fill(d) {
    const box = $('p-products');
    box.replaceChildren();
    for (const [k, p] of Object.entries(d.products)) {
      const l = document.createElement('label');
      l.textContent = p.name + (p.unit && p.unit !== '1 stuk' ? ', ' + p.unit : '');
      const i = document.createElement('input');
      i.inputMode = 'decimal'; i.required = true; i.dataset.key = k; i.value = nl(p.price);
      l.append(i); box.append(l);
    }
    $('s-nl').value = nl(d.shippingSmall.NL);
    $('s-be').value = nl(d.shippingSmall.BE);
    $('s-lu').value = nl(d.shippingSmall.LU);
    $('print-time').value = d.printTime || '';
    $('p-install').value = nl(d.install.price);
    $('p-nl').value = nl(d.shipping.NL);
    $('p-be').value = nl(d.shipping.BE);
    $('p-lu').value = nl(d.shipping.LU);
    $('s-schakelaar').value = String(d.products.schermschakelaar.stock ?? 0);
    $('lead').value = d.leadTime || '';
    $('updated').textContent = d.updated ? new Date(d.updated).toLocaleString('nl-NL') : 'nog nooit';
    $('login').hidden = true;
    $('prices').hidden = false;
    $('orders').hidden = false;
  }

  // ---------- bestellingen ----------
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const euro = (n) => '€ ' + (Number(n) || 0).toFixed(2).replace('.', ',');
  const when = (iso) => (iso ? new Date(iso).toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' }) : '');

  function orderHtml(o) {
    const nice = { schermschakelaar: 'Schermschakelaar', kerstbal_1: 'Kerstbal', kerstbal_3: 'Kerstballen (3)', sleutelhanger_1: 'Sleutelhanger', sleutelhanger_3: 'Sleutelhangers (3)', plaatskaartjes_6: 'Plaatskaartjes (6)', plaatskaartjes_12: 'Plaatskaartjes (12)' };
    const what = o.items.map((it) => `${it.qty}× ${nice[it.product] || it.product}${it.color ? ' ' + it.color : ''}${it.names ? ' — ' + it.names.join(', ') : ''}`).join('<br>');
    const tags = (o.mto ? '<span class="badge">Op bestelling maken</span>' : '') + (o.install ? '<span class="badge">Installatie</span>' : '') + (o.withdrawn ? `<span class="badge wd">Herroepen ${esc(when(o.withdrawn))}</span>` : '');
    const ship = o.track
      ? `<p class="ok">Verzonden ${esc(when(o.shipped))} · ${esc(o.track)}</p>`
      : `<form class="ship" data-ref="${esc(o.ref)}"><input name="code" placeholder="DHL-code" autocomplete="off" required><button class="btn" type="submit">Verzonden</button></form><p class="small mut" data-msg></p>`;
    return `<div class="order"><div class="ohead"><b>${esc(o.ref)}</b><span>${esc(euro(o.total))}</span></div><div class="meta">${esc(o.name)} · ${esc(when(o.created))}<br>${what.split('<br>').map(esc).join('<br>')}${tags}</div>${ship}</div>`;
  }

  async function loadOrders() {
    try {
      const d = await call({}, '/api/admin/orders');
      $('order-list').innerHTML = d.orders.length ? d.orders.map(orderHtml).join('') : '<p class="mut small">Nog geen betaalde bestellingen.</p>';
    } catch (e) {
      $('order-list').innerHTML = `<p class="mut small">${esc(e.message)}</p>`;
    }
  }

  $('order-list').addEventListener('submit', async (ev) => {
    const f = ev.target.closest('form.ship');
    if (!f) return;
    ev.preventDefault();
    const code = f.code.value.replace(/\s/g, '').toUpperCase();
    const msg = f.nextElementSibling;
    if (!confirm(`Track & trace ${code} versturen naar de klant van ${f.dataset.ref}?`)) return;
    msg.textContent = 'Versturen…';
    f.querySelector('button').disabled = true;
    try {
      await call({ ref: f.dataset.ref, code }, '/api/admin/ship');
      await loadOrders();
    } catch (e) {
      msg.textContent = e.message;
      f.querySelector('button').disabled = false;
    }
  });

  async function login() {
    $('login-msg').textContent = 'Bezig…';
    try {
      fill(await call({ check: true }));
      try { sessionStorage.setItem(KEY, pw); } catch { /* niets */ }
      loadOrders();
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
      products: Object.fromEntries([...$('p-products').querySelectorAll('input')].map((i) => [i.dataset.key, num(i.value)])),
      shippingSmall: { NL: num($('s-nl').value), BE: num($('s-be').value), LU: num($('s-lu').value) },
      printTime: $('print-time').value.trim(),
      install: num($('p-install').value),
      shipping: { NL: num($('p-nl').value), BE: num($('p-be').value), LU: num($('p-lu').value) },
      stock: { schermschakelaar: Math.trunc(num($('s-schakelaar').value)) },
      leadTime: $('lead').value.trim(),
    };
    if (!(v.stock.schermschakelaar >= 0)) { $('save-msg').textContent = 'Vul bij voorraad een aantal in, bijvoorbeeld 0 of 5.'; return; }
    const all = [...Object.values(v.products), v.install, v.shipping.NL, v.shipping.BE, v.shipping.LU, v.shippingSmall.NL, v.shippingSmall.BE, v.shippingSmall.LU];
    if (all.some((n) => !Number.isFinite(n) || n < 0)) { $('save-msg').textContent = 'Vul overal een bedrag in, bijvoorbeeld 149,95 of 0.'; return; }
    $('save-msg').textContent = 'Opslaan…';
    try {
      fill(await call(v));
      $('save-msg').textContent = 'Opgeslagen. De shop toont het meteen.';
    } catch (e) {
      $('save-msg').textContent = e.message;
      if (e.status === 401) { $('prices').hidden = true; $('orders').hidden = true; $('login').hidden = false; }
    }
  });
  $('logout').addEventListener('click', () => {
    pw = '';
    try { sessionStorage.removeItem(KEY); } catch { /* niets */ }
    $('prices').hidden = true; $('orders').hidden = true; $('login').hidden = false;
  });
  if (pw) login();
})();
