const state = {
  idToken: sessionStorage.getItem('ntbs_id_token') || '',
  user: null,
  atm: [],
  branch: [],
  users: [],
  audit: [],
  tables: {},
  loadingCount: 0,
  map: null,
  markersLayer: null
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

// =========================================================================
// LOADING OVERLAY & SWEETALERT HELPERS
// =========================================================================

function showLoading(title = 'Memproses...', subtitle = 'Mohon tunggu sebentar') {
  state.loadingCount += 1;
  document.getElementById('loading-title').textContent = title;
  document.getElementById('loading-subtitle').textContent = subtitle;
  document.getElementById('loading-overlay').classList.remove('hidden');
}

function hideLoading() {
  state.loadingCount = Math.max(0, state.loadingCount - 1);
  if (state.loadingCount === 0) {
    document.getElementById('loading-overlay').classList.add('hidden');
  }
}

const Toast = Swal.mixin({
  toast: true,
  position: 'bottom-end',
  showConfirmButton: false,
  timer: 3000,
  timerProgressBar: true
});

function toast(msg, icon = 'success') {
  Toast.fire({ icon, title: msg });
}

async function confirmDelete(label) {
  const res = await Swal.fire({
    title: 'Konfirmasi Hapus',
    text: `Yakin ingin menghapus ${label}? Tindakan ini tidak bisa dibatalkan.`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#dc2626',
    cancelButtonColor: '#64748b',
    confirmButtonText: 'Ya, Hapus',
    cancelButtonText: 'Batal'
  });
  return res.isConfirmed;
}

// =========================================================================
// API HELPER
// =========================================================================

async function api(action, extra = {}, loadingMsg = null) {
  const apiUrl = window.APP_CONFIG?.API_URL;
  if (!apiUrl) throw new Error('API_URL belum diatur di config.js');

  if (loadingMsg) showLoading(loadingMsg, 'Menghubungi server Apps Script...');
  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, idToken: state.idToken, ...extra })
    });
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || 'Terjadi kesalahan API.');
    return json;
  } finally {
    if (loadingMsg) hideLoading();
  }
}

const canWriteAll = () => ['superadmin', 'admin', 'ops'].includes(state.user?.role);
const canEditAtm = () => ['superadmin', 'admin', 'ops', 'teknisi'].includes(state.user?.role);

// =========================================================================
// GOOGLE OAUTH & SESSION
// =========================================================================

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
    const res = await api('auth.me', {}, 'Memverifikasi akun Google...');
    state.user = res.user;
    document.getElementById('login-view')?.classList.add('hidden');
    document.getElementById('app-view')?.classList.remove('hidden');

    document.getElementById('user-name').textContent = state.user.nama;
    document.getElementById('user-role').textContent = state.user.role;

    const isSuper = state.user.role === 'superadmin';
    document.getElementById('nav-users')?.classList.toggle('hidden', !isSuper);
    document.getElementById('nav-audit')?.classList.toggle('hidden', !isSuper);
    document.getElementById('btn-add-atm')?.classList.toggle('hidden', !canWriteAll());
    document.getElementById('btn-add-branch')?.classList.toggle('hidden', !canWriteAll());

    toast(`Selamat datang, ${state.user.nama}`);
    await switchTab('dashboard');
  } catch (e) {
    sessionStorage.removeItem('ntbs_id_token');
    state.idToken = '';
    if (errEl) {
      errEl.textContent = e.message || 'Gagal verifikasi akun Google.';
      errEl.classList.remove('hidden');
    }
    Swal.fire({ icon: 'error', title: 'Login Gagal', text: e.message || 'Akun tidak diizinkan.' });
  }
}

// =========================================================================
// NAVIGATION & EVENTS
// =========================================================================

