/* Extra Tools: on the desktop one list holding DelphiTools' small tools and the apps (whose PDF to Images replaced the old PDF to PNG converter, and Filee replaced the Image and Document converters); on iOS and the web the PDF to PNG and PNG to ICO converters. Everything runs on this device; files are read and written only where the person chooses. */
const TOOL_VENDOR = new URL('./vendor/pdfjs/', document.baseURI).href;
const PDF_QUALITY = [[96, 'Screen · 96 dpi'], [150, 'Standard · 150 dpi'], [200, 'Sharp · 200 dpi'], [300, 'Print · 300 dpi']];
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];
const ICO_DEFAULT = [16, 32, 48, 64, 128, 256];
const MAX_SIDE = 12000;
const tool = {
  busy: false,
  pdf: null,       // { name, doc, pages }
  pdfOpts: { all: true, range: '', dpi: 150, transparent: false },
  pdfResult: null,
  ico: null,       // { name, bitmap, width, height, dataUrl }
  icoOpts: { sizes: new Set(ICO_DEFAULT), fit: 'fit' },
  icoResult: null,
  previewTimer: null,
  previewToken: 0
};
const bytesToBlob = (bytes, type) => new Blob([bytes], { type });
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const canvasBytes = async canvas => {
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw Error('The image could not be created. Try a lower quality setting.');
  return new Uint8Array(await blob.arrayBuffer());
};
function toolHeader(title, lead) {
  return `<button class="quiet" data-action="tools">← Extra Tools</button><div class="eyebrow tool-eyebrow">Extra Tools</div><h1>${esc(title)}</h1><p class="muted">${esc(lead)}</p>`;
}

