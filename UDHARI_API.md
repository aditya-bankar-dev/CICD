# Udhari API

All routes are under `/api` and require the existing `Authorization: Bearer <JWT>` except the application's existing public login/webhook routes.

| Method | Endpoint | Permission | Purpose |
|---|---|---|---|
| POST | `/credit/applications` | Admin/Manager/Cashier | Register or match customer and submit pending credit application |
| GET | `/credit/customers` | All roles | Search credit profiles; Cashier results are scoped |
| GET | `/credit/customers/:id` | All roles (Cashier scoped) | Credit profile |
| GET | `/credit/customers/:id/open-invoices` | All roles (Cashier scoped) | Invoice balances for allocation |
| GET | `/credit/customers/:id/ledger` | All roles (Cashier scoped) | Ledger with optional `from` and `to` |
| GET | `/credit/customers/:id/statement.pdf` | All roles (Cashier scoped) | PDF statement |
| GET | `/credit/customers/:id/statement.xlsx` | All roles (Cashier scoped) | Excel statement |
| GET | `/credit/approvals/pending` | Admin | Pending applications |
| POST | `/credit/customers/:id/decision` | Admin | `approve`, `reject`, `suspend`, `reactivate` |
| PUT | `/credit/customers/:id/status` | Admin | Set customer active/inactive |
| PUT | `/credit/customers/:id/limit` | Admin | Change approved customer's limit |
| POST | `/credit/customers/:id/adjustments` | Admin | Debit/credit outstanding adjustment with reason |
| GET | `/credit/customers/:id/history` | Admin | Credit approval and limit audit history |
| POST | `/credit/ledger/:id/reverse` | Admin | Reverse an unallocated adjustment entry |
| GET | `/credit/customers/:customerId/receipts/:id/pdf` | All roles (Cashier scoped) | Payment receipt PDF |
| POST | `/credit/collections` | All roles | Record idempotent collection and invoice allocations |
| GET | `/credit/dashboard` | Admin/Manager | Credit totals and top outstanding customers |
| GET | `/credit/reports` | Admin/Manager | Outstanding and overdue customer report |
| POST | `/sales` | Existing sales permission | Existing sale API with optional `credit_amount` |

## Credit sale request

Existing `items`, `payments`, `customer_id`, and `idempotency_key` remain. Add `credit_amount` as a separate number. Example: bill ₹1,500, actual cash ₹500, UPI ₹300, `credit_amount: 700`. Actual tender rows sum to ₹800; the ledger receives a ₹700 debit. The server validates the bill total, approved customer, active status, and available limit.

## Collection request

```json
{
  "customer_id": 12,
  "amount": 400,
  "method": "cash",
  "reference": "",
  "idempotency_key": "unique-request-key-123",
  "allocations": [{ "sale_id": 321, "amount": 400 }]
}
```

`allocations` is optional. If omitted/empty, the server allocates oldest open invoices first, then any remaining debit adjustment balance. `sale_id` or `ledger_entry_id` may be used per allocation, never both. UPI/card collection requires explicit received confirmation in manual mode; when strict online verification is enabled, this endpoint refuses unverified online collection because the current payment-intent schema is linked to sales, not credit receipts.

## Errors

Validation failures return 400, missing records 404, role denial 403, and duplicate/conflicting financial operations 409. The existing centralized error middleware shapes the response.
