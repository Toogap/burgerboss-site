/* Sales Forecasts tab: today's projected lunch and dinner sales up front and the current week's projections day by day.
   Sales only: no hours are shown here (they are on the schedule). Everything comes from the allocated-hours site's weekly workbook, already synced by the
   app (src/allocated-hours.cjs: "Allocated Hours" for daily sales and hours, "Daily Dayparts" for lunch and dinner), for
   the store chosen for allocated hours. These are projections, not actual sales. */
const FC_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const fcMoney = n => n == null ? '–' : '$' + Math.round(n).toLocaleString('en-US');
const fcToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fcDate = (iso, opts) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });

async function forecastPage() {
  if (!HRS) { try { HRS = await call('hoursState'); } catch { /* shown as not synced below */ } }
  if (mode !== 'forecast') return;
  const today = fcToday();
  const weeks = HRS?.weeks || {};
  // The week that holds today; if it is not published yet, the newest week on file (and say so).
  const mondays = Object.keys(weeks).sort();
  const current = mondays.find(m => weeks[m].days.some(d => d.date === today));
  const w = weeks[current || mondays.at(-1)] || null;
  const store = HRS?.stores?.find(s => s.code === HRS.storeCode);
  const failed = HRS?.lastAttempt && !HRS.lastAttempt.ok;
  const head = `<div class="eyebrow">Sales Forecasts</div><h1>${esc(fcDate(today, { weekday: 'long', month: 'long', day: 'numeric' }))}</h1>
    <p class="muted">Projected sales${store ? ` for ${esc(store.label)}` : ''}, from the allocated-hours site. These are projections, not actual sales.</p>`;
  const picker = HRS?.stores?.length ? `<label class="sh-pick">Store<select id="hours-store" aria-label="Store for sales forecasts">${HRS.storeCode ? '' : '<option value="">Choose your store…</option>'}${HRS.stores.map(s => `<option value="${esc(s.code)}" ${s.code === HRS.storeCode ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>` : '';
  const syncLine = `<p class="subtle fc-sync">${w ? `Week ending ${esc(fcDate(w.weekEnding, { month: 'short', day: 'numeric', year: 'numeric' }))} · ` : ''}${failed ? `Offline — showing numbers synced ${esc(syncedLabel(HRS.lastSuccess) || 'never')}` : `Synced ${esc(syncedLabel(w?.syncedAt || HRS?.lastSuccess) || 'never')}`} · ${esc(HRS?.site || 'allocated-hours site')} <button type="button" class="tiny" data-hours="sync">Sync now</button></p>`;
  let body;
  if (!HRS?.stores?.length) body = `<div class="empty"><strong>No forecasts synced yet.</strong><br>${failed ? esc(HRS.lastAttempt.error) + '<br>' : ''}${window.genie?.platform === 'web' ? (HRS?.canSync ? 'They come from the hours feed, refreshed every few hours. Tap Sync now to check again.' : 'Turn on Cloud sync in Settings to load them on this device.') : 'They are read from the allocated-hours site in the background and need the internet.'}</div>`;
  else if (!HRS.storeCode) body = `<div class="empty"><strong>Choose your store</strong> to see its forecasts.</div>`;
  else if (!w) body = `<div class="empty"><strong>No forecast on file for ${esc(store?.label || 'this store')}.</strong></div>`;
  else body = fcBody(w, today, !!current);
  $('#app').innerHTML = `<div class="profile forecast"><div class="row between fc-head"><div>${head}</div>${picker}</div>${body}${syncLine}</div>`;
  if (typeof Originkit !== 'undefined') Originkit.mount($('#app'));
}

function fcBody(w, today, isCurrent) {
  const day = w.days.find(d => d.date === today);
  const key = `fc-${w.weekEnding}-${HRS.storeCode}`;
  const big = (label, value, cls) => `<div class="fc-big ${cls}"><span class="fc-big-label">${label}</span><strong class="fc-big-n" data-ok-roll="${Math.round(value || 0)}" data-ok-prefix="$" data-ok-group data-ok-key="${key}-${cls}">${fcMoney(value)}</strong></div>`;
  let hero;
  if (!isCurrent) hero = `<div class="notice">This week's forecast is not published yet. Showing the newest week on file.</div>`;
  else if (!day || day.sales == null) hero = `<div class="notice">No projection for today.</div>`;
  else if (!day.sales) hero = `<section class="panel fc-hero fc-closed"><strong>Closed today</strong><span class="muted">No sales are projected for today.</span></section>`;
  else {
    const split = day.lunch != null && day.dinner != null;
    const lunchPct = split && day.sales ? Math.round(day.lunch / day.sales * 100) : 0;
    hero = `<section class="panel fc-hero" aria-label="Today's projected sales">
      ${split ? `${big('Lunch', day.lunch, 'lunch')}${big('Dinner', day.dinner, 'dinner')}` : big('Today', day.sales, 'day')}
      <div class="fc-hero-side">
        ${split ? `<div class="fc-split" role="img" aria-label="Lunch ${lunchPct}% and dinner ${100 - lunchPct}% of today's sales"><i class="l" data-w="${lunchPct}"></i><i class="d" data-w="${100 - lunchPct}"></i></div><p class="subtle">Lunch ${lunchPct}% · dinner ${100 - lunchPct}%</p>` : ''}
        <div class="metrics sh-metrics"><div class="metric"><strong>${fcMoney(day.sales)}</strong><span>Whole day</span></div></div>
      </div></section>`;
  }
  const max = Math.max(1, ...w.days.map(d => d.sales || 0));
  const cal = `<section class="panel"><h2>This week</h2><p class="muted">Projected sales for every day of the week, Monday to Sunday.</p>
    <div class="fc-week">${w.days.map((d, i) => {
      const closed = !d.sales, past = d.date < today, now = d.date === today;
      const lp = d.sales && d.lunch != null ? Math.round(d.lunch / d.sales * 100) : null;
      return `<div class="fc-day${now ? ' today' : ''}${past ? ' past' : ''}${closed ? ' closed' : ''}">
        <span class="fc-dname">${FC_DAYS[i].slice(0, 3)}${now ? ' · Today' : ''}</span><span class="fc-ddate">${esc(fcDate(d.date, { month: 'short', day: 'numeric' }))}</span>
        <strong class="fc-dsales">${closed ? 'Closed' : fcMoney(d.sales)}</strong>
        <span class="fc-dbar" aria-hidden="true"><i data-h="${Math.round((d.sales || 0) / max * 100)}"></i></span>
        ${closed ? '<span class="fc-dsub">No sales projected</span>' : `${d.lunch != null ? `<span class="fc-dsub"><b>L</b> ${fcMoney(d.lunch)} · <b>D</b> ${fcMoney(d.dinner)}</span>` : ''}${lp != null ? `<span class="fc-mini" aria-hidden="true"><i class="l" data-w="${lp}"></i><i class="d" data-w="${100 - lp}"></i></span>` : ''}`}
        </div>`;
    }).join('')}</div></section>`;
  const weekSales = w.weeklySales ?? w.days.reduce((t, d) => t + (d.sales || 0), 0);
  const lunchWeek = w.days.reduce((t, d) => t + (d.lunch || 0), 0), dinnerWeek = w.days.reduce((t, d) => t + (d.dinner || 0), 0);
  const total = `<section class="panel fc-total"><h2>This week's total</h2>
    <div class="metrics sh-metrics"><div class="metric"><strong>${fcMoney(weekSales)}</strong><span>Projected sales this week</span></div>${lunchWeek || dinnerWeek ? `<div class="metric"><strong>${fcMoney(lunchWeek)}</strong><span>Lunch</span></div><div class="metric"><strong>${fcMoney(dinnerWeek)}</strong><span>Dinner</span></div>` : ''}</div></section>`;
  return hero + cal + total;
}

// Bar widths and heights come from data attributes and are set through element.style (no inline styles under the CSP).
new MutationObserver(() => {
  if (mode !== 'forecast') return;
  document.querySelectorAll('.forecast [data-w]').forEach(el => { el.style.width = el.dataset.w + '%'; el.removeAttribute('data-w'); });
  document.querySelectorAll('.forecast [data-h]').forEach(el => { el.style.height = Math.max(4, Number(el.dataset.h)) + '%'; el.removeAttribute('data-h'); });
}).observe(document.getElementById('app'), { childList: true });
