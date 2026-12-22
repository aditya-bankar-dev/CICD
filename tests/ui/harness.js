const { JSDOM, ResourceLoader, VirtualConsole } = require('jsdom'); const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:5056';
const BS = fs.readFileSync(path.join(__dirname, 'node_modules/bootstrap/dist/js/bootstrap.bundle.min.js')), CH = fs.readFileSync(path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js'));
class Loader extends ResourceLoader { fetch(url, o) { if (url.includes('bootstrap.bundle')) return Promise.resolve(BS); if (url.includes('chart.umd')) return Promise.resolve(CH); if (url.startsWith(BASE)) return super.fetch(url, o); return Promise.resolve(Buffer.from('')); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function login(email = 'admin@kirana.in', password = 'Admin@123') { const r = await (await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })).json(); return r; }
async function open(page, { lang = 'en', auth, wait = 1800, url } = {}) {
  const errors = [], calls = [], opened = [], vc = new VirtualConsole();
  vc.on('jsdomError', e => { const m = e.detail?.message || e.message; if (!/Not implemented: navigation|Could not load/.test(m)) errors.push('JS: ' + m + (e.detail?.stack ? ' @ ' + String(e.detail.stack).split('\n')[1]?.trim() : '')); });
  vc.on('error', (...a) => errors.push('console.error: ' + a.join(' ')));
  const dom = await JSDOM.fromURL(`${BASE}/${url || page + '.html'}`, { runScripts: 'dangerously', resources: new Loader(), pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
    w.localStorage.setItem('language', lang); w.localStorage.setItem('theme', 'light');
    if (auth) { w.localStorage.setItem('token', auth.token); w.localStorage.setItem('user', JSON.stringify(auth.user)); }
    w.fetch = async (u, o = {}) => { const full = new URL(u, BASE + '/').href; let body = o.body;
      if (body && body.constructor && body.constructor.name === 'FormData') { const f = new FormData(); for (const [k, v] of body.entries()) if (typeof v === 'string') f.append(k, v); else f.append(k, new Blob([await v.arrayBuffer?.() ?? ''], { type: v.type }), v.name); body = f; }
      calls.push((o.method || 'GET') + ' ' + full.replace(BASE, '') + (typeof body === 'string' ? ' ' + body.slice(0, 200) : ''));
      return fetch(full, { ...o, body }); };
    w.alert = m => calls.push('ALERT ' + m); w.confirm = m => { calls.push('CONFIRM ' + m); return true; }; w.open = u => opened.push(u); w.URL.createObjectURL = () => 'blob:x';
    if (!w.crypto.randomUUID) w.crypto.randomUUID = () => 'k' + Math.random().toString(36).slice(2) + Date.now();
    w.HTMLCanvasElement.prototype.getContext = function () { return new Proxy({ canvas: this }, { get: (t, p) => p in t ? t[p] : p === 'measureText' ? () => ({ width: 10 }) : p === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}, set: (t, p, v) => (t[p] = v, true) }); };
  } });
  await sleep(wait); return { dom, w: dom.window, d: dom.window.document, errors, calls, opened, close: () => dom.window.close() };
}
module.exports = { open, login, sleep, BASE };
