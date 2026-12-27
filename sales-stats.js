/* Sales/Labor Statistics page, and the small "last year" line above each day on the scheduling board.
   The numbers are worked out in src/sales.cjs; this file draws them (inline SVG, no libraries) and sends settings. */
let SL = null;            // last reply from salesState
let slImport = null;      // an import waiting for "Import"
let SALES_LY = null;      // { days: { iso: sales } } for the board's last-year line

const slMoney = n => n == null ? '—' : '$' + Math.round(n).toLocaleString('en-US');
const slMoney2 = n => n == null ? '—' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const slK = n => n == null ? '—' : n >= 1000 ? '$' + (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : '$' + Math.round(n);
const slPct = (n, signed = true) => n == null ? '—' : Math.abs(n) < 0.0005 ? '0%' : (signed && n > 0 ? '+' : '') + (Math.abs(n) < 0.1 ? (n * 100).toFixed(1) : Math.round(n * 100)) + '%';
const slHour = h => h == null ? '—' : `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
const slHourRange = h => h == null ? '—' : `${slHour(h)}–${slHour((h + 1) % 24)}`;
const slDate = d => new Date(d + 'T12:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const slShort = d => new Date(d + 'T12:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const slItem = it => it.name ? `${esc(it.name)} <small>#${esc(it.code)}</small>` : `Item #${esc(it.code)}`;
// Sequential red ramp, one hue light → dark: pale = slow, deep red = busy. Text flips to white on the darker half.
const SL_RAMP = ['#fdeae7', '#f9c9c2', '#f2a097', '#e6705f', '#d1443a', '#a82820', '#7a1a14'];
const slCell = t => SL_RAMP[Math.max(0, Math.min(SL_RAMP.length - 1, Math.round(t * (SL_RAMP.length - 1))))];
const slInk = t => Math.round(t * (SL_RAMP.length - 1)) >= 4 ? '#ffffff' : '#2b0a07';

// Planned hours per day of the board week, from the Shift Needs (count × length).
function slPlanned() {
  try { return Array.from({ length: 7 }, (_, i) => { const day = plus(week, i); return weekNeeds().filter(n => n.date === day).reduce((s, n) => s + (H.needs[n.id] || 0) * n.count, 0); }); }
  catch { return []; }
}

// ---------- Board: last year's sales above each day (an accessory, kept small) ----------
async function loadSalesDaily() { try { SALES_LY = await call('salesDaily'); paintSalesLy(); } catch { /* optional */ } }
function salesLyText(day) {
  if (!SALES_LY?.days) return '';
  const ly = plus(day, -364), v = SALES_LY.days[ly];
  const keys = Object.keys(SALES_LY.days); if (!keys.length) return '';
  if (v != null) return `LY ${slMoney(v)}`;
  const first = keys.reduce((a, b) => a < b ? a : b), last = keys.reduce((a, b) => a > b ? a : b);
  return ly >= first && ly <= last ? 'LY closed' : '';
}
function salesLyTitle(day) { const ly = plus(day, -364); return `Last year: ${slDate(ly)} (same weekday, 52 weeks earlier)`; }
function salesLyHtml(day) { if (!SALES_LY?.days || !Object.keys(SALES_LY.days).length) return ''; const t = salesLyText(day); return `<div class="ly-sales" data-ly="${day}" title="${esc(salesLyTitle(day))}">${esc(t)}</div>`; }
function paintSalesLy() {
  const lines = document.querySelectorAll('.ly-sales[data-ly]');
  if (!lines.length && mode === 'schedule' && document.querySelector('.board .day') && SALES_LY?.days && Object.keys(SALES_LY.days).length) { render(); return; }
  lines.forEach(el => { el.textContent = salesLyText(el.dataset.ly); });
}

// ---------- Charts (inline SVG; presentation attributes only, so the page's content policy is respected) ----------
function svgBox(w, h, body, label) { return `<svg class="sl-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}" preserveAspectRatio="xMidYMid meet">${body}</svg>`; }
function niceMax(v) { const p = 10 ** Math.floor(Math.log10(v || 1)); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }

// Weekday chart: average bar, with the 10th–90th percentile range and the median tick drawn over it.
function weekdayChart(wd) {
  const W = 720, Hh = 250, L = 52, B = 30, T = 14, R = 10, max = niceMax(Math.max(...wd.map(d => d.p90 || 0)) * 1.05);
  const y = v => T + (Hh - T - B) * (1 - v / max), bw = (W - L - R) / 7;
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = max * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="sl-grid"/><text x="${L - 8}" y="${y(v) + 4}" class="sl-axis" text-anchor="end">${slK(v)}</text>`; }
  const best = Math.max(...wd.map(d => d.mean || 0));
  wd.forEach((d, i) => {
    if (!d.n) return;
    const cx = L + bw * i + bw / 2, w = Math.min(46, bw * 0.5);
    g += `<g class="sl-hit"><title>${d.day}: average ${slMoney(d.mean)}, median ${slMoney(d.median)}, typical range ${slMoney(d.p10)}–${slMoney(d.p90)} (${d.n} days)</title>
      <rect x="${cx - bw / 2}" y="${T}" width="${bw}" height="${Hh - T - B}" fill="transparent"/>
      <path d="M${cx - w / 2},${y(0)} V${y(d.mean) + 4} a4,4 0 0 1 4,-4 H${cx + w / 2 - 4} a4,4 0 0 1 4,4 V${y(0)} Z" class="${d.mean === best ? 'sl-bar-top' : 'sl-bar'}"/>
      <line x1="${cx}" x2="${cx}" y1="${y(d.p90)}" y2="${y(d.p10)}" class="sl-whisker"/>
      <line x1="${cx - 8}" x2="${cx + 8}" y1="${y(d.p90)}" y2="${y(d.p90)}" class="sl-whisker"/><line x1="${cx - 8}" x2="${cx + 8}" y1="${y(d.p10)}" y2="${y(d.p10)}" class="sl-whisker"/>
      <circle cx="${cx}" cy="${y(d.median)}" r="4" class="sl-median"/>
      <text x="${cx}" y="${Hh - 10}" class="sl-axis" text-anchor="middle">${d.day.slice(0, 3)}</text></g>`;
  });
  return svgBox(W, Hh, g, 'Average sales by weekday with typical range');
}

// Weekly totals over time with a 4-week moving average.
function trendChart(weeks, trend) {
  const pts = weeks.filter(w => w.days === 7);
  if (pts.length < 3) return '<p class="subtle">Not enough full weeks yet.</p>';
  const W = 720, Hh = 230, L = 56, B = 28, T = 12, R = 12;
  const vals = pts.map(w => w.total), lo = Math.floor(Math.min(...vals) * 0.9 / 5000) * 5000, hi = niceMax(Math.max(...vals) * 1.05);
  const x = i => L + (W - L - R) * (i / (pts.length - 1)), y = v => T + (Hh - T - B) * (1 - (v - lo) / (hi - lo));
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="sl-grid"/><text x="${L - 8}" y="${y(v) + 4}" class="sl-axis" text-anchor="end">${slK(v)}</text>`; }
  let lastMonth = '', lastX = -99;
  pts.forEach((w, i) => { const m = w.start.slice(0, 7); if (m !== lastMonth && x(i) - lastX > 34) { lastMonth = m; lastX = x(i); g += `<text x="${x(i)}" y="${Hh - 8}" class="sl-axis" text-anchor="middle">${new Date(w.start + 'T12:00Z').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}</text>`; } });
  g += `<polyline points="${pts.map((w, i) => `${x(i)},${y(w.total)}`).join(' ')}" class="sl-line-raw"/>`;
  const ma = pts.map((w, i) => w.ma4 == null ? null : `${x(i)},${y(w.ma4)}`).filter(Boolean);
  g += `<polyline points="${ma.join(' ')}" class="sl-line"/>`;
  pts.forEach((w, i) => { g += `<g class="sl-hit"><title>Week of ${slShort(w.start)}: ${slMoney(w.total)}${w.ma4 ? ` · 4-week average ${slMoney(w.ma4)}` : ''}</title><rect x="${x(i) - (W - L - R) / pts.length / 2}" y="${T}" width="${(W - L - R) / pts.length}" height="${Hh - T - B}" fill="transparent"/><circle cx="${x(i)}" cy="${y(w.total)}" r="2.5" class="sl-dot"/></g>`; });
  return svgBox(W, Hh, g, 'Weekly sales over the year');
}

