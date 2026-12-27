/* QxQ Store Action Plan (src/qxq.cjs): the region's shopper analysis, refreshed weekly.
   - Scheduling: a short plan above the board, the Four Fixable Shifts marked on each day and on the shift cards they
     touch, a note in "Fill this need" on those shifts, and each candidate's record as MIC on shops.
   - Auto-generate (ui/sales.js) gives the fixable shifts extra people via QxQ.focus().
   - Secret Shopper: the full plan for the store (Big 3, fixable shifts, monthly win rates, MICs, recent shops).
   Uses app.js helpers: S, week, focusDay, call, esc, fmt, plus, DAYS, timeLabel, navigate, render, toast, sound, mode. */
(function () {
  'use strict';
  let Q = null;
  const hm = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const t = m => timeLabel(hm(m)).replace(':00', '');
  const span = (a, b) => `${t(a)}–${t(b)}`;
  const pts = n => (n == null ? '—' : (n > 0 ? '+' : '') + fmt(n));
  const pct = n => (n == null ? '—' : Math.round(n * 100) + '%');
  const day3 = i => DAYS[i].slice(0, 3);
  // "shift_priorities_june_to_sep10_2026.csv" -> "June to Sep 10, 2026"
  const periodText = f => { const m = /([a-z]+)(\d*)_to_([a-z]+)(\d*)_(\d{4})/i.exec(f || ''); if (!m) return f || ''; const cap = w => w[0].toUpperCase() + w.slice(1); return `${cap(m[1])}${m[2] ? ' ' + m[2] : ''} to ${cap(m[3])}${m[4] ? ' ' + m[4] : ''}, ${m[5]}`; };
  const dateShort = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const nameKey = s => String(s || '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  const needSpan = n => { const [h1, m1] = n.start.split(':').map(Number), [h2, m2] = n.end.split(':').map(Number); const a = h1 * 60 + m1; let b = h2 * 60 + m2 + (n.nextDay ? 1440 : 0); if (b <= a) b += 1440; return [a, b]; };
  const weekdayOf = d => (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const fixFor = n => { if (!Q?.store) return null; const wd = weekdayOf(n.date), [a, b] = needSpan(n); return Q.shifts.find(f => f.weekday === wd && f.from != null && a < f.to && b > f.from) || null; };

  async function load() { try { Q = await call('qxqState'); } catch { Q = null; } return Q; }
  async function refreshViews() { await load(); if (['schedule', 'shopper'].includes(mode)) await render(); }

  const api = window.QxQ = {
    get state() { return Q; },
    // The fixable shifts, for Auto-generate: [{ weekday, from, to }].
    focus: () => (Q?.store ? Q.shifts.filter(f => f.weekday >= 0 && f.from != null).map(f => ({ weekday: f.weekday, from: f.from, to: f.to })) : []),

    paintBoard() {
      if (!Q?.store) return;
      const board = document.querySelector('.board'); if (!board) return;
      const s = Q.store, fx = Q.shifts;
      // Full screen: the plan in one line along the bottom, above the names.
      const fsStrip = board.classList.contains('fs') && document.querySelector('.fs-strip');
      if (fsStrip && !fsStrip.querySelector('.qxq-fs')) {
        const line = document.createElement('div'); line.className = 'qxq-fs'; line.setAttribute('aria-label', 'QxQ action plan');
        line.innerHTML = `<strong title="${esc(`${s.name} averages ${fmt(s.average)} on ${s.shops} shops, #${s.rank} of ${s.of}. Winning the four fixable shifts would make it ${fmt(s.projected)}.`)}">QxQ ${fmt(s.average)} <small>#${s.rank}/${s.of} → ${fmt(s.projected)}</small></strong>`
          + `<span class="qxq-fs-label">Fixable</span>${fx.map(f => `<span class="qxq-fs-chip tier-${esc(f.tier.toLowerCase())}" title="${esc(`${f.shops} shop${f.shops === 1 ? '' : 's'} averaged ${fmt(f.average)}; worth ${pts(f.impact)} points. Put A players and your strongest lead here.`)}">${day3(f.weekday)} ${f.from != null ? span(f.from, f.to) : esc(f.time)} <em>${pts(f.impact)}</em></span>`).join('')}`
          + (Q.questions.length ? `<span class="qxq-fs-label">Big 3</span>${Q.questions.map(q => `<span class="qxq-fs-chip big3" title="${esc(q.action)}">${esc(q.label)}</span>`).join('')}` : '');
        (fsStrip.querySelector('.fs-strip-top') || fsStrip.firstChild)?.after(line);
      }
      // The plan in one strip above the board.
      if (!board.classList.contains('fs')) {
        const strip = document.createElement('section'); strip.className = 'qxq-plan'; strip.setAttribute('aria-label', 'QxQ action plan');
        strip.innerHTML = `<div class="qxq-plan-head"><strong>QxQ action plan</strong><span>${esc(s.name)} averages <b>${fmt(s.average)}</b> on ${s.shops} shops, #${s.rank} of ${s.of} stores. Winning the four fixable shifts would make it <b>${fmt(s.projected)}</b>.</span><button type="button" class="tiny" data-action="qxq-open">Open the plan</button></div>
          <div class="qxq-plan-body"><div><small>Four fixable shifts · put A players and your strongest lead here</small><ul class="qxq-chips">${fx.map(f => `<li class="tier-${esc(f.tier.toLowerCase())}" title="${esc(`${f.shops} shop${f.shops === 1 ? '' : 's'} on this shift averaged ${fmt(f.average)}. Winning them is worth ${pts(f.impact)} points on the store average.`)}"><b>${f.rank}</b> ${day3(f.weekday)} ${f.from != null ? span(f.from, f.to) : esc(f.time)} <em>${pts(f.impact)}</em></li>`).join('')}</ul></div>
          ${Q.questions.length ? `<div><small>Big 3 · coach these on every shift</small><ul class="qxq-chips big3">${Q.questions.map(q => `<li title="${esc(q.action)}"><b>Q${esc(q.question)}</b> ${esc(q.label)}</li>`).join('')}</ul></div>` : ''}</div>`;
        board.before(strip);
      }
      // Each day: its fixable shift, and the shift cards that cover it.
      board.querySelectorAll('section.day').forEach(sec => {
        const i = DAYS.indexOf(sec.getAttribute('aria-label')); if (i < 0) return;
        const mine = fx.filter(f => f.weekday === i && f.from != null);
        if (!mine.length) return;
        const note = document.createElement('div'); note.className = 'qxq-day';
        note.innerHTML = mine.map(f => `<span title="${esc(`QxQ fixable shift #${f.rank}: ${f.shops} shop${f.shops === 1 ? '' : 's'} averaged ${fmt(f.average)}; worth ${pts(f.impact)} points.`)}">⚑ Fixable ${span(f.from, f.to)} <b>${pts(f.impact)}</b></span>`).join('');
        (sec.querySelector('.day-sales') || sec.querySelector('.day-total'))?.after(note);
        sec.querySelectorAll('.need[data-id]').forEach(card => {
          const n = S.needs.find(x => x.id === card.dataset.id), f = n && fixFor(n);
          if (f) { card.classList.add('qxq-fix'); card.title += ` · QxQ fixable shift #${f.rank}`; }
        });
      });
    },

    drawerNote(n) {
      const f = fixFor(n); if (!f) return '';
      const strong = Q.mics.filter(m => m.shops >= 2).sort((a, b) => b.average - a.average).slice(0, 3);
      return `<div class="qxq-note"><strong>⚑ QxQ fixable shift #${f.rank}: ${DAYS[f.weekday]} ${span(f.from, f.to)}</strong><p>${f.shops} shop${f.shops === 1 ? '' : 's'} here averaged ${fmt(f.average)}; winning them is worth ${pts(f.impact)} points on the store average. Put an A player and your strongest lead on it.</p>${strong.length ? `<p class="subtle">Best MICs on shops: ${strong.map(m => `${esc(m.name)} (${fmt(m.average)} over ${m.shops})`).join(', ')}.</p>` : ''}</div>`;
    },

    candidateNote(name, n) {
      if (!Q?.store) return '';
      const m = Q.mics.find(x => nameKey(x.name) === nameKey(name)); if (!m) return '';
      const wd = n ? weekdayOf(n.date) : -1, [a, b] = n ? needSpan(n) : [0, 0];
      const here = n ? Q.visits.filter(v => nameKey(v.mic) === nameKey(name) && v.weekday === wd && v.from != null && a < v.to && b > v.from && v.score != null) : [];
      const tone = m.average >= 90 ? 'good' : m.average < 80 ? 'bad' : '';
      return `<div class="qxq-mic ${tone}">MIC on ${m.shops} shop${m.shops === 1 ? '' : 's'} · avg <b>${fmt(m.average)}</b> · ${m.wins} win${m.wins === 1 ? '' : 's'}${here.length ? ` · ${here.length} on this shift (avg ${fmt(here.reduce((t, v) => t + v.score, 0) / here.length)})` : ''}</div>`;
    },

    // The Secret Shopper tab's panel.
    shopperHtml() {
      const head = `<div class="row between qxq-head"><div><div class="eyebrow">QxQ Store Action Plan</div><h2>Fix the right shifts. Coach the right behaviors.</h2>
        <p class="subtle">The region's shopper analysis, updated weekly${Q?.generatedAt ? ` (this copy: ${esc(new Date(Q.generatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }))})` : ''}.${Q?.lastError ? ` Last update failed: ${esc(Q.lastError)}` : ''}</p></div>
        <div class="row">${Q?.stores?.length ? `<label class="qxq-store">Store<select id="qxq-store">${Q.store ? '' : '<option value="">Choose your store…</option>'}${Q.stores.map(s => `<option value="${s.code}" ${s.code === Q.store?.code ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>` : ''}
        <button type="button" data-action="qxq-sync">↻ Update now</button><button type="button" class="quiet" data-action="qxq-import">⇪ Import saved data</button></div></div>`;
      if (!Q?.hasData) return `<section class="panel qxq-panel" id="qxq-panel">${head}<p class="empty">No QxQ data yet. Use <strong>Update now</strong>, or import the dashboard's data saved as a .json file.</p></section>`;
      if (!Q.store) return `<section class="panel qxq-panel" id="qxq-panel">${head}<p class="empty">Choose your store to see its plan.</p></section>`;
      const s = Q.store;
      const metrics = `<div class="metrics qxq-metrics"><div class="metric"><strong>${fmt(s.average)}</strong><span>Shopper average · ${s.shops} shops</span></div><div class="metric"><strong>#${s.rank}<small> of ${s.of}</small></strong><span>In the region (avg ${fmt(s.regionAverage)})</span></div><div class="metric"><strong>${fmt(s.projected)}</strong><span>If the 4 fixable shifts are won (${pts(s.lift)})</span></div>${s.big3 ? `<div class="metric"><strong>${fmt(s.big3.projected)}</strong><span>If the Big 3 are fixed (${pts(s.big3.lift)})</span></div>` : ''}${s.tier ? `<div class="metric"><strong class="qxq-tier">${esc(s.tier)}</strong><span>Shopper recovery list</span></div>` : ''}</div>`;
      const shifts = `<section class="qxq-sec"><h3>Four Fixable Shifts</h3><p class="subtle">Day-and-time cohorts with the most recoverable points (${esc(periodText(Q.periods?.shifts))}). Schedule A players and your strongest shift leaders here; Auto-generate gives them extra people.</p><table class="sh-table"><thead><tr><th>#</th><th>Shift</th><th>Shops</th><th>Average</th><th>Worth</th><th>Tier</th></tr></thead><tbody>${Q.shifts.map(f => `<tr><td>${f.rank}</td><td><strong>${esc(f.day)}</strong> ${f.from != null ? span(f.from, f.to) : esc(f.time)}</td><td>${f.shops}</td><td>${fmt(f.average)}</td><td><b>${pts(f.impact)}</b></td><td><span class="qxq-tag tier-${esc(f.tier.toLowerCase())}">${esc(f.tier)}</span></td></tr>`).join('')}</tbody></table></section>`;
      const big3 = Q.questions.length ? `<section class="qxq-sec"><h3>Big 3</h3><p class="subtle">The three questions that have cost the most points. Make them the pre-shift standard.</p><ol class="qxq-big3">${Q.questions.map(q => `<li><div><strong>Q${esc(q.question)} · ${esc(q.label)}</strong><p>${esc(q.action)}</p><small>${esc(q.pointRule)} · missed on ${q.missed} of ${q.applicable} shops (${fmt(q.favorable)}% favorable) · ${q.pointsLost} points lost</small></div><b>${pts(q.lift)}</b></li>`).join('')}</ol></section>` : '';
      const months = `<section class="qxq-sec"><h3>Monthly shopper scores</h3><table class="sh-table"><thead><tr><th>Month</th><th>Wins–losses</th><th>Win rate</th><th>Average</th><th>Region</th><th>Rank</th></tr></thead><tbody>${Q.months.map(m => `<tr><td>${esc(m.label)}${m.partial ? ' <small>(partial)</small>' : ''}</td><td>${m.wins ?? '—'}–${m.losses ?? '—'}</td><td>${pct(m.winRate)} <small>vs ${pct(m.regionWinRate)}</small></td><td><b class="${m.average != null && m.average >= m.regionAverage ? 'good' : 'bad'}">${m.average ?? '—'}</b></td><td>${fmt(m.regionAverage)}</td><td>${m.rank ? `#${m.rank} of ${m.of}` : '—'}</td></tr>`).join('')}</tbody></table></section>`;
      const mics = Q.mics.length ? `<section class="qxq-sec"><h3>Managers in charge on shops</h3><table class="sh-table"><thead><tr><th>MIC</th><th>Shops</th><th>Average</th><th>Wins</th><th>Last shop</th></tr></thead><tbody>${Q.mics.map(m => `<tr><td>${esc(m.name)}</td><td>${m.shops}</td><td><b class="${m.average >= 90 ? 'good' : m.average < 80 ? 'bad' : ''}">${fmt(m.average)}</b></td><td>${m.wins}</td><td>${esc(dateShort(m.last))}</td></tr>`).join('')}</tbody></table></section>` : '';
      const visits = Q.visits.length ? `<section class="qxq-sec"><h3>Recent shops</h3><table class="sh-table qxq-visits"><thead><tr><th>Date</th><th>Time</th><th>Score</th><th>MIC</th><th>What the shopper saw</th><th>Wait</th></tr></thead><tbody>${Q.visits.slice(0, 15).map(v => `<tr><td>${esc(day3(v.weekday))} ${esc(dateShort(v.date))}</td><td class="qxq-when">${v.from != null ? span(v.from, v.to) : esc(v.window)}</td><td><b class="${v.win ? 'good' : v.score != null && v.score < 80 ? 'bad' : ''}">${v.score ?? '—'}</b></td><td>${esc(v.mic || '—')}</td><td>${esc(v.findings)}</td><td>${esc(v.wait || '—')}</td></tr>`).join('')}</tbody></table></section>` : '';
      return `<section class="panel qxq-panel" id="qxq-panel">${head}${metrics}<div class="qxq-grid">${shifts}${big3}</div>${months}<div class="qxq-grid">${mics}${visits}</div></section>`;
    }
  };

  // Secret Shopper: add the plan under the tab's own content.
  if (typeof shopperPage === 'function') {
    const page = shopperPage;
    shopperPage = async function (...args) { const r = await page.apply(this, args); if (mode === 'shopper') document.querySelector('#app .shopper')?.insertAdjacentHTML('beforeend', api.shopperHtml()); return r; };
  }

  document.addEventListener('click', async e => {
    const b = e.target.closest?.('[data-action="qxq-open"],[data-action="qxq-sync"],[data-action="qxq-import"]'); if (!b || b.disabled) return;
    const a = b.dataset.action;
    try {
      if (a === 'qxq-open') { await navigate('shopper'); document.getElementById('qxq-panel')?.scrollIntoView({ block: 'start' }); return; }
      b.disabled = true;
      const v = await call(a === 'qxq-sync' ? 'qxqSync' : 'qxqImportOpen');
      if (!v) { b.disabled = false; return; }
      await refreshViews(); toast(v.store ? `QxQ plan updated for ${v.store.name}.` : 'QxQ data updated. Choose your store.'); sound('success');
    } catch (x) { toast(x.message); sound('attention'); b.disabled = false; }
  });
  document.addEventListener('change', async e => {
    if (e.target.id !== 'qxq-store' || !e.target.value) return;
    try { await call('qxqSetStore', { code: e.target.value }); await refreshViews(); sound('success'); } catch (x) { toast(x.message); sound('attention'); }
  });
  window.genie?.onQxq?.(() => refreshViews());
  // First look: the saved copy; then (web) the copy published with this page when there is none yet.
  (async () => { await load(); if (Q && !Q.hasData && window.genie?.platform === 'web') { try { await call('qxqSync', { ifStale: true }); } catch { /* none published */ } } await refreshViews(); })();
})();
