/* Store tools merged into BurgerBoss: the Secret shop cover maker and the Schedule formatter, each as its own page.
   They open from the home screen and from Extra Tools. PDF libraries load from cdnjs the first time either page opens.
   Load after app.js. */
(() => {
'use strict';
if (typeof render !== 'function' || typeof navigate !== 'function') return;
function makeCoverCore(pdfjsLib, PDFLib) {

/* ---------- core: no DOM. Uses pdfjsLib and PDFLib globals. ---------- */
const CORE = (() => {
  const NUM = /^-?\d+(\.\d+)?$/;

  async function readLines(bytes) {
    const doc = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
    const lines = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: 1 });
      const H = vp.height;
      const tc = await page.getTextContent();
      const items = tc.items.filter(i => i.str && i.str.trim()).map(i => { const t = pdfjsLib.Util.transform(vp.transform, i.transform); return { x: t[4], y: H - t[5], s: i.str, size: Math.hypot(t[0], t[1]), w: i.width }; });
      items.sort((a, b) => b.y - a.y || a.x - b.x);
      let cur = null;
      for (const it of items) {
        if (cur && Math.abs(cur.y - it.y) < 2.5) cur.segs.push(it);
        else { cur = { page: p, y: it.y, top: H - it.y, H, segs: [it] }; lines.push(cur); }
      }
    }
    for (const l of lines) {
      l.segs.sort((a, b) => a.x - b.x);
      l.left = l.segs.filter(s => s.x < 480).map(s => s.s).join(' ').replace(/\s+/g, ' ').trim();
      l.nums = l.segs.filter(s => s.x >= 480 && NUM.test(s.s.trim())).map(s => +s.s.trim());
      l.text = l.segs.map(s => s.s).join(' ').replace(/\s+/g, ' ').trim();
    }
    return lines;
  }

  function kind(lines) {
    const t = lines.slice(0, 80).map(l => l.text).join(' ');
    if (/Employee Time Detail/i.test(t)) return 'time';
    if (/Assignment ID/i.test(t)) return 'shop';
    return null;
  }

  const toMin = (h, m, ap) => { h = +h % 12; if (/p/i.test(ap)) h += 12; return h * 60 + +m; };
  const hm = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const clock = s => { const m = s.match(/(\d{1,2}):(\d{2})\s*([ap])?/i); return m[3] ? toMin(m[1], m[2], m[3]) : hm(m[1] + ':' + m[2]); };
  const fmt = m => { let h = Math.floor(m / 60) % 24, mm = m % 60, ap = h >= 12 ? 'p' : 'a'; h = h % 12 || 12; return h + ':' + String(mm).padStart(2, '0') + ap; };

  function parseWindow(t, outText) {
    if (!t) return null;
    const re = /(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\b|(\d{1,2}):(\d{2})(?!\s*[ap])|\b(noon)\b/gi;
    const grab = s => [...String(s || '').matchAll(re)].map(m => m[6] ? 720 : m[3] ? toMin(m[1], m[2] || 0, m[3]) : hm(m[4] + ':' + m[5]));
    let ts = grab(t);
    if (ts.length === 1 && outText) ts = ts.concat(grab(outText).slice(0, 1));
    if (ts.length >= 2) return [ts[0], ts[1] < ts[0] ? ts[1] + 720 : ts[1]];
    if (ts.length === 1) { if (/before|prior/i.test(t)) return [ts[0] - 120, ts[0]]; if (/after|later/i.test(t)) return [ts[0], ts[0] + 180]; return [ts[0], ts[0] + 30]; }
    return null;
  }
  function parseShop(lines) {
    const p1 = lines.filter(l => l.page === 1);
    const r = { sections: {}, questions: [], H: p1[0]?.H || 841.89 };
    for (const l of p1) {
      const m = l.text.match(/^(\d+(?:\.\d+)?)\s*\/\s*100$/); if (m && r.score == null) { r.score = +m[1]; r.scoreTop = l.top; }
      if (/^Assignment ID/i.test(l.text)) { r.assign = (l.text.match(/(\d{4,})/) || [])[1]; r.assignTop = l.top; }
      if (/^Shop Date/i.test(l.text)) r.date = (l.text.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/) || []).slice(1).map(Number);
      if (/^(Service|Quality|Cleanliness|Customer Satisfaction)$/.test(l.left) && l.segs[0].x > 300) {
        const n = l.nums.length === 2 ? l : p1.find(o => o.nums.length === 2 && o.top > l.top - 1 && o.top - l.top < 7 && o.segs.some(s => s.x > 500));
        if (n) r.sections[l.left] = { act: n.nums[0], pos: n.nums[1] };
      }
    }
    const head = p1.filter(l => l.top < 100 && l.segs[0].x > 250);
    r.addrLeft = Math.min(...head.map(l => l.segs[0].x), 404);
    r.site = (head.find(l => /Site #/.test(l.text)) || {}).text || '';
    r.city = (head.find(l => /^[A-Za-z .'-]+,\s*[A-Z]{2}$/.test(l.text)) || {}).text || '';

    // questions
    const isQ = t => /^(\d+\s?[a-z]?\.|\.\d+)\s/.test(t);
    let sec = '', q = null;
    const done = () => { if (q) r.questions.push(q); q = null; };
    for (const l of lines) {
      if (/Powered by|^Page \d/i.test(l.text)) continue;
      const right = l.segs.filter(s => s.x >= 480).map(s => s.s.trim()).join(' ');
      if (right === 'Act Pos' && l.left && !isQ(l.left)) { done(); sec = l.left; continue; }
      if (isQ(l.left)) {
        done();
        const num = l.left.match(/^([\d.]+\s?[a-z]?)\.?\s/)[1].trim();
        q = { sec, num, q: l.left, open: !/[?:)]\s*$/.test(l.left), ans: [], act: null, pos: null };
        if (l.nums.length) setNums(q, l.nums);
        continue;
      }
      if (!q) continue;
      if (q.open && !l.nums.length && q.ans.length === 0) { q.q += ' ' + l.left; if (/[?:)]\s*$/.test(l.left)) q.open = false; continue; }
      q.open = false;
      if (l.left) q.ans.push(l.left);
      if (l.nums.length) setNums(q, l.nums);
    }
    done();
    function setNums(q, n) { if (n.length >= 2) { q.act = n[0]; q.pos = n[1]; } else if (q.pos == null) { q.pos = n[0]; q.single = true; } }
    for (const x of r.questions) { x.a = x.ans.join(x.ans.length > 1 && x.ans.every(a => a.length < 40) ? ', ' : ' '); x.q = x.q.replace(/^([\d.]+\s?[a-z]?)\.?\s/, ''); }
    const find = re => r.questions.find(x => re.test(x.q));
    r.day = find(/^Shop Day/i)?.a || '';
    r.meal = find(/^Meal Period/i)?.a || '';
    const tiq = find(/^Time In/i) || find(/time\s*(in|of (visit|day)|entered|arriv)/i), toq = find(/^Time Out/i);
    let ti = tiq ? [tiq.a, tiq.q.replace(/^[^:]*:?\s*(\(Mark one only:?\))?/i, '')].find(x => parseWindow(x)) || tiq.a : '';
    if (!parseWindow(ti)) ti = (lines.find(l => l.page <= 2 && /\d\s*[ap]\.?\s*m\s*-\s*\d/i.test(l.left)) || {}).left || ti;
    r.windowText = (ti || '').trim();
    r.window = parseWindow(ti, toq?.a);
    r.cashier = find(/^Cashier/i)?.a || '';
    return r;
  }

  const LABELS = [
    [/ready for you|reached the counter/i, 'Acknowledged right away at the counter'],
    [/friendly greeting/i, 'Friendly greeting with full attention'],
    [/initial impression/i, 'First impression'],
    [/offer fries, drink/i, 'Offered fries, drink AND a shake'],
    [/pick-up counter/i, 'Friendly hand-off at pickup'],
    [/correct order/i, 'Correct order, toppings and drink'],
    [/How long did it take.*Mark one/i, 'Food in 8 minutes or less'],
    [/manager or shift leader visible/i, 'Manager or shift leader visible'],
    [/professional and appropriate/i, 'Crew professional and appropriate'],
    [/courteous/i, 'Crew courteous'],
    [/ - friendly|friendly\?\s*Mark/i, 'Crew friendly'],
    [/positive and purposeful/i, 'Crew working well together'],
    [/describes the beef/i, 'Beef cooked right'],
    [/quality of your entr/i, 'Entree quality'],
    [/toppings on your/i, 'Toppings fresh'],
    [/bun fresh/i, 'Bun fresh'],
    [/quantity of the fries/i, 'Fry portion'],
    [/quality of your fries/i, 'Fry quality'],
    [/milkshake.*(quality|describe)/i, 'Milkshake quality'],
    [/gloves/i, 'Gloves on for food handling'],
    [/uniform/i, 'Full uniform (shirt, hat, red apron)'],
    [/clean and orderly appearance/i, 'Crew appearance'],
    [/condiment area/i, 'Condiment area stocked and clean'],
    [/drink area/i, 'Drink area stocked and clean'],
    [/dining area clean/i, 'Dining room clean'],
    [/kitchen area/i, 'Kitchen clean'],
    [/restroom well stocked/i, 'Restroom stocked and working'],
    [/restroom clean/i, 'Restroom clean'],
    [/parking lot, sidewalk/i, 'Outside free of litter'],
    [/doors and windows/i, 'Doors and windows clean'],
    [/after dark/i, 'Lot and sign lit after dark'],
    [/how satisfied/i, 'Overall satisfaction'],
    [/RETURN/, 'Likely to return'],
    [/RECOMMEND/, 'Likely to recommend']
  ];
  const label = q => (LABELS.find(([re]) => re.test(q.q)) || [, q.q.replace(/\s*Mark (one|all).*$/i, '').replace(/\?$/, '')])[1];
  const clip = (s, n) => s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '...' : s;

  function summary(r) {
    const losses = r.questions.filter(q => q.act != null && q.pos != null && q.act < q.pos)
      .sort((a, b) => (b.pos - b.act) - (a.pos - a.act));
    const comments = r.questions.filter(q => /^Comments|explain why/i.test(q.q) && q.a);
    const out = [];
    if (r.score != null && r.score < 100 || losses.length) {
      for (const q of losses) {
        let a = q.a.replace(/^\d:\s*/, '');
        if (/How long/i.test(q.q)) { const t = r.questions.find(x => /How long did it take/i.test(x.q) && /\dm/.test(x.a)); if (t) a = t.a; }
        out.push(`-${+(q.pos - q.act).toFixed(2)} ${label(q)}: ${clip(a, 60)}`);
      }
      const secLost = losses[0]?.sec;
      const c = comments.find(c => c.sec === secLost) || comments.find(c => /explain why/i.test(c.q));
      if (c) out.push('"' + clip(firstSentences(c.a), 150) + '"');
      return { mode: 'loss', title: r.score != null ? `Why it's ${r.score}, not 100` : 'Where points were lost', lines: out };
    }
    const f = re => r.questions.find(q => re.test(q.q));
    const t = r.questions.find(x => /How long did it take/i.test(x.q) && /\dm/.test(x.a));
    if (t) out.push(`Food in ${t.a} (goal is 8 minutes)`);
    const imp = f(/initial impression/i); if (imp && /^5/.test(imp.a)) out.push(`First impression: ${imp.a.replace(/^\d:\s*/, '')}`);
    const ex = f(/exceptional acts/i); if (ex && /^yes/i.test(ex.a)) out.push('Shopper called out exceptional service');
    const ent = f(/quality of your entr/i), fr = f(/quality of your fries/i);
    if (ent && fr && ent.a === fr.a) out.push(`Burger and fries both rated ${ent.a}`);
    else { if (ent) out.push(`Entree rated ${ent.a}`); if (fr) out.push(`Fries rated ${fr.a}`); }
    const sat = f(/how satisfied/i), ret = f(/RETURN/), rec = f(/RECOMMEND/);
    if ([sat, ret, rec].every(x => x && /^5/.test(x.a))) out.push('5 out of 5 on satisfaction, return and recommend');
    if (r.sections.Cleanliness && r.sections.Cleanliness.act === r.sections.Cleanliness.pos) out.push('Clean sweep: dining room, restroom, kitchen and outside');
    const c = comments.find(c => /explain why/i.test(c.q)) || comments[0];
    if (c) out.push('"' + clip(bestQuote(comments), 150) + '"');
    return { mode: 'win', title: r.score != null ? `${r.score}/100: biggest wins` : 'Biggest wins', lines: out.slice(0, 7) };
  }
  function firstSentences(s) { const p = s.split(/(?<=[.!])\s+/); let o = ''; for (const x of p) { if ((o + ' ' + x).length > 150) break; o = (o + ' ' + x).trim(); } return o || s; }
  function bestQuote(cs) {
    const sents = cs.flatMap(c => c.a.split(/(?<=[.!])\s+/)).map(s => s.trim()).filter(s => s.length > 18 && s.length < 110);
    const good = /kind|friendly|welcom|fast|perfect|delicious|clean|courteous|respect|great|amazing/i;
    return sents.find(s => good.test(s) && /employee|staff|crew|felt|welcome/i.test(s)) || sents.find(s => good.test(s)) || sents[0] || cs[0].a;
  }

  function parseTime(lines) {
    const res = { people: [], range: null };
    let cur = null;
    for (const l of lines) {
      const t = l.text;
      const rg = t.match(/(\d{1,2}\/\d{1,2}\/\d{4}) through (\d{1,2}\/\d{1,2}\/\d{4})/); if (rg && !res.range) res.range = [rg[1], rg[2]];
      const h = t.match(/^(\(M\)\s*)?([^,]+?),\s*(.+?)\s+-\s+E\d+/);
      if (h && !/Hwy|Ave|Rd|St\b/.test(h[2])) {
        const name = h[3].trim() + ' ' + h[2].trim();
        cur = res.people.find(p => p.name === name);
        if (!cur) { cur = { name, first: h[3].trim(), last: h[2].trim(), mgr: !!h[1], segs: [] }; res.people.push(cur); }
        continue;
      }
      // punch lines come as "in out date [type]" or "date in out [type]", 24-hour (or with am/pm)
      const T = '(\\d{1,2}:\\d{2}(?:\\s*[ap]\\.?m\\.?)?)', D = '(\\d{1,2}\\/\\d{1,2}\\/\\d{2,4})';
      let m = t.match(new RegExp(T + '\\s+' + T + '\\s+' + D + '\\s*(.*)$', 'i')), a, b, dt, ty;
      if (m) [, a, b, dt, ty] = m;
      else if ((m = t.match(new RegExp(D + '\\s+' + T + '\\s+' + T + '\\s*(.*)$', 'i')))) [, dt, a, b, ty] = m;
      if (m && cur) {
        const s0 = clock(a), e0 = clock(b);
        if (dt.split('/')[2].length === 2) dt = dt.replace(/(\d{2})$/, '20$1');
        cur.segs.push({ s: s0, e: e0 < s0 ? e0 + 1440 : e0, date: dt, type: (ty || '').replace(/[\d.:\s]+$/, '').trim() });
      }
    }
    return res;
  }

  function onClock(shop, times) {
    if (!shop.window) return [];
    const ds = shop.date ? `${shop.date[0]}/${shop.date[1]}/${shop.date[2]}` : null;
    const norm = d => d.split('/').map(Number).join('/');
    const [ws, we] = shop.window;
    const c = (shop.cashier || '').trim().split(/\s+/);
    const out = [];
    for (const p of times.people) {
      const segs = p.segs.filter(s => !ds || norm(s.date) === ds);
      const work = segs.filter(s => !/unpaid/i.test(s.type));
      if (!work.length) continue;
      if (!work.some(s => s.s <= we && s.e >= ws)) continue;
      const cashier = c[0] && p.first.toLowerCase() === c[0].toLowerCase() && (!c[1] || p.last[0].toLowerCase() === c[1][0].toLowerCase());
      out.push({ name: p.name, in: Math.min(...segs.map(s => s.s)), out: Math.max(...segs.map(s => s.e)), cashier });
    }
    out.sort((a, b) => b.cashier - a.cashier || a.in - b.in);
    return out.map(o => ({ ...o, span: fmt(o.in) + '-' + fmt(o.out) }));
  }

  const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const clean = s => String(s).replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...').replace(/\u00b7/g, '-').replace(/[^\x20-\x7e\u00a0-\u00ff]/g, '');

  async function build(shopBytes, shop, sum, crew) {
    const { PDFDocument, StandardFonts, rgb } = PDFLib;
    const doc = await PDFDocument.load(shopBytes.slice(0));
    const pg = doc.getPage(0);
    const H = pg.getHeight();
    const F = await doc.embedFont(StandardFonts.Helvetica), B = await doc.embedFont(StandardFonts.HelveticaBold), I = await doc.embedFont(StandardFonts.HelveticaOblique);
    const RED = rgb(0.80, 0.03, 0.07), BLK = rgb(0, 0, 0), GRY = rgb(0.38, 0.38, 0.38), WHT = rgb(1, 1, 1);
    const rect = (x, top, w, h, o) => pg.drawRectangle({ x, y: H - top - h, width: w, height: h, ...o });
    const txt = (s, x, base, size, font, color) => pg.drawText(clean(s), { x, y: H - base, size, font, color });
    const width = (s, f, z) => f.widthOfTextAtSize(clean(s), z);
    const dy = (shop.assignTop ?? 137.5) - 137.5;

    // header date
    if (shop.date) {
      const d = `${MON[shop.date[0] - 1]} ${shop.date[1]}`;
      const cx = (185 + shop.addrLeft) / 2;
      const z = 32; txt(d, cx - width(d, B, z) / 2, 64, z, B, BLK);
      const sub = [shop.day, shop.meal].filter(Boolean).join('  |  ');
      if (sub) txt(sub, cx - width(sub, F, 9) / 2, 78, 9, F, GRY);
      if (shop.assign) { const a = 'Assignment ' + shop.assign; txt(a, cx - width(a, F, 7) / 2, 89, 7, F, GRY); }
    }

    // summary box where Assignment ID / Shop Date were
    const bx = 25, bw = 257, bt = 117 + dy, bb = Math.min((shop.scoreTop ?? 250) - 46, 196 + dy);
    rect(48, 122 + dy, 230, 50, { color: WHT });
    rect(bx, bt, bw, bb - bt, { color: WHT, borderColor: RED, borderWidth: 0.9 });
    rect(bx, bt, bw, 13, { color: RED });
    txt(sum.title, bx + 6, bt + 9.3, 8.2, B, WHT);
    const z = 7.4, lead = 8.9, maxW = bw - 14;
    let base = bt + 13 + 9.5;
    const wrap = (s, f, w) => { const words = clean(s).split(' '); const rows = []; let r = ''; for (const wd of words) { const t = r ? r + ' ' + wd : wd; if (f.widthOfTextAtSize(t, z) > w && r) { rows.push(r); r = wd; } else r = t; } if (r) rows.push(r); return rows; };
    for (const line of sum.lines) {
      if (base > bb - 3) break;
      const quote = /^"/.test(line);
      const m = line.match(/^(-\d+(?:\.\d+)?)\s+(.*)$/);
      let indent = 13, rows;
      if (m) {
        txt(m[1], bx + 6, base, z, B, RED);
        indent = 6 + Math.max(width(m[1], B, z) + 4, 18);
        rows = wrap(m[2], F, maxW - indent + 6);
      } else {
        if (!quote) rect(bx + 6, base - 4.6, 3, 3, { color: RED });
        else indent = 6;
        rows = wrap(line, quote ? I : F, maxW - indent + 6);
      }
      for (const r of rows) { if (base > bb - 3) break; txt(r, bx + indent, base, z, quote ? I : F, quote ? GRY : BLK); base += lead; }
    }

    // crew on the clock
    if (crew.length) {
      const cols = crew.length > 10 ? 3 : 2, rows = Math.ceil(crew.length / cols);
      const fz = cols === 3 ? 6.2 : 7, rl = Math.min(8.6, (36 / rows));
      const x0 = 290, x1 = 573, top = 228 + dy, h = 11 + 5 + rows * rl + 1;
      rect(x0, top, x1 - x0, h, { color: WHT, borderColor: RED, borderWidth: 0.8 });
      rect(x0, top, x1 - x0, 11, { color: RED });
      const win = shop.window ? `${fmt(shop.window[0])}-${fmt(shop.window[1])}` : '';
      txt(`On the clock during the shop  |  ${[shop.day ? shop.day.slice(0, 3) : '', shop.date ? shop.date[0] + '/' + shop.date[1] : '', win].filter(Boolean).join(' ')}`, x0 + 4, top + 8.1, 7.4, B, WHT);
      const nm = p => p.cashier ? p.name + ' (cashier)' : p.name;
      const avail = x1 - x0 - 10;
      let fz2 = fz, need;
      const colW = () => [...Array(cols)].map((_, c) => { const g = crew.slice(c * rows, c * rows + rows); return Math.max(...g.map(p => width(nm(p), p.cashier ? B : F, fz2))) + 10 + Math.max(...g.map(p => width(p.span, F, fz2))); });
      while ((need = colW()).reduce((a, b) => a + b, 0) + 12 * (cols - 1) > avail && fz2 > 5) fz2 -= 0.2;
      const extra = (avail - need.reduce((a, b) => a + b, 0)) / cols;
      const cx = need.map((w, c) => x0 + 5 + need.slice(0, c).reduce((a, b) => a + b + extra, 0));
      crew.forEach((p, i) => {
        const col = Math.floor(i / rows), row = i % rows;
        const x = cx[col], base = top + 11 + 7.5 + row * rl, right = x + need[col] + extra - 6;
        const fz = fz2;
        txt(nm(p), x, base, fz, p.cashier ? B : F, BLK);
        txt(p.span, right - width(p.span, F, fz), base, fz, F, GRY);
      });
    }
    return await doc.save();
  }

  return { readLines, kind, parseShop, parseWindow, parseTime, onClock, summary, build, fmt, MON };
})();


return CORE;
}
/* Schedule core: parse a standard labor-schedule PDF and draw the formatted one. */
var SchedCore = (function () {
  var TIME_RE = /(\d{1,2}:\d{2})\s*([AP]M)\s*[-–]\s*(\d{1,2}:\d{2})\s*([AP]M)/gi;
  var DAY_RE = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/i;
  var SECTION_RE = /^\d+\.\s+\S|[-–]\s*(Hourly|Salary)\s*$|^(Crew|Management|Managers|Team Leaders?|Shift Leaders?)\s*$/i;
  var FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function normTime(t, ap) { var p = t.split(':'); return pad(+p[0]) + ':' + p[1] + ' ' + ap.toUpperCase(); }
  function mins(t) { var m = /(\d+):(\d+) ([AP]M)/.exec(t); if (!m) return 0; var h = +m[1] % 12; if (m[3] === 'PM') h += 12; return h * 60 + +m[2]; }

  function roleOf(section) {
    var s = (section || '').toLowerCase();
    if (/general manager/.test(s)) return { group: 'mgmt', rank: 0, title: 'General Manager' };
    if (/assistant manager/.test(s)) return { group: 'mgmt', rank: 1, title: 'Assistant Manager' };
    if (/shift manager/.test(s)) return { group: 'mgmt', rank: 2, title: 'Shift Manager' };
    if (/manager/.test(s)) return { group: 'mgmt', rank: 3, title: section.replace(/[-–]\s*(Hourly|Salary)\s*$/i, '').trim() };
    if (/leader|ambassador/.test(s)) return { group: 'lead', rank: 0, title: 'Team Leader' };
    return { group: 'crew', rank: 0, title: '' };
  }

  function phrasesOf(items, vp, Util) {
    var it = items.filter(function (i) { return i.str && i.str.trim(); }).map(function (i) {
      var t = Util.transform(vp.transform, i.transform);
      return { s: i.str, x: t[4], y: t[5], w: i.width || 0 };
    });
    it.sort(function (a, b) { return a.y - b.y || a.x - b.x; });
    var lines = [];
    it.forEach(function (i) {
      var L = lines.find(function (l) { return Math.abs(l.y - i.y) < 1.5; });
      if (!L) { L = { y: i.y, items: [] }; lines.push(L); }
      L.items.push(i);
    });
    var out = [];
    lines.forEach(function (L) {
      L.items.sort(function (a, b) { return a.x - b.x; });
      var cur = null;
      L.items.forEach(function (i) {
        var gap = cur ? i.x - (cur.x + cur.w) : 99;
        if (cur && gap < 3) {
          cur.s += (gap > 0.6 && !/\s$/.test(cur.s) && !/^\s/.test(i.s) ? ' ' : '') + i.s;
          cur.w = i.x + i.w - cur.x;
        } else { cur = { s: i.s, x: i.x, y: L.y, w: i.w }; out.push(cur); }
      });
    });
    out.forEach(function (p) { p.s = p.s.replace(/\s+/g, ' ').trim(); p.cx = p.x + p.w / 2; });
    return out.filter(function (p) { return p.s; });
  }

  async function parse(pdfjsLib, data) {
    var doc = await pdfjsLib.getDocument({ data: data, isEvalSupported: false }).promise;
    var res = { store: '', storeNum: '', start: null, end: null, generated: '', employees: [] };
    var byName = {}, section = '';
    for (var p = 1; p <= doc.numPages; p++) {
      var page = await doc.getPage(p);
      var vp = page.getViewport({ scale: 1 });
      var tc = await page.getTextContent();
      var ph = phrasesOf(tc.items, vp, pdfjsLib.Util);
      var emp = ph.find(function (x) { return /^(Employee|Name)$/i.test(x.s); });
      if (!emp) continue;
      var days = ph.filter(function (x) { return Math.abs(x.y - emp.y) < 3 && x.x > emp.x && DAY_RE.test(x.s); })
        .sort(function (a, b) { return a.x - b.x; });
      if (days.length < 7) continue;
      var centers = days.slice(0, 7).map(function (d) { return d.cx; });
      var colW = (centers[6] - centers[0]) / 6;
      var nameMax = centers[0] - colW / 2;
      ph.filter(function (x) { return x.y < emp.y - 3; }).forEach(function (x) {
        var m = /week from (\d{1,2}\/\d{1,2}\/\d{4}) to (\d{1,2}\/\d{1,2}\/\d{4})/i.exec(x.s);
        if (m) { res.start = m[1]; res.end = m[2]; return; }
        var g = /^(\d{1,2}\/\d{1,2}\/\d{4})(\s+\d{1,2}:\d{2})?$/.exec(x.s);
        if (g) { res.generated = g[1]; return; }
        if (!res.store && x.x < nameMax) {
          var s = /^([A-Z]{2,3}-\d{2,6})[-\s]+(.+)$/.exec(x.s);
          if (s) { res.storeNum = s[1]; res.store = s[2].trim(); } else { res.store = x.s; }
        }
      });
      var body = ph.filter(function (x) { return x.y > emp.y + 4 && !/^\d+$/.test(x.s); });
      var left = body.filter(function (x) { return x.x < nameMax - 2; }).sort(function (a, b) { return a.y - b.y; });
      var right = body.filter(function (x) { return x.x >= nameMax - 2; });
      var rows = [];
      left.forEach(function (x) {
        if (SECTION_RE.test(x.s)) { rows.push({ section: x.s, y: x.y }); return; }
        var prev = rows[rows.length - 1];
        if (prev && !prev.section && x.y - prev.yLast < 9.5) { prev.name += ' ' + x.s; prev.yLast = x.y; prev.y = (prev.yFirst + x.y) / 2; return; }
        rows.push({ name: x.s, y: x.y, yFirst: x.y, yLast: x.y, cells: [[], [], [], [], [], [], []] });
      });
      var empRows = rows.filter(function (r) { return !r.section; });
      right.forEach(function (x) {
        var best = null, bd = 1e9;
        empRows.forEach(function (r) { var d = Math.abs((x.y - 2) - (r.y - 2)); if (d < bd) { bd = d; best = r; } });
        if (!best || bd > 15) return;
        var ci = 0, cd = 1e9;
        centers.forEach(function (c, i) { var d = Math.abs(x.cx - c); if (d < cd) { cd = d; ci = i; } });
        best.cells[ci].push(x);
      });
      rows.forEach(function (r) {
        if (r.section) { section = r.section; return; }
        var e = byName[r.name];
        if (!e) {
          var role = roleOf(section);
          e = byName[r.name] = { name: r.name, section: section, group: role.group, rank: role.rank, title: role.title,
            minor: /^\(M\)/i.test(r.name), days: [[], [], [], [], [], [], []], order: res.employees.length };
          res.employees.push(e);
        }
        r.cells.forEach(function (ps, d) {
          if (!ps.length) return;
          ps.sort(function (a, b) { return a.y - b.y || a.x - b.x; });
          var txt = ps.map(function (q) { return q.s; }).join(' ');
          var m, found = [];
          TIME_RE.lastIndex = 0;
          while ((m = TIME_RE.exec(txt))) found.push({ start: normTime(m[1], m[2]), end: normTime(m[3], m[4]) });
          var note = txt.replace(TIME_RE, ' ').replace(/\s+/g, ' ').trim();
          var mic = /manager in charge/i.test(note);
          note = note.replace(/manager in charge/ig, '').replace(/\s+/g, ' ').trim();
          if (!found.length) { if (note) e.days[d].push({ start: '', end: '', note: note, mic: mic }); return; }
          found.forEach(function (f, k) { f.note = k === found.length - 1 ? note : ''; f.mic = mic; e.days[d].push(f); });
        });
      });
    }
    if (!res.employees.length) throw new Error('No schedule rows found in this PDF.');
    return res;
  }

  function weekDates(start) {
    var m = /(\d+)\/(\d+)\/(\d+)/.exec(start || '');
    var d0 = m ? new Date(+m[3], +m[1] - 1, +m[2]) : new Date();
    var out = [];
    for (var i = 0; i < 7; i++) out.push(new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + i));
    return out;
  }

  function micFor(emps, d) {
    var list = [];
    emps.forEach(function (e) {
      e.days[d].forEach(function (s) { if (s.mic && s.start) list.push({ who: e.name.replace(/^\(M\)\s*/i, '').split(' ')[0], t: mins(s.start) }); });
    });
    list.sort(function (a, b) { return a.t - b.t; });
    var am = list.filter(function (x) { return x.t < 12 * 60; }), pm = list.filter(function (x) { return x.t >= 12 * 60; });
    if (!am.length && pm.length > 1) am = [pm.shift()];
    if (!pm.length && am.length > 1) pm = [am.pop()];
    var j = function (a) { return a.map(function (x) { return x.who; }).filter(function (v, i, s) { return s.indexOf(v) === i; }).join(' / ') || '—'; };
    return { am: j(am), pm: j(pm) };
  }

  var FOCUS = {
    truck: { label: 'TRUCK DAY', fill: '#FFE6C7', stroke: '#E08A2C', ink: '#8A4500' },
    shake: { label: 'SHAKE NIGHT / BOIL OUT', fill: '#DDEBFF', stroke: '#4F86D1', ink: '#1A4A85' },
    pump: { label: 'PUMP DAY', fill: '#ECDFFB', stroke: '#9466D3', ink: '#55288C' },
    custom: { label: '', fill: '#E3F4F1', stroke: '#3E9C8C', ink: '#1F5E54' }
  };

  function ordered(emps, sort) {
    var g = { mgmt: [], lead: [], crew: [] };
    emps.forEach(function (e) { g[e.group].push(e); });
    var bare = function (e) { return e.name.replace(/^\(M\)\s*/i, ''); };
    if (sort === 'az') Object.keys(g).forEach(function (k) { g[k].sort(function (a, b) { return bare(a).localeCompare(bare(b)); }); });
    g.mgmt.sort(function (a, b) { return a.rank - b.rank || a.order - b.order; });
    return [['MANAGEMENT', g.mgmt], ['TEAM LEADER', g.lead], ['CREW', g.crew]].filter(function (s) { return s[1].length; });
  }

  function build(jsPDF, data, opt) {
    var doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter' });
    var W = 792, X0 = 26.2, NX = 137.2, CW = 90, X1 = NX + CW * 7;
    var dates = weekDates(data.start);
    var focusOn = opt.focus.some(function (f) { return f.type !== 'none' || f.note; });
    var sections = ordered(data.employees, opt.sort);
    var ro = opt.reqOff || {};
    var F = function (style, size) { doc.setFont('helvetica', style); doc.setFontSize(size); };
    var fill = function (c) { doc.setFillColor(c); };
    var ink = function (c) { doc.setTextColor(c); };
    var fit = function (txt, style, size, maxW, min) { F(style, size); while (doc.getTextWidth(txt) > maxW && size > (min || 4.5)) { size -= 0.2; F(style, size); } return size; };

    // Title
    var title = 'Weekly Schedule · ' + (data.store || 'Store') + (data.storeNum ? ' (' + data.storeNum + ')' : '');
    var tsz = fit(title, 'bold', 18, 470, 12); ink('#111111'); doc.text(title, 25.5, 42);
    var d0 = dates[0], d6 = dates[6];
    var range = FULL[0] + ', ' + MON[d0.getMonth()] + ' ' + d0.getDate() + ' – ' + FULL[6] + ', ' + MON[d6.getMonth()] + ' ' + d6.getDate() + ', ' + d6.getFullYear();
    F('bold', 8.6); ink('#555555'); doc.text(range, X1, 42, { align: 'right' });
    fill('#111111'); doc.rect(25.5, 49.5, X1 - 25.5, 1.5, 'F');

    // Header
    var y = 56.2, hh = 23.3;
    fill('#111111'); doc.rect(X0, y, X1 - X0, hh, 'F');
    F('bold', 8); ink('#FFFFFF'); doc.text('Name', 30.7, y + hh / 2 + 2.8);
    for (var d = 0; d < 7; d++) {
      var cx = NX + CW * d + CW / 2;
      F('bold', 8.2); ink('#FFFFFF'); doc.text(FULL[d], cx, y + 9.8, { align: 'center' });
      F('normal', 6.6); ink('#CFCFCF'); doc.text(MON[dates[d].getMonth()] + ' ' + dates[d].getDate(), cx, y + 18.2, { align: 'center' });
      if (d) { fill('#444444'); doc.rect(NX + CW * d - 0.35, y, 0.7, hh, 'F'); }
    }
    fill('#444444'); doc.rect(NX - 0.35, y, 0.7, hh, 'F');
    y += hh;

    var grid = function (top, h) {
      fill('#E6E6E6');
      doc.rect(X0 - 0.7, top, 0.7, h, 'F'); doc.rect(X1 - 0.7, top, 0.7, h, 'F');
      for (var i = 0; i <= 6; i++) doc.rect(NX + CW * i - 0.7, top, 0.7, h, 'F');
      fill('#DDDDDD'); doc.rect(X0 - 0.7, top + h - 0.7, X1 - X0 + 0.7, 0.7, 'F');
    };

    // Day focus
    if (focusOn) {
      var fh = 36;
      fill('#FFFFFF'); doc.rect(X0, y, X1 - X0, fh, 'F');
      fill('#F0F0F0'); doc.rect(X0, y, NX - X0, fh, 'F');
      F('bold', 8.6); ink('#111111'); doc.text('Day Focus', 30.7, y + fh / 2 + 3);
      opt.focus.forEach(function (f, d) {
        var x0 = NX + CW * d, cx = x0 + CW / 2, bw = CW - 8;
        var st = FOCUS[f.type];
        var lab = st ? (f.type === 'custom' ? (f.text || '').toUpperCase() : st.label) : '';
        if (!lab) st = null;
        var lines = [];
        if (f.note) {
          F('bold', 5.6); doc.splitTextToSize(opt.noteHead || '', bw - 2).forEach(function (l) { lines.push(['bold', 5.6, '#B3261E', l]); });
          F('normal', 5.3); doc.splitTextToSize(opt.noteBody || '', bw - 2).forEach(function (l) { lines.push(['normal', 5.3, '#444444', l]); });
          lines = lines.filter(function (l) { return l[3]; });
        }
        var bh = st ? 11.5 : 0, gap = st && lines.length ? 2.5 : 0, lead = 6.4;
        var total = bh + gap + lines.length * lead;
        var top = y + (fh - total) / 2;
        if (st) {
          fill(st.fill); doc.setDrawColor(st.stroke); doc.setLineWidth(0.8);
          doc.roundedRect(x0 + 4, top, bw, bh, 2.5, 2.5, 'FD');
          var s = fit(lab, 'bold', 6.6, bw - 5, 4.4); ink(st.ink); doc.text(lab, cx, top + bh / 2 + s * 0.36, { align: 'center' });
          top += bh + gap;
        }
        lines.forEach(function (l) { F(l[0], l[1]); ink(l[2]); doc.text(l[3], cx, top + l[1] * 0.95, { align: 'center' }); top += lead; });
      });
      grid(y, fh); y += fh;
    }

    // Manager in charge
    var mh = 24;
    fill('#F0F0F0'); doc.rect(X0, y, X1 - X0, mh, 'F');
    F('bold', 8.6); ink('#111111'); doc.text('Manager in Charge', 30.7, y + mh / 2 + 3);
    for (d = 0; d < 7; d++) {
      var m = micFor(data.employees, d), mo = (opt.micOverride || [])[d] || {}, cx2 = NX + CW * d + CW / 2; if (mo.am) m.am = mo.am.split(' ')[0]; if (mo.pm) m.pm = mo.pm.split(' ')[0];
      [['AM', m.am, y + 8.6], ['PM', m.pm, y + 18]].forEach(function (r) {
        F('bold', 7.4); var nw = doc.getTextWidth(r[1]);
        var tw = 13 + 3 + nw, sx = cx2 - tw / 2;
        fill('#FFE89A'); doc.roundedRect(sx, r[2] - 6, 13, 7.6, 1.2, 1.2, 'F');
        F('bold', 5.4); ink('#5C4A00'); doc.text(r[0], sx + 6.5, r[2] - 0.3, { align: 'center' });
        F('bold', 7.4); ink('#111111'); doc.text(r[1], sx + 16, r[2]);
      });
    }
    grid(y, mh); y += mh;

    // Rows, scaled to fit
    var bottom = 572, secH = 13.5;
    var rowH = function (e) {
      var tall = e.title || e.days.some(function (ss) { return ss.length > 1 || ss.some(function (s) { return s.note; }); });
      F('bold', 8.2); var wrap = doc.getTextWidth(e.name) > NX - X0 - 9;
      return (tall || wrap) ? 24 : 21;
    };
    var need = 0;
    sections.forEach(function (s) { need += secH; s[1].forEach(function (e) { need += rowH(e); }); });
    var k = Math.min(1, (bottom - y) / need);
    sections.forEach(function (sec) {
      var sh = secH * Math.max(k, 0.8);
      fill('#333333'); doc.rect(X0, y, X1 - X0, sh, 'F');
      F('bold', 7.6); ink('#FFFFFF'); doc.text(sec[0], 30.7, y + sh / 2 + 2.7, { charSpace: 1.6 });
      y += sh;
      sec[1].forEach(function (e, idx) {
        var h = rowH(e) * k;
        fill(idx % 2 ? '#F7F7F7' : '#FFFFFF'); doc.rect(X0, y, X1 - X0, h, 'F');
        var nm = e.name;
        F('bold', 8.2); var nl = doc.splitTextToSize(nm, NX - X0 - 9);
        var sub = e.title && e.group !== 'crew' ? e.title : '';
        var blockH = nl.length * 8.6 + (sub ? 6.6 : 0);
        var ty = y + (h - blockH) / 2 + 6.6;
        ink('#111111'); nl.forEach(function (l) { doc.text(l, 30.7, ty); ty += 8.6; });
        if (sub) { F('normal', 5.6); ink('#555555'); doc.text(sub, 30.7, ty - 2.4); }
        for (var dd = 0; dd < 7; dd++) {
          var x0 = NX + CW * dd, cxx = x0 + CW / 2, shifts = e.days[dd];
          var key = e.name + '|' + dd;
          if (!shifts.length && ro[key]) {
            fill('#FFEDEE'); doc.setDrawColor('#D3192B'); doc.setLineWidth(0.7); doc.setLineDashPattern([2, 1.4], 0);
            doc.roundedRect(x0 + 4, y + h / 2 - 5.8, CW - 8, 11.6, 1.6, 1.6, 'FD'); doc.setLineDashPattern([], 0);
            F('bold', 6.8); ink('#D3192B'); doc.text('REQUESTED OFF', cxx, y + h / 2 + 2.4, { align: 'center', charSpace: 0.3 });
            continue;
          }
          if (!shifts.length) { F('bold', 5.8); ink('#B5B5B5'); doc.text('OFF', cxx, y + h / 2 + 2, { align: 'center', charSpace: 0.8 }); continue; }
          var n = shifts.length, ph = Math.min(h - 4, n > 1 ? (h - 4) / n : (shifts[0].note ? 19 : 12));
          var py = y + (h - ph * n - (n - 1) * 1) / 2;
          shifts.forEach(function (s) {
            var green = e.minor;
            fill(green ? '#DDF5E3' : '#FFF3C4'); doc.setDrawColor(green ? '#7CC79A' : '#E8C766'); doc.setLineWidth(0.7);
            doc.roundedRect(x0 + 4, py, CW - 8, ph, 2, 2, 'FD');
            var t = s.start ? s.start + ' - ' + s.end : '';
            var note = n > 1 ? '' : s.note;
            if (t && note && ph >= 15) {
              var fs = fit(t, 'bold', 7, CW - 12, 5); ink('#1A1A1A'); doc.text(t, cxx, py + ph / 2 - 1, { align: 'center' });
              fit(note, 'bold', 5.4, CW - 12, 4); ink('#333333'); doc.text(note, cxx, py + ph / 2 + 5.6, { align: 'center' });
            } else {
              var lab2 = t || note; var fs2 = fit(lab2, 'bold', 7, CW - 12, 4.5);
              ink('#1A1A1A'); doc.text(lab2, cxx, py + ph / 2 + fs2 * 0.36, { align: 'center' });
            }
            py += ph + 1;
          });
        }
        grid(y, h); y += h;
      });
    });

    // Footer
    var fy = y + 13;
    F('normal', 6.6); ink('#444444');
    var parts = [['OFF', '#444444', 'bold'], [' = not scheduled that day   •   ', '#444444', 'normal'], ['REQUESTED OFF', '#D3192B', 'bold'], [' = time-off request   •   ', '#444444', 'normal'], ['Green', '#1E8A4C', 'bold'], [' = minor', '#444444', 'normal']];
    var fx = 25.5;
    parts.forEach(function (p) { F(p[2], 6.6); ink(p[1]); doc.text(p[0], fx, fy); fx += doc.getTextWidth(p[0]); });
    if (opt.posted) { F('normal', 6.6); ink('#444444'); doc.text('Posted ' + opt.posted, X1, fy, { align: 'right' }); }
    return doc;
  }

  function fileName(data) {
    var d = weekDates(data.start);
    var a = MON[d[0].getMonth()] + '_' + d[0].getDate() + '-' + (d[6].getMonth() !== d[0].getMonth() ? MON[d[6].getMonth()] + '_' : '') + d[6].getDate();
    return ((data.store || 'Store').replace(/[^A-Za-z0-9]+/g, '_') + '_Schedule_' + a + '_Landscape.pdf');
  }

  return { parse: parse, build: build, fileName: fileName, weekDates: weekDates, FOCUS: FOCUS, FULL: FULL };
})();



const SF_SAMPLE = {"store":"Sample","storeNum":"NY-0000","start":"12/14/2026","end":"12/20/2026","generated":"12/14/2026","employees":[{"name":"Alex Rivera","section":"2. Crew","group":"crew","rank":0,"title":"","minor":false,"days":[[],[],[{"start":"08:00 AM","end":"03:00 PM","note":"","mic":false}],[{"start":"11:00 AM","end":"04:00 PM","note":"","mic":false}],[{"start":"04:00 PM","end":"08:00 PM","note":"","mic":false}],[{"start":"08:00 AM","end":"03:00 PM","note":"","mic":false}],[]],"order":0},{"name":"Jordan Lee","section":"2. Crew","group":"crew","rank":0,"title":"","minor":false,"days":[[],[{"start":"11:00 AM","end":"04:00 PM","note":"","mic":false}],[{"start":"03:00 PM","end":"08:00 PM","note":"","mic":false}],[],[{"start":"12:00 PM","end":"04:00 PM","note":"","mic":false}],[{"start":"11:00 AM","end":"04:00 PM","note":"","mic":false}],[{"start":"04:00 PM","end":"10:30 PM","note":"","mic":false}]],"order":1},{"name":"Taylor Brooks","section":"2. Crew","group":"crew","rank":0,"title":"","minor":false,"days":[[{"start":"05:30 PM","end":"09:00 PM","note":"","mic":false}],[{"start":"07:30 PM","end":"10:30 PM","note":"","mic":false}],[],[{"start":"03:00 PM","end":"08:00 PM","note":"","mic":false}],[],[{"start":"12:00 PM","end":"06:00 PM","note":"","mic":false}],[{"start":"12:00 PM","end":"05:00 PM","note":"","mic":false}]],"order":2},{"name":"Morgan Diaz","section":"2. Crew","group":"crew","rank":0,"title":"","minor":false,"days":[[{"start":"03:00 PM","end":"10:30 PM","note":"","mic":false}],[],[],[],[],[{"start":"03:00 PM","end":"10:30 PM","note":"","mic":false}],[{"start":"03:00 PM","end":"10:30 PM","note":"","mic":false}]],"order":3},{"name":"Casey Nguyen","section":"2. Crew","group":"crew","rank":0,"title":"","minor":false,"days":[[],[{"start":"04:00 PM","end":"10:30 PM","note":"","mic":false}],[{"start":"04:00 PM","end":"10:30 PM","note":"","mic":false}],[],[{"start":"08:00 AM","end":"03:00 PM","note":"","mic":false}],[{"start":"04:00 PM","end":"10:30 PM","note":"","mic":false}],[{"start":"11:00 AM","end":"04:00 PM","note":"","mic":false}]],"order":4},{"name":"Riley Patel","section":"2. Crew","group":"crew","rank":0,"title":"","minor":false,"days":[[{"start":"04:00 PM","end":"10:30 PM","note":"","mic":false}],[],[],[{"start":"12:00 PM","end":"08:00 PM","note":"","mic":false}],[],[{"start":"05:00 PM","end":"10:00 PM","note":"","mic":false}],[{"start":"03:00 PM","end":"10:30 PM","note":"","mic":false}]],"order":5},{"name":"Jamie Ortiz","section":"2. Crew","group":"crew","rank":0,"title":"","minor":false,"days":[[],[],[],[],[],[{"start":"05:30 PM","end":"09:00 PM","note":"","mic":false}],[{"start":"05:30 PM","end":"09:00 PM","note":"","mic":false}]],"order":6},{"name":"Avery Kim","section":"2. Crew","group":"crew","rank":0,"title":"","minor":false,"days":[[],[],[{"start":"07:30 PM","end":"10:30 PM","note":"","mic":false}],[{"start":"07:30 PM","end":"10:30 PM","note":"","mic":false}],[{"start":"07:30 PM","end":"10:30 PM","note":"","mic":false}],[{"start":"07:30 PM","end":"10:30 PM","note":"","mic":false}],[{"start":"07:30 PM","end":"10:30 PM","note":"","mic":false}]],"order":7},{"name":"Drew Santos","section":"2. Crew","group":"crew","rank":0,"title":"","minor":false,"days":[[{"start":"11:00 AM","end":"04:00 PM","note":"","mic":false}],[{"start":"08:00 AM","end":"02:30 PM","note":"Truck Delivery","mic":false}],[{"start":"11:00 AM","end":"04:00 PM","note":"","mic":false}],[],[],[],[{"start":"08:00 AM","end":"03:00 PM","note":"","mic":false}]],"order":8},{"name":"Quinn Walker","section":"2. Crew","group":"crew","rank":0,"title":"","minor":false,"days":[[{"start":"08:00 AM","end":"03:30 PM","note":"","mic":false}],[{"start":"08:00 AM","end":"03:30 PM","note":"","mic":false}],[],[{"start":"08:00 AM","end":"03:30 PM","note":"","mic":false}],[{"start":"08:00 AM","end":"03:30 PM","note":"","mic":false}],[],[]],"order":9},{"name":"Parker Reyes","section":"2. Crew","group":"crew","rank":0,"title":"","minor":false,"days":[[{"start":"07:30 PM","end":"10:30 PM","note":"","mic":false}],[{"start":"05:00 PM","end":"09:30 PM","note":"","mic":false}],[],[{"start":"04:00 PM","end":"10:30 PM","note":"","mic":false}],[{"start":"04:00 PM","end":"10:30 PM","note":"","mic":false}],[],[]],"order":10},{"name":"(M) Skyler Moore","section":"2. Crew","group":"crew","rank":0,"title":"","minor":true,"days":[[],[],[{"start":"05:30 PM","end":"09:30 PM","note":"","mic":false}],[],[{"start":"05:00 PM","end":"10:00 PM","note":"","mic":false}],[],[{"start":"05:00 PM","end":"09:30 PM","note":"","mic":false}]],"order":11},{"name":"Rowan Hayes","section":"2. Crew","group":"crew","rank":0,"title":"","minor":false,"days":[[{"start":"03:00 PM","end":"10:30 PM","note":"","mic":false}],[{"start":"03:00 PM","end":"10:30 PM","note":"","mic":false}],[{"start":"03:00 PM","end":"10:30 PM","note":"","mic":false}],[{"start":"03:00 PM","end":"10:30 PM","note":"","mic":false}],[{"start":"03:00 PM","end":"10:30 PM","note":"","mic":false}],[],[]],"order":12},{"name":"Sam Carter","section":"Assistant Manager-Hourly","group":"mgmt","rank":1,"title":"Assistant Manager","minor":false,"days":[[{"start":"08:00 AM","end":"03:00 PM","note":"","mic":true}],[],[],[{"start":"08:00 AM","end":"03:00 PM","note":"","mic":true}],[{"start":"08:00 AM","end":"03:00 PM","note":"","mic":true}],[{"start":"02:30 PM","end":"10:30 PM","note":"","mic":true}],[{"start":"08:00 AM","end":"03:00 PM","note":"","mic":true}]],"order":13},{"name":"Dana Price","section":"General Manager-Salary","group":"mgmt","rank":0,"title":"General Manager","minor":false,"days":[[],[{"start":"08:00 AM","end":"04:00 PM","note":"","mic":true}],[{"start":"08:00 AM","end":"04:00 PM","note":"","mic":true}],[],[],[{"start":"08:00 AM","end":"04:00 PM","note":"","mic":true}],[]],"order":14},{"name":"Blake Turner","section":"Shift Leader-Hourly","group":"lead","rank":0,"title":"Team Leader","minor":false,"days":[[],[{"start":"03:00 PM","end":"10:30 PM","note":"Brand Ambassador","mic":false}],[{"start":"03:00 PM","end":"10:30 PM","note":"Brand Ambassador","mic":false}],[{"start":"03:00 PM","end":"10:30 PM","note":"Brand Ambassador","mic":false}],[{"start":"03:00 PM","end":"10:30 PM","note":"Brand Ambassador","mic":false}],[{"start":"03:00 PM","end":"10:30 PM","note":"Brand Ambassador","mic":false}],[]],"order":15},{"name":"Emery Cole","section":"Shift Manager-Hourly","group":"mgmt","rank":2,"title":"Shift Manager","minor":false,"days":[[],[],[],[],[],[],[{"start":"02:30 PM","end":"10:30 PM","note":"","mic":true}]],"order":16},{"name":"Reese Foster","section":"Shift Manager-Hourly","group":"mgmt","rank":2,"title":"Shift Manager","minor":false,"days":[[{"start":"02:30 PM","end":"10:30 PM","note":"","mic":true}],[{"start":"02:30 PM","end":"10:30 PM","note":"","mic":true}],[{"start":"02:30 PM","end":"10:30 PM","note":"","mic":true}],[{"start":"02:30 PM","end":"10:30 PM","note":"","mic":true}],[{"start":"02:30 PM","end":"10:30 PM","note":"","mic":true}],[],[]],"order":17}]};
// ---------- Libraries (loaded the first time one of these pages opens) ----------
const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/';
let libs = null;
function loadScript(src) {
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(Error('Could not load ' + src.split('/').pop())); document.head.appendChild(s); });
}
function loadLibs() {
  return libs ||= (async () => {
    const prev = window.pdfjsLib;
    await loadScript(CDN + 'pdf.js/3.11.174/pdf.min.js');
    const pdfjs = window.pdfjsLib;
    if (prev !== undefined) window.pdfjsLib = prev;      // leave whatever the rest of the app uses alone
    pdfjs.GlobalWorkerOptions.workerSrc = CDN + 'pdf.js/3.11.174/pdf.worker.min.js';
    await Promise.all([loadScript(CDN + 'pdf-lib/1.17.1/pdf-lib.min.js'), loadScript(CDN + 'jspdf/2.5.1/jspdf.umd.min.js')]);
    return { pdfjs, PDFLib: window.PDFLib, jsPDF: window.jspdf.jsPDF, CORE: makeCoverCore(pdfjs, window.PDFLib) };
  })().catch(e => { libs = null; throw e; });
}
let dlNs; const downloads = () => dlNs ||= (window.claude?.use ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null));
const H = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const back = `<button type="button" class="quiet" data-bbx-home>← Home</button>`;

