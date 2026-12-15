// Design templates. A template draws its own header and footer around the photos and may change
// spacing and corners. Everything is black on white so it prints cleanly; the colour file adds paper tint.
const SANS = 'system-ui,"Segoe UI",Roboto,Arial,sans-serif', MONO = '"Courier New",Courier,monospace', SERIF = 'Georgia,"Times New Roman",serif';
const HEAD = 'Impact,"Arial Black","Helvetica Neue",Arial,sans-serif';

// PS = current print scale (dots per 384). Thermal heads need roughly 14+ dots for text to stay readable, so nothing goes below that.
let PS = 1; const MINTXT = 14;
function tx(g, s, size, x, y, o = {}) {
  const { bold, italic, font = SANS, align = 'left', color = '#000', max, sp = 0 } = o, floor = MINTXT * PS;
  let sz = Math.max(size, floor); const f = () => `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${Math.round(sz)}px ${font}`;
  try { g.letterSpacing = sp + 'px'; } catch { /* older browsers ignore spacing */ }
  g.font = f(); if (max) while (g.measureText(s).width > max && sz > floor) { sz--; g.font = f(); }
  g.fillStyle = color; g.textAlign = align; g.textBaseline = 'top'; g.fillText(s, x, y);
  try { g.letterSpacing = '0px'; } catch {}
  return Math.round(sz * 1.3);
}
const wrapText = (g, s, max) => {
  const out = []; let line = '';
  for (const w of s.split(' ')) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; }
  return line ? [...out, line] : out;
};
function rule(g, x1, x2, y, w) { g.fillStyle = '#000'; g.fillRect(x1, y, x2 - x1, w); }
function dashed(g, x1, x2, y, S) {
  g.save(); g.strokeStyle = '#000'; g.lineWidth = 1.6 * S; g.setLineDash([5 * S, 4 * S]);
  g.beginPath(); g.moveTo(x1, y); g.lineTo(x2, y); g.stroke(); g.restore();
}
function seeded(str) {
  let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h += 0x6d2b79f5; let t = Math.imul(h ^ (h >>> 15), 1 | h); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Decorative bars drawn from the photo code (not a scannable barcode).
function bars(g, x, y, w, h, str) {
  const r = seeded(str); g.fillStyle = '#000'; let cx = x;
  while (cx < x + w - 2) { const bw = 1 + Math.floor(r() * 3) * 1.5, gap = 1 + Math.floor(r() * 2) * 1.5; g.fillRect(cx, y, Math.min(bw, x + w - cx), h); cx += bw + gap; }
}
function plane(g, cx, cy, s, color = '#000') {
  g.save(); g.fillStyle = color; g.beginPath();
  g.moveTo(cx - s, cy - s * .12); g.lineTo(cx + s * .65, cy - s * .12); g.quadraticCurveTo(cx + s * 1.15, cy, cx + s * .65, cy + s * .12); g.lineTo(cx - s, cy + s * .12); g.closePath(); g.fill();
  for (const d of [-1, 1]) {
    g.beginPath(); g.moveTo(cx - s * .05, cy + d * s * .12); g.lineTo(cx - s * .5, cy + d * s * .8); g.lineTo(cx - s * .22, cy + d * s * .8); g.lineTo(cx + s * .4, cy + d * s * .12); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(cx - s, cy + d * s * .12); g.lineTo(cx - s, cy + d * s * .45); g.lineTo(cx - s * .75, cy + d * s * .45); g.lineTo(cx - s * .5, cy + d * s * .12); g.closePath(); g.fill();
  }
  g.restore();
}
function zigzag(g, W, y, S, up) {
  g.save(); g.strokeStyle = '#000'; g.lineWidth = 1.8 * S; g.beginPath(); g.moveTo(0, y);
  for (let x = 0, i = 0; x < W + 8 * S; x += 8 * S, i++) g.lineTo(x + 4 * S, y + (i % 2 ? 0 : (up ? -4 : 4) * S));
  g.stroke(); g.restore();
}
const dayText = () => new Date().toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
const timeText = () => new Date().toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });
const shopName = () => (cfg.title || 'Photobooth').trim();
const eff = () => ({ ...cfg, ...(THEMES[cfg.theme]?.box || {}) });
const T = () => THEMES[cfg.theme] || THEMES.classic;

