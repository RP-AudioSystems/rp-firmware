// Beheer van de webshop: overzicht, bestellingen, producten, categorieën, verzending, kortingscodes,
// winkelinstellingen en diagnoses. Het wachtwoord blijft alleen in dit tabblad (sessionStorage).
(() => {
  const root = document.getElementById('beheer');
  if (!root) return;
  const API = root.dataset.api;
  const ROOT = root.dataset.root || '/';
  const $ = (id) => document.getElementById(id);
  const KEY = 'rp-beheer';
  let pw = '';
  try { pw = sessionStorage.getItem(KEY) || ''; } catch { pw = ''; }

  const nl = (n) => (n === undefined || n === null ? '' : String(n).replace('.', ','));
  const num = (s) => { const t = String(s ?? '').trim().replace(/\s/g, '').replace(',', '.'); return t === '' ? 0 : Number(t); };
  const euro = (n) => '€ ' + (Number(n) || 0).toFixed(2).replace('.', ',');
  const when = (iso) => (iso ? new Date(iso).toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' }) : '');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const copy = (o) => JSON.parse(JSON.stringify(o));

  async function call(body, path = '/api/admin/settings') {
    const r = await fetch(API + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + pw },
      body: JSON.stringify(body),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (r.status === 401) logout('Je bent uitgelogd. Log opnieuw in.');
      throw Object.assign(new Error(d.error || 'Er ging iets mis'), { status: r.status });
    }
    return d;
  }

  // ---------- tabbladen ----------
  const tabs = [...document.querySelectorAll('#amenu a')];
  function show(tab) {
    if (!document.getElementById('pane-' + tab)) tab = 'overzicht';
    tabs.forEach((a) => (a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    document.querySelectorAll('.apane').forEach((p) => { p.hidden = p.id !== 'pane-' + tab; });
    if (tab === 'diagnoses') loadDiags();
  }
  tabs.forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); history.replaceState(null, '', '#' + a.dataset.tab); show(a.dataset.tab); window.scrollTo({ top: 0 }); }));

  // ---------- instellingen: bewerken en opslaan ----------
  let base = null;   // zoals op de server
  let E = null;      // wat je aan het bewerken bent
  let full = null;   // laatste antwoord van de server (producten, kleuren, enz.)

  function toEdit(d) {
    return {
      groups: Object.fromEntries(Object.entries(d.groups).map(([id, g]) => [id, { title: g.title, short: g.short || '', long: g.long || '', specs: g.specs || '', category: g.category || '', sort: String(g.sort ?? 0), active: Boolean(g.active), featured: Boolean(g.featured), badge: g.badge || '' }])),
      skus: Object.fromEntries(Object.entries(d.products).map(([k, p]) => [k, { price: nl(p.price), compare: p.compare ? nl(p.compare) : '', stock: String(p.stock ?? 0), colorsOff: Object.keys(p.allColors || p.colors).filter((c) => !p.colors[c]) }])),
      categories: d.categories.map((c) => ({ ...c, sort: String(c.sort ?? 0) })),
      install: nl(d.install.price),
      shipping: Object.fromEntries(Object.entries(d.shipping).map(([k, v]) => [k, nl(v)])),
      shippingSmall: Object.fromEntries(Object.entries(d.shippingSmall).map(([k, v]) => [k, nl(v)])),
      shop: { ...d.shop, freeFrom: nl(d.shop.freeFrom), maxQty: String(d.shop.maxQty), nameMax: String(d.shop.nameMax), countries: { ...d.shop.countries }, methods: { ...d.shop.methods } },
      discounts: (d.discounts || []).map((x) => ({ ...x, value: nl(x.value), min: x.min ? nl(x.min) : '', maxUses: x.maxUses ? String(x.maxUses) : '' })),
    };
  }
  function payload(e) {
    const m = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, num(v)]));
    return {
      groups: Object.fromEntries(Object.entries(e.groups).map(([id, g]) => [id, { ...g, sort: num(g.sort) }])),
      skus: Object.fromEntries(Object.entries(e.skus).map(([k, s]) => [k, { price: num(s.price), compare: num(s.compare), stock: num(s.stock), colorsOff: s.colorsOff }])),
      categories: e.categories.map((c) => ({ id: String(c.id).trim().toLowerCase(), name: c.name, parent: c.parent || '', sort: num(c.sort), visible: c.visible })),
      install: num(e.install), shipping: m(e.shipping), shippingSmall: m(e.shippingSmall),
      shop: { ...e.shop, freeFrom: num(e.shop.freeFrom), maxQty: num(e.shop.maxQty), nameMax: num(e.shop.nameMax) },
      discounts: e.discounts.map((d) => ({ code: String(d.code).trim().toUpperCase(), type: d.type, value: num(d.value), min: num(d.min), from: d.from || '', until: d.until || '', maxUses: num(d.maxUses), active: d.active, note: d.note || '' })),
    };
  }
  const dirty = () => base && JSON.stringify(payload(E)) !== JSON.stringify(payload(base));
  function changed() {
    $('savebar').hidden = !dirty();
    $('save-msg').textContent = 'Je hebt wijzigingen die nog niet zijn opgeslagen.';
    $('save-msg').className = '';
  }
  window.addEventListener('beforeunload', (e) => { if (dirty()) { e.preventDefault(); e.returnValue = ''; } });

  // Velden met data-k="shop.freeFrom" enzovoort
  const getPath = (o, p) => p.split('.').reduce((a, k) => (a ? a[k] : undefined), o);
  const setPath = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };
  function bindSimple() {
    document.querySelectorAll('[data-k]').forEach((i) => {
      const v = getPath(E, i.dataset.k);
      if (i.type === 'checkbox') i.checked = Boolean(v); else i.value = v ?? '';
    });
  }
  document.querySelectorAll('[data-k]').forEach((i) => i.addEventListener(i.type === 'checkbox' ? 'change' : 'input', () => {
    setPath(E, i.dataset.k, i.type === 'checkbox' ? i.checked : i.value);
    changed();
    if (i.dataset.k === 'shop.open') renderOverview();
  }));

  // Kleine bouwstenen voor formulieren
  function input(obj, key, opts = {}) {
    const i = el(opts.area ? 'textarea' : 'input');
    if (opts.area) i.rows = opts.rows || 3;
    if (opts.num) i.inputMode = 'decimal';
    if (opts.type) i.type = opts.type;
    if (opts.max) i.maxLength = opts.max;
    if (opts.ph) i.placeholder = opts.ph;
    i.value = obj[key] ?? '';
    i.addEventListener('input', () => { obj[key] = i.value; changed(); if (opts.on) opts.on(); });
    return i;
  }
  function check(obj, key, label, on) {
    const l = el('label', 'check');
    const i = el('input'); i.type = 'checkbox'; i.checked = Boolean(obj[key]);
    i.addEventListener('change', () => { obj[key] = i.checked; changed(); if (on) on(); });
    l.append(i, el('span', '', label));
    return l;
  }
  function select(obj, key, options, on) {
    const s = el('select');
    for (const [v, t] of options) { const o = el('option', '', t); o.value = v; s.append(o); }
    s.value = obj[key] ?? '';
    s.addEventListener('change', () => { obj[key] = s.value; changed(); if (on) on(); });
    return s;
  }
  const field = (label, control, cls = '') => { const l = el('label', cls); l.append(el('span', '', label), control); return l; };

  // ---------- producten ----------
  function catOptions() {
    const out = [['', '(geen categorie)']];
    const tops = E.categories.filter((c) => !c.parent);
    for (const t of tops) {
      out.push([t.id, t.name]);
      for (const s of E.categories.filter((c) => c.parent === t.id)) out.push([s.id, '— ' + s.name]);
    }
    return out;
  }
  function renderProducts() {
    const box = $('prod-list');
    box.replaceChildren();
    const ids = Object.keys(E.groups).sort((a, b) => num(E.groups[a].sort) - num(E.groups[b].sort));
    for (const id of ids) {
      const g = E.groups[id], fg = full.groups[id];
      const card = el('details', 'card pedit');
      if (ids.length <= 1) card.open = true;
      const sum = el('summary');
      const th = el('img', 'pthumb'); th.src = ROOT + fg.images[0]; th.alt = ''; th.width = 48; th.height = 48;
      const t = el('span', 'ptitle'); t.append(el('b', '', g.title), el('span', 'small mut', ' ' + (g.active ? 'In de winkel' : 'Verborgen') + (g.featured ? ' · uitgelicht' : '') + (g.badge ? ' · ' + g.badge : '')));
      sum.append(th, t);
      card.append(sum);
      const redraw = () => { t.lastChild.textContent = ' ' + (g.active ? 'In de winkel' : 'Verborgen') + (g.featured ? ' · uitgelicht' : '') + (g.badge ? ' · ' + g.badge : ''); t.firstChild.textContent = g.title; };
      const top = el('div', 'prow');
      top.append(check(g, 'active', 'Zichtbaar in de winkel', redraw), check(g, 'featured', 'Uitgelicht op de startpagina van de winkel', redraw));
      const view = el('a', 'small', 'Bekijk in de winkel ↗'); view.href = root.dataset.product + '?p=' + id; view.target = '_blank'; view.rel = 'noopener';
      top.append(view);
      const f = el('div', 'fields');
      f.append(
        field('Naam', input(g, 'title', { max: 60, on: redraw })),
        field('Categorie', select(g, 'category', catOptions())),
        field('Label op de foto', select(g, 'badge', [['', 'Geen'], ['Nieuw', 'Nieuw'], ['Sale', 'Sale'], ['Populair', 'Populair'], ['Cadeautip', 'Cadeautip'], ['Op = op', 'Op = op']], redraw)),
        field('Volgorde (laag = eerst)', input(g, 'sort', { num: true })),
      );
      const f2 = el('div', 'fields one');
      f2.append(
        field('Korte tekst (op de productkaart)', input(g, 'short', { max: 200 })),
        field('Omschrijving (lege regel = nieuwe alinea)', input(g, 'long', { area: true, rows: 5, max: 3000 })),
        field('Specificaties (één per regel, "Naam: waarde")', input(g, 'specs', { area: true, rows: 4, max: 1500 })),
      );
      // uitvoeringen
      const tbl = el('table', 'atable');
      const head = el('tr'); ['Uitvoering', 'Prijs', 'Van-prijs (doorgestreept)', 'Voorraad', 'Kleuren te koop'].forEach((h) => head.append(el('th', '', h)));
      const thead = el('thead'); thead.append(head);
      const tb = el('tbody');
      for (const [k, p] of Object.entries(full.products).filter(([, p]) => p.group === id)) {
        const s = E.skus[k];
        const tr = el('tr');
        tr.append(el('th', '', p.unit || '1 stuk'));
        const tdp = el('td'); tdp.append(input(s, 'price', { num: true })); tr.append(tdp);
        const tdc = el('td'); tdc.append(input(s, 'compare', { num: true, ph: 'geen' })); tr.append(tdc);
        const tds = el('td');
        if (p.kind === 'switch') tds.append(input(s, 'stock', { num: true })); else tds.append(el('span', 'small mut', 'op bestelling'));
        tr.append(tds);
        const tdk = el('td', 'colors');
        for (const [c, name] of Object.entries(p.allColors || p.colors)) {
          const l = el('label', 'check sm');
          const i = el('input'); i.type = 'checkbox'; i.checked = !s.colorsOff.includes(c);
          i.addEventListener('change', () => { s.colorsOff = i.checked ? s.colorsOff.filter((x) => x !== c) : [...s.colorsOff, c]; changed(); });
          l.append(i, el('span', '', name));
          tdk.append(l);
        }
        tr.append(tdk);
        tb.append(tr);
      }
      tbl.append(thead, tb);
      const wrap = el('div', 'tablewrap'); wrap.append(tbl);
      const body = el('div', 'pbody');
      body.append(top, f, f2, el('h3', '', 'Uitvoeringen en prijzen'), wrap, el('p', 'small mut', 'Prijzen in euro, inclusief btw. 0 = nog niet te koop. Voorraad telt na elke betaalde bestelling vanzelf af; bij 0 wordt de schakelaar op bestelling gemaakt.'));
      card.append(body);
      box.append(card);
    }
  }

  // ---------- categorieën ----------
  function renderCats() {
    const tb = $('cat-table').querySelector('tbody');
    tb.replaceChildren();
    E.categories.forEach((c, idx) => {
      const tr = el('tr');
      const td = (x) => { const d = el('td'); d.append(x); return d; };
      const parents = [['', '(hoofdcategorie)'], ...E.categories.filter((x) => !x.parent && x !== c).map((x) => [x.id, x.name])];
      const used = Object.values(E.groups).filter((g) => g.category === c.id).length + E.categories.filter((x) => x.parent === c.id).length;
      const del = el('button', 'linkbtn', 'Verwijderen'); del.type = 'button';
      del.disabled = used > 0; del.title = used ? 'Er hangen nog producten of subcategorieën onder' : '';
      del.addEventListener('click', () => { E.categories.splice(idx, 1); changed(); renderCats(); renderProducts(); });
      tr.append(td(input(c, 'name', { max: 40, on: () => renderProducts() })), td(input(c, 'id', { max: 30 })), td(select(c, 'parent', parents, () => renderCats())), td(input(c, 'sort', { num: true })), td(check(c, 'visible', '')), td(del));
      tb.append(tr);
    });
  }
  $('cat-add').addEventListener('click', () => {
    let n = 1; while (E.categories.some((c) => c.id === 'nieuw-' + n)) n++;
    E.categories.push({ id: 'nieuw-' + n, name: 'Nieuwe categorie', parent: '', sort: String(E.categories.length + 1), visible: true });
    changed(); renderCats(); renderProducts();
  });

  // ---------- kortingscodes ----------
  function renderDiscounts() {
    const box = $('disc-list');
    box.replaceChildren();
    if (!E.discounts.length) box.append(el('p', 'mut', 'Nog geen kortingscodes.'));
    E.discounts.forEach((d, idx) => {
      const c = el('div', 'card dcard');
      const head = el('div', 'prow');
      const used = (base.discounts.find((x) => x.code === d.code) || {}).used || 0;
      head.append(el('b', 'dcode', d.code || 'NIEUW'), check(d, 'active', 'Actief'), el('span', 'small mut', `${used}× gebruikt${num(d.maxUses) ? ' van ' + num(d.maxUses) : ''}`));
      const del = el('button', 'linkbtn', 'Verwijderen'); del.type = 'button';
      del.addEventListener('click', () => { if (confirm(`Kortingscode ${d.code} verwijderen?`)) { E.discounts.splice(idx, 1); changed(); renderDiscounts(); } });
      head.append(del);
      const f = el('div', 'fields four');
      const val = input(d, 'value', { num: true });
      const vlab = field(d.type === 'eur' ? 'Bedrag (€)' : 'Percentage', val);
      const toggle = () => { vlab.hidden = d.type === 'ship'; vlab.firstChild.textContent = d.type === 'eur' ? 'Bedrag (€)' : 'Percentage'; };
      f.append(
        field('Code', input(d, 'code', { max: 20, on: () => { head.firstChild.textContent = d.code.toUpperCase(); } })),
        field('Soort', select(d, 'type', [['pct', 'Procent korting'], ['eur', 'Vast bedrag'], ['ship', 'Gratis verzending']], toggle)),
        vlab,
        field('Vanaf bestelbedrag (€)', input(d, 'min', { num: true, ph: 'geen' })),
        field('Geldig vanaf', input(d, 'from', { type: 'date' })),
        field('Geldig tot en met', input(d, 'until', { type: 'date' })),
        field('Maximaal aantal keer', input(d, 'maxUses', { num: true, ph: 'onbeperkt' })),
        field('Notitie (alleen voor jou)', input(d, 'note', { max: 80 })),
      );
      toggle();
      c.append(head, f);
      box.append(c);
    });
  }
  $('disc-add').addEventListener('click', () => {
    E.discounts.push({ code: '', type: 'pct', value: '10', min: '', from: '', until: '', maxUses: '', active: true, note: '' });
    changed(); renderDiscounts();
    const last = $('disc-list').lastElementChild.querySelector('.fields input');
    if (last) last.focus();
  });

  // ---------- bestellingen ----------
  let orders = [];
  const NICE = (k) => (full && full.products[k] ? full.products[k].name + (full.products[k].unit && full.products[k].unit !== '1 stuk' ? ` (${full.products[k].unit})` : '') : k);
  const state = (o) => (o.withdrawn ? 'withdrawn' : o.done ? 'done' : o.track ? 'shipped' : 'open');
  function download(blob, name) { const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); }
  function orderCard(o) {
    const c = el('div', 'card ocard');
    const head = el('div', 'ohead');
    head.append(el('b', '', o.ref), el('span', 'small mut', when(o.created)), el('b', 'oamt', euro(o.total)));
    const tags = el('div', 'otags');
    const st = state(o);
    tags.append(el('span', 'badge st-' + st, { open: 'Nog te doen', shipped: 'Verzonden', done: 'Afgehandeld', withdrawn: 'Herroepen' }[st]));
    if (o.mto) tags.append(el('span', 'badge', 'Op bestelling maken'));
    if (o.install) tags.append(el('span', 'badge', 'Installatie'));
    if (o.items.some((it) => it.names)) tags.append(el('span', 'badge', 'Met naam'));
    if (o.code) tags.append(el('span', 'badge', `Code ${o.code}`));
    if (o.items.some((it) => it.card)) tags.append(el('span', 'badge', 'Visitekaartje'));
    const grid = el('div', 'ogrid');
    const what = el('div');
    what.append(el('p', 'small mut', 'Bestelling'));
    const ul = el('ul', 'olines');
    for (const it of o.items) {
      const li = el('li', '', `${it.qty}× ${NICE(it.product)}${it.color ? ' · ' + ((full.products[it.product] && (full.products[it.product].allColors || {})[it.color]) || it.color) : ''}`);
      if (it.names) li.append(el('br'), el('span', 'small mut', 'Namen: ' + it.names.join(', ')));
      if (it.card) {
        li.append(el('br'), el('span', 'small mut', `QR (${it.card.type}): ${it.card.qr} · ${it.card.lines.filter(Boolean).join(' / ')}`), el('br'));
        const dl = el('button', 'linkbtn small', 'STL opnieuw maken en downloaden'); dl.type = 'button';
        dl.addEventListener('click', async () => {
          dl.textContent = 'Bezig…';
          try {
            await RPCard.fonts(); const logo = await RPCard.loadLogo(ROOT);
            const r = RPCard.makeSTL({ ...it.card, color: it.color }, logo);
            download(new Blob([r.buf], { type: 'model/stl' }), `visitekaartje-${o.ref}-${(it.card.lines[0] || 'kaart').replace(/[^\w]+/g, '-')}.stl`);
            dl.textContent = 'STL opnieuw maken en downloaden';
          } catch (e) { dl.textContent = e.message; }
        });
        li.append(dl);
      }
      ul.append(li);
    }
    what.append(ul);
    const who = el('div');
    who.append(el('p', 'small mut', 'Klant'), el('p', '', o.name));
    if (o.address) who.append(el('p', 'small', `${o.address} (${o.country})`));
    if (o.email) { const a = el('a', 'small', o.email); a.href = 'mailto:' + o.email + '?subject=' + encodeURIComponent('Je bestelling ' + o.ref); who.append(a); }
    if (o.phone) who.append(el('p', 'small', o.phone));
    grid.append(what, who);
    c.append(head, tags, grid);
    // verzenden
    if (o.track) {
      c.append(el('p', 'ok small', `Verzonden ${when(o.shipped)} · ${o.track}`));
    } else if (!o.withdrawn) {
      const f = el('form', 'ship');
      const i = el('input'); i.name = 'code'; i.placeholder = 'DHL-code'; i.autocomplete = 'off'; i.required = true;
      const b = el('button', 'btn', 'Verzonden'); b.type = 'submit';
      const msg = el('p', 'small mut');
      f.append(i, b);
      f.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const code = i.value.replace(/\s/g, '').toUpperCase();
        if (!code) return;
        if (!confirm(`Track & trace ${code} versturen naar de klant van ${o.ref}?`)) return;
        msg.textContent = 'Versturen…'; b.disabled = true;
        try { await call({ ref: o.ref, code }, '/api/admin/ship'); await loadOrders(); }
        catch (e) { msg.textContent = e.message; b.disabled = false; }
      });
      c.append(f, msg);
    }
    // notitie en afhandelen
    const foot = el('div', 'ofoot');
    const note = el('textarea'); note.rows = 1; note.placeholder = 'Notitie (alleen voor jou)'; note.value = o.note || ''; note.maxLength = 1000;
    const saveNote = el('button', 'btn alt', 'Notitie opslaan'); saveNote.type = 'button'; saveNote.hidden = true;
    note.addEventListener('input', () => { saveNote.hidden = note.value === (o.note || ''); });
    saveNote.addEventListener('click', async () => { try { await call({ ref: o.ref, note: note.value }, '/api/admin/order'); o.note = note.value; saveNote.hidden = true; } catch (e) { alert(e.message); } });
    const done = el('button', 'btn alt', o.done ? 'Weer openzetten' : 'Afgehandeld'); done.type = 'button';
    done.addEventListener('click', async () => { try { await call({ ref: o.ref, done: !o.done }, '/api/admin/order'); await loadOrders(); } catch (e) { alert(e.message); } });
    foot.append(note, saveNote, done);
    c.append(foot);
    if (o.withdrawn) c.append(el('p', 'small warn', `Herroepen op ${when(o.withdrawn)}. Terugbetalen gaat in Mollie: Betalingen, de betaling openen, Terugbetalen.`));
    return c;
  }
  function renderOrders() {
    const q = $('o-search').value.trim().toLowerCase();
    const f = $('o-filter').value;
    let list = orders.filter((o) => f === 'all' || state(o) === f);
    if (q) list = list.filter((o) => [o.ref, o.name, o.email, o.address, o.track].join(' ').toLowerCase().includes(q));
    const box = $('order-list');
    box.replaceChildren(...list.map(orderCard));
    if (!list.length) box.append(el('p', 'mut', orders.length ? 'Geen bestellingen in deze selectie.' : 'Nog geen betaalde bestellingen.'));
    const open = orders.filter((o) => state(o) === 'open').length;
    $('n-open').textContent = open ? String(open) : '';
  }
  $('o-search').addEventListener('input', renderOrders);
  $('o-filter').addEventListener('change', renderOrders);
  $('o-csv').addEventListener('click', () => {
    const rows = [['Bestelnummer', 'Datum', 'Naam', 'E-mail', 'Telefoon', 'Adres', 'Land', 'Totaal', 'Korting', 'Code', 'Producten', 'Status', 'Track & trace']];
    for (const o of orders) rows.push([o.ref, o.created, o.name, o.email, o.phone, o.address, o.country, String(o.total).replace('.', ','), String(o.discount || 0).replace('.', ','), o.code, o.items.map((it) => `${it.qty}x ${NICE(it.product)}${it.names ? ' (' + it.names.join(', ') + ')' : ''}`).join(' | '), state(o), o.track]);
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const a = el('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `bestellingen-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.append(a); a.click(); a.remove();
  });
  async function loadOrders() {
    try {
      orders = (await call({}, '/api/admin/orders')).orders;
      renderOrders();
      renderOverview();
    } catch (e) {
      $('order-list').replaceChildren(el('p', 'mut small', e.message));
    }
  }

  // ---------- overzicht ----------
  function renderOverview() {
    if (!full) return;
    const now = new Date();
    const paid = orders.filter((o) => !o.withdrawn);
    const month = paid.filter((o) => { const d = new Date(o.created); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); });
    const sum = (l) => l.reduce((a, o) => a + (o.total || 0), 0);
    const open = orders.filter((o) => state(o) === 'open');
    const k = $('kpis');
    k.replaceChildren();
    for (const [label, value, sub] of [
      ['Omzet deze maand', euro(sum(month)), `${month.length} bestelling${month.length === 1 ? '' : 'en'}`],
      ['Nog te doen', String(open.length), open.length ? 'bestellingen verzenden of afhandelen' : 'alles is bij'],
      ['Gemiddelde bestelling', paid.length ? euro(sum(paid) / paid.length) : '–', `${paid.length} bestellingen in totaal`],
      ['Schakelaars op voorraad', String(num(E.skus.schermschakelaar ? E.skus.schermschakelaar.stock : 0)), 'daarna op bestelling'],
    ]) { const c = el('div', 'kpi'); c.append(el('span', 'small mut', label), el('b', '', value), el('span', 'small mut', sub)); k.append(c); }
    const todo = $('todo');
    todo.replaceChildren();
    if (!open.length) todo.append(el('p', 'mut', 'Niets te doen. 🎉'));
    for (const o of open.slice(0, 6)) {
      const a = el('a', 'todo', `${o.ref} · ${o.name} · ${euro(o.total)}${o.install ? ' · installatie' : ''}`); a.href = '#bestellingen';
      a.addEventListener('click', (e) => { e.preventDefault(); $('o-filter').value = 'open'; $('o-search').value = o.ref; renderOrders(); show('bestellingen'); });
      todo.append(a);
    }
    const wd = orders.filter((o) => o.withdrawn && !o.done);
    if (wd.length) todo.append(el('p', 'small warn', `${wd.length} herroeping${wd.length === 1 ? '' : 'en'}: terugbetalen in Mollie en daarna op Afgehandeld zetten.`));
    if (diagUnread) todo.append(el('p', 'small', `${diagUnread} ongelezen diagnose${diagUnread === 1 ? '' : 's'} uit de app.`));
    const st = $('status');
    st.replaceChildren();
    const vis = Object.values(E.groups).filter((g) => g.active).length;
    const act = E.discounts.filter((d) => d.active).length;
    for (const [ok, t] of [
      [E.shop.open, E.shop.open ? 'Bestellen staat aan' : 'Vakantiestand: bestellen staat uit'],
      [true, `${vis} van ${Object.keys(E.groups).length} producten zichtbaar`],
      [true, E.shop.announce ? `Mededeling: "${E.shop.announce}"` : 'Geen mededeling bovenaan de winkel'],
      [true, num(E.shop.freeFrom) > 0 ? `Gratis verzending vanaf ${euro(num(E.shop.freeFrom))}` : 'Geen gratis verzending'],
      [true, act ? `${act} actieve kortingscode${act === 1 ? '' : 's'}` : 'Geen actieve kortingscodes'],
    ]) st.append(el('p', 'stat ' + (ok ? 'in' : 'warn'), '● ' + t));
    // omzet per maand (laatste 6)
    const bars = $('bars');
    bars.replaceChildren();
    const months = [];
    for (let i = 5; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); months.push([d, sum(paid.filter((o) => { const x = new Date(o.created); return x.getMonth() === d.getMonth() && x.getFullYear() === d.getFullYear(); }))]); }
    const max = Math.max(1, ...months.map((m) => m[1]));
    for (const [d, v] of months) {
      const b = el('div', 'barc');
      const fill = el('span', 'barf'); fill.style.height = Math.max(2, (v / max) * 100) + '%'; fill.title = euro(v);
      const col = el('div', 'bart'); col.append(fill);
      b.append(el('span', 'small', v ? euro(v) : ''), col, el('span', 'small mut', d.toLocaleString('nl-NL', { month: 'short' })));
      bars.append(b);
    }
  }

  // ---------- diagnoses ----------
  let diagUnread = 0;
  async function loadDiags(countOnly) {
    try {
      const d = await call({}, '/api/admin/diags');
      diagUnread = d.diags.filter((x) => !x.read).length;
      $('n-diag').textContent = diagUnread ? String(diagUnread) : '';
      if (countOnly) { renderOverview(); return; }
      const box = $('diag-list');
      box.replaceChildren();
      if (!d.diags.length) box.append(el('p', 'mut', 'Geen diagnoses.'));
      for (const x of d.diags) {
        const c = el('details', 'card dg' + (x.read ? '' : ' unread'));
        const s = el('summary');
        s.append(el('b', '', x.id), el('span', 'small mut', ` ${when(x.at)} · ${x.name || 'Schakelaar'} · ${x.sw || ''} · fw ${x.fw || '?'}`));
        c.append(s);
        const body = el('div', 'pbody');
        body.append(el('p', '', x.note || '(geen omschrijving)'));
        if (x.email) { const a = el('a', 'small', x.email); a.href = 'mailto:' + x.email + '?subject=' + encodeURIComponent('Je diagnose ' + x.id); body.append(a); }
        const pre = el('pre', 'report', 'Laden…');
        body.append(pre);
        const rb = el('button', 'btn alt', x.read ? 'Markeer als ongelezen' : 'Markeer als gelezen'); rb.type = 'button';
        rb.addEventListener('click', async () => { await call({ id: x.id, read: !x.read }, '/api/admin/diag'); loadDiags(); });
        body.append(rb);
        c.append(body);
        c.addEventListener('toggle', async () => {
          if (!c.open || pre.dataset.done) return;
          try { const r = await call({ id: x.id }, '/api/admin/diag'); pre.textContent = r.diag.report; pre.dataset.done = '1'; } catch (e) { pre.textContent = e.message; }
        });
        box.append(c);
      }
      renderOverview();
    } catch (e) {
      $('diag-list').replaceChildren(el('p', 'mut small', e.message));
    }
  }

  // ---------- opslaan ----------
  function fill(d) {
    full = d;
    base = toEdit(d);
    E = toEdit(d);
    bindSimple();
    renderProducts();
    renderCats();
    renderDiscounts();
    renderOverview();
    changed();
  }
  $('save').addEventListener('click', async () => {
    $('save').disabled = true;
    $('save-msg').textContent = 'Opslaan…';
    try {
      fill(await call(payload(E)));
      $('savebar').hidden = false;
      $('save-msg').textContent = 'Opgeslagen. De winkel toont het meteen.';
      $('save-msg').className = 'ok';
      setTimeout(() => { if (!dirty()) $('savebar').hidden = true; }, 2500);
    } catch (e) {
      $('save-msg').textContent = e.message;
      $('save-msg').className = 'warn';
    }
    $('save').disabled = false;
  });
  $('undo').addEventListener('click', () => { if (full) fill(full); });

  // ---------- inloggen ----------
  async function login() {
    $('login-msg').textContent = 'Bezig…';
    try {
      const d = await call({ check: true });
      try { sessionStorage.setItem(KEY, pw); } catch { /* niets */ }
      $('login').hidden = true;
      $('admin').hidden = false;
      fill(d);
      show((location.hash || '#overzicht').slice(1));
      loadOrders();
      loadDiags(true);
      $('login-msg').textContent = '';
    } catch (e) {
      pw = '';
      try { sessionStorage.removeItem(KEY); } catch { /* niets */ }
      $('login-msg').textContent = e.message;
    }
  }
  function logout(msg) {
    pw = '';
    try { sessionStorage.removeItem(KEY); } catch { /* niets */ }
    $('admin').hidden = true; $('login').hidden = false;
    $('login-msg').textContent = msg || '';
  }
  $('login').addEventListener('submit', (ev) => { ev.preventDefault(); pw = $('pw').value; $('pw').value = ''; login(); });
  $('logout').addEventListener('click', () => { if (!dirty() || confirm('Je hebt niet-opgeslagen wijzigingen. Toch uitloggen?')) logout(); });
  if (pw) login();
})();
