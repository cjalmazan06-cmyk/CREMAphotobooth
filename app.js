const $ = s => document.querySelector(s);
// A layout is a list of rows: n = photos side by side, h = row height as a fraction of its photo width.
const PRESETS = {
  'Classic strip (3)': [[1, .75], [1, .75], [1, .75]],
  'Long strip (4)': [[1, .75], [1, .75], [1, .75], [1, .75]],
  'Single portrait': [[1, 1.35]],
  'Grid 2 x 2': [[2, 1], [2, 1]],
  'Hero + 2': [[1, 1], [2, 1]],
  '2 + Hero': [[2, 1], [1, .75]],
  'Contact sheet (6)': [[2, 1], [2, 1], [2, 1]]
};
const toRows = p => p.map(([n, h]) => ({ n, h }));
const DEFAULTS = { rows: toRows(PRESETS['Classic strip (3)']), gap: 12, margin: 12, border: 2, radius: 0,
  theme: 'classic', newsTag: 'EXTRA! EXTRA!', title: 'CREMA', footer: 'Coffee & Ice Cream', font: 'Georgia,serif', date: true, logo: '',
  output: 'thermal', paper: 'p4x6', sheet: 'double', proto: 'escpos', width: '384', dither: 'floyd', bright: 15, contrast: 10, energy: 24000, codePos: 'header', prefix: 'CR', flash: true, autosave: true, enhance: true, sharp: 6, frontCam: '', backCam: '', boothCams: 'both', autoLight: true, ev: 0, look: 'photo', lookAmt: 50, speed: 'fast', heat: 'default', pace: 20, profile: 'xp58', feed: 96, tail: 15, uuid: '' };
const LAYOUT_KEYS = ['rows', 'gap', 'margin', 'border', 'radius', 'title', 'footer', 'font', 'date', 'logo', 'look', 'lookAmt', 'theme', 'newsTag'];

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { say('Could not save on this device (storage full or blocked).'); } }
};
let cfg = { ...DEFAULTS, ...store.get('pb.cfg', {}) };
let photos = [], selected = 0, logoImg = null, stream = null, facing = 'user', busy = false;
if (store.get('pb.cfg', {}).showCode === false && !store.get('pb.cfg', {}).codePos) cfg.codePos = 'none';
const say = t => { $('#msg').textContent = t; };
const slots = () => cfg.rows.reduce((n, r) => n + r.n, 0);

/* ---------- photo code ---------- */
// One code per strip, e.g. CR-261209-K7Q4. It stays the same for copies and re-saves
// and changes as soon as a new picture is added. No 0/O or 1/I/L, so it is easy to read out.
let code = '';
function photoCode() {
  if (!code) {
    const A = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', d = new Date(), p = n => String(n).padStart(2, '0');
    const tail = () => Array.from(crypto.getRandomValues(new Uint32Array(5)), n => A[n % A.length]).join('');
    const prefix = String(cfg.prefix).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    const head = `${prefix ? prefix + '-' : ''}${p(d.getFullYear() % 100)}${p(d.getMonth() + 1)}${p(d.getDate())}-`;
    const used = store.get('pb.codes', []);
    do { code = head + tail(); } while (used.includes(code));   // never repeat a saved code on this device
  }
  return code;
}

/* ---------- rendering ---------- */
function roundRect(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function textLine(g, text, size, W, y, bold) {
  do { g.font = `${bold ? 'bold ' : ''}${size}px ${cfg.font}`; } while (g.measureText(text).width > W - 16 && --size > 10);
  g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillText(text, W / 2, y);
  return Math.round(size * 1.35);
}
function layoutBoxes(W) {
  if (T().landscape) { const o = landGeom(W); return { boxes: o.boxes, height: o.Ht }; }
  const E = eff(), inner = W - E.margin * 2; let y = 0; const boxes = [];
  for (const r of cfg.rows) {
    const w = Math.floor((inner - E.gap * (r.n - 1)) / r.n), h = Math.round(w * r.h);
    for (let i = 0; i < r.n; i++) boxes.push({ x: E.margin + i * (w + E.gap), y, w, h });
    y += h + E.gap;
  }
  return { boxes, height: Math.max(0, y - E.gap) };
}
// The camera view takes the exact shape of the next photo slot, cropped the same way as the print.
function frameStage() {
  const { boxes } = layoutBoxes(+cfg.width), b = boxes[Math.min(photos.length, boxes.length - 1)] || { w: 4, h: 3 };
  document.documentElement.style.setProperty('--r', (b.w / b.h).toFixed(4));
}
function drawPhoto(g, p, b, top) {
  const k = Math.max(b.w / p.img.width, b.h / p.img.height) * p.zoom, sw = b.w / k, sh = b.h / k;
  g.drawImage(p.img, (p.img.width - sw) * p.x, (p.img.height - sh) * p.y, sw, sh, b.x, top + b.y, b.w, b.h);
}
// Same layout as the print, drawn about 1600 px wide in full colour with no dithering.
function renderColor(height) {
  PS = +cfg.width / 384;
  if (T().landscape) return renderTicket('color');
  const W = +cfg.width, S = W / 384, K = 1600 / W, { boxes, height: grid } = layoutBoxes(W), TH = T(), E = eff();
  const c = document.createElement('canvas'); c.width = 1600; c.height = Math.round(height * K);
  const g = c.getContext('2d'); g.scale(K, K); g.imageSmoothingQuality = 'high';
  g.fillStyle = TH.paper || '#fff'; g.fillRect(0, 0, W, height);
  let y = 12;
  if (TH.header) y = TH.header(g, W, S, y, 'color');
  else {
  if (logoImg) {
    const w = Math.min(W * .6, logoImg.width), h = Math.round(logoImg.height * w / logoImg.width);
    g.drawImage(logoImg, (W - w) / 2, y, w, h); y += h + 10;
  }
  if (cfg.title) y += textLine(g, cfg.title, Math.round(40 * S), W, y, true) + 4;
  if (cfg.codePos === 'header') y += textLine(g, photoCode(), Math.round(22 * S), W, y, true) + 4;
  }
  const top = y;
  boxes.forEach((b, i) => {
    g.save(); roundRect(g, b.x, top + b.y, b.w, b.h, E.radius); g.clip();
    if (photos[i]) drawPhoto(g, photos[i], b, top);
    else { g.fillStyle = '#ddd'; g.fillRect(b.x, top + b.y, b.w, b.h); }
    g.restore();
    if (E.border) {
      g.lineWidth = +E.border; g.strokeStyle = '#000';
      roundRect(g, b.x + E.border / 2, top + b.y + E.border / 2, b.w - E.border, b.h - E.border, E.radius); g.stroke();
    }
  });
  y = top + grid + 12;
  if (TH.footer) y = TH.footer(g, W, S, y, slots(), 'color');
  else {
  if (cfg.footer) y += textLine(g, cfg.footer, Math.round(26 * S), W, y);
  if (cfg.date) y += textLine(g, new Date().toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }), Math.round(20 * S), W, y);
  if (cfg.codePos === 'footer') textLine(g, photoCode(), Math.round(22 * S), W, y, true);
  }
  TH.deco?.(g, W, height, S, 'color');
  drawStickers(g, W, false);
  return c;
}

