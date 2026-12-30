const state = {
  idToken: sessionStorage.getItem('ntbs_id_token') || '',
  user: null,
  atm: [],
  branch: [],
  users: [],
  audit: []
};

const ATM_FIELDS = [
  'No.', 'Status', 'Ownership Type', 'Terminal ID', 'Bank ID', 'Lokasi Terminal',
  'PORT', 'IP ADDR ATM', 'Subnet mask', 'IP Gateway', 'IP HOST SWITCHING',
  'Jenis ATM', 'DENOM', 'CAB', 'IA', 'CIT', 'M-KEY', 'NETWORK', 'Serial No.',
  'Pengadaan ATM', 'Teknisi 1', 'Teknisi 2', 'Teknisi Cadangan', 'Lokasi_Terminal',
  'District_ID', 'Stand ATM', 'Location', 'Is MAC Implemented?', 'Keterangan',
  'Lampiran Cek Saldo', 'Keterangan Testing Cek Saldo',
  'Lampiran Cek Mutasi', 'Keterangan Test Cek Mutasi',
  'Lampiran Tarik Tunai', 'Keterangan Test Tarik Tunai',
  'Lampiran Transfer (On / Off us)', 'Keterangan Test Lampiran Transfer (On / Off us)',
  'Lampiran Setor Tunai', 'Keterangan Test Setor Tunai'
];

const LAMPIRAN_FIELDS = [
  'Lampiran Cek Saldo',
  'Lampiran Cek Mutasi',
  'Lampiran Tarik Tunai',
  'Lampiran Transfer (On / Off us)',
  'Lampiran Setor Tunai'
];

const BRANCH_FIELDS = [
  'No', 'Kode Cabang', 'Nama Cabang', 'Tipe Cabang', 'PIC', 'Jabatan PIC',
  'Nama Pejabat', 'Jabatan Pejabat', 'Sebaran', 'Wilayah', 'Nomor BA',
  'Start Date', 'End Date', 'Is Printed', 'Is Signed'
];

const USER_FIELDS = ['Nama Lengkap', 'Email', 'Jabatan', 'Unit Kerja', 'Role', 'Status Aktif'];

const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

function on(id, prop, fn) {
  const el = document.getElementById(id);
  if (!el) return null;
  el[prop] = fn;
  return el;
}

function toast(msg, isError = false) {
  const el = document.getElementById('toast');
  if (!el) return alert(msg);
  el.textContent = msg;
  el.className = `fixed bottom-4 right-4 z-50 px-4 py-2 rounded-lg shadow-lg text-sm text-white ${isError ? 'bg-red-600' : 'bg-emerald-700'}`;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3500);
}

async function api(action, extra = {}) {
  const apiUrl = window.APP_CONFIG?.API_URL;
  if (!apiUrl) throw new Error('API_URL belum diatur di config.js');
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, idToken: state.idToken, ...extra })
  });
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || 'Terjadi kesalahan API.');
  return json;
}

const canWriteAll = () => ['superadmin', 'admin', 'ops'].includes(state.user?.role);
const canEditAtm = () => ['superadmin', 'admin', 'ops', 'teknisi'].includes(state.user?.role);

function initGoogleLogin() {
  const clientId = window.APP_CONFIG?.GOOGLE_CLIENT_ID;
  const btnTarget = document.getElementById('google-btn');
  if (!window.google?.accounts?.id || !clientId || !btnTarget) return false;

  google.accounts.id.initialize({
    client_id: clientId,
    callback: async (response) => {
      state.idToken = response.credential || '';
      sessionStorage.setItem('ntbs_id_token', state.idToken);
      await bootstrapSession();
    }
  });
  google.accounts.id.renderButton(btnTarget, { theme: 'outline', size: 'large', width: 280 });
  return true;
}

async function bootstrapSession() {
  const errEl = document.getElementById('login-error');
  if (errEl) errEl.classList.add('hidden');
  try {
    const res = await api('auth.me');
    state.user = res.user;
    document.getElementById('login-view')?.classList.add('hidden');
    document.getElementById('app-view')?.classList.remove('hidden');

    const nameEl = document.getElementById('user-name');
    const roleEl = document.getElementById('user-role');
    if (nameEl) nameEl.textContent = state.user.nama;
    if (roleEl) roleEl.textContent = state.user.role;

    const isSuper = state.user.role === 'superadmin';
    document.getElementById('nav-users')?.classList.toggle('hidden', !isSuper);
    document.getElementById('nav-audit')?.classList.toggle('hidden', !isSuper);
    document.getElementById('btn-add-atm')?.classList.toggle('hidden', !canWriteAll());
    document.getElementById('btn-add-branch')?.classList.toggle('hidden', !canWriteAll());

    await switchTab('dashboard');
  } catch (e) {
    sessionStorage.removeItem('ntbs_id_token');
    state.idToken = '';
    if (errEl) {
      errEl.textContent = e.message || 'Gagal verifikasi akun Google.';
      errEl.classList.remove('hidden');
    }
  }
}

