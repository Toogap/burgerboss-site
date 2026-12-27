/* Blendex tab: the monthly company ranking (imported from the monthly workbook) and the weekly RC scorecard (read from the weekly site).
   The numbers are worked out in src/blendex.cjs and src/blendex-weekly.cjs (shown here as they come back); this file only draws them and sends requests. */
let BX = null;                 // last reply from blendexState (monthly)
let BXW = null;                // last reply from blendexWeeklyState (weekly)
let bxView = 'monthly';        // 'monthly' | 'weekly'
let bxPeriod = null;           // the month being looked at (null = newest)
let bxScope = 'group';         // leaderboard: 'group' (the home store's director) or 'all'
let bxShowAll = false;         // leaderboard: every row instead of the neighbourhood
let bxImport = null;           // an import waiting for "Import"
let bxSeeding = false;
const bxCheered = new Set();  // months already celebrated this session
const BX_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const bxPts = n => n == null ? '–' : String(Number(n.toFixed(1)));
const bxAvg = n => n == null ? '–' : String(Math.round(n * 100) / 100);
const bxPct = n => n == null ? '–' : Math.round(n * 100) + '%';
const bxTone = n => n == null ? 'none' : n >= 1 ? 'ok' : n >= 0.5 ? 'warn' : 'bad';
const bxRankTone = (rank, of) => !of ? 'none' : rank / of <= 0.25 ? 'top' : rank / of <= 0.5 ? 'good' : rank / of <= 0.75 ? 'ok' : 'low';
const bxWhen = iso => iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
const bxDay = day => day ? new Date(day + 'T12:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
const bxNum = n => n == null ? '–' : String(Number(Math.abs(n) >= 10 ? n.toFixed(1) : n.toFixed(3)));
// Rank moves the other way round from a score: a smaller number is better, so a drop in the number is the good news.
function bxMove(now, before, unit = 'since') {
  if (before == null) return '';
  const d = before - now;
  return d > 0 ? `<span class="bx-move up">▲ ${d} spot${d === 1 ? '' : 's'} ${unit}</span>` : d < 0 ? `<span class="bx-move down">▼ ${-d} spot${d === -1 ? '' : 's'} ${unit}</span>` : `<span class="bx-move flat">no change ${unit}</span>`;
}
const bxChips = (pts, average) => (pts || []).map((p, i) => `<span class="bx-chip ${bxTone(p)}" title="${esc((average?.pts?.[i] != null ? 'Average store: ' + bxPts(average.pts[i]) : '') + '')}">${bxPts(p)}</span>`).join('');

async function bxCall(command, payload) {
  const done = $('#save-state'); if (done) done.textContent = 'Saving…';
  try { const v = await call(command, payload); if (done) done.textContent = 'Saved locally'; return v; }
  catch (e) { if (done) done.textContent = 'Not saved — see message'; throw e; }
}

// ---------- Page ----------
async function blendexPage() {
  try {
    BX = await call('blendexState', { period: bxPeriod });
    if (BX.needsSeed && !bxSeeding) {
      bxSeeding = true;
      try {
        const before = BX.hasData, r = await bxCall('blendexSeed'); BX = await call('blendexState', { period: bxPeriod });
        if (r.added) toast(before ? `Added ${r.labels.join(', ')} to Blendex.` : `Loaded ${r.added} month${r.added === 1 ? '' : 's'} of Blendex history from the workbooks you sent.`);
      }
      finally { bxSeeding = false; }
    }
    if (bxView === 'weekly') BXW = await call('blendexWeeklyState');
  } catch (e) { if (mode === 'blendex') $('#app').innerHTML = `<div class="profile"><p class="form-error" role="alert">${esc(e.message)}</p></div>`; return; }
  if (mode !== 'blendex') return;
  bxPeriod = BX.hasData ? BX.period : null;
  const head = bxHead();
  $('#app').innerHTML = `<div class="profile blendex">${head}${bxView === 'weekly' ? bxWeeklyHtml() : bxMonthlyHtml()}</div>`;
  if (typeof Originkit !== 'undefined') {
    Originkit.mount($('#app'));
    if (bxView === 'monthly') { bxMountCard(); bxMountBand(); }
    // Gold confetti (Originkit) the first time a month is shown in which the store climbed since the month before.
    const m = BX.mine, p = BX.previous;
    if (bxView === 'monthly' && m && p && m.rank < p.rank && !bxCheered.has(BX.period)) { bxCheered.add(BX.period); setTimeout(() => Originkit.confetti(), 600); }
  }
  if (bxView === 'weekly') bxMaybeSyncWeekly();
}

function bxHead() {
  const monthly = bxView === 'monthly';
  const tabs = `<div class="tabs bx-kinds" data-ok-shuttle="bx-view" role="tablist" aria-label="Blendex view"><button type="button" role="tab" aria-selected="${monthly}" class="${monthly ? 'active' : ''}" data-action="bx-view" data-id="monthly">Monthly</button><button type="button" role="tab" aria-selected="${!monthly}" class="${!monthly ? 'active' : ''}" data-action="bx-view" data-id="weekly">Weekly</button></div>`;
  const actions = monthly ? `<div class="row"><button class="primary" data-action="bx-import">⇪ Import month</button></div>` : `<div class="row"><button class="quiet" data-action="bx-weekly-sync" ${BXW?.syncing ? 'disabled' : ''}>⟳ Refresh weekly</button></div>`;
  const copy = monthly
    ? `<h1>Ranked against everyone, once a month.</h1><p class="muted">The company-wide Blendex, boiled down to the one store you actually work in. Import each month's workbook and this stays current. The other ${BX?.hasData ? BX.of - 1 : 'hundred or so'} stores are here for context, mostly so you can feel something.</p>`
    : `<h1>The same verdict, delivered weekly.</h1><p class="muted">The RC region's scorecard for the bonus period so far, read straight from the weekly Blendex site in the background. Shirley is highlighted. You may squint.</p>`;
  return `<div class="row between"><div><div class="eyebrow">Blendex</div>${copy}</div>${actions}</div><div class="row sh-controls">${tabs}${monthly && BX?.hasData ? bxMonthPicker() : ''}</div>`;
}
function bxMonthPicker() {
  return `<label class="sh-pick">Month<select data-bx="period">${BX.months.map(m => `<option value="${m.period}" ${m.period === BX.period ? 'selected' : ''}>${esc(m.label)}${m.hasHome ? '' : ' (no Shirley)'}</option>`).join('')}</select></label>`;
}

// ---------- Monthly ----------
function bxMonthlyHtml() {
  if (!BX.hasData) return `<div class="empty sh-empty"><strong>No Blendex on file yet.</strong><br>Import this month's GHG Blendex workbook (.xlsx) or saved page (.html) and find out where you stand among strangers.<div class="row sh-empty-actions"><button class="primary" data-action="bx-import">⇪ Import month</button></div></div>`;
  if (!BX.mine) return `${bxNoHome()}${bxMonthsPanel()}`;
  const m = BX.mine, p = BX.previous, avg = BX.average;
  const tone = bxRankTone(m.rank, BX.of), beat = bxBeat(m.rank, BX.of), key = `bx-${BX.period}-${m.code}`;
  // The numbers roll from last month's (Originkit Rolling Counter); the meters sweep in (Wake Slider). Each animates once per month shown.
  const rollFrom = (to, from, k, extra = '') => `data-ok-roll="${to}" data-ok-from="${from ?? ''}" data-ok-key="${key}-${k}"${extra}`;
  const hero = `<section class="panel bx-hero"><div class="bx-rank ${tone}"><span class="bx-rank-n" ${rollFrom(m.rank, p?.rank, 'rank', ' data-ok-prefix="#" data-ok-glow="2"')}>#${m.rank}</span><span class="bx-rank-of">of ${BX.of} stores company-wide</span>
      <span class="bx-rank-meter" data-ok-wake="${beat}" data-ok-tone="${bxBeatTone(beat)}" data-ok-label="Better than ${beat}% of stores" data-ok-key="${key}-beat"></span><span class="bx-rank-of">better than ${beat}% of them</span></div>
    <div class="bx-hero-facts"><div class="metrics sh-metrics">
      <div class="metric bx-ring-metric"><div class="radial-progress bx-ring ${bxBeatTone(Math.round(m.pct * 100))}" data-ring="${Math.round(m.pct * 100)}" data-ok-key="${key}-ring" aria-label="${bxPct(m.pct)} of the points">${bxPct(m.pct)}</div><div><strong><span ${rollFrom(m.total, p?.total, 'pts', m.total % 1 ? ' data-ok-decimals="1"' : '')}>${bxPts(m.total)}</span><small> / 6</small></strong><span>Points</span></div></div>
      <div class="metric"><strong>${m.groupRank ? `<span ${rollFrom(m.groupRank, p?.groupRank, 'group', ' data-ok-prefix="#"')}>#${m.groupRank}</span>` : '–'}<small>${BX.group.size ? ' of ' + BX.group.size : ''}</small></strong><span>${BX.group.director ? esc(BX.group.director) + "'s stores" : 'Your group'}</span></div>
      <div class="metric"><strong>${BX.best ? '#' + BX.best.rank : '–'}</strong><span>${BX.best ? 'Best · ' + esc(BX.best.label) : 'Best month'}</span></div></div>
      <p class="bx-line">${esc(m.name)} · ${esc(BX.label)} ${p ? '· ' + bxMove(m.rank, p.rank, 'since ' + esc(p.label.split(' ')[0])) : ''}</p></div></section>`;
  const cats = `<section class="panel bx-six"><div class="bx-six-card"><div class="bx-holo" id="bx-holo"></div><p class="subtle">Tap the card to flip it. Its bars show how much of the company ${esc(m.name)} beat in each thing.</p></div>
    <div class="bx-six-main"><h2>The six things you're graded on</h2><p class="muted">One point each: full point green, half a point yellow, nothing red. The small number is what the average store got; the bars show how many stores you beat.</p>
    <div class="bx-cats">${BX.categories.map((c, i) => { const b = m.rks?.[i] != null ? bxBeat(m.rks[i], BX.of) : null; return `<div class="bx-cat ${bxTone(m.pts[i])}"><span>${esc(c)}</span><strong>${bxPts(m.pts[i])}</strong>${b == null ? '' : `<span class="bx-cat-meter" data-ok-wake="${b}" data-ok-tone="${bxBeatTone(b)}" data-ok-bars="22" data-ok-label="${esc(c)}: better than ${b}% of stores" data-ok-key="${key}-cat${i}"></span>`}<small>avg ${bxAvg(avg?.pts?.[i])}${m.rks?.[i] != null ? ` · rank ${m.rks[i]} · beat ${b}%` : ''}</small></div>`; }).join('')}</div>
    ${m.raw ? `<details class="bx-raw"><summary>The numbers behind the points</summary><div class="grid-wrap"><table class="sh-table"><thead><tr><th>Measure</th><th>Number in the workbook</th><th>Rank</th><th>Points</th></tr></thead><tbody>${BX.categories.map((c, i) => `<tr><td>${esc(c)}</td><td>${bxNum(m.raw[i])}</td><td>${m.rks?.[i] ?? '–'}</td><td>${bxPts(m.pts[i])}</td></tr>`).join('')}</tbody></table></div><p class="subtle">Shown exactly as the workbook's Rank sheet has them; lower is better for the first four, higher for Shopper and Steritech.</p></details>` : ''}</div></section>`;
  return `${hero}${bxBand()}${cats}${bxDiffPanel()}${bxTrendPanel()}${bxBoard()}${bxMonthsPanel()}`;
}
// Three figures from the months on file, as slabs (Originkit Plinth Tally): best place, months in the top 20, average points.
function bxBand() {
  const t = BX.trend || [];
  if (t.length < 2 || !BX.best) return '';
  const top = t.filter(x => x.rank <= 20).length, avg = t.reduce((s, x) => s + x.total, 0) / t.length;
  const cell = (text, title, sub) => `<div class="bx-band-cell"><span class="bx-tally" data-tally="${esc(text)}">${esc(text)}</span><strong>${esc(title)}</strong><span>${esc(sub)}</span></div>`;
  return `<section class="bx-band" aria-label="${esc(BX.mine.name)} across the months on file">
    ${cell('#' + BX.best.rank, 'Best place', BX.best.label)}
    ${cell(String(top), 'Months in the top 20', `of ${t.length} on file`)}
    ${cell(avg.toFixed(1), 'Average points', `out of 6, over ${t.length} months`)}</section>`;
}
// Two colourways alternate along each figure, as on the poster the piece is drawn after: BurgerBoss red, then burger gold.
const BX_SLABS = [{ from: '#B30D2B', to: '#FF4D5E', rim: '#FDBB03', lean: -28 }, { from: '#FB3E04', to: '#FBCD08', rim: '#B30D2B', lean: 28 }];
function bxMountBand() {
  document.querySelectorAll('.bx-tally[data-tally]').forEach(el => {
    const text = el.dataset.tally; el.removeAttribute('data-tally');
    Originkit.tally(el, { glyphs: [...text].map((c, i) => ({ character: c, ...BX_SLABS[i % 2], ...(c === '.' ? { lean: 0 } : {}) })), label: text, stack: 'row', spacing: 2, depth: 3, scale: 92, animate: Originkit.reduced() ? false : !bxBandSeen.has(BX.period + text) });
    bxBandSeen.add(BX.period + text);
  });
}
const bxBandSeen = new Set();
// Last month and this month as two scorecards on top of each other (daisyUI Diff): drag the handle to wipe between them.
function bxDiffPanel() {
  const m = BX.mine, p = BX.previous;
  if (!m || !p?.pts) return '';
  const short = ['Prod', 'COGS', 'Compl', 'Prob', 'Shop', 'Ster'];
  const card = (label, rank, total, pts, old) => `<div class="bx-dcard${old ? ' old' : ''}"><span class="bx-dcard-month">${esc(label)}</span><strong>#${rank}</strong><span class="bx-dcard-pts">${bxPts(total)} / 6 points</span>
    <span class="bx-dcard-chips">${short.map((c, i) => `<span><b class="bx-chip ${bxTone(pts[i])}">${bxPts(pts[i])}</b>${c}</span>`).join('')}</span></div>`;
  return `<section class="panel"><h2>${esc(p.label.split(' ')[0])} vs ${esc(BX.label.split(' ')[0])}</h2><p class="muted">Drag the handle in the middle to wipe between the two months. ${esc(p.label)} is on the left.</p>
    <figure class="diff bx-diff" tabindex="0" aria-label="${esc(p.label)}: #${p.rank}, ${bxPts(p.total)} points. ${esc(BX.label)}: #${m.rank}, ${bxPts(m.total)} points.">
      <div class="diff-item-1" role="img" tabindex="0">${card(p.label, p.rank, p.total, p.pts, true)}</div>
      <div class="diff-item-2" role="img">${card(BX.label, m.rank, m.total, m.pts, false)}</div>
      <div class="diff-resizer"></div></figure></section>`;
}
// Share of the other stores a place beats: #1 of 105 beats 100%, #105 beats 0%.
const bxBeat = (rank, of) => of > 1 ? Math.round((of - rank) / (of - 1) * 100) : 100;
const bxBeatTone = b => b >= 60 ? 'good' : b >= 30 ? 'warn' : 'bad';
// The store card (Originkit Holo Flip Badge): front = this month's six things, back = the month in a sentence.
function bxMountCard() {
  const el = $('#bx-holo');
  if (!el || typeof Originkit === 'undefined' || !BX?.mine) return;
  const m = BX.mine, p = BX.previous, of = BX.of, since = p ? p.label.split(' ')[0] : '';
  const code = (/^([A-Z]{2})[-\s]+(\d{3,5})/.exec(m.label) || []).slice(1).join('-') || m.code;
  const short = ['Prod', 'COGS', 'Compl', 'Prob', 'Shop', 'Ster'];
  const points = !p ? `${bxPts(m.total)} of 6 points.` : p.total === m.total ? `${bxPts(m.total)} of 6 points, the same as ${since}.` : `${bxPts(m.total)} of 6 points, ${p.total > m.total ? 'down' : 'up'} from ${bxPts(p.total)}.`;
  const place = !p ? `Ranked #${m.rank} of ${of}.` : p.rank === m.rank ? `Held #${m.rank} since ${since}.` : `${p.rank < m.rank ? 'Fell' : 'Rose'} from #${p.rank} to #${m.rank} since ${since}.`;
  Originkit.badge(el, {
    name: m.name, type: `${code} · ${m.region || ''} · Tier ${m.tier || '–'}`, pips: m.pts,
    stats: BX.categories.map((c, i) => ({ label: short[i], value: m.rks?.[i] != null ? bxBeat(m.rks[i], of) : Math.round((m.pts[i] ?? 0) * 100) })),
    number: `#${m.rank} / ${of}`, note: BX.label, art: `<img class="full" src="assets/card-store.jpg" alt="">`,
    back: { setName: 'GHG Blendex', edition: BX.label, rarityLabel: `Better than ${bxBeat(m.rank, of)}%`, flavour: `${points} ${place}`, number: `#${m.rank}`, numberLabel: `Place of ${of}` },
    label: `${m.name} store card for ${BX.label}: ${points} ${place} Press to flip the card.`
  });
}
function bxNoHome() {
  return `<section class="panel"><h2>${esc(BX.label)} has no row for your store.</h2><p class="muted">Pick your store so the page knows who to highlight.</p>${bxHomeSelect()}</section>`;
}
function bxHomeSelect() {
  return `<label class="sh-pick">Your store<select data-bx="home">${BX.homeChosen || BX.home ? '' : '<option value="">Choose your store…</option>'}${BX.stores.map(s => `<option value="${s.code}" ${s.code === BX.home ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>`;
}

// Rank over time. A smaller number is better, so the line climbs as the rank improves.
function bxTrendPanel() {
  const t = BX.trend;
  if (t.length < 2) return `<section class="panel"><h2>Trend</h2><p class="muted">Import another month and a line appears. A single point can't disappoint you in a direction.</p></section>`;
  const W = 760, H = 210, L = 38, R = 18, T = 26, B = 34;
  const idx = x => Number(x.period.slice(0, 4)) * 12 + Number(x.period.slice(5, 7)) - 1;
  const lo = idx(t[0]), hi = idx(t.at(-1)), span = Math.max(1, hi - lo);
  const ranks = t.map(x => x.rank), best = Math.max(1, Math.min(...ranks) - 3), worst = Math.max(...ranks) + 3;
  const X = x => L + (idx(x) - lo) / span * (W - L - R), Y = r => T + (r - best) / Math.max(1, worst - best) * (H - T - B);
  const line = t.map(x => `${X(x).toFixed(1)},${Y(x.rank).toFixed(1)}`).join(' ');
  const grid = [best, Math.round((best + worst) / 2), worst].map(r => `<line class="bx-grid" x1="${L}" x2="${W - R}" y1="${Y(r).toFixed(1)}" y2="${Y(r).toFixed(1)}"/><text class="bx-axis" x="${L - 6}" y="${(Y(r) + 4).toFixed(1)}" text-anchor="end">#${r}</text>`).join('');
  const dots = t.map(x => `<g><circle class="bx-dot ${x.period === BX.period ? 'current' : ''}" cx="${X(x).toFixed(1)}" cy="${Y(x.rank).toFixed(1)}" r="${x.period === BX.period ? 6 : 4}"><title>${esc(x.label)}: #${x.rank} of ${x.of}, ${bxPts(x.total)} points</title></circle>
    <text class="bx-val" x="${X(x).toFixed(1)}" y="${(Y(x.rank) - 11).toFixed(1)}" text-anchor="middle">${x.rank}</text><text class="bx-axis" x="${X(x).toFixed(1)}" y="${H - 10}" text-anchor="middle">${esc(x.short)}</text></g>`).join('');
  return `<section class="panel"><h2>Where you've been</h2><p class="muted">Company rank by month (higher on the chart is better). Months with no workbook on file are simply missing, like most explanations.</p>
    <div class="bx-chart-wrap"><svg class="bx-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Company Blendex rank by month">${grid}<polyline class="bx-line-path" points="${line}" fill="none"/>${dots}</svg></div>
    <div class="bx-tl-wrap"><ul class="timeline bx-timeline" aria-label="Rank and points, month by month">${t.map((x, i) => `<li class="${x.period === BX.period ? 'now' : ''}">${i ? '<hr>' : ''}<div class="timeline-start">${esc(x.short)}</div><div class="timeline-middle"><span class="bx-tl-dot ${bxBeatTone(bxBeat(x.rank, x.of))}"></span></div><div class="timeline-end timeline-box"><b>#${x.rank}</b><small>${bxPts(x.total)} pts</small></div>${i < t.length - 1 ? '<hr>' : ''}</li>`).join('')}</ul></div></section>`;
}

// The leaderboard shows the top three, the stores either side of yours and the last one; "Show everyone" lists every row.
function bxBoard() {
  const group = bxScope === 'group' && BX.group.size > 0;
  const rows = BX.table.filter(s => !group || s.inGroup);
  const rankOf = s => group ? s.groupRank : s.rank;
  const at = rows.findIndex(s => s.isHome);
  const keep = new Set();
  if (bxShowAll) rows.forEach((_, i) => keep.add(i));
  else { [0, 1, 2, rows.length - 1].forEach(i => i >= 0 && keep.add(i)); if (at >= 0) for (let i = at - 3; i <= at + 3; i++) if (i >= 0 && i < rows.length) keep.add(i); }
  let last = -1, body = '';
  [...keep].sort((a, b) => a - b).forEach(i => {
    const s = rows[i];
    if (i - last > 1) body += `<tr class="bx-gap"><td colspan="5">⋯ ${i - last - 1} more</td></tr>`;
    last = i;
    body += `<tr class="${s.isHome ? 'bx-home' : ''}"><td class="bx-pos">${rankOf(s)}${group ? `<small>#${s.rank}</small>` : ''}</td><td>${esc(s.name)}${s.isHome ? ' <span class="badge ok">You</span>' : ''}<small class="bx-sub">${esc(s.director)} · ${esc(s.region)}${s.tier ? ' · tier ' + esc(s.tier) : ''}</small></td><td class="bx-chips">${bxChips(s.pts)}</td><td>${bxPts(s.total)}</td><td>${bxPct(s.pct)}</td></tr>`;
  });
  if (last < rows.length - 1) body += `<tr class="bx-gap"><td colspan="5">⋯ ${rows.length - 1 - last} more</td></tr>`;
  const scope = `<div class="tabs sh-kinds" data-ok-shuttle="bx-scope" role="tablist" aria-label="Who to compare with">${BX.group.size ? `<button type="button" class="${group ? 'active' : ''}" data-action="bx-scope" data-id="group">${esc(BX.group.director)}'s ${BX.group.size}</button>` : ''}<button type="button" class="${!group ? 'active' : ''}" data-action="bx-scope" data-id="all">All ${BX.of}</button></div>`;
  return `<section class="panel"><div class="row between"><h2>Around you · ${esc(BX.label)}</h2><div class="row">${scope}<button class="quiet" data-action="bx-all">${bxShowAll ? 'Show fewer' : 'Show everyone'}</button></div></div>
    <div class="grid-wrap"><table class="sh-table bx-table"><thead><tr><th>${group ? 'RC rank' : 'Rank'}</th><th>Store</th><th>${esc(BX.categories.map(c => c.slice(0, 4)).join(' · '))}</th><th>Pts</th><th>%</th></tr></thead><tbody>${body}</tbody></table></div></section>`;
}

function bxMonthsPanel() {
  const rows = BX.months.map(m => `<tr><td>${esc(m.label)}</td><td>${m.stores} stores</td><td><small>${esc(m.file || '')}${m.importedAt ? ' · imported ' + esc(bxWhen(m.importedAt)) : ''}</small></td><td class="sh-actions"><button class="tiny" data-action="bx-remove" data-id="${m.period}" aria-label="Remove ${esc(m.label)}">Remove</button></td></tr>`).join('');
  return `<section class="panel"><details class="bx-months"><summary><strong>Months on file (${BX.months.length})</strong> · your store, imports and housekeeping</summary>
    <div class="row bx-home-pick">${BX.stores.length ? bxHomeSelect() : ''}</div>
    <p class="subtle">Importing a month that is already here replaces it, so a corrected workbook just fixes the record. Nothing is ever duplicated.</p>
    <div class="grid-wrap"><table class="sh-table"><tbody>${rows}</tbody></table></div></details></section>`;
}

// ---------- Weekly ----------
function bxWeeklyHtml() {
  const W = BXW;
  const web = window.genie?.platform === 'web';
  if (!W?.hasData) {
    const failed = W?.lastAttempt && !W.lastAttempt.ok;
    const why = web ? 'A web browser is not allowed to read the weekly site. The desktop and iPhone apps can; this page cannot.' : failed ? esc(W.lastAttempt.error) + (W.lastAttempt.detail ? ` (${esc(W.lastAttempt.detail)})` : '') : '';
    return `<div class="empty sh-empty"><strong>${W?.checked || web ? 'No weekly Blendex yet.' : 'Fetching the weekly Blendex…'}</strong><br>${why ? why + '<br>' : ''}The page is read from ${esc(W?.site || 'the weekly Blendex site')} in the background. ${web ? '' : 'It needs the internet, and no password.'}${web ? '' : '<div class="row sh-empty-actions"><button class="primary" data-action="bx-weekly-sync">Try again</button></div>'}</div>`;
  }
  const L = W.latest, me = L.stores.find(s => s.isHome), of = L.stores.length, prev = W.previous;
  const failed = W.lastAttempt && !W.lastAttempt.ok;
  const status = `<div class="hours-strip bx-status" role="status"><span><strong>${esc(L.label)}</strong>${L.reportType ? ' · ' + esc(L.reportType) : ''}</span><span class="muted">${failed ? `Offline — showing numbers synced ${esc(bxWhen(L.syncedAt))}` : `Synced ${esc(bxWhen(L.syncedAt))}`}</span></div>`;
  // Month-to-date numbers move until the month closes: say so above everything else on this view.
  const notFinal = `<div class="notice bx-not-final" role="note"><strong>Not the final score.</strong> These are ${esc(L.period?.name || 'this month')}'s numbers so far${L.through ? `, through ${esc(bxDay(L.through))}` : ''}. They are subject to change based on performance until the month closes${L.period?.publish ? `; the final Blendex publishes ${esc(L.period.publish)}` : ''}.</div>`;
  if (!me) return `${status}${notFinal}<section class="panel"><h2>Your store isn't on the weekly scorecard.</h2><p class="muted">The weekly page lists ${of} stores and none of them is the one chosen on the Monthly tab. Choose your store there.</p></section>${bxWeeklyBoard(L, of)}`;
  const tone = bxRankTone(me.rank, of), beat = bxBeat(me.rank, of), key = `bxw-${L.through}-${me.code}`;
  const hero = `<section class="panel bx-hero"><div class="bx-rank ${tone}"><span class="bx-rank-n" data-ok-roll="${me.rank}" data-ok-from="${prev?.rank ?? ''}" data-ok-prefix="#" data-ok-key="${key}-rank">#${me.rank}</span><span class="bx-rank-of">of ${of} ranked stores in the RC region${L.unranked ? ` (${L.unranked} more not ranked yet)` : ''}</span>
      <span class="bx-rank-meter" data-ok-wake="${beat}" data-ok-tone="${bxBeatTone(beat)}" data-ok-label="Better than ${beat}% of the region" data-ok-key="${key}-beat"></span><span class="bx-rank-of">better than ${beat}% of them</span></div>
    <div class="bx-hero-facts"><div class="metrics sh-metrics">
      <div class="metric"><strong>${bxPts(me.total)}<small> / ${me.outOf}</small></strong><span>Points · ${bxPct(me.pct)}</span></div>
      <div class="metric"><strong>${bxPct(L.average.pct)}</strong><span>Region average</span></div>
      <div class="metric"><strong>${esc(L.period?.name || '–')}</strong><span>${esc(L.period?.window || 'Bonus period')}</span></div></div>
      <p class="bx-line">${esc(me.name)} · through ${esc(bxDay(L.through))} ${prev ? '· ' + bxMove(me.rank, prev.rank, 'since ' + esc(bxDay(prev.through))) : ''}</p></div></section>`;
  const cats = `<section class="panel"><h2>This period, so far</h2><p class="muted">One point each, same as the monthly. The small number is the region average.</p>
    <div class="bx-cats">${L.categories.map((c, i) => `<div class="bx-cat ${bxTone(me.pts[i])}"><span>${esc(c)}</span><strong>${bxPts(me.pts[i])}</strong><small>avg ${bxAvg(L.average.pts[i])}</small></div>`).join('')}</div>
    ${me.tip ? `<p class="subtle bx-tip"><strong>Productivity:</strong> ${esc(me.tip)}</p>` : ''}</section>`;
  const cal = L.period?.name ? `<section class="panel"><h2>Bonus calendar</h2><div class="metrics sh-metrics"><div class="metric"><strong>${esc(L.period.name)}</strong><span>Current period</span></div><div class="metric"><strong>${esc(L.period.window || '–')}</strong><span>Bonus period</span></div><div class="metric"><strong>${esc(L.period.length || '–')}</strong><span>Length</span></div><div class="metric"><strong>${esc(L.period.publish || '–')}</strong><span>End-of-month Blendex</span></div></div></section>` : '';
  const hist = W.history.length > 1 ? `<section class="panel"><h2>Week by week</h2><div class="grid-wrap"><table class="sh-table"><thead><tr><th>Through</th><th>Rank</th><th>Points</th><th>%</th></tr></thead><tbody>${[...W.history].reverse().map(h => `<tr><td>${esc(bxDay(h.through) || h.label)}</td><td>#${h.rank} <small>of ${h.of}</small></td><td>${bxPts(h.total)}</td><td>${bxPct(h.pct)}</td></tr>`).join('')}</tbody></table></div></section>` : '';
  const notes = (L.note || L.sources) ? `<section class="panel"><details><summary>Where these numbers come from</summary>${L.note ? `<p class="muted">${esc(L.note)}</p>` : ''}${L.sources ? `<p class="subtle">${esc(L.sources)}</p>` : ''}<p class="subtle">Read from ${esc(W.site)}; each refresh is kept here so the weeks line up above.</p></details></section>` : '';
  return `${status}${notFinal}${hero}${cats}${bxWeeklyBoard(L, of)}${cal}${hist}${notes}`;
}
function bxWeeklyBoard(L, of) {
  const rows = L.stores.map(s => `<tr class="${s.isHome ? 'bx-home' : ''}"><td class="bx-pos">${s.rank}</td><td>${esc(s.name)}${s.isHome ? ' <span class="badge ok">You</span>' : ''}<small class="bx-sub">${esc(s.region)}${s.tier ? ' · tier ' + esc(s.tier) : ''}${s.portfolio ? ' · ' + esc(s.portfolio) : ''}</small></td><td class="bx-chips">${bxChips(s.pts, L.average)}</td><td>${bxPts(s.total)}</td><td>${bxPct(s.pct)}</td></tr>`).join('');
  return `<section class="panel"><h2>The whole region</h2><div class="grid-wrap"><table class="sh-table bx-table"><thead><tr><th>Rank</th><th>Store</th><th>${esc(L.categories.map(c => c.slice(0, 4)).join(' · '))}</th><th>Pts</th><th>%</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}
// Opening the weekly view refreshes it in the background when it has not been checked for a while.
function bxMaybeSyncWeekly() {
  const last = BXW?.lastSuccess ? Date.parse(BXW.lastSuccess) : 0;
  if (window.genie?.platform === 'web' || bxView !== 'weekly' || BXW?.syncing || (BXW?.checked && Date.now() - last < 30 * 60 * 1000)) return;
  if (BXW?.lastAttempt && !BXW.lastAttempt.ok && BXW.checked) return; // already failed this run; the Refresh button retries
  bxSyncWeekly(true);
}
async function bxSyncWeekly(quiet) {
  if (BXW) BXW.syncing = true;
  let failure = null;
  try { BXW = await call('blendexWeeklySync'); } catch (e) { failure = e.message; BXW = null; }
  if (mode === 'blendex' && bxView === 'weekly') await blendexPage();
  if (!quiet) {
    const ok = !failure && BXW?.lastAttempt?.ok;
    toast(ok ? 'Weekly Blendex updated.' : `Could not update the weekly Blendex: ${failure || BXW?.lastAttempt?.error || 'unknown problem'}`); sound(ok ? 'success' : 'attention');
  }
}
window.genie.onBlendex?.(view => { BXW = view; if (mode === 'blendex' && bxView === 'weekly') blendexPage(); });

// ---------- Import ----------
function bxImportModal() {
  const p = bxImport.plan;
  const rows = p.months.map(m => `<tr><td>${m.period ? `<strong>${esc(m.label)}</strong>` : `<select name="period-${m.index}" required><option value="">Which month?</option>${[0, 1, 2, 3, 4].map(k => { const y = new Date().getFullYear() - k; return BX_NAMES.map((n, i) => `<option value="${y}-${String(i + 1).padStart(2, '0')}">${n} ${y}</option>`).join(''); }).join('')}</select>`}<small class="bx-sub">${esc(m.sheet)}</small></td>
    <td>${m.stores} stores${m.rawNumbers ? '' : ' <small>(no Rank sheet, so no raw numbers)</small>'}</td><td>${m.mine ? `You: #${m.mine.rank}, ${bxPts(m.mine.total)} pts` : '<small>no row for your store</small>'}</td><td>${m.period ? (m.replaces ? '<span class="badge">Replaces what is there</span>' : '<span class="badge ok">New month</span>') : ''}</td></tr>`).join('');
  modal(`<form id="bx-import-form"><div class="eyebrow">Blendex / Import</div><h2>${esc(bxImport.fileName)}</h2>
    <div class="grid-wrap"><table class="sh-table"><tbody>${rows}</tbody></table></div>
    <p class="subtle">From a workbook, only the month's visible sheets are read, and only their saved values: macros are never opened or run. From a saved page, only its block of numbers is read; nothing on the page runs. A month that is already stored is replaced, never doubled. Nothing else in the app changes.</p>
    ${p.warnings.length ? `<div class="notice"><strong>Please check</strong><ul>${p.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
    ${formFooter('Import', '')}</form>`);
}

// ---------- Events ----------
document.addEventListener('click', async event => {
  const b = event.target.closest('[data-action^="bx-"]'); if (!b || b.disabled) return;
  const a = b.dataset.action, id = b.dataset.id;
  try {
    if (a === 'bx-view') { bxView = id; await blendexPage(); }
    if (a === 'bx-scope') { bxScope = id; bxShowAll = false; await blendexPage(); }
    if (a === 'bx-all') { bxShowAll = !bxShowAll; await blendexPage(); }
    if (a === 'bx-weekly-sync') { await bxSyncWeekly(false); }
    if (a === 'bx-import') { const opened = await call('blendexImportOpen'); if (!opened) return; bxImport = opened; bxImportModal(); }
    if (a === 'bx-remove') {
      const m = BX.months.find(x => x.period === id);
      if (!await confirmModal(`Remove ${m?.label || 'this month'}?`, 'It disappears from the trend and the leaderboard. Import the workbook again to bring it back.', 'Remove month')) return;
      await bxCall('blendexDeleteMonth', { period: id }); if (bxPeriod === id) bxPeriod = null; await blendexPage(); sound('soft'); toast('Month removed.');
    }
  } catch (e) { toast(e.message); sound('attention'); }
});
document.addEventListener('change', async event => {
  const t = event.target;
  try {
    if (t.dataset?.bx === 'period') { bxPeriod = t.value; await blendexPage(); }
    if (t.dataset?.bx === 'home') { if (!t.value) return; await bxCall('blendexSetHome', { code: t.value }); await blendexPage(); sound('success'); toast('Your store is saved.'); }
  } catch (e) { toast(e.message); sound('attention'); }
});
document.addEventListener('submit', async event => {
  const f = event.target; if (f.id !== 'bx-import-form') return;
  const error = f.querySelector('.form-error');
  try {
    const periods = {};
    for (const [k, v] of new FormData(f)) if (k.startsWith('period-')) periods[k.slice(7)] = v;
    const r = await bxCall('blendexImportApply', { token: bxImport.token, periods });
    bxImport = null; $('#modal').close(); bxView = 'monthly'; bxPeriod = r.latest || null; await blendexPage(); sound('success');
    toast(`Imported ${r.periods.length} month${r.periods.length === 1 ? '' : 's'}${r.replaced ? ` (${r.replaced} replaced)` : ''}.`);
  } catch (e) { if (error) error.textContent = e.message; else toast(e.message); sound('attention'); }
});
