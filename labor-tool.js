/* Labor Tool: the Lunch-Dinner Report app (Robbie's LaborSplitter / Lunch-Dinner Report.exe) inside BurgerBoss.
   Reads "Sales and Labor Report by Hour" PDFs and splits each day into a Lunch report (6 AM - 3 PM rows) and a
   Dinner report (4 PM - 2 AM rows), checked against the PDF's own Total row. Same parser as the desktop app, running
   in the page with pdf.js. Each PDF opens as a tab; save as PDF, save for Excel, or print. Load after merged-tools.js. */
(() => {
'use strict';
if (typeof render !== 'function' || typeof navigate !== 'function') return;

// ---------------- Parser (from the desktop app's parser.js) ----------------
const SHIFTS = [
  { key: 'lunch', title: 'LUNCH REPORT', range: '6 AM - 3 PM', hours: [6, 7, 8, 9, 10, 11, 12, 13, 14, 15] },
  { key: 'dinner', title: 'DINNER REPORT', range: '4 PM - 2 AM', hours: [16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2] }
];
const COLUMNS = ['netSales', 'guests', 'guestAvg', 'orders', 'orderAvg', 'laborHours', 'laborDollars', 'laborPct'];
function parseNumber(raw) {
  let s = String(raw).trim(), negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  if (s.startsWith('-')) { negative = true; s = s.slice(1); }
  s = s.replace(/[$,%\s]/g, '');
  const n = parseFloat(s);
  if (Number.isNaN(n)) return null;
  return negative ? -n : n;
}
const to24 = (hour, ampm) => (hour % 12) + (ampm.toUpperCase() === 'PM' ? 12 : 0);
const hourLabel = h => `${h % 12 === 0 ? 12 : h % 12}:00 ${h < 12 ? 'AM' : 'PM'}`;
async function pageLines(page) {
  const content = await page.getTextContent();
  const items = content.items.filter(it => it.str && it.str.trim() !== '').map(it => ({ str: it.str, x: it.transform[4], y: it.transform[5] }));
  items.sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const it of items) { const line = lines.find(l => Math.abs(l.y - it.y) < 3); if (line) line.items.push(it); else lines.push({ y: it.y, items: [it] }); }
  lines.sort((a, b) => b.y - a.y);
  return lines.map(l => l.items.sort((a, b) => a.x - b.x).map(i => i.str.trim()).join(' '));
}
const HOUR_ROW = /^(\d{1,2}):(\d{2})\s*([AP]M)\s+(.+)$/i, TOTAL_ROW = /^Total\s+(.+)$/i;
const DATE_RE = /(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s+[A-Za-z]+\s+\d{1,2},\s+\d{4}/;
function rowValues(rest) {
  const parts = rest.split(/\s+/);
  if (parts.length !== COLUMNS.length) return null;
  const values = parts.map(parseNumber);
  if (values.some(v => v === null)) return null;
  const row = {}; COLUMNS.forEach((c, i) => { row[c] = values[i]; }); return row;
}
function parseReport(pages) {
  const hours = new Map(); let duplicateHours = false, pdfTotal = null, businessDate = '', location = '';
  pages.forEach((lines, pageIndex) => lines.forEach((line, lineIndex) => {
    if (!businessDate) {
      const m = line.match(DATE_RE);
      if (m) { businessDate = m[0]; if (pageIndex === 0 && !location) location = lines.slice(0, lineIndex).join(' ').replace(/^Sales and Labor Report by Hour\s*/i, '').replace(/\s+/g, ' ').trim(); }
    }
    const hm = line.match(HOUR_ROW);
    if (hm) {
      const row = rowValues(hm[4]); if (!row) return;
      const h24 = to24(parseInt(hm[1], 10), hm[3]);
      if (hours.has(h24)) { duplicateHours = true; const prev = hours.get(h24); for (const c of ['netSales', 'guests', 'orders', 'laborHours', 'laborDollars']) prev[c] += row[c]; }
      else hours.set(h24, row);
      return;
    }
    const tm = line.match(TOTAL_ROW);
    if (tm && !pdfTotal) { const row = rowValues(tm[1]); if (row) pdfTotal = row; }
  }));
  if (!hours.size) throw Error('No hourly rows were found. Is this a "Sales and Labor Report by Hour" PDF?');
  return { hours, pdfTotal, businessDate, location, duplicateHours };
}
const round2 = n => Math.round(n * 100) / 100;
function summarize(rows) {
  const t = { netSales: 0, guests: 0, orders: 0, laborHours: 0, laborDollars: 0 };
  for (const r of rows) for (const k of Object.keys(t)) t[k] += r[k];
  for (const k of Object.keys(t)) t[k] = round2(t[k]);
  t.guestAvg = t.guests ? round2(t.netSales / t.guests) : 0;
  t.orderAvg = t.orders ? round2(t.netSales / t.orders) : 0;
  t.laborPct = t.netSales ? round2(t.laborDollars / t.netSales * 100) : (t.laborDollars ? 100 : 0);
  return t;
}
const emptyRow = () => Object.fromEntries(COLUMNS.map(c => [c, 0]));
const money = n => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
function buildShifts(parsed) {
  const shifts = SHIFTS.map(s => { const rows = s.hours.map(h => ({ hour: hourLabel(h), ...(parsed.hours.get(h) || emptyRow()) })); return { key: s.key, title: s.title, range: s.range, rows, total: summarize(rows) }; });
  const parsedTotal = summarize([...parsed.hours.values()]);
  const inShifts = new Set(SHIFTS.flatMap(s => s.hours));
  const outside = [...parsed.hours.entries()].filter(([h]) => !inShifts.has(h)).map(([h, r]) => ({ hour: hourLabel(h), ...r }));
  const outsideTotal = summarize(outside), warnings = [];
  if (parsed.pdfTotal) {
    if (Math.abs(parsed.pdfTotal.netSales - parsedTotal.netSales) > 0.05 || Math.abs(parsed.pdfTotal.laborDollars - parsedTotal.laborDollars) > 0.05)
      warnings.push(`The hourly rows add up to ${money(parsedTotal.netSales)} sales / ${money(parsedTotal.laborDollars)} labor, but the PDF's Total row says ${money(parsed.pdfTotal.netSales)} / ${money(parsed.pdfTotal.laborDollars)}. Some rows may not have been read.`);
  } else warnings.push("Couldn't find the PDF's Total row to double-check the numbers.");
  if (parsed.duplicateHours) warnings.push('Some hours appeared more than once in the PDF; their numbers were added together.');
  if (outsideTotal.netSales !== 0 || outsideTotal.laborDollars !== 0) warnings.push(`Hours outside both shifts (${outside.filter(r => r.netSales || r.laborDollars).map(r => r.hour).join(', ')}) had ${money(outsideTotal.netSales)} sales and ${money(outsideTotal.laborDollars)} labor that are not in either report.`);
  return { businessDate: parsed.businessDate, location: parsed.location, shifts, pdfTotal: parsed.pdfTotal, outsideTotal, warnings };
}
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
function formatDate(text) {
  const m = String(text || '').match(/([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})/); if (!m) return null;
  const month = MONTHS.indexOf(m[1].toLowerCase()) + 1; if (!month) return null;
  const mm = String(month).padStart(2, '0'), dd = m[2].padStart(2, '0');
  return { label: `${mm}/${dd}/${m[3]}`, iso: `${m[3]}-${mm}-${dd}` };
}

// ---------------- pdf.js (cdnjs, the same build the other PDF tools use) ----------------
const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/';
let pdfjsP = null, jspdfP = null;
const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(Error('Could not load ' + src.split('/').pop() + '. Check the internet connection.')); document.head.appendChild(s); });
function pdfjs() {
  return pdfjsP ||= (async () => {
    const prev = window.pdfjsLib;
    if (!window.__ltPdfjs) { await loadScript(CDN + 'pdf.js/3.11.174/pdf.min.js'); window.__ltPdfjs = window.pdfjsLib; if (prev !== undefined) window.pdfjsLib = prev; }
    window.__ltPdfjs.GlobalWorkerOptions.workerSrc = CDN + 'pdf.js/3.11.174/pdf.worker.min.js';
    return window.__ltPdfjs;
  })().catch(e => { pdfjsP = null; throw e; });
}
function jsPDF() {
  return jspdfP ||= (async () => { if (!window.jspdf?.jsPDF) await loadScript(CDN + 'jspdf/2.5.1/jspdf.umd.min.js'); return window.jspdf.jsPDF; })().catch(e => { jspdfP = null; throw e; });
}
async function convert(file) {
  const lib = await pdfjs(), data = new Uint8Array(await file.arrayBuffer());
  const doc = await lib.getDocument({ data, isEvalSupported: false, verbosity: 0 }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) pages.push(await pageLines(await doc.getPage(p)));
  await doc.destroy();
  const report = buildShifts(parseReport(pages));
  report.sourceFile = file.name;
  const d = formatDate(report.businessDate);
  report.dateLabel = d ? d.label : file.name.replace(/\.pdf$/i, '');
  report.isoDate = d ? d.iso : null;
  return report;
}

