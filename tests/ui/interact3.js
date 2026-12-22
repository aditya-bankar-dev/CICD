// UI flows for verified UPI/card payments (server must run with PAYMENT_PROVIDER=mock), the live Online Payments page and the category manager. English + Marathi.
process.on('uncaughtException', () => {}); process.on('unhandledRejection', () => {});
const { open, login, sleep, BASE } = require('./harness');
let pass = 0, fail = 0; const bad = []; const ok = (n, c, x) => { if (c) pass++; else { fail++; bad.push(n + (x !== undefined ? ' -> ' + String(JSON.stringify(x)).slice(0, 200) : '')); } };
const api = (p, tok, o = {}) => fetch(BASE + '/api' + p, { ...o, headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' } }).then(r => r.json());
const post = (p, tok, b) => api(p, tok, { method: 'POST', body: JSON.stringify(b) });
const setv = (w, el, v) => { el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); };
const scan = async (s, code) => { const se = s.d.getElementById('search'); se.value = code; se.dispatchEvent(new s.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await sleep(900); };
(async () => {
  const a = await login(), T = a.token, auth = { token: a.token, user: a.user }, sku = 'P3' + Date.now();
  await post('/products', T, { sku, name: 'Pay Flow Item', barcode: 'BC' + sku, category_id: 5, purchase_price: 60, selling_price: 100, mrp: 100, gst_rate: 5, quantity: 500 });
  const em = `p3c${Date.now()}@t.in`; await post('/users', T, { name: 'Pay Cashier', email: em, password: 'Passw0rd!', role: 'cashier' }); const cl = await login(em, 'Passw0rd!');
  for (const lang of ['mr', 'en']) {
    const L = lang.toUpperCase() + ': ';
    // ---- UPI request -> QR -> payment arrives -> record shown by itself -> bill
    let s = await open('billing', { lang, auth }), d = s.d; ok(L + 'payment-request buttons appear when a provider is configured', d.getElementById('gwBox').hidden === false && d.getElementById('qrBtn').hidden === true);
    await scan(s, 'BC' + sku); d.getElementById('reqUpi').click(); await sleep(1500);
    ok(L + 'QR for the exact amount is shown and the UPI amount is locked', !!d.querySelector('#gwUpi img') && d.getElementById('pupi').value === '100' && d.getElementById('pupi').readOnly, d.getElementById('gwUpi').innerHTML.slice(0, 80));
    ok(L + 'strict check: bill is not completed while the payment is pending', await (async () => { d.getElementById('pay').click(); await sleep(900); return !s.calls.some(c => /^POST \/api\/sales/.test(c)); })());
    d.querySelector('[data-gws="upi"]').click(); await sleep(1800);   // manager/admin "simulate" (demo); a real gateway does this by itself
    const box = d.querySelector('#gwUpi .alert-success'); ok(L + 'payment record appears automatically (payer + transaction id)', !!box && /mock_/.test(box.textContent) && /cu\*\*\*@upi/.test(box.textContent), box && box.textContent.slice(0, 120));
    if (lang === 'mr') ok('MR: payment record is in Marathi', /देणारा|व्यवहार/.test(box.textContent), box.textContent.slice(0, 100));
    ok(L + 'no manual tick box needed once the payment is verified', d.getElementById('payConfirm').hidden === true);
    d.getElementById('pay').click(); await sleep(1800); const last = (await api('/sales', T)).data[0], det = (await api('/sales/' + last.id, T)).data;
    ok(L + 'bill saved with the verified gateway payment id', det.payments[0].method === 'upi' && /^mock_/.test(det.payments[0].reference), det.payments); s.close();
    // ---- clearing the cart cancels a pending request
    s = await open('billing', { lang, auth }); d = s.d; await scan(s, 'BC' + sku); d.getElementById('reqCard').click(); await sleep(1300);
    ok(L + 'card request waits for the machine (no QR)', !!d.getElementById('gwCard').textContent.trim() && !d.querySelector('#gwCard img'));
    const pend = (await api('/payments/transactions?status=pending&method=card', T)).data[0]; d.getElementById('clear').click(); await sleep(900);
    const after = (await api('/payments/transactions?q=' + pend.intent_ref, T)).data[0]; ok(L + 'clear cart cancels the open request', after.status === 'cancelled', after); s.close();
    // ---- a payment that arrived without a request can be attached to the bill
    const x = (await post('/payments/intents', T, { amount: 100, method: 'card' })).data; await post(`/payments/intents/${x.id}/simulate`, T, {});
    s = await open('billing', { lang, auth }); d = s.d; await scan(s, 'BC' + sku); d.getElementById('gwUse').click(); await sleep(900);
    const sel = d.getElementById('f_id'); ok(L + 'received-payment list opens', !!sel && [...sel.options].some(o => o.value === String(x.id)));
    if (sel) { setv(s.w, sel, String(x.id)); const fm = [...d.querySelectorAll('.modal form')].pop(); fm.requestSubmit(fm.querySelector('button.btn-green')); await sleep(800);
      ok(L + 'attached payment fills and locks the card amount', d.getElementById('pcard').value === '100' && d.getElementById('pcard').readOnly && !!d.querySelector('#gwCard .alert-success'));
      d.getElementById('pay').click(); await sleep(1800); const ls = (await api('/sales', T)).data[0], ld = (await api('/sales/' + ls.id, T)).data, tx = (await api('/payments/transactions?q=' + x.intent_ref, T)).data[0];
      ok(L + 'bill is saved and the payment shows the invoice', ld.payments[0].method === 'card' && /^mock_/.test(ld.payments[0].reference) && tx.invoice_no === ls.invoice_no, [ld.payments, tx && tx.invoice_no]); }
    s.close();
    // ---- a cashier cannot fake a payment
    s = await open('billing', { lang, auth: { token: cl.token, user: cl.user } }); d = s.d; await scan(s, 'BC' + sku); d.getElementById('reqUpi').click(); await sleep(1300);
    ok(L + 'cashier sees the QR but no "simulate" button', !!d.querySelector('#gwUpi img') && !d.querySelector('[data-gws]')); d.getElementById('clear').click(); await sleep(500); s.close();
  }
  // ---- live Online Payments page: a payment that arrives shows up by itself
  const s = await open('payments', { lang: 'mr', auth, wait: 2200 }), d = s.d; const before = d.querySelectorAll('#rows tr[data-id]').length;
  const it = (await post('/payments/intents', T, { amount: 321, method: 'card' })).data; await post(`/payments/intents/${it.id}/simulate`, T, {}); await sleep(5200);
  const rowsNow = d.querySelectorAll('#rows tr[data-id]'), row = [...rowsNow].find(r => r.textContent.includes(it.intent_ref));
  ok('MR: new payment appears on the page automatically', rowsNow.length > before && !!row && /321\.00/.test(row.textContent), [before, rowsNow.length]);
  ok('MR: a toast announces it in Marathi', [...d.querySelectorAll('.toastx')].some(t => /पेमेंट मिळाले/.test(t.textContent)), [...d.querySelectorAll('.toastx')].map(t => t.textContent));
  ok('MR: unbilled payment is flagged', /बिल केले नाही/.test(row.textContent), row.textContent.slice(-60)); ok('summary cards are filled', d.querySelectorAll('#sum .stat').length === 4);
  row.click(); await sleep(400); ok('row opens the full transaction record', /mock_/.test(d.getElementById('db').textContent), d.getElementById('db').textContent.slice(0, 80)); s.close();
  // ---- category manager (own categories instead of the demo ones)
  const p = await open('products', { lang: 'en', auth }), pd = p.d; pd.getElementById('cats').click(); await sleep(900); ok('category manager lists categories', pd.querySelectorAll('#catRows tr').length >= 5, pd.querySelectorAll('#catRows tr').length);
  pd.getElementById('catAdd').click(); await sleep(500); const name = 'My Cat ' + Date.now(); setv(p.w, pd.getElementById('f_name'), name); const form = [...pd.querySelectorAll('.modal form')].pop(); form.requestSubmit(form.querySelector('button.btn-green')); await sleep(1300);
  ok('new category saved and visible in the product filter', (await api('/categories', T)).data.some(c => c.name === name) && [...pd.getElementById('cat').options].some(o => o.text === name)); p.close();
  console.log(`UI FLOWS v3  PASS ${pass}  FAIL ${fail}`); bad.forEach(b => console.log(' ✗ ' + b));
})().catch(e => console.log('CRASH', String(e.stack).slice(0, 400)));
