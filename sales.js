/* Sales: this store's daily sales history, projections by weekday, the day-part split, and Auto-generate Shift Needs.
   The top half is plain logic (also loaded by tests/sales.test.cjs). The bottom half draws it on the Scheduling board,
   in the Auto-generate dialog and in Settings, using app.js's helpers (S, week, call, modal, render, toast, sound...). */
(function (root) {
'use strict';
// Item sales per day from 2026-06-01 through 2026-11-20: ChefTec item counts x prices for June-October, and the
// "Item Sales" line of the daily deposit export for September-November (the two agree to the cent where they overlap).
// Imported files add to or replace these days (settings.salesDays).
const SEED_START = '2026-06-01';
const SEED = [4514.49,4598.52,4363.25,5196.19,6094.78,5982.96,6364.13,4035.33,4648.38,4324.42,4984.82,6495.72,5301.46,6153.91,4031.54,4212.84,5204.03,5215.08,6300.7,5279.4,5509.85,4700.45,4551.39,5101.53,5659.86,6146.67,5708.9,5941.37,5049.57,4285.76,4700.85,5618.42,5800.36,4870.89,4928.45,3543.21,3547.37,5202.47,5090.4,4989.73,4993.27,4522.76,4164.96,3752.42,3898.58,5163.84,6126.65,5119.1,5577.89,4463.8,4202.36,4289.78,3848.76,5447.7,4704.17,5135.39,5864.72,4718.99,6168.09,5272.84,6258.61,6448.94,5202.33,4398.25,5366.97,4338.69,4577.99,6160.63,5286.68,4774.9,4192.34,4411.06,4132.99,4081.86,5753.47,5530.74,5576.16,4331.57,4076.77,5050.65,5606.33,6176.64,5430.31,4548.35,4332,4700.86,4366.58,4280.76,6211.4,5568.22,5339.7,4546.6,4325.18,4455.99,4883.08,5652.43,5789.58,5579.58,6128.09,3402.43,4099.92,4020.74,6983.4,5761.24,5185.61,3837.92,4117.43,6140.58,7099.95,11385.25,5926.8,4905.8,4022.5,4149.66,4063.25,5120.63,6003.59,4725.8,5194.78,3530.08,4272.25,4780.6,5254.1,6114.49,5508.77,4628.33,4387.28,4521.29,3908.87,4589.56,5928.29,6469.28,5707.24,5028.07,4246.45,5185.49,5256.7,6069.87,6162.79,6049.54,4985.44,3801.02,4286.28,4569.66,5494.88,5730.2,5601.01,4544.3,4712.82,4261.98,5093.26,5497.57,6779.43,5060.9,3243.45,3991.54,4293.28,5077.92,6089.11,5658.77,5094.12,3985.89,4277.21,5322.23,4642.27,7071.24,6225.46,5737.95,4511.56,3963.77,3982.06,4586.69,4968.17];

// How a day's sales spread over the hours, by weekday (Monday first). Average net sales per hour from the register
// (PAR POS, Comparative Hourly Sales, Average By Day, NY-2135, 2026-06-01 to 2026-11-20). Only the shape is used:
// each day's projected total is spread in these proportions, evenly within each hour. settings.salesSplit = 'parts'
// switches back to the four editable day-part percentages below.
const HOURLY = {
  source: 'PAR POS hourly sales, average Jun 1 – Nov 20, 2026',
  from: 11 * 60,
  days: [
    [212.57, 371.53, 342.19, 327.71, 288.16, 350.43, 486.78, 594.91, 560.38, 437.35, 193.42],
    [212.22, 341.67, 274.16, 259.81, 247.13, 347.56, 491.12, 599.36, 559.85, 464.42, 247.27],
    [229.48, 388.59, 309.18, 272.46, 240.50, 355.45, 486.59, 739.39, 637.66, 467.19, 251.27],
    [246.85, 354.94, 317.97, 318.91, 281.13, 339.61, 603.95, 735.99, 687.36, 546.20, 249.53],
    [266.33, 505.91, 355.06, 352.42, 324.13, 463.65, 718.52, 895.80, 869.85, 715.64, 327.40],
    [219.00, 402.42, 454.08, 427.08, 406.49, 451.64, 680.30, 720.46, 688.24, 573.62, 287.40],
    [221.50, 382.72, 439.09, 435.66, 426.09, 506.88, 628.43, 715.67, 583.25, 456.60, 255.30]
  ]
};

// Day parts: Lunch open-2 PM, Afternoon 2-5, Dinner 5-8, Late 8-close. With the hourly pattern their shares come from it;
// otherwise from settings.salesParts (percent of the day), spread evenly within each part.
const PARTS = [
  { id: 'lunch', label: 'Lunch', short: 'Lun', cut: 14 * 60 },
  { id: 'afternoon', label: 'Afternoon', short: 'Aft', cut: 17 * 60 },
  { id: 'dinner', label: 'Dinner', short: 'Din', cut: 20 * 60 },
  { id: 'late', label: 'Late', short: 'Late', cut: Infinity }
];
const DEFAULT_PARTS = [21, 22, 41, 16]; // register average across all weekdays (was a guess of 36/20/31/13)
// truckDays: weekdays (Monday = 0) with a truck delivery, which get truckOpeners extra openers (Tuesday and Friday).
const DEFAULT_GEN = { openStart: '08:00', closeEnd: '23:00', openers: 2, closers: 2, floor: 3, minLen: 4, maxLen: 8, leadRole: 'Shift Lead', crewRole: 'Crew', truckDays: [1, 4], truckOpeners: 1, boilDays: [],
  // Back of house: a fixed late shift every open night (dishes and clean-up). Its hours come out of the budget,
  // but it is not counted as floor/line coverage.
  bohCount: 1, bohStart: '19:30', bohEnd: '22:30', bohRole: 'Crew', focusExtra: 1,
  // service: how much spare capacity to keep for rushes (lean / balanced / fast). meals: plan New York meal periods.
  // quarter: shift times every 15 minutes (false: every 30). handoff: minutes the two Shift Leads overlap.
  // daily: keep each day within its own allocated hours instead of moving hours to the days that need them most.
  // needOnly: stop at the hours the service level needs instead of spending the whole budget.
  service: 'balanced', meals: true, quarter: true, handoff: 30, daily: false, needOnly: false };
const LOOKBACK = 8; // same weekdays used for a projection

const mins = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
const hhmm = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const addDays = (day, n) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const weekday = day => (new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7; // Monday = 0
const isDay = k => /^\d{4}-\d{2}-\d{2}$/.test(k);

function history(settings) {
  const out = {};
  SEED.forEach((v, i) => { out[addDays(SEED_START, i)] = v; });
  // Validated daily actuals from the allocated-hours guide ("How You Did", PAR/Crunchtime net sales), read by
  // hours-feed.js into BB_ACTUALS. Net sales run about 5.5% under item sales, so they are put on the same basis.
  const feed = typeof root.BB_ACTUALS !== 'undefined' && root.BB_ACTUALS && root.BB_ACTUALS.days;
  if (feed) for (const [k, v] of Object.entries(feed)) if (isDay(k) && Number.isFinite(v) && v > 0 && out[k] == null) out[k] = Math.round(v / NET_RATIO * 100) / 100;
  // Days imported on the Sales/Labor Statistics page (ui/sales-stats.js) count too; the same item-sales basis.
  const stats = typeof SALES_LY !== 'undefined' && SALES_LY && SALES_LY.days;
  if (stats) for (const [k, v] of Object.entries(stats)) if (isDay(k) && Number.isFinite(v)) out[k] = v;
  for (const [k, v] of Object.entries(settings?.salesDays || {})) if (isDay(k) && Number.isFinite(v)) out[k] = v;
  return out;
}

// Days when sales are usually unlike a normal weekday. They are left out of projections and flagged.
function holiday(day) {
  const [y, m, d] = day.split('-').map(Number);
  const nth = (month, wd, n) => { const first = weekday(`${y}-${String(month).padStart(2, '0')}-01`); return 1 + ((wd - first + 7) % 7) + 7 * (n - 1); };
  const last = (month, wd) => { const days = new Date(Date.UTC(y, month, 0)).getUTCDate(); const lw = weekday(`${y}-${String(month).padStart(2, '0')}-${days}`); return days - ((lw - wd + 7) % 7); };
  if (m === 1 && d === 1) return "New Year's Day";
  if (m === 5 && d === last(5, 0)) return 'Memorial Day';
  if (m === 7 && d === 4) return 'Independence Day';
  if (m === 9 && d === nth(9, 0, 1)) return 'Labor Day';
  if (m === 11 && d === nth(11, 3, 4)) return 'Thanksgiving';
  if (m === 12 && d === 24) return 'Christmas Eve';
  if (m === 12 && d === 25) return 'Christmas Day';
  if (m === 12 && d === 31) return "New Year's Eve";
  return null;
}

// Projected sales for a day: the last 8 of the same weekday before it (holidays left out), highest and lowest dropped
// once there are 5 or more, the rest averaged with recent weeks counting more. Days already in the history are actuals.
function project(day, hist) {
  if (hist[day] != null) return { amount: hist[day], actual: true, holiday: holiday(day) };
  const w = weekday(day);
  const prior = Object.keys(hist).filter(k => k < day && weekday(k) === w && !holiday(k)).sort().slice(-LOOKBACK);
  if (!prior.length) return null;
  let used = prior.map(k => ({ k, v: hist[k] }));
  if (used.length >= 5) {
    const sorted = [...used].sort((a, b) => a.v - b.v), drop = new Set([sorted[0].k, sorted[sorted.length - 1].k]);
    used = used.filter(x => !drop.has(x.k));
  }
  let sw = 0, s = 0;
  used.forEach((x, i) => { sw += i + 1; s += (i + 1) * x.v; });
  const plain = prior.reduce((t, k) => t + hist[k], 0) / prior.length;
  return { amount: s / sw, average: plain, actual: false, weeks: prior.length, from: prior[0], to: prior[prior.length - 1], holiday: holiday(day) };
}

const hours_ = settings => { const open = mins(settings?.open || '11:00'); let close = mins(settings?.close || '22:00'); if (close <= open) close += 1440; return [open, close]; };
const useHourly = settings => settings?.salesSplit !== 'parts';
// The flat day-part split for a store's hours. Shares of parts the store is closed for are spread over the rest.
function manualParts(settings) {
  const [open, close] = hours_(settings);
  const shares = Array.isArray(settings?.salesParts) && settings.salesParts.length === 4 ? settings.salesParts : DEFAULT_PARTS;
  let from = open;
  const list = PARTS.map((p, i) => { const to = Math.max(from, Math.min(close, p.cut)); const x = { ...p, from, to, share: shares[i] }; from = to; return x; });
  const live = list.filter(p => p.to > p.from), total = live.reduce((t, p) => t + p.share, 0) || 1;
  return list.map(p => ({ ...p, share: p.to > p.from ? p.share / total : 0 }));
}
// How one day's sales spread over time: [{from, to, share}] in minutes from midnight, shares adding to 1.
// The hourly pattern for that weekday, cut to the store's hours; the flat day parts when there is no day,
// when the store's hours miss the pattern, or when the manager chose their own split.
function segments(settings, day) {
  if (useHourly(settings) && day && isDay(day)) {
    const [open, close] = hours_(settings), row = HOURLY.days[weekday(day)], list = [];
    row.forEach((v, i) => { const a = Math.max(open, HOURLY.from + i * 60), b = Math.min(close, HOURLY.from + (i + 1) * 60); if (b > a && v > 0) list.push({ from: a, to: b, share: v * (b - a) / 60 }); });
    const total = list.reduce((t, s) => t + s.share, 0);
    if (total > 0) return list.map(s => ({ ...s, share: s.share / total }));
  }
  return manualParts(settings).filter(p => p.to > p.from);
}
// Sales expected between two times of a day (minutes from that day's midnight; past 1440 is after midnight).
function between(amount, from, to, settings, day) {
  let t = 0;
  for (const p of segments(settings, day)) {
    const a = Math.max(from, p.from), b = Math.min(to, p.to);
    if (b > a) t += amount * p.share * (b - a) / (p.to - p.from);
  }
  return t;
}
// The four day parts for a store's hours, with their share of the day (from the hourly pattern when a day is given).
function parts(settings, day) {
  const list = manualParts(settings);
  if (!useHourly(settings) || !day) return list;
  return list.map(p => ({ ...p, share: p.to > p.from ? between(1, p.from, p.to, settings, day) : 0 }));
}
function split(amount, settings, day) { return parts(settings, day).map(p => ({ ...p, amount: amount * p.share })); }
function needSpan(n) { const a = mins(n.start); let b = mins(n.end) + (n.nextDay ? 1440 : 0); if (b <= a) b += 1440; return [a, b]; }
function shiftSales(n, amount, settings) { const [a, b] = needSpan(n); return between(amount, a, b, settings, n.date); }

// ======================= Auto-generate: research-based hourly staffing =======================
// 1. Forecast each day: the store's own history (last 8 of the same weekday) blended with the allocated-hours forecast.
// 2. Spread it over the day minute by minute in the shape of this store's register (PAR hourly sales by weekday).
// 3. Turn sales into work in progress (lag SIPP) and price each extra person by the customer waiting it saves (Erlang C).
// 4. Pick the shifts that save the most waiting for the hours you have: an exact min-cost circulation for each day at a
//    price per labor hour, with the price found by bisection so the week fits the budget.
// 5. Place New York meal periods where a missing person costs least, and plan around them.
const P = 15;                // minutes per planning period. 15-minute periods: Thompson, Cornell CHR workforce scheduling guide.
const NET_RATIO = 0.945;     // PAR net sales / item sales: median of 32 days both were recorded (Oct 12 - Nov 20, 2026).
const W_OFFICIAL = 0.3;      // Weight of the allocated-hours forecast; the store's history gets 0.7. Backtest on 62 days
                             // (Oct 12 - Dec 21, 2026): history alone 9.6% average miss, forecast 12.3% (+4.4% high),
                             // 70/30 blend has the smallest big misses (RMSE $544 vs $564 and $714). Combining forecasts
                             // is the standard result of Bates & Granger (1969) and Clemen (1989).
const LUNCH_CUT = 16 * 60;   // The forecast's lunch ends at 4 PM: the register's pattern matches its lunch actuals best
                             // with a 4:00-4:30 PM split (3.4-3.8 points off, vs 6.9 for the forecast's own split).
const H_PER_DOLLAR = 0.0061; // Floor labor hours per $1 of sales at the margin: slope of the LI August 2026 productivity
                             // chart (about 0.0078 h per $) times the floor share after 13% prep and 8.5% closing.
const WORK_SHARE = 0.8;      // Part of that labor that is order work (the rest is stocking, cleaning and rotations), set so
                             // the Balanced level lands near the chart's floor hours at this store.
const ORDER_CYCLE = 8;       // Minutes from order to hand-off (Five Guys' 8-minute standard). An order keeps hands busy for
                             // its whole cycle, so staffing lags arrivals (Green, Kolesar & Soares 2001, lag SIPP).
const SERVICE = { lean: 0.5, balanced: 0.3, fast: 0.15 }; // most acceptable chance an order waits for free hands (Erlang C)
const MUST = 1e6;            // value of a required person: lead, opener, closer, fewest-people floor

// Daily forecast (net sales). official: { sales, lunch, dinner } from the allocated-hours guide, or null.
function blend(day, hist, official) {
  const h = project(day, hist), hol = holiday(day);
  const mine = h ? h.amount * NET_RATIO : null;
  const off = official && Number.isFinite(official.sales) ? official : null;
  if (h && h.actual) return { amount: mine, source: 'actual', mine, official: off ? off.sales : null, holiday: hol, proj: h };
  if (off && off.sales <= 0) return { amount: 0, closed: true, source: 'guide', mine, official: 0, holiday: hol, proj: h };
  const lunchOnly = !!(off && off.dinner === 0 && off.lunch > 0);
  // Holidays and lunch-only days are not in the store's history (holidays are left out of it), so the guide decides.
  if (off && (hol || lunchOnly || mine == null)) return { amount: off.sales, source: 'guide', mine, official: off.sales, holiday: hol, lunchOnly, proj: h };
  if (off) return { amount: W_OFFICIAL * off.sales + (1 - W_OFFICIAL) * mine, source: 'blend', mine, official: off.sales, holiday: hol, proj: h };
  if (mine != null) return { amount: mine, source: 'history', mine, official: null, holiday: hol, proj: h };
  return null;
}

// Monotone cubic (Fritsch-Carlson) through cumulative hourly sales: every hour keeps its exact total and the rate is
// smooth inside the hour, so the lunch rush builds from 11:30 instead of jumping on the hour.
function monotone(xs, ys) {
  const n = xs.length, d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], q = a * a + b * b;
    if (q > 9) { const t = 3 / Math.sqrt(q); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return x => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (xs[i + 1] < x) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}
// Sales for each minute from `open` to `close` (minutes from midnight) adding up to `total`, in the weekday's shape.
function minuteSales(day, total, open, close) {
  const row = HOURLY.days[weekday(day)], xs = [HOURLY.from], ys = [0];
  row.forEach((v, i) => { xs.push(HOURLY.from + 60 * (i + 1)); ys.push(ys[i] + v); });
  const F = monotone(xs, ys), out = [];
  for (let t = open; t < close; t++) out.push(Math.max(0, F(t + 1) - F(t)));
  const sum = out.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) return out.map(() => total / Math.max(1, close - open));
  return out.map(v => v * total / sum);
}
// People of work in progress in each period from `from`: sales per hour x labor per $, averaged over the order cycle.
function periodLoads(minSales, open, from, n) {
  const perMin = minSales.map(v => v * 60 * H_PER_DOLLAR), out = [];
  for (let p = 0; p < n; p++) {
    let s = 0;
    for (let t = from + p * P; t < from + (p + 1) * P; t++) {
      let w = 0;
      for (let u = t - ORDER_CYCLE + 1; u <= t; u++) { const i = u - open; if (i >= 0 && i < perMin.length) w += perMin[i]; }
      s += w / ORDER_CYCLE;
    }
    out.push(s / P);
  }
  return out;
}
// Erlang C: chance an order waits when c people share order work a (Erlang B recursion, stable for any c).
function erlangC(c, a) {
  if (a <= 0) return 0;
  if (c <= a) return 1;
  let b = 1;
  for (let k = 1; k <= c; k++) b = a * b / (k + a * b);
  return c * b / (c - a * (1 - b));
}
// Customer waiting in one period (in work-content minutes) with c people; very large, and still falling, when c <= a.
function waitCost(c, a) {
  if (a <= 0) return 0;
  if (c <= a) return P * a * (40 + 10 * (a - c + 1));
  return Math.min(P * a * 40, P * a * erlangC(c, a) / (c - a));
}
const valueOf = (c, a) => Math.max(0, waitCost(c - 1, a) - waitCost(c, a));
function recommended(a, level, floor) {
  const target = SERVICE[level] ?? SERVICE.balanced;
  let c = Math.max(1, Math.ceil(a));
  while (erlangC(c, a) > target) c++;
  return Math.max(floor, c);
}

// Min-cost circulation (successive shortest paths after saturating the negative arcs). nodes: 0..nodes-1;
// arcs: [{from, to, cap, cost}]; returns the flow on each arc.
function circulation(nodes, arcs) {
  const N = nodes + 2, SRC = nodes, SNK = nodes + 1, head = new Array(N).fill(-1), E = [];
  const edge = (u, v, cap, cost) => { E.push({ to: v, cap, cost, flow: 0, next: head[u] }); head[u] = E.length - 1; E.push({ to: u, cap: 0, cost: -cost, flow: 0, next: head[v] }); head[v] = E.length - 1; return E.length - 2; };
  const excess = new Array(N).fill(0), ids = [];
  for (const a of arcs) {
    const id = edge(a.from, a.to, a.cap, a.cost); ids.push(id);
    if (a.cost < 0) { E[id].flow = a.cap; E[id ^ 1].flow = -a.cap; excess[a.to] += a.cap; excess[a.from] -= a.cap; }
  }
  let need = 0;
  for (let v = 0; v < nodes; v++) { if (excess[v] > 0) { edge(SRC, v, excess[v], 0); need += excess[v]; } else if (excess[v] < 0) edge(v, SNK, -excess[v], 0); }
  const pot = new Array(N).fill(0), dist = new Array(N), prev = new Array(N), done = new Array(N);
  while (need > 0) {
    dist.fill(Infinity); prev.fill(-1); done.fill(false); dist[SRC] = 0;
    for (;;) {
      let u = -1, best = Infinity;
      for (let v = 0; v < N; v++) if (!done[v] && dist[v] < best) { best = dist[v]; u = v; }
      if (u < 0) break;
      done[u] = true;
      for (let e = head[u]; e !== -1; e = E[e].next) {
        if (E[e].cap - E[e].flow <= 0) continue;
        const v = E[e].to;
        if (done[v]) continue; // finished nodes never change (keeps the path a tree even with rounding on big costs)
        const nd = dist[u] + Math.max(0, E[e].cost + pot[u] - pot[v]);
        if (nd < dist[v]) { dist[v] = nd; prev[v] = e; }
      }
    }
    if (dist[SNK] === Infinity) break;
    for (let v = 0; v < N; v++) if (dist[v] < Infinity) pot[v] += dist[v];
    let f = Infinity;
    for (let v = SNK; v !== SRC; v = E[prev[v] ^ 1].to) f = Math.min(f, E[prev[v]].cap - E[prev[v]].flow);
    for (let v = SNK; v !== SRC; v = E[prev[v] ^ 1].to) { E[prev[v]].flow += f; E[prev[v] ^ 1].flow -= f; }
    need -= f;
  }
  return ids.map(id => E[id].flow);
}
// The best crew shifts for one day at `lambda` (value per labor hour). Nodes are period boundaries; arc p->p+1 per extra
// person carries that person's value; a shift [s, e) is an arc e->s costing its hours. Every circulation is a set of
// shifts with the people on duty in each period, and interval columns are totally unimodular (Segal 1974), so the
// optimum is in whole people. extra(s, e): added cost of a shift (meal it will need). A shift also pays 15 minutes of
// changeover and a little for starting or ending off the half hour.
function solveDay(plan, lambda, extra) {
  const arcs = [], shifts = [];
  for (let p = 0; p < plan.n; p++) {
    for (const v of plan.vals[p]) arcs.push({ from: p, to: p + 1, cap: 1, cost: -v });
    arcs.push({ from: p, to: p + 1, cap: 99, cost: 0 });
  }
  for (let s = 0; s < plan.n; s++) {
    if (!plan.startOk(s)) continue;
    for (let len = plan.minS; len <= plan.maxS && s + len <= plan.n; len++) {
      const e = s + len;
      if (!plan.endOk(e)) continue;
      let cost = lambda * (len * P / 60 + 0.25) + (plan.offGrid(s) ? 2 : 0) + (plan.offGrid(e) ? 2 : 0);
      if (extra) cost += extra(s, e);
      shifts.push({ s, e, i: arcs.length });
      arcs.push({ from: e, to: s, cap: 99, cost });
    }
  }
  const flow = circulation(plan.n + 1, arcs), out = [];
  for (const x of shifts) for (let k = 0; k < flow[x.i]; k++) out.push({ s: x.s, e: x.e });
  return out;
}

// New York meal periods (Labor Law section 162). Over 6 hours across 11 AM-2 PM: 30 minutes within 11-2. Over 6 hours
// starting 1 PM-6 AM: a meal midway (45 minutes in the statute; NYSDOL allows 30 as a matter of course). Starting
// before 11 and working past 7 PM: 20 more minutes between 5 and 7 PM (planned as 30 on the 15-minute grid).
function mealWindows(a, b) {
  const out = [];
  if (b - a <= 360) return out;
  const st = ((a % 1440) + 1440) % 1440;
  if (st >= 13 * 60 || st < 6 * 60) { const mid = (a + b) / 2; out.push({ from: Math.max(a + 60, Math.floor((mid - 60) / P) * P), to: Math.min(b - 60, Math.ceil((mid + 60) / P) * P), len: 30 }); }
  else if (a < 14 * 60 && b > 11 * 60) {
    // Inside 11-2, not in the first or last hour of the shift when there is room, but always inside 11-2.
    let from = Math.max(a + 60, 11 * 60), to = Math.min(b - 60, 14 * 60);
    if (to - from < 30) { from = Math.max(a + 30, 11 * 60); to = Math.min(b - 30, 14 * 60); }
    if (to - from < 30) { from = Math.max(a, 11 * 60); to = Math.min(b, 14 * 60); }
    out.push({ from, to, len: 30 });
  }
  if (a < 11 * 60 && b > 19 * 60) out.push({ from: Math.max(a + 60, 17 * 60), to: Math.min(b - 60, 19 * 60), len: 30 });
  return out.filter(w => w.to - w.from >= w.len);
}
// Puts each required meal where a missing person costs least (tightest windows first, then moves them one at a time
// while that helps). list: [{s, e}] in periods. Returns { cov, off, at }: people scheduled, people on a meal, meal times.
function placeMeals(pl, list, enabled) {
  const cov = new Array(pl.n).fill(0), off = new Array(pl.n).fill(0), items = [];
  for (const x of list) for (let p = Math.max(0, x.s); p < Math.min(pl.n, x.e); p++) cov[p]++;
  if (enabled !== false) list.forEach((x, i) => {
    for (const w of mealWindows(pl.ds + x.s * P, pl.ds + x.e * P)) {
      const slots = [];
      for (let t = w.from; t + w.len <= w.to; t += P) slots.push((t - pl.ds) / P);
      if (slots.length) items.push({ i, k: w.len / P, slots, at: -1 });
    }
  });
  const cost = (p0, k) => { let c = 0; for (let p = p0; p < p0 + k; p++) { const on = cov[p] - off[p]; c += on <= pl.floor[p] ? MUST : valueOf(on, pl.a[p]); } return c; };
  const put = (it, p0, d) => { for (let p = p0; p < p0 + it.k; p++) off[p] += d; };
  items.sort((x, y) => x.slots.length - y.slots.length);
  for (const it of items) { let best = null; for (const p0 of it.slots) { const c = cost(p0, it.k); if (!best || c < best.c - 1e-9) best = { p0, c }; } it.at = best.p0; put(it, it.at, 1); }
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (const it of items) {
      put(it, it.at, -1);
      let best = { p0: it.at, c: cost(it.at, it.k) };
      for (const p0 of it.slots) { const c = cost(p0, it.k); if (c < best.c - 1e-6) best = { p0, c }; }
      if (best.p0 !== it.at) moved = true;
      it.at = best.p0; put(it, it.at, 1);
    }
    if (!moved) break;
  }
  const at = list.map(() => []);
  for (const it of items) at[it.i].push({ from: pl.ds + it.at * P, to: pl.ds + (it.at + it.k) * P });
  return { cov, off, at };
}

// "11:00–11:30 AM", "6:45–7:15 PM", "11:45 AM–12:15 PM" (the meal notes on Shift Needs).
function clock(a, b) {
  const part = m => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60); return { t: `${h % 12 || 12}:${String(m % 60).padStart(2, '0')}`, ap: h < 12 ? 'AM' : 'PM' }; };
  const x = part(a), y = part(b);
  return x.ap === y.ap ? `${x.t}–${y.t} ${y.ap}` : `${x.t} ${x.ap}–${y.t} ${y.ap}`;
}

