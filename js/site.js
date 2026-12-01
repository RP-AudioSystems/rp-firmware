// Elke pagina: pagina's aan/uit (beheer), en de eigen indeling met blokken.
// In de bewerkmodus (beheer > Pagina's > Bewerken) draait de pagina in een venster in beheer en
// krijgt hij de indeling van daar; met de knopjes per blok stuur je wijzigingen terug.
(() => {
  const body = document.body;
  if (!body) return;
  const API = body.dataset.api, SLUG = body.dataset.page || 'index', ROOT = body.dataset.root || '/';
  const EDIT = new URLSearchParams(location.search).has('bewerk') && window.parent !== window;
  const main = document.querySelector('main');
  const statics = main ? [...main.children] : [];
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const media = (p) => ROOT + String(p || '').replace(/^\//, '');
  const href = (l) => (/^\?/.test(l) ? ROOT + 'shop' + l : l);

  // ---------- pagina's aan/uit ----------
  function pages(on) {
    document.querySelectorAll('[data-page]').forEach((a) => {
      if (a === body) return;
      const p = a.dataset.page;
      if (p in on) a.hidden = !on[p];
    });
    const key = { product: 'shop', winkelwagen: 'shop', afrekenen: 'shop' }[SLUG] || (SLUG.startsWith('shop-') ? 'shop' : SLUG);
    let admin = false; try { admin = localStorage.getItem('rp-beheer-ingelogd') === '1'; } catch { admin = false; }
    if (!EDIT && key in on && !on[key] && main && admin) {
      // ingelogd in beheer (in dit tabblad): je ziet de pagina wel, met een melding
      const n = el('p', 'blk-notice amber', 'Deze pagina staat uit in beheer. Alleen jij ziet hem, omdat je bent ingelogd.');
      main.prepend(n);
      return;
    }
    if (!EDIT && key in on && !on[key] && main) {
      main.replaceChildren();
      const s = el('section', 'band'), w = el('div', 'wrap');
      w.append(el('h1', '', 'Deze pagina is er even niet'), el('p', 'lead mut', 'Kom later nog eens terug, of ga naar de homepagina.'));
      const a = el('a', 'btn', 'Naar de homepagina'); a.href = ROOT || '/'; w.append(a);
      s.append(w); main.append(s);
    }
  }

  // ---------- volgorde van het menu ----------
  function navOrder(order) {
    const nav = document.querySelector('header nav');
    if (!nav || !Array.isArray(order) || !order.length) return;
    const links = [...nav.querySelectorAll('a[data-page]')];
    const pos = (a) => { const i = order.indexOf(a.dataset.page); return i < 0 ? 1000 + links.indexOf(a) : i; };
    links.sort((a, b) => pos(a) - pos(b)).forEach((a) => nav.append(a));
  }
  // laatst bekende volgorde meteen toepassen, zodat het menu niet verspringt
  try { navOrder(JSON.parse(localStorage.getItem('rp-nav-order') || '[]')); } catch { /* geen opslag */ }

  // ---------- blokken ----------
  let products = null;
  async function productData() {
    if (!products) products = fetch(API + '/api/products').then((r) => r.json()).catch(() => null);
    return products;
  }
  function paras(text) { return String(text || '').split(/\n{2,}/).filter(Boolean).map((t) => el('p', 'mut lead', t)); }
  function button(b) { if (!b.button || !b.link) return null; const a = el('a', 'btn' + (b.style === 'donker' ? ' light' : ''), b.button); a.href = href(b.link); return a; }
  function render(b) {
    const sec = el('section', 'band blk ' + (b.style === 'grijs' ? 'soft' : b.style === 'donker' ? 'dark' : ''));
    const w = el('div', 'wrap');
    sec.append(w);
    if (b.t === 'text') {
      if (b.tag) w.append(el('span', 'tag', b.tag));
      if (b.title) w.append(el('h2', '', b.title));
      w.append(...paras(b.body));
      const bt = button(b); if (bt) w.append(bt);
    } else if (b.t === 'banner') {
      const g = el('div', 'split blk-banner' + (b.side === 'links' ? ' flip' : ''));
      const t = el('div');
      if (b.tag) t.append(el('span', 'tag', b.tag));
      if (b.title) t.append(el('h2', '', b.title));
      t.append(...paras(b.body));
      const bt = button(b); if (bt) t.append(bt);
      const im = el('img'); im.src = media(b.image); im.alt = ''; im.loading = 'lazy';
      g.append(t, im); w.append(g);
    } else if (b.t === 'video') {
      if (b.title) w.append(el('h2', '', b.title));
      const v = el('video'); v.controls = true; v.playsInline = true; v.preload = 'none'; v.className = 'blk-video';
      if (b.poster) v.poster = media(b.poster);
      const s = el('source'); s.src = media(b.src); s.type = 'video/mp4'; v.append(s);
      w.append(v);
      if (b.body) w.append(...paras(b.body));
    } else if (b.t === 'notice') {
      sec.className = 'blk-notice ' + (b.color === 'amber' ? 'amber' : 'cyaan');
      sec.replaceChildren(el('p', '', b.body || b.title || ''));
      if (b.link) { const a = el('a', '', b.button || 'Lees meer'); a.href = href(b.link); sec.firstChild.append(' ', a); }
    } else if (b.t === 'products') {
      if (b.title) w.append(el('h2', '', b.title));
      if (b.body) w.append(...paras(b.body));
      const grid = el('div', 'grid blk-products'); w.append(grid);
      productData().then((d) => {
        if (!d) return;
        for (const id of b.ids || []) {
          const g = d.groups && d.groups[id]; if (!g) continue;
          const ps = Object.values(d.products).filter((p) => p.group === id && p.price > 0).map((p) => p.price);
          const a = el('a', 'card link'); a.href = ROOT + 'product?p=' + encodeURIComponent(id);
          const im = el('img'); im.src = media(g.images[0]); im.alt = g.title; im.loading = 'lazy';
          a.append(im, el('h3', '', g.title), el('p', '', g.short));
          a.append(el('p', 'cprice', ps.length ? (ps.length > 1 ? 'vanaf ' : '') + '€ ' + Math.min(...ps).toFixed(2).replace('.', ',') : 'Prijs volgt'));
          grid.append(a);
        }
      });
    }
    return sec;
  }
  function apply(layout) {
    if (!main) return;
    // standaard: alle vaste blokken in hun eigen volgorde
    const list = Array.isArray(layout) && layout.length ? layout.slice() : statics.map((_, i) => ({ t: 'static', i }));
    // vaste blokken die (nog) niet in de indeling staan, komen erachter (bijvoorbeeld nieuwe secties)
    statics.forEach((_, i) => { if (!list.some((b) => b.t === 'static' && b.i === i)) list.push({ t: 'static', i }); });
    const frag = document.createDocumentFragment();
    list.forEach((b, idx) => {
      let node;
      if (b.t === 'static') { node = statics[b.i]; if (!node) return; }
      else node = render(b);
      node.hidden = Boolean(b.hidden) && !EDIT;
      if (EDIT) decorate(node, b, idx, list.length);
      frag.append(node);
    });
    main.replaceChildren(frag);
    if (EDIT) { main.append(addBar(list.length)); window.parent.postMessage({ type: 'rp-statics', slug: SLUG, statics: statics.map(label) }, location.origin); }
  }
  function label(n) { const h = n.querySelector('h1, h2, h3'); return (h ? h.textContent : n.textContent).trim().replace(/\s+/g, ' ').slice(0, 60) || 'Blok'; }

  // ---------- bewerkmodus ----------
  const send = (msg) => window.parent.postMessage({ ...msg, slug: SLUG }, location.origin);
  function decorate(node, b, idx, n) {
    node.classList.add('edit-blk');
    node.classList.toggle('edit-hidden', Boolean(b.hidden));
    node.querySelectorAll('.edit-bar').forEach((x) => x.remove());
    const bar = el('div', 'edit-bar');
    const btn = (txt, title, fn, dis) => { const x = el('button', '', txt); x.type = 'button'; x.title = title; x.disabled = Boolean(dis); x.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); fn(); }); bar.append(x); };
    bar.append(el('span', 'edit-name', b.t === 'static' ? 'Vast: ' + label(node) : { text: 'Tekst', banner: 'Foto met tekst', products: 'Producten', video: 'Video', notice: 'Melding' }[b.t]));
    btn('▲', 'Omhoog', () => send({ type: 'rp-move', idx, dir: -1 }), idx === 0);
    btn('▼', 'Omlaag', () => send({ type: 'rp-move', idx, dir: 1 }), idx === n - 1);
    if (b.t !== 'static') btn('✎', 'Bewerken', () => send({ type: 'rp-edit', idx }));
    btn(b.hidden ? '👁 Tonen' : '🚫 Verbergen', b.hidden ? 'Tonen' : 'Verbergen', () => send({ type: 'rp-hide', idx }));
    if (b.t !== 'static') btn('🗑', 'Verwijderen', () => send({ type: 'rp-delete', idx }));
    btn('＋', 'Blok hieronder toevoegen', () => send({ type: 'rp-add', idx: idx + 1 }));
    node.prepend(bar);
    // links in de bewerkmodus niet volgen
    node.querySelectorAll('a').forEach((a) => a.addEventListener('click', (e) => e.preventDefault()));
  }
  function addBar(n) {
    const d = el('div', 'edit-add');
    const x = el('button', 'btn', '＋ Blok toevoegen'); x.type = 'button';
    x.addEventListener('click', () => send({ type: 'rp-add', idx: n }));
    d.append(x);
    return d;
  }

  if (EDIT) {
    document.documentElement.classList.add('editing');
    window.addEventListener('message', (e) => {
      if (e.source !== window.parent || !e.data || e.data.type !== 'rp-layout') return;
      apply(e.data.layout);
      if (typeof e.data.scroll === 'number') { const t = main.children[e.data.scroll]; if (t) t.scrollIntoView({ block: 'center' }); }
    });
    send({ type: 'rp-ready', statics: statics.map(label) });
    return;
  }
  if (!API) return;
  fetch(API + '/api/site').then((r) => r.json()).then((d) => {
    pages(d.pages || {});
    navOrder(d.order || []);
    try { localStorage.setItem('rp-nav-order', JSON.stringify(d.order || [])); } catch { /* geen opslag */ }
    const lay = d.layouts && d.layouts[SLUG];
    if (lay && lay.length) apply(lay);
  }).catch(() => { /* zonder verbinding: de pagina zoals hij is */ });
})();
