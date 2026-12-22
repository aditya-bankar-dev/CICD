Auth.require(['admin', 'manager', 'cashier']); Layout.init('billing', 'POS Billing');
let cart = [], key = crypto.randomUUID(), lastSale = null, timer;
const gw = { enabled: false, strict: false, simulate: false, upi: null, card: null, timers: {} };   // verified UPI / card payments (see the end of this file)
const isWeight = u => ['kg', 'litre'].includes(u), step = p => (isWeight(p.unit) ? 0.25 : 1);
const modal = new bootstrap.Modal($('done'));

async function showProducts(q = '') {
  const r = await api('/products' + (q ? '?q=' + encodeURIComponent(q) : ''), { silent: true });
  $('grid').innerHTML = r.data.slice(0, 24).map(p => `<div class="col-6 col-md-4"><div class="cardx prod p-2 h-100" data-id="${p.id}">
    <div class="fw-semibold small">${esc(p.name)}</div><div class="text-success fw-bold">${money(p.selling_price)}<span class="text-muted small fw-normal"> / ${esc(p.unit)}</span></div>
    <div class="small ${p.quantity <= p.reorder_level ? 'text-danger' : 'text-muted'}">Stock: ${p.quantity}</div></div></div>`).join('') || '<div class="text-muted p-3">No products found</div>';
  window._prods = Object.fromEntries(r.data.map(p => [p.id, p]));
}
function add(p) {
  if (p.quantity <= 0) return toast(`${p.name} is out of stock`, 'error');
  const l = cart.find(x => x.p.id === p.id);
  if (l) { if (l.qty + step(p) > p.quantity) return toast('Not enough stock', 'error'); l.qty = round2(l.qty + step(p)); }
  else cart.push({ p, qty: step(p) === 1 ? 1 : 1 });
  render();
}
function totals() {
  const sub = round2(cart.reduce((s, l) => s + l.p.selling_price * l.qty, 0));
  const gst = cart.reduce((s, l) => s + (l.p.selling_price * l.qty * l.p.gst_rate) / (100 + Number(l.p.gst_rate)), 0);
  let d = Number($('disc').value) || 0; if ($('discType').value === 'pct') d = sub * Math.min(d, 100) / 100;
  d = round2(Math.min(Math.max(d, 0), sub)); const grand = round2(sub - d);
  return { sub, d, grand, gst: sub ? round2(gst * grand / sub) : 0 };
}
function render() {
  $('cart').innerHTML = cart.map(l => `<tr data-id="${l.p.id}"><td class="small">${esc(l.p.name)}<div class="text-muted">${money(l.p.selling_price)}</div></td>
    <td><div class="input-group input-group-sm"><button class="btn btn-outline-secondary" data-a="-">−</button><input class="form-control text-center px-1" data-a="q" value="${l.qty}"><button class="btn btn-outline-secondary" data-a="+">+</button></div></td>
    <td class="text-end">${money(l.p.selling_price * l.qty)}</td><td><button class="btn btn-sm text-danger" data-a="x"><i class="bi bi-x-lg"></i></button></td></tr>`).join('') || '<tr><td colspan="4" class="text-center text-muted py-4">Cart is empty</td></tr>';
  const t = totals(); $('sub').textContent = money(t.sub); $('dsc').textContent = '-' + money(t.d); $('gst').textContent = money(t.gst); $('total').textContent = money(t.grand); paid();
}
function paid() {
  $('payConfirm').hidden = !needManual();
  const t = totals(), p = ['pcash', 'pupi', 'pcard'].reduce((s, i) => s + (Number($(i).value) || 0), 0) + (Number($('pcredit').value) || 0);
  const diff = round2(p - t.grand), el = $('pstate');
  el.textContent = !cart.length ? '' : diff >= 0 ? `Change: ${money(diff)}` : `Due: ${money(-diff)}`; el.className = 'small fw-semibold ' + (diff >= 0 ? 'text-success' : 'text-danger');
}
$('grid').onclick = e => { const c = e.target.closest('[data-id]'); if (c) add(window._prods[c.dataset.id]); };
$('cart').onclick = e => {
  const b = e.target.closest('[data-a]'), tr = e.target.closest('tr'); if (!b || !tr) return;
  const l = cart.find(x => x.p.id == tr.dataset.id), s = step(l.p);
  if (b.dataset.a === 'x') cart = cart.filter(x => x !== l);
  if (b.dataset.a === '+') { if (l.qty + s > l.p.quantity) return toast('Not enough stock', 'error'); l.qty = round2(l.qty + s); }
  if (b.dataset.a === '-') { l.qty = round2(l.qty - s); if (l.qty <= 0) cart = cart.filter(x => x !== l); }
  render();
};
$('cart').onchange = e => { if (e.target.dataset.a !== 'q') return; const l = cart.find(x => x.p.id == e.target.closest('tr').dataset.id), v = Number(e.target.value);
  if (!(v > 0) || v > l.p.quantity) toast('Invalid quantity or not enough stock', 'error'); else l.qty = v; render(); };
