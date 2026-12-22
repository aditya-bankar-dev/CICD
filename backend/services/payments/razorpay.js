// Razorpay: dynamic UPI QR per bill, confirmation by webhook and/or by asking Razorpay (works without a public URL), card terminals matched by amount.
// Written from Razorpay's public API documentation and tested against a local simulator only: verify with your Razorpay test keys before relying on it.
const crypto = require('crypto'), QRCode = require('qrcode');
const base = () => (process.env.RAZORPAY_API_BASE || 'https://api.razorpay.com').replace(/\/$/, '');
const fail = (m, s = 502) => Object.assign(new Error(m), { status: s });
async function call(method, path, body) {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) throw fail('Razorpay keys are missing in .env (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET)', 500);
  let r; try { r = await fetch(base() + path, { method, headers: { Authorization: 'Basic ' + Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64'), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10000) }); }
  catch { throw fail('Cannot reach the payment gateway. Check the internet connection.'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw fail('Payment gateway error: ' + (j.error && j.error.description || r.status)); return j;
}
const mask = v => (v && v.includes('@') ? v.replace(/^(.{2}).*(@.*)$/, '$1***$2') : v || null);
const cardLabel = p => `${(p.card && p.card.network) || 'Card'} ••${(p.card && p.card.last4) || ''}`.trim();
// Checked against Razorpay's API reference: single_use QR needs fixed_amount=true, payment_amount is in paise, close_by must be 2 minutes to 2 hours ahead.
// The response has image_url (a short link) and, when the "Image Content" feature is active on the account, image_content (the upi:// link). We draw the QR ourselves from image_content when we have it.
exports.createRequest = async ({ intent_ref, method, amount, ttl }) => {
  if (method !== 'upi') return {};
  let q;
  try { q = await call('POST', '/v1/payments/qr_codes', { type: 'upi_qr', name: 'POS ' + intent_ref, usage: 'single_use', fixed_amount: true, payment_amount: Math.round(amount * 100), description: 'Bill ' + intent_ref, close_by: Math.floor(Date.now() / 1000) + Math.min(Math.max(ttl, 130), 7200), notes: { intent_ref } }); }
  catch (e) { if (/not found|not allowed|not enabled|feature|activat/i.test(e.message)) e.message += ' (UPI QR Codes are an on-demand feature: ask Razorpay support to activate it on your account.)'; throw e; }
  const link = q.image_content || null;
  return { provider_ref: q.id, upi_uri: link, qr_image: link ? await QRCode.toDataURL(link, { margin: 1, width: 260 }) : q.image_url };
};
exports.ping = () => call('GET', '/v1/payments?count=1');          // harmless read: proves the keys work
exports.checkStatus = async intent => {
  if (intent.method !== 'upi' || !intent.provider_ref) return null;
  const j = await call('GET', `/v1/payments/qr_codes/${intent.provider_ref}/payments`), p = (j.items || []).find(i => i.status === 'captured');
  return p ? { payment_id: p.id, amount: p.amount / 100, payer: mask(p.vpa) } : null;
};
exports.recentCardPayments = async sinceUnix => ((await call('GET', `/v1/payments?from=${sinceUnix}&count=100`)).items || []).filter(p => p.method === 'card' && ['captured', 'authorized'].includes(p.status)).map(p => ({ payment_id: p.id, amount: p.amount / 100, payer: cardLabel(p) }));
exports.close = async intent => { if (intent.provider_ref) await call('POST', `/v1/payments/qr_codes/${intent.provider_ref}/close`).catch(() => {}); };
exports.parseWebhook = (raw, headers) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET; if (!secret) throw fail('RAZORPAY_WEBHOOK_SECRET is not set', 500);
  const got = Buffer.from(String(headers['x-razorpay-signature'] || ''), 'utf8'), want = Buffer.from(crypto.createHmac('sha256', secret).update(raw).digest('hex'), 'utf8');
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) throw fail('Invalid signature', 401);
  const ev = JSON.parse(raw.toString('utf8')), p = ev.payload && ev.payload.payment && ev.payload.payment.entity, qr = ev.payload && ev.payload.qr_code && ev.payload.qr_code.entity;
  return { event_id: String(headers['x-razorpay-event-id'] || ev.id || crypto.createHash('sha256').update(raw).digest('hex').slice(0, 40)), type: ev.event, raw: ev,
    payment: p ? { payment_id: p.id, amount: p.amount / 100, method: p.method, payer: p.method === 'upi' ? mask(p.vpa) : p.method === 'card' ? cardLabel(p) : p.method, qr_ref: qr ? qr.id : null, intent_ref: (p.notes && p.notes.intent_ref) || (qr && qr.notes && qr.notes.intent_ref) || null } : null };
};
