/* Employee Database password lock (desktop app only).
   The password check, the emailed reset code and the mail settings all live in src/employee-lock.cjs (main process);
   this file only draws the screens and sends what was typed. The web and iPhone versions have no lock. */
let LK = null; // last reply from lockState
let lkStage = 'ask'; // 'ask' (password or first-time setup) | 'code' (enter the emailed code)
let lkSentTo = '';
const lkGuarded = m => m === 'roster' || m === 'profile' || m === 'import';

async function lockInfo() {
  if (typeof isDesktop === 'function' && !isDesktop()) return LK = { configured: false, unlocked: true, unsupported: true };
  try { return LK = await call('lockState'); }
  catch { return LK = { configured: false, unlocked: true, unsupported: true }; }
}

function lockPage(L) {
  const m = L.configured ? (lkStage === 'code' ? 'code' : 'unlock') : 'setup';
  const head = (eyebrow, title, text) => `<div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p class="muted">${text}</p>`;
  let body;
  if (m === 'setup') {
    body = `${head('Employee Database', 'Lock the doors before anyone gets curious.', 'Choose a password for the Employee Database. You will enter it each time BurgerBoss is opened and you want in.')}
    <form id="lk-setup-form" class="panel lock-card" autocomplete="off">
      <label>Password<input name="password" type="password" minlength="6" required autocomplete="new-password" autofocus></label>
      <label>Type it again<input name="again" type="password" minlength="6" required autocomplete="new-password"></label>
      <label>Recovery email<input name="email" type="email" required placeholder="you@${esc(L.domain)}" autocomplete="off"></label>
      <p class="subtle">If you forget the password, a one-time reset code is emailed to this address. It must be an @${esc(L.domain)} address.</p>
      <p class="form-error" role="alert"></p><button class="primary">Set password and open</button></form>`;
  } else if (m === 'unlock') {
    body = `${head('Employee Database', 'Locked. Naturally.', 'Enter the password to see your employees.')}
    <form id="lk-unlock-form" class="panel lock-card">
      <label>Password<input name="password" type="password" required autocomplete="current-password" autofocus></label>
      <p class="form-error" role="alert"></p>
      <div class="row between"><button type="button" class="quiet" data-action="lk-forgot">Forgot password?</button><button class="primary">Unlock</button></div></form>`;
  } else {
    body = `${head('Employee Database', 'Check your email.', `A reset code was sent to ${esc(lkSentTo || L.emailMasked)}. It works once and expires in 15 minutes.`)}
    <form id="lk-reset-form" class="panel lock-card" autocomplete="off">
      <label>Reset code<input name="code" inputmode="numeric" pattern="[0-9 ]{8,10}" maxlength="10" required autofocus></label>
      <label>New password<input name="password" type="password" minlength="6" required autocomplete="new-password"></label>
      <label>Type it again<input name="again" type="password" minlength="6" required autocomplete="new-password"></label>
      <p class="form-error" role="alert"></p>
      <div class="row between"><button type="button" class="quiet" data-action="lk-back">Back</button><button type="button" class="quiet" data-action="lk-forgot">Send a new code</button><button class="primary">Set new password</button></div></form>`;
  }
  $('#app').innerHTML = `<div class="profile lock-page">${body}</div>`;
  $('#app form input')?.focus();
}

