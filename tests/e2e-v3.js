// Online / card payment verification. Starts its own copies of the app (razorpay + strict, razorpay + short timer, mock, manual) and a LOCAL Razorpay simulator.
// This proves the app's logic (signatures, matching, linking to bills); it does not prove Razorpay's live API: test with your Razorpay test keys too.
//   node tests/e2e-v3.js        (database must be set up with sample data; the app itself does not need to be running)
require('dotenv').config(); const http = require('http'), crypto = require('crypto'), fs = require('fs'), { spawn, spawnSync } = require('child_process');
const KEY = 'rzp_test_key', KSEC = 'rzp_test_secret', WH = 'whsec_test_123';
let pass = 0, fail = 0; const bad = []; const ok = (n, c, x) => { if (c) pass++; else { fail++; bad.push(n + (x !== undefined ? '  -> ' + JSON.stringify(x).slice(0, 220) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms)), RUN = Date.now().toString(36);
// ---------- local Razorpay simulator ----------
const fake = { n: 0, qrs: {}, payments: [], calls: [], failCreate: false, failStatus: 500, failMsg: 'gateway is down', withContent: false };
const fakeSrv = http.createServer((req, res) => { let b = ''; req.on('data', c => (b += c)); req.on('end', () => {
  const send = (s, o) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); }, body = b ? JSON.parse(b) : null;
  fake.calls.push({ method: req.method, url: req.url, body, auth: req.headers.authorization });
  if (req.headers.authorization !== 'Basic ' + Buffer.from(`${KEY}:${KSEC}`).toString('base64')) return send(401, { error: { description: 'Authentication failed' } });
  let m;
  if (req.method === 'POST' && req.url === '/v1/payments/qr_codes') { if (fake.failCreate) return send(fake.failStatus, { error: { description: fake.failMsg } }); const id = 'qr_' + ++fake.n; fake.qrs[id] = { id, entity: 'qr_code', image_url: `https://fake.razorpay/qr/${id}.png`, status: 'active', ...(fake.withContent ? { image_content: `upi://pay?pa=fake@bank&pn=Test&tr=RZP${id}qrv2&am=${body.payment_amount / 100}&cu=INR` } : {}), ...body }; return send(200, fake.qrs[id]); }
  if (req.method === 'GET' && (m = req.url.match(/^\/v1\/payments\/qr_codes\/(\w+)\/payments$/))) return send(200, { entity: 'collection', items: fake.payments.filter(p => p.qr === m[1]) });
  if (req.method === 'POST' && (m = req.url.match(/^\/v1\/payments\/qr_codes\/(\w+)\/close$/))) { fake.qrs[m[1]].status = 'closed'; return send(200, fake.qrs[m[1]]); }
  if (req.method === 'GET' && req.url.startsWith('/v1/payments?')) return send(200, { entity: 'collection', items: fake.payments });
  send(404, { error: { description: 'not found' } }); }); });
