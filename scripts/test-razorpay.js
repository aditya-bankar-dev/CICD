// Checks the REAL Razorpay connection with the keys in your .env.   npm run test-razorpay
//   npm run test-razorpay -- --amount 1 --wait 120      create a Rs 1 UPI QR and wait up to 120 s for you to pay it
//   npm run test-razorpay -- --no-wait                  only check keys + QR creation (no payment)
//   add --live-ok when the keys are rzp_live_ keys (confirms you understand a real QR is created; money moves only if someone pays it)
// It uses the same code as the POS (backend/services/payments/razorpay.js). No secret is printed.
require('dotenv').config();
const fs = require('fs'), path = require('path'), crypto = require('crypto'), rz = require('../backend/services/payments/razorpay');
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const amount = Number(opt('amount', 1)), waitSec = args.includes('--no-wait') ? 0 : Number(opt('wait', 120)), sleep = ms => new Promise(r => setTimeout(r, ms)), results = [];
const step = (name, ok, detail) => { results.push(ok); console.log(`${ok === null ? 'SKIP' : ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  - ' + detail : ''}`); return ok; };
let paidOk = false;
function finish() { const failed = results.filter(r => r === false).length; console.log('\n' + (failed ? `RESULT: ${failed} check(s) FAILED. Read the messages above.` : paidOk ? 'RESULT: all checks passed, including a real payment. The QR flow works with your account.' : 'RESULT: no failures, but no payment was completed, so the full flow is NOT proven yet. Run again and pay the QR.')); process.exit(failed ? 1 : 0); }
(async () => {
  const id = process.env.RAZORPAY_KEY_ID || '', secret = process.env.RAZORPAY_KEY_SECRET || '';
  console.log('Razorpay check (keys from .env' + (process.env.RAZORPAY_API_BASE ? ', API base ' + process.env.RAZORPAY_API_BASE : '') + ')\n');
  if (!step('Keys found in .env', !!id && !!secret, id ? `key id ${id.slice(0, 12)}...` : 'set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET')) return finish();
  const live = id.startsWith('rzp_live_'); console.log(live ? `Mode: LIVE keys. A real QR for Rs ${amount} will be created; money moves only if somebody pays it.` : `Mode: ${id.startsWith('rzp_test_') ? 'TEST keys' : 'custom keys'}`);
  if (live && !args.includes('--live-ok')) { console.log(`\nLive keys: run again with  --live-ok  to confirm you want a real Rs ${amount} QR.`); process.exit(2); }
  try { await rz.ping(); step('Credentials accepted by Razorpay', true); } catch (e) { step('Credentials accepted by Razorpay', false, e.message); return finish(); }
  let req; try { req = await rz.createRequest({ intent_ref: 'TEST' + Date.now().toString(36).toUpperCase(), method: 'upi', amount, ttl: Math.max(waitSec + 60, 130) }); step(`UPI QR created for Rs ${amount.toFixed(2)}`, !!req.provider_ref, req.provider_ref); } catch (e) { step('UPI QR created', false, e.message); return finish(); }
  if (req.upi_uri) { const f = path.join(process.cwd(), 'razorpay-test-qr.png'); fs.writeFileSync(f, Buffer.from(req.qr_image.split(',')[1], 'base64')); console.log(`      QR picture saved: ${f}  (open it and scan with any UPI app)`); step('QR content (upi:// link) available', true, req.upi_uri.slice(0, 55) + '...'); }
  else { console.log(`      QR link: ${req.qr_image}  (open it on your phone or PC and scan)`); step('QR content (upi:// link) available', null, 'your account returns only the short link ("Image Content" is not active); the POS then shows a link to the QR'); }
  if (waitSec > 0) {
    console.log(`\nPay Rs ${amount.toFixed(2)} with a UPI app now. Waiting up to ${waitSec} s ...`); const end = Date.now() + waitSec * 1000; let p = null;
    while (Date.now() < end && !p) { await sleep(3000); try { p = await rz.checkStatus({ method: 'upi', provider_ref: req.provider_ref }); } catch (e) { console.log(); step('Payment status check', false, e.message); break; } process.stdout.write('.'); }
    console.log(); if (p) { paidOk = Math.abs(p.amount - amount) < 0.005; step('Payment detected', paidOk, `${p.payment_id}, Rs ${p.amount}, payer ${p.payer || '-'}`); } else if (!results.includes(false)) step('Payment detected', null, 'nothing was paid within the wait time');
  } else step('Payment detected', null, 'skipped (--no-wait)');
  await rz.close({ provider_ref: req.provider_ref }); step('Unused QR closed (best effort)', true);
  const wh = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!wh) step('Webhook signature check', null, 'RAZORPAY_WEBHOOK_SECRET not set (only needed if you use the webhook)');
  else {
    const raw = Buffer.from(JSON.stringify({ event: 'qr_code.credited', payload: { payment: { entity: { id: 'pay_selftest', amount: 100, method: 'upi', vpa: 'self@test', notes: { intent_ref: 'X' } } }, qr_code: { entity: { id: 'qr_selftest' } } } })), sig = crypto.createHmac('sha256', wh).update(raw).digest('hex'); let good = false, bad = false;
    try { good = rz.parseWebhook(raw, { 'x-razorpay-signature': sig, 'x-razorpay-event-id': 'evt_selftest' }).payment.payment_id === 'pay_selftest'; } catch {} try { rz.parseWebhook(raw, { 'x-razorpay-signature': '0'.repeat(64) }); } catch { bad = true; }
    step('Webhook signature: correct accepted, wrong rejected', good && bad); console.log('      In Razorpay Dashboard > Webhooks use: https://YOUR-DOMAIN/api/payments/webhook/razorpay  events: payment.captured, qr_code.credited  secret: the same as RAZORPAY_WEBHOOK_SECRET');
  }
  finish();
})().catch(e => { console.error('Unexpected error: ' + e.message); process.exit(1); });