// ---------- Hub ----------
// The iOS app and its web version have no Craft apps (they are desktop WebAssembly builds); it keeps only the converters.
const MOBILE = ['ios', 'web'].includes(window.genie?.platform);
const CRAFTS = MOBILE ? {} : {
  cobalt: { name: 'Cobalt', kind: 'Media downloader', icon: '⇩', blurb: 'Paste a link and save the video or audio. Needs internet.', note: 'needs internet; a private helper runs on this device' },
  pdfcraft: { name: 'PdfCraft', kind: 'PDF Tool', icon: '▤', blurb: 'Read, edit, organize, combine, split and protect PDFs.' },
  wordcraft: { name: 'WordCraft', kind: 'DOCX Tool', icon: '✎', blurb: 'A word processor that opens and saves .docx files.' },
  gridcraft: { name: 'GridCraft', kind: 'XLSX Tool', icon: '▦', blurb: 'A spreadsheet that opens and saves .xlsx files.' },
  photocraft: { name: 'PhotoCraft', kind: 'Photoshop-style Editor', icon: '◐', blurb: 'Layers, masks, type and PSD files for editing pictures.' },
  opencut: { name: 'OpenCut', kind: 'Video Editor', icon: '▶', blurb: 'Edit videos on a timeline with text, effects and export.', start: '/projects/', note: 'projects are kept in this app on this device. Sound search and AI captions need internet' },
  delphitools: { name: 'Extra Tools', kind: 'Tool collection', hidden: true }
};
// DelphiTools (98 small tools, shown here simply as Extra Tools) is one bundled web app. Its tool list is a small script that loads only when the hub opens.
// Three of its tools download an AI model or converter from the internet the first time they run; everything else is offline.
const DELPHI_ONLINE = { 'background-remover': 'downloads an AI model on first use', 'auto-subtitle': 'downloads an AI model on first use' };
// Filee (a native Windows file converter, MIT) replaced DelphiTools' Image Converter and Document Converter. It opens in its own window.
const FILEE_REPLACED = new Set(['image-converter', 'doc-converter']);
const NATIVE = MOBILE ? {} : { filee: { name: 'Filee', kind: 'File converter', icon: '⇄', category: 'other-tools', blurb: 'Convert pictures, documents, audio, video and archives between about 260 formats. Opens in its own window.' } };
const DELPHI_ICONS = { 'social-media': '◫', colour: '◐', 'img-assets': '▣', 'audio-video': '♪', 'typo-text': 'Aa', pdf: '▤', 'print-production': '⎙', 'dev-tools': '‹›', 'other-tools': '✦', calculators: '∑', 'turbo-nerd': '☍', experiments: '⚗' };
// The separate apps sit in the same categories as the small tools, in one alphabetical list.
const APP_CATEGORY = { cobalt: 'audio-video', opencut: 'audio-video', pdfcraft: 'pdf', wordcraft: 'typo-text', gridcraft: 'other-tools', photocraft: 'img-assets' };
let delphiRoute = '/', delphiList = null;
function loadDelphiList() {
  if (delphiList) return delphiList;
  return delphiList = new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = new URL('./vendor/delphitools-tools.js', document.baseURI).href;
    el.onload = () => resolve(window.DELPHI_TOOLS); el.onerror = () => { delphiList = null; reject(Error('The tool list could not be loaded.')); };
    document.head.append(el);
  });
}
const delphiFind = id => window.DELPHI_TOOLS?.categories.flatMap(c => c.tools).find(t => t.id === id);
function openDelphi(id) {
  const t = delphiFind(id);
  delphiRoute = t ? t.href : '/';
  const rec = craftFrames.get('delphitools');
  if (rec && rec.route !== delphiRoute) { // one shared frame: switch it to the chosen tool
    rec.route = delphiRoute; rec.ready = false; clearTimeout(rec.readyTimer);
    rec.readyTimer = setTimeout(() => markCraftReady('delphitools'), 15000);
    rec.frame.src = `craft://delphitools${delphiRoute}`;
  }
}
function toolsHub() {
  setTimeout(() => loadPdfjs().catch(() => {}), 400); // the PDF converter opens faster when its renderer is already loaded
  const card = (action, id, icon, title, text, kind = '') => `<button class="mode" data-action="${action}" ${id ? `data-id="${id}"` : ''}><span class="mode-icon">${icon}</span><h2>${esc(title)} <span aria-hidden="true">↗</span></h2>${kind ? `<div class="tool-kind">${esc(kind)}</div>` : ''}<p>${esc(text)}</p></button>`;
  $('#app').innerHTML = `<div class="hero"><div class="eyebrow">Extra Tools</div><h1>Small helpers for<br>small problems, kept on ${MOBILE ? 'this device' : 'this device'}.</h1><p class="muted">Nothing is uploaded. These tools work without a network connection${MOBILE ? '' : ', except Cobalt (a media downloader) and a few tools that say so'}.</p>
  ${MOBILE ? `<h2 class="tools-heading">Converters</h2><div class="modes tools-modes">${card('tool-pdf', '', '▤', 'PDF to PNG Converter', 'Turn one page, a range, or a whole PDF into PNG pictures.')}${card('tool-ico', '', '◪', 'PNG to ICO Converter', 'Make a Windows icon with several sizes from one PNG.')}</div>` : ''}
  ${MOBILE ? '' : `<h2 class="tools-heading">All tools <span class="tools-count" id="dt-count"></span></h2>
  <input type="search" id="dt-search" class="dt-search" placeholder="Search all tools, for example favicon, QR, video, spreadsheet…" aria-label="Search Extra Tools" autocomplete="off" spellcheck="false">
  <div id="dt-list" role="list"><p class="subtle">Loading the tool list…</p></div>
  <p class="subtle">PdfCraft, WordCraft, GridCraft and PhotoCraft are open-source (MIT or Apache-2.0) by the ArtCraft team, OpenCut is open-source (MIT), and Filee (MIT) by KnifeLemon is a Windows converter that opens in its own window. Cobalt by imput (server AGPL-3.0, web page CC BY-NC-SA 4.0) only fetches links you paste. The other tools are by Delphi (0BSD licence). All are bundled here and run on this device. See docs/THIRD_PARTY.md.</p>`}</div>`;
  if (!MOBILE) loadDelphiList().then(renderDelphiList).catch(e => { const l = $('#dt-list'); if (l) l.innerHTML = `<p class="form-error">${esc(e.message)}</p>`; });
}
function renderDelphiList() {
  const list = $('#dt-list'); if (!list) return;
  const data = window.DELPHI_TOOLS;
  const byName = (a, b) => a.name.localeCompare(b.name);
  const catName = c => c.id === 'experiments' ? 'Experiments' : c.name; // drop the collection author's name from the heading
  const favs = loadFavTools();
  const item = (action, id, name, description, c, extra = '', tag = '') => {
    const key = (action === 'tool-craft' ? 'craft:' : action === 'tool-native' ? 'native:' : 'delphi:') + id, on = favs.has(key);
    return `<div class="dt-card" role="listitem" data-text="${esc((name + ' ' + description + ' ' + c.name).toLowerCase())}"><button class="dt-item" data-action="${action}" data-id="${esc(id)}"><strong>${esc(name)}${tag}</strong><span>${esc(description)}</span>${extra}</button><button class="dt-star${on ? ' on' : ''}" data-action="tool-fav" data-key="${esc(key)}" aria-pressed="${on}" aria-label="${on ? 'Remove ' : 'Add '}${esc(name)} ${on ? 'from' : 'to'} Favorites" title="${on ? 'Remove from Favorites' : 'Add to Favorites'}">${on ? '★' : '☆'}</button></div>`;
  };
  const entries = c => [
    ...c.tools.filter(t => !FILEE_REPLACED.has(t.id)).map(t => ({ key: 'delphi:' + t.id, name: t.name, html: item('tool-delphi', t.id, t.name, t.description, c, DELPHI_ONLINE[t.id] ? `<span class="dt-online">Needs internet: ${esc(DELPHI_ONLINE[t.id])}</span>` : '', t.beta ? ' <em>beta</em>' : '') })),
    ...Object.entries(CRAFTS).filter(([id, app]) => !app.hidden && APP_CATEGORY[id] === c.id).map(([id, app]) => ({ key: 'craft:' + id, name: app.name, html: item('tool-craft', id, app.name, `${app.kind}: ${app.blurb}`, c, '', ' <em>app</em>') }))
    ,...Object.entries(NATIVE).filter(([, app]) => app.category === c.id).map(([id, app]) => ({ key: 'native:' + id, name: app.name, html: item('tool-native', id, app.name, `${app.kind}: ${app.blurb}`, c, '', ' <em>app</em>') }))
  ].sort(byName);
  const cats = data.categories.map(c => ({ ...c, name: catName(c) })).sort(byName);
  const section = (id, icon, name, entryList) => `<section class="dt-cat" data-cat="${esc(id)}"><h3><span aria-hidden="true">${esc(icon)}</span> ${esc(name)}</h3><div class="dt-grid">${entryList.map(e => e.html).join('')}</div></section>`;
  const favEntries = cats.flatMap(c => entries(c)).filter(e => favs.has(e.key)).sort(byName); // favorites sit above the categories; each tool also stays in its own category
  const favSection = favEntries.length
    ? section('favorites', '★', 'Favorites', favEntries)
    : `<section class="dt-cat dt-favs-empty" data-cat="favorites"><h3><span aria-hidden="true">★</span> Favorites</h3><p class="subtle">Nothing here yet. Press the ☆ on any tool below to keep it up top.</p></section>`;
  list.innerHTML = favSection + cats.map(c => section(c.id, DELPHI_ICONS[c.id] || '✦', c.name, entries(c))).join('') + '<p class="subtle" id="dt-none" hidden>No tool matches that search.</p>';
  $('#dt-count').textContent = `${data.categories.reduce((n, c) => n + c.tools.filter(t => !FILEE_REPLACED.has(t.id)).length, 0) + Object.values(CRAFTS).filter(a => !a.hidden).length + Object.keys(NATIVE).length} tools`;
  const input = $('#dt-search');
  if (input.value) filterDelphi(input.value);
}
// Favorite tools are remembered on this device, by key ('delphi:<id>' or 'craft:<id>'), and survive closing the app.
function loadFavTools() {
  try {
    const v = JSON.parse(localStorage.getItem('favoriteTools') || '[]');
    const set = new Set(Array.isArray(v) ? v.filter(k => typeof k === 'string') : []);
    // A favorite on one of the converters Filee replaced moves over to Filee.
    for (const id of FILEE_REPLACED) if (set.delete('delphi:' + id) && !MOBILE) set.add('native:filee');
    return set;
  } catch { return new Set(); }
}
function toggleFavTool(key) {
  const favs = loadFavTools();
  favs.has(key) ? favs.delete(key) : favs.add(key);
  try { localStorage.setItem('favoriteTools', JSON.stringify([...favs])); } catch { /* without storage a favorite lasts until the app closes */ }
  const y = window.scrollY;
  renderDelphiList();
  window.scrollTo(0, y);
  const star = [...document.querySelectorAll('#dt-list .dt-star')].find(b => b.dataset.key === key && !b.closest('[data-cat="favorites"]')) || [...document.querySelectorAll('#dt-list .dt-star')].find(b => b.dataset.key === key);
  star?.focus({ preventScroll: true });
}
function filterDelphi(text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const total = new Set();
  document.querySelectorAll('#dt-list .dt-card').forEach(b => { const ok = words.every(w => b.dataset.text.includes(w)); b.hidden = !ok; if (ok) total.add(b.dataset.text); });
  document.querySelectorAll('#dt-list .dt-cat').forEach(c => c.hidden = !c.querySelector('.dt-card:not([hidden])') && !(c.classList.contains('dt-favs-empty') && !words.length));
  const none = $('#dt-none'); if (none) none.hidden = total.size > 0;
}
document.addEventListener('input', event => { if (event.target.id === 'dt-search') filterDelphi(event.target.value); });
// Craft apps stay loaded after their first open. Leaving a tool only moves its frame out of sight, so coming back is
// instant and nothing the person was working on is lost. A frame that is not showing sits off-screen at full size
// (a zero-size canvas can break the apps' graphics surface).
const craftFrames = new Map(); // id -> { frame, ready, readyTimer }
let cobaltError = null; // why the Cobalt helper could not start, shown once on its page
const hasWebgl2 = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };
function ensureCraft(id) {
  let rec = craftFrames.get(id);
  if (rec || !CRAFTS[id] || (id !== 'cobalt' && !hasWebgl2())) return rec;
  const frame = document.createElement('iframe');
  frame.className = 'craft-frame craft-offscreen';
  frame.style.opacity = '0';
  frame.dataset.id = id;
  frame.title = CRAFTS[id].name;
  frame.setAttribute('sandbox', id === 'cobalt' ? 'allow-scripts allow-same-origin allow-downloads allow-popups' : 'allow-scripts allow-same-origin allow-downloads'); // cobalt opens its file links as pop-ups; the app turns those into downloads
  frame.setAttribute('allow', 'fullscreen; clipboard-read; clipboard-write');
  const route = id === 'delphitools' ? delphiRoute : CRAFTS[id].start || '/index.html';
  const src = `craft://${id}${route}`;
  if (id === 'cobalt') { // its local helper must be running before the page loads
    call('cobaltStart').then(() => { frame.addEventListener('load', () => setTimeout(() => markCraftReady(id), 600), { once: true }); frame.src = src; }).catch(e => { cobaltError = e.message; craftFrames.delete(id); frame.remove(); if (typeof mode === 'string' && mode === 'craft-cobalt' && typeof render === 'function') render(); });
  } else frame.src = src;
  rec = { frame, route, ready: false, readyTimer: setTimeout(() => markCraftReady(id), id === 'cobalt' ? 30000 : 15000) }; // never leave a tool hidden if the ready signal is missed
  craftFrames.set(id, rec);
  $('#craft-layer').append(frame);
  placeCrafts();
  return rec;
}
function markCraftReady(id) {
  const rec = craftFrames.get(id);
  if (!rec || rec.ready) return;
  rec.ready = true; clearTimeout(rec.readyTimer);
  placeCrafts();
}
window.addEventListener('message', event => {
  if (event.data?.craftReady !== true) return;
  for (const [id, rec] of craftFrames) if (rec.frame.contentWindow === event.source) { requestAnimationFrame(() => requestAnimationFrame(() => markCraftReady(id))); }
});
// Bound to window resize/scroll while the page is still loading, so it can run before app.js has
// defined its `$` helper; it therefore queries the document directly.
function placeCrafts() {
  const active = typeof mode === 'string' && mode.startsWith('craft-') ? mode.slice(6) : null;
  const slot = document.querySelector('.craft-slot');
  for (const [id, rec] of craftFrames) {
    const f = rec.frame, show = id === active && slot;
    f.classList.toggle('craft-offscreen', !show);
    f.style.opacity = show && rec.ready ? '1' : '0';
    if (show) {
      const r = slot.getBoundingClientRect();
      Object.assign(f.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    } else { f.style.left = f.style.top = f.style.width = f.style.height = ''; }
  }
  const rec = active && craftFrames.get(active);
  const loading = document.querySelector('.craft-loading');
  if (loading) loading.hidden = !!rec?.ready;
}
window.addEventListener('resize', placeCrafts);
window.addEventListener('scroll', placeCrafts, { passive: true });
let slotObserver = null;
function craftPage(id) {
  let c = CRAFTS[id];
  if (!c) { mode = 'tools'; return toolsHub(); }
  if (id === 'delphitools') c = { ...c, kind: 'Tool collection', note: 'runs on this device. Background Remover and Auto Subtitle need internet on first use' };
  if (id === 'cobalt' && cobaltError) {
    const why = cobaltError; cobaltError = null;
    $('#app').innerHTML = `<div class="profile tool">${toolHeader(c.name, c.kind)}<section class="panel tool-panel"><h2>Cobalt could not start</h2><p>${esc(why)}</p><p class="muted">Cobalt needs an internet connection and its helper needs to run on this device. Check that nothing is blocking BurgerBoss, then try again.</p><div class="actions"><button class="primary" data-action="tool-craft" data-id="cobalt">Try again</button></div></section></div>`;
    return;
  }
  const rec = ensureCraft(id);
  if (!rec) {
    $('#app').innerHTML = `<div class="profile tool">${toolHeader(c.name, c.kind)}<section class="panel tool-panel"><h2>This computer's graphics can't run ${esc(c.name)}</h2><p>${esc(c.name)} needs WebGL 2, which is switched off or unavailable here. Updating the graphics driver in Windows Update or from the graphics card maker usually fixes it. The other Extra Tools still work.</p></section></div>`;
    return;
  }
  try { if (id !== 'delphitools' && id !== 'cobalt') localStorage.setItem('lastCraft', id); } catch { /* remembering the last tool is optional */ }
  $('#app').innerHTML = `<div class="craft-host"><div class="craft-bar"><button class="quiet" data-action="tools">← Extra Tools</button><strong>${esc(c.name)}</strong><span class="subtle">${esc(c.kind)} · ${esc(c.note || 'runs on this device, no network')}</span><span class="spacer"></span><button class="quiet tiny" data-action="craft-restart" data-id="${id}">Restart tool</button></div><div class="craft-slot"><div class="craft-loading" role="status">Opening ${esc(c.name)}…<small>The first open takes a few seconds; after that it stays ready.</small></div></div></div>`;
  slotObserver?.disconnect();
  slotObserver = new ResizeObserver(placeCrafts);
  slotObserver.observe($('.craft-slot'));
  placeCrafts();
}
// Start loading the tool the person used last, once the app has been idle for a few seconds, so it opens instantly.
function prewarmLastCraft() {
  let id = null;
  try { id = localStorage.getItem('lastCraft'); } catch { return; }
  if (id && CRAFTS[id]) ensureCraft(id);
}
setTimeout(() => (window.requestIdleCallback || (f => f()))(prewarmLastCraft), 4000);
let hoverTimer = null;
document.addEventListener('pointerover', event => {
  const card = event.target.closest('[data-action="tool-craft"]');
  clearTimeout(hoverTimer);
  if (card && card.dataset.id !== 'cobalt' && craftFrames.size < 2) hoverTimer = setTimeout(() => ensureCraft(card.dataset.id), 250);
});

// ---------- Filee ----------
// Filee is a separate Windows program (bundled in BurgerBoss). This page starts it; the first start unpacks it, which takes a moment.
async function fileePage() {
  const c = NATIVE.filee;
  if (!c) { mode = 'tools'; return toolsHub(); }
  const body = html => { const panel = $('#filee-panel'); if (panel) panel.innerHTML = html; };
  $('#app').innerHTML = `<div class="profile tool">${toolHeader(c.name, c.kind)}<section class="panel tool-panel" id="filee-panel"><p class="subtle">Checking Filee…</p></section></div>`;
  const info = `<p>Hold Ctrl, drag files onto the ring that opens at your cursor, and drop them on the format you want. It handles pictures, documents, audio, video and archives, converts on this device and uploads nothing. A few formats need an extra engine, which Filee offers to download itself.</p><p class="muted">Filee is open-source (MIT) by KnifeLemon, bundled here unchanged. Windows may show its unsigned-app warning the first time: More info, then Run anyway.</p>`;
  let s;
  try { s = await call('fileeState'); } catch (e) { return body(`<h2>Filee could not be checked</h2><p>${esc(e.message)}</p>`); }
  if (!s.available) return body(`<h2>Filee is not available here</h2><p>${esc(s.reason)}</p>`);
  const launch = async () => {
    const btn = $('#filee-open'); if (btn) { btn.disabled = true; btn.textContent = s.ready ? 'Opening…' : 'Unpacking Filee, one moment…'; }
    try { await call('fileeOpen'); s.ready = true; body(`<h2>Filee is open</h2><p>It is running in its own window. Switch to it from the taskbar.</p>${info}<button class="primary" id="filee-open">Open Filee again</button>`); }
    catch (e) { body(`<h2>Filee did not open</h2><p>${esc(e.message)}</p><button class="primary" id="filee-open">Try again</button>`); }
    $('#filee-open')?.addEventListener('click', launch);
  };
  body(`<h2>${s.ready ? 'Ready' : 'Ready to set up'}</h2>${info}<button class="primary" id="filee-open">Open Filee</button>${s.ready ? '' : '<p class="subtle">The first start unpacks about 330 MB, so it takes a little while. After that it opens right away.</p>'}`);
  $('#filee-open').addEventListener('click', launch);
}

// ---------- PDF to PNG ----------
let pdfjsLib = null;
async function loadPdfjs() {
  if (pdfjsLib) return pdfjsLib;
  const lib = await import('./vendor/pdfjs/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = TOOL_VENDOR + 'pdf.worker.min.mjs';
  return pdfjsLib = lib;
}
function parsePageRange(text, total) {
  const clean = String(text).replace(/\s+/g, '');
  if (!clean) throw Error('Type the pages to convert, for example 1-3, 5.');
  const pages = new Set();
  for (const part of clean.split(',')) {
    if (!part) continue;
    const m = /^(\d+)(?:-(\d*))?$/.exec(part);
    if (!m) throw Error(`“${part}” is not a page or range. Use numbers like 2 or 3-6.`);
    const from = Number(m[1]), to = m[2] === undefined ? from : m[2] === '' ? total : Number(m[2]);
    if (from < 1 || to < 1) throw Error('Page numbers start at 1.');
    if (from > total || to > total) throw Error(`This PDF has ${total} page${total === 1 ? '' : 's'}.`);
    if (to < from) throw Error(`“${part}” goes backwards. Write it as ${to}-${from}.`);
    for (let p = from; p <= to; p++) pages.add(p);
  }
  if (!pages.size) throw Error('Type the pages to convert, for example 1-3, 5.');
  return [...pages].sort((a, b) => a - b);
}
function selectedPages() {
  if (!tool.pdf) throw Error('Choose a PDF first.');
  const total = tool.pdf.pages;
  return tool.pdfOpts.all ? Array.from({ length: total }, (_, i) => i + 1) : parsePageRange(tool.pdfOpts.range, total);
}
function pdfPage() {
  const o = tool.pdfOpts, p = tool.pdf;
  const qualityOptions = PDF_QUALITY.map(([dpi, label]) => `<option value="${dpi}" ${o.dpi === dpi ? 'selected' : ''}>${label}</option>`).join('');
  $('#app').innerHTML = `<div class="profile tool">${toolHeader('PDF to PNG', 'Choose a PDF, pick the pages, and save each one as a PNG picture.')}
  <section class="panel tool-panel"><h2>1. Choose a PDF</h2><div class="row"><button class="primary" data-action="pdf-pick" ${tool.busy ? 'disabled' : ''}>${p ? 'Choose a different PDF' : 'Choose PDF…'}</button>${p ? `<span><strong>${esc(p.name)}</strong> · ${p.pages} page${p.pages === 1 ? '' : 's'}</span>` : '<span class="subtle">Nothing chosen yet.</span>'}</div></section>
  ${p ? `<section class="panel tool-panel"><h2>2. Pages and quality</h2><div class="tool-grid"><div>
    <fieldset><legend>Pages</legend><div class="segmented"><label><input type="radio" name="pdf-scope" value="all" ${o.all ? 'checked' : ''}>All ${p.pages} pages</label><label><input type="radio" name="pdf-scope" value="range" ${o.all ? '' : 'checked'}>Selected pages</label></div></fieldset>
    <label>Pages to convert<input id="pdf-range" type="text" inputmode="numeric" autocomplete="off" placeholder="e.g. 1-3, 5, 8-" value="${esc(o.range)}" ${o.all ? 'disabled' : ''} aria-describedby="pdf-range-note"></label>
    <p class="subtle" id="pdf-range-note" role="status"></p>
    <label>Image quality<select id="pdf-dpi">${qualityOptions}</select></label>
    <label class="check"><input type="checkbox" id="pdf-transparent" ${o.transparent ? 'checked' : ''}>Transparent background instead of white</label>
    <p class="subtle" id="pdf-size-note"></p>
   </div><div class="tool-preview"><div class="subtle">Preview of the first selected page</div><div class="preview-frame checker"><canvas id="pdf-preview" width="1" height="1" aria-label="Preview of the first selected page"></canvas></div></div></div>
  <div class="actions tool-actions"><span class="subtle" id="pdf-status" role="status"></span><span class="spacer"></span><button class="primary" data-action="pdf-save" ${tool.busy ? 'disabled' : ''}>Save PNGs…</button></div></section>` : ''}
  ${tool.pdfResult ? `<section class="panel tool-panel tool-done"><h2>Saved</h2><p>${tool.pdfResult.files.length} PNG file${tool.pdfResult.files.length === 1 ? '' : 's'} saved to <strong>${esc(tool.pdfResult.folder)}</strong>.</p><ul class="plan">${tool.pdfResult.files.slice(0, 8).map(f => `<li>${esc(f)}</li>`).join('')}${tool.pdfResult.files.length > 8 ? `<li>…and ${tool.pdfResult.files.length - 8} more</li>` : ''}</ul></section>` : ''}</div>`;
  if (p) { updatePdfNotes(); schedulePreview(); }
}
function pdfScaleFor(page, dpi) {
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(dpi / 72, MAX_SIDE / Math.max(base.width, base.height));
  return { viewport: page.getViewport({ scale }), reduced: scale < dpi / 72 - 1e-6 };
}
async function updatePdfNotes() {
  const range = $('#pdf-range-note'), size = $('#pdf-size-note');
  if (!range) return;
  try {
    const pages = selectedPages();
    range.textContent = tool.pdfOpts.all ? '' : `${pages.length} page${pages.length === 1 ? '' : 's'} selected.`;
    range.classList.remove('bad');
    const page = await tool.pdf.doc.getPage(pages[0]);
    const { viewport, reduced } = pdfScaleFor(page, tool.pdfOpts.dpi);
    size.textContent = `Each PNG will be about ${Math.round(viewport.width)} × ${Math.round(viewport.height)} pixels${reduced ? ' (reduced so it stays a workable size)' : ''}.`;
  } catch (e) {
    range.textContent = e.message; range.classList.add('bad'); size.textContent = '';
  }
}
function schedulePreview() {
  clearTimeout(tool.previewTimer);
  tool.previewTimer = setTimeout(drawPdfPreview, 200);
}
async function drawPdfPreview() {
  const canvas = $('#pdf-preview'); if (!canvas || !tool.pdf) return;
  const token = ++tool.previewToken;
  let pages;
  try { pages = selectedPages(); } catch { return; }
  try {
    const page = await tool.pdf.doc.getPage(pages[0]);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(360 / base.width, 480 / base.height) * (window.devicePixelRatio || 1);
    const viewport = page.getViewport({ scale });
    const work = canvasOf(Math.ceil(viewport.width), Math.ceil(viewport.height));
    await page.render({ canvas: work, viewport, background: tool.pdfOpts.transparent ? 'rgba(0,0,0,0)' : 'rgb(255,255,255)' }).promise;
    if (token !== tool.previewToken || !$('#pdf-preview')) return;
    canvas.width = work.width; canvas.height = work.height;
    canvas.style.width = `${work.width / (window.devicePixelRatio || 1)}px`;
    canvas.getContext('2d').drawImage(work, 0, 0);
    page.cleanup();
  } catch { /* A preview failure never blocks saving. */ }
}
async function pdfPick() {
  const file = await call('toolsPdfOpen');
  if (!file) return;
  tool.busy = true;
  $('#app').querySelector('[data-action="pdf-pick"]')?.setAttribute('disabled', '');
  try {
    const lib = await loadPdfjs();
    const task = lib.getDocument({
      data: file.data,
      cMapUrl: TOOL_VENDOR + 'cmaps/', cMapPacked: true,
      standardFontDataUrl: TOOL_VENDOR + 'standard_fonts/',
      wasmUrl: TOOL_VENDOR + 'wasm/', iccUrl: TOOL_VENDOR + 'iccs/',
      isEvalSupported: false, enableScripting: false
    });
    const doc = await task.promise;
    if (tool.pdf) tool.pdf.doc.destroy().catch(() => {});
    tool.pdf = { name: file.name, doc, pages: doc.numPages };
    tool.pdfOpts.all = true; tool.pdfOpts.range = '';
    tool.pdfResult = null;
    sound('tap');
  } catch (e) {
    const name = e?.name || '';
    throw Error(name === 'PasswordException' ? 'This PDF is password-protected. Remove the password in your PDF viewer and try again.' : name === 'InvalidPDFException' ? 'This file could not be read as a PDF.' : `The PDF could not be opened. ${e.message || ''}`.trim());
  } finally { tool.busy = false; await render(); }
}
async function pdfSave() {
  let pages;
  try { pages = selectedPages(); } catch (e) { toast(e.message); sound('attention'); $('#pdf-range')?.focus(); return; }
  const target = await call('toolsPngFolder');
  if (!target) return;
  const status = $('#pdf-status'), total = tool.pdf.pages, digits = String(total).length;
  tool.busy = true; tool.pdfResult = null;
  document.querySelectorAll('[data-action="pdf-save"],[data-action="pdf-pick"]').forEach(b => b.disabled = true);
  const files = [];
  try {
    for (let i = 0; i < pages.length; i++) {
      if (status.isConnected) status.textContent = `Saving page ${pages[i]} (${i + 1} of ${pages.length})…`;
      const page = await tool.pdf.doc.getPage(pages[i]);
      const { viewport } = pdfScaleFor(page, tool.pdfOpts.dpi);
      const canvas = canvasOf(Math.ceil(viewport.width), Math.ceil(viewport.height));
      await page.render({ canvas, viewport, background: tool.pdfOpts.transparent ? 'rgba(0,0,0,0)' : 'rgb(255,255,255)' }).promise;
      const data = await canvasBytes(canvas);
      canvas.width = canvas.height = 0;
      page.cleanup();
      const r = await call('toolsWritePng', { token: target.token, baseName: tool.pdf.name, page: pages[i], digits: Math.max(digits, 2), data, last: i === pages.length - 1 });
      files.push(r.file);
    }
    tool.pdfResult = { folder: target.folder, files };
    sound('success'); toast(`Saved ${files.length} PNG${files.length === 1 ? '' : 's'}.`);
  } finally { tool.busy = false; await render(); }
}

// ---------- PNG to ICO ----------
function squareOf(bitmap, size, fit) {
  const out = canvasOf(size, size), ctx = out.getContext('2d');
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  const { width: w, height: h } = bitmap;
  let sx = 0, sy = 0, sw = w, sh = h, dx = 0, dy = 0, dw = size, dh = size;
  if (fit === 'fill') { const s = Math.min(w, h); sx = (w - s) / 2; sy = (h - s) / 2; sw = sh = s; }
  else { const k = size / Math.max(w, h); dw = Math.max(1, Math.round(w * k)); dh = Math.max(1, Math.round(h * k)); dx = Math.floor((size - dw) / 2); dy = Math.floor((size - dh) / 2); }
  // Halve step by step first so large pictures shrink to small icons without jagged edges.
  let cur = bitmap, cx = sx, cy = sy, cw = sw, ch = sh;
  while (cw / 2 >= dw && ch / 2 >= dh && cw > 2 && ch > 2) {
    const nw = Math.ceil(cw / 2), nh = Math.ceil(ch / 2), step = canvasOf(nw, nh), sctx = step.getContext('2d');
    sctx.imageSmoothingEnabled = true; sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(cur, cx, cy, cw, ch, 0, 0, nw, nh);
    cur = step; cx = 0; cy = 0; cw = nw; ch = nh;
  }
  ctx.drawImage(cur, cx, cy, cw, ch, dx, dy, dw, dh);
  return out;
}
function buildIco(images) {
  const header = 6 + images.length * 16;
  const total = header + images.reduce((n, i) => n + i.bytes.length, 0);
  const buf = new Uint8Array(total), view = new DataView(buf.buffer);
  view.setUint16(0, 0, true); view.setUint16(2, 1, true); view.setUint16(4, images.length, true);
  let offset = header;
  images.forEach((img, i) => {
    const at = 6 + i * 16;
    buf[at] = img.size >= 256 ? 0 : img.size; buf[at + 1] = img.size >= 256 ? 0 : img.size;
    view.setUint16(at + 4, 1, true); view.setUint16(at + 6, 32, true);
    view.setUint32(at + 8, img.bytes.length, true); view.setUint32(at + 12, offset, true);
    buf.set(img.bytes, offset); offset += img.bytes.length;
  });
  return buf;
}
const chosenSizes = () => ICO_SIZES.filter(s => tool.icoOpts.sizes.has(s));
function icoPage() {
  const i = tool.ico, o = tool.icoOpts;
  $('#app').innerHTML = `<div class="profile tool">${toolHeader('PNG to ICO', 'Choose a PNG and save a Windows icon that contains every size you tick.')}
  <section class="panel tool-panel"><h2>1. Choose a PNG</h2><div class="row"><button class="primary" data-action="ico-pick" ${tool.busy ? 'disabled' : ''}>${i ? 'Choose a different PNG' : 'Choose PNG…'}</button>${i ? `<span><strong>${esc(i.name)}</strong> · ${i.width} × ${i.height} pixels</span>` : '<span class="subtle">Nothing chosen yet.</span>'}</div></section>
  ${i ? `<section class="panel tool-panel"><h2>2. Sizes</h2><fieldset><legend>Include these sizes (pixels)</legend><div class="segmented" id="ico-sizes">${ICO_SIZES.map(s => `<label><input type="checkbox" name="ico-size" value="${s}" ${o.sizes.has(s) ? 'checked' : ''}>${s}</label>`).join('')}</div></fieldset>
   <fieldset><legend>If the picture is not square</legend><div class="segmented"><label><input type="radio" name="ico-fit" value="fit" ${o.fit === 'fit' ? 'checked' : ''}>Keep it all, add transparent padding</label><label><input type="radio" name="ico-fit" value="fill" ${o.fit === 'fill' ? 'checked' : ''}>Crop to a centred square</label></div></fieldset>
   <p class="subtle" id="ico-note" role="status"></p>
   <div class="ico-previews checker" id="ico-previews" aria-label="Preview of each icon size"></div>
   <div class="actions tool-actions"><span class="subtle" id="ico-status" role="status"></span><span class="spacer"></span><button class="primary" data-action="ico-save" ${tool.busy ? 'disabled' : ''}>Save ICO…</button></div></section>` : ''}
  ${tool.icoResult ? `<section class="panel tool-panel tool-done"><h2>Saved</h2><p><strong>${esc(tool.icoResult.name)}</strong> was saved with ${tool.icoResult.sizes.join(', ')} px.${/\.zip$/i.test(tool.icoResult.name) ? ' Open the zip to get the .ico file; this view can only hand icons over inside a zip.' : ''}</p></section>` : ''}</div>`;
  if (i) icoPreviews();
}
function icoPreviews() {
  const box = $('#ico-previews'), note = $('#ico-note'), i = tool.ico;
  if (!box) return;
  const sizes = chosenSizes();
  box.replaceChildren();
  const largest = sizes.length ? Math.max(...sizes) : 0;
  const notes = [];
  if (!sizes.length) notes.push('Tick at least one size.');
  if (largest && Math.max(i.width, i.height) < largest) notes.push(`This picture is smaller than ${largest} px, so the larger sizes will look soft. A 256 × 256 or larger PNG gives the best result.`);
  if (i.width !== i.height) notes.push(i.width > i.height * 4 || i.height > i.width * 4 ? 'This picture is very wide or tall; it will become small inside a square icon.' : 'This picture is not square.');
  note.textContent = notes.join(' ');
  for (const s of sizes) {
    const c = squareOf(i.bitmap, s, tool.icoOpts.fit);
    c.setAttribute('aria-label', `${s} pixel icon`);
    const fig = document.createElement('figure'), cap = document.createElement('figcaption');
    cap.textContent = `${s}`;
    fig.append(c, cap); box.append(fig);
  }
}
async function icoPick() {
  const file = await call('toolsPngOpen');
  if (!file) return;
  try {
    const blob = bytesToBlob(file.data, 'image/png');
    const bitmap = await createImageBitmap(blob);
    if (tool.ico) tool.ico.bitmap.close?.();
    tool.ico = { name: file.name, bitmap, width: bitmap.width, height: bitmap.height };
    tool.icoResult = null;
    sound('tap');
  } catch { throw Error('This PNG could not be read. Try opening and re-saving it in an image editor.'); }
  await render();
}
async function icoSave() {
  const sizes = chosenSizes();
  if (!sizes.length) { toast('Tick at least one size.'); sound('attention'); return; }
  tool.busy = true;
  document.querySelectorAll('[data-action="ico-save"],[data-action="ico-pick"]').forEach(b => b.disabled = true);
  try {
    const st = $('#ico-status'); if (st) st.textContent = 'Building icon…';
    const images = [];
    for (const s of sizes) images.push({ size: s, bytes: await canvasBytes(squareOf(tool.ico.bitmap, s, tool.icoOpts.fit)) });
    const r = await call('toolsSaveIco', { name: tool.ico.name, data: buildIco(images) });
    if (r) { tool.icoResult = { name: r.name, sizes }; sound('success'); toast(/\.zip$/i.test(r.name) ? 'Icon saved inside a zip.' : 'Icon saved.'); }
  } finally { tool.busy = false; await render(); }
}

// ---------- Events ----------
document.addEventListener('click', async event => {
  const restart = event.target.closest('[data-action="craft-restart"]');
  if (restart) {
    const rec = craftFrames.get(restart.dataset.id);
    if (rec && await confirmModal('Restart this tool?', 'Anything you have not saved in it will be lost.', 'Restart')) { rec.ready = false; clearTimeout(rec.readyTimer); rec.readyTimer = setTimeout(() => markCraftReady(restart.dataset.id), 15000); rec.frame.src = rec.frame.src; placeCrafts(); }
    return;
  }
  const b = event.target.closest('[data-action^="pdf-"],[data-action^="ico-"]');
  if (!b || b.disabled || tool.busy) return;
  try {
    const a = b.dataset.action;
    if (a === 'pdf-pick') await pdfPick();
    if (a === 'pdf-save') await pdfSave();
    if (a === 'ico-pick') await icoPick();
    if (a === 'ico-save') await icoSave();
  } catch (e) { tool.busy = false; toast(e.message); sound('attention'); if (mode.startsWith('tool-')) render(); }
});
document.addEventListener('change', event => {
  const t = event.target;
  if (t.name === 'pdf-scope') { tool.pdfOpts.all = t.value === 'all'; const r = $('#pdf-range'); r.disabled = tool.pdfOpts.all; if (!tool.pdfOpts.all) r.focus(); updatePdfNotes(); schedulePreview(); }
  if (t.id === 'pdf-dpi') { tool.pdfOpts.dpi = Number(t.value); updatePdfNotes(); }
  if (t.id === 'pdf-transparent') { tool.pdfOpts.transparent = t.checked; schedulePreview(); }
  if (t.name === 'ico-size') { t.checked ? tool.icoOpts.sizes.add(Number(t.value)) : tool.icoOpts.sizes.delete(Number(t.value)); icoPreviews(); }
  if (t.name === 'ico-fit') { tool.icoOpts.fit = t.value; icoPreviews(); }
});
document.addEventListener('input', event => {
  if (event.target.id === 'pdf-range') { tool.pdfOpts.range = event.target.value; updatePdfNotes(); schedulePreview(); }
});