// ---------------- Report HTML (from report-html.js, scoped to the page) ----------------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => Number(n).toLocaleString('en-US');
const fixed2 = n => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = n => `${fixed2(n)}%`;
const cells = (r, total) => `<td${total ? ' class="hl"' : ''}>${money(r.netSales)}</td><td>${num(r.guests)}</td><td>${money(r.guestAvg)}</td><td>${num(r.orders)}</td><td>${money(r.orderAvg)}</td><td${total ? ' class="hl"' : ''}>${fixed2(r.laborHours)}</td><td>${money(r.laborDollars)}</td><td>${pct(r.laborPct)}</td>`;
const shiftSection = s => `<section class="shift shift-${s.key}"><div class="shift-head"><h2>${esc(s.title)}</h2><span class="range">${esc(s.range)}</span></div>
  <div class="kpis"><div><span>Net Sales</span><b>${money(s.total.netSales)}</b></div><div><span>Guests</span><b>${num(s.total.guests)}</b></div><div><span>Orders</span><b>${num(s.total.orders)}</b></div><div><span>Labor $</span><b>${money(s.total.laborDollars)}</b></div><div><span>Labor %</span><b>${pct(s.total.laborPct)}</b></div></div>
  <div class="tw"><table><thead><tr><th>Hour</th><th>Net Sales</th><th>Guests</th><th>Guest Avg</th><th>Orders</th><th>Order Avg</th><th>Labor Hours</th><th>Labor Dollars</th><th>Labor %</th></tr></thead>
  <tbody>${s.rows.map(r => `<tr><th scope="row">${esc(r.hour)}</th>${cells(r)}</tr>`).join('')}</tbody><tfoot><tr><th scope="row">Total</th>${cells(s.total, true)}</tr></tfoot></table></div></section>`;
