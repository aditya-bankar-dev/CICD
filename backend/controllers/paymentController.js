const crypto = require('crypto');
const db = require('../config/db');
const providers = require('../services/payments');
const { AppError, asyncHandler, round2 } = require('../utils/helpers');
const audit = require('../utils/audit');

const load = async id => (await db.query('SELECT i.*, UNIX_TIMESTAMP(i.created_at) created_unix, GREATEST(TIMESTAMPDIFF(SECOND, NOW(), i.expires_at), 0) seconds_left FROM payment_intents i WHERE i.id=?', [id]))[0][0];
const view = i => ({ id: i.id, intent_ref: i.intent_ref, method: i.method, amount: i.amount, status: i.status, qr_image: i.status === 'pending' ? i.qr_image : null, upi_uri: i.status === 'pending' ? i.upi_uri : null, payer: i.payer, provider_payment_id: i.provider_payment_id, paid_at: i.paid_at, expires_at: i.expires_at, seconds_left: i.status === 'pending' ? i.seconds_left : 0, sale_id: i.sale_id });
const mine = (i, user) => ['admin', 'manager'].includes(user.role) || i.created_by === user.id;

// A confirmed payment settles a request only when the amount is exactly the requested amount. A late payment (after the timer ran out) still counts: the money has arrived.
async function settle(intent, p) {
  if (round2(p.amount) !== round2(intent.amount)) return false;
  try { return (await db.execute("UPDATE payment_intents SET status='success', provider_payment_id=?, payer=?, paid_at=NOW() WHERE id=? AND status IN ('pending','expired')", [p.payment_id, p.payer || null, intent.id]))[0].affectedRows > 0; }
  catch (e) { if (e.code === 'ER_DUP_ENTRY') return false; throw e; }
}
async function pull(intent, prov) {
  if (intent.method === 'upi') { const r = await prov.checkStatus(intent); if (r) await settle(intent, r); return; }
  if (intent.method === 'card' && prov.recentCardPayments) {          // card machine: match only when exactly one pending request and exactly one unused payment have this amount
    const cand = await prov.recentCardPayments(intent.created_unix - 120);
    const used = new Set((await db.query('SELECT provider_payment_id p FROM payment_intents WHERE provider_payment_id IS NOT NULL AND created_at >= FROM_UNIXTIME(?)', [intent.created_unix - 3600]))[0].map(r => r.p));
    const free = cand.filter(c => !used.has(c.payment_id) && round2(c.amount) === round2(intent.amount));
    const [[n]] = await db.query("SELECT COUNT(*) n FROM payment_intents WHERE method='card' AND status='pending' AND amount=?", [intent.amount]);
    if (free.length === 1 && n.n === 1) await settle(intent, free[0]);
  }
}
async function refresh(intent) {
  if (intent.status !== 'pending') return intent;
  const prov = providers.get();
  if (prov) {
    const [[c]] = await db.query('SELECT (last_checked_at IS NULL OR TIMESTAMPDIFF(SECOND,last_checked_at,NOW())>=2) due FROM payment_intents WHERE id=?', [intent.id]);
    if (c.due) { await db.execute('UPDATE payment_intents SET last_checked_at=NOW() WHERE id=?', [intent.id]); try { await pull(intent, prov); } catch (e) { console.error('Payment check failed:', e.message); } }
  }
  const fresh = await load(intent.id);
  if (fresh.status === 'pending' && fresh.seconds_left <= 0) { await db.execute("UPDATE payment_intents SET status='expired' WHERE id=? AND status='pending'", [fresh.id]); return load(fresh.id); }
  return fresh;
}

exports.config = asyncHandler(async (req, res) => res.json({ success: true, provider: providers.name(), enabled: !!providers.get(), strict: providers.strict(), simulate: providers.name() === 'mock' }));

exports.createIntent = asyncHandler(async (req, res) => {
  const prov = providers.get(); if (!prov) throw new AppError('Online payment verification is not configured (set PAYMENT_PROVIDER in .env)');
  const amount = round2(req.body.amount), method = req.body.method;
  if (!['upi', 'card'].includes(method)) throw new AppError('Method must be upi or card'); if (!(amount > 0 && amount <= 200000)) throw new AppError('Enter an amount between 0.01 and 2,00,000');
  const ref = 'PI' + crypto.randomBytes(5).toString('hex').toUpperCase(), ttl = providers.ttl(), r = await prov.createRequest({ intent_ref: ref, method, amount, ttl });
  const [ins] = await db.execute('INSERT INTO payment_intents(intent_ref,method,amount,provider,provider_ref,qr_image,upi_uri,created_by,expires_at) VALUES (?,?,?,?,?,?,?,?,DATE_ADD(NOW(), INTERVAL ? SECOND))', [ref, method, amount, providers.name(), r.provider_ref || null, r.qr_image || null, r.upi_uri || null, req.user.id, ttl]);
  audit(req, 'payment_request', 'payment', ins.insertId, { ref, method, amount }); res.status(201).json({ success: true, data: view(await load(ins.insertId)) });
});
exports.getIntent = asyncHandler(async (req, res) => {
  const i = await load(req.params.id); if (!i) throw new AppError('Payment request not found', 404); if (!mine(i, req.user)) throw new AppError('You do not have permission for this action', 403);
  res.json({ success: true, data: view(await refresh(i)) });
});
exports.cancel = asyncHandler(async (req, res) => {
  const i = await load(req.params.id); if (!i) throw new AppError('Payment request not found', 404); if (!mine(i, req.user)) throw new AppError('You do not have permission for this action', 403);
  if (i.status !== 'pending') throw new AppError('Only a pending request can be cancelled', 409);
  const prov = providers.get(); if (prov && prov.close) await prov.close(i);
  await db.execute("UPDATE payment_intents SET status='cancelled' WHERE id=? AND status='pending'", [i.id]); res.json({ success: true });
});
exports.simulate = asyncHandler(async (req, res) => {          // demo mode only
  if (providers.name() !== 'mock') throw new AppError('Simulation is available only when PAYMENT_PROVIDER=mock', 400);
  const i = await load(req.params.id); if (!i) throw new AppError('Payment request not found', 404); if (!['pending', 'expired'].includes(i.status)) throw new AppError('This request is already ' + i.status, 409);
  await settle(i, { payment_id: 'mock_' + crypto.randomBytes(6).toString('hex'), amount: i.amount, payer: i.method === 'upi' ? 'cu***@upi' : 'VISA ••4242' }); res.json({ success: true, data: view(await load(i.id)) });
});

