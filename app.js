const state = {
  role: 'superadmin',
  atm: [
    {
      'No.': '1', 'Status': 'Aktif', 'Terminal ID': 'ATM001', 'Lokasi Terminal': 'KC Mataram',
      'Jenis ATM': 'CRM', 'DENOM': '100K', 'CAB': '001', 'NETWORK': 'Alto/Prima',
      'Is MAC Implemented?': 'Ya', 'Keterangan': 'Normal',
      'Lampiran Cek Saldo': 'ok', 'Lampiran Cek Mutasi': 'ok', 'Lampiran Tarik Tunai': 'ok',
      'Lampiran Transfer (On / Off us)': '', 'Lampiran Setor Tunai': ''
    },
    {
      'No.': '2', 'Status': 'Nonaktif', 'Terminal ID': 'ATM002', 'Lokasi Terminal': 'KCP Praya',
      'Jenis ATM': 'ATM', 'DENOM': '50K', 'CAB': '002', 'NETWORK': 'Artajasa',
      'Is MAC Implemented?': 'Tidak', 'Keterangan': 'Menunggu testing',
      'Lampiran Cek Saldo': 'ok', 'Lampiran Cek Mutasi': '', 'Lampiran Tarik Tunai': '',
      'Lampiran Transfer (On / Off us)': '', 'Lampiran Setor Tunai': ''
    }
  ],
  branch: [
    { 'Kode Cabang': '001', 'Nama Cabang': 'KC Mataram', 'Tipe Cabang': 'KC', 'Wilayah': 'Lombok', 'PIC': 'Budi', 'Nomor BA': 'BA/001/2026', 'Is Printed': 'Ya', 'Is Signed': 'Ya' },
    { 'Kode Cabang': '002', 'Nama Cabang': 'KCP Praya', 'Tipe Cabang': 'KCP', 'Wilayah': 'Lombok Tengah', 'PIC': 'Siti', 'Nomor BA': 'BA/002/2026', 'Is Printed': 'Ya', 'Is Signed': 'Belum' }
  ],
  users: [
    { 'Nama Lengkap': 'Admin Utama', 'Email': 'admin@bankntbsyariah.co.id', 'Jabatan': 'IT Ops', 'Unit Kerja': 'IT Operation', 'Role': 'superadmin', 'Status Aktif': 'Aktif' },
    { 'Nama Lengkap': 'Teknisi Lapangan', 'Email': 'teknisi@bankntbsyariah.co.id', 'Jabatan': 'Support', 'Unit Kerja': 'TDD', 'Role': 'teknisi', 'Status Aktif': 'Aktif' }
  ]
};

const ATM_FIELDS = [
  'Terminal ID', 'Status', 'Lokasi Terminal', 'Jenis ATM', 'DENOM', 'CAB',
  'NETWORK', 'Is MAC Implemented?', 'Keterangan'
];

const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));

function canWrite() {
  return ['superadmin', 'admin'].includes(state.role);
}
function canEditAtm() {
  return ['superadmin', 'admin', 'teknisi'].includes(state.role);
}

function renderAll() {
  document.getElementById('btn-add-atm').classList.toggle('hidden', !canWrite());
  renderDashboard();
  renderAtm();
  renderBranch();
  renderUsers();
}

function renderDashboard() {
  const total = state.atm.length;
  const aktif = state.atm.filter(r => r.Status === 'Aktif').length;
  const mac = state.atm.filter(r => r['Is MAC Implemented?'] === 'Ya').length;
  const signed = state.branch.filter(b => b['Is Signed'] === 'Ya').length;

  document.getElementById('kpi-grid').innerHTML = [
    ['Total ATM', total], ['ATM Aktif', aktif], ['MAC Implemented', mac], ['BA Signed', `${signed}/${state.branch.length}`]
  ].map(([k, v]) => `<div class="bg-white border rounded-xl p-4"><div class="text-xs text-slate-500">${k}</div><div class="text-2xl font-bold mt-1">${v}</div></div>`).join('');

  const tests = [
    ['Cek Saldo', 'Lampiran Cek Saldo'],
    ['Cek Mutasi', 'Lampiran Cek Mutasi'],
    ['Tarik Tunai', 'Lampiran Tarik Tunai'],
    ['Transfer On/Off Us', 'Lampiran Transfer (On / Off us)'],
    ['Setor Tunai', 'Lampiran Setor Tunai']
  ];
  document.getElementById('testing-bars').innerHTML = tests.map(([label, col]) => {
    const done = state.atm.filter(r => r[col]).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    return `<div><div class="flex justify-between text-xs mb-1"><span>${label}</span><span>${done}/${total} (${pct}%)</span></div><div class="h-2 bg-slate-100 rounded-full overflow-hidden"><div class="h-full bg-emerald-600" style="width:${pct}%"></div></div></div>`;
  }).join('');
}

