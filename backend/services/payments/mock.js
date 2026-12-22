// Demo provider: shows a real-looking UPI QR for the exact amount but no money moves. A manager presses "Simulate payment" to confirm.
const QRCode = require('qrcode'), db = require('../../config/db'), enc = encodeURIComponent;
exports.createRequest = async ({ intent_ref, method, amount }) => {
  if (method !== 'upi') return {};
  const [rows] = await db.query("SELECT setting_key k, setting_value v FROM store_settings WHERE setting_key IN ('upi_id','store_name')"), s = Object.fromEntries(rows.map(r => [r.k, r.v]));
  const uri = `upi://pay?pa=${enc(s.upi_id || 'shop@upi')}&pn=${enc(s.store_name || 'Store')}&am=${Number(amount).toFixed(2)}&cu=INR&tr=${intent_ref}&tn=${enc('Bill ' + intent_ref)}`;
  return { upi_uri: uri, qr_image: await QRCode.toDataURL(uri, { margin: 1, width: 260 }) };
};
exports.checkStatus = async () => null;
