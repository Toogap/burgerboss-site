/* Export this week from the Scheduling board, two ways:
   1. "For Teamworx": a Markdown hand-off written for an AI agent (Claude) or a person to enter the week in Teamworx by
      hand. The text comes from the store (exportTeamworx), so the desktop, web and iOS builds write the same file.
   2. "Image": a PNG drawn on a canvas here, with choices for layout, colours, size and what to show.
   Uses app.js's globals (S, H, week, call, modal, toast, sound, esc, $, weekNeeds, slotsFor, assignmentFor, hlActive,
   hlMatch, CATEGORIES). */
(function () {
'use strict';
const KEY = 'genie.exportImage.v1';
const DEFAULTS = { layout: 'people', theme: 'clean', accent: '#D21033', width: 'wide', sharp: 2, text: 'm', names: 'full', times: '12', title: 'Schedule', subtitle: '', positions: true, hours: true, open: true, colors: true, onlyHl: false, footer: true };
let tab = 'teamworx', opts = load(), handoff = null, drawTimer = 0;

function load() { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULTS }; } }
function keep() { try { const { subtitle, ...rest } = opts; localStorage.setItem(KEY, JSON.stringify(rest)); } catch {} }

const THEMES = {
  clean: { label: 'Clean white', bg: '#ffffff', ink: '#16181d', muted: '#6b6f78', line: '#e3e4e9', head: '#f5f5f7', band: null, cats: { Opening: '#fff3bf', 'Mid-Shift': '#e2eeff', Closing: '#eee5ff' }, open: '#fdebee', openInk: '#a3122b' },
  dark: { label: 'Dark', bg: '#121317', ink: '#f2f2f5', muted: '#9a9ca6', line: '#2b2d35', head: '#1b1d23', band: null, cats: { Opening: '#3a3214', 'Mid-Shift': '#15294a', Closing: '#2b2043' }, open: '#3b1820', openInk: '#ff9aa9' },
  band: { label: 'Red & white', bg: '#ffffff', ink: '#16181d', muted: '#6b6f78', line: '#e6e0e1', head: '#fbf3f4', band: 'accent', cats: { Opening: '#fff3bf', 'Mid-Shift': '#e2eeff', Closing: '#eee5ff' }, open: '#fdebee', openInk: '#a3122b' },
  ink: { label: 'Ink saver', bg: '#ffffff', ink: '#000000', muted: '#444444', line: '#9a9a9a', head: '#ffffff', band: null, cats: { Opening: '#ffffff', 'Mid-Shift': '#ffffff', Closing: '#ffffff' }, open: '#ffffff', openInk: '#000000', mono: true }
};
const WIDTHS = { wide: 1920, narrow: 1080, letter: 1650 };
const TEXT = { s: 0.86, m: 1, l: 1.18 };
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const FONT = "system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

// ---------- Data ----------
const dayOf = (i) => plus(week, i);
const longDay = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
function timeText(t, style) {
  const [h, m] = t.split(':').map(Number);
  if (style === '24') return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const hh = h % 12 || 12, ap = h < 12 ? 'AM' : 'PM';
  if (style === 'short') return `${hh}${m ? ':' + String(m).padStart(2, '0') : ''}${ap[0].toLowerCase()}`;
  return `${hh}:${String(m).padStart(2, '0')} ${ap}`;
}
const range = (n, style) => `${timeText(n.start, style)}–${timeText(n.end, style)}${n.nextDay ? ' (+1)' : ''}`;
function nameText(e, style) {
  const parts = String(e.name || '').trim().split(/\s+/);
  if (style === 'first') return parts[0] || e.name;
  if (style === 'initial') return parts.length > 1 ? `${parts[0]} ${parts.at(-1)[0]}.` : parts[0] || e.name;
  return e.name;
}
function weekData() {
  const useHl = opts.onlyHl && typeof hlActive === 'function' && hlActive();
  const needs = weekNeeds().filter(n => !useHl || hlMatch(n))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category));
  const shifts = [], open = [];
  for (const n of needs) for (const slot of slotsFor(n.id)) {
    const a = assignmentFor(slot.id), e = a && S.employees.find(e => e.id === a.employeeId);
    if (e) shifts.push({ n, e }); else open.push({ n });
  }
  const people = [...new Map(shifts.map(x => [x.e.id, x.e])).values()]
    .sort((a, b) => { const fa = shifts.find(x => x.e.id === a.id).n, fb = shifts.find(x => x.e.id === b.id).n; return opts.layout === 'people' ? a.name.localeCompare(b.name) : fa.start.localeCompare(fb.start); });
  const hoursOf = e => shifts.filter(x => x.e.id === e.id).reduce((t, x) => t + (H.needs[x.n.id] || 0), 0);
  return { shifts, open, people, hoursOf, filtered: useHl };
}

