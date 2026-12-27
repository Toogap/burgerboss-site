/* Sidebar menu, as the store wants it: Scheduling, Database, Blendex, Forecasts, Shop Converter, Scheduler Converter,
   Bookmarks, Settings. The "This week" block becomes today's projected sales (lunch, dinner, total) from the
   forecasts the app already syncs. Load after sidebar.js. */
(function () {
'use strict';
const panel = document.getElementById('menu-panel'), nav = panel?.querySelector('nav');
if (!panel?.classList.contains('sb') || !nav) return;
const svg = d => `<svg class="clock-ico line-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">${d}</svg>`;
const ICONS = {
  'cover-maker': svg('<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M10 12h5M10 15.5h5"/><circle cx="16.5" cy="17.5" r="0"/>'),
  'sched-format': svg('<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="M8 14h3M13 14h3M8 17h3"/>'),
  bookmarks: svg('<path d="M7 3.5h10v17l-5-3.5-5 3.5z"/>')
};
function item(id, label, mode) {
  const b = document.createElement('button');
  b.type = 'button'; b.id = id; b.className = 'sb-item'; b.title = label; b.setAttribute('aria-label', label);
  if (mode) b.dataset.mode = mode;
  b.innerHTML = `<span class="sb-ico">${ICONS[mode || 'bookmarks']}</span><span class="sb-label"></span>`;
  b.querySelector('.sb-label').textContent = label;
  return b;
}
function relabel(b, label) { if (!b) return; b.querySelector('.sb-label').textContent = label; b.title = label; b.setAttribute('aria-label', label); }

const $id = id => document.getElementById(id);
relabel($id('roster-nav'), 'Database');
relabel($id('forecast-nav'), 'Forecasts');
for (const id of ['shopper-nav', 'study-nav', 'tools-nav']) { const b = $id(id); if (b) b.hidden = true; }
const shop = item('shop-conv-nav', 'Shop Converter', 'cover-maker');
const sched = item('sched-conv-nav', 'Scheduler Converter', 'sched-format');
const books = item('bookmarks-nav', 'Bookmarks');
const close = () => { const h = document.querySelector('header'); if (!document.body.classList.contains('sb-docked')) { h?.classList.remove('open'); $id('menu-toggle')?.setAttribute('aria-expanded', 'false'); } };
shop.onclick = () => { close(); navigate('cover-maker'); };
sched.onclick = () => { close(); navigate('sched-format'); };
books.onclick = () => { close(); window.BBHome?.allSites ? window.BBHome.allSites() : navigate('home'); };
const order = [$id('schedule-nav'), $id('roster-nav'), $id('blendex-nav'), $id('forecast-nav'), shop, sched, books, $id('settings-nav')];
for (const b of order) if (b) nav.append(b);
for (const id of ['shopper-nav', 'study-nav', 'tools-nav', 'close-app-nav']) { const b = $id(id); if (b) nav.append(b); }

// The page name written down the rail, for the pages this menu adds or renames.
const RAIL = { 'cover-maker': 'Shop Converter', 'sched-format': 'Scheduler Converter', roster: 'Database', profile: 'Database', import: 'Database' };
const railLabel = $id('sb-rail-label');
if (railLabel) new MutationObserver(() => { const want = RAIL[typeof mode === 'string' ? mode : '']; if (want && railLabel.textContent !== want) railLabel.textContent = want; }).observe(railLabel, { childList: true, characterData: true, subtree: true });

// ---------- Today's projections ----------
const sec = panel.querySelector('.sb-sec'), week = $id('sb-week');
if (!sec || !week) return;
sec.querySelector('span').textContent = "Today's projections";
const add = sec.querySelector('[data-sb-add]'); if (add) add.hidden = true;
week.hidden = true;
const box = document.createElement('div'); box.className = 'sb-week'; box.id = 'sb-today';
week.after(box);
const money = n => n == null ? '–' : '$' + Math.round(n).toLocaleString('en-US');
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let asked = false, last = '';
async function paintToday() {
  let hrs = typeof HRS !== 'undefined' ? HRS : null;
  if (!hrs && !asked && typeof call === 'function') { asked = true; try { hrs = HRS = await call('hoursState'); } catch {} }
  const t = todayIso();
  const day = Object.values(hrs?.weeks || {}).flatMap(w => w.days || []).find(d => d.date === t);
  let rows;
  if (!day || day.sales == null) rows = [['none', 'No projection yet', '', 'amber']];
  else if (!day.sales) rows = [['closed', 'Closed today', '', 'pink']];
  else rows = [['lunch', 'Lunch', money(day.lunch), 'amber'], ['dinner', 'Dinner', money(day.dinner), 'pink'], ['total', 'Total', money(day.sales), 'green']];
  const html = rows.map(([k, l, n, c]) => `<button type="button" class="sb-proj" data-sb-fc="${k}" title="Open Forecasts" aria-label="${l}${n ? ': ' + n : ''}"><i class="sb-dot ${c}"></i><span class="sb-label">${l}</span>${n ? `<span class="sb-count">${n}</span>` : ''}</button>`).join('');
  if (html !== last) { box.innerHTML = html; last = html; }
}
box.addEventListener('click', e => { if (!e.target.closest('[data-sb-fc]')) return; e.stopPropagation(); close(); navigate('forecast'); });
let raf = 0;
new MutationObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => paintToday().catch(() => {})); }).observe($id('app'), { childList: true });
setTimeout(() => paintToday().catch(() => {}), 300);
setInterval(() => paintToday().catch(() => {}), 10 * 60 * 1000);   // rolls over at midnight
})();

