Auth.require(['admin', 'manager', 'cashier']); Layout.init('cash', 'Cash Drawer');
const d = new Date(); $('from').value = new Date(d.getFullYear(), d.getMonth(), 1).toLocaleDateString('en-CA'); $('to').value = d.toLocaleDateString('en-CA');
const diffBadge = x => (x === null || x === undefined ? '-' : Math.abs(x) < 0.005 ? '<span class="badge text-bg-success">Balanced</span>' : x < 0 ? `<span class="badge text-bg-danger">Short ${money(-x)}</span>` : `<span class="badge text-bg-warning">Excess ${money(x)}</span>`);
async function mine(result) {
  const { session: s } = await api('/cash-sessions/current');
  let h = '<h6>My cash drawer</h6>';
  if (result) h += `<div class="alert alert-${Math.abs(result.difference) < 0.005 ? 'success' : 'warning'} py-2"><div class="fw-semibold">Drawer closed</div><div class="small">Opening ${money(result.opening_cash)} • Cash sales ${money(result.cash_sales)} • Cash refunds ${money(result.cash_refunds)}</div><div class="small">Expected ${money(result.expected)} • Counted ${money(result.counted)}</div><div class="mt-1">${diffBadge(result.difference)}</div></div>`;
  if (!s) h += '<p class="text-muted small">Drawer is closed. Count the cash you start the day with and open the drawer.</p><label class="form-label small mb-1">Opening cash (₹)</label><input id="oc" type="number" min="0" step="0.01" class="form-control mb-2"><button class="btn btn-green w-100" id="open">Open drawer</button>';
  else h += `<p class="small text-muted mb-2">Open since ${esc(String(s.opened_at).slice(0, 16))} • Opening cash ${money(s.opening_cash)}</p><p class="small text-muted">At closing time count all the cash in the drawer and enter it. The expected amount is shown after you close.</p><label class="form-label small mb-1">Cash counted (₹)</label><input id="cc" type="number" min="0" step="0.01" class="form-control mb-2"><label class="form-label small mb-1">Note</label><input id="cn" class="form-control mb-2" maxlength="200"><button class="btn btn-green w-100" id="close">Close drawer</button>`;
  $('mine').innerHTML = h;
  if ($('open')) $('open').onclick = async () => { const v = $('oc').value; if (v === '' || Number(v) < 0) return toast('Enter the opening cash amount', 'error'); await api('/cash-sessions/open', { method: 'POST', body: { opening_cash: v } }); toast('Drawer opened', 'success'); mine(); loadHistory(); };
  if ($('close')) $('close').onclick = async () => { const v = $('cc').value; if (v === '' || Number(v) < 0) return toast('Enter the cash counted in the drawer', 'error'); if (!confirm('Close the drawer now?')) return;
    const r = await api('/cash-sessions/close', { method: 'POST', spinner: true, body: { closing_cash: v, note: $('cn').value } }); mine(r); loadHistory(); };
}
async function loadHistory() {
  const r = await api(`/cash-sessions?from=${$('from').value}&to=${$('to').value}`);
  $('rows').innerHTML = r.data.map(x => `<tr><td>${esc(x.cashier_name)}</td><td class="small">${esc(String(x.opened_at).slice(0, 16))}</td><td class="small">${x.status === 'open' ? '<span class="badge text-bg-primary">Open</span>' : esc(String(x.closed_at).slice(0, 16))}</td><td class="text-end">${money(x.opening_cash)}</td><td class="text-end">${x.status === 'open' ? '-' : money(x.expected_cash)}</td><td class="text-end">${x.status === 'open' ? '-' : money(x.closing_cash)}</td><td class="text-end" title="${esc(x.note || '')}">${x.status === 'open' ? '-' : diffBadge(x.difference)}</td></tr>`).join('') || '<tr><td colspan="7" class="text-center text-muted py-3">No drawer history</td></tr>';
}
['from', 'to'].forEach(i => ($(i).onchange = loadHistory)); mine(); loadHistory();