$('search').addEventListener('keydown', async e => {          // barcode scanners type the code then press Enter
  if (e.key !== 'Enter') return; const v = e.target.value.trim(); if (!v) return;
  try { add((await api('/products/barcode/' + encodeURIComponent(v), { silent: true })).data); e.target.value = ''; showProducts(); }
  catch { showProducts(v); }
});
$('search').addEventListener('input', e => { clearTimeout(timer); timer = setTimeout(() => showProducts(e.target.value.trim()), 250); });
document.addEventListener('keydown', e => { if (e.key === 'F2') { e.preventDefault(); $('search').focus(); } });
['disc', 'discType', 'pcash', 'pupi', 'pcard', 'pcredit'].forEach(i => $(i).addEventListener('input', () => (i.startsWith('p') ? paid() : render())));
document.querySelectorAll('[data-fill]').forEach(b => b.onclick = () => { if (gwLocked()) return toast('A verified payment is attached to this bill. Clear the cart to change it.', 'error'); ['pcash', 'pupi', 'pcard'].forEach(i => ($(i).value = '')); $(b.dataset.fill).value = totals().grand; paid(); });
$('clear').onclick = () => { cart = []; ['pcash', 'pupi', 'pcard'].forEach(i => ($(i).value = '')); $('pcredit').value = 0; $('disc').value = 0; $('qr').innerHTML = ''; $('pok').checked = false; $('pref').value = ''; gwReset(); render(); };
$('qrBtn').onclick = async () => {
  const amt = Number($('pupi').value) || totals().grand; if (!(amt > 0)) return toast('Add items first', 'error');
  const r = await api('/payments/upi-qr?amount=' + amt); $('qr').innerHTML = `<img src="${r.qr}" width="200" alt="UPI QR"><div class="small text-muted">Scan to pay ${money(amt)}</div>`;
};
$('pay').onclick = async () => {
  if (!cart.length) return toast('Cart is empty', 'error');
  const t = totals(), credit_amount = Number($('pcredit').value) || 0, payments = [['cash', 'pcash'], ['upi', 'pupi'], ['card', 'pcard']].map(([m, i]) => ({ method: m, amount: Number($(i).value) || 0, reference: m !== 'cash' ? ($('pref').value.trim() || null) : null, intent_id: (m !== 'cash' && gw[m] && gw[m].status === 'success') ? gw[m].id : undefined })).filter(x => x.amount > 0);
  if (!payments.length && credit_amount <= 0) return toast('Enter payment amount', 'error');
  if (credit_amount > 0 && !$('customer').value) return toast('Select a registered, approved credit customer', 'error');
  if (gw.enabled && gw.strict && ((Number($('pupi').value) > 0 && !verified('upi')) || (Number($('pcard').value) > 0 && !verified('card')))) return toast('UPI/card payments must be verified: use Request payment and wait for the confirmation', 'error');
  if (!$('payConfirm').hidden && !$('pok').checked) return toast('Confirm that the UPI/card payment was received', 'error');
  $('pay').disabled = true;
  try {
    const r = await api('/sales', { method: 'POST', spinner: true, body: { idempotency_key: key, customer_id: $('customer').value || null, discount_amount: t.d, credit_amount, items: cart.map(l => ({ product_id: l.p.id, quantity: l.qty })), payments } });
    lastSale = r.id; $('doneMsg').textContent = `${r.invoice_no} • Total ${money(r.grand_total)}${r.change ? ' • Change ' + money(r.change) : ''}`;
    ['upi', 'card'].forEach(m => gw[m] && (gw[m].used = true)); modal.show(); key = crypto.randomUUID(); $('clear').click(); showProducts();
  } catch {} finally { $('pay').disabled = false; }
};
$('pThermal').onclick = () => openPdf(`/sales/${lastSale}/pdf?format=thermal`);
$('pA4').onclick = () => openPdf(`/sales/${lastSale}/pdf?format=a4`);
$('done').addEventListener('hidden.bs.modal', () => $('search').focus());
(async () => {
  const c = await api('/customers', { silent: true }).catch(() => ({ data: [] }));
  c.data.filter(x => x.mobile !== '0000000000').forEach(x => $('customer').insertAdjacentHTML('beforeend', `<option value="${x.id}" data-disc="${x.discount_percent}">${esc(x.name)} (${esc(x.mobile)})</option>`));
  const cp = await api('/credit/customers', { silent: true }).catch(() => ({ data: [] })); window.creditProfiles = Object.fromEntries(cp.data.map(x => [x.customer_id, x]));
  showProducts(); render();
})();
$('customer').onchange = e => { const d = Number(e.target.selectedOptions[0].dataset.disc || 0); $('discType').value = d > 0 ? 'pct' : 'amt'; $('disc').value = d > 0 ? d : 0; const p = window.creditProfiles?.[e.target.value]; $('creditHint').textContent = p ? `${p.status} • Available ${money(p.available_credit)}` : 'Not registered for Udhari'; $('pcredit').disabled = !p || p.status !== 'approved'; if ($('pcredit').disabled) $('pcredit').value = 0; render(); };

