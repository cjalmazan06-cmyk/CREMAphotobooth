// Emoji stickers. x, y, s are fractions of the strip width, so print and colour versions match.
const EMOJI = ['❤️', '⭐', '✨', '🎉', '🥳', '😎', '👑', '🎂', '🎄', '🎓', '🌸', '🌈', '☕', '🍦', '💕', '🔥'];
let stickers = [], picked = null;

function emojiCanvas(text, size) {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  const font = `${size}px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
  g.font = font; c.width = Math.ceil(Math.max(size, g.measureText(text).width) + 10); c.height = Math.ceil(size * 1.3 + 10);
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000';
  if (/^[\x20-\x7e]+$/.test(text)) {                // plain words get a white outline so they stay readable
    g.lineWidth = size / 6; g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.strokeText(text, c.width / 2, c.height / 2);
  }
  g.fillText(text, c.width / 2, c.height / 2);
  return c;
}
// Thermal version: dotted shading, black rim and a white halo so it stands out on a photo.
function thermalSticker(text, size) {
  const c = emojiCanvas(text, size), g = c.getContext('2d'), { width: w, height: h } = c;
  const src = g.getImageData(0, 0, w, h).data, out = g.createImageData(w, h);
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] > 127;
  const near = (x, y, r, want) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (solid(x + dx, y + dy) === want) return true; return false; };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; let v = null;
    if (solid(x, y)) {
      const lum = .299 * src[i] + .587 * src[i + 1] + .114 * src[i + 2];
      v = near(x, y, 1, false) || lum * 1.1 + 15 < (BAYER[(y & 3) * 4 + (x & 3)] + .5) * 16 ? 0 : 255;
    } else if (near(x, y, 3, true)) v = 255;
    if (v !== null) out.data.set([v, v, v, 255], i);
  }
  g.putImageData(out, 0, 0);
  return c;
}
const thermalCache = new Map();
function drawStickers(g, W, thermal) {
  for (const s of stickers) {
    const size = Math.round(s.s * W);
    let c;
    if (thermal) {
      const key = s.e + size;
      if (!thermalCache.has(key)) thermalCache.set(key, thermalSticker(s.e, size));
      c = thermalCache.get(key);
    } else {
      const k = g.getTransform().a;                    // draw at full resolution for the colour copy
      c = emojiCanvas(s.e, Math.round(size * k));
      g.drawImage(c, s.x * W - c.width / k / 2, s.y * W - c.height / k / 2, c.width / k, c.height / k);
      continue;
    }
    g.drawImage(c, Math.round(s.x * W - c.width / 2), Math.round(s.y * W - c.height / 2));
  }
}
function addSticker(text) {
  const e = text.trim().slice(0, 12);
  if (!e || stickers.length >= 20) return;
  const n = stickers.length;
  picked = { e, x: .2 + (n % 4) * .2, y: .35 + Math.floor(n / 4) * .18, s: .18 };
  stickers.push(picked); stickersChanged();
}
function resizeSticker(factor) { if (picked) { picked.s = Math.max(.06, Math.min(.6, picked.s * factor)); stickersChanged(); } }
function removeSticker() { stickers = stickers.filter(s => s !== picked); picked = stickers.at(-1) || null; stickersChanged(); }
function clearStickers() { stickers = []; picked = null; thermalCache.clear(); }
let stickersChanged = () => {};

function stickerTools() {
  const make = (t, fn) => Object.assign(document.createElement('button'), { type: 'button', textContent: t, onclick: fn });
  const palette = document.createElement('div'); palette.className = 'emoji';
  palette.append(...EMOJI.map(e => make(e, () => addSticker(e))));
  const row = document.createElement('div'); row.className = 'row tools';
  row.append(make('Bigger', () => resizeSticker(1.2)), make('Smaller', () => resizeSticker(1 / 1.2)), make('Remove', removeSticker));
  const box = document.createElement('div'); box.append(palette, row);
  return box;
}
// Drag stickers with a finger or mouse on any preview canvas.
function dragStickers(canvas, redraw) {
  let held = null;
  const at = ev => { const r = canvas.getBoundingClientRect(); return { x: (ev.clientX - r.left) / r.width, y: (ev.clientY - r.top) / r.width }; };
  canvas.onpointerdown = ev => {
    const p = at(ev);
    held = [...stickers].reverse().find(s => Math.hypot(s.x - p.x, s.y - p.y) < Math.max(.07, s.s * .65)) || null;
    if (held) { picked = held; canvas.setPointerCapture(ev.pointerId); ev.preventDefault(); }
  };
  canvas.onpointermove = ev => {
    if (!held) return;
    const p = at(ev);
    held.x = Math.max(0, Math.min(1, p.x)); held.y = Math.max(0, Math.min(canvas.height / canvas.width, p.y));
    redraw();
  };
  canvas.onpointerup = canvas.onpointercancel = () => { held = null; };
}
