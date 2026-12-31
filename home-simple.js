/* Home screen: three stacks of buttons, one per group (Websites, Tools, Management), drawn as glowing outlines.
   Settings > Home screen switches between this and the 3D burger. Choice saved as homeStyle ('simple' | 'burger');
   no choice yet means this one. Website list saved as webSites. Load after app.js. */
(() => {
'use strict';
if (typeof home !== 'function' || typeof settings !== 'function') return;

// ---------- Fonts ----------
if (!document.querySelector('link[data-bh-font]')) {
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.dataset.bhFont = '1';
  l.href = 'https://fonts.googleapis.com/css2?family=Anton&family=Archivo:wght@500;600;700&display=swap';
  document.head.appendChild(l);
}

// ---------- Styles ----------
const css = document.createElement('style');
css.textContent = `
.bh{--red:#C8102E;--ink:#211A16;--mute:#6E625A;--line:#E9E2DC;
  max-width:1180px;margin:0 auto;padding:28px 24px 72px;box-sizing:border-box;color:var(--ink);font-family:Archivo,system-ui,sans-serif}
.bh *{box-sizing:border-box}
.bh-logo{display:block!important;width:min(420px,78vw)!important;height:auto!important;margin:6px auto 40px!important}
.bh-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(20px,4vw,56px);align-items:start}
@media(max-width:860px){.bh-grid{grid-template-columns:minmax(0,1fr);max-width:440px;margin:0 auto;gap:48px}}
.bh-col{display:flex;flex-direction:column;align-items:center;min-width:0}
.bh-col h2{margin:0;font-family:Anton,Impact,'Arial Narrow',sans-serif;font-weight:400;font-size:clamp(30px,3.2vw,40px);line-height:1;letter-spacing:.02em;color:var(--ink)}
.bh-brace{display:block;width:62%;height:22px;margin:6px 0 10px;color:var(--ink)}
.bh-burger{width:100%;position:relative}
.bh-stack{list-style:none;margin:0;padding:4px 0 6px;display:flex;flex-direction:column;gap:10px;position:relative;z-index:1}
.bh-stack li{position:relative}
.bh-l{appearance:none!important;text-transform:none!important;letter-spacing:normal!important;text-shadow:none!important;outline:none;margin:0;background:none!important;border:0!important;box-shadow:none!important;min-height:0!important;padding:0!important;color:inherit!important;font:inherit!important;border-radius:0!important;text-align:left!important;box-sizing:border-box!important;position:relative!important;display:flex!important;align-items:center!important;justify-content:space-between!important;gap:10px!important;width:calc(100% - 14px)!important;margin:0 auto!important;min-height:50px!important;padding:0 18px!important;font:600 16px/1.2 Archivo,system-ui,sans-serif!important;cursor:pointer!important;transition:transform .16s ease!important}
.bh-l:hover{transform:translateX(6px)!important}
.bh-l:focus-visible{outline:3px solid var(--ink)!important;outline-offset:3px!important}
.bh-l .ext{width:15px!important;height:15px!important;flex:none!important;opacity:.8!important}
.bh-l small{font-weight:500!important;font-size:13px!important;opacity:.85!important}
.bh-l{--c:#211A16;--g:rgba(33,26,22,.25);--t:rgba(33,26,22,.05);background:transparent!important;color:var(--ink)!important;border:1.5px solid var(--c)!important;box-shadow:0 0 0 .5px var(--c),0 0 10px var(--g),inset 0 0 8px var(--g)!important;transition:transform .16s ease,box-shadow .16s ease,background-color .16s ease!important}
.bh-l:hover{background-color:var(--t)!important;box-shadow:0 0 0 .5px var(--c),0 0 16px var(--g),0 0 3px var(--c),inset 0 0 12px var(--g)!important}
.bh-l .ext{color:var(--c)!important;opacity:1!important}
.bh-l small{color:var(--c)!important;opacity:1!important}
.bh-l.lettuce{--c:#23963A;--g:rgba(35,150,58,.32);--t:rgba(35,150,58,.06);border-radius:14px 14px 6px 6px!important}
.bh-l.tomato{--c:#DE2B2B;--g:rgba(222,43,43,.30);--t:rgba(222,43,43,.06);border-radius:999px!important}
.bh-l.cheese{--c:#D99A00;--g:rgba(230,165,0,.38);--t:rgba(230,165,0,.08);border-radius:6px!important}
.bh-l.patty{--c:#8A4B2A;--g:rgba(138,75,42,.30);--t:rgba(138,75,42,.06);border-radius:20px!important;min-height:54px!important}
.bh-l.onion{--c:#A05FAE;--g:rgba(160,95,174,.30);--t:rgba(160,95,174,.06);border-radius:999px!important}
.bh-l.pickle{--c:#5A8A1E;--g:rgba(90,138,30,.32);--t:rgba(90,138,30,.06);border-radius:999px!important}
.bh-l.mushroom{--c:#8B6644;--g:rgba(139,102,68,.30);--t:rgba(139,102,68,.06);border-radius:16px 16px 22px 22px!important}
.bh-l.sauce{--c:#C9861A;--g:rgba(201,134,26,.32);--t:rgba(201,134,26,.07);border-radius:8px!important}
.bh-l.empty{background:transparent!important;color:var(--mute)!important;border:1.5px dashed #BBAEA3!important;box-shadow:none!important;border-radius:999px!important;justify-content:center!important;font-weight:600!important}
.bh-l.empty:hover{color:var(--ink)!important;border-color:var(--ink)!important;background:transparent!important;box-shadow:none!important;transform:none!important}
.bh-l.unset small{opacity:1!important;font-style:italic!important}
.bh-edit{appearance:none!important;text-transform:none!important;letter-spacing:normal!important;text-shadow:none!important;outline:none;margin:0;background:none!important;border:0!important;box-shadow:none!important;min-height:0!important;padding:0!important;color:inherit!important;font:inherit!important;border-radius:0!important;text-align:left!important;margin-top:12px!important;font:600 14px/1 Archivo,system-ui,sans-serif!important;color:var(--mute)!important;cursor:pointer!important;padding:8px 10px!important;border-radius:8px!important}
.bh-edit:hover{color:var(--ink)!important;background:#F4EFEA!important}
.bh-edit:focus-visible{outline:3px solid var(--ink)!important;outline-offset:2px!important}
@media(prefers-reduced-motion:reduce){.bh .bh-l{transition:none!important}.bh-l:hover{transform:none!important}}
.bh-l .nm{display:flex!important;align-items:center!important;gap:10px!important;min-width:0!important}
.bh-l .nm span{overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important}
.bh-l .fav{width:22px!important;height:22px!important;flex:none!important;padding:3px!important;border-radius:6px!important;background:#fff!important;box-shadow:0 0 0 1px rgba(0,0,0,.08)!important}
#bh-links{border:0;border-radius:18px;padding:0;width:min(720px,calc(100vw - 24px));max-height:calc(100vh - 40px);color:#211A16;font-family:Archivo,system-ui,sans-serif;box-shadow:0 24px 60px rgba(33,26,22,.28)}
#bh-links::backdrop{background:rgba(33,26,22,.45)}
.bh-dlg{padding:22px 22px 18px;display:flex;flex-direction:column;max-height:calc(100vh - 40px)}
.bh-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px}
#bh-links h2{margin:0;font-family:Anton,Impact,sans-serif;font-weight:400;font-size:30px;letter-spacing:.02em}
.bh-q{flex:1 1 220px!important;max-width:320px!important;font:inherit!important;font-size:16px!important;min-height:44px!important;padding:0 12px!important;border:1px solid #D9CFC6!important;border-radius:999px!important;background:#FBF8F5!important;color:inherit!important}
.bh-q:focus-visible,.bh-row input:focus-visible{outline:2px solid #211A16!important;outline-offset:1px!important}
.bh-sub{margin:8px 0 0;color:#6E625A;font-size:14px}
.bh-note{min-height:20px;margin:6px 0 2px;font-size:14px;color:#2E7D32;font-weight:600}
.bh-list{overflow:auto!important;margin:0 -6px!important;padding:0 6px!important;flex:1 1 auto!important}
.bh-g h3{margin:14px 0 6px;font:600 13px/1 Archivo,system-ui,sans-serif;color:#8A7C72;letter-spacing:.04em}
.bh-g ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:6px}
.bh-g li{display:flex;align-items:center;border:1px solid #EDE6E0;border-radius:12px;background:#fff}
.bh-g li:hover{border-color:#CDBFB3}
.bh-site{appearance:none!important;text-transform:none!important;letter-spacing:normal!important;text-shadow:none!important;outline:none;margin:0;background:none!important;border:0!important;box-shadow:none!important;min-height:0!important;padding:0!important;color:inherit!important;font:inherit!important;border-radius:0!important;text-align:left!important;box-sizing:border-box!important;flex:1!important;min-width:0!important;display:flex!important;align-items:center!important;gap:12px!important;padding:10px 12px!important;cursor:pointer!important;border-radius:12px!important}
.bh-site:focus-visible,.bh-pin:focus-visible{outline:3px solid #211A16!important;outline-offset:-3px!important}
.bh-site .fav{width:24px!important;height:24px!important;flex:none!important;border-radius:6px!important}
.bh-site .fav.none{display:grid!important;place-items:center!important;background:#F1E9E2!important;color:#6E625A!important;font-weight:700!important;font-size:13px!important}
.bh-site .t{display:flex!important;flex-direction:column!important;min-width:0!important}
.bh-site b{font-weight:600!important;font-size:15px!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}
.bh-site small{font-size:12.5px!important;color:#8A7C72!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}
.bh-pin{appearance:none!important;text-transform:none!important;letter-spacing:normal!important;text-shadow:none!important;outline:none;margin:0;background:none!important;border:0!important;box-shadow:none!important;min-height:0!important;padding:0!important;color:inherit!important;font:inherit!important;border-radius:0!important;text-align:left!important;box-sizing:border-box!important;width:44px!important;height:44px!important;display:grid!important;place-items:center!important;cursor:pointer!important;border-radius:10px!important;flex:none!important}
.bh-pin svg{width:20px!important;height:20px!important;fill:none!important;stroke:#B6A79B!important;stroke-width:1.5!important;stroke-linejoin:round!important}
.bh-pin:hover svg{stroke:#211A16!important}
.bh-pin[aria-pressed="true"] svg{fill:#F5B820!important;stroke:#C48D00!important}
.bh-none{color:#6E625A;padding:18px 0}
.bh-rows{display:grid!important;gap:8px!important;overflow:auto!important;padding:2px!important;margin-top:12px!important;flex:1 1 auto!important}
.bh-row{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr) minmax(0,.8fr) 40px!important;gap:8px!important}
@media(max-width:600px){.bh-row{grid-template-columns:minmax(0,1fr) 40px!important}.bh-row input[data-k=url],.bh-row input[data-k=group]{grid-column:1!important}}
.bh-row input{font:inherit!important;font-size:16px!important;min-height:44px!important;padding:0 10px!important;border:1px solid #D9CFC6!important;border-radius:8px!important;background:#FBF8F5!important;color:inherit!important;width:100%!important}
.bh-row button{min-height:44px!important;border:0!important;border-radius:8px!important;background:none!important;font-size:20px!important;cursor:pointer!important;color:#6E625A!important}
.bh-row button:hover{background:#F4EFEA!important;color:#211A16!important}
.bh-act{display:flex!important;justify-content:space-between!important;align-items:center!important;gap:10px!important;margin-top:16px!important;flex-wrap:wrap!important}
.bh-act div{display:flex!important;gap:8px!important;flex-wrap:wrap!important}
.bh-act button,.bh-file{min-height:44px!important;height:44px!important;line-height:1!important;padding:0 16px!important;border-radius:10px!important;font:600 15px Archivo,system-ui,sans-serif!important;cursor:pointer!important;border:1px solid #D9CFC6!important;background:#fff!important;color:#211A16!important;display:inline-flex!important;align-items:center!important;position:relative!important}
.bh-file input{position:absolute!important;width:1px!important;height:1px!important;opacity:0!important}
.bh-file:focus-within{outline:3px solid #211A16!important;outline-offset:2px!important}
.bh-act .save{background:#C8102E!important;border-color:#C8102E!important;color:#fff!important}
.bh-err{color:#B3261E;font-size:14px;min-height:20px;margin-top:8px}
.sh-choice{display:flex;gap:8px;flex-wrap:wrap}`;
document.head.appendChild(css);

// ---------- Content ----------
// Work websites. Share links to private folders (Dropbox, SharePoint, Egnyte) are left out of this public file:
// bring them in with Import bookmarks, which saves them only to this account's private storage.
const DEFAULT_SITES = [{"name":"Crunchtime","url":"https://fiveguysgmc.net-chef.com/standalone/modern.ct#Login","group":"Daily","icon":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAACbklEQVR4nHxTS2gTURQ9bzJp6SdU02DAaqsVpQsFEQQXcdUiVJeCpYjdKQ246MaNi64EQYpYKBpRA4oLFxVRMVJbK7ZKBfETxV+1DcFWY5LaNMH8Z573vmTqIOKE8+blvnveO/e+M5qUcoCQIBgEswppmuol7XNzNajezBkQNKQBuAgmQSOAYhBCoFw2oOsODqFYKqPGqYOoEBqkoAwKZ3gDyRwCB/gUzheLsRV09Q7jYPdOtG1oxqnhEIJn++TQxYdwaBC3g36pOxxCt5EVUdO06lSiUCyjVDZBepHPl1iZoIFUCF7mQeo2yWqjVDqLeDKDbe1ejAaOYtPGZjS56rCjowW+3VvodA0N9bXS6XSwelWzOj2fL6rAUGAcu7pPY2n5F/b3jeDCtSncm3yLzp5zmHkxj97jQRzyXxKFQkkpFtxYIawKgNn5OCJfk+jydWDiyUe0t3rgXlOPqWdfcKBzO0auPkZDXQ2OHfYp5RqTuXGB69OIJdKordGRyxXhoE5xDzRNYDmVxev3C0ilc/j+YwWLsZQi80VoPDEMiYnpDyrx01wMt8bCKuHO+BvMRROILCzhyo2n+Ebkm6GXGA29UhzBv79L+NfDt/CTeuJxNyJKmznJD+u9TX9K4IkFLofNwk+P/zLuPgjj/uQ7tO05ic+RuPKERWau8oGoSGBPCbua/iN7sXXzOmSpJyf698GzthEVowlJvVEcvjrTZqRKc9T9CDwPR+H1uNDa4oZ93XaItHwgV+3HOdU/Z86P4dHMrCqJnVhVayUo4/33YzIMU12j9dhOtnIzPAwSknYFViJ7gecWrPVqLnMGfwMAAP//wDawwwAAAAZJREFUAwDIBnZjrMg/pwAAAABJRU5ErkJggg==","pin":true},{"name":"Brink POS","url":"https://admin5.parpos.com/Public/Login?ReturnUrl=%2f","group":"Daily","icon":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAB9klEQVR4nJRSz0tUURS+97x7Z+4I/RSmGLAC90XUqv6ACFcWJFZIJAw0mDEFE7QqSiopo0Xgrl9gtAgGQlq0EXEhoht1M4Ki82QcdXBmdMb34773rue9N4Loau7mvfud75x7vu8cdunqLdLMAdLkAaXUIegocjDEKKX48TwkKfzXNC2Mua5HKQlyFYIY8jxEKEO2BiAEx7vruruGJaIRZMdiUeSG5QzDDBHHcZlhWNevXX4/kBaxqGXaP0f+fhj62pe6+6CnM58vtLefa2kRudzyl+Ffs/M5JV3AwkJE4vHWb9+z4xPT6cc93V0dmWe9Z+OtiUT85Iljnz7/aGs786Tvfr1mAKBL2Kjna1gtbOh6URE18Kp/cUnfKG1hP9Xt2sjv0dzCCmYG7RGgKIr40t69Sfc+vC2lY9r2n+x/AJBSnj51fG4me+F84vXb4UA0MC8QDUCTqZdCRIcGM1ipP3WPc4bJ5cp2obCJMianZhlDA5VPtSxZXC+Vy9XuOzdH/43d6Eg+zQzm9bVSqayvFp+/+BiJ8EfJLtuWaDS9eKVT04Bzjsah+mp1B71D47FqaGu9bmACXmu13cbgkCqlSYGapoXvMsYC7y0S6ONccxynUtnBuo3BBQOm/p74XZJwohjeXwfia4TGyvgvHFqYo8hBvOlt3QMAAP//h93/vQAAAAZJREFUAwB/3/lNzvjOcAAAAABJRU5ErkJggg==","pin":true},{"name":"MarketForce","url":"https://www.knowledgeforce.com/","group":"Daily","icon":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAACOElEQVR4nKRSTWhTQRCe2d342pcETbRGk0goCh4UKYiHetD6g1DEixc9iMVTLj3XS/07BIkV/MODooIIHnqrHkTqqQj+e2hVNMEKGmtpS5OapnlJ39txkqcxWiLSLszOLDvfNzPfroAlLlXdb/Rv4JCN8qDEOJTUN4gfmPt/AsQjALqXIwsce8YvC/ffJDc+CkB+xF8cS+Np0I0IhEsAkveKedmF2+zMmhVQuOSAeJgzo735vvWr/01AIsd7hpmm2E90WU9sBArxOQaEp2xdujvdF93SmACcZzzGFQ4SknTPznL6rQYx/TsH96AWt7PnIm0NCHAvEJ1lf2aHndoW1lnFQ5/ki3sVdjeHGCwuTCZiaxtpUIn1YevFOgfFcQTo4fMQAd2skRB0eKTuJmLEnx24y0dWZvf8+7AGrBC2sp0QhGn2A3VpXYVkdPNfIuIAY+Lt9ujVVTpf5gL08345IXXzYZBLfmHL5aWcemn6agRY38H3ZPiYA2o740Pc7n6+FGxWGTA52mTMjTSbnZ8MI1JCmQIoHDp/dLigfoHp2lZPLjvRyeCDRHhLCxicVMo3bJrFj4axKas8Q0S6nZ/cYMG9GpoiDEvVNMD4q3lu/TJXHpdAHQ+C/ud3Wla2vvaau2ak3IekeRrMuVpiQGgRXiBiwPr8FARdR6KvpFHwU7ag+0ObEcQyLjMLrjpKC/RVg3oC/vM29WcS8C54cUyFYgye1cRFquXxMWgqclqQSRyp9YcFIi5m/QAAAP//Psz6hQAAAAZJREFUAwBAatmlnnBUlAAAAABJRU5ErkJggg==","pin":true},{"name":"Schoox / FGU","url":"https://app.schoox.com/login.php?courseId=159166","group":"Daily","icon":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAACiUlEQVR4nGxSS0hUYRQ+59y5zthDoSDIwCiagWxRZAQlqCG0iFYtpI0tzEdg6ShBj0XtWhSZRrVoZqTAFi0LXAgRzFAmbbIMR70KvhDFaBzfg/f+p3Odmbwz47kc+O+55/vud77zu941j5Uy4SMAdYYBB0HB/Zrnx/pgh+huHq9i4nYEKAGEsKWoDd+2jH2WlwvpJkYYUhbU12aRvGkZLUekgBx9jvInsgDOSUI6FdvsHAr6x8rSXV2tRoWFFJTvPmevZCW+9hsDAHgyRy/zMCJfUUrbj8RdUvHmDsU/ScD3hGkixciS8wqgV/zoMkE7bRGHpObN+jOYAKMWYBvaPC9bjYus4Coh9ivkrwcKE8bscv5ZTXEIOWPmrRCQwazqbnb6IvhfjNiHMrx97hDDgCiYIZuTSBuMwPXNz7zhFFlmtIthUg7wDjMzW5Mu1q/5O49G0jWXs+GxgE0BQw4YIbG5DuN/oiq2HjOdX2gbPF1hAQVM5i3DFJKYhbZZYIpBk38NWFiZO6JpeaHq6vdl29QSd5p+lSc2FoOx5VlvLD4N5uYa7Cs4BIeLSiHfXQBriSUYnIgIKYLHUwh5eXuGNc19vbv7ch82NvZVJdYXXwnQF1uchKX4DMSXZmB1ZR6KD56avlT5QIuvLhRFp76Aru8Gt3uvZIFNMqTru27ICFqHqUyfUrZgeUQ6oT0ZGwMjH2o0V36tQpgi1FKrSK5ExJRI7xNZPR13TJM8IRlE7npzYyX88GmxXCpq0F2eqSQBO/rgBMlqvjvBRDSq6566ubkf4XTtReB8rwKrQfom0gqSa1X9pFTitsj/Ju8WIv5GdDdFox8jkBU9Pf5eIb/FDCOS9q0PM/PdfwAAAP//gKMf6gAAAAZJREFUAwD5ZCQ42zgIhwAAAABJRU5ErkJggg==","pin":true},{"name":"360iQ Web","url":"https://app.go360iq.com/en-US/#/video/1058409","group":"Daily","icon":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAACJ0lEQVR4nJxSTWsTURQ9781kOknzYRJNTKMGu1FaEKxpkRYZ3WbhXxBU6KYWXAshFPwD2kVIEVyLG1cKovgtVUIEUahUI0WTkpqmISadjzfznDeCli406YEHl3fvue++e46MXTi48HLSdpxZBq5J4BmAcBtYk0GfyFQu1vOnyzvryZ/o6h1/PJxc5KAX8Q9Qgls/wOZQOKf/beCSk/uSzyyHZtEHFIo365xpogkVF+LlfskCpoOpGOQb3gSpwnLW4OZb7AEhRT4lqWcvLHBgYjoTwbFEAF82deSOxxFUJLR1hvNjcejMwWQ6hEbXgBJZBaE2bGtYTEJk2+ZaIqRgfuaQWDiybuGRqIp0RMG77138NJmbO4y5+8+h7l8BJwzRVAW1TzlwFtAotXuZja6F2+U6xhLD6Bg2xt1J2tsMsYCMR6tbYvNo+h9DGuqgu5WBpUch+XRwszdKieLnPolgpdHD3fcNnEwHce9jE4QQjIQV+GUKmf4WizsUVDK9I2LBpbZN1lS36MpMGvGAgsLDrzgaU/G5uY1rD6q4NJXC4qtvMDojaK2fQNj9hs/fAjNCQoMqOVB4sWRzfnmQ7UcSH9BtZcBYoERlyosYEO3GOJgVhEpRpPX8mbKwJwYFcUq1vFbxnCi8LezZL3dIwvJmszsvYq+B8LTnbYKl/9OdUn2jo+FmzvAG2Z3OXH890bHMWVckzRVu1HMXUHXAn6rUV6zlpys7638BAAD//5l4NYAAAAAGSURBVAMAX5HUjNiHaU0AAAAASUVORK5CYII=","pin":true},{"name":"ServSafe","url":"https://myprofile.servsafe.com/idp/startSSO.ping?PartnerSpId=ServSafeSP&authsource=ssf&TargetResource=https://www.servsafe.com/access/SS/PingIdentity/UserLogin?DestinationUrl=https://www.servsafe.com/","group":"Daily","icon":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAACIUlEQVR4nIxTz2tTQRCe2bdp0yRe9GoU0ZPSo5iDIigBQYOBQtKI5OyhIJ5y9yRWD2K9eTGgaaLFHxFs8ddNUfwvGm+llLYvbUJ2p9+m76UvoS0dGN7svPlmvpnZ1RSRarWa1OOJLBEXmSQD10moQFtC/IuZaqmJsZ+5XK4dYjg0arUPaVK9CswS9DjtK7yCfG88to8LhcL/QYJGo3HKkHqBWjejSSFbwXci4gMZ+mQ8nrk7NdXiZrOZ2PQ7T+C8FwH3YHwkkfd9BFMev27DjIVJ0OKcYqko39/OAlYcqsy0KJZmhXnSqWWZBeZLtBfQuGPIy2oEFEd6tsi0JIoxTHEzISXepohdwhBvuWMQdwIMpzWMDA2LC0gB7LtWAsY+sXI+NRKbcQnSI063twwm/QAU193ZI/PDCD8dnm9f0no3fiBdnOpk5ZXxvPOgmARttpYvKFbPLYlL6FqOh7Vcghb0zG7v/BKAd1bRfRG5hnopwbQwpw1F8h2JnxFzPBi6k5ZGxb9wIAH/A6BuiR7CdzVKFvYx0Myz4rMSvRNCvxUW+hYBayDw2RBdhPcKHSAAT+JzLki7Auy87nXai2PjyTrKXMZyE7S3psNE3JXutDe+9pm+Xlg4rYzMwX0DR30EcJNsbKZUyi8PWnXvwYpXEZJpOvAx0Sq0ZjQ/cu+g30j0r3vOsXjyOiZfwl2/RHt3ZBnL+KPEzne7W9/K5bIfYnYAAAD//zVvwsgAAAAGSURBVAMAnITKGmu/QJAAAAAASUVORK5CYII=","pin":false},{"name":"Outlook","url":"https://outlook.office.com/mail/","group":"Daily","icon":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAC0UlEQVR4nKRTS4xMXRD+6t5z+zXd0xfzZ+J/9u8V8RxWNphEJIgFib1MYiOxYIGNRKwQElYiLFhYsCCzIJFYYEHsGoMQj+mhJ0Y0Pd3T93XuPbfUtEdkEiuVVCqnTr3rKwu/SepXH/vv8UDZ4FSfxuDsBHfGR8OhfbvztZl21kzFYJXdHVU+1XZQ9W0Megoscn1bq9FDR/nwTHv6+bHqPq/P9eBimVCZEwPf2atpfKwZ9FpK2K6N3H08NHxz1Z0fASoXmm5Pf+/hTAl7VZ6QzxJcA+QaMT6PeDBtRlmci2SjRArPr1eRCazTEZwjtPgS70zC+HTkR64JNTgUdZIgw8LEkiHLys5Q0VJcNATv2TiZeodzxiYkVKO5Z6PRMEwq2tNwobFyDuPdhI+JRogsGRQcIOztg/Ohyfy+RbmAkNOKM4aoVCAob0pXojDBntUKJ7e4eFyPsOLvfhwbnsCJq2/BEgBvX0hlhixVQOQoBphm9eWwcVMFKu6E0l/adT54rYEztxpY938GNw7Mw7lro5AEcLwIbOdYiKhs08I1FSyZW0SPM71GL+SBPu5u4Xq1BYrjbgvTtPyfPDiIkKYpTKyRLvoD7talsP/sRUAEsogtKwjoyZt216FSEqXWWLuo0H0/fTUJKzHQRQV/ywD8NfMRZBU68ucROJaKlBVpnvINHRt+3y17ZMzH8v8KOHT+BdqTAew0gd62ASwLSWVWHWUhVIRQIJAICJRK4xZH2j1+ZQyXb43j31kKT1+2MNUKJLussr8H85Y5qI9pfGok8HMO+4IHraYDSAuKzd6yq2BL6ePv2nhQ/YjOpCfOMVQpg9mbF0NlBJoLsijmGUksLaUpRSCOZRtdJO56xbfrHgYbEWCmD0S0tv1VWnIt9A3w9dcBmk3gr7yD+VmLBxw86h6TJBuSHh/KvCBV42cZf5PtppGZpEgtiwWQSMB3G4ne/gUAAP//88LusgAAAAZJREFUAwD2RmHhypNbbwAAAABJRU5ErkJggg==","pin":true},{"name":"Zendesk","url":"https://fiveguyshelp.zendesk.com/hc/en-us","group":"Daily","icon":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAC70lEQVR4nExTSYsUSxD+Iitrll6c7elbDjbMe/BcDjKuIC7owYPgQcR9A/GH+Cs8ehFBPQiCoCMqIgqiyCgiCuPWOqOMYy+21V2VVZUZRnY3ahZVWRmZX+QXEV/oG4eObVVJek4xTxLA8igQwzFkKcN/nWwQ+z1Zk2NmSsFvI6dOaRcn55dSUCmEoZV95QEe4/G9GX0/3LMxK+8kzvP/3iXJeR0yKoUBbQe1Vt0DRHDOESmF3weLTSnhyV1qSl47TKho8pTE4HILl6YgrbsXC89+CD8j4dw6gjhRHi5XsGC1B3OaQS9fjrH9e+GaTU6qH0mPLJFDCun8PNTwEFSxRAPLljINDVIy+xq1m7e7fpUwkIw51kvKXNq0nl2WE7Ichak1sO02yju3o7xlM2yrhcLGdRT+McG2Vvc59elh5amyZ6iD7mzm5+CSGMHoCKL7DzC8cgWCsVF0Zp4hEFZCm1SpSAgCXw4Kjv+/6kzZI+MY2cICWtdugE3qA0bn8RPYby10nszAvK+Cswz2ax3Z4lfEb6to+pqnAqTxMZT27IapN0F/LkO4eiXq07dQ2LFNbHWYWgO6UkFn9g2+PXwE9c/fGNqwFpJUaJMYjJw+KfF2EG6YQmpzFA/sRfThI0oH96F++QrGTxwBtEbj6jWMnjgMFYZot6eRtCOoTApmJ8a4dvce2/FxzoVNp9GEER0YydOX69NoPH+BdrOJzxcuonbvAbfnPjH9O8kmjllH9QbNX7iEid270JGst16+YhMoKh49gC+37iBaXEQ48xR6bg5JmnJsc+LUIJqdRSzJprOrpuxf1tJgqQQnyesqWMqqikVyUQQMhD1R98pGbC0HpSKMsHzvLOtOEiujB61rfVfoKaynVjlAOgDHpidlKZnymvH/UgkbBC4xJtCtJKmWVVoZIGXhNU6+YUTKvi1Mvw/8htj4V3e5lF3QSJOqbmTmeE7qXOh40uPYq7Pfeb3TfSR3W9rPTjhSzPx6wWanfgAAAP//Qki7tAAAAAZJREFUAwD2kKnq12aWIwAAAABJRU5ErkJggg==","pin":true},{"name":"OnBrand360","url":"http://onbrand360.steritech.com/","group":"Daily","icon":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAACGElEQVR4nKRUvWsUURCfmff26+LeoQmSA/GjEW2UYMBWbAStIt4/EDyCndaCxH9AxMpTEG2DgoKdTSxsBOGEK04rwcbAgdzF3cvtvjfje3tEoghJyLDLfszMbz5+v10CEIQDWJV8rPUgmbez15gkdXilCO8ZFM+1np7SEq4pHS16PKVjd0F//G3yfwCtOXisgnjR2i0G5p+mzN8i4QRJFPDOUihip28clqJtAAC+zGZsEclYNDe6L9vrsA/THhpJK2vM1+6r9nvAVWp3J1fjRrJUbo5Lcf4g0arIbe/J+eDRyUsnwsNH5J4iXbcs7AEEhFycmAv3O8knWMmJ7l6szSXLOVsAQojTCMzW5geA1YezaYcEw9sqOpQgG9B+XwJcrW1jmE1XhZJPhmNj8sJ14CBYlIgMvWtjkMnRZjCwRTbPbFmLq49+QSCiGyPZbWaem/G1tIsPHGlMVWmcEtes16fkidSiRqJ1LUyCmSiKGrHvtOFdzW1SpKJDdNVAdQ9Y9EcIrTVlys8f88H4WZGVxoG5UUWxxZ73DX/9sGkYcpXlk84svTgdGKdBkqz3Zvn7biOcvdJp1tL4i8udceCiE4TjEAiQs4Xrzxd8kAoYhaZa9LJ2PIt1AieGGJBW3HPNncS26OswSd/9gZcdO/xHyjr0/VKlaLEFsC0Hhu0dXYxHN2Gv5loG8gtUnHO23n9969uBPmX/K/gNAAD//xaIcF4AAAAGSURBVAMAAAn1MPahdbUAAAAASUVORK5CYII=","pin":true},{"name":"Interviewy","url":"https://interviewy.com/business","group":"Daily","icon":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAACd0lEQVR4nDxSz08TQRTemZ3d7i7bdoGCFLCSAAm0QGIkXNSESBRjYmK86AVPxhgv/hGeTfAP8WY4eTRBE0UtRFRKgYgJrQVsty27O798s2vYOczbN1/e+773PvLg7aoWf1JKDakTsIhJARmbmDrCKo3+IyAiKogPgrTUuOTzA+ODdoZL+alRbYZdHSNAwgcAKIpVpGJAS4xQwGne8R5P3VgaLoWcMsmhinrH0EqqOyEj4yI+DYZsjwoectZl0VxfwTMcKCOCiLW7SQd95tHtpN0Zp3cKl5+VbqUNa72+E/BoMV8sZAffH2775R2cMgwvLbkgQB+YdGh499KV+2MLq1trXxr7wJIL4dluFqf8ckX3XHvkgmQc8gQERJyNun33xhZebr75fHrQa7mCMWzqlNHvG2Un7eZni37YAe4AxlhTQq8NTVVbtfLpr3SghU0fmYQL3t7cTVlWf2nyeXG54PRHgivRQAmukZ6+fb+uYY12gr9ffwa149a3qkAoOzPRZaGB9IvpHOUcS7UHtRUhhA6DY8Iezgkpmlu7Zm/Gm50ADlIILgVIivcEGuKRVv36fG4c1EvOnZEB4trYMnUdh5QO2Jmcld73/xCsSySxQJqtG++OfsB2F/Ol48AXlJsZlxhGRFmbhQ/Hr+62anvtegobag+llWWCcZOenQT+k+klcMRBu9FlAYjOppyn0zcns/lXW2ugGDgDeeUlIWUPMddrO6FgK5PXl0fn6mctIAAe+d05ebHxuhG0LZ2I2BokWTj8OIa50djbPj0s9o7C0MAglVat0jyCwudoQJLEUkkfh6RgRB8b1Q/1CgzPxMQmRvKk0LGD/gEAAP//3VqmIwAAAAZJREFUAwCf9l08wnLKYAAAAABJRU5ErkJggg==","pin":true},{"name":"Five Guys Customer Experience Survey","url":"https://fiveguys.survey.marketforce.com/","group":"Daily","icon":"","pin":false},{"name":"Teamworx","url":"https://fiveguysgmc.ct-teamworx.com/views/auth.jsp","group":"Daily","icon":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAACbklEQVR4nHxTS2gTURQ9bzJp6SdU02DAaqsVpQsFEQQXcdUiVJeCpYjdKQ246MaNi64EQYpYKBpRA4oLFxVRMVJbK7ZKBfETxV+1DcFWY5LaNMH8Z573vmTqIOKE8+blvnveO/e+M5qUcoCQIBgEswppmuol7XNzNajezBkQNKQBuAgmQSOAYhBCoFw2oOsODqFYKqPGqYOoEBqkoAwKZ3gDyRwCB/gUzheLsRV09Q7jYPdOtG1oxqnhEIJn++TQxYdwaBC3g36pOxxCt5EVUdO06lSiUCyjVDZBepHPl1iZoIFUCF7mQeo2yWqjVDqLeDKDbe1ejAaOYtPGZjS56rCjowW+3VvodA0N9bXS6XSwelWzOj2fL6rAUGAcu7pPY2n5F/b3jeDCtSncm3yLzp5zmHkxj97jQRzyXxKFQkkpFtxYIawKgNn5OCJfk+jydWDiyUe0t3rgXlOPqWdfcKBzO0auPkZDXQ2OHfYp5RqTuXGB69OIJdKordGRyxXhoE5xDzRNYDmVxev3C0ilc/j+YwWLsZQi80VoPDEMiYnpDyrx01wMt8bCKuHO+BvMRROILCzhyo2n+Ebkm6GXGA29UhzBv79L+NfDt/CTeuJxNyJKmznJD+u9TX9K4IkFLofNwk+P/zLuPgjj/uQ7tO05ic+RuPKERWau8oGoSGBPCbua/iN7sXXzOmSpJyf698GzthEVowlJvVEcvjrTZqRKc9T9CDwPR+H1uNDa4oZ93XaItHwgV+3HOdU/Z86P4dHMrCqJnVhVayUo4/33YzIMU12j9dhOtnIzPAwSknYFViJ7gecWrPVqLnMGfwMAAP//wDawwwAAAAZJREFUAwDIBnZjrMg/pwAAAABJRU5ErkJggg==","pin":false},{"name":"Survey Hax","url":"https://app.gologin.com/profileList","group":"Daily","icon":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAADLUlEQVR4nGxTWUhUYRT+/v/eWZ3GWdIZdzJ1MiUrWiiz0hYL6qF6iBLGoIcKIgiCgeipjaD1oZeWlyJ7qIcosSJzUhiwcolwD3cdHUvHcZlx1Ln39t87KRndnwv/zznfOd/5zjk8ln5qbsPKXdiT7ZRyErZJZq1dIhIQCPnQOuzB+9anqO+rYn5zCwCyCI2LsXOHt1ykhdklklFtEYkACSKUAIREPafCfrg7yvCi/jp+BX0yjFsA86eKH/BFOU5Jw+kkSWQAKQpaSMGe0PA6rLJvRpIpC83eaoTmp+UAGq6k8Aq/K8cpiiIikDMzb4p/ArCgkhS9p1gc4DkN6vrcHKt5L38s/zKrXpuutyDPlAiLWo+JyAwrNKIwURMeOcsSkW1IYPEIApEQGAsHukcbeVqYW8ot05tOpG7A+Yzt0FIelNVc4+/ChY5XCApzuJZ1AAfjcyEyBvOSgNu9bjz21pqE4tWlHD1ZdG9rcpbxft4hvPR+h6utAg0TA3CmbITDEI9MfRxKkzbB9aMcd3qrYOA1OJe2A55ANwb5oJnCpLcVWFdgKjKLu501MFA1VhvsqPX3YN/ybBy25eGJ9yvKhurQMjWMmz1VmGa+O80ZQKzeRv/upyyRmdVfYEnHDmsGXvuakaozY2wuGDUqYhJFZEVPdudo8dpTNEZrLElZjxgmrGeshwkYRnG8A1c6KjHJ7qfT8jErCEwD4ExqAdYZk3Gj2w2vd3iYJ+1Dns9x5qNX2z/ibHo+jiStgcBaVjHShpZJH+oDA0xYFVwrd8tjhSCjf6n9LRoDg6CtPg9hbdzPnz/wnBh0pjSdCcm6WPjnQ+gMjmJWjCisVZQi0xAHo0qLwZkA+sMBkGA4IN56d5yThsYHqDXWRh0Jm8fnQugLjePn7LSSjfw5MvWR8BT6mU0WmxIK8UPTI6G84aE8iYI44PtGbdYsmmJ1yEa6CCWLkyjPBqUcCGMjful8IzyrdrFRnojuAptpob2vmlCVhiaaM6FR6ZQFUrrDDpF/FnY67I9UNj0Wnn1yLSwT+d8606JcJ12VvI2YYuxK5yaDPrF10CO6m58K9V1L1vk3AAAA//+YQP4nAAAABklEQVQDAC49RGADmy75AAAAAElFTkSuQmCC","pin":false},{"name":"Bread Orders","url":"https://bread2.fiveguys.com/login.php","group":"Ordering","icon":"","pin":false},{"name":"Staples","url":"https://www.staplesadvantage.com/idm","group":"Ordering","icon":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAjElEQVR4nNyRMQqDQBRE538kTYrkCFmLbJ9cIVdIIL23sLf2Ih7BE6i9ioXaC9aCftcbLG4h+ODDn2KmmGE4wnDk+AAvV8+AhGLzXy09CwFJ01b/HzBT8dAjIBNAg2XAxZxPi3xefZ16RtwgHL67MrJxZ0prFpQgvm/6BCu4z4idCM9+rvSX4MgJSlwBAAD//1C/JlMAAAAGSURBVAMA9Qkd0QazOCoAAAAASUVORK5CYII=","pin":false},{"name":"Shoes For Crews","url":"https://www.shoesforcrews.com/partnersites/corporateintranet/?id=2972026","group":"Ordering","icon":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAACL0lEQVR4nIxTz2sTURCemfc2243UeBG8KQhqPEjUg6WgRHuQKEgQvOvRQy9CUZRciifx5L+iWOihFrwIFhI8xPQ/kEpDNyRpN7tvxtlN86PRYt+y7O6bNzPffN+3FmbW4r3H59u7e8tIsP+zvlG7sfCw2O31XrMIoyFHeoZZcp4xTT/vd3E6uXh9aXUQDWpAFogQ5ueDO51O9wWirTqXjM+lSagd8nnvqR1tXi6VPzvGimhYXKw7FuLYnROWgoADYTcukJ4hhaLxKCtQLC29c0KVeLA/jA+bpGBj/YgR/r2QkOjW7crVQZKsJHE0k3yyRWEnqoEobGGYJI9qkKeR3HHJ6MSzLHwFyQDhpHH6SkqkT/b3AVEfyQNweAgwLa+XkmA807aFM4VHYdh5BiyBEpukDOmxuZyHza1vnzbL5SetnbD93JBFRMmYFJFAZWz8+L7+0RIZHQDZCTOxlkkbiErNnLULBz1fBAJVAplVDsqAzCXMQYbm0rVyncWUDjk4MsLpwL8bdjuv0Pj3XSYtHBlhLmerqYzbqnGJOZmmB8QIRGzOKkc5SGKYjZPovA4LdKoQrGbWQIIxS6NH5gOKj1VBa1D961rT88x76/nD0pPsE62sbauxsYIYr3m5IEUyZaT/+4BGH9uNzQf6s71VqYCMpyQSKLJf6o9dMgZSr4xuSp+Kn6zZ+cu2C+Xqhb0wXNZBDlqNL29uLlYu9vvRS+Vd1Rz6QJMCUR80t9Y//AEAAP//xyC9tAAAAAZJREFUAwDjKe+2vtABTQAAAABJRU5ErkJggg==","pin":false},{"name":"TriMark (New)","url":"https://marlinn.trimarketplace.com/","group":"Ordering","icon":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAADN0lEQVR4nFxTTWhcVRQ+59z33mTizASTkdaiyUtUatJ0QGqlOhWsi8ZFUUrNhIo/qKiLirhxrS4El6IUcSHuqs6miG6EarvQ/FiLUGiCmJpJMqVNmzZJJ5l578295/RM0imld/F493DOd7/zne94cM/5sffZopA8CYgs4C4jSkRC2xzA/Qw4n0j15zcrlUhAMwDEtAvLAOZwWHxX0HUkTXvy1YWJM2Md4TUBsWPz478+72fPd6aCHpTc4ZdzvauFtcWr0AL5BID6IAw6+7YdcwamQOA/FH9MhM8aMm8Byovxxs2Bs0vn7VcA8bf5ndl0Jn/Mivvp9fnJGdyiva/IBP7RyuSZclgcY4AHGeECAh4ikUeBaMFHeiFm+4vE0adeA5q2K/WebawfNyd27MmTnxrVpMxo7uFMHNVOm1SwV8ntYhd/DU0aBw/fz5ng8Ui424B/sbQ0+c+RzEOeH6QKptQTHmRnZ4xJTjF6rxEFeSDciQJpg8F18aQfEbsS4DkROCfEa0eyvfctV69OZbqzB4mReoKGmy39f24NkC8IYiqquy+Z5SSgG0akPVroWKQTRZbZwTwaOvABzMYav+GpCGmyrrE5CqFFQtjRkTYFZTCko1pGyzeBoOb0EqD5MPC9kci6zzbzGdZJVXart0eZLDendTIlFuwXB0qZPDYU+OSPGDSH4qZ9JxG3S9lc2XpPj343gpzX3Qqka+s1JJjVvi4RYp3QrSvDQj1ufAEIg8b3X2KGEz67uVa+tvQANa3M6SO7W4ESTCcick1hHwMjactYV+ZG1f4IhH9D4UGj4x2tTqyUw73b1aVEK4tLf6lF+8sDA12bqFqkPRdUxA29Rs7yN2Dd5+oHbY9PRfW171oWFghG2Mk4tdQEtL+z2/72Vl/QWoIqGBpWQbOeR4PgwQGLtBuQHmks+ckPYXGfoBpv8c+/sb0U34f7n1NxhjVwGgkzRyt/TN29ZOW+p/rZeHmxklPpCjOVleMfw3Rz08p3QPqefkKF368k/gVrLwZsVxumwYxBh4FUqNYeEnG1VxYmy21gbP+0QcowFLiw+xnSHdNN7ARSsoKJY75hHU+9UZ24dDezWwAAAP//wItIcAAAAAZJREFUAwB4pIttLexKxAAAAABJRU5ErkJggg==","pin":false},{"name":"Uniforms","url":"https://fiveguys.barcouniforms.com/login?returnUrl=%2Fhome","group":"Ordering","icon":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAACYElEQVR4nJySXUgUURiGn52Z/d/1Z9UtAyEiSKJIbzK8MAMtiMCKMhL7kaKu6yK77LqrLroJS4ICi5KgbsKgKDSEDAwFrZZcAk131d11d9yf2Z3p7OyyLlFd+MGZc+b75nvPnPM+yhjbAmBUs6mwRBTR7BcrL5sKwyoE0MoSf9vlP3k0ZaM1J566GHKxwShrNsRKEVXNnC2FZjNMgRwqW85doO7sCVLBIMnZIEpNNbLLQeTVGyoOtZJZWKKqow1DyxB7P87iwAMk7GKY+llcjTtx7W1EnZlG9jhwN+8hG12j/voVqg4fJP1zXsxtWGw2kl+/l/5AKp1IUcipSdTAN4xsToi4CA0OUdN1hMxiGHXiC5LLia6JWlVlSUC+hLdfJ+UkLRF7O8rK62FQFTK/loiOjZCLZAg/ekZq7gdGOosWCpNdjaHOTordbUm5D1u/r+Oo03+5R9yhTnYuiv/8KcKDT2i4eYNUYA53024ktwe50sv61Cy+Y514W1pJfJ5OSorXx457t4l/nMC5rxHP/ib8F7ux+mvx93WTi8Wp6z3NruH7aEthtl7tpaL9gBBzQyaJZJElcX5hnZirO9txbG9AT2fwtDQj2e2ok1MsD71Aj6uEnj8l+m6U9ZkA/p6TWOv8KFp0meC1W9T2HCfycoS1D+Pkkilqz3SxcGeAzMo88U+TWAYeF2iJJtATCRbvPkQLh7CMUb+ik/TlDcnbmffWMOGUTLhkXGa+UBMusG7Cln+XcawqBS+dReLsRUiVMhIp0lfIbXxrK5FoLWP7T9b/EaWaVbFghISixqbCEvkNAAD//70l0HcAAAAGSURBVAMAqPDra+yTu6MAAAAASUVORK5CYII=","pin":false},{"name":"OnTrack","url":"https://ontrack.pgprint.com/fiveguys/Login.aspx?SuccessUrl=%2ffiveguys%2fUserContentStart.aspx","group":"Ordering","icon":"","pin":false},{"name":"TriMark (Old)","url":"https://pics.nbsconsultants.com/","group":"Resources","icon":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAACs0lEQVR4nJyTTUhUURTH79e7M29GnRkb+xrDPpUxtXBTBGkitRAKLBTaRBhBi1zZx6bFEAQtXbXogxZBi6TCIiJEcBdRS7dZMUUiolkzznvv3vtO575xxNrVhfu497xzzv2d/z2XkX8ZBcL+NomNm947p4a21Te0+IEuUUo1wckJDUAArSjv7auRZ3NRkgIJazG0tthTOLLZjcc/5rZuqsu6SWLCqg8AOjFKQh1+8wP/wuTIkzcbkzAyRLhdxKQcpA5Nfi7Oe1++LyhT0UqvKqVWA61KgQId5qSQL04/PDu6TgDIuEYBHbf7ppjD+8E3RoWGpxMJkktlIg+InKjByVicM9AwDnHvysTwhIlK2H2zp9OV4gPyiigrWrUxpC4Wo82ZRgAsB+wPoPghxklIx/eCl2WvPBqJGJd8kMe4DBEbHdBGwWGclXwfikvL9FBrHhwhMDOjgnKOHEEynTypPVMWWI9gQM6gSIAnM7BnUGTBaYyh2XQjtLe0UR0asGhIYosSQjiKJOgj1i57BlDKPKjQCs5sMLFOUSIK+eadGKxJYFBHo4nSyqBW1Ff+u8tdl14zpOrlMcexZVv0SAAcymhoakjT5uwWDDTA7V1WlSdYHcX9PbtjK15wy3jqKXOFJICcqFckYmjI3u07QAoHlbNwUXDoSIcHFX/OL1aeWxP/OfO1spAXk011qX0sxrssJ6ACMUfSo/u7icOrF8Ns/QBGJmLcmHD8at/YVKFQYOt9QI4R0THQ/0BIfq68UgracrvYie7DxFcqagMcgNzYdOxXpaQ6b/SOFa2dkVqfzBA9e236vPbNfVnvygOtbSJe5wq33nUSqaSQrnSSqSRjNHwcBUP14NpjghrJ7PXpi8fvDi9lM5mD5VLpkzawiJrNI8MipeHyysKP92uvCP54TP87fgMAAP//gXxuaAAAAAZJREFUAwBqMzvrz77zCAAAAABJRU5ErkJggg==","pin":false},{"name":"OnTrack","url":"https://ontrack.pgprint.com/fiveguys/UserContentStart.aspx","group":"Resources","icon":"","pin":false},{"name":"Allocated Hours","url":"https://five-guys-allocated-hours.rcarbajal1017.chatgpt.site/","group":"GHG apps","icon":"","pin":false},{"name":"Weekly Blendex","url":"https://rc-weekly-blendex.rcarbajal1017.chatgpt.site/","group":"GHG apps","icon":"","pin":false},{"name":"Petty Cash Control Center","url":"https://petty-cash-control-center.rcarbajal1017.chatgpt.site/","group":"GHG apps","icon":"","pin":false}];
const MAX_PINS = 10;
const isUrl = u => /^https?:\/\/[^\s]+\.[^\s]+/i.test(String(u || ''));
const iconOk = i => typeof i === 'string' && /^data:image\/(png|x-icon|vnd\.microsoft\.icon|gif|jpeg|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(i) && i.length < 6000;
function sites() {
  if (Array.isArray(S?.settings?.webSites)) return S.settings.webSites;
  const list = DEFAULT_SITES.map(x => ({ ...x }));
  for (const l of (Array.isArray(S?.settings?.homeLinks) ? S.settings.homeLinks : []))   // links saved by the earlier version
    if (isUrl(l.url) && !list.some(x => x.url === l.url)) list.push({ name: l.name, url: l.url, group: 'Added by you', icon: '', pin: false });
  return list;
}
const saveSites = (list, msg) => saved('settings', { webSites: list }, msg);
// One-time fix for lists saved before 360iQ Web replaced ServSafe on the burger: swap them in place.
let fixing = false;
async function fix360() {
  const list = S?.settings?.webSites;
  if (fixing || !Array.isArray(list) || S.settings.sites360) return false;
  fixing = true;
  try {
    const next = list.map(x => ({ ...x }));
    const sv = next.findIndex(x => /servsafe/i.test(x.name));
    let iq = next.findIndex(x => /go360iq\.com/i.test(x.url));
    const iqItem = iq >= 0 ? next.splice(iq, 1)[0] : { ...DEFAULT_SITES.find(x => /go360iq/.test(x.url)) };
    iqItem.pin = true;
    const at = next.findIndex(x => /servsafe/i.test(x.name));
    if (at >= 0) { next[at].pin = false; next.splice(at, 0, iqItem); } else next.push(iqItem);
    await saved('settings', { webSites: next, sites360: true });
    return true;
  } catch { return false; } finally { fixing = false; }
}
const KINDS = ['lettuce', 'tomato', 'cheese', 'patty', 'onion', 'pickle', 'sauce', 'mushroom'];
const cogsIndex = () => BURGER_MENU.findIndex(m => /COGS/i.test(m.label));
const TOOLS = [
  { label: 'Schedule Formatter', go: 'sched-format', kind: 'lettuce' },
  { label: 'Shop Converter', go: 'cover-maker', kind: 'tomato' },
  { label: 'Ordering', go: 'ordering', kind: 'cheese' },
  { label: 'Printables', go: 'printables', kind: 'onion' },
  { label: 'Labor Tool', go: 'labor-tool', kind: 'pickle' },
  { label: 'More tools', go: 'tools', kind: 'patty' }
];
const MANAGEMENT = [
  { label: 'Scheduling', go: 'schedule', kind: 'lettuce' },
  { label: 'Database', go: 'roster', kind: 'tomato' },
  { label: 'Sales/Labor Stats', go: 'sales', kind: 'cheese' },
  { label: 'Blendex Review', go: 'blendex', kind: 'patty' },
  { label: 'COGS Tracker', cogs: true, kind: 'onion' },
  { label: 'Shop Tracker', go: 'shopper', kind: 'pickle' },
  { label: 'Promotional Material', go: 'study', kind: 'sauce' },
  { label: 'Food Safety', go: 'foodsafety', kind: 'mushroom' }
];
const EXT = `<svg class="ext" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3H3.5A1.5 1.5 0 0 0 2 4.5v8A1.5 1.5 0 0 0 3.5 14h8a1.5 1.5 0 0 0 1.5-1.5V10M9 2h5v5M14 2 7.5 8.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const BRACE = `<svg class="bh-brace" viewBox="0 0 200 22" preserveAspectRatio="none" aria-hidden="true"><path d="M3 3c0 6 4 8 12 8h70c8 0 12 2 15 8 3-6 7-8 15-8h70c8 0 12-2 12-8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;

function burger(title, layers, after = '') {
  return `<section class="bh-col" aria-labelledby="bh-${title}"><h2 id="bh-${title}">${title}</h2>${BRACE}
    <div class="bh-burger"><ul class="bh-stack">${layers.map((l, i) => `<li style="z-index:${40 - i}">${l}</li>`).join('')}</ul></div>${after}</section>`;
}
// One-time: add the GHG apps to website lists saved before they were in the defaults.
let addingApps = false;
async function addApps() {
  const list = S?.settings?.webSites;
  if (addingApps || !Array.isArray(list) || S.settings.sitesApps1) return false;
  addingApps = true;
  try {
    const apps = DEFAULT_SITES.filter(x => x.group === 'GHG apps' && !list.some(y => y.url === x.url)).map(x => ({ ...x }));
    await saved('settings', { webSites: list.concat(apps), sitesApps1: true });
    return true;
  } catch { return false; } finally { addingApps = false; }
}
function bhHome() {
  if (Array.isArray(S?.settings?.webSites) && !S.settings.sites360) fix360().then(ok => { if (ok && mode === 'home') home(); });
  else if (Array.isArray(S?.settings?.webSites) && !S.settings.sitesApps1) addApps().then(ok => { if (ok && mode === 'home') home(); });
  const all = sites();
  const web = all.map((l, i) => [l, i]).filter(([l]) => l.pin).slice(0, MAX_PINS).map(([l, i], n) =>
    `<button type="button" class="bh-l ${KINDS[n % KINDS.length]}" data-bh-site="${i}" title="${esc(l.url)}"><span class="nm">${iconOk(l.icon) ? `<img class="fav" src="${l.icon}" alt="">` : ''}<span>${esc(l.name)}</span></span>${EXT}</button>`);
  web.push(`<button type="button" class="bh-l empty" data-bh-all>View all ${all.length} websites</button>`);
  const nav = l => `<button type="button" class="bh-l ${l.kind}" ${l.cogs ? `data-action="topping" data-id="${cogsIndex()}"` : `data-bh-go="${l.go}"`}><span>${esc(l.label)}</span>${l.cogs ? '<small>Coming soon</small>' : ''}</button>`;
  $('#app').innerHTML = `<div class="bh">${searchBox()}
    <div class="bh-grid">
      ${burger('Websites', web)}
      ${burger('Tools', TOOLS.map(nav))}
      ${burger('Management', MANAGEMENT.map(nav))}
    </div></div>`;
  document.body.classList.remove('home-page');   // that class locks the page to one screen for the 3D burger
  paintSites($('#app'));
  wireSearch($('#app .bh-search'));
  placeBread();
}

// ---------- Bread order button ----------
// Sits in the bottom-left corner when the space beside the columns is wide enough, otherwise under the search bar.
const BREAD_URL = 'https://bread2.fiveguys.com/login.php';
const bcss = document.createElement('style');
bcss.textContent = `
.bh-bread{--bs:200px;box-sizing:border-box;position:relative;display:block;width:var(--bs);height:var(--bs);margin:-4px auto 40px;padding:calc(var(--bs)*.075);border-radius:50%;background:linear-gradient(150deg,#ffffff 0%,#c9cdd2 30%,#6f757c 52%,#e9ecef 70%,#8b9096 100%);box-shadow:0 10px 22px rgba(33,26,22,.30),inset 0 1px 1px #fff,inset 0 -2px 3px rgba(0,0,0,.35);color:#fff!important;text-decoration:none!important;cursor:pointer;-webkit-tap-highlight-color:transparent}
.bh-bread-face{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;height:100%;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 50% 28%,#ff6b6b 0%,#ee1d25 42%,#b20e16 78%,#7e080d 100%);box-shadow:0 0 0 2px rgba(60,0,0,.55),inset 0 -8px 16px rgba(60,0,0,.45),inset 0 4px 8px rgba(255,255,255,.30);font:400 calc(var(--bs)*.165)/.98 Anton,Impact,'Arial Narrow',sans-serif;letter-spacing:.02em;text-transform:uppercase;text-shadow:0 2px 0 rgba(90,0,0,.55),0 3px 6px rgba(0,0,0,.30);transition:transform .12s ease,filter .12s ease}
.bh-bread-face::before{content:'';position:absolute;left:11%;right:11%;top:3%;height:47%;border-radius:50% 50% 45% 45%/60% 60% 40% 40%;background:linear-gradient(rgba(255,255,255,.60),rgba(255,255,255,.08));pointer-events:none}
.bh-bread-face span{position:relative}
.bh-bread-hand{position:absolute;right:-2%;bottom:-4%;width:36%;height:auto;transform:rotate(-24deg);filter:drop-shadow(1px 3px 2px rgba(0,0,0,.35));pointer-events:none;transition:transform .12s ease}
.bh-bread:hover .bh-bread-face{filter:brightness(1.08)}
.bh-bread:hover .bh-bread-hand{transform:rotate(-24deg) translate(-4%,-6%)}
.bh-bread:active .bh-bread-face{transform:scale(.96);filter:brightness(.92)}
.bh-bread:focus-visible{outline:3px solid #211A16;outline-offset:4px}
.bh-bread.corner{position:fixed;z-index:15;bottom:20px;margin:0}
body:not(:has(#app .bh)) .bh-bread{display:none}
@media (prefers-reduced-motion:reduce){.bh-bread-face,.bh-bread-hand{transition:none}}
@media print{.bh-bread{display:none}}
`;
document.head.appendChild(bcss);
let bread = null;
function placeBread() {
  const grid = $('#app .bh-grid'); if (!grid) return;
  if (!bread) {
    bread = document.createElement('a');
    bread.className = 'bh-bread'; bread.href = BREAD_URL; bread.target = '_blank'; bread.rel = 'noopener'; bread.setAttribute('aria-label', 'Bread Order Here');
    bread.innerHTML = '<span class="bh-bread-face" aria-hidden="true"><span>Bread</span><span>Order</span><span>Here</span></span>'
      + '<svg class="bh-bread-hand" viewBox="-1 -1 19 20" aria-hidden="true" shape-rendering="crispEdges"><path d="M5 1L6 0L7 0L8 1L8 6L9 5L10 5L11 6L11 7L12 6L13 6L14 7L14 8L15 8L16 9L16 13L15 15L14 17L7 17L6 15L4 13L2 11L2 10L3 9L4 9L5 10Z" fill="#fff" stroke="#111" stroke-width="1" stroke-linejoin="miter"/><path d="M8 6V9M11 7V9M14 8V10" stroke="#111" stroke-width="1"/></svg>';
  }
  let left = 0;                                              // right edge of whatever is docked on the left (the sidebar)
  for (const el of document.elementsFromPoint(30, innerHeight / 2)) {
    if (el === bread || el.closest('#app') || el === document.body || el === document.documentElement) continue;
    const b = el.getBoundingClientRect(); if (b.width < innerWidth / 2) left = Math.max(left, b.right);
  }
  const x = left + 20, w = Math.min(330, grid.getBoundingClientRect().left - 20 - x), corner = w >= 220 && innerWidth > 860;
  bread.classList.toggle('corner', corner);
  const size = Math.min(230, w);
  bread.style.left = corner ? x + (w - size) / 2 + 'px' : ''; bread.style.setProperty('--bs', corner ? size + 'px' : '200px');
  if (corner) { if (bread.parentNode !== document.body) document.body.appendChild(bread); }
  else if (bread.nextElementSibling !== grid) grid.before(bread);
}
addEventListener('resize', () => placeBread());
document.addEventListener('transitionend', e => { if (e.target !== bread && !e.target.closest?.('#app')) placeBread(); });

// ---------- Website colors ----------
// Each website bubble takes its site's own color, read from the site's icon, darkened enough to show on white.
const siteColor = new Map();
function hsl2rgb(h, s, l) { const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return [f(0), f(8), f(4)].map(v => Math.round(v * 255)); }
function colorOf(icon) {
  return new Promise(res => {
    if (siteColor.has(icon)) return res(siteColor.get(icon));
    const img = new Image();
    img.onload = () => {
      let out = null;
      try {
        const c = document.createElement('canvas'); c.width = c.height = 24;
        const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 24, 24);
        const d = g.getImageData(0, 0, 24, 24).data, buckets = Array.from({ length: 18 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
        let dark = { w: 0, r: 0, g: 0, b: 0 };
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 160) continue;
          const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, ch = mx - mn;
          const sat = ch === 0 ? 0 : ch / (1 - Math.abs(2 * l - 1));
          if (l > 0.93) continue;
          if (sat < 0.28 || l < 0.08) { if (l < 0.6) { dark.w++; dark.r += r; dark.g += gg; dark.b += b; } continue; }
          let h = ch === 0 ? 0 : mx === r ? ((gg - b) / ch) % 6 : mx === gg ? (b - r) / ch + 2 : (r - gg) / ch + 4; h = (h * 60 + 360) % 360;
          const k = buckets[Math.floor(h / 20) % 18], w = sat * (1 - Math.abs(l - 0.5));
          k.w += w; k.r += r * w; k.g += gg * w; k.b += b * w;
        }
        const best = buckets.reduce((a, b) => (b.w > a.w ? b : a));
        const src = best.w > 1.5 ? [best.r / best.w, best.g / best.w, best.b / best.w] : dark.w ? [dark.r / dark.w, dark.g / dark.w, dark.b / dark.w] : null;
        if (src) {
          const [r, gg, b] = src, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), ch = mx - mn; let l = (mx + mn) / 2;
          let sat = ch === 0 ? 0 : ch / (1 - Math.abs(2 * l - 1));
          let h = ch === 0 ? 0 : mx === r ? ((gg - b) / ch) % 6 : mx === gg ? (b - r) / ch + 2 : (r - gg) / ch + 4; h = (h * 60 + 360) % 360;
          if (best.w > 1.5) { sat = Math.max(sat, 0.5); l = Math.min(Math.max(l, 0.32), h > 40 && h < 190 ? 0.4 : 0.48); } else { sat = Math.min(sat, 0.2); l = Math.min(l, 0.32); }
          const [R, G, B] = hsl2rgb(h, sat, l);
          out = { c: `rgb(${R},${G},${B})`, g: `rgba(${R},${G},${B},.32)`, t: `rgba(${R},${G},${B},.06)` };
        }
      } catch {}
      siteColor.set(icon, out); res(out);
    };
    img.onerror = () => { siteColor.set(icon, null); res(null); };
    img.src = icon;
  });
}
function paintSites(root) {
  for (const b of root.querySelectorAll('[data-bh-site]')) {
    const l = sites()[+b.dataset.bhSite]; if (!l || !iconOk(l.icon)) continue;
    colorOf(l.icon).then(c => { if (!c || !b.isConnected) return; b.style.setProperty('--c', c.c); b.style.setProperty('--g', c.g); b.style.setProperty('--t', c.t); });
  }
}

// ---------- All websites ----------
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
function openSite(l) { if (l && isUrl(l.url)) window.open(l.url, '_blank', 'noopener'); }
const GROUP_NAMES = { 'Bookmarks bar': 'Daily', 'Extra Ordering': 'Ordering', 'GHG Resources': 'Resources' };

// Read a browser bookmarks export (Chrome, Edge, Firefox, Safari all use the same HTML format).
function parseBookmarks(text) {
  const doc = new DOMParser().parseFromString(text, 'text/html');
  const out = [];
  for (const a of doc.querySelectorAll('a[href]')) {
    const url = a.getAttribute('href') || '';
    if (!isUrl(url)) continue;
    let g = '', el = a.closest('dl');
    while (el) { const h = el.previousElementSibling?.tagName === 'H3' ? el.previousElementSibling : el.parentElement?.querySelector(':scope > h3'); if (h) { g = h.textContent.trim(); break; } el = el.parentElement?.closest('dl'); }
    const icon = a.getAttribute('icon') || '';
    out.push({ name: (a.textContent || host(url)).trim().slice(0, 80), url, group: (GROUP_NAMES[g] || g || 'Imported').slice(0, 40), icon: iconOk(icon) ? icon : '', pin: false });
  }
  return out;
}

function allSites(startEditing) {
  document.getElementById('bh-links')?.remove();
  const d = document.createElement('dialog'); d.id = 'bh-links';
  let editing = !!startEditing, q = '', rows = null, note = '';
  const groupsOf = list => [...new Set(list.map(x => x.group || 'Other'))];

  function browse() {
    const list = sites(), pins = list.filter(x => x.pin).length;
    const shown = list.map((l, i) => [l, i]).filter(([l]) => !q || (l.name + ' ' + l.url + ' ' + l.group).toLowerCase().includes(q));
    const body = groupsOf(shown.map(([l]) => l)).map(g => `<section class="bh-g"><h3>${esc(g)}</h3><ul>${shown.filter(([l]) => (l.group || 'Other') === g).map(([l, i]) => `
      <li><button type="button" class="bh-site" data-open="${i}">${iconOk(l.icon) ? `<img class="fav" src="${l.icon}" alt="">` : `<span class="fav none" aria-hidden="true">${esc((l.name || '?')[0].toUpperCase())}</span>`}<span class="t"><b>${esc(l.name)}</b><small>${esc(host(l.url))}</small></span></button>
      <button type="button" class="bh-pin" data-pin="${i}" aria-pressed="${!!l.pin}" aria-label="${l.pin ? 'Take' : 'Put'} ${esc(l.name)} ${l.pin ? 'off' : 'on'} the home burger" title="${l.pin ? 'On the home burger' : 'Add to the home burger'}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.6l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 7.9l5-.7z"/></svg></button></li>`).join('')}</ul></section>`).join('') || `<p class="bh-none">No websites match “${esc(q)}”.</p>`;
    return `<div class="bh-head"><h2>All websites</h2><input type="search" class="bh-q" placeholder="Search websites" aria-label="Search websites" value="${esc(q)}"></div>
      <p class="bh-sub">Star up to ${MAX_PINS} to show them on the home burger. ${pins} of ${MAX_PINS} starred.</p>
      <div class="bh-note" role="status">${esc(note)}</div><div class="bh-list">${body}</div>
      <div class="bh-act"><div><label class="bh-file">Import bookmarks<input type="file" accept=".html,.htm,text/html"></label><button type="button" data-edit>Edit list</button></div><button type="button" class="save" data-close>Done</button></div>`;
  }
  function edit() {
    const groups = groupsOf(rows);
    return `<div class="bh-head"><h2>Edit websites</h2></div><p class="bh-sub">Change names, addresses and groups, or remove websites. Addresses start with https://.</p>
      <datalist id="bh-groups">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist>
      <div class="bh-rows">${rows.map((l, i) => `<div class="bh-row"><input aria-label="Name" placeholder="Name" value="${esc(l.name)}" data-k="name" data-i="${i}"><input aria-label="Web address" placeholder="https://…" inputmode="url" value="${esc(l.url)}" data-k="url" data-i="${i}"><input aria-label="Group" placeholder="Group" list="bh-groups" value="${esc(l.group)}" data-k="group" data-i="${i}"><button type="button" aria-label="Remove ${esc(l.name || 'website')}" data-rm="${i}">×</button></div>`).join('')}</div>
      <div class="bh-err" role="alert"></div>
      <div class="bh-act"><button type="button" data-add>Add a website</button><div><button type="button" data-cancel>Cancel</button><button type="button" class="save" data-save>Save websites</button></div></div>`;
  }
  function draw(focusQ) {
    d.innerHTML = `<div class="bh-dlg">${editing ? edit() : browse()}</div>`;
    if (focusQ) { const i = d.querySelector('.bh-q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  }

  d.addEventListener('input', e => {
    const t = e.target;
    if (t.classList.contains('bh-q')) { q = t.value.trim().toLowerCase(); note = ''; draw(true); return; }
    if (t.dataset.k) rows[+t.dataset.i][t.dataset.k] = t.value;
  });
  d.addEventListener('change', async e => {
    const f = e.target.closest('.bh-file input')?.files?.[0]; if (!f) return;
    try {
      const found = parseBookmarks(await f.text());
      if (!found.length) { note = 'No websites were found in that file. Export your bookmarks as HTML and try again.'; draw(); return; }
      const list = sites().map(x => ({ ...x })), key = x => (x.name || '').toLowerCase() + '|' + host(x.url);
      const have = new Set(list.flatMap(x => [x.url, key(x)]));
      const add = found.filter(x => !have.has(x.url) && !have.has(key(x)) && have.add(x.url) && have.add(key(x)));
      if (!add.length) { note = `All ${found.length} websites in that file are already here.`; draw(); return; }
      await saveSites(list.concat(add), `Imported ${add.length} website${add.length === 1 ? '' : 's'}.`);
      note = `Added ${add.length} website${add.length === 1 ? '' : 's'}${found.length > add.length ? `; ${found.length - add.length} were already here` : ''}.`;
      draw(); if (mode === 'home') home();
    } catch { note = 'That file could not be read. Export your bookmarks as HTML and try again.'; draw(); }
  });
  d.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.open != null) return openSite(sites()[+b.dataset.open]);
    if (b.dataset.pin != null) {
      const list = sites().map(x => ({ ...x })), l = list[+b.dataset.pin];
      if (!l.pin && list.filter(x => x.pin).length >= MAX_PINS) { note = `The burger holds ${MAX_PINS}. Unstar one first.`; draw(); return; }
      l.pin = !l.pin; note = '';
      await saveSites(list, l.pin ? `${l.name} added to the home burger.` : `${l.name} taken off the home burger.`);
      draw(); d.querySelector(`[data-pin="${b.dataset.pin}"]`)?.focus(); if (mode === 'home') home(); return;
    }
    if (b.hasAttribute('data-edit')) { rows = sites().map(x => ({ ...x })); editing = true; draw(); return; }
    if (b.hasAttribute('data-close')) return d.close();
    if (b.hasAttribute('data-cancel')) { editing = false; draw(); return; }
    if (b.dataset.rm != null) { rows.splice(+b.dataset.rm, 1); draw(); return; }
    if (b.hasAttribute('data-add')) { rows.push({ name: '', url: '', group: 'Added by you', icon: '', pin: false }); draw(); const r = d.querySelectorAll('.bh-row'); r[r.length - 1]?.querySelector('input')?.focus(); return; }
    if (b.hasAttribute('data-save')) {
      const clean = rows.map(r => ({ ...r, name: r.name.trim(), url: r.url.trim(), group: (r.group || '').trim() || 'Other' })).filter(r => r.name || r.url);
      const bad = clean.find(r => !r.name || !isUrl(r.url));
      if (bad) { d.querySelector('.bh-err').textContent = !bad.name ? 'Give every website a name.' : `“${bad.url || bad.name}” needs a full web address starting with https://.`; return; }
      await saveSites(clean, 'Websites saved.');
      editing = false; note = 'Websites saved.'; draw(); if (mode === 'home') home();
    }
  });
  d.addEventListener('close', () => d.remove());
  document.body.appendChild(d); draw();
  d.showModal();
  d.querySelector(editing ? '.bh-row input' : '.bh-q')?.focus();
}

// ---------- Google search ----------
// Takes the logo's place. Typing asks Google for suggestions (JSONP, since Google sends no CORS headers);
// Enter or a suggestion opens the Google results in a new tab, like the website buttons.
// Where Google's script is blocked (the claude.ai version), it suggests from recent searches instead.
const scss = document.createElement('style');
scss.textContent = `
.bh-search{position:relative;width:min(620px,100%);margin:6px auto 44px;font-family:Archivo,system-ui,sans-serif}
.bh-search form{display:flex;align-items:center;gap:10px;height:54px;padding:0 8px 0 18px;border:1.5px solid var(--ink);border-radius:27px;background:#fff;box-shadow:0 0 0 .5px var(--ink),0 0 10px rgba(33,26,22,.18)}
.bh-search.open form{border-radius:27px 27px 0 0;border-bottom-color:var(--line)}
.bh-search form:focus-within{box-shadow:0 0 0 .5px var(--ink),0 0 16px rgba(33,26,22,.28)}
.bh-search svg{flex:none;width:20px;height:20px;color:var(--mute)}
.bh-search input{flex:1;min-width:0;height:100%;border:0!important;outline:0!important;background:none!important;box-shadow:none!important;padding:0!important;font:500 17px/1.2 Archivo,system-ui,sans-serif!important;color:var(--ink)!important}
.bh-search input::-webkit-search-cancel-button{cursor:pointer}
.bh-search .go{flex:none;height:40px;padding:0 18px!important;border:0!important;border-radius:20px!important;background:var(--red)!important;color:#fff!important;font:600 15px/1 Archivo,system-ui,sans-serif!important;cursor:pointer;text-transform:none!important;letter-spacing:normal!important;min-height:0!important;box-shadow:none!important}
.bh-search .go:focus-visible{outline:3px solid var(--ink);outline-offset:2px}
.bh-search ul{position:absolute;z-index:20;left:0;right:0;top:100%;margin:0;padding:6px 0 10px;list-style:none;background:#fff;border:1.5px solid var(--ink);border-top:0;border-radius:0 0 27px 27px;box-shadow:0 10px 18px rgba(33,26,22,.14)}
.bh-search li{display:flex;align-items:center;gap:12px;padding:9px 20px;font:500 16px/1.3 Archivo,system-ui,sans-serif;cursor:pointer;color:var(--ink)}
.bh-search li svg{width:16px;height:16px}
.bh-search li b{font-weight:700}
.bh-search li[aria-selected=true],.bh-search li:hover{background:#F4EFEB}
.bh-search .src{padding:4px 20px 0;font-size:12px;color:var(--mute)}
html.bb-dark #app .bh-search form,html.bb-dark #app .bh-search ul{background:#1d1a18;border-color:#e9e2dc;box-shadow:0 0 0 .5px #e9e2dc}
html.bb-dark #app .bh-search input,html.bb-dark #app .bh-search li{color:#f3eee9!important}
html.bb-dark #app .bh-search li[aria-selected=true],html.bb-dark #app .bh-search li:hover{background:#2c2724}
`;
document.head.appendChild(scss);
const MAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.6-4.6"/></svg>';
const CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
function searchBox() {
  return `<div class="bh-search" role="search"><form autocomplete="off">${MAG}<input type="search" id="bh-google" name="q" placeholder="Search Google" aria-label="Search Google" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="bh-sug" spellcheck="false" enterkeyhint="search"><button type="submit" class="go">Search</button></form><ul id="bh-sug" role="listbox" hidden></ul></div>`;
}
const RECENT_KEY = 'bb-recent-searches';
const recent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch { return []; } };
const remember = q => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([q, ...recent().filter(x => x.toLowerCase() !== q.toLowerCase())].slice(0, 12))); } catch {} };
let googleOk = true;
function googleSuggest(q) {
  return new Promise(res => {
    if (!googleOk) return res(null);
    const cb = 'bhSug' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), s = document.createElement('script');
    const done = v => { clearTimeout(t); delete window[cb]; s.remove(); res(v); };
    const t = setTimeout(() => done(null), 3000);
    window[cb] = d => done(Array.isArray(d?.[1]) ? d[1].filter(x => typeof x === 'string').slice(0, 8) : []);
    s.onerror = () => { googleOk = false; done(null); };
    s.src = 'https://suggestqueries.google.com/complete/search?client=firefox&hl=en&q=' + encodeURIComponent(q) + '&callback=' + cb;
    document.head.appendChild(s);
  });
}
function openGoogle(q) {
  q = String(q || '').trim(); if (!q) return;
  remember(q);
  const url = 'https://www.google.com/search?q=' + encodeURIComponent(q);
  let w = null; try { w = window.open(url, '_blank', 'noopener'); } catch {}
  if (!w) { const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); }
}
function wireSearch(box) {
  if (!box) return;
  const input = box.querySelector('input'), list = box.querySelector('ul');
  let items = [], sel = -1, seq = 0, typed = '', timer = 0;
  const close = () => { items = []; sel = -1; list.hidden = true; list.innerHTML = ''; box.classList.remove('open'); input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const show = (arr, fromRecent) => {
    items = arr; sel = -1;
    if (!arr.length) return close();
    const low = typed.toLowerCase();
    list.innerHTML = arr.map((t, i) => {
      const k = t.toLowerCase().startsWith(low) && low ? `${esc(t.slice(0, low.length))}<b>${esc(t.slice(low.length))}</b>` : esc(t);
      return `<li role="option" id="bh-sug-${i}" data-i="${i}" aria-selected="false">${fromRecent ? CLOCK : MAG}<span>${k}</span></li>`;
    }).join('') + (fromRecent && !googleOk && typed ? '<div class="src">Recent searches</div>' : '');
    list.hidden = false; box.classList.add('open'); input.setAttribute('aria-expanded', 'true');
  };
  const pick = i => {
    sel = i;
    list.querySelectorAll('li').forEach((li, n) => li.setAttribute('aria-selected', n === i ? 'true' : 'false'));
    if (i >= 0) { input.value = items[i]; input.setAttribute('aria-activedescendant', 'bh-sug-' + i); } else { input.value = typed; input.removeAttribute('aria-activedescendant'); }
  };
  const fromRecent = q => recent().filter(x => !q || x.toLowerCase().includes(q.toLowerCase())).slice(0, 8);
  const update = async () => {
    const q = typed.trim(), my = ++seq;
    if (!q) return show(fromRecent(''), true);
    const g = await googleSuggest(q);
    if (my !== seq || document.activeElement !== input) return;
    if (g) show(g.filter(x => x.toLowerCase() !== q.toLowerCase() || g.length === 1), false); else show(fromRecent(q), true);
  };
  input.addEventListener('input', () => { typed = input.value; clearTimeout(timer); timer = setTimeout(update, 120); });
  input.addEventListener('focus', () => { typed = input.value; update(); });
  input.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); pick(sel + 1 >= items.length ? -1 : sel + 1); }
    else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); pick(sel - 1 < -1 ? items.length - 1 : sel - 1); }
    else if (e.key === 'Escape') { if (items.length) { e.preventDefault(); pick(-1); close(); } }
  });
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) close(); }, 150));
  list.addEventListener('pointerdown', e => e.preventDefault());
  list.addEventListener('click', e => { const li = e.target.closest('li'); if (!li) return; const t = items[+li.dataset.i]; input.value = t; close(); openGoogle(t); });
  box.querySelector('form').addEventListener('submit', e => { e.preventDefault(); e.stopPropagation(); const q = input.value; close(); openGoogle(q); });
}