// ---------- Styles ----------
const css = document.createElement('style');
css.textContent = `
.bbx,.bbx *{box-sizing:border-box}
.bbx{max-width:1240px;margin:0 auto;padding:20px 20px 56px;color:#16181d}
.bbx h1{margin:8px 0 6px;font-size:clamp(26px,3.4vw,34px);line-height:1.1}
.bbx .lead{margin:0 0 18px;color:#5a5e67;max-width:70ch}
.bbx .bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px}
.bbx .bbtn{min-height:44px;padding:0 18px;border-radius:10px;border:1px solid #d6d7dc;background:#fff;color:#16181d;font:inherit;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:8px}
.bbx .bbtn.pri{background:#d21033;border-color:#d21033;color:#fff}
.bbx .bbtn:disabled{opacity:.45;cursor:default}
.bbx .bbtn input[type=file]{position:absolute;width:1px;height:1px;opacity:0}
.bbx .status{min-height:22px;color:#5a5e67;font-size:14px;margin:0 0 12px}
.bbx .status .err,.bbx .err{color:#c0182b}
.bbx .chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.bbx .chip{background:#fff;border:1px solid #e3e4e9;border-radius:999px;padding:4px 6px 4px 12px;font-size:14px;display:flex;gap:8px;align-items:center}
.bbx .chip b{color:#b00b1e;font-weight:600}
.bbx .chip button{border:0;background:none;cursor:pointer;color:#6b6f78;font-size:18px;min-width:32px;min-height:32px}
.bbx .card{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:24px;background:#fff;border:1px solid #e3e4e9;border-radius:14px;padding:18px;margin-bottom:20px}
@media(max-width:820px){.bbx .card{grid-template-columns:minmax(0,1fr)}}
.bbx .sheet{background:#fff;border-radius:6px;box-shadow:0 1px 0 #e3e4e9,0 8px 24px rgba(0,0,0,.10);overflow:hidden;aspect-ratio:595/842}
.bbx .sheet canvas{display:block;width:100%;height:100%}
.bbx .side h2{margin:0;font-size:clamp(24px,3vw,32px)}
.bbx .meta{color:#5a5e67;margin:6px 0 14px}
.bbx .score{display:inline-block;font-weight:800;font-size:14px;padding:3px 10px;border-radius:6px;background:#d21033;color:#fff;margin-left:8px;vertical-align:middle}
.bbx .score.ok{background:#16181d}
.bbx .side h3{font-size:15px;font-weight:600;margin:16px 0 6px}
.bbx textarea,.bbx input[type=text],.bbx select{font:inherit;font-size:16px;color:#16181d;background:#f7f7f9;border:1px solid #d6d7dc;border-radius:8px}
.bbx textarea{width:100%;min-height:150px;padding:10px 12px;line-height:1.45;resize:vertical}
.bbx input[type=text],.bbx select{width:100%;min-height:44px;padding:0 10px}
.bbx .win{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;font-size:14px;color:#5a5e67;margin-bottom:8px}
.bbx .win input{flex:1 1 180px;width:auto}
.bbx .hint{font-size:13px;color:#6b6f78;margin:4px 0 0}
.bbx table{width:100%;border-collapse:collapse;font-size:15px}
.bbx td,.bbx th{text-align:left;padding:6px 8px;border-bottom:1px solid #e3e4e9}
.bbx th{font-weight:600;color:#6b6f78;font-size:13px}
.bbx td.t{white-space:nowrap;text-align:right;color:#6b6f78}
.bbx .warn{background:#fff3cd;border-radius:10px;padding:10px 12px;font-size:14px;margin-top:12px}
.bbx .actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px}
.bbx .empty{background:#fff;border:1px dashed #cfd1d7;border-radius:14px;padding:22px}
.bbx .empty ol{margin:8px 0 0;padding-left:20px}.bbx .empty li{margin-bottom:8px}
.bbx.drag .empty,.bbx.drag .sf-prev{outline:3px dashed #d21033;outline-offset:4px}
.sf-wrap{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:22px;align-items:start}
@media(max-width:980px){.sf-wrap{grid-template-columns:minmax(0,1fr)}}
.sf-prev{background:#f5f5f7;border:1px solid #e3e4e9;border-radius:14px;padding:12px}
@media(min-width:981px){.sf-prev{position:sticky;top:12px}}
.sf-prev canvas{width:100%;height:auto;display:block;background:#fff;border-radius:6px;box-shadow:0 1px 3px rgba(0,0,0,.18)}
.sf-tag{background:#ffd84d;color:#111;font-size:13px;font-weight:600;padding:2px 8px;border-radius:99px;margin-right:6px}
.sf-side{display:grid;gap:14px}
.sf-side .card{display:block;padding:16px;margin:0}
.sf-side h2{font-size:19px;margin:0 0 10px}
.sf-row{display:grid;grid-template-columns:86px minmax(0,1fr);gap:8px;align-items:center;margin-bottom:8px}
.sf-row label,.sf-lab{font-size:14px;font-weight:600}
.sf-chk{display:flex;align-items:center;gap:8px;font-size:14px;min-height:32px;cursor:pointer}
.sf-chk input{width:20px;height:20px;accent-color:#16181d;flex:none}
.sf-drow{display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:8px;align-items:center}
.sf-day{border-top:1px solid #e3e4e9;padding-top:8px;margin-top:8px}
.sf-day:first-child{border:0;margin:0;padding:0}
.sf-day .custom{margin-top:6px}
.sf-list{display:grid;gap:6px;margin-top:8px}
.sf-pill{display:flex;justify-content:space-between;align-items:center;gap:8px;background:#ffedee;color:#9b1020;border-radius:8px;padding:4px 4px 4px 10px;font-size:14px;font-weight:600}
.sf-pill button{min-width:36px;min-height:36px;border:0;background:transparent;cursor:pointer;font-size:18px;color:inherit}
.sf-add{width:100%;margin-top:6px;justify-content:center;background:#16181d!important;color:#fff!important;border-color:#16181d!important}
.sf-minors{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:0 10px}
.bbx-panel .row{display:flex;flex-wrap:wrap;gap:10px}`;
document.head.appendChild(css);

