require('dotenv').config();
const express = require('express'), cors = require('cors'), helmet = require('helmet'), path = require('path'), fs = require('fs');
const { notFound, errorHandler } = require('./middleware/error');
if (!process.env.JWT_SECRET) { console.error('JWT_SECRET missing in .env'); process.exit(1); }
fs.mkdirSync(path.join(__dirname, '../uploads'), { recursive: true });
const app = express();
// Behind nginx/another reverse proxy set TRUST_PROXY=1 so req.ip (audit log, login limiter) is the visitor's real address, not the proxy's
if (process.env.TRUST_PROXY) app.set('trust proxy', /^\d+$/.test(process.env.TRUST_PROXY) ? Number(process.env.TRUST_PROXY) : process.env.TRUST_PROXY);
app.use(helmet({ contentSecurityPolicy: false }), cors(), express.json({ limit: '1mb', verify: (req, res, buf) => { req.rawBody = buf; } }));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));
app.post('/api/payments/webhook/razorpay', require('./controllers/paymentController').webhook);   // public: protected by the gateway signature
app.use('/api', require('./routes'));
app.use(express.static(path.join(__dirname, '../frontend')));
app.use('/api', notFound);
app.use(errorHandler);
require('./services/backup').schedule();
function start() {
const port = process.env.PORT || 5000;
// Optional HTTPS: set HTTPS_KEY and HTTPS_CERT in .env to the paths of your certificate files (see DEPLOYMENT.md)
if (process.env.HTTPS_KEY && process.env.HTTPS_CERT) require('https').createServer({ key: fs.readFileSync(process.env.HTTPS_KEY), cert: fs.readFileSync(process.env.HTTPS_CERT) }, app).listen(port, () => console.log(`Server running (HTTPS) on port ${port}`));
else { const host = process.env.HOST; const ready = () => console.log(`Server running on ${host || 'all interfaces'}:${port}`); host ? app.listen(port, host, ready) : app.listen(port, ready); }

}
require('./services/migrate')().then(applied => { if (applied.length) console.log('Database upgraded: ' + applied.join(', ')); start(); }).catch(e => { console.error('Database upgrade failed: ' + e.message); process.exit(1); });
