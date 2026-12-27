/* Study Mode tab: the certification quiz, shift duty checklists and the audit log (numbers and questions live in src/study.cjs).
   This file also holds the two small checks that other screens use: Food Safety coverage on the schedule board and the
   31-day new hire clock on employee cards. */
const ST_REQUIRED_CERTIFIED = 4;   // the study guide: four certified managers scheduled before opening
const ST_TRAINING_DAYS = 31;       // new employees have 31 days to finish Five Guys University
let ST = null;                     // last reply from studyState
let stTab = 'quiz';                // quiz | checklists | audits
let stQuiz = null;                 // a round in progress: { items, i, picked, right, missed, category }
let stSetup = { category: '', length: 10, focus: 'mixed' };
let stDay = null;                  // the day shown on the checklists tab

// ---------- Small checks used by other screens (pure, no screen state) ----------
const stAddDay = (day, n) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const stMinutes = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
const stClock = m => { const x = ((m % 1440) + 1440) % 1440, h = Math.floor(x / 60), mm = x % 60; return `${h % 12 || 12}${mm ? ':' + String(mm).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`; };

// Hours inside opening times with nobody Food Safety certified assigned. Returns null while nobody is marked certified,
// so the warning stays quiet until the flag has been set up. Days with no Shift Needs are skipped.
function stCertGaps(state, week) {
  const certified = new Set(state.employees.filter(e => e.foodSafetyCertified && e.active !== false).map(e => e.id));
  if (!certified.size) return null;
  const slotNeed = new Map(state.slots.map(s => [s.id, s.needId]));
  const needs = new Map(state.needs.map(n => [n.id, n]));
  const open = stMinutes(state.settings.open || '11:00');
  let close = stMinutes(state.settings.close || '22:00'); if (close <= open) close += 1440;
  const out = [];
  for (let i = 0; i < 7; i++) {
    const day = stAddDay(week, i), prev = stAddDay(day, -1);
    if (!state.needs.some(n => n.date === day)) continue;
    const spans = [];
    for (const a of state.assignments) {
      if (!certified.has(a.employeeId)) continue;
      const n = needs.get(a.needId || slotNeed.get(a.slotId)); if (!n) continue;
      const s = stMinutes(n.start); let e = stMinutes(n.end); if (n.nextDay || e <= s) e += 1440;
      if (n.date === day) spans.push([s, e]);
      else if (n.date === prev && e > 1440) spans.push([s - 1440, e - 1440]);
    }
    spans.sort((a, b) => a[0] - b[0]);
    const gaps = []; let at = open;
    for (const [s, e] of spans) { if (s > at) gaps.push([at, Math.min(s, close)]); at = Math.max(at, e); if (at >= close) break; }
    if (at < close) gaps.push([at, close]);
    const real = gaps.filter(([a, b]) => b > a);
    if (real.length) out.push({ day, gaps: real });
  }
  return out;
}
// Days since the hire date, counting the first day as day 1. Null when the date is missing, in the future, or past the 31 days.
function stTrainingDay(e, now) {
  if (!e.hireDate || e.active === false || e.hireDate > now) return null;
  const n = Math.round((Date.parse(now + 'T12:00:00Z') - Date.parse(e.hireDate + 'T12:00:00Z')) / 86400000) + 1;
  return n <= ST_TRAINING_DAYS ? n : null;
}

const stDayName = day => new Date(day + 'T12:00Z').toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
function stCoverageNotice() {
  let gaps; try { gaps = stCertGaps(S, week); } catch { return ''; }
  if (!gaps || !gaps.length) return '';
  const lines = gaps.map(g => `${stDayName(g.day)} ${g.gaps.map(([a, b]) => `${stClock(a)}–${stClock(b)}`).join(', ')}`);
  return `<p class="notice bad st-coverage" role="status"><strong>No Food Safety certified person scheduled:</strong> ${lines.map(esc).join(' · ')}. A certified manager has to be on during every operating hour.</p>`;
}
function stBadges(e) {
  const n = stTrainingDay(e, today());
  const rated = Object.values(e.ratings || {}).filter(v => v != null).length;
  return `${e.foodSafetyCertified ? ' · <span class="st-pill">Food Safety certified</span>' : ''}${n ? ` · <span class="st-pill new">New hire · day ${n} of ${ST_TRAINING_DAYS}${rated ? ` · ${rated} stat${rated === 1 ? '' : 's'} rated` : ''}</span>` : ''}`;
}
function stRosterBadges(e) {
  const n = stTrainingDay(e, today());
  return `${e.foodSafetyCertified ? '<span class="badge ok">Food Safety</span>' : ''}${n ? `<span class="badge st-new">Day ${n} of ${ST_TRAINING_DAYS}</span>` : ''}`;
}

