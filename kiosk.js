// Customer-facing booth mode. Reuses the camera, layout and printer code in app.js.
(() => {
// Built-in styles change only the photo arrangement. Staff-added styles keep their whole look.
const BUILT_IN = [['Classic strip (3)', '3 photos', true], ['Long strip (4)', '4 photos', true], ['Grid 2 x 2', '4-photo grid', true],
  ['Single portrait', '1 big photo', true], ['Hero + 2', '1 big + 2 small', false], ['2 + Hero', '2 small + 1 big', false], ['Contact sheet (6)', '6 photos', false]];
let custom = store.get('pb.styles', []), shown = store.get('pb.shown', {}), themeOn = store.get('pb.themes', {});
const allThemes = () => THEME_LIST.map(([key, name]) => ({ key, name, on: themeOn[key] ?? true }));
const allStyles = () => [
  ...BUILT_IN.map(([key, name, on]) => ({ name, on: shown[name] ?? on, rows: toRows(PRESETS[key]) })),
  ...custom.map(c => ({ name: c.name, on: shown[c.name] ?? true, rows: c.look.rows, look: c.look, mine: true }))
];
const root = $('#booth'), stage = $('.stage'), staffStickers = stickersChanged;
let lockedTheme = false, screen = '', idle = 0, copies = 1, staffLook = null, wake = null;

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const button = (text, onclick, cls = '') => el('button', { textContent: text, onclick, className: cls });

function show(name, title, ...kids) {
  screen = name; clearTimeout(idle); designRO?.disconnect();
  stickersChanged = staffStickers;                       // the sticker screen sets its own afterwards
  const brand = el('div', { className: 'brand', textContent: cfg.title || 'Photobooth' });
  doubleTapToExit(brand);
  if (!kids.includes(stage)) $('#camHome').append(stage);   // never drop the camera view from the page
  const isMedia = k => k === stage || /\b(strip|grid|designs)\b/.test(k.className);
  const media = kids.filter(isMedia), rest = kids.filter(k => !isMedia(k));
  root.replaceChildren(brand, el('h2', { textContent: title }),
    ...(media.length ? [el('div', { className: 'media' }, ...media)] : []), el('div', { className: 'actions' }, ...rest));
  const wait = { layout: 60, design: 60, redesign: 90, ready: 120, review: 90, stickers: 120, failed: 60, done: 10 }[name];
  // An idle review still counts as a finished strip, so save it before resetting.
  if (wait) idle = setTimeout(async () => { if (name === 'review' || name === 'stickers' || name === 'redesign') await saveFinal(); home(); }, wait * 1000);
}
function reset() { Extras.reset(); clearStickers(); photos = []; selected = 0; copies = 1; showThumbs(); draw(); }
function stopCamera() { stream?.getTracks().forEach(t => t.stop()); stream = null; $('#shoot').disabled = true; }

function home() {
  if (busy) return;
  reset(); stopCamera();
  show('home', 'Take a photo strip!',
    button('Tap to start', layouts, 'big'),
    el('p', { textContent: cfg.autosave ? 'A copy of your photo strip is saved on this device by the shop.' : '' }));
}
function layouts() {
  const cards = allStyles().filter(st => st.on).map(st => {
    const art = el('span', { className: 'art' });
    for (const r of st.rows) art.append(el('span', {}, ...Array.from({ length: r.n }, () => el('i'))));
    const b = button('', () => choose(st), 'pick');
    b.append(art, el('b', { textContent: st.name }));
    return b;
  });
  show('layout', '1. Pick your style', el('div', { className: 'grid' }, ...cards), button('Back', home));
}
async function choose(st) {
  Object.assign(cfg, structuredClone(staffLook), structuredClone(st.look || { rows: st.rows }));
  await setLogo(cfg.logo); showRows(); syncInputs();
  if (screen !== 'layout') return;
  const on = allThemes().filter(t => t.on), fixed = st.look?.theme; lockedTheme = !!fixed;      // a staff-made style keeps its own design
  if (fixed || on.length < 2) { if (!fixed && on.length) cfg.theme = on[0].key; ready(); } else designs();
}
let designRO = null;
function designs(again = false) {        // again: the customer already has photos and is changing the design from the review screen
  if (!again) reset();
  const keep = cfg.theme, list = allThemes().filter(t => t.on);
  const cards = list.map(t => {
    cfg.theme = t.key;
    const m = render(), c = el('canvas', { width: m.w, height: m.h }), b = el('button');
    c.getContext('2d').putImageData(m.image, 0, 0); b.append(c, el('b', { textContent: t.name }));
    return { t, b, c, ratio: m.w / m.h };
  });
  cfg.theme = keep;
  let active = Math.max(0, list.findIndex(t => t.key === keep)), car = false, raf = 0;
  const track = el('div', { className: 'designs' }, ...cards.map(x => x.b)), dots = el('div', { className: 'dots' }, ...cards.map(() => el('i')));
  const pick = x => { cfg.theme = x.t.key; again ? review() : ready(); };
  const pickBtn = button('', () => pick(cards[active]), 'big');
  const count = el('b'), hint = el('p', { className: 'swipeHint' }, el('span', { textContent: '↔ Swipe to see more designs  ·  ' }), count);
  let swiped = false; const touched = () => { swiped = true; hint.classList.add('done'); track.classList.remove('nudge'); };
  track.addEventListener('pointerdown', touched); track.addEventListener('wheel', touched, { passive: true });
  const step = d => { touched(); center(Math.max(0, Math.min(cards.length - 1, active + d)), true); };
  const prev = button('‹', () => step(-1), 'arrow l'), next = button('›', () => step(1), 'arrow r');
  prev.setAttribute('aria-label', 'Previous design'); next.setAttribute('aria-label', 'Next design');
  const mark = i => {
    active = i; prev.disabled = i === 0; next.disabled = i === cards.length - 1;
    cards.forEach((x, j) => x.b.classList.toggle('on', car && j === i));
    [...dots.children].forEach((d, j) => d.classList.toggle('on', j === i)); pickBtn.textContent = 'Choose ' + cards[i].t.name;
    count.textContent = `${i + 1} of ${cards.length}`;
  };
  const center = (i, smooth) => {
    const b = cards[i].b; track.style.scrollBehavior = smooth ? 'smooth' : 'auto';
    track.scrollTo({ left: b.offsetLeft - (track.clientWidth - b.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'instant' });
  };
  cards.forEach((x, i) => x.b.onclick = () => (!car || i === active) ? pick(x) : center(i, true));
  // Everything fits on screen: show all designs side by side. Too small (phones): swipeable carousel.
  const fit = () => {
    const media = track.parentElement; if (!media?.clientWidth) return;
    const aw = media.clientWidth, ah = media.clientHeight, n = cards.length;
    const lab = cards.map(x => x.b.lastChild.offsetWidth);               // a name can be wider than its picture
    const need = h => cards.reduce((s, x, i) => s + Math.max(x.ratio * h, lab[i]) + 26, 12 * (n - 1));
    let hFit = ah - 60; while (hFit >= 190 && need(hFit) > aw) hFit -= 6;
    car = hFit < Math.max(190, (ah - 60) * .6);          // fits but would be tiny: use the larger carousel instead
    track.classList.toggle('car', car); dots.hidden = pickBtn.hidden = prev.hidden = next.hidden = hint.hidden = !car;
    const H = Math.max(80, car ? ah - 66 : hFit);
    cards.forEach(x => { x.c.style.height = H + 'px'; });
    track.style.paddingInline = car ? `${(aw - cards[0].b.offsetWidth) / 2}px ${(aw - cards.at(-1).b.offsetWidth) / 2}px` : '';
    mark(active); if (car) center(active, false);
  };
  track.addEventListener('scroll', () => {
    if (!car) return; cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const mid = track.scrollLeft + track.clientWidth / 2;
      let best = 0, d = 1e9; cards.forEach((x, i) => { const dd = Math.abs(x.b.offsetLeft + x.b.offsetWidth / 2 - mid); if (dd < d) { d = dd; best = i; } });
      if (best !== active) { mark(best); navigator.vibrate?.(8); }
    });
  });
  show(again ? 'redesign' : 'design', again ? 'Pick a design' : '2. Pick your design', track, hint, dots, pickBtn, button('Back', again ? review : layouts));
  const media = track.parentElement; media.style.position = 'relative'; media.append(prev, next);
  designRO = new ResizeObserver(fit); designRO.observe(root); requestAnimationFrame(fit);
  // a small wiggle on arrival tells people the row moves
  setTimeout(() => { if (car && !swiped && (screen === 'design' || screen === 'redesign')) { track.classList.add('nudge'); setTimeout(() => track.classList.remove('nudge'), 1600); } }, 600);
}
async function ready() {
  reset();
  const only = cfg.boothCams === 'front' ? 'user' : cfg.boothCams === 'back' ? 'environment' : '';
  if (only) { if (stream && facing !== only) stopCamera(); facing = only; }
  const go = button('Opening camera…', capture, 'big'); go.disabled = true;
  const flip = button('Switch camera', async () => { go.disabled = true; await startCamera({ side: facing === 'user' ? 'environment' : 'user' }); go.disabled = !stream; });
  const extras = [['gif', 'GIF'], ['boom', 'Boomerang']].filter(([k]) => Extras.offered[k]).map(([k, name]) => {
    const b = button('', () => { Extras.want[k] = !Extras.want[k]; paint(); }), paint = () => { b.textContent = `${name}: ${Extras.want[k] ? 'On' : 'Off'}`; b.className = Extras.want[k] ? 'on' : ''; };
    paint(); return b;
  });
  show('ready', '3. Get ready', stage,
    el('p', { id: 'boothInfo', textContent: `${slots()} photo${slots() > 1 ? 's' : ''}, ${$('#delay').value}-second countdown each` }),
    ...(extras.length ? [el('div', { className: extras.length > 1 ? 'two' : '' }, ...extras)] : []),
    go, el('div', { className: only ? '' : 'two' }, button('Back', () => { stopCamera(); layouts(); }), ...(only ? [] : [flip])));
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
  if (photos.length < total) return show('failed', 'Camera stopped', button('Try again', ready, 'big'), button('Cancel', home));
  review();
}
function review(note = '') {
  const m = render();
  let c;
  if (cfg.output === 'color') { c = renderColor(m.h); c.className = 'strip'; }      // show what the colour printer will print
  else { c = el('canvas', { width: m.w, height: m.h, className: 'strip' }); c.getContext('2d').putImageData(m.image, 0, 0); }
  const pick = [1, 2].map(n => button(`${n} cop${n > 1 ? 'ies' : 'y'}`, () => { copies = n; review(); }, n === copies ? 'on' : ''));
  const can = canPrint(), print = can ? button('Print', printIt, 'big') : button('Finish', async () => { await saveFinal(); done(); }, 'big');
  const swap = !lockedTheme && allThemes().filter(t => t.on).length > 1;
  const tools = [button('Add stickers 🎉', decorate), ...(swap ? [button('Change design', () => designs(true))] : [])];
  show('review', '4. Looking good?', c, el('div', { className: swap ? 'two' : '' }, ...tools),
    el('p', { textContent: note || (can ? '' : 'Printer not connected. Please ask our staff.') }),
    ...(can ? [el('div', { className: 'two' }, ...pick)] : []), print,
    el('div', { className: 'two' }, button('Retake', ready), button('Cancel', home)));
}
function decorate() {
  const c = el('canvas', { className: 'strip edit' });
  let frame = 0;
  const paint = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => {
    const m = render(); c.width = m.w; c.height = m.h; c.getContext('2d').putImageData(m.image, 0, 0);
  }); };
  show('stickers', 'Tap to add, drag to move', c, stickerTools(), button('Done', () => review(), 'big'));
  // every touch restarts the idle timer
  root.onpointerdown = () => { if (screen === 'stickers') { clearTimeout(idle); idle = setTimeout(async () => { await saveFinal(); home(); }, 120000); } };
  stickersChanged = paint; dragStickers(c, paint); paint();
}
async function printIt() {
  if (screen !== 'review') return;                       // ignore a second tap
  show('printing', 'Printing…', el('p', { textContent: 'Please wait until the paper stops, then tear it off.' }));
  await saveFinal();
  const m = render();
  if (await send(m, copies)) done(); else review('Printing did not work. Try again or ask our staff.');
}
async function done() {
  stopCamera();
  const url = await Extras.preview();                    // the looping Boomerang or GIF, if the customer asked for one
  show('done', 'Thank you!', ...(url ? [el('img', { src: url, className: 'strip', alt: 'Your animation' })] : []),
    el('p', { textContent: 'Enjoy your photos.' }), el('p', { className: 'code', textContent: 'Your photo code: ' + photoCode() }), button('Done', home, 'big'));
}

