// UI flows for: sales returns, cash drawer, audit log, barcode labels, UPI/card confirmation (English + Marathi). Run on the sample database.
process.on('uncaughtException', () => {}); process.on('unhandledRejection', () => {});
const { open, login, sleep, BASE } = require('./harness');
let pass = 0, fail = 0; const bad = []; const ok = (n, c, x) => { if (c) pass++; else { fail++; bad.push(n + (x !== undefined ? ' -> ' + String(JSON.stringify(x)).slice(0, 200) : '')); } };
const api = (p, tok, o = {}) => fetch(BASE + '/api' + p, { ...o, headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' } }).then(r => r.json());
const post = (p, tok, b) => api(p, tok, { method: 'POST', body: JSON.stringify(b) });
const setv = (w, el, v) => { el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); };
(async () => {
  const a = await login(); const auth = { token: a.token, user: a.user }, T = a.token, sku = 'U2' + Date.now();
  const P = (await post('/products', T, { sku, name: 'UI Flow Item', barcode: 'BC' + sku, category_id: 5, purchase_price: 60, selling_price: 100, mrp: 100, gst_rate: 5, quantity: 200 })).id;
  for (const lang of ['mr', 'en']) {
    const L = lang.toUpperCase() + ': ';
    // ---- sales return through the screen
    const sale = await post('/sales', T, { idempotency_key: 'u2' + Math.random(), items: [{ product_id: P, quantity: 3 }], payments: [{ method: 'cash', amount: 300 }] });
    let s = await open('sales', { lang, auth }), d = s.d, w = s.w; setv(w, d.getElementById('q'), sale.invoice_no); await sleep(900);
    const row = d.querySelector('#rows tr[data-id]'); ok(L + 'sales list finds the bill', !!row && row.textContent.includes(sale.invoice_no), d.getElementById('rows').textContent.slice(0, 80));
    if (row) { row.click(); await sleep(900); ok(L + 'bill detail opens with the item', d.getElementById('detm').classList.contains('show') && d.getElementById('ditems').textContent.includes('UI Flow Item'));
      d.getElementById('bR').click(); await sleep(500); const inp = d.querySelector('#ritems input[data-q]'); ok(L + 'return form lists the item', !!inp);
      if (inp) { setv(w, inp, '1'); await sleep(100); ok(L + 'refund preview shows 100.00', /100\.00/.test(d.getElementById('rref').textContent), d.getElementById('rref').textContent); d.getElementById('rgo').click(); await sleep(1400);
        const sd = (await api('/sales/' + sale.id, T)).data; ok(L + 'return saved via UI (1 returned, refund 100)', sd.returns.length === 1 && sd.items[0].returned === 1 && sd.returns[0].refund_amount === 100, sd.returns); } }
    s.close();
    // ---- cash drawer through the screen (fresh cashier)
    const em = `u2c${Date.now()}${lang}@t.in`; await post('/users', T, { name: 'UI Cashier', email: em, password: 'Passw0rd!', role: 'cashier' }); const cl = await login(em, 'Passw0rd!');
    s = await open('cash', { lang, auth: { token: cl.token, user: cl.user } }); d = s.d; w = s.w; setv(w, d.getElementById('oc'), '500'); d.getElementById('open').click(); await sleep(1200);
    ok(L + 'drawer opens from the screen', !!d.getElementById('close'), d.getElementById('mine').textContent.slice(0, 80));
    await post('/sales', cl.token, { idempotency_key: 'u2d' + Math.random(), items: [{ product_id: P, quantity: 1 }], payments: [{ method: 'cash', amount: 100 }] });
    const cc = d.getElementById('cc'); if (cc) { setv(w, cc, '600'); d.getElementById('close').click(); await sleep(1500); ok(L + 'closing shows a balanced result', /Balanced|ताळमेळ/.test(d.getElementById('mine').textContent), d.getElementById('mine').textContent.slice(0, 160));
      const ses = (await api('/cash-sessions', cl.token)).data[0]; ok(L + 'session stored: expected 600, difference 0', ses.status === 'closed' && ses.expected_cash === 600 && ses.difference === 0, ses); }
    ok(L + 'history table lists the drawer', d.querySelectorAll('#rows tr').length >= 1); s.close();
    // ---- audit log
    s = await open('audit', { lang, auth }); d = s.d; ok(L + 'audit log shows rows and an action filter', d.querySelectorAll('#rows tr').length > 3 && d.getElementById('act').options.length > 3, [d.querySelectorAll('#rows tr').length, d.getElementById('act').options.length]); s.close();
    // ---- barcode labels
    s = await open('products', { lang, auth }); d = s.d; w = s.w; d.querySelector('.sel').checked = true; d.getElementById('lab').click(); await sleep(600);
    const cp = d.getElementById('f_copies'); ok(L + 'label dialog opens', !!cp);
    if (cp) { setv(w, cp, '2'); const form = d.querySelector('.modal form'); form.requestSubmit(form.querySelector('button.btn-green')); await sleep(1500); ok(L + 'label PDF requested and opened', s.calls.some(c => /products\/labels\?ids=\d+.*copies=2/.test(c)) && s.opened.length === 1, [s.calls.filter(c => /labels/.test(c)), s.opened.length]); }
    ok(L + 'row checkboxes present', d.querySelectorAll('.sel').length > 3); s.close();
    // ---- UPI confirmation gate on the POS
    s = await open('billing', { lang, auth }); d = s.d; w = s.w; const se = d.getElementById('search'); se.value = 'BC' + sku; se.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await sleep(900);
    setv(w, d.getElementById('pupi'), '100'); await sleep(100); ok(L + 'UPI amount reveals the confirmation box', d.getElementById('payConfirm').hidden === false);
    d.getElementById('pay').click(); await sleep(700); ok(L + 'bill is blocked until payment is confirmed', !s.calls.some(c => /^POST \/api\/sales/.test(c)), s.calls.filter(c => /sales/.test(c)));
    d.getElementById('pok').checked = true; setv(w, d.getElementById('pref'), 'UTR' + lang); d.getElementById('pay').click(); await sleep(1500);
    const last = (await api('/sales', T)).data[0], det = (await api('/sales/' + last.id, T)).data; ok(L + 'confirmed UPI bill saved with its reference', det.payments[0].method === 'upi' && det.payments[0].reference === 'UTR' + lang, det.payments); s.close();
  }
  console.log(`UI FLOWS v2  PASS ${pass}  FAIL ${fail}`); bad.forEach(b => console.log(' ✗ ' + b));
})().catch(e => console.log('CRASH', String(e.stack).slice(0, 400)));
