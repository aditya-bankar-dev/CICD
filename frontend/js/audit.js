Auth.require(['admin']); Layout.init('audit', 'Audit Log');
let offset = 0; const PAGE = 100;
async function load(reset) {
  if (reset) { offset = 0; $('rows').innerHTML = ''; }
  const p = new URLSearchParams({ limit: PAGE, offset }); for (const [k, id] of [['from', 'from'], ['to', 'to'], ['action', 'act'], ['entity', 'ent']]) if ($(id).value.trim()) p.set(k, $(id).value.trim());
  const r = await api('/audit?' + p);
  $('rows').insertAdjacentHTML('beforeend', r.data.map(a => { const det = a.details && Object.keys(a.details).length ? JSON.stringify(a.details) : '';
    return `<tr><td class="small text-nowrap">${esc(String(a.created_at).slice(0, 19))}</td><td>${esc(a.user_name || '-')}</td><td><span class="badge text-bg-secondary">${esc(a.action)}</span></td><td>${esc(a.entity || '')}${a.entity_id ? ' #' + a.entity_id : ''}</td><td class="small text-muted" title="${esc(det)}">${esc(det.slice(0, 70))}</td><td class="small">${esc(a.ip_address || '')}</td></tr>`; }).join('') || (offset ? '' : '<tr><td colspan="6" class="text-center text-muted py-3">No records</td></tr>'));
  offset += r.data.length; $('cnt').textContent = `${Math.min(offset, r.total)} / ${r.total}`; $('more').hidden = offset >= r.total;
}
(async () => { (await api('/audit/actions')).data.forEach(a => $('act').insertAdjacentHTML('beforeend', `<option value="${esc(a)}">${esc(a)}</option>`)); load(true); })();
['from', 'to', 'act'].forEach(i => ($(i).onchange = () => load(true))); $('ent').oninput = debounce(() => load(true)); $('more').onclick = () => load(false);
