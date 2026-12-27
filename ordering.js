/* Ordering tab: build the truck order from the vendor's order guide. The guide is read and the products sorted into small
   categories in src/ordering.cjs; this file draws the order screen and sends quantities as they are typed. */
let OR = null;                                  // last reply from orderingState
let orGroup = 'All', orSearch = '', orOnlyOrder = false, orHistoryOpen = null;
const orTimers = new Map();

const orNum = n => n == null ? '—' : String(Math.round(n * 100) / 100);
const orSlug = s => 'or-' + s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const orDate = iso => new Date(iso.length === 10 ? iso + 'T12:00Z' : iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', ...(iso.length === 10 ? { timeZone: 'UTC' } : {}) });

async function orderingPage() {
  try { OR = await call('orderingState'); }
  catch (e) { $('#app').innerHTML = `<div class="profile"><p class="form-error" role="alert">${esc(e.message)}</p></div>`; return; }
  if (mode !== 'ordering') return;
  const G = OR.guide;
  const head = `<div class="row between or-head"><div><div class="eyebrow">Ordering</div><h1>The truck order.</h1><p class="muted">${G ? `From the ${esc(G.vendor || 'vendor')} order guide${G.date ? ` of ${esc(orDate(G.date))}` : ''}, sorted into small categories so nothing gets missed. Pick quantities, review, then print, copy or download it.` : 'Upload your order guide and every product is sorted into small categories, ready to order.'}</p></div>
    <div class="row"><button class="quiet" data-action="or-guide">⇪ ${G ? 'Upload a newer order guide' : 'Upload order guide (PDF)'}</button></div></div>`;
  if (!G) {
    $('#app').innerHTML = `<div class="profile ordering">${head}<div class="empty"><strong>No order guide yet.</strong><br>Save the Order Guide from the inventory system as a PDF and upload it here. Every product is sorted into categories like Produce, Freestyle Flavor Shots, Cups &amp; Lids and Gloves.<div class="row or-empty-actions"><button class="primary" data-action="or-guide">⇪ Upload order guide (PDF)</button></div></div>${orHistoryHtml()}</div>`;
    return;
  }
  const tabs = ['All', ...OR.groups.filter(g => OR.categories.some(c => c.group === g))].map(g => `<button type="button" role="tab" class="${orGroup === g ? 'active' : ''}" aria-selected="${orGroup === g}" data-action="or-group" data-id="${esc(g)}">${esc(g)}</button>`).join('');
  const sugg = G.items.filter(i => i.suggest > 0 && !OR.draft.qty[i.code]).length;
  $('#app').innerHTML = `<div class="profile ordering">${head}
    <div class="or-tools"><div class="tabs or-tabs" role="tablist" aria-label="Product groups">${tabs}</div>
      <div class="row or-filters"><label class="or-search"><span class="sr-only">Search products</span><input id="or-search" type="search" placeholder="Search name or product #" value="${esc(orSearch)}" autocomplete="off"></label>
      <label class="check"><input type="checkbox" data-or="only" ${orOnlyOrder ? 'checked' : ''}>Only what's in the order</label>
      <button type="button" data-action="or-suggest-all" ${sugg ? '' : 'disabled'} title="Fills every empty quantity with the guide's 4-week average minus what is on hand">Fill ${sugg} suggestion${sugg === 1 ? '' : 's'}</button></div></div>
    <div class="or-layout"><nav class="or-cats" aria-label="Categories">${orCatsHtml()}</nav><div class="or-list" id="or-list">${orListHtml()}</div></div>
    ${orHistoryHtml()}
    <div class="or-bar" id="or-bar">${orBarHtml()}</div></div>`;
}

function orVisible(it) {
  if (orGroup !== 'All' && it.group !== orGroup) return false;
  if (orOnlyOrder && !OR.draft.qty[it.code]) return false;
  if (orSearch) { const q = orSearch.toLowerCase(); if (!it.name.toLowerCase().includes(q) && !it.code.toLowerCase().includes(q) && !it.cat.toLowerCase().includes(q)) return false; }
  return true;
}
function orCatsHtml() {
  let html = '', group = null;
  for (const c of OR.categories) {
    if (orGroup !== 'All' && c.group !== orGroup) continue;
    const items = OR.guide.items.filter(i => i.cat === c.name);
    const shown = items.filter(orVisible).length, inOrder = items.filter(i => OR.draft.qty[i.code]).length;
    if (!shown) continue;
    if (c.group !== group) { html += `<h4>${esc(c.group)}</h4>`; group = c.group; }
    html += `<a href="#${orSlug(c.name)}" data-or-cat="${esc(c.name)}"><span>${esc(c.name)}</span>${inOrder ? `<b>${inOrder}</b>` : `<small>${shown}</small>`}</a>`;
  }
  return html || '<p class="subtle">Nothing matches.</p>';
}
function orItemHtml(it) {
  const q = OR.draft.qty[it.code] || '';
  const tags = `${it.special ? '<span class="fs-tag warn" title="Special order">S/O</span>' : ''}${it.isNew ? '<span class="fs-tag good">New</span>' : ''}`;
  const stock = `<span class="or-stock"><b class="${it.onHand != null && it.onHand <= 0 ? 'bad' : ''}">${orNum(it.onHand)}</b> on hand${it.avg4 != null ? ` · <b>${orNum(it.avg4)}</b> 4-wk avg` : ''}</span>`;
  const sug = it.suggest > 0 && !q ? `<button type="button" class="or-sug" data-action="or-suggest" data-id="${esc(it.code)}" title="4-week average minus what is on hand">Use ${it.suggest}</button>` : '';
  return `<div class="or-item ${q ? 'in' : ''}" data-code="${esc(it.code)}"><div class="or-name"><strong>${esc(it.name)}</strong>${tags}<small>#${esc(it.code)} · ${esc(it.pack || '—')}${it.unit ? ' · ' + esc(it.unit) : ''}</small></div>${stock}${sug}
    <div class="or-step"><button type="button" data-action="or-minus" data-id="${esc(it.code)}" aria-label="One less ${esc(it.name)}">−</button><input type="number" inputmode="decimal" min="0" max="9999" step="1" value="${q}" placeholder="0" data-or-qty="${esc(it.code)}" aria-label="Quantity of ${esc(it.name)}"><button type="button" data-action="or-plus" data-id="${esc(it.code)}" aria-label="One more ${esc(it.name)}">+</button></div></div>`;
}
function orListHtml() {
  const out = [];
  for (const c of OR.categories) {
    const items = OR.guide.items.filter(i => i.cat === c.name && orVisible(i));
    if (!items.length) continue;
    out.push(`<section class="panel or-cat" id="${orSlug(c.name)}"><div class="row between"><h2>${esc(c.name)}</h2><span class="subtle">${esc(c.group)} · ${items.length} item${items.length === 1 ? '' : 's'}</span></div>${items.map(orItemHtml).join('')}</section>`);
  }
  return out.join('') || `<div class="empty">${orOnlyOrder ? 'Nothing in the order yet.' : 'No products match.'}</div>`;
}
function orBarHtml() {
  const n = OR.lines.length, units = OR.lines.reduce((t, l) => t + l.qty, 0);
  return `<div><strong>${n} item${n === 1 ? '' : 's'}</strong> <span class="muted">· ${orNum(units)} unit${units === 1 ? '' : 's'}${OR.draft.truck ? ` · truck ${esc(orDate(OR.draft.truck))}` : ''}</span></div>
    <div class="row"><button type="button" data-action="or-clear" ${n ? '' : 'disabled'}>Clear</button><button type="button" class="primary" data-action="or-review" ${n ? '' : 'disabled'}>Review order →</button></div>`;
}
function orHistoryHtml() {
  if (!OR.history.length) return '';
  return `<section class="panel or-history"><h2>Past orders</h2><p class="subtle">Orders you marked as placed. Reuse one to start the next order from it.</p>${OR.history.map(h => {
    const open = orHistoryOpen === h.id, units = h.items.reduce((t, i) => t + i.qty, 0);
    return `<div class="or-past ${open ? 'open' : ''}"><div class="row between"><button class="link" data-action="or-history" data-id="${h.id}" aria-expanded="${open}">${esc(orDate(h.saved))}</button><span class="subtle">${h.truck ? 'Truck ' + esc(orDate(h.truck)) + ' · ' : ''}${h.items.length} items · ${orNum(units)} units</span><span class="row"><button class="tiny" data-action="or-reuse" data-id="${h.id}">Reuse</button><button class="tiny danger" data-action="or-delete" data-id="${h.id}">Delete</button></span></div>
      ${open ? `${h.note ? `<p class="subtle">${esc(h.note)}</p>` : ''}<table class="sh-table"><tbody>${h.items.map(i => `<tr><td>#${esc(i.code)}</td><td>${esc(i.name)}</td><td><small>${esc(i.pack)}</small></td><td><strong>${orNum(i.qty)}</strong></td></tr>`).join('')}</tbody></table>` : ''}</div>`;
  }).join('')}</section>`;
}

// Redraws only what a quantity change touches, so typing keeps its place and focus.
function orRefresh(code) {
  const it = OR.guide.items.find(i => i.code === code);
  const row = document.querySelector(`.or-item[data-code="${CSS.escape(code)}"]`);
  if (row && it) {
    const focused = document.activeElement?.dataset?.orQty === code;
    if (!focused) { row.outerHTML = orItemHtml(it); } else row.classList.toggle('in', !!OR.draft.qty[code]);
  }
  OR.lines = Object.entries(OR.draft.qty).map(([c, qty]) => ({ code: c, qty }));
  $('#or-bar').innerHTML = orBarHtml();
  const nav = document.querySelector('.or-cats'); if (nav) nav.innerHTML = orCatsHtml();
}
function orSet(code, qty, now) {
  const q = Math.max(0, Math.min(9999, Math.round((Number(qty) || 0) * 100) / 100));
  if (q > 0) OR.draft.qty[code] = q; else delete OR.draft.qty[code];
  orRefresh(code);
  clearTimeout(orTimers.get(code));
  const send = () => call('orderingSetQty', { code, qty: q }).catch(e => { toast(e.message); sound('attention'); });
  if (now) send(); else orTimers.set(code, setTimeout(send, 350));
}

// ---- Review, print, copy, download
function orLinesFull() { return OR.guide.items.filter(i => OR.draft.qty[i.code]).map(i => ({ ...i, qty: OR.draft.qty[i.code] })); }
function orText() {
  const lines = orLinesFull();
  return [`Truck order${OR.draft.truck ? ' for ' + orDate(OR.draft.truck) : ''} · ${OR.guide.vendor || ''}`.trim(), ...lines.map(l => `${l.code}\t${orNum(l.qty)}\t${l.name} (${l.pack})`), ...(OR.draft.note ? ['', 'Note: ' + OR.draft.note] : [])].join('\n');
}
function orReview() {
  const lines = orLinesFull();
  const byCat = OR.categories.map(c => ({ c, rows: lines.filter(l => l.cat === c.name) })).filter(x => x.rows.length);
  modal(`<form id="or-review-form" class="or-review"><div class="eyebrow">Ordering / Review</div><h2>${lines.length} item${lines.length === 1 ? '' : 's'} for ${esc(OR.guide.vendor || 'the vendor')}</h2>
    <div class="form-grid"><label>Truck date<input type="date" name="truck" value="${esc(OR.draft.truck || '')}"></label><label>Note for the order<input name="note" maxlength="1000" value="${esc(OR.draft.note || '')}" placeholder="Optional"></label></div>
    <div class="or-review-list">${byCat.map(x => `<h3>${esc(x.c.name)}</h3><table class="sh-table"><tbody>${x.rows.map(l => `<tr><td><small>#${esc(l.code)}</small></td><td>${esc(l.name)}<br><small>${esc(l.pack)}</small></td><td class="or-q">${orNum(l.qty)}</td></tr>`).join('')}</tbody></table>`).join('')}</div>
    <div class="or-send"><button type="button" class="primary" disabled title="Connects once the Performance Foodservice API key is added">Send to Performance</button><span class="subtle">Sending straight to the vendor is coming once there's an API key. For now, place it the usual way:</span></div>
    <p class="form-error" role="alert"></p>
    <div class="actions or-review-actions"><button type="button" data-action="or-print">Print</button><button type="button" data-action="or-copy">Copy</button><button type="button" data-action="or-csv">Download CSV</button><span class="spacer"></span><button type="button" data-action="close-modal">Keep editing</button><button class="primary" type="submit" title="Keeps a copy in Past orders and starts a fresh order">Mark as ordered</button></div></form>`);
}
async function orSaveDraftFields() {
  const f = $('#or-review-form'); if (!f) return;
  const d = Object.fromEntries(new FormData(f));
  OR.draft.truck = d.truck || null; OR.draft.note = d.note || '';
  await call('orderingDraft', { truck: OR.draft.truck, note: OR.draft.note });
}
function orPrint() {
  const lines = orLinesFull();
  document.getElementById('or-print')?.remove();
  const box = document.createElement('div'); box.id = 'or-print';
  box.innerHTML = `<h1>Truck order${OR.draft.truck ? ' · ' + esc(orDate(OR.draft.truck)) : ''}</h1><p>${esc(OR.guide.vendor || '')}${OR.guide.store ? ' · ' + esc(OR.guide.store) : ''} · printed ${esc(new Date().toLocaleString('en-US'))}</p>${OR.draft.note ? `<p><strong>Note:</strong> ${esc(OR.draft.note)}</p>` : ''}
    <table><thead><tr><th>Product #</th><th>Product</th><th>Pack</th><th>Qty</th></tr></thead><tbody>${OR.categories.map(c => { const rows = lines.filter(l => l.cat === c.name); return rows.length ? `<tr class="or-pcat"><th colspan="4">${esc(c.name)}</th></tr>${rows.map(l => `<tr><td>${esc(l.code)}</td><td>${esc(l.name)}</td><td>${esc(l.pack)}</td><td>${orNum(l.qty)}</td></tr>`).join('')}` : ''; }).join('')}</tbody></table>`;
  document.body.append(box); document.body.classList.add('or-printing');
  const done = () => { document.body.classList.remove('or-printing'); box.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
  setTimeout(() => { if (document.body.classList.contains('or-printing') && !matchMedia('print').matches) done(); }, 1500);
}
async function orCopy() {
  const text = orText();
  try { await navigator.clipboard.writeText(text); toast('Order copied.'); sound('success'); }
  catch {
    const t = document.createElement('textarea'); t.value = text; t.className = 'or-copybox'; $('#or-review-form')?.append(t); t.select();
    const ok = document.execCommand?.('copy'); toast(ok ? 'Order copied.' : 'Select the text below and copy it.'); if (ok) t.remove();
  }
}

// ---------- Events ----------
document.addEventListener('click', async event => {
  const b = event.target.closest('[data-action^="or-"]'); if (!b || b.disabled) return;
  const a = b.dataset.action, id = b.dataset.id;
  try {
    if (a === 'or-guide') {
      b.disabled = true;
      try {
        const r = await call('orderingGuideOpen'); if (!r) return;
        await orderingPage(); sound('success');
        toast(`${r.items} products in ${r.categories} categories${r.dropped ? `; ${r.dropped} no longer on the guide were taken out of the order` : ''}.`);
      } finally { b.disabled = false; }
    }
    if (a === 'or-group') { orGroup = id; await orderingPage(); }
    if (a === 'or-plus' || a === 'or-minus') { const cur = OR.draft.qty[id] || 0; orSet(id, a === 'or-plus' ? Math.floor(cur) + 1 : Math.max(0, cur % 1 ? Math.floor(cur) : cur - 1), true); sound('tick'); }
    if (a === 'or-suggest') { const it = OR.guide.items.find(i => i.code === id); orSet(id, it.suggest, true); sound('tick'); }
    if (a === 'or-suggest-all') {
      const codes = OR.guide.items.filter(orVisible).map(i => i.code);
      const r = await call('orderingUseSuggestions', { codes }); await orderingPage(); sound('success');
      toast(r.filled ? `Filled ${r.filled} suggestion${r.filled === 1 ? '' : 's'}. Check them before ordering.` : 'No suggestions to fill.');
    }
    if (a === 'or-clear') {
      if (!await confirmModal('Clear the order?', 'Every quantity goes back to zero. Past orders are not affected.', 'Clear order')) return;
      await call('orderingClear'); await orderingPage(); sound('soft');
    }
    if (a === 'or-review') { for (const [code, t] of orTimers) { clearTimeout(t); await call('orderingSetQty', { code, qty: OR.draft.qty[code] || 0 }); } orTimers.clear(); orReview(); }
    if (a === 'or-print') { await orSaveDraftFields(); orPrint(); }
    if (a === 'or-copy') { await orSaveDraftFields(); await orCopy(); }
    if (a === 'or-csv') { await orSaveDraftFields(); const r = await call('orderingExport'); if (r) { toast(`Saved ${r.file}.`); sound('success'); } }
    if (a === 'or-history') { orHistoryOpen = orHistoryOpen === id ? null : id; await orderingPage(); }
    if (a === 'or-reuse') {
      if (OR.lines.length && !await confirmModal('Replace the current order?', 'The quantities from that past order replace what is in the order now.', 'Reuse order')) return;
      const r = await call('orderingReuse', { id }); orGroup = 'All'; await orderingPage(); sound('success');
      toast(`${r.items} item${r.items === 1 ? '' : 's'} copied into the order${r.missing ? `; ${r.missing} are no longer on the guide` : ''}.`);
    }
    if (a === 'or-delete') {
      if (!await confirmModal('Delete this past order?', 'It is removed from Past orders. This cannot be undone.', 'Delete')) return;
      await call('orderingDeleteHistory', { id }); await orderingPage(); sound('soft');
    }
  } catch (e) { const err = b.closest('form')?.querySelector('.form-error'); if (err) err.textContent = e.message; else toast(e.message); sound('attention'); }
});
document.addEventListener('input', event => {
  const t = event.target;
  if (t.dataset?.orQty) { orSet(t.dataset.orQty, t.value === '' ? 0 : t.value); return; }
  if (t.id === 'or-search') {
    orSearch = t.value;
    $('#or-list').innerHTML = orListHtml();
    document.querySelector('.or-cats').innerHTML = orCatsHtml();
  }
});
document.addEventListener('change', event => {
  const t = event.target;
  if (t.dataset?.orQty) { const code = t.dataset.orQty; clearTimeout(orTimers.get(code)); orSet(code, t.value === '' ? 0 : t.value, true); }
  if (t.dataset?.or === 'only') { orOnlyOrder = t.checked; $('#or-list').innerHTML = orListHtml(); document.querySelector('.or-cats').innerHTML = orCatsHtml(); }
});
document.addEventListener('focusout', event => { const t = event.target; if (t.dataset?.orQty) { const it = OR?.guide?.items.find(i => i.code === t.dataset.orQty); const row = t.closest('.or-item'); if (it && row) setTimeout(() => { if (!row.contains(document.activeElement)) row.outerHTML = orItemHtml(it); }, 0); } });
document.addEventListener('submit', async event => {
  const f = event.target; if (f.id !== 'or-review-form') return;
  const err = f.querySelector('.form-error');
  try {
    await orSaveDraftFields();
    const r = await call('orderingSave');
    $('#modal').close(); await orderingPage(); sound('success');
    toast(`Order with ${r.items} item${r.items === 1 ? '' : 's'} saved to Past orders. A fresh order is ready.`);
  } catch (e) { if (err) err.textContent = e.message; sound('attention'); }
});
