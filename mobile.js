// Android touch layer: staff tabs, booth back button, haptics and full screen.
(() => {
const tabs = [['home', '🏠', 'Booth'], ['photos', '📷', 'Photos'], ['design', '🎨', 'Design'], ['printer', '⚙️', 'Printer'], ['print', '🖨️', 'Print']];
const nav = document.createElement('nav'); nav.id = 'tabs';
function open(name) {
  document.body.dataset.tab = name;
  nav.querySelectorAll('button').forEach(b => b.setAttribute('aria-current', b.dataset.t === name));
  scrollTo(0, 0);
}
for (const [id, icon, label] of tabs) {
  const b = document.createElement('button'); b.type = 'button'; b.dataset.t = id;
  b.append(Object.assign(document.createElement('span'), { textContent: icon }), label);
  b.onclick = () => open(id);
  nav.append(b);
}
document.body.append(nav); open('home');
document.querySelectorAll('[data-tab-panel="printer"]').forEach(d => { if (matchMedia('(pointer: coarse)').matches) d.open = true; });
$('#msg').onclick = () => say('');

// Booth frame: size it to the visible area and keep a gap at the bottom, so the Android gesture or
// button bar and the Chrome toolbar never sit on top of the buttons (they report no safe-area inset).
const frame = () => {
  const vv = window.visualViewport, h = Math.round(Math.min(vv?.height || innerHeight, innerHeight));
  const root = document.documentElement.style, full = !!document.fullscreenElement;
  root.setProperty('--bh', h + 'px');
  root.setProperty('--navpad', (full ? 16 : 36) + 'px');
};
['resize', 'orientationchange', 'fullscreenchange'].forEach(e => addEventListener(e, frame));
visualViewport?.addEventListener('resize', frame); frame();
const inBooth = () => document.body.classList.contains('booth');
// A short buzz confirms each tap; a longer one marks the shot.
document.addEventListener('click', e => {
  if (!e.target.closest('button, .btn')) return;
  navigator.vibrate?.(12);
  // Full screen needs a tap, so restore it if Android dropped it (for example after a reload).
  if (inBooth() && !document.fullscreenElement && matchMedia('(pointer: coarse)').matches)
    document.documentElement.requestFullscreen?.().catch(() => {});
}, true);
new MutationObserver(() => { if ($('#count').textContent === '📸') navigator.vibrate?.(60); })
  .observe($('#count'), { childList: true, characterData: true, subtree: true });

// Android back button or swipe: step back inside the booth instead of leaving the app.
const guard = () => { if (inBooth() && history.state !== 'booth') history.pushState('booth', ''); };
document.addEventListener('pointerup', guard, true);
addEventListener('popstate', () => {
  if (!inBooth()) return;
  history.pushState('booth', '');
  [...document.querySelectorAll('#booth button')].find(b => ['Back', 'Done'].includes(b.textContent) && !b.classList.contains('big'))?.click();
});
})();