const pay = (o) => { const p = { id: 'pay_' + Math.random().toString(36).slice(2, 10), status: 'captured', ...o }; fake.payments.push(p); return p; };
// ---------- app instances ----------
const procs = [];
async function startApp(port, env) {
  const p = spawn('node', ['backend/server.js'], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', ...env }, stdio: 'ignore' }); procs.push(p);
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/login.html`)).ok) break; } catch {} await sleep(250); }
  const base = `http://127.0.0.1:${port}/api`;
  const call = async (method, path, token, body, headers = {}) => { const h = { ...headers }; if (token) h.Authorization = 'Bearer ' + token; if (body && typeof body !== 'string') { h['Content-Type'] = 'application/json'; body = JSON.stringify(body); } const r = await fetch(base + path, { method, headers: h, body }); return { status: r.status, json: await r.json().catch(() => null) }; };
  const login = async e => (await call('POST', '/auth/login', null, { email: e, password: 'Admin@123' })).json?.token;
  return { port, call, A: await login('admin@kirana.in'), M: await login('manager@kirana.in'), C: await login('cashier@kirana.in') };
}
const sale = (s, t, payments, qty = 1) => s.call('POST', '/sales', t, { idempotency_key: 'k' + Math.random(), items: [{ product_id: 1, quantity: qty }], payments });
const hook = (s, event, payment, qr, id) => { const raw = JSON.stringify({ entity: 'event', event, payload: { payment: { entity: payment }, ...(qr ? { qr_code: { entity: qr } } : {}) } }); return { raw, sig: crypto.createHmac('sha256', WH).update(raw).digest('hex'), id }; };
const post = (s, h, sigOverride) => s.call('POST', '/payments/webhook/razorpay', null, h.raw, { 'Content-Type': 'application/json', ...(sigOverride !== null ? { 'X-Razorpay-Signature': sigOverride || h.sig } : {}), 'X-Razorpay-Event-Id': h.id });
(async () => {
  await new Promise(r => fakeSrv.listen(0, '127.0.0.1', r)); const gw = `http://127.0.0.1:${fakeSrv.address().port}`;
  const rz = { PAYMENT_PROVIDER: 'razorpay', RAZORPAY_KEY_ID: KEY, RAZORPAY_KEY_SECRET: KSEC, RAZORPAY_WEBHOOK_SECRET: WH, RAZORPAY_API_BASE: gw, TRUST_PROXY: '' };
  const S = await startApp(5101, { ...rz, PAYMENT_STRICT: '1', PAYMENT_INTENT_TTL_SEC: '600' });
  // ===== configuration + validation =====
  const cfg = (await S.call('GET', '/payments/config', S.C)).json; ok('config: razorpay, enabled, strict', cfg.provider === 'razorpay' && cfg.enabled && cfg.strict && !cfg.simulate, cfg);
  ok('payment request needs login', (await S.call('POST', '/payments/intents', null, { amount: 10, method: 'upi' })).status === 401);
  ok('amount 0 / negative -> 400', (await S.call('POST', '/payments/intents', S.C, { amount: 0, method: 'upi' })).status === 400 && (await S.call('POST', '/payments/intents', S.C, { amount: -5, method: 'upi' })).status === 400);
  ok('invalid method -> 400', (await S.call('POST', '/payments/intents', S.C, { amount: 10, method: 'bitcoin' })).status === 400);
  // ===== UPI QR flow (confirmation by asking the gateway: works without a public URL) =====
  let r = await S.call('POST', '/payments/intents', S.C, { amount: 110, method: 'upi' }); const I1 = r.json.data;
  ok('UPI request created with QR from the gateway', r.status === 201 && I1.status === 'pending' && I1.qr_image.startsWith('https://fake.razorpay/qr/') && I1.seconds_left > 500 && /^PI[0-9A-F]{10}$/.test(I1.intent_ref), r.json);
  const qc = fake.calls.find(c => c.url === '/v1/payments/qr_codes'); ok('gateway got exact amount in paise, reference, future close time', qc && qc.body.payment_amount === 11000 && qc.body.fixed_amount === true && qc.body.notes.intent_ref === I1.intent_ref && qc.body.close_by > Date.now() / 1000 + 120 && qc.auth.startsWith('Basic '), qc && qc.body);
  ok('still pending before the customer pays', (await S.call('GET', '/payments/intents/' + I1.id, S.C)).json.data.status === 'pending');
  ok('strict mode: UPI bill without a verified payment -> 400', (await sale(S, S.C, [{ method: 'upi', amount: 110 }])).status === 400);
  r = await sale(S, S.C, [{ method: 'upi', amount: 110, intent_id: I1.id }]); ok('bill with a payment that has not arrived -> 409', r.status === 409, r.json);
  ok('cash-only bill is not affected by strict mode', (await sale(S, S.C, [{ method: 'cash', amount: 110 }])).status === 201);
  pay({ qr: I1.qr_image.match(/qr_\d+/)[0], amount: 11000, method: 'upi', vpa: 'rahul.sharma@okaxis' }); const P1 = fake.payments[fake.payments.length - 1];
  await sleep(2300); const st = (await S.call('GET', '/payments/intents/' + I1.id, S.C)).json.data;
  ok('customer paid -> request becomes success by itself (record shown)', st.status === 'success' && st.provider_payment_id === P1.id && st.payer === 'ra***@okaxis' && st.paid_at && st.qr_image === null, st);
  r = await sale(S, S.C, [{ method: 'upi', amount: 110, intent_id: I1.id }]); ok('bill completes with the verified payment', r.status === 201, r.json); const SALE1 = r.json.id;
  ok('payment reference on the bill = gateway payment id', (await S.call('GET', '/sales/' + SALE1, S.A)).json.data.payments[0].reference === P1.id);
  ok('same payment cannot pay a second bill', (await sale(S, S.C, [{ method: 'upi', amount: 110, intent_id: I1.id }])).status === 409);
  const tx = (await S.call('GET', '/payments/transactions', S.C)).json.data.find(x => x.id === I1.id); ok('transaction list shows the invoice it paid', tx && tx.invoice_no && tx.status === 'success' && tx.payer === 'ra***@okaxis', tx);
  // wrong amount / wrong method
  r = await S.call('POST', '/payments/intents', S.C, { amount: 50, method: 'upi' }); const I2 = r.json.data; pay({ qr: I2.qr_image.match(/qr_\d+/)[0], amount: 5000, method: 'upi', vpa: 'a@b' }); await sleep(2300); await S.call('GET', '/payments/intents/' + I2.id, S.C);
  ok('bill amount different from the verified payment -> 400', (await sale(S, S.C, [{ method: 'upi', amount: 110, intent_id: I2.id }])).status === 400);
  ok('payment method different from the verified payment -> 400', (await sale(S, S.C, [{ method: 'card', amount: 50, intent_id: I2.id }], 1)).status === 400);
  // ===== webhook =====
  r = await S.call('POST', '/payments/intents', S.C, { amount: 220, method: 'upi' }); const I3 = r.json.data, qr3 = I3.qr_image.match(/qr_\d+/)[0];
  const h1 = hook(S, 'qr_code.credited', { id: 'pay_W1' + RUN, amount: 22000, method: 'upi', status: 'captured', vpa: 'asha@ybl', notes: {} }, { id: qr3, notes: { intent_ref: I3.intent_ref } }, 'evt_1' + RUN);
  ok('webhook: wrong signature -> 401', (await post(S, h1, 'deadbeef')).status === 401); ok('webhook: missing signature -> 401', (await post(S, h1, null)).status === 401);
  ok('webhook: not applied after a bad signature', (await S.call('GET', '/payments/intents/' + I3.id, S.C)).json.data.status === 'pending');
  ok('webhook: valid signature -> 200', (await post(S, h1)).status === 200); const w3 = (await S.call('GET', '/payments/intents/' + I3.id, S.C)).json.data;
  ok('webhook confirms the payment at once (no waiting)', w3.status === 'success' && w3.provider_payment_id === 'pay_W1' + RUN && w3.payer === 'as***@ybl', w3);
  ok('webhook: same event delivered twice is ignored', (await post(S, h1)).json.duplicate === true);
  const h1b = hook(S, 'payment.captured', { id: 'pay_W1' + RUN, amount: 22000, method: 'upi', status: 'captured', vpa: 'asha@ybl', notes: { intent_ref: I3.intent_ref } }, null, 'evt_2' + RUN); await post(S, h1b);
  ok('webhook: second event for the same payment makes no extra record', (await S.call('GET', '/payments/transactions?q=pay_W1' + RUN, S.M)).json.data.length === 1);
  // money with no open request (e.g. card machine) stays visible as "not linked"
  await post(S, hook(S, 'payment.captured', { id: 'pay_X1' + RUN, amount: 99999, method: 'card', status: 'captured', card: { network: 'Visa', last4: '4242' }, notes: {} }, null, 'evt_3' + RUN));
  const un = (await S.call('GET', '/payments/transactions?unlinked=1', S.M)).json.data; ok('payment with no open request is listed as not linked to a bill', un.some(x => x.provider_payment_id === 'pay_X1' + RUN && x.method === 'card' && x.payer === 'Visa ••4242' && x.created_by_name === null && x.sale_id === null), un.slice(0, 2));
  // ===== card machine =====
  r = await S.call('POST', '/payments/intents', S.C, { amount: 777.77, method: 'card' }); const I4 = r.json.data; ok('card request has no QR (customer uses the machine)', r.status === 201 && I4.qr_image === null && I4.status === 'pending');
  pay({ amount: 77777, method: 'card', card: { network: 'Visa', last4: '1111' } }); await sleep(2300); const c4 = (await S.call('GET', '/payments/intents/' + I4.id, S.C)).json.data;
  ok('card swiped on the machine -> request succeeds automatically', c4.status === 'success' && c4.payer === 'Visa ••1111', c4);
  const a1 = (await S.call('POST', '/payments/intents', S.C, { amount: 50.5, method: 'card' })).json.data, a2 = (await S.call('POST', '/payments/intents', S.M, { amount: 50.5, method: 'card' })).json.data; pay({ amount: 5050, method: 'card', card: { network: 'Master', last4: '2222' } }); await sleep(2300);
  ok('two open card requests with the same amount are NOT guessed', (await S.call('GET', '/payments/intents/' + a1.id, S.C)).json.data.status === 'pending' && (await S.call('GET', '/payments/intents/' + a2.id, S.M)).json.data.status === 'pending');
  await S.call('POST', `/payments/intents/${a1.id}/cancel`, S.C); await S.call('POST', `/payments/intents/${a2.id}/cancel`, S.M);
  // ===== cancel, permissions, failures =====
  r = await S.call('POST', '/payments/intents', S.C, { amount: 30, method: 'upi' }); const I5 = r.json.data;
  ok('cancel a pending request', (await S.call('POST', `/payments/intents/${I5.id}/cancel`, S.C)).status === 200 && (await S.call('GET', '/payments/intents/' + I5.id, S.C)).json.data.status === 'cancelled'); ok('gateway QR was closed too', fake.calls.some(c => c.url === `/v1/payments/qr_codes/${I5.qr_image.match(/qr_\d+/)[0]}/close`));
  ok('cancel again -> 409', (await S.call('POST', `/payments/intents/${I5.id}/cancel`, S.C)).status === 409);
  const mI = (await S.call('POST', '/payments/intents', S.M, { amount: 15, method: 'card' })).json.data;
  ok('cashier cannot open another user\'s request', (await S.call('GET', '/payments/intents/' + mI.id, S.C)).status === 403 && (await S.call('GET', '/payments/intents/' + I1.id, S.M)).status === 200);
  ok('cashier list hides other users\' requests, manager sees all', !(await S.call('GET', '/payments/transactions', S.C)).json.data.some(x => x.id === mI.id) && (await S.call('GET', '/payments/transactions', S.M)).json.data.some(x => x.id === mI.id));
  ok('simulate is blocked outside mock mode', (await S.call('POST', `/payments/intents/${mI.id}/simulate`, S.M)).status === 400 && (await S.call('POST', `/payments/intents/${mI.id}/simulate`, S.C)).status === 403);
  fake.failCreate = true; r = await S.call('POST', '/payments/intents', S.C, { amount: 20, method: 'upi' }); fake.failCreate = false;
  ok('gateway down -> clear 502, no request saved', r.status === 502 && /gateway/i.test(r.json.message) && !(await S.call('GET', '/payments/transactions?q=', S.M)).json.data.some(x => x.amount === 20 && x.method === 'upi'), r.json);
  const tl = (await S.call('GET', '/payments/transactions?status=success&method=card', S.M)).json.data; ok('transaction filters (status + method)', tl.length >= 2 && tl.every(x => x.status === 'success' && x.method === 'card'));
  // ===== checks taken from Razorpay's API reference =====
  fake.withContent = true; r = await S.call('POST', '/payments/intents', S.C, { amount: 60, method: 'upi' }); fake.withContent = false;
  ok('"image_content" present -> QR is drawn by us from the upi:// link', r.status === 201 && r.json.data.qr_image.startsWith('data:image/png;base64,') && fake.calls[fake.calls.length - 1].body.payment_amount === 6000, r.json && r.json.data && r.json.data.qr_image.slice(0, 40));
  fake.failCreate = true; fake.failStatus = 400; fake.failMsg = 'The requested URL was not found on the server.'; r = await S.call('POST', '/payments/intents', S.C, { amount: 20, method: 'upi' }); fake.failCreate = false; fake.failMsg = 'gateway is down'; fake.failStatus = 500;
  ok('feature not activated on the account -> message says to ask Razorpay support', r.status === 502 && /ask Razorpay support/i.test(r.json.message), r.json);
  Object.assign(process.env, { RAZORPAY_KEY_ID: KEY, RAZORPAY_KEY_SECRET: KSEC, RAZORPAY_API_BASE: gw }); await require('../backend/services/payments/razorpay').createRequest({ intent_ref: 'CAPTEST', method: 'upi', amount: 1, ttl: 99999 });
  const cb = fake.calls[fake.calls.length - 1].body.close_by - Date.now() / 1000; ok('QR expiry is capped at 2 hours (Razorpay maximum)', cb > 7100 && cb <= 7205, cb);
  await require('../backend/services/payments/razorpay').createRequest({ intent_ref: 'MINTEST', method: 'upi', amount: 1, ttl: 2 }); const cm = fake.calls[fake.calls.length - 1].body.close_by - Date.now() / 1000; ok('QR expiry is at least 2 minutes (Razorpay minimum)', cm >= 120, cm);
  // ===== the real-gateway check script (npm run test-razorpay), run against the simulator =====
  const runScript = (args, env) => new Promise(res => { const c = spawn('node', ['scripts/test-razorpay.js', ...args], { env: { ...process.env, RAZORPAY_API_BASE: gw, RAZORPAY_KEY_ID: KEY, RAZORPAY_KEY_SECRET: KSEC, RAZORPAY_WEBHOOK_SECRET: WH, ...env }, stdio: ['ignore', 'pipe', 'pipe'] }); let stdout = ''; c.stdout.on('data', d => (stdout += d)); c.on('close', status => res({ status, stdout })); });   // async: the simulator lives in this process and must keep answering
  let o = await runScript(['--no-wait', '--amount', '2']); ok('check script: keys + QR creation pass, payment step skipped, says the flow is not proven yet', o.status === 0 && /PASS  Credentials accepted/.test(o.stdout) && /PASS  UPI QR created for Rs 2\.00/.test(o.stdout) && /SKIP  Payment detected/.test(o.stdout) && /NOT proven/.test(o.stdout) && /PASS  Webhook signature/.test(o.stdout), o.stdout.slice(-300));
  o = await runScript(['--no-wait'], { RAZORPAY_KEY_SECRET: 'wrong' }); ok('check script: wrong secret -> FAIL and exit code 1', o.status === 1 && /FAIL  Credentials accepted/.test(o.stdout), o.stdout.slice(-200));
  o = await runScript(['--no-wait'], { RAZORPAY_KEY_ID: 'rzp_live_abc123' }); ok('check script: live keys need --live-ok (exit 2, nothing created)', o.status === 2 && /--live-ok/.test(o.stdout), o.status);
  o = await runScript(['--no-wait'], { RAZORPAY_KEY_ID: '' }); ok('check script: missing keys -> clear message', o.status === 1 && /Keys found in \.env/.test(o.stdout));
  fake.withContent = true; const before = fake.n; const child = spawn('node', ['scripts/test-razorpay.js', '--wait', '15', '--amount', '3'], { env: { ...process.env, RAZORPAY_API_BASE: gw, RAZORPAY_KEY_ID: KEY, RAZORPAY_KEY_SECRET: KSEC }, stdio: ['ignore', 'pipe', 'pipe'] }); let out = ''; child.stdout.on('data', d => (out += d));
  await sleep(2500); pay({ qr: 'qr_' + (before + 1), amount: 300, method: 'upi', vpa: 'tester@okicici' }); await new Promise(r => child.on('close', r)); fake.withContent = false;
  ok('check script: customer pays during the wait -> payment detected, QR picture saved, full flow proven', /PASS  Payment detected.*tester@okicici/.test(out.replace('t***', 'tester')) || /PASS  Payment detected/.test(out), out.slice(-250)); ok('check script: QR picture file is a real PNG', fs.existsSync('razorpay-test-qr.png') && fs.readFileSync('razorpay-test-qr.png').slice(1, 4).toString() === 'PNG' && /full flow|real payment/.test(out)); try { fs.unlinkSync('razorpay-test-qr.png'); } catch {}
  // ===== timer ran out, then the customer pays =====
  const E = await startApp(5102, { ...rz, PAYMENT_INTENT_TTL_SEC: '2' }); r = await E.call('POST', '/payments/intents', E.C, { amount: 140, method: 'upi' }); const I6 = r.json.data, qr6 = I6.qr_image.match(/qr_\d+/)[0]; await sleep(3200);
  const ex = (await E.call('GET', '/payments/intents/' + I6.id, E.C)).json.data; ok('QR timer ends -> request expires, QR no longer shown', ex.status === 'expired' && ex.qr_image === null, ex);
  pay({ qr: qr6, amount: 14000, method: 'upi', vpa: 'late.payer@upi' }); await sleep(3300); await E.call('GET', '/payments/transactions', E.M);
  ok('customer paid after the timer -> still recorded as success (money arrived)', (await E.call('GET', '/payments/intents/' + I6.id, E.C)).json.data.status === 'success');
  ok('non-strict mode still lets a cashier confirm by hand', (await sale(E, E.C, [{ method: 'upi', amount: 110 }])).status === 201);
  // ===== mock (training) and manual (default) modes =====
  const D = await startApp(5103, { PAYMENT_PROVIDER: 'mock' }); const dc = (await D.call('GET', '/payments/config', D.C)).json; ok('mock mode: config allows simulation', dc.provider === 'mock' && dc.simulate && !dc.strict);
  r = await D.call('POST', '/payments/intents', D.C, { amount: 110, method: 'upi' }); const M1 = r.json.data; ok('mock mode: real UPI QR image for the exact amount', M1.qr_image.startsWith('data:image/png;base64,') && M1.upi_uri.includes('am=110.00') && M1.upi_uri.includes('tr=' + M1.intent_ref), M1.upi_uri);
  ok('mock mode: cashier cannot simulate, manager can', (await D.call('POST', `/payments/intents/${M1.id}/simulate`, D.C)).status === 403 && (await D.call('POST', `/payments/intents/${M1.id}/simulate`, D.M)).json.data.status === 'success');
  ok('mock mode: bill completes with the simulated payment', (await sale(D, D.C, [{ method: 'upi', amount: 110, intent_id: M1.id }])).status === 201);
  const M2 = (await D.call('POST', '/payments/intents', D.C, { amount: 80, method: 'card' })).json.data; await D.call('POST', `/payments/intents/${M2.id}/simulate`, D.M); ok('mock mode: card shows brand and last digits', (await D.call('GET', '/payments/intents/' + M2.id, D.C)).json.data.payer === 'VISA ••4242');
  const N = await startApp(5104, {}); ok('manual mode: payment requests are off', (await N.call('GET', '/payments/config', N.C)).json.enabled === false && (await N.call('POST', '/payments/intents', N.C, { amount: 10, method: 'upi' })).status === 400);
  ok('manual mode: webhook endpoint is off', (await N.call('POST', '/payments/webhook/razorpay', null, '{}', { 'Content-Type': 'application/json' })).status === 404);
  ok('manual mode: old behaviour unchanged (UPI bill with hand confirmation)', (await sale(N, N.C, [{ method: 'upi', amount: 110, reference: 'UTR123' }])).status === 201);
  const Pm = await startApp(5105, { PAYMENT_PROVIDER: 'mock', NODE_ENV: 'production' }); ok('production: mock mode is ignored (no fake payments in a live shop)', (await Pm.call('GET', '/payments/config', Pm.C)).json.enabled === false);
  procs.forEach(p => p.kill()); fakeSrv.close();
  console.log(`\nv3 PASS ${pass}  FAIL ${fail}`); bad.forEach(b => console.log(' ✗ ' + b)); process.exit(fail ? 1 : 0);
})().catch(e => { procs.forEach(p => p.kill()); console.error('TEST CRASH', e); process.exit(2); });
