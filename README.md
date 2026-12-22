# Grocery Store Management System
Stack: HTML/CSS/JS + Bootstrap 5 + Chart.js | Node.js + Express | MySQL 8

## Setup (Phase 1-2 done: database)
1. Install MySQL 8 and Node.js 18+
2. `mysql -u root -p < database/database.sql`
3. `mysql -u root -p < database/sample_data.sql`
4. `cp .env.example .env` and fill values; `npm install`

Sample logins (password `Admin@123`): admin@kirana.in, manager@kirana.in, cashier@kirana.in

## Roadmap
- [x] Phase 1: schema design  - [x] Phase 2: database + sample data
- [x] Phase 3: backend APIs   - [~] Phase 4: frontend (all 11 pages done; Marathi UI)
- [x] Phase 6-7 built (auth, billing, inventory, purchases, reports) - [ ] Phase 8-9: end-to-end testing and fixes

See HOSTING_GUIDE.md (Marathi, complete hosting + deployment guide: shop PC and internet server) and DEPLOYMENT.md (short shop PC guide) and TESTING.md for the automated tests.

New in this version: sales returns/refunds, cash drawer closing, audit log screen, barcode generation and label printing, Excel template with Marathi headings, UPI/card payment confirmation, optional HTTPS. Existing databases: run database/migrations/002_returns_cash_sessions.sql once.

New in this version: automatic UPI/card payment verification (PAYMENTS_GUIDE.md), Online Payments page, the database upgrades itself on start (npm run migrate), npm run setup-db / npm run reset-data to start with your own data (CLEAN_START.md), category manager on the Products page.


## Udhari / Customer Credit

The integrated Udhari module adds Admin-approved credit profiles, credit-limit enforcement in POS, collections, immutable customer ledgers, statements, overdue reporting, and WhatsApp reminder generation. See [UDHARI_MODULE.md](UDHARI_MODULE.md), [UDHARI_DATABASE.md](UDHARI_DATABASE.md), [UDHARI_API.md](UDHARI_API.md), and [UDHARI_TESTING.md](UDHARI_TESTING.md). Apply migration `004_customer_credit.sql` using `npm run migrate`.
