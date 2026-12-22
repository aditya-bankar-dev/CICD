process.on('uncaughtException', () => {}); process.on('unhandledRejection', () => {});
const { open, login, sleep, BASE } = require('./harness');
let pass = 0, fail = 0; const bad = [];
const ok = (n, c, x) => { if (c) pass++; else { fail++; bad.push(n + (x !== undefined ? ' -> ' + String(JSON.stringify(x)).slice(0, 160) : '')); } };
const api = async (p, tok, o = {}) => (await fetch(BASE + '/api' + p, { ...o, headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' } })).json();
(async () => {
  const a = await login(); const auth = { token: a.token, user: a.user }, T = a.token;
  for (const lang of ['mr', 'en']) {
    const L = lang.toUpperCase() + ': ';
    // ---- login page: wrong password then right one
    let s = await open('login', { lang }); let d = s.d, w = s.w;
    d.getElementById('email').value = 'admin@kirana.in'; d.getElementById('password').value = 'wrongpass'; d.getElementById('f').dispatchEvent(new w.Event('submit', { cancelable: true })); await sleep(900);
    const err = d.getElementById('err').textContent; ok(L + 'login shows error', err.length > 3, err); if (lang === 'mr') ok(L + 'login error is Marathi', /[\u0900-\u097F]/.test(d.getElementById('err').textContent) || /[\u0900-\u097F]/.test(err), err);
    d.getElementById('password').value = 'Admin@123'; d.getElementById('f').dispatchEvent(new w.Event('submit', { cancelable: true })); await sleep(900);
    ok(L + 'login stores token + user', !!w.localStorage.getItem('token') && JSON.parse(w.localStorage.getItem('user') || '{}').role === 'admin'); s.close();

    // ---- POS bill
    const before = (await api('/products', T)).data.find(p => p.sku === 'GR001').quantity;
    s = await open('billing', { lang, auth }); d = s.d; w = s.w;
    ok(L + 'POS empty cart text', /Cart is empty|कार्ट रिकामी/.test(d.getElementById('cart').textContent));
    const se = d.getElementById('search'); se.value = '8901000000011'; se.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await sleep(900);
    ok(L + 'barcode adds item to cart', d.querySelectorAll('#cart tr[data-id]').length === 1, d.getElementById('cart').textContent.slice(0, 80));
    ok(L + 'total shows ₹110', /110\.00/.test(d.getElementById('total').textContent), d.getElementById('total').textContent);
    d.querySelector('[data-a="+"]').click(); await sleep(100); ok(L + 'qty + button -> total 220', /220\.00/.test(d.getElementById('total').textContent));
    d.querySelector('[data-a="-"]').click(); await sleep(100); ok(L + 'qty - button -> total 110', /110\.00/.test(d.getElementById('total').textContent));
    d.querySelector('[data-fill="pcash"]').click(); await sleep(100); ok(L + 'cash=total fills 110', d.getElementById('pcash').value === '110', d.getElementById('pcash').value);
    d.getElementById('pay').click(); await sleep(1500);
    ok(L + 'sale POSTed', s.calls.some(c => c.startsWith('POST /api/sales')), s.calls.filter(c => /sales/.test(c)));
    ok(L + 'success modal shown', d.getElementById('done').classList.contains('show'), d.getElementById('done').className);
    ok(L + 'cart cleared after sale', d.querySelectorAll('#cart tr[data-id]').length === 0);
    const after = (await api('/products', T)).data.find(p => p.sku === 'GR001').quantity; ok(L + 'stock reduced by 1', after === before - 1, [before, after]);
    d.getElementById('pThermal').click(); await sleep(500); ok(L + 'thermal receipt opens', s.opened.length >= 1 || s.calls.some(c => /pdf\?format=thermal/.test(c)), s.calls.slice(-2)); s.close();

    // ---- purchases filters + payment method values
    s = await open('purchases', { lang, auth }); d = s.d; w = s.w;
    d.getElementById('fs').value = 'draft'; d.getElementById('fs').dispatchEvent(new w.Event('change')); await sleep(700);
    ok(L + 'status filter sends English value', s.calls.some(c => /purchases\?.*status=draft/.test(c)), s.calls.filter(c => /purchases\?/.test(c)));
    ok(L + 'payment method option value is English', [...d.getElementById('pm').options].map(o => o.value).join() === 'cash,upi,card,bank', [...d.getElementById('pm').options].map(o => o.value).join()); s.close();

    // ---- products: add a product through the real form
    s = await open('products', { lang, auth }); d = s.d; w = s.w; d.getElementById('add').click(); await sleep(900);
    const f = id => d.getElementById('f_' + id); const sku = 'UI' + Date.now() + lang;
    ok(L + 'add-product form opens', !!f('sku'));
    if (f('sku')) { f('sku').value = sku; f('name').value = 'UI Test Item'; f('category_id').value = '1'; f('purchase_price').value = '10'; f('selling_price').value = '12'; f('mrp').value = '12'; f('quantity').value = '7';
      const form = d.querySelector('.modal.show form, .modal form'); form.requestSubmit(form.querySelector('button.btn-green')); await sleep(1500);
      const prods = (await api('/products?q=' + sku, T)).data; ok(L + 'product created via UI', prods.length === 1 && prods[0].quantity === 7, [s.calls.filter(c => /POST \/api\/products/.test(c)), prods.length]); }
    s.close();

    // ---- inventory movement
    s = await open('inventory', { lang, auth }); d = s.d; w = s.w;
    ok(L + 'inventory history loaded (renamed function works)', d.querySelectorAll('#rows tr').length > 1, d.querySelectorAll('#rows tr').length);
    const pid = (await api('/products?q=GR002', T)).data[0]; d.getElementById('prod').value = String(pid.id); d.getElementById('type').value = 'stock_in'; d.getElementById('qty').value = '3'; d.getElementById('go').click(); await sleep(1200);
    const p2 = (await api('/products?q=GR002', T)).data[0]; ok(L + 'stock-in via UI updates stock', p2.quantity === pid.quantity + 3, [pid.quantity, p2.quantity]); s.close();
  }
  console.log(`UI FLOWS  PASS ${pass}  FAIL ${fail}`); bad.forEach(b => console.log(' ✗ ' + b));
})().catch(e => { console.log('CRASH', String(e.stack).slice(0, 400)); });