// ---------- Study Mode screen ----------
async function stCall(command, payload) {
  const done = $('#save-state'); if (done) done.textContent = 'Saving…';
  try { const v = await call(command, payload); if (done) done.textContent = 'Saved locally'; return v; }
  catch (e) { if (done) done.textContent = 'Not saved — see message'; throw e; }
}
const stPct = (a, b) => b ? Math.round(a / b * 100) : 0;
const stShuffle = list => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

async function studyPage() {
  try { ST = await call('studyState', { today: today() }); }
  catch (e) { $('#app').innerHTML = `<div class="profile"><p class="form-error" role="alert">${esc(e.message)}</p></div>`; return; }
  if (mode !== 'study') return;
  const sy = window.scrollY;
  const tabs = [['quiz', 'Quiz'], ['checklists', 'Duty checklists'], ['audits', 'Audit log']].map(([k, label]) => `<button type="button" role="tab" class="${stTab === k ? 'active' : ''}" aria-selected="${stTab === k}" data-action="st-tab" data-id="${k}">${label}</button>`).join('');
  $('#app').innerHTML = `<div class="profile study"><div class="row between"><div><div class="eyebrow">Study Mode</div><h1>Know it before the auditor does.</h1><p class="muted">Questions pulled from the Five Guys certification study guide, plus the checklists and audits that go with it. Kept on ${MOBILE ? 'this device' : 'this computer'}.</p></div></div>
    ${stQuiz ? '' : stTeamPanel()}<div class="tabs st-tabs" data-ok-shuttle="st-tabs" role="tablist" aria-label="Study Mode">${tabs}</div>
    <div id="st-body">${stTab === 'quiz' ? stQuizHtml() : stTab === 'checklists' ? stChecklistsHtml() : stAuditsHtml()}</div></div>`;
  document.querySelectorAll('.st-bar i[data-w]').forEach(i => { i.style.width = i.dataset.w + '%'; }); // set here: the page's content policy blocks inline styles
  if (stQuiz) window.scrollTo(0, 0); else window.scrollTo(0, sy);
}

function stTeamPanel() {
  const active = S.employees.filter(e => e.active !== false);
  const certified = active.filter(e => e.foodSafetyCertified);
  const training = active.map(e => [e, stTrainingDay(e, today())]).filter(([, n]) => n).sort((a, b) => a[1] - b[1]);
  const need = certified.length < ST_REQUIRED_CERTIFIED;
  const people = training.length ? `<ul class="st-list">${training.map(([e, n]) => { const rated = Object.values(e.ratings || {}).filter(v => v != null).length; return `<li><button type="button" class="link" data-action="profile" data-id="${e.id}">${esc(e.name)}</button> <span class="subtle">day ${n} of ${ST_TRAINING_DAYS} · ${ST_TRAINING_DAYS - n} left${rated ? ` · ${rated} of 25 stats rated` : ' · nothing rated yet'}</span></li>`; }).join('')}</ul>` : `<p class="subtle">Nobody hired in the last ${ST_TRAINING_DAYS} days. Enjoy the quiet.</p>`;
  return `<section class="panel st-team"><div class="metrics"><div class="metric ${need ? 'bad' : ''}"><strong>${certified.length}<small> of ${ST_REQUIRED_CERTIFIED}</small></strong><span>Food Safety certified</span></div><div class="metric"><strong>${training.length}</strong><span>New hires in training</span></div></div>
    <details ${training.length ? 'open' : ''}><summary>New hire clock</summary>${people}<p class="subtle">The guide gives new employees ${ST_TRAINING_DAYS} days to finish their Five Guys University courses. Mark who is certified in their profile under Edit details.</p></details>
    ${certified.length ? '' : `<p class="subtle">Nobody is marked Food Safety certified yet, so the schedule's coverage warning is switched off. Tick it on a profile to turn it on.</p>`}</section>`;
}

