/* Dashboard for the Real Estate WhatsApp AI Agent */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = ts => {
  if (!ts) return '';
  const d = new Date(ts), now = new Date();
  return d.toDateString() === now.toDateString()
    ? d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
};

async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || 'GET',
    headers: opts.body ? { 'Content-Type': 'application/json' } : {},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

function toast(msg, err) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false;
  clearTimeout(t._h); t._h = setTimeout(() => (t.hidden = true), 3200);
}
const guard = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message, true); } };

const STAGES = [
  ['greeting', 'Greeting', 'Welcome & intro'],
  ['qualifying', 'Qualifying', 'Budget, area, bedrooms'],
  ['recommending', 'Recommending', 'Matching properties'],
  ['visit_booking', 'Site Visit', 'Date & time booked'],
  ['negotiation', 'Negotiation', 'Price talks'],
  ['handover', 'Handover', 'Needs you'],
  ['closed', 'Closed', 'Done / not interested'],
];
const stageName = s => (STAGES.find(x => x[0] === s) || [s, s || '—'])[1];
const ACT_ICON = { new_chat: '🆕', ai_reply: '🤖', lead_updated: '📝', stage: '➡️', lead_status: '🏷️', hot_lead: '🔥', visit: '📅', handover: '🙋', property_sent: '🏠', paused: '⏸️', resumed: '▶️', error: '⚠️', system: '⚙️', settings: '🛠️' };
const statusBadge = s => `<span class="badge ${esc(String(s || 'New').split(' ')[0])}">${esc(s || 'New')}</span>`;

const state = { view: 'dashboard', wa: {}, chats: [], currentChat: null, properties: [], settings: null };

// ---------------- navigation ----------------
function show(view) {
  state.view = view;
  $$('#nav a').forEach(a => a.classList.toggle('active', a.dataset.view === view));
  $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + view));
  location.hash = view;
  ({ dashboard: loadDashboard, chats: loadChats, leads: loadLeads, properties: loadProperties, visits: loadVisits, settings: loadSettings, connect: renderWa, test: () => {} }[view] || (() => {}))();
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-view],[data-goto]');
  if (a) { e.preventDefault(); show(a.dataset.view || a.dataset.goto); }
});

// ---------------- WhatsApp status ----------------
const WA_TEXT = {
  starting: ['wait', 'Starting WhatsApp…'], loading: ['wait', 'Loading chats…'], qr: ['wait', 'Waiting for QR scan'],
  authenticated: ['wait', 'Logging in…'], ready: ['ok', 'Connected'], disconnected: ['bad', 'Disconnected'],
  auth_failure: ['bad', 'Login failed'], error: ['bad', 'Error'], logged_out: ['bad', 'Logged out – link again'],
};
function renderWa() {
  const w = state.wa || {};
  const [cls, txt] = WA_TEXT[w.status] || ['wait', w.status || '…'];
  $('#waStatusMini').innerHTML = `<span class="dot ${cls}"></span><span>${esc(txt)}${w.me ? ' · +' + esc(w.me) : ''}</span>`;
  const box = $('#qrBox');
  if (w.status === 'qr' && w.qr) box.innerHTML = `<img src="${w.qr}" alt="QR code"/><p><b>Scan with WhatsApp → Linked devices</b></p><p class="muted small">QR refreshes automatically</p>`;
  else if (w.status === 'ready') box.innerHTML = `<div class="big">✅</div><h2>WhatsApp connected</h2><p>Number: <b>+${esc(w.me || '')}</b></p><p class="muted">Your AI agent is live and replying to new messages.</p>`;
  else if (['disconnected', 'auth_failure', 'error', 'logged_out'].includes(w.status)) box.innerHTML = `<div class="big">⚠️</div><h2>${esc(txt)}</h2><p class="muted small">${esc(w.error || '')}</p><p>Click <b>Restart connection</b>. If it keeps failing, click <b>Logout</b> and scan again.</p>`;
  else box.innerHTML = `<div class="spinner"></div><p>${esc(txt)}</p>`;
  $('#bannerWa').hidden = w.status === 'ready';
  $('#pairBox').hidden = w.status !== 'qr';
  if (w.pairingCode) { $('#pairCode').textContent = w.pairingCode; $('#pairCode').hidden = false; $('#pairHelp').hidden = false; }
  else if (w.status !== 'qr') { $('#pairCode').hidden = true; $('#pairHelp').hidden = true; }
}
$('#btnPair').onclick = guard(async () => {
  const phone = $('#pairPhone').value.trim();
  $('#btnPair').disabled = true;
  try {
    const r = await api('/api/whatsapp/pair', { method: 'POST', body: { phone } });
    $('#pairCode').textContent = r.code; $('#pairCode').hidden = false; $('#pairHelp').hidden = false;
  } finally { $('#btnPair').disabled = false; }
});
$('#btnRestart').onclick = guard(async () => { await api('/api/whatsapp/restart', { method: 'POST' }); toast('Restarting WhatsApp…'); });
$('#btnLogout').onclick = guard(async () => {
  if (!confirm('Logout this WhatsApp number from the agent? You will need to scan the QR again.')) return;
  await api('/api/whatsapp/logout', { method: 'POST' }); toast('Logged out. New QR coming…');
});

