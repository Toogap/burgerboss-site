/* Sales projections feed. A scheduled task downloads the weekly labor guide workbooks from the allocated-hours site
   twice a week and saves them in this artifact's database: one document per week (feeds/hours-<week ending>) and the
   guide's validated daily actuals (feeds/actuals, PAR/Crunchtime net sales from "How You Did"). This file loads any
   week the app hasn't seen yet through the app's own "import hours workbook" path, so Forecasts, the sidebar's
   projections and Scheduling all use it, and hands the actuals to Auto-generate's forecast (window.BB_ACTUALS).
   Load after app.js. */
(() => {
'use strict';
if (typeof call !== 'function' || window.genie?.platform !== 'web') return;
const DONE_KEY = 'bb.hoursFeed.v1';
const done = () => { try { return JSON.parse(localStorage.getItem(DONE_KEY) || '{}'); } catch { return {}; } };
const mark = v => { try { localStorage.setItem(DONE_KEY, JSON.stringify(v)); } catch {} };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

// Hand one workbook to the app's importer by answering its file picker, as starter.js does for starter data.
async function importBytes(bytes, name) {
  const file = new File([bytes], name, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const click = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type !== 'file') return click.call(this);
    HTMLInputElement.prototype.click = click;
    const dt = new DataTransfer(); dt.items.add(file); this.files = dt.files;
    this.dispatchEvent(new Event('change'));
  };
  try { return await call('hoursImportOpen'); } finally { HTMLInputElement.prototype.click = click; }
}

async function run() {
  const db = await window.claude?.use?.('db').catch(() => null);
  if (!db) return;
  const snap = await db.collection('feeds').get().catch(() => null);
  const docs = snap?.docs || [];
  let redraw = false;
  // Validated daily actuals: { days: { 'YYYY-MM-DD': net sales } }.
  const act = docs.find(d => d.id === 'actuals')?.data();
  if (act && act.days && typeof act.days === 'object') {
    const days = {};
    for (const [k, v] of Object.entries(act.days)) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(v) && v > 0) days[k] = v;
    const before = window.BB_ACTUALS?.days ? Object.keys(window.BB_ACTUALS.days).length : -1;
    window.BB_ACTUALS = { days, fetchedAt: act.fetchedAt || null };
    if (Object.keys(days).length !== before) redraw = true;
  }
  const weeks = docs.filter(d => /^hours-\d{4}-\d{2}-\d{2}$/.test(d.id)).map(d => d.data()).filter(Boolean)
    .sort((a, b) => String(a.weekEnding).localeCompare(String(b.weekEnding)));
  const seen = done(), have = (typeof HRS !== 'undefined' && HRS?.weeks) ? HRS.weeks : {};
  let changed = false;
  for (const w of weeks) {
    if (!w || typeof w.b64 !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(w.weekEnding || '')) continue;
    const key = w.weekEnding + '|' + (w.fetchedAt || '');
    const monday = new Date(new Date(w.weekEnding + 'T12:00:00Z').getTime() - 6 * 864e5).toISOString().slice(0, 10);
    if (seen[w.weekEnding] === key && have[monday]) continue;
    try {
      const r = await importBytes(unb64(w.b64), w.file || `Labor_Guide_${w.weekEnding}.xlsx`);
      if (r) { seen[w.weekEnding] = key; changed = true; if (typeof HRS !== 'undefined') HRS = r; }
    } catch (e) { console.warn('Projections for week ending', w.weekEnding, 'could not be loaded:', e?.message || e); }
  }
  if (changed) {
    mark(seen);
    try { HRS = await call('hoursState'); } catch {}
    redraw = true;
  }
  if (redraw && typeof mode === 'string' && ['forecast', 'home', 'schedule'].includes(mode) && typeof render === 'function' && !document.getElementById('sg-form')) render();
}
// After the app has loaded its own data, then every few hours while it stays open.
setTimeout(() => run().catch(() => {}), 2500);
setInterval(() => run().catch(() => {}), 3 * 60 * 60 * 1000);
})();
