/* Originkit pieces (https://www.originkit.dev), rewritten from their React source as plain DOM so they run under
   the app's script and style rules: no inline style attributes, every live value is set through element.style.
   - roll:  Rolling Counter (functional/rolling-counter), display only. Every digit is a 0–9 strip on a spring, and a
            column counts rather than shows, so 9 → 10 moves the ones on by one and a carry ripples to the left.
   - wake:  Wake Slider (functional/wake-slider), read only. A row of thin bars filled up to a value. The fill sweeps
            in, and every bar it passes springs up and settles back, so the sweep leaves a wake.
   - badge: Holo Flip Badge (functional/holo-flip-badge). A trading card hanging from a wire that sways, tilts toward
            the pointer and flips on a tap to a holographic back; its stat bars refill each time the front comes back.
            cardArt() is its own default picture (an aurora over a ridge), recoloured in BurgerBoss red.
   - glow:  Glow Number Echo (components/luminous-text). A number lit by a pointer-following gradient, with outline copies
            arriving from behind and landing on it, each landing a flash. Takes over from a roll with data-ok-glow.
   - confetti: Gold Confetti Burst (components/gold-confetti-burst). Gold foil flakes tumbling across the screen once.
   - tally: Plinth Tally (components/plinth-tally). Numerals cut from thick slabs, stacked and leaning, ray-marched in
            WebGL2 and turning toward the pointer. Used for the Blendex band of three figures.
   - dock:  Dock (functional/dock). Tab icons grow and lift by their distance from the pointer, with one sliding label.
   - glideTips: Licorice Glide (functional/licorice-glide). One tooltip that slides between a toolbar's buttons.
   - statusPicker: Status Dot Picker (functional/status-dot-picker). A status dot that grows into a pill of choices.
   - shuttle: Charcoal Shuttle (functional/charcoal-shuttle). A glass block that glides under the chosen tab of a group
            (data-ok-shuttle="key" on a .tabs group).
   - loader: Hairline Loader (components/hairline-loader). The start-up sheet: a measuring rule with the percentage
            riding its tip, driven by the page's real start-up, that parts along the rule to reveal the page.
   Markup opts in with data attributes, and Originkit.mount(root) brings it to life once the page is drawn:
     <span data-ok-roll="78" data-ok-from="16" data-ok-prefix="#" data-ok-key="rank-2026-10">#78</span>
     <span data-ok-wake="26" data-ok-tone="warn" data-ok-label="Better than 26% of stores" data-ok-key="…"></span>
   The badge takes its content from Originkit.badge(element, options). A key animates once per page load, so drawing
   the same screen again shows the end state at once. Motion stops for reduced motion (system setting or body.reduced).
   Styles: ui/originkit.css. Used under Originkit's licence: free in your own projects, not to be resold as a template. */
