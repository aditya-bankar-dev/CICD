// Tests for: sales returns/refunds, cash drawer, audit log, barcode labels/generation, Excel template + Marathi headers.
// Run after (or without) e2e.js on the sample database:  BASE=http://localhost:5000/api node tests/e2e-v2.js
const ExcelJS = require('exceljs'); const BASE = process.env.BASE || 'http://localhost:5000/api';
let pass = 0, fail = 0; const bad = []; const ok = (n, c, x) => { if (c) pass++; else { fail++; bad.push(n + (x !== undefined ? '  -> ' + JSON.stringify(x).slice(0, 220) : '')); } };
async function call(method, path, token, body) { const h = {}; if (token) h.Authorization = 'Bearer ' + token; let b; if (body instanceof FormData) b = body; else if (body) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); } const r = await fetch(BASE + path, { method, headers: h, body: b }); const buf = Buffer.from(await r.arrayBuffer()); let json = null; try { json = JSON.parse(buf.toString()); } catch {} return { status: r.status, json, buf }; }
const login = async (e, p = 'Admin@123') => (await call('POST', '/auth/login', null, { email: e, password: p })).json?.token;
const fd = o => { const f = new FormData(); Object.entries(o).forEach(([k, v]) => f.append(k, v)); return f; };
const uid = () => 'k' + Math.random().toString(36).slice(2) + Date.now(), near = (a, b) => Math.abs(a - b) < 0.011;
(async () => {
  const A = await login('admin@kirana.in'), M = await login('manager@kirana.in'), C = await login('cashier@kirana.in');
  const sale = (t, items, payments, extra = {}) => call('POST', '/sales', t, { idempotency_key: uid(), items, payments, ...extra });
  const stock = async sku => (await call('GET', '/products?q=' + sku, A)).json.data[0];
  const mk = async (sku, name, extra = {}) => (await call('POST', '/products', M, fd({ sku, name, category_id: 5, purchase_price: 60, selling_price: 100, mrp: 100, gst_rate: 5, quantity: 20, ...extra }))).json.id;

  // ---------------- RETURNS ----------------
  const sku = 'RT' + Date.now(), P = await mk(sku, 'Return Test Item', { barcode: 'BC' + sku });
  const c0 = (await call('GET', '/customers/2', A)).json.data;
  let r = await sale(C, [{ product_id: P, quantity: 3 }], [{ method: 'cash', amount: 300 }], { customer_id: 2 }); const S1 = r.json.id;
  const d0 = (await call('GET', '/dashboard', A)).json.data, sd = (await call('GET', '/sales/' + S1, A)).json.data, item = sd.items[0].id;
  ok('cashier cannot process a return (RBAC)', (await call('POST', `/sales/${S1}/return`, C, { items: [{ sale_item_id: item, quantity: 1 }] })).status === 403);
  ok('return: empty items -> 400', (await call('POST', `/sales/${S1}/return`, M, { items: [] })).status === 400);
  ok('return: zero quantity -> 400', (await call('POST', `/sales/${S1}/return`, M, { items: [{ sale_item_id: item, quantity: 0 }] })).status === 400);
  ok('return: bad refund method -> 400', (await call('POST', `/sales/${S1}/return`, M, { items: [{ sale_item_id: item, quantity: 1 }], refund_method: 'bitcoin' })).status === 400);
  ok('return: unknown sale -> 404', (await call('POST', '/sales/999999/return', M, { items: [{ sale_item_id: item, quantity: 1 }] })).status === 404);
  ok('return: item from another sale -> 400', (await call('POST', `/sales/${S1}/return`, M, { items: [{ sale_item_id: 999999, quantity: 1 }] })).status === 400);
  r = await call('POST', `/sales/${S1}/return`, M, { items: [{ sale_item_id: item, quantity: 1 }], reason: 'Customer changed mind' });
  ok('partial return ok, refund 100, return number', r.status === 201 && r.json.refund_amount === 100 && /^RET-\d{6}$/.test(r.json.return_no) && r.json.sale_status === 'completed', r.json);
  ok('returned goods back in stock (20-3+1)', (await stock(sku)).quantity === 18);
  const c1 = (await call('GET', '/customers/2', A)).json.data; ok('customer spend reduced by refund', near(c0.total_spent + 300 - 100, c1.total_spent), [c0.total_spent, c1.total_spent]);
  const d1 = (await call('GET', '/dashboard', A)).json.data; ok('dashboard revenue and today sales drop by refund', near(d1.totalRevenue, d0.totalRevenue - 100) && near(d1.todaySales, d0.todaySales - 100), [d0.totalRevenue, d1.totalRevenue]);
  ok('cannot return more than bought', (await call('POST', `/sales/${S1}/return`, M, { items: [{ sale_item_id: item, quantity: 3 }] })).status === 400);
  r = await call('POST', `/sales/${S1}/return`, M, { items: [{ sale_item_id: item, quantity: 2, restock: false }], refund_method: 'upi' });
  ok('final return (not restocked) marks sale refunded', r.status === 201 && r.json.refund_amount === 200 && r.json.sale_status === 'refunded', r.json);
  ok('discarded goods do not return to stock', (await stock(sku)).quantity === 18);
  ok('bill detail shows returns and returned qty', await (async () => { const x = (await call('GET', '/sales/' + S1, A)).json.data; return x.status === 'refunded' && x.items[0].returned === 3 && x.returns.length === 2; })());
  ok('nothing left to return', (await call('POST', `/sales/${S1}/return`, M, { items: [{ sale_item_id: item, quantity: 1 }] })).status === 400);
  r = await sale(C, [{ product_id: P, quantity: 3 }], [{ method: 'cash', amount: 270 }], { discount_amount: 30 }); const S2 = r.json.id, it2 = (await call('GET', '/sales/' + S2, A)).json.data.items[0].id;
  r = await call('POST', `/sales/${S2}/return`, M, { items: [{ sale_item_id: it2, quantity: 1 }] }); ok('refund includes its share of the bill discount (270/300 x 100 = 90)', r.json?.refund_amount === 90, r.json);
  const rep = async (t, q = '') => (await call('GET', `/reports/${t}?from=2000-01-01&to=2100-01-01${q}`, M)).json;
  ok('returns report lists the returns', (await rep('returns')).data.filter(x => x.refund > 0).length >= 3);
  const ps = (await rep('product-sales')).data.find(x => x.product === 'Return Test Item'); ok('product-sales is net of returns (6 sold, 4 returned)', ps && ps.quantity === 2 && near(ps.revenue, 200), ps);
  const sales = (await call('GET', '/sales', A)).json.data, rets = (await call('GET', '/returns', M)).json.data, an = (await rep('sales', '&period=annual')).data;
  ok('annual sales total = all bills minus all refunds', near(an.reduce((s, x) => s + Number(x.total), 0), sales.reduce((s, x) => s + x.grand_total, 0) - rets.reduce((s, x) => s + x.refund_amount, 0)), [an.length, sales.length, rets.length]);
  ok('GST report has a returns row', (await rep('gst')).data.some(x => x.type === 'Output (sales returns)'));
  const pl = (await rep('profit-loss')).data; ok('profit-loss still ends with net profit', pl[pl.length - 1].item.startsWith('Net profit'));
  ok('category report works with returns', (await rep('category-sales')).data.length > 0);

  // ---------------- CASH DRAWER (fresh users so earlier bills cannot leak into the session) ----------------
  const mkUser = async (role) => { const em = `${role}${Date.now()}${Math.floor(Math.random() * 999)}@t.in`; await call('POST', '/users', A, { name: 'T ' + role, email: em, password: 'Passw0rd!', role }); return login(em, 'Passw0rd!'); };
  const C2 = await mkUser('cashier'), M2 = await mkUser('manager');
  ok('no open drawer at first', (await call('GET', '/cash-sessions/current', C2)).json.session === null);
  ok('negative opening cash -> 400', (await call('POST', '/cash-sessions/open', C2, { opening_cash: -5 })).status === 400);
  ok('open drawer', (await call('POST', '/cash-sessions/open', C2, { opening_cash: 1000 })).status === 201);
  ok('second open drawer -> 409', (await call('POST', '/cash-sessions/open', C2, { opening_cash: 10 })).status === 409);
  await sale(C2, [{ product_id: P, quantity: 1 }], [{ method: 'cash', amount: 150 }]);        // 100 bill, 50 change -> +100 in drawer
  await sale(C2, [{ product_id: P, quantity: 1 }], [{ method: 'upi', amount: 100 }]);           // UPI does not touch the drawer
  await sale(C2, [{ product_id: P, quantity: 2 }], [{ method: 'card', amount: 100 }, { method: 'cash', amount: 100 }]); // split: +100 cash
  const cur = (await call('GET', '/cash-sessions/current', C2)).json.session; ok('expected cash = 1000 + 100 + 100', cur && cur.expected === 1200 && cur.cash_sales === 200, cur);
  r = await call('POST', '/cash-sessions/close', C2, { closing_cash: 1190, note: 'short by 10' }); ok('close drawer shows difference -10', r.status === 200 && r.json.expected === 1200 && r.json.difference === -10, r.json);
  ok('close with no open drawer -> 404', (await call('POST', '/cash-sessions/close', C2, { closing_cash: 5 })).status === 404);
  ok('cashier sees only own sessions', (await call('GET', '/cash-sessions', C2)).json.data.every(x => x.cashier_name === 'T cashier'));
  ok('manager sees all sessions', (await call('GET', '/cash-sessions', M)).json.data.length >= 1);
  await call('POST', '/cash-sessions/open', M2, { opening_cash: 500 }); r = await sale(M2, [{ product_id: P, quantity: 1 }], [{ method: 'cash', amount: 100 }]);
  const sd3 = (await call('GET', '/sales/' + r.json.id, A)).json.data; await call('POST', `/sales/${r.json.id}/return`, M2, { items: [{ sale_item_id: sd3.items[0].id, quantity: 1 }], refund_method: 'cash' });
  r = await call('POST', '/cash-sessions/close', M2, { closing_cash: 500 }); ok('cash refund is paid out of the drawer (500+100-100)', r.json?.expected === 500 && r.json.difference === 0, r.json);

  // ---------------- AUDIT ----------------
  ok('audit: admin sees return_sale entries', (await call('GET', '/audit?action=return_sale', A)).json.total >= 4);
  ok('audit: drawer actions logged', (await call('GET', '/audit?action=close_drawer', A)).json.data.length >= 2);
  const au = (await call('GET', '/audit?limit=5', A)).json; ok('audit: limit + user name', au.data.length === 5 && au.data[0].user_name);
  ok('audit: actions list', (await call('GET', '/audit/actions', A)).json.data.includes('return_sale'));
  ok('audit: cashier/manager denied', (await call('GET', '/audit', C)).status === 403 && (await call('GET', '/audit', M)).status === 403);

  // ---------------- BARCODES + LABELS ----------------
  const s2 = 'NB' + Date.now(), n1 = await mk(s2 + 'a', 'No Barcode One'), n2 = await mk(s2 + 'b', 'नमुना उत्पादन');
  r = await call('POST', '/products/generate-barcodes', M); ok('generate barcodes', r.json?.count >= 2, r.json);
  const g = await stock(s2 + 'a'); const ean = g.barcode, chk = [...ean.slice(0, 12)].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
  ok('generated code is a valid EAN-13 starting 200', /^200\d{10}$/.test(ean) && (10 - (chk % 10)) % 10 === Number(ean[12]), ean);
  ok('scanner lookup finds the generated barcode', (await call('GET', '/products/barcode/' + ean, C)).json?.data?.id === n1);
  ok('generate again does nothing', (await call('POST', '/products/generate-barcodes', M)).json.count === 0);
  r = await call('GET', `/products/labels?ids=${n1},${n2}&copies=3`, M); ok('label sheet is a PDF', r.buf.slice(0, 4).toString() === '%PDF' && r.buf.length > 3000, r.status);
  ok('labels: no ids -> 400', (await call('GET', '/products/labels', M)).status === 400);
  ok('labels: cashier denied', (await call('GET', `/products/labels?ids=${n1}`, C)).status === 403);
  const n3 = await mk(s2 + 'c', 'Late Item'); r = await call('GET', `/products/labels?ids=${n3}`, M); ok('labels: product without barcode -> clear 400', r.status === 400 && /barcode/i.test(r.json?.message || ''), r.json);
  ok('labels: every 21 labels start a new page', await (async () => { const ids = (await call('GET', '/products', M)).json.data.filter(p => p.barcode).map(p => p.id); const x = await call('GET', `/products/labels?ids=${ids.join(',')}&copies=3`, M); const pages = (x.buf.toString('latin1').match(/\/Type \/Page\b/g) || []).length; return x.buf.slice(0, 4).toString() === '%PDF' && pages === Math.ceil(ids.length * 3 / 21); })());

  // ---------------- EXCEL TEMPLATE + MARATHI HEADERS ----------------
  const t = await call('GET', '/products/template', M); const wb = new ExcelJS.Workbook(); await wb.xlsx.load(t.buf);
  ok('template: Products + Instructions sheets with headings', wb.worksheets.map(w => w.name).join() === 'Products,Instructions' && wb.worksheets[0].getRow(1).values.includes('sku'));
  ok('template: cashier denied', (await call('GET', '/products/template', C)).status === 403);
  const w2 = new ExcelJS.Workbook(), ws = w2.addWorksheet('P'); const msku = 'MR' + Date.now();
  ws.addRow(['उत्पादन क्र.', 'नाव', 'वर्ग', 'खरेदी किंमत', 'विक्री किंमत', 'mrp', 'एकक', 'प्रमाण']); ws.addRow([msku, 'मराठी उत्पादन', 'Dairy', 10, 15, 15, 'piece', 8]);
  const f = new FormData(); f.append('file', new Blob([await w2.xlsx.writeBuffer()]), 'm.xlsx'); r = await call('POST', '/products/import', M, f);
  ok('import accepts Marathi column headings', r.json?.added === 1 && r.json.errors.length === 0, r.json); const mp = await stock(msku); ok('Marathi product name and quantity saved', mp && mp.name === 'मराठी उत्पादन' && mp.quantity === 8, mp);

  console.log(`\nv2 PASS ${pass}  FAIL ${fail}`); bad.forEach(b => console.log(' ✗ ' + b)); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST CRASH', e); process.exit(2); });