/**
 * Auto-generate open Shift Needs for a week, using no more than `hours` in total. Nobody is assigned.
 * days: [{ date, sales, closed, close?: 'HH:MM' early close, prep?: the guide's prep hours, budget?: allocated hours }].
 * options: DEFAULT_GEN fields. Returns { needs, perDay, used, budget, left, needed, warnings }.
 */
function generate({ days, hours, settings, options }) {
  const o = { ...DEFAULT_GEN, ...(options || {}) }, warnings = [];
  const open0 = mins(settings?.open || '11:00'); let close0 = mins(settings?.close || '22:00'); if (close0 <= open0) close0 += 1440;
  let ds = Math.min(mins(o.openStart), open0); ds -= ds % P;
  let de = mins(o.closeEnd); if (de <= open0) de += 1440; de = Math.max(de, close0); de += (P - de % P) % P;
  const minS = Math.max(1, Math.round(o.minLen * 60 / P)), maxS = Math.max(minS, Math.round(o.maxLen * 60 / P));
  const budget = Math.max(0, Math.floor(Number(hours) * 4 + 1e-9) / 4);
  const focus = (Array.isArray(o.focus) ? o.focus : []).filter(f => Number.isInteger(f.weekday) && Number.isFinite(f.from) && Number.isFinite(f.to));
  const focusExtra = Math.max(0, Math.round(Number(o.focusExtra ?? 1) || 0));
  const truck = d => Array.isArray(o.truckDays) && o.truckDays.includes(weekday(d));
  const boil = d => Array.isArray(o.boilDays) && o.boilDays.includes(weekday(d));
  const grid = o.quarter === false ? 2 : 1, meals = o.meals !== false;
  const dayName = date => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][weekday(date)];

  // ---- Each open day: periods, required people, order work and the recommended crew ----
  const plans = (days || []).filter(d => !d.closed && d.sales > 0).map(d => {
    let close = close0;
    if (d.close && /^\d{2}:\d{2}$/.test(d.close)) { close = mins(d.close); if (close <= open0) close += 1440; close = Math.min(close, close0); }
    const end = close + (de - close0); // closers stay as long after an early close as after a normal one
    const n = Math.round((end - ds) / P);
    const load = periodLoads(minuteSales(d.date, d.sales, open0, close), open0, ds, n);
    // Openers: the shift rules, or the guide's prep hours if they need more (whole people from the first period, one
    // more person for the remainder, arriving so prep is done by opening).
    const W = Math.max(P, open0 - ds) / 60;
    const base = o.openers + (truck(d.date) ? Math.max(0, Math.round(Number(o.truckOpeners) || 0)) : 0);
    let full = base, late = 0, lateFrom = open0;
    if (d.prep > 0) {
      const whole = Math.floor(d.prep / W + 1e-9), rem = d.prep - whole * W;
      if (whole >= base) { full = whole; if (rem >= 0.75) { late = 1; lateFrom = Math.max(ds, open0 - Math.round(rem * 4) * P); } }
    }
    const closersN = o.closers + (boil(d.date) ? 1 : 0);
    const floor = [], a = [], rec = [], inFocus = [];
    for (let p = 0; p < n; p++) {
      const t = ds + p * P, serving = t >= open0 && t < close;
      let f = t < open0 ? full + (t >= lateFrom ? late : 0) : t >= close ? closersN : o.floor;
      a.push(serving ? WORK_SHARE * load[p] : 0);
      let r = serving ? recommended(a[p], o.service, f) : f;
      // QxQ fixable shifts: that many people more than recommended, required.
      const fz = serving && focus.some(z => z.weekday === weekday(d.date) && t < z.to && t + P > z.from);
      if (fz) { f = Math.max(f, r) + focusExtra; r = f; }
      inFocus.push(fz); floor.push(f); rec.push(r);
    }
    return { date: d.date, sales: d.sales, n, ds, open: open0, close, end, floor, a, rec, inFocus, base: new Array(n).fill(0), fixed: [], shifts: [], dayBudget: Number.isFinite(d.budget) ? d.budget : null };
  });

  // Shift Leads: one on duty from the first opener to the last closer, handing off at the quietest half hour.
  const ov = Math.max(0, Math.round((o.handoff ?? 30) / P));
  const leadCuts = pl => {
    const n = pl.n;
    if (n <= maxS) return [[0, n]];
    const k = Math.ceil((n - ov) / Math.max(1, maxS - ov));
    if (k === 2) {
      let best = null;
      for (let h = Math.max(ov + minS, n - maxS + ov); h <= Math.min(maxS, n - minS + ov); h++) {
        if (grid === 2 && (h % 2 || (h - ov) % 2)) continue;
        const score = pl.a.slice(h - ov, h).reduce((x, y) => x + y, 0) + 1e-3 * Math.abs(h - n / 2);
        if (!best || score < best.score) best = { h, score };
      }
      if (best) return [[0, best.h], [best.h - ov, n]];
    }
    const out = [], step = (n + (k - 1) * ov) / k;
    for (let i = 0; i < k; i++) out.push([Math.round(i * (step - ov)), i === k - 1 ? n : Math.round(i * (step - ov) + step)]);
    return out;
  };
  const daily = !!o.daily && plans.every(pl => pl.dayBudget != null);
  const pools = daily ? plans.map(pl => ({ plans: [pl], left: Math.floor(pl.dayBudget * 4 + 1e-9) / 4 })) : [{ plans, left: budget }];
  if (daily && pools.reduce((t, x) => t + x.left, 0) > budget + 1e-9) {
    // never more than the total asked for: trim the days' budgets in proportion
    const k = budget / pools.reduce((t, x) => t + x.left, 0);
    pools.forEach(x => { x.left = Math.floor(x.left * k * 4) / 4; });
  }
  const poolOf = pl => pools.find(x => x.plans.includes(pl));
  const cuts = plans.map(leadCuts);
  for (const which of ['open', 'close', 'mid']) plans.forEach((pl, i) => {
    for (const [s, e] of cuts[i]) {
      const kind = s === 0 ? 'open' : e === pl.n ? 'close' : 'mid';
      if (kind !== which) continue;
      const h = (e - s) * P / 60, pool = poolOf(pl);
      if (h > pool.left + 1e-9) { warnings.push(`Not enough hours for ${kind === 'open' ? 'an opening' : kind === 'close' ? 'a closing' : 'a mid'} ${o.leadRole} on ${dayName(pl.date)}.`); continue; }
      pool.left -= h; pl.shifts.push({ s, e, role: o.leadRole, lead: true });
      for (let p = s; p < e; p++) pl.base[p]++;
    }
  });
  // Back of house: a fixed late shift every open night, not counted as line coverage.
  const bohN = Math.max(0, Math.round(Number(o.bohCount) || 0));
  let bohHours = 0;
  if (bohN && /^\d{2}:\d{2}$/.test(o.bohStart || '') && /^\d{2}:\d{2}$/.test(o.bohEnd || '')) {
    let ba = mins(o.bohStart); if (ba < open0 - 360) ba += 1440; let bb = mins(o.bohEnd); while (bb <= ba) bb += 1440;
    for (const pl of plans) for (let k = 0; k < bohN; k++) {
      if (ba >= pl.close) break;
      const b2 = Math.min(bb, ds + pl.n * P), h = (b2 - ba) / 60, pool = poolOf(pl);
      bohHours += h;
      if (h > pool.left + 1e-9) { warnings.push(`Not enough hours for the back-of-house shift on ${dayName(pl.date)}.`); break; }
      pool.left -= h; pl.fixed.push({ a: ba, b: b2, role: o.bohRole || o.crewRole, note: 'Back of House' });
    }
  }

  // A required person is worth MUST, a little more before opening (prep has to be done) and after closing, and a
  // little more in busier periods, so a short budget gives up the quietest required coverage first.
  const mustOf = (pl, p) => { const t = pl.ds + p * P; return MUST * (t < pl.open ? 1.02 : t >= pl.close ? 1.01 : 1 + 0.002 * pl.a[p]); };
  // Value of each extra crew person per period, on top of the leads (and minus people on a meal).
  const levelVals = (pl, p, off, needOnly) => {
    const out = [], have = pl.base[p] - (off ? off[p] : 0);
    for (let c = have + 1; c <= Math.max(pl.floor[p], pl.rec[p]) + 4 && out.length < 16; c++) {
      let v = c <= pl.floor[p] ? mustOf(pl, p) : valueOf(c, pl.a[p]) * (pl.inFocus[p] ? 1.75 : 1);
      if (needOnly) v = c <= Math.max(pl.floor[p], pl.rec[p]) ? MUST / 10 : 0;
      if (v < 1e-3) break;
      out.push(out.length && v > out[out.length - 1] ? out[out.length - 1] : v);
    }
    return out;
  };
  const dayPlan = (pl, off, needOnly) => ({
    n: pl.n, minS, maxS, vals: Array.from({ length: pl.n }, (_, p) => levelVals(pl, p, off, needOnly)),
    startOk: s => s % grid === 0, endOk: e => e === pl.n || e % grid === 0, offGrid: p => (pl.ds + p * P) % 30 !== 0
  });
  const hoursOf = sol => sol.reduce((t, sh) => t + sh.reduce((u, x) => u + (x.e - x.s) * P / 60, 0), 0);
  const onFloorOf = pl => { const r = placeMeals(pl, pl.shifts, meals); return r.cov.map((c, p) => c - r.off[p]); };
  // Best crew shifts for a group of days within `left` hours, re-planned twice around the meals they need.
  const fit = (group, left, needOnly) => {
    const offs = group.map(() => null), extras = group.map(() => null);
    let chosen = null;
    for (let round = 0; round < (meals ? 3 : 1); round++) {
      const all = lam => group.map((pl, i) => solveDay(dayPlan(pl, offs[i], needOnly), lam, extras[i]));
      let best = all(needOnly ? 1 : 0);
      if (!needOnly && hoursOf(best) > left + 1e-9) {
        let lo = 1e-3, hi = 1e8; best = null;
        for (let it = 0; it < 48 && hi / lo > 1.0005; it++) { const mid = Math.sqrt(lo * hi), sol = all(mid); if (hoursOf(sol) <= left + 1e-9) { hi = mid; best = sol; } else lo = mid; }
        if (!best) best = all(hi);
      }
      chosen = best;
      if (!meals) break;
      group.forEach((pl, i) => {
        const placed = placeMeals(pl, [...pl.shifts.filter(x => x.lead), ...chosen[i]], true), off = placed.off, cov = placed.cov;
        offs[i] = off;
        // A shift long enough to need a meal pays for the coverage the meal takes away at its quietest slot.
        extras[i] = (s, e) => {
          let c = 0;
          for (const w of mealWindows(pl.ds + s * P, pl.ds + e * P)) {
            let bc = Infinity;
            for (let t = w.from; t + w.len <= w.to; t += P) { const p0 = (t - pl.ds) / P; let x = 0; for (let p = p0; p < p0 + w.len / P; p++) x += valueOf(Math.max(1, cov[p] - off[p]), pl.a[p]); bc = Math.min(bc, x); }
            if (bc < Infinity) c += Math.min(bc, 1e4);
          }
          return c;
        };
      });
    }
    return chosen;
  };
  // Hours the service level needs (every lead and back-of-house shift, plus the fewest crew hours that reach the
  // recommended crew everywhere), whatever the budget, for the preview.
  let needed = 0;
  {
    const full = plans.map((pl, i) => {
      const leads = cuts[i].map(([s, e]) => ({ s, e, lead: true })), base = new Array(pl.n).fill(0);
      for (const x of leads) for (let p = x.s; p < x.e; p++) base[p]++;
      return { ...pl, base, shifts: leads };
    });
    const sol = fit(full, Infinity, true);
    needed = hoursOf(sol) + full.reduce((t, pl) => t + pl.shifts.reduce((u, x) => u + (x.e - x.s) * P / 60, 0), 0) + bohHours;
  }
  if (o.needOnly) {
    const spent = budget - pools.reduce((t, x) => t + x.left, 0), cap = Math.max(spent, Math.ceil(needed * 4) / 4);
    if (cap < budget) { const k = (cap - spent) / Math.max(1e-9, budget - spent); pools.forEach(x => { x.left = Math.floor(x.left * k * 4 + 1e-9) / 4; }); }
  }
  for (const pool of pools) {
    const sol = fit(pool.plans, pool.left, false);
    pool.plans.forEach((pl, i) => { for (const x of sol[i]) pl.shifts.push({ s: x.s, e: x.e, role: o.crewRole }); });
    pool.left -= hoursOf(sol);
  }

  // Spend what is left where it helps most per hour: stretch a crew shift 15 minutes, or add a new shift when the hours
  // allow (the price search can jump past a budget when many required quarter hours are worth the same). A stretch
  // never takes a shift past 6 hours when that would add a meal.
  const gain = (c, pl, p) => c + 1 <= pl.floor[p] ? mustOf(pl, p) : valueOf(c + 1, pl.a[p]);
  const stepH = grid * P / 60;
  for (const pool of pools) {
    const cache = new Map(pool.plans.map(pl => [pl, onFloorOf(pl)]));
    for (let guard = 0; pool.left >= stepH - 1e-9 && guard < 3000; guard++) {
      let best = null;
      for (const pl of pool.plans) {
        const c = cache.get(pl);
        for (const x of pl.shifts) {
          if (x.lead || x.e - x.s + grid > maxS) continue;
          for (const [ns, ne] of [[x.s - grid, x.e], [x.s, x.e + grid]]) {
            if (ns < 0 || ne > pl.n) continue;
            if (meals && mealWindows(pl.ds + ns * P, pl.ds + ne * P).length > mealWindows(pl.ds + x.s * P, pl.ds + x.e * P).length) continue;
            let g = 0;
            for (let p = ns < x.s ? ns : x.e; p < (ns < x.s ? x.s : ne); p++) g += gain(c[p], pl, p);
            if (!best || g / stepH > best.r) best = { r: g / stepH, g, pl, x, ns, ne };
          }
        }
        if (pool.left >= o.minLen - 1e-9) {
          for (let s0 = 0; s0 < pl.n; s0 += grid) for (let len = minS; len <= maxS && s0 + len <= pl.n && len * P / 60 <= pool.left + 1e-9; len += grid) {
            const e0 = s0 + len;
            let g = 0;
            for (let p = s0; p < e0; p++) g += gain(c[p], pl, p);
            if (meals) for (const w of mealWindows(pl.ds + s0 * P, pl.ds + e0 * P)) {
              let m = Infinity;
              for (let t = w.from; t + w.len <= w.to; t += P) { const p0 = (t - pl.ds) / P; let z = 0; for (let p = p0; p < p0 + w.len / P; p++) z += gain(c[p], pl, p); m = Math.min(m, z); }
              if (m < Infinity) g -= m;
            }
            const r = g / (len * P / 60 + 0.25);
            if (!best || r > best.r) best = { r, g, pl, add: { s: s0, e: e0 } };
          }
        }
      }
      if (!best || best.g <= 1e-6 || (o.needOnly && best.g < MUST)) break;
      if (best.add) { best.pl.shifts.push({ s: best.add.s, e: best.add.e, role: o.crewRole }); pool.left -= (best.add.e - best.add.s) * P / 60; }
      else { best.x.s = best.ns; best.x.e = best.ne; pool.left -= stepH; }
      cache.set(best.pl, onFloorOf(best.pl));
    }
  }

  // Shift Needs (meal times in the notes) and coverage for the preview.
  const needs = [], perDay = [];
  const add = n => { const same = needs.find(y => y.date === n.date && y.start === n.start && y.end === n.end && y.nextDay === n.nextDay && y.category === n.category && y.role === n.role && (y.note || '') === (n.note || '')); if (same) same.count++; else needs.push(n); };
  for (const pl of plans) {
    pl.shifts.sort((x, y) => x.s - y.s || x.e - y.e);
    const placed = placeMeals(pl, pl.shifts, meals), staff = placed.cov.map((c, p) => c - placed.off[p]);
    const short = [];
    for (let p = 0; p < pl.n; p++) if (staff[p] < pl.floor[p]) short.push(p);
    for (let i = 0; i < short.length;) { let j = i; while (j + 1 < short.length && short[j + 1] === short[j] + 1) j++; warnings.push(`${dayName(pl.date)} ${hhmm(pl.ds + short[i] * P)}–${hhmm(pl.ds + (short[j] + 1) * P)} has fewer people than you asked for; there are not enough hours.`); i = j + 1; }
    let spanMins = 0;
    pl.shifts.forEach((x, i) => {
      const a = pl.ds + x.s * P, b = pl.ds + x.e * P; spanMins += b - a;
      const notes = [];
      if (placed.at[i].length) notes.push(placed.at[i].map(z => `Meal ${clock(z.from, z.to)}`).join(', '));
      if (pl.inFocus.some((f, p) => f && p >= x.s && p < x.e)) notes.push('QxQ fixable shift');
      const n = { date: pl.date, start: hhmm(a), end: hhmm(b), nextDay: b > 1440, category: a < pl.open ? 'Opening' : b >= pl.close ? 'Closing' : 'Mid-Shift', role: x.role, count: 1 };
      if (notes.length) n.note = notes.join(' · ');
      add(n);
    });
    for (const f of pl.fixed) { spanMins += f.b - f.a; add({ date: pl.date, start: hhmm(f.a), end: hhmm(f.b), nextDay: f.b > 1440, category: f.b >= pl.close ? 'Closing' : 'Mid-Shift', role: f.role, count: 1, note: f.note }); }
    let wait = 0, waitNeed = 0;
    for (let p = 0; p < pl.n; p++) if (pl.a[p] > 0) { wait += waitCost(staff[p], pl.a[p]); waitNeed += waitCost(pl.rec[p], pl.a[p]); }
    perDay.push({ date: pl.date, sales: pl.sales, hours: spanMins / 60, splh: spanMins ? pl.sales / (spanMins / 60) : null, from: pl.ds, step: P, staff, scheduled: placed.cov, need: pl.rec, floor: pl.floor, load: pl.a, open: pl.open, close: pl.close, wait, waitNeed });
  }
  const order = { Opening: 0, 'Mid-Shift': 1, Closing: 2 };
  needs.sort((a, b) => a.date.localeCompare(b.date) || order[a.category] - order[b.category] || a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  const used = perDay.reduce((t, d) => t + d.hours, 0);
  return { needs, perDay, used: Math.round(used * 4) / 4, budget, left: Math.max(0, Math.round((budget - used) * 4) / 4), needed: Math.round(needed * 4) / 4, warnings };
}