function bindUI() {
  on('logout-btn', 'onclick', () => {
    sessionStorage.removeItem('ntbs_id_token');
    location.reload();
  });

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.onclick = () => switchTab(btn.dataset.tab);
  });

  ['atm-search', 'atm-filter-status', 'atm-filter-jenis', 'atm-filter-cab'].forEach(id => {
    on(id, 'oninput', renderAtmTable);
    on(id, 'onchange', renderAtmTable);
  });
  ['branch-search', 'branch-filter-wilayah', 'branch-filter-tipe'].forEach(id => {
    on(id, 'oninput', renderBranchTable);
    on(id, 'onchange', renderBranchTable);
  });

  on('btn-add-atm', 'onclick', () => openFormModal('Tambah ATM', ATM_FIELDS, {}, async data => {
    await api('data.create', { payload: data });
    toast('ATM berhasil ditambahkan.');
    await loadAtm();
  }));
  on('btn-add-branch', 'onclick', () => openFormModal('Tambah Branch', BRANCH_FIELDS, {}, async data => {
    await api('branch.create', { payload: data });
    toast('Branch berhasil ditambahkan.');
    await loadBranch();
  }));
  on('btn-add-user', 'onclick', () => openFormModal('Tambah User', USER_FIELDS, { Role: 'viewer', 'Status Aktif': 'Aktif' }, async data => {
    await api('users.create', { payload: data });
    toast('User berhasil ditambahkan.');
    await loadUsers();
  }));

  on('modal-close', 'onclick', closeModal);
  on('modal-cancel', 'onclick', closeModal);
}

async function switchTab(tab) {
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
  document.getElementById(`tab-${tab}`)?.classList.remove('hidden');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('bg-emerald-800', b.dataset.tab === tab));

  if (tab === 'dashboard') await loadDashboard();
  if (tab === 'data') await loadAtm();
  if (tab === 'branch') await loadBranch();
  if (tab === 'users') await loadUsers();
  if (tab === 'audit') await loadAudit();
}

async function loadDashboard() {
  try {
    const { data } = await api('dashboard.summary');
    const kpis = [
      ['Total ATM', data.atm.total],
      ['ATM Aktif', data.atm.active],
      ['MAC Implemented', data.atm.macImplemented],
      ['Branch BA Signed', `${data.branch.signed}/${data.branch.total}`]
    ];
    document.getElementById('kpi-grid').innerHTML = kpis.map(([k, v]) =>
      `<div class="bg-white border rounded-xl p-4"><div class="text-xs text-slate-500">${k}</div><div class="text-2xl font-bold mt-1">${v}</div></div>`
    ).join('');

    const total = data.atm.total || 1;
    const bars = [
      ['Cek Saldo', data.testing.cekSaldo],
      ['Cek Mutasi', data.testing.cekMutasi],
      ['Tarik Tunai', data.testing.tarikTunai],
      ['Transfer On/Off Us', data.testing.transfer],
      ['Setor Tunai', data.testing.setorTunai]
    ];
    document.getElementById('testing-bars').innerHTML = bars.map(([name, count]) => {
      const pct = Math.round((count / total) * 100);
      return `<div><div class="flex justify-between text-xs mb-1"><span>${name}</span><span>${count}/${data.atm.total} (${pct}%)</span></div><div class="h-2 bg-slate-100 rounded-full overflow-hidden"><div class="h-full bg-emerald-600" style="width:${pct}%"></div></div></div>`;
    }).join('');
  } catch (e) { toast(e.message, true); }
}

function populateSelect(id, vals) {
  const sel = document.getElementById(id);
  if (!sel) return;
  const first = sel.options[0]?.text || 'Semua';
  const uniq = [...new Set(vals.map(v => String(v || '').trim()).filter(Boolean))].sort();
  sel.innerHTML = `<option value="">${esc(first)}</option>` + uniq.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
}

async function loadAtm() {
  try {
    const res = await api('data.list');
    state.atm = res.data || [];
    populateSelect('atm-filter-status', state.atm.map(r => r['Status']));
    populateSelect('atm-filter-jenis', state.atm.map(r => r['Jenis ATM']));
    populateSelect('atm-filter-cab', state.atm.map(r => r['CAB']));
    renderAtmTable();
  } catch (e) { toast(e.message, true); }
}

