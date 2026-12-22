# Testing
Automated API tests: `node tests/e2e.js` (168 checks) then `node tests/e2e-v2.js` (returns, cash drawer, audit, labels, Excel template) and `node tests/e2e-v3.js` (online/card payment verification: 48 checks, uses its own local Razorpay simulator, starts its own app copies)
Run against a FRESH database (reload database.sql + sample_data.sql), with the server running.
Set `BASE=http://localhost:5000/api` if you use the default port. The audit-log check uses the mysql CLI with root/testpass; edit that line if your credentials differ.
Covers: auth, roles, products, billing (stock, GST, split payment, duplicate and parallel requests, overselling race), inventory, purchases, supplier payments, reports, Excel import/export, settings, users, backup.

## Browser-like UI tests (tests/ui)
Loads every page and drives real flows (login, barcode billing, purchases filters, add product, stock-in) in English and Marathi with jsdom.
```
cd tests/ui && npm install
BASE=http://localhost:5000 node scan.js        # JS errors, dropdown values EN vs MR, untranslated text
BASE=http://localhost:5000 node interact.js    # 39 UI checks
```
Run on a fresh sample database. These simulate a browser; they do not replace a click-through on a real PC.

## Manual checklist (needs a real PC, printer and scanner; not covered by the automated tests)
1. Sign in as admin, manager and cashier in Chrome on the shop PC and on a phone; open every menu entry in English and Marathi.
2. Scan 5 real product barcodes at the POS; bill 3 items with cash, UPI and a split payment.
3. Print one thermal receipt and one A4 invoice; check the Marathi store name.
4. Print one label sheet; scan a printed label with the scanner.
5. Open the cash drawer, make cash and UPI bills, do one refund, close the drawer and check the difference.
6. Run Settings > Run backup now; restore it into a test database (see DEPLOYMENT.md).

## Payment UI tests (tests/ui/interact3.js)
Start the app with `PAYMENT_PROVIDER=mock` on a port and run `BASE=http://localhost:PORT node interact3.js` (32 checks, English + Marathi): QR request, automatic payment record, live Online Payments page, attaching a received payment, category manager.
Do not use port 5060 or 5061 for Node tests: they are blocked by the fetch standard.
Real gateway check (cannot be run by anyone but you, it needs your Razorpay keys): `npm run test-razorpay -- --amount 1 --wait 120`, then section 8 of PAYMENTS_GUIDE.md.
