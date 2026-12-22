// Source-level guard tests for the Udhari module; no MySQL server required.
const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const migration=read('database/migrations/004_customer_credit.sql'),routes=read('backend/routes/index.js'),sales=read('backend/controllers/salesController.js'),credit=read('backend/controllers/creditController.js'),returns=read('backend/controllers/returnController.js'),cash=read('backend/controllers/cashController.js'),i18n=read('frontend/js/i18n.js'),billing=read('frontend/billing.html');
for(const table of ['customer_credit_profiles','credit_ledger','credit_receipts','credit_receipt_allocations'])assert(migration.includes(`CREATE TABLE IF NOT EXISTS ${table}`),`migration contains ${table}`);
assert(migration.includes('DECIMAL(12,2)'),'currency uses decimal');assert(migration.includes('UNIQUE')&&migration.includes('FOREIGN KEY'),'unique and FK constraints exist');
assert(routes.includes("router.post('/credit/customers/:id/decision', A")&&routes.includes("router.put('/credit/customers/:id/limit', A"),'admin-only decision and limit routes');
assert(sales.includes('SELECT * FROM customer_credit_profiles WHERE customer_id=? FOR UPDATE'),'credit profile row locked');
assert(sales.includes("cp.status !== 'approved'")&&sales.includes('credit_limit')&&sales.includes('outstanding_amount'),'server-side credit approval and limit checks');
assert(sales.includes('credit_amount')&&sales.includes("INSERT INTO credit_ledger")&&sales.includes("INSERT INTO payments"),'sale posts separate credit ledger and tender payments');
assert(!/INSERT INTO payments[^;]*udhari/i.test(sales),'Udhari is never inserted as received payment');
assert(credit.includes('idempotency_key')&&credit.includes('beginTransaction'),'collection idempotency and transaction');
assert(credit.includes('ledger_entry_id')&&credit.includes('receipt_no'),'multi-invoice and adjustment allocation plus receipts');
assert(returns.includes('credit_adjustment_amount')&&returns.includes('entry_type,sale_id,credit_amount'),'sale return reduces credit debt in ledger');
assert(cash.includes('SUM(cash_refund_amount)'),'cash session excludes non-cash/credit refund portion');
assert(credit.includes("admin(req)")&&credit.includes('credit_adjustment'),'admin-authorized adjustments');
assert(billing.includes('id="pcredit"'),'POS exposes separate Udhari amount');
for(const k of ['Udhari','Credit Approvals','Total Outstanding','Available Credit','Payment Collection','Customer Ledger'])assert(i18n.includes(`'${k}'`),`Marathi translation exists for ${k}`);
console.log('credit-module static checks: PASS');