// Landscape ticket: drawn sideways. Colour keeps it landscape; thermal turns it 90 degrees so only the ticket's length feeds out.
function renderTicket(mode) {
  PS = +cfg.width / 384;
  const W = +cfg.width, o = landGeom(W), { Lt, Ht, boxes } = o;
  const P = document.createElement('canvas'); P.width = Lt; P.height = Ht;
  const pg = P.getContext('2d'); pg.fillStyle = '#fff'; pg.fillRect(0, 0, Lt, Ht); pg.imageSmoothingQuality = 'high';
  boxes.forEach((b, i) => {
    pg.save(); pg.beginPath(); pg.rect(b.x, b.y, b.w, b.h); pg.clip();
    if (photos[i]) drawPhoto(pg, photos[i], b, 0);
    else { pg.fillStyle = '#ddd'; pg.fillRect(b.x, b.y, b.w, b.h); pg.fillStyle = '#000'; pg.font = `${Math.round(28 * o.S)}px system-ui`; pg.textAlign = 'center'; pg.textBaseline = 'middle'; pg.fillText(i + 1, b.x + b.w / 2, b.y + b.h / 2); }
    pg.restore();
  });
  if (mode === 'color') {
    const K = 1600 / Lt, c = document.createElement('canvas'); c.width = 1600; c.height = Math.round(Ht * K);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.scale(K, K); g.drawImage(P, 0, 0);
    drawTicketDeco(g, o, 'color');
    // stickers are stored for the upright strip, so draw them upright and turn them back
    const s = document.createElement('canvas'); s.width = c.height; s.height = c.width;
    const sg = s.getContext('2d'); sg.scale(K, K); drawStickers(sg, Ht, false);
    g.setTransform(1, 0, 0, 1, 0, 0); g.translate(0, c.height); g.rotate(-Math.PI / 2); g.drawImage(s, 0, 0);
    return c;
  }
  const R = document.createElement('canvas'); R.width = Ht; R.height = Lt;
  const g = R.getContext('2d', { willReadFrequently: true });
  const turn = src => { g.save(); g.translate(Ht, 0); g.rotate(Math.PI / 2); g.drawImage(src, 0, 0); g.restore(); };
  g.fillStyle = '#fff'; g.fillRect(0, 0, Ht, Lt); turn(P);
  const rb = boxes.map((b, i) => ({ x: Ht - b.y - b.h, y: b.x, w: b.h, h: b.w, filled: !!photos[i] }));
  const mono = dither(g.getImageData(0, 0, Ht, Lt), rb);
  const img = g.createImageData(Ht, Lt);
  mono.forEach((v, i) => { const s = v ? 0 : 255; img.data.set([s, s, s, 255], i * 4); });
  g.putImageData(img, 0, 0);
  const D = document.createElement('canvas'); D.width = Lt; D.height = Ht;
  drawTicketDeco(D.getContext('2d'), o, 'mono'); turn(D);
  drawStickers(g, Ht, true);
  const final = g.getImageData(0, 0, Ht, Lt), px = new Uint8Array(Ht * Lt);
  for (let i = 0; i < px.length; i++) px[i] = final.data[i * 4] < 128 ? 1 : 0;
  return { w: Ht, h: Lt, px, image: final };
}
// Photos are dithered; text, logo edges and borders stay solid.
function render() {
  frameStage(); PS = +cfg.width / 384;
  if (T().landscape) return renderTicket('mono');
  const W = +cfg.width, S = W / 384, { boxes, height } = layoutBoxes(W), TH = T(), E = eff();
  const logoW = logoImg ? Math.min(W * .6, logoImg.width) : 0, logoH = logoImg ? Math.round(logoImg.height * logoW / logoImg.width) : 0;
  const c = document.createElement('canvas'); c.width = W; c.height = Math.ceil(height + logoH + 460 * S);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  let y = 12;
  if (TH.header) y = TH.header(g, W, S, y, 'mono');
  else {
  if (logoImg) { g.drawImage(logoImg, (W - logoW) / 2, y, logoW, logoH); y += logoH + 10; }
  if (cfg.title) y += textLine(g, cfg.title, Math.round(40 * S), W, y, true) + 4;
  if (cfg.codePos === 'header') y += textLine(g, photoCode(), Math.round(22 * S), W, y, true) + 4;
  }
  const top = y;
  boxes.forEach((b, i) => {
    g.save(); roundRect(g, b.x, top + b.y, b.w, b.h, E.radius); g.clip();
    const p = photos[i];
    if (p) {
      drawPhoto(g, p, b, top);
    } else {
      g.fillStyle = '#ddd'; g.fillRect(b.x, top + b.y, b.w, b.h);
      g.fillStyle = '#000'; g.font = `${Math.round(28 * S)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(i + 1, b.x + b.w / 2, top + b.y + b.h / 2);
    }
    g.restore();
  });
  const mono = dither(g.getImageData(0, 0, W, c.height), boxes.map((b, i) => ({ ...b, y: b.y + top, filled: !!photos[i] })));
  // second pass: paint the dithered result back, then draw borders and footer on top
  const img = g.createImageData(W, c.height);
  mono.forEach((v, i) => { const s = v ? 0 : 255; img.data.set([s, s, s, 255], i * 4); });
  g.putImageData(img, 0, 0);
  if (E.border) {
    g.lineWidth = +E.border; g.strokeStyle = '#000';
    for (const b of boxes) { roundRect(g, b.x + E.border / 2, top + b.y + E.border / 2, b.w - E.border, b.h - E.border, E.radius); g.stroke(); }
  }
  y = top + height + 12;
  if (TH.footer) y = TH.footer(g, W, S, y, slots(), 'mono');
  else {
  if (cfg.footer) y += textLine(g, cfg.footer, Math.round(26 * S), W, y);
  if (cfg.date) y += textLine(g, new Date().toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }), Math.round(20 * S), W, y);
  if (cfg.codePos === 'footer') y += textLine(g, photoCode(), Math.round(22 * S), W, y, true);
  }
  TH.deco?.(g, W, Math.ceil(y + 8), S, 'mono');
  drawStickers(g, W, true);
  const final = g.getImageData(0, 0, W, Math.ceil(y + 8));
  const px = new Uint8Array(W * final.height);
  for (let i = 0; i < px.length; i++) px[i] = final.data[i * 4] < 128 ? 1 : 0;
  return { w: W, h: final.height, px, image: final };
}
// Auto assist, per photo: fix exposure, lift shadowed faces, then add local contrast and edge detail.
function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  const pass = (a, b, len, lines, step, jump) => {
    for (let l = 0; l < lines; l++) {
      const at = i => a[l * jump + Math.max(0, Math.min(len - 1, i)) * step];
      let sum = 0; for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < len; i++) { b[l * jump + i * step] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r); }
    }
  };
  pass(src, tmp, w, h, 1, w); pass(tmp, out, h, w, w, 1);
  return out;
}
function enhance(lum, W, b, sharp) {
  const { w, h } = b, p = new Float32Array(w * h), hist = new Uint32Array(256);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = lum[(b.y + y) * W + b.x + x]; p[y * w + x] = v; hist[Math.max(0, Math.min(255, Math.round(v)))]++;
  }
  const level = q => { let n = 0, i = 0; while (i < 255 && (n += hist[i]) < q * w * h) i++; return i; };
  let lo = level(.01), hi = level(.99);
  if (hi - lo < 80) { const mid = (hi + lo) / 2; lo = mid - 40; hi = mid + 40; }   // don't blow up flat scenes
  const median = Math.max(.05, Math.min(.95, (level(.5) - lo) / (hi - lo)));
  const gamma = Math.max(.6, Math.min(1.3, Math.log(.58) / Math.log(median)));
  for (let i = 0; i < p.length; i++) p[i] = 255 * Math.pow(Math.max(0, Math.min(1, (p[i] - lo) / (hi - lo))), gamma);
  const wide = boxBlur(p, w, h, Math.max(4, Math.round(w / 24))), fine = boxBlur(p, w, h, 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    lum[(b.y + y) * W + b.x + x] = Math.max(0, Math.min(255, p[i] + .35 * (p[i] - wide[i]) + sharp / 10 * (p[i] - fine[i])));
  }
}
// Art looks: turn a photo into clean black-and-white artwork that prints more clearly than raw dots.
function artFilter(lum, W, b, look, amt) {
  const { w, h } = b, p = new Float32Array(w * h), k = amt / 100;      // k: 0 = fine detail, 1 = bold and simple
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p[y * w + x] = lum[(b.y + y) * W + b.x + x];
  const fine = boxBlur(p, w, h, 1), wide = boxBlur(p, w, h, Math.max(4, Math.round(w / (34 - k * 14))));
  const soft = boxBlur(boxBlur(p, w, h, 2), w, h, 2), out = new Float32Array(w * h);
  const cell = 3 + Math.round(k * 4), c = Math.SQRT1_2, dots = look === 'halftone' ? boxBlur(p, w, h, Math.round(cell / 2)) : null;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, line = fine[i] < wide[i] * (.92 - k * .06);     // darker than its surroundings = an outline
    let v;
    if (look === 'lineart') v = line ? 0 : 255;
    else if (look === 'comic') {
      const s = Math.round(soft[i] / 255 * 2) * 127.5;                    // three flat tones
      v = line ? 0 : s;
    } else if (look === 'stencil') v = p[i] < wide[i] * (.97 - k * .12) ? 0 : 255;   // adaptive threshold
    else {                                                                // retro halftone: newspaper dots at 45 degrees
      const u = (x * c + y * c) / cell, t = (-x * c + y * c) / cell;
      const fu = u - Math.round(u), ft = t - Math.round(t);
      const dark = 1 - Math.min(1, Math.max(0, dots[i] / 255)), radius = Math.sqrt(dark * 1.25 / Math.PI);
      v = Math.hypot(fu, ft) < radius ? 0 : 255;
    }
    out[i] = v;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) lum[(b.y + y) * W + b.x + x] = out[y * w + x];
}
// Cell-based styles. Both turn each photo into pure black and white before printing.
// 8x8 Bayer matrix, built by the standard doubling rule.
const BAYER8 = (() => { let m = [0]; for (let n = 1; n < 8; n *= 2) { const s = n * 2, o = Array(s * s); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = m[y * n + x] * 4; o[y * s + x] = v; o[y * s + x + n] = v + 2; o[(y + n) * s + x] = v + 3; o[(y + n) * s + x + n] = v + 1; } m = o; } return m; })();
const RAMP = ' .:-=+*#%@';   // light to dark; sorted by real ink below
let atlas = null;
function glyphAtlas(cw, ch) {
  const key = cw + 'x' + ch; if (atlas?.key === key) return atlas;
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = cw; c.height = ch;
  const masks = [...RAMP].map(char => {
    g.clearRect(0, 0, cw, ch); g.fillStyle = '#000'; g.font = `bold ${ch}px monospace`; g.textBaseline = 'middle'; g.textAlign = 'center';
    g.fillText(char, cw / 2, ch / 2 + 1);
    const px = g.getImageData(0, 0, cw, ch).data, m = new Uint8Array(cw * ch); let ink = 0;
    for (let i = 0; i < m.length; i++) if (px[i * 4 + 3] > 110) { m[i] = 1; ink++; }
    return { m, ink };
  }).sort((a, b) => a.ink - b.ink);                                            // order by real ink, not by guess
  return (atlas = { key, masks });
}
function cellStyle(lum, w, h, boxes, mode) {
  const S = w / 384;
  if (mode === 'halftone') {
    const cell = Math.max(4, Math.round(5 * S)), c = Math.SQRT1_2, avg = boxBlur(lum, w, h, Math.round(cell / 2));
    for (const b of boxes) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
      const i = y * w + x, u = (x * c + y * c) / cell, t = (-x * c + y * c) / cell;
      const dark = 1 - Math.min(1, Math.max(0, avg[i] / 255)), r = Math.sqrt(dark * 1.25 / Math.PI);
      lum[i] = Math.hypot(u - Math.round(u), t - Math.round(t)) < r ? 0 : 255;
    }
  } else {
    const cw = Math.max(5, Math.round(6 * S)), ch = Math.round(cw * 1.9), { masks } = glyphAtlas(cw, ch);
    for (const b of boxes) {
      const cells = [];
      for (let y0 = b.y; y0 < b.y + b.h; y0 += ch) for (let x0 = b.x; x0 < b.x + b.w; x0 += cw) {
        const x1 = Math.min(x0 + cw, b.x + b.w), y1 = Math.min(y0 + ch, b.y + b.h); let sum = 0, n = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { sum += lum[y * w + x]; n++; }
        cells.push({ x0, y0, x1, y1, v: sum / n });
      }
      // rank-based stretch (histogram equalisation): every character gets used, so faces keep their features
      const order = cells.map((c, i) => [c.v, i]).sort((p, q) => p[0] - q[0]), rank = new Float32Array(cells.length);
      order.forEach(([, i], r) => { rank[i] = r / Math.max(1, cells.length - 1); });
      cells.forEach((c, i) => {
        const dark = 1 - (rank[i] * .7 + Math.min(1, c.v / 255) * .3), m = masks[Math.max(0, Math.min(masks.length - 1, Math.round(dark * (masks.length - 1))))].m;
        for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) lum[y * w + x] = m[(y - c.y0) * cw + (x - c.x0)] ? 0 : 255;
      });
    }
  }
}
function dither(data, photoBoxes) {
  const { width: w, height: h } = data, d = data.data;
  const lum = new Float32Array(w * h), inPhoto = new Uint8Array(w * h);
  for (const b of photoBoxes) for (let y = b.y; y < b.y + b.h; y++) inPhoto.fill(1, y * w + b.x, y * w + b.x + b.w);
  const f = (259 * (+cfg.contrast + 255)) / (255 * (259 - cfg.contrast));
  for (let i = 0; i < w * h; i++) lum[i] = .299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2];
  if (cfg.enhance) for (const b of photoBoxes) if (b.filled) enhance(lum, w, b, +cfg.sharp);
  if (cfg.look !== 'photo') for (const b of photoBoxes) if (b.filled) artFilter(lum, w, b, cfg.look, +cfg.lookAmt);
  for (let i = 0; i < w * h; i++) {
    let v = lum[i];
    if (inPhoto[i]) v = Math.max(0, Math.min(255, f * (v - 128) + 128 + +cfg.bright));
    lum[i] = v;
  }
  if (cfg.dither === 'halftone' || cfg.dither === 'ascii') cellStyle(lum, w, h, photoBoxes, cfg.dither);
  const out = new Uint8Array(w * h);
  const spread = cfg.dither === 'floyd' ? [[1, 0, 7 / 16], [-1, 1, 3 / 16], [0, 1, 5 / 16], [1, 1, 1 / 16]]
    : cfg.dither === 'atkinson' ? [[1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]].map(([a, b]) => [a, b, 1 / 8]) : [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const t = inPhoto[i] && cfg.dither === 'bayer' ? (BAYER8[(y & 7) * 8 + (x & 7)] + .5) * 4 : 128;
    out[i] = lum[i] < t ? 1 : 0;
    if (!inPhoto[i]) continue;
    const err = lum[i] - (out[i] ? 0 : 255);
    for (const [dx, dy, k] of spread) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && nx < w && ny < h && inPhoto[ny * w + nx]) lum[ny * w + nx] += err * k;
    }
  }
  return out;
}
let pending = 0;
function draw() {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(() => {
    const r = render(), p = $('#preview');
    p.width = r.w; p.height = r.h; p.getContext('2d').putImageData(r.image, 0, 0);
  });
}
function changed() { store.set('pb.cfg', cfg); syncInputs(); draw(); }

/* ---------- photos ---------- */
function addPhoto(img) {
  if (photos.length >= slots()) return say('All slots are filled. Remove a photo or add a row.');
  if (!photos.length) clearStickers();
  code = '';
  photos.push({ img, id: Math.random(), zoom: 1, x: .5, y: .5 }); selected = photos.length - 1; showThumbs(); draw();
}
function showThumbs() {
  const t = $('#thumbs'); t.textContent = '';
  photos.forEach((p, i) => {
    const d = document.createElement('div'); d.className = 'th' + (i === selected ? ' sel' : '');
    const c = document.createElement('canvas'); c.width = c.height = 192;
    const s = Math.min(p.img.width, p.img.height);
    c.getContext('2d').drawImage(p.img, (p.img.width - s) / 2, (p.img.height - s) / 2, s, s, 0, 0, 192, 192);
    c.onclick = () => { selected = i; showThumbs(); };
    const move = document.createElement('button'); move.textContent = '◀'; move.title = 'Move earlier'; move.disabled = !i;
    move.onclick = () => { [photos[i - 1], photos[i]] = [photos[i], photos[i - 1]]; selected = i - 1; showThumbs(); draw(); };
    const x = document.createElement('button'); x.textContent = '✕'; x.title = 'Remove';
    x.onclick = () => { photos.splice(i, 1); selected = 0; showThumbs(); draw(); };
    d.append(c, move, x); t.append(d);
  });
  const p = photos[selected]; $('#adjust').hidden = !p;
  if (p) { $('#zoom').value = p.zoom; $('#px').value = p.x; $('#py').value = p.y; }
}
for (const [id, k] of [['zoom', 'zoom'], ['px', 'x'], ['py', 'y']])
  $('#' + id).oninput = e => { if (photos[selected]) { photos[selected][k] = +e.target.value; draw(); } };

const loadImage = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
function downscale(img, max = 2400) {
  const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c;
}
const fileImage = async (file, max) => {
  const url = URL.createObjectURL(file);
  try { return downscale(await loadImage(url), max); } finally { URL.revokeObjectURL(url); }
};
$('#upload').onchange = async e => {
  for (const f of e.target.files) { try { const c = await fileImage(f); fixLight(c); addPhoto(c); } catch { say('Could not read ' + f.name); } }
  e.target.value = '';
};

// pick = {id} for one specific camera, or {side:'user'|'environment'}
let mirrored = true, opening = false, camState = {};
async function openStream(pick) {
  const size = { width: { ideal: 1920 }, height: { ideal: 1440 } };
  const fixed = pick.id || (pick.side === 'user' ? cfg.frontCam : pick.side === 'environment' ? cfg.backCam : '');
  const want = [...(fixed ? [{ deviceId: { exact: fixed } }] : []),
    ...(pick.side ? [{ facingMode: { exact: pick.side } }, { facingMode: pick.side }] : [])];
  let error;
  for (const w of want) {
    try { return await navigator.mediaDevices.getUserMedia({ video: { ...w, ...size } }); }
    catch (e) { error = e; if (e.name === 'NotAllowedError') break; }
  }
  throw error;
}
async function startCamera(pick = { side: facing }) {
  if (opening || busy) return;
  opening = true; $('#shoot').disabled = true;
  stream?.getTracks().forEach(t => t.stop());       // Android allows one open camera at a time
  try {
    stream = await openStream(pick); camState = {};
    const track = stream.getVideoTracks()[0], set = track.getSettings(), v = $('#video');
    v.srcObject = stream; v.style.display = 'block'; await v.play();
    const cams = await listCameras(set.deviceId);
    const label = cams.find(c => c.deviceId === set.deviceId)?.label || '';
    facing = set.facingMode || (/front/i.test(label) ? 'user' : /back|rear/i.test(label) ? 'environment' : pick.side || facing);
    mirrored = facing === 'user'; v.classList.toggle('mirror', mirrored);
    await setupZoom(track); await setupLight(track);
    $('#shoot').disabled = false; say('');
  } catch (e) {
    stream = null; $('#video').style.display = 'none';
    say('Could not open that camera: ' + (e.message || e.name) + '. Pick another, or check camera permission.');
  }
  opening = false;
}
async function listCameras(current) {
  const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
  const s = $('#cams'); s.textContent = '';
  cams.forEach((c, i) => s.add(new Option(c.label || 'Camera ' + (i + 1), c.deviceId)));
  s.value = current;
  for (const k of ['frontCam', 'backCam']) {
    const sel = document.querySelector(`[data-k=${k}]`); sel.textContent = '';
    sel.add(new Option('Automatic', ''));
    cams.forEach((c, i) => sel.add(new Option(c.label || 'Camera ' + (i + 1), c.deviceId)));
    if (cfg[k] && !cams.some(c => c.deviceId === cfg[k])) sel.add(new Option('Saved camera (not found now)', cfg[k]));
    sel.value = cfg[k];
  }
  return cams;
}
// Many phones expose one back camera and reach the other lenses through zoom.
async function setupZoom(track) {
  const z = track.getCapabilities?.().zoom, box = $('#lensBox'), el = $('#lens');
  box.hidden = !z || z.max <= z.min;
  if (box.hidden) return;
  const apply = async val => {
    try { camState.zoom = val; await track.applyConstraints({ advanced: [{ ...camState }] }); el.value = val; $('#lensVal').textContent = (+val).toFixed(1) + 'x'; }
    catch { say('This camera would not change zoom.'); }
  };
  el.min = z.min; el.max = z.max; el.step = z.step || 0.1;
  el.oninput = () => apply(+el.value);
  await apply(Math.min(z.max, Math.max(z.min, 1)));   // start at 1x, not ultra-wide
}
$('#camBtn').onclick = () => startCamera();
$('#flip').onclick = () => startCamera({ side: facing === 'user' ? 'environment' : 'user' });
$('#cams').onchange = e => { if (e.target.value) startCamera({ id: e.target.value }); };
// Light: keep exposure, white balance and focus automatic and metered on the middle of the picture,
// where the faces are, so a bright window or glare behind people does not darken them.
async function setupLight(track) {
  const caps = track.getCapabilities?.() || {}, box = $('#evBox'), el = $('#ev');
  const has = (k, v) => Array.isArray(caps[k]) && caps[k].includes(v);
  const modes = { ...(has('exposureMode', 'continuous') && { exposureMode: 'continuous' }), ...(has('whiteBalanceMode', 'continuous') && { whiteBalanceMode: 'continuous' }),
    ...(has('focusMode', 'continuous') && { focusMode: 'continuous' }), ...(caps.pointsOfInterest && { pointsOfInterest: [{ x: .5, y: .5 }] }) };
  const ec = caps.exposureCompensation; box.hidden = !ec || ec.max <= ec.min;
  if (!box.hidden) { el.min = ec.min; el.max = ec.max; el.step = ec.step || .1; el.value = Math.max(ec.min, Math.min(ec.max, +cfg.ev)); $('#evVal').textContent = (+el.value).toFixed(1); modes.exposureCompensation = +el.value; }
  if (cfg.autoLight || !box.hidden) {
    Object.assign(camState, cfg.autoLight ? modes : { exposureCompensation: modes.exposureCompensation });
    try { await track.applyConstraints({ advanced: [{ ...camState }] }); } catch { /* the camera keeps its own settings */ }
  }
  el.oninput = async () => {
    cfg.ev = +el.value; $('#evVal').textContent = cfg.ev.toFixed(1); camState.exposureCompensation = cfg.ev; store.set('pb.cfg', cfg);
    try { await track.applyConstraints({ advanced: [{ ...camState }] }); } catch {}
  };
}
// Software fix for each picture: lift a dark face against a bright background, pull back blown-out glare.
function fixLight(canvas) {
  if (!cfg.autoLight) return;
  const w = canvas.width, h = canvas.height, g = canvas.getContext('2d', { willReadFrequently: true });
  const small = document.createElement('canvas'); small.width = 64; small.height = 48;
  const sg = small.getContext('2d', { willReadFrequently: true }); sg.drawImage(canvas, 0, 0, 64, 48);
  const d = sg.getImageData(0, 0, 64, 48).data; let mid = 0, midN = 0, edge = 0, edgeN = 0, hot = 0;
  for (let y = 0; y < 48; y++) for (let x = 0; x < 64; x++) {
    const i = (y * 64 + x) * 4, v = .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2];
    if (x >= 16 && x < 48 && y >= 10 && y < 38) { mid += v; midN++; } else { edge += v; edgeN++; }
    if (v > 245) hot++;
  }
  mid /= midN; edge /= edgeN;
  const backlit = Math.max(0, Math.min(1, (edge - mid - 25) / 60));            // background much brighter than faces
  const target = 125 + backlit * 10, gamma = Math.max(.5, Math.min(1.25, Math.log(target / 255) / Math.log(Math.max(20, mid) / 255)));
  const glare = hot / (64 * 48) > .06, knee = glare ? 190 : 225;               // glare: start rolling highlights off earlier
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    let v = 255 * Math.pow(i / 255, gamma);
    if (v > knee) v = knee + (v - knee) * (glare ? .4 : .55);
    lut[i] = Math.max(0, Math.min(255, Math.round(v)));
  }
  if (Math.abs(gamma - 1) < .04 && !glare) return;                              // already well exposed
  const img = g.getImageData(0, 0, w, h), p = img.data;
  for (let i = 0; i < p.length; i += 4) { p[i] = lut[p[i]]; p[i + 1] = lut[p[i + 1]]; p[i + 2] = lut[p[i + 2]]; }
  g.putImageData(img, 0, 0);
}
// Flash: rear light for the back camera, a white screen for the front camera or a webcam.
// Returns a function that switches it off again.
let noTorch = false;
async function flashOn() {
  if (!cfg.flash) return () => {};
  if (facing !== 'environment') {
    $('#flash').hidden = false; await sleep(900);     // give the camera time to adjust exposure
    return () => { $('#flash').hidden = true; };
  }
  const track = stream?.getVideoTracks()[0];
  // Send the current zoom along with the light, so toggling it cannot jump back to the wide lens.
  const zoom = track?.getSettings?.().zoom, light = torch => ({ advanced: [{ torch, ...camState, ...(zoom ? { zoom } : {}) }] });
  try {
    if (!track?.getCapabilities?.().torch) throw new Error('no torch');
    await track.applyConstraints(light(true));
  } catch { noTorch = true; return () => {}; }
  await sleep(900);
  return () => { track.applyConstraints(light(false)).catch(() => {}); };
}
$('#shoot').onclick = async () => {
  if (busy || opening) return; busy = true; $('#shoot').disabled = true;
  const lock = on => ['#camBtn', '#flip', '#cams'].forEach(q => { $(q).disabled = on; });
  lock(true);
  if (photos.length >= slots()) { photos = []; showThumbs(); draw(); }
  Extras.reset();
  const v = $('#video');
  say(''); noTorch = false;
  try {
  while (photos.length < slots()) {
    const stopWatch = Extras.watch(v);                     // remembers the last moments for the Boomerang
    for (let s = +$('#delay').value; s > 0; s--) { $('#count').textContent = s; await sleep(1000); }
    stopWatch();
    $('#count').textContent = '📸';
    const flashOff = await flashOn();
    try {
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    const g = c.getContext('2d');
    if (mirrored) { g.translate(c.width, 0); g.scale(-1, 1); }
    if (!c.width) throw new Error('no picture');
    g.drawImage(v, 0, 0); fixLight(c); addPhoto(c);
    } finally { flashOff(); }
    await sleep(700);
  }
    Extras.finish();
    if (cfg.autosave && !document.body.classList.contains('booth')) { await saveStrip(); say(`Saved ${photoCode()} to Downloads.`); }
    if (noTorch) say('No flash fired: the browser cannot use one on this camera. Try another back camera.');
  } catch { say('Camera stopped. Tap Start camera and try again.'); }
  $('#count').textContent = ''; busy = false; $('#shoot').disabled = false; lock(false);
};
$('#delay').value = store.get('pb.delay', '3');
$('#delay').onchange = e => store.set('pb.delay', e.target.value);
$('#clear').onclick = () => { clearStickers(); photos = []; selected = 0; showThumbs(); draw(); say(''); };

/* ---------- auto save ---------- */
function saveCanvas(canvas, name, type) {
  return new Promise(done => canvas.toBlob(blob => {
    if (!blob) { say('Could not save ' + name); return done(); }
    const url = URL.createObjectURL(blob); download(name, url);
    setTimeout(() => URL.revokeObjectURL(url), 10000); done();
  }, type, .92));
}
let savedKey = '';
const stripKey = () => photoCode() + JSON.stringify([stickers, photos.map(p => [p.id, p.zoom, p.x, p.y]), pickLayout(cfg)]);
async function saveStrip() {
  savedKey = stripKey();
  const name = photoCode(), r = render(), c = document.createElement('canvas');
  const used = store.get('pb.codes', []);
  if (!used.includes(name)) store.set('pb.codes', [...used, name].slice(-5000));
  c.width = r.w; c.height = r.h; c.getContext('2d').putImageData(r.image, 0, 0);
  await saveCanvas(c, `${name}-print.png`, 'image/png');
  await saveCanvas(renderColor(r.h), `${name}.jpg`, 'image/jpeg');
  await Extras.save(name);
}

// Save again only if something changed since the last save (for example, stickers).
async function saveFinal() { if (cfg.autosave && photos.length && savedKey !== stripKey()) await saveStrip(); }

/* ---------- layout editor ---------- */
function showRows() {
  const box = $('#rows'); box.textContent = '';
  cfg.rows.forEach((r, i) => {
    const d = document.createElement('div'); d.className = 'lr';
    const sel = (opts, val, key) => {
      const s = document.createElement('select');
      for (const [v, label] of opts) s.add(new Option(label, v));
      s.value = val; s.onchange = () => { r[key] = +s.value; photos.length = Math.min(photos.length, slots()); selected = 0; showThumbs(); changed(); };
      return s;
    };
    const del = document.createElement('button'); del.textContent = '✕'; del.title = 'Remove row'; del.disabled = cfg.rows.length === 1;
    del.onclick = () => { cfg.rows.splice(i, 1); photos.length = Math.min(photos.length, slots()); selected = 0; showRows(); showThumbs(); changed(); };
    d.append(sel([[1, '1 photo'], [2, '2 side by side'], [3, '3 side by side']], r.n, 'n'),
      sel([[.56, 'Wide'], [.75, 'Landscape'], [1, 'Square'], [1.35, 'Portrait']], r.h, 'h'), del);
    box.append(d);
  });
}
THEME_LIST.forEach(([k, n]) => $('#themeSel').add(new Option(n, k)));
Object.entries(PAPERS).forEach(([k, p]) => $('#paperSel').add(new Option(p.label, k)));
function syncInputs() {
  $('#tailVal').textContent = cfg.tail;
  document.querySelectorAll('[data-k]').forEach(el => {
    if (el.type === 'checkbox') el.checked = cfg[el.dataset.k]; else el.value = cfg[el.dataset.k];
  });
}
document.querySelectorAll('[data-k]').forEach(el => el.addEventListener('input', () => {
  const k = el.dataset.k;
  cfg[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
  if (k === 'prefix') code = '';
  if (k === 'profile' && PROFILES[cfg.profile]) { Object.assign(cfg, PROFILES[cfg.profile]); syncInputs(); }
  if (k === 'proto' && cfg.proto === 'cat') { cfg.width = '384'; syncInputs(); }
  if (k === 'width' && cfg.width !== '384' && cfg.proto === 'cat') { cfg.width = '384'; syncInputs(); say('Cat printers are 58 mm only.'); }
  changed();
}));
$('#preset').add(new Option('Choose a preset…', ''));
Object.keys(PRESETS).forEach(n => $('#preset').add(new Option(n)));
$('#preset').onchange = e => {
  if (!e.target.value) return;
  cfg.rows = toRows(PRESETS[e.target.value]); photos.length = Math.min(photos.length, slots()); selected = 0;
  showRows(); showThumbs(); changed();
};
$('#addRow').onclick = () => { if (cfg.rows.length < 8) { cfg.rows.push({ n: 1, h: .75 }); showRows(); changed(); } };

async function setLogo(src) { cfg.logo = src; logoImg = src ? await loadImage(src).catch(() => null) : null; changed(); }
$('#logo').onchange = async e => {
  const f = e.target.files[0]; if (f) setLogo((await fileImage(f, 384)).toDataURL()); e.target.value = '';
};
$('#noLogo').onclick = () => setLogo('');

let saved = store.get('pb.layouts', {});
function showSaved(pick = '') {
  const s = $('#saved'); s.textContent = ''; s.add(new Option('My saved layouts…', ''));
  Object.keys(saved).forEach(n => s.add(new Option(n))); s.value = pick;
}
const pickLayout = o => Object.fromEntries(LAYOUT_KEYS.filter(k => k in o).map(k => [k, structuredClone(o[k])]));
$('#save').onclick = () => {
  const n = prompt('Name this layout', $('#saved').value || 'My layout'); if (!n) return;
  saved[n] = pickLayout(cfg); store.set('pb.layouts', saved); showSaved(n); say('Saved "' + n + '"');
};
$('#saved').onchange = async e => {
  const l = saved[e.target.value]; if (!l) return;
  Object.assign(cfg, pickLayout(l)); photos.length = Math.min(photos.length, slots()); selected = 0;
  syncInputs(); showRows(); showThumbs(); await setLogo(cfg.logo);
};
$('#del').onclick = () => { delete saved[$('#saved').value]; store.set('pb.layouts', saved); showSaved(); };
function download(name, href) { const a = document.createElement('a'); a.href = href; a.download = name; a.click(); }
$('#export').onclick = () => download('photobooth-layouts.txt', 'data:text/plain;charset=utf-8,' + encodeURIComponent(JSON.stringify(saved)));
$('#import').onchange = async e => {
  try {
    const data = JSON.parse(await e.target.files[0].text()); let n = 0;
    for (const [name, l] of Object.entries(data)) {
      if (Array.isArray(l.rows) && l.rows.length && l.rows.every(r => [1, 2, 3].includes(r.n) && r.h > 0 && r.h < 3)) { saved[name] = pickLayout(l); n++; }
    }
    store.set('pb.layouts', saved); showSaved(); say(`Imported ${n} layout(s).`);
  } catch { say('That file is not a layout export.'); }
  e.target.value = '';
};

/* ---------- printing ---------- */
// Printer models: picking one sets the values that suit it. Anything can still be changed afterwards.
const PROFILES = {
  xp58: { output: 'thermal', proto: 'escpos', width: '384', speed: 'fast', heat: 'default' },       // Xprinter XP-58IIB, 90 mm/s
  oc210: { output: 'thermal', proto: 'escpos', width: '384', speed: 'fast', heat: 'default' },      // Officom OC-PT210
  esc58: { output: 'thermal', proto: 'escpos', width: '384', speed: 'safe', heat: 'default' },      // any other 58 mm ESC/POS
  esc80: { output: 'thermal', proto: 'escpos', width: '576', speed: 'safe', heat: 'default' },      // any 80 mm ESC/POS
  cat: { output: 'thermal', proto: 'cat', width: '384', speed: 'safe', heat: 'default' },           // mini "cat" printers
  color: { output: 'color', paper: 'p4x6', sheet: 'double' }                                         // colour photo printer, system print
};
const connected = name => { $('#status').textContent = '● ' + name; say('Connected to ' + name + '. Run a test print first.'); };
async function connect(how) {
  try { connected(await how()); }
  catch (e) { if (e.name !== 'NotFoundError') say(e.message); }
}
const BT_HINT = 'Printer not in the list? It may use classic Bluetooth, which phones cannot reach from a web page. On a computer: pair it in system settings, then use Serial / paired. On a phone: use the USB cable.';
$('#connect').onclick = () => connect(async () => { try { return await Printer.bluetooth(cfg.uuid, () => { $('#status').textContent = 'Printer disconnected (reconnects on print)'; }); } catch (e) { if (e.name === 'NotFoundError') say(BT_HINT); throw e; } });
const lost = () => { $('#status').textContent = 'Printer disconnected (reconnects on print)'; };
$('#usb').onclick = $('#usb2').onclick = () => connect(() => Printer.usb(lost));
Printer.usbKnown(lost).then(n => { if (n) $('#status').textContent = '● ' + n; }).catch(() => {});
$('#serial').onclick = () => connect(() => Printer.serial());
// Blank rows are part of the picture (8 dots = 1 mm), so the last text clears the tear bar.
function padBottom(m) {
  const h = m.h + (+cfg.tail) * 8, px = new Uint8Array(m.w * h);
  px.set(m.px);
  return { w: m.w, h, px };
}
// Packet size and gap between packets. Faster keeps the printer fed so it does not stall and leave lines.
const SPEEDS = { safe: { chunk: 100, pace: 20 }, fast: { chunk: 180, pace: 6 }, fastest: { chunk: 244, pace: 2 } };
const encode = m => cfg.proto === 'cat' ? catprinter(m, +cfg.feed, +cfg.energy) : escpos(m, +cfg.feed, cfg.heat);
async function send(mono, copies) {
  if (cfg.output === 'color') return sendColor(mono, copies);
  if (!Printer.link) return say('Connect a printer first, or use System print.');
  let ok = false;
  if (busy) return; busy = true; $('#print').disabled = $('#test').disabled = true;
  try {
    const bytes = encode(padBottom(mono));
    for (let i = 0; i < copies; i++) { say(`Printing ${i + 1} of ${copies}…`); await Printer.link.send(bytes, SPEEDS[cfg.speed] || SPEEDS.fast); await sleep(800); }
    say('Sent to printer.'); ok = true;
  } catch (e) { say('Print failed: ' + e.message); }
  busy = false; $('#print').disabled = $('#test').disabled = false;
  return ok;
}
$('#print').onclick = () => {
  if (!photos.length) return say('Take or upload a photo first.');
  saveFinal();
  send(render(), Math.max(1, Math.min(10, +$('#copies').value || 1)));
};
$('#test').onclick = () => {
  const w = +cfg.width, h = 120, px = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    px[y * w + x] = x < 4 || x >= w - 4 || y < 4 || y >= h - 4 || (y > 30 && y < 90 && ((x >> 4) + (y >> 4)) % 2) ? 1 : 0;
  send({ w, h, px }, 1);
};
$('#png').onclick = async () => {
  if (!photos.length) return say('Take or upload a photo first.');
  await saveStrip(); say(`Saved ${photoCode()} to Downloads.`);
};
$('#sys').onclick = () => window.print();

$('#stickerBox').append(stickerTools());
$('#ownSticker').onclick = () => { addSticker($('#ownText').value); $('#ownText').value = ''; };
stickersChanged = () => { $('#preview').style.touchAction = stickers.length ? 'none' : ''; draw(); };
dragStickers($('#preview'), draw);
syncInputs(); showRows(); showSaved(); draw();
if (cfg.logo) setLogo(cfg.logo);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
