const db = require('../config/db');
const { AppError, asyncHandler, round2 } = require('../utils/helpers');
const audit = require('../utils/audit');
// Expected cash = opening + cash taken for bills (cash tendered minus change given) - cash refunds paid out, since the drawer was opened.
async function expected(conn, s) {
  const [[a]] = await conn.execute("SELECT COALESCE(SUM(t.cash - s.change_amount),0) net FROM sales s JOIN (SELECT sale_id, SUM(amount) cash FROM payments WHERE method='cash' GROUP BY sale_id) t ON t.sale_id=s.id WHERE s.cashier_id=? AND s.created_at>=? AND s.status IN ('completed','refunded')", [s.cashier_id, s.opened_at]);
  const [[b]] = await conn.execute("SELECT COALESCE(SUM(cash_refund_amount),0) refunds FROM sale_returns WHERE created_by=? AND refund_method='cash' AND created_at>=?", [s.cashier_id, s.opened_at]);
  return { cash_sales: round2(a.net), cash_refunds: round2(b.refunds), expected: round2(Number(s.opening_cash) + a.net - b.refunds) };
}
exports.open = asyncHandler(async (req, res) => {
  const amt = Number(req.body.opening_cash); if (!(amt >= 0)) throw new AppError('Enter the opening cash amount (0 or more)');
  const [[o]] = await db.execute("SELECT id FROM cash_sessions WHERE cashier_id=? AND status='open'", [req.user.id]); if (o) throw new AppError('You already have an open drawer. Close it first.', 409);
  const [r] = await db.execute('INSERT INTO cash_sessions(cashier_id,opening_cash) VALUES (?,?)', [req.user.id, round2(amt)]); audit(req, 'open_drawer', 'cash_session', r.insertId, { amt });
  res.status(201).json({ success: true, id: r.insertId });
});
exports.current = asyncHandler(async (req, res) => {
  const [[s]] = await db.execute("SELECT * FROM cash_sessions WHERE cashier_id=? AND status='open'", [req.user.id]);
  res.json({ success: true, session: s ? { ...s, ...(await expected(db, s)) } : null });
});
exports.close = asyncHandler(async (req, res) => {
  const counted = Number(req.body.closing_cash); if (!(counted >= 0)) throw new AppError('Enter the cash counted in the drawer (0 or more)');
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [[s]] = await conn.execute("SELECT * FROM cash_sessions WHERE cashier_id=? AND status='open' FOR UPDATE", [req.user.id]); if (!s) throw new AppError('No open drawer to close', 404);
    const e = await expected(conn, s), diff = round2(counted - e.expected);
    await conn.execute("UPDATE cash_sessions SET status='closed', closed_at=NOW(), closing_cash=?, expected_cash=?, difference=?, note=? WHERE id=?", [round2(counted), e.expected, diff, req.body.note || null, s.id]);
    await conn.commit(); audit(req, 'close_drawer', 'cash_session', s.id, { expected: e.expected, counted, diff });
    res.json({ success: true, opening_cash: Number(s.opening_cash), ...e, counted: round2(counted), difference: diff });
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
});
exports.list = asyncHandler(async (req, res) => {
  const w = [], v = [];
  if (req.user.role === 'cashier') { w.push('c.cashier_id=?'); v.push(req.user.id); } else if (req.query.cashier_id) { w.push('c.cashier_id=?'); v.push(req.query.cashier_id); }
  if (req.query.from) { w.push('DATE(c.opened_at)>=?'); v.push(req.query.from); } if (req.query.to) { w.push('DATE(c.opened_at)<=?'); v.push(req.query.to); }
  const [rows] = await db.query(`SELECT c.*, u.name cashier_name FROM cash_sessions c JOIN users u ON u.id=c.cashier_id ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY c.id DESC LIMIT 200`, v);
  res.json({ success: true, data: rows });
});