// Drag and drop onto a page: files dropped anywhere on it are handed to `onFiles`.
function dropZone(root, onFiles) {
  let n = 0;
  root.addEventListener('dragenter', e => { e.preventDefault(); n++; root.classList.add('drag'); });
  root.addEventListener('dragover', e => e.preventDefault());
  root.addEventListener('dragleave', () => { if (--n <= 0) { n = 0; root.classList.remove('drag'); } });
  root.addEventListener('drop', e => { e.preventDefault(); n = 0; root.classList.remove('drag'); onFiles([...(e.dataTransfer?.files || [])]); });
}

// =====================================================================================
// Secret shop cover maker
// =====================================================================================
const CV = { files: [], results: [], dl: null };
async function coverPage() {
  const app = document.getElementById('app');
  app.innerHTML = `<div class="bbx" id="ck">${back}<div class="eyebrow">Secret Shopper</div><h1>Secret shop cover maker</h1>
    <p class="lead">Add the shop report and the Employee Time Detail for that day. The front page comes back with the date up top, a why-not-100 or biggest-wins box, and the crew who were on the clock.</p>
    <div class="bar"><label class="bbtn pri">+ Add PDFs<input id="ck-file" type="file" accept="application/pdf,.pdf" multiple></label><span class="hint">Shop reports and time detail reports, any order. You can also drop them on this page.</span></div>
    <p class="status" id="ck-status" role="status">Loading the PDF tools…</p>
    <div class="chips" id="ck-files"></div>
    <div class="empty" id="ck-empty"><b>What you get</b><ol>
      <li><b>The date in big letters</b> in the header, like DEC 13, with the day and meal period under it.</li>
      <li><b>A summary box</b> where Assignment ID and Shop Date used to be. Under 100, it lists every point lost and why. At 100, it calls out the biggest wins.</li>
      <li><b>The crew on the clock</b> during the shopper's time window, pulled from the time detail, with the cashier from the receipt marked.</li></ol>
      <p class="hint">Everything runs on this page. The PDFs aren't uploaded anywhere. You can edit the summary lines before downloading.</p></div>
    <div id="ck-out"></div></div>`;
  const root = document.getElementById('ck');
  let L;
  try { L = await loadLibs(); } catch (e) { setCk(`<span class="err">The PDF tools didn't load. Check your internet and open this page again.</span>`); return; }
  CV.dl = await downloads();
  if (!document.getElementById('ck')) return;               // navigated away while loading
  const $ = id => document.getElementById(id);
  const CORE = L.CORE, pdfjs = L.pdfjs;

  async function add(list) {
    for (const f of list) {
      if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) continue;
      setCk('Reading ' + H(f.name) + '…');
      try { const bytes = new Uint8Array(await f.arrayBuffer()); const lines = await CORE.readLines(bytes); CV.files.push({ name: f.name, bytes, lines, kind: CORE.kind(lines) }); }
      catch { CV.files.push({ name: f.name, kind: 'bad' }); }
    }
    await process();
  }
  async function process() {
    CV.results.length = 0;
    const shops = CV.files.filter(f => f.kind === 'shop'), times = CV.files.filter(f => f.kind === 'time').map(f => ({ ...f, t: CORE.parseTime(f.lines) }));
    for (const s of shops) {
      const shop = CORE.parseShop(s.lines);
      const inRange = t => { if (!t.t.range || !shop.date) return false; const d = new Date(shop.date[2], shop.date[0] - 1, shop.date[1]); const p = x => { const [m, dd, y] = x.split('/').map(Number); return new Date(y, m - 1, dd); }; return d >= p(t.t.range[0]) && d <= p(t.t.range[1]); };
      const tf = times.find(inRange) || (times.length === 1 && !times[0].t.range ? times[0] : null);
      CV.results.push({ file: s, shop, crew: tf ? CORE.onClock(shop, tf.t) : [], sum: CORE.summary(shop), timeFile: tf });
    }
    for (const r of CV.results) await rebuild(r);
    draw();
  }
  async function rebuild(r) {
    r.pdf = await CORE.build(r.file.bytes, r.shop, r.sum, r.crew);
    const d = r.shop.date;
    r.fname = `Secret Shop ${d ? [String(d[0]).padStart(2, '0'), String(d[1]).padStart(2, '0'), d[2]].join('-') : ''} - ${(r.shop.city.split(',')[0] || 'Store').trim()}.pdf`.replace(/[^\w .-]/g, '');
  }
  async function preview(r, canvas) {
    if (!canvas) return;
    const doc = await pdfjs.getDocument({ data: r.pdf.slice(0), isEvalSupported: false }).promise;
    const page = await doc.getPage(1), vp = page.getViewport({ scale: 2 });
    canvas.width = vp.width; canvas.height = vp.height;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
  }
  function draw() {
    if (!$('ck')) return;
    const files = CV.files, results = CV.results, dl = CV.dl;
    $('ck-files').innerHTML = files.map((f, i) => `<span class="chip">${H(f.name)} <b>${f.kind === 'shop' ? 'shop report' : f.kind === 'time' ? 'time detail' : 'not recognized'}</b><button type="button" aria-label="Remove ${H(f.name)}" data-rm="${i}">&times;</button></span>`).join('');
    $('ck-empty').hidden = results.length > 0;
    const shops = files.filter(f => f.kind === 'shop').length, times = files.filter(f => f.kind === 'time').length;
    setCk(!files.length ? 'Add a shop report and the time detail for the same day.' : !shops ? 'Now add the shop report.' : !times ? 'Cover built. Add the Employee Time Detail to list the crew on the clock.' : `${results.length} cover${results.length > 1 ? 's' : ''} ready.`);
    $('ck-out').innerHTML = results.map((r, i) => {
      const s = r.shop, d = s.date, ok = s.score === 100;
      const warn = !r.timeFile ? (files.some(f => f.kind === 'time') ? 'The time detail you added is for a different date. Add the one for ' + (d ? d.join('/') : 'this shop') + '.' : files.some(f => f.kind !== 'shop') ? 'One of the PDFs was not recognized as an Employee Time Detail. Export it again from the time clock as a PDF and add it here.' : 'Add the Employee Time Detail for this date to list the crew.') : !s.window ? 'Could not read the shopper\'s time window from the shop report. Type it in the box above, like 1:30 pm-3:59 pm, and press Enter.' : 'The time detail has no punches overlapping ' + (s.windowText || 'the shop window') + ' on ' + (d ? d.join('/') : 'the shop date') + '.';
      return `<article class="card"><div class="sheet"><canvas id="ck-cv${i}" aria-label="Preview of the new front page"></canvas></div>
        <div class="side"><h2>${d ? CORE.MON[d[0] - 1] + ' ' + d[1] : 'Shop'} ${s.score != null ? `<span class="score ${ok ? 'ok' : ''}">${H(s.score)}/100</span>` : ''}</h2>
        <p class="meta">${H([s.city, s.day, s.meal, s.windowText].filter(Boolean).join(' · '))}${s.assign ? ' · #' + H(s.assign) : ''}</p>
        <h3>${H(r.sum.title)}</h3><textarea data-i="${i}" aria-label="Summary lines">${H(r.sum.lines.join('\n'))}</textarea>
        <p class="hint">One line per bullet. Start a line with -8 to show points lost. Wrap a line in quotes for a shopper quote. About 7 short lines fit.</p>
        <h3>On the clock</h3><label class="win">Shopper's window <input type="text" data-w="${i}" value="${H(s.windowText || '')}" placeholder="e.g. 1:30 pm-3:59 pm"></label>
        ${r.crew.length ? `<table><thead><tr><th>Employee</th><th style="text-align:right">In-out</th></tr></thead><tbody>${r.crew.map(p => `<tr><td>${H(p.name)}${p.cashier ? ' <b>(cashier)</b>' : ''}</td><td class="t">${H(p.span)}</td></tr>`).join('')}</tbody></table>` : `<div class="warn">${H(warn)}</div>`}
        ${r.timeFile ? `<p class="hint">Times from ${H(r.timeFile.name)}${r.timeFile.t.range ? ' (' + H(r.timeFile.t.range.join(' to ')) + ')' : ''}, ${r.timeFile.t.people.length} employees found.</p>` : ''}
        <div class="actions">${dl ? `<button type="button" class="bbtn pri" data-dl="${i}">Download PDF</button><button type="button" class="bbtn" data-pr="${i}">Print copy</button>` : `<span class="hint">Downloads work when this page is open in Claude.</span>`}</div>
        <p class="hint" id="ck-msg${i}" role="status"></p>${dl ? `<p class="hint">Print copy saves a PDF with page 1 in color and the rest in grayscale.</p>` : ''}</div></article>`;
    }).join('');
    results.forEach((r, i) => preview(r, $('ck-cv' + i)).catch(() => {}));
  }
  async function printCopy(r, m) {
    const { PDFDocument } = L.PDFLib;
    const src = await pdfjs.getDocument({ data: r.pdf.slice(0), isEvalSupported: false }).promise;
    const base = await PDFDocument.load(r.pdf.slice(0)), out = await PDFDocument.create();
    const [first] = await out.copyPages(base, [0]); out.addPage(first);
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
    for (let p = 2; p <= src.numPages; p++) {
      m.textContent = `Making page ${p} of ${src.numPages} grayscale…`;
      const page = await src.getPage(p), vp = page.getViewport({ scale: 2.5 });
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const img = ctx.getImageData(0, 0, cv.width, cv.height), d = img.data;
      for (let k = 0; k < d.length; k += 4) { const g = Math.round(d[k] * 0.299 + d[k + 1] * 0.587 + d[k + 2] * 0.114); d[k] = d[k + 1] = d[k + 2] = g; }
      ctx.putImageData(img, 0, 0);
      const jpg = await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.9));
      const im = await out.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
      const sz = base.getPage(p - 1).getSize(), pg = out.addPage([sz.width, sz.height]);
      pg.drawImage(im, { x: 0, y: 0, width: sz.width, height: sz.height });
    }
    return await out.save();
  }

  let tmr;
  $('ck-out').addEventListener('input', e => {
    const i = e.target.dataset.i; if (i == null) return;
    const r = CV.results[i];
    r.sum.lines = e.target.value.split('\n').map(s => s.trim()).filter(Boolean);
    clearTimeout(tmr); tmr = setTimeout(async () => { await rebuild(r); preview(r, $('ck-cv' + i)); }, 400);
  });
  $('ck-out').addEventListener('change', async e => {
    const i = e.target.dataset.w; if (i == null) return;
    const r = CV.results[i];
    r.shop.windowText = e.target.value.trim(); r.shop.window = CORE.parseWindow(r.shop.windowText);
    r.crew = r.timeFile ? CORE.onClock(r.shop, r.timeFile.t) : [];
    await rebuild(r); draw();
  });
  $('ck-out').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    const pi = b.dataset.pr, di = b.dataset.dl;
    if (pi != null) {
      const r = CV.results[pi], m = $('ck-msg' + pi); b.disabled = true;
      try { const bytes = await printCopy(r, m); m.textContent = 'Ready. Confirm the save to get the print copy.'; await CV.dl.save({ filename: r.fname.replace(/\.pdf$/, ' - print.pdf'), data: new Blob([bytes], { type: 'application/pdf' }) }); m.textContent = 'Saved. Open it and print: page 1 is color, the rest are grayscale.'; }
      catch (err) { m.textContent = err?.code === 'declined' ? 'Print copy cancelled.' : 'Could not make the print copy here.'; }
      b.disabled = false; return;
    }
    if (di != null) {
      const r = CV.results[di], m = $('ck-msg' + di);
      try { await CV.dl.save({ filename: r.fname, data: new Blob([r.pdf], { type: 'application/pdf' }) }); m.textContent = 'Saved ' + r.fname; }
      catch (err) { m.textContent = err?.code === 'declined' ? 'Download cancelled.' : 'Could not save the file here.'; }
    }
  });
  $('ck-files').addEventListener('click', e => { const i = e.target.closest('button')?.dataset.rm; if (i == null) return; CV.files.splice(+i, 1); process(); });
  $('ck-file').addEventListener('change', e => { add([...e.target.files]); e.target.value = ''; });
  dropZone(root, add);
  draw();
}
function setCk(h) { const s = document.getElementById('ck-status'); if (s) s.innerHTML = h; }

