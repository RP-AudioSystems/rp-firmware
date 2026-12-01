// Webshop RP Products. Alles (producten, categorieën, prijzen, instellingen) komt van de webshop-server,
// zodat wat in beheer wordt aangepast meteen in de winkel staat. De server rekent het bedrag zelf uit;
// wat hier staat is alleen voor de weergave.
(() => {
  const root = document.getElementById('shop');
  if (!root) return;
  const D = root.dataset;
  const API = D.api;
  const ROOT = D.root || '/';
  const $ = (id) => document.getElementById(id);
  const euro = (n) => '€ ' + (Number(n) || 0).toFixed(2).replace('.', ',');
  const KEY = 'rp-cart';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
  const save = (c) => { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* privémodus */ } document.dispatchEvent(new Event('rp-cart')); };
  const cartOf = () => { const c = load(); return c && Array.isArray(c.items) ? c : { items: [], install: false, code: '' }; };
  const splitNames = (t) => String(t || '').split(/[\n,;]+/).map((n) => n.trim()).filter(Boolean);
  const unitLabel = (p) => (p.unit && p.unit !== '1 stuk' ? p.unit : '');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const img = (path) => ROOT + String(path || '').replace(/^\//, '');
  // producten met een vaste pagina (rpproducts.nl/shop-kerstbal); nieuwe producten via product?p=
  const STATIC = (D.static || '').split(',').filter(Boolean);
  const productUrl = (id) => (STATIC.includes(id) ? ROOT.replace(/\/?$/, '/') + 'shop-' + id + (/\.html$/.test(D.product) ? '.html' : '') : D.product + '?p=' + encodeURIComponent(id));
  const shopUrl = (q) => D.shop + (q ? '?' + q : '');

  let data = null;
  const api = async (path, body) => {
    const r = await fetch(API + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'De shop is nu niet bereikbaar');
    return d;
  };

  // ---------- hulpjes voor producten ----------
  const skusOf = (gid) => Object.entries(data.products).filter(([, p]) => p.group === gid).map(([k, p]) => ({ id: k, ...p }));
  const minPrice = (gid) => { const ps = skusOf(gid).map((p) => p.price).filter((n) => n > 0); return ps.length ? Math.min(...ps) : 0; };
  const onSale = (gid) => skusOf(gid).some((p) => p.compare > p.price && p.price > 0);
  const isPrint = (gid) => skusOf(gid).some((p) => p.kind === 'print' || p.kind === 'card');
  const inStock = (gid) => skusOf(gid).some((p) => p.kind === 'switch' && p.stock > 0);
  const catById = (id) => data.categories.find((c) => c.id === id);
  const inCat = (g, cid) => { if (!cid) return true; const c = catById(g.category); return Boolean(c) && (c.id === cid || c.parent === cid); };
  const groups = () => Object.values(data.groups).filter((g) => catById(g.category) || !g.category);
  const ordered = (list) => list.slice().sort((a, b) => (b.featured - a.featured) || (a.sort - b.sort));

  function card(g) {
    const a = el('a', 'pcard');
    a.href = productUrl(g.id);
    const media = el('div', 'pmedia');
    const im = el('img'); im.src = img(g.images[0]); im.alt = g.title; im.loading = 'lazy'; im.width = 600; im.height = 600;
    media.append(im);
    if (g.badge) media.append(el('span', 'pbadge', g.badge));
    else if (onSale(g.id)) media.append(el('span', 'pbadge', 'Sale'));
    a.append(media, el('h3', '', g.title), el('p', 'mut small', g.short));
    const pr = el('p', 'cprice');
    const min = minPrice(g.id);
    const many = skusOf(g.id).filter((p) => p.price > 0).length > 1;
    pr.textContent = min > 0 ? (many ? 'vanaf ' : '') + euro(min) : 'Prijs volgt';
    const sale = skusOf(g.id).find((p) => p.compare > p.price && p.price === min);
    if (sale) { const s = el('s', 'was', euro(sale.compare)); pr.append(' ', s); }
    a.append(pr);
    const st = el('p', 'stock small');
    if (isPrint(g.id)) { st.classList.add('mto'); st.textContent = `● Speciaal voor je geprint, klaar in ${data.shop.printTime}`; }
    else if (inStock(g.id)) { st.classList.add('in'); st.textContent = '● Op voorraad'; }
    else { st.classList.add('mto'); st.textContent = `● Gemaakt op bestelling, ${data.shop.leadTime}`; }
    a.append(st, el('span', 'btn alt cbtn', 'Bekijken'));
    return a;
  }

  // ---------- winkelwagen-lade (op alle winkelpagina's) ----------
  const lineTitle = (p) => p.name + (unitLabel(p) ? ', ' + unitLabel(p) : '');
  function subtotal(cart) {
    return cart.items.reduce((n, it) => { const p = data && data.products[it.product]; return n + (p ? p.price * it.qty : 0); }, 0);
  }
  function freeBar(sub, box, txt, fill) {
    const f = data && data.shop.freeFrom;
    if (!box) return;
    box.hidden = !(f > 0) || !sub;
    if (!(f > 0)) return;
    const left = f - sub;
    $(txt).textContent = left > 0 ? `Nog ${euro(left)} tot gratis verzending` : 'Je bestelling wordt gratis verzonden';
    $(fill).style.width = Math.min(100, (sub / f) * 100) + '%';
  }
  function countBadge() {
    const n = cartOf().items.reduce((a, it) => a + it.qty, 0);
    $('cart-count').hidden = n === 0;
    $('cart-count').textContent = String(n);
  }
  function cartLines(box, cart, onChange, big) {
    box.replaceChildren();
    if (!cart.items.length) { box.append(el('p', 'mut', 'Je winkelwagen is leeg.')); return; }
    cart.items.forEach((it, idx) => {
      const p = data && data.products[it.product];
      const row = el('div', 'cline' + (big ? ' big' : ''));
      if (!p) {
        row.append(el('span', 'mut', 'Dit product is niet meer te koop.'));
        const del = el('button', 'linkbtn del', 'Verwijderen'); del.type = 'button';
        del.addEventListener('click', () => { cart.items.splice(idx, 1); save(cart); onChange(); });
        row.append(del); box.append(row); return;
      }
      const g = data.groups[p.group];
      const th = el('img', 'cthumb'); th.src = img(g ? ((g.colorImages || {})[it.color] || g.images[0]) : ''); th.alt = ''; th.width = 64; th.height = 64;
      const info = el('div', 'cinfo');
      const t = el('a', 'ctitle', lineTitle(p)); t.href = productUrl(p.group);
      info.append(t, el('span', 'small mut', p.colors[it.color] || it.color));
      if (!p.colors[it.color]) info.append(el('span', 'small warn', 'Deze kleur is niet meer te koop'));
      if (it.text) info.append(el('span', 'small mut', 'Namen: ' + splitNames(it.text).join(', ')));
      if (it.card) info.append(el('span', 'small mut', `QR: ${it.card.qr} · ${it.card.lines.filter(Boolean).join(' / ')}${it.card.logo ? ' · eigen logo achterop' : ''}`));
      const right = el('div', 'cright');
      if (p.kind === 'print' || p.kind === 'card') right.append(el('span', 'small mut', `${it.qty}×`));
      else {
        const q = el('div', 'qty sm');
        const minus = el('button', 'qbtn', '−'); minus.type = 'button'; minus.setAttribute('aria-label', 'Eén minder');
        const plus = el('button', 'qbtn', '+'); plus.type = 'button'; plus.setAttribute('aria-label', 'Eén meer');
        const out = el('output', '', String(it.qty));
        minus.addEventListener('click', () => { if (it.qty > 1) { it.qty--; save(cart); onChange(); } });
        plus.addEventListener('click', () => { if (it.qty < data.shop.maxQty) { it.qty++; save(cart); onChange(); } });
        q.append(minus, out, plus); right.append(q);
      }
      right.append(el('b', '', euro(p.price * it.qty)));
      const del = el('button', 'linkbtn del', 'Verwijderen'); del.type = 'button';
      del.addEventListener('click', () => { cart.items.splice(idx, 1); if (!cart.items.some((x) => data.products[x.product] && data.products[x.product].kind === 'switch')) cart.install = false; save(cart); onChange(); });
      right.append(del);
      row.append(th, info, right);
      box.append(row);
    });
  }
  function renderDrawer() {
    if (!data) return;
    const cart = cartOf();
    cartLines($('drawer-lines'), cart, () => { renderDrawer(); countBadge(); if (page.refresh) page.refresh(); });
    const sub = subtotal(cart);
    $('drawer-sub').textContent = euro(sub);
    freeBar(sub, $('freebar'), 'free-txt', 'free-fill');
    $('drawer-pay').hidden = !cart.items.length;
  }
  let lastFocus = null;
  function openDrawer(msg) {
    lastFocus = document.activeElement;
    renderDrawer();
    $('drawer-msg').hidden = !msg;
    $('drawer-msg').textContent = msg || '';
    $('scrim').hidden = false; $('drawer').hidden = false;
    requestAnimationFrame(() => { $('drawer').classList.add('open'); $('scrim').classList.add('open'); });
    $('drawer-close').focus();
    document.body.classList.add('noscroll');
  }
  function closeDrawer() {
    $('drawer').classList.remove('open'); $('scrim').classList.remove('open');
    setTimeout(() => { $('drawer').hidden = true; $('scrim').hidden = true; }, 220);
    document.body.classList.remove('noscroll');
    if (lastFocus) lastFocus.focus();
  }
  $('cartbtn').addEventListener('click', () => openDrawer());
  $('drawer-close').addEventListener('click', closeDrawer);
  $('scrim').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('drawer').hidden) closeDrawer(); });
  // Focus binnen de lade houden
  $('drawer').addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [...$('drawer').querySelectorAll('a[href],button:not([disabled]),input,select,textarea')].filter((x) => !x.hidden && x.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });
  countBadge();
  const qs = new URLSearchParams(location.search);
  if ($('q')) $('q').value = qs.get('q') || '';

  // Mededeling en gesloten-melding uit beheer
  function banners() {
    const a = $('announce');
    if (a) { a.textContent = data.shop.announce || ''; a.hidden = !data.shop.announce; }
    const c = $('closed');
    if (c) { c.textContent = data.shop.open ? '' : (data.shop.closedMsg || 'De winkel is even gesloten.') + ' Rondkijken kan wel.'; c.hidden = data.shop.open; }
  }

  // Kruimelpad
  function crumbs(parts) {
    const n = $('crumbs');
    if (!n) return;
    n.replaceChildren();
    parts.forEach(([t, href], i) => {
      if (href && i < parts.length - 1) { const a = el('a', '', t); a.href = href; n.append(a); }
      else n.append(el('span', '', t));
    });
  }
  const catTrail = (cid) => {
    const out = [['Winkel', shopUrl()]];
    const c = catById(cid);
    if (!c) return out;
    const p = c.parent ? catById(c.parent) : null;
    if (p) out.push([p.name, shopUrl('c=' + p.id)]);
    out.push([c.name, shopUrl('c=' + c.id)]);
    return out;
  };

  const page = {};

  // ---------- overzicht: categorieën links, filters, sorteren, zoeken ----------
  if (D.page === 'catalog') {
    const state = { c: qs.get('c') || '', q: qs.get('q') || '', sort: qs.get('sort') || 'rec' };
    $('sort').value = state.sort;
    $('catbtn').addEventListener('click', () => {
      const open = $('sidenav').classList.toggle('open');
      $('catbtn').setAttribute('aria-expanded', String(open));
    });
    const setUrl = () => {
      const p = new URLSearchParams();
      if (state.c) p.set('c', state.c);
      if (state.q) p.set('q', state.q);
      if (state.sort !== 'rec') p.set('sort', state.sort);
      history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : ''));
    };
    const navCats = () => {
      const box = $('cats');
      box.replaceChildren();
      const all = groups();
      const count = (cid) => all.filter((g) => inCat(g, cid)).length;
      const link = (c, cls) => {
        const a = el('a', cls);
        a.href = shopUrl(c ? 'c=' + c.id : '');
        a.append(el('span', '', c ? c.name : 'Alle producten'), el('span', 'n', String(count(c ? c.id : ''))));
        if ((c ? c.id : '') === state.c) a.setAttribute('aria-current', 'page');
        a.addEventListener('click', (e) => { e.preventDefault(); state.c = c ? c.id : ''; state.q = ''; $('q').value = ''; $('sidenav').classList.remove('open'); render(); window.scrollTo({ top: 0 }); });
        return a;
      };
      box.append(link(null, 'top'));
      const tops = data.categories.filter((c) => !c.parent).sort((a, b) => a.sort - b.sort);
      for (const t of tops) {
        if (!count(t.id)) continue;
        box.append(link(t, 'top'));
        const subs = data.categories.filter((c) => c.parent === t.id).sort((a, b) => a.sort - b.sort);
        const open = state.c === t.id || subs.some((s) => s.id === state.c);
        for (const s of subs) if (count(s.id)) { const a = link(s, 'sub'); a.hidden = !open; box.append(a); }
      }
    };
    const render = () => {
      setUrl();
      navCats();
      const q = state.q.toLowerCase();
      const maxP = Number((document.querySelector('input[name=f-price]:checked') || {}).value || 0);
      let list = groups().filter((g) => inCat(g, state.c));
      if (q) list = list.filter((g) => [g.title, g.short, g.long, (catById(g.category) || {}).name].join(' ').toLowerCase().includes(q));
      if ($('f-name').checked) list = list.filter((g) => isPrint(g.id));
      if ($('f-sale').checked) list = list.filter((g) => onSale(g.id));
      if ($('f-stock').checked) list = list.filter((g) => inStock(g.id));
      if (maxP) list = list.filter((g) => minPrice(g.id) > 0 && minPrice(g.id) <= maxP);
      const s = state.sort;
      list = s === 'price-asc' ? list.sort((a, b) => (minPrice(a.id) || 1e9) - (minPrice(b.id) || 1e9))
        : s === 'price-desc' ? list.sort((a, b) => minPrice(b.id) - minPrice(a.id))
        : s === 'name' ? list.sort((a, b) => a.title.localeCompare(b.title, 'nl')) : ordered(list);
      const c = catById(state.c);
      $('cat-title').textContent = q ? `Zoekresultaten voor "${state.q}"` : c ? c.name : 'Alle producten';
      document.title = (c ? c.name + ' · ' : '') + 'Winkel · RP Products';
      $('cat-count').textContent = list.length === 1 ? '1 product' : `${list.length} producten`;
      crumbs(q ? [['Winkel', shopUrl()], ['Zoeken', '']] : catTrail(state.c));
      // Startpagina van de winkel: banner en uitgelichte producten
      const home = !state.c && !q && !$('f-name').checked && !$('f-sale').checked && !$('f-stock').checked && !maxP;
      const feat = home ? ordered(groups().filter((g) => g.featured)) : [];
      const pr = data.shop.promo;
      const promoOn = pr ? pr.on : data.categories.some((x) => x.id === 'prints');
      $('promo').hidden = !promoOn;
      // op de startpagina van de winkel geen grote kop: de slider is de opening
      $('cat-title').classList.toggle('sr-only', home); $('cat-count').hidden = home;
      if (pr) {
        $('promo-tag').textContent = pr.tag || ''; $('promo-tag').hidden = !pr.tag;
        $('promo-title').textContent = pr.title || '';
        $('promo-text').textContent = pr.text || '';
        $('promo-btn').textContent = pr.button || ''; $('promo-btn').hidden = !(pr.button && pr.link);
        $('promo-btn').href = /^\?/.test(pr.link || '') ? shopUrl(pr.link.slice(1)) : (pr.link || '');
        if (pr.image) $('promo-img').src = img(pr.image);
      }
      slider(home, promoOn);
      $('feat-title').hidden = $('featured').hidden = !feat.length;
      $('all-title').hidden = !feat.length;
      $('featured').replaceChildren(...feat.map(card));
      $('grid').replaceChildren(...list.map(card));
      $('empty').hidden = list.length > 0;
    };
    // slider bovenaan de winkel: eerst de banner uit beheer, daarna elk product
    let sl = null;
    function slider(show, promoOn) {
      $('slider').hidden = !show;
      if (!show) { if (sl) sl.stop(); return; }
      if (sl) { sl.start(); return; }
      const track = $('slides');
      [...track.querySelectorAll('.pslide')].forEach((x) => x.remove());
      for (const g of ordered(groups())) {
        const s = el('div', 'promo pslide'); s.setAttribute('aria-roledescription', 'dia');
        const t = el('div');
        const cat = catById(g.category);
        t.append(el('span', 'tag', g.badge || (cat ? cat.name : 'RP Products')), el('h2', '', g.title), el('p', 'mut', g.short));
        const min = minPrice(g.id), many = skusOf(g.id).filter((p) => p.price > 0).length > 1;
        if (min > 0) t.append(el('p', 'slprice', (many ? 'vanaf ' : '') + euro(min)));
        const a = el('a', 'btn', 'Bekijk product'); a.href = productUrl(g.id);
        t.append(a);
        const im = el('img'); im.src = img(g.images[0]); im.alt = g.title; im.loading = 'lazy'; im.width = 900; im.height = 900;
        s.append(t, im); track.append(s);
      }
      const slides = () => [...track.children].filter((x) => !x.hidden);
      let i = 0, timer = 0;
      const dots = $('sl-dots');
      const go = (n, user) => {
        const all = slides(); if (!all.length) return;
        i = (n + all.length) % all.length;
        track.style.transform = `translateX(${-i * 100}%)`;
        all.forEach((x, k) => { x.setAttribute('aria-hidden', String(k !== i)); x.querySelectorAll('a').forEach((a) => { a.tabIndex = k === i ? 0 : -1; }); });
        [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i));
        if (user) restart();
      };
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const stop = () => { clearInterval(timer); timer = 0; };
      const restart = () => { stop(); if (!reduce && slides().length > 1) timer = setInterval(() => go(i + 1), 6000); };
      dots.replaceChildren(...slides().map((_, k) => { const d = el('button'); d.type = 'button'; d.setAttribute('aria-label', `Dia ${k + 1}`); d.addEventListener('click', () => go(k, true)); return d; }));
      $('sl-prev').addEventListener('click', () => go(i - 1, true));
      $('sl-next').addEventListener('click', () => go(i + 1, true));
      const box = $('slider');
      box.addEventListener('mouseenter', stop); box.addEventListener('mouseleave', restart);
      box.addEventListener('focusin', stop); box.addEventListener('focusout', restart);
      // vegen op de telefoon
      let x0 = null;
      box.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; stop(); }, { passive: true });
      box.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1), true); else restart(); });
      document.addEventListener('visibilitychange', () => (document.hidden ? stop() : restart()));
      const multi = slides().length > 1;
      $('sl-prev').hidden = $('sl-next').hidden = dots.hidden = !multi;
      sl = { start: restart, stop };
      go(0); restart();
    }
    $('search').addEventListener('submit', (e) => { e.preventDefault(); state.q = $('q').value.trim(); state.c = ''; render(); });
    $('q').addEventListener('input', () => { state.q = $('q').value.trim(); render(); });
    $('sort').addEventListener('change', () => { state.sort = $('sort').value; render(); });
    document.querySelectorAll('.filters input').forEach((i) => i.addEventListener('change', render));
    page.refresh = () => {};
    page.start = render;
  }

  // ---------- productpagina ----------
  if (D.page === 'product') {
    const gid = qs.get('p') || document.body.dataset.pid || '';
    let sku = '', color = '', qty = 1;
    page.start = () => {
      const g = data.groups[gid];
      if (!g) {
        $('p-title').textContent = 'Dit product bestaat niet (meer)';
        $('p-short').textContent = '';
        $('p-add').hidden = true; $('p-qty-box').hidden = true;
        crumbs([['Winkel', shopUrl()], ['Niet gevonden', '']]);
        return;
      }
      document.title = g.title + ' · Winkel · RP Products';
      crumbs([...catTrail(g.category), [g.title, '']]);
      const skus = skusOf(gid).sort((a, b) => (a.price || 1e9) - (b.price || 1e9));
      sku = skus[0].id;
      $('p-title').textContent = g.title;
      $('p-short').textContent = g.short;
      if (g.badge) { $('p-badge').hidden = false; $('p-badge').textContent = g.badge; }
      // foto's
      const thumbs = $('p-thumbs');
      const vid = $('p-video');
      const mark = (b) => thumbs.querySelectorAll('.thumb').forEach((x) => x.classList.toggle('on', x === b));
      const setImg = (src, b) => { vid.pause(); vid.hidden = true; $('p-img').hidden = false; $('p-img').src = img(src); $('p-img').alt = g.title; mark(b); };
      const thumb = (src, label, play) => {
        const b = el('button', 'thumb' + (play ? ' play' : '')); b.type = 'button'; b.setAttribute('aria-label', label);
        const t = el('img'); t.src = img(src); t.alt = ''; t.width = 64; t.height = 64; b.append(t);
        thumbs.append(b);
        return b;
      };
      // video (staand op een smal scherm)
      let first = null;
      if (g.video) {
        vid.poster = img(g.video.poster);
        vid.style.aspectRatio = g.video.ratio || '';
        if (g.video.ratio) { vid.muted = true; vid.loop = true; }
        if (g.video.portrait) { const sp = el('source'); sp.src = img(g.video.portrait); sp.type = 'video/mp4'; sp.media = '(max-width: 600px)'; vid.append(sp); }
        const sl = el('source'); sl.src = img(g.video.src); sl.type = 'video/mp4'; vid.append(sl);
        const b = thumb(g.video.poster, 'Video', true);
        b.addEventListener('click', () => { $('p-img').hidden = true; vid.hidden = false; mark(b); vid.play().catch(() => {}); });
        // 3D-prints: video speelt meteen af (zonder geluid, in een lus), zoals op social media
        const auto = isPrint(gid);
        if (auto) { vid.muted = true; vid.loop = true; vid.autoplay = true; vid.preload = 'auto'; vid.setAttribute('muted', ''); }
        first = () => { $('p-img').hidden = true; vid.hidden = false; mark(b); if (auto) { vid.load(); vid.play().catch(() => {}); } };
      }
      // alle foto's, zonder dubbele: algemene foto's en daarna de foto's per kleur
      const srcs = [...new Set([...(g.images || []), ...Object.values(g.colorImages || {})])];
      const byImg = {};
      srcs.forEach((src, i) => { const b = thumb(src, `Foto ${i + 1}`); byImg[src] = b; b.addEventListener('click', () => setImg(src, b)); });
      // kleur kiezen: de foto van die kleur laten zien
      page.showColor = () => { const s2 = (g.colorImages || {})[color]; if (!s2 || !byImg[s2]) return false; setImg(s2, byImg[s2]); return true; };
      thumbs.hidden = thumbs.children.length < 2;
      if (first) first(); else { const b = [...thumbs.children].find((x) => !x.classList.contains('play')) || thumbs.firstChild; setImg(g.images[0], b); }
      // omschrijving en specificaties
      $('p-long').replaceChildren(...String(g.long || '').split(/\n{2,}/).map((t) => el('p', '', t)));
      const specs = String(g.specs || '').split('\n').filter(Boolean).map((l) => l.split(/:\s*/));
      $('p-specs').replaceChildren(...specs.map(([k, ...v]) => { const tr = el('tr'); tr.append(el('th', '', k), el('td', '', v.join(': '))); return tr; }));
      $('tb-specs').hidden = !specs.length;
      const print = isPrint(gid);
      $('p-ship-txt').textContent = print
        ? `We printen je bestelling speciaal voor je; dat duurt ${data.shop.printTime}. Daarna versturen we hem als brievenbuspakje (Nederland ${euro(data.shippingSmall.NL)}, België en Luxemburg ${euro(data.shippingSmall.BE)}).`
        : `Op voorraad: binnen ${data.shop.shipTime} verzonden. Niet op voorraad: we maken hem voor je, levertijd ongeveer ${data.shop.leadTime}. Verzending Nederland ${euro(data.shipping.NL)}.`;
      if (data.shop.freeFrom > 0) $('p-ship-txt').textContent += ` Gratis verzending vanaf ${euro(data.shop.freeFrom)}.`;
      // usp's
      const usp = print ? ['Speciaal voor jou geprint', 'Past door de brievenbus', 'Zelf ontworpen in Nederland'] : ['Verzending in de Benelux', '14 dagen bedenktijd', '1 jaar extra garantie', 'Gratis software-updates'];
      $('p-usp').replaceChildren(...usp.map((t) => el('li', '', t)));
      // uitvoeringen
      $('p-sizes-box').hidden = skus.length < 2;
      $('p-sizes').replaceChildren(...skus.map((p) => {
        const l = el('label', 'swatch');
        const i = el('input'); i.type = 'radio'; i.name = 'size'; i.value = p.id; i.checked = p.id === sku;
        i.addEventListener('change', () => { sku = p.id; refresh(); });
        l.append(i, el('span', '', unitLabel(p) || '1 stuk'), el('span', 'mut small', p.price > 0 ? euro(p.price) : ''));
        return l;
      }));
      const isCard = skus.some((p) => p.kind === 'card');
      $('p-qty-box').hidden = print || isCard;
      $('p-names-box').hidden = !print || isCard;
      $('p-card-box').hidden = !isCard;
      if (isCard) setupCard();
      $('p-install-box').hidden = !skus.some((p) => p.kind === 'switch') || !(data.install.price > 0);
      $('p-install-price').textContent = data.install.price > 0 ? '+ ' + euro(data.install.price) : '';
      // gerelateerd
      const top = (c) => { const x = catById(c); return x ? (x.parent || x.id) : ''; };
      const rel = ordered(groups().filter((x) => x.id !== gid && top(x.category) === top(g.category))).slice(0, 3);
      const more = rel.length ? rel : ordered(groups().filter((x) => x.id !== gid)).slice(0, 3);
      $('rel-title').hidden = !more.length;
      $('related').replaceChildren(...more.map(card));
      refresh();
    };
    // Visitekaartje: live voorbeeld en controle
    let side = 'front', logo = null, cardTimer = 0;
    const custom = { raw: '', src: '', img: null };
    const cardData = () => ({ type: $('p-qr-type').value, qr: $('p-qr').value.trim(), lines: [$('p-l1').value, $('p-l2').value, $('p-l3').value].map((x) => x.trim()), color, logo: custom.src });
    const drawCard = () => {
      clearTimeout(cardTimer);
      cardTimer = setTimeout(async () => {
        if (!window.RPCard) return;
        await RPCard.fonts(); logo = logo || await RPCard.loadLogo(ROOT);
        const d = cardData();
        const show = { ...d, logoImg: custom.img, qr: d.qr || 'rpproducts.nl', lines: d.lines[0] ? d.lines : ['Je naam', 'Functie of bedrijf', '06 12345678'] };
        try { RPCard.preview(show, side, logo, $('p-card-canvas')); } catch (e) { $('p-card-msg').textContent = e.message; }
      }, 120);
    };
    function setupCard() {
      const lab = () => { const t = RPCard.QR_TYPES[$('p-qr-type').value]; $('p-qr-label').textContent = t.label; $('p-qr').placeholder = t.ph; };
      lab();
      $('p-qr-type').addEventListener('change', () => { lab(); refresh(); drawCard(); });
      ['p-qr', 'p-l1', 'p-l2', 'p-l3'].forEach((id) => $(id).addEventListener('input', () => { refresh(); drawCard(); }));
      document.querySelectorAll('#p-card-box .seg button').forEach((b) => b.addEventListener('click', () => {
        side = b.dataset.side; document.querySelectorAll('#p-card-box .seg button').forEach((x) => x.classList.toggle('on', x === b)); drawCard();
      }));
      // eigen logo voor de achterkant
      const setSide = (s2) => { side = s2; document.querySelectorAll('#p-card-box .seg button').forEach((x) => x.classList.toggle('on', x.dataset.side === s2)); };
      const showLogoUi = () => { $('p-logo-inv-box').hidden = $('p-logo-del').hidden = !custom.src; document.querySelector('label[for=p-logo]').textContent = custom.src ? 'Ander logo kiezen' : 'Logo kiezen'; };
      const process = async () => {
        $('p-card-msg').textContent = 'Logo wordt omgezet…';
        try {
          custom.src = await RPCard.prepLogo(custom.raw, $('p-logo-inv').checked);
          custom.img = await RPCard.logoMask(custom.src);
          $('p-card-msg').textContent = 'Zo komt je logo op de achterkant. Klopt het niet? Probeer "Omdraaien".';
        } catch (e) { custom.src = ''; custom.img = null; $('p-card-msg').textContent = e.message; }
        showLogoUi(); setSide('back'); drawCard();
      };
      $('p-logo').addEventListener('change', () => {
        const f = $('p-logo').files[0]; $('p-logo').value = '';
        if (!f) return;
        if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(f.type)) { $('p-card-msg').textContent = 'Kies een PNG, JPG, WebP of SVG.'; return; }
        if (f.size > 8e6) { $('p-card-msg').textContent = 'Dit bestand is te groot (maximaal 8 MB).'; return; }
        const r = new FileReader(); r.onload = () => { custom.raw = r.result; $('p-logo-inv').checked = false; process(); }; r.readAsDataURL(f);
      });
      $('p-logo-inv').addEventListener('change', () => { if (custom.raw) process(); });
      $('p-logo-del').addEventListener('click', () => { custom.raw = custom.src = ''; custom.img = null; $('p-card-msg').textContent = ''; showLogoUi(); drawCard(); });
      drawCard();
    }
    page.cardData = cardData; page.drawCard = drawCard;
    const refresh = () => {
      const p = data.products[sku];
      if (!p) return;
      $('p-price').textContent = p.price > 0 ? euro(p.price) : 'Prijs volgt';
      $('p-was').hidden = !(p.compare > p.price);
      $('p-was').textContent = p.compare > p.price ? euro(p.compare) : '';
      // kleuren van deze uitvoering
      const cols = Object.entries(p.colors);
      if (!p.colors[color]) color = cols[0] ? cols[0][0] : '';
      $('p-colors-box').hidden = cols.length < 2;
      $('p-color-name').textContent = p.colors[color] || '';
      $('p-colors').replaceChildren(...cols.map(([k, name]) => {
        const l = el('label', 'swatch');
        const i = el('input'); i.type = 'radio'; i.name = 'color'; i.value = k; i.checked = k === color;
        i.addEventListener('change', () => { color = k; refresh(); if (page.showColor) page.showColor(); });
        const dot = el('span', 'cdot'); dot.dataset.c = k;
        l.append(i, dot, el('span', '', name));
        return l;
      }));
      // voorraad en levertijd
      const st = $('p-stock');
      if (p.kind !== 'switch') { st.className = 'stock mto'; st.textContent = `● Speciaal voor je geprint, klaar in ${data.shop.printTime}`; }
      else if (qty <= p.stock) { st.className = 'stock in'; st.textContent = `● Op voorraad, binnen ${data.shop.shipTime} verzonden`; }
      else { st.className = 'stock mto'; st.textContent = `● Wordt gemaakt op bestelling, levertijd ongeveer ${data.shop.leadTime}`; }
      $('p-qty').textContent = String(qty);
      let ok = p.price > 0 && data.shop.open && Boolean(p.colors[color]);
      if (p.kind === 'print') {
        const names = splitNames($('p-names').value);
        const long = names.filter((n) => n.length > data.shop.nameMax);
        $('p-names-label').textContent = p.names === 1 ? 'Naam' : `${p.names} namen`;
        $('p-names').rows = Math.min(6, Math.max(2, Math.ceil(p.names / 2)));
        $('p-names').placeholder = p.names === 1 ? 'Bijvoorbeeld: Emma' : 'Eén naam per regel, bijvoorbeeld:\nEmma\nSanne';
        $('p-names-hint').textContent = long.length
          ? `Te lang (max. ${data.shop.nameMax} tekens): ${long.join(', ')}`
          : `${names.length} van ${p.names} ingevuld · maximaal ${data.shop.nameMax} tekens per naam`;
        ok = ok && names.length === p.names && !long.length;
      }
      if (p.kind === 'card' && window.RPCard) {
        const d = cardData();
        const err = d.qr || d.lines[0] ? RPCard.check(d) : 'Vul de QR-code en je naam in';
        $('p-card-msg').textContent = err ? err : 'Ziet het er goed uit? Dan kun je hem in je winkelwagen doen.';
        ok = ok && !err;
        drawCard();
      }
      $('p-add').disabled = !ok;
      $('p-msg').textContent = !data.shop.open ? data.shop.closedMsg : p.price > 0 ? '' : 'Bestellen kan zodra de prijs bekend is.';
    };
    document.querySelectorAll('#p-qty-box .qbtn').forEach((b) => b.addEventListener('click', () => {
      qty = Math.min(data ? data.shop.maxQty : 9, Math.max(1, qty + Number(b.dataset.step))); refresh();
    }));
    $('p-names').addEventListener('input', () => refresh());
    $('p-add').addEventListener('click', () => {
      const p = data.products[sku];
      const c = cartOf();
      if (p.kind === 'card') {
        const d = cardData();
        c.items.push({ product: sku, color, qty: 1, card: { type: d.type, qr: d.qr, lines: d.lines, ...(d.logo ? { logo: d.logo } : {}) } });
      } else if (p.kind === 'print') {
        c.items.push({ product: sku, color, qty: 1, text: splitNames($('p-names').value).join('\n') });
        $('p-names').value = '';
      } else {
        const same = c.items.find((it) => it.product === sku && it.color === color);
        if (same) same.qty = Math.min(data.shop.maxQty, same.qty + qty); else c.items.push({ product: sku, color, qty });
        c.install = c.install || $('p-install').checked;
      }
      save(c);
      countBadge();
      refresh();
      openDrawer(`${lineTitle(p)} is toegevoegd.`);
    });
    // tabbladen
    const tabs = [...document.querySelectorAll('.tabbar [role=tab]')];
    tabs.forEach((t) => t.addEventListener('click', () => {
      tabs.forEach((x) => { x.setAttribute('aria-selected', String(x === t)); $(x.getAttribute('aria-controls')).hidden = x !== t; });
    }));
    page.refresh = refresh;
  }

  // ---------- winkelwagen-pagina ----------
  const code = { applied: null };
  async function applyCode(sub, after) {
    const c = cartOf();
    const v = ($('code').value || '').trim().toUpperCase();
    if (!v) { c.code = ''; save(c); code.applied = null; $('code-msg').textContent = ''; after(); return; }
    $('code-msg').textContent = 'Controleren…';
    try {
      const d = await api('/api/discount', { code: v, subtotal: sub });
      code.applied = d; c.code = d.code; save(c);
      $('code-msg').className = 'small ok';
      $('code-msg').textContent = d.type === 'ship' ? `Code ${d.code}: gratis verzending` : `Code ${d.code} toegepast`;
    } catch (e) {
      code.applied = null; c.code = ''; save(c);
      $('code-msg').className = 'small warn';
      $('code-msg').textContent = e.message;
    }
    after();
  }
  const discountOf = (sub) => {
    const d = code.applied;
    if (!d || sub < (d.min || 0)) return 0;
    return d.type === 'pct' ? Math.round(sub * d.value) / 100 : d.type === 'eur' ? Math.min(d.value, sub) : 0;
  };
  function totalsInto(box, rows) {
    box.replaceChildren(...rows.map(([k, v, cls], i) => {
      const r = el('p', 'line' + (i === rows.length - 1 ? ' total' : '') + (cls ? ' ' + cls : ''));
      r.append(el('span', '', k), el('span', '', typeof v === 'number' ? euro(v) : v));
      return r;
    }));
  }
  const shipFor = (cart, country, sub, off) => {
    const hasSwitch = cart.items.some((it) => data.products[it.product] && data.products[it.product].kind === 'switch');
    let ship = hasSwitch ? (data.shipping[country] || 0) : (data.shippingSmall[country] || 0);
    const free = (code.applied && code.applied.type === 'ship') || (data.shop.freeFrom > 0 && sub - off >= data.shop.freeFrom);
    if (free) ship = 0;
    return { ship, free, hasSwitch };
  };

  if (D.page === 'cart') {
    const render = () => {
      const cart = cartOf();
      cartLines($('cart-lines'), cart, () => { render(); countBadge(); }, true);
      const sub = subtotal(cart);
      const off = discountOf(sub);
      const { ship, free, hasSwitch } = shipFor(cart, 'NL', sub, off);
      const rows = [['Subtotaal', sub]];
      if (off) rows.push([`Korting ${code.applied.code}`, -off, 'ok']);
      rows.push([hasSwitch ? 'Verzending' : 'Verzending (brievenbuspakje)', free ? 'Gratis' : ship]);
      rows.push(['Totaal (incl. btw)', sub - off + ship]);
      totalsInto($('cart-totals'), cart.items.length ? rows : []);
      freeBar(sub - off, $('cart-free'), 'cart-free-txt', 'cart-free-fill');
      $('cart-pay').hidden = !cart.items.length;
      $('codeform').hidden = !cart.items.length;
    };
    $('codeform').addEventListener('submit', (e) => { e.preventDefault(); applyCode(subtotal(cartOf()), render); });
    page.refresh = render;
    page.start = () => {
      const c = cartOf();
      if (c.code) { $('code').value = c.code; applyCode(subtotal(c), render); }
      render();
    };
  }

  // ---------- afrekenen ----------
  if (D.page === 'checkout') {
    const form = $('order');
    const render = () => {
      const cart = cartOf();
      const lines = $('lines');
      if (!cart.items.length) {
        lines.replaceChildren(el('p', 'mut', 'Je winkelwagen is leeg.'));
        $('pay').disabled = true; $('totals').replaceChildren(); $('install-row').hidden = true; $('codeform').hidden = true;
        return;
      }
      const country = $('country').value;
      cartLines(lines, cart, () => { render(); countBadge(); });
      const sub = subtotal(cart);
      const off = discountOf(sub);
      const { ship, free, hasSwitch } = shipFor(cart, country, sub, off);
      $('install-row').hidden = !hasSwitch || !(data.install.price > 0);
      $('install').disabled = country !== 'NL';
      if (country !== 'NL' || !hasSwitch) $('install').checked = false;
      cart.install = $('install').checked;
      save(cart);
      const rows = [['Subtotaal', sub]];
      if (off) rows.push([`Korting ${code.applied.code}`, -off, 'ok']);
      if (cart.install) rows.push(['Installatie', data.install.price]);
      rows.push([hasSwitch ? 'Verzending' : 'Verzending (brievenbuspakje)', free ? 'Gratis' : ship]);
      rows.push(['Totaal (incl. btw)', sub - off + (cart.install ? data.install.price : 0) + ship]);
      totalsInto($('totals'), rows);
      $('install-price').textContent = data.install.price > 0 ? '+ ' + euro(data.install.price) : '';
      const ready = cart.items.every((it) => data.products[it.product] && data.products[it.product].price > 0 && data.products[it.product].colors[it.color]);
      $('co-personal').hidden = !cart.items.some((it) => it.text || it.card);
      $('pay').disabled = !ready || !$('agree').checked || !data.shop.open;
      const m = form.querySelector('input[name=method]:checked');
      $('pay').textContent = 'Bestellen en betalen met ' + (m ? m.parentElement.textContent.trim() : 'iDEAL');
      $('pay-msg').textContent = !data.shop.open ? data.shop.closedMsg : !ready ? 'Haal producten die niet meer te koop zijn uit je winkelwagen.' : '';
      const want = cart.items.filter((it) => data.products[it.product] && data.products[it.product].kind === 'switch');
      const st = $('co-stock');
      if (!want.length) { st.className = 'stock mto'; st.textContent = `● Wordt speciaal voor je geprint, klaar in ${data.shop.printTime}`; }
      else {
        const short = want.some((it) => it.qty > data.products[it.product].stock);
        st.className = 'stock ' + (short ? 'mto' : 'in');
        st.textContent = short ? `● Wordt gemaakt op bestelling, levertijd ongeveer ${data.shop.leadTime}` : `● Op voorraad, binnen ${data.shop.shipTime} verzonden`;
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
    form.querySelectorAll('input[name=method]').forEach((x) => x.addEventListener('change', render));
    $('codeform').addEventListener('submit', (e) => { e.preventDefault(); applyCode(subtotal(cartOf()), render); });

    $('pay').addEventListener('click', async () => {
      const cart = cartOf();
      const f = Object.fromEntries(new FormData(form).entries());
      const missing = ['firstName', 'lastName', 'email', 'postcode', 'number', 'street', 'city'].filter((k) => !String(f[k] || '').trim());
      if (missing.length) { $('pay-msg').textContent = 'Vul je gegevens volledig in.'; form.querySelector(`[name=${missing[0]}]`).focus(); return; }
      $('pay').disabled = true;
      $('pay-msg').textContent = 'Je gaat zo naar de betaalpagina van Mollie…';
      try {
        // visitekaartjes: printbestand en voorbeeld maken
        const files = [];
        if (cart.items.some((it) => it.card) && window.RPCard) {
          $('pay-msg').textContent = 'Je visitekaartje wordt klaargemaakt voor de printer…';
          await RPCard.fonts(); const logo = await RPCard.loadLogo(ROOT);
          for (let i = 0; i < cart.items.length; i++) {
            const it = cart.items[i]; if (!it.card) continue;
            const dd = { ...it.card, color: it.color };
            if (it.card.logo) dd.logoImg = await RPCard.logoMask(it.card.logo);
            const stl = RPCard.makeSTL(dd, logo);
            // voorbeeld: voorkant en achterkant onder elkaar
            const one = (sd) => { const c1 = document.createElement('canvas'); c1.width = 850; c1.height = 550; RPCard.preview(dd, sd, logo, c1); return c1; };
            const cv = document.createElement('canvas'); cv.width = 850; cv.height = 1130;
            const cx = cv.getContext('2d'); cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, 850, 1130); cx.drawImage(one('front'), 0, 0); cx.drawImage(one('back'), 0, 580);
            files.push({ item: i, stl: RPCard.b64(stl.buf), png: cv.toDataURL('image/png').split(',')[1] });
          }
          $('pay-msg').textContent = 'Je gaat zo naar de betaalpagina van Mollie…';
        }
        const d = await api('/api/checkout', {
          files,
          items: cart.items, install: cart.install, method: f.method, code: code.applied ? code.applied.code : '',
          customer: { firstName: f.firstName, lastName: f.lastName, email: f.email, phone: f.phone || '', country: f.country, postcode: f.postcode, number: f.number, street: f.street, city: f.city },
        });
        if (!d.checkoutUrl) throw new Error('Er ging iets mis');
        location.href = d.checkoutUrl;
      } catch (e) {
        $('pay-msg').textContent = e.message + '. Probeer het opnieuw of mail ons.';
        $('pay').disabled = false;
      }
    });
    page.refresh = render;
    page.start = () => {
      // Alleen landen en betaalmethoden die in beheer aan staan
      [...$('country').options].forEach((o) => { o.hidden = o.disabled = !data.shop.countries[o.value]; });
      if ($('country').selectedOptions[0].disabled) $('country').value = [...$('country').options].find((o) => !o.disabled).value;
      document.querySelectorAll('#methods .method').forEach((m) => { m.hidden = !data.shop.methods[m.dataset.m]; });
      const first = [...document.querySelectorAll('#methods .method')].find((m) => !m.hidden);
      if (!form.querySelector('.method:not([hidden]) input:checked') && first) first.querySelector('input').checked = true;
      const c = cartOf();
      if (c.code) { $('code').value = c.code; applyCode(subtotal(c), render); }
      render();
    };
  }

  // ---------- bedankt: echte status opvragen ----------
  if (D.page === 'thanks') {
    const ref = qs.get('bestelling') || '';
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
          countBadge();
          return;
        }
        if (['canceled', 'expired', 'failed'].includes(d.status)) { showState('failed'); return; }
      } catch { /* even later opnieuw */ }
      if (tries < 10) setTimeout(check, 3000); else showState('open');
    };
    check();
  }

  // Alles laden en de pagina tekenen
  api('/api/products').then((d) => {
    data = d;
    banners();
    countBadge();
    if (page.start) page.start();
  }).catch(() => {
    const g = $('grid') || $('cart-lines') || $('lines');
    if (g) g.replaceChildren(el('p', 'mut', 'De winkel is nu niet bereikbaar. Probeer het later nog eens.'));
    if ($('p-title')) $('p-title').textContent = 'De winkel is nu niet bereikbaar';
  });
})();