function renderAtm() {
  const q = document.getElementById('atm-search').value.toLowerCase();
  const st = document.getElementById('atm-status').value;
  const cab = document.getElementById('atm-cab').value;

  const statuses = [...new Set(state.atm.map(r => r.Status).filter(Boolean))];
  const cabs = [...new Set(state.atm.map(r => r.CAB).filter(Boolean))];
  document.getElementById('atm-status').innerHTML = '<option value="">Semua Status</option>' + statuses.map(s => `<option ${s===st?'selected':''}>${esc(s)}</option>`).join('');
  document.getElementById('atm-cab').innerHTML = '<option value="">Semua CAB</option>' + cabs.map(c => `<option ${c===cab?'selected':''}>${esc(c)}</option>`).join('');

  const rows = state.atm.filter(r =>
    (!st || r.Status === st) &&
    (!cab || r.CAB === cab) &&
    (!q || `${r['Terminal ID']} ${r['Lokasi Terminal']}`.toLowerCase().includes(q))
  );

  document.getElementById('atm-tbody').innerHTML = rows.map((r, i) => `
    <tr>
      <td class="p-3 font-medium">${esc(r['Terminal ID'])}</td>
      <td class="p-3">${esc(r.Status)}</td>
      <td class="p-3">${esc(r['Lokasi Terminal'])}</td>
      <td class="p-3">${esc(r['Jenis ATM'])}</td>
      <td class="p-3">${esc(r.CAB)}</td>
      <td class="p-3">${esc(r.NETWORK)}</td>
      <td class="p-3">${esc(r['Is MAC Implemented?'])}</td>
      <td class="p-3 text-right space-x-2">
        ${canEditAtm() ? `<button onclick="openModal(${i})" class="text-emerald-700 hover:underline">Edit</button>` : ''}
        ${canWrite() ? `<button onclick="deleteAtm(${i})" class="text-red-600 hover:underline">Hapus</button>` : ''}
      </td>
    </tr>
  `).join('');
}

function renderBranch() {
  document.getElementById('branch-tbody').innerHTML = state.branch.map(b => `
    <tr>
      <td class="p-3 font-medium">${esc(b['Kode Cabang'])}</td>
      <td class="p-3">${esc(b['Nama Cabang'])}</td>
      <td class="p-3">${esc(b['Tipe Cabang'])}</td>
      <td class="p-3">${esc(b.Wilayah)}</td>
      <td class="p-3">${esc(b.PIC)}</td>
      <td class="p-3">${esc(b['Nomor BA'])}</td>
      <td class="p-3">${esc(b['Is Printed'])} / ${esc(b['Is Signed'])}</td>
    </tr>
  `).join('');
}

function renderUsers() {
  document.getElementById('users-tbody').innerHTML = state.users.map(u => `
    <tr>
      <td class="p-3 font-medium">${esc(u['Nama Lengkap'])}</td>
      <td class="p-3">${esc(u.Email)}</td>
      <td class="p-3">${esc(u.Jabatan)}</td>
      <td class="p-3">${esc(u['Unit Kerja'])}</td>
      <td class="p-3 uppercase">${esc(u.Role)}</td>
      <td class="p-3">${esc(u['Status Aktif'])}</td>
    </tr>
  `).join('');
}

let editingIndex = null;
window.openModal = (idx = null) => {
  editingIndex = idx;
  const row = idx !== null ? state.atm[idx] : { Status: 'Aktif', 'Is MAC Implemented?': 'Tidak' };
  document.getElementById('modal-title').textContent = idx !== null ? 'Edit ATM' : 'Tambah ATM';
  document.getElementById('modal-form').innerHTML = ATM_FIELDS.map(f => `
    <label class="flex flex-col gap-1">
      <span class="text-slate-600 font-medium">${esc(f)}</span>
      <input name="${esc(f)}" value="${esc(row[f] ?? '')}" class="border rounded-lg px-2.5 py-1.5" />
    </label>
  `).join('');
  document.getElementById('modal').classList.remove('hidden');
};

window.deleteAtm = idx => {
  state.atm.splice(idx, 1);
  renderAll();
};

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('bg-emerald-800'));
    btn.classList.add('bg-emerald-800');
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
    document.getElementById(`tab-${btn.dataset.tab}`).classList.remove('hidden');
  };
});

document.getElementById('role-switcher').onchange = e => { state.role = e.target.value; renderAll(); };
document.getElementById('btn-add-atm').onclick = () => openModal(null);
document.getElementById('modal-close').onclick = () => document.getElementById('modal').classList.add('hidden');
document.getElementById('modal-cancel').onclick = () => document.getElementById('modal').classList.add('hidden');
document.getElementById('modal-save').onclick = () => {
  const form = document.getElementById('modal-form');
  const next = editingIndex !== null ? { ...state.atm[editingIndex] } : {};
  ATM_FIELDS.forEach(f => { next[f] = form.querySelector(`[name="${CSS.escape(f)}"]`).value; });
  if (editingIndex !== null) state.atm[editingIndex] = next;
  else state.atm.push(next);
  document.getElementById('modal').classList.add('hidden');
  renderAll();
};

['atm-search', 'atm-status', 'atm-cab'].forEach(id => {
  document.getElementById(id).oninput = renderAtm;
});

renderAll();
