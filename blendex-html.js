/* Blendex: the monthly GHG Blendex page now works out the month's scores in the page itself and saves only the
   inputs, so the numbers stored in the file are the month before's. For such a file, this opens the page out of
   sight, reads the month's results the page shows (rank, store and the six category points from Store Performance),
   and hands the app a file in the format its importer reads. Older files and .xlsx workbooks go through unchanged.
   Load after app.js. */
(() => {
'use strict';
if (!window.genie?.call) return;
const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const pickFile = accept => new Promise(res => {
  const i = Object.assign(document.createElement('input'), { type: 'file', accept }); i.style.display = 'none';
  document.body.append(i);
  i.addEventListener('change', () => { const f = i.files?.[0] || null; i.remove(); res(f); });
  i.addEventListener('cancel', () => { i.remove(); res(null); });
  HTMLInputElement.prototype.click.call(i);
});
// Answer the app's own file picker once with this file (the same way starter.js loads starter data).
function answerPicker(file) {
  const click = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type !== 'file') return click.call(this);
    HTMLInputElement.prototype.click = click;
    const dt = new DataTransfer(); dt.items.add(file); this.files = dt.files;
    this.dispatchEvent(new Event('change'));
  };
  return () => { HTMLInputElement.prototype.click = click; };
}
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms, step = 250) { const end = Date.now() + ms; while (Date.now() < end) { try { const v = fn(); if (v) return v; } catch {} await wait(step); } return null; }
const pts = s => { s = String(s || '').trim(); return s === '1' ? 1 : s === '½' || s === '0.5' ? 0.5 : s === '0' ? 0 : null; };

// Open the page in a hidden frame and read the month's Store Performance table.
async function readComputed(html, name) {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const f = document.createElement('iframe');
  f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
  Object.assign(f.style, { position: 'fixed', left: '-20000px', top: '0', width: '1500px', height: '1100px', border: '0', opacity: '0', pointerEvents: 'none' });
  f.src = url; document.body.append(f);
  try {
    const doc = await until(() => f.contentDocument?.body?.innerText?.includes('Store Performance') && f.contentDocument, 45000);
    if (!doc) throw Error('The Blendex page did not open here.');
    const title = (doc.body.innerText.match(/GHG Blendex:\s*([A-Za-z]+)\s+(\d{4})/) || []);
    const tab = [...doc.querySelectorAll('button,[role=tab],a')].find(b => b.textContent.trim() === 'Store Performance');
    if (!tab) throw Error('The Blendex page has no Store Performance tab.');
    tab.click();
    const heads = t => [...t.querySelectorAll('thead th')].map(th => th.innerText.trim().split('\n')[0].replace(/[↑↓]/g, '').trim().toLowerCase());
    const fits = h => ['store', 'prod', 'cogs', 'ster'].every(k => h.some(x => x === k || x.startsWith(k)));
    const table = await until(() => [...doc.querySelectorAll('table')].find(t => fits(heads(t)) && t.querySelectorAll('tbody tr').length >= 5), 15000);
    if (!table) throw Error('The Blendex page did not show its store table.');
    const head = heads(table);
    const col = k => head.findIndex(h => h === k || h.startsWith(k));
    const ci = { rank: col('rank'), store: col('store'), director: col('director'), cats: ['prod', 'cogs', 'cc', 'prob', 'shop', 'ster'].map(col) };
    if (ci.store < 0 || ci.cats.some(c => c < 0)) throw Error('The Blendex page’s store table has an unexpected layout.');
    const rows = [];
    for (const tr of table.querySelectorAll('tbody tr')) {
      const td = [...tr.children].map(c => c.innerText.trim());
      const [label, meta = ''] = td[ci.store].split('\n').map(x => x.trim());
      const m = /^([A-Z]{2})[-\s]+(\d{3,5})/.exec(label || ''); if (!m) continue;
      const p = ci.cats.map(c => pts(td[c]));
      const [region = '', tier = ''] = meta.split('·').map(x => x.trim());
      rows.push({ store: label, director: ci.director >= 0 ? td[ci.director] : '', region, tier: tier.replace(/^Tier\s*/i, ''),
        rank: Number((td[ci.rank] || '').replace(/\D/g, '')) || null,
        prodPts: p[0], cogsPts: p[1], complaintsPts: p[2], probPts: p[3], shopperPts: p[4], steritechPts: p[5],
        points: p.every(x => x != null) ? p.reduce((a, b) => a + b, 0) : null });
    }
    if (rows.length < 5) throw Error('The Blendex page listed too few stores to import.');
    let month = title[1] && MONTHS.includes(title[1].toLowerCase()) ? `${title[1]} ${title[2]}` : '';
    if (!month) { const n = /([A-Za-z]+)[\s_-]+(\d{4})/.exec(String(name).replace(/[_-]+/g, ' ')); if (n && MONTHS.includes(n[1].toLowerCase())) month = `${n[1]} ${n[2]}`; }
    return { month, rows };
  } finally { f.remove(); URL.revokeObjectURL(url); }
}

const base = window.genie.call;
window.genie.call = async function (cmd, payload) {
  if (cmd !== 'blendexImportOpen') return base.apply(this, arguments);
  const file = await pickFile('.xlsx,.xlsm,.html,.htm,text/html,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12');
  if (!file) return { ok: true, value: false };
  let hand = file;
  if (/\.html?$/i.test(file.name)) {
    const html = await file.text();
    if (/data-app-snapshot-chunk/i.test(html)) {
      try { if (typeof toast === 'function') toast('Reading the Blendex page… this takes a few seconds.'); } catch {}
      try {
        const { month, rows } = await readComputed(html, file.name);
        const snap = { title: `GHG Blendex ${month}`.trim(), queries: { stores: { rows } } };
        const out = `<!doctype html><title>GHG Blendex ${month}</title><script type="application/json" id="data-app-reviewed-snapshot">${JSON.stringify(snap).replace(/</g, '\\u003c')}</script>`;
        hand = new File([out], file.name, { type: 'text/html' });
      } catch (e) {
        console.warn('Blendex page could not be read for its computed month:', e);
        return { ok: false, error: `${e.message} The numbers saved inside this file are the month before’s, so nothing was imported.` };
      }
    }
  }
  const restore = answerPicker(hand);
  try { return await base.call(this, cmd, payload); } finally { restore(); }
};
})();
