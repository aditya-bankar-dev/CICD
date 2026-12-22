// Database connection options (MySQL 8 caching_sha2_password handling). No database needed.
const opts = require('../backend/config/dbOptions'); let pass = 0, fail = 0;
const t = (n, c) => { if (c) pass++; else { fail++; console.log(' ✗ ' + n); } };
const withEnv = (env, f) => { const old = {}; for (const k of Object.keys(env)) { old[k] = process.env[k]; if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; } try { return f(); } finally { for (const k of Object.keys(old)) { if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k]; } } };
for (const h of ['localhost', 'LOCALHOST', '127.0.0.1', '::1']) t('same PC (' + h + ') allows the key exchange', withEnv({ DB_HOST: h, DB_ALLOW_PUBLIC_KEY_RETRIEVAL: undefined, DB_SSL: undefined }, () => opts().allowPublicKeyRetrieval === true));
t('remote DB: not allowed by default', withEnv({ DB_HOST: 'db.example.com', DB_ALLOW_PUBLIC_KEY_RETRIEVAL: undefined, DB_SSL: undefined }, () => opts().allowPublicKeyRetrieval === false));
t('remote DB: allowed only when you say so', withEnv({ DB_HOST: 'db.example.com', DB_ALLOW_PUBLIC_KEY_RETRIEVAL: '1' }, () => opts().allowPublicKeyRetrieval === true));
t('remote DB: TLS verifies the certificate', withEnv({ DB_HOST: 'db.example.com', DB_SSL: '1', DB_SSL_INSECURE: undefined, DB_SSL_CA: undefined }, () => opts().ssl && opts().ssl.rejectUnauthorized === true));
t('TLS without verification only when asked', withEnv({ DB_HOST: 'db.example.com', DB_SSL: '1', DB_SSL_INSECURE: '1' }, () => opts().ssl.rejectUnauthorized === false));
t('extra options are kept', withEnv({ DB_HOST: 'localhost' }, () => opts({ database: 'x', multipleStatements: true }).multipleStatements === true));
console.log(`db-options PASS ${pass}  FAIL ${fail}`); process.exit(fail ? 1 : 0);
