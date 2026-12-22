# Deployment guide (Windows shop PC)

## 1. Install (once)
- Node.js 18+ LTS (nodejs.org) and MySQL 8 (MySQL Installer). Remember the MySQL root password.

## 2. Database
Real store (no demo data):
```
mysql -u root -p -e "source database/database.sql"
mysql -u root -p -e "source database/production_seed.sql"
```
Demo / training copy: load `database/sample_data.sql` instead of `production_seed.sql` (demo logins use password `Admin@123`; never use it for a real store).

Create a MySQL user just for this app (safer than root):
```
mysql -u root -p -e "CREATE USER 'grocery'@'localhost' IDENTIFIED BY 'ChooseAStrongPassword'; GRANT ALL ON grocery_db.* TO 'grocery'@'localhost';"
```

Already have a database from an older version? Nothing to do: the app adds the new tables by itself when it starts (or run `npm run migrate`). On Windows PowerShell you can also create a brand new database without the mysql command: `npm run setup-db`.

## 3. Configure
```
copy .env.example .env
npm install
npm run gen-secret
```
Put the generated text in `.env` as `JWT_SECRET`, and set `DB_USER=grocery` and `DB_PASSWORD`.

## 4. First admin and start
```
npm run create-admin
npm start
```
Open http://localhost:5000 and sign in. Add the other staff under Settings > Users (cashiers can only bill and see products/customers).

## 5. Start automatically when the PC boots
Task Scheduler > Create Basic Task > "When the computer starts" > Start a program > browse to `start-server.bat`. The script restarts the server if it ever crashes. (Linux server: `npm i -g pm2 && pm2 start ecosystem.config.js && pm2 save && pm2 startup`.)

## 6. Use from other PCs in the shop
1. On the server PC run `ipconfig`, note the IPv4 address (for example 192.168.1.20). In the router, reserve that address for this PC so it never changes.
2. Allow the port once (PowerShell as Administrator): `netsh advfirewall firewall add rule name="Grocery" dir=in action=allow protocol=TCP localport=5000`
3. On the cashier PC open `http://192.168.1.20:5000`. The server PC must be switched on during shop hours.
Do not expose this port to the internet. This setup is plain HTTP, meant for the shop network only.

## 7. Hardware (not verified in testing; check on your own devices)
- USB barcode scanner: it types the code like a keyboard. Click the POS search box and scan; set the scanner to send Enter after each code (most do by default).
- Thermal receipts: "Print thermal receipt" opens a PDF in a new tab; press Ctrl+P, choose the printer, margins None, scale 100%. For one-click printing start Chrome with `--kiosk-printing`.
- UPI QR shows a payment request for the exact amount. The app does NOT confirm that money arrived: the cashier must check the UPI app or soundbox before completing the bill.

## 8. Marathi
Use the language drop-down (top bar and login page). Menus, forms, messages and tables switch language. Receipts and PDF reports print Marathi text correctly (store name, address, customer and product names) using the bundled Mukta font in `backend/assets/fonts`; keep that folder when you update. Excel exports keep English column headings.

## 9. Backups
Runs every night at 2 AM into `BACKUP_DIR` (last 14 days kept); Settings > "Run backup now" does it on demand. Needs `mysqldump` in PATH (add `C:\Program Files\MySQL\MySQL Server 8.0\bin`). Copy the backups folder to a pen drive or cloud storage regularly: backups on the same disk are lost if the disk fails.

Restore:
```
mysql -u root -p -e "DROP DATABASE grocery_db; CREATE DATABASE grocery_db CHARACTER SET utf8mb4"
mysql -u root -p grocery_db < backups\grocery_YYYY-MM-DDTHH-MM-SS.sql
```

## 10. Security checklist
- Remove or change the demo users and passwords before real use; each person gets their own login.
- Strong random `JWT_SECRET`; dedicated MySQL user; `.env` never shared or copied into backups sent to others.
- The login blocks an email after 10 wrong passwords for 15 minutes.
- Keep Windows and Node.js updated; do not open the port on the router.

## 11. Updating
Stop the server, copy the new files over the old ones (keep `.env`, `uploads/`, `backups/`), run `npm install`, start again. Run `npm test` on a copy of the database first if you changed code.

## 12. Daily shop routines (new features)
- **Cash drawer:** the cashier opens the drawer in the morning (counted cash) and closes it in the evening by entering the cash counted. The system then shows what the drawer should hold (opening + cash taken - change given - cash refunds) and the difference. Managers see everyone's history. Billing is not blocked when the drawer is closed.
- **Returns:** Sales & Returns > click the bill > Return items. Only admin/manager can refund. Goods go back to stock unless "Restock" is unticked (damaged goods). The refund includes the item's share of any bill discount. Dashboard and reports are net of returns.
- **Barcode labels:** Products > Generate barcodes (gives every product without one an in-store EAN-13 starting 200) > tick products > Print labels. Sheet size is A4, 3 x 7 labels (63.5 x 38.1 mm, the common L7160 size). Print at 100% scale, no margins.
- **Audit log:** Admin only. Shows who did what (sales, returns, drawer, stock, user changes).
- **UPI/card:** the cashier must tick "payment received" and may note the UPI/card reference before the bill completes. The app cannot confirm payments itself (that needs a payment-gateway account).

## 13. Optional HTTPS
Only needed if you want encryption inside the shop network or a browser feature that requires a secure page. Create a certificate for your server name or IP (for example with mkcert), then set `HTTPS_KEY=C:\\certs\\key.pem` and `HTTPS_CERT=C:\\certs\\cert.pem` in `.env` and restart. Other PCs must trust the certificate (install the mkcert root certificate on them).

## 14. Troubleshooting: MySQL login error
`Server requested authentication using caching_sha2_password ... RSA public key`: fixed automatically when MySQL runs on the same PC (v4.1+). For a database on another machine set `DB_SSL=1` (or, on a trusted network only, `DB_ALLOW_PUBLIC_KEY_RETRIEVAL=1`) in `.env`.