// ---------- Importing sales files ----------
// Accepts the daily deposit export (date, "Item Sales", account, amount) and ChefTec item counts (date, item, qty, ..., price).
// Returns { days: {date: amount}, format } with item sales per day.
function parseFile(text) {
  const iso = s => { const m = String(s).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : isDay(String(s).trim()) ? String(s).trim() : null; };
  const lines = String(text).split(/\r?\n/).filter(l => l.trim());
  const cells = l => l.split(',').map(c => c.replace(/"/g, '').trim());
  const days = {}; let format = null;
  for (const line of lines) {
    const c = cells(line); const date = iso(c[0]); if (!date) continue;
    if (c.length >= 4 && /^item sales$/i.test(c[1])) { const v = -Number(c[c.length - 1]); if (Number.isFinite(v)) { days[date] = Math.round(v * 100) / 100; format = 'deposit'; } }
    else if (c.length === 6 && [c[2], c[5]].every(x => x !== '' && Number.isFinite(Number(x)))) { if (format === 'deposit') continue; days[date] = (days[date] || 0) + Number(c[2]) * Number(c[5]); format = 'cheftec'; }
  }
  for (const k of Object.keys(days)) days[k] = Math.round(days[k] * 100) / 100;
  if (!Object.keys(days).length) throw Error('No daily sales were found in that file. Use the daily deposit export (with an "Item Sales" line) or the ChefTec export.');
  return { days, format };
}

const api = { SEED_START, SEED, HOURLY, PARTS, DEFAULT_PARTS, DEFAULT_GEN, NET_RATIO, W_OFFICIAL, LUNCH_CUT, SERVICE, mins, hhmm, addDays, weekday, history, holiday, project, blend, useHourly, segments, parts, split, between, needSpan, shiftSales, minuteSales, periodLoads, erlangC, waitCost, recommended, circulation, solveDay, mealWindows, placeMeals, generate, parseFile };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.Sales = api;
})(typeof window !== 'undefined' ? window : globalThis);