// =====================================================================================
// Schedule formatter
// =====================================================================================
const SF_KEY = 'schedfmt.v1';
const SF_DEF = {
  focus: [{ type: 'shake' }, { type: 'truck' }, { type: 'pump', note: true }, { type: 'shake' }, { type: 'truck' }, { type: 'none' }, { type: 'none', note: true }],
  noteHead: 'Truck order due by 9:00 AM', noteBody: 'to avoid Auto-Truck Order deductions', sort: 'src', minors: []
};
const SF = (() => {
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(SF_KEY) || '{}') || {}; } catch {}
  return { S: Object.assign(JSON.parse(JSON.stringify(SF_DEF)), saved), data: JSON.parse(JSON.stringify(SF_SAMPLE)), reqOff: {}, posted: '12/13/2026', loaded: false, lastPdf: null, statusHtml: null, dl: null };
})();
const sfPersist = () => { const S = SF.S; try { localStorage.setItem(SF_KEY, JSON.stringify({ focus: S.focus, noteHead: S.noteHead, noteBody: S.noteBody, sort: S.sort, minors: S.minors, mic: S.mic })); } catch {} };
const sfToday = () => { const d = new Date(); return String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0') + '/' + d.getFullYear(); };
const SF_TYPES = [['none', '—'], ['truck', 'Truck Day'], ['shake', 'Shake Night / Boil Out'], ['pump', 'Pump Day'], ['custom', 'Custom…']];

async function schedPage() {
  const app = document.getElementById('app');
  const F = SchedCore.FULL;
  app.innerHTML = `<div class="bbx" id="sf">${back}<div class="eyebrow">Scheduling</div><h1>Schedule formatter</h1>
    <p class="lead">Upload the standard labor schedule PDF. Get the clean landscape version back, with sections, a manager-in-charge row and day focus tags.</p>
    <div class="bar"><label class="bbtn">Upload schedule PDF<input type="file" id="sf-file" accept="application/pdf,.pdf"></label><button type="button" class="bbtn pri" id="sf-dl" disabled>Download PDF</button></div>
    <div class="sf-wrap"><section class="sf-prev" aria-label="Preview"><p class="status" id="sf-status"></p><canvas id="sf-cv" width="792" height="612"></canvas></section>
    <aside class="sf-side">
      <div class="card"><h2>Store &amp; week</h2>
        <div class="sf-row"><label for="sf-store">Store</label><input type="text" id="sf-store"></div>
        <div class="sf-row"><label for="sf-num">Number</label><input type="text" id="sf-num"></div>
        <div class="sf-row"><label for="sf-posted">Posted</label><input type="text" id="sf-posted" placeholder="MM/DD/YYYY"></div>
        <div class="sf-row"><label for="sf-sort">Order</label><select id="sf-sort"><option value="src">As in upload</option><option value="az">A–Z by name</option></select></div></div>
      <div class="card"><h2>Day focus</h2><div id="sf-days">${F.map((d, i) => `<div class="sf-day"><div class="sf-drow"><label for="sf-ft${i}" class="sf-lab">${d.slice(0, 3)}</label><select id="sf-ft${i}" data-i="${i}" class="ft">${SF_TYPES.map(t => `<option value="${t[0]}">${t[1]}</option>`).join('')}</select>
          <label class="sf-chk" title="Show truck order note"><input type="checkbox" class="fn" id="sf-fn${i}" data-i="${i}"> Note</label></div>
          <input type="text" class="custom" id="sf-fc${i}" data-i="${i}" placeholder="Label" aria-label="${d} custom label" hidden></div>`).join('')}</div>
        <div class="sf-day"><div class="sf-lab">Truck order note</div><input type="text" id="sf-nh" aria-label="Note headline" style="margin-top:6px"><input type="text" id="sf-nb" aria-label="Note detail" style="margin-top:6px"><p class="hint">Shows on days with Note ticked.</p></div></div>
      <div class="card"><h2>Requested off</h2>
        <div class="sf-row"><label for="sf-roE">Who</label><select id="sf-roE"></select></div>
        <div class="sf-row"><label for="sf-roD">Day</label><select id="sf-roD"></select></div>
        <button type="button" class="bbtn sf-add" id="sf-roAdd">Mark requested off</button><div class="sf-list" id="sf-roList"></div><p class="hint">Only days they're off can be marked.</p></div>
      <div class="card"><h2>Minors</h2><div class="sf-minors" id="sf-minors"></div><p class="hint">Minors get green shifts. Names starting with (M) are ticked for you.</p></div>
      <div class="card"><h2>Manager in charge</h2><div id="sf-mic"></div><p class="hint">Auto-fills from the PDF. Pick a name to override a slot; Auto goes back to the PDF.</p></div>
    </aside></div></div>`;
  const $ = id => document.getElementById(id);
  const setStatus = h => { SF.statusHtml = h; const s = $('sf-status'); if (s) s.innerHTML = h; };
  setStatus(SF.statusHtml || 'Loading the PDF tools…');
  let L;
  try { L = await loadLibs(); } catch (e) { setStatus(`<span class="err">The PDF tools didn't load. Check your internet and open this page again.</span>`); return; }
  SF.dl = await downloads();
  if (!$('sf')) return;
  const S = SF.S;
  if (!SF.statusHtml || /Loading the PDF tools/.test(SF.statusHtml)) setStatus(`<span class="sf-tag">Sample</span> Showing ${H(SF.data.store)}, ${H(SF.data.start)}–${H(SF.data.end)}. Upload or drop a schedule PDF to replace it.`);
  $('sf-dl').disabled = !SF.dl; if (!SF.dl) $('sf-dl').title = 'Downloads are not available in this view';

  const syncFocus = () => S.focus.forEach((f, i) => { $('sf-ft' + i).value = f.type || 'none'; $('sf-fn' + i).checked = !!f.note; $('sf-fc' + i).hidden = f.type !== 'custom'; $('sf-fc' + i).value = f.text || ''; });
  syncFocus();
  $('sf-days').addEventListener('input', e => {
    const i = +e.target.dataset.i; if (isNaN(i)) return;
    const f = S.focus[i];
    if (e.target.classList.contains('ft')) { f.type = e.target.value; $('sf-fc' + i).hidden = f.type !== 'custom'; if (f.type === 'custom') $('sf-fc' + i).focus(); }
    if (e.target.classList.contains('fn')) f.note = e.target.checked;
    if (e.target.classList.contains('custom')) f.text = e.target.value;
    sfPersist(); queue();
  });
  $('sf-nh').value = S.noteHead; $('sf-nb').value = S.noteBody; $('sf-sort').value = S.sort;
  $('sf-nh').addEventListener('input', e => { S.noteHead = e.target.value; sfPersist(); queue(); });
  $('sf-nb').addEventListener('input', e => { S.noteBody = e.target.value; sfPersist(); queue(); });
  $('sf-sort').addEventListener('change', e => { S.sort = e.target.value; sfPersist(); queue(); });
  $('sf-store').addEventListener('input', e => { SF.data.store = e.target.value; queue(); });
  $('sf-num').addEventListener('input', e => { SF.data.storeNum = e.target.value; queue(); });
  $('sf-posted').addEventListener('input', e => { SF.posted = e.target.value; queue(); });

  function fillData(reset) {
    const data = SF.data;
    $('sf-store').value = data.store || ''; $('sf-num').value = data.storeNum || ''; $('sf-posted').value = SF.posted;
    const ms = new Set(S.minors);
    data.employees.forEach(e => { e.minor = /^\(M\)/i.test(e.name) || ms.has(e.name.replace(/^\(M\)\s*/i, '')); });
    $('sf-minors').innerHTML = data.employees.map((e, i) => `<label class="sf-chk"><input type="checkbox" data-i="${i}" ${e.minor ? 'checked' : ''} ${/^\(M\)/i.test(e.name) ? 'disabled' : ''}> ${H(e.name.replace(/^\(M\)\s*/i, ''))}</label>`).join('');
    $('sf-roE').innerHTML = data.employees.map((e, i) => `<option value="${i}">${H(e.name)}</option>`).join('');
    if (reset) SF.reqOff = {};
    roDays(); roRender(); renderMic();
  }
  $('sf-minors').addEventListener('change', e => {
    const emp = SF.data.employees[+e.target.dataset.i]; emp.minor = e.target.checked;
    const n = emp.name.replace(/^\(M\)\s*/i, '');
    S.minors = S.minors.filter(x => x !== n); if (emp.minor) S.minors.push(n);
    sfPersist(); queue();
  });
  function roDays() {
    const e = SF.data.employees[+$('sf-roE').value] || SF.data.employees[0];
    const dates = SchedCore.weekDates(SF.data.start);
    const opts = F.map((d, i) => [i, d]).filter(([i]) => e && !e.days[i].length && !SF.reqOff[e.name + '|' + i]);
    $('sf-roD').innerHTML = opts.length ? opts.map(([i, d]) => `<option value="${i}">${d} ${dates[i].getMonth() + 1}/${dates[i].getDate()}</option>`).join('') : '<option value="">No days off left</option>';
    $('sf-roAdd').disabled = !opts.length;
  }
  function roRender() {
    $('sf-roList').innerHTML = Object.keys(SF.reqOff).map(k => { const [n, d] = k.split('|'); return `<div class="sf-pill"><span>${H(n)} · ${F[+d]}</span><button type="button" data-k="${H(k)}" aria-label="Remove">×</button></div>`; }).join('');
  }
  $('sf-roE').addEventListener('change', roDays);
  $('sf-roAdd').addEventListener('click', () => { const e = SF.data.employees[+$('sf-roE').value]; const d = $('sf-roD').value; if (!e || d === '') return; SF.reqOff[e.name + '|' + d] = true; roDays(); roRender(); queue(); });
  $('sf-roList').addEventListener('click', e => { const k = e.target.closest('button')?.dataset.k; if (!k) return; delete SF.reqOff[k]; roDays(); roRender(); queue(); });
  function micNames() {
    const rk = { mgmt: 0, lead: 1, crew: 2 };
    return SF.data.employees.slice().sort((a, b) => (rk[a.group] - rk[b.group]) || (a.rank - b.rank) || (a.order - b.order)).map(e => e.name.replace(/^\(M\)\s*/i, '')).filter((v, i, s) => s.indexOf(v) === i);
  }
  function renderMic() {
    S.mic = S.mic || [];
    const names = micNames();
    const optsFor = v => '<option value="">Auto</option>' + names.map(n => `<option value="${H(n)}" ${n === v ? 'selected' : ''}>${H(n)}</option>`).join('');
    $('sf-mic').innerHTML = F.map((d, i) => { const o = S.mic[i] || {}; return `<div class="sf-day"><div class="sf-lab">${d.slice(0, 3)}</div>
      <div class="sf-row" style="margin:6px 0 0"><label for="sf-ma${i}">AM</label><select id="sf-ma${i}" data-i="${i}" data-s="am">${optsFor(o.am)}</select></div>
      <div class="sf-row" style="margin:6px 0 0"><label for="sf-mp${i}">PM</label><select id="sf-mp${i}" data-i="${i}" data-s="pm">${optsFor(o.pm)}</select></div></div>`; }).join('');
  }
  $('sf-mic').addEventListener('change', e => { const i = +e.target.dataset.i, s = e.target.dataset.s; if (isNaN(i) || !s) return; S.mic = S.mic || []; S.mic[i] = S.mic[i] || {}; S.mic[i][s] = e.target.value; sfPersist(); queue(); });

  let timer = 0, busy = false, again = false;
  function queue() { clearTimeout(timer); timer = setTimeout(render, 160); }
  async function render() {
    if (!$('sf-cv')) return;
    if (busy) { again = true; return; }
    busy = true;
    try {
      const doc = SchedCore.build(L.jsPDF, SF.data, { focus: S.focus, noteHead: S.noteHead, noteBody: S.noteBody, sort: S.sort, posted: (SF.posted || '').trim(), reqOff: SF.reqOff, micOverride: S.mic || [] });
      SF.lastPdf = doc.output('arraybuffer');
      const pdf = await L.pdfjs.getDocument({ data: new Uint8Array(SF.lastPdf.slice(0)), isEvalSupported: false }).promise;
      const page = await pdf.getPage(1), cv = $('sf-cv');
      if (cv) {
        const w = cv.clientWidth || 792, dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const vp = page.getViewport({ scale: (w / 792) * dpr });
        cv.width = vp.width; cv.height = vp.height;
        await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      }
      pdf.destroy();
    } catch (err) { setStatus(`<span class="err">Couldn't draw the preview: ${H(err.message || err)}</span>`); }
    busy = false;
    if (again) { again = false; render(); }
  }
  const ro = new ResizeObserver(() => { if (!$('sf-cv')) ro.disconnect(); else queue(); }); ro.observe($('sf-cv'));

  async function load(file) {
    if (!file) return;
    if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) { setStatus('<span class="err">That isn\'t a PDF. Upload the labor schedule PDF.</span>'); return; }
    setStatus('Reading <b>' + H(file.name) + '</b>…');
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      SF.data = await SchedCore.parse(L.pdfjs, buf); SF.loaded = true;
      S.mic = []; sfPersist(); SF.posted = sfToday(); fillData(true);
      const data = SF.data, n = data.employees.length, shifts = data.employees.reduce((a, e) => a + e.days.reduce((b, d) => b + d.filter(s => s.start).length, 0), 0);
      setStatus(`<b>${H(data.store || 'Store')}${data.storeNum ? ' (' + H(data.storeNum) + ')' : ''}</b> · ${H(data.start || '')}–${H(data.end || '')} · ${n} people, ${shifts} shifts`);
      render();
    } catch (err) { setStatus(`<span class="err">Couldn't read that file: ${H(err.message || err)} Make sure it's the standard weekly labor schedule export.</span>`); }
  }
  $('sf-file').addEventListener('change', e => { load(e.target.files[0]); e.target.value = ''; });
  dropZone($('sf'), files => load(files[0]));
  $('sf-dl').addEventListener('click', async () => {
    if (!SF.dl || !SF.lastPdf) return;
    try { await SF.dl.save({ filename: SchedCore.fileName(SF.data), data: SF.lastPdf.slice(0) }); }
    catch (err) {
      const c = err && err.code; if (c === 'declined') return;
      if (c === 'rate_limited') { setStatus('A save prompt is already open. Try again in a moment.'); return; }
      setStatus('<span class="err">Download isn\'t available here. Open BurgerBoss in claude.ai in a browser to save the PDF.</span>');
    }
  });
  fillData(false);
  render();
}