function bindUI() {
  on('logout-btn', 'onclick', async () => {
    const res = await Swal.fire({
      title: 'Keluar dari aplikasi?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#047857',
      confirmButtonText: 'Keluar',
      cancelButtonText: 'Batal'
    });
    if (res.isConfirmed) {
      sessionStorage.removeItem('ntbs_id_token');
      location.reload();
    }
  });

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.onclick = () => switchTab(btn.dataset.tab);
  });

  document.querySelectorAll('.sebaran-tab').forEach(btn => {
    btn.onclick = () => {
      const mode = btn.dataset.sebaran;
      document.querySelectorAll('.sebaran-tab').forEach(b => {
        const active = b.dataset.sebaran === mode;
        b.className = `sebaran-tab px-3 py-1 rounded-md ${active ? 'bg-emerald-700 text-white' : 'text-slate-700'}`;
      });
      document.getElementById('sebaran-kabkota-wrap')?.classList.toggle('hidden', mode !== 'kabkota');
      document.getElementById('sebaran-cabang-wrap')?.classList.toggle('hidden', mode !== 'cabang');
    };
  });

  on('btn-refresh-dashboard', 'onclick', loadDashboard);
  on('btn-refresh-atm', 'onclick', loadAtm);
  on('btn-refresh-branch', 'onclick', loadBranch);
  on('btn-refresh-users', 'onclick', loadUsers);
  on('btn-refresh-audit', 'onclick', loadAudit);

  ['atm-filter-status', 'atm-filter-jenis', 'atm-filter-cab'].forEach(id => {
    on(id, 'onchange', renderAtmTable);
  });
  on('atm-reset-filter', 'onclick', () => {
    ['atm-filter-status', 'atm-filter-jenis', 'atm-filter-cab'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    renderAtmTable();
  });

  ['branch-filter-wilayah', 'branch-filter-tipe'].forEach(id => {
    on(id, 'onchange', renderBranchTable);
  });
  on('branch-reset-filter', 'onclick', () => {
    ['branch-filter-wilayah', 'branch-filter-tipe'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    renderBranchTable();
  });

  on('btn-add-atm', 'onclick', () => openFormModal('Tambah ATM', ATM_FIELDS, {}, async data => {
    await api('data.create', { payload: data }, 'Menyimpan data ATM...');
    toast('ATM berhasil ditambahkan.');
    await loadAtm();
  }));
  on('btn-add-branch', 'onclick', () => openFormModal('Tambah Branch', BRANCH_FIELDS, {}, async data => {
    await api('branch.create', { payload: data }, 'Menyimpan data Branch...');
    toast('Branch berhasil ditambahkan.');
    await loadBranch();
  }));
  on('btn-add-user', 'onclick', () => openFormModal('Tambah User', USER_FIELDS, { Role: 'viewer', 'Status Aktif': 'Aktif' }, async data => {
    await api('users.create', { payload: data }, 'Menyimpan user baru...');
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

// =========================================================================
// DATATABLES HELPER
// =========================================================================

function rebuildDataTable(tableId, bodyHtml, options = {}) {
  if (state.tables[tableId]) {
    state.tables[tableId].destroy();
    delete state.tables[tableId];
  }
  const tbody = document.querySelector(`#${tableId} tbody`);
  if (tbody) tbody.innerHTML = bodyHtml;

  state.tables[tableId] = $(`#${tableId}`).DataTable({
    pageLength: 25,
    lengthMenu: [10, 25, 50, 100],
    order: [],
    language: {
      search: 'Cari:',
      lengthMenu: 'Tampilkan _MENU_',
      info: 'Menampilkan _START_-_END_ dari _TOTAL_ data',
      infoEmpty: 'Tidak ada data',
      zeroRecords: 'Data tidak ditemukan',
      paginate: { next: 'Lanjut', previous: 'Kembali' }
    },
    ...options
  });
}

function populateSelect(id, vals) {
  const sel = document.getElementById(id);
  if (!sel) return;
  const current = sel.value;
  const first = sel.options[0]?.text || 'Semua';
  const uniq = [...new Set(vals.map(v => String(v || '').trim()).filter(Boolean))].sort();
  sel.innerHTML = `<option value="">${esc(first)}</option>` +
    uniq.map(v => `<option value="${esc(v)}" ${v === current ? 'selected' : ''}>${esc(v)}</option>`).join('');
}

// =========================================================================
// LOADERS & RENDERERS
// =========================================================================

async function loadDashboard() {
  try {
    const { data } = await api('dashboard.summary', {}, 'Memuat Dashboard...');

    const srcEl = document.getElementById('dashboard-source');
    if (srcEl) srcEl.textContent = `Sumber data: ${data.sourceSheet || 'ATM_Master'}`;

    const totalMesin = data.totalMesin ?? 0;
    const totalAtm = data.totalAtm ?? 0;
    const totalCrm = data.totalCrm ?? 0;
    const signed = data.branch?.signed ?? 0;
    const totalBranch = data.branch?.total ?? 0;

    const kpis = [
      ['Total Mesin', totalMesin, 'text-slate-900'],
      ['Total ATM', totalAtm, 'text-emerald-700'],
      ['Total CRM', totalCrm, 'text-teal-700'],
      ['Branch BA Signed', `${signed}/${totalBranch}`, 'text-blue-700']
    ];
    document.getElementById('kpi-grid').innerHTML = kpis.map(([k, v, c]) =>
      `<div class="bg-white border border-slate-200 rounded-xl p-4"><div class="text-xs text-slate-500">${esc(k)}</div><div class="text-2xl font-bold mt-1 ${c}">${esc(v)}</div></div>`
    ).join('');

    renderSebaran(data.sebaran || {});
    renderPetaSebaran(data.petaSebaran || [], data.petaMeta || {});
  } catch (e) { toast(e.message, 'error'); }
}

function renderSebaran(sebaran) {
  const byKab = sebaran.byKabKota || [];
  const byCab = sebaran.byCabang || [];

  document.getElementById('sebaran-kabkota-tbody').innerHTML = byKab.length
    ? byKab.map(r => `
      <tr>
        <td class="p-2.5 text-slate-600">${esc(r.pulau)}</td>
        <td class="p-2.5 font-medium">${esc(r.kabKota)}</td>
        <td class="p-2.5 text-right font-semibold">${esc(r.total)}</td>
        <td class="p-2.5 text-right">${esc(r.atm)}</td>
        <td class="p-2.5 text-right">${esc(r.crm)}</td>
      </tr>
    `).join('')
    : '<tr><td colspan="5" class="p-3 text-center text-slate-400">Belum ada data sebaran.</td></tr>';

  document.getElementById('sebaran-cabang-tbody').innerHTML = byCab.length
    ? byCab.map(r => `
      <tr>
        <td class="p-2.5 font-medium">${esc(r.kodeCabang)}</td>
        <td class="p-2.5">${esc(r.namaCabang)}</td>
        <td class="p-2.5 text-slate-600">${esc(r.pulau)}</td>
        <td class="p-2.5 text-slate-600">${esc(r.kabKota)}</td>
        <td class="p-2.5 text-right font-semibold">${esc(r.total)}</td>
        <td class="p-2.5 text-right">${esc(r.atm)}</td>
        <td class="p-2.5 text-right">${esc(r.crm)}</td>
      </tr>
    `).join('')
    : '<tr><td colspan="7" class="p-3 text-center text-slate-400">Belum ada data cabang.</td></tr>';
}

function renderPetaSebaran(points, meta) {
  const metaEl = document.getElementById('map-meta');
  if (metaEl) {
    metaEl.textContent = `Titik terpetakan: ${meta.totalTitik ?? points.length} | Tanpa koordinat: ${meta.tanpaKoordinat ?? 0}`;
  }

  const mapEl = document.getElementById('atm-map');
  if (!mapEl || !window.L) return;

  if (!state.map) {
    state.map = L.map('atm-map').setView([-8.65, 116.35], 9);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap'
    }).addTo(state.map);
    state.markersLayer = L.layerGroup().addTo(state.map);
  }

  state.markersLayer.clearLayers();
  const bounds = [];

  points.forEach(pt => {
    const isCrm = pt.jenisMesin === 'CRM';
    const marker = L.circleMarker([pt.lat, pt.lng], {
      radius: 6,
      color: isCrm ? '#0f766e' : '#047857',
      fillColor: isCrm ? '#14b8a6' : '#10b981',
      fillOpacity: 0.85,
      weight: 1.5
    });

    marker.bindPopup(`
      <div class="text-xs space-y-0.5">
        <div class="font-bold">${esc(pt.terminalId)} (${esc(pt.jenisMesin)})</div>
        <div>${esc(pt.lokasiTerminal)}</div>
        <div>Cabang: ${esc(pt.kodeCabang)} - ${esc(pt.namaCabang)}</div>
        <div>${esc(pt.kabKota)} (${esc(pt.pulau)})</div>
        <div>Status: ${esc(pt.status)}</div>
      </div>
    `);

    marker.addTo(state.markersLayer);
    bounds.push([pt.lat, pt.lng]);
  });

  if (bounds.length > 0) {
    state.map.fitBounds(bounds, { padding: [24, 24], maxZoom: 13 });
  }
  setTimeout(() => state.map.invalidateSize(), 150);
}

function renderSebaran(sebaran) {
  const byKab = sebaran.byKabKota || [];
  const byCab = sebaran.byCabang || [];

  document.getElementById('sebaran-kabkota-tbody').innerHTML = byKab.length
    ? byKab.map(r => `
      <tr>
        <td class="p-2.5 font-medium">${esc(r.kabKota)}</td>
        <td class="p-2.5 text-slate-500">${esc(r.districtId)}</td>
        <td class="p-2.5 text-right font-semibold">${esc(r.total)}</td>
        <td class="p-2.5 text-right">${esc(r.atm)}</td>
        <td class="p-2.5 text-right">${esc(r.crm)}</td>
        <td class="p-2.5 text-right text-emerald-700">${esc(r.macDone)}</td>
      </tr>
    `).join('')
    : '<tr><td colspan="6" class="p-3 text-center text-slate-400">Belum ada data sebaran.</td></tr>';

  document.getElementById('sebaran-cabang-tbody').innerHTML = byCab.length
    ? byCab.map(r => `
      <tr>
        <td class="p-2.5 font-medium">${esc(r.kodeCabang)}</td>
        <td class="p-2.5">${esc(r.namaCabang)}</td>
        <td class="p-2.5 text-slate-500">${esc(r.wilayah || '-')}</td>
        <td class="p-2.5 text-right font-semibold">${esc(r.total)}</td>
        <td class="p-2.5 text-right">${esc(r.atm)}</td>
        <td class="p-2.5 text-right">${esc(r.crm)}</td>
        <td class="p-2.5 text-right text-emerald-700">${esc(r.macDone)}</td>
      </tr>
    `).join('')
    : '<tr><td colspan="7" class="p-3 text-center text-slate-400">Belum ada data cabang.</td></tr>';
}

function renderPetaSebaran(points, meta) {
  const metaEl = document.getElementById('map-meta');
  if (metaEl) {
    metaEl.textContent = `Titik terpetakan: ${meta.totalTitik ?? points.length} | Tanpa koordinat: ${meta.tanpaKoordinat ?? 0}`;
  }

  const mapEl = document.getElementById('atm-map');
  if (!mapEl || !window.L) return;

  if (!state.map) {
    // Default fokus ke Pulau Lombok / NTB
    state.map = L.map('atm-map').setView([-8.65, 116.35], 9);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap'
    }).addTo(state.map);
    state.markersLayer = L.layerGroup().addTo(state.map);
  }

  state.markersLayer.clearLayers();
  const bounds = [];

  points.forEach(pt => {
    const isCrm = pt.jenisMesin === 'CRM';
    const marker = L.circleMarker([pt.lat, pt.lng], {
      radius: 6,
      color: isCrm ? '#0f766e' : '#047857',
      fillColor: isCrm ? '#14b8a6' : '#10b981',
      fillOpacity: 0.85,
      weight: 1.5
    });

    marker.bindPopup(`
      <div class="text-xs space-y-0.5">
        <div class="font-bold">${esc(pt.terminalId)} (${esc(pt.jenisMesin)})</div>
        <div>${esc(pt.lokasiTerminal)}</div>
        <div>Cabang: ${esc(pt.kodeCabang)} - ${esc(pt.namaCabang)}</div>
        <div>Status: ${esc(pt.status)} | MAC: ${pt.macImplemented ? 'TRUE' : 'FALSE'}</div>
      </div>
    `);

    marker.addTo(state.markersLayer);
    bounds.push([pt.lat, pt.lng]);
  });

  if (bounds.length > 0) {
    state.map.fitBounds(bounds, { padding: [24, 24], maxZoom: 13 });
  }
  setTimeout(() => state.map.invalidateSize(), 150);
}

async function loadAtm() {
  try {
    const res = await api('data.list', {}, 'Memuat Data ATM...');
    state.atm = res.data || [];
    populateSelect('atm-filter-status', state.atm.map(r => r['Status']));
    populateSelect('atm-filter-jenis', state.atm.map(r => r['Jenis ATM']));
    populateSelect('atm-filter-cab', state.atm.map(r => r['CAB']));
    renderAtmTable();
  } catch (e) { toast(e.message, 'error'); }
}

function renderAtmTable() {
  const fs = document.getElementById('atm-filter-status')?.value || '';
  const fj = document.getElementById('atm-filter-jenis')?.value || '';
  const fc = document.getElementById('atm-filter-cab')?.value || '';

  const rows = state.atm.filter(r =>
    (!fs || String(r['Status']) === fs) &&
    (!fj || String(r['Jenis ATM']) === fj) &&
    (!fc || String(r['CAB']) === fc)
  );

  const html = rows.map(r => `
    <tr>
      <td class="font-medium">${esc(r['Terminal ID'])}</td>
      <td><span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">${esc(r['Status'])}</span></td>
      <td>${esc(r['Lokasi Terminal'])}</td>
      <td>${esc(r['Jenis ATM'])} / ${esc(r['DENOM'])}</td>
      <td>${esc(r['CAB'])}</td>
      <td>${esc(r['NETWORK'])}</td>
      <td>${esc(r['Is MAC Implemented?'])}</td>
      <td class="text-slate-400">${esc(r['Updated At'])}</td>
      <td class="text-right whitespace-nowrap space-x-2">
        ${canEditAtm() ? `<button onclick="editAtm(${r._rowIndex})" class="text-emerald-700 hover:underline font-medium">Edit</button>` : ''}
        ${canWriteAll() ? `<button onclick="deleteAtm(${r._rowIndex})" class="text-red-600 hover:underline font-medium">Hapus</button>` : ''}
      </td>
    </tr>
  `).join('');

  rebuildDataTable('atm-table', html);
}

window.editAtm = rowIndex => {
  const row = state.atm.find(r => r._rowIndex === rowIndex);
  if (!row) return;
  openFormModal(`Edit ATM ${row['Terminal ID'] || ''}`, ATM_FIELDS, row, async data => {
    await api('data.update', { rowIndex, payload: data }, 'Memperbarui data ATM...');
    toast('Data ATM diperbarui.');
    await loadAtm();
  }, { enableUpload: true, terminalId: row['Terminal ID'] });
};

window.deleteAtm = async rowIndex => {
  const row = state.atm.find(r => r._rowIndex === rowIndex);
  if (!(await confirmDelete(`ATM ${row?.['Terminal ID'] || ''}`))) return;
  try {
    await api('data.delete', { rowIndex }, 'Menghapus data ATM...');
    toast('Data ATM dihapus.');
    await loadAtm();
  } catch (e) { toast(e.message, 'error'); }
};

async function loadBranch() {
  try {
    const res = await api('branch.list', {}, 'Memuat Data Branch...');
    state.branch = res.data || [];
    populateSelect('branch-filter-wilayah', state.branch.map(b => b['Wilayah']));
    populateSelect('branch-filter-tipe', state.branch.map(b => b['Tipe Cabang']));
    renderBranchTable();
  } catch (e) { toast(e.message, 'error'); }
}

function renderBranchTable() {
  const fw = document.getElementById('branch-filter-wilayah')?.value || '';
  const ft = document.getElementById('branch-filter-tipe')?.value || '';

  const rows = state.branch.filter(b =>
    (!fw || String(b['Wilayah']) === fw) &&
    (!ft || String(b['Tipe Cabang']) === ft)
  );

  const html = rows.map(b => `
    <tr>
      <td class="font-medium">${esc(b['Kode Cabang'])}</td>
      <td>${esc(b['Nama Cabang'])}</td>
      <td>${esc(b['Tipe Cabang'])}</td>
      <td>${esc(b['Wilayah'])}</td>
      <td>${esc(b['PIC'])}</td>
      <td>${esc(b['Nomor BA'])}</td>
      <td>${esc(b['Start Date'])} - ${esc(b['End Date'])}</td>
      <td>P: ${esc(b['Is Printed'])} | S: ${esc(b['Is Signed'])}</td>
      <td class="text-right whitespace-nowrap space-x-2">
        ${canWriteAll() ? `<button onclick="editBranch(${b._rowIndex})" class="text-emerald-700 hover:underline font-medium">Edit</button>` : ''}
        ${canWriteAll() ? `<button onclick="deleteBranch(${b._rowIndex})" class="text-red-600 hover:underline font-medium">Hapus</button>` : ''}
      </td>
    </tr>
  `).join('');

  rebuildDataTable('branch-table', html);
}

window.editBranch = rowIndex => {
  const row = state.branch.find(b => b._rowIndex === rowIndex);
  if (!row) return;
  openFormModal(`Edit Branch ${row['Nama Cabang'] || ''}`, BRANCH_FIELDS, row, async data => {
    await api('branch.update', { rowIndex, payload: data }, 'Memperbarui data Branch...');
    toast('Branch diperbarui.');
    await loadBranch();
  });
};

window.deleteBranch = async rowIndex => {
  const row = state.branch.find(b => b._rowIndex === rowIndex);
  if (!(await confirmDelete(`Branch ${row?.['Nama Cabang'] || ''}`))) return;
  try {
    await api('branch.delete', { rowIndex }, 'Menghapus data Branch...');
    toast('Branch dihapus.');
    await loadBranch();
  } catch (e) { toast(e.message, 'error'); }
};

async function loadUsers() {
  try {
    const res = await api('users.list', {}, 'Memuat Data Users...');
    state.users = res.data || [];
    const html = state.users.map(u => `
      <tr>
        <td class="font-medium">${esc(u['Nama Lengkap'])}</td>
        <td>${esc(u['Email'])}</td>
        <td>${esc(u['Jabatan'])}</td>
        <td>${esc(u['Unit Kerja'])}</td>
        <td class="uppercase font-semibold">${esc(u['Role'])}</td>
        <td>${esc(u['Status Aktif'])}</td>
        <td class="text-slate-400">${esc(u['Last Login'])}</td>
        <td class="text-right whitespace-nowrap space-x-2">
          <button onclick="editUser(${u._rowIndex})" class="text-emerald-700 hover:underline font-medium">Edit</button>
          <button onclick="deleteUser(${u._rowIndex})" class="text-red-600 hover:underline font-medium">Hapus</button>
        </td>
      </tr>
    `).join('');
    rebuildDataTable('users-table', html);
  } catch (e) { toast(e.message, 'error'); }
}

window.editUser = rowIndex => {
  const row = state.users.find(u => u._rowIndex === rowIndex);
  if (!row) return;
  openFormModal(`Edit User ${row['Email']}`, USER_FIELDS, row, async data => {
    await api('users.update', { rowIndex, payload: data }, 'Memperbarui data User...');
    toast('User diperbarui.');
    await loadUsers();
  });
};

window.deleteUser = async rowIndex => {
  const row = state.users.find(u => u._rowIndex === rowIndex);
  if (!(await confirmDelete(`user ${row?.['Email'] || ''}`))) return;
  try {
    await api('users.delete', { rowIndex }, 'Menghapus user...');
    toast('User dihapus.');
    await loadUsers();
  } catch (e) { toast(e.message, 'error'); }
};

async function loadAudit() {
  try {
    const res = await api('audit.list', { limit: 200 }, 'Memuat Audit Log...');
    const html = (res.data || []).map(a => `
      <tr>
        <td class="whitespace-nowrap">${esc(a['Timestamp'])}</td>
        <td>${esc(a['User Email'])}</td>
        <td>${esc(a['Role'])}</td>
        <td class="font-semibold">${esc(a['Action'])}</td>
        <td>${esc(a['Target Sheet'])}</td>
        <td>${esc(a['Record Key'])}</td>
        <td>${esc(a['Summary'])}</td>
      </tr>
    `).join('');
    rebuildDataTable('audit-table', html, { order: [[0, 'desc']] });
  } catch (e) { toast(e.message, 'error'); }
}

// =========================================================================
// MODAL & DRIVE UPLOAD
// =========================================================================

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
          const up = await api('upload.attachment', {
            payload: {
              fileName: file.name,
              mimeType: file.type,
              base64Data: reader.result.split(',')[1],
              terminalId: opts.terminalId || 'ATM',
              testType: inp.dataset.target
            }
          }, `Mengunggah ${file.name}...`);
          form.querySelector(`[name="${CSS.escape(inp.dataset.target)}"]`).value = up.url;
          toast('Upload berhasil! Link otomatis terisi.');
        } catch (err) { toast(err.message, 'error'); }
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
    } catch (e) {
      Swal.fire({ icon: 'error', title: 'Gagal Menyimpan', text: e.message });
    }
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
