/* Food Safety Tracker tab: upload Five Guys Food Safety Assessment PDFs (Steritech visits or self-audits) and see what
   they add up to. The PDFs are read and the numbers worked out in src/foodsafety.cjs; this file only draws them. */
let FS = null;                 // last reply from foodSafetyState
let fsType = 'all';            // all | steritech | self
let fsOpenAudit = null;        // audit id expanded in the history list

const fsNum = n => n == null ? '—' : String(Number(Number(n).toFixed(1)));
const fsPct = n => n == null ? '—' : (Math.round(n * 1000) / 10) + '%';
const fsDate = day => new Date(day + 'T12:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const fsShort = day => new Date(day + 'T12:00Z').toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
const fsTone = s => s >= 100 ? 'top' : s >= 96 ? 'good' : s >= 90 ? 'ok' : s >= 85 ? 'warn' : 'low';
const fsRiskTone = r => /^low$/i.test(r || '') ? 'good' : /medium-low/i.test(r || '') ? 'ok' : /medium/i.test(r || '') ? 'warn' : 'low';
const fsTypeLabel = t => t === 'self' ? 'Self-audit' : 'Steritech';
const fsDuration = m => m ? `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, '0')}m` : '—';
const fsPlural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

async function foodSafetyPage() {
  try { FS = await call('foodSafetyState', { type: fsType, today: today() }); }
  catch (e) { $('#app').innerHTML = `<div class="profile"><p class="form-error" role="alert">${esc(e.message)}</p></div>`; return; }
  if (mode !== 'foodsafety') return;
  const s = FS.stats;
  const tabs = [['all', 'All audits', FS.counts.all], ['steritech', 'Steritech', FS.counts.steritech], ['self', 'Self-audits', FS.counts.self]]
    .map(([k, label, n]) => `<button type="button" role="tab" class="${FS.type === k ? 'active' : ''}" aria-selected="${FS.type === k}" data-action="fs-type" data-id="${k}">${label} <small>${n}</small></button>`).join('');
  const head = `<div class="row between fs-head"><div><div class="eyebrow">Food Safety Tracker</div><h1>Every audit, added up.</h1><p class="muted">Upload your Food Safety Assessment PDFs, from Steritech visits or self-audits, and see your scores, what gets missed and what to watch. Kept on ${MOBILE ? 'this device' : 'this computer'}; the PDFs themselves are not stored.</p></div>
    <button class="primary" data-action="fs-upload">⇪ Upload audits (PDF)</button></div>`;
  if (!FS.counts.all) {
    $('#app').innerHTML = `<div class="profile foodsafety">${head}<div class="empty fs-empty"><strong>No audits yet.</strong><br>Download the assessment report PDFs from the Steritech (OnBrand360) site, or save your self-audits as PDF, then upload them here. You can pick several at once.<div class="row fs-empty-actions"><button class="primary" data-action="fs-upload">⇪ Upload audits (PDF)</button></div></div></div>`;
    return;
  }
  const filter = `<div class="tabs fs-tabs" role="tablist" aria-label="Which audits">${tabs}</div>`;
  if (!s.count) {
    $('#app').innerHTML = `<div class="profile foodsafety">${head}${filter}<div class="empty">No ${FS.type === 'self' ? 'self-audits' : 'Steritech audits'} uploaded yet.</div></div>`;
    return;
  }
  const L = s.latest;
  const change = L.change == null || L.change === 0 ? '' : `<small class="${L.change > 0 ? 'good' : 'bad'}">${L.change > 0 ? '▲' : '▼'} ${fsNum(Math.abs(L.change))}</small>`;
  const due = s.daysSince == null ? '' : s.nextExpected <= today() ? ' · next one is due' : ` · next around ${esc(fsDate(s.nextExpected))}`;
  const metrics = `<div class="metrics fs-metrics">
    <div class="metric"><strong><span class="fs-score ${fsTone(L.score)}">${fsNum(L.score)}</span> ${change}</strong><span>Latest · ${esc(fsDate(L.date))}${L.change === 0 ? ' · same as last' : ''}</span></div>
    <div class="metric"><strong>${fsNum(s.average)}</strong><span>Average of ${fsPlural(s.count, 'audit')}</span></div>
    <div class="metric"><strong>${fsNum(s.lastFourAvg)}</strong><span>Last ${Math.min(4, s.count)} average</span></div>
    <div class="metric"><strong>${fsNum(s.best)}<small> / ${fsNum(s.worst)}</small></strong><span>Best / lowest</span></div>
    <div class="metric"><strong>${s.perfect}${s.perfectStreak > 1 ? `<small> ${s.perfectStreak} in a row</small>` : ''}</strong><span>Perfect 100s</span></div>
    <div class="metric ${s.critical ? 'bad' : ''}"><strong>${s.critical}</strong><span>Critical violations</span></div>
    <div class="metric"><strong>${s.noncritical}</strong><span>Non-critical violations</span></div>
    <div class="metric"><strong>${fsPct(s.complianceRate)}</strong><span>Scored questions passed</span></div>
    <div class="metric ${s.nextExpected <= today() ? 'warn' : ''}"><strong>${s.daysSince == null ? '—' : s.daysSince + ' days'}</strong><span>Since the last audit${due}</span></div></div>`;
  const latestNote = /^low$/i.test(L.risk) ? '' : `<p class="notice ${/high/i.test(L.risk) ? 'bad' : ''}">The latest audit was <strong>${esc(L.risk)} risk</strong>. Corrective actions go delinquent at midnight on the third calendar day, so get them entered on the Steritech site.</p>`;

  $('#app').innerHTML = `<div class="profile foodsafety">${head}${filter}${metrics}${latestNote}
    ${fsTrendHtml(s)}
    <div class="fs-two">${fsMissedHtml(s)}${fsCategoriesHtml(s)}</div>
    ${fsTempsHtml(s)}
    <div class="fs-two">${fsPeopleHtml(s)}${fsPraiseHtml(s)}</div>
    ${fsHistoryHtml()}</div>`;
  document.querySelectorAll('.fs-bar i[data-w]').forEach(i => { i.style.width = i.dataset.w + '%'; }); // set here: the page's content policy blocks inline styles
}

// ---- Score trend: a line through every audit, with the Low Risk band (96–100) shaded
function fsTrendHtml(s) {
  const pts = s.trend, n = pts.length;
  const W = 760, H = 240, padL = 38, padR = 24, padT = 30, padB = 34;
  const lo = Math.max(0, Math.min(90, Math.floor((s.worst - 3) / 5) * 5)), hi = Math.max(100, Math.ceil(s.best));
  const x = i => n === 1 ? padL + (W - padL - padR) / 2 : padL + i * (W - padL - padR) / (n - 1);
  const y = v => padT + (hi - v) * (H - padT - padB) / (hi - lo);
  const grid = [];
  for (let v = lo; v <= hi; v += (hi - lo) > 20 ? 10 : 5) grid.push(`<line x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}" class="fs-grid"/><text x="${padL - 8}" y="${y(v) + 4}" class="fs-axis" text-anchor="end">${v}</text>`);
  const band = `<rect x="${padL}" y="${y(Math.min(hi, 100))}" width="${W - padL - padR}" height="${y(96) - y(Math.min(hi, 100))}" class="fs-band"/><text x="${W - padR - 4}" y="${y(96) - 5}" class="fs-band-label" text-anchor="end">Low risk 96–100</text>`;
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(' ');
  const every = Math.ceil(n / 8);
  const dots = pts.map((p, i) => `<g class="fs-dot ${fsTone(p.score)}"><circle cx="${x(i)}" cy="${y(p.score)}" r="5.5"><title>${esc(fsDate(p.date))} · ${fsNum(p.score)} · ${esc(p.risk || '')} risk · ${esc(fsTypeLabel(p.type))}${p.critical ? ` · ${p.critical} critical` : ''}</title></circle>
    <text x="${x(i)}" y="${y(p.score) - 11}" text-anchor="middle" class="fs-val">${fsNum(p.score)}</text>
    ${i % every === 0 || i === n - 1 ? `<text x="${x(i)}" y="${H - 12}" text-anchor="middle" class="fs-axis">${esc(fsShort(p.date))}</text>` : ''}
    ${p.type === 'self' ? `<circle cx="${x(i)}" cy="${y(p.score)}" r="2" class="fs-self"/>` : ''}</g>`).join('');
  const viol = pts.filter(p => p.critical || p.noncritical).length;
  return `<section class="panel"><div class="row between"><h2>Score over time</h2><span class="subtle">${fsPlural(viol, 'audit')} with violations · ${s.avgGap ? `about every ${s.avgGap} days` : 'one audit so far'}</span></div>
    <div class="fs-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Audit scores from ${esc(fsDate(pts[0].date))} to ${esc(fsDate(pts[n - 1].date))}">${band}${grid.join('')}<path d="${path}" class="fs-line"/>${dots}</svg></div>
    <p class="subtle">Hover a point for details. Hollow points are self-audits.</p></section>`;
}

// ---- What gets missed
function fsMissedHtml(s) {
  if (!s.topMissed.length) return `<section class="panel"><h2>Most missed</h2><div class="empty fs-clean">Nothing missed in ${fsPlural(s.count, 'audit')}. 🎉<br><small>Every scored question passed.</small></div></section>`;
  const rows = s.topMissed.slice(0, 10).map((m, i) => {
    const tags = [m.critical ? `<span class="fs-tag bad">Critical${m.critical > 1 ? ' ×' + m.critical : ''}</span>` : '', m.noncritical ? `<span class="fs-tag">Non-critical${m.noncritical > 1 ? ' ×' + m.noncritical : ''}</span>` : '', m.repeats ? `<span class="fs-tag bad">Repeat</span>` : '', m.open ? '<span class="fs-tag warn">On the latest audit</span>' : `<span class="fs-tag good">Fixed since</span>`].join('');
    const finds = m.findings.length ? `<ul class="fs-finds">${m.findings.map(f => `<li><small>${esc(fsDate(f.date))}</small> ${esc(f.text)}${f.note ? `<br><small>${esc(f.note)}</small>` : ''}</li>`).join('')}</ul>` : '';
    const where = m.locations.length ? `<p class="subtle">Where: ${m.locations.map(l => `${esc(l.name)}${l.count > 1 ? ` (${l.count})` : ''}`).join(', ')}</p>` : '';
    return `<li><details><summary><span class="fs-rank">${i + 1}</span><span class="fs-miss-title"><strong>${esc(m.code)}</strong> ${esc(m.title)}<br><small>${esc(m.category || '')} · missed ${m.times} of ${s.count} · last ${esc(fsDate(m.last))}</small><span class="fs-tags">${tags}</span></span><span class="fs-lost">−${fsNum(m.points)}<small>pts</small></span></summary>${finds}${where}</details></li>`;
  }).join('');
  return `<section class="panel"><h2>Most missed</h2><p class="subtle">Questions that cost points, most often first. Open one to see what the specialist wrote.</p><ol class="fs-missed">${rows}</ol></section>`;
}

function fsCategoriesHtml(s) {
  const lost = s.categories.filter(c => c.points > 0);
  const max = Math.max(1, ...lost.map(c => c.points));
  const total = lost.reduce((t, c) => t + c.points, 0);
  const bars = lost.length ? `<ul class="fs-bars">${lost.map(c => `<li><span>${esc(c.name)}</span><div class="fs-bar bad"><i data-w="${Math.round(c.points / max * 100)}"></i></div><b>−${fsNum(c.points)}</b></li>`).join('')}</ul>` : '<p class="muted">No points lost in any category.</p>';
  const clean = s.categories.filter(c => !c.points && c.checked).map(c => esc(c.name));
  return `<section class="panel"><h2>Points lost by area</h2><p class="subtle">${fsNum(total)} points lost across ${fsPlural(s.count, 'audit')}.</p>${bars}${clean.length ? `<p class="subtle fs-clean-list">Never lost a point: ${clean.join(', ')}.</p>` : ''}
    ${s.urgent.length ? `<h3>Most urgent issues flagged</h3><ul class="fs-plain">${s.urgent.map(u => `<li><small>${esc(fsDate(u.date))}</small> ${esc(u.text)}</li>`).join('')}</ul>` : ''}</section>`;
}

// ---- Holding temperatures: the specialist's probe beside the ComplianceMate sensor
function fsTempsHtml(s) {
  if (!s.temps.length) return '';
  const rows = s.temps.map(t => {
    const spark = fsSpark(t.readings.map(r => r.temp), t.hot);
    const flag = t.hot ? (t.min < 155 ? '<span class="fs-tag bad">Under 155°F</span>' : '<span class="fs-tag good">Cooked through</span>') : t.over ? `<span class="fs-tag bad">${t.over} over 41°F</span>` : '<span class="fs-tag good">Always 41°F or below</span>';
    const gap = t.sensorGap == null ? '—' : `${fsNum(t.sensorGap)}°${t.sensorGap > 3 ? ' <span class="fs-tag warn">check sensor</span>' : ''}`;
    return `<tr><td><strong>${esc(t.name)}</strong><br><small>${esc(t.code)} · ${fsPlural(t.readings.length, 'reading')}</small></td><td>${fsNum(t.avg)}°</td><td>${fsNum(t.min)}–${fsNum(t.max)}°</td><td>${fsNum(t.last)}°</td><td>${gap}</td><td>${spark}</td><td>${flag}</td></tr>`;
  }).join('');
  return `<section class="panel"><h2>Temperatures</h2><p class="subtle">What the specialist measured at each audit. Sensor gap is the average difference from the ComplianceMate reading taken at the same time; more than 3° is worth a sensor check.</p>
    <div class="grid-wrap"><table class="sh-table fs-table"><thead><tr><th>Where</th><th>Average</th><th>Range</th><th>Last</th><th>Sensor gap</th><th>Trend</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}
function fsSpark(values, hot) {
  if (values.length < 2) return '<small>—</small>';
  const W = 90, H = 26, lo = Math.min(...values) - 1, hi = Math.max(...values) + 1;
  const pts = values.map((v, i) => `${(i * (W - 6) / (values.length - 1) + 3).toFixed(1)},${(H - 3 - (v - lo) * (H - 6) / (hi - lo)).toFixed(1)}`).join(' ');
  return `<svg class="fs-spark ${hot ? 'hot' : ''}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><polyline points="${pts}"/></svg>`;
}

// ---- People and praise
function fsPeopleHtml(s) {
  const table = (list, who) => list.length ? `<table class="sh-table"><thead><tr><th>${who}</th><th>Audits</th><th>Average</th><th>Last</th></tr></thead><tbody>${list.map(p => `<tr><td>${esc(p.name)}</td><td>${p.count}</td><td><span class="fs-score ${fsTone(p.avg)}">${fsNum(p.avg)}</span></td><td>${esc(fsDate(p.last))}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Not listed on these reports.</p>';
  return `<section class="panel"><h2>Who was there</h2><h3>Manager walking the audit</h3>${table(s.managers, 'Person in charge')}<h3 class="fs-gap">Specialists</h3>${table(s.specialists, 'Specialist')}
    <p class="subtle">Audits take ${fsDuration(s.avgMinutes)} on average${s.avgCrew ? `, with about ${fsNum(s.avgCrew)} people working when the specialist arrives` : ''}.</p></section>`;
}
function fsPraiseHtml(s) {
  if (!s.praise.length) return '';
  const max = Math.max(...s.praise.map(p => p.count));
  return `<section class="panel"><h2>What they praised</h2><p class="subtle">The best practices each report called out, most often first.</p><ul class="fs-bars fs-praise">${s.praise.slice(0, 10).map(p => `<li><span>${esc(p.text)}</span><div class="fs-bar good"><i data-w="${Math.round(p.count / max * 100)}"></i></div><b>${p.count}×</b></li>`).join('')}</ul></section>`;
}

// ---- Every audit
function fsHistoryHtml() {
  const rows = FS.audits.map(a => {
    const open = fsOpenAudit === a.id;
    const missed = a.missed.length ? `<ul class="fs-finds">${a.missed.map(m => `<li><strong>${esc(m.code)}</strong> ${esc(m.title)} <span class="fs-tag ${m.severity === 'critical' ? 'bad' : ''}">${m.severity === 'critical' ? 'Critical' : 'Non-critical'}${m.points ? ' ' + fsNum(m.points) : ''}</span>${m.findings.length ? `<ul>${m.findings.map(f => `<li>${esc(f.text)}${f.location ? ` <small>· ${esc(f.location)}</small>` : ''}${f.note ? `<br><small>${esc(f.note)}</small>` : ''}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ul>` : '<p class="good">Nothing missed.</p>';
    const detail = open ? `<tr class="fs-detail"><td colspan="7">
      <div class="fs-detail-grid"><div><h3>Missed</h3>${missed}</div>
      <div><h3>Visit</h3><p class="subtle">${a.round ? esc(a.round) + ' · ' : ''}${a.store ? 'Store ' + esc(a.store) + ' · ' : ''}${fsDuration(a.minutes)}${a.crew != null ? ` · ${a.crew} working` : ''}<br>Person in charge: ${esc(a.personInCharge || a.manager || '—')}${a.personTitle ? ` (${esc(a.personTitle)})` : ''}<br>${a.counts.correct} compliant · ${a.counts.missed} missed · ${a.counts.info} for information${a.fileName ? `<br>From ${esc(a.fileName)}` : ''}</p>
      ${a.bestPractices.length ? `<h3>Praised</h3><ul class="fs-plain">${a.bestPractices.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}
      <div class="row fs-detail-actions"><label class="sh-pick">Audit type<select data-fs-type="${a.id}"><option value="steritech" ${a.type === 'steritech' ? 'selected' : ''}>Steritech</option><option value="self" ${a.type === 'self' ? 'selected' : ''}>Self-audit</option></select></label><button class="danger tiny" data-action="fs-delete" data-id="${a.id}">Delete audit</button></div></div></div></td></tr>` : '';
    return `<tr class="fs-row ${open ? 'open' : ''}"><td><button class="link" data-action="fs-open" data-id="${a.id}" aria-expanded="${open}">${esc(fsDate(a.date))}</button></td><td><span class="fs-tag ${a.type === 'self' ? '' : 'muted'}">${fsTypeLabel(a.type)}</span></td><td><span class="fs-score ${fsTone(a.score)}">${fsNum(a.score)}</span></td><td><span class="fs-risk ${fsRiskTone(a.risk)}">${esc(a.risk || '—')}</span></td><td>${a.critical ? `<span class="bad">${a.critical}</span>` : 0} / ${a.noncritical || 0}</td><td>${esc(a.specialist || '—')}</td><td>${esc(a.personInCharge || a.manager || '—')}</td></tr>${detail}`;
  }).join('');
  return `<section class="panel"><div class="row between"><h2>Audits</h2><button data-action="fs-upload">⇪ Upload more</button></div><div class="grid-wrap"><table class="sh-table fs-history"><thead><tr><th>Date</th><th>Type</th><th>Score</th><th>Risk</th><th>Critical / non-critical</th><th>Specialist</th><th>Person in charge</th></tr></thead><tbody>${rows}</tbody></table></div><p class="subtle">Select a date to see what was found. Uploading the same report again replaces it.</p></section>`;
}

async function fsUpload() {
  const btns = document.querySelectorAll('[data-action="fs-upload"]');
  btns.forEach(b => { b.disabled = true; });
  const state = $('#save-state'); if (state) state.textContent = 'Reading audits…';
  try {
    const r = await call('foodSafetyImportOpen');
    if (!r) return;
    if (state) state.textContent = 'Saved locally';
    const done = r.added + r.replaced;
    if (done) { sound('success'); toast(`${fsPlural(r.added, 'audit')} added${r.replaced ? `, ${r.replaced} updated` : ''}.`); }
    await foodSafetyPage();
    if (r.errors.length) {
      modal(`<div><div class="eyebrow">Food Safety Tracker</div><h2>${done ? 'Some files were skipped' : 'Nothing could be read'}</h2><ul class="fs-plain">${r.errors.map(e => `<li><strong>${esc(e.name)}</strong><br><small>${esc(e.error)}</small></li>`).join('')}</ul><div class="actions"><button class="primary" data-action="close-modal">OK</button></div></div>`);
      sound('attention');
    }
  } catch (e) { if (state) state.textContent = 'Not saved — see message'; throw e; }
  finally { btns.forEach(b => { b.disabled = false; }); }
}

// ---------- Events ----------
document.addEventListener('click', async event => {
  const b = event.target.closest('[data-action^="fs-"]'); if (!b || b.disabled) return;
  const a = b.dataset.action, id = b.dataset.id;
  try {
    if (a === 'fs-upload') await fsUpload();
    if (a === 'fs-type') { fsType = id; fsOpenAudit = null; await foodSafetyPage(); }
    if (a === 'fs-open') { fsOpenAudit = fsOpenAudit === id ? null : id; await foodSafetyPage(); document.querySelector(`[data-action="fs-open"][data-id="${id}"]`)?.focus({ preventScroll: true }); }
    if (a === 'fs-delete') {
      if (!await confirmModal('Delete this audit?', 'It is removed from every statistic. You can upload the PDF again later.', 'Delete audit')) return;
      await call('foodSafetyDelete', { id }); fsOpenAudit = null; await foodSafetyPage(); sound('soft'); toast('Audit deleted.');
    }
  } catch (e) { toast(e.message); sound('attention'); }
});
document.addEventListener('change', async event => {
  const t = event.target; if (!t.matches?.('[data-fs-type]')) return;
  try { await call('foodSafetySetType', { id: t.dataset.fsType, type: t.value }); await foodSafetyPage(); toast(`Marked as ${fsTypeLabel(t.value).toLowerCase()}.`); }
  catch (e) { toast(e.message); sound('attention'); }
});
