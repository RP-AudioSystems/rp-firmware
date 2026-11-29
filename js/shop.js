// Webshop RP Products: winkelwagen in de browser, prijzen en betalen via de webshop-server.
// De server rekent het bedrag zelf uit; wat hier staat is alleen voor de weergave.
(() => {
  const root = document.getElementById('shop');
  if (!root) return;
  const API = root.dataset.api;
  const $ = (id) => document.getElementById(id);
  const euro = (n) => '€ ' + n.toFixed(2).replace('.', ',');
  const KEY = 'rp-cart';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
  const save = (c) => { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* privémodus */ } };
  const COLORS = { wit: 'Wit', zwart: 'Zwart' };

  async function prices() {
    const r = await fetch(API + '/api/products');
    if (!r.ok) throw new Error('prijzen');
    return r.json();
  }

  // ---------- productpagina ----------
  if (root.dataset.page === 'product') {
    const svg = root.querySelector('.scene svg');
    let qty = 1, color = 'wit', data = null;
    const show = () => {
      $('qty').textContent = qty;
      $('color-name').textContent = COLORS[color];
      if (svg) svg.classList.toggle('zwart', color === 'zwart');
    };
    root.querySelectorAll('input[name=color]').forEach((el) =>
      el.addEventListener('change', () => { color = el.value; show(); }));
    root.querySelectorAll('.qbtn').forEach((b) =>
      b.addEventListener('click', () => { qty = Math.min(9, Math.max(1, qty + Number(b.dataset.step))); show(); }));
    // Op voorraad, of op bestelling gemaakt als je er meer wilt dan er liggen.
    const stockLine = () => {
      if (!data || !(data.products.schermschakelaar.price > 0)) return;
      const n = data.products.schermschakelaar.stock || 0;
      const el = $('stock');
      if (qty <= n) { el.className = 'stock in'; el.textContent = '● Op voorraad, binnen 1 tot 3 werkdagen verzonden'; }
      else { el.className = 'stock mto'; el.textContent = `● Wordt gemaakt op bestelling, levertijd ongeveer ${data.leadTime}`; }
    };
    root.querySelectorAll('.qbtn').forEach((b) => b.addEventListener('click', () => stockLine()));
    $('add').addEventListener('click', () => {
      save({ items: [{ product: 'schermschakelaar', color, qty }], install: $('install').checked });
      location.href = './afrekenen' + (location.pathname.endsWith('.html') ? '.html' : '');
    });
    prices().then((d) => {
      data = d;
      const p = d.products.schermschakelaar.price;
      if (p > 0) {
        $('price').textContent = euro(p);
        $('add').disabled = false;
      } else {
        $('price').textContent = 'Prijs volgt binnenkort';
        $('shop-msg').textContent = 'Bestellen kan zodra de schakelaar verkrijgbaar is.';
      }
      $('install-price').textContent = d.install.price > 0 ? '+ ' + euro(d.install.price) : '';
      stockLine();
    }).catch(() => { $('price').textContent = 'Prijs nu niet beschikbaar'; });
    show();
  }

  // ---------- afrekenen ----------
  if (root.dataset.page === 'checkout') {
    const cart = load();
    const form = $('order');
    let data = null;
    if (!cart) {
      $('lines').innerHTML = '<p class="mut">Je winkelwagen is leeg.</p>';
      return;
    }
    $('install').checked = Boolean(cart.install);

    const render = () => {
      if (!data) return;
      const country = $('country').value;
      const installAllowed = country === 'NL';
      $('install').disabled = !installAllowed;
      if (!installAllowed) $('install').checked = false;
      cart.install = $('install').checked;
      save(cart);
      const lines = $('lines');
      lines.replaceChildren();
      let total = 0;
      for (const it of cart.items) {
        const p = data.products[it.product];
        const row = document.createElement('p');
        row.className = 'line';
        const name = document.createElement('span');
        name.textContent = `${it.qty}× ${p.name} (${COLORS[it.color] || it.color})`;
        const amt = document.createElement('span');
        amt.textContent = euro(it.qty * p.price);
        row.append(name, amt);
        lines.append(row);
        total += it.qty * p.price;
      }
      const t = [];
      if (cart.install) { t.push(['Installatie', data.install.price]); total += data.install.price; }
      t.push(['Verzending', data.shipping[country] || 0]); total += data.shipping[country] || 0;
      t.push(['Totaal (incl. btw)', total]);
      const box = $('totals');
      box.replaceChildren();
      t.forEach(([k, v], i) => {
        const r = document.createElement('p');
        r.className = 'line' + (i === t.length - 1 ? ' total' : '');
        const a = document.createElement('span'); a.textContent = k;
        const b = document.createElement('span'); b.textContent = euro(v);
        r.append(a, b); box.append(r);
      });
      $('install-price').textContent = data.install.price > 0 ? '+ ' + euro(data.install.price) : '';
      const ready = data.products.schermschakelaar.price > 0;
      $('pay').disabled = !ready || !$('agree').checked;
      const m = form.querySelector('input[name=method]:checked');
      $('pay').textContent = 'Bestellen en betalen met ' + (m ? m.parentElement.textContent.trim() : 'iDEAL');
      if (!ready) $('pay-msg').textContent = 'Bestellen kan zodra de prijzen bekend zijn.';
      // Levertijd vóór het bestellen: op voorraad, of op bestelling gemaakt.
      const want = cart.items.filter((it) => it.product === 'schermschakelaar').reduce((n, it) => n + it.qty, 0);
      const have = data.products.schermschakelaar.stock || 0;
      const st = $('co-stock');
      if (st && ready) {
        st.className = 'stock ' + (want <= have ? 'in' : 'mto');
        st.textContent = want <= have
          ? '● Op voorraad, binnen 1 tot 3 werkdagen verzonden'
          : `● Wordt gemaakt op bestelling, levertijd ongeveer ${data.leadTime}`;
      }
    };

    // Straat en plaats via de postcode (PDOK, de adresservice van de overheid). Alleen voor Nederland.
    let lookupTimer;
    const lookup = () => {
      clearTimeout(lookupTimer);
      lookupTimer = setTimeout(async () => {
        const pc = $('postcode').value.replace(/\s+/g, '').toUpperCase();
        const nr = ($('number').value.match(/^\d+/) || [''])[0];
        if ($('country').value !== 'NL' || !/^\d{4}[A-Z]{2}$/.test(pc) || !nr) return;
        try {
          const q = encodeURIComponent(`postcode:${pc} and huisnummer:${nr}`);
          const r = await fetch(`https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?q=${q}&fq=type:adres&rows=1&fl=straatnaam,woonplaatsnaam`);
          const d = await r.json();
          const a = d.response && d.response.docs && d.response.docs[0];
          if (a) {
            $('street').value = a.straatnaam;
            $('city').value = a.woonplaatsnaam;
            $('addr-msg').textContent = 'Adres gevonden. Klopt het niet? Pas het gewoon aan.';
          } else {
            $('addr-msg').textContent = 'Adres niet gevonden. Vul straat en plaats zelf in.';
          }
        } catch {
          $('addr-msg').textContent = 'Vul straat en plaats zelf in.';
        }
      }, 400);
    };
    $('postcode').addEventListener('input', lookup);
    $('number').addEventListener('input', lookup);
    ['country', 'install', 'agree'].forEach((id) => $(id).addEventListener('change', render));
    form.querySelectorAll('input[name=method]').forEach((el) => el.addEventListener('change', render));

    $('pay').addEventListener('click', async () => {
      const f = Object.fromEntries(new FormData(form).entries());
      const missing = ['firstName', 'lastName', 'email', 'postcode', 'number', 'street', 'city'].filter((k) => !String(f[k] || '').trim());
      if (missing.length) { $('pay-msg').textContent = 'Vul je gegevens volledig in.'; form.querySelector(`[name=${missing[0]}]`).focus(); return; }
      $('pay').disabled = true;
      $('pay-msg').textContent = 'Je gaat zo naar de betaalpagina van Mollie…';
      try {
        const r = await fetch(API + '/api/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: cart.items, install: cart.install, method: f.method,
            customer: { firstName: f.firstName, lastName: f.lastName, email: f.email, phone: f.phone || '', country: f.country, postcode: f.postcode, number: f.number, street: f.street, city: f.city },
          }),
        });
        const d = await r.json();
        if (!r.ok || !d.checkoutUrl) throw new Error(d.error || 'Er ging iets mis');
        location.href = d.checkoutUrl;
      } catch (e) {
        $('pay-msg').textContent = e.message + '. Probeer het opnieuw of mail ons.';
        $('pay').disabled = false;
      }
    });

    prices().then((d) => { data = d; render(); })
      .catch(() => { $('pay-msg').textContent = 'De shop is nu niet bereikbaar. Probeer het later nog eens.'; });
  }

  // ---------- bedankt: echte status opvragen ----------
  if (root.dataset.page === 'thanks') {
    const ref = new URLSearchParams(location.search).get('bestelling') || '';
    const ok = /^RP-\d{4,7}-[A-Z]{2}$/.test(ref);
    $('ref').textContent = ok ? ref : '';
    if (ok && $('wd-link')) $('wd-link').href += '?bestelling=' + encodeURIComponent(ref);
    const showState = (s) => ['wait', 'paid', 'open', 'failed'].forEach((k) => { $('st-' + k).hidden = k !== s; });
    if (!ok) { showState('failed'); return; }
    let tries = 0;
    const check = async () => {
      tries++;
      try {
        const r = await fetch(API + '/api/order?ref=' + encodeURIComponent(ref));
        const d = await r.json();
        if (d.status === 'paid' || d.status === 'authorized') {
          showState('paid');
          try { localStorage.removeItem(KEY); } catch { /* niets */ }
          return;
        }
        if (['canceled', 'expired', 'failed'].includes(d.status)) { showState('failed'); return; }
      } catch { /* even later opnieuw */ }
      if (tries < 10) setTimeout(check, 3000); else showState('open');
    };
    check();
  }
})();
