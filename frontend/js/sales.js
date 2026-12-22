Auth.require(['admin', 'manager', 'cashier']); Layout.init('sales', 'Sales & Returns');
const canReturn = ['admin', 'manager'].includes(Auth.user.role); let cur = null; const dm = new bootstrap.Modal($('detm')), rm = new bootstrap.Modal($('retm'));
$('from').value = $('to').value = new Date().toLocaleDateString('en-CA');
const SB = { completed: 'success', refunded: 'secondary', cancelled: 'danger' };
async function load() {
  const p = new URLSearchParams({ from: $('from').value, to: $('to').value }); if ($('q').value.trim()) p.set('q', $('q').value.trim());
  const r = await api('/sales?' + p);
  $('rows').innerHTML = r.data.map(s => `<tr data-id="${s.id}"><td><b>${esc(s.invoice_no)}</b></td><td>${esc(String(s.created_at).slice(0, 16))}</td><td>${esc(s.customer_name || '-')}</td><td>${esc(s.cashier_name)}</td><td class="text-end">${money(s.grand_total)}</td><td><span class="badge text-bg-${SB[s.status] || 'secondary'}">${esc(s.status)}</span></td></tr>`).join('') || '<tr><td colspan="6" class="text-center text-muted py-4">No bills found</td></tr>';
}
async function view(id) {
  cur = (await api('/sales/' + id)).data; const s = cur;
  $('dt').textContent = s.invoice_no; $('dinfo').textContent = `${String(s.created_at).slice(0, 16)} • ${s.cashier_name}${s.customer_name ? ' • ' + s.customer_name : ''} • ${s.status}`;
  $('ditems').innerHTML = s.items.map(i => `<tr><td>${esc(i.name)}</td><td class="text-end">${i.quantity}</td><td class="text-end">${money(i.unit_price)}</td><td class="text-end">${money(i.line_total)}</td><td class="text-end ${i.returned > 0 ? 'text-danger' : ''}">${i.returned || '-'}</td></tr>`).join('');
  $('dsub').textContent = money(s.subtotal); $('ddis').textContent = '-' + money(s.discount_amount); $('dtot').textContent = money(s.grand_total);
  $('dpay').textContent = s.payments.map(p => `${p.method} ${money(p.amount)}`).join('  |  ');
  $('dret').innerHTML = s.returns.length ? '<h6 class="mb-1">Returns</h6>' + s.returns.map(r => `<div class="small">${esc(r.return_no)} • ${esc(String(r.created_at).slice(0, 16))} • ${money(r.refund_amount)} • ${esc(r.refund_method)}${r.reason ? ' • ' + esc(r.reason) : ''}</div>`).join('') : '';
  $('bR').hidden = !canReturn || s.items.every(i => i.quantity - i.returned <= 0); dm.show();
}
const ratio = () => (cur.subtotal > 0 ? cur.grand_total / cur.subtotal : 1);
function preview() { let t = 0; document.querySelectorAll('#ritems input[data-q]').forEach(i => { const it = cur.items.find(x => x.id == i.dataset.q); t += (Number(i.value) || 0) * it.unit_price; }); $('rref').textContent = money(round2(t * ratio())); }
$('bR').onclick = () => {
  $('ritems').innerHTML = cur.items.filter(i => i.quantity - i.returned > 0).map(i => `<tr><td>${esc(i.name)}</td><td class="text-end">${i.quantity}</td><td class="text-end">${i.returned || 0}</td>
    <td><input type="number" min="0" max="${round2(i.quantity - i.returned)}" step="any" class="form-control form-control-sm" data-q="${i.id}" value="0"></td><td><input type="checkbox" class="form-check-input" data-r="${i.id}" checked></td></tr>`).join('');
  $('rreason').value = ''; $('rmeth').value = 'cash'; preview(); dm.hide(); rm.show();
};
$('ritems').oninput = preview;
$('rgo').onclick = async () => {
  const items = [...document.querySelectorAll('#ritems input[data-q]')].map(i => ({ sale_item_id: Number(i.dataset.q), quantity: Number(i.value) || 0, restock: document.querySelector(`[data-r="${i.dataset.q}"]`).checked })).filter(x => x.quantity > 0);
  if (!items.length) return toast('Select at least one item to return', 'error');
  for (const x of items) { const it = cur.items.find(i => i.id === x.sale_item_id); if (x.quantity > round2(it.quantity - it.returned)) return toast('Cannot return more than was sold', 'error'); }
  const r = await api(`/sales/${cur.id}/return`, { method: 'POST', spinner: true, body: { items, reason: $('rreason').value.trim(), refund_method: $('rmeth').value } });
  toast(`Return ${r.return_no}: refund ${money(r.refund_amount)}`, 'success'); rm.hide(); load();
};
$('bT').onclick = () => openPdf(`/sales/${cur.id}/pdf?format=thermal`); $('bA').onclick = () => openPdf(`/sales/${cur.id}/pdf?format=a4`);
$('rows').onclick = e => { const tr = e.target.closest('tr[data-id]'); if (tr) view(tr.dataset.id); };
['from', 'to'].forEach(i => ($(i).onchange = load)); $('q').oninput = debounce(load); load();
