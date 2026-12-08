// Customer-facing booth mode. Reuses the camera, layout and printer code in app.js.
(() => {
const LAYOUTS = ['Classic strip (3)', 'Long strip (4)', 'Grid 2 x 2', 'Single portrait'];
const NAMES = ['3 photos', '4 photos', '4-photo grid', '1 big photo'];
const root = $('#booth'), stage = $('.stage');
let screen = '', idle = 0, copies = 1, staffRows = null, wake = null;

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const button = (text, onclick, cls = '') => el('button', { textContent: text, onclick, className: cls });

function show(name, title, ...kids) {
  screen = name; clearTimeout(idle);
  const brand = el('div', { className: 'brand', textContent: cfg.title || 'Photobooth' });
  holdToExit(brand);
  if (!kids.includes(stage)) $('#camHome').append(stage);   // never drop the camera view from the page
  root.replaceChildren(brand, el('h2', { textContent: title }), ...kids);
  const wait = { layout: 60, ready: 120, review: 90, done: 10 }[name];
  if (wait) idle = setTimeout(home, wait * 1000);
}
function reset() { photos = []; selected = 0; copies = 1; showThumbs(); draw(); }
function stopCamera() { stream?.getTracks().forEach(t => t.stop()); stream = null; $('#shoot').disabled = true; }

function home() {
  if (busy) return;
  reset(); stopCamera();
  show('home', 'Take a photo strip!',
    button('Tap to start', layouts, 'big'),
    el('p', { textContent: cfg.autosave ? 'A copy of your photo strip is saved on this device by the shop.' : '' }));
}
function layouts() {
  const cards = LAYOUTS.map((key, i) => {
    const art = el('span', { className: 'art' });
    for (const [n] of PRESETS[key]) art.append(el('span', {}, ...Array.from({ length: n }, () => el('i'))));
    const b = button('', () => { cfg.rows = toRows(PRESETS[key]); showRows(); draw(); ready(); }, 'pick');
    b.append(art, el('b', { textContent: NAMES[i] }));
    return b;
  });
  show('layout', '1. Pick your style', el('div', { className: 'grid' }, ...cards), button('Back', home));
}
async function ready() {
  reset();
  const go = button('Opening camera…', capture, 'big'); go.disabled = true;
  const flip = button('Switch camera', async () => { go.disabled = true; await startCamera({ side: facing === 'user' ? 'environment' : 'user' }); go.disabled = !stream; });
  show('ready', '2. Get ready', stage,
    el('p', { id: 'boothInfo', textContent: `${slots()} photo${slots() > 1 ? 's' : ''}, ${$('#delay').value}-second countdown each` }),
    go, el('div', { className: 'two' }, button('Back', () => { stopCamera(); layouts(); }), flip));
  while (opening) await sleep(100);                      // an earlier request may still be finishing
  if (!go.isConnected) return;
  if (!stream) await startCamera(); else await $('#video').play().catch(() => {});
  if (!go.isConnected) { if (screen !== 'ready' && screen !== 'capture') stopCamera(); return; }
  go.disabled = !stream; go.textContent = stream ? 'Start countdown' : 'Camera not available';
  if (!stream) $('#boothInfo').textContent = 'Please ask our staff for help.';
}
async function capture() {
  show('capture', 'Smile!', stage, el('p', { id: 'boothInfo' }));
  const total = slots(), tick = setInterval(() => {
    const e = $('#boothInfo'); if (e) e.textContent = `Photo ${Math.min(total, photos.length + 1)} of ${total}`;
  }, 200);
  await $('#shoot').onclick();
  clearInterval(tick);
  if (photos.length < total) return show('review', 'Camera stopped', button('Try again', ready, 'big'), button('Cancel', home));
  review();
}
function review(note = '') {
  const m = render(), c = el('canvas', { width: m.w, height: m.h, className: 'strip' });
  c.getContext('2d').putImageData(m.image, 0, 0);
  const pick = [1, 2].map(n => button(`${n} cop${n > 1 ? 'ies' : 'y'}`, () => { copies = n; review(); }, n === copies ? 'on' : ''));
  const print = Printer.link ? button('Print', printIt, 'big') : button('Finish', done, 'big');
  show('review', '3. Looking good?', c,
    el('p', { textContent: note || (Printer.link ? '' : 'Printer not connected. Please ask our staff.') }),
    ...(Printer.link ? [el('div', { className: 'two' }, ...pick)] : []), print,
    el('div', { className: 'two' }, button('Retake', ready), button('Cancel', home)));
}
async function printIt() {
  const m = render();
  show('printing', 'Printing…', el('p', { textContent: 'Please wait until the paper stops, then tear it off.' }));
  if (await send(m, copies)) done(); else review('Printing did not work. Try again or ask our staff.');
}
function done() { stopCamera(); show('done', 'Thank you!', el('p', { textContent: 'Enjoy your photos.' }), button('Done', home, 'big')); }

// Staff exit: press and hold the shop name for 2 seconds.
function holdToExit(target) {
  let t = 0;
  target.onpointerdown = () => { t = setTimeout(exit, 2000); };
  target.onpointerup = target.onpointerleave = target.onpointercancel = () => clearTimeout(t);
  target.oncontextmenu = e => e.preventDefault();
}
async function enter() {
  staffRows = structuredClone(cfg.rows); store.set('pb.staffRows', staffRows);
  store.set('pb.booth', true);
  document.body.classList.add('booth');
  document.documentElement.requestFullscreen?.().catch(() => {});
  keepAwake(); home();
}
function exit() {
  if (busy) return;
  const pin = store.get('pb.pin', '');
  if (pin && prompt('Staff PIN') !== pin) return;
  clearTimeout(idle); screen = ''; reset(); stopCamera();
  $('#camHome').append(stage); $('#video').style.display = 'none';
  cfg.rows = staffRows || cfg.rows; store.set('pb.booth', false); changed(); showRows();
  document.body.classList.remove('booth');
  if (document.fullscreenElement) document.exitFullscreen();
  wake?.release(); wake = null;
}
async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch { wake = null; } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && document.body.classList.contains('booth')) keepAwake(); });

$('#boothBtn').onclick = () => { if (!busy && !opening) { stopCamera(); enter(); } };
$('#pinBtn').onclick = () => {
  const pin = prompt('New staff PIN (leave empty for none)', '');
  if (pin !== null) { store.set('pb.pin', pin.trim()); say(pin.trim() ? 'Staff PIN set.' : 'Staff PIN removed.'); }
};
// Reopen straight into booth mode after a reload.
if (store.get('pb.booth', false)) { cfg.rows = store.get('pb.staffRows', cfg.rows); showRows(); enter(); }
})();