// The Settings section: change the password, and the mail account that sends reset codes.
async function lockSettingsPanel() {
  const box = $('#lk-settings'); if (!box) return;
  const L = await lockInfo(); if (L.unsupported) { box.remove(); return; }
  let M; try { M = await call('lockMailState'); } catch (e) { box.textContent = e.message; return; }
  const open = !L.configured || L.unlocked, off = open ? '' : 'disabled';
  box.innerHTML = `<h2>Employee Database password</h2>
    ${L.configured ? (L.unlocked ? `<form id="lk-change-form" autocomplete="off"><p class="subtle">Recovery email: ${esc(L.email)}</p>
      <div class="form-grid"><label>Current password<input name="oldPassword" type="password" required autocomplete="current-password"></label>
      <label>New password (leave blank to keep it)<input name="password" type="password" minlength="6" autocomplete="new-password"></label>
      <label class="full">Recovery email (@${esc(L.domain)})<input name="email" type="email" value="${esc(L.email)}" required></label></div>
      <p class="form-error" role="alert"></p><div class="row"><button class="primary">Save password settings</button><button type="button" data-action="lk-lock">Lock now</button></div></form>`
      : `<p class="subtle">The Employee Database is locked. Open it and enter the password to change these settings.</p><button data-action="roster">Open Employee Database</button>`)
      : '<p class="subtle">No password yet. You will be asked to choose one the first time you open the Employee Database.</p>'}
    <h2>Password recovery email</h2>
    <p class="subtle">To email a reset code, BurgerBoss needs a mail account to send from (for example, a work mailbox with an app password). The account password is stored encrypted by Windows and is only used to send the code. ${M.ready ? '<strong>Email is set up.</strong>' : 'Email is not set up yet.'}${open ? '' : ' Unlock the Employee Database to change it.'}</p>
    <form id="lk-mail-form" autocomplete="off"><div class="form-grid">
      <label>Mail server<input name="host" required placeholder="smtp.office365.com" value="${esc(M.host)}" ${off}></label>
      <label>Port<input name="port" type="number" min="1" max="65535" required value="${M.port}" ${off}></label>
      <label class="check full"><input name="secure" type="checkbox" ${M.secure ? 'checked' : ''} ${off}>Use SSL from the start (port 465). Leave unchecked for port 587.</label>
      <label>Account name<input name="user" placeholder="you@${esc(L.domain)}" value="${esc(M.user)}" autocomplete="off" ${off}></label>
      <label>Account password<input name="pass" type="password" placeholder="${M.hasPassword ? 'Saved. Type to replace it.' : ''}" autocomplete="new-password" ${off}></label>
      <label class="full">Send from<input name="from" placeholder="same as the account name" value="${esc(M.from)}" ${off}></label></div>
      <p class="form-error" role="alert"></p>
      <div class="row"><button class="primary" ${off}>Save email settings</button><button type="button" data-action="lk-test" ${open && L.configured ? '' : 'disabled'}>Send a test email</button></div></form>`;
}

document.addEventListener('click', async event => {
  const b = event.target.closest('[data-action^="lk-"]'); if (!b || b.disabled) return;
  const a = b.dataset.action, err = b.closest('form')?.querySelector('.form-error');
  try {
    if (a === 'lk-lock') { await call('lockLock'); await navigate('roster'); toast('Employee Database locked.'); }
    if (a === 'lk-back') { lkStage = 'ask'; lockPage(await lockInfo()); }
    if (a === 'lk-forgot') {
      b.disabled = true; if (err) err.textContent = '';
      try { const r = await call('lockForgot'); lkStage = 'code'; lkSentTo = r.sentTo; lockPage(await lockInfo()); toast('Reset code sent.'); }
      finally { b.disabled = false; }
    }
    if (a === 'lk-test') {
      b.disabled = true;
      try { const r = await call('lockMailTest'); toast(`Test email sent to ${r.sentTo}.`); sound('success'); } finally { b.disabled = false; }
    }
  } catch (e) { if (err) err.textContent = e.message; else toast(e.message); sound('attention'); }
});

document.addEventListener('submit', async event => {
  const f = event.target; if (!f.id?.startsWith('lk-')) return;
  const error = f.querySelector('.form-error'), d = Object.fromEntries(new FormData(f));
  if (error) error.textContent = '';
  try {
    if (f.id === 'lk-setup-form') {
      if (d.password !== d.again) throw Error('The two passwords do not match.');
      await call('lockSetup', { password: d.password, email: d.email }); lkStage = 'ask'; sound('success'); toast('Password set. Employee Database unlocked.'); await render();
    }
    if (f.id === 'lk-unlock-form') { await call('lockUnlock', { password: d.password }); sound('success'); await render(); }
    if (f.id === 'lk-reset-form') {
      if (d.password !== d.again) throw Error('The two passwords do not match.');
      await call('lockReset', { code: d.code, password: d.password }); lkStage = 'ask'; sound('success'); toast('New password set. Employee Database unlocked.'); await render();
    }
    if (f.id === 'lk-change-form') {
      await call('lockChange', { oldPassword: d.oldPassword, password: d.password || undefined, email: d.email }); sound('success'); toast('Password settings saved.'); await lockSettingsPanel();
    }
    if (f.id === 'lk-mail-form') {
      await call('lockMailSave', { host: d.host, port: Number(d.port), secure: !!d.secure, user: d.user, pass: d.pass, from: d.from }); sound('success'); toast('Email settings saved.'); await lockSettingsPanel();
    }
  } catch (e) { if (error) error.textContent = e.message; else toast(e.message); sound('attention'); }
});