function renderAtmTable() {
  const q = (document.getElementById('atm-search')?.value || '').toLowerCase();
  const fs = document.getElementById('atm-filter-status')?.value || '';
  const fj = document.getElementById('atm-filter-jenis')?.value || '';
  const fc = document.getElementById('atm-filter-cab')?.value || '';

  const rows = state.atm.filter(r =>
    (!fs || String(r['Status']) === fs) &&
    (!fj || String(r['Jenis ATM']) === fj) &&
    (!fc || String(r['CAB']) === fc) &&
    (!q || `${r['Terminal ID']} ${r['Lokasi Terminal']} ${r['IP ADDR ATM']}`.toLowerCase().includes(q))
  );

  document.getElementById('atm-tbody').innerHTML = rows.map(r => `
    <tr class="hover:bg-slate-50">
      <td class="p-3 font-medium">${esc(r['Terminal ID'])}</td>
      <td class="p-3">${esc(r['Status'])}</td>
      <td class="p-3">${esc(r['Lokasi Terminal'])}</td>
      <td class="p-3">${esc(r['Jenis ATM'])} / ${esc(r['DENOM'])}</td>
      <td class="p-3">${esc(r['CAB'])}</td>
      <td class="p-3">${esc(r['NETWORK'])}</td>
      <td class="p-3">${esc(r['Is MAC Implemented?'])}</td>
      <td class="p-3 text-slate-400">${esc(r['Updated At'])}</td>
      <td class="p-3 text-right space-x-1">
        ${canEditAtm() ? `<button onclick="editAtm(${r._rowIndex})" class="text-emerald-700 hover:underline">Edit</button>` : ''}
        ${canWriteAll() ? `<button onclick="deleteAtm(${r._rowIndex})" class="text-red-600 hover:underline">Hapus</button>` : ''}
      </td>
    </tr>
  `).join('');
}

window.editAtm = rowIndex => {
  const row = state.atm.find(r => r._rowIndex === rowIndex);
  if (!row) return;
  openFormModal(`Edit ATM ${row['Terminal ID'] || ''}`, ATM_FIELDS, row, async data => {
    await api('data.update', { rowIndex, payload: data });
    toast('Data ATM diperbarui.');
    await loadAtm();
  }, { enableUpload: true, terminalId: row['Terminal ID'] });
};

window.deleteAtm = async rowIndex => {
  if (!confirm('Hapus data ATM ini?')) return;
  await api('data.delete', { rowIndex });
  toast('Data ATM dihapus.');
  await loadAtm();
};

async function loadBranch() {
  try {
    const res = await api('branch.list');
    state.branch = res.data || [];
    populateSelect('branch-filter-wilayah', state.branch.map(b => b['Wilayah']));
    populateSelect('branch-filter-tipe', state.branch.map(b => b['Tipe Cabang']));
    renderBranchTable();
  } catch (e) { toast(e.message, true); }
}

function renderBranchTable() {
  const q = (document.getElementById('branch-search')?.value || '').toLowerCase();
  const fw = document.getElementById('branch-filter-wilayah')?.value || '';
  const ft = document.getElementById('branch-filter-tipe')?.value || '';

  const rows = state.branch.filter(b =>
    (!fw || String(b['Wilayah']) === fw) &&
    (!ft || String(b['Tipe Cabang']) === ft) &&
    (!q || `${b['Kode Cabang']} ${b['Nama Cabang']} ${b['PIC']}`.toLowerCase().includes(q))
  );

  document.getElementById('branch-tbody').innerHTML = rows.map(b => `
    <tr class="hover:bg-slate-50">
      <td class="p-3 font-medium">${esc(b['Kode Cabang'])}</td>
      <td class="p-3">${esc(b['Nama Cabang'])}</td>
      <td class="p-3">${esc(b['Tipe Cabang'])}</td>
      <td class="p-3">${esc(b['Wilayah'])}</td>
      <td class="p-3">${esc(b['PIC'])}</td>
      <td class="p-3">${esc(b['Nomor BA'])}</td>
      <td class="p-3">${esc(b['Start Date'])} - ${esc(b['End Date'])}</td>
      <td class="p-3">P: ${esc(b['Is Printed'])} | S: ${esc(b['Is Signed'])}</td>
      <td class="p-3 text-right space-x-1">
        ${canWriteAll() ? `<button onclick="editBranch(${b._rowIndex})" class="text-emerald-700 hover:underline">Edit</button>` : ''}
        ${canWriteAll() ? `<button onclick="deleteBranch(${b._rowIndex})" class="text-red-600 hover:underline">Hapus</button>` : ''}
      </td>
    </tr>
  `).join('');
}

window.editBranch = rowIndex => {
  const row = state.branch.find(b => b._rowIndex === rowIndex);
  if (!row) return;
  openFormModal(`Edit Branch ${row['Nama Cabang'] || ''}`, BRANCH_FIELDS, row, async data => {
    await api('branch.update', { rowIndex, payload: data });
    toast('Branch diperbarui.');
    await loadBranch();
  });
};