/* Labor card: how many hours the store is allocated this week, from the allocated-hours site's labor guide.
   Dark mode: the round button on the sidebar's white rail switches the page between light and dark. */
(function () {
'use strict';
const panel = document.getElementById('menu-panel');
if (!panel?.classList.contains('sb')) return;
const fmtH = n => (Math.round(n * 10) / 10).toLocaleString('en-US');
function allocated() {
  try {
    if (typeof HRS === 'undefined' || !HRS?.weeks) return null;
    const d = new Date(), iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const w = Object.values(HRS.weeks).find(x => (x.days || []).some(y => y.date === iso));
    if (!w) return null;
    return w.weeklyTarget ?? (w.days || []).reduce((t, y) => t + (y.target || 0), 0);
  } catch { return null; }
}
const card = document.getElementById('sb-hours');
function paintLabor() {
  const small = card?.querySelector('.sb-card-text small'); if (!small) return;
  const a = allocated(), want = a ? `${fmtH(a)} h allocated` : 'Allocated hours not loaded';
  if (small.textContent !== want) small.textContent = want;
  const strong = card.querySelector('.sb-card-text strong'); if (strong && strong.textContent !== 'This week') strong.textContent = 'This week';
  const t = a ? `${fmtH(a)} hours allocated this week, from the allocated-hours site` : 'Allocated hours load from the allocated-hours site';
  if (card.title !== t) card.title = t;
}
if (card) new MutationObserver(paintLabor).observe(card, { childList: true, subtree: true, characterData: true });
setTimeout(paintLabor, 800);

// ---------- Dark mode ----------
const KEY = 'bb.dark';
const sun = '<svg class="line-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/></svg>';
const moon = '<svg class="line-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
const isDark = () => document.documentElement.classList.contains('bb-dark');
function setDark(on, save) {
  document.documentElement.classList.toggle('bb-dark', on);
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {}
  paintToggle();
  if (save && typeof saved === 'function') saved('settings', { darkMode: on }).catch?.(() => {});
}
try { if (localStorage.getItem(KEY) === '1') document.documentElement.classList.add('bb-dark'); } catch {}
const actions = document.getElementById('sb-actions');
function paintToggle() {
  if (!actions) return;
  let b = actions.querySelector('[data-bb-dark]');
  const gear = actions.querySelector('[data-sb-do="#settings-nav"]');
  if (gear) { gear.removeAttribute('data-sb-do'); gear.setAttribute('data-bb-dark', ''); b = gear; }
  if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'sb-rail-btn'; b.setAttribute('data-bb-dark', ''); actions.append(b); }
  const on = isDark(), label = on ? 'Switch to light mode' : 'Switch to dark mode';
  if (b.getAttribute('aria-label') !== label) { b.setAttribute('aria-label', label); b.title = label; b.setAttribute('aria-pressed', String(on)); b.innerHTML = on ? sun : moon; }
}
if (actions) {
  new MutationObserver(() => { if (!actions.querySelector('[data-bb-dark]') || actions.querySelector('[data-sb-do="#settings-nav"]')) paintToggle(); }).observe(actions, { childList: true });
  actions.addEventListener('click', e => { if (!e.target.closest('[data-bb-dark]')) return; e.stopPropagation(); setDark(!isDark(), true); }, true);
}
// The saved setting follows this account to other devices.
const follow = () => { const want = S?.settings?.darkMode; if (typeof want === 'boolean' && want !== isDark()) setDark(want, false); };
setTimeout(() => { follow(); paintToggle(); }, 600);
new MutationObserver(follow).observe(document.getElementById('app'), { childList: true });
})();