// Staff exit: double tap the shop name.
let lastTap = 0;
function doubleTapToExit(target) {
  target.onpointerup = () => {
    const now = Date.now();
    if (now - lastTap < 500) { lastTap = 0; setTimeout(exit, 50); } else lastTap = now;
  };
}
async function enter() {
  staffLook = pickLayout(cfg); store.set('pb.staffLook', staffLook);
  store.set('pb.booth', true);
  document.body.classList.add('booth');
  document.documentElement.requestFullscreen?.().catch(() => {});
  keepAwake(); home();
}
function exit() {
  if (busy) return;
  const pin = store.get('pb.pin', '');
  if (pin && prompt('Staff PIN') !== pin) return;
  clearTimeout(idle); screen = ''; stickersChanged = staffStickers; reset(); stopCamera();
  $('#camHome').append(stage); $('#video').style.display = 'none';
  Object.assign(cfg, structuredClone(staffLook)); store.set('pb.booth', false); showRows(); setLogo(cfg.logo);
  document.body.classList.remove('booth');
  if (document.fullscreenElement) document.exitFullscreen();
  wake?.release(); wake = null;
}
async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch { wake = null; } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && document.body.classList.contains('booth')) keepAwake(); });

/* staff: choose which styles customers see */
function showStyles() {
  const list = allStyles();
  $('#styleList').replaceChildren(...list.map(st => {
    const box = el('input', { type: 'checkbox', checked: st.on });
    box.onchange = () => {
      if (!box.checked && list.filter(x => x.on).length === 1) { box.checked = true; return say('Keep at least one style on.'); }
      st.on = shown[st.name] = box.checked; store.set('pb.shown', shown);
    };
    const row = el('div', { className: 'styleRow' }, el('label', { className: 'chk' }, box, st.name + (st.mine ? ' (yours)' : '')));
    if (st.mine) row.append(button('Delete', () => {
      if (!confirm(`Delete the style "${st.name}"?`)) return;
      custom = custom.filter(c => c.name !== st.name); delete shown[st.name];
      store.set('pb.styles', custom); store.set('pb.shown', shown);
      if (!allStyles().some(x => x.on)) { delete shown['3 photos']; store.set('pb.shown', shown); }
      showStyles();
    }));
    return row;
  }));
}
function showThemes() {
  $('#themeList').replaceChildren(...allThemes().map(t => {
    const box = el('input', { type: 'checkbox', checked: t.on });
    box.onchange = () => {
      if (!box.checked && allThemes().filter(x => x.on).length === 1) { box.checked = true; return say('Keep at least one design on.'); }
      themeOn[t.key] = box.checked; store.set('pb.themes', themeOn);
    };
    return el('div', { className: 'styleRow' }, el('label', { className: 'chk' }, box, t.name));
  }));
}
showThemes();
$('#addStyle').onclick = () => {
  const name = prompt('Name customers will see for this style')?.trim().slice(0, 30);
  if (!name) return;
  if (BUILT_IN.some(b => b[1] === name)) return say('That name is used by a built-in style. Choose another.');
  const exists = custom.some(c => c.name === name);
  if (exists && !confirm(`Replace your style "${name}"?`)) return;
  custom = [...custom.filter(c => c.name !== name), { name, look: pickLayout(cfg) }];
  shown[name] = true; store.set('pb.styles', custom); store.set('pb.shown', shown);
  showStyles(); say(`Style "${name}" added.`);
};
showStyles();

$('#boothBtn').onclick = () => { if (!busy && !opening) { stopCamera(); enter(); } };
$('#pinBtn').onclick = () => {
  const pin = prompt('New staff PIN (leave empty for none)', '');
  if (pin !== null) { store.set('pb.pin', pin.trim()); say(pin.trim() ? 'Staff PIN set.' : 'Staff PIN removed.'); }
};
// Reopen straight into booth mode after a reload.
if (store.get('pb.booth', false)) { Object.assign(cfg, store.get('pb.staffLook', {})); showRows(); syncInputs(); setLogo(cfg.logo); enter(); }
})();
