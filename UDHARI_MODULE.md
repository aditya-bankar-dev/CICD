# Udhari (Customer Credit) Module

## Scope and architecture

The Udhari module extends the existing Express/MySQL application. It reuses the existing JWT authentication, role middleware, customers, sales, payments, audit logs, PDFKit, and ExcelJS dependencies. No separate application or authentication system is introduced.

Credit is not recorded in `payments`. The `payments` table continues to represent money actually received through cash, UPI, or card. A credit-funded portion is stored in `credit_ledger` and included in the invoice's outstanding balance.

## Workflow

1. A Manager or Cashier can submit a credit application, or Admin can do so.
2. Existing customer records are matched by normalized mobile number. New customers are inserted only if the mobile number does not exist. A matching name is required when reusing a record.
3. Every new credit profile starts as `pending`. Normal POS cash/UPI/card sales remain available while approval is pending.
4. Only Admin can approve/reject, suspend/reactivate, change limits, or post adjustments. The API checks role permissions independently of the UI.
5. POS sends the actual payment rows and a separate `credit_amount`. The sales transaction locks the customer's credit profile, checks approval/status/available limit, records the sale and stock changes, records actual payments in `payments`, and creates a debit ledger entry for the Udhari amount.
6. Collections are stored in `credit_receipts`, allocated to invoices in `credit_receipt_allocations`, and posted as credit ledger entries. If the cashier does not select invoices, allocation is oldest-invoice-first.

## Accounting invariants

- `sales.paid_amount` is the amount applied to the bill. When a credit component exists it is `grand_total - credit_amount`; the payment rows preserve actual received tender amounts. `sales.change_amount` preserves returned change.
- Cash, UPI, and card rows are the only rows inserted into `payments`. Udhari is never a payment method or cash receipt.
- Customer outstanding is held in `customer_credit_profiles.outstanding_amount` and changed only while the profile row is locked.
- `credit_ledger` is append-only through the application. Corrections use a separately authorized adjustment entry or a reversal entry; do not edit or delete ledger rows. Sale returns reduce the outstanding credit portion first and record a ledger reversal while keeping the actual cash refund separate for cash-session reconciliation.
- Collection requests require an idempotency key. Duplicate keys return the original receipt.
- Credit sales and collections use InnoDB transactions and row locks.

## Roles

| Action | Admin | Manager | Cashier |
|---|---:|---:|---:|
| Apply/register customer | Yes | Yes | Yes |
| POS credit sale | Yes | Yes | Yes |
| Collect payment | Yes | Yes | Yes |
| View dashboard/reports | Yes | Yes | No |
| View customer ledger | Yes | Yes | Authorized customers only |
| Approve/reject | Yes | No | No |
| Suspend/reactivate | Yes | No | No |
| Change limit / adjust balance | Yes | No | No |

## UI pages

- `credit.html` — dashboard (Admin/Manager)
- `credit-customers.html` — customer credit profiles and registration
- `credit-approvals.html` — Admin approval queue
- `credit-collection.html` — collection and optional invoice allocation
- `credit-ledger.html?id=<customerId>` — customer ledger, print, PDF, Excel
- `credit-reports.html` — outstanding and overdue report

## Payment reminders

The customer list includes a WhatsApp click-to-chat link with a prefilled reminder in the currently selected English or Marathi language. It opens WhatsApp for a staff member to review and send; the application does not send messages automatically. SMS provider integration is not configured by this module. Existing sale returns reduce the credit portion of an invoice's outstanding first, and the remaining amount is treated as the actual tender refund; cash-session totals use the cash-refund portion only.

## Language support

New static interface labels have English defaults and Marathi translations in `frontend/js/i18n.js`. Dynamic content remains data-driven; user-provided names/reasons are not translated.
