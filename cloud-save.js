/* Cloud save: keeps BurgerBoss's saved data in the cloud itself (its private per-user store), not only in this
   browser. The app still writes to its local cache (IndexedDB "schedulegenie"); this file mirrors every change to the
   artifact's database and, on start, loads the artifact's copy into the cache before the app reads it.
   Recovery copies (/data/recovery/) stay on the device. Must load before bridge.js. */
(() => {
  if (typeof indexedDB === 'undefined' || typeof IDBFactory === 'undefined') return;
  const APP_DB = 'schedulegenie', STORE = 'files';
  const CHUNK = 180000;                 // raw bytes per cloud document (base64 stays under the 256 KiB limit)
  const BOOT_LIMIT = 25000;             // after this, open from the device copy instead of waiting
  const syncable = k => typeof k === 'string' && !k.startsWith('/data/recovery/') && !k.endsWith('.tmp');

  const realOpen = IDBFactory.prototype.open;
  const realPut = IDBObjectStore.prototype.put;
  const realDelete = IDBObjectStore.prototype.delete;

  // ---------- status label ----------
  let state = 'loading';
  const LABEL = {
    loading: 'Loading save…', synced: 'Saved to cloud', pending: 'Saving to cloud…',
    local: 'Saved on this device', error: 'Not synced yet — saved on this device',
    stale: 'Newer save in the cloud — reload', full: 'Cloud save is full — saved on this device'
  };
  const labelEl = () => document.getElementById('save-state');
  function paint() { const el = labelEl(); if (el) { el.textContent = LABEL[state]; el.title = state === 'stale' ? 'Click to reload' : ''; el.style.cursor = state === 'stale' ? 'pointer' : ''; } }
  function setState(s) { state = s; paint(); }
  function watchLabels() {
    const el = labelEl();
    if (el) {
      new MutationObserver(() => { if (el.textContent.trim() === 'Saved locally') paint(); }).observe(el, { childList: true, characterData: true, subtree: true });
      el.addEventListener('click', () => { if (state === 'stale') location.reload(); });
      paint();
    }
    const app = document.getElementById('app');
    if (app) new MutationObserver(() => {
      for (const s of app.querySelectorAll('.status-line span')) if (s.textContent === '✓ Saved locally') s.textContent = state === 'local' || state === 'error' || state === 'full' ? '✓ Saved on this device' : '✓ Saved to cloud';
    }).observe(app, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchLabels); else watchLabels();

  // ---------- hold the app's database open until the save is loaded ----------
  let ready = false; const waiting = [];
  function release() { if (ready) return; ready = true; waiting.splice(0).forEach(f => f()); }
  IDBFactory.prototype.open = function (name, version) {
    if (name !== APP_DB || ready) return realOpen.apply(this, arguments);
    const self = this, args = arguments;
    const fake = { result: undefined, error: null, readyState: 'pending', onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null };
    waiting.push(() => {
      let r; try { r = realOpen.apply(self, args); } catch (e) { fake.error = e; fake.onerror?.call(fake, { target: fake }); return; }
      r.onupgradeneeded = e => { fake.result = r.result; fake.onupgradeneeded?.call(fake, e); };
      r.onsuccess = e => { fake.result = r.result; fake.readyState = 'done'; fake.onsuccess?.call(fake, e); };
      r.onerror = e => { fake.error = r.error; fake.onerror?.call(fake, e); };
      r.onblocked = e => fake.onblocked?.call(fake, e);
    });
    return fake;
  };

  // ---------- notice the app's writes ----------
  let live = false;          // cloud store usable
  let blocked = false;       // stale/full: stop pushing
  function noticed(store, key) {
    try {
      if (store.name !== STORE || store.transaction.db.name !== APP_DB || !syncable(key)) return;
      store.transaction.addEventListener('complete', () => schedulePush());
      if (live && !blocked) setState('pending');
    } catch {}
  }
  IDBObjectStore.prototype.put = function (value, key) { const r = realPut.apply(this, arguments); noticed(this, key); return r; };
  IDBObjectStore.prototype.delete = function (key) { const r = realDelete.apply(this, arguments); noticed(this, key); return r; };

  // ---------- IndexedDB helpers (bypass the gate and the watcher) ----------
  const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  function openApp() {
    const r = realOpen.call(indexedDB, APP_DB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
    return req(r);
  }
  function openMeta() {
    const r = realOpen.call(indexedDB, 'bbcloud', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('meta');
    return req(r);
  }
  async function readLocal() {
    const db = await openApp();
    try {
      return await new Promise((ok, no) => {
        const out = new Map(), t = db.transaction(STORE, 'readonly'), c = t.objectStore(STORE).openCursor();
        c.onsuccess = () => { const x = c.result; if (x) { out.set(x.key, x.value); x.continue(); } };
        t.oncomplete = () => ok(out); t.onerror = () => no(t.error);
      });
    } finally { db.close(); }
  }
  async function writeLocal(puts, dels) {
    const db = await openApp();
    try {
      await new Promise((ok, no) => {
        const t = db.transaction(STORE, 'readwrite'), s = t.objectStore(STORE);
        for (const [k, v] of puts) realPut.call(s, v, k);
        for (const k of dels) realDelete.call(s, k);
        t.oncomplete = ok; t.onerror = () => no(t.error); t.onabort = () => no(t.error);
      });
    } finally { db.close(); }
  }
  async function getBaseRev() {
    try { const db = await openMeta(); try { return await req(db.transaction('meta').objectStore('meta').get('baseRev')); } finally { db.close(); } } catch { return null; }
  }
  async function setBaseRev(rev) {
    try { const db = await openMeta(); try { const t = db.transaction('meta', 'readwrite'); t.objectStore('meta').put(rev, 'baseRev'); await new Promise(ok => { t.oncomplete = ok; t.onerror = ok; }); } finally { db.close(); } } catch {}
  }

  // ---------- encoding ----------
  const bytes = v => v instanceof Uint8Array ? v : ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : v instanceof ArrayBuffer ? new Uint8Array(v) : null;
  function b64(u) { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function hash(u) { const d = new Uint8Array(await crypto.subtle.digest('SHA-256', u)); let h = ''; for (let i = 0; i < 20; i++) h += d[i].toString(16).padStart(2, '0'); return h; }
  async function describe(local) {                  // path -> {size, chunks:[hash]}, plus hash -> bytes
    const files = {}, parts = new Map();
    for (const [k, v] of local) {
      if (!syncable(k)) continue;
      const u = bytes(v); if (!u) continue;
      const chunks = [];
      for (let i = 0; i < u.length; i += CHUNK) { const c = u.subarray(i, i + CHUNK), h = await hash(c); chunks.push(h); parts.set(h, c); }
      files[k] = { size: u.length, chunks };
    }
    return { files, parts };
  }
  const sameFiles = (a, b) => {
    const ka = Object.keys(a || {}).sort(), kb = Object.keys(b || {}).sort();
    return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k].size === b[k].size && a[k].chunks.join() === b[k].chunks.join());
  };
  const chunkSet = m => new Set(Object.values(m?.files || {}).flatMap(f => f.chunks));
  const newRev = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  // ---------- cloud ----------
  let db = null, mref = null, manifest = null;
  const chunkRef = h => mref.collection('chunks').doc(h);
  async function withRetry(fn) { try { return await fn(); } catch (e) { if (e?.code !== 'unavailable') throw e; await new Promise(r => setTimeout(r, 600 + Math.random() * 900)); return fn(); } }
  async function readManifest() { const s = await withRetry(() => mref.get()); return s.exists ? s.data() : null; }

  async function download(m) {
    const need = [...chunkSet(m)], got = new Map();
    let i = 0;
    const worker = async () => {
      while (i < need.length) {
        const h = need[i++], s = await withRetry(() => chunkRef(h).get());
        if (!s.exists) throw Error('A piece of the saved data is missing in the cloud.');
        const u = unb64(s.data().d);
        if (await hash(u) !== h) throw Error('A piece of the saved data did not check out.');
        got.set(h, u);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    const out = new Map();
    for (const [k, f] of Object.entries(m.files || {})) {
      const u = new Uint8Array(f.size); let at = 0;
      for (const h of f.chunks) { const c = got.get(h); u.set(c, at); at += c.length; }
      if (at !== f.size) throw Error('The saved data in the cloud is incomplete.');
      out.set(k, u);
    }
    return out;
  }

  // ---------- push ----------
  let pushing = false, again = false, timer = null, retryAt = 0;
  function schedulePush(delay = 8000) {
    if (!live || blocked) return;
    clearTimeout(timer); timer = setTimeout(push, delay);
  }
  async function push() {
    if (!live || blocked) return;
    if (pushing) { again = true; return; }
    pushing = true; setState('pending');
    try {
      do {
        again = false;
        const { files, parts } = await describe(await readLocal());
        if (sameFiles(files, manifest?.files)) continue;
        const remote = await readManifest();          // someone (another device) saved since we loaded?
        if ((remote?.rev || null) !== (manifest?.rev || null)) { blocked = true; setState('stale'); return; }
        const known = chunkSet(manifest);
        for (const [h, c] of parts) if (!known.has(h)) { await withRetry(() => chunkRef(h).set({ d: b64(c), n: c.length })); known.add(h); }
        const next = { v: 1, rev: newRev(), at: new Date().toISOString(), files };
        await withRetry(() => mref.set(next));
        const old = chunkSet(manifest); manifest = next; await setBaseRev(next.rev);
        const keep = chunkSet(next);
        for (const h of old) if (!keep.has(h)) await chunkRef(h).delete().catch(() => {});
        if (again) await new Promise(r => setTimeout(r, 15000));
      } while (again);
      retryAt = 0; setState('synced');
    } catch (e) {
      console.warn('Cloud save failed:', e);
      if (e?.code === 'quota_exceeded') { blocked = true; setState('full'); }
      else if (e?.code === 'revoked' || e?.code === 'not_granted') { live = false; setState('error'); }
      else { setState('error'); retryAt = Math.min(120000, (retryAt || 7500) * 2); schedulePush(retryAt); }
    } finally { pushing = false; }
  }
  addEventListener('online', () => { if (state === 'error') schedulePush(500); });

  // ---------- start ----------
  async function connect() {
    if (typeof window.claude?.use !== 'function') return false;
    const [d, u] = await Promise.all([window.claude.use('db').catch(() => null), window.claude.use('user').catch(() => null)]);
    const uid = d && u ? await u.id().catch(() => null) : null;
    if (!d || !uid) return false;
    db = d; mref = db.doc(`data/users/${uid}/burgerboss`);
    return true;
  }

  let abandoned = false;   // the app opened from the device copy before the artifact answered
  async function boot() {
    if (!(await connect())) { setState('local'); return; }
    manifest = await readManifest();
    const local = await readLocal();
    if (!manifest) {                                   // first run: move this device's data to the cloud
      live = true;
      if ([...local.keys()].some(syncable)) { release(); await push(); } else setState('synced');
      return;
    }
    const { files } = await describe(local);
    if (sameFiles(files, manifest.files)) { live = true; await setBaseRev(manifest.rev); setState('synced'); return; }
    if ((await getBaseRev()) === manifest.rev) { live = true; release(); await push(); return; }  // edits made here, not yet sent
    const cloud = await download(manifest);
    if (abandoned) { live = true; blocked = true; setState('stale'); return; }
    const puts = [...cloud], dels = [...local.keys()].filter(k => syncable(k) && !cloud.has(k));
    const mine = bytes(local.get('/data/schedule.sqlite'));
    if (mine && mine.length && files['/data/schedule.sqlite']?.chunks.join() !== manifest.files['/data/schedule.sqlite']?.chunks.join()) {
      puts.push([`/data/recovery/before-restore-${Date.now()}.sqlite`, mine]);   // keep this device's old copy in Recovery
      const old = [...local.keys()].filter(k => /^\/data\/recovery\/before-restore-\d+\.sqlite$/.test(k)).sort().reverse();
      dels.push(...old.slice(4));
    }
    await writeLocal(puts, dels);
    await setBaseRev(manifest.rev);
    live = true; setState('synced');
  }

  const limit = new Promise(r => setTimeout(() => r('timeout'), BOOT_LIMIT));
  const run = boot().catch(e => { console.warn('Cloud save could not load:', e); setState(live ? state : 'error'); return 'failed'; });
  Promise.race([run, limit]).then(v => {
    if (v === 'timeout') { abandoned = true; if (state === 'loading') setState('error'); }
    if (v === 'failed' && !live) {               // try to reach the artifact again in the background, without replacing what is open
      setTimeout(async () => {
        try {
          if (!(await connect())) return;
          manifest = await readManifest();
          const { files } = await describe(await readLocal());
          live = true;
          if (manifest && !sameFiles(files, manifest.files) && (await getBaseRev()) !== manifest.rev) { blocked = true; setState('stale'); }
          else push();
        } catch {}
      }, 30000);
    }
    release();
  });
})();