const THEMES = {
  classic: { label: 'Classic' },

  /* ---- receipt ---- */
  receipt: {
    label: 'Receipt', paper: '#fdfcf6', box: { gap: 10, margin: 20, border: 2, radius: 0 },
    header(g, W, S, y) {
      const M = 18 * S, row = (a, b) => { tx(g, a, 12 * S, M, y, { font: MONO }); y += tx(g, b, 12 * S, W - M, y, { font: MONO, align: 'right', bold: true }); };
      y += 8 * S;
      y += tx(g, shopName().toUpperCase(), 34 * S, W / 2, y, { align: 'center', bold: true, font: MONO, max: W - 2 * M });
      y += tx(g, 'PHOTO RECEIPT', 13 * S, W / 2, y, { align: 'center', font: MONO, sp: 3 * S }) + 4 * S;
      dashed(g, M, W - M, y, S); y += 8 * S;
      if (cfg.codePos === 'header') row('ORDER NO.', photoCode());
      if (cfg.date) { row('DATE', dayText()); row('TIME', timeText()); }
      dashed(g, M, W - M, y, S); return y + 12 * S;
    },
    footer(g, W, S, y) {
      const M = 18 * S, row = (a, b, bold) => { tx(g, a, 12 * S, M, y, { font: MONO, bold }); y += tx(g, b, 12 * S, W - M, y, { font: MONO, align: 'right', bold: true }); };
      dashed(g, M, W - M, y, S); y += 8 * S;
      for (let i = 1; i <= Math.min(slots(), 6); i++) row(`PHOTO ${i}`, 'FREE');
      y += 2 * S; row('TOTAL', 'PRICELESS', true);
      dashed(g, M, W - M, y, S); y += 9 * S;
      if (cfg.footer) y += tx(g, cfg.footer, 14 * S, W / 2, y, { align: 'center', bold: true, font: MONO, max: W - 2 * M });
      y += tx(g, 'THANK YOU! COME AGAIN', 11 * S, W / 2, y, { align: 'center', font: MONO, sp: 1 * S }) + 6 * S;
      if (cfg.codePos === 'footer') { bars(g, M + 20 * S, y, W - 2 * M - 40 * S, 28 * S, photoCode()); y += 32 * S; y += tx(g, photoCode(), 20 * S, W / 2, y, { align: 'center', bold: true, font: MONO }); }
      return y + 14 * S;
    },
    deco(g, W, H, S) { zigzag(g, W, 5 * S, S, false); zigzag(g, W, H - 6 * S, S, true); }
  },

  /* ---- boarding pass ---- */
  ticket: {
    label: 'Boarding pass', paper: '#ffffff', accent: '#7b2d2d', box: { gap: 10, margin: 16, border: 2, radius: 0 },
    header(g, W, S, y, mode) {
      const M = 14 * S, ac = mode === 'color' ? '#7b2d2d' : '#000', r = seeded(photoCode());
      g.fillStyle = ac; roundRect(g, 6 * S, y, W - 12 * S, 32 * S, 7 * S); g.fill();
      tx(g, `${shopName().toUpperCase()} AIR`, 16 * S, M + 2 * S, y + 7 * S, { bold: true, color: '#fff', max: W * .5, sp: 1 * S });
      tx(g, 'BOARDING PASS', 9 * S, W - 50 * S, y + 12 * S, { bold: true, color: '#fff', align: 'right', sp: 1 * S });
      plane(g, W - 30 * S, y + 16 * S, 11 * S, '#fff'); y += 42 * S;
      tx(g, 'FROM', 8 * S, M, y, { bold: true, sp: 1 * S }); tx(g, 'TO', 8 * S, W - M, y, { bold: true, align: 'right', sp: 1 * S }); y += 17 * S;
      tx(g, 'HOME', 30 * S, M, y, { bold: true, max: W * .32 }); tx(g, shopName().toUpperCase(), 30 * S, W - M, y, { bold: true, align: 'right', max: W * .4 });
      plane(g, W / 2 + (-4 * S), y + 17 * S, 13 * S, ac); y += 42 * S;
      const flight = 'CR' + String(1000 + Math.floor(r() * 9000)), gate = 1 + Math.floor(r() * 20), seat = (1 + Math.floor(r() * 30)) + 'ABCDEF'[Math.floor(r() * 6)];
      const cols = [['FLIGHT', flight], ['GATE', String(gate)], ['SEAT', seat], [cfg.date ? 'TIME' : '', cfg.date ? timeText() : '']], cw = (W - 2 * M) / 4;
      cols.forEach(([a, b], i) => { if (a) { tx(g, a, 8 * S, M + i * cw, y, { bold: true, sp: 1 * S }); tx(g, b, 18 * S, M + i * cw, y + 16 * S, { bold: true, max: cw - 4 * S }); } });
      y += 44 * S;
      bars(g, M, y, W - 2 * M, 24 * S, photoCode()); y += 28 * S;
      if (cfg.codePos === 'header') y += tx(g, photoCode(), 20 * S, W / 2, y, { align: 'center', bold: true, font: MONO, sp: .5 * S });
      y += 4 * S; dashed(g, 18 * S, W - 18 * S, y, S);
      const paper = mode === 'color' ? '#ffffff' : '#fff';
      for (const x of [0, W]) { g.fillStyle = paper; g.beginPath(); g.arc(x, y, 8 * S, 0, 7); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.8 * S; g.stroke(); }
      return y + 14 * S;
    },
    footer(g, W, S, y, n, mode) {
      const M = 14 * S, ac = mode === 'color' ? '#7b2d2d' : '#000';
      g.fillStyle = ac; roundRect(g, 6 * S, y, W - 12 * S, 52 * S, 7 * S); g.fill();
      tx(g, 'DESTINATION', 7 * S, M + 2 * S, y + 5 * S, { bold: true, color: '#fff', sp: 1 * S });
      tx(g, cfg.footer || 'Memories', 18 * S, M + 2 * S, y + 23 * S, { bold: true, color: '#fff', max: W * .5 });
      if (cfg.date) { tx(g, 'DATE', 7 * S, W - M - 2 * S, y + 5 * S, { bold: true, color: '#fff', align: 'right', sp: 1 * S }); tx(g, dayText(), 18 * S, W - M - 2 * S, y + 23 * S, { bold: true, color: '#fff', align: 'right', max: W * .4 }); }
      y += 60 * S;
      if (cfg.codePos === 'footer') y += tx(g, photoCode(), 20 * S, W / 2, y, { align: 'center', bold: true, font: MONO, sp: .5 * S });
      return y + 10 * S;
    }
  },

  ticketH: { label: 'Boarding pass (landscape)', landscape: true, paper: '#ffffff', box: { gap: 8, margin: 14, border: 2, radius: 0 } },

  /* ---- newspaper ---- */
  news: {
    label: 'Breaking news', paper: '#ece6d8', box: { gap: 8, margin: 14, border: 2, radius: 0 },
    header(g, W, S, y) {
      const M = 14 * S, r = seeded(photoCode());
      y += 8 * S;
      tx(g, cfg.codePos === 'header' ? photoCode() : `VOL. ${1 + Math.floor(r() * 40)}  NO. ${1 + Math.floor(r() * 99)}`, 9 * S, M, y, { bold: true, sp: 1 * S, font: cfg.codePos === 'header' ? MONO : SANS });
      if (cfg.date) tx(g, dayText().toUpperCase(), 9 * S, W - M, y, { bold: true, align: 'right', sp: 1 * S });
      y += 14 * S; rule(g, M, W - M, y, 3 * S); rule(g, M, W - M, y + 6 * S, 1.5 * S); y += 12 * S;
      y += tx(g, shopName(), 40 * S, W / 2, y, { align: 'center', bold: true, font: SERIF, max: W - 2 * M });
      rule(g, M, W - M, y + 2 * S, 1.5 * S); y += 7 * S;
      tx(g, 'SPECIAL EDITION', 9 * S, M, y, { bold: true, sp: 1 * S }); tx(g, (cfg.newsTag ?? 'EXTRA! EXTRA!').toUpperCase(), 9 * S, W - M, y, { bold: true, align: 'right', sp: 1 * S });
      y += 14 * S; rule(g, M, W - M, y, 1.5 * S); y += 6 * S;
      y += tx(g, 'BREAKING NEWS', 31 * S, W / 2, y, { align: 'center', bold: true, font: HEAD, max: W - 2 * M, sp: 1 * S }) + 2 * S;
      rule(g, M, W - M, y, 3 * S); return y + 12 * S;
    },
    footer(g, W, S, y) {
      const M = 14 * S;
      rule(g, M, W - M, y, 1.5 * S); y += 8 * S;
      if (cfg.footer) y += tx(g, cfg.footer.toUpperCase(), 17 * S, W / 2, y, { align: 'center', bold: true, font: SERIF, max: W - 2 * M });
      g.font = `italic ${Math.round(14 * S)}px ${SERIF}`;
      for (const ln of wrapText(g, `Our reporters confirm: a wonderful time was had by all at ${shopName()}. More memories to follow.`, W - 2 * M - 10 * S))
        y += tx(g, ln, 14 * S, W / 2, y, { align: 'center', italic: true, font: SERIF });
      y += 6 * S; rule(g, M, W - M, y, 1.5 * S); y += 6 * S;
      if (cfg.codePos === 'footer') y += tx(g, photoCode(), 20 * S, W / 2, y, { align: 'center', bold: true, font: MONO, sp: .5 * S });
      return y + 10 * S;
    },
    deco(g, W, H, S) { g.save(); g.strokeStyle = '#000'; g.lineWidth = 2 * S; g.strokeRect(4 * S, 4 * S, W - 8 * S, H - 8 * S); g.restore(); }
  },

  /* ---- music player ---- */
  player: {
    label: 'Now playing', paper: '#f1f0ee', box: { gap: 10, margin: 20, border: 2, radius: 14 },
    header(g, W, S, y) {
      const M = 20 * S; y += 14 * S;
      tx(g, `${shopName()}'s Playlist`, 15 * S, M, y, { bold: true, font: SERIF, max: W - 2 * M - 40 * S });
      for (let i = 0; i < 3; i++) { g.fillStyle = '#000'; g.beginPath(); g.arc(W - M - 12 * S + i * 7 * S, y + 9 * S, 2 * S, 0, 7); g.fill(); }
      y += 24 * S;
      if (cfg.codePos === 'header') y += tx(g, photoCode(), 20 * S, M, y, { bold: true, font: MONO });
      return y + 4 * S;
    },
    footer(g, W, S, y) {
      const M = 20 * S; y += 8 * S;
      y += tx(g, cfg.footer || 'Our song', 19 * S, M, y, { bold: true, max: W - 2 * M - 30 * S });
      tx(g, `${shopName()}${cfg.date ? '  •  ' + dayText() : ''}`, 11 * S, M, y, { max: W - 2 * M });
      // heart
      g.save(); g.strokeStyle = '#000'; g.lineWidth = 2 * S; const hx = W - M - 8 * S, hy = y - 12 * S; g.beginPath(); g.moveTo(hx, hy + 12 * S);
      g.bezierCurveTo(hx - 14 * S, hy + 2 * S, hx - 6 * S, hy - 8 * S, hx, hy); g.bezierCurveTo(hx + 6 * S, hy - 8 * S, hx + 14 * S, hy + 2 * S, hx, hy + 12 * S); g.stroke(); g.restore();
      y += 24 * S;
      const x1 = M, x2 = W - M, kx = x1 + (x2 - x1) * .38;
      rule(g, x1, x2, y, 2 * S); rule(g, x1, kx, y - 1 * S, 4 * S);
      g.fillStyle = '#000'; g.beginPath(); g.arc(kx, y + 1 * S, 6 * S, 0, 7); g.fill(); y += 12 * S;
      tx(g, '0:12', 9 * S, x1, y, {}); tx(g, '0:30', 9 * S, x2, y, { align: 'right' }); y += 22 * S;
      const cy = y + 18 * S, cx = i => M + 8 * S + (W - 2 * M - 16 * S) * i / 4;
      g.save(); g.strokeStyle = '#000'; g.fillStyle = '#000'; g.lineWidth = 2.2 * S; g.lineJoin = 'round'; g.lineCap = 'round';
      const tri = (x, d, s) => { g.beginPath(); g.moveTo(x + d * s, cy - s); g.lineTo(x - d * s, cy); g.lineTo(x + d * s, cy + s); g.closePath(); g.fill(); };
      // shuffle
      g.beginPath(); g.moveTo(cx(0) - 9 * S, cy - 6 * S); g.lineTo(cx(0) + 9 * S, cy + 6 * S); g.moveTo(cx(0) - 9 * S, cy + 6 * S); g.lineTo(cx(0) + 9 * S, cy - 6 * S); g.stroke();
      // previous, next
      g.fillRect(cx(1) - 9 * S, cy - 8 * S, 2.6 * S, 16 * S); tri(cx(1) + 2 * S, 1, 8 * S);
      g.fillRect(cx(3) + 6.4 * S, cy - 8 * S, 2.6 * S, 16 * S); tri(cx(3) - 2 * S, -1, 8 * S);
      // play
      g.beginPath(); g.arc(cx(2), cy, 19 * S, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(cx(2) - 5 * S, cy - 9 * S); g.lineTo(cx(2) + 9 * S, cy); g.lineTo(cx(2) - 5 * S, cy + 9 * S); g.closePath(); g.fill();
      // repeat
      g.beginPath(); roundRect(g, cx(4) - 10 * S, cy - 7 * S, 20 * S, 14 * S, 6 * S); g.stroke();
      g.restore();
      y = cy + 30 * S;
      if (cfg.codePos === 'footer') y += tx(g, photoCode(), 20 * S, W / 2, y, { align: 'center', bold: true, font: MONO });
      return y + 12 * S;
    },
    deco(g, W, H, S) { g.save(); g.strokeStyle = '#000'; g.lineWidth = 2.4 * S; roundRect(g, 5 * S, 5 * S, W - 10 * S, H - 10 * S, 22 * S); g.stroke(); g.restore(); }
  }
};

/* ---- landscape ticket: designed sideways, printed rotated so the roll only feeds the ticket's length ---- */
function landGeom(W) {
  const S = W / 384, Ht = W, n = Math.max(1, cfg.rows.reduce((a, r) => a + r.n, 0));
  const gap = 8 * S, m = 14 * S, headH = 34 * S, footH = 52 * S, stub = 120 * S, maxLen = 1150 * S;
  const availH = Ht - 2 * m - headH - footH - 8 * S;
  const ph = Math.floor(Math.min(availH, (maxLen - stub - 2 * m - gap * (n - 1)) / n));
  const boxes = Array.from({ length: n }, (_, i) => ({ x: Math.round(m + i * (ph + gap)), y: Math.round(m + headH + 4 * S), w: ph, h: ph }));
  const Lt = Math.ceil(2 * m + n * ph + gap * (n - 1) + stub);
  return { boxes, Lt, Ht, S, m, headH, footH, stub, ph, n };
}
function drawTicketDeco(g, o, mode) {
  const { Lt, Ht, S, m, headH, stub, ph } = o, bodyW = Lt - stub, ac = mode === 'color' ? '#7b2d2d' : '#000', r = seeded(photoCode());
  g.save(); g.strokeStyle = '#000'; g.lineWidth = 2 * S; roundRect(g, 2 * S, 2 * S, Lt - 4 * S, Ht - 4 * S, 10 * S); g.stroke(); g.restore();
  g.fillStyle = ac; roundRect(g, m, m, bodyW - m - 8 * S, headH, 7 * S); g.fill();
  tx(g, `${shopName().toUpperCase()} AIR`, 15 * S, m + 10 * S, m + 9 * S, { bold: true, color: '#fff', max: bodyW * .5, sp: 1 * S });
  tx(g, 'BOARDING PASS', 8 * S, bodyW - 8 * S - 34 * S, m + 13 * S, { bold: true, color: '#fff', align: 'right', sp: 1 * S });
  plane(g, bodyW - 8 * S - 18 * S, m + headH / 2, 9 * S, '#fff');
  const fy = m + headH + 4 * S + ph + 6 * S;
  tx(g, 'DESTINATION', 7 * S, m + 2 * S, fy, { bold: true, sp: 1 * S });
  tx(g, cfg.footer || 'Memories', 20 * S, m + 2 * S, fy + 14 * S, { bold: true, max: bodyW * .55 });
  if (cfg.date) { tx(g, 'DATE', 7 * S, bodyW - 12 * S, fy, { bold: true, align: 'right', sp: 1 * S }); tx(g, dayText(), 20 * S, bodyW - 12 * S, fy + 14 * S, { bold: true, align: 'right', max: bodyW * .4 }); }
  g.fillStyle = '#000'; for (let y = 6 * S; y < Ht - 6 * S; y += 8 * S) g.fillRect(bodyW - .75 * S, y, 1.5 * S, 4 * S);
  for (const y of [2 * S, Ht - 2 * S]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(bodyW, y, 8 * S, 0, 7); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.8 * S; g.stroke(); }
  const x0 = bodyW + 10 * S, w = stub - 18 * S, cx = bodyW + stub / 2;
  let y = m + 8 * S;
  y += tx(g, 'ADMIT ONE', 15 * S, cx, y, { bold: true, align: 'center', sp: .5 * S, max: stub - 12 * S }) + 8 * S;
  const flight = 'CR' + String(1000 + Math.floor(r() * 9000)), seat = (1 + Math.floor(r() * 30)) + 'ABCDEF'[Math.floor(r() * 6)], gate = String(1 + Math.floor(r() * 20));
  for (const [a, b] of [['FLIGHT', flight], ['GATE', gate], ['SEAT', seat]]) {
    tx(g, a, 14 * S, x0, y, { bold: true, sp: .5 * S }); tx(g, b, 22 * S, x0, y + 16 * S, { bold: true, max: w }); y += 46 * S;
  }
  const by = Ht - m - 76 * S - 28 * S + 28 * S;
  bars(g, x0, by, w, 28 * S, photoCode());
  const [c1, c2] = photoCode().split(/-(?=[^-]*$)/);
  tx(g, c1 + '-', 17 * S, cx, by + 32 * S, { align: 'center', bold: true, font: MONO, max: w });
  tx(g, c2, 20 * S, cx, by + 52 * S, { align: 'center', bold: true, font: MONO, max: w });
}
const THEME_LIST = Object.entries(THEMES).map(([key, t]) => [key, t.label]);
