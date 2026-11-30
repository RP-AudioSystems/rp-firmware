// Visitekaartje met QR-code: QR-generator, tekening (voor- en achterkant) en STL voor de 3D-printer.
// Wordt gebruikt op de productpagina (voorbeeld), bij het afrekenen (STL maken) en in beheer (opnieuw downloaden).
// Kaart 85 x 55 mm. Onderplaat 1,2 mm in de achtergrondkleur, daarop 0,6 mm reliëf in de tweede kleur
// (kleurwissel op 1,2 mm). Achterop zit het RP-logo 0,4 mm verdiept, gespiegeld zodat je het goed leest.
(function (root) {
  'use strict';

  // ---------------- QR-code (byte-modus, foutcorrectie M, versie 1 t/m 10) ----------------
  // Naar het algoritme van Project Nayuki (MIT), ingekort tot wat we nodig hebben.
  const ECC_M = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
  const BLK_M = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
  function rawModules(v) {
    let r = (16 * v + 128) * v + 64;
    if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return r;
  }
  const dataCodewords = (v) => Math.floor(rawModules(v) / 8) - ECC_M[v] * BLK_M[v];
  function rsDivisor(deg) {
    const r = new Array(deg).fill(0); r[deg - 1] = 1; let root = 1;
    for (let i = 0; i < deg; i++) { for (let j = 0; j < deg; j++) { r[j] = mul(r[j], root); if (j + 1 < deg) r[j] ^= r[j + 1]; } root = mul(root, 2); }
    return r;
  }
  function rsRemainder(data, div) {
    const r = div.map(() => 0);
    for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); }
    return r;
  }
  function mul(x, y) { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z & 0xff; }
  function alignPos(v) {
    if (v === 1) return [];
    const n = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
    const out = [6]; for (let p = v * 4 + 10; out.length < n; p -= step) out.splice(1, 0, p);
    return out;
  }
  function qr(text) {
    const bytes = Array.from(new TextEncoder().encode(text));
    let v = 1;
    for (; v <= 10; v++) if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= dataCodewords(v) * 8) break;
    if (v > 10) throw new Error('Te veel tekst voor de QR-code');
    const bits = [];
    const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach((b) => put(b, 8));
    const cap = dataCodewords(v) * 8;
    put(0, Math.min(4, cap - bits.length)); put(0, (8 - bits.length % 8) % 8);
    for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11) put(p, 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    // blokken met foutcorrectie
    const nb = BLK_M[v], ecl = ECC_M[v], raw = Math.floor(rawModules(v) / 8), nShort = nb - raw % nb, shortLen = Math.floor(raw / nb);
    const div = rsDivisor(ecl), blocks = [];
    for (let i = 0, k = 0; i < nb; i++) {
      const d = data.slice(k, k + shortLen - ecl + (i < nShort ? 0 : 1)); k += d.length;
      const e = rsRemainder(d, div); if (i < nShort) d.push(0); blocks.push(d.concat(e));
    }
    const all = [];
    for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== shortLen - ecl || j >= nShort) all.push(b[i]); });
    // matrix
    const size = v * 4 + 17;
    const m = Array.from({ length: size }, () => new Array(size).fill(false));
    const fn = Array.from({ length: size }, () => new Array(size).fill(false));
    const set = (x, y, d) => { m[y][x] = d; fn[y][x] = true; };
    for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    const finder = (x, y) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), xx = x + dx, yy = y + dy; if (xx >= 0 && xx < size && yy >= 0 && yy < size) set(xx, yy, d !== 2 && d !== 4); } };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    const al = alignPos(v);
    al.forEach((ay, i) => al.forEach((ax, j) => { if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
    const drawFormat = (mask) => {
      const d = (0 << 3) | mask; // M = 0
      let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const b = ((d << 10) | r) ^ 0x5412, bit = (i) => ((b >>> i) & 1) !== 0;
      for (let i = 0; i <= 5; i++) set(8, i, bit(i));
      set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
      for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
      set(8, size - 8, true);
    };
    drawFormat(0);
    if (v >= 7) {
      let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
      const b = (v << 12) | r;
      for (let i = 0; i < 18; i++) { const bt = ((b >>> i) & 1) !== 0, a = size - 11 + i % 3, c = Math.floor(i / 3); set(a, c, bt); set(c, a, bt); }
    }
    // data plaatsen
    let i = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
        if (!fn[y][x] && i < all.length * 8) { m[y][x] = ((all[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0; i++; }
      }
    }
    // beste masker kiezen
    const masks = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
      (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
    const apply = (k) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && masks[k](x, y)) m[y][x] = !m[y][x]; };
    let best = 0, bestP = Infinity;
    for (let k = 0; k < 8; k++) { apply(k); drawFormat(k); const p = penalty(m, size); if (p < bestP) { bestP = p; best = k; } apply(k); }
    apply(best); drawFormat(best);
    return { size, m, version: v };
  }
  function penalty(m, n) {
    let p = 0;
    for (let pass = 0; pass < 2; pass++) for (let a = 0; a < n; a++) {
      let run = 1;
      for (let b = 1; b < n; b++) { const c = pass ? m[b][a] : m[a][b], d = pass ? m[b - 1][a] : m[a][b - 1]; if (c === d) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; }
      const line = []; for (let b = 0; b < n; b++) line.push(pass ? m[b][a] : m[a][b]);
      const s = line.map((x) => (x ? '1' : '0')).join('');
      p += 40 * ((s.match(/(?=10111010000)/g) || []).length + (s.match(/(?=00001011101)/g) || []).length);
    }
    for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3; }
    let dark = 0; m.forEach((r) => r.forEach((x) => { if (x) dark++; }));
    p += Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
    return p;
  }

  // ---------------- ontwerp ----------------
  const CARD = { w: 85, h: 55, r: 3, base: 1.2, relief: 0.6, logoDepth: 0.4, res: 10 }; // res = pixels per mm
  const QR_TYPES = { url: { label: 'Website', ph: 'rpproducts.nl', pre: (s) => (/^https?:\/\//i.test(s) ? s : 'https://' + s) },
    tel: { label: 'Telefoon', ph: '06 12345678', pre: (s) => 'tel:' + s.replace(/[^\d+]/g, '') },
    mail: { label: 'E-mail', ph: 'naam@voorbeeld.nl', pre: (s) => 'mailto:' + s },
    text: { label: 'Tekst', ph: 'Eigen tekst', pre: (s) => s } };
  const qrText = (d) => (QR_TYPES[d.type] || QR_TYPES.url).pre(String(d.qr || '').trim());
  function check(d) {
    const lines = (d.lines || []).map((l) => String(l || '').trim());
    if (!String(d.qr || '').trim()) return 'Vul in waar de QR-code naartoe moet';
    if (!lines[0]) return 'Vul je naam in';
    if (lines.some((l) => l.length > 32)) return 'Maximaal 32 tekens per regel';
    try { qr(qrText(d)); } catch (e) { return e.message; }
    return '';
  }

  let fontsReady = null;
  function fonts() {
    if (!fontsReady) fontsReady = Promise.all(['700 40px Poppins', '500 40px Poppins'].map((f) => document.fonts.load(f))).catch(() => null);
    return fontsReady;
  }
  function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function fitText(c, text, maxW, size, weight) {
    let s = size; c.font = `${weight} ${s}px Poppins`;
    while (c.measureText(text).width > maxW && s > 8) { s -= 1; c.font = `${weight} ${s}px Poppins`; }
    return s;
  }
  // Voorkant als masker: wit = reliëf (tweede kleur). Bij "zwart-wit" komt de QR in reliëf als wit vlak
  // met zwarte blokjes, zodat elke telefoon hem leest.
  function frontMask(d, k = CARD.res) {
    const W = CARD.w * k, H = CARD.h * k;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    const q = qr(qrText(d));
    const inv = d.color === 'zwart-wit';
    const qs = 37 * k, qx = 5 * k, qy = (H - qs) / 2, mod = qs / (q.size + (inv ? 4 : 0)), off = inv ? 2 * mod : 0;
    c.fillStyle = '#fff';
    if (inv) { roundRect(c, qx, qy, qs, qs, 1.2 * k); c.fill(); c.fillStyle = '#000'; }
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.m[y][x]) c.fillRect(Math.round(qx + off + x * mod), Math.round(qy + off + y * mod), Math.ceil(mod), Math.ceil(mod));
    // tekst rechts
    c.fillStyle = '#fff'; c.textBaseline = 'alphabetic';
    const tx = 47 * k, tw = 34 * k;
    const lines = (d.lines || []).map((l) => String(l || '').trim()).filter(Boolean);
    const sizes = lines.map((l, i) => fitText(c, l, tw, i === 0 ? 5.4 * k : 3.4 * k, i === 0 ? 700 : 500));
    const gaps = sizes.map((s, i) => s * (i === 0 ? 1.15 : 1.5));
    const total = gaps.reduce((a, b) => a + b, 0);
    let y = (H - total) / 2;
    lines.forEach((l, i) => { c.font = `${i === 0 ? 700 : 500} ${sizes[i]}px Poppins`; y += gaps[i]; c.fillText(l, tx, y - (i === 0 ? sizes[i] * .15 : sizes[i] * .35)); });
    return { cv, version: q.version };
  }
  // Achterkant, verdiept en gespiegeld (je kijkt er van de andere kant naar).
  // Zonder eigen logo: groot RP-logo met rpproducts.nl. Met eigen logo van de klant: dat logo groot,
  // en onderaan klein het RP-logo met rpproducts.nl (reclame blijft er altijd op).
  function backMask(logo, k = CARD.res, mirror = true, custom = null) {
    const W = CARD.w * k, H = CARD.h * k;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    c.save(); if (mirror) { c.translate(W, 0); c.scale(-1, 1); }
    c.fillStyle = '#fff';
    if (custom) {
      // eigen logo past in een vlak van 66 x 30 mm, bovenin
      const bw = 66 * k, bh = 30 * k, s = Math.min(bw / custom.width, bh / custom.height);
      const w = custom.width * s, h = custom.height * s;
      c.drawImage(custom, (W - w) / 2, 5.5 * k + (bh - h) / 2, w, h);
      // onderaan: klein RP-logo + rpproducts.nl
      const lw = 9 * k, lh = lw * logo.height / logo.width, fs = 3.2 * k;
      c.font = `500 ${fs}px Poppins`;
      const tw = c.measureText('rpproducts.nl').width, gap = 2 * k, tot = lw + gap + tw, x0 = (W - tot) / 2, cy = 46.5 * k;
      c.drawImage(logo, x0, cy - lh / 2, lw, lh);
      c.textBaseline = 'middle'; c.fillText('rpproducts.nl', x0 + lw + gap, cy + .2 * k);
    } else {
      const lw = 34 * k, lh = lw * logo.height / logo.width;
      // logo is wit op transparant: tekenen als wit
      c.drawImage(logo, (W - lw) / 2, H * .43 - lh / 2, lw, lh);
      c.font = `500 ${4 * k}px Poppins`; c.textAlign = 'center';
      c.fillText('rpproducts.nl', W / 2, H * .43 + lh / 2 + 7.5 * k);
    }
    c.restore();
    return cv;
  }
  function loadImg(src) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Dit plaatje kan niet gelezen worden')); i.src = src; }); }
  // Logo van de klant omzetten naar een masker van één kleur (wit = wordt verdiept geprint).
  // Met transparantie: alles wat niet doorzichtig is. Zonder: alles wat afwijkt van de achtergrondkleur
  // (de kleur langs de rand). invert draait dat om. Resultaat: PNG van max. 660 x 300 px, wit op zwart.
  async function prepLogo(src, invert = false) {
    const img = await loadImg(src);
    const MAXW = 660, MAXH = 300, s = Math.min(1, MAXW / img.width, MAXH / img.height, 4);
    const w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d'); c.drawImage(img, 0, 0, w, h);
    const id = c.getImageData(0, 0, w, h), px = id.data, n = w * h;
    let transp = 0; for (let i = 0; i < n; i++) if (px[i * 4 + 3] < 128) transp++;
    const lum = (i) => (px[i * 4] * 299 + px[i * 4 + 1] * 587 + px[i * 4 + 2] * 114) / 1000;
    const ink = new Uint8Array(n);
    if (transp > n * .05) { for (let i = 0; i < n; i++) ink[i] = px[i * 4 + 3] >= 128 ? 1 : 0; }
    else {
      // achtergrond = gemiddelde helderheid langs de rand; drempel halverwege naar het verst afwijkende
      let bg = 0, cnt = 0;
      for (let x = 0; x < w; x++) { bg += lum(x) + lum((h - 1) * w + x); cnt += 2; }
      for (let y = 0; y < h; y++) { bg += lum(y * w) + lum(y * w + w - 1); cnt += 2; }
      bg /= cnt;
      let far = 0; for (let i = 0; i < n; i++) far = Math.max(far, Math.abs(lum(i) - bg));
      const th = Math.max(24, far / 2);
      for (let i = 0; i < n; i++) ink[i] = Math.abs(lum(i) - bg) > th ? 1 : 0;
    }
    let on = 0;
    for (let i = 0; i < n; i++) { if (invert) ink[i] ^= 1; on += ink[i]; const v = ink[i] ? 255 : 0; px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v; px[i * 4 + 3] = 255; }
    if (on < n * .01) throw new Error('In dit plaatje is geen logo te herkennen. Probeer "Omdraaien" of een ander bestand.');
    c.putImageData(id, 0, 0);
    // bijsnijden tot het logo zelf
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (ink[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
    out.getContext('2d').drawImage(cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  }
  // masker (wit op zwart) -> wit op transparant, zodat drawImage alleen het logo tekent
  async function logoMask(dataUrl) {
    const img = await loadImg(dataUrl);
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const c = cv.getContext('2d'); c.drawImage(img, 0, 0);
    const id = c.getImageData(0, 0, cv.width, cv.height), px = id.data;
    for (let i = 0; i < px.length; i += 4) { const on = px[i] > 127; px[i] = px[i + 1] = px[i + 2] = 255; px[i + 3] = on ? 255 : 0; }
    c.putImageData(id, 0, 0);
    return cv;
  }
  function maskData(cv) { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; const o = new Uint8Array(cv.width * cv.height); for (let i = 0; i < o.length; i++) o[i] = d[i * 4] > 127 ? 1 : 0; return o; }

  // Voorbeeldplaatje zoals het geprint wordt
  const COLORS = { white: '#f4f4f1', black: '#1c1d20' };
  function preview(d, side, logo, out) {
    const k = out.width / CARD.w, W = out.width, H = out.height;
    const c = out.getContext('2d');
    c.clearRect(0, 0, W, H);
    const inv = d.color === 'zwart-wit';
    const baseCol = inv ? COLORS.black : COLORS.white, relCol = inv ? COLORS.white : COLORS.black;
    c.save(); roundRect(c, 0, 0, W, H, CARD.r * k); c.clip();
    const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, baseCol); g.addColorStop(1, inv ? '#26272b' : '#e6e6e2');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // print-lijntjes
    c.globalAlpha = .05; c.strokeStyle = inv ? '#fff' : '#000';
    for (let y = 0; y < H; y += Math.max(2, k * .4)) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    c.globalAlpha = 1;
    const m = side === 'back' ? backMask(logo, k, false, d.logoImg || null) : frontMask(d, k).cv;
    // masker inkleuren
    const tint = document.createElement('canvas'); tint.width = W; tint.height = H;
    const tc = tint.getContext('2d');
    tc.drawImage(m, 0, 0); tc.globalCompositeOperation = 'multiply';
    if (side === 'back') {
      // verdiept logo: zelfde kleur, alleen schaduw
      c.save(); c.globalCompositeOperation = 'source-over';
      const sh = document.createElement('canvas'); sh.width = W; sh.height = H; const sc = sh.getContext('2d');
      sc.drawImage(m, 0, 0); sc.globalCompositeOperation = 'source-in'; sc.fillStyle = 'rgba(0,0,0,.28)'; sc.fillRect(0, 0, W, H);
      const md = maskImage(m); c.drawImage(md.alpha(inv ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.16)'), 0, 0);
      c.drawImage(md.alpha('rgba(0,0,0,.35)'), -k * .25, -k * .25);
      c.drawImage(md.alpha(inv ? 'rgba(255,255,255,.18)' : 'rgba(255,255,255,.8)'), k * .2, k * .2);
      c.drawImage(md.alpha(inv ? baseCol : '#dcdcd7'), 0, 0);
      c.restore();
    } else {
      const md = maskImage(m);
      c.drawImage(md.alpha('rgba(0,0,0,.35)'), k * .3, k * .35);
      c.drawImage(md.alpha(relCol), 0, 0);
    }
    c.restore();
  }
  // wit masker -> plaatje in één kleur met transparantie
  function maskImage(m) {
    return { alpha(col) {
      const o = document.createElement('canvas'); o.width = m.width; o.height = m.height;
      const c = o.getContext('2d'); const id = m.getContext('2d').getImageData(0, 0, m.width, m.height);
      for (let i = 0; i < id.data.length; i += 4) { id.data[i + 3] = id.data[i]; id.data[i] = id.data[i + 1] = id.data[i + 2] = 255; }
      c.putImageData(id, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = col; c.fillRect(0, 0, o.width, o.height);
      return o;
    } };
  }

  // ---------------- STL ----------------
  // Hoogteveld: per pixel een kolom van zb tot zt. Daaruit een gesloten oppervlak (boven, onder, wanden).
  function heightMesh(nx, ny, zb, zt, px) {
    const tris = [];
    const quad = (a, b, c2, d) => { tris.push([a, b, c2], [a, c2, d]); };
    const filled = (i) => zt[i] > zb[i];
    // boven- en onderkant: rechthoeken samenvoegen per hoogte
    for (const top of [true, false]) {
      const val = top ? zt : zb, used = new Uint8Array(nx * ny);
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const i = y * nx + x; if (used[i] || !filled(i)) continue;
        const z = val[i]; let w = 1;
        while (x + w < nx && !used[i + w] && filled(i + w) && val[i + w] === z) w++;
        let h = 1;
        grow: while (y + h < ny) { for (let k = 0; k < w; k++) { const j = (y + h) * nx + x + k; if (used[j] || !filled(j) || val[j] !== z) break grow; } h++; }
        for (let yy = 0; yy < h; yy++) for (let k = 0; k < w; k++) used[(y + yy) * nx + x + k] = 1;
        const x0 = x * px, x1 = (x + w) * px, y0 = y * px, y1 = (y + h) * px;
        if (top) quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]);
        else quad([x0, y0, z], [x0, y1, z], [x1, y1, z], [x1, y0, z]);
      }
    }
    // wanden tussen buren: wat van de ene kolom uitsteekt boven/onder de andere
    const sub = (a0, a1, b0, b1) => { if (!(b1 > b0)) return a1 > a0 ? [[a0, a1]] : []; const o = []; if (b0 > a0) o.push([a0, Math.min(a1, b0)]); if (b1 < a1) o.push([Math.max(a0, b1), a1]); return o.filter(([p, q]) => q > p); };
    const col = (x, y) => (x < 0 || y < 0 || x >= nx || y >= ny) ? [0, 0] : [zb[y * nx + x], zt[y * nx + x]];
    // verticale grenzen (x tussen x-1 en x), samenvoegen langs y
    for (const vertical of [true, false]) {
      const nA = vertical ? nx + 1 : ny + 1, nB = vertical ? ny : nx;
      for (let a = 0; a < nA; a++) {
        let run = null;
        const flush = (end) => { if (!run) return; for (const [z0, z1, dir] of run.iv) emit(a, run.start, end, z0, z1, dir); run = null; };
        const emit = (a2, b0, b1, z0, z1, dir) => {
          const s = a2 * px, t0 = b0 * px, t1 = b1 * px;
          if (vertical) { if (dir > 0) quad([s, t0, z0], [s, t1, z0], [s, t1, z1], [s, t0, z1]); else quad([s, t0, z0], [s, t0, z1], [s, t1, z1], [s, t1, z0]); }
          else { if (dir > 0) quad([t0, s, z0], [t0, s, z1], [t1, s, z1], [t1, s, z0]); else quad([t0, s, z0], [t1, s, z0], [t1, s, z1], [t0, s, z1]); }
        };
        for (let b = 0; b < nB; b++) {
          const L = vertical ? col(a - 1, b) : col(b, a - 1), R = vertical ? col(a, b) : col(b, a);
          // L uitstekend naar +richting (normaal +), R uitstekend naar -richting
          const iv = [...sub(L[0], L[1], R[0], R[1]).map(([p, q]) => [p, q, 1]), ...sub(R[0], R[1], L[0], L[1]).map(([p, q]) => [p, q, -1])];
          const key = iv.map((x) => x.join(',')).join(';');
          if (run && run.key === key) continue;
          flush(b);
          if (iv.length) run = { start: b, key, iv };
        }
        flush(nB);
      }
    }
    return tris;
  }
  function stlBinary(tris, nameText) {
    const buf = new ArrayBuffer(84 + tris.length * 50), dv = new DataView(buf);
    const hdr = new TextEncoder().encode(('RP Products visitekaartje ' + (nameText || '')).slice(0, 80));
    new Uint8Array(buf, 0, hdr.length).set(hdr);
    dv.setUint32(80, tris.length, true);
    let o = 84;
    for (const [a, b, c] of tris) {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n) || 1; n = n.map((x) => x / l);
      for (const x of [...n, ...a, ...b, ...c]) { dv.setFloat32(o, x, true); o += 4; }
      dv.setUint16(o, 0, true); o += 2;
    }
    return buf;
  }
  // Volledige kaart: onderplaat met verdiept logo + reliëf voorkant. STL-coördinaten: x naar rechts, y omhoog, z naar boven.
  function makeSTL(d, logo, res = CARD.res) {
    const nx = CARD.w * res, ny = CARD.h * res, px = 1 / res;
    const front = maskData(frontMask(d, res).cv), back = maskData(backMask(logo, res, true, d.logoImg || null));
    // vorm van de kaart (afgeronde hoeken)
    const shape = document.createElement('canvas'); shape.width = nx; shape.height = ny;
    const sc = shape.getContext('2d'); sc.fillStyle = '#000'; sc.fillRect(0, 0, nx, ny); sc.fillStyle = '#fff'; roundRect(sc, 0, 0, nx, ny, CARD.r * res); sc.fill();
    const inside = maskData(shape);
    const zb = new Float32Array(nx * ny), zt = new Float32Array(nx * ny);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = y * nx + x, j = (ny - 1 - y) * nx + x; // y omdraaien: canvas loopt naar beneden, STL naar boven
      if (!inside[i]) continue;
      // de achterkant zit onder: canvas-x van de achterkant is al gespiegeld
      zb[j] = back[i] ? CARD.logoDepth : 0;
      zt[j] = front[i] ? CARD.base + CARD.relief : CARD.base;
    }
    const tris = heightMesh(nx, ny, zb, zt, px);
    return { buf: stlBinary(tris, (d.lines || [])[0]), tris: tris.length };
  }
  function b64(buf) { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
  let logoImg = null;
  function loadLogo(rootPath) {
    if (!logoImg) logoImg = new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = (rootPath || '/') + 'img/rp-logo-wit.png'; });
    return logoImg;
  }
  root.RPCard = { prepLogo, logoMask, loadImg, qr, QR_TYPES, qrText, check, preview, makeSTL, b64, fonts, loadLogo, CARD,
    pauseText: 'Kleurwissel op 1,2 mm: bij 0,2 mm laaghoogte vóór laag 7. Eerst de achtergrondkleur, daarna de tweede kleur.' };
})(typeof window !== 'undefined' ? window : globalThis);