// ---------- Drawing ----------
function render(canvas) {
  const T = THEMES[opts.theme] || THEMES.clean, k = TEXT[opts.text] || 1, W = WIDTHS[opts.width] || 1920, accent = opts.accent || '#D21033';
  const narrow = W < 1300, pad = Math.round((narrow ? 36 : 56) * k), data = weekData();
  const fs = { title: Math.round((narrow ? 50 : 60) * k), sub: Math.round(24 * k), head: Math.round((narrow ? 19 : 21) * k), body: Math.round((narrow ? 17 : 20) * k), small: Math.round((narrow ? 14 : 16) * k) };
  const g = canvas.getContext('2d');
  const font = (size, weight = 400) => `${weight} ${size}px ${FONT}`;
  const fit = (text, max, size, weight) => { g.font = font(size, weight); if (g.measureText(text).width <= max) return text; let t = text; while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; };
  const rr = (x, y, w, h, r, fill, stroke, dash) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.setLineDash(dash || []); g.strokeStyle = stroke; g.lineWidth = 1.5; g.stroke(); g.setLineDash([]); } };
  const catFill = n => opts.colors ? T.cats[n.category] || T.head : T.head;

  // Two passes: measure (draw=false) to find the height, then draw.
  const pass = draw => {
    let y = pad;
    const bandH = T.band ? Math.round(fs.title * 2.3) : 0;
    if (draw) {
      g.fillStyle = T.bg; g.fillRect(0, 0, W, canvas.height / (opts.sharp || 1));
      if (T.band) { g.fillStyle = accent; g.fillRect(0, 0, W, bandH + pad * 0.6); }
      g.textBaseline = 'alphabetic';
      g.fillStyle = T.band ? '#ffffff' : T.ink; g.font = font(fs.title, 800); g.fillText(fit(opts.title || 'Schedule', W - pad * 2, fs.title, 800), pad, y + fs.title);
      g.fillStyle = T.band ? '#ffffffd9' : T.muted; g.font = font(fs.sub, 500);
      g.fillText(fit(opts.subtitle || defaultSubtitle(), W - pad * 2, fs.sub, 500), pad, y + fs.title + fs.sub * 1.5);
      if (!T.band) { g.fillStyle = accent; g.fillRect(pad, y + fs.title + fs.sub * 2.2, Math.round(90 * k), Math.round(6 * k)); }
    }
    y += T.band ? bandH + pad * 0.6 : fs.title + fs.sub * 2.2 + Math.round(6 * k) + pad * 0.5;
    y = (opts.layout === 'people' ? drawPeople : drawDays)(draw, y, data);
    if (opts.footer) {
      y += pad * 0.4;
      if (draw) { g.fillStyle = T.muted; g.font = font(fs.small, 400); g.fillText(fit(footerText(data), W - pad * 2, fs.small, 400), pad, y + fs.small); }
      y += fs.small * 1.6;
    }
    return Math.ceil(y + pad * 0.6);
  };

  function drawPeople(draw, y, data) {
    const nameW = Math.round((narrow ? 150 : 260) * k), hoursW = opts.hours ? Math.round((narrow ? 62 : 100) * k) : 0;
    const colW = (W - pad * 2 - nameW - hoursW) / 7, headH = Math.round(fs.head * 2.6), lineH = Math.round(fs.body * 1.3), cellPad = Math.round(8 * k);
    const x0 = pad, tStyle = narrow && opts.times === '12' ? 'short' : opts.times;
    // Header
    if (draw) {
      rr(x0, y, W - pad * 2, headH, 10 * k, T.head, T.line);
      g.fillStyle = T.muted; g.font = font(fs.small, 700); g.fillText('EMPLOYEE', x0 + cellPad * 1.5, y + headH / 2 + fs.small * 0.35);
      for (let i = 0; i < 7; i++) {
        const cx = x0 + nameW + colW * i + cellPad;
        g.fillStyle = opts.theme === 'ink' ? T.ink : accent; g.font = font(fs.head, 800); g.fillText(DAYS[i], cx, y + headH / 2 - fs.head * 0.1);
        g.fillStyle = T.muted; g.font = font(fs.small, 500); g.fillText(longDay(dayOf(i)), cx, y + headH / 2 + fs.small * 1.05);
      }
      if (hoursW) { g.fillStyle = T.muted; g.font = font(fs.small, 700); g.fillText('HOURS', x0 + nameW + colW * 7 + cellPad, y + headH / 2 + fs.small * 0.35); }
    }
    y += headH + Math.round(6 * k);
    const rows = data.people.map(e => ({ label: nameText(e, opts.names), cells: Array.from({ length: 7 }, (_, i) => data.shifts.filter(x => x.e.id === e.id && x.n.date === dayOf(i)).map(x => x.n)), hours: data.hoursOf(e) }));
    if (opts.open && data.open.length) rows.push({ label: 'Open spots', open: true, cells: Array.from({ length: 7 }, (_, i) => data.open.filter(x => x.n.date === dayOf(i)).map(x => x.n)), hours: data.open.reduce((t, x) => t + (H.needs[x.n.id] || 0), 0) });
    if (!rows.length) return emptyNote(draw, y);
    const blockH = lineH + (opts.positions ? Math.round(fs.small * 1.25) : 0);
    rows.forEach((r, ri) => {
      const most = Math.max(1, ...r.cells.map(c => c.length)), h = most * (blockH + cellPad) + cellPad;
      if (draw) {
        if (ri % 2 && !T.mono) rr(x0, y, W - pad * 2, h, 8 * k, T.head);
        g.fillStyle = r.open ? T.openInk : T.ink; g.font = font(fs.body, 700);
        g.fillText(fit(r.label, nameW - cellPad * 3, fs.body, 700), x0 + cellPad * 1.5, y + cellPad + lineH * 0.8);
        r.cells.forEach((list, i) => list.forEach((n, j) => {
          const bx = x0 + nameW + colW * i + cellPad * 0.5, by = y + cellPad + j * (blockH + cellPad), bw = colW - cellPad;
          rr(bx, by - cellPad * 0.35, bw, blockH + cellPad * 0.4, 7 * k, r.open ? T.open : catFill(n), T.mono || r.open ? (r.open ? T.openInk : T.line) : null, r.open ? [6, 4] : null);
          g.fillStyle = r.open ? T.openInk : T.ink; g.font = font(fs.body, 650);
          g.fillText(fit(range(n, tStyle), bw - cellPad * 1.4, fs.body, 650), bx + cellPad * 0.7, by + lineH * 0.78);
          if (opts.positions) { g.fillStyle = r.open ? T.openInk : T.muted; g.font = font(fs.small, 500); g.fillText(fit(narrow ? n.role : `${n.role} · ${n.category}`, bw - cellPad * 1.4, fs.small, 500), bx + cellPad * 0.7, by + lineH + fs.small * 0.9); }
        }));
        if (hoursW) { g.fillStyle = r.open ? T.openInk : T.ink; g.font = font(fs.body, 700); g.fillText(fmt(r.hours), x0 + nameW + colW * 7 + cellPad, y + cellPad + lineH * 0.8); }
        g.strokeStyle = T.line; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y + h); g.lineTo(W - pad, y + h); g.stroke();
      }
      y += h;
    });
    return y;
  }

  function drawDays(draw, y, data) {
    const gap = Math.round(10 * k), colW = (W - pad * 2 - gap * 6) / 7, headH = Math.round(fs.head * 2.6), cardPad = Math.round(9 * k), tStyle = narrow && opts.times === '12' ? 'short' : opts.times;
    const lineH = Math.round(fs.body * 1.3), cardH = lineH * 2 + (opts.positions ? Math.round(fs.small * 1.3) : 0) + cardPad;
    const cols = Array.from({ length: 7 }, (_, i) => {
      const d = dayOf(i), list = data.shifts.filter(x => x.n.date === d).map(x => ({ n: x.n, who: nameText(x.e, opts.names) }));
      if (opts.open) list.push(...data.open.filter(x => x.n.date === d).map(x => ({ n: x.n, who: null })));
      return list.sort((a, b) => a.n.start.localeCompare(b.n.start) || (a.who ? 0 : 1) - (b.who ? 0 : 1));
    });
    if (!cols.some(c => c.length)) return emptyNote(draw, y);
    const most = Math.max(...cols.map(c => c.length)), bodyH = most * (cardH + gap) + gap, totalH = headH + bodyH + (opts.hours ? Math.round(fs.small * 2.4) : 0);
    if (draw) cols.forEach((list, i) => {
      const x = pad + i * (colW + gap);
      rr(x, y, colW, totalH, 12 * k, T.mono ? null : T.head, T.line);
      g.fillStyle = opts.theme === 'ink' ? T.ink : accent; g.font = font(fs.head, 800); g.fillText(DAYS[i], x + cardPad * 1.3, y + headH / 2 - fs.head * 0.05);
      g.fillStyle = T.muted; g.font = font(fs.small, 500); g.fillText(longDay(dayOf(i)), x + cardPad * 1.3, y + headH / 2 + fs.small * 1.1);
      list.forEach((c, j) => {
        const cy = y + headH + gap * 0.3 + j * (cardH + gap), cx = x + gap * 0.8, cw = colW - gap * 1.6;
        rr(cx, cy, cw, cardH, 8 * k, c.who ? (T.mono ? T.bg : catFill(c.n)) : T.open, c.who ? (T.mono ? T.line : null) : T.openInk, c.who ? null : [6, 4]);
        g.fillStyle = c.who ? T.ink : T.openInk; g.font = font(fs.body, 750);
        g.fillText(fit(c.who || 'Open', cw - cardPad * 2, fs.body, 750), cx + cardPad, cy + cardPad * 0.6 + lineH * 0.8);
        g.fillStyle = c.who ? T.ink : T.openInk; g.font = font(fs.body, 500);
        g.fillText(fit(range(c.n, tStyle), cw - cardPad * 2, fs.body, 500), cx + cardPad, cy + cardPad * 0.6 + lineH * 1.8);
        if (opts.positions) { g.fillStyle = c.who ? T.muted : T.openInk; g.font = font(fs.small, 500); g.fillText(fit(c.n.role, cw - cardPad * 2, fs.small, 500), cx + cardPad, cy + cardPad * 0.6 + lineH * 2 + fs.small * 0.95); }
      });
      if (opts.hours) {
        const h = list.filter(c => c.who).reduce((t, c) => t + (H.needs[c.n.id] || 0), 0), people = list.filter(c => c.who).length;
        g.fillStyle = T.muted; g.font = font(fs.small, 600); g.fillText(fit(`${people} shift${people === 1 ? '' : 's'} · ${fmt(h)} h`, colW - cardPad * 2, fs.small, 600), x + cardPad * 1.3, y + totalH - fs.small * 0.9);
      }
    });
    return y + totalH;
  }

  function emptyNote(draw, y) {
    if (draw) { g.fillStyle = T.muted; g.font = font(fs.body, 500); g.fillText(data.filtered ? 'Nothing this week matches the Highlight filter.' : 'Nothing is scheduled this week yet.', pad, y + fs.body * 1.4); }
    return y + fs.body * 2.4;
  }

  const sharp = opts.sharp || 1;
  canvas.width = W * sharp; canvas.height = 10;
  g.setTransform(sharp, 0, 0, sharp, 0, 0);
  const H0 = pass(false);
  canvas.height = H0 * sharp; g.setTransform(sharp, 0, 0, sharp, 0, 0);
  pass(true);
  return canvas;
}
function defaultSubtitle() { const end = plus(week, 6); return `Week of ${longDay(week)} – ${longDay(end)}, ${end.slice(0, 4)}`; }
function footerText(data) {
  const h = data.shifts.reduce((t, x) => t + (H.needs[x.n.id] || 0), 0);
  return `${data.shifts.length} shift${data.shifts.length === 1 ? '' : 's'} · ${data.people.length} ${data.people.length === 1 ? 'person' : 'people'} · ${fmt(h)} h${data.open.length ? ` · ${data.open.length} open` : ''}${data.filtered ? ' · filtered' : ''} · Draft schedule, subject to change`;
}

