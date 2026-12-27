/* Secret Shopper tab: scores, averages and bonus dollars from the manager's tracker workbook.
   The numbers are worked out in src/shopper.cjs (shown here as they come back); this file only draws them and sends edits. */
let SH = null;                 // last reply from shopperState
let shView = { kind: 'year', year: null, index: 1 };
let shImport = null;           // an import waiting for "Import"
const SH_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SH_KINDS = [['month', 'Month'], ['quarter', 'Quarter'], ['year', 'Year to date'], ['all', 'All time']];

const shAvg = n => n == null ? '—' : String(Number(n.toFixed(1)));
const shMoney = n => '$' + (n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const shPct = n => n == null ? '—' : Math.round(n * 100) + '%';
// Same colour steps as the tracker: 100 and 90+ are good, 80–89 is fine, under 80 needs a look.
const shTone = n => n == null ? 'none' : n >= 100 ? 'top' : n >= 90 ? 'good' : n >= 80 ? 'ok' : 'low';
const shScore = n => `<span class="sh-score ${shTone(n)}">${shAvg(n)}</span>`;
const shShortDate = day => new Date(day + 'T12:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

async function shopperCall(command, payload) {
  const done = $('#save-state'); if (done) done.textContent = 'Saving…';
  try { const v = await call(command, payload); if (done) done.textContent = 'Saved locally'; return v; }
  catch (e) { if (done) done.textContent = 'Not saved — see message'; throw e; }
}

async function shopperPage() {
  try { SH = await call('shopperState', { view: shView, today: today() }); }
  catch (e) { $('#app').innerHTML = `<div class="profile"><p class="form-error" role="alert">${esc(e.message)}</p></div>`; return; }
  if (mode !== 'shopper') return;
  shView = { kind: SH.report.view.kind, year: SH.report.view.year, index: SH.report.view.index };
  const r = SH.report, sum = r.summary, v = r.view;
  const kindTabs = SH_KINDS.map(([k, label]) => `<button type="button" class="${v.kind === k ? 'active' : ''}" data-action="sh-kind" data-id="${k}">${label}</button>`).join('');
  const yearSelect = v.kind === 'all' ? '' : `<label class="sh-pick">Year<select data-sh="year">${SH.years.map(y => `<option ${y === v.year ? 'selected' : ''}>${y}</option>`).join('')}</select></label>`;
  const indexSelect = v.kind === 'month' ? `<label class="sh-pick">Month<select data-sh="index">${SH_MONTHS.map((m, i) => `<option value="${i + 1}" ${i + 1 === v.index ? 'selected' : ''}>${m}</option>`).join('')}</select></label>`
    : v.kind === 'quarter' ? `<label class="sh-pick">Quarter<select data-sh="index">${[1, 2, 3, 4].map(q => `<option value="${q}" ${q === v.index ? 'selected' : ''}>Q${q} · ${SH_MONTHS[(q - 1) * 3].slice(0, 3)}–${SH_MONTHS[q * 3 - 1].slice(0, 3)}</option>`).join('')}</select></label>` : '';
  const head = `<div class="row between"><div><div class="eyebrow">Secret Shopper</div><h1>The scores don't lie.</h1><p class="muted">Every shop, who was on shift, the averages and the bonus. Kept on ${MOBILE ? 'this device' : 'this computer'}, where nobody can argue with it.</p></div>
    <div class="row"><button class="quiet" data-action="sh-reports">⇪ Upload shop reports</button><button class="quiet" data-action="sh-import">⇪ Import tracker (.xlsm)</button><button class="quiet" data-action="sh-people">People (${SH.people.filter(p => p.active).length})</button><button class="primary" data-action="sh-new">＋ Add shop</button></div></div>`;
  if (!SH.hasData) {
    $('#app').innerHTML = `<div class="profile shopper">${head}<div class="empty sh-empty"><strong>No shops yet.</strong><br>Upload the shop reports from MarketForce (each shop's PDF, or the DataDump CSV for a whole history at once), bring in your tracker workbook (FGO Secret Shopper Tracker), or add a shop by hand.<div class="row sh-empty-actions"><button class="primary" data-action="sh-reports">⇪ Upload shop reports (PDF or CSV)</button><button data-action="sh-import">⇪ Import tracker (.xlsm)</button><button data-action="sh-new">＋ Add shop</button></div></div></div>`;
    return;
  }
  const metrics = `<div class="metrics sh-metrics"><div class="metric"><strong>${shAvg(sum.average)}</strong><span>Average score</span></div>
    <div class="metric"><strong>${shAvg(sum.lunch)}</strong><span>Lunch avg · ${sum.lunchCount}</span></div>
    <div class="metric"><strong>${shAvg(sum.dinner)}</strong><span>Dinner avg · ${sum.dinnerCount}</span></div>
    <div class="metric"><strong>${sum.scored}${sum.pending ? `<small> +${sum.pending} not scored</small>` : ''}</strong><span>Shops</span></div>
    <div class="metric"><strong>${sum.perfect}<small> ${shPct(sum.winRate)}</small></strong><span>Perfect 100s</span></div>
    <div class="metric"><strong>${shMoney(sum.paid)}</strong><span>Bonus paid out</span></div></div>`;
  const ph = SH.phantom;
  const phantomNote = ph ? `<p class="notice sh-phantom-note">${ph.done ? `The ${esc(ph.label)} phantom shop already happened on ${esc(shShortDate(ph.date))}. Closing early is now optional, in the way most things are.` : `No phantom shop logged for ${esc(ph.label)} yet. One lands about 30 minutes before close, so don't start closing until you actually close. Tick “Phantom shop” when you add it.`}</p>` : '';
  const periodRows = list => `<div class="grid-wrap"><table class="sh-table"><thead><tr><th>Period</th><th>Shops</th><th>Average</th><th>Lunch</th><th>Dinner</th><th>100s</th><th>Bonus paid</th></tr></thead><tbody>${list.map(m => `<tr class="${m.shops ? '' : 'sh-dim'}"><td>${esc(m.name)}</td><td>${m.shops || '—'}</td><td>${shScore(m.average)}</td><td>${shAvg(m.lunch)}</td><td>${shAvg(m.dinner)}</td><td>${m.shops ? m.perfect : '—'}</td><td>${m.shops ? shMoney(m.paid) : '—'}</td></tr>`).join('')}</tbody></table></div>`;
  const breakdown = (r.quarters.length ? `<section class="panel"><h2>By quarter</h2>${periodRows(r.quarters)}</section>` : '') + (r.months.length ? `<section class="panel"><h2>${v.kind === 'quarter' ? 'Month by month' : 'By month'}</h2>${periodRows(r.months)}</section>` : '');
  const shopRows = r.shops.length ? r.shops.map(s => `<tr><td>${esc(shShortDate(s.date))}</td><td>${s.meal ? esc(s.meal) : '<small>—</small>'}${s.report ? ` <span class="fs-tag" title="Shop report attached">${s.report.misses.filter(m => m.lost).length ? s.report.misses.filter(m => m.lost).length + ' missed' : 'report'}</span>` : ''}${s.phantom ? ' <span class="sh-phantom" title="Phantom shop">phantom</span>' : ''}</td><td>${s.score == null ? '<span class="sh-score none">N/A</span>' : shScore(s.score)}${s.score === 100 ? ' <span class="badge ok">Winner</span>' : ''}</td>
    <td class="sh-team-cell">${s.team.length ? `<strong>${s.team.length}</strong> <small>${esc(s.teamNames.slice(0, 4).join(', '))}${s.team.length > 4 ? ` +${s.team.length - 4} more` : ''}</small>` : '<small>nobody listed</small>'}</td>
    <td>${s.bonusEach ? shMoney(s.bonusEach) : '—'}</td><td><button class="tiny" data-action="sh-edit" data-id="${s.id}" aria-label="Edit shop on ${esc(shShortDate(s.date))}">Edit</button></td></tr>`).join('')
    : '<tr><td colspan="6"><div class="empty">No shops in this period.</div></td></tr>';
  const shops = `<section class="panel"><div class="row between"><h2>Shops · ${esc(v.label)}</h2><button data-action="sh-new">＋ Add shop</button></div><div class="grid-wrap"><table class="sh-table"><thead><tr><th>Date</th><th>Meal</th><th>Score</th><th>On shift</th><th>Bonus each</th><th></th></tr></thead><tbody>${shopRows}</tbody></table></div></section>`;
  const rank = list => [...list].sort((a, b) => (b.average ?? -1) - (a.average ?? -1) || a.name.localeCompare(b.name));
  const group = name => { const list = rank(r.people.filter(p => p.group === name)); return list.length ? `<tr class="sh-group"><th colspan="5">${name}</th></tr>${list.map(p => `<tr class="${p.shops ? '' : 'sh-dim'}"><td>${esc(p.name)}${p.active ? '' : ' <small>(archived)</small>'}</td><td>${p.shops || '—'}</td><td>${shScore(p.average)}</td><td>${p.shops ? p.perfect : '—'}</td><td>${p.money ? shMoney(p.money) : '—'}</td></tr>`).join('')}` : ''; };
  const people = `<section class="panel"><h2>Individual performance · ${esc(v.label)}</h2><div class="grid-wrap"><table class="sh-table"><thead><tr><th>Name</th><th>Shops worked</th><th>Average</th><th>100s</th><th>Bonus won</th></tr></thead><tbody>${group('Managers')}${group('Crew')}</tbody></table></div><p class="subtle">A person’s average is the average of every scored shop they worked in this period. Scores under 80 are shown in red. Bonus is the shop’s pool split equally between everyone on a perfect 100.</p></section>`;
  const days = `<section class="panel"><h2>Which days shops land on</h2><div class="sh-days">${r.weekdays.map(d => `<div class="sh-day"><span>${d.day.slice(0, 3)}</span><div class="sh-bar"><i data-w="${Math.round(d.share * 100)}"></i></div><b>${d.count}</b><small>${shPct(d.share)}</small></div>`).join('')}</div></section>`;
  const pool = `<section class="panel sh-pool"><h2>Bonus pool</h2><p class="muted">Each perfect-100 shop shares <strong>${shMoney(SH.pool)}</strong> between the people on shift. Changing it only affects shops you add from now on; past shops keep the pool they had.</p><form id="sh-pool-form" class="row"><label class="sh-pick">Pool per winning shop ($)<input name="pool" type="number" min="0" max="100000" step="0.01" value="${SH.pool}" required></label><button class="quiet">Save pool</button></form></section>`;
  $('#app').innerHTML = `<div class="profile shopper">${head}<div class="row sh-controls"><div class="tabs sh-kinds" data-ok-shuttle="sh-period" role="tablist" aria-label="Period">${kindTabs}</div>${yearSelect}${indexSelect}</div>${metrics}${phantomNote}${shInsightsHtml(r.insights, v)}${shCompareHtml(r.compare, v)}${breakdown}${shops}${people}${days}${pool}</div>`;
  document.querySelectorAll('.fs-bar i[data-w]').forEach(i => { i.style.width = i.dataset.w + '%'; });
  document.querySelectorAll('.sh-bar i[data-w]').forEach(i => { i.style.width = i.dataset.w + '%'; }); // widths set here: the page's content policy blocks inline styles
}

// ---------- What the shop reports say ----------
const SH_SECTION = { service: 'Service', quality: 'Quality', cleanliness: 'Cleanliness', satisfaction: 'Satisfaction' };
const shWait = sec => sec == null ? '—' : `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, '0')}s`;
function shInsightsHtml(I, v) {
  if (!I || !I.reports) return `<section class="panel sh-insights-empty"><div class="row between"><div><h2>Most common misses</h2><p class="muted">Upload the shop reports from MarketForce, each shop's PDF or the DataDump CSV, to see which questions cost the most points and why.</p></div><button data-action="sh-reports">⇪ Upload shop reports</button></div></section>`;
  const list = I.misses.filter(m => m.lost || !m.scored).slice(0, 12).map((m, i) => {
    const reasons = m.reasons.length ? `<p class="subtle sh-reasons">Why: ${m.reasons.map(x => `${esc(x.text)}${x.count > 1 ? ` <b>×${x.count}</b>` : ''}`).join(' · ')}</p>` : '';
    const ex = `<ul class="fs-finds">${m.examples.map(e => `<li><small>${esc(shShortDate(e.date))}${e.meal ? ' · ' + esc(e.meal) : ''}</small> ${esc(e.answer)}${e.why ? `<br><small>${esc(e.why.length > 260 ? e.why.slice(0, 260) + '…' : e.why)}</small>` : ''}</li>`).join('')}</ul>`;
    return `<li><details><summary><span class="fs-rank">${i + 1}</span><span class="fs-miss-title"><strong>${esc(m.label)}</strong><br><small>${SH_SECTION[m.section]} · Q${esc(m.key)} · missed on ${m.times} of ${m.asked} shops (${shPct(m.share)}) · last ${esc(shShortDate(m.last))}</small>${m.scored ? '' : '<span class="fs-tags"><span class="fs-tag muted">Not scored</span></span>'}</span><span class="fs-lost">${m.lost ? '−' + m.lost + '<small>pts</small>' : '<small>—</small>'}</span></summary>${reasons}${ex}</details></li>`;
  }).join('') || '<li class="fs-clean">Nothing missed on these shops.</li>';
  const secs = Object.entries(I.sectionLost).sort((a, b) => b[1] - a[1]), max = Math.max(1, ...secs.map(x => x[1]));
  const bars = `<ul class="fs-bars">${secs.map(([k, n]) => `<li><span>${SH_SECTION[k]}</span><div class="fs-bar bad"><i data-w="${Math.round(n / max * 100)}"></i></div><b>−${n}</b></li>`).join('')}</ul>`;
  const W = I.wait, U = I.upsell, M = I.managerSeen;
  const quick = `<div class="sh-quick">
    <div><strong>${shWait(W.avg)}</strong><span>Average wait for the order${W.lunch != null && W.dinner != null ? ` · lunch ${shWait(W.lunch)}, dinner ${shWait(W.dinner)}` : ''}</span></div>
    <div><strong>${W.over8}<small> of ${W.count}</small></strong><span>Over 8 minutes${W.slowest ? ` · slowest ${shWait(W.slowest)}` : ''}</span></div>
    <div><strong>${U.asked ? shPct(U.yes / U.asked) : '—'}</strong><span>Offered fries, drink and shake${U.notOffered.length ? ` · most often left out: ${U.notOffered.slice(0, 2).map(x => esc(x.text.toLowerCase())).join(', ')}` : ''}</span></div>
    <div><strong>${M.asked ? shPct(M.yes / M.asked) : '—'}</strong><span>A manager was visible</span></div></div>`;
  const cash = I.cashiers.length ? `<section class="panel"><h2>Cashiers named on the reports · ${esc(v.label)}</h2><p class="subtle">The shopper writes down who took the order. The score is the whole shop's, not only theirs.</p><div class="grid-wrap"><table class="sh-table"><thead><tr><th>Cashier</th><th>Shops</th><th>Average</th><th>100s</th><th>Last</th></tr></thead><tbody>${I.cashiers.map(c => `<tr><td>${esc(c.name)}</td><td>${c.shops}</td><td>${shScore(c.average)}</td><td>${c.perfect}</td><td>${esc(shShortDate(c.last))}</td></tr>`).join('')}</tbody></table></div></section>` : '';
  return `<div class="fs-two"><section class="panel"><h2>Most common misses · ${esc(v.label)}</h2><p class="subtle">From ${I.reports} shop report${I.reports === 1 ? '' : 's'}; ${I.cleanShops} lost no points at all. Ranked by points lost. Open one to see why.</p><ol class="fs-missed">${list}</ol></section>
    <section class="panel"><h2>Where the points go</h2><p class="subtle">${I.totalLost} points lost across these shops. Every point a section loses comes straight off the total, so 80 in Cleanliness alone makes an 80.</p>${bars}${quick}</section></div>${cash}`;
}
// ---- How the store compares (from a data dump covering many stores)
const shOrd = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
function shCompareHtml(C, v) {
  if (!C) return '';
  const choose = `<label class="sh-pick sh-home">Your store<select data-sh="home">${C.homeChoices.map(s => `<option value="${esc(s.id)}" ${s.id === C.home.id ? 'selected' : ''}>${esc(s.name)} (#${esc(s.id)})</option>`).join('')}</select></label>`;
  if (C.noShops) return `<section class="panel"><div class="row between"><h2>How you compare · ${esc(v.label)}</h2>${choose}</div><p class="muted">The data dump has no shops for ${esc(C.home.name)} in this period.</p></section>`;
  const Y = C.you, O = C.others, T = C.top;
  const row = (label, a, b, t, fmt, better) => { const d = a - b, even = fmt(Math.abs(d)) === fmt(0), good = better === 'high' ? d >= 0 : d <= 0; return `<tr><td>${label}</td><td><strong>${fmt(a)}</strong></td><td>${fmt(b)}</td><td>${t == null ? '—' : fmt(t)}</td><td class="${even ? '' : good ? 'good' : 'bad'}">${even ? 'even' : (d > 0 ? '+' : '−') + fmt(Math.abs(d))}</td></tr>`; };
  const n1 = x => x == null ? '—' : (Math.round(x * 10) / 10).toFixed(1), pct = x => x == null ? '—' : Math.round(x * 100) + '%';
  const sec = k => row(SH_SECTION[k], Y.sections[k], O.sections[k], T?.sections[k], n1, 'high');
  const qList = (list, worse) => list.length ? `<ul class="sh-cmp-list">${list.map(q => `<li><span><strong>${esc(q.label)}</strong><br><small>${SH_SECTION[q.section]} · Q${esc(q.key)} · missed on ${pct(q.you.rate)} of your shops, ${pct(q.others.rate)} elsewhere</small></span><b class="${worse ? 'bad' : 'good'}">${worse ? '+' : '−'}${n1(Math.abs(q.diff))}<small> pts/shop</small></b></li>`).join('')}</ul>` : `<p class="muted">${worse ? 'Nothing stands out. You lose about what everyone else does.' : 'No question where you are clearly ahead.'}</p>`;
  const board = C.ranked.map(t => `<tr class="${t.you ? 'sh-you' : ''}"><td>${t.rank}</td><td>${esc(t.name)}${t.you ? ' <span class="fs-tag bad">You</span>' : ''}</td><td><small>${esc(t.region || '')}</small></td><td>${t.n}</td><td>${shScore(t.avg)}</td><td>${shPct(t.perfect)}</td></tr>`).join('');
  const top10 = C.ranked.filter(t => t.rank <= 10 || t.you);
  const short = top10.map(t => `<tr class="${t.you ? 'sh-you' : ''}"><td>${t.rank}</td><td>${esc(t.name)}${t.you ? ' <span class="fs-tag bad">You</span>' : ''}</td><td><small>${esc(t.region || '')}</small></td><td>${t.n}</td><td>${shScore(t.avg)}</td><td>${shPct(t.perfect)}</td></tr>`).join('');
  const head = '<thead><tr><th>#</th><th>Store</th><th>Area</th><th>Shops</th><th>Average</th><th>100s</th></tr></thead>';
  return `<section class="panel sh-compare"><div class="row between"><div><h2>How you compare · ${esc(v.label)}</h2><p class="subtle">Against ${C.stores} stores in the data dump (${esc(longDate(C.first))} to ${esc(longDate(C.last))}). Ranked by average score; a store needs ${v.kind === 'month' ? 'one shop' : 'three shops'} in the period to be ranked.</p></div>${choose}</div>
    <div class="sh-rank"><div><strong>${C.rank ? shOrd(C.rank) : '—'}</strong><span>of ${C.of} stores</span></div>${C.regionRank ? `<div><strong>${shOrd(C.regionRank)}</strong><span>of ${C.regionOf} in ${esc(C.regionName)}</span></div>` : ''}<div><strong>${n1(Y.avg)}</strong><span>Your average · everyone else ${n1(O?.avg)}</span></div><div><strong>${n1(T?.avg)}</strong><span>Average of the top 10% of stores</span></div></div>
    <div class="grid-wrap"><table class="sh-table sh-cmp"><thead><tr><th></th><th>You</th><th>Other stores</th><th>Top 10%</th><th>Difference</th></tr></thead><tbody>
      ${row('Total score', Y.avg, O.avg, T?.avg, n1, 'high')}${sec('service')}${sec('quality')}${sec('cleanliness')}${sec('satisfaction')}
      ${row('Perfect 100s', Y.perfect, O.perfect, T?.perfect, pct, 'high')}
      ${Y.wait != null && O.wait != null ? row('Average wait', Y.wait, O.wait, T?.wait, x => shWait(Math.round(x)), 'low') : ''}
      ${Y.upsell != null && O.upsell != null ? row('Offered fries, drink and shake', Y.upsell, O.upsell, T?.upsell, pct, 'high') : ''}</tbody></table></div>
    <div class="fs-two sh-cmp-two"><div><h3>Where you lose more than other stores</h3>${qList(C.trail, true)}</div><div><h3>Where you beat them</h3>${qList(C.lead, false)}</div></div>
    <h3>Leaderboard</h3><div class="grid-wrap"><table class="sh-table">${head}<tbody>${short}</tbody></table></div>
    ${C.ranked.length > top10.length ? `<details class="sh-board"><summary>All ${C.ranked.length} ranked stores</summary><div class="grid-wrap"><table class="sh-table">${head}<tbody>${board}</tbody></table></div></details>` : ''}</section>`;
}
function shReportHtml(s) {
  const R = s.report;
  const misses = R.misses.length ? `<ul class="fs-finds sh-report-misses">${R.misses.map(m => `<li><strong>${esc(m.label)}</strong> <span class="fs-tag ${m.lost ? 'bad' : 'muted'}">${m.lost ? '−' + m.lost : 'not scored'}</span><br><small>${esc(m.answer)}${m.why ? ' · ' + esc(m.why) : ''}</small></li>`).join('')}</ul>` : '<p class="good">Nothing missed.</p>';
  const comments = R.comments.length ? `<details><summary>What the shopper wrote</summary>${R.comments.map(c => `<p><strong>${esc(c.label)}.</strong> ${esc(c.text)}</p>`).join('')}</details>` : '';
  return `<div class="sh-report"><h3>From the shop report</h3><p class="subtle">${R.time ? esc(R.time) + ' · ' : ''}${R.wait ? 'order took ' + esc(R.wait) + ' · ' : ''}${R.cashier ? 'cashier ' + esc(R.cashier) + ' · ' : ''}${R.source === 'pdf' ? 'from the report PDF' : 'from the data dump'}${R.ref ? ' · #' + esc(R.ref) : ''}</p>${misses}${comments}</div>`;
}
async function shUploadReports() {
  const state = $('#save-state'); if (state) state.textContent = 'Reading reports…';
  try {
    let r = await call('shopperReportsOpen');
    if (state) state.textContent = 'Saved locally';
    if (!r) return;
    if (r.needsStore) { shStoreModal(r); return; }
    await shReportsDone(r);
  } catch (e) { if (state) state.textContent = 'Not saved — see message'; throw e; }
}
function shStoreModal(r) {
  modal(`<form id="sh-store-form" data-token="${esc(r.token)}"><div class="eyebrow">Secret Shopper / Shop reports</div><h2>Which store is yours?</h2>
    <p class="muted">This file has ${r.found} shops from ${r.stores.length} stores. Your store's shops are added to your tracker; the others are kept only as a summary, so you can see how you compare.</p>
    <label>Your store<select name="store" required>${r.guess ? '' : '<option value="">Choose your store…</option>'}${r.stores.map(s => `<option value="${esc(s.id)}" ${s.id === r.guess ? 'selected' : ''}>${esc(s.name)} (#${esc(s.id)}) · ${s.shops} shops</option>`).join('')}</select></label>
    <p class="subtle">You're only asked once. You can change it later under “How you compare”.</p>
    ${formFooter('Add my shops', '')}</form>`);
}
async function shReportsDone(r) {
  try {
    shView = { kind: 'all', year: null, index: 1 };
    await shopperPage();
    const done = r.added + r.matched;
    const others = r.stores ? `<p class="subtle">The other ${r.otherShops.toLocaleString('en-US')} shops from ${r.stores - 1} stores are kept as a summary for “How you compare”.</p>` : '';
    if (done) sound('success'); else sound('attention');
    modal(`<div><div class="eyebrow">Secret Shopper / Shop reports</div><h2>${done ? `${r.found} shop report${r.found === 1 ? '' : 's'} read` : 'Nothing could be added'}</h2>
      ${done ? `<div class="metrics"><div class="metric"><strong>${r.added}</strong><span>New shops added</span></div><div class="metric"><strong>${r.matched}</strong><span>Joined to shops already here</span></div>${r.skipped.length ? `<div class="metric"><strong>${r.skipped.length}</strong><span>Not completed, skipped</span></div>` : ''}</div>` : ''}
      ${others}${r.added ? '<p class="subtle">New shops have nobody on shift yet. Open a shop to tick who was working, so the averages and the bonus include them.</p>' : ''}
      ${r.mismatches.length ? `<div class="notice"><strong>Scores that differ from your tracker</strong> (your tracker's score was kept)<ul>${r.mismatches.map(m => `<li>${esc(shShortDate(m.date))} ${esc(m.meal)}: tracker ${m.tracker ?? 'N/A'}, report ${m.report}</li>`).join('')}</ul></div>` : ''}
      ${r.errors.length ? `<div class="notice bad"><ul>${r.errors.map(e => `<li><strong>${esc(e.name)}</strong>: ${esc(e.error)}</li>`).join('')}</ul></div>` : ''}
      <div class="actions"><button class="primary" data-action="close-modal">OK</button></div></div>`);
  } catch (e) { toast(e.message); sound('attention'); }
}

// ---------- Add / edit a shop ----------
function shopModal(shop) {
  const s = shop || { date: today(), meal: 'Lunch', score: null, sub: {}, team: [], pool: SH.pool };
  const chosen = new Set(s.team);
  const people = SH.people.filter(p => p.active || chosen.has(p.id));
  const box = g => { const list = people.filter(p => p.group === g).sort((a, b) => a.name.localeCompare(b.name)); return list.length ? `<fieldset class="sh-team"><legend>${g}</legend>${list.map(p => `<label class="check"><input type="checkbox" name="team" value="${p.id}" ${chosen.has(p.id) ? 'checked' : ''}>${esc(p.name)}</label>`).join('')}</fieldset>` : ''; };
  const notScored = shop && s.score == null;
  modal(`<form id="sh-shop-form" data-id="${s.id || ''}"><div class="eyebrow">Secret Shopper</div><h2>${s.id ? 'Edit' : 'Add'} a shop</h2>
    <div class="form-grid"><label>Date<input name="date" type="date" required value="${esc(s.date)}"></label>
    <label>Meal<select name="meal"><option ${s.meal === 'Lunch' ? 'selected' : ''}>Lunch</option><option ${s.meal === 'Dinner' ? 'selected' : ''}>Dinner</option></select></label>
    <label>Total score (0–100)<input name="score" type="number" min="0" max="100" step="1" inputmode="decimal" value="${s.score ?? ''}" ${notScored ? 'disabled' : ''}></label>
    <label>Bonus pool for a 100 ($)<input name="pool" type="number" min="0" max="100000" step="0.01" required value="${s.pool}"></label>
    <label class="check full"><input name="na" type="checkbox" ${notScored ? 'checked' : ''}>Not scored (N/A). The shop is listed but left out of every average.</label>
    <label class="check full"><input name="phantom" type="checkbox" ${s.phantom ? 'checked' : ''}>Phantom shop: the night shop 30 minutes before close, checking that closing didn't start early.</label></div>
    <details><summary>Service, quality, cleanliness and satisfaction (optional)</summary><div class="form-grid">${['service', 'quality', 'cleanliness', 'satisfaction'].map(k => `<label>${k[0].toUpperCase() + k.slice(1)}<input name="sub-${k}" type="number" min="0" max="100" step="1" value="${s.sub?.[k] ?? ''}"></label>`).join('')}</div></details>
    ${s.report ? shReportHtml(s) : ''}
    <h3>Who was on shift?</h3>${people.length ? `<div class="sh-teams">${box('Managers')}${box('Crew')}</div><p class="subtle"><span id="sh-count">${chosen.size}</span> selected. A perfect 100 splits the pool equally between them.</p>` : '<p class="notice">Add the people who work shops first.</p><button type="button" data-action="sh-people">Add people</button>'}
    ${formFooter('Save shop', s.id ? '<button type="button" class="danger" data-action="sh-delete" data-id="' + s.id + '">Delete</button><span class="spacer"></span>' : '')}</form>`);
}
function shopPayload(f) {
  const d = Object.fromEntries(new FormData(f));
  const na = !!d.na;
  if (!na && d.score === '') throw Error('Enter the total score, or tick “Not scored”.');
  const sub = {}; for (const k of ['service', 'quality', 'cleanliness', 'satisfaction']) if (d['sub-' + k] !== '') sub[k] = Number(d['sub-' + k]);
  return { id: f.dataset.id || undefined, date: d.date, meal: d.meal, score: na ? null : Number(d.score), sub, pool: Number(d.pool), phantom: !!d.phantom, team: new FormData(f).getAll('team') };
}

// ---------- People ----------
function peopleModal(editId) {
  const edit = SH.people.find(p => p.id === editId);
  const taken = new Set(SH.people.map(p => p.employeeId).filter(Boolean)), names = new Set(SH.people.map(p => p.name.toLowerCase()));
  const roster = (S.employees || []).filter(e => e.active !== false && !taken.has(e.id) && !names.has(e.name.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  const rows = g => { const list = SH.people.filter(p => p.group === g).sort((a, b) => a.name.localeCompare(b.name)); return list.length ? `<tr class="sh-group"><th colspan="2">${g}</th></tr>${list.map(p => `<tr class="${p.active ? '' : 'sh-dim'}"><td>${esc(p.name)}${p.active ? '' : ' <small>(archived)</small>'}${p.employeeId ? ' <small>· in Employee Database</small>' : ''}</td><td class="sh-actions"><button class="tiny" data-action="sh-person-edit" data-id="${p.id}">Edit</button><button class="tiny" data-action="sh-person-active" data-id="${p.id}">${p.active ? 'Archive' : 'Restore'}</button></td></tr>`).join('')}` : ''; };
  modal(`<div class="eyebrow">Secret Shopper</div><h2>People</h2><p class="muted">Everyone who can be on a shop. Archiving hides someone from new shops and keeps their history.</p>
    <div class="grid-wrap sh-people-list">${SH.people.length ? `<table class="sh-table"><tbody>${rows('Managers')}${rows('Crew')}</tbody></table>` : '<div class="empty">No one yet. Add people below.</div>'}</div>
    <form id="sh-person-form" data-id="${edit?.id || ''}" data-employee="${edit?.employeeId || ''}" data-active="${edit ? edit.active : true}"><h3>${edit ? 'Edit ' + esc(edit.name) : 'Add a person'}</h3><div class="form-grid"><label>Name<input name="name" required maxlength="120" value="${esc(edit?.name || '')}" placeholder="Last, First"></label><label>Group<select name="group"><option ${edit?.group === 'Managers' ? 'selected' : ''}>Managers</option><option ${edit?.group !== 'Managers' ? 'selected' : ''}>Crew</option></select></label></div>
    ${roster.length && !edit ? `<label>Or add from your Employee Database<select data-sh="roster-add"><option value="">Choose an employee…</option>${roster.map(e => `<option value="${e.id}">${esc(e.name)}</option>`).join('')}</select></label>` : ''}
    <p class="form-error" role="alert"></p><div class="actions">${edit ? '<button type="button" data-action="sh-people">Cancel edit</button>' : ''}<button type="button" data-action="close-modal">Done</button><button class="primary" type="submit">${edit ? 'Save' : 'Add person'}</button></div></form>`);
}

// ---------- Import ----------
function importModal() {
  const p = shImport.plan;
  const monthList = p.months.filter(m => m.shops).map(m => `${esc(m.sheet)} ${m.shops}`).join(' · ') || 'none';
  modal(`<form id="sh-import-form"><div class="eyebrow">Secret Shopper / Import</div><h2>${esc(shImport.fileName)}</h2>
    <div class="metrics"><div class="metric"><strong>${p.add}</strong><span>Shops to add</span></div><div class="metric"><strong>${p.skip}</strong><span>Already here</span></div><div class="metric"><strong>${p.newPeople}</strong><span>New people</span></div></div>
    <p class="muted">Found ${p.shops} shop${p.shops === 1 ? '' : 's'} (${monthList})${p.first ? `, ${esc(longDate(p.first))} to ${esc(longDate(p.last))}` : ''}.</p>
    <p class="subtle">Nothing already in your tracker is changed or removed. A shop that has the same date and meal is skipped. Macros in the workbook are never opened or run; only the saved values are read.</p>
    ${p.warnings.length ? `<div class="notice"><strong>Please check</strong><ul>${p.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
    ${formFooter('Import', '')}</form>`);
  if (!p.add && !p.newPeople) { const b = document.querySelector('#sh-import-form button.primary'); if (b) { b.disabled = true; b.title = 'Everything in this file is already here.'; } }
}

// ---------- Events ----------
document.addEventListener('click', async event => {
  const b = event.target.closest('[data-action^="sh-"]'); if (!b || b.disabled) return;
  const a = b.dataset.action, id = b.dataset.id;
  try {
    if (a === 'sh-kind') {
      const latest = SH?.report?.shops?.at(-1)?.date, now = new Date();
      shView = { kind: id, year: shView.year, index: id === 'month' ? (latest ? Number(latest.slice(5, 7)) : now.getMonth() + 1) : id === 'quarter' ? Math.ceil((latest ? Number(latest.slice(5, 7)) : now.getMonth() + 1) / 3) : 1 };
      await shopperPage();
    }
    if (a === 'sh-new') { if (!SH) SH = await call('shopperState', { view: shView }); shopModal(); }
    if (a === 'sh-edit') shopModal(SH.report.shops.find(s => s.id === id));
    if (a === 'sh-delete') {
      if (!await confirmModal('Delete this shop?', 'It is removed from every average and from the bonus totals. This cannot be undone.', 'Delete shop')) return;
      await shopperCall('shopperDeleteShop', { id }); $('#modal').close(); await shopperPage(); sound('soft'); toast('Shop deleted.');
    }
    if (a === 'sh-people') { if (!SH) SH = await call('shopperState', { view: shView }); peopleModal(); }
    if (a === 'sh-person-edit') peopleModal(id);
    if (a === 'sh-person-active') {
      const p = SH.people.find(x => x.id === id);
      await shopperCall('shopperSavePerson', { ...p, active: !p.active }); await shopperPage(); peopleModal(); sound('success');
    }
    if (a === 'sh-reports') { b.disabled = true; try { await shUploadReports(); } finally { b.disabled = false; } }
    if (a === 'sh-import') {
      const opened = await call('shopperImportOpen');
      if (!opened) return;
      shImport = opened; importModal();
    }
  } catch (e) { toast(e.message); sound('attention'); }
});
document.addEventListener('change', async event => {
  const t = event.target;
  if (t.matches?.('#sh-shop-form input[name=na]')) { const score = $('#sh-shop-form input[name=score]'); score.disabled = t.checked; if (t.checked) score.value = ''; }
  if (t.matches?.('#sh-shop-form input[name=team]')) { const n = document.querySelectorAll('#sh-shop-form input[name=team]:checked').length; const c = $('#sh-count'); if (c) c.textContent = n; }
  if (t.dataset?.sh === 'home') {
    try { await shopperCall('shopperSetHome', { id: t.value }); await shopperPage(); toast('Comparison now shows ' + t.selectedOptions[0].text + '.'); }
    catch (err) { toast(err.message); sound('attention'); }
  }
  if (t.dataset?.sh === 'year' || t.dataset?.sh === 'index') {
    shView = { ...shView, [t.dataset.sh]: Number(t.value) };
    try { await shopperPage(); } catch (e) { toast(e.message); }
  }
  if (t.dataset?.sh === 'roster-add' && t.value) {
    const e = S.employees.find(x => x.id === t.value);
    try { await shopperCall('shopperSavePerson', { name: e.name, group: 'Crew', employeeId: e.id }); await shopperPage(); peopleModal(); sound('success'); toast(`${e.name} added.`); }
    catch (err) { toast(err.message); sound('attention'); }
  }
});
document.addEventListener('submit', async event => {
  const f = event.target; if (!f.id?.startsWith('sh-')) return;
  const error = f.querySelector('.form-error');
  try {
    if (f.id === 'sh-shop-form') {
      await shopperCall('shopperSaveShop', shopPayload(f));
      $('#modal').close(); await shopperPage(); sound('success'); toast('Shop saved.');
    }
    if (f.id === 'sh-person-form') {
      const d = Object.fromEntries(new FormData(f));
      await shopperCall('shopperSavePerson', { id: f.dataset.id || undefined, name: d.name, group: d.group, employeeId: f.dataset.employee || undefined, active: f.dataset.active !== 'false' });
      await shopperPage(); peopleModal(); sound('success');
    }
    if (f.id === 'sh-pool-form') {
      await shopperCall('shopperSetPool', { pool: Number(new FormData(f).get('pool')) }); await shopperPage(); sound('success'); toast('Bonus pool saved for new shops.');
    }
    if (f.id === 'sh-store-form') {
      const store = new FormData(f).get('store'); if (!store) throw Error('Choose your store.');
      f.querySelector('button.primary').disabled = true;
      const result = await shopperCall('shopperReportsChoose', { token: f.dataset.token, store });
      $('#modal').close(); await shReportsDone(result);
    }
    if (f.id === 'sh-import-form') {
      const result = await shopperCall('shopperImportApply', { token: shImport.token });
      shImport = null; $('#modal').close(); shView = { kind: 'year', year: null, index: 1 }; await shopperPage(); sound('success');
      toast(`Imported ${result.added} shop${result.added === 1 ? '' : 's'}${result.skipped ? ` (${result.skipped} already here)` : ''}${result.people ? ` and ${result.people} ${result.people === 1 ? 'person' : 'people'}` : ''}.`);
    }
  } catch (e) { if (error) error.textContent = e.message; else toast(e.message); sound('attention'); }
});