$('#aiToggle').onchange = guard(async e => {
  await api('/api/settings/ai-toggle', { method: 'POST', body: { enabled: e.target.checked } });
  toast(e.target.checked ? 'AI agent is ON' : 'AI agent is OFF — no automatic replies');
});

// ---------------- dashboard ----------------
async function loadDashboard() {
  const s = await api('/api/state');
  state.wa = s.wa; renderWa();
  $('#aiToggle').checked = s.aiEnabled;
  $('#brandName').textContent = s.businessName || 'Real Estate Agent';
  document.title = (s.businessName ? s.businessName + ' – ' : '') + 'WhatsApp AI Agent';
  $('#brandLogo').innerHTML = s.logoUrl ? `<img src="${esc(s.logoUrl)}" alt="">` : '🏠';
  if (!s.setupDone && !setupSkipped && $('#setupModal').hidden) openSetup();
  $('#bannerKey').hidden = s.hasApiKey;
  const st = s.stats;
  const cards = [
    ['💬', st.chats, 'Total conversations'], ['🆕', st.newChatsToday, 'New chats today'], ['📥', st.messagesToday, 'Messages received today'],
    ['🤖', st.aiRepliesToday, 'AI replies today'], ['🎯', st.leads, 'Leads captured'], ['🔥', st.hot, 'Hot leads'],
    ['📅', st.visitsUpcoming, 'Upcoming site visits'], ['⏸️', st.paused, 'Chats with AI paused'], ['🏢', st.properties, 'Active properties'],
  ];
  $('#stats').innerHTML = cards.map(([i, n, l]) => `<div class="stat"><div class="num">${i} ${n}</div><div class="lbl">${l}</div></div>`).join('');
  $('#pipeline').innerHTML = STAGES.map(([k, t, d]) => `<div class="stage"><div class="n">${s.stageCounts[k] || 0}</div><div class="t">${t}</div><div class="d">${d}</div></div>`).join('');
  const act = await api('/api/activity');
  $('#activityList').innerHTML = act.length ? act.slice(0, 60).map(activityItem).join('') : '<li class="muted">No activity yet. Connect WhatsApp and send a test message from another phone.</li>';
  const chats = await api('/api/chats');
  state.chats = chats; updateUnread();
  $('#recentChats').innerHTML = chats.slice(0, 8).map(c => `<li data-chat="${esc(c.id)}"><span><b>${esc(c.name)}</b><br><span class="muted small">${esc(c.lastText)}</span></span><span>${statusBadge(c.leadStatus)}<br><span class="muted small">${fmtTime(c.lastMessageAt)}</span></span></li>`).join('') || '<li class="muted">No conversations yet.</li>';
}
const activityItem = a => `<li><span class="ic">${ACT_ICON[a.type] || '•'}</span><span class="tx">${a.name ? `<b>${esc(a.name)}</b> · ` : ''}${esc(a.text)}</span><span class="tm">${fmtTime(a.ts)}</span></li>`;
document.addEventListener('click', e => {
  const li = e.target.closest('[data-chat]');
  if (li) { show('chats'); openChat(li.dataset.chat); }
});

