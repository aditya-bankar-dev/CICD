// npm run setup-db            -> creates the database + tables + categories/settings (no demo data), works on Windows PowerShell (no "<" needed)
// npm run setup-db -- --sample -> same, plus demo products/customers/users (training only)
require('dotenv').config();
const fs = require('fs'), path = require('path'), mysql = require('mysql2/promise');
(async () => {
  const name = process.env.DB_NAME || 'grocery_db'; if (!/^\w+$/.test(name)) throw new Error('DB_NAME may contain only letters, digits and _');
  const conn = await mysql.createConnection(require('../backend/config/dbOptions')({ multipleStatements: true }));
  const [[e]] = await conn.query("SELECT COUNT(*) n FROM information_schema.tables WHERE table_schema=? AND table_name='roles'", [name]);
  if (e.n) { console.error(`Database "${name}" is already set up. To upgrade it run: npm run migrate. To clear the data run: npm run reset-data.`); process.exit(1); }
  const read = f => fs.readFileSync(path.join(__dirname, '../database', f), 'utf8').replace(/grocery_db/g, name);
  await conn.query(read('database.sql')); await conn.query(read(process.argv.includes('--sample') ? 'sample_data.sql' : 'production_seed.sql')); await conn.end();
  console.log(`Database "${name}" is ready.` + (process.argv.includes('--sample') ? ' Demo logins: admin@kirana.in / Admin@123' : ' Next: npm run create-admin')); process.exit(0);
})().catch(e => { console.error('Failed: ' + e.message); process.exit(1); });
