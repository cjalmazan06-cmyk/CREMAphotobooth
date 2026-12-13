// Digital extras: an animated GIF of the photos and a Boomerang (a short clip played forward and back).
// They are saved next to the strip with the same photo code. Staff switch them on; customers can switch
// them off for their own session. No library: the GIF encoder is below.
const Extras = (() => {
  const offered = Object.assign({ gif: false, boom: false }, store.get('pb.extras', {}));
  const want = { gif: true, boom: true };                       // the customer's choice this session (only matters if offered)
  const inBooth = () => document.body.classList.contains('booth');
  const active = k => offered[k] && (!inBooth() || want[k]);
  let buffer = [], timer = 0, made = null, savedFor = '', pending = null, lastUrl = '';

  /* ---------- GIF encoder ---------- */
  function palette(frames) {
    const hist = new Uint32Array(32768);
    for (const f of frames) for (let i = 0; i < f.data.length; i += 12) hist[((f.data[i] >> 3) << 10) | ((f.data[i + 1] >> 3) << 5) | (f.data[i + 2] >> 3)]++;
    const bins = []; for (let i = 0; i < 32768; i++) if (hist[i]) bins.push(i);
    const ch = (b, c) => c === 0 ? b >> 10 : c === 1 ? (b >> 5) & 31 : b & 31;
    let boxes = [bins];
    while (boxes.length < 256) {
      let best = -1, score = 0, axis = 0;
      boxes.forEach((bx, i) => {
        if (bx.length < 2) return;
        for (let c = 0; c < 3; c++) {
          let lo = 31, hi = 0, pop = 0; for (const b of bx) { const v = ch(b, c); if (v < lo) lo = v; if (v > hi) hi = v; pop += hist[b]; }
          const s = (hi - lo + 1) * Math.sqrt(pop); if (hi > lo && s > score) { score = s; best = i; axis = c; }
        }
      });
      if (best < 0) break;
      const bx = boxes[best].sort((a, b) => ch(a, axis) - ch(b, axis)); let total = 0; for (const b of bx) total += hist[b];
      let run = 0, cut = 1; for (let i = 0; i < bx.length - 1; i++) { run += hist[bx[i]]; cut = i + 1; if (run >= total / 2) break; }
      boxes.splice(best, 1, bx.slice(0, cut), bx.slice(cut));
    }
    const pal = new Uint8Array(768);
    boxes.forEach((bx, i) => {
      let r = 0, g = 0, b = 0, n = 0; for (const k of bx) { const w = hist[k]; r += (k >> 10) * w; g += ((k >> 5) & 31) * w; b += (k & 31) * w; n += w; }
      pal[i * 3] = Math.min(255, Math.round(r / n * 8 + 4)); pal[i * 3 + 1] = Math.min(255, Math.round(g / n * 8 + 4)); pal[i * 3 + 2] = Math.min(255, Math.round(b / n * 8 + 4));
    });
    return { pal, count: boxes.length };
  }
  function lzw(px) {
    const out = [], clear = 256, eoi = 257; let next = 258, size = 9, cur = 0, bits = 0; const dict = new Map();
    const emit = c => { cur |= c << bits; bits += size; while (bits >= 8) { out.push(cur & 255); cur >>>= 8; bits -= 8; } };
    emit(clear); let prefix = px[0];
    for (let i = 1; i < px.length; i++) {
      const k = px[i], key = (prefix << 8) | k, v = dict.get(key);
      if (v !== undefined) { prefix = v; continue; }
      emit(prefix);
      if (next < 4096) { dict.set(key, next++); if (next > (1 << size) && size < 12) size++; }
      else { emit(clear); dict.clear(); next = 258; size = 9; }
      prefix = k;
    }
    emit(prefix); emit(eoi); if (bits > 0) out.push(cur & 255);
    return out;
  }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  async function encode(frames, w, h, delays) {
    const { pal, count } = palette(frames), lut = new Int16Array(32768).fill(-1);
    const near = (r, g, b) => {
      let best = 0, bd = 1e9; for (let i = 0; i < count; i++) { const dr = pal[i * 3] - r, dg = pal[i * 3 + 1] - g, db = pal[i * 3 + 2] - b, d = dr * dr * 3 + dg * dg * 4 + db * db * 2; if (d < bd) { bd = d; best = i; } }
      return best;
    };
    const u8 = [], s16 = n => u8.push(n & 255, n >> 8), str = s => { for (const c of s) u8.push(c.charCodeAt(0)); };
    str('GIF89a'); s16(w); s16(h); u8.push(0xf7, 0, 0); for (let i = 0; i < 768; i++) u8.push(pal[i]);
    u8.push(0x21, 0xff, 11); str('NETSCAPE2.0'); u8.push(3, 1, 0, 0, 0);
    for (let f = 0; f < frames.length; f++) {
      const d = frames[f].data, px = new Uint8Array(w * h);
      for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p++) {
        const t = (BAYER[(x & 3) + (y & 3) * 4] - 7.5) * .5, i = p * 4;
        const r = Math.max(0, Math.min(255, d[i] + t)), g = Math.max(0, Math.min(255, d[i + 1] + t)), b = Math.max(0, Math.min(255, d[i + 2] + t));
        const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
        px[p] = lut[k] < 0 ? (lut[k] = near((k >> 10) * 8 + 4, ((k >> 5) & 31) * 8 + 4, (k & 31) * 8 + 4)) : lut[k];
      }
      u8.push(0x21, 0xf9, 4, 0x04); s16(Math.max(2, Math.round(delays[f] / 10))); u8.push(0, 0);
      u8.push(0x2c); s16(0); s16(0); s16(w); s16(h); u8.push(0, 8);
      const data = lzw(px); for (let i = 0; i < data.length; i += 255) { const n = Math.min(255, data.length - i); u8.push(n); for (let j = 0; j < n; j++) u8.push(data[i + j]); }
      u8.push(0);
      await sleep(0);                                           // let the screen breathe between frames
    }
    u8.push(0x3b);
    return new Blob([new Uint8Array(u8)], { type: 'image/gif' });
  }

  /* ---------- capturing ---------- */
  const COVER = (src, sw, sh, w, h) => {                        // centred cover crop of any drawable into w x h
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const k = Math.max(w / sw, h / sh), cw = w / k, ch = h / k;
    c.getContext('2d', { willReadFrequently: true }).drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, w, h);
    return c;
  };
  // Remember the last second and a half of the live picture while the countdown runs.
  function watch(video) {
    buffer = []; clearInterval(timer);
    if (!active('boom') || !video.videoWidth) return () => {};
    const W = 400, H = Math.round(W * video.videoHeight / video.videoWidth);
    timer = setInterval(() => {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true });
      if (mirrored) { g.translate(W, 0); g.scale(-1, 1); }
      g.drawImage(video, 0, 0, W, H); buffer.push(c); if (buffer.length > 14) buffer.shift();
    }, 100);
    return () => clearInterval(timer);
  }
  const slotAspect = () => { const b = layoutBoxes(+cfg.width).boxes[0]; return b.w / b.h; };
  // Frames are copied at once, so a retake or reset cannot change a clip that is still being encoded.
  function prepare() {
    const asp = slotAspect(), out = {};
    if (active('gif') && photos.length > 1) {
      const w = 480, h = Math.round(w / asp), frames = photos.map(p => {
        const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
        drawPhoto(g, p, { x: 0, y: 0, w, h }, 0); return g.getImageData(0, 0, w, h);
      });
      out.gif = { frames, w, h, delays: frames.map((_, i) => i === frames.length - 1 ? 1400 : 800) };
    }
    if (active('boom') && buffer.length > 5) {
      const w = 400, h = Math.round(w / asp), src = buffer.map(c => COVER(c, c.width, c.height, w, h).getContext('2d').getImageData(0, 0, w, h));
      const frames = [...src, ...src.slice(1, -1).reverse()];
      out.boom = { frames, w, h, delays: frames.map(() => 60) };
    }
    return out;
  }
  // Called when the last photo is in: encoding runs while the customer looks at the result.
  function finish() {
    made = null; savedFor = '';
    if (!active('gif') && !active('boom')) { pending = null; return; }
    const job = prepare();
    pending = (async () => {
      const r = {};
      try {
        if (job.gif) r.gif = await encode(job.gif.frames, job.gif.w, job.gif.h, job.gif.delays);
        if (job.boom) r.boom = await encode(job.boom.frames, job.boom.w, job.boom.h, job.boom.delays);
      } catch { /* extras are a bonus: the strip still saves */ }
      return (made = r);
    })();
  }
  async function save(name) {
    if (!pending || savedFor === name) return;
    const r = await pending; savedFor = name;
    if (r.gif) { await saveBlob(r.gif, `${name}-gif.gif`); }
    if (r.boom) { await saveBlob(r.boom, `${name}-boomerang.gif`); }
  }
  async function saveBlob(blob, name) { const url = URL.createObjectURL(blob); download(name, url); setTimeout(() => URL.revokeObjectURL(url), 15000); await sleep(250); }
  // A looping preview for the thank-you screen (the boomerang if there is one).
  async function preview() {
    if (!pending) return ''; const r = await pending, b = r.boom || r.gif; if (!b) return '';
    if (lastUrl) URL.revokeObjectURL(lastUrl); return (lastUrl = URL.createObjectURL(b));
  }
  const reset = () => { buffer = []; clearInterval(timer); made = null; pending = null; savedFor = ''; };
  const setOffered = (k, v) => { offered[k] = v; store.set('pb.extras', offered); };
  return { offered, want, active, watch, finish, save, preview, reset, setOffered, encode };
})();

$('#xGif').checked = Extras.offered.gif; $('#xBoom').checked = Extras.offered.boom;
$('#xGif').onchange = e => Extras.setOffered('gif', e.target.checked);
$('#xBoom').onchange = e => Extras.setOffered('boom', e.target.checked);