function updateUnread() {
  const n = state.chats.reduce((s, c) => s + (c.unread || 0), 0);
  $('#unreadPill').hidden = !n; $('#unreadPill').textContent = n;
}

// ---------------- first-time setup ----------------
let setupSkipped = false;
async function openSetup() {
  const cur = await api('/api/settings');
  const f = $('#setupForm');
  for (const el of f.elements) if (el.name && el.name !== 'apiKey' && cur[el.name] !== undefined && cur[el.name] !== '') el.value = cur[el.name];
  $('#setupModal').hidden = false;
}
$('#setupLater').onclick = () => { setupSkipped = true; $('#setupModal').hidden = true; };
$('#setupForm').onsubmit = guard(async e => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData($('#setupForm')).entries());
  body.ownerPhone = String(body.ownerPhone || '').replace(/\D/g, '');
  if (!body.agentName) delete body.agentName;
  if (!body.officeHours) delete body.officeHours;
  body.setupDone = true;
  await api('/api/settings', { method: 'PUT', body });
  $('#setupModal').hidden = true;
  toast('Setup saved ✓ Now add your properties');
  show('properties');
});

// ---------------- conversations ----------------
async function loadChats() {
  state.chats = await api('/api/chats');
  renderChatList(); updateUnread();
  if (state.currentChat) openChat(state.currentChat.id, true);
}
function renderChatList() {
  const q = $('#chatSearch').value.trim().toLowerCase();
  const list = state.chats.filter(c => !q || c.name.toLowerCase().includes(q) || String(c.phone).includes(q));
  $('#chatList').innerHTML = list.map(c => `
    <li data-open="${esc(c.id)}" class="${state.currentChat && state.currentChat.id === c.id ? 'active' : ''}">
      <div class="cl-top"><span class="cl-name">${esc(c.name)}</span><span class="cl-time">${fmtTime(c.lastMessageAt)}</span></div>
      <div class="cl-last">${c.lastFrom === 'ai' ? '🤖 ' : c.lastFrom === 'owner' ? '👤 ' : ''}${esc(c.lastText)}</div>
      <div class="cl-top"><span>${statusBadge(c.leadStatus)} <span class="badge stage-b">${esc(stageName(c.stage))}</span> ${c.aiPaused ? '<span class="badge paused">AI paused</span>' : ''}</span>${c.unread ? `<span class="unread">${c.unread}</span>` : ''}</div>
    </li>`).join('') || '<li class="muted">No conversations yet.</li>';
}
$('#chatSearch').oninput = renderChatList;
$('#chatList').onclick = e => { const li = e.target.closest('[data-open]'); if (li) openChat(li.dataset.open); };

async function openChat(id, keepScroll) {
  const c = await api('/api/chats/' + encodeURIComponent(id));
  state.currentChat = c;
  const sc = state.chats.find(x => x.id === id); if (sc) sc.unread = 0;
  renderChatList(); updateUnread();
  const col = $('#chatCol');
  const thread = col.querySelector('.thread');
  const atBottom = !thread || thread.scrollHeight - thread.scrollTop - thread.clientHeight < 60;
  col.innerHTML = `
    <div class="chat-head">
      <div class="who"><b>${esc(c.name)}</b><span class="muted small">+${esc(c.phone)}</span></div>
      <label class="switch-row" style="color:inherit;gap:8px">AI for this chat
        <span class="switch"><input type="checkbox" id="chatAi" ${c.aiPaused ? '' : 'checked'} /><span class="slider"></span></span>
      </label>
    </div>
    <div class="thread">${c.messages.map(bubble).join('')}</div>
    <form class="composer" id="replyForm"><input id="replyInput" placeholder="Type a reply as yourself… (AI pauses for this chat if that setting is on)" autocomplete="off" /><button class="btn primary">Send</button></form>`;
  const th = col.querySelector('.thread');
  if (!keepScroll || atBottom) th.scrollTop = th.scrollHeight;
  $('#chatAi').onchange = guard(async e => {
    const enabled = e.target.checked;
    const replyNow = enabled && c.messages.length && c.messages[c.messages.length - 1].from === 'customer' && confirm('Let the AI answer the last customer message now?');
    await api(`/api/chats/${encodeURIComponent(c.id)}/ai`, { method: 'POST', body: { enabled, replyNow } });
    toast(enabled ? 'AI resumed for this chat' : 'AI paused — you handle this chat');
    loadChats();
  });
  $('#replyForm').onsubmit = guard(async e => {
    e.preventDefault();
    const text = $('#replyInput').value.trim(); if (!text) return;
    $('#replyInput').value = '';
    await api(`/api/chats/${encodeURIComponent(c.id)}/send`, { method: 'POST', body: { text } });
  });
  renderLeadPanel(c);
}
function bubble(m) {
  const who = m.from === 'ai' ? '🤖 AI' : m.from === 'owner' ? '👤 You' + (m.via === 'phone' ? ' (phone)' : '') : '';
  return `<div class="bubble ${m.from}">${m.image ? `<img src="${esc(m.image)}" alt=""/>` : ''}${esc(m.text)}<div class="meta">${who} ${fmtTime(m.ts)}</div></div>`;
}