// ---------- verified UPI / card payments: shown only when PAYMENT_PROVIDER is set in .env ----------
const MIN = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, PANEL = { upi: 'gwUpi', card: 'gwCard' }, INPUT = { upi: 'pupi', card: 'pcard' };
const verified = m => !!(gw[m] && gw[m].status === 'success'), gwLocked = () => verified('upi') || verified('card');
function needManual() {            // the hand-confirmation tick box is only needed when no verified payment covers the UPI/card amount
  const u = Number($('pupi').value) > 0, c = Number($('pcard').value) > 0;
  return gw.enabled ? !gw.strict && ((u && !verified('upi')) || (c && !verified('card'))) : u || c;
}
async function loadCfg() { try { const c = await api('/payments/config', { silent: true }); Object.assign(gw, { enabled: c.enabled, strict: c.strict, simulate: c.simulate }); } catch {} $('gwBox').hidden = !gw.enabled; if (gw.enabled) $('qrBtn').hidden = true; paid(); }
function gwStop(m) { clearInterval(gw.timers[m]); delete gw.timers[m]; }
function gwReset() {
  for (const m of ['upi', 'card']) {
    const it = gw[m]; gwStop(m);
    if (it && it.status === 'pending') api(`/payments/intents/${it.id}/cancel`, { method: 'POST', silent: true }).catch(() => {});
    if (it && it.status === 'success' && !it.used) toast(`Payment of ${money(it.amount)} was received but not billed. See Online Payments.`, 'info');
    gw[m] = null; $(INPUT[m]).readOnly = false; $(PANEL[m]).innerHTML = '';
  }
}
function gwDraw(m) {
  const it = gw[m], el = $(PANEL[m]), name = m === 'upi' ? 'UPI' : 'Card'; if (!it) return (el.innerHTML = '');
  if (it.status === 'success') el.innerHTML = `<div class="alert alert-success py-2 mb-0"><div class="fw-semibold"><i class="bi bi-check-circle-fill"></i> ${name} payment received: ${money(it.amount)}</div><div class="small">Payer: ${esc(it.payer || '-')}<br>Transaction ID: ${esc(it.provider_payment_id)}<br>Time: ${esc(String(it.paid_at || '').slice(11, 19))}</div></div>`;
  else if (it.status === 'pending') el.innerHTML = `<div class="border rounded p-2 text-center">${it.qr_image ? `<img src="${esc(it.qr_image)}" width="190" alt="QR"><div class="small text-muted">Scan with any UPI app</div>` : '<div class="my-2"><i class="bi bi-credit-card fs-3"></i><div class="small">Swipe or tap the card on the machine</div></div>'}<div class="fw-semibold">${money(it.amount)}</div><div class="small text-muted">Waiting for payment… <span data-left="${m}">${MIN(it.left)}</span></div><button class="btn btn-sm btn-outline-danger mt-1" data-gwc="${m}">Cancel request</button>${gw.simulate && ['admin', 'manager'].includes(Auth.user.role) ? ` <button class="btn btn-sm btn-outline-secondary mt-1" data-gws="${m}">Simulate payment (demo)</button>` : ''}</div>`;
  else el.innerHTML = `<div class="alert alert-warning py-2 mb-0">${it.status === 'expired' ? 'The payment request timed out.' : 'The payment request was cancelled.'} <a href="#" data-gwr="${m}">Request again</a></div>`;
  const img = el.querySelector('img'); if (img) img.addEventListener('error', () => img.replaceWith(Object.assign(document.createElement('a'), { href: it.qr_image, target: '_blank', rel: 'noopener', textContent: 'Open the QR code' })));   // a short link that is a web page instead of a picture
}
async function gwRequest(m) {
  const inp = $(INPUT[m]); if (!cart.length) return toast('Add items first', 'error'); if (verified(m)) return toast('This payment is already received', 'error');
  if (gw[m] && gw[m].status === 'pending') await api(`/payments/intents/${gw[m].id}/cancel`, { method: 'POST', silent: true }).catch(() => {});
  let amt = Number(inp.value);
  if (!(amt > 0)) { const other = ['pcash', 'pupi', 'pcard'].filter(i => i !== inp.id).reduce((s, i) => s + (Number($(i).value) || 0), 0); amt = round2(totals().grand - other); inp.value = amt > 0 ? amt : ''; }
  if (!(amt > 0)) return toast('Enter the amount to collect', 'error');
  gwStop(m); const r = await api('/payments/intents', { method: 'POST', body: { amount: amt, method: m }, spinner: true });
  gw[m] = { ...r.data, left: r.data.seconds_left, tick: 0 }; inp.readOnly = true; gwDraw(m); paid(); gw.timers[m] = setInterval(() => gwTick(m), 1000);
}
async function gwTick(m) {
  const it = gw[m]; if (!it || it.status !== 'pending') return gwStop(m);
  it.left = Math.max(it.left - 1, 0); it.tick++; const span = document.querySelector(`[data-left="${m}"]`); if (span) span.textContent = MIN(it.left);
  if (it.tick % 2) return;                                        // ask the server every 2 seconds
  let r; try { r = (await api(`/payments/intents/${it.id}`, { silent: true })).data; } catch { return; }
  if (!gw[m] || gw[m].id !== it.id || r.status === 'pending') return; gw[m] = { ...it, ...r }; gwStop(m); gwDraw(m);
  $(INPUT[m]).readOnly = r.status === 'success'; if (r.status === 'success') toast(`${m.toUpperCase()} payment received: ${money(r.amount)}`, 'success'); paid();
}
$('reqUpi').onclick = () => gwRequest('upi'); $('reqCard').onclick = () => gwRequest('card');
$('gwBox').onclick = async e => {
  const c = e.target.closest('[data-gwc]'), s = e.target.closest('[data-gws]'), r = e.target.closest('[data-gwr]');
  if (c) { const m = c.dataset.gwc, it = gw[m]; gwStop(m); await api(`/payments/intents/${it.id}/cancel`, { method: 'POST', silent: true }).catch(() => {}); gw[m] = { ...it, status: 'cancelled' }; $(INPUT[m]).readOnly = false; gwDraw(m); }
  if (s) { const m = s.dataset.gws; await api(`/payments/intents/${gw[m].id}/simulate`, { method: 'POST' }); gw[m].tick = 1; gwTick(m); }
  if (r) { e.preventDefault(); gwRequest(r.dataset.gwr); }
};
loadCfg();

$('gwUse').onclick = async () => {         // a payment that arrived without a request on this screen (for example a card swiped first) can be attached to the bill
  const day = new Date().toLocaleDateString('en-CA'), r = (await api(`/payments/transactions?status=success&unlinked=1&from=${day}&to=${day}`)).data.filter(x => ['upi', 'card'].includes(x.method));
  if (!r.length) return toast('No unbilled payments received today', 'info');
  formModal({ title: 'Use a received payment', fields: [{ key: 'id', label: 'Received payment', type: 'select', required: true, col: 'col-12', options: r.map(x => ({ v: x.id, l: `${money(x.amount)} • ${x.method.toUpperCase()} • ${x.payer || '-'} • ${String(x.paid_at || x.created_at).slice(11, 16)}` })) }],
    onSubmit: async d => { const x = r.find(i => i.id == d.id), m = x.method;
      if (gw[m] && gw[m].status === 'pending') await api(`/payments/intents/${gw[m].id}/cancel`, { method: 'POST', silent: true }).catch(() => {});
      gwStop(m); gw[m] = { ...x, status: 'success' }; $(INPUT[m]).value = x.amount; $(INPUT[m]).readOnly = true; gwDraw(m); paid(); } });
};
