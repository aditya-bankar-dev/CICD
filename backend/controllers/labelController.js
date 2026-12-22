const PDFDocument = require('pdfkit'), bwip = require('bwip-js');
const db = require('../config/db');
const { AppError, asyncHandler } = require('../utils/helpers');
const audit = require('../utils/audit');
const mm = v => v * 2.835;
const ean13 = d12 => { let s = 0; for (let i = 0; i < 12; i++) s += Number(d12[i]) * (i % 2 ? 3 : 1); return d12 + ((10 - (s % 10)) % 10); };

// Gives every active product without a barcode an in-store EAN-13 (prefix 200 is reserved for internal use). Safe to run again.
exports.generate = asyncHandler(async (req, res) => {
  const [rows] = await db.query("SELECT id FROM products WHERE is_active=1 AND (barcode IS NULL OR barcode='')");
  for (const r of rows) await db.execute('UPDATE products SET barcode=? WHERE id=?', [ean13('200' + String(r.id).padStart(9, '0')), r.id]);
  audit(req, 'generate_barcodes', 'product', null, { count: rows.length }); res.json({ success: true, count: rows.length });
});

// GET /api/products/labels?ids=1,2,3&copies=2  -> A4 sheet, 3 x 7 labels (63.5 x 38.1 mm, the common "L7160" size)
exports.labels = asyncHandler(async (req, res) => {
  const ids = [...new Set(String(req.query.ids || '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0))]; if (!ids.length) throw new AppError('Select at least one product');
  const copies = Math.min(Math.max(parseInt(req.query.copies) || 1, 1), 50);
  const [rows] = await db.query('SELECT name,barcode,selling_price FROM products WHERE id IN (?) AND is_active=1 ORDER BY name', [ids]); if (!rows.length) throw new AppError('Products not found', 404);
  const missing = rows.filter(r => !r.barcode).map(r => r.name); if (missing.length) throw new AppError(`No barcode for: ${missing.slice(0, 3).join(', ')}. Use "Generate barcodes" first.`);
  const png = {}; for (const r of rows) png[r.barcode] = png[r.barcode] || await bwip.toBuffer({ bcid: 'code128', text: String(r.barcode), scale: 3, height: 10, includetext: true, textxalign: 'center', textsize: 9 });
  const doc = require('../utils/pdfFonts')(new PDFDocument({ size: 'A4', margin: 0 })); res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', 'inline; filename="barcode-labels.pdf"'); doc.pipe(res);
  const W = mm(63.5), H = mm(38.1), X0 = mm(7.25), Y0 = mm(15.1), GAP = mm(2.5); let n = 0;
  for (const r of rows) for (let c = 0; c < copies; c++, n++) {
    if (n > 0 && n % 21 === 0) doc.addPage(); const i = n % 21, x = X0 + (i % 3) * (W + GAP), y = Y0 + Math.floor(i / 3) * H;
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#000').text(r.name.slice(0, 34), x + 6, y + 6, { width: W - 12, height: 12, lineBreak: false });
    doc.image(png[r.barcode], x + 8, y + 20, { fit: [W - 16, H - 44], align: 'center' });
    doc.font('Helvetica-Bold').fontSize(11).text(`Rs. ${Number(r.selling_price).toFixed(2)}`, x + 6, y + H - 20, { width: W - 12, align: 'right', lineBreak: false });
  }
  doc.end();
});