async function renderLeadPanel(c) {
  const l = c.lead || {};
  const col = $('#leadCol'); col.hidden = false;
  const idx = STAGES.findIndex(s => s[0] === c.stage);
  const acts = await api('/api/activity?chatId=' + encodeURIComponent(c.id));
  col.innerHTML = `
    <h3 style="margin-top:0">Workflow stage</h3>
    <ul class="vstages">${STAGES.map(([k, t], i) => `<li class="${i < idx ? 'done' : i === idx ? 'current' : ''}">${t}</li>`).join('')}</ul>
    <select id="stageSel" style="margin-top:6px">${STAGES.map(([k, t]) => `<option value="${k}" ${k === c.stage ? 'selected' : ''}>Set stage: ${t}</option>`).join('')}</select>
    <h3>Lead</h3>
    <div>${statusBadge(l.status)} <span class="muted small">Score ${l.score || 0}/100</span></div>
    <div class="score"><div style="width:${l.score || 0}%"></div></div>
    ${l.summary ? `<p class="small">${esc(l.summary)}</p>` : ''}
    <div class="kv" style="margin-top:8px">
      <span>Name</span><span>${esc(l.name || '—')}</span>
      <span>Purpose</span><span>${esc(l.purpose || '—')}</span>
      <span>Type</span><span>${esc(l.propertyType || '—')}</span>
      <span>Location</span><span>${esc(l.location || '—')}</span>
      <span>Budget</span><span>${esc(l.budget || '—')}</span>
      <span>Bedrooms</span><span>${esc(l.bhk || '—')}</span>
      <span>Timeline</span><span>${esc(l.timeline || '—')}</span>
    </div>
    <h3>Status & notes</h3>
    <select id="leadStatusSel">${['New', 'Hot', 'Warm', 'Cold', 'Visit Booked', 'Closed', 'Lost'].map(s => `<option ${s === l.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
    <textarea id="leadNotes" rows="3" style="margin-top:6px" placeholder="Your private notes">${esc(l.notes || '')}</textarea>
    <button class="btn sm" id="saveLead" style="margin-top:6px">Save</button>
    ${c.visits && c.visits.length ? `<h3>Site visits</h3>${c.visits.map(v => `<div class="small">📅 ${esc(v.date)} ${esc(v.time)} – ${esc(v.propertyTitle || '')} ${statusBadge(v.status)}</div>`).join('')}` : ''}
    <h3>Agent activity</h3>
    <ul class="activity" style="max-height:260px">${acts.map(activityItem).join('') || '<li class="muted small">Nothing yet</li>'}</ul>`;
  $('#stageSel').onchange = guard(async e => { await api('/api/chats/' + encodeURIComponent(c.id), { method: 'PUT', body: { stage: e.target.value } }); toast('Stage updated'); });
  $('#saveLead').onclick = guard(async () => {
    await api('/api/leads/' + encodeURIComponent(c.id), { method: 'PUT', body: { status: $('#leadStatusSel').value, notes: $('#leadNotes').value } });
    toast('Lead saved');
  });
}

// ---------------- leads ----------------
async function loadLeads() {
  const leads = await api('/api/leads');
  const f = $('#leadFilter').value;
  const rows = leads.filter(l => !f || l.status === f);
  $('#leadsTable').innerHTML = `<thead><tr><th>Name</th><th>Phone</th><th>Status</th><th>Score</th><th>Requirement</th><th>Budget</th><th>Stage</th><th>Notes</th><th>Updated</th><th></th></tr></thead><tbody>` +
    (rows.map(l => `<tr>
      <td><b>${esc(l.name || l.chatName || '—')}</b></td>
      <td>+${esc(l.phone)}</td>
      <td><select data-lead="${esc(l.id)}" data-field="status">${['New', 'Hot', 'Warm', 'Cold', 'Visit Booked', 'Closed', 'Lost'].map(s => `<option ${s === l.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
      <td>${l.score || 0}</td>
      <td class="small">${esc([l.purpose, l.propertyType, l.bhk && l.bhk + ' BR', l.location, l.timeline].filter(Boolean).join(' · ') || l.summary || '—')}</td>
      <td>${esc(l.budget || '—')}</td>
      <td><span class="badge stage-b">${esc(stageName(l.stage))}</span></td>
      <td><input data-lead="${esc(l.id)}" data-field="notes" value="${esc(l.notes || '')}" placeholder="Add note"/></td>
      <td class="small muted">${fmtTime(l.updatedAt)}</td>
      <td><button class="btn sm" data-chat="${esc(l.id)}">Open chat</button></td>
    </tr>`).join('') || '<tr><td colspan="10" class="muted">No leads yet.</td></tr>') + '</tbody>';
}
$('#leadFilter').onchange = loadLeads;
$('#leadsTable').addEventListener('change', guard(async e => {
  const el = e.target.closest('[data-lead]'); if (!el) return;
  await api('/api/leads/' + encodeURIComponent(el.dataset.lead), { method: 'PUT', body: { [el.dataset.field]: el.value } });
  toast('Lead updated');
}));

// ---------------- properties ----------------
async function loadProperties() {
  state.properties = await api('/api/properties');
  $('#propGrid').innerHTML = state.properties.map(p => `
    <div class="prop ${p.status === 'Sold' ? 'sold' : ''}">
      <div class="img" ${p.imageUrl ? `style="background-image:url('${esc(p.imageUrl)}')"` : ''}>${p.imageUrl ? '' : '🏠'}</div>
      <div class="body">
        <div class="title">${esc(p.title)}</div>
        <div class="muted small">📍 ${esc(p.location)} · ${esc(p.type)} · ${esc(p.purpose)}${p.bhk ? ' · ' + esc(p.bhk) + (/^\d+$/.test(p.bhk) ? ' BR' : '') : ''}${p.areaSqft ? ' · ' + esc(p.areaSqft) + ' sq.ft' : ''}</div>
        <div class="price">${esc(p.price)}</div>
        <div class="small">${esc(p.description || '')}</div>
        <div style="margin-top:6px">${statusBadge(p.status === 'Available' ? 'New' : 'Closed').replace(/>.*</, `>${esc(p.status)}<`)}</div>
      </div>
      <div class="foot"><button class="btn sm" data-edit-prop="${p.id}">✏️ Edit</button><button class="btn sm danger" data-del-prop="${p.id}">🗑</button></div>
    </div>`).join('') || '<div class="card muted">No properties yet. Add your listings so the agent can recommend them.</div>';
}
const PROP_FORM = [
  ['title', 'Title *', 'text', 'span2'], ['type', 'Type', ['Apartment', 'Villa', 'Townhouse', 'Penthouse', 'Plot', 'Office', 'Shop', 'Warehouse', 'Full Building']],
  ['purpose', 'Purpose', ['Sale', 'Off-Plan', 'Rent', 'Lease']], ['location', 'Area / community'], ['bhk', 'Bedrooms (e.g. 2 or Studio)'], ['areaSqft', 'Area (sq.ft)'],
  ['price', 'Price (e.g. ₹48 Lakh / AED 1,200,000)'], ['status', 'Status', ['Available', 'Booked', 'Sold']], ['amenities', 'Amenities', 'text', 'span2'],
  ['description', 'Description', 'textarea', 'span2'], ['imageUrl', 'Image URL (public link to a photo, optional)', 'text', 'span2'],
];
function openForm(title, fields, values, onSave) {
  $('#modalTitle').textContent = title;
  $('#modalForm').innerHTML = fields.map(([k, label, type = 'text', cls = '']) => {
    const v = esc(values[k] ?? '');
    let input;
    if (Array.isArray(type)) input = `<select name="${k}">${type.map(o => `<option ${o === values[k] ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
    else if (type === 'textarea') input = `<textarea name="${k}" rows="3">${v}</textarea>`;
    else input = `<input name="${k}" type="${type}" value="${v}"/>`;
    return `<label class="${cls}">${label}${input}</label>`;
  }).join('') + `<div class="actions"><button type="button" class="btn" id="mCancel">Cancel</button><button class="btn primary">Save</button></div>`;
  $('#modal').hidden = false;
  $('#mCancel').onclick = closeModal;
  $('#modalForm').onsubmit = guard(async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData($('#modalForm')).entries());
    await onSave(data); closeModal();
  });
}
const closeModal = () => ($('#modal').hidden = true);
$('#modalClose').onclick = closeModal;
$('#btnAddProp').onclick = () => openForm('Add property', PROP_FORM, { type: 'Apartment', purpose: 'Sale', status: 'Available' }, async d => {
  await api('/api/properties', { method: 'POST', body: d }); toast('Property added'); loadProperties();
});
$('#propGrid').onclick = guard(async e => {
  const ed = e.target.closest('[data-edit-prop]'), del = e.target.closest('[data-del-prop]');
  if (ed) {
    const p = state.properties.find(x => x.id === ed.dataset.editProp);
    openForm('Edit property', PROP_FORM, p, async d => { await api('/api/properties/' + p.id, { method: 'PUT', body: d }); toast('Property saved'); loadProperties(); });
  }
  if (del && confirm('Delete this property?')) { await api('/api/properties/' + del.dataset.delProp, { method: 'DELETE' }); loadProperties(); }
});

