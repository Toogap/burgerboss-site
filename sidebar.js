/* Sidebar: the main menu as a floating glass panel down the left side.
   Expanded, it has the store header, a search box, the pages, this week at a glance, a labour-hours card and a white
   rail on the right that the current page merges into, with that page's quick actions and its name written down the
   rail. Collapsed, it is a slim column of round icons. On narrow screens it slides in from the ☰ button instead.
   It reuses the page buttons already in index.html (#home, header nav [data-mode], #settings-nav, #close-app-nav), so
   app.js's navigation and its "current" marking keep working. Uses app.js's globals (S, H, review, mode, week, navigate,
   weekNeeds, slotsFor, assignmentFor, HL, paintHighlight, hoursWeek, allocWeek, fmt, dateLabel, esc, $). */
(function () {
'use strict';
const panel = document.getElementById('menu-panel'), header = document.querySelector('header');
if (!panel || !header || !document.getElementById('schedule-nav')) return; // the demo build has no menu
const KEY = 'genie.sidebar.v1';
const store = { get() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify({ ...store.get(), ...v })); } catch {} } };
const WIDE = window.matchMedia('(min-width: 1000px)');
const svg = (d, size = 18) => `<svg class="line-ico" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${d}</svg>`;
const ICON = {
  logo: svg('<path d="M4 11a8 6 0 0 1 16 0z"/><path d="M3.5 14h17"/><path d="M4.5 17.5h15a0 0 0 0 1 0 0 2.5 2.5 0 0 1-2.5 2.5h-10a2.5 2.5 0 0 1-2.5-2.5z"/><path d="M9 8h.01M12 7h.01M15 8h.01"/>', 20),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
  back: svg('<path d="M14.5 6l-6 6 6 6"/>', 16),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 16),
  dots: svg('<path d="M6 12h.01M12 12h.01M18 12h.01"/>', 18),
  export: svg('<path d="M12 4v11"/><path d="M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19h14"/>'),
  target: svg('<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3.5"/>'),
  full: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  home: svg('<path d="M4 11l8-6.5 8 6.5"/><path d="M6.5 9.5V19h11V9.5"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.5M12 18v2.5M3.5 12H6M18 12h2.5M6 6l1.8 1.8M16.2 16.2L18 18M6 18l1.8-1.8M16.2 7.8L18 6"/>'),
  person: svg('<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-4 3.6-6 7-6s6.2 2 7 6"/>'),
  upload: svg('<path d="M12 19V8"/><path d="M7.5 12.5L12 8l4.5 4.5"/><path d="M5 5h14"/>')
};

// ---------- Build: wrap the existing page buttons in the new layout ----------
const home = document.getElementById('home'), nav = panel.querySelector('nav'), settingsBtn = document.getElementById('settings-nav'), closeBtn = document.getElementById('close-app-nav');
home.className = 'sb-brand'; home.setAttribute('aria-label', 'BurgerBoss home');
home.innerHTML = `<span class="sb-logo">${ICON.logo}</span><span class="sb-title"><strong>BurgerBoss</strong><small id="sb-store">Scheduling</small></span>`;
for (const b of [...nav.querySelectorAll('button'), settingsBtn, closeBtn]) {
  b.classList.add('sb-item');
  const ico = b.querySelector('svg,span[aria-hidden]');
  const label = b.textContent.trim();
  b.innerHTML = '';
  const i = document.createElement('span'); i.className = 'sb-ico'; if (ico) i.append(ico); else i.textContent = '•';
  b.append(i, Object.assign(document.createElement('span'), { className: 'sb-label', textContent: label }));
  b.title = label; b.setAttribute('aria-label', label);
  if (b.id === 'schedule-nav') b.append(Object.assign(document.createElement('span'), { className: 'sb-badge', id: 'sb-badge-schedule', hidden: true }));
}
nav.append(settingsBtn, closeBtn);
panel.className = 'sb';
panel.innerHTML = '';
panel.insertAdjacentHTML('beforeend', `
  <div class="sb-rail" aria-hidden="false"><div class="sb-actions" id="sb-actions"></div><span class="sb-rail-label" id="sb-rail-label"></span></div>
  <div class="sb-col">
    <div class="sb-head"><button type="button" class="sb-collapse" data-sb-collapse aria-label="Collapse the menu" title="Collapse">${ICON.back}</button></div>
    <div class="sb-search"><button type="button" class="sb-search-ico" data-sb-search aria-label="Search">${ICON.search}</button><input id="sb-q" type="search" placeholder="Search…" aria-label="Search pages and people" autocomplete="off" spellcheck="false"><kbd>${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</kbd></div>
    <div class="sb-scroll">
      <div class="sb-results" id="sb-results" role="listbox" aria-label="Search results" hidden></div>
      <div class="sb-sec"><span>This week</span><button type="button" class="sb-mini" data-sb-add aria-label="Add a Shift Need" title="Add a Shift Need">${ICON.plus}</button></div>
      <div class="sb-week" id="sb-week"></div>
    </div>
    <div class="sb-foot"><div class="sb-card" id="sb-hours"></div>
      <div class="sb-user"><span class="sb-avatar" aria-hidden="true">GM</span><span class="sb-who"><strong>Store Manager</strong><small id="sb-week-label"></small></span><button type="button" class="sb-mini sb-more" data-sb-settings aria-label="Settings" title="Settings">${ICON.dots}</button></div></div>
  </div>`);
