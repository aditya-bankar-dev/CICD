// PAYMENT_PROVIDER in .env: manual (default: cashier confirms by hand) | mock (demo/training, no money) | razorpay (real verification)
const providers = { mock: require('./mock'), razorpay: require('./razorpay') };
let warned = false;
const name = () => {
  const n = (process.env.PAYMENT_PROVIDER || 'manual').toLowerCase();
  if (n === 'mock' && process.env.NODE_ENV === 'production' && process.env.ALLOW_MOCK_PAYMENTS !== '1') { if (!warned) { warned = true; console.warn('PAYMENT_PROVIDER=mock is ignored in production (no real money is checked). Set ALLOW_MOCK_PAYMENTS=1 only for training.'); } return 'manual'; }
  return n;
};
module.exports = { name, get: () => providers[name()] || null, strict: () => process.env.PAYMENT_STRICT === '1' && !!providers[name()], ttl: () => Math.max(parseInt(process.env.PAYMENT_INTENT_TTL_SEC) || 600, 2) };
