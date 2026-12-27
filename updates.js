/* Updates section of Settings (desktop app only). The checking, downloading and swapping all happen in src/updater.cjs (main process);
   this file draws the section and sends what was typed. The web and iPhone versions have no updater, so the section removes itself there. */
let UP = null; // last view from updateState / the update events

const upSize = n => `${Math.round((n || 0) / 1048576)} MB`;
const upDate = iso => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function upSummary(U) {
  const here = U.current ? `This build: ${esc(U.current.sha)}, made ${esc(upDate(U.current.builtAt))}.` : '';
  const newer = U.available ? ` The newer one is ${esc(U.available.sha)}, made ${esc(upDate(U.available.builtAt))}.` : '';
  if (!U.supported) return `<p class="subtle">${esc(U.note)}</p>`;
  const when = U.lastCheck ? ` Last checked ${esc(upDate(new Date(U.lastCheck).toISOString()))}.` : '';
  const text = {
    checking: 'Checking GitHub for a newer build…',
    downloading: `Downloading the new build: ${upSize(U.progress?.done)} of ${upSize(U.progress?.total)}.`,
    ready: U.auto ? 'A newer build is downloaded. It goes in when you close BurgerBoss, or you can restart now.' : 'A newer build is downloaded. Restart whenever you want it.',
    available: 'A newer build is out. Automatic downloads are off, so it waits until you ask for it.',
    current: 'You are on the newest build.' + when,
    error: esc(U.error || 'The update check did not work.'),
    idle: U.lastCheck ? 'Nothing newer the last time we looked.' + when : 'BurgerBoss looks for a newer build a few seconds after it opens.'
  }[U.status] || '';
  return `<p class="${U.status === 'error' ? 'form-error' : 'subtle'}" ${U.status === 'error' ? 'role="alert"' : ''}>${text}</p><p class="subtle">${here}${newer}</p>
    ${U.status === 'downloading' ? `<progress max="${U.progress?.total || 1}" value="${U.progress?.done || 0}" aria-label="Download progress"></progress>` : ''}`;
}

function upPaint() {
  const box = $('#up-settings'); if (!box || !UP) return;
  const U = UP, busy = U.status === 'checking' || U.status === 'downloading';
  const keep = box.querySelector('#up-form'); // keep what is being typed while progress events redraw the top
  let top = box.querySelector('#up-top');
  if (!keep) {
    box.innerHTML = `<h2>Updates</h2><div id="up-top"></div>
      ${U.supported ? `<form id="up-form" autocomplete="off">
        <label class="check"><input name="auto" type="checkbox" ${U.auto ? 'checked' : ''}>Download new builds by themselves and put them in when I close BurgerBoss</label>
        <label>GitHub access token<input name="token" type="password" placeholder="${U.hasToken ? 'Saved. Type to replace it.' : 'github_pat_…'}" autocomplete="new-password" spellcheck="false"></label>
        <p class="subtle">BurgerBoss lives in a private GitHub repository, so it needs a token to see new builds. On GitHub, make a fine-grained token that can only read the contents of Toogap/ScheduleGenie, and paste it here once. Windows keeps it encrypted on this computer, and it is only ever sent to api.github.com.</p>
        <p class="form-error" role="alert"></p>
        <div class="row"><button class="primary">Save update settings</button>${U.hasToken ? '<button type="button" data-action="up-clear">Remove the token</button>' : ''}</div></form>` : ''}`;
    top = box.querySelector('#up-top');
  }
  top.innerHTML = upSummary(U) + (U.supported ? `<div class="row">
    <button type="button" data-action="up-check" ${busy ? 'disabled' : ''}>Check now</button>
    ${U.status === 'available' ? '<button type="button" class="primary" data-action="up-download">Download it</button>' : ''}
    ${U.status === 'ready' ? '<button type="button" class="primary" data-action="up-install">Restart and update</button>' : ''}</div>` : '');
}

async function updatesSettingsPanel() {
  const box = $('#up-settings'); if (!box) return;
  if (typeof isDesktop === 'function' && !isDesktop()) { box.remove(); return; }
  try { UP = await call('updateState'); } catch { box.remove(); return; }
  upPaint();
}

window.genie.onUpdate?.(view => {
  const was = UP?.status;
  UP = view;
  upPaint();
  if (view.status === 'ready' && was && was !== 'ready') toast(view.auto ? 'A newer BurgerBoss is downloaded. It goes in when you close the app.' : 'A newer BurgerBoss is downloaded. Restart from Settings when you want it.');
});

document.addEventListener('click', async event => {
  const b = event.target.closest('[data-action^="up-"]'); if (!b || b.disabled) return;
  const a = b.dataset.action, err = b.closest('form')?.querySelector('.form-error');
  try {
    if (a === 'up-check') { b.disabled = true; UP = await call('updateCheck'); upPaint(); }
    if (a === 'up-download') { b.disabled = true; UP = await call('updateDownload'); upPaint(); }
    if (a === 'up-install') { b.disabled = true; await call('updateInstall'); toast('Restarting to finish the update…'); }
    if (a === 'up-clear') { UP = await call('updateSave', { clearToken: true }); $('#up-form')?.remove(); upPaint(); toast('Token removed.'); }
  } catch (e) { if (err) err.textContent = e.message; else toast(e.message); sound('attention'); b.disabled = false; }
});

document.addEventListener('submit', async event => {
  const f = event.target; if (f.id !== 'up-form') return;
  const error = f.querySelector('.form-error'), d = Object.fromEntries(new FormData(f));
  if (error) error.textContent = '';
  try {
    UP = await call('updateSave', { auto: !!d.auto, token: d.token || undefined });
    f.remove(); upPaint(); // draw the form again so the token box and its buttons match what was saved
    sound('success'); toast(d.token ? 'Token saved. Checking for a newer build…' : 'Update settings saved.');
    if (d.token) { UP = await call('updateCheck'); upPaint(); }
  } catch (e) { if (error) error.textContent = e.message; sound('attention'); }
});