const col = panel.querySelector('.sb-col');
col.querySelector('.sb-head').prepend(home);
col.querySelector('.sb-scroll').prepend(nav);
const scrim = Object.assign(document.createElement('div'), { className: 'sb-scrim' });
header.prepend(scrim);
scrim.addEventListener('click', () => { header.classList.remove('open'); document.getElementById('menu-toggle')?.setAttribute('aria-expanded', 'false'); });

// ---------- State ----------
let collapsed = store.get().collapsed ?? (window.innerWidth < 1360);
// While scheduling (the Shift Needs board and its Review step) the panel is tucked away so the board gets the whole
// width; the ☰ button slides it in over the page, as on narrow screens.
const SCHEDULING = new Set(['schedule', 'review']);
const tucked = () => typeof mode === 'string' && SCHEDULING.has(mode);
const docked = () => WIDE.matches && !tucked();
function layout() {
  const d = docked();
  document.body.classList.toggle('sb-tucked', WIDE.matches && tucked());
  if (d) { header.classList.remove('open'); document.getElementById('menu-toggle')?.setAttribute('aria-expanded', 'false'); }
  document.body.classList.toggle('sb-docked', d);
  document.body.classList.toggle('sb-collapsed', d && collapsed);
  const c = panel.querySelector('[data-sb-collapse]');
  c.setAttribute('aria-label', collapsed ? 'Expand the menu' : 'Collapse the menu'); c.title = collapsed ? 'Expand' : 'Collapse';
  panel.setAttribute('aria-label', 'Main menu');
}
WIDE.addEventListener?.('change', layout);
layout();

