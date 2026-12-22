const router = require('express').Router();
const multer = require('multer'), path = require('path');
const { authenticate, authorize } = require('../middleware/auth');
const crud = require('../controllers/crud');
const auth = require('../controllers/authController'), prod = require('../controllers/productController');
const sales = require('../controllers/salesController'), inv = require('../controllers/inventoryController'), dash = require('../controllers/dashboardController');
const upload = multer({
  storage: multer.diskStorage({ destination: path.join(__dirname, '../../uploads'), filename: (r, f, cb) => cb(null, Date.now() + path.extname(f.originalname).toLowerCase()) }),
  limits: { fileSize: 2 * 1024 * 1024 }, fileFilter: (r, f, cb) => cb(null, /\.(jpe?g|png|webp)$/i.test(f.originalname))
});
const A = authorize('admin'), AM = authorize('admin', 'manager');

router.post('/auth/login', require('../middleware/rateLimit')({ max: 10, windowMs: 15 * 60 * 1000 }), auth.login);
router.use(authenticate);
router.get('/auth/me', auth.me);
router.route('/users').get(A, auth.listUsers).post(A, auth.createUser);
router.put('/users/:id', A, auth.updateUser);

router.get('/dashboard', AM, dash.stats);

// Udhari / customer credit: all mutations are checked again inside the controller.
const credit = require('../controllers/creditController');
router.post('/credit/applications', authorize('admin', 'manager', 'cashier'), credit.apply);
router.get('/credit/customers', authorize('admin', 'manager', 'cashier'), credit.customers);
router.get('/credit/customers/:id', authorize('admin', 'manager', 'cashier'), credit.profile);
router.get('/credit/customers/:id/open-invoices', authorize('admin', 'manager', 'cashier'), credit.openInvoices);
router.get('/credit/customers/:id/ledger', authorize('admin', 'manager', 'cashier'), credit.ledger);
router.get('/credit/customers/:id/statement.pdf', authorize('admin', 'manager', 'cashier'), credit.statementPdf);
router.get('/credit/customers/:id/statement.xlsx', authorize('admin', 'manager', 'cashier'), credit.statementExcel);
router.get('/credit/customers/:customerId/receipts/:id/pdf', authorize('admin', 'manager', 'cashier'), credit.receiptPdf);
router.get('/credit/customers/:id/history', A, credit.history);
router.post('/credit/ledger/:id/reverse', A, credit.reverseAdjustment);
router.get('/credit/approvals/pending', A, credit.pending);
router.post('/credit/customers/:id/decision', A, credit.decide);
router.put('/credit/customers/:id/status', A, credit.customerStatus);
router.put('/credit/customers/:id/limit', A, credit.setLimit);
router.post('/credit/customers/:id/adjustments', A, credit.adjust);
router.post('/credit/collections', authorize('admin', 'manager', 'cashier'), credit.collect);
router.get('/credit/dashboard', AM, credit.dashboard);
router.get('/credit/reports', AM, credit.reports);


router.get('/products', prod.list); router.get('/products/alerts', prod.alerts); router.get('/products/barcode/:code', prod.byBarcode);
router.post('/products', AM, upload.single('image'), prod.create);
router.put('/products/:id', AM, upload.single('image'), prod.update);
router.delete('/products/:id', AM, prod.remove);

router.route('/sales').get(sales.list).post(sales.create);
router.get('/sales/:id', sales.get);

router.post('/inventory/move', AM, inv.move); router.get('/inventory/movements', AM, inv.movements); router.get('/inventory/valuation', AM, inv.valuation);

const mount = (p, c, w = AM) => { router.get(p, c.list); router.get(p + '/:id', c.get); router.post(p, w, c.create); router.put(p + '/:id', w, c.update); router.delete(p + '/:id', AM, c.remove); };
mount('/categories', crud({ table: 'categories', fields: ['name', 'default_gst'], required: ['name'], search: ['name'], soft: true, order: 'name' }));
mount('/suppliers', crud({ table: 'suppliers', fields: ['name', 'contact_person', 'phone', 'email', 'address', 'gstin'], required: ['name', 'phone'], search: ['name', 'phone'], soft: true }));
mount('/customers', crud({ table: 'customers', fields: ['name', 'mobile', 'email', 'address', 'discount_percent'], required: ['name', 'mobile'], search: ['name', 'mobile'] }), authorize('admin', 'manager', 'cashier'));
mount('/expenses', crud({ table: 'expenses', fields: ['category', 'description', 'amount', 'expense_date', 'created_by'], required: ['category', 'amount', 'expense_date'], order: 'expense_date DESC' }));
router.use(require('./extra'));
module.exports = router;