const reportBody = r => `<div class="report"><div class="report-meta"><div class="date">${esc(r.businessDate || 'Unknown date')}</div><div class="loc">${esc(r.location)}</div></div>
  ${r.warnings.length ? `<div class="warnings no-print">${r.warnings.map(w => `<p>⚠ ${esc(w)}</p>`).join('')}</div>` : ''}${r.shifts.map(shiftSection).join('')}</div>`;
const REPORT_CSS = `.report{font-family:"Segoe UI",Arial,sans-serif;color:#1d2433}.report-meta{margin-bottom:14px}.report-meta .date{font-size:18px;font-weight:600}.report-meta .loc{font-size:11px;color:#6b7280;margin-top:2px}
.warnings{background:#fff7e6;border:1px solid #f3c56b;border-radius:6px;padding:8px 12px;margin-bottom:14px;font-size:13px}.warnings p{margin:4px 0}
.shift{margin-bottom:22px;break-inside:avoid;page-break-inside:avoid}.shift-head{display:flex;align-items:baseline;gap:12px;border-bottom:3px solid var(--accent);padding-bottom:4px;margin-bottom:8px}
.shift-lunch{--accent:#d97706}.shift-dinner{--accent:#1e3a8a}.shift-head h2{margin:0;font-size:20px;letter-spacing:.04em;color:var(--accent)}.shift-head .range{font-size:15px;font-weight:600;color:#374151}
.kpis{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px}.kpis div{flex:1 1 110px;background:#f4f5f8;border-radius:6px;padding:6px 10px}.kpis span{display:block;font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:.04em}.kpis b{font-size:16px;font-variant-numeric:tabular-nums}
.tw{overflow-x:auto}.report table{width:100%;border-collapse:collapse;font-size:12.5px;font-variant-numeric:tabular-nums}.report th,.report td{padding:3px 8px;text-align:right;white-space:nowrap}.report th:first-child{text-align:left}
.report thead th{font-weight:600;border-bottom:1px solid #9ca3af;color:#374151}.report tbody th{font-weight:400}.report tbody tr:nth-child(even){background:#f8f9fb}.report tfoot th,.report tfoot td{font-weight:700;border-top:2px solid #1d2433}.report tfoot td.hl{color:#b45309}`;
const printable = r => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Lunch-Dinner Report ${esc(r.dateLabel)}</title><style>@page{size:letter;margin:.5in}body{margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}.no-print{display:none}.tw{overflow:visible}${REPORT_CSS}</style></head><body>${reportBody(r)}<div style="font:10px 'Segoe UI',Arial;color:#9ca3af;margin-top:8px">Source: ${esc(r.sourceFile)}</div></body></html>`;
function csv(r) {
  const q = v => `"${String(v).replace(/"/g, '""')}"`;
  const head = ['Hour', 'Net Sales', 'Guests', 'Guest Average', 'Orders', 'Order Average', 'Labor Hours', 'Labor Dollars', 'Labor Percent'];
  const line = (label, x) => [label, x.netSales.toFixed(2), x.guests, x.guestAvg.toFixed(2), x.orders, x.orderAvg.toFixed(2), x.laborHours.toFixed(2), x.laborDollars.toFixed(2), `${x.laborPct.toFixed(2)}%`].map(q).join(',');
  const out = [q(r.businessDate), ''];
  for (const s of r.shifts) { out.push(q(`${s.title} (${s.range})`), head.map(q).join(',')); s.rows.forEach(x => out.push(line(x.hour, x))); out.push(line('Total', s.total), ''); }
  return '\ufeff' + out.join('\r\n');
}
// A real PDF, drawn with jsPDF on a Letter page (one page per day).
async function pdfBlob(r) {
  const J = await jsPDF(), doc = new J({ unit: 'pt', format: 'letter' }), W = 612, M = 40;
  let y = M + 8;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(29, 36, 51); doc.text(r.businessDate || 'Unknown date', M, y);
  y += 14; doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(107, 114, 128); doc.text(doc.splitTextToSize(r.location || '', W - 2 * M), M, y);
  y += 18;
  const cols = [62, 66, 46, 58, 46, 58, 58, 66, 48], heads = ['Hour', 'Net Sales', 'Guests', 'Guest Avg', 'Orders', 'Order Avg', 'Labor Hrs', 'Labor $', 'Labor %'];
  const vals = x => [money(x.netSales), num(x.guests), money(x.guestAvg), num(x.orders), money(x.orderAvg), fixed2(x.laborHours), money(x.laborDollars), pct(x.laborPct)];
  const rowAt = (label, values, yy, bold) => { let x = M; doc.setFont('helvetica', bold ? 'bold' : 'normal'); [label, ...values].forEach((v, i) => { const w = cols[i]; if (i === 0) doc.text(String(v), x + 2, yy); else doc.text(String(v), x + w - 2, yy, { align: 'right' }); x += w; }); };
  for (const s of r.shifts) {
    const ac = s.key === 'lunch' ? [217, 119, 6] : [30, 58, 138];
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...ac); doc.text(s.title, M, y);
    doc.setFontSize(10.5); doc.setTextColor(55, 65, 81); doc.text(s.range, M + doc.getTextWidth(s.title) * 13 / 10.5 + 12, y);
    y += 5; doc.setDrawColor(...ac); doc.setLineWidth(2.2); doc.line(M, y, W - M, y); y += 15;
    const k = [['NET SALES', money(s.total.netSales)], ['GUESTS', num(s.total.guests)], ['ORDERS', num(s.total.orders)], ['LABOR $', money(s.total.laborDollars)], ['LABOR %', pct(s.total.laborPct)]];
    const kw = (W - 2 * M - 4 * 6) / 5;
    k.forEach(([a, b], i) => { const x = M + i * (kw + 6); doc.setFillColor(244, 245, 248); doc.roundedRect(x, y - 10, kw, 30, 4, 4, 'F'); doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(107, 114, 128); doc.text(a, x + 7, y); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(29, 36, 51); doc.text(b, x + 7, y + 13); });
    y += 36; doc.setFontSize(8.5); doc.setTextColor(55, 65, 81); rowAt(heads[0], heads.slice(1), y, true);
    y += 4; doc.setDrawColor(156, 163, 175); doc.setLineWidth(0.6); doc.line(M, y, W - M, y); y += 11;
    doc.setTextColor(29, 36, 51);
    s.rows.forEach((x, i) => { if (i % 2) { doc.setFillColor(248, 249, 251); doc.rect(M, y - 8.5, W - 2 * M, 12, 'F'); } rowAt(x.hour, vals(x), y, false); y += 12; });
    doc.setDrawColor(29, 36, 51); doc.setLineWidth(1.4); doc.line(M, y - 7, W - M, y - 7); y += 5; rowAt('Total', vals(s.total), y, true); y += 26;
  }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(156, 163, 175); doc.text(`Source: ${r.sourceFile}`, M, Math.min(y, 760));
  return doc.output('blob');
}