// ======================= On screen (browser only) =======================
// Relies on app.js globals: S, H, HRS, week, call, refresh, render, modal, toast, sound, esc, fmt, plus, DAYS, timeLabel, range, weekNeeds, allocWeek, hoursWeek.
if (typeof document !== 'undefined') (function () {
  const X = window.Sales;
  let histKey = null, histVal = null;
  const hist = () => { const k = (S.settings.salesDays ? Object.keys(S.settings.salesDays).length : 0) + ':' + (typeof SALES_LY !== 'undefined' && SALES_LY?.days ? Object.keys(SALES_LY.days).length : 0) + ':' + JSON.stringify(S.settings.salesDays || {}).length + ':' + (window.BB_ACTUALS?.days ? Object.keys(window.BB_ACTUALS.days).length : 0); if (k !== histKey || !histVal) { histKey = k; histVal = X.history(S.settings); } return histVal; };
  const money = v => v >= 9950 ? '$' + (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : v >= 1000 ? '$' + (v / 1000).toFixed(1) + 'k' : '$' + Math.round(v);
  const dollars = v => '$' + Math.round(v).toLocaleString('en-US');
  const shortDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const on = () => S?.settings?.showSales !== false;
  const basis = (day, p) => p.actual ? `Actual item sales on ${shortDate(day)}.` : `Projected: weighted average of the last ${p.weeks} ${DAYS[X.weekday(day)]}s (${shortDate(p.from)} – ${shortDate(p.to)}), highest and lowest left out. Plain average ${dollars(p.average)}.`;
  const partsNote = day => X.parts(S.settings, day).filter(p => p.share > 0).map(p => `${p.label} ${timeLabel(X.hhmm(p.from))}–${timeLabel(X.hhmm(p.to))} ${Math.round(p.share * 100)}%`).join(', ');
  const splitName = day => X.useHourly(S.settings) ? `${DAYS[X.weekday(day)]} hourly pattern from the register` : 'your split in Settings';
  const peak = day => { const seg = X.segments(S.settings, day); if (!X.useHourly(S.settings) || !seg.length) return ''; const top = seg.reduce((a, b) => (b.share / (b.to - b.from) > a.share / (a.to - a.from) ? b : a)); return ` Busiest hour ${timeLabel(X.hhmm(top.from))}–${timeLabel(X.hhmm(top.to))}.`; };

  // A day's projected (or actual) sales and its day parts, under the day's hours on the board.
  X.dayHtml = day => {
    if (!on()) return '';
    const p = X.project(day, hist()); if (!p) return '';
    const parts = X.split(p.amount, S.settings, day).filter(x => x.share > 0);
    const title = `${basis(day, p)}${p.holiday ? ` ${p.holiday}: check this number.` : ''}\nDay parts (${splitName(day)}): ${partsNote(day)}.${peak(day)}`;
    return `<div class="day-sales${p.actual ? ' actual' : ''}" title="${esc(title)}"><span class="ds-total"><b>${money(p.amount)}</b> ${p.actual ? 'actual' : 'proj.'}${p.holiday ? ` · <em>${esc(p.holiday)}</em>` : ''}</span><span class="ds-parts">${parts.map(x => `<span title="${esc(`${x.label} ${timeLabel(X.hhmm(x.from))}–${timeLabel(X.hhmm(x.to))}: ${dollars(x.amount)}`)}">${x.short} ${money(x.amount)}</span>`).join('')}</span></div>`;
  };
  // Sales expected while one shift is on, for its card.
  X.needText = n => {
    if (!on()) return '';
    const p = X.project(n.date, hist()); if (!p) return '';
    const v = X.shiftSales(n, p.amount, S.settings);
    return v >= 1 ? `${money(v)} sales` : '';
  };

  // ---------- Auto-generate dialog ----------
  let G = null; // { week, days:[{date,sales,closed,close,prep,budget,f}], hours, options, replace, result }
  const roles = () => S.settings.roles || [];
  const pickRole = (want, fallbackIndex) => roles().includes(want) ? want : roles()[Math.min(fallbackIndex, roles().length - 1)];
  const SERVICE_NAMES = { lean: 'Lean', balanced: 'Balanced', fast: 'Fast' };
  const fmtQ = v => (Math.round(v * 4) / 4).toLocaleString('en-US', { maximumFractionDigits: 2 });
  function defaults() {
    const saved = S.settings.salesGen || {}, h = hist();
    const options = { ...X.DEFAULT_GEN, ...saved };
    options.leadRole = pickRole(options.leadRole, 2); options.crewRole = pickRole(options.crewRole, 0); options.bohRole = pickRole(options.bohRole, 0);
    if (!X.SERVICE[options.service]) options.service = 'balanced';
    const w = typeof hoursWeek === 'function' ? hoursWeek() : null;
    const guide = date => (w?.days || []).find(x => x.date === date) || null;
    const days = Array.from({ length: 7 }, (_, i) => {
      const date = plus(week, i), g = guide(date);
      const official = g && Number.isFinite(g.sales) ? { sales: g.sales, lunch: g.lunch, dinner: g.dinner } : null;
      const f = X.blend(date, h, official);
      const budget = g && g.target != null ? (typeof allocDay === 'function' ? allocDay(g) : g.target) : null;
      return { date, sales: f ? Math.round(f.amount) : 0, f, closed: !!f?.closed, close: f?.lunchOnly ? X.hhmm(X.LUNCH_CUT) : '', prep: Number.isFinite(g?.prep) ? g.prep : null, budget };
    });
    let hours = null, source = '';
    if (w && typeof allocWeek === 'function') { const t = allocWeek(w).total; if (t > 0) { hours = Math.round(t * 4) / 4; source = 'allocated hours for this week'; } }
    if (hours == null && saved.hours > 0) { hours = saved.hours; source = 'what you used last time'; }
    if (hours == null) { hours = Math.round(days.reduce((t, d) => t + d.sales, 0) / 85); source = 'about $85 of sales per labor hour'; }
    const focus = window.QxQ?.focus?.() || [];
    return { week, days, hours, source, options, replace: false, focus, useFocus: focus.length > 0, hasBudgets: days.some(d => d.budget != null) };
  }
  const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; };
  function basisText(d, i) {
    const f = d.f;
    if (!f) return 'No history or forecast';
    if (f.closed) return `Closed: the hours guide has no sales${f.holiday ? ` (${esc(f.holiday)})` : ''}`;
    const wd = DAYS[i], extra = `${f.holiday ? ` · <strong>${esc(f.holiday)}</strong>` : ''}${f.lunchOnly ? ' · lunch only' : ''}`;
    if (f.source === 'actual') return `Actual net sales${extra}`;
    if (f.source === 'blend') return `70% your last ${f.proj.weeks} ${wd}s (${dollars(f.mine)}) + 30% the hours guide (${dollars(f.official)})${extra}`;
    if (f.source === 'guide') return f.holiday || f.lunchOnly ? `The hours guide${extra}: your history has no day like it` : `The hours guide (no history for ${wd}s yet)`;
    return `Your last ${f.proj.weeks} ${wd}s (no guide forecast yet)${extra}`;
  }
  function readForm() {
    const f = document.getElementById('sg-form'); if (!f || !G) return;
    const d = new FormData(f);
    G.hours = num(d.get('hours'), 0, 2000);
    G.days.forEach((x, i) => { x.sales = num(d.get('sales' + i), 0, 1e6); x.closed = !d.get('open' + i); const c = d.get('close' + i) || ''; x.close = /^\d{2}:\d{2}$/.test(c) ? c : ''; });
    const o = G.options;
    for (const k of ['openStart', 'closeEnd', 'bohStart', 'bohEnd']) if (/^\d{2}:\d{2}$/.test(d.get(k) || '')) o[k] = d.get(k);
    o.openers = Math.round(num(d.get('openers'), 0, 6)); o.closers = Math.round(num(d.get('closers'), 0, 6)); o.floor = Math.round(num(d.get('floor'), 1, 15));
    o.minLen = num(d.get('minLen'), 3, 12); o.maxLen = Math.max(o.minLen, num(d.get('maxLen'), 3, 12));
    o.leadRole = d.get('leadRole') || o.leadRole; o.crewRole = d.get('crewRole') || o.crewRole;
    o.truckDays = [0, 1, 2, 3, 4, 5, 6].filter(i => d.get('truck' + i)); o.boilDays = [0, 1, 2, 3, 4, 5, 6].filter(i => d.get('boil' + i)); o.truckOpeners = Math.round(num(d.get('truckOpeners'), 0, 4));
    o.bohCount = Math.round(num(d.get('bohCount'), 0, 4)); o.bohRole = d.get('bohRole') || o.bohRole;
    o.service = X.SERVICE[d.get('service')] ? d.get('service') : 'balanced';
    o.meals = !!d.get('meals'); o.quarter = !!d.get('quarter'); o.needOnly = !!d.get('needOnly'); o.daily = G.hasBudgets && !!d.get('daily');
    G.replace = !!d.get('replace');
    if (G.focus.length) { G.useFocus = !!d.get('qxqFocus'); o.focusExtra = Math.round(num(d.get('focusExtra'), 1, 4)); }
  }
  // Quarter-hour coverage: bars are people on the floor (meals taken out), the line is the recommended crew.
  function chart(pd) {
    const n = pd.need.length, W = 4, Ht = 44, top = Math.max(4, ...pd.need, ...pd.staff) + 0.5, y = v => Ht - 10 - (v / top) * (Ht - 14);
    let bars = '', line = '', ticks = '';
    for (let p = 0; p < n; p++) {
      const s = pd.staff[p], need = pd.need[p], cls = s < need ? 'short' : s > need + 1 ? 'over' : 'ok';
      bars += `<rect class="sg-b ${cls}" x="${p * W + 0.4}" y="${y(s).toFixed(1)}" width="${W - 0.8}" height="${(Ht - 10 - y(s)).toFixed(1)}"></rect>`;
      line += `${p ? 'L' : 'M'}${p * W},${y(need).toFixed(1)}H${(p + 1) * W}`;
      const t = pd.from + p * pd.step;
      if (t % 60 === 0) ticks += `<line class="sg-tick" x1="${p * W}" x2="${p * W}" y1="${Ht - 10}" y2="${Ht - 7}"></line>${(t / 60) % 3 === 0 ? `<text class="sg-tl" x="${p * W}" y="${Ht - 1}">${((t / 60 + 11) % 12) + 1}${t / 60 % 24 < 12 ? 'a' : 'p'}</text>` : ''}`;
    }
    const open = (pd.open - pd.from) / pd.step * W, close = (pd.close - pd.from) / pd.step * W;
    let ok = 0, cnt = 0, short = 0, over = 0;
    for (let p = 0; p < n; p++) { const t = pd.from + p * pd.step; if (t < pd.open || t >= pd.close) continue; cnt++; if (pd.staff[p] >= pd.need[p] && pd.staff[p] <= pd.need[p] + 1) ok++; short += Math.max(0, pd.need[p] - pd.staff[p]) / 4; over += Math.max(0, pd.staff[p] - pd.need[p] - 1) / 4; }
    const label = `On the floor vs recommended, every 15 minutes. Matches within one person ${cnt ? Math.round(100 * ok / cnt) : 0}% of open time${short ? `; ${fmtQ(short)} person-hours short` : ''}${over ? `; ${fmtQ(over)} person-hours more than one over` : ''}.`;
    return `<svg class="sg-chart" viewBox="0 0 ${n * W} ${Ht}" preserveAspectRatio="none" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title><rect class="sg-open" x="${open}" y="0" width="${Math.max(0, close - open)}" height="${Ht - 10}"></rect>${bars}<path class="sg-need" d="${line}"></path>${ticks}</svg>`;
  }
  function preview() {
    if (!G) return;
    G.result = X.generate({ days: G.days, hours: G.hours, settings: S.settings, options: { ...G.options, focus: G.useFocus ? G.focus : [] } });
    const r = G.result, box = document.getElementById('sg-preview'); if (!box) return;
    const slots = r.needs.reduce((t, n) => t + n.count, 0), svc = SERVICE_NAMES[G.options.service] || 'Balanced';
    const gap = r.needed - G.hours, needLine = Math.abs(gap) < 0.5 ? `${svc} service needs about the hours you have.` : gap < 0 ? `${svc} service needs about ${fmtQ(r.needed)} h, ${fmtQ(-gap)} fewer than you have${G.options.needOnly ? ', so only those are used' : ''}.` : `${svc} service needs about ${fmtQ(r.needed)} h, ${fmtQ(gap)} more than you have.`;
    const byDay = G.days.map(d => {
      const pd = r.perDay.find(x => x.date === d.date), list = r.needs.filter(n => n.date === d.date);
      const alloc = d.budget != null ? ` of ${fmtQ(d.budget)} allocated` : '';
      const head = `<div class="sg-day-head"><strong>${DAYS[X.weekday(d.date)]}</strong><span>${d.closed ? 'Closed' : pd ? `${fmtQ(pd.hours)} h${alloc} · ${money(d.sales)} · ${pd.splh ? '$' + Math.round(pd.splh) + '/labor h' : ''}` : 'No sales entered'}</span></div>`;
      return `<div class="sg-day">${head}${pd ? chart(pd) : ''}${list.map(n => `<div class="sg-shift"><span>${range(n)}</span><span>${esc(n.note || (n.category === 'Mid-Shift' ? 'Mid' : n.category))} · ${esc(n.role)}${n.count > 1 ? ` <b>×${n.count}</b>` : ''}</span></div>`).join('') || (d.closed ? '' : '<p class="subtle">No shifts.</p>')}</div>`;
    }).join('');
    box.innerHTML = `<div class="sg-total"><strong>${fmtQ(r.used)} of ${fmtQ(G.hours)} h used</strong><span>${slots} open slot${slots === 1 ? '' : 's'} in ${r.needs.length} Shift Need${r.needs.length === 1 ? '' : 's'}${r.left >= 0.25 ? ` · ${fmtQ(r.left)} h left over` : ''}</span><span>${esc(needLine)}</span></div><p class="sg-key"><span><b class="sg-sw ok"></b>on the floor</span><span><b class="sg-sw short"></b>short of recommended</span><span><b class="sg-sw over"></b>2+ over</span><span><b class="sg-sw need"></b>recommended</span></p>${r.warnings.length ? `<ul class="sg-warn">${r.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}<div class="sg-days">${byDay}</div>`;
    const btn = document.querySelector('#sg-form button.primary');
    if (btn) { btn.disabled = !r.needs.length; btn.textContent = `Create ${slots} open shift${slots === 1 ? '' : 's'}`; }
  }
  const CSS_ID = 'sg-smart-css';
  function styles() {
    if (document.getElementById(CSS_ID)) return;
    const st = document.createElement('style'); st.id = CSS_ID;
    st.textContent = `.sg-chart{display:block;width:100%;height:54px;margin:2px 0 4px}.sg-chart .sg-open{fill:#f4f4f6}.sg-chart .sg-b.ok{fill:#7fb48f}.sg-chart .sg-b.short{fill:#e0a339}.sg-chart .sg-b.over{fill:#a9c7e8}.sg-chart .sg-need{fill:none;stroke:#1d1d1f;stroke-width:1.2;vector-effect:non-scaling-stroke}.sg-chart .sg-tick{stroke:#bbb;stroke-width:1;vector-effect:non-scaling-stroke}.sg-chart .sg-tl{font:7px system-ui,sans-serif;fill:#888;text-anchor:middle}.sg-key{display:flex;flex-wrap:wrap;gap:4px 12px;margin:0 0 8px;font-size:11.5px;color:var(--muted)}.sg-key .sg-sw{display:inline-block!important;width:10px!important;height:10px!important;min-width:0!important;padding:0!important;border:0!important;border-radius:2px!important;margin:0 4px 0 0!important;vertical-align:-1px!important;box-shadow:none!important}.sg-key .sg-sw.ok{background:#7fb48f!important}.sg-key .sg-sw.short{background:#e0a339!important}.sg-key .sg-sw.over{background:#a9c7e8!important}.sg-key .sg-sw.need{height:2px!important;width:12px!important;background:#1d1d1f!important;vertical-align:3px!important}.sg-close{display:inline-flex;align-items:center;gap:4px;margin:0 0 0 8px;font-size:12px;color:var(--muted);font-weight:400;white-space:nowrap}.sg-close input{margin:0;width:122px;min-height:30px;padding:3px 6px}.sg-how{margin:10px 0;border:1px solid var(--line);border-radius:10px;padding:8px 12px}.sg-how summary{cursor:pointer;font-weight:600}.sg-how ul{margin:8px 0 4px;padding-left:18px;font-size:12.5px;line-height:1.5}.sg-how li{margin:3px 0}.sg-how .src{font-size:11.5px;color:var(--muted)}.sg-checks{display:grid;gap:4px;margin-top:10px}.sg-checks label{margin:0}`;
    document.head.appendChild(st);
  }
  X.openGenerator = () => {
    styles();
    G = defaults();
    const o = G.options, existing = weekNeeds(), assignedNeeds = existing.filter(n => S.assignments.some(a => a.needId === n.id));
    const opt = (list, v) => list.map(r => `<option ${r === v ? 'selected' : ''}>${esc(r)}</option>`).join('');
    const dayRows = G.days.map((d, i) => `<tr><th scope="row">${DAYS[i].slice(0, 3)} <small>${shortDate(d.date)}</small></th><td><label class="sg-money"><span class="sr-only">${DAYS[i]} projected net sales</span>$<input name="sales${i}" type="number" min="0" step="any" value="${d.sales}" inputmode="decimal"></label></td><td><label class="check"><input type="checkbox" name="open${i}" ${d.closed ? '' : 'checked'}>Open</label><label class="sg-close" title="Leave blank for the usual closing time">until<input type="time" name="close${i}" value="${esc(d.close || '')}" step="900" aria-label="${DAYS[i]} early close (blank for the usual time)"></label></td><td class="subtle">${basisText(d, i)}</td></tr>`).join('');
    modal(`<form id="sg-form" class="sg-form" novalidate><div class="eyebrow">Scheduling / Auto-generate · Week of ${shortDate(week)}</div><h2>Make open Shift Needs that follow the rush, quarter hour by quarter hour.</h2>
      <p class="muted">BurgerBoss forecasts each day, spreads it over the day in your register's shape, works out how many people each 15 minutes needs, and picks the shifts that keep customers waiting least for the hours you have. It creates <strong>open</strong> Shift Needs only. Nobody is assigned.</p>
      <div class="sg-grid"><div>
        <label class="sg-hours">Total hours for the week<input name="hours" type="number" min="0" max="2000" step="0.25" value="${G.hours}" required></label><p class="subtle sg-source">Filled in from ${esc(G.source)}. Nothing goes over this number.</p>
        <table class="sg-table"><thead><tr><th>Day</th><th>Projected net sales</th><th></th><th>Based on</th></tr></thead><tbody>${dayRows}</tbody></table>
        <div class="sg-checks"><label>Service level<select name="service">${Object.entries(SERVICE_NAMES).map(([k, v]) => `<option value="${k}" ${o.service === k ? 'selected' : ''}>${v}${k === 'lean' ? ': fewest people, longer waits at the peak' : k === 'fast' ? ': spare hands for every rush' : ': short waits without spare people'}</option>`).join('')}</select></label>
          <label class="check"><input type="checkbox" name="needOnly" ${o.needOnly ? 'checked' : ''}>Use only the hours the service level needs</label>
          ${G.hasBudgets ? `<label class="check"><input type="checkbox" name="daily" ${o.daily ? 'checked' : ''}>Keep each day within its allocated hours</label>` : ''}</div>
        <details class="sg-opts"><summary>Shift rules</summary><div class="form-grid">
          <label>Openers start<input type="time" name="openStart" value="${esc(o.openStart)}" step="900"></label><label>Closers finish<input type="time" name="closeEnd" value="${esc(o.closeEnd)}" step="900"></label>
          <label>Openers each day<input type="number" name="openers" min="0" max="6" value="${o.openers}"></label><label>Closers each day<input type="number" name="closers" min="0" max="6" value="${o.closers}"></label>
          <label>Fewest people while open<input type="number" name="floor" min="1" max="15" value="${o.floor}"></label><label>Lead role (one on duty all day)<select name="leadRole">${opt(roles(), o.leadRole)}</select></label>
          <label>Shortest shift (hours)<input type="number" name="minLen" min="3" max="12" step="0.25" value="${o.minLen}"></label><label>Longest shift (hours)<input type="number" name="maxLen" min="3" max="12" step="0.25" value="${o.maxLen}"></label>
          <label>Role for everyone else<select name="crewRole">${opt(roles(), o.crewRole)}</select></label>
          <label>Extra openers on truck days<input type="number" name="truckOpeners" min="0" max="4" value="${o.truckOpeners ?? 1}"></label>
          <label>Back of house each night<input type="number" name="bohCount" min="0" max="4" value="${o.bohCount ?? 1}"></label><label>Back of house role<select name="bohRole">${opt(roles(), o.bohRole)}</select></label>
          <label>Back of house starts<input type="time" name="bohStart" value="${esc(o.bohStart || '19:30')}" step="900"></label><label>Back of house finishes<input type="time" name="bohEnd" value="${esc(o.bohEnd || '22:30')}" step="900"></label></div>
          <div class="sg-checks"><label class="check"><input type="checkbox" name="meals" ${o.meals !== false ? 'checked' : ''}>Plan New York meal breaks (in each shift's note)</label><label class="check"><input type="checkbox" name="quarter" ${o.quarter !== false ? 'checked' : ''}>Shift times every 15 minutes (otherwise every 30)</label></div>
          <fieldset class="sg-truck"><legend>Truck delivery days</legend><div class="sg-truck-days">${DAYS.map((n, i) => `<label class="check"><input type="checkbox" name="truck${i}" ${(o.truckDays || []).includes(i) ? 'checked' : ''}>${n.slice(0, 3)}</label>`).join('')}</div></fieldset>
          <fieldset class="sg-truck"><legend>Boil-out days (one more closer)</legend><div class="sg-truck-days">${DAYS.map((n, i) => `<label class="check"><input type="checkbox" name="boil${i}" ${(o.boilDays || []).includes(i) ? 'checked' : ''}>${n.slice(0, 3)}</label>`).join('')}</div></fieldset>
          <p class="subtle">Allocated hours add 1 hour on each truck delivery day and each boil-out day. When the hours guide lists more prep hours than your openers cover, more openers are added. Store hours ${timeLabel(S.settings.open || '11:00')}–${timeLabel(S.settings.close || '22:00')}.</p></details>
        <details class="sg-how"><summary>How it works</summary><ul>
          <li><strong>Forecast.</strong> Each day is 70% your last 8 same weekdays and 30% the hours guide. From Oct 12 to Dec 21 your history missed by 9.6% on an average day and the guide by 12.3% (it ran 4.4% high); the mix had the smallest big misses. Holidays and lunch-only days use the guide.</li>
          <li><strong>Every 15 minutes.</strong> The day is spread in the shape of your register's average for that weekday (${esc(X.HOURLY.source)}), smooth inside each hour so the rush builds from 11:30.</li>
          <li><strong>People needed.</strong> Work comes from the LI productivity chart. An order keeps hands busy for its 8-minute cycle, so the crew peaks a few minutes after the orders do (lag SIPP). The recommended crew is the smallest that keeps the chance an order waits for free hands under ${Math.round(X.SERVICE.balanced * 100)}% at Balanced (Erlang C).</li>
          <li><strong>Shifts.</strong> Out of every schedule that fits your hours and shift rules, it picks the one with the least total customer waiting, with one Shift Lead on all day and a handoff at the quietest half hour. Starts are staggered by 15 minutes where that helps.</li>
          <li><strong>Meals.</strong> Shifts over 6 hours get a New York meal period: 30 minutes between 11 and 2, or around the middle for shifts starting after 1 PM. It goes at the quietest time and the floor is staffed around it; a shift stops at 6 hours when the meal would cost more than it adds.</li>
          <li><strong>Short shifts.</strong> New York call-in pay guarantees 3 hours for a shift, so nothing is shorter than 3.</li></ul>
          <p class="src">Sources: Thompson, Workforce Scheduling, Cornell CHR; Green, Kolesar &amp; Soares, Operations Research 2001; Halfin &amp; Whitt 1981; Segal 1974; Bates &amp; Granger 1969; Clemen 1989; NY Labor Law §162; 12 NYCRR 146-1.5.</p></details>
        ${G.focus.length ? `<div class="sg-qxq"><label class="check"><input type="checkbox" name="qxqFocus" ${G.useFocus ? 'checked' : ''}>Staff the QxQ Four Fixable Shifts with <input type="number" name="focusExtra" min="1" max="4" value="${o.focusExtra ?? 1}" aria-label="Extra people on fixable shifts"> more ${o.focusExtra === 1 ? 'person' : 'people'} than recommended</label><p class="subtle">${G.focus.map(f => `${DAYS[f.weekday].slice(0, 3)} ${timeLabel(X.hhmm(f.from))}–${timeLabel(X.hhmm(f.to))}`).join(' · ')}. Shifts covering them are noted “QxQ fixable shift”, so put your A players and strongest lead there.</p></div>` : ''}
        ${existing.length ? `<label class="check sg-replace"><input type="checkbox" name="replace">Replace this week's ${existing.length - assignedNeeds.length} open Shift Need${existing.length - assignedNeeds.length === 1 ? '' : 's'}${assignedNeeds.length ? ` (the ${assignedNeeds.length} with people assigned stay)` : ''}. Otherwise the new ones are added alongside them.</label>` : ''}
      </div><div id="sg-preview" class="sg-preview" aria-live="polite"></div></div>
      <p class="form-error" role="alert"></p>
      <div class="actions"><button type="button" data-action="close-modal">Cancel</button><button class="primary" type="submit">Create open shifts</button></div></form>`);
    preview();
  };
  async function create(f) {
    readForm(); preview();
    const r = G.result, err = f.querySelector('.form-error');
    if (!r.needs.length) throw Error('There is nothing to create. Add hours or open a day.');
    const btn = f.querySelector('button.primary'); btn.disabled = true;
    try {
      let out;
      try { out = await call('addNeeds', { week: G.week, needs: r.needs, replace: G.replace }); }
      catch (e) {
        if (e.message !== 'Unknown action.') throw e;
        // Older builds without addNeeds: one Shift Need at a time.
        let removed = 0;
        if (G.replace) for (const n of weekNeeds().filter(n => !S.assignments.some(a => a.needId === n.id))) { await call('deleteNeed', n.id); removed++; }
        for (const n of r.needs) await call('saveNeed', n);
        out = { added: r.needs.length, removed };
      }
      await call('settings', { salesGen: { ...G.options, hours: G.hours } }).catch(() => {});
      $('#modal').close();
      await refresh(); await render();
      const slots = r.needs.reduce((t, n) => t + n.count, 0);
      toast(`Created ${slots} open shift${slots === 1 ? '' : 's'} (${fmtQ(r.used)} h)${out.removed ? `, replacing ${out.removed} open Shift Need${out.removed === 1 ? '' : 's'}` : ''}. Undo reverses it.`);
      sound('success');
    } catch (e) { if (err) err.textContent = e.message; sound('attention'); btn.disabled = false; }
  }
  let timer = null;
  document.addEventListener('input', e => { if (e.target.closest?.('#sg-form')) { clearTimeout(timer); timer = setTimeout(() => { readForm(); preview(); }, 150); } });
  document.addEventListener('change', e => { if (e.target.closest?.('#sg-form')) { clearTimeout(timer); readForm(); preview(); } });
  document.addEventListener('submit', e => { const f = e.target; if (f.id !== 'sg-form') return; e.preventDefault(); create(f).catch(err => { const box = f.querySelector('.form-error'); if (box) box.textContent = err.message; }); });

  // ---------- Settings: sales history, day-part split, board toggle ----------
  X.settingsHtml = () => {
    const s = S.settings, h = hist(), keys = Object.keys(h).sort(), imported = Object.keys(s.salesDays || {}).length;
    const ps = X.parts(s), shares = Array.isArray(s.salesParts) ? s.salesParts : X.DEFAULT_PARTS, hourly = X.useHourly(s);
    const weekRows = hourly ? Array.from({ length: 7 }, (_, i) => { const day = X.addDays('2026-06-01', i), pp = X.parts(s, day), seg = X.segments(s, day); const top = seg.length ? seg.reduce((a, b) => (b.share / (b.to - b.from) > a.share / (a.to - a.from) ? b : a)) : null; return `<tr><th scope="row">${DAYS[i].slice(0, 3)}</th>${pp.map(p => `<td>${p.share > 0 ? Math.round(p.share * 100) + '%' : '–'}</td>`).join('')}<td>${top ? timeLabel(X.hhmm(top.from)) : '–'}</td></tr>`; }).join('') : '';
    return `<section class="panel sg-settings" id="sales-settings"><h2>Sales and projections</h2>
      <p>${keys.length} days of item sales, ${shortDate(keys[0])} – ${shortDate(keys[keys.length - 1])}, ${keys[keys.length - 1].slice(0, 4)}${imported ? ` (${imported} imported)` : ''}. Each day's projection is a weighted average of the last 8 of the same weekday; holidays are left out.</p>
      <div class="row"><label class="sg-file button-like"><input type="file" id="sg-import" accept=".csv,.txt,text/csv,text/plain" hidden>⇪ Import sales file</label><span class="subtle">The daily deposit export (CSV with an “Item Sales” line) or the ChefTec export. New days are added; days already there are replaced.</span></div>
      <label class="check"><input type="checkbox" id="sg-show" ${s.showSales === false ? '' : 'checked'}>Show projected sales on the Scheduling board</label>
      <h3>How sales spread across the day</h3>
      <div class="sg-split-choice"><label class="check"><input type="radio" name="sg-split" value="hourly" ${hourly ? 'checked' : ''}>Hourly pattern from the register (recommended)</label><label class="check"><input type="radio" name="sg-split" value="parts" ${hourly ? '' : 'checked'}>My own day-part split</label></div>
      ${hourly ? `<p class="subtle">Each weekday's projected sales are spread hour by hour in the shape of ${esc(X.HOURLY.source)}. Share of the day in each part:</p>
      <div class="sg-hourly-wrap"><table class="sg-table sg-hourly"><thead><tr><th>Day</th>${X.PARTS.map(p => `<th>${p.label}</th>`).join('')}<th>Busiest hour</th></tr></thead><tbody>${weekRows}</tbody></table></div>` : `<p class="subtle">The four shares below are spread evenly within each part.</p>
      <form id="sg-parts" class="sg-parts">${X.PARTS.map((p, i) => `<label>${p.label}<small>${ps[i].to > ps[i].from ? `${timeLabel(X.hhmm(ps[i].from))}–${timeLabel(X.hhmm(ps[i].to))}` : 'closed'}</small><span><input type="number" name="p${i}" min="0" max="100" step="1" value="${shares[i]}">%</span></label>`).join('')}
      <p class="form-error" role="alert"></p><div class="row"><button class="primary" type="submit">Save split</button><button type="button" data-action="sg-parts-reset">Use register average (${X.DEFAULT_PARTS.join(' / ')})</button></div></form>`}</section>`;
  };
  document.addEventListener('submit', async e => {
    const f = e.target; if (f.id !== 'sg-parts') return; e.preventDefault();
    const err = f.querySelector('.form-error'); err.textContent = '';
    const v = [0, 1, 2, 3].map(i => Number(new FormData(f).get('p' + i)));
    const sum = v.reduce((a, b) => a + b, 0);
    if (v.some(x => !Number.isFinite(x) || x < 0) || Math.abs(sum - 100) > 0.01) { err.textContent = `The four shares add up to ${fmt(sum)}%. Make them add up to 100%.`; sound('attention'); return; }
    try { await call('settings', { salesParts: v }); await refresh(); await render(); toast('Day-part split saved.'); sound('success'); } catch (x) { err.textContent = x.message; sound('attention'); }
  });
  document.addEventListener('click', async e => {
    const b = e.target.closest?.('[data-action="sg-parts-reset"],[data-action="auto-generate"]'); if (!b) return;
    if (b.dataset.action === 'auto-generate') { X.openGenerator(); return; }
    try { await call('settings', { salesParts: X.DEFAULT_PARTS }); await refresh(); await render(); toast('Day-part split reset.'); } catch (x) { toast(x.message); }
  });
  document.addEventListener('change', async e => {
    const t = e.target;
    if (t.id === 'sg-show') { try { await call('settings', { showSales: t.checked }); await refresh(); } catch (x) { toast(x.message); } return; }
    if (t.name === 'sg-split') { try { await call('settings', { salesSplit: t.value }); await refresh(); await render(); toast(t.value === 'hourly' ? 'Using the hourly pattern from the register.' : 'Using your own day-part split.'); } catch (x) { toast(x.message); } return; }
    if (t.id !== 'sg-import' || !t.files?.[0]) return;
    try {
      const file = t.files[0]; t.value = '';
      const { days } = X.parseFile(await file.text());
      const keys = Object.keys(days).sort();
      await call('settings', { salesDays: { ...(S.settings.salesDays || {}), ...days } });
      await refresh(); await render();
      toast(`Imported ${keys.length} day${keys.length === 1 ? '' : 's'} of sales (${shortDate(keys[0])} – ${shortDate(keys[keys.length - 1])}).`); sound('success');
    } catch (x) { toast(x.message); sound('attention'); }
  });
})();