// Histogram of daily sales.
function histogram(bins) {
  const W = 720, Hh = 190, L = 40, B = 30, T = 10, R = 10, max = Math.max(...bins.map(b => b.count)) || 1;
  const bw = (W - L - R) / bins.length; let g = '';
  bins.forEach((b, i) => { const h = (Hh - T - B) * b.count / max, x = L + i * bw + 1, w = Math.max(2, bw - 2);
    g += `<g class="sl-hit"><title>${slMoney(b.from)}–${slMoney(b.to)}: ${b.count} day${b.count === 1 ? '' : 's'}</title><rect x="${L + i * bw}" y="${T}" width="${bw}" height="${Hh - T - B}" fill="transparent"/>${b.count ? `<path d="M${x},${Hh - B} V${Hh - B - h + Math.min(4, h)} a${Math.min(4, h)},${Math.min(4, h)} 0 0 1 ${Math.min(4, h)},${-Math.min(4, h)} H${x + w - Math.min(4, h)} a${Math.min(4, h)},${Math.min(4, h)} 0 0 1 ${Math.min(4, h)},${Math.min(4, h)} V${Hh - B} Z" class="sl-bar"/>` : ''}</g>`;
    if (i % Math.ceil(bins.length / 8) === 0) g += `<text x="${L + i * bw}" y="${Hh - 10}" class="sl-axis" text-anchor="middle">${slK(b.from)}</text>`; });
  g += `<line x1="${L}" x2="${W - R}" y1="${Hh - B}" y2="${Hh - B}" class="sl-grid"/>`;
  return svgBox(W, Hh, g, 'How many days landed in each sales range');
}