exports.list = asyncHandler(async (req, res) => {
  await db.query("UPDATE payment_intents SET status='expired' WHERE status='pending' AND expires_at < NOW()");
  const prov = providers.get();      // a customer who paid after the QR timer ran out: pick the payment up (the money has arrived)
  if (prov) for (const i of (await db.query("SELECT *, UNIX_TIMESTAMP(created_at) created_unix FROM payment_intents WHERE status='expired' AND method='upi' AND provider_ref IS NOT NULL AND created_at>=DATE_SUB(NOW(), INTERVAL 30 MINUTE) AND (last_checked_at IS NULL OR TIMESTAMPDIFF(SECOND,last_checked_at,NOW())>=3) LIMIT 5"))[0]) {
    await db.execute('UPDATE payment_intents SET last_checked_at=NOW() WHERE id=?', [i.id]); try { await pull(i, prov); } catch (e) { console.error('Payment check failed:', e.message); }
  }
  const w = [], v = [];
  if (req.user.role === 'cashier') { w.push('(i.created_by=? OR i.created_by IS NULL)'); v.push(req.user.id); }
  if (req.query.from) { w.push('DATE(i.created_at)>=?'); v.push(req.query.from); } if (req.query.to) { w.push('DATE(i.created_at)<=?'); v.push(req.query.to); }
  for (const k of ['status', 'method']) if (req.query[k]) { w.push(`i.${k}=?`); v.push(req.query[k]); }
  if (req.query.unlinked === '1') w.push("i.status='success' AND i.sale_id IS NULL");
  if (req.query.q) { w.push('(i.intent_ref LIKE ? OR i.provider_payment_id LIKE ? OR i.payer LIKE ? OR s.invoice_no LIKE ?)'); v.push(...Array(4).fill(`%${req.query.q}%`)); }
  const [rows] = await db.query(`SELECT i.id,i.intent_ref,i.method,i.amount,i.status,i.provider,i.provider_payment_id,i.payer,i.sale_id,i.created_at,i.paid_at,s.invoice_no,u.name created_by_name FROM payment_intents i LEFT JOIN sales s ON s.id=i.sale_id LEFT JOIN users u ON u.id=i.created_by ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY i.id DESC LIMIT 300`, v);
  res.json({ success: true, data: rows });
});

// Gateway webhook (public URL; trusted only after the signature check). Always answers 200 once an event is stored, so the gateway does not keep retrying.
async function incoming(p) {
  if ((await db.query('SELECT id FROM payment_intents WHERE provider_payment_id=?', [p.payment_id]))[0].length) return;
  let intent = null;
  if (p.intent_ref) intent = (await db.query('SELECT * FROM payment_intents WHERE intent_ref=?', [p.intent_ref]))[0][0];
  if (!intent && p.qr_ref) intent = (await db.query('SELECT * FROM payment_intents WHERE provider_ref=?', [p.qr_ref]))[0][0];
  if (!intent && p.method === 'card') { const rows = (await db.query("SELECT * FROM payment_intents WHERE method='card' AND status='pending' AND amount=? AND created_at>=DATE_SUB(NOW(), INTERVAL 30 MINUTE)", [round2(p.amount)]))[0]; if (rows.length === 1) intent = rows[0]; }
  if (intent && await settle(intent, p)) return;
  await db.execute("INSERT IGNORE INTO payment_intents(intent_ref,method,amount,status,provider,provider_payment_id,payer,created_by,expires_at,paid_at) VALUES (?,?,?,'success',?,?,?,NULL,NOW(),NOW())",   // money that belongs to no open request stays visible as "not linked to a bill"
    ['EXT' + crypto.randomBytes(5).toString('hex').toUpperCase(), ['upi', 'card'].includes(p.method) ? p.method : 'other', round2(p.amount), providers.name(), p.payment_id, p.payer || null]);
}
exports.webhook = async (req, res) => {
  const prov = providers.get(); if (providers.name() !== 'razorpay' || !prov) return res.status(404).json({ success: false, message: 'Webhook not enabled' });
  let ev; try { ev = prov.parseWebhook(req.rawBody || Buffer.alloc(0), req.headers); } catch (e) { return res.status(e.status === 500 ? 500 : 401).json({ success: false, message: e.status === 500 ? e.message : 'Invalid signature' }); }
  try {
    const [ins] = await db.execute('INSERT IGNORE INTO payment_events(provider,event_id,event_type,payload) VALUES (?,?,?,?)', [providers.name(), ev.event_id, ev.type, JSON.stringify(ev.raw)]);
    if (!ins.affectedRows) return res.json({ success: true, duplicate: true });
    if (ev.payment && ['payment.captured', 'qr_code.credited'].includes(ev.type)) await incoming(ev.payment);
    res.json({ success: true });
  } catch (e) { console.error('Webhook error:', e.message); res.status(500).json({ success: false, message: 'Could not process the event' }); }
};
