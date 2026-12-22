// Applies every database/migrations/*.sql file that has not been applied yet (tracked in schema_migrations). Runs at every server start.
const fs = require('fs'), path = require('path'), mysql = require('mysql2/promise');
module.exports = async () => {
  const conn = await mysql.createConnection(require('../config/dbOptions')({ database: process.env.DB_NAME, multipleStatements: true }));
  try {
    await conn.query("SELECT GET_LOCK('grocery_migrations', 60)");     // two app copies starting at the same time (restart, PM2) must not upgrade together
    await conn.query('CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(100) PRIMARY KEY, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
    const have = new Set((await conn.query('SELECT name FROM schema_migrations'))[0].map(r => r.name)), dir = path.join(__dirname, '../../database/migrations'), applied = [];
    if (!fs.existsSync(dir)) return applied;
    for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
      if (have.has(f)) continue;
      await conn.query(fs.readFileSync(path.join(dir, f), 'utf8')); await conn.query('INSERT IGNORE INTO schema_migrations(name) VALUES (?)', [f]); applied.push(f);
    }
    return applied;
  } finally { await conn.query("SELECT RELEASE_LOCK('grocery_migrations')").catch(() => {}); await conn.end(); }
};
