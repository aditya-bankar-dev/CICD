const db = require('../config/db');
const { asyncHandler } = require('../utils/helpers');
exports.list = asyncHandler(async (req, res) => {
  const w = [], v = [];
  for (const [k, c] of [['user_id', 'a.user_id=?'], ['action', 'a.action=?'], ['entity', 'a.entity=?']]) if (req.query[k]) { w.push(c); v.push(req.query[k]); }
  if (req.query.from) { w.push('DATE(a.created_at)>=?'); v.push(req.query.from); } if (req.query.to) { w.push('DATE(a.created_at)<=?'); v.push(req.query.to); }
  const where = w.length ? 'WHERE ' + w.join(' AND ') : '', limit = Math.min(Math.max(parseInt(req.query.limit) || 100, 1), 500), offset = Math.max(parseInt(req.query.offset) || 0, 0);
  const [[c]] = await db.query(`SELECT COUNT(*) n FROM audit_logs a ${where}`, v);
  const [rows] = await db.query(`SELECT a.id,a.action,a.entity,a.entity_id,a.details,a.ip_address,a.created_at,u.name user_name FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id ${where} ORDER BY a.id DESC LIMIT ? OFFSET ?`, [...v, limit, offset]);
  res.json({ success: true, total: c.n, data: rows });
});
exports.actions = asyncHandler(async (req, res) => res.json({ success: true, data: (await db.query('SELECT DISTINCT action FROM audit_logs ORDER BY action'))[0].map(r => r.action) }));