// ---------- Wiring ----------
const style = () => (S?.settings?.homeStyle === 'burger' ? 'burger' : 'simple');
const burgerHome = home;
home = function () { return style() === 'burger' ? burgerHome.apply(this, arguments) : bhHome(); };
document.addEventListener('click', e => {
  const b = e.target.closest?.('.bh [data-bh-go], .bh [data-bh-site], .bh [data-bh-all], .bh [data-action="topping"]'); if (!b) return;
  e.preventDefault(); e.stopImmediatePropagation();
  try { sound('tick'); } catch {}
  if (b.dataset.bhGo) return navigate(b.dataset.bhGo);
  if (b.dataset.action === 'topping') return openTopping(Number(b.dataset.id));
  if (b.dataset.bhSite != null) return openSite(sites()[+b.dataset.bhSite]);
  allSites();
}, true);

// ---------- Setting ----------
const baseSettings = settings;
settings = function () {
  const r = baseSettings.apply(this, arguments);
  const anchor = document.querySelector('#app .settings-sections');
  if (anchor) {
    const cur = style();
    const panel = document.createElement('section');
    panel.className = 'panel'; panel.id = 'home-style-settings';
    panel.innerHTML = `<h2>Home screen</h2><p class="subtle">What you see when you open BurgerBoss or tap the logo.</p><div class="sh-choice" role="radiogroup" aria-label="Home screen">${[['simple', 'Three burgers'], ['burger', '3D burger']].map(([v, l]) => `<label class="check"><input type="radio" name="homeStyle" value="${v}" ${cur === v ? 'checked' : ''}>${l}</label>`).join('')}</div>`;
    anchor.after(panel);
    panel.addEventListener('change', async e => {
      const v = e.target?.value; if (v !== 'simple' && v !== 'burger') return;
      try { await saved('settings', { homeStyle: v }, v === 'simple' ? 'Home screen set to Three burgers.' : 'Home screen set to 3D burger.'); }
      catch (err) { toast(err.message); }
    });
  }
  return r;
};
window.BBHome = { allSites: () => allSites() };
})();
