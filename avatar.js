// Employee avatars: a small character creator built on the Universal LPC art in vendor/lpc (see docs/THIRD_PARTY.md).
// An avatar is a flat object of short ids, for example {v:1,build:'female',skin:'olive',hair:'bob',hairColor:'ginger',top:'tshirt',topColor:'red'}.
// The art loads the first time an avatar is drawn, so people who never use avatars never pay for it.
(() => {
  const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  let ready = null, D = null; const imgs = [], cache = new Map();
  const load = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(Error('The avatar art could not be loaded.')); document.head.appendChild(s); });
  function ensure() {
    return ready ||= (async () => {
      await load('vendor/lpc/lpc-data.js'); await load('vendor/lpc/lpc-parts.js');
      D = window.LPC_DATA;
      await Promise.all(window.LPC_PARTS.map((u, i) => new Promise(r => { const im = new Image(); im.onload = () => { imgs[i] = im; r(); }; im.onerror = r; im.src = u; })));
    })().catch(e => { ready = null; throw e; });
  }

  // ---------- Item rules ----------
  const SLOTS = {
    head: { label: 'Head shape' }, face: { label: 'Expression' }, ears: { label: 'Ears', none: 'Default' }, nose: { label: 'Nose', none: 'Default' }, brows: { label: 'Eyebrows', none: 'None' },
    hair: { label: 'Hairstyle', none: 'Bald' }, beard: { label: 'Beard', none: 'Clean-shaven' }, stache: { label: 'Moustache', none: 'None' },
    top: { label: 'Top', color: 'topColor' }, vest: { label: 'Vest and overalls', none: 'None', color: 'vestColor' }, jacket: { label: 'Jacket', none: 'None', color: 'jacketColor' }, dress: { label: 'Dress', none: 'None', color: 'dressColor' }, apron: { label: 'Apron', none: 'None', color: 'apronColor' },
    neck: { label: 'Neckwear', none: 'None', color: 'neckColor' }, belt: { label: 'Belt', none: 'None', color: 'beltColor' }, legs: { label: 'Legs', color: 'legsColor' }, shoes: { label: 'Shoes', color: 'shoesColor' }, socks: { label: 'Socks', none: 'None', color: 'socksColor' },
    glasses: { label: 'Glasses and eyewear', none: 'None', color: 'glassesColor' }, hat: { label: 'Hat and headwear', none: 'None', color: 'hatColor' },
    wrists: { label: 'Cuffs', none: 'None', color: 'wristsColor' }, earrings: { label: 'Earrings', none: 'None', color: 'earringsColor' }, necklace: { label: 'Necklace', none: 'None', color: 'necklaceColor' }
  };
  const GROUPS = [['Body', ['build', 'skin']], ['Face', ['head', 'face', 'ears', 'eyes', 'nose', 'brows']], ['Hair', ['hair', 'hairColor', 'beard', 'stache']], ['Outfit', ['top', 'vest', 'jacket', 'dress', 'apron', 'neck', 'belt', 'legs', 'shoes', 'socks']], ['Extras', ['glasses', 'hat', 'earrings', 'necklace', 'wrists']]];
  const METAL = { gold: '#d9a520', silver: '#c4c8cc', bronze: '#a0642d' };
  const pick = (list, ...prefer) => prefer.find(p => list.includes(p)) || list[0];

  const items = slot => D.items[slot];
  const find = (slot, id) => items(slot).find(i => i.id === id);
  const layersOf = (slot, it, av) => {
    if (!it) return null;
    if (slot === 'face') { const kind = find('head', av.head)?.kind; return it.byKind[kind]?.[av.build] || null; }
    if (it.byHead) return it.byHead[av.head]?.[av.build] || null; // the baseball cap is drawn per head shape
    return it.layers[av.build] || null;
  };
  const available = (slot, av) => items(slot).filter(i => layersOf(slot, i, av));
  // A colour is a palette name from the original colour list ('olive', 'red') or a picked colour: 'x' plus six hex digits.
  const hasColor = (slot, it) => !!(it && SLOTS[slot]?.color && (it.tint || it.recolor?.includes('cloth')));
  const isHex = v => typeof v === 'string' && /^x[0-9a-f]{6}$/.test(v);
  const swatch = (mat, name) => { const p = D.palettes.list[mat]?.[name]; return p ? p[Math.min(p.length - 1, mat === 'eye' ? 1 : 3)] : METAL[name] || (D.palettes.list.cloth[name] || [])[3] || '#888888'; };
  const hexOf = (mat, v) => isHex(v) ? '#' + v.slice(1) : swatch(mat, v);
  const validColor = (mat, v) => isHex(v) || !!D.palettes.list[mat]?.[v] || (mat === 'cloth' && !!METAL[v]);

  function defaults(build = 'female') {
    const hairs = Object.keys(D.palettes.list.hair), cloth = Object.keys(D.palettes.list.cloth);
    const av = { v: 1, build, skin: 'light', eyes: 'brown', hairColor: pick(hairs, 'dark_brown', 'brunette', 'brown', 'chestnut'), topColor: pick(cloth, 'red'), legsColor: pick(cloth, 'black', 'charcoal'), shoesColor: pick(cloth, 'black', 'brown'), apronColor: 'black', hatColor: 'red', glassesColor: 'black', neckColor: 'black', dressColor: 'black', socksColor: 'white', vestColor: 'brown', jacketColor: 'black', beltColor: 'brown', wristsColor: 'white', earringsColor: 'gold', necklaceColor: 'gold' };
    av.head = build === 'male' ? 'human_male' : 'human_female'; av.face = 'neutral'; av.nose = ''; av.brows = 'thin'; av.hair = build === 'male' ? 'buzzcut' : 'bob';
    av.top = 'tshirt'; av.legs = 'pants'; av.shoes = 'basic_shoes'; return normalize(av);
  }
  // Fixes anything unknown or no longer available, so older avatars and edited files never break the picture.
  function normalize(src) {
    const av = { ...(src && typeof src === 'object' ? src : {}), v: 1 };
    if (!['male', 'female'].includes(av.build)) av.build = 'female';
    for (const m of [['skin', 'body'], ['eyes', 'eye'], ['hairColor', 'hair']]) if (!validColor(m[1], av[m[0]])) av[m[0]] = Object.keys(D.palettes.list[m[1]])[0];
    for (const slot of Object.keys(SLOTS)) {
      const ok = available(slot, av), cur = ok.find(i => i.id === av[slot]);
      av[slot] = cur ? cur.id : SLOTS[slot].none != null ? '' : (ok[0]?.id || '');
      const ck = SLOTS[slot].color; if (!ck) continue;
      if (hasColor(slot, cur) && !validColor('cloth', av[ck])) av[ck] = 'black';
    }
    return av;
  }

  // ---------- Drawing ----------
  const rgbKey = h => parseInt(h.slice(1), 16);
  const rgb = h => { const n = rgbKey(h); return [n >> 16, (n >> 8) & 255, n & 255]; };
  function materialColor(av, mat, slot) {
    if (mat === 'body') return av.skin; if (mat === 'eye') return av.eyes; if (mat === 'hair') return av.hairColor;
    return av[SLOTS[slot]?.color] || av.topColor; // cloth, and the tint used by pre-coloured items
  }
  // A shade ramp from dark to light with the chosen colour in the middle, as long as the art's own palette.
  function ramp(hex, n) {
    const c = rgb(hex), mid = Math.floor(n / 2), dark = [22, 10, 16], light = [255, 246, 236], mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
    return Array.from({ length: n }, (_, i) => '#' + (i === mid ? c : i < mid ? mix(c, dark, .8 * (mid - i) / mid) : mix(c, light, .75 * (i - mid) / (n - 1 - mid || 1))).map(v => v.toString(16).padStart(2, '0')).join(''));
  }
  const palFor = (mat, value, n) => {
    const m = mat === 'tint' ? 'cloth' : mat, list = D.palettes.list[m]?.[value];
    return isHex(value) || !list || list.length !== n || mat === 'tint' ? ramp(hexOf(m, value), n) : list;
  };
  // Pre-coloured parts have no palette to swap, so their distinct colours, dark to light, stand in for one.
  const tintCache = new Map();
  function tintBase(p) {
    let b = tintCache.get(p); if (b) return b;
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(imgs[p], 0, 0);
    const a = x.getImageData(0, 0, 128, 64).data, seen = new Set();
    for (let i = 0; i < a.length; i += 4) if (a[i + 3]) seen.add((a[i] << 16) | (a[i + 1] << 8) | a[i + 2]);
    b = [...seen].sort((m, n) => (.3 * (m >> 16) + .59 * ((m >> 8) & 255) + .11 * (m & 255)) - (.3 * (n >> 16) + .59 * ((n >> 8) & 255) + .11 * (n & 255))).map(n => '#' + n.toString(16).padStart(6, '0'));
    tintCache.set(p, b); return b;
  }
  function strip(p, mats, av, slot) {
    const vals = mats.map(m => materialColor(av, m === 'tint' ? 'cloth' : m, slot)), key = p + '|' + mats.map((m, i) => m + ':' + vals[i]).join('|');
    let c = cache.get(key); if (c) return c;
    if (cache.size > 800) cache.clear();
    c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const x = c.getContext('2d', { willReadFrequently: true }); if (imgs[p]) x.drawImage(imgs[p], 0, 0);
    if (mats.length) {
      const map = new Map();
      mats.forEach((m, k) => {
        const base = m === 'tint' ? tintBase(p) : D.palettes.base[m]; if (!base) return;
        const target = palFor(m, vals[k], base.length);
        for (let i = 0; i < Math.min(base.length, target.length); i++) if (!map.has(rgbKey(base[i]))) map.set(rgbKey(base[i]), rgb(target[i]));
      });
      if (map.size) {
        const d = x.getImageData(0, 0, 128, 64), a = d.data;
        for (let i = 0; i < a.length; i += 4) { if (!a[i + 3]) continue; const t = map.get((a[i] << 16) | (a[i + 1] << 8) | a[i + 2]); if (t) { a[i] = t[0]; a[i + 1] = t[1]; a[i + 2] = t[2]; } }
        x.putImageData(d, 0, 0);
      }
    }
    cache.set(key, c); return c;
  }
  function layers(av) {
    const out = [];
    for (const slot of ['body', 'head', 'face', 'ears', 'nose', 'brows', 'hair', 'beard', 'stache', 'top', 'vest', 'jacket', 'dress', 'apron', 'neck', 'belt', 'legs', 'shoes', 'socks', 'wrists', 'glasses', 'earrings', 'necklace', 'hat']) {
      if (slot === 'top' && av.dress) continue;
      const it = slot === 'body' ? items('body')[0] : find(slot, av[slot]), ls = layersOf(slot, it, av); if (!ls) continue;
      for (const l of ls) {
        if (l.p == null) continue;
        out.push({ z: l.z, p: l.p, mats: it.tint ? ['tint'] : (it.recolor || []), slot, n: out.length });
      }
    }
    return out.sort((a, b) => a.z - b.z || a.n - b.n);
  }
  const comp = document.createElement('canvas'); comp.width = comp.height = 64;
  const BUST = [16, 10, 32, 32]; // head and shoulders, drawn at 2x or 3x so the pixels stay sharp
  function draw(canvas, avatar, opts = {}) {
    const av = normalize(avatar), x = comp.getContext('2d'), frame = opts.frame ? 1 : 0;
    x.clearRect(0, 0, 64, 64);
    for (const l of layers(av)) x.drawImage(strip(l.p, l.mats, av, l.slot), frame * 64, 0, 64, 64, 0, 0, 64, 64);
    const g = canvas.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, canvas.width, canvas.height);
    if (opts.bust) g.drawImage(comp, ...BUST, 0, 0, canvas.width, canvas.height); else g.drawImage(comp, 0, 0, 64, 64, 0, 0, canvas.width, canvas.height);
  }
  // Fills every <canvas data-avatar='{...}'> inside root; falls back to initials if the art cannot load.
  async function hydrate(root = document) {
    const list = [...root.querySelectorAll('canvas[data-avatar]')]; if (!list.length) return;
    try { await ensure(); } catch { for (const c of list) c.replaceWith(document.createTextNode(c.dataset.initials || '')); return; }
    for (const c of list) { try { draw(c, JSON.parse(c.dataset.avatar), { bust: true }); } catch { c.replaceWith(document.createTextNode(c.dataset.initials || '')); } }
  }
  const tile = (e, size = 64) => e.avatar ? `<span class="avatar pix"><canvas width="${size}" height="${size}" data-avatar="${esc(JSON.stringify(e.avatar))}" data-initials="${esc((e.name || '').split(' ').slice(0, 2).map(x => x[0]).join(''))}" aria-hidden="true"></canvas></span>` : '';

  // ---------- The creator ----------
  function random(prev) {
    const R = a => a[Math.floor(Math.random() * a.length)], av = defaults(prev?.build || R(['male', 'female'])); av.build = R(['male', 'female']);
    const skin = Object.keys(D.palettes.list.body).slice(0, 7), hairs = Object.keys(D.palettes.list.hair), cloth = Object.keys(D.palettes.list.cloth), eyes = Object.keys(D.palettes.list.eye);
    av.skin = R(skin); av.eyes = R(eyes); av.hairColor = R(hairs);
    const heads = items('head').filter(h => h.kind === av.build || (av.build === 'male' && h.kind === 'elderly' && Math.random() < .15)); av.head = R(heads).id;
    for (const slot of ['face', 'nose', 'brows', 'hair', 'top', 'legs', 'shoes']) { const ok = available(slot, av); av[slot] = R(ok).id; }
    av.beard = av.build === 'male' && Math.random() < .3 ? R(available('beard', av)).id : ''; av.stache = av.build === 'male' && Math.random() < .2 ? R(available('stache', av)).id : '';
    av.dress = ''; av.apron = Math.random() < .3 ? R(available('apron', av)).id : ''; av.neck = Math.random() < .2 ? R(available('neck', av)).id : ''; av.socks = '';
    for (const [slot, chance] of [['glasses', .25], ['hat', .15], ['vest', .08], ['jacket', .08], ['belt', .15], ['ears', .06], ['earrings', .12], ['necklace', .1], ['wrists', .04]]) { const ok = available(slot, av); av[slot] = ok.length && Math.random() < chance ? R(ok).id : ''; }
    for (const slot of Object.keys(SLOTS)) { const ck = SLOTS[slot].color; if (ck) av[ck] = R(cloth); }
    return normalize(av);
  }

  // The crew look from the Five Guys uniform photos: red tee for the masculine build, red polo for the feminine one, red cap, black trousers and shoes.
  const uniform = av => normalize({ ...av, top: av.build === 'male' ? 'five_guys_tee_red' : 'five_guys_polo_red', hat: 'five_guys_cap_red', vest: '', jacket: '', dress: '', apron: '', neck: '', belt: '', legs: 'pants', legsColor: 'black', shoes: 'basic_shoes', shoesColor: 'black' });

  const row = (label, body) => `<div class="ae-row"><span class="ae-label">${esc(label)}</span>${body}</div>`;
  // One colour control per colour: a chip showing the colour. The wheel opens under the chip that is active.
  const colorCtl = (key, mat, av, active) => {
    const hex = hexOf(mat, av[key]), open = active === key;
    return `<div class="ae-color-wrap"><button type="button" class="ae-color" data-ae="color-open" data-key="${key}" data-mat="${mat}" aria-expanded="${open}"><span class="ae-chip" style="background:${hex}"></span><span>${open ? 'Close colour wheel' : 'Pick colour'}</span><small>${hex.toUpperCase()}</small></button>${open ? `<div class="ae-wheel" data-key="${key}"><canvas class="ae-disc" width="150" height="150" tabindex="0" role="slider" aria-label="Colour wheel. Left and right arrows change the hue, up and down change the strength." aria-valuetext="${hex}"></canvas><div class="ae-wheel-side"><label>Brightness<input type="range" class="ae-val" min="8" max="100" step="1" aria-label="Brightness"></label><label>Hex colour<input class="ae-hex" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Hex colour"></label></div></div>` : ''}</div>`;
  };
  function paneRows(av, group, active) {
    const keys = GROUPS.find(g => g[0] === group)[1], html = [];
    for (const k of keys) {
      if (k === 'build') html.push(row('Build', `<div class="ae-toggle">${['female', 'male'].map(b => `<button type="button" data-ae="build" data-value="${b}" aria-pressed="${av.build === b}">${b === 'male' ? 'Masculine' : 'Feminine'}</button>`).join('')}</div>`));
      else if (k === 'skin') html.push(row('Skin tone', colorCtl('skin', 'body', av, active)));
      else if (k === 'eyes') html.push(row('Eye colour', colorCtl('eyes', 'eye', av, active)));
      else if (k === 'hairColor') html.push(row('Hair colour', colorCtl('hairColor', 'hair', av, active)));
      else {
        const s = SLOTS[k], ok = available(k, av); if (!ok.length) continue; // e.g. no expressions for fantasy heads
        const cur = ok.findIndex(i => i.id === av[k]), n = ok.length + (s.none ? 1 : 0), pos = (s.none ? cur + 1 : cur) + 1;
        const name = cur < 0 ? s.none : ok[cur].name;
        let h = `<div class="ae-pick"><button type="button" data-ae="step" data-key="${k}" data-dir="-1" aria-label="Previous ${esc(s.label.toLowerCase())}">◀</button><span class="ae-name">${esc(name)} <small>${pos} of ${n}</small></span><button type="button" data-ae="step" data-key="${k}" data-dir="1" aria-label="Next ${esc(s.label.toLowerCase())}">▶</button></div>`;
        if (s.color && hasColor(k, cur >= 0 ? ok[cur] : null)) h += colorCtl(s.color, 'cloth', av, active);
        html.push(row(s.label, h));
      }
    }
    return html.join('');
  }

  // ---------- Colour wheel maths (HSV: hue around the wheel, strength outward, brightness on the slider) ----------
  const hsv2rgb = (h, s, v) => { const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)].map(x => Math.round(x * 255)); };
  const rgb2hsv = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return { h: h * 60, s: mx ? d / mx : 0, v: mx }; };
  const toHex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  function drawDisc(canvas, hsv) {
    const g = canvas.getContext('2d'), n = canvas.width, r0 = n / 2, img = g.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = x + .5 - r0, dy = y + .5 - r0, r = Math.hypot(dx, dy) / r0; if (r > 1) continue;
      const c = hsv2rgb((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, r, hsv.v), o = (y * n + x) * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const a = hsv.h * Math.PI / 180, mx = r0 + Math.cos(a) * hsv.s * r0, my = r0 + Math.sin(a) * hsv.s * r0;
    g.lineWidth = 3; g.strokeStyle = '#000'; g.beginPath(); g.arc(mx, my, 7, 0, 7); g.stroke(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.beginPath(); g.arc(mx, my, 7, 0, 7); g.stroke();
  }

  async function mount(container, employee, onSave) {
    container.innerHTML = '<p class="muted">Loading the character creator…</p>';
    try { await ensure(); } catch (e) { container.innerHTML = `<p class="form-error" role="alert">${esc(e.message)}</p>`; return; }
    if (!container.isConnected) return;
    let saved = employee.avatar ? normalize(employee.avatar) : null, av = saved || defaults(), group = 'Body', frame = 0, timer = null, active = '', hsv = { h: 0, s: 0, v: 1 };
    const dirty = () => JSON.stringify(av) !== JSON.stringify(saved);
    const paintState = () => {
      container.querySelector('#ae-state').textContent = !saved ? 'Not saved yet' : dirty() ? 'Unsaved changes' : 'Saved';
      container.querySelector('[data-ae=save]').disabled = !dirty();
      container.querySelector('[data-ae=revert]').disabled = !dirty();
      container.querySelector('[data-ae=remove]').hidden = !saved;
    };
    const matOf = key => key === 'skin' ? 'body' : key === 'eyes' ? 'eye' : key === 'hairColor' ? 'hair' : 'cloth';
    // Wires the wheel that paneRows drew for the active colour; dragging redraws only the picture, never the rows.
    const wire = () => {
      const w = container.querySelector('.ae-wheel'); if (!w) return;
      const key = w.dataset.key, disc = w.querySelector('.ae-disc'), val = w.querySelector('.ae-val'), hexIn = w.querySelector('.ae-hex'), chip = container.querySelector(`.ae-color[data-key="${key}"]`);
      const shown = () => hexOf(matOf(key), av[key]);
      hsv = rgb2hsv(rgb(shown())); val.value = Math.round(hsv.v * 100); hexIn.value = shown().toUpperCase(); drawDisc(disc, hsv);
      const apply = () => {
        const hex = toHex(hsv2rgb(hsv.h, hsv.s, hsv.v)); av = { ...av, [key]: 'x' + hex.slice(1) };
        chip.querySelector('.ae-chip').style.background = hex; chip.querySelector('small').textContent = hex.toUpperCase(); hexIn.value = hex.toUpperCase(); disc.setAttribute('aria-valuetext', hex);
        val.value = Math.round(hsv.v * 100); drawDisc(disc, hsv); draw(container.querySelector('#ae-canvas'), av, { frame }); paintState();
      };
      const pointer = ev => { const r = disc.getBoundingClientRect(), dx = (ev.clientX - r.left) / r.width * 2 - 1, dy = (ev.clientY - r.top) / r.height * 2 - 1; hsv = { h: (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, s: Math.min(1, Math.hypot(dx, dy)), v: hsv.v }; apply(); };
      disc.onpointerdown = ev => { disc.setPointerCapture(ev.pointerId); pointer(ev); disc.onpointermove = pointer; };
      disc.onpointerup = disc.onpointercancel = () => { disc.onpointermove = null; };
      disc.onkeydown = ev => { const d = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, .05], ArrowDown: [0, -.05] }[ev.key]; if (!d) return; ev.preventDefault(); hsv = { h: (hsv.h + d[0] + 360) % 360, s: Math.max(0, Math.min(1, hsv.s + d[1])), v: hsv.v }; apply(); };
      val.oninput = () => { hsv = { ...hsv, v: Number(val.value) / 100 }; apply(); };
      hexIn.onchange = () => { const m = /^#?([0-9a-f]{6})$/i.exec(hexIn.value.trim()); if (!m) { hexIn.value = shown().toUpperCase(); return; } hsv = rgb2hsv(rgb('#' + m[1])); apply(); };
    };
    const paint = () => {
      const stage = container.querySelector('#ae-canvas'); if (!stage) return;
      draw(stage, av, { frame });
      container.querySelector('.ae-rows').innerHTML = paneRows(av, group, active);
      container.querySelectorAll('.ae-groups button').forEach(b => b.setAttribute('aria-selected', b.dataset.value === group));
      paintState(); wire();
    };
    container.innerHTML = `<div class="avatar-editor"><div class="ae-stage"><canvas id="ae-canvas" width="64" height="64" role="img" aria-label="Avatar preview"></canvas><div class="subtle" id="ae-state" role="status"></div><div class="ae-stage-actions"><button type="button" data-ae="random">🎲 Surprise me</button><button type="button" data-ae="uniform">🍔 Five Guys crew look</button></div></div><div class="ae-side"><div class="ae-groups" role="tablist" aria-label="Avatar parts">${GROUPS.map(g => `<button type="button" role="tab" data-ae="group" data-value="${g[0]}">${g[0]}</button>`).join('')}</div><div class="ae-rows"></div></div></div><div class="actions ae-actions"><button type="button" class="quiet" data-ae="credits">Art credits and licences</button><span class="ae-spacer"></span><button type="button" class="quiet" data-ae="remove" hidden>Remove avatar</button><button type="button" data-ae="revert">Undo changes</button><button type="button" class="primary" data-ae="save">Save avatar</button></div>`;
    container.onclick = async ev => {
      const b = ev.target.closest('[data-ae]'); if (!b) return; const a = b.dataset.ae;
      if (a === 'group') { group = b.dataset.value; active = ''; }
      else if (a === 'color-open') active = active === b.dataset.key ? '' : b.dataset.key;
      else if (a === 'build') { active = ''; av = normalize({ ...av, build: b.dataset.value, head: find('head', av.head)?.fantasy ? av.head : b.dataset.value === 'male' ? 'human_male' : 'human_female' }); }
      else if (a === 'step') {
        const k = b.dataset.key, s = SLOTS[k], ok = available(k, av), ids = [...(s.none != null ? [''] : []), ...ok.map(i => i.id)], i = ids.indexOf(av[k]), d = Number(b.dataset.dir);
        av = normalize({ ...av, [k]: ids[(i + d + ids.length) % ids.length] });
      }
      else if (a === 'random') av = random(av);
      else if (a === 'uniform') { active = ''; av = uniform(av); }
      else if (a === 'revert') av = saved || defaults();
      else if (a === 'credits') { credits(); return; }
      else if (a === 'save') { b.disabled = true; try { await onSave(av); saved = av; } catch (e) { container.querySelector('#ae-state').textContent = e.message || 'Could not save.'; } }
      else if (a === 'remove') { try { await onSave(null); saved = null; av = defaults(); } catch (e) { container.querySelector('#ae-state').textContent = e.message || 'Could not remove.'; } }
      paint();
    };
    paint();
    if (!document.body.classList.contains('reduced')) timer = setInterval(() => { if (!container.isConnected || !document.body.contains(container)) { clearInterval(timer); return; } frame ^= 1; const c = container.querySelector('#ae-canvas'); if (c) draw(c, av, { frame }); }, 650);
  }

  function credits() {
    const m = document.querySelector('#modal'), c = D.credits;
    m.innerHTML = `<div class="eyebrow">Avatar art</div><h2>Credits and licences</h2><p class="muted">The character art comes from the Liberated Pixel Cup community through the <a href="https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator" target="_blank" rel="noreferrer">Universal LPC Spritesheet Character Generator</a>. Parts are licensed ${esc(c.licenses.join(', '))}. The most restrictive is CC-BY-SA 3.0, so share avatar pictures only with these credits and under the same licence. Using them inside BurgerBoss needs nothing more.</p><h3>Artists</h3><p class="ae-credits">${c.authors.map(esc).join(' · ')}</p><p class="subtle">Per-part credits and source links are in <code>ui/vendor/lpc/legal/CREDITS.md</code>.</p><div class="actions"><button class="primary" type="button" data-action="close-modal">Close</button></div>`;
    if (!m.open) m.showModal();
  }

  window.Avatar = { ensure, draw, hydrate, tile, mount, credits, normalize: a => normalize(a), defaults };
})();