window.deleteBranch = async rowIndex => {
  if (!confirm('Hapus data Branch ini?')) return;
  await api('branch.delete', { rowIndex });
  toast('Branch dihapus.');
  await loadBranch();
};

async function loadUsers() {
  try {
    const res = await api('users.list');
    state.users = res.data || [];
    document.getElementById('users-tbody').innerHTML = state.users.map(u => `
      <tr>
        <td class="p-3 font-medium">${esc(u['Nama Lengkap'])}</td>
        <td class="p-3">${esc(u['Email'])}</td>
        <td class="p-3">${esc(u['Jabatan'])}</td>
        <td class="p-3">${esc(u['Unit Kerja'])}</td>
        <td class="p-3 uppercase">${esc(u['Role'])}</td>
        <td class="p-3">${esc(u['Status Aktif'])}</td>
        <td class="p-3 text-slate-400">${esc(u['Last Login'])}</td>
        <td class="p-3 text-right space-x-1">
          <button onclick="editUser(${u._rowIndex})" class="text-emerald-700 hover:underline">Edit</button>
          <button onclick="deleteUser(${u._rowIndex})" class="text-red-600 hover:underline">Hapus</button>
        </td>
      </tr>
    `).join('');
  } catch (e) { toast(e.message, true); }
}

window.editUser = rowIndex => {
  const row = state.users.find(u => u._rowIndex === rowIndex);
  if (!row) return;
  openFormModal(`Edit User ${row['Email']}`, USER_FIELDS, row, async data => {
    await api('users.update', { rowIndex, payload: data });
    toast('User diperbarui.');
    await loadUsers();
  });
};

window.deleteUser = async rowIndex => {
  if (!confirm('Hapus user ini?')) return;
  await api('users.delete', { rowIndex });
  toast('User dihapus.');
  await loadUsers();
};

async function loadAudit() {
  try {
    const res = await api('audit.list', { limit: 200 });
    document.getElementById('audit-tbody').innerHTML = (res.data || []).map(a => `
      <tr>
        <td class="p-3 whitespace-nowrap">${esc(a['Timestamp'])}</td>
        <td class="p-3">${esc(a['User Email'])}</td>
        <td class="p-3">${esc(a['Role'])}</td>
        <td class="p-3 font-semibold">${esc(a['Action'])}</td>
        <td class="p-3">${esc(a['Target Sheet'])}</td>
        <td class="p-3">${esc(a['Record Key'])}</td>
        <td class="p-3">${esc(a['Summary'])}</td>
      </tr>
    `).join('');
  } catch (e) { toast(e.message, true); }
}

function openFormModal(title, fields, values, onSave, opts = {}) {
  document.getElementById('modal-title').textContent = title;
  const form = document.getElementById('modal-form');
  form.innerHTML = fields.map(f => {
    const isLampiran = opts.enableUpload && LAMPIRAN_FIELDS.includes(f);
    return `
      <div class="flex flex-col gap-1">
        <label class="text-xs font-medium text-slate-600">${esc(f)}</label>
        <input name="${esc(f)}" value="${esc(values[f] ?? '')}" class="px-3 py-1.5 border rounded-lg text-sm" />
        ${isLampiran ? `<input type="file" accept="image/*,.pdf" data-target="${esc(f)}" class="file-upload text-xs mt-1" />` : ''}
      </div>`;
  }).join('');

  form.querySelectorAll('.file-upload').forEach(inp => {
    inp.onchange = async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          toast('Mengunggah lampiran ke Drive...');
          const up = await api('upload.attachment', {
            payload: {
              fileName: file.name,
              mimeType: file.type,
              base64Data: reader.result.split(',')[1],
              terminalId: opts.terminalId || 'ATM',
              testType: inp.dataset.target
            }
          });
          form.querySelector(`[name="${CSS.escape(inp.dataset.target)}"]`).value = up.url;
          toast('Upload berhasil.');
        } catch (err) { toast(err.message, true); }
      };
      reader.readAsDataURL(file);
    };
  });

  on('modal-save', 'onclick', async () => {
    const data = {};
    fields.forEach(f => { data[f] = form.querySelector(`[name="${CSS.escape(f)}"]`).value; });
    try {
      await onSave(data);
      closeModal();
    } catch (e) { toast(e.message, true); }
  });

  document.getElementById('modal')?.classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modal')?.classList.add('hidden');
}

window.addEventListener('DOMContentLoaded', () => {
  bindUI();
  let tries = 0;
  const timer = setInterval(() => {
    tries += 1;
    if (initGoogleLogin() || tries > 30) {
      clearInterval(timer);
      if (state.idToken) bootstrapSession();
    }
  }, 200);
});