// =====================================================================================
// Wiring into BurgerBoss
// =====================================================================================
window.BBX_PAGES = [
  { go: 'cover-maker', label: 'Secret Shop Cover Maker', note: 'Rebuild a shop report’s front page with the date, lost points and crew', after: 'shopper' },
  { go: 'sched-format', label: 'Schedule Formatter', note: 'Turn the labor schedule PDF into a clean printable one', after: 'schedule' }
];
const baseRender = render;
render = async function () {
  const r = await baseRender.apply(this, arguments);
  if (mode === 'cover-maker') await coverPage();
  else if (mode === 'sched-format') await schedPage();
  else if (mode === 'tools') toolsPanel();
  return r;
};
// The two pages also sit at the top of Extra Tools, so they're reachable from the burger home too.
function toolsPanel() {
  const app = document.getElementById('app'); if (!app || app.querySelector('.bbx-panel')) return;
  const p = document.createElement('section');
  p.className = 'panel bbx-panel';
  p.innerHTML = `<h2>Store tools</h2><div class="row">${window.BBX_PAGES.map(t => `<button type="button" class="bbx-go" data-bbx-go="${t.go}">${H(t.label)}</button>`).join('')}</div>`;
  const anchor = app.querySelector('h1');
  (anchor?.parentElement || app).insertBefore(p, anchor ? anchor.nextSibling?.nextSibling || null : app.firstChild);
}
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-bbx-home],[data-bbx-go]'); if (!b) return;
  if (!b.closest('#app')) return;
  e.preventDefault(); e.stopImmediatePropagation();
  sound?.('tick');
  navigate(b.dataset.bbxGo || "home");
}, true);

})();