// ---- Quiz ----
function stPick() {
  const { category, length, focus } = stSetup;
  let pool = ST.bank.filter(b => !category || b.category === category);
  const p = id => ST.progress[id] || { right: 0, wrong: 0, streak: 0 };
  const rank = b => { const x = p(b.id); return (focus === 'missed' ? (x.wrong > 0 && x.streak < 2 ? 0 : x.right + x.wrong === 0 ? 1 : 2) : x.streak >= 2 ? 2 : x.right + x.wrong === 0 ? 1 : 0) + Math.random() * 0.9; };
  pool = pool.map(b => [rank(b), b]).sort((a, b) => a[0] - b[0]).map(([, b]) => b);
  const picked = pool.slice(0, length === 0 ? pool.length : length);
  return stShuffle(picked).map(b => ({ ...b, options: stShuffle([b.right, ...b.wrong]) }));
}
function stQuizHtml() {
  if (stQuiz) return stQuestionHtml();
  const s = ST.summary, accuracy = (() => { let r = 0, w = 0; for (const x of Object.values(ST.progress)) { r += x.right; w += x.wrong; } return r + w ? Math.round(r / (r + w) * 100) : null; })();
  const cats = ST.categories.map(c => `<li class="st-cat"><span>${esc(c.name)}</span><div class="st-bar"><i data-w="${stPct(c.known, c.total)}"></i></div><small>${c.known} of ${c.total} known</small></li>`).join('');
  const lengths = [[10, '10 questions'], [20, '20 questions'], [40, '40 questions'], [0, 'Everything in the set']].map(([n, l]) => `<option value="${n}" ${stSetup.length === n ? 'selected' : ''}>${l}</option>`).join('');
  const total = stSetup.category ? ST.bank.filter(b => b.category === stSetup.category).length : ST.bank.length;
  return `<section class="panel"><h2>Quiz</h2><p class="muted">Multiple choice, like the real thing. A question counts as known after two right answers in a row.</p>
    <div class="metrics st-metrics"><div class="metric"><strong>${s.known}<small> of ${s.total}</small></strong><span>Questions known</span></div><div class="metric"><strong>${s.answered}</strong><span>Questions tried</span></div><div class="metric"><strong>${accuracy == null ? '—' : accuracy + '%'}</strong><span>Overall accuracy</span></div></div>
    <form id="st-start-form" class="form-grid st-setup"><label>Topic<select name="category"><option value="">All topics (${ST.bank.length})</option>${ST.categories.map(c => `<option value="${esc(c.name)}" ${stSetup.category === c.name ? 'selected' : ''}>${esc(c.name)} (${c.total})</option>`).join('')}</select></label>
    <label>Length<select name="length">${lengths}</select></label>
    <label>Order<select name="focus"><option value="mixed" ${stSetup.focus === 'mixed' ? 'selected' : ''}>New questions first</option><option value="missed" ${stSetup.focus === 'missed' ? 'selected' : ''}>The ones I've missed first</option></select></label>
    <div class="row st-go"><button class="primary" type="submit">Start quiz</button><span class="subtle">${total} question${total === 1 ? '' : 's'} in this topic.</span></div></form></section>
    <section class="panel"><h2>Progress by topic</h2><ul class="st-cats">${cats}</ul>${s.answered ? '<div class="row"><button class="quiet" data-action="st-reset">Reset my progress</button></div>' : ''}</section>`;
}
function stQuestionHtml() {
  const z = stQuiz;
  if (z.i >= z.items.length) {
    const n = z.items.length, pctRight = stPct(z.right, n);
    const missed = z.missed.length ? `<h3>Worth another look</h3><ul class="st-missed">${z.missed.map(m => `<li><strong>${esc(m.text)}</strong><br><span class="st-right">${esc(m.right)}</span>${m.why ? `<br><small class="subtle">${esc(m.why)}</small>` : ''}</li>`).join('')}</ul>` : '<p class="notice">Every answer right. Suspicious, but fine.</p>';
    return `<section class="panel st-result"><div class="eyebrow">Study Mode / Quiz</div><h2>${z.right} of ${n} right · ${pctRight}%</h2><p class="muted">${pctRight === 100 ? 'Flawless. Nobody will notice.' : pctRight >= 80 ? 'Comfortably passing. The bar was never that high.' : pctRight >= 60 ? 'Close. Close is what the auditor writes down.' : 'Rough. That is what the missed list is for.'}</p>${missed}
      <div class="row">${z.missed.length ? '<button class="primary" data-action="st-again-missed">Quiz me on the missed ones</button>' : ''}<button data-action="st-done">${z.missed.length ? 'Back to Study Mode' : 'Done'}</button></div></section>`;
  }
  const it = z.items[z.i], answered = z.picked != null;
  const opts = it.options.map((o, k) => {
    const state = !answered ? '' : o === it.right ? 'right' : k === z.picked ? 'wrong' : 'dim';
    return `<button type="button" class="st-option ${state}" data-action="st-answer" data-id="${k}" ${answered ? 'disabled' : ''}><span class="st-key">${'ABCD'[k]}</span><span>${esc(o)}</span></button>`;
  }).join('');
  const feedback = answered ? `<div class="notice ${it.options[z.picked] === it.right ? '' : 'bad'}" role="status"><strong>${it.options[z.picked] === it.right ? 'Right.' : 'Not quite.'}</strong> ${it.options[z.picked] === it.right ? '' : `The answer is “${esc(it.right)}”.`} ${esc(it.why)}</div><div class="row"><button class="primary" data-action="st-next">${z.i + 1 >= z.items.length ? 'See results' : 'Next question →'}</button></div>` : '';
  return `<section class="panel st-question"><div class="row between"><div class="eyebrow">${esc(it.category)}</div><span class="subtle">Question ${z.i + 1} of ${z.items.length} · ${z.right} right so far</span></div>
    <div class="st-bar"><i data-w="${stPct(z.i + (answered ? 1 : 0), z.items.length)}"></i></div>
    <h2 class="st-text">${esc(it.text)}</h2><div class="st-options" role="group" aria-label="Answers">${opts}</div>${feedback}
    <div class="row"><button class="quiet" data-action="st-quit">Stop quiz</button></div></section>`;
}