// ---------- What the panel shows ----------
const NAMES = { home: 'Home', schedule: 'Scheduling', review: 'Review', roster: 'Employees', profile: 'Employee', import: 'Import', shopper: 'Secret Shopper', blendex: 'Blendex', forecast: 'Forecasts', sales: 'Sales', study: 'Study', tools: 'Tools', settings: 'Settings', foodsafety: 'Food Safety', ordering: 'Ordering' };
const ACTIONS = {
  schedule: [['[data-action="new-need"]', ICON.plus, 'Add a Shift Need', true], ['#app [data-export-open]', ICON.export, 'Export'], ['.toolbar [data-hl-open]', ICON.target, 'Highlight'], ['[data-action="toggle-full"]', ICON.full, 'Full screen']],
  review: [['[data-action="schedule"]', ICON.back, 'Back to Shift Needs', true]],
  roster: [['[data-action="new-employee"]', ICON.plus, 'Add an employee', true], ['[data-action="import"],[data-mode="import"]', ICON.upload, 'Import']]
};
const pct = (a, b) => b > 0 ? Math.max(0, Math.min(100, Math.round(a / b * 100))) : 0;
function weekStats() {
  if (!S || !week || typeof weekNeeds !== 'function') return null;
  let slots = 0, filled = 0, hours = 0;
  for (const n of weekNeeds()) for (const x of slotsFor(n.id)) { slots++; if (assignmentFor(x.id)) { filled++; hours += H?.needs?.[n.id] || 0; } }
  const conflicts = (typeof review !== 'undefined' && Array.isArray(review)) ? review.filter(r => r.hard?.length).length : 0;
  const hw = typeof hoursWeek === 'function' ? hoursWeek() : null, alloc = hw && typeof allocWeek === 'function' ? allocWeek(hw).total : 0;
  return { slots, filled, open: slots - filled, conflicts, hours, alloc };
}
function paint() {
  const st = weekStats(), m = typeof mode === 'string' ? mode : 'home';
  const city = String(S?.settings?.jurisdiction || '').split(',').slice(0, 2).join(',').trim();
  document.getElementById('sb-store').textContent = city || 'Scheduling';
  document.getElementById('sb-week-label').textContent = week ? `Week of ${dateLabel(week)}` : 'Saved locally';
  document.getElementById('sb-rail-label').textContent = NAMES[m] || (m.startsWith('craft-') || m.startsWith('tool-') ? 'Tools' : m);
  const badge = document.getElementById('sb-badge-schedule');
  if (badge) { badge.hidden = !st?.open; badge.textContent = st?.open > 99 ? '99+' : st?.open || ''; badge.title = st ? `${st.open} open spots this week` : ''; }
  // This week
  const wk = document.getElementById('sb-week');
  wk.innerHTML = st ? [
    ['open', 'Open spots', st.open, 'amber'], ['filled', 'Filled', `${st.filled}/${st.slots}`, 'green'], ['conflict', 'Conflicts', st.conflicts, 'pink']
  ].map(([v, l, n, c]) => `<button type="button" class="sb-proj" data-sb-week="${v}" title="Highlight ${l.toLowerCase()} on the board" aria-label="${l}: ${n}"><i class="sb-dot ${c}"></i><span class="sb-label">${l}</span><span class="sb-count">${n}</span></button>`).join('') : '';
  // Labour hours card
  const card = document.getElementById('sb-hours');
  const p = st ? pct(st.hours, st.alloc) : 0;
  card.style.setProperty('--p', p);
  card.innerHTML = `<span class="sb-ring" aria-hidden="true"><i>${ICON.person}</i></span><span class="sb-card-text"><strong>Labor</strong><small>${st?.alloc ? `${p}% used` : st ? `${fmt(st.hours)} h`  : 'Loading…'}</small></span><button type="button" class="sb-go" data-sb-review>Review</button>`;
  card.title = st?.alloc ? `${fmt(st.hours)} of ${fmt(st.alloc)} allocated hours are scheduled this week` : 'Upload this week’s labor guide on the Scheduling page to compare with allocated hours';
  // Rail actions
  const acts = (ACTIONS[m] || []).filter(([sel]) => document.querySelector(sel));
  const fallback = m === 'home' ? [] : [['#home', ICON.home, 'Home', !acts.length]];
  document.getElementById('sb-actions').innerHTML = [...acts, ...fallback, ['#settings-nav', ICON.gear, 'Settings']].filter(([sel]) => !(sel === '#settings-nav' && m === 'settings')).slice(0, 4)
    .map(([sel, ico, label, primary]) => `<button type="button" class="${primary ? 'sb-rail-primary' : 'sb-rail-btn'}" data-sb-do="${esc(sel)}" aria-label="${esc(label)}" title="${esc(label)}">${ico}</button>`).join('');
}
let raf = 0;
const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { try { layout(); paint(); } catch {} }); };
new MutationObserver(later).observe(document.getElementById('app'), { childList: true });
setTimeout(later, 0);

