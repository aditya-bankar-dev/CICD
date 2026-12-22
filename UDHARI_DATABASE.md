# Udhari Database Changes

Migration: `database/migrations/004_customer_credit.sql` (applied by the existing startup migration runner or `npm run migrate`).

## Additive tables

- `customer_credit_profiles`: one profile per customer; credit approval, customer type/status, limit, outstanding, repayment days, due date, and decision metadata.
- `credit_ledger`: immutable debit/credit entries with running balance, source sale/receipt, due date, and actor.
- `credit_receipts`: unique receipt number and idempotency key, customer, amount, tender method, reference, collector, timestamp.
- `credit_receipt_allocations`: maps receipts to one or more sale invoices or debit adjustments.
- Existing `sale_returns` receives additive `cash_refund_amount` and `credit_adjustment_amount` columns; historical cash return amounts are backfilled to preserve cash-session totals.

All currency columns use `DECIMAL(12,2)`. Foreign keys reference the existing customers, sales, and users tables. Indexes support customer/date, status, due date, and invoice lookups.

## Existing tables reused

- `customers`: customer identity and unique mobile number.
- `sales`: invoice total, actual amount applied, and change.
- `sale_items` and `stock_movements`: existing inventory workflow remains authoritative.
- `payments`: actual cash/UPI/card received only; no Udhari method is added.
- `audit_logs`: approval and adjustment events.

## Deployment

1. Back up the database using the existing backup procedure.
2. Deploy the code and migration file.
3. Run `npm run migrate` (or restart the server; startup migration is already enabled).
4. Confirm `004_customer_credit.sql` appears in `schema_migrations`.
5. Verify Admin, Manager, and Cashier accounts can authenticate before enabling Udhari at POS.

The migration is additive and does not drop, truncate, reset, or rewrite existing customer/sale/payment records. Rollback should be performed only after a database backup and after confirming no credit transactions exist; do not drop financial tables to roll back production data.