// ---------------- Page ----------------
const css = document.createElement('style');
css.textContent = `.lt{max-width:1040px;margin:0 auto;padding:20px 20px 56px}.lt h1{margin:8px 0 6px;font-size:clamp(26px,3.4vw,34px)}.lt .lead{margin:0 0 16px;color:#5a5e67}
.lt-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 10px}.lt-bar .grow{flex:1;min-width:0;color:#5a5e67;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.lt-bar .grow b{color:#1d2433}
.lt-bar button{min-height:40px!important;border-radius:10px!important}.lt-bar .pri{background:#C8102E!important;border-color:#C8102E!important;color:#fff!important}
.lt-tabs{display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px}.lt-tab{display:inline-flex!important;align-items:center;gap:8px;min-height:36px!important;padding:6px 8px 6px 12px!important;border-radius:9px!important;white-space:nowrap;font-variant-numeric:tabular-nums}
.lt-tab.on{background:#1d2433!important;border-color:#1d2433!important;color:#fff!important}.lt-tab .x{display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;font-size:15px;line-height:1;opacity:.7}.lt-tab .x:hover{opacity:1;background:rgba(127,127,127,.25)}
.lt-drop{border:2px dashed #b9bdc6;border-radius:14px;padding:48px 24px;text-align:center;background:#fff}.lt-drop.over{border-color:#C8102E;background:#fff5f6}.lt-drop h2{margin:0 0 6px;font-size:21px}.lt-drop p{color:#5a5e67;margin:6px 0 16px}
.lt-page{background:#fff;border:1px solid #e3e4e9;border-radius:12px;padding:22px 24px}.lt-err{background:#fdecec;border:1px solid #f2a7a7;color:#8a1c1c;border-radius:8px;padding:10px 14px;margin:0 0 10px}.lt-loading{color:#6b7280;padding:40px;text-align:center}
${REPORT_CSS.replace(/(^|\})\s*\./g, '$1 .lt-page .')}`;
document.head.appendChild(css);

