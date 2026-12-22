const db = require('../config/db');
const { asyncHandler } = require('../utils/helpers');
const S = "status IN ('completed','refunded')";
// All sales figures are net of returns: refunds are subtracted on the day they were paid.
exports.stats = asyncHandler(async (req, res) => {
  const q = async sql => (await db.query(sql))[0];
  const [[today]] = await db.query(`SELECT (SELECT COALESCE(SUM(grand_total),0) FROM sales WHERE ${S} AND DATE(created_at)=CURDATE()) - (SELECT COALESCE(SUM(refund_amount),0) FROM sale_returns WHERE DATE(created_at)=CURDATE()) v`);
  const [[rev]] = await db.query(`SELECT (SELECT COALESCE(SUM(grand_total),0) FROM sales WHERE ${S}) - (SELECT COALESCE(SUM(refund_amount),0) FROM sale_returns) v, (SELECT COALESCE(SUM(gst_amount),0) FROM sales WHERE ${S}) - (SELECT COALESCE(SUM(gst_amount),0) FROM sale_return_items) gst`);
  const [[cogs]] = await db.query(`SELECT (SELECT COALESCE(SUM(si.quantity*si.purchase_price),0) FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE s.${S}) - (SELECT COALESCE(SUM(cost),0) FROM sale_return_items) v`);
  const [[pur]] = await db.query("SELECT COALESCE(SUM(total),0) v FROM purchases WHERE status='confirmed'");
  const [[exp]] = await db.query('SELECT COALESCE(SUM(amount),0) v FROM expenses');
  const [[cnt]] = await db.query('SELECT (SELECT COUNT(*) FROM products WHERE is_active=1) products, (SELECT COUNT(*) FROM customers) customers, (SELECT COUNT(*) FROM products WHERE is_active=1 AND quantity<=reorder_level) lowStock, (SELECT COUNT(*) FROM products WHERE is_active=1 AND expiry_date<CURDATE()) expired');
  const net = since => `(SELECT created_at, grand_total total FROM sales WHERE ${S} AND created_at>=${since} UNION ALL SELECT created_at, -refund_amount FROM sale_returns WHERE created_at>=${since}) x`;
  const daily = await q(`SELECT DATE(created_at) d, SUM(total) total FROM ${net('DATE_SUB(CURDATE(),INTERVAL 30 DAY)')} GROUP BY d ORDER BY d`);
  const weekly = await q(`SELECT YEARWEEK(created_at,1) w, MIN(DATE(created_at)) start, SUM(total) total FROM ${net('DATE_SUB(CURDATE(),INTERVAL 12 WEEK)')} GROUP BY w ORDER BY w`);
  const monthly = await q(`SELECT DATE_FORMAT(created_at,'%Y-%m') m, SUM(total) total FROM ${net('DATE_SUB(CURDATE(),INTERVAL 12 MONTH)')} GROUP BY m ORDER BY m`);
  const top = await q(`SELECT p.name, SUM(x.qty) qty, SUM(x.rev) revenue FROM (SELECT si.product_id, si.quantity qty, si.line_total rev FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE s.${S} UNION ALL SELECT product_id, -quantity, -line_amount FROM sale_return_items) x JOIN products p ON p.id=x.product_id GROUP BY p.id ORDER BY qty DESC LIMIT 5`);
  res.json({ success: true, data: { todaySales: today.v, totalRevenue: rev.v, totalPurchases: pur.v, totalExpenses: exp.v, estimatedProfit: Math.round((rev.v - rev.gst - cogs.v - exp.v) * 100) / 100, ...cnt, charts: { daily, weekly, monthly, topProducts: top } } });
});