// ---------- Search ----------
const q = document.getElementById('sb-q'), results = document.getElementById('sb-results');
function pages() { return [...nav.querySelectorAll('.sb-item')].filter(b => !b.hidden).map(b => ({ label: b.querySelector('.sb-label').textContent, kind: 'Page', go: () => b.click() })); }
function search() {
  const t = q.value.trim().toLowerCase();
  panel.classList.toggle('searching', !!t);
  if (!t) { results.hidden = true; results.innerHTML = ''; return; }
  const people = (S?.employees || []).filter(e => e.active !== false).map(e => ({ label: e.name, kind: 'Person', id: e.id }));
  const hits = [...pages(), ...people].filter(x => x.label.toLowerCase().includes(t)).slice(0, 8);
  results.hidden = false;
  results.innerHTML = hits.length ? hits.map((x, i) => `<button type="button" class="sb-hit" role="option" data-sb-hit="${i}"><span class="sb-label">${esc(x.label)}</span><small>${x.kind}</small></button>`).join('') : '<p class="sb-none">Nothing matches.</p>';
  results._hits = hits;
}
function openHit(i) {
  const x = results._hits?.[i]; if (!x) return;
  q.value = ''; search();
  if (x.go) return x.go();
  const b = Object.assign(document.createElement('button'), { hidden: true }); b.dataset.action = 'profile'; b.dataset.id = x.id;
  document.body.append(b); b.click(); b.remove();
}
q.addEventListener('input', search);
q.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); openHit(0); }
  if (e.key === 'Escape') { e.stopPropagation(); q.value = ''; search(); q.blur(); }
  if (e.key === 'ArrowDown') { e.preventDefault(); results.querySelector('.sb-hit')?.focus(); }
});
results.addEventListener('keydown', e => {
  const hits = [...results.querySelectorAll('.sb-hit')], i = hits.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); hits[Math.min(i + 1, hits.length - 1)]?.focus(); }
  if (e.key === 'ArrowUp') { e.preventDefault(); (i <= 0 ? q : hits[i - 1]).focus(); }
});
function focusSearch() {
  if (docked() && collapsed) { collapsed = false; store.set({ collapsed }); layout(); }
  if (!docked()) { header.classList.add('open'); document.getElementById('menu-toggle')?.setAttribute('aria-expanded', 'true'); }
  setTimeout(() => q.focus(), docked() ? 260 : 60);
}
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k' && !document.getElementById('modal')?.open) { e.preventDefault(); focusSearch(); }
});

// ---------- Clicks ----------
panel.addEventListener('click', async e => {
  const t = e.target.closest('[data-sb-collapse],[data-sb-search],[data-sb-week],[data-sb-add],[data-sb-review],[data-sb-settings],[data-sb-do],[data-sb-hit]');
  if (!t) return;
  e.stopPropagation(); // these stay in the panel; app.js folds the narrow-screen menu on any other button
  if (t.matches('[data-sb-collapse]')) { collapsed = !collapsed; store.set({ collapsed }); layout(); return; }
  if (t.matches('[data-sb-search]')) { focusSearch(); return; }
  if (t.matches('[data-sb-hit]')) { closeNarrow(); openHit(Number(t.dataset.sbHit)); return; }
  closeNarrow();
  if (t.matches('[data-sb-settings]')) { settingsBtn.click(); return; }
  if (t.matches('[data-sb-review]')) { await navigate('review'); return; }
  if (t.matches('[data-sb-do]')) { document.querySelector(t.dataset.sbDo)?.click(); return; }
  if (t.matches('[data-sb-add]')) { if (mode !== 'schedule') await navigate('schedule'); document.querySelector('[data-action="new-need"]')?.click(); return; }
  if (t.dataset.sbWeek && typeof HL !== 'undefined') {
    HL.status.clear(); HL.roles.clear(); HL.parts.clear(); HL.timeOn = false; HL.status.add(t.dataset.sbWeek);
    if (mode !== 'schedule') await navigate('schedule'); else paintHighlight();
  }
});
function closeNarrow() { if (!docked()) { header.classList.remove('open'); document.getElementById('menu-toggle')?.setAttribute('aria-expanded', 'false'); } }
window.Sidebar = { paint, layout, get collapsed() { return collapsed; } };
})();
