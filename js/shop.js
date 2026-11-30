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
  const emptyCart = () => ({ items: [], install: false });
  const cartOf = () => { const c = load(); return c && Array.isArray(c.items) ? c : emptyCart(); };
  const colorName = (data, it) => (data && data.products[it.product] && data.products[it.product].colors[it.color]) || COLORS[it.color] || it.color;
  const label = (p) => p.name + (p.unit && p.unit !== '1 stuk' ? ', ' + p.unit : '');
  const splitNames = (t) => String(t || '').split(/[\n,;]+/).map((n) => n.trim()).filter(Boolean);
  const checkoutUrl = () => './afrekenen' + (location.pathname.endsWith('.html') ? '.html' : '');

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
      const c = cartOf();
      const same = c.items.find((it) => it.product === 'schermschakelaar' && it.color === color);
      if (same) same.qty = Math.min(9, same.qty + qty); else c.items.push({ product: 'schermschakelaar', color, qty });
      c.install = c.install || $('install').checked;
      save(c);
      location.href = checkoutUrl();
    });

    // Winkelwagenbalk onderaan
    const bar = () => {
      const n = cartOf().items.reduce((a, it) => a + it.qty, 0);
      $('cartbar').hidden = n === 0;
      $('cart-count').textContent = String(n);
    };
    bar();

    // 3D-prints met naam
    const euroNl = (n) => euro(Number(n) || 0);
    root.ownerDocument.querySelectorAll('.pcard').forEach((card) => {
      const size = () => card.querySelector('input[type=radio]:checked').value;
      const names = card.querySelector('.pnames');
      const msg = card.querySelector('.pmsg');
      const btn = card.querySelector('.padd');
      card.querySelectorAll('.thumb').forEach((t) => t.addEventListener('click', () => {
        card.querySelector('.pmain').src = t.dataset.src;
        card.querySelectorAll('.thumb').forEach((x) => x.classList.toggle('on', x === t));
      }));
      const refresh = () => {
        if (!data) return;
        const p = data.products[size()];
        card.querySelector('.pprice').textContent = p.price > 0 ? euroNl(p.price) : 'Prijs volgt';
        card.querySelectorAll('[data-price]').forEach((el) => {
          const q = data.products[el.dataset.price];
          el.textContent = q && q.price > 0 ? euroNl(q.price) : '';
        });
        card.querySelector('.pnames-label').textContent = p.names === 1 ? 'Naam' : `${p.names} namen`;
        names.rows = Math.min(6, Math.max(2, p.names / 2));
        names.placeholder = p.names === 1 ? 'Bijvoorbeeld: Emma' : 'Eén naam per regel, bijvoorbeeld:\nEmma\nSanne';
        const got = splitNames(names.value);
        const long = got.filter((n) => n.length > data.nameMax);
        card.querySelector('.pnames-hint').textContent = long.length
          ? `Te lang (max. ${data.nameMax} tekens): ${long.join(', ')}`
          : `${got.length} van ${p.names} ingevuld · maximaal ${data.nameMax} tekens per naam`;
        btn.disabled = !(p.price > 0) || got.length !== p.names || long.length > 0;
      };
      card.querySelectorAll('input[type=radio]').forEach((r) => r.addEventListener('change', refresh));
      names.addEventListener('input', refresh);
      btn.addEventListener('click', () => {
        const c = cartOf();
        c.items.push({ product: size(), color: card.querySelector('.pcolor').value, qty: 1, text: splitNames(names.value).join('\n') });
        save(c);
        names.value = '';
        refresh();
        msg.textContent = 'Toegevoegd aan je winkelwagen.';
        setTimeout(() => { msg.textContent = ''; }, 3000);
        bar();
      });
      card._refresh = refresh;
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
      if ($('print-time')) $('print-time').textContent = d.printTime;
      document.querySelectorAll('.pcard').forEach((c) => c._refresh && c._refresh());
    }).catch(() => { $('price').textContent = 'Prijs nu niet beschikbaar'; });
    show();
  }

  // ---------- afrekenen ----------
  if (root.dataset.page === 'checkout') {
    const cart = load();
    const form = $('order');
    let data = null;
    if (!cart || !Array.isArray(cart.items) || !cart.items.length) {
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
      if (!cart.items.length) { lines.innerHTML = '<p class="mut">Je winkelwagen is leeg.</p>'; $('pay').disabled = true; $('totals').replaceChildren(); return; }
      const hasSwitch = cart.items.some((it) => data.products[it.product] && data.products[it.product].kind === 'switch');
      $('install-row').hidden = !hasSwitch;
      if (!hasSwitch) { $('install').checked = false; cart.install = false; save(cart); }
      cart.items.forEach((it, idx) => {
        const p = data.products[it.product];
        if (!p) return;
        const row = document.createElement('div');
        row.className = 'line cline';
        const name = document.createElement('span');
        name.textContent = `${it.qty}× ${label(p)} (${colorName(data, it)})`;
        if (it.text) {
          const nm = document.createElement('small');
          nm.className = 'mut';
          nm.textContent = 'Namen: ' + splitNames(it.text).join(', ');
          name.append(document.createElement('br'), nm);
        }
        const amt = document.createElement('span');
        amt.textContent = euro(it.qty * p.price);
        const del = document.createElement('button');
        del.type = 'button'; del.className = 'linkbtn del'; del.textContent = 'Verwijderen';
        del.addEventListener('click', () => { cart.items.splice(idx, 1); save(cart); render(); });
        amt.append(document.createElement('br'), del);
        row.append(name, amt);
        lines.append(row);
        total += it.qty * p.price;
      });
      const ship = hasSwitch ? (data.shipping[country] || 0) : (data.shippingSmall[country] || 0);
      const t = [];
      if (cart.install) { t.push(['Installatie', data.install.price]); total += data.install.price; }
      t.push([hasSwitch ? 'Verzending' : 'Verzending (brievenbuspakje)', ship]); total += ship;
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
      const ready = cart.items.every((it) => data.products[it.product] && data.products[it.product].price > 0);
      $('co-personal').hidden = !cart.items.some((it) => it.text);
      $('pay').disabled = !ready || !$('agree').checked;
      const m = form.querySelector('input[name=method]:checked');
      $('pay').textContent = 'Bestellen en betalen met ' + (m ? m.parentElement.textContent.trim() : 'iDEAL');
      if (!ready) $('pay-msg').textContent = 'Bestellen kan zodra de prijzen bekend zijn.';
      // Levertijd vóór het bestellen: op voorraad, of op bestelling gemaakt.
      const want = cart.items.filter((it) => it.product === 'schermschakelaar').reduce((n, it) => n + it.qty, 0);
      const have = data.products.schermschakelaar.stock || 0;
      const st = $('co-stock');
      if (st && ready && !want) {
        st.className = 'stock mto';
        st.textContent = `● Wordt speciaal voor je geprint, klaar in ${data.printTime}`;
      } else if (st && ready) {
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
