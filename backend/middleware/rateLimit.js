// Blocks an IP+email after `max` FAILED logins within the window (successful logins are not counted).
const hits = new Map();
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some(t => now - t < 15 * 60 * 1000)) hits.delete(k); }, 60 * 60 * 1000).unref();
module.exports = ({ max = 10, windowMs = 15 * 60 * 1000 } = {}) => (req, res, next) => {
  const key = req.ip + '|' + String(req.body?.email || '').toLowerCase(), now = Date.now();
  const recent = (hits.get(key) || []).filter(t => now - t < windowMs);
  if (recent.length >= max) return res.status(429).json({ success: false, message: 'Too many failed attempts. Try again in 15 minutes.' });
  req.failLogin = () => { recent.push(Date.now()); hits.set(key, recent); };
  req.clearFails = () => hits.delete(key);
  next();
};
