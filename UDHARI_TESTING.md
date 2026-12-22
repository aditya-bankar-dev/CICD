# Udhari Testing

## Static checks

Run:

```bash
node tests/credit-module.js
```

## Existing regression suite

Install the project's dependencies, configure a disposable MySQL 8 test database using the project's existing test setup, then run:

```bash
npm test
```

The existing end-to-end suite requires the seeded test database and a running API. It should not be run against a production database.

## Required integration scenarios

- Application by mobile; duplicate mobile reuses the existing customer and does not create a second profile.
- New application remains pending and cannot use Udhari.
- Admin approval succeeds; Manager/Cashier approval requests return 403.
- Approved customer can buy within limit; over-limit and suspended/inactive credit sales are rejected.
- Mixed tender sale records only actual tender in `payments`; credit debit is in `credit_ledger`.
- Existing all-cash overpayment/change behavior and stock deduction remain unchanged.
- Full/partial collection and multiple invoice allocation update profile outstanding exactly once.
- Duplicate collection idempotency key returns the original receipt.
- Parallel credit sales for one customer cannot exceed the credit limit.
- Cashier access is scoped; PDF/Excel and English/Marathi pages load.

## Environment limitation for this delivery

The supplied archive does not include `node_modules` or database credentials. Syntax/static checks can run from the archive, but live MySQL integration, PDF/Excel endpoint execution, and the full existing E2E suite require the operator's configured test environment.
