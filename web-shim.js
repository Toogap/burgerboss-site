/* Web version (GitHub Pages) shim. Load first, before every other script.
   In claude.ai the artifact runtime gives the page window.claude (downloads, a database, the signed-in user). On
   GitHub Pages there is none, so this file stands in for it:
   - downloads: saves files with a normal browser download.
   - db and fetch: everything else lives in the private repository Toogap/burgerboss-data, reached with a GitHub token
     that the user pastes once per device (Settings > Cloud sync): the cloud save (db/), and feeds/, which a scheduled
     GitHub Action there fills from the allocated-hours, weekly Blendex and QxQ sites. Those sites send no CORS
     headers, so a browser can't read them directly; requests to them are answered from feeds/ instead. */
(() => {
'use strict';
if (window.claude) return;                                   // inside claude.ai: the real runtime is there

const OWNER = 'Toogap', REPO = 'burgerboss-data', BRANCH = 'main';
const TOKEN_KEY = 'bb.github.token';
const API = `https://api.github.com/repos/${OWNER}/${REPO}`;
const token = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };
const err = (code, message) => Object.assign(new Error(message), { code });

// ---------- GitHub contents API ----------
const shas = new Map();
async function gh(path, opts = {}) {
  const t = token(); if (!t) throw err('not_granted', 'Cloud sync is not connected.');
  let r;
  try {
    r = await nativeFetch(`${API}/contents/${path.split('/').map(encodeURIComponent).join('/')}${opts.method ? '' : `?ref=${BRANCH}`}`, {
      cache: 'no-store', ...opts,
      headers: { Authorization: `Bearer ${t}`, Accept: opts.raw ? 'application/vnd.github.raw' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) }
    });
  } catch (e) { throw err('unavailable', 'GitHub could not be reached.'); }
  if (r.status === 401) throw err('revoked', 'The GitHub token was refused. Connect cloud sync again.');
  if (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0') throw err('unavailable', 'GitHub rate limit; trying again soon.');
  if (r.status === 403) throw err('not_granted', 'The GitHub token cannot use the data repository.');
  return r;
}
const b64enc = s => { const u = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < u.length; i += 32768) o += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(o); };
const b64dec = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
async function readFile(path) {                              // -> {text, sha} or null
  const r = await gh(path);
  if (r.status === 404) { shas.delete(path); return null; }
  if (!r.ok) throw err(r.status >= 500 ? 'unavailable' : 'failed', `GitHub answered ${r.status}.`);
  const j = await r.json();
  let text = j.content ? b64dec(j.content) : null;
  if (text == null || j.encoding === 'none') {               // over 1 MB: ask for the raw bytes
    const rr = await gh(path, { raw: true }); text = await rr.text();
  }
  shas.set(path, j.sha);
  return { text, sha: j.sha };
}
async function shaOf(path) {
  if (shas.has(path)) return shas.get(path);
  const r = await gh(path);
  if (r.status === 404) return null;
  if (!r.ok) throw err('unavailable', `GitHub answered ${r.status}.`);
  const j = await r.json(); shas.set(path, j.sha); return j.sha;
}
async function writeFile(path, text, tries = 3) {
  const sha = await shaOf(path);
  const r = await gh(path, { method: 'PUT', body: JSON.stringify({ message: `BurgerBoss save: ${path.split('/').pop()}`, content: b64enc(text), branch: BRANCH, ...(sha ? { sha } : {}) }) });
  if (r.ok) { shas.set(path, (await r.json()).content?.sha); return; }
  if ((r.status === 409 || r.status === 422) && tries > 1) { shas.delete(path); await new Promise(s => setTimeout(s, 400)); return writeFile(path, text, tries - 1); }
  if (r.status === 413 || r.status === 422) throw err('quota_exceeded', 'That save is too large for GitHub.');
  throw err('unavailable', `GitHub answered ${r.status}.`);
}
async function deleteFile(path) {
  const sha = await shaOf(path); if (!sha) return;
  const r = await gh(path, { method: 'DELETE', body: JSON.stringify({ message: `BurgerBoss save: remove ${path.split('/').pop()}`, sha, branch: BRANCH }) });
  shas.delete(path);
  if (!r.ok && r.status !== 404 && r.status !== 409 && r.status !== 422) throw err('unavailable', `GitHub answered ${r.status}.`);
}
// Raw file from the private repo as a Response (for the fetch redirects below).
async function privateResponse(path) {
  if (!token()) return new Response('Cloud sync is not connected.', { status: 404 });
  const r = await gh(path, { raw: true });
  return new Response(r.ok ? await r.arrayBuffer() : null, { status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream' } });
}

// ---------- fetch redirects ----------
const nativeFetch = window.fetch.bind(window);
const HOURS = 'https://five-guys-allocated-hours.rcarbajal1017.chatgpt.site';
const BLENDEX = 'https://rc-weekly-blendex.rcarbajal1017.chatgpt.site';
const QXQ = 'https://five-guys-qxq-shifts.rcarbajal1017.chatgpt.site';
window.fetch = function (input, init) {
  let url;
  try { url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url, location.href); } catch { return nativeFetch(input, init); }
  if (url.origin === HOURS) {
    const p = url.pathname.replace(/^\/+/, '');
    return privateResponse('feeds/hours/' + (p && /^[\w.-]+$/.test(p) ? p : 'index.html'));
  }
  if (url.origin === BLENDEX) return privateResponse('feeds/blendex/index.html');
  if (url.origin === QXQ || (url.origin === location.origin && url.pathname.endsWith('/qxq-snapshot.json'))) return privateResponse('feeds/qxq-snapshot.json');
  return nativeFetch(input, init);
};

// ---------- downloads ----------
function saveFile({ filename, data }) {
  const blob = data instanceof Blob ? data : new Blob([data instanceof ArrayBuffer || ArrayBuffer.isView(data) ? data : String(data ?? '')]);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = String(filename || 'download').replace(/[\\/:*?"<>|]+/g, '-');
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return Promise.resolve({ saved: true });
}

// ---------- db ----------
function snap(id, data) { return { id, exists: data != null, data: () => data == null ? undefined : JSON.parse(JSON.stringify(data)) }; }
async function feedDocs() {
  const docs = [];
  if (!token()) return docs;
  try { const f = await readFile('feeds/actuals.json'); if (f) docs.push(snap('actuals', JSON.parse(f.text))); } catch {}
  // This week's and later labor guides, shaped like the claude.ai feed documents (hours-feed.js imports new ones).
  try {
    const r = await gh('feeds/hours');
    const list = r.ok ? await r.json() : [];
    const from = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    for (const x of list) {
      const m = /Week_Ending_(\d{4}-\d{2}-\d{2})\.xlsx$/.exec(x.name || '');
      if (!m || m[1] < from) continue;
      const rr = await gh(x.path, { raw: true });
      if (!rr.ok) continue;
      const u = new Uint8Array(await rr.arrayBuffer());
      let bin = ''; for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
      docs.push(snap('hours-' + m[1], { weekEnding: m[1], file: x.name, b64: btoa(bin), fetchedAt: x.sha }));
    }
  } catch {}
  return docs;
}
// ---------- the cloud save as one file ----------
// cloud-save.js writes the save as many chunk documents plus a manifest. On GitHub each write is a commit, and GitHub
// limits how many it takes an hour, so here the chunks are held back and written together with the manifest as one
// gzipped file: one commit per save.
const SAVE_RE = /^data\/users\/[^/]+\/burgerboss(\/chunks\/([0-9a-f]+))?$/;
const SAVE_FILE = 'db/burgerboss-save.json.gz';
let bundle = null, bundleSha = null, pending = new Map(), lastWrite = null;
async function gz(text) { return new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); }
async function gunzip(u) { return await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); }
const u8b64 = u => { let o = ''; for (let i = 0; i < u.length; i += 32768) o += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(o); };
async function loadBundle() {
  const r = await gh(SAVE_FILE);
  if (r.status === 404) { bundle = { manifest: null, chunks: {} }; bundleSha = null; return bundle; }
  if (!r.ok) throw err(r.status >= 500 ? 'unavailable' : 'failed', `GitHub answered ${r.status}.`);
  const j = await r.json();
  if (lastWrite && j.sha === lastWrite.prevSha) { bundle = lastWrite.bundle; bundleSha = lastWrite.sha; return bundle; }  // GitHub hasn't caught up with our own save yet
  const raw = await gh(SAVE_FILE, { raw: true });
  if (!raw.ok) throw err('unavailable', `GitHub answered ${raw.status}.`);
  bundle = JSON.parse(await gunzip(new Uint8Array(await raw.arrayBuffer())));
  bundleSha = j.sha;
  return bundle;
}
async function saveBundle(manifest) {
  const chunks = {};
  for (const f of Object.values(manifest?.files || {})) for (const h of f.chunks) {
    const c = pending.get(h) || bundle?.chunks?.[h];
    if (!c) throw err('failed', 'A piece of the save was missing; it will be sent again.');
    chunks[h] = c;
  }
  const next = { manifest, chunks };
  const body = { message: 'BurgerBoss save', content: u8b64(await gz(JSON.stringify(next))), branch: BRANCH, ...(bundleSha ? { sha: bundleSha } : {}) };
  const r = await gh(SAVE_FILE, { method: 'PUT', body: JSON.stringify(body) });
  if (r.status === 409 || r.status === 422) throw err('unavailable', 'The cloud save changed meanwhile.');
  if (r.status === 413) throw err('quota_exceeded', 'The save is too large for GitHub.');
  if (!r.ok) throw err('unavailable', `GitHub answered ${r.status}.`);
  const sha = (await r.json()).content?.sha;
  lastWrite = { prevSha: bundleSha, sha, bundle: next };
  bundle = next; bundleSha = sha; pending = new Map();
}
function saveRef(p, m) {
  const h = m[2];
  return {
    id: h || 'burgerboss', path: p,
    collection: name => collRef(`${p}/${name}`),
    async get() {
      if (h) { const d = pending.get(h) || (bundle || await loadBundle()).chunks[h]; return snap(h, d || null); }
      return snap('burgerboss', (await loadBundle()).manifest);
    },
    async set(data) { if (h) pending.set(h, data); else await saveBundle(data); },
    async update(data) { await this.set({ ...((await this.get()).data() || {}), ...data }); },
    async delete() { if (h) pending.delete(h); }
  };
}
const filePath = p => 'db/' + p.replace(/^\/+|\/+$/g, '') + '.json';
function docRef(path) {
  const p = path.replace(/^\/+|\/+$/g, ''), id = p.split('/').pop(), sm = SAVE_RE.exec(p);
  if (sm) return saveRef(p, sm);
  return {
    id, path: p,
    collection: name => collRef(`${p}/${name}`),
    async get() {
      if (p.startsWith('feeds/')) { const d = (await feedDocs()).find(x => x.id === id); return d || snap(id, null); }
      const f = await readFile(filePath(p));
      return snap(id, f ? JSON.parse(f.text) : null);
    },
    async set(data) { if (p.startsWith('feeds/')) throw err('not_granted', 'Feeds are read-only here.'); await writeFile(filePath(p), JSON.stringify(data)); },
    async update(data) { const cur = (await this.get()).data() || {}; await this.set({ ...cur, ...data }); },
    async delete() { if (!p.startsWith('feeds/')) await deleteFile(filePath(p)); }
  };
}
function collRef(path) {
  const p = path.replace(/^\/+|\/+$/g, '');
  return {
    path: p,
    doc: id => docRef(`${p}/${id}`),
    async get() {
      if (p === 'feeds') { const docs = await feedDocs(); return { docs, size: docs.length, empty: !docs.length }; }
      const r = await gh('db/' + p);
      if (r.status === 404) return { docs: [], size: 0, empty: true };
      const list = (await r.json()).filter(x => x.type === 'file' && x.name.endsWith('.json'));
      const docs = await Promise.all(list.map(async x => { const f = await readFile(x.path); return snap(x.name.slice(0, -5), f ? JSON.parse(f.text) : null); }));
      return { docs, size: docs.length, empty: !docs.length };
    }
  };
}
const db = { doc: docRef, collection: collRef };

window.claude = {
  web: true,
  use(name) {
    if (name === 'downloads') return Promise.resolve({ save: saveFile });
    if (name === 'db') return Promise.resolve(db);
    if (name === 'user') return token() ? Promise.resolve({ id: async () => 'owner' }) : Promise.reject(err('not_granted', 'Cloud sync is not connected.'));
    return Promise.reject(err('unsupported', `${name} is not available in the web version.`));
  }
};

// ---------- Settings > Cloud sync ----------
const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new?name=BurgerBoss%20web&description=Cloud%20sync%20for%20the%20BurgerBoss%20web%20app&target_name=Toogap&expires_in=365&contents=write';
const H = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function check(t) {
  const r = await nativeFetch(API, { cache: 'no-store', headers: { Authorization: `Bearer ${t}`, Accept: 'application/vnd.github+json' } }).catch(() => null);
  if (!r) return 'GitHub could not be reached. Check the connection and try again.';
  if (r.status === 401) return 'GitHub refused that token. Copy it again, the whole thing.';
  if (r.status === 404 || r.status === 403) return `That token can't open ${OWNER}/${REPO}. Give it access to that repository with Contents: Read and write.`;
  if (!r.ok) return `GitHub answered ${r.status}. Try again.`;
  const j = await r.json();
  if (!j.permissions?.push) return `That token can read ${OWNER}/${REPO} but not save to it. Set Contents to Read and write.`;
  return '';
}
function panel() {
  const on = !!token();
  const s = document.createElement('section');
  s.className = 'panel'; s.id = 'web-cloud-settings';
  s.innerHTML = on
    ? `<h2>Cloud sync</h2><p class="subtle">Connected. Saves go to the private repository ${OWNER}/${REPO} on GitHub, so every device you connect sees the same data. Projections, allocated hours, the weekly Blendex and QxQ load from there too.</p>
       <div class="row"><button type="button" data-wc="sync">Sync now</button><button type="button" data-wc="off">Disconnect this device</button></div><p class="subtle" data-wc-msg role="status"></p>`
    : `<h2>Cloud sync</h2><p class="subtle">Right now saves stay in this browser. Connect GitHub once on each device to keep the same save everywhere and to load projections, allocated hours, the weekly Blendex and QxQ.</p>
       <ol class="subtle" style="margin:6px 0 10px 18px;padding:0;line-height:1.6">
         <li><a href="${TOKEN_URL}" target="_blank" rel="noopener">Make a GitHub token</a>. The name and permission are filled in; under Repository access pick <b>Only select repositories</b> → <b>${REPO}</b>, then Generate token.</li>
         <li>Copy the token and paste it here.</li></ol>
       <label>GitHub token<input type="password" id="wc-token" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></label>
       <div class="row"><button type="button" class="primary" data-wc="on">Connect</button></div><p class="subtle" data-wc-msg role="status"></p>`;
  return s;
}
document.addEventListener('click', async e => {
  const b = e.target.closest?.('[data-wc]'); if (!b) return;
  const msg = document.querySelector('[data-wc-msg]'), say = t => { if (msg) msg.textContent = t; };
  if (b.dataset.wc === 'on') {
    const t = (document.getElementById('wc-token')?.value || '').trim();
    if (!t) return say('Paste the token first.');
    b.disabled = true; say('Checking…');
    const bad = await check(t);
    b.disabled = false;
    if (bad) return say(bad);
    try { localStorage.setItem(TOKEN_KEY, t); } catch { return say('This browser would not keep the token. Turn off private browsing and try again.'); }
    say('Connected. Reloading…'); setTimeout(() => location.reload(), 600);
  } else if (b.dataset.wc === 'off') {
    try { localStorage.removeItem(TOKEN_KEY); } catch {}
    say('Disconnected. Saves stay in this browser. Reloading…'); setTimeout(() => location.reload(), 600);
  } else if (b.dataset.wc === 'sync') location.reload();
});
function hookSettings() {
  if (typeof settings !== 'function' || settings.__wc) return false;
  const base = settings;
  settings = function () {
    const r = base.apply(this, arguments);
    const anchor = document.querySelector('#app .settings-sections');
    if (anchor && !document.getElementById('web-cloud-settings')) anchor.after(panel());
    return r;
  };
  settings.__wc = true;
  return true;
}
addEventListener('DOMContentLoaded', () => { if (!hookSettings()) { const t = setInterval(() => { if (hookSettings()) clearInterval(t); }, 200); setTimeout(() => clearInterval(t), 15000); } });
})();
