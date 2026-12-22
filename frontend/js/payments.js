Auth.require(['admin', 'manager', 'cashier']); Layout.init('payments', 'Online Payments');
$('from').value = $('to').value = new Date().toLocaleDateString('en-CA');
const SB = { success: 'success', pending: 'warning', expired: 'secondary', cancelled: 'secondary', failed: 'danger' }; let rows = [], known = null, busy = false;
async function load() {
  if (busy) return; busy = true;
  try {
    const p = new URLSearchParams({ from: $('from').value, to: $('to').value }); for (const [k, id] of [['status', 'st'], ['method', 'mt'], ['q', 'q']]) if ($(id).value.trim()) p.set(k, $(id).value.trim()); if ($('unl').checked) p.set('unlinked', 1);
    rows = (await api('/payments/transactions?' + p, { silent: true })).data;
    const fresh = new Set(); if (known) rows.filter(r => r.status === 'success' && !known.has(r.id)).forEach(r => { fresh.add(r.id); toast(`New ${r.method} payment received: ${money(r.amount)}`, 'success'); });
    known = new Set(rows.filter(r => r.status === 'success').map(r => r.id)); draw(fresh);
  } catch {} finally { busy = false; }
}
function draw(fresh = new Set()) {
  const ok = rows.filter(r => r.status === 'success'), sum = m => ok.filter(r => r.method === m).reduce((s, r) => s + Number(r.amount), 0), nb = ok.filter(r => !r.sale_id);
  $('sum').innerHTML = [['Received (UPI)', money(sum('upi')), 'bi-qr-code', ''], ['Received (card)', money(sum('card')), 'bi-credit-card', ''], ['Payments', ok.length, 'bi-receipt', ''], ['Not linked to a bill', `${nb.length} • ${money(nb.reduce((s, r) => s + Number(r.amount), 0))}`, 'bi-exclamation-triangle', nb.length ? 'text-danger' : '']]
    .map(([l, v, i, c]) => `<div class="col-6 col-xl-3"><div class="cardx stat"><div class="ic"><i class="bi ${i}"></i></div><div><div class="lb">${l}</div><div class="vl ${c}">${v}</div></div></div></div>`).join('');
  $('rows').innerHTML = rows.map(r => `<tr data-id="${r.id}" class="${fresh.has(r.id) ? 'flash' : ''}"><td class="small text-nowrap">${esc(String(r.created_at).slice(0, 19))}</td><td>${esc(r.intent_ref)}</td><td class="text-uppercase">${esc(r.method)}</td><td class="text-end fw-semibold">${money(r.amount)}</td>
    <td><span class="badge text-bg-${SB[r.status] || 'secondary'}">${esc(r.status)}</span></td><td>${esc(r.payer || '-')}</td><td class="small">${esc(r.provider_payment_id || '-')}</td>
    <td>${r.invoice_no ? esc(r.invoice_no) : r.status === 'success' ? '<span class="badge text-bg-danger">Not billed</span>' : '-'}</td><td class="small">${esc(r.created_by_name || '-')}</td></tr>`).join('') || '<tr><td colspan="9" class="text-center text-muted py-4">No payments in this period</td></tr>';
}
$('rows').onclick = e => {
  const tr = e.target.closest('tr[data-id]'); if (!tr) return; const r = rows.find(x => x.id == tr.dataset.id);
  $('dt').textContent = `${r.intent_ref} • ${money(r.amount)}`;
  $('db').innerHTML = [['Status', r.status], ['Method', r.method], ['Payer', r.payer], ['Transaction ID', r.provider_payment_id], ['Gateway', r.provider], ['Requested', r.created_at], ['Paid at', r.paid_at], ['Bill', r.invoice_no || (r.status === 'success' ? 'Not billed' : '-')], ['By', r.created_by_name]].map(([k, v]) => `<div class="d-flex justify-content-between border-bottom py-1"><span class="text-muted">${k}</span><span class="text-end">${esc(v || '-')}</span></div>`).join('');
  new bootstrap.Modal($('dm')).show();
};
['from', 'to', 'st', 'mt', 'unl'].forEach(i => ($(i).onchange = () => { known = null; load(); })); $('q').oninput = debounce(() => { known = null; load(); });
load(); setInterval(() => { if ($('live').checked && !document.hidden) load(); }, 4000);
