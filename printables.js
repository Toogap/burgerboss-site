/* Printables: the store's blank forms and sheets (inventory count, truck order, interview sheet and scorecard, tip sheet,
   weekly email), ready to print or download. Opens from Tools on the home screen. Load after merged-tools.js. */
(() => {
'use strict';
if (typeof render !== 'function' || typeof navigate !== 'function') return;
const FILES = [
  { name: 'Inventory Count', file: 'Inventory_Count.pdf', thumb: 'Inventory_Count.jpg', note: 'Full walk-through count sheet by area, with Super COGS items starred.' },
  { name: 'Truck Order', file: 'Truck_Order.pdf', thumb: 'Truck_Order.jpg', note: 'Order sheet with pars and what to keep on hand.' },
  { name: 'Interview Sheet', file: 'Interview_Sheet.pdf', thumb: 'Interview_Sheet.jpg', note: 'For the candidate to fill out: availability, experience and a quick check.' },
  { name: 'Interview Scorecard', file: 'Interview_Scorecard.pdf', thumb: 'Interview_Scorecard.jpg', note: 'Manager use only: topics, scores out of 40, flags and the decision.' }
];
const css = document.createElement('style');
css.textContent = `
.prt{max-width:1100px;margin:0 auto;padding:20px 20px 56px}
.prt h1{margin:8px 0 6px;font-size:clamp(26px,3.4vw,34px)}
.prt .lead{margin:0 0 20px;color:#5a5e67}
.prt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:16px}
.prt-card{display:flex;flex-direction:column;background:#fff;border:1px solid #e3e4e9;border-radius:14px;overflow:hidden}
.prt-thumb{aspect-ratio:8.5/11;max-height:300px;background:#f4f4f6 center top/cover no-repeat;border-bottom:1px solid #e3e4e9;display:grid;place-items:center;color:#2e7d32;font:700 15px system-ui}
.prt-thumb.sheet{background:linear-gradient(#e8f5e9,#f6fbf6);aspect-ratio:auto;height:120px}
.prt-body{padding:12px 14px 14px;display:flex;flex-direction:column;gap:6px;flex:1}
.prt-body b{font-size:16px}
.prt-body p{margin:0;font-size:13.5px;color:#5a5e67;flex:1}
.prt-act{display:flex;gap:8px;margin-top:8px}
.prt-act button{flex:1;min-height:40px!important;border-radius:10px!important;font-weight:600!important}
.prt-act .pri{background:#C8102E!important;border-color:#C8102E!important;color:#fff!important}
.prt-msg{min-height:18px;font-size:13px;color:#2e7d32}`;
document.head.appendChild(css);
let dl; const downloads = () => dl ||= (window.claude?.use ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null));
const H = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function page() {
  document.getElementById('app').innerHTML = `<div class="prt"><button type="button" class="quiet" data-prt-home>← Home</button><div class="eyebrow">Tools</div><h1>Printables</h1>
    <p class="lead">Blank forms and sheets for the store. PDFs open ready to print; spreadsheets download for Excel.</p>
    <div class="prt-grid">${FILES.map((f, i) => `<article class="prt-card">
      ${f.thumb ? `<div class="prt-thumb" data-thumb="${i}" role="img" aria-label="Preview of ${H(f.name)}"></div>` : `<div class="prt-thumb sheet" aria-hidden="true">Excel sheet</div>`}
      <div class="prt-body"><b>${H(f.name)}</b><p>${H(f.note)}</p>
      <div class="prt-act">${/\.pdf$/.test(f.file) ? `<button type="button" class="pri" data-prt-open="${i}">Open to print</button>` : ''}<button type="button" data-prt-save="${i}">Download</button></div>
      <div class="prt-msg" id="prt-msg${i}" role="status"></div></div></article>`).join('')}</div></div>`;
  document.querySelectorAll('[data-thumb]').forEach(el => { el.style.backgroundImage = `url("printables/${FILES[+el.dataset.thumb].thumb}")`; });
}
async function bytes(f) { const r = await fetch('printables/' + f.file); if (!r.ok) throw Error('missing'); return await r.blob(); }
document.addEventListener('click', async e => {
  const b = e.target.closest?.('[data-prt-home],[data-prt-open],[data-prt-save]'); if (!b || !b.closest('#app')) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (b.hasAttribute('data-prt-home')) return navigate('home');
  const i = +(b.dataset.prtOpen ?? b.dataset.prtSave), f = FILES[i], msg = document.getElementById('prt-msg' + i);
  try {
    if (b.dataset.prtOpen != null) {
      const url = URL.createObjectURL(await bytes(f));
      const w = window.open(url, '_blank', 'noopener');
      if (!w) { msg.textContent = 'Pop-ups are blocked here. Use Download instead.'; }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      return;
    }
    const d = await downloads();
    if (d) { await d.save({ filename: f.file, data: await bytes(f) }); msg.textContent = 'Saved ' + f.file; }
    else { const a = Object.assign(document.createElement('a'), { href: 'printables/' + f.file, download: f.file }); document.body.append(a); a.click(); a.remove(); }
  } catch (err) { msg.textContent = err?.code === 'declined' ? 'Download cancelled.' : 'Could not get the file here.'; }
}, true);
window.BBX_PAGES?.push({ go: 'printables', label: 'Printables', note: 'Inventory, truck order, interview and tip sheets to print' });
const baseRender = render;
render = async function () { const r = await baseRender.apply(this, arguments); if (mode === 'printables') page(); return r; };
})();