// ---- Checklists ----
function stChecklistsHtml() {
  stDay ||= today();
  const done = ST.checks[stDay] || {};
  const panels = ST.shifts.map(sh => {
    const ticked = new Set(done[sh.id] || []);
    const all = ticked.size === sh.tasks.length;
    return `<section class="panel st-shift"><div class="row between"><h2>${esc(sh.label)}</h2><span class="subtle">${ticked.size} of ${sh.tasks.length}${all ? ' · done' : ''}</span></div>
      <div class="st-bar"><i data-w="${stPct(ticked.size, sh.tasks.length)}"></i></div>
      <ul class="st-tasks">${sh.tasks.map(t => `<li><label class="check"><input type="checkbox" data-st-task="${esc(t.id)}" data-st-shift="${sh.id}" ${ticked.has(t.id) ? 'checked' : ''}>${esc(t.text)}</label></li>`).join('')}</ul>
      ${ticked.size ? `<div class="row"><button class="quiet" data-action="st-clear" data-id="${sh.id}">Clear ${esc(sh.label.toLowerCase())}</button></div>` : ''}</section>`;
  }).join('');
  return `<div class="row st-day-row"><button aria-label="Previous day" data-action="st-day-prev">←</button><label class="row week-label">Day <input type="date" id="st-day" aria-label="Checklist day" value="${stDay}"></label><button aria-label="Next day" data-action="st-day-next">→</button>${stDay === today() ? '' : '<button class="quiet" data-action="st-day-today">Today</button>'}</div>
    <p class="muted">Taken from the study guide's prep, line and closing rules. Ticks are saved per day, so yesterday's closing stays ticked even if today's isn't.</p>${panels}`;
}