const T = { tabs: [], active: null, error: '' };
let uid = 1, dlNs;
const downloads = () => dlNs ||= (window.claude?.use ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null));
const activeTab = () => T.tabs.find(t => t.id === T.active) || null;
function draw() {
  if (mode !== 'labor-tool') return;
  const app = document.getElementById('app'); if (!app) return;
  const a = activeTab(), ready = a && a.report;
  app.innerHTML = `<div class="lt"><button type="button" class="quiet" data-lt="home">← Home</button><div class="eyebrow">Tools</div><h1>Labor Tool</h1>
    <p class="lead">Drop "Sales and Labor Report by Hour" PDFs. Each day opens in its own tab, split into <b>Lunch (6 AM – 3 PM)</b> and <b>Dinner (4 PM – 2 AM)</b> and checked against the PDF's Total row.</p>
    <div class="lt-bar"><div class="grow">${a ? `<b>${esc(a.report ? a.report.businessDate : 'Reading…')}</b> · ${esc(a.name)}` : 'No report open'}</div>
      <button type="button" class="pri" data-lt="open">Open PDFs…</button><button type="button" data-lt="pdf" ${ready ? '' : 'disabled'}>Save as PDF</button><button type="button" data-lt="csv" ${ready ? '' : 'disabled'}>Save for Excel</button><button type="button" data-lt="print" ${ready ? '' : 'disabled'}>Print</button></div>
    ${T.error ? `<div class="lt-err" role="alert">${esc(T.error)}</div>` : ''}
    ${T.tabs.length ? `<div class="lt-tabs" role="tablist">${T.tabs.map(t => `<button type="button" role="tab" aria-selected="${t.id === T.active}" class="lt-tab${t.id === T.active ? ' on' : ''}" data-lt="tab" data-id="${t.id}" title="${esc(t.name)}">${t.report ? esc(t.report.dateLabel) : t.error ? 'Couldn’t read' : 'Reading…'}<span class="x" data-lt="close" data-id="${t.id}" role="button" aria-label="Close ${esc(t.name)}">×</span></button>`).join('')}</div>` : ''}
    ${!a ? `<div class="lt-drop" id="lt-drop"><h2>Drop sales PDFs here</h2><p>Use "Sales and Labor Report by Hour" PDFs from Brink. Several at once is fine.</p><button type="button" class="pri" data-lt="open">Choose PDFs</button></div>`
      : `<div class="lt-page">${a.report ? reportBody(a.report) : a.error ? `<div class="lt-err">${esc(a.error)}</div>` : '<div class="lt-loading">Reading PDF…</div>'}</div>`}
    <input type="file" id="lt-file" accept="application/pdf,.pdf" multiple hidden></div>`;
}
async function openFiles(files) {
  const list = [...files].filter(f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
  if (!list.length) { T.error = 'Those aren’t PDFs. Use the "Sales and Labor Report by Hour" PDF.'; draw(); return; }
  T.error = '';
  for (const f of list) {
    const tab = { id: uid++, name: f.name, report: null, error: '' };
    T.tabs.push(tab); T.active = tab.id; draw();
    try { tab.report = await convert(f); }
    catch (e) { tab.error = `${f.name}: ${e?.message || e}`; }
    draw();
  }
  T.tabs.sort((x, y) => String(x.report?.isoDate || '9').localeCompare(String(y.report?.isoDate || '9')));
  draw();
}
async function save(blob, name) {
  const dl = await downloads();
  if (dl) { await dl.save({ filename: name, data: blob }); toast?.(`Saved ${name}`); return; }
  const url = URL.createObjectURL(blob), link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function printReport(r) {
  const f = document.createElement('iframe');
  Object.assign(f.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
  f.srcdoc = printable(r);
  f.onload = () => {
    try { f.contentWindow.focus(); f.contentWindow.print(); }
    catch { toast?.('Printing is blocked here. Use Save as PDF, then print that.'); }
    setTimeout(() => f.remove(), 60000);
  };
  document.body.appendChild(f);
}
document.addEventListener('click', async e => {
  const b = e.target.closest?.('[data-lt]'); if (!b || !b.closest('#app')) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const act = b.dataset.lt, a = activeTab(), base = a?.report ? `Lunch-Dinner Report ${a.report.isoDate || a.report.dateLabel.replace(/\//g, '-')}` : '';
  try {
    if (act === 'home') return navigate('home');
    if (act === 'open') return document.getElementById('lt-file')?.click();
    if (act === 'close') { const id = +b.dataset.id, i = T.tabs.findIndex(t => t.id === id); if (i >= 0) T.tabs.splice(i, 1); if (T.active === id) T.active = T.tabs[Math.min(i, T.tabs.length - 1)]?.id ?? null; return draw(); }
    if (act === 'tab') { T.active = +b.dataset.id; return draw(); }
    if (!a?.report) return;
    if (act === 'csv') await save(new Blob([csv(a.report)], { type: 'text/csv' }), base + '.csv');
    if (act === 'pdf') { b.disabled = true; b.textContent = 'Saving…'; await save(await pdfBlob(a.report), base + '.pdf'); draw(); }
    if (act === 'print') printReport(a.report);
  } catch (err) { if (err?.code !== 'declined') { T.error = err?.message || String(err); draw(); } }
}, true);
document.addEventListener('change', e => { if (e.target.id === 'lt-file' && e.target.files?.length) openFiles(e.target.files); });
for (const ev of ['dragenter', 'dragover']) document.addEventListener(ev, e => { if (mode !== 'labor-tool' || !e.dataTransfer?.types?.includes('Files')) return; e.preventDefault(); document.getElementById('lt-drop')?.classList.add('over'); });
document.addEventListener('dragleave', e => { if (mode === 'labor-tool' && !e.relatedTarget) document.getElementById('lt-drop')?.classList.remove('over'); });
document.addEventListener('drop', e => { if (mode !== 'labor-tool' || !e.dataTransfer?.files?.length) return; e.preventDefault(); openFiles(e.dataTransfer.files); });

window.BBX_PAGES?.push({ go: 'labor-tool', label: 'Labor Tool', note: 'Split Sales and Labor by Hour PDFs into Lunch and Dinner reports' });
const baseRender = render;
render = async function () { const r = await baseRender.apply(this, arguments); if (mode === 'labor-tool') draw(); return r; };
window.LaborTool = { convertFile: convert, csv, pdfBlob };
})();
