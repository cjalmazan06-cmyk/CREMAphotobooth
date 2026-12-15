// Output side of printing, kept apart from the thermal code so new printer types can be added later.
//
// Two kinds of output:
//   thermal : the black-and-white dotted picture goes to a receipt printer as raw bytes (printer.js).
//   color   : the full-colour picture goes to a colour printer, today through the system print dialog
//             (any printer the phone or computer already knows: Wi-Fi, USB, Mopria, AirPrint ...).
//
// Adding a new printer later (for example an instant-film or dye-sub printer with its own protocol):
//   Printer.register('my-printer', {
//     label: 'My printer',                        // shown as a button in Printer settings
//     kind: 'image',                              // 'image' gets the finished sheet, 'raw' gets bytes
//     async connect() { return { name: 'My printer', async send(canvas, { copies, paper }) { ... } }; }
//   });
// and set Output to "Colour printer". Nothing else in the app has to change.
const PAPERS = {
  p4x6: { label: '4 x 6 in photo paper', w: 102, h: 152 },
  p5x7: { label: '5 x 7 in photo paper', w: 127, h: 178 },
  a6: { label: 'A6 (105 x 148 mm)', w: 105, h: 148 },
  a4: { label: 'A4 (210 x 297 mm)', w: 210, h: 297 },
  mini: { label: 'Instant film, mini (54 x 86 mm)', w: 54, h: 86 },
  square: { label: 'Instant film, square (62 x 62 mm)', w: 62, h: 62 },
  wide: { label: 'Instant film, wide (99 x 62 mm)', w: 99, h: 62 }
};
Printer.drivers = {};
Printer.register = (id, driver) => { Printer.drivers[id] = driver; showDrivers(); };

// Put the finished strip on a sheet of the chosen paper: one centred, or two side by side (cut in half).
function composeSheet(strip, paper, mode, dpi = 300) {
  const px = mm => Math.round(mm / 25.4 * dpi), W = px(paper.w), H = px(paper.h), m = px(3);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  const n = mode === 'double' ? 2 : 1, wide = strip.width > strip.height;   // wide tickets stack, tall strips sit side by side
  const cw = wide ? W : W / n, ch = wide ? H / n : H;
  for (let i = 0; i < n; i++) {
    const k = Math.min((cw - 2 * m) / strip.width, (ch - 2 * m) / strip.height), w = strip.width * k, h = strip.height * k;
    const ox = wide ? 0 : i * cw, oy = wide ? i * ch : 0;
    g.drawImage(strip, ox + (cw - w) / 2, oy + (ch - h) / 2, w, h);
    if (n === 2 && i === 0) { g.save(); g.strokeStyle = '#bbb'; g.setLineDash([px(2), px(2)]); g.beginPath(); if (wide) { g.moveTo(0, ch); g.lineTo(W, ch); } else { g.moveTo(cw, 0); g.lineTo(cw, H); } g.stroke(); g.restore(); }
  }
  return c;
}
// System print: a hidden page sized exactly to the paper, one page per copy.
function printSheet(canvas, paper, copies) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (!blob) return reject(new Error('Could not prepare the picture'));
    const url = URL.createObjectURL(blob), f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    const page = `<div style="width:${paper.w}mm;height:${paper.h}mm;page-break-after:always;overflow:hidden"><img src="${url}" style="width:${paper.w}mm;height:${paper.h}mm;display:block"></div>`;
    f.srcdoc = `<!doctype html><style>@page{size:${paper.w}mm ${paper.h}mm;margin:0}html,body{margin:0}</style>${page.repeat(copies)}`;
    f.onload = () => {
      const w = f.contentWindow, img = w.document.images[0];
      const go = () => { try { w.focus(); w.print(); resolve(); } catch (e) { reject(e); } setTimeout(() => { f.remove(); URL.revokeObjectURL(url); }, 120000); };
      img.complete ? go() : (img.onload = go);
    };
    document.body.append(f);
  }, 'image/jpeg', .95));
}
async function sendColor(m, copies) {
  if (busy) return; busy = true; let ok = false;
  try {
    const paper = PAPERS[cfg.paper] || PAPERS.p4x6, sheet = composeSheet(renderColor(m.h), paper, cfg.sheet);
    if (Printer.link?.kind === 'image') { say('Printing…'); await Printer.link.send(sheet, { copies, paper }); }
    else { say('Opening the print dialog…'); await printSheet(sheet, paper, copies); }
    say('Sent to printer.'); ok = true;
  } catch (e) { say('Print failed: ' + e.message); }
  busy = false; return ok;
}
const canPrint = () => cfg.output === 'color' || !!Printer.link;
function showDrivers() {
  const box = document.getElementById('driverBtns'); if (!box) return;
  box.replaceChildren(...Object.entries(Printer.drivers).map(([id, d]) => {
    const b = document.createElement('button'); b.textContent = d.label || id;
    b.onclick = () => connect(async () => { Printer.link = { kind: d.kind, ...(await d.connect()) }; return Printer.link.name || d.label || id; });
    return b;
  }));
}
