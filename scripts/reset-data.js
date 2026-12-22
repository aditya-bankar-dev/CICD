// Deletes ALL business data (products, bills, customers, suppliers, purchases, expenses, payments, cash drawers, logs) so you can start with your own data.
// Keeps: the table structure, roles and categories. Users and store settings are reset unless you keep them.
//   npm run reset-data                              asks for the new admin details and for you to type DELETE
//   npm run reset-data -- --keep-users --keep-settings
//   node scripts/reset-data.js --yes "Owner Name" owner@shop.in "Password123"     (no questions)
// A backup is taken first (needs mysqldump); use --no-backup only if you really do not need one.
require('dotenv').config();
const fs = require('fs'), path = require('path'), readline = require('readline'), bcrypt = require('bcrypt'), mysql = require('mysql2/promise');
const args = process.argv.slice(2), flag = f => args.includes(f), pos = args.filter(a => !a.startsWith('--'));
const rl = readline.createInterface({ input: process.stdin, output: process.stdout }), ask = q => new Promise(r => rl.question(q, r));
const TABLES = ['audit_logs', 'cash_sessions', 'sale_return_items', 'sale_returns', 'payment_events', 'payment_intents', 'payments', 'sale_items', 'sales', 'stock_movements', 'product_batches', 'purchase_items', 'supplier_payments', 'purchases', 'expenses', 'products', 'suppliers', 'customers'];
const SETTINGS = [['store_name', 'My Grocery Store'], ['store_address', 'Enter store address in Settings'], ['store_gstin', ''], ['store_phone', ''], ['upi_id', 'yourshop@upi'], ['currency', 'INR'], ['invoice_prefix', 'INV'], ['loyalty_points_per_100', '1'], ['receipt_width_mm', '80'], ['low_stock_default', '10']];
(async () => {
  const keepUsers = flag('--keep-users'), keepSettings = flag('--keep-settings'), yes = flag('--yes');
  const conn = await mysql.createConnection(require('../backend/config/dbOptions')({ database: process.env.DB_NAME, multipleStatements: true }));
  const have = new Set((await conn.query('SHOW TABLES'))[0].map(r => Object.values(r)[0])), tables = TABLES.filter(t => have.has(t));
  const [[c]] = await conn.query('SELECT (SELECT COUNT(*) FROM products) p, (SELECT COUNT(*) FROM sales) s, (SELECT COUNT(*) FROM customers) c, (SELECT COUNT(*) FROM suppliers) su, (SELECT COUNT(*) FROM users) u');
  console.log(`\nThis will PERMANENTLY delete: ${c.p} products, ${c.s} bills, ${c.c} customers, ${c.su} suppliers, all purchases, expenses, payments, cash drawers, stock history and audit logs.`);
  console.log(keepUsers ? 'Users: kept.' : `Users: all ${c.u} users deleted and ONE new admin created.`); console.log(keepSettings ? 'Store settings: kept.' : 'Store settings: reset to defaults (edit them in Settings afterwards).'); console.log('Uploaded product pictures are deleted. Categories and roles are kept.\n');
  let admin = null;
  if (!keepUsers) { let [name, email, password] = pos; if (!name || !email || !password) { name = await ask('New admin full name: '); email = await ask('New admin email: '); password = await ask('New admin password (min 8 characters): '); }
    if (!name.trim() || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8) { console.error('Invalid admin details (name, valid email, password of 8+ characters).'); process.exit(1); } admin = { name: name.trim(), email: email.trim().toLowerCase(), password }; }
  if (!yes && (await ask('Type DELETE (capital letters) to continue: ')).trim() !== 'DELETE') { console.log('Cancelled. Nothing was deleted.'); process.exit(0); }
  if (!flag('--no-backup')) { try { console.log('Backup saved: ' + await require('../backend/services/backup').runBackup()); } catch (e) { console.error(e.message + '\nNothing was deleted. Fix mysqldump (see DEPLOYMENT.md) or run again with --no-backup.'); process.exit(1); } }
  await conn.query('SET FOREIGN_KEY_CHECKS=0');
  for (const t of tables) await conn.query('TRUNCATE TABLE `' + t + '`');
  if (!keepUsers) { await conn.query('TRUNCATE TABLE users'); const [[r]] = await conn.query("SELECT id FROM roles WHERE name='admin'"); await conn.query('INSERT INTO users(role_id,name,email,password_hash) VALUES (?,?,?,?)', [r.id, admin.name, admin.email, await bcrypt.hash(admin.password, 10)]); }
  if (!keepSettings) { await conn.query('TRUNCATE TABLE store_settings'); for (const [k, v] of SETTINGS) await conn.query('INSERT INTO store_settings(setting_key,setting_value) VALUES (?,?)', [k, v]); }
  await conn.query('SET FOREIGN_KEY_CHECKS=1'); await conn.end();
  const up = path.join(__dirname, '../uploads'); let files = 0; if (fs.existsSync(up)) for (const f of fs.readdirSync(up)) { const p = path.join(up, f); if (fs.statSync(p).isFile()) { fs.unlinkSync(p); files++; } }
  console.log(`\nDone. All data cleared (${files} pictures removed).` + (admin ? ` Log in with ${admin.email}.` : '') + ' Restart the server, then sign in again.'); process.exit(0);
})().catch(e => { console.error('Failed: ' + e.message); process.exit(1); });
