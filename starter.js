/* Starter data: a brand-new device opens BurgerBoss with the Performance order guide (truck order) and the
   Shirley, NY secret shops already loaded. It only runs when this device has no order guide, no shops, no employees
   and no schedule yet, so it can never replace anything someone has entered. Uses the app's own restore. */
(() => {
  const FLAG = 'bb-starter-loaded';
  const seen = () => { try { return localStorage.getItem(FLAG); } catch { return null; } };
  const mark = () => { try { localStorage.setItem(FLAG, new Date().toISOString()); } catch {} };
  if (!window.genie || window.genie.platform !== 'web' || seen()) return;
  const ask = async (c, p) => { const r = await window.genie.call(c, p); if (!r.ok) throw Error(r.error); return r.value; };
  (async () => {
    const [order, shops, state] = await Promise.all([ask('orderingState'), ask('shopperState', {}), ask('state')]);
    const empty = !order.guide && !shops.hasData && !(state.employees || []).length && !(state.needs || []).length;
    if (!empty) { mark(); return; }
    const res = await fetch('starter-data.txt', { cache: 'no-store' });
    if (!res.ok) return;
    const bin = Uint8Array.from(atob((await res.text()).trim()), c => c.charCodeAt(0));
    const file = new File([bin], 'BurgerBoss-starter.sqlite', { type: 'application/vnd.sqlite3' });
    const click = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function () {
      if (this.type !== 'file') return click.call(this);
      HTMLInputElement.prototype.click = click;
      const dt = new DataTransfer(); dt.items.add(file); this.files = dt.files;
      this.dispatchEvent(new Event('change'));
    };
    try { await ask('restore'); } finally { HTMLInputElement.prototype.click = click; }
    mark();
    location.reload();
  })().catch(e => console.warn('Starter data was not loaded:', e));
})();