// ---- Audits ----
const stRiskClass = r => ({ Low: 'ok', 'Medium-low': 'ok', 'Medium-high': 'warn', High: 'bad' })[r] || '';
function stAuditsHtml() {
  const rows = ST.audits.map(a => {
    const actions = a.actions.length ? `<ul class="st-tasks">${a.actions.map(x => `<li><label class="check"><input type="checkbox" data-st-action="${x.id}" data-st-audit="${a.id}" ${x.done ? 'checked' : ''}>${esc(x.text)}</label></li>`).join('')}</ul>` : '<p class="subtle">No corrective actions listed.</p>';
    const dueNote = !a.actions.length ? '' : a.open ? `<span class="${a.late ? 'st-late' : 'subtle'}">${a.open} open · due ${esc(longDate(a.due))}${a.late ? ' · late' : ''}</span>` : '<span class="subtle">All corrective actions done</span>';
    return `<section class="panel st-audit"><div class="row between"><div><h3>${esc(longDate(a.date))}</h3><span class="st-risk ${stRiskClass(a.risk)}">${a.risk} risk</span> <span class="subtle">${a.critical} critical violation${a.critical === 1 ? '' : 's'}</span></div><div class="st-score">${Number(a.score.toFixed(1))}<small>/100</small></div></div>
      ${a.pitStop ? '<p class="notice bad">High risk lands the store in the PIT STOP performance improvement plan.</p>' : ''}${a.notes ? `<p>${esc(a.notes)}</p>` : ''}${actions}
      <div class="row between">${dueNote || '<span></span>'}<span><button class="tiny" data-action="st-audit-edit" data-id="${a.id}">Edit</button></span></div></section>`;
  }).join('') || '<div class="empty">No audits logged yet.<br>Log the first one after the next third-party visit.</div>';
  const late = ST.audits.filter(a => a.late).length;
  return `<div class="row between st-audit-head"><p class="muted">Audits come once a quarter and take about two hours. Scoring starts at 100 and loses points for violations. Corrective actions go late at midnight on the third calendar day.</p><button class="primary" data-action="st-audit-new">＋ Log an audit</button></div>
    ${late ? `<p class="notice bad">${late} audit${late === 1 ? ' has' : 's have'} corrective actions past due.</p>` : ''}
    ${ST.nextAuditAfter ? `<p class="subtle">The last audit was ${esc(longDate(ST.audits[0].date))}. Expect the next one around ${esc(longDate(ST.nextAuditAfter))}.</p>` : ''}
    ${rows}
    <section class="panel"><h2>Risk bands</h2><table class="st-table"><thead><tr><th>Risk</th><th>Score</th><th>Critical violations</th></tr></thead><tbody><tr><td>Low</td><td>96 – 100</td><td>0</td></tr><tr><td>Medium-low</td><td>90 – 95</td><td>1</td></tr><tr><td>Medium-high</td><td>85 – 89</td><td>2</td></tr><tr><td>High</td><td>84 or lower</td><td>3</td></tr></tbody></table><p class="subtle">The worse of the two decides. High risk goes into the PIT STOP plan.</p></section>`;
}
function stAuditModal(a) {
  const x = a || { date: today(), score: '', critical: 0, notes: '', actions: [] };
  modal(`<form id="st-audit-form" data-id="${a?.id || ''}"><div class="eyebrow">Study Mode / Audit</div><h2>${a ? 'Edit' : 'Log'} an audit</h2>
    <div class="form-grid"><label>Date<input name="date" type="date" required value="${esc(x.date)}"></label><label>Score (0–100)<input name="score" type="number" min="0" max="100" step="0.5" required value="${x.score}"></label>
    <label>Critical violations<input name="critical" type="number" min="0" max="50" step="1" value="${x.critical}"></label><span></span>
    <label class="full">Notes (optional)<textarea name="notes" rows="2" maxlength="600">${esc(x.notes)}</textarea></label>
    <label class="full">Corrective actions, one per line<textarea name="actions" rows="5" maxlength="4000" placeholder="Fix the sanitizer bucket log&#10;Replace the burned-out bulb by the register">${esc(x.actions.map(t => t.text).join('\n'))}</textarea><small class="subtle">Enter them in the store's audit website too. Anything not done by midnight on day three goes delinquent.</small></label></div>
    ${formFooter('Save audit', a ? '<button type="button" class="danger" data-action="st-audit-delete" data-id="' + a.id + '">Delete</button><span class="spacer"></span>' : '')}</form>`);
}

