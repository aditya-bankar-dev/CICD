process.on('uncaughtException', e => { global.__uncaught = (global.__uncaught || []); global.__uncaught.push(String(e && e.message).slice(0, 160)); });
process.on('unhandledRejection', e => { global.__uncaught = (global.__uncaught || []); global.__uncaught.push('rej: ' + String(e && e.message).slice(0, 160)); });
const { open, login, sleep } = require('./harness');
const PAGES = ['login', 'dashboard', 'billing', 'products', 'inventory', 'purchases', 'suppliers', 'customers', 'expenses', 'reports', 'settings', 'sales', 'cash', 'audit', 'payments'];
(async () => {
  const a = await login(); const auth = { token: a.token, user: a.user };
  const report = {};
  for (const lang of ['en', 'mr']) for (const p of PAGES) {
    const s = await open(p, { lang, auth: p === 'login' ? null : auth });
    const d = s.d, sels = {}; d.querySelectorAll('select').forEach(x => { sels[x.id || x.className] = [...x.options].map(o => o.value).join('|'); });
    const rows = d.querySelectorAll('tbody tr').length, cards = d.querySelectorAll('.cardx').length, stats = d.querySelectorAll('.stat').length;
    const latin = []; const walker = d.createTreeWalker(d.body, 4); let n; while ((n = walker.nextNode())) { const p2 = n.parentElement; if (/^(SCRIPT|STYLE)$/.test(p2.tagName)) continue; const t = n.nodeValue.trim(); if (/[A-Za-z]{3,}/.test(t)) latin.push(t.slice(0, 70)); }
    [...d.querySelectorAll('[placeholder],[title]')].forEach(e => { const t = e.getAttribute('placeholder') || e.getAttribute('title'); if (/[A-Za-z]{3,}/.test(t)) latin.push('[attr] ' + t); });
    report[p + ':' + lang] = { errors: s.errors, rows, cards, stats, sels, latin: [...new Set(latin)] }; s.close();
  }
  require('fs').writeFileSync('scan.json', JSON.stringify(report, null, 1));
  console.log('PAGE         lang  rows cards stats errors');
  for (const [k, v] of Object.entries(report)) console.log(k.padEnd(18), String(v.rows).padStart(4), String(v.cards).padStart(5), String(v.stats).padStart(5), '  ', v.errors.length);
  console.log('uncaught:', [...new Set(global.__uncaught || [])].join(' || ').slice(0, 500));
  console.log('\n=== JS errors ==='); for (const [k, v] of Object.entries(report)) v.errors.forEach(e => console.log(k, '=>', e.slice(0, 220)));
  console.log('\n=== <select> values that differ between English and Marathi (breaks filters/forms) ===');
  let diff = 0; for (const p of PAGES) { const e = report[p + ':en'].sels, m = report[p + ':mr'].sels; for (const id of Object.keys(e)) if (e[id] !== m[id]) { diff++; console.log(p, '#' + id, '\n  en:', e[id], '\n  mr:', m[id]); } } if (!diff) console.log('none');
})().catch(e => { console.error('HARNESS CRASH', e); process.exit(1); });