'use strict';
const Originkit = (() => {
  const seen = new Set();
  const reduced = () => document.body.classList.contains('reduced') || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const fresh = key => { if (!key) return true; if (seen.has(key)) return false; seen.add(key); return true; };
  const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Rolling Counter ----------
  // One spring per column, tuned 0..100 into stiffness and per-frame decay (frames, not ms: decay is raised to dt).
  const springOf = tune => ({ k: 0.08 + (tune / 100) * 0.16, d: 0.62 + (tune / 100) * 0.2 });
  function roll(el, to, { from = 0, decimals = 0, prefix = '', suffix = '', group = false, stagger = 45, bounce = 45, blur = 50, delay = 150, animate = true, onDone = null } = {}) {
    const unit = 10 ** decimals;
    const target = Math.round(Math.abs(Number(to) || 0) * unit), start = Math.round(Math.abs(Number(from) || 0) * unit);
    const width = n => Math.max(decimals + 1, String(n).length);
    const places = Math.max(width(target), width(start));
    const text = `${prefix}${group ? (target / unit).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : (target / unit).toFixed(decimals)}${suffix}`;
    let html = `<span class="ok-sr">${escape(text)}</span>`;
    if (prefix) html += `<span class="ok-roll-fix" aria-hidden="true">${escape(prefix)}</span>`;
    for (let p = places - 1; p >= 0; p--) {
      html += `<span class="ok-roll-col" aria-hidden="true"><span class="ok-roll-strip">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(d => `<span>${d}</span>`).join('')}</span></span>`;
      if (decimals && p === decimals) html += '<span class="ok-roll-fix" aria-hidden="true">.</span>';
      // Thousands commas (group): shown only while the number is long enough to need them.
      else if (group && p > decimals && (p - decimals) % 3 === 0) html += `<span class="ok-roll-fix ok-roll-sep" data-p="${p}" aria-hidden="true">,</span>`;
    }
    if (suffix) html += `<span class="ok-roll-fix" aria-hidden="true">${escape(suffix)}</span>`;
    el.classList.add('ok-roll');
    el.innerHTML = html;
    const colEls = [...el.querySelectorAll('.ok-roll-col')].reverse();   // index = place (0 = ones)
    const strips = colEls.map(c => c.firstElementChild);
    const seps = [...el.querySelectorAll('.ok-roll-sep')];
    const show = n => { colEls.forEach((c, p) => c.classList.toggle('on', p < width(n))); seps.forEach(sp => sp.classList.toggle('on', Number(sp.dataset.p) < width(n))); };
    const cols = strips.map((_, p) => ({ pos: Math.floor(start / 10 ** p), vel: 0, target: Math.floor(target / 10 ** p), at: 0 }));
    const paint = () => cols.forEach((col, p) => {
      const m = ((col.pos % 10) + 10) % 10, smear = Math.min(3, Math.abs(col.vel) * 2.4) * (blur / 50);
      strips[p].style.transform = `translateY(${(-m * 1.25).toFixed(4)}em)`;
      strips[p].style.filter = smear > 0.15 ? `blur(${smear.toFixed(2)}px)` : '';
    });
    if (!animate || reduced() || start === target) { cols.forEach(c => { c.pos = c.target; }); show(target); paint(); onDone?.(false); return; }
    show(start); paint();
    const t0 = performance.now() + delay;
    cols.forEach((c, p) => { c.at = t0 + p * stagger; });   // the ones first, each column to the left a little later
    let prev = 0;
    const tick = now => {
      if (!el.isConnected) return;
      const dt = prev ? clamp((now - prev) / 16.67, 0, 2.5) : 1;
      prev = now;
      if (now >= t0) show(target);
      const { k, d } = springOf(bounce);
      let busy = false;
      for (const col of cols) {
        if (now < col.at) { busy = true; continue; }
        // A column far from home skips most of the way in whole turns first; it looks the same.
        const gap = col.target - col.pos;
        if (Math.abs(gap) > 24) col.pos += Math.round((gap - Math.sign(gap) * 24) / 10) * 10;
        col.vel += (col.target - col.pos) * k * dt;
        col.vel *= Math.pow(d, dt);
        col.pos += col.vel * dt;
        if (Math.abs(col.target - col.pos) < 0.004 && Math.abs(col.vel) < 0.004) { col.pos = col.target; col.vel = 0; }
        else busy = true;
      }
      paint();
      if (busy) requestAnimationFrame(tick); else onDone?.(true);
    };
    requestAnimationFrame(tick);
  }

  // ---------- Glow Number Echo (components/luminous-text) ----------
  // A number lit by a gradient that follows the pointer, with outline copies of it arriving from behind and settling
  // onto it; every landing flashes the number and its backlight. `landings` copies arrive, then it rests (the original
  // loops for ever), keeping the pointer highlight and a slow idle drift while it is on screen.
  const GLOW = { back: { x: -0.045, y: -0.085, scale: 0.94 }, depth: { front: 0.03, back: 0.015 }, contact: 0.25, flash: { attack: 18, decay: 2.5 }, kick: 0.012, outlineBack: 0.55, landFade: 3, intro: 0.8, smooth: 6 };
  const lerp = (a, b, t) => a + (b - a) * t;
  const glowPlace = (p, px, py) => { const d = lerp(GLOW.depth.front, GLOW.depth.back, p); return `translate(${(GLOW.back.x * p + px * d).toFixed(4)}em, ${(GLOW.back.y * p + py * d).toFixed(4)}em) scale(${(1 + (GLOW.back.scale - 1) * p).toFixed(4)})`; };
  const glowSeen = p => p >= 1 ? GLOW.outlineBack * clamp(2 - p, 0, 1) : lerp(1, GLOW.outlineBack, p) * clamp(p * GLOW.landFade, 0, 1);
  // The original's spring (duration 1.1 s, bounce 0.15) as a closed-form damped spring from 0 to 1.
  const springAt = (t, dur = 1.1, bounce = 0.15) => { if (t <= 0) return 0; const z = 1 - bounce, w = 6 / dur, wd = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t)); };
  function glow(el, { text = (el.querySelector(':scope > .ok-sr') || el).textContent.trim(), landings = 2, delay = 0.25, hover = true } = {}) {
    el.classList.remove('ok-roll');   // after a roll, only its readable text carries over (not every digit strip)
    const color = getComputedStyle(el).color;
    el.classList.add('okg');
    el.style.setProperty('--okg-color', color);
    const t = escape(text);
    el.innerHTML = `<span class="ok-sr">${t}</span><span class="okg-sizer" aria-hidden="true">${t}</span>`
      + `<span class="okg-copy" aria-hidden="true"><span class="okg-outline">${t}</span></span><span class="okg-copy" aria-hidden="true"><span class="okg-outline">${t}</span></span>`
      + `<span class="okg-main" aria-hidden="true"><span class="okg-back">${t}</span><span class="okg-halo">${t}</span><span class="okg-fill">${t}</span></span>`;
    const copies = [...el.querySelectorAll('.okg-copy')], main = el.querySelector('.okg-main'), halo = el.querySelector('.okg-halo'), backlight = el.querySelector('.okg-back');
    const still = reduced();
    const ptr = { inside: false, x: 0, y: 0 }, cur = { x: 0, y: 0 }, prevDepth = [NaN, NaN];
    let phase = 0, stepAt = 0, steps = still ? 0 : landings, done = 0, sinceHit = 1000, time = 0, last = -1, raf = 0, visible = true;
    el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(); if (!r.width) return; ptr.inside = true; ptr.x = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1); ptr.y = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1); });
    el.addEventListener('pointerleave', () => { ptr.inside = false; });
    const frame = now => {
      if (!el.isConnected) { io.disconnect(); return; }
      if (!visible) { raf = 0; return; }
      raf = requestAnimationFrame(frame);
      const dt = last < 0 ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now; time += dt;
      // The conveyor: each step carries the phase one copy further, on a spring, after a short wait.
      if (done < steps) {
        if (!stepAt) stepAt = time + delay;
        const k = springAt(time - stepAt);
        phase = done + k;
        if (time - stepAt > 1.4) { done++; phase = done; stepAt = time + 0.8; }
      }
      const tracking = hover && ptr.inside && !still;
      const tx = tracking ? ptr.x : still ? 0 : Math.sin(time * 0.5) * 0.35, ty = tracking ? ptr.y : still ? 0 : Math.cos(time * 0.37) * 0.25;
      const s = 1 - Math.exp(-dt * GLOW.smooth);
      cur.x += (tx - cur.x) * s; cur.y += (ty - cur.y) * s;
      const fade = still ? 1 : clamp(time / GLOW.intro, 0, 1), intro = 1 - (1 - fade) * (1 - fade);
      el.style.setProperty('--okg-mx', `${50 + cur.x * 45}%`);
      el.style.setProperty('--okg-my', `${45 + cur.y * 45}%`);
      copies.forEach((c, i) => {
        const p = (((i + 1 - phase) % 2) + 2) % 2, signed = p > 1.5 ? p - 2 : p;
        if (prevDepth[i] > GLOW.contact && signed <= GLOW.contact) sinceHit = 0;
        prevDepth[i] = signed;
        c.style.transform = glowPlace(p, cur.x, cur.y);
        c.style.opacity = String(glowSeen(p) * intro);
      });
      sinceHit += dt;
      const flash = (1 - Math.exp(-sinceHit * GLOW.flash.attack)) * Math.exp(-sinceHit * GLOW.flash.decay);
      main.style.transform = `${glowPlace(0, cur.x, cur.y)} scale(${1 + GLOW.kick * flash})`;
      main.style.opacity = String(intro);
      halo.style.opacity = String(0.3 + 0.55 * flash);   // the original rests at 0.65 on black; on a white page that reads as blur
      backlight.style.opacity = String(0.9 * flash);
      backlight.style.transform = `scale(${1 + 0.03 * flash})`;
    };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) { last = -1; raf = requestAnimationFrame(frame); } });
    io.observe(el);
    raf = requestAnimationFrame(frame);
  }

  // ---------- Gold Confetti Burst (components/gold-confetti-burst) ----------
  // Gold foil confetti streaming across the screen, each flake tumbling in 3D and lit by one light, with glints and a
  // few bokeh orbs. Played once as a celebration over the page (clicks pass through), then removed.
  const TAU2 = Math.PI * 2, DEG = Math.PI / 180, SH = 32, SP = 6, REF = [217, 154, 43];
  const STOPS = [[40, 18, 2], [100, 52, 6], [170, 100, 18], [218, 150, 36], [245, 195, 70], [255, 228, 130]];
  function hash3(i, j, k) {
    let x = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(k | 0, 1440662683)) | 0;
    x = Math.imul(x ^ (x >>> 13), 1274126177); x ^= x >>> 16; x = Math.imul(x, -2048144789); x ^= x >>> 13;
    return (x >>> 0) / 4294967296;
  }
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash3(xi, yi, 7), b = hash3(xi + 1, yi, 7), c = hash3(xi, yi + 1, 7), d = hash3(xi + 1, yi + 1, 7);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hexRgb = (h, fb) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim()); if (!m) return fb; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  function buildLut(base, hot) {
    const ramp = STOPS.map(s => s.map((c, ch) => clamp((c * base[ch]) / REF[ch], 0, 255))), out = [];
    for (let s = 0; s < SH; s++) {
      const pos = Math.min(0.9999, s / (SH - 1)) * (ramp.length - 1), i = Math.floor(pos), f = pos - i, a = ramp[i], b = ramp[i + 1];
      const c = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
      for (let p = 0; p < SP; p++) { const k = p / (SP - 1); out.push(`rgb(${Math.round(c[0] + (hot[0] - c[0]) * k)},${Math.round(c[1] + (hot[1] - c[1]) * k)},${Math.round(c[2] + (hot[2] - c[2]) * k)})`); }
    }
    return out;
  }
  function sprite(inner, outer, soft) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64), o = outer.join(','), n = inner.join(',');
    if (soft) { grad.addColorStop(0, `rgba(${o},1)`); grad.addColorStop(0.55, `rgba(${o},0.45)`); grad.addColorStop(1, `rgba(${o},0)`); }
    else { grad.addColorStop(0, `rgba(${n},1)`); grad.addColorStop(0.18, `rgba(${n},0.85)`); grad.addColorStop(0.45, `rgba(${o},0.35)`); grad.addColorStop(1, `rgba(${o},0)`); }
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    return c;
  }
  const CONFETTI = { flow: 60, depthMin: 70, depthMax: 130, drift: 6, sizeMin: 16, sizeMax: 40, aspectMax: 3, spinMin: 120, spinMax: 420, ambient: 12, sliverLift: 25, lightX: -30, lightY: -50, specPower: 40, glowSize: 14, haloSize: 45, haloOpacity: 30, tintShare: 3, bokehCount: 5, bokehSize: 6, bokehOpacity: 30, pocketDepth: 60, lead: 0.6 };
  let confettiOn = null;
  /** One burst over the whole window: the wave sweeps in from one side, holds, then thins out everywhere. */
  function confetti({ color = '#d99a2b', tint = '#c24a16', hot = '#fff0b8', glowColor = '#ffb43c', count = 1100, angle = 18, hold = 2.2, fade = 1.0, glint = 60 } = {}) {
    if (reduced() || confettiOn) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'okc';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    confettiOn = canvas;
    const ctx = canvas.getContext('2d');
    const a = CONFETTI, hotRgb = hexRgb(hot, [255, 240, 184]), glowRgb = hexRgb(glowColor, [255, 180, 60]);
    const lutGold = buildLut(hexRgb(color, REF), hotRgb), lutTint = buildLut(hexRgb(tint, [194, 74, 22]), hotRgb);
    const glowSprite = sprite(hotRgb, glowRgb, false), haloSprite = sprite(hotRgb, glowRgb, true);
    const size = { w: 0, h: 0, dpr: 1 };
    const resize = () => { size.w = innerWidth; size.h = innerHeight; size.dpr = Math.min(2, devicePixelRatio || 1); canvas.width = Math.round(size.w * size.dpr); canvas.height = Math.round(size.h * size.dpr); };
    resize(); addEventListener('resize', resize);
    let poolN = -1, ids, zs, us;
    const pool = n => {
      const items = Array.from({ length: n }, (_, i) => ({ id: i, z: hash3(i, 0, 11), u: hash3(i, 0, 12) })).sort((x, y) => x.z - y.z);
      ids = new Int32Array(n); zs = new Float32Array(n); us = new Float32Array(n);
      items.forEach((it, q) => { ids[q] = it.id; zs[q] = it.z; us[q] = it.u; });
      poolN = n;
    };
    const glints = [];
    const draw = t => {
      const W = size.w, H = size.h, dpr = size.dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.clearRect(0, 0, W, H);
      const ang = angle * DEG, dirC = Math.cos(ang), dirS = Math.sin(ang);
      const Wf = Math.abs(W * dirC) + Math.abs(H * dirS), Hf = Math.abs(W * dirS) + Math.abs(H * dirC);
      const n = Math.min(4000, Math.round((count * (Wf * Hf)) / (W * H)));
      if (n !== poolN) pool(n);
      const k = H / 800, sMin = Math.max(1, a.sizeMin * k), sMax = Math.max(sMin + 0.5, a.sizeMax * k), m = sMax * 1.3 + 4, L = Wf + 2 * m;
      const baseV = (a.flow / 100) * Wf, dMin = a.depthMin / 100, dMax = a.depthMax / 100, drift = a.drift / 100, amb = a.ambient / 100;
      const specPow = a.specPower, gl = glint / 60, spinMin = a.spinMin * DEG, spinMax = a.spinMax * DEG, aspMax = a.aspectMax, pocketDepth = a.pocketDepth / 100;
      // One cycle: the wave enters from the left at -lead, holds, then thins out everywhere.
      const cycStart = -a.lead, after = t - hold;
      let G = 1;
      if (after > 0) { const q = after / fade; G = q > 3.2 ? 0 : Math.exp(-q * q); }
      const startEnv = tEmit => (tEmit < cycStart ? 0 : smoothstep(cycStart, cycStart + 0.12, tEmit));
      const ll = Math.hypot(a.lightX / 100, a.lightY / 100, 1), Lx = a.lightX / 100 / ll, Ly = a.lightY / 100 / ll, Lz = 1 / ll;
      const hl = Math.hypot(Lx, Ly, Lz + 1), Hx = Lx / hl, Hy = Ly / hl, Hz = (Lz + 1) / hl;
      glints.length = 0;
      if (G > 0) for (let q = 0; q < poolN; q++) {
        const id = ids[q], z = zs[q], v = baseV * (dMin + (dMax - dMin) * z);
        const travel = us[q] * L + v * t, lap = Math.floor(travel / L), xs = travel - lap * L - m, tEmit = t - (xs + m) / v;
        const e = startEnv(tEmit);
        if (e <= 0) continue;
        const yn = hash3(id, lap, 1), dens = 1 - pocketDepth * smoothstep(0.55, 0.85, vnoise(yn * 3.2, tEmit * 2.4));
        if (hash3(id, lap, 2) >= e * dens) continue;
        const r2 = hash3(id, lap, 11);
        if (r2 >= G) continue;
        const alpha = Math.min(1, (G - r2) * 8), age = t - tEmit;
        const fx = xs - Wf / 2, fy = (-0.06 + 1.12 * yn) * Hf + (hash3(id, lap, 3) * 2 - 1) * drift * H * age - Hf / 2;
        const x = W / 2 + fx * dirC - fy * dirS, y = H / 2 + fx * dirS + fy * dirC;
        if (x < -m || x > W + m || y < -m || y > H + m) continue;
        const len = (sMin + (sMax - sMin) * hash3(id, lap, 4)) * (0.8 + 0.4 * z), asp = 1.4 + (aspMax - 1.4) * hash3(id, lap, 5), hw = len / 2, hh = len / asp / 2;
        const ca = hash3(id, lap, 6) * 2 - 1, pa = hash3(id, lap, 7) * TAU2, sa = Math.sqrt(1 - ca * ca), ax = sa * Math.cos(pa), ay = sa * Math.sin(pa), az = ca;
        const th = hash3(id, lap, 9) * TAU2 + (spinMin + (spinMax - spinMin) * hash3(id, lap, 8)) * t, c = Math.cos(th), s = Math.sin(th), oc = 1 - c;
        const e1x = c + ax * ax * oc, e1y = az * s + ay * ax * oc, e1z = -ay * s + az * ax * oc;
        const e2x = -az * s + ax * ay * oc, e2y = c + ay * ay * oc, e2z = ax * s + az * ay * oc;
        const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
        let sh = amb + (1 - amb) * Math.abs(nx * Lx + ny * Ly + nz * Lz);
        const edge = Math.abs(nz);
        if (edge < 0.2) sh = Math.min(1, sh + (a.sliverLift / 100) * (1 - edge / 0.2));
        const sp = Math.pow(Math.abs(nx * Hx + ny * Hy + nz * Hz), specPow) * gl;
        const col = (hash3(id, lap, 10) < a.tintShare / 100 ? lutTint : lutGold)[Math.min(SH - 1, Math.round(sh * (SH - 1))) * SP + Math.min(SP - 1, Math.round(Math.min(1, sp) * (SP - 1)))];
        const ux = e1x * hw, uy = e1y * hw, vx = e2x * hh, vy = e2y * hh;
        ctx.globalAlpha = alpha; ctx.beginPath();
        ctx.moveTo(x + ux + vx, y + uy + vy); ctx.lineTo(x - ux + vx, y - uy + vy); ctx.lineTo(x - ux - vx, y - uy - vy); ctx.lineTo(x + ux - vx, y + uy - vy);
        ctx.closePath(); ctx.fillStyle = col; ctx.fill();
        if (edge < 0.2) { ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.stroke(); }
        if (sp > 0.12) glints.push(x, y, Math.min(1.5, sp), len, alpha);
      }
      ctx.globalCompositeOperation = 'lighter';
      const br = (a.bokehSize / 100) * H, mb = br + 4, Lb = Wf + 2 * mb;
      if (G > 0) for (let i = 0; i < a.bokehCount; i++) {
        const id = 50000 + i, travel = hash3(id, 0, 12) * Lb + baseV * t, lap = Math.floor(travel / Lb), bx = travel - lap * Lb - mb, tEmit = t - (bx + mb) / baseV;
        const e = startEnv(tEmit);
        if (e <= 0 || hash3(id, lap, 2) >= e * 0.85) continue;
        const r2 = hash3(id, lap, 11);
        if (r2 >= G) continue;
        const al = Math.min(1, (G - r2) * 8), bfx = bx - Wf / 2, bfy = (0.08 + 0.84 * hash3(id, lap, 1)) * Hf - Hf / 2;
        const x = W / 2 + bfx * dirC - bfy * dirS, y = H / 2 + bfx * dirS + bfy * dirC;
        const pulse = 0.6 + 0.4 * Math.sin((t * TAU2) / 1.2 + hash3(id, lap, 3) * TAU2), r = br * (0.7 + 0.6 * hash3(id, lap, 4)), cr = 0.035 * H;
        ctx.globalAlpha = Math.min(1, (a.bokehOpacity / 100) * pulse * al); ctx.drawImage(haloSprite, x - r, y - r, r * 2, r * 2);
        ctx.globalAlpha = Math.min(1, 0.9 * pulse * al); ctx.drawImage(glowSprite, x - cr, y - cr, cr * 2, cr * 2);
      }
      const gs = a.glowSize * k, hs = a.haloSize * k, hOp = a.haloOpacity / 100;
      for (let i = 0; i < glints.length; i += 5) {
        const x = glints[i], y = glints[i + 1], st = glints[i + 2], len = glints[i + 3], al = glints[i + 4], r = gs * (0.6 + 0.6 * Math.min(1.5, len / (sMax * 0.5)));
        ctx.globalAlpha = Math.min(1, st) * al; ctx.drawImage(glowSprite, x - r, y - r, r * 2, r * 2);
        if (st > 0.6) { ctx.globalAlpha = Math.min(1, hOp * Math.min(1, (st - 0.6) * 2.5)) * al; ctx.drawImage(haloSprite, x - hs, y - hs, hs * 2, hs * 2); }
      }
      return G > 0;
    };
    let t = 0, last = -1;
    const end = () => { removeEventListener('resize', resize); canvas.remove(); confettiOn = null; };
    const tick = now => {
      const dt = last < 0 ? 0 : Math.min(1 / 20, (now - last) / 1000);
      last = now; t += dt;
      if (draw(t) && canvas.isConnected) requestAnimationFrame(tick); else end();
    };
    requestAnimationFrame(tick);
  }

  // ---------- Hairline Loader (components/hairline-loader) ----------
  // A one-pixel rule across the middle of the screen like a measuring scale, the percentage riding its tip and a tick
  // every ten percent inking in as it passes. When loading finishes the scale fades and the sheet parts along the rule.
  // The overlay element ships in the page (so it covers the first paint); this drives it from the app's real start-up.
  // The progress follows a simulated load curve but is held back by the real steps, so it never runs ahead of them.
  function loader(root, { minTime = 0.9, revealS = 1.3 } = {}) {
    if (!root) return { step() {}, done() {} };
    const still = reduced(), TICKS = 11, INSET = 6;
    root.innerHTML = `<div class="okl-half okl-top"></div><div class="okl-half okl-bottom"></div><div class="okl-scale" aria-hidden="true"><div class="okl-line okl-track"></div><div class="okl-line okl-rule"></div>`
      + Array.from({ length: TICKS }, (_, k) => `<div class="okl-tick${k % 5 ? '' : ' major'}"><i></i><span>${k * 10}</span></div>`).join('')
      + `<div class="okl-count"><span class="okl-num">0</span><span class="okl-pct">%</span></div></div>`;
    root.classList.add('okl-live');
    const q = s => root.querySelector(s), top = q('.okl-top'), bottom = q('.okl-bottom'), scale = q('.okl-scale'), rule = q('.okl-rule'), count = q('.okl-count'), num = q('.okl-num');
    const ticks = [...root.querySelectorAll('.okl-tick')];
    ticks.forEach((tk, k) => { tk.style.left = `${INSET + (k * (100 - 2 * INSET)) / (TICKS - 1)}cqw`; });
    // Simulated load: seeded chunks landing at uneven times, exactly 1 at loadS.
    let seed = 7;
    const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let x = seed; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    const loadS = still ? 0.4 : Math.max(0.5, minTime), kk = Math.min(1, loadS / 4.4), chunks = [];
    let total = 0;
    for (let i = 0; i < 7; i++) { const sz = 0.4 + rnd() * 1.2; chunks.push({ size: sz, start: rnd() * 0.78 * loadS, len: (0.25 + rnd() * 0.9) * kk }); total += sz; }
    chunks.push({ size: total * 0.12, start: loadS - 0.45 * kk, len: 0.45 * kk }); total *= 1.12;
    const curve = t => { if (t >= loadS) return 1; let p = 0; for (const c of chunks) { const x = clamp((t - c.start) / Math.max(1e-3, c.len), 0, 1); p += c.size * x * x * (3 - 2 * x); } return Math.min(0.999, p / total); };
    const seg = (x, a, b) => clamp((x - a) / Math.max(1e-6, b - a), 0, 1);
    const outCubic = x => 1 - Math.pow(1 - x, 3), inOutQuart = x => (x < 0.5 ? 8 * x ** 4 : 1 - Math.pow(-2 * x + 2, 4) / 2);
    const reveal = still ? 0.4 : revealS;
    let real = 0.1, t = 0, last = -1, progress = 0, revealAt = -1;
    const frame = now => {
      const dt = last < 0 ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now; t += dt;
      if (revealAt < 0) {
        const target = Math.min(curve(t), real);
        progress = target >= 1 ? 1 : Math.min(target, progress + dt * 1.5);
        if (progress >= 1 && t >= loadS) revealAt = t;
      }
      const rv = revealAt < 0 ? 0 : clamp((t - revealAt) / reveal, 0, 1);
      scale.style.opacity = String(outCubic(seg(t, 0.05, 0.5)) * (1 - seg(rv, 0, 0.18)));
      rule.style.transform = `scaleX(${progress})`;
      count.style.transform = `translateX(calc(${progress * (100 - 2 * INSET)}cqw - ${progress * 100}%))`;
      const digits = String(Math.round(progress * 100));
      if (num.textContent !== digits) num.textContent = digits;
      ticks.forEach((tk, k) => { tk.style.opacity = String(0.25 + 0.75 * seg(progress, k / (TICKS - 1) - 0.02, k / (TICKS - 1))); });
      const part = inOutQuart(seg(rv, 0.1, 1));
      top.style.transform = `translateY(${-100 * part}%)`;
      bottom.style.transform = `translateY(${100 * part}%)`;
      if (rv >= 1) { root.classList.add('okl-gone'); setTimeout(() => root.remove(), 400); return; }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    // The app reports its real progress: step(0..1) as start-up moves on, done() once the first screen is drawn.
    return { step: p => { real = Math.max(real, Math.min(0.95, p)); }, done: () => { real = 1; } };
  }

  // ---------- The Holo Flip Badge's own artwork and emblem ----------
  // Its default picture (a wisp of light drifting over a ridge under an aurora) and the set emblem on its back, recoloured.
  const STARS = (() => { let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; return Array.from({ length: 46 }, () => ({ x: rnd() * 236, y: rnd() * 110, r: 0.3 + rnd() * 0.8, o: 0.3 + rnd() * 0.6 })); })();
  let artN = 0;
  function cardArt({ top = '#2b0610', bottom = '#9e1230', ribbon = ['#ff9a6b', '#ff4d6d', '#ffc2d1'], ridge = ['#4a0a17', '#22040b'], glowTint = '#ffd6de' } = {}) {
    const id = 'oka' + (++artN);
    return `<svg class="okb-art-svg" viewBox="0 0 236 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>`
      + `<linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`
      + `<linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${ribbon[0]}" stop-opacity="0"/><stop offset=".25" stop-color="${ribbon[0]}"/><stop offset=".6" stop-color="${ribbon[1]}"/><stop offset="1" stop-color="${ribbon[2]}" stop-opacity="0"/></linearGradient>`
      + `<radialGradient id="${id}g"><stop offset="0" stop-color="#fff"/><stop offset=".22" stop-color="${glowTint}" stop-opacity=".9"/><stop offset=".55" stop-color="${ribbon[1]}" stop-opacity=".28"/><stop offset="1" stop-color="${ribbon[1]}" stop-opacity="0"/></radialGradient>`
      + `<linearGradient id="${id}t" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="${ribbon[1]}" stop-opacity="0"/></linearGradient>`
      + `<filter id="${id}b" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="5"/></filter></defs>`
      + `<rect width="236" height="170" fill="url(#${id}s)"/>${STARS.map(s => `<circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${s.r.toFixed(2)}" fill="#fff" opacity="${s.o.toFixed(2)}"/>`).join('')}`
      + `<g filter="url(#${id}b)"><path d="M-10 62 C 40 18, 92 72, 140 34 S 220 26, 250 46" stroke="url(#${id}a)" stroke-width="20" fill="none" opacity=".6"/><path d="M-10 88 C 52 52, 112 96, 172 62 S 232 66, 250 76" stroke="url(#${id}a)" stroke-width="12" fill="none" opacity=".4"/></g>`
      + `<path d="M0 130 L28 108 L52 122 L84 94 L112 118 L140 100 L170 124 L198 104 L236 126 L236 170 L0 170 Z" fill="${ridge[0]}"/><path d="M0 146 L36 128 L66 142 L104 120 L138 140 L176 126 L210 144 L236 134 L236 170 L0 170 Z" fill="${ridge[1]}"/>`
      + `<path d="M152 72 C 128 86, 104 78, 74 100" stroke="url(#${id}t)" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M152 72 C 132 94, 112 92, 92 112" stroke="url(#${id}t)" stroke-width="1.4" fill="none" stroke-linecap="round" opacity=".7"/>`
      + `<circle cx="152" cy="72" r="34" fill="url(#${id}g)"/><circle cx="152" cy="72" r="4.5" fill="#fff"/>`
      + `<path d="M184 52 l1.2 3.3 3.3 1.2 -3.3 1.2 -1.2 3.3 -1.2 -3.3 -3.3 -1.2 3.3 -1.2 Z" fill="#fff" opacity=".85"/><path d="M120 46 l.8 2.2 2.2 .8 -2.2 .8 -.8 2.2 -.8 -2.2 -2.2 -.8 2.2 -.8 Z" fill="#fff" opacity=".6"/></svg>`;
  }

  // ---------- Wake Slider (as a meter) ----------
  // Each bar holds a little energy. When the fill passes a bar, that bar takes energy from the sweep's speed; every
  // frame all of it decays at the same rate, so the bars passed longest ago have fallen furthest. Nothing draws the wake.
  const RISE = 1.6, PITCH = 6;
  function wake(el, value, { max = 100, bars = 28, tone = '', label = '', animate = true, duration = 750, delay = 200 } = {}) {
    const v = clamp(Number(value) || 0, 0, max), n = Math.round(clamp(bars, 8, 64));
    const lit = v > 0 ? Math.round((v / max) * (n - 1)) : -1;
    el.classList.add('ok-wake');
    if (tone) el.classList.add('ok-' + tone);
    el.setAttribute('role', 'meter');
    el.setAttribute('aria-valuemin', '0'); el.setAttribute('aria-valuemax', String(max)); el.setAttribute('aria-valuenow', String(v));
    if (label) el.setAttribute('aria-label', label);
    el.innerHTML = '<i></i>'.repeat(n);
    const barEls = [...el.children];
    const fill = upTo => barEls.forEach((b, i) => b.classList.toggle('on', i <= upTo));
    if (!animate || reduced() || lit < 0) { fill(lit); return; }
    fill(-1);
    const energy = new Float32Array(n);
    let at = -1, t0 = 0, prev = 0;
    const tick = now => {
      if (!el.isConnected) return;
      if (!t0) { t0 = now + delay; prev = now; }
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const p = clamp((now - t0) / duration, 0, 1), eased = 1 - Math.pow(1 - p, 3);
      const next = Math.round(eased * lit);
      if (next > at && now >= t0) {
        const speed = ((next - at) * PITCH) / Math.max(dt, 1 / 120);          // px per second
        const push = 1 - Math.exp(-speed / 900);
        for (let i = at + 1; i <= next; i++) energy[i] = Math.max(energy[i], push);
        at = next;
        fill(at);
      }
      let alive = p < 1;
      const fall = Math.exp(-dt * 6.5);
      for (let i = 0; i < n; i++) {
        energy[i] *= fall;
        if (energy[i] < 0.002) energy[i] = 0; else alive = true;
        barEls[i].style.transform = energy[i] ? `scaleY(${(1 + energy[i] * RISE).toFixed(3)})` : '';
      }
      if (alive) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ---------- Holo Flip Badge ----------
  const CARD_W = 260, CARD_H = 364, TAU = Math.PI * 2;
  const TUNING = {
    hover: 50, autoPlay: false, cycleMs: 6000, holdMs: 1600, flipStiffness: 60, flipDamping: 16, swingStiffness: 48, swingDamping: 20,
    swingKick: 70, idleSway: 25, restAngle: 1, tiltMax: 12, tiltStiffness: 170, tiltDamping: 22, perspective: 1000, sheenOpacity: 45,
    glare: 35, lineY: 7, lineWidth: 70, lineSag: 12, stringLength: 40
  };
  const STAR = 'M6 0.8 L7.5 4.2 L11.2 4.6 L8.4 7.1 L9.2 10.8 L6 8.9 L2.8 10.8 L3.6 7.1 L0.8 4.6 L4.5 4.2 Z';
  const GLYPH = '<svg class="okb-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 L22 12 L12 22 L2 12 Z" fill="none"/><path class="solid" d="M12 6.5 L13.3 10.7 L17.5 12 L13.3 13.3 L12 17.5 L10.7 13.3 L6.5 12 L10.7 10.7 Z"/></svg>';
  // The set emblem on the card's back: a ringed dial around a diamond and a four-point star.
  const EMBLEM = `<svg class="okb-rings" viewBox="-50 -50 100 100" aria-hidden="true"><circle r="46" fill="none"/><circle r="40" fill="none"/>${Array.from({ length: 36 }, (_, i) => `<line x1="0" y1="${i % 3 ? -44 : -46}" x2="0" y2="-40" transform="rotate(${i * 10})"/>`).join('')}`
    + '<path class="okb-diamond" d="M0 -32 L32 0 L0 32 L-32 0 Z" fill="none"/><path class="okb-diamond inner" d="M0 -24 L24 0 L0 24 L-24 0 Z" fill="none"/><path class="okb-star" d="M0 -18 L4.2 -4.2 L18 0 L4.2 4.2 L0 18 L-4.2 4.2 L-18 0 L-4.2 -4.2 Z"/></svg>';

  /** options: { name, type, pips: [0..1 × up to 6], stats: [{ label, value 0..100 }], number, note, art (HTML),
   *            back: { setName, edition, rarityLabel, flavour, number, numberLabel, emblem (HTML) }, size (% of the room), swing, speed, label } */
  function badge(root, o = {}) {
    const a = { ...TUNING, ...(o.tuning || {}) };
    const back = o.back || {};
    const stats = (o.stats || []).slice(0, 6).map(s => ({ label: String(s.label ?? ''), value: Math.round(clamp(Number(s.value) || 0, 0, 100)) }));
    const rowGap = stats.length > 4 ? 11.5 : stats.length > 3 ? 17 : 20;
    root.classList.add('okb');
    root.setAttribute('role', 'button');
    root.setAttribute('tabindex', '0');
    root.setAttribute('aria-label', o.label || `${o.name || 'Card'}. Press to flip the card.`);
    root.innerHTML = `
      <svg class="okb-wire" aria-hidden="true"><path fill="none"/><circle r="2.5"/><circle r="2.5"/><circle r="3.2"/></svg>
      <div class="okb-swing" aria-hidden="true"><div class="okb-string"></div><div class="okb-holder"><div class="okb-card">
        <div class="okb-face okb-front">
          <div class="okb-keyline"></div>
          <div class="okb-name">${escape(o.name)}</div>
          <div class="okb-pips">${(o.pips || []).slice(0, 6).map(p => `<svg viewBox="0 0 12 12"><path class="p${Math.round((Number(p) || 0) * 2)}" d="${STAR}"/></svg>`).join('')}</div>
          <div class="okb-art">${o.art ?? cardArt()}</div>
          <div class="okb-type"><span>${escape(o.type)}</span>${GLYPH}</div>
          ${stats.map(s => `<div class="okb-stat"><span class="okb-stat-l">${escape(s.label)}</span><span class="okb-bar"><i></i></span><span class="okb-stat-v">${s.value}</span></div>`).join('')}
          <div class="okb-rule"></div>
          <div class="okb-num">${escape(o.number)}</div>
          <div class="okb-note">${escape(o.note)}</div>
          <div class="okb-sheen"></div><div class="okb-glare"></div>
        </div>
        <div class="okb-face okb-back">
          <div class="okb-holo"></div><div class="okb-wash"></div>
          <div class="okb-lattice"><svg><path fill="none"/></svg></div>
          <div class="okb-keyline"></div>
          <div class="okb-set">${escape(back.setName)}</div><div class="okb-edition">${escape(back.edition)}</div>
          <div class="okb-emblem">${back.emblem || EMBLEM}</div>
          ${back.rarityLabel ? `<div class="okb-rarity">✦ ${escape(back.rarityLabel)} ✦</div>` : ''}
          <div class="okb-flavour">${escape(back.flavour)}</div>
          <div class="okb-rule okb-rule-back"></div>
          <div class="okb-bignum">${escape(back.number)}</div><div class="okb-numlabel">${escape(back.numberLabel)}</div>
          <div class="okb-glare okb-glare-back"></div>
        </div>
        <div class="okb-clip"><i></i></div><div class="okb-clip okb-clip-back"><i></i></div>
      </div></div></div>`;
    const $ = s => root.querySelector(s);
    const wire = $('.okb-wire'), [cord, pinL, pinR, bead] = wire.children;
    const swingEl = $('.okb-swing'), stringEl = $('.okb-string'), holder = $('.okb-holder'), card = $('.okb-card');
    const sheen = $('.okb-sheen'), glareFront = $('.okb-glare'), holo = $('.okb-holo'), glareBack = $('.okb-glare-back');
    const fills = [...root.querySelectorAll('.okb-bar i')];
    root.querySelectorAll('.okb-stat').forEach((row, i) => { row.style.top = `calc(var(--u) * ${252 + i * rowGap})`; });
    fills.forEach((f, i) => { f.style.width = stats[i].value + '%'; });

    // Layout in design units: the card takes `size`% of the room under the wire, string included, so it never hangs out.
    const L = { left: 0, top: 0, w: 0, h: 0 };
    const layout = () => {
      const w = root.clientWidth, h = root.clientHeight;
      if (!(w > 0 && h > 0)) return;
      const cx = w / 2, lineY = (h * a.lineY) / 100, beadY = lineY + a.lineSag;
      const room = Math.max(0.1, Math.min((h * 0.97 - beadY) / (a.stringLength + 6 + CARD_H), (w * 0.92) / CARD_W));
      const k = room * clamp(o.size ?? 100, 20, 100) / 100;
      const Wc = Math.round(k * CARD_W), Hc = Math.round(k * CARD_H), cardOffset = k * a.stringLength + k * 6, half = (w * a.lineWidth) / 200;
      root.style.setProperty('--u', k.toFixed(4) + 'px');
      wire.setAttribute('viewBox', `0 0 ${w} ${h}`); wire.setAttribute('width', w); wire.setAttribute('height', h);
      cord.setAttribute('d', `M ${cx - half} ${lineY} Q ${cx} ${lineY + 2 * a.lineSag} ${cx + half} ${lineY}`);
      pinL.setAttribute('cx', cx - half); pinL.setAttribute('cy', lineY);
      pinR.setAttribute('cx', cx + half); pinR.setAttribute('cy', lineY);
      bead.setAttribute('cx', cx); bead.setAttribute('cy', beadY);
      swingEl.style.left = cx + 'px'; swingEl.style.top = beadY + 'px';
      stringEl.style.height = cardOffset + k * 30 + 'px';
      Object.assign(holder.style, { left: -Wc / 2 + 'px', top: cardOffset + 'px', width: Wc + 'px', height: Hc + 'px', perspective: a.perspective + 'px' });
      Object.assign(L, { left: cx - Wc / 2, top: beadY + cardOffset, w: Wc, h: Hc });
      // The back's fine diagonal lattice, both ways, inside the keyline: whole lines in one path.
      const inset = Math.round(k * 6), lw = Wc - 2 * inset, lh = Hc - 2 * inset, step = Math.max(4, k * 12) * Math.SQRT2;
      let d = '';
      for (let c = step / 2; c < lw + lh; c += step) d += `M${c.toFixed(1)} 0L${(c - lh).toFixed(1)} ${lh}M${(lw - c).toFixed(1)} 0L${(lw - c + lh).toFixed(1)} ${lh}`;
      const lattice = $('.okb-lattice svg');
      lattice.setAttribute('viewBox', `0 0 ${lw} ${lh}`); lattice.firstElementChild.setAttribute('d', d);
    };
    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(root);

    const st = { flip: 0, flipV: 0, flipT: 0, sw: a.restAngle, swV: 0, tx: 0, txV: 0, ty: 0, tyV: 0, over: 0, autoT: 0, idleT: 0, wasAuto: false, wasOver: false, front: true, last: -1, cursor: '' };
    const ptr = { x: -9999, y: -9999, vx: 0, inside: false, down: false, lastMove: -1e9 };
    const swingAmt = () => Math.max(0, o.swing ?? 50) / 50;
    const inCard = (x, y, pad = 0) => x >= L.left - pad && x <= L.left + L.w + pad && y >= L.top - pad && y <= L.top + L.h + pad;
    const showingBack = () => Math.round(st.flipT / 180) % 2 !== 0;
    // The stat bars fill again each time the front turns back into view.
    const replayStats = () => fills.forEach((f, i) => {
      f.style.transition = 'none'; f.style.transform = 'scaleX(0)';
      void f.offsetWidth;
      f.style.transition = `transform 900ms cubic-bezier(0.2, 0.8, 0.2, 1) ${120 + i * 90}ms`; f.style.transform = '';
    });
    const flip = sign => {
      st.flipT += 180 * sign;
      st.swV += a.swingKick * swingAmt() * sign;
      if (reduced()) { st.flip = st.flipT; st.flipV = 0; }
    };
    const local = e => { const r = root.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const onMove = e => { const p = local(e); ptr.vx = p.x - ptr.x; ptr.x = p.x; ptr.y = p.y; ptr.inside = true; ptr.lastMove = performance.now(); };
    // Pressing one side pushes that edge away, so the card turns toward the other side.
    const onDown = e => { onMove(e); ptr.down = true; if (inCard(ptr.x, ptr.y)) flip(ptr.x >= L.left + L.w / 2 ? 1 : -1); };
    const onLeave = () => { ptr.inside = false; ptr.down = false; };
    const onUp = () => { ptr.down = false; };
    const onKey = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(1); } };
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerdown', onDown);
    root.addEventListener('pointerleave', onLeave);
    root.addEventListener('keydown', onKey);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    let raf = 0, visible = true;
    const stop = () => {
      cancelAnimationFrame(raf); raf = 0; ro.disconnect(); io.disconnect();
      window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
    };
    const tick = now => {
      if (!root.isConnected) { stop(); return; }
      if (!visible) { raf = 0; return; }
      raf = requestAnimationFrame(tick);
      let dt = st.last < 0 ? 0 : (now - st.last) / 1000;
      st.last = now;
      dt = clamp(dt, 0, 1 / 20);
      const sdt = dt * Math.max(0, o.speed ?? 50) / 50, hov = Math.max(0, a.hover) / 50, swAmt = swingAmt(), still = reduced();
      const ccx = L.left + L.w / 2, ccy = L.top + L.h / 2;
      st.idleT += sdt;
      const overCard = ptr.inside && inCard(ptr.x, ptr.y, L.w * 0.04);
      const active = ptr.inside && (now - ptr.lastMove < 2500 || overCard || ptr.down);
      const auto = !active && a.autoPlay;
      let overT = 0, u = 0, v = 0;
      if (auto) {
        if (!st.wasAuto) st.autoT = 0;
        const hold = Math.max(0.2, a.holdMs / 1000), e1 = 1.0, e2 = e1 + 0.7 + hold, T = Math.max(a.cycleMs / 1000, e2 + 1.4);
        let before = st.autoT;
        st.autoT += sdt;
        if (st.autoT >= T) { st.autoT -= T; before -= T; }
        const cross = t => before < t && st.autoT >= t;
        if (cross(e1) && !showingBack()) { st.swV += a.swingKick * swAmt; st.flipT += 180; }
        if (cross(e2) && showingBack()) { st.swV -= a.swingKick * swAmt; st.flipT -= 180; }
        const s0 = e1 + 0.45, s1 = e2 - 0.05;
        if (st.autoT > s0 && st.autoT < s1) { const f = (st.autoT - s0) / (s1 - s0); overT = Math.sin(Math.PI * f); u = -0.7 + 1.4 * f; v = -0.3 + 0.4 * Math.sin(Math.PI * f); }
      } else if (active && overCard) {
        overT = 1;
        u = clamp((ptr.x - ccx) / (L.w / 2), -1, 1);
        v = clamp((ptr.y - ccy) / (L.h / 2), -1, 1);
        if (!st.wasOver) st.swV += a.swingKick * 0.4 * hov * swAmt * (ptr.vx !== 0 ? Math.sign(ptr.vx) : Math.sign(u) || 1);
      }
      st.wasAuto = auto;
      st.wasOver = overT > 0.5;
      overT *= Math.min(1, hov);
      // Idle sway: never quite still, never a short repeat.
      const idle = Math.max(0, a.idleSway) / 10, t = st.idleT;
      const swayT = a.restAngle + idle * swAmt * (0.65 * Math.sin((t * TAU) / 3.3) + 0.35 * Math.sin((t * TAU) / 5.1 + 1.3));
      const tyT = idle * 1.6 * Math.sin((t * TAU) / 4.3 + 0.7) + u * a.tiltMax * hov * overT;
      const txT = idle * 0.5 * Math.sin((t * TAU) / 3.7 + 2.1) - v * a.tiltMax * hov * overT;
      // Same-way taps keep adding turns; drop whole turns so the angle stays small.
      const wrap = Math.round(st.flipT / 360) * 360;
      if (wrap) { st.flipT -= wrap; st.flip -= wrap; }
      if (still) {
        st.flip = st.flipT; st.flipV = 0; st.sw = a.restAngle; st.swV = 0; st.tx = 0; st.ty = 0;
        st.over += (overT - st.over) * (1 - Math.exp(-dt * 8));
      } else {
        const n = Math.max(1, Math.ceil(sdt / (1 / 240))), h = sdt / n, sc = a.swingDamping / 10;
        for (let i = 0; i < n; i++) {
          st.flipV += (-a.flipStiffness * (st.flip - st.flipT) - a.flipDamping * st.flipV) * h; st.flip += st.flipV * h;
          st.swV += (-a.swingStiffness * (st.sw - swayT) - sc * st.swV) * h; st.sw += st.swV * h;
          st.txV += (-a.tiltStiffness * (st.tx - txT) - a.tiltDamping * st.txV) * h; st.tx += st.txV * h;
          st.tyV += (-a.tiltStiffness * (st.ty - tyT) - a.tiltDamping * st.tyV) * h; st.ty += st.tyV * h;
        }
        st.over += (overT - st.over) * (1 - Math.exp(-sdt * 8));
      }
      const front = Math.cos(((st.flip + st.ty) * Math.PI) / 180) > 0;
      if (front && !st.front && !still) replayStats();
      st.front = front;
      swingEl.style.transform = `rotate(${st.sw.toFixed(3)}deg)`;
      card.style.transform = `rotateX(${st.tx.toFixed(3)}deg) rotateY(${(st.flip + st.ty).toFixed(3)}deg)`;
      const nu = a.tiltMax > 0 ? st.ty / a.tiltMax : 0, nv = a.tiltMax > 0 ? st.tx / a.tiltMax : 0, fs = Math.sin((st.flip * Math.PI) / 180);
      const drift = 10 * Math.sin(t * 0.9) + 6 * Math.sin(t * 0.53 + 1.1);
      const pos = clamp(50 + nu * 35 + fs * 30 + drift, 0, 100), posY = clamp(50 - nv * 25 + drift * 0.5, 0, 100), gpos = clamp(50 + nu * 45 + fs * 40, 0, 100);
      sheen.style.opacity = String((st.over * a.sheenOpacity) / 100); sheen.style.backgroundPosition = `${pos}% ${posY}%`;
      glareFront.style.opacity = String((st.over * a.glare) / 100); glareFront.style.backgroundPosition = `${gpos}% ${posY}%`;
      holo.style.backgroundPosition = `${pos}% ${posY}%`;
      glareBack.style.opacity = String(((0.35 + 0.65 * st.over) * a.glare) / 100); glareBack.style.backgroundPosition = `${100 - gpos}% ${posY}%`;
      const cur = ptr.inside && inCard(ptr.x, ptr.y) ? 'pointer' : 'default';
      if (cur !== st.cursor) { st.cursor = cur; root.style.cursor = cur; }
    };
    // Off screen the loop stops; coming back on screen starts it again.
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) { st.last = -1; raf = requestAnimationFrame(tick); } });
    io.observe(root);
    raf = requestAnimationFrame(tick);
    return { flip: () => flip(1), destroy: stop };
  }

  // ---------- daisyUI Radial progress (ui/daisy.css) ----------
  // The ring reads --value (0..100). Set from script, since the app allows no inline styles; it fills from 0 once.
  function ring(el, value, animate = true) {
    const v = Math.round(clamp(Number(value) || 0, 0, 100));
    el.setAttribute('role', 'progressbar'); el.setAttribute('aria-valuenow', String(v)); el.setAttribute('aria-valuemin', '0'); el.setAttribute('aria-valuemax', '100');
    if (!animate || reduced()) { el.style.setProperty('--value', v); return; }
    el.style.setProperty('--value', 0);
    requestAnimationFrame(() => requestAnimationFrame(() => el.style.setProperty('--value', v)));
  }

  // ---------- Plinth Tally ----------
  // Numerals cut from thick slabs and stacked, each leaning so it shows the wall its neighbour hides, ray-marched as a true
  // extrusion in WebGL2 and turning toward the pointer. Each character is rasterised, made into a signed distance field on
  // the CPU (Felzenszwalb–Huttenlocher), and marched in the shader below, which is Originkit's own, unchanged.
  // Cells are smaller than the original's 640 px (cell option): these stand in small cards, not on a poster.
  const PT = { CELL_EM: 1.6, MAX_INK_EM: 1.3, FIT: 0.87, GAP: 0.012, ENTER: 1.5, BUDGET: 1.2e6, MAXG: 6 };
  const ptHex = (c, d) => { const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c || '').trim()); if (!m) return d; const h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1]; return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255); };
  function ptEdt1d(f, n, d, v, z) {
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < n; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
  }
  function ptEdt2d(seed, n) {
    const g = new Float64Array(n * n); for (let i = 0; i < n * n; i++) g[i] = seed[i] ? 0 : 1e20;
    const f = new Float64Array(n), d = new Float64Array(n), z = new Float64Array(n + 1), v = new Int32Array(n);
    for (let x = 0; x < n; x++) { for (let y = 0; y < n; y++) f[y] = g[y * n + x]; ptEdt1d(f, n, d, v, z); for (let y = 0; y < n; y++) g[y * n + x] = d[y]; }
    for (let y = 0; y < n; y++) { for (let x = 0; x < n; x++) f[x] = g[y * n + x]; ptEdt1d(f, n, d, v, z); for (let x = 0; x < n; x++) g[y * n + x] = d[x]; }
    return g;
  }
  function ptBlur(a, n, r) {
    const tmp = new Float32Array(n), k = 1 / (2 * r + 1);
    for (let pass = 0; pass < 2; pass++) for (let line = 0; line < n; line++) {
      const at = j => pass ? Math.min(n - 1, Math.max(0, j)) * n + line : line * n + Math.min(n - 1, Math.max(0, j));
      for (let j = 0; j < n; j++) { let s = 0; for (let o = -r; o <= r; o++) s += a[at(j + o)]; tmp[j] = s * k; }
      for (let j = 0; j < n; j++) a[at(j)] = tmp[j];
    }
  }
  function ptField(ch, font, CELL) {
    const FONT_PX = CELL / PT.CELL_EM, n = CELL * CELL;
    const cv = document.createElement('canvas'); cv.width = cv.height = CELL;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const setFont = px => { ctx.font = `${font.style || 'normal'} ${font.weight || 900} ${px}px ${font.family}`; };
    ctx.fillStyle = '#fff'; setFont(FONT_PX);
    let m = ctx.measureText(ch), w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    const fit = Math.min(1, PT.MAX_INK_EM * FONT_PX / Math.max(w, h, 1));
    if (fit < 1) { setFont(FONT_PX * fit); m = ctx.measureText(ch); w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight; h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent; }
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.fillText(ch, CELL / 2 - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, CELL / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    const px = ctx.getImageData(0, 0, CELL, CELL).data, a = new Float32Array(n), ins = new Uint8Array(n), out = new Uint8Array(n);
    for (let i = 0; i < n; i++) { a[i] = px[i * 4 + 3] / 255; ins[i] = a[i] >= 0.5 ? 1 : 0; out[i] = 1 - ins[i]; }
    const toIn = ptEdt2d(ins, CELL), toOut = ptEdt2d(out, CELL), sdf = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let d = ins[i] ? -(Math.sqrt(toOut[i]) - 0.5) : Math.sqrt(toIn[i]) - 0.5;
      if (a[i] > 0.02 && a[i] < 0.98) d = 0.5 - a[i];
      sdf[i] = d / FONT_PX;
    }
    ptBlur(sdf, CELL, Math.max(1, Math.round(CELL / 320)));
    return { sdf, accent: new Float32Array(n), inkW: w / FONT_PX, inkH: h / FONT_PX };
  }
  const m3mul = (a, b) => { const r = new Array(9).fill(0); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) r[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j]; return r; };
  const rotX = a => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];
  const rotY = a => [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
  const m3apply = (m, v) => [0, 1, 2].map(i => m[i * 3] * v[0] + m[i * 3 + 1] * v[1] + m[i * 3 + 2] * v[2]);
  const PT_VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;
  const PT_FRAG = `#version 300 es
precision highp float;
#define MAXG ${PT.MAXG}
uniform sampler2D uSdf;
uniform vec2 uRes;
uniform int uCount;
uniform mat3 uRot[MAXG];
uniform vec3 uPos[MAXG];
uniform vec2 uInk[MAXG];
uniform float uAlpha[MAXG];
uniform vec3 uFrom[MAXG];
uniform vec3 uTo[MAXG];
uniform vec3 uRim[MAXG];
uniform float uHalfD, uCellEm, uCells, uTexel, uTanF, uCamZ;
uniform vec3 uSheen, uHi, uAccent, uLight;
uniform float uSheenStart, uLine, uGrain, uGrainPx, uKey, uGloss;
out vec4 outColor;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec4 cell(int i, vec2 q) { vec2 uv = q / uCellEm + 0.5; uv.y = 1.0 - uv.y; uv.x = (uv.x + float(i)) / uCells; return texture(uSdf, uv); }
float sdf2(int i, vec2 q) {
  vec2 b = uInk[i] + 0.03; vec2 dq = abs(q) - b;
  float box = length(max(dq, 0.0)) + min(max(dq.x, dq.y), 0.0);
  if (box > 0.0) return box + 0.03;
  return cell(i, q).r;
}
vec2 grad2(int i, vec2 q) {
  float e = uTexel * 1.5;
  vec2 g = vec2(sdf2(i, q + vec2(e, 0.0)) - sdf2(i, q - vec2(e, 0.0)), sdf2(i, q + vec2(0.0, e)) - sdf2(i, q - vec2(0.0, e)));
  float l = length(g); return l > 1e-6 ? g / l : vec2(0.0, 1.0);
}
float sdGlyph(int i, vec3 p) { vec3 q = uRot[i] * (p - uPos[i]); vec2 w = vec2(sdf2(i, q.xy), abs(q.z) - uHalfD); return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)); }
float sdScene(vec3 p) { float d = 1e9; for (int i = 0; i < MAXG; i++) { if (i >= uCount) break; d = min(d, sdGlyph(i, p)); } return d; }
float shadow(vec3 p, vec3 l) {
  float r = 1.0, t = 0.02;
  for (int s = 0; s < 40; s++) { float d = sdScene(p + l * t); r = min(r, 10.0 * d / t); if (r < 0.01) return 0.0; t += clamp(d, 0.01, 0.2); if (t > 2.5) break; }
  return clamp(r, 0.0, 1.0);
}
float line(float x, float w, float px) { return 1.0 - smoothstep(w - px * 0.5, w + px * 0.5, x); }
void main() {
  vec2 frag = gl_FragCoord.xy;
  float grain = (hash(floor(frag / (uGrainPx * 1.5))) - 0.5) * uGrain;
  vec4 bg = vec4(vec3(step(0.0, grain)), 1.0) * abs(grain) * 0.035;
  vec2 uv = (frag - 0.5 * uRes) / uRes.y;
  vec3 ro = vec3(0.0, 0.0, uCamZ);
  vec3 rd = normalize(vec3(uv * 2.0 * uTanF, -1.0));
  float pxAng = 2.0 * uTanF / uRes.y;
  float tmin = 1e9, tmax = -1.0;
  for (int i = 0; i < MAXG; i++) {
    if (i >= uCount) break;
    vec3 o = uRot[i] * (ro - uPos[i]); vec3 d = uRot[i] * rd;
    vec3 b = vec3(uInk[i] + 0.04, uHalfD + 0.01); vec3 inv = 1.0 / d;
    vec3 t0 = (-b - o) * inv, t1 = (b - o) * inv; vec3 lo = min(t0, t1), hi = max(t0, t1);
    float a = max(max(lo.x, lo.y), lo.z), c = min(min(hi.x, hi.y), hi.z);
    if (c > max(a, 0.0)) { tmin = min(tmin, max(a, 0.0)); tmax = max(tmax, c); }
  }
  if (tmax < 0.0) { outColor = bg; return; }
  float t = tmin; int hit = -1;
  for (int s = 0; s < 200; s++) {
    vec3 p = ro + rd * t; float d = 1e9; int id = -1;
    for (int i = 0; i < MAXG; i++) { if (i >= uCount) break; float di = sdGlyph(i, p); if (di < d) { d = di; id = i; } }
    if (d < 0.35 * pxAng * t) { hit = id; break; }
    t += d * 0.9; if (t > tmax) break;
  }
  if (hit < 0) { outColor = bg; return; }
  int i = hit;
  vec3 p = ro + rd * t; vec3 q = uRot[i] * (p - uPos[i]);
  float d2 = sdf2(i, q.xy); float dz = abs(q.z) - uHalfD; float px = pxAng * t; float lw = uLine;
  mat3 toWorld = transpose(uRot[i]); vec3 V = -rd;
  float tx = clamp(q.x / (2.0 * uInk[i].x) + 0.5, 0.0, 1.0);
  float tg = clamp(tx + grain * 0.22, 0.0, 1.0);
  float ramp = clamp(tg / uSheenStart, 0.0, 1.0);
  vec3 paint = mix(uFrom[i], uTo[i], 1.0 - pow(1.0 - ramp, 1.4));
  paint = mix(paint, uSheen, smoothstep(uSheenStart, 1.0, tg));
  vec3 col;
  vec2 g = grad2(i, q.xy); vec2 tg2 = vec2(-g.y, g.x); vec3 nWall = toWorld * vec3(g, 0.0);
  if (dz > d2) {
    vec3 n = toWorld * vec3(0.0, 0.0, sign(q.z));
    float across = max(0.25, length(cross(nWall, rd)));
    float seen = smoothstep(-0.05, 0.1, dot(nWall, V));
    if (q.z > 0.0) {
      float ndl = max(dot(n, uLight), 0.0); vec3 h = normalize(uLight + V);
      col = paint * (0.96 + 0.35 * ndl) + uGloss * pow(max(dot(n, h), 0.0), 48.0);
      col = mix(col, uHi, line(-d2, lw / across, px) * seen);
    } else col = mix(vec3(0.0), uRim[i], line(-d2, lw / across, px));
  } else {
    float key = smoothstep(0.55, 0.9, dot(nWall, uLight)) * uKey;
    if (key > 0.0) key *= shadow(p + nWall * 0.012, uLight);
    col = paint * key;
    float cap = smoothstep(0.3, 0.7, cell(i, q.xy).g);
    vec3 edge = mix(uRim[i], uAccent, cap);
    float alongZ = max(0.25, length(cross(toWorld * vec3(0.0, 0.0, 1.0), rd)));
    float alongT = max(0.25, length(cross(toWorld * vec3(tg2, 0.0), rd)));
    float bend = dot(grad2(i, q.xy + tg2 * 0.01) - grad2(i, q.xy - tg2 * 0.01), tg2) / 0.02;
    float sil = (1.0 - smoothstep(0.05, 0.14, abs(dot(nWall, V)))) * smoothstep(0.3, 1.5, bend);
    col = mix(col, uRim[i], sil * (1.0 - cap));
    col = mix(col, edge, line(uHalfD - q.z, lw * 1.6 / alongZ, px));
    col = mix(col, uAccent, cap * line(q.z + uHalfD, lw * 1.3 / alongZ, px));
    vec2 tn = tg2 * lw * 1.3 / alongT;
    float c = dot(grad2(i, q.xy + tn), grad2(i, q.xy - tn));
    col = mix(col, edge, 1.0 - smoothstep(0.55, 0.85, c));
  }
  col += grain * 0.06;
  outColor = mix(bg, vec4(col, 1.0), uAlpha[i]);
}`;
  // glyphs: [{ character, from, to, rim, lean }]; stack 'row' | 'column'. Returns { destroy }. Falls back to the text when WebGL2 is missing.
  function tally(root, o = {}) {
    if (!root) return { destroy() {} };
    const glyphs = (o.glyphs || []).filter(g => String(g.character || '').trim()).slice(0, PT.MAXG);
    if (!glyphs.length) return { destroy() {} };
    const CELL = o.cell || 256, opt = { stack: 'row', spacing: 3, depth: 3, grain: 4, parallax: 6, drift: 3, smoothing: 5, scale: 100, fov: 16, lineWidth: 11, sheen: '#F8F6E6', sheenStart: 78, accent: '#FDBB03', keyLight: 100, gloss: 18, ...o };
    const label = o.label || glyphs.map(g => g.character).join('');
    root.classList.add('ok-tally'); root.textContent = '';
    const sr = document.createElement('span'); sr.className = 'ok-sr'; sr.textContent = label; root.append(sr);
    const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true'); root.append(canvas);
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
    const fallback = () => { canvas.remove(); const t = document.createElement('span'); t.className = 'ok-tally-text'; t.setAttribute('aria-hidden', 'true'); t.textContent = label; root.append(t); return { destroy() {} }; };
    if (!gl) return fallback();
    let u, tex;
    try {
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s) || 'shader'); return s; };
      const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, PT_VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, PT_FRAG)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog) || 'link');
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'aPos'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      u = {}; for (const n of ['uSdf', 'uRes', 'uCount', 'uRot', 'uPos', 'uInk', 'uAlpha', 'uFrom', 'uTo', 'uRim', 'uHalfD', 'uCellEm', 'uCells', 'uTexel', 'uTanF', 'uCamZ', 'uSheen', 'uHi', 'uAccent', 'uLight', 'uSheenStart', 'uLine', 'uGrain', 'uGrainPx', 'uKey', 'uGloss']) u[n] = gl.getUniformLocation(prog, n);
    } catch (err) { console.error('Plinth Tally:', err); return fallback(); }

    let fields = null, dead = false, raf = 0, last = -1, clock = 0, enterStart = -1, visible = true, dirty = true;
    const animateIn = o.animate !== false && !reduced();
    const font = { family: o.fontFamily || getComputedStyle(root).fontFamily || 'sans-serif', weight: o.fontWeight || 900 };
    const build = () => {
      if (dead) return;
      fields = glyphs.map(g => ptField(String(g.character).trim(), font, CELL));
      const n = fields.length, data = new Float32Array(CELL * n * CELL * 2);
      fields.forEach((f, k) => { for (let y = 0; y < CELL; y++) { let p = (y * CELL * n + k * CELL) * 2; for (let x = 0; x < CELL; x++, p += 2) { data[p] = f.sdf[y * CELL + x]; data[p + 1] = 0; } } });
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, CELL * n, CELL, 0, gl.RG, gl.FLOAT, data);
      dirty = true;
    };
    const spec = `900 ${Math.round(CELL / PT.CELL_EM)}px ${font.family}`;
    (document.fonts?.load ? document.fonts.load(spec, label).catch(() => {}) : Promise.resolve()).then(() => setTimeout(build, 0));

    const size = { w: 1, h: 1 };
    const measure = () => { size.w = root.clientWidth || 1; size.h = root.clientHeight || 1; dirty = true; };
    measure();
    const ro = new ResizeObserver(measure); ro.observe(root);
    const io = new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting); dirty = true; }); io.observe(root);
    const ptr = { tx: 0, ty: 0, x: 0, y: 0 };
    const onMove = e => { const r = root.getBoundingClientRect(); ptr.tx = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1); ptr.ty = clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1); };
    const onLeave = () => { ptr.tx = 0; ptr.ty = 0; };
    root.addEventListener('pointermove', onMove); root.addEventListener('pointerleave', onLeave);

    const frame = now => {
      if (!root.isConnected) { destroy(); return; }
      raf = requestAnimationFrame(frame);
      const dt = last < 0 ? 0 : Math.min(0.05, (now - last) / 1000); last = now;
      if (!visible || !fields) return;
      const still = reduced();
      const rate = 30 - clamp(opt.smoothing, 0, 10) / 10 * 28, k = 1 - Math.exp(-dt * rate);
      const settling = Math.abs(ptr.tx - ptr.x) + Math.abs(ptr.ty - ptr.y) > 1e-4;
      ptr.x += (ptr.tx - ptr.x) * k; ptr.y += (ptr.ty - ptr.y) * k;
      const driftAmt = still ? 0 : Math.max(0, opt.drift);
      clock += dt; if (enterStart < 0) enterStart = clock;
      const N = fields.length, stagger = 0.14, enterT = clock - enterStart - 0.15;
      const entering = animateIn && !still && enterT < PT.ENTER + stagger * (N - 1);
      if (!dirty && !settling && driftAmt === 0 && !entering) return;
      dirty = false;
      const dpr = window.devicePixelRatio || 1;
      const sc = Math.max(1, Math.min(dpr * 1.5, Math.sqrt(PT.BUDGET / (size.w * size.h))));
      const cw = Math.max(1, Math.round(size.w * sc)), ch = Math.max(1, Math.round(size.h * sc));
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      gl.viewport(0, 0, cw, ch);
      const halfD = (0.04 + clamp(opt.depth, 0, 10) * 0.05) / 2, spc = clamp(opt.spacing, 0, 10);
      const lean = fields.map((_, i) => clamp(glyphs[i].lean ?? (i % 2 ? 53 : -37), -85, 85) * Math.PI / 180);
      const hy = fields.map((f, i) => f.inkH / 2 * Math.cos(lean[i]) + halfD * Math.abs(Math.sin(lean[i])));
      const hx = fields.map(f => f.inkW / 2);
      const pos = [[0, 0, 0]];
      for (let i = 1; i < N; i++) {
        if (opt.stack === 'row') { pos.push([pos[i - 1][0] + (hx[i - 1] + hx[i]) * (0.75 + spc * 0.08), 0, 0]); continue; }
        const foot = m3apply(rotX(lean[i - 1]), [0, -fields[i - 1].inkH / 2, halfD]), top = m3apply(rotX(lean[i]), [0, fields[i].inkH / 2, halfD]);
        const n0 = m3apply(rotX(lean[i - 1]), [0, 0, 1]), n1 = m3apply(rotX(lean[i]), [0, 0, 1]), p = pos[i - 1];
        pos.push([0, p[1] + foot[1] - top[1] + (n1[1] - n0[1]) * PT.GAP - (spc - 3) * 0.05, p[2] + foot[2] - top[2] + (n1[2] - n0[2]) * PT.GAP]);
      }
      // In a row the slabs stand on one line, so a full stop sits at the foot of its figures rather than mid-height.
      if (opt.stack === 'row') { const tall = Math.max(...hy); pos.forEach((p, i) => { p[1] = hy[i] - tall; }); }
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      pos.forEach((p, i) => { x0 = Math.min(x0, p[0] - hx[i]); x1 = Math.max(x1, p[0] + hx[i]); y0 = Math.min(y0, p[1] - hy[i]); y1 = Math.max(y1, p[1] + hy[i]); });
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const fit = PT.FIT * clamp(opt.scale / 100, 0.1, 1.5), viewH = Math.max(y1 - y0, (x1 - x0) / (size.w / size.h)) / fit;
      const tanF = Math.tan(clamp(opt.fov, 2, 90) * Math.PI / 360), camZ = viewH / 2 / tanF;
      const par = clamp(opt.parallax, 0, 10);
      const yaw = ptr.x * par * 0.06 + Math.sin(clock * 0.35) * driftAmt * 0.016, pitch = ptr.y * par * 0.04 + Math.sin(clock * 0.27 + 1) * driftAmt * 0.009;
      const G = m3mul(rotY(yaw), rotX(pitch));
      const rot = [], P = [], ink = [], alpha = [], from = [], to = [], rim = [];
      for (let i = 0; i < N; i++) {
        let e = 1;
        if (animateIn && !still) { const x = (enterT - i * stagger) / PT.ENTER; e = x <= 0 ? 0 : x >= 1 ? 1 : 1 - (1 - x) ** 4; }
        const sg = lean[i] < 0 ? -1 : 1, ang = lean[i] + (sg * Math.PI / 2 - lean[i]) * (1 - e);
        const M = m3mul(G, rotX(ang)); rot.push(...M);
        P.push(...m3apply(G, [pos[i][0] - cx, pos[i][1] - cy - (1 - e) * 0.25, pos[i][2]]));
        ink.push(fields[i].inkW / 2, fields[i].inkH / 2); alpha.push(clamp(e * 2.5, 0, 1));
        const g = glyphs[i];
        from.push(...ptHex(g.from, [0.13, 0.11, 0.97])); to.push(...ptHex(g.to, [0.16, 0.55, 0.96])); rim.push(...ptHex(g.rim, [0.99, 0.19, 0]));
      }
      gl.uniform1i(u.uSdf, 0); gl.uniform2f(u.uRes, cw, ch); gl.uniform1i(u.uCount, N);
      gl.uniformMatrix3fv(u.uRot, false, new Float32Array(rot)); gl.uniform3fv(u.uPos, new Float32Array(P)); gl.uniform2fv(u.uInk, new Float32Array(ink));
      gl.uniform1fv(u.uAlpha, new Float32Array(alpha)); gl.uniform3fv(u.uFrom, new Float32Array(from)); gl.uniform3fv(u.uTo, new Float32Array(to)); gl.uniform3fv(u.uRim, new Float32Array(rim));
      gl.uniform1f(u.uHalfD, halfD); gl.uniform1f(u.uCellEm, PT.CELL_EM); gl.uniform1f(u.uCells, N); gl.uniform1f(u.uTexel, PT.CELL_EM / CELL);
      gl.uniform1f(u.uTanF, tanF); gl.uniform1f(u.uCamZ, camZ);
      gl.uniform3fv(u.uSheen, ptHex(opt.sheen, [0.97, 0.96, 0.9])); gl.uniform3fv(u.uHi, [1, 1, 1]); gl.uniform3fv(u.uAccent, ptHex(opt.accent, [1, 0.73, 0.01]));
      const ll = Math.hypot(1, 0.05, 0.12); gl.uniform3f(u.uLight, 1 / ll, 0.05 / ll, 0.12 / ll);
      gl.uniform1f(u.uSheenStart, clamp(opt.sheenStart / 100, 0.05, 0.99)); gl.uniform1f(u.uLine, Math.max(0, opt.lineWidth) / 2000);
      gl.uniform1f(u.uGrain, clamp(opt.grain, 0, 10) / 10); gl.uniform1f(u.uGrainPx, sc); gl.uniform1f(u.uKey, opt.keyLight / 100); gl.uniform1f(u.uGloss, opt.gloss / 100);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    raf = requestAnimationFrame(frame);
    function destroy() {
      if (dead) return; dead = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerleave', onLeave);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    return { destroy };
  }

  // ---------- Charcoal Shuttle ----------
  // A clear glass block, a faint dot grid showing through it, that glides and resizes under the chosen tab of a group.
  // The group keeps its own buttons (they stay real buttons); the block is one element behind them, moved with a transform.
  // A group that is drawn again (the pages redraw on every click) starts the block where it last stood, keyed by `key`,
  // so the glide still runs from the old tab to the new one. Tween fitted by Originkit: 0.24 s on cubic-bezier(.35,.8,.5,1).
  const shuttles = new Map();
  function shuttle(group, key) {
    if (!group || group.querySelector(':scope > .ok-shuttle-block')) return;
    const block = document.createElement('i'); block.className = 'ok-shuttle-block'; block.setAttribute('aria-hidden', 'true');
    group.classList.add('ok-shuttle'); group.prepend(block);
    const active = () => group.querySelector(':scope > .active, :scope > [aria-selected="true"]');
    const place = (el, glide) => {
      if (!el) { block.classList.remove('on'); return; }
      const box = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
      block.classList.toggle('glide', !!glide && !reduced());
      block.style.transform = `translate(${box.x}px, ${box.y}px)`; block.style.width = box.w + 'px'; block.style.height = box.h + 'px';
      block.classList.add('on');
      if (key) shuttles.set(key, box);
    };
    const was = key && shuttles.get(key), now = active();
    if (was && now && (was.x !== now.offsetLeft || was.w !== now.offsetWidth)) {
      block.style.transform = `translate(${was.x}px, ${was.y}px)`; block.style.width = was.w + 'px'; block.style.height = was.h + 'px'; block.classList.add('on');
      requestAnimationFrame(() => requestAnimationFrame(() => place(active(), true)));
    } else place(now, false);
    // A click inside the group moves the block at once, before the page redraws.
    group.addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (b && b.parentElement === group && !b.disabled) place(b, true); });
    const ro = new ResizeObserver(() => { if (!group.isConnected) { ro.disconnect(); return; } place(active(), false); });
    ro.observe(group);
  }

  // ---------- Dock ----------
  // A tab bar whose icons grow and lift by their distance from the pointer (a raised cosine over `spread` items, so it
  // reads as a sheet pushed up from underneath), with one label pill that slides to whichever item is under the pointer.
  // The bar reads the pointer, not the items: a finger sliding along the bar magnifies as it goes and chooses on lift.
  function dock(nav, o = {}) {
    if (!nav || nav.classList.contains('ok-dock')) return;
    const sel = o.item || 'button', magnify = o.magnify ?? 1.32, spread = o.spread ?? 2, lift = o.lift ?? 8;
    const items = () => [...nav.querySelectorAll(sel)];
    nav.classList.add('ok-dock');
    const tip = document.createElement('span'); tip.className = 'ok-dock-tip'; tip.setAttribute('aria-hidden', 'true');
    const word = document.createElement('span'); tip.append(word); nav.append(tip);
    let hover = null, down = false, chose = false, placed = false;
    const at = x => { let best = null, gap = Infinity; items().forEach((el, i) => { const b = el.getBoundingClientRect(), d = Math.abs(x - (b.left + b.width / 2)); if (d < gap) { gap = d; best = i; } }); return best; };
    const draw = () => {
      const still = reduced();
      items().forEach((el, i) => {
        const d = hover == null ? 99 : Math.abs(i - hover), f = d > spread ? 0 : (1 + Math.cos(Math.PI * d / (spread + 1))) / 2;
        const g = el.querySelector('svg'); if (!g) return;
        g.style.transform = still || !f ? '' : `translateY(${(-lift * f).toFixed(2)}px) scale(${(1 + (magnify - 1) * f).toFixed(3)})`;
      });
      const el = hover == null ? null : items()[hover];
      if (!el) { tip.classList.remove('on'); return; }
      word.textContent = el.getAttribute('aria-label') || el.textContent.trim();
      const w = Math.ceil(word.scrollWidth) + 20, nb = nav.getBoundingClientRect(), b = el.getBoundingClientRect();
      const x = clamp(b.left - nb.left + b.width / 2 - w / 2, 0, nb.width - w);
      tip.classList.toggle('glide', placed && !still);
      tip.style.width = w + 'px'; tip.style.transform = `translateX(${x}px)`;
      placed = true; tip.classList.add('on');
    };
    const to = i => { if (hover !== i) { hover = i; draw(); } };
    nav.addEventListener('pointerdown', e => { down = true; chose = false; to(at(e.clientX)); }, true);
    nav.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || down) to(at(e.clientX)); }, true);
    nav.addEventListener('pointerup', e => {
      if (down && e.pointerType !== 'mouse') { const i = at(e.clientX), el = i == null ? null : items()[i]; if (el && !el.contains(e.target)) { chose = true; el.click(); } }
      down = false; if (e.pointerType !== 'mouse') to(null);
    }, true);
    // A finger that chose on lift: the browser's own click goes to the item the touch started on, so it is dropped.
    nav.addEventListener('click', e => { if (chose && e.isTrusted) { chose = false; e.stopPropagation(); e.preventDefault(); } }, true);
    nav.addEventListener('pointercancel', () => { down = false; to(null); }, true);
    nav.addEventListener('pointerleave', () => { if (!down) to(null); });
    nav.addEventListener('focusin', e => { const i = items().indexOf(e.target.closest(sel)); if (i >= 0 && e.target.matches(':focus-visible')) to(i); });
    nav.addEventListener('focusout', () => to(null));
  }

  // ---------- Licorice Glide ----------
  // One tooltip for a whole toolbar. It slides to whichever button the pointer is on, its width easing to the new label
  // while the words scroll through it (a window onto every label laid end to end), instead of a native tooltip per button.
  // Fades in and out where it stands. Tween fitted by Originkit: 0.5 s on cubic-bezier(.11,.83,.4,1). Buttons opt in with a
  // title (or data-ok-tip); the title moves to aria-description so screen readers still read it and the browser's own
  // tooltip does not double up.
  function glideTips(bar) {
    if (!bar || bar.classList.contains('ok-glide')) return;
    const btns = [...bar.querySelectorAll('button[title], [data-ok-tip]')];
    if (!btns.length) return;
    bar.classList.add('ok-glide');
    const labels = btns.map(b => { const t = b.dataset.okTip || b.getAttribute('title'); if (b.hasAttribute('title')) { b.setAttribute('aria-description', t); b.removeAttribute('title'); } return t; });
    const tag = document.createElement('span'); tag.className = 'ok-glide-tag'; tag.setAttribute('aria-hidden', 'true');
    const strip = document.createElement('span'); strip.className = 'ok-glide-strip';
    labels.forEach(t => { const s = document.createElement('span'); s.textContent = t; strip.append(s); });
    tag.append(strip); bar.append(tag);
    let cur = -1, shown = false, timer = 0;
    const show = i => {
      const words = [...strip.children], w = words[i].offsetWidth, off = words.slice(0, i).reduce((s, x) => s + x.offsetWidth, 0);
      const bb = bar.getBoundingClientRect(), b = btns[i].getBoundingClientRect();
      const x = clamp(b.left - bb.left + b.width / 2 - w / 2, 0, Math.max(0, bb.width - w));
      tag.classList.toggle('glide', shown && cur >= 0 && !reduced());
      tag.style.top = (b.bottom - bb.top + 8) + 'px';
      tag.style.width = w + 'px'; tag.style.transform = `translateX(${x}px)`; strip.style.transform = `translateX(${-off}px)`;
      cur = i; shown = true; tag.classList.add('on');
    };
    const hide = () => { shown = false; tag.classList.remove('on'); };
    btns.forEach((b, i) => {
      b.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') show(i); });
      b.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { clearTimeout(timer); show(i); timer = setTimeout(hide, 1600); } });
      b.addEventListener('focus', () => { if (b.matches(':focus-visible')) show(i); });
      b.addEventListener('blur', hide);
    });
    bar.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') hide(); });
    btns.forEach(b => b.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch' && !btns.some(x => x.matches(':hover'))) setTimeout(() => { if (!btns.some(x => x.matches(':hover'))) hide(); }, 60); }));
  }

  // ---------- Status Dot Picker ----------
  // A status dot that grows into a pill of round status buttons on hover, focus or a tap, with one tooltip naming the
  // button under the pointer; a pick shrinks it back to a dot in the new colour (the page redraws it). The current status
  // stays where the dot was and the others arrive beside it, staggered and unblurring as they come.
  // host: data-ok-sdp="<current value>", data-ok-sdp-options='[{"value","label","color","icon"}]', and
  // data-ok-sdp-attrs='{"data-action":"…","data-id":"…"}' copied onto every button (each also gets data-status=value).
  const SDP_ICONS = {
    check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
    cross: '<path d="M7 7l10 10M17 7L7 17"/>',
    ban: '<circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/>'
  };
  function statusPicker(host) {
    if (!host || host.classList.contains('ok-sdp')) return;
    let opts = [], attrs = {};
    try { opts = JSON.parse(host.dataset.okSdpOptions || '[]'); attrs = JSON.parse(host.dataset.okSdpAttrs || '{}'); } catch { return; }
    const value = host.dataset.okSdp, curIdx = Math.max(0, opts.findIndex(x => x.value === value)), cur = opts[curIdx];
    const order = [cur, ...opts.filter((_, i) => i !== curIdx)];
    host.classList.add('ok-sdp'); host.setAttribute('role', 'group'); host.setAttribute('aria-label', `Status: ${cur.label}`);
    host.textContent = '';
    const pill = document.createElement('span'); pill.className = 'ok-sdp-pill';
    const tip = document.createElement('span'); tip.className = 'ok-sdp-tip'; tip.setAttribute('aria-hidden', 'true');
    order.forEach((x, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ok-sdp-btn' + (i ? '' : ' cur');
      for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v);
      b.dataset.status = x.value; b.setAttribute('aria-label', i ? x.label : `${x.label} (current)`); b.style.setProperty('--sdp', x.color); b.style.setProperty('--i', i);
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${SDP_ICONS[x.icon] || SDP_ICONS.check}</svg>`;
      if (!i) b.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); host.classList.toggle('open'); });
      b.addEventListener('pointerenter', () => name(x, b)); b.addEventListener('focus', () => { host.classList.add('open'); name(x, b); });
      pill.append(b);
    });
    const name = (x, b) => {
      tip.textContent = x.label;
      // Centred on its button, but never past the dot's left edge, so it stays on screen at a row's start.
      tip.style.transform = `translateX(${Math.max(0, b.offsetLeft + b.offsetWidth / 2 - tip.offsetWidth / 2)}px)`;
      tip.classList.add('on');
    };
    host.addEventListener('pointerleave', () => { tip.classList.remove('on'); setTimeout(() => { if (!host.matches(':hover')) host.classList.remove('open'); }, 350); });
    host.addEventListener('focusout', e => { if (!host.contains(e.relatedTarget)) { host.classList.remove('open'); tip.classList.remove('on'); } });
    host.append(pill, tip);
  }

  // ---------- Markup hook ----------
  function mount(scope = document) {
    scope.querySelectorAll('[data-ring]').forEach(el => { ring(el, el.dataset.ring, fresh(el.dataset.okKey)); el.removeAttribute('data-ring'); });
    scope.querySelectorAll('[data-ok-roll]').forEach(el => {
      const d = el.dataset, animate = fresh(d.okKey);
      // data-ok-glow: once the roll lands, the number turns into a Glow Number Echo (copies land on it only the first time).
      const onDone = d.okGlow === undefined ? null : () => glow(el, { landings: animate ? Number(d.okGlow) || 2 : 0 });
      roll(el, Number(d.okRoll), { from: d.okFrom === undefined || d.okFrom === '' ? 0 : Number(d.okFrom), decimals: Number(d.okDecimals) || 0, prefix: d.okPrefix || '', suffix: d.okSuffix || '', group: d.okGroup !== undefined, animate, onDone });
      el.removeAttribute('data-ok-roll');
    });
    scope.querySelectorAll('[data-ok-wake]').forEach(el => {
      const d = el.dataset;
      wake(el, Number(d.okWake), { max: Number(d.okMax) || 100, bars: Number(d.okBars) || 28, tone: d.okTone || '', label: d.okLabel || '', animate: fresh(d.okKey) });
      el.removeAttribute('data-ok-wake');
    });
    scope.querySelectorAll('[data-ok-shuttle]').forEach(el => { shuttle(el, el.dataset.okShuttle); el.removeAttribute('data-ok-shuttle'); });
  }

  // Tab groups that opt in get their shuttle as soon as they are drawn, whichever page draws them.
  const wire = () => document.querySelectorAll('[data-ok-shuttle]').forEach(el => { shuttle(el, el.dataset.okShuttle); el.removeAttribute('data-ok-shuttle'); });
  const wire2 = () => { document.querySelectorAll('[data-ok-glide]').forEach(el => { el.removeAttribute('data-ok-glide'); glideTips(el); }); document.querySelectorAll('[data-ok-sdp]:not(.ok-sdp)').forEach(statusPicker); };
  if (typeof MutationObserver !== 'undefined') {
    const start = () => { wire(); wire2(); new MutationObserver(() => { wire(); wire2(); }).observe(document.body, { childList: true, subtree: true }); };
    document.body ? start() : document.addEventListener('DOMContentLoaded', start);
  }

  return { roll, wake, badge, glow, confetti, loader, cardArt, ring, tally, shuttle, dock, glideTips, statusPicker, mount, reduced };
})();