// ---------------- visits ----------------
async function loadVisits() {
  const visits = await api('/api/visits');
  $('#visitsTable').innerHTML = `<thead><tr><th>Date</th><th>Time</th><th>Customer</th><th>Phone</th><th>Property</th><th>Status</th><th>Notes</th><th></th></tr></thead><tbody>` +
    (visits.map(v => `<tr>
      <td><input type="date" data-visit="${v.id}" data-field="date" value="${esc(v.date)}"/></td>
      <td><input type="time" data-visit="${v.id}" data-field="time" value="${esc(v.time)}"/></td>
      <td><b>${esc(v.name)}</b></td><td>${v.phone ? '+' + esc(v.phone) : ''}</td><td>${esc(v.propertyTitle || '')}</td>
      <td><select data-visit="${v.id}" data-field="status">${['Scheduled', 'Done', 'Cancelled', 'No-show', 'Rescheduled'].map(s => `<option ${s === v.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
      <td><input data-visit="${v.id}" data-field="notes" value="${esc(v.notes || '')}"/></td>
      <td style="white-space:nowrap">${v.chatId ? `<button class="btn sm" data-remind="${v.id}">🔔 Remind</button> <button class="btn sm" data-chat="${esc(v.chatId)}">Chat</button>` : ''} <button class="btn sm danger" data-del-visit="${v.id}">🗑</button></td>
    </tr>`).join('') || '<tr><td colspan="8" class="muted">No site visits yet.</td></tr>') + '</tbody>';
}
$('#visitsTable').addEventListener('change', guard(async e => {
  const el = e.target.closest('[data-visit]'); if (!el) return;
  await api('/api/visits/' + el.dataset.visit, { method: 'PUT', body: { [el.dataset.field]: el.value } }); toast('Visit updated');
}));
$('#visitsTable').addEventListener('click', guard(async e => {
  const r = e.target.closest('[data-remind]'), d = e.target.closest('[data-del-visit]');
  if (r) { await api(`/api/visits/${r.dataset.remind}/remind`, { method: 'POST' }); toast('Reminder sent on WhatsApp'); }
  if (d && confirm('Delete this visit?')) { await api('/api/visits/' + d.dataset.delVisit, { method: 'DELETE' }); loadVisits(); }
}));
$('#btnAddVisit').onclick = () => openForm('Add site visit', [
  ['name', 'Customer name'], ['phone', 'Phone'], ['propertyTitle', 'Property', 'text', 'span2'], ['date', 'Date', 'date'], ['time', 'Time', 'time'], ['notes', 'Notes', 'text', 'span2'],
], {}, async d => { await api('/api/visits', { method: 'POST', body: d }); toast('Visit added'); loadVisits(); });

// ---------------- settings ----------------
const PRESETS = {
  gemini: ['https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-3.5-flash'],
  openai: ['https://api.openai.com/v1', 'gpt-4o-mini'],
  groq: ['https://api.groq.com/openai/v1', 'openai/gpt-oss-120b'],
  openrouter: ['https://openrouter.ai/api/v1', 'openai/gpt-4o-mini'],
};
let faqs = [];
async function loadSettings() {
  const s = await api('/api/settings');
  state.settings = s;
  const form = $('#settingsForm');
  for (const el of form.elements) {
    if (!el.name || !(el.name in s)) continue;
    if (el.type === 'checkbox') el.checked = !!s[el.name]; else el.value = s[el.name] ?? '';
  }
  // show the saved key only as a hint; typing a new key replaces it, leaving it empty keeps it
  const keyEl = form.elements.apiKey;
  keyEl.value = '';
  keyEl.placeholder = s.hasApiKey ? `Saved ✓ ${s.apiKey}${s.keyProvider ? ' (' + s.keyProvider + ')' : ''} — paste a new key to change` : 'Paste your API key';
  faqs = await api('/api/faqs'); renderFaqs();
}
$('#providerSelect').onchange = e => {
  const p = PRESETS[e.target.value]; if (!p) return;
  const f = $('#settingsForm'); f.baseUrl.value = p[0]; f.model.value = p[1];
  toast('Base URL & model filled — add the API key for this provider');
};
function renderFaqs() {
  $('#faqList').innerHTML = faqs.map((f, i) => `<div class="faq"><input data-faq="${i}" data-k="q" value="${esc(f.q)}" placeholder="Question"/><input data-faq="${i}" data-k="a" value="${esc(f.a)}" placeholder="Answer"/><button type="button" class="btn sm danger" data-del-faq="${i}">🗑</button></div>`).join('') || '<p class="muted small">No FAQs. Add common questions like loan, brokerage, documents, possession.</p>';
}
$('#faqList').oninput = e => { const el = e.target.closest('[data-faq]'); if (el) faqs[el.dataset.faq][el.dataset.k] = el.value; };
$('#faqList').onclick = e => { const d = e.target.closest('[data-del-faq]'); if (d) { faqs.splice(+d.dataset.delFaq, 1); renderFaqs(); } };
$('#btnAddFaq').onclick = () => { faqs.push({ q: '', a: '' }); renderFaqs(); };
$('#btnSaveSettings').onclick = guard(async () => {
  const form = $('#settingsForm'); const body = {};
  for (const el of form.elements) {
    if (!el.name || el.dataset.faq !== undefined) continue;
    if (el.type === 'checkbox') body[el.name] = el.checked;
    else if (el.type === 'number') body[el.name] = Number(el.value);
    else body[el.name] = el.value;
  }
  await api('/api/settings', { method: 'PUT', body });
  await api('/api/faqs', { method: 'PUT', body: faqs });
  const after = await api('/api/settings');
  toast(`Settings saved ✓  AI: ${after.provider} · ${after.model}`); loadSettings();
});
$('#settingsForm').onsubmit = e => e.preventDefault();

// ---------------- test playground ----------------
function addTestBubble(from, text) {
  const th = $('#testThread');
  th.insertAdjacentHTML('beforeend', bubble({ from, text, ts: Date.now() }));
  th.scrollTop = th.scrollHeight;
}
$('#testForm').onsubmit = guard(async e => {
  e.preventDefault();
  const text = $('#testInput').value.trim(); if (!text) return;
  $('#testInput').value = ''; addTestBubble('customer', text);
  $('#testInsight').innerHTML = '<div class="spinner"></div>';
  try {
    const r = await api('/api/test', { method: 'POST', body: { text } });
    if (r.result.reply) addTestBubble('ai', r.result.reply);
    for (const p of r.properties) addTestBubble('ai', `🏠 ${p.title}\n📍 ${p.location}\n💰 ${p.price}`);
    const l = r.lead;
    $('#testInsight').innerHTML = `
      <div class="insight-block">⏱ Reply time: <b>${esc(r.secs)} s</b> <span class="muted small">(model: ${esc(r.model)})</span></div>
      <div class="insight-block"><b>Stage:</b> <span class="badge stage-b">${esc(stageName(r.stage))}</span> &nbsp; <b>Lead:</b> ${statusBadge(l.status)} <span class="muted small">score ${l.score || 0}</span></div>
      <div class="insight-block"><b>Captured details</b><div class="kv" style="margin-top:6px">${['name', 'purpose', 'propertyType', 'location', 'budget', 'bhk', 'timeline'].filter(k => l[k] || ['name', 'purpose', 'timeline'].includes(k)).map(k => `<span>${k}</span><span>${esc(l[k] || '—')}</span>`).join('')}</div></div>
      ${r.events.length ? `<div class="insight-block"><b>Actions</b><ul>${r.events.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${r.result.site_visit ? `<div class="insight-block">📅 <b>Site visit</b>: ${esc(r.result.site_visit.date)} ${esc(r.result.site_visit.time)}</div>` : ''}
      ${r.result.handover ? `<div class="insight-block">🙋 <b>Would hand over to you</b> (AI pauses in real chats)</div>` : ''}
      <details><summary class="small muted">Raw agent output</summary><div class="insight-block"><pre>${esc(JSON.stringify(r.result, null, 2))}</pre></div></details>`;
  } catch (err) {
    $('#testInsight').innerHTML = `<div class="banner warn">${esc(err.message)}</div>`;
  }
});
$('#btnResetTest').onclick = guard(async () => {
  await api('/api/test', { method: 'POST', body: { reset: true } });
  $('#testThread').innerHTML = ''; $('#testInsight').textContent = 'Test chat reset.';
});

// ---------------- live events ----------------
function connectEvents() {
  const es = new EventSource('/api/events');
  es.addEventListener('wa', e => { state.wa = JSON.parse(e.data); renderWa(); });
  es.addEventListener('message', e => {
    const d = JSON.parse(e.data);
    const i = state.chats.findIndex(c => c.id === d.chatId);
    if (i >= 0) state.chats.splice(i, 1);
    state.chats.unshift(d.chat);
    if (state.currentChat && state.currentChat.id === d.chatId && state.view === 'chats') {
      d.chat.unread = 0;
      const th = $('#chatCol .thread');
      if (th) { th.insertAdjacentHTML('beforeend', bubble(d.message)); th.scrollTop = th.scrollHeight; }
      api('/api/chats/' + encodeURIComponent(d.chatId)).catch(() => {}); // marks read
    }
    if (state.view === 'chats') renderChatList();
    updateUnread();
  });
  es.addEventListener('chat', e => {
    const c = JSON.parse(e.data);
    const i = state.chats.findIndex(x => x.id === c.id); if (i >= 0) state.chats[i] = { ...state.chats[i], ...c, unread: state.chats[i].unread };
    if (state.view === 'chats') {
      renderChatList();
      if (state.currentChat && state.currentChat.id === c.id) api('/api/chats/' + encodeURIComponent(c.id)).then(full => { state.currentChat = full; renderLeadPanel(full); const t = $('#chatAi'); if (t) t.checked = !full.aiPaused; });
    }
  });
  es.addEventListener('activity', e => {
    const a = JSON.parse(e.data);
    if (state.view === 'dashboard') { const ul = $('#activityList'); if (ul.querySelector('.muted')) ul.innerHTML = ''; ul.insertAdjacentHTML('afterbegin', activityItem(a)); }
    if (a.type === 'error') toast('Agent error: ' + a.text, true);
    if (a.type === 'hot_lead') toast('🔥 Hot lead: ' + (a.name || ''));
  });
  es.addEventListener('visits', () => { if (state.view === 'visits') loadVisits(); });
  es.onerror = () => { $('#waStatusMini').innerHTML = '<span class="dot bad"></span><span>App server offline</span>'; };
}

// refresh dashboard numbers every 20s
setInterval(() => { if (state.view === 'dashboard') loadDashboard().catch(() => {}); }, 20000);

connectEvents();
show((location.hash || '#dashboard').slice(1) || 'dashboard');
loadDashboard().catch(e => toast(e.message, true));