// ---------- Dialog ----------
const radio = (name, list) => `<div class="ex-seg" role="radiogroup" aria-label="${esc(name)}">${list.map(([v, l]) => `<button type="button" role="radio" aria-checked="${String(opts[name]) === String(v)}" data-ex-set="${name}" data-v="${v}">${esc(l)}</button>`).join('')}</div>`;
const check = (name, label) => `<label class="check"><input type="checkbox" data-ex-opt="${name}" ${opts[name] ? 'checked' : ''}>${esc(label)}</label>`;
function teamworxPane() {
  if (!handoff) return '<p class="muted">Getting the week ready…</p>';
  const m = handoff.text.match(/^- (\d+) shifts? to enter for (\d+) employees?, ([\d.]+) hours; (\d+) open spots?/m) || [];
  const shifts = Number(m[1] || 0);
  return `<p>A text file written for an AI agent such as Claude to enter this week in Teamworx for you, starting from the Net-Chef sign-in page (<strong>fiveguysgmc.net-chef.com</strong>). It has step-by-step instructions, one row per shift with dates and 24-hour times, the open spots kept apart, totals to check against, and the same data as JSON.</p>
  <div class="ex-stats"><span><strong>${m[1] || 0}</strong> shifts to enter</span><span><strong>${m[2] || 0}</strong> people</span><span><strong>${m[3] || 0}</strong> h</span><span><strong>${m[4] || 0}</strong> open spots left out</span></div>
  ${shifts ? '' : '<p class="notice">No one is assigned this week yet, so the file has nothing for Teamworx.</p>'}
  <pre class="ex-peek" tabindex="0" aria-label="Start of the file">${esc(handoff.text.split('\n').slice(0, 26).join('\n'))}\n…</pre>
  <div class="row ex-actions"><button type="button" data-ex-copy>⧉ Copy for Claude</button><button type="button" class="primary" data-ex-save-md>⇩ Save .md file</button></div>
  <p class="subtle">To use it: paste it, or attach the file, in Claude with Claude in Chrome connected, then say “Enter this schedule in Teamworx.” The agent opens Net-Chef and waits: you sign in, open this week’s schedule, then say “begin” and it starts the transfer. The file tells the agent to leave the schedule unpublished and to report anything it couldn’t match.</p>`;
}
function imagePane() {
  const hlOn = typeof hlActive === 'function' && hlActive();
  return `<div class="ex-image"><div class="ex-opts">
    <fieldset><legend>Layout</legend>${radio('layout', [['people', 'By employee'], ['days', 'By day']])}</fieldset>
    <fieldset><legend>Look</legend>${radio('theme', Object.entries(THEMES).map(([v, t]) => [v, t.label]))}
      <label class="ex-color">Accent colour <input type="color" data-ex-opt="accent" value="${esc(opts.accent)}"></label></fieldset>
    <fieldset><legend>Size</legend>${radio('width', [['wide', 'Wide screen'], ['narrow', 'Phone'], ['letter', 'Print (letter)']])}${radio('sharp', [['1', 'Standard'], ['2', 'Sharp (2×)']])}</fieldset>
    <fieldset><legend>Text</legend>${radio('text', [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']])}
      <label>Title <input type="text" data-ex-opt="title" maxlength="60" value="${esc(opts.title)}"></label>
      <label>Subtitle <input type="text" data-ex-opt="subtitle" maxlength="90" placeholder="${esc(defaultSubtitle())}" value="${esc(opts.subtitle)}"></label></fieldset>
    <fieldset><legend>Names and times</legend>${radio('names', [['full', 'Full name'], ['initial', 'First + initial'], ['first', 'First name']])}${radio('times', [['12', '8:00 AM'], ['short', '8a'], ['24', '08:00']])}</fieldset>
    <fieldset><legend>Show</legend><div class="ex-checks">${check('positions', 'Positions')}${check('hours', 'Hours')}${check('open', 'Open spots')}${check('colors', 'Colour by part of day')}${check('footer', 'Footer line')}${hlOn ? check('onlyHl', 'Only highlighted shifts') : ''}</div></fieldset>
    <button type="button" class="quiet tiny" data-ex-reset>Reset look</button>
  </div><div class="ex-preview"><canvas id="ex-canvas" role="img" aria-label="Preview of the schedule image"></canvas>
    <div class="row ex-actions"><span class="subtle" id="ex-size"></span><button type="button" data-ex-copy-img>⧉ Copy image</button><button type="button" class="primary" data-ex-save-png>⇩ Save PNG</button></div></div></div>`;
}
function draw() {
  const box = $('#ex-body'); if (!box) return;
  box.innerHTML = tab === 'teamworx' ? teamworxPane() : imagePane();
  for (const b of document.querySelectorAll('[data-ex-tab]')) b.setAttribute('aria-selected', String(b.dataset.exTab === tab));
  if (tab === 'image') paint();
}
function paint() {
  const c = $('#ex-canvas'); if (!c) return;
  try { render(c); const s = $('#ex-size'); if (s) s.textContent = `${c.width} × ${c.height} px`; }
  catch (e) { toast('The preview could not be drawn: ' + e.message); }
}
async function open() {
  tab = tab || 'teamworx'; handoff = null;
  modal(`<div id="ex-root" class="ex-root"><div class="row between ex-head"><div><div class="eyebrow">Scheduling / Export · Week of ${esc(dateLabel(week))}</div><h2>Export this week</h2></div><button type="button" class="quiet" data-action="close-modal" aria-label="Close export">✕</button></div>
    <div class="ex-tabs" role="tablist"><button type="button" role="tab" data-ex-tab="teamworx">For Teamworx (Claude agent)</button><button type="button" role="tab" data-ex-tab="image">Image</button></div>
    <div id="ex-body"></div></div>`);
  draw();
  try { handoff = await call('teamworxHandoff', { week }); } catch (e) { handoff = { text: `Could not build the file: ${e.message}` }; }
  if (tab === 'teamworx') draw();
}
async function pngBlob() { const c = render(document.createElement('canvas')); return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(Error('The image could not be created.')), 'image/png')); }

