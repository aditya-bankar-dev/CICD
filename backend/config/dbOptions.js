// Connection options shared by the app and all scripts.
// MySQL 8 logs users in with caching_sha2_password. The first login (and the first one after MySQL restarts) sends the password encrypted with the server's RSA key,
// and newer versions of mysql2 refuse to fetch that key over a plain connection unless told it is safe ("Server requested authentication using caching_sha2_password...").
// On the same PC (localhost / 127.0.0.1 / ::1) no network lies in between, so it is switched on automatically.
// Database on ANOTHER machine: use TLS (DB_SSL=1, optional DB_SSL_CA=path\to\ca.pem) or, only on a network you trust, DB_ALLOW_PUBLIC_KEY_RETRIEVAL=1.
const fs = require('fs');
const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
module.exports = (extra = {}) => {
  const host = process.env.DB_HOST || 'localhost';
  const o = { host, port: process.env.DB_PORT, user: process.env.DB_USER, password: process.env.DB_PASSWORD, allowPublicKeyRetrieval: LOOPBACK.has(host.toLowerCase()) || process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === '1', ...extra };
  if (process.env.DB_SSL === '1') o.ssl = { rejectUnauthorized: process.env.DB_SSL_INSECURE !== '1', ...(process.env.DB_SSL_CA ? { ca: fs.readFileSync(process.env.DB_SSL_CA) } : {}) };
  return o;
};