// Heat table: rows × columns of values, coloured on one red ramp. A legend strip follows.
function heatTable({ rows, cols, value, label, fmtv, mark, corner }) {
  const all = rows.flatMap(r => cols.map(c => value(r, c))).filter(v => v != null);
  const lo = Math.min(...all), hi = Math.max(...all);
  const t = v => hi > lo ? (v - lo) / (hi - lo) : 0.5;
  const body = rows.map(r => `<tr><th scope="row">${esc(label(r))}</th>${cols.map(c => { const v = value(r, c); if (v == null) return '<td class="sl-heat-empty">·</td>'; const k = t(v); return `<td class="sl-heat${mark?.(r, c) ? ' sl-heat-mark' : ''}" data-bg="${slCell(k)}" data-fg="${slInk(k)}" title="${esc(label(r))} · ${esc(c.label)}: ${esc(fmtv(v))}">${esc(fmtv(v))}</td>`; }).join('')}</tr>`).join('');
  return `<div class="grid-wrap"><table class="sl-heatmap"><thead><tr><th>${esc(corner || '')}</th>${cols.map(c => `<th>${esc(c.short || c.label)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>
    <div class="sl-legend"><span>${esc(fmtv(lo))}</span><span class="sl-legend-ramp">${SL_RAMP.map(c => `<i data-bg="${c}"></i>`).join('')}</span><span>${esc(fmtv(hi))}</span><span class="subtle">Outlined: busiest in the row</span></div>`;
}

// ---------- The page ----------
async function salesPage() {
  try { SL = await call('salesState', { week, planned: slPlanned() }); }
  catch (e) { $('#app').innerHTML = `<div class="profile"><p class="form-error" role="alert">${esc(e.message)}</p></div>`; return; }
  if (mode !== 'sales') return;
  const head = `<div class="row between"><div><div class="eyebrow">Sales / Labor Statistics</div><h1>Know the rush before it arrives.</h1><p class="muted">Every day of sales, broken down by weekday, month, item and (with an hourly report) hour, and turned into labor hours. Kept on ${MOBILE ? 'this device' : 'this computer'}.</p></div>
    <div class="row"><button class="primary" data-action="sl-import">⇪ Import sales</button></div></div>`;
  if (!SL.hasData) {
    $('#app').innerHTML = `<div class="profile sales">${head}<div class="empty sh-empty"><strong>No sales yet.</strong><br>Import the ChefTec item sales export (the .txt file with one line per item per day). An hourly sales report can be added afterwards for busiest-hour statistics.<div class="row sh-empty-actions"><button class="primary" data-action="sl-import">⇪ Import sales</button></div></div></div>`;
    return;
  }
  const st = SL.stats, wd = SL.weekdays, hr = SL.hourly, lab = SL.labor;
  const busiest = wd.find(d => d.day === SL.busiestDay), slowest = wd.find(d => d.day === SL.slowestDay);

  const kpis = `<div class="metrics sl-metrics">
    <div class="metric"><strong>${slMoney(st.total)}</strong><span>Sales · ${st.open} open days</span></div>
    <div class="metric"><strong>${slMoney(st.mean)}</strong><span>Average day · median ${slMoney(st.median)}</span></div>
    <div class="metric"><strong>${slMoney(st.avgWeek)}</strong><span>Average full week</span></div>
    <div class="metric"><strong>±${slMoney(st.sd)}</strong><span>Day-to-day spread (σ) · CV ${slPct(st.cv, false)}</span></div>
    <div class="metric"><strong>${esc(SL.busiestDay)}</strong><span>Busiest day · ${slMoney(busiest.mean)} avg</span></div>
    <div class="metric"><strong>${esc(SL.slowestDay)}</strong><span>Slowest day · ${slMoney(slowest.mean)} avg</span></div>
    <div class="metric"><strong>${slPct(st.weekendShare, false)}</strong><span>Of the week is Fri–Sun</span></div>
    <div class="metric"><strong>${lab.hoursPerYear.toLocaleString('en-US')} h</strong><span>Yearly hours at ${slMoney(lab.splh)}/labor hour</span></div></div>`;

  const notes = [];
  if (SL.partial) notes.push(`${slDate(SL.partial.date)} is left out: only ${slMoney(SL.partial.sales)} was in the export, so it looks like the file was saved part-way through that day.`);
  if (SL.short.length) notes.push(`${SL.short.map(s => `${slDate(s.date)} (${slMoney(s.sales)})`).join(', ')} ${SL.short.length === 1 ? 'is' : 'are'} far below a normal day (a holiday, an early close or a register problem) and left out of the averages.`);
  if (st.closed.length) notes.push(`No sales on ${st.closed.map(slShort).join(', ')} (closed or missing from the export).`);
  const notesHtml = notes.length ? `<div class="notice"><strong>About this data</strong><ul>${notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>` : '';

  // Busiest hour by busiest day.
  let hourHtml;
  if (hr.hasData) {
    const hours = hr.open.length ? Array.from({ length: Math.max(...hr.open) - Math.min(...hr.open) + 1 }, (_, i) => Math.min(...hr.open) + i) : [];
    const peakOf = w => hr.perDay[w].peakHour;
    const order = [...hr.perDay].map((d, i) => ({ ...d, i })).sort((a, b) => b.total - a.total);
    hourHtml = `<section class="panel"><h2>Busiest hour of each day</h2>
      <div class="sl-callout"><span class="sl-big">${esc(hr.busiestDay)} ${esc(slHourRange(hr.busiestHourOfBusiestDay))}</span><span class="muted">The busiest hour of the busiest day, averaging ${slMoney(hr.perDay[WEEKDAYS_SL.indexOf(hr.busiestDay)].peakSales)} (${hr.days} days of hourly data, ${slShort(hr.from)} – ${slShort(hr.to)}).</span></div>
      <div class="grid-wrap"><table class="sh-table"><thead><tr><th>Day (busiest first)</th><th>Peak hour</th><th>Peak hour sales</th><th>Share of the day</th><th>People needed at peak</th></tr></thead><tbody>${order.map(d => `<tr><td>${esc(d.day)}</td><td><strong>${esc(slHourRange(d.peakHour))}</strong></td><td>${slMoney(d.peakSales)}</td><td>${slPct(d.peakShare, false)}</td><td>${d.peakHour == null ? '—' : hr.needed[d.i][d.peakHour]}</td></tr>`).join('')}</tbody></table></div>
      <h3 class="sl-sub">Average sales by hour and weekday</h3>
      ${heatTable({ rows: WEEKDAYS_SL.map((d, i) => i), cols: hours.map(h => ({ h, label: slHourRange(h), short: slHour(h).replace(' ', '') })), value: (w, c) => hr.avg[w][c.h], label: w => WEEKDAYS_SL[w].slice(0, 3), fmtv: v => slK(v), mark: (w, c) => peakOf(w) === c.h, corner: 'Avg $' })}
      <h3 class="sl-sub">People needed each hour at ${slMoney(SL.settings.splh)} per labor hour (never below ${hr.minCrew})</h3>
      ${heatTable({ rows: WEEKDAYS_SL.map((d, i) => i), cols: hours.map(h => ({ h, label: slHourRange(h), short: slHour(h).replace(' ', '') })), value: (w, c) => hr.needed[w][c.h], label: w => WEEKDAYS_SL[w].slice(0, 3), fmtv: v => String(v), mark: (w, c) => peakOf(w) === c.h, corner: 'People' })}
      <div class="sl-two"><div><h3 class="sl-sub">Ten busiest hours of the week</h3><ol class="sl-list">${hr.topSlots.map(s => `<li><strong>${esc(s.day.slice(0, 3))} ${esc(slHourRange(s.hour))}</strong> ${slMoney(s.sales)}</li>`).join('')}</ol></div>
      <div><h3 class="sl-sub">Ten slowest open hours</h3><ol class="sl-list">${hr.slowSlots.map(s => `<li><strong>${esc(s.day.slice(0, 3))} ${esc(slHourRange(s.hour))}</strong> ${slMoney(s.sales)}</li>`).join('')}</ol></div></div>
      <p class="subtle">Hourly data from ${hr.days} days. <button class="link" data-action="sl-clear-hourly">Remove hourly data</button></p></section>`;
  } else {
    hourHtml = `<section class="panel"><h2>Busiest hour of each day</h2><p class="notice">The ChefTec item export has <strong>no time of day</strong> in it (only a date, item, quantity and price per line), so busiest hours cannot be worked out from it, and nothing here is guessed. Import an <strong>hourly sales report</strong> (from the POS or NetChef: a CSV or Excel file with a date, an hour and sales, or one column per hour) and this section fills in with the busiest hour of every weekday, a weekday × hour heat map, people needed per hour and the dead hours to cut.</p><button data-action="sl-import">⇪ Import an hourly sales report</button></section>`;
  }

  const wdRows = wd.map(d => `<tr class="${d.day === SL.busiestDay ? 'sl-top' : ''}"><td><strong>${d.rank}</strong></td><td>${esc(d.day)}</td><td>${slMoney(d.mean)} <small>±${slMoney(d.ci95)}</small></td><td>${slMoney(d.median)}</td><td>${slMoney(d.p10)} – ${slMoney(d.p90)}</td><td>${slMoney(d.min)} / ${slMoney(d.max)}</td><td>${d.index == null ? '—' : d.index.toFixed(2) + '×'}</td><td>${slPct(d.share, false)}</td><td>${slPct(d.cv, false)}</td><td>${d.n}</td></tr>`).join('');
  const weekdayHtml = `<section class="panel"><h2>Busiest days of the week</h2>${weekdayChart(wd)}
    <p class="subtle">Bars are the average; the dot is the median; the whisker runs from the 10th to the 90th percentile (8 days in 10 land inside it). Hover a day for the numbers.</p>
    <div class="grid-wrap"><table class="sh-table sl-num"><thead><tr><th>Rank</th><th>Day</th><th>Average ±95% CI</th><th>Median</th><th>Typical range (P10–P90)</th><th>Low / high</th><th>Index</th><th>Share of week</th><th>Variability (CV)</th><th>Days</th></tr></thead><tbody>${wdRows}</tbody></table></div>
    <p class="subtle">Index: the day against an average day (1.20× = 20% busier). ±95% CI: how sure the average is. Variability: the typical swing around that day's average; a low number means the day is predictable and can be scheduled tight.</p></section>`;

  const months = SL.months;
  const monthHtml = `<section class="panel"><h2>Busiest day of each month</h2>
    ${heatTable({ rows: months, cols: WEEKDAYS_SL.map((d, i) => ({ i, label: d, short: d.slice(0, 3) })), value: (m, c) => m.grid[c.i], label: m => m.label + (m.complete ? '' : ' *'), fmtv: v => slK(v), mark: (m, c) => m.busiest === WEEKDAYS_SL[c.i], corner: 'Avg day' })}
    <div class="grid-wrap"><table class="sh-table sl-num"><thead><tr><th>Month</th><th>Sales</th><th>Avg day</th><th>vs year</th><th>Busiest day</th><th>Open days</th></tr></thead><tbody>${months.map(m => `<tr class="${m.complete ? '' : 'sh-dim'}"><td>${esc(m.label)}${m.complete ? '' : ' <small>part</small>'}</td><td>${slMoney(m.total)}</td><td>${slMoney(m.mean)}</td><td class="${m.index >= 1 ? 'good' : 'bad'}">${slPct(m.index - 1)}</td><td>${esc(m.busiest || '—')}</td><td>${m.days}</td></tr>`).join('')}</tbody></table></div>
    <p class="subtle">* Part month (the export starts or ends inside it).${SL.bestMonth && SL.worstMonth ? ` Best full month: ${esc(SL.bestMonth.label)} (${slMoney(SL.bestMonth.mean)} a day). Slowest: ${esc(SL.worstMonth.label)} (${slMoney(SL.worstMonth.mean)} a day), ${slPct(SL.worstMonth.mean / SL.bestMonth.mean - 1)} against the best.` : ''}</p></section>`;

  const tr = SL.trend, mo = SL.momentum, yoy = SL.yoy;
  const trendHtml = `<section class="panel"><h2>Trend</h2>${trendChart(SL.weeks, tr)}<p class="subtle">Thin line: each full week. Thick line: 4-week moving average.</p>
    <div class="sl-cards">
      ${tr ? `<div class="sl-card"><span>Trend through the year</span><strong class="${tr.perWeek >= 0 ? 'good' : 'bad'}">${tr.perWeek >= 0 ? '+' : '−'}${slMoney(Math.abs(tr.perWeek))}/wk</strong><small>${slPct(tr.pctPerMonth)} a month · R² ${tr.r2.toFixed(2)} (${tr.strength} fit, ${tr.weeks} full weeks)</small></div>` : ''}
      ${mo ? `<div class="sl-card"><span>Last 4 weeks vs the 4 before</span><strong class="${mo.change >= 0 ? 'good' : 'bad'}">${slPct(mo.change)}</strong><small>${slMoney(mo.recent)} vs ${slMoney(mo.prior)} a day</small></div>` : ''}
      ${yoy ? `<div class="sl-card"><span>Same days last year</span><strong class="${yoy.change >= 0 ? 'good' : 'bad'}">${slPct(yoy.change)}</strong><small>${yoy.days} matched days</small></div>` : '<div class="sl-card"><span>Same days last year</span><strong>—</strong><small>Needs more than a year of history</small></div>'}
      ${SL.mix.priceIndex != null ? `<div class="sl-card"><span>Menu price change</span><strong>${slPct(SL.mix.priceIndex)}</strong><small>Same items, first 60 vs last 60 days</small></div><div class="sl-card"><span>Items sold per day</span><strong class="${SL.mix.unitsChange >= 0 ? 'good' : 'bad'}">${slPct(SL.mix.unitsChange)}</strong><small>Volume, same windows (sales ${slPct(SL.mix.salesChange)})</small></div>` : ''}
    </div>${SL.mix.priceIndex != null ? `<p class="subtle">Price and volume are split apart: sales ${slPct(SL.mix.salesChange)} = prices ${slPct(SL.mix.priceIndex)} and volume ${slPct(SL.mix.unitsChange)} (roughly). Labor follows volume, not price, so ${SL.mix.unitsChange < 0 ? 'fewer items through the line means fewer hours are needed even if sales look steady' : 'more items through the line needs more hands even if prices did not change'}.</p>` : ''}</section>`;

  // Labor.
  const opp = lab.opportunities;
  const settings = `<form id="sl-settings-form" class="sl-settings"><label>Sales per labor hour target ($)<input name="splh" type="number" min="10" max="1000" step="0.5" value="${SL.settings.splh}"></label><label>Average hourly wage ($)<input name="wage" type="number" min="1" max="200" step="0.25" value="${SL.settings.wage}"></label><label>Minimum crew on the floor<input name="minCrew" type="number" min="1" max="10" step="1" value="${SL.settings.minCrew}"></label><button class="quiet">Recalculate</button></form>${hoursWeek()?.productivity ? `<p class="subtle">The allocated-hours site expects about ${slMoney2(hoursWeek().productivity)} per labor hour this week. <button class="link" data-action="sl-use-alloc">Use it</button></p>` : ''}`;
  const oppHtml = opp.length ? `<div class="sl-opps">${opp.map((o, i) => `<div class="sl-opp"><div class="sl-opp-n">${i + 1}</div><div><h3>${esc(o.title)}</h3><p class="sl-opp-save"><strong>${o.hoursPerYear.toLocaleString('en-US')} h</strong> a year · about <strong>${slMoney(o.dollarsPerYear)}</strong>${o.perWeek ? ` · ${o.perWeek} h this week` : ''}</p><p>${esc(o.detail)}</p><p class="muted">→ ${esc(o.action)}</p></div></div>`).join('')}</div><p class="subtle">These are different views of the same hours and overlap, so don't add them together. Hours = sales ÷ ${slMoney(lab.splh)} per labor hour; dollars = hours × ${slMoney2(lab.wage)}.</p>` : '<p class="muted">Nothing stands out with these settings.</p>';
  const deadHtml = hr.hasData && hr.dead.length ? `<h3 class="sl-sub">Dead hours: can't pay for ${hr.minCrew} people at ${slMoney(SL.settings.splh)}/h (under ${slMoney(hr.floor)} an hour)</h3><p class="muted">${hr.dead.map(s => `${esc(s.day.slice(0, 3))} ${esc(slHourRange(s.hour))} (${slMoney(s.sales)})`).join(' · ')}</p><p class="subtle">Keep these hours at the minimum crew: stagger start times so nobody extra is on during them. ${hr.deadHoursPerWeek} such hour${hr.deadHoursPerWeek === 1 ? '' : 's'} a week.</p>` : '';
  const planRows = lab.plan.map(p => `<tr><td>${esc(p.day)}</td><td>${slMoney(p.median)}</td><td><strong>${p.hoursMedian ?? '—'} h</strong></td><td>${p.hoursP25 ?? '—'} – ${p.hoursP75 ?? '—'} h</td><td>${p.hoursP90 ?? '—'} h</td><td>${p.buffer ?? '—'} h</td><td>${slPct(p.cv, false)}</td></tr>`).join('');
  const weekRows = lab.week ? lab.week.map((d, i) => `<tr><td>${esc(DAYS[i])} <small>${esc(slShort(d.date))}</small></td><td>${d.lySales == null ? '<small>no data</small>' : slMoney(d.lySales)} <small>${esc(slShort(d.lyDate))}</small></td><td>${slMoney(d.typical)}</td><td>${(() => { const p = hoursWeek()?.days?.[i]?.sales; return p != null ? slMoney(p) : '—'; })()}</td><td>${d.suggested == null ? '—' : d.suggested + ' h'}</td><td>${d.planned ? fmt(d.planned) + ' h' : '<small>none yet</small>'}</td><td class="${d.diff == null ? '' : d.diff > 2 ? 'bad' : d.diff < -2 ? 'warn' : 'good'}">${d.diff == null ? '—' : (d.diff > 0 ? '+' : '') + d.diff + ' h'}</td></tr>`).join('') : '';
  const laborHtml = `<section class="panel"><h2>Biggest opportunities to save labor</h2>${settings}${oppHtml}${deadHtml}
    <h3 class="sl-sub">Labor hours each weekday should carry</h3><div class="grid-wrap"><table class="sh-table sl-num"><thead><tr><th>Day</th><th>Median sales</th><th>Hours for a normal day</th><th>Slow – busy (P25–P75)</th><th>Hours for a big day (P90)</th><th>On-call cover</th><th>Variability</th></tr></thead><tbody>${planRows}</tbody></table></div>
    <p class="subtle">Write each day to its normal-day hours and keep the on-call cover (the gap up to a big day) as a call-in or an early cut instead of scheduling it every week. Days with high variability are the ones to cover this way.</p>
    ${lab.week ? `<h3 class="sl-sub">The week on the board (${esc(slShort(week))}) against last year</h3><div class="grid-wrap"><table class="sh-table sl-num"><thead><tr><th>Day</th><th>Last year</th><th>Normal for the weekday</th><th>Projected (hours site)</th><th>Hours LY supports</th><th>Planned in Shift Needs</th><th>Difference</th></tr></thead><tbody>${weekRows}</tbody></table></div><p class="subtle">Last year = the same weekday 52 weeks earlier. Change the week on the Scheduling board to compare another week.</p>` : ''}</section>`;

  const fc = SL.forecast, best = fc[fc.best];
  const forecastHtml = best ? `<section class="panel"><h2>How predictable are sales?</h2><div class="sl-cards">
      <div class="sl-card"><span>Forecast with the 4-week weekday average</span><strong>${fc.avg4 ? slPct(1 - fc.avg4.mape, false) : '—'}</strong><small>accurate · within ±10% on ${fc.avg4 ? slPct(fc.avg4.within10, false) : '—'} of days</small></div>
      <div class="sl-card"><span>Forecast with the same day last week</span><strong>${fc.lastWeek ? slPct(1 - fc.lastWeek.mape, false) : '—'}</strong><small>accurate · within ±10% on ${fc.lastWeek ? slPct(fc.lastWeek.within10, false) : '—'} of days</small></div>
      <div class="sl-card"><span>Typical miss of the better method</span><strong>±${slMoney(fc.typicalMiss)}</strong><small>about ±${fc.typicalMissHours} labor hours a day</small></div></div>
      <p class="subtle">Tested on every day of the year: each day was "predicted" from the days before it and compared with what really happened. ${fc.best === 'avg4' ? 'Averaging the last four of the same weekday beats copying last week' : 'Copying the same day last week beats a 4-week average'}, so use that when writing a schedule.</p></section>` : '';

  const dayRow = d => `<tr><td>${esc(slDate(d.date))}</td><td>${slMoney(d.sales)}</td><td class="${d.vsTypical >= 0 ? 'good' : 'bad'}">${slPct(d.vsTypical)}</td></tr>`;
  const recordsHtml = `<section class="panel"><h2>Records and unusual days</h2><div class="sl-two">
    <div><h3 class="sl-sub">Ten best days</h3><table class="sh-table sl-num"><thead><tr><th>Date</th><th>Sales</th><th>vs normal weekday</th></tr></thead><tbody>${SL.top.map(dayRow).join('')}</tbody></table></div>
    <div><h3 class="sl-sub">Ten slowest days</h3><table class="sh-table sl-num"><thead><tr><th>Date</th><th>Sales</th><th>vs normal weekday</th></tr></thead><tbody>${SL.bottom.map(dayRow).join('')}</tbody></table></div></div>
    ${SL.outliers.length ? `<h3 class="sl-sub">Statistically unusual days</h3><p class="muted">${SL.outliers.map(o => `${esc(slDate(o.date))}: ${slMoney(o.sales)} (${slPct(o.vsTypical)})`).join(' · ')}</p><p class="subtle">More than 2.5 robust standard deviations from that weekday's median. Holidays, weather, events and local promotions show up here; plan the same dates next year on purpose.</p>` : ''}
    <h3 class="sl-sub">How daily sales are spread</h3>${histogram(SL.bins)}</section>`;

  const mix = SL.mix;
  const mixHtml = `<section class="panel"><h2>What sells</h2><p class="muted">${mix.count} items sold; the top <strong>${mix.pareto80}</strong> make up 80% of sales. ${mix.unitsPerDay} items a day on average. Click a name to give an item code a readable name.</p>
    <div class="grid-wrap"><table class="sh-table sl-num"><thead><tr><th>#</th><th>Item</th><th>Sales</th><th>Share</th><th>Sold</th><th>Per day</th><th>Avg price</th><th>Price change</th></tr></thead><tbody>${mix.items.map((it, i) => `<tr><td>${i + 1}</td><td><button class="link" data-action="sl-rename" data-id="${esc(it.code)}">${slItem(it)}</button></td><td>${slMoney(it.net)}</td><td><span class="sl-share"><i data-w="${Math.round(it.share * 100 / (mix.items[0].share || 1))}"></i></span>${slPct(it.share, false)}</td><td>${it.qty.toLocaleString('en-US')}</td><td>${it.perDay}</td><td>${slMoney2(it.avgPrice)}</td><td>${it.priceChange == null ? '—' : slPct(it.priceChange)}</td></tr>`).join('')}</tbody></table></div></section>`;

  const src = SL.sources.slice().reverse().slice(0, 6);
  const sourcesHtml = `<section class="panel"><h2>Data</h2><p class="muted">${slDate(st.first)} – ${slDate(st.last)} · ${st.open} days counted.</p>${src.length ? `<ul class="sl-sources">${src.map(s => `<li>${esc(s.name)} <small>· ${s.kind === 'hourly' ? 'hourly' : 'daily'} · ${s.days} days (${esc(slShort(s.from))} – ${esc(slShort(s.to))}) · imported ${new Date(s.at).toLocaleDateString('en-US')}</small></li>`).join('')}</ul>` : ''}<div class="row"><button data-action="sl-import">⇪ Import more</button><button class="danger" data-action="sl-clear-all">Remove all sales data</button></div><p class="subtle">Importing a day that is already here replaces it, so a newer export can be brought in any time.</p></section>`;

  $('#app').innerHTML = `<div class="profile sales">${head}${kpis}${notesHtml}${hourHtml}${weekdayHtml}${laborHtml}${monthHtml}${trendHtml}${forecastHtml}${recordsHtml}${mixHtml}${sourcesHtml}</div>`;
  // Colours and widths are set here: the page's content policy blocks inline style attributes.
  document.querySelectorAll('.sales [data-bg]').forEach(el => { el.style.background = el.dataset.bg; if (el.dataset.fg) el.style.color = el.dataset.fg; });
  document.querySelectorAll('.sl-share i[data-w]').forEach(i => { i.style.width = i.dataset.w + '%'; });
}
const WEEKDAYS_SL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function salesImportModal() {
  const p = slImport.plan;
  modal(`<form id="sl-import-form"><div class="eyebrow">Sales / Import</div><h2>${esc(p.fileName)}</h2>
    <div class="metrics"><div class="metric"><strong>${p.days}</strong><span>${p.kind === 'hourly' ? 'Days of hourly sales' : 'Days of sales'}</span></div><div class="metric"><strong>${p.add}</strong><span>New days</span></div><div class="metric"><strong>${p.replace}</strong><span>Replace days already here</span></div><div class="metric"><strong>${slMoney(p.total)}</strong><span>Sales in the file</span></div></div>
    <p class="muted">${p.kind === 'hourly' ? `Hourly sales report (${esc(p.layout)})` : 'ChefTec item sales export'}, ${esc(slDate(p.from))} to ${esc(slDate(p.to))}${p.rows ? ` · ${p.rows.toLocaleString('en-US')} lines` : ''}${p.skipped ? ` · ${p.skipped} unreadable lines skipped` : ''}.</p>
    ${p.kind === 'daily' ? '<p class="subtle">A day\'s sales are the quantity × average net price of every item sold that day. The export has no times of day; add an hourly report separately for busiest-hour statistics.</p>' : ''}
    ${formFooter('Import', '')}</form>`);
}

// ---------- Events ----------
document.addEventListener('click', async event => {
  const b = event.target.closest('[data-action^="sl-"]'); if (!b || b.disabled) return;
  const a = b.dataset.action;
  try {
    if (a === 'sl-import') { const r = await call('salesImportOpen'); if (!r) return; slImport = r; salesImportModal(); }
    if (a === 'sl-rename') {
      const code = b.dataset.id, cur = SL.names[code] || '';
      modal(`<form id="sl-rename-form" data-code="${esc(code)}"><div class="eyebrow">Sales / Item name</div><h2>Item #${esc(code)}</h2><label>Name (leave empty to show the code)<input name="name" maxlength="60" value="${esc(cur)}" placeholder="e.g. Cheeseburger"></label>${formFooter('Save name', '')}</form>`);
    }
    if (a === 'sl-use-alloc') { await call('salesSettings', { splh: Math.round(hoursWeek().productivity * 100) / 100 }); await salesPage(); toast('Sales per labor hour set from the allocated-hours site.'); }
    if (a === 'sl-clear-hourly') { if (!confirm('Remove all hourly sales data? Daily sales stay.')) return; await call('salesClear', { what: 'hourly' }); await salesPage(); toast('Hourly data removed.'); }
    if (a === 'sl-clear-all') { if (!confirm('Remove all imported sales data? Item names and settings are kept.')) return; await call('salesClear', { what: 'all' }); await loadSalesDaily(); await salesPage(); toast('Sales data removed.'); }
  } catch (e) { toast(e.message); sound('attention'); }
});
document.addEventListener('submit', async event => {
  const f = event.target; if (!f.id?.startsWith('sl-')) return;
  event.preventDefault();
  const error = f.querySelector('.form-error');
  try {
    if (f.id === 'sl-settings-form') { const d = Object.fromEntries(new FormData(f)); await call('salesSettings', { splh: Number(d.splh), wage: Number(d.wage), minCrew: Number(d.minCrew) }); await salesPage(); sound('success'); toast('Labor settings saved.'); }
    if (f.id === 'sl-rename-form') { await call('salesRename', { code: f.dataset.code, name: new FormData(f).get('name') }); $('#modal').close(); await salesPage(); }
    if (f.id === 'sl-import-form') {
      const r = await call('salesImportApply', { token: slImport.token }); slImport = null; $('#modal').close();
      await loadSalesDaily(); await salesPage(); sound('success');
      toast(`Imported ${r.days} day${r.days === 1 ? '' : 's'} of ${r.kind === 'hourly' ? 'hourly ' : ''}sales.`);
    }
  } catch (e) { if (error) error.textContent = e.message; else toast(e.message); sound('attention'); }
});