// ---------- Events ----------
document.addEventListener('click', async event => {
  const b = event.target.closest('[data-action^="st-"]'); if (!b || b.disabled) return;
  const a = b.dataset.action, id = b.dataset.id;
  try {
    if (a === 'st-tab') { stTab = id; stQuiz = null; await studyPage(); }
    if (a === 'st-answer') {
      const z = stQuiz; if (!z || z.picked != null) return;
      const it = z.items[z.i]; z.picked = Number(id);
      const ok = it.options[z.picked] === it.right;
      if (ok) z.right++; else z.missed.push(it);
      sound(ok ? 'success' : 'attention');
      await stCall('studyRecord', { today: today(), results: [{ id: it.id, correct: ok }] });
      await studyPage();
    }
    if (a === 'st-next') { stQuiz.i++; stQuiz.picked = null; await studyPage(); }
    if (a === 'st-quit') { if (stQuiz.i > 0 && !await confirmModal('Stop the quiz?', 'Answers you already gave are kept in your progress.', 'Stop quiz')) return; stQuiz = null; await studyPage(); }
    if (a === 'st-done') { stQuiz = null; await studyPage(); }
    if (a === 'st-again-missed') { const items = stShuffle(stQuiz.missed).map(m => ({ ...m, options: stShuffle(m.options) })); stQuiz = { items, i: 0, picked: null, right: 0, missed: [] }; await studyPage(); }
    if (a === 'st-reset') {
      if (!await confirmModal('Reset your quiz progress?', 'Every question goes back to untried. Checklists and audits are not touched.', 'Reset progress')) return;
      await stCall('studyResetProgress'); await studyPage(); sound('soft'); toast('Quiz progress reset.');
    }
    if (a === 'st-day-prev') { stDay = stAddDay(stDay, -1); await studyPage(); }
    if (a === 'st-day-next') { stDay = stAddDay(stDay, 1); await studyPage(); }
    if (a === 'st-day-today') { stDay = today(); await studyPage(); }
    if (a === 'st-clear') { await stCall('studyClearChecks', { day: stDay, shift: id }); await studyPage(); sound('soft'); }
    if (a === 'st-audit-new') stAuditModal();
    if (a === 'st-audit-edit') stAuditModal(ST.audits.find(x => x.id === id));
    if (a === 'st-audit-delete') {
      if (!await confirmModal('Delete this audit?', 'Its corrective actions go with it. This cannot be undone.', 'Delete audit')) return;
      await stCall('studyDeleteAudit', { id }); $('#modal').close(); await studyPage(); sound('soft'); toast('Audit deleted.');
    }
  } catch (e) { toast(e.message); sound('attention'); }
});
document.addEventListener('change', async event => {
  const t = event.target;
  try {
    if (t.dataset?.stTask) { await stCall('studyCheck', { day: stDay, shift: t.dataset.stShift, task: t.dataset.stTask, done: t.checked }); sound('tick'); await studyPage(); }
    if (t.dataset?.stAction) { await stCall('studyToggleAction', { auditId: t.dataset.stAudit, actionId: t.dataset.stAction, done: t.checked }); sound('tick'); await studyPage(); }
    if (t.id === 'st-day' && /^\d{4}-\d{2}-\d{2}$/.test(t.value)) { stDay = t.value; await studyPage(); }
  } catch (e) { toast(e.message); sound('attention'); await studyPage(); }
});
document.addEventListener('submit', async event => {
  const f = event.target; if (!f.id?.startsWith('st-')) return;
  const error = f.querySelector('.form-error');
  try {
    if (f.id === 'st-start-form') {
      const d = Object.fromEntries(new FormData(f));
      stSetup = { category: d.category, length: Number(d.length), focus: d.focus };
      const items = stPick();
      if (!items.length) throw Error('There are no questions to ask in that topic.');
      stQuiz = { items, i: 0, picked: null, right: 0, missed: [] }; await studyPage();
    }
    if (f.id === 'st-audit-form') {
      const d = Object.fromEntries(new FormData(f)), existing = ST.audits.find(x => x.id === f.dataset.id);
      const keep = new Map((existing?.actions || []).map(x => [x.text, x]));
      const actions = d.actions.split('\n').map(s => s.trim()).filter(Boolean).map(text => ({ ...(keep.get(text) || {}), text }));
      await stCall('studySaveAudit', { id: f.dataset.id || undefined, date: d.date, score: d.score, critical: d.critical, notes: d.notes, actions });
      $('#modal').close(); await studyPage(); sound('success'); toast('Audit saved.');
    }
  } catch (e) { if (error) error.textContent = e.message; else toast(e.message); sound('attention'); }
});
if (typeof module !== 'undefined') module.exports = { stCertGaps, stTrainingDay, stClock };
