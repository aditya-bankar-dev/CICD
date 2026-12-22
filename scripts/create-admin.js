// Usage: npm run create-admin            (asks questions)
//    or: node scripts/create-admin.js "Full Name" email@example.com "Password123"
require('dotenv').config();
const readline = require('readline'), bcrypt = require('bcrypt'), db = require('../backend/config/db');
const ask = (rl, q) => new Promise(r => rl.question(q, r));
(async () => {
  let [name, email, password] = process.argv.slice(2);
  if (!name || !email || !password) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    name = await ask(rl, 'Full name: '); email = await ask(rl, 'Email (used to log in): '); password = await ask(rl, 'Password (min 8 characters): '); rl.close();
  }
  if (!name.trim() || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8) { console.error('Invalid input: need a name, a valid email and a password of 8+ characters.'); process.exit(1); }
  const [[role]] = await db.execute("SELECT id FROM roles WHERE name='admin'");
  if (!role) { console.error("Roles missing. Load database/database.sql and database/production_seed.sql first."); process.exit(1); }
  await db.execute('INSERT INTO users(role_id,name,email,password_hash) VALUES (?,?,?,?)', [role.id, name.trim(), email.trim().toLowerCase(), await bcrypt.hash(password, 10)]);
  console.log(`Admin created: ${email}. You can log in now.`); process.exit(0);
})().catch(e => { console.error(e.code === 'ER_DUP_ENTRY' ? 'That email already exists.' : 'Failed: ' + e.message); process.exit(1); });