document.addEventListener('click', async e => {
  const t = e.target.closest?.('[data-export-open],[data-ex-tab],[data-ex-set],[data-ex-copy],[data-ex-save-md],[data-ex-save-png],[data-ex-copy-img],[data-ex-reset]');
  if (!t) return;
  try {
    if (t.matches('[data-export-open]')) { sound?.('tick'); await open(); return; }
    if (t.dataset.exTab) { tab = t.dataset.exTab; draw(); return; }
    if (t.dataset.exSet) { const k = t.dataset.exSet; opts[k] = k === 'sharp' ? Number(t.dataset.v) : t.dataset.v; keep(); for (const b of t.parentNode.children) b.setAttribute('aria-checked', String(b === t)); paint(); return; }
    if (t.matches('[data-ex-reset]')) { opts = { ...DEFAULTS }; keep(); draw(); return; }
    if (t.matches('[data-ex-copy]')) { await navigator.clipboard.writeText(handoff.text); toast('Copied. Paste it into Claude and ask it to enter the schedule in Teamworx.'); sound?.('success'); return; }
    if (t.matches('[data-ex-save-md]')) { const r = await call('export', { week, format: 'md' }); if (r) { status = r; toast('Saved the Teamworx hand-off. Nothing has been entered in Teamworx yet.'); sound?.('success'); } return; }
    if (t.matches('[data-ex-save-png]')) { const blob = await pngBlob(); const r = await call('exportImage', { name: `Schedule-${week}`, data: new Uint8Array(await blob.arrayBuffer()) }); if (r) { toast(`Saved ${r.file}.`); sound?.('success'); } return; }
    if (t.matches('[data-ex-copy-img]')) { const blob = await pngBlob(); await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); toast('Image copied.'); sound?.('success'); return; }
  } catch (err) { toast(t.matches('[data-ex-copy],[data-ex-copy-img]') ? 'Copying isn’t allowed here. Use Save instead.' : err.message); }
});
document.addEventListener('input', e => {
  const el = e.target.closest?.('[data-ex-opt]'); if (!el) return;
  opts[el.dataset.exOpt] = el.type === 'checkbox' ? el.checked : el.value; keep();
  clearTimeout(drawTimer); drawTimer = setTimeout(paint, el.type === 'text' || el.type === 'color' ? 120 : 0);
});
window.ScheduleExport = { render, weekData, get opts() { return opts; } };
})();
