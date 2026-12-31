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

const LAMPIRAN_FIELDS = [
  'Lampiran Cek Saldo',
  'Lampiran Cek Mutasi',
  'Lampiran Tarik Tunai',
  'Lampiran Transfer (On / Off us)',
  'Lampiran Setor Tunai'
];

const ATM_FIELDS = [
  'Terminal ID', 'Bank ID', 'Status', 'Ownership Type', 'Tipe Mesin',
  'Lokasi Terminal', 'Lokasi_Terminal', 'District_ID', 'Stand ATM', 'Location',
  'PORT', 'IP ADDR ATM', 'Subnet mask', 'IP Gateway', 'IP HOST SWITCHING',
  'Jenis ATM', 'DENOM', 'CAB', 'IA', 'CIT', 'M-KEY', 'NETWORK', 'Serial No.',
  'procurement_code', 'Teknisi 1', 'Teknisi 2', 'Teknisi Cadangan', 'Keterangan'
];

const BRANCH_FIELDS = [
  'Kode Cabang', 'Nama Cabang', 'Tipe Cabang', 'Status', 'PIC', 'Jabatan PIC',
  'Nama Pejabat', 'Jabatan Pejabat', 'Sebaran', 'Wilayah', 'Nomor BA',
  'Start Date', 'End Date', 'Is Printed', 'Is Signed'
];

const USER_FIELDS = [
  'Nama Lengkap', 'Email', 'Jabatan', 'Unit Kerja', 'Role', 'Status Aktif'
];

// Metadata tipe data untuk validasi & widget form Create/Update
const FIELD_SCHEMAS = {
  // ---- Integer ----
  'Bank ID': { type: 'integer', placeholder: '128' },
  'District_ID': { type: 'integer', placeholder: '7103' },
  'PORT': { type: 'integer', min: 1, max: 65535, placeholder: '6335' },
  'year': { type: 'integer', min: 2000, max: 2100 },
  'total_atm': { type: 'integer', min: 0 },
  'tests_completed': { type: 'integer', min: 0, max: 5 },
  'No_Urut': { type: 'integer', min: 1 },

  // ---- Kode String dengan leading zero (WAJIB text agar nol tidak hilang) ----
  'Terminal ID': { type: 'code', placeholder: '00002135', inputmode: 'numeric' },
  'CAB': { type: 'code', placeholder: '002', inputmode: 'numeric' },
  'IA': { type: 'code', placeholder: '001010601003', inputmode: 'numeric' },
  'CIT': { type: 'code', placeholder: '001010501303', inputmode: 'numeric' },
  'Kode Cabang': { type: 'code', placeholder: '001', inputmode: 'numeric' },

  // ---- Format khusus String ----
  'Email': { type: 'email', placeholder: 'nama@bankntbsyariah.co.id' },
  'Location': { type: 'gps', placeholder: '-8.650136, 116.528123' },
  'IP ADDR ATM': { type: 'ip', placeholder: '199.97.36.162' },
  'Subnet mask': { type: 'ip', placeholder: '255.255.255.0' },
  'IP Gateway': { type: 'ip', placeholder: '199.97.36.161' },
  'IP HOST SWITCHING': { type: 'ip', placeholder: '10.14.29.78' },
  'Keterangan': { type: 'textarea' },
  'notes': { type: 'textarea' },
  'Temuan_Catatan': { type: 'textarea' },
  'Catatan_Umum': { type: 'textarea' },

  // ---- Date (YYYY-MM-DD) ----
  'Start Date': { type: 'date' },
  'End Date': { type: 'date' },
  'Tanggal': { type: 'date' },

  // ---- Boolean ----
  'Is Printed': { type: 'boolean' },
  'Is Signed': { type: 'boolean' },
  'Status Aktif': { type: 'boolean' },
  'Is MAC Implemented?': { type: 'boolean' },
  'is_mac_implemented': { type: 'boolean' },

  // ---- Select / Enum ----
  'Tipe Mesin': { type: 'select', options: ['ATM', 'CRM'] },
  'Tipe Cabang': { type: 'select', options: ['KC', 'KCP'] },
  'Status': { type: 'select', options: ['Active', 'Inactive', 'Closed'] },
  'Role': { type: 'select', options: ['superadmin', 'admin', 'ops', 'teknisi', 'viewer'] },
  'M-KEY': { type: 'select', label: 'M-KEY (Master Key)', options: ['SINGLE DES', 'TRIPLE DES'] }
};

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

  ['atm-filter-status', 'atm-filter-tipe', 'atm-filter-ownership', 'atm-filter-cab'].forEach(id => {
    on(id, 'onchange', renderAtmTable);
  });
  on('atm-reset-filter', 'onclick', () => {
    ['atm-filter-status', 'atm-filter-tipe', 'atm-filter-ownership', 'atm-filter-cab'].forEach(id => {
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

    const kpis = [
      ['Total Mesin', data.totalMesin ?? 0, 'text-slate-900'],
      ['Total ATM', data.totalAtm ?? 0, 'text-emerald-700'],
      ['Total CRM', data.totalCrm ?? 0, 'text-teal-700']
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
        <td class="p-2.5 text-slate-700">${esc(r.pulau || '-')}</td>
        <td class="p-2.5 font-medium text-slate-600">${esc(r.kabKota || '-')}</td>
        <td class="p-2.5 text-right font-semibold">${esc(r.total ?? 0)}</td>
        <td class="p-2.5 text-right">${esc(r.atm ?? 0)}</td>
        <td class="p-2.5 text-right">${esc(r.crm ?? 0)}</td>
      </tr>
    `).join('')
    : '<tr><td colspan="5" class="p-3 text-center text-slate-400">Belum ada data sebaran.</td></tr>';

  document.getElementById('sebaran-cabang-tbody').innerHTML = byCab.length
    ? byCab.map(r => `
      <tr>
        <td class="p-2.5 font-medium">${esc(r.kodeCabang || '-')}</td>
        <td class="p-2.5">${esc(r.namaCabang || '-')}</td>
        <td class="p-2.5 text-slate-600">${esc(r.pulau || '-')}</td>
        <td class="p-2.5 text-slate-600">${esc(r.kabKota || '-')}</td>
        <td class="p-2.5 text-right font-semibold">${esc(r.total ?? 0)}</td>
        <td class="p-2.5 text-right">${esc(r.atm ?? 0)}</td>
        <td class="p-2.5 text-right">${esc(r.crm ?? 0)}</td>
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

function padCabCode_(val) {
  const s = String(val ?? '').trim();
  if (!s) return '';
  return /^\d+$/.test(s) && s.length < 3 ? s.padStart(3, '0') : s;
}

function buildBranchLookup_() {
  const map = new Map();
  (state.branch || []).forEach(b => {
    const code = padCabCode_(b['Kode Cabang']);
    if (code) {
      map.set(code, String(b['Nama Cabang'] || '').trim());
    }
  });
  return map;
}

function formatCabDisplay_(cabVal, branchMap) {
  const code = padCabCode_(cabVal);
  if (!code) return '-';
  const desc = branchMap.get(code);
  return desc ? `${code} - ${desc}` : code;
}

function actionIconBtn_(type, onClickExpr, title, colorClass) {
  const icons = {
    detail: `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/><circle cx="12" cy="12" r="3"/></svg>`,
    edit: `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z"/></svg>`,
    delete: `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"/></svg>`
  };

  return `
    <button type="button"
      onclick="${onClickExpr}"
      title="${esc(title)}"
      aria-label="${esc(title)}"
      class="inline-flex items-center justify-center p-1.5 rounded-lg hover:bg-slate-100 ${colorClass} transition-colors">
      ${icons[type]}
    </button>
  `;
}

async function loadAtm() {
  try {
    if (!state.branch?.length) {
      try {
        const br = await api('branch.list');
        state.branch = br.data || [];
      } catch (_) {}
    }

    const res = await api('data.list', {}, 'Memuat Data ATM...');
    state.atm = res.data || [];

    populateSelect('atm-filter-status', state.atm.map(r => r['Status']));
    populateSelect('atm-filter-tipe', state.atm.map(r => r['Tipe Mesin']));
    populateSelect('atm-filter-ownership', state.atm.map(r => r['Ownership Type']));
    populateSelect('atm-filter-cab', state.atm.map(r => padCabCode_(r['CAB'])));
    renderAtmTable();
  } catch (e) { toast(e.message, 'error'); }
}

function renderAtmTable() {
  const fs = document.getElementById('atm-filter-status')?.value || '';
  const ft = document.getElementById('atm-filter-tipe')?.value || '';
  const fo = document.getElementById('atm-filter-ownership')?.value || '';
  const fc = document.getElementById('atm-filter-cab')?.value || '';
  const branchMap = buildBranchLookup_();

  const rows = state.atm.filter(r => {
    const cabCode = padCabCode_(r['CAB']);
    return (
      (!fs || String(r['Status'] || '').trim() === fs) &&
      (!ft || String(r['Tipe Mesin'] || '').trim() === ft) &&
      (!fo || String(r['Ownership Type'] || '').trim() === fo) &&
      (!fc || cabCode === fc)
    );
  });

  const html = rows.map(r => {
    const cabLabel = formatCabDisplay_(r['CAB'], branchMap);
    const statusBadge = /active|aktif|online/i.test(String(r['Status'] || ''))
      ? 'bg-emerald-50 text-emerald-700'
      : 'bg-slate-100 text-slate-700';

    return `
      <tr>
        <td class="font-medium whitespace-nowrap">${esc(r['Terminal ID'])}</td>
        <td><span class="px-2 py-0.5 rounded-full ${statusBadge}">${esc(r['Status'])}</span></td>
        <td>${esc(r['Ownership Type'])}</td>
        <td class="font-semibold">${esc(r['Tipe Mesin'] || '-')}</td>
        <td>${esc(r['Lokasi Terminal'])}</td>
        <td>${esc(r['Lokasi_Terminal'])}</td>
        <td>${esc(r['Stand ATM'])}</td>
        <td>${esc(r['Jenis ATM'])}</td>
        <td>${esc(r['DENOM'])}</td>
        <td class="whitespace-nowrap">${esc(cabLabel)}</td>
        <td class="text-right whitespace-nowrap">
          <div class="inline-flex items-center justify-end gap-1">
            ${actionIconBtn_('detail', `detailAtm(${r._rowIndex})`, 'Detail ATM', 'text-slate-600')}
            ${canEditAtm() ? actionIconBtn_('edit', `editAtm(${r._rowIndex})`, 'Edit ATM', 'text-emerald-700') : ''}
            ${canWriteAll() ? actionIconBtn_('delete', `deleteAtm(${r._rowIndex})`, 'Hapus ATM', 'text-red-600') : ''}
          </div>
        </td>
      </tr>
    `;
  }).join('');

  rebuildDataTable('atm-table', html);
}

function parseLatLngDetail_(val) {
  if (!val) return null;
  const m = String(val).trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

const ATM_DETAIL_GROUPS = [
  {
    title: 'Identitas & Status',
    fields: ['Terminal ID', 'Bank ID', 'Status', 'Ownership Type', 'Tipe Mesin', 'CAB']
  },
  {
    title: 'Lokasi & Pengadaan',
    fields: ['Lokasi Terminal', 'Lokasi_Terminal', 'District_ID', 'Stand ATM', 'procurement_code', 'Serial No.']
  },
  {
    title: 'Mesin & Keamanan',
    fields: ['Jenis ATM', 'DENOM', 'M-KEY']
  },
  {
    title: 'Jaringan',
    fields: ['PORT', 'IP ADDR ATM', 'Subnet mask', 'IP Gateway', 'IP HOST SWITCHING', 'NETWORK']
  },
  {
    title: 'Kode Operasional & Teknisi',
    fields: ['IA', 'CIT', 'Teknisi 1', 'Teknisi 2', 'Teknisi Cadangan']
  },
  {
    title: 'Keterangan',
    fields: ['Keterangan'],
    fullRow: true
  }
];

function renderCompactDetailCard_(field, row, branchMap) {
  let val = row[field] ?? '';
  if (field === 'CAB') val = formatCabDisplay_(row['CAB'], branchMap);
  if (field === 'M-KEY') val = normalizeMasterKey_(val);

  const rawText = String(val || '-');
  const isUrl = /^https?:\/\//i.test(rawText.trim());
  const valueHtml = isUrl
    ? `<a href="${esc(rawText)}" target="_blank" rel="noopener" title="${esc(rawText)}" class="text-emerald-700 underline truncate block">Buka Lampiran</a>`
    : `<span title="${esc(rawText)}" class="text-slate-800 truncate block">${esc(rawText)}</span>`;

  return `
    <div class="border border-slate-200 rounded px-2 py-1 bg-slate-50/70 min-w-0">
      <div class="text-[10px] leading-tight text-slate-500 truncate">${esc(field)}</div>
      <div class="text-[11px] leading-snug font-medium mt-0.5">${valueHtml}</div>
    </div>
  `;
}

window.detailAtm = rowIndex => {
  const row = state.atm.find(r => r._rowIndex === rowIndex);
  if (!row) return;

  const branchMap = buildBranchLookup_();
  const coords = parseLatLngDetail_(row['Location']);

  const groupedSet = new Set(ATM_DETAIL_GROUPS.flatMap(g => g.fields));
  const extraFields = ATM_FIELDS.filter(f => f !== 'Location' && !groupedSet.has(f));
  const groups = extraFields.length
    ? [...ATM_DETAIL_GROUPS, { title: 'Lainnya', fields: extraFields }]
    : ATM_DETAIL_GROUPS;

  const groupsHtml = groups.map(group => {
    const colsClass = group.fields.length === 1
      ? 'grid-cols-1'
      : 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-6';

    const cardsHtml = group.fields
      .map(field => renderCompactDetailCard_(field, row, branchMap))
      .join('');

    return `
      <div class="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white">
        <div class="text-[10px] font-semibold text-emerald-800 uppercase tracking-wide mb-1">
          ${esc(group.title)}
        </div>
        <div class="grid ${colsClass} gap-1.5">
          ${cardsHtml}
        </div>
      </div>
    `;
  }).join('');

  const mapsUrl = coords
    ? `https://www.google.com/maps?q=${coords.lat},${coords.lng}`
    : '';

  const mapBlockHtml = `
    <div class="border border-slate-200 rounded-lg p-2 bg-white flex flex-col h-full min-h-[280px]">
      <div class="flex items-center justify-between gap-1.5 mb-1.5 shrink-0">
        <span class="text-[11px] font-semibold text-emerald-800">Peta Lokasi</span>
        ${
          mapsUrl
            ? `<a href="${mapsUrl}" target="_blank" rel="noopener" class="text-[10px] text-emerald-700 hover:underline font-medium">Google Maps</a>`
            : `<span class="text-[10px] text-slate-400">No GPS</span>`
        }
      </div>
      <div class="text-[10px] font-mono text-slate-500 truncate mb-1.5 shrink-0" title="${esc(row['Location'] || '')}">
        ${esc(row['Location'] || 'Koordinat belum tersedia')}
      </div>
      ${
        coords && window.L
          ? `<div id="detail-atm-map" class="flex-1 w-full min-h-[220px] rounded border border-slate-200 z-0"></div>`
          : `<div class="flex-1 flex items-center justify-center rounded border border-dashed border-slate-200 bg-slate-50 text-[11px] text-slate-400 text-center px-2">
               ${row['Location'] ? `Format tidak valid: ${esc(row['Location'])}` : 'Latitude / Longitude belum diisi.'}
             </div>`
      }
    </div>
  `;

  let detailMap = null;

  Swal.fire({
    title: `Detail ATM ${row['Terminal ID'] || ''}`,
    html: `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-2.5 text-left items-stretch">
        <div class="lg:col-span-8 space-y-1.5 min-w-0">${groupsHtml}</div>
        <div class="lg:col-span-4 min-w-0">${mapBlockHtml}</div>
      </div>
    `,
    width: '94vw',
    padding: '0.75rem',
    customClass: {
      title: '!text-sm !font-bold !text-slate-900 !mb-2 !pt-0',
      actions: '!mt-2.5 !mb-0'
    },
    confirmButtonColor: '#047857',
    confirmButtonText: 'Tutup',
    didOpen: () => {
      if (!coords || !window.L) return;
      const mapContainer = document.getElementById('detail-atm-map');
      if (!mapContainer) return;

      detailMap = L.map(mapContainer).setView([coords.lat, coords.lng], 16);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap'
      }).addTo(detailMap);

      L.circleMarker([coords.lat, coords.lng], {
        radius: 7,
        color: '#047857',
        fillColor: '#10b981',
        fillOpacity: 0.9,
        weight: 2
      })
        .addTo(detailMap)
        .bindPopup(`<div class="text-xs font-semibold">${esc(row['Terminal ID'] || '-')}</div>`)
        .openPopup();

      setTimeout(() => detailMap && detailMap.invalidateSize(), 120);
    },
    willClose: () => {
      if (detailMap) {
        detailMap.remove();
        detailMap = null;
      }
    }
  });
};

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

function toBoolVal_(val) {
  if (val === true || val === 1) return true;
  const s = String(val ?? '').trim().toLowerCase();
  return ['true', 'yes', 'ya', 'aktif', 'active', '1', 'sudah', 'printed', 'signed'].includes(s);
}

function toDateInputVal_(val) {
  if (!val) return '';
  const s = String(val).trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
}

function validateAndCoercePayload_(fields, formEl) {
  const data = {};
  for (const f of fields) {
    const schema = FIELD_SCHEMAS[f] || { type: 'text' };
    const el = formEl.querySelector(`[name="${CSS.escape(f)}"]`);
    if (!el) continue;

    if (schema.type === 'boolean') {
      data[f] = el.checked ? 'TRUE' : 'FALSE';
      continue;
    }

    const raw = String(el.value ?? '').trim();

    if (schema.type === 'integer') {
      if (raw === '') {
        data[f] = '';
      } else {
        const n = Number(raw);
        if (!Number.isInteger(n)) {
          throw new Error(`Kolom "${f}" harus berupa bilangan bulat (Integer).`);
        }
        data[f] = n;
      }
      continue;
    }

    if (schema.type === 'gps' && raw !== '') {
      if (!/^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(raw)) {
        throw new Error(`Kolom "${f}" harus berformat koordinat "lat, lng" (contoh: -8.650136, 116.528123).`);
      }
    }

    if (schema.type === 'email' && raw !== '') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
        throw new Error(`Kolom "${f}" harus berupa alamat email yang valid.`);
      }
    }

    // Pastikan kode leading-zero (Terminal ID, CAB, IA, CIT, Kode Cabang) tetap string
    data[f] = f === 'M-KEY' ? normalizeMasterKey_(raw) : raw;
  }
  return data;
}

function normalizeMasterKey_(val) {
  const s = String(val ?? '').trim();
  if (!s) return '';
  const compact = s.toUpperCase().replace(/[\s_-]+/g, '');
  if (compact === '3DES' || compact === 'TRIPPLEDES' || compact === 'TRIPLEDES') {
    return 'TRIPLE DES';
  }
  if (compact === 'SINGLEDES' || compact === '1DES') {
    return 'SINGLE DES';
  }
  return s.toUpperCase();
}

function openFormModal(title, fields, values, onSave, opts = {}) {
  document.getElementById('modal-title').textContent = title;
  const form = document.getElementById('modal-form');

  form.innerHTML = fields.map(f => {
    const schema = FIELD_SCHEMAS[f] || { type: 'text' };
    const val = values[f] ?? '';
    const isLampiran = opts.enableUpload && LAMPIRAN_FIELDS.includes(f);

    if (schema.type === 'boolean') {
      const checked = toBoolVal_(val) ? 'checked' : '';
      return `
        <label class="flex items-center justify-between gap-3 px-3 py-2 border rounded-lg bg-slate-50 cursor-pointer">
          <span class="text-xs font-medium text-slate-700">${esc(f)}</span>
          <input type="checkbox" name="${esc(f)}" ${checked} class="h-4 w-4 accent-emerald-700 rounded" />
        </label>`;
    }

    if (schema.type === 'select') {
      const currentRaw = String(val).trim();
      const current = f === 'M-KEY' ? normalizeMasterKey_(currentRaw) : currentRaw;
      const optsList = schema.options.includes(current) || !current
        ? schema.options
        : [current, ...schema.options];
      const labelText = schema.label || f;
      return `
        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium text-slate-600">${esc(labelText)}</label>
          <select name="${esc(f)}" class="px-3 py-1.5 border rounded-lg text-sm bg-white">
            <option value="">-- Pilih ${esc(labelText)} --</option>
            ${optsList.map(o => `<option value="${esc(o)}" ${o === current ? 'selected' : ''}>${esc(o)}</option>`).join('')}
          </select>
        </div>`;
    }

    if (schema.type === 'textarea') {
      return `
        <div class="flex flex-col gap-1 sm:col-span-2">
          <label class="text-xs font-medium text-slate-600">${esc(f)}</label>
          <textarea name="${esc(f)}" rows="2" class="px-3 py-1.5 border rounded-lg text-sm">${esc(val)}</textarea>
        </div>`;
    }

    if (schema.type === 'date') {
      return `
        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium text-slate-600">${esc(f)}</label>
          <input type="date" name="${esc(f)}" value="${esc(toDateInputVal_(val))}" class="px-3 py-1.5 border rounded-lg text-sm" />
        </div>`;
    }

    if (schema.type === 'integer') {
      const minAttr = schema.min !== undefined ? `min="${schema.min}"` : '';
      const maxAttr = schema.max !== undefined ? `max="${schema.max}"` : '';
      return `
        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium text-slate-600">${esc(f)} <span class="text-[10px] text-slate-400">(Angka)</span></label>
          <input type="number" step="1" ${minAttr} ${maxAttr} name="${esc(f)}" value="${esc(val)}" placeholder="${esc(schema.placeholder || '')}" class="px-3 py-1.5 border rounded-lg text-sm" />
        </div>`;
    }

    const inputType = schema.type === 'email' ? 'email' : 'text';
    const inputMode = schema.inputmode ? `inputmode="${schema.inputmode}"` : '';
    const hint = schema.type === 'code'
      ? '<span class="text-[10px] text-slate-400">(Kode teks / leading zero)</span>'
      : schema.type === 'gps'
        ? '<span class="text-[10px] text-slate-400">(lat, lng)</span>'
        : schema.type === 'ip'
          ? '<span class="text-[10px] text-slate-400">(IP)</span>'
          : '';

    return `
      <div class="flex flex-col gap-1">
        <label class="text-xs font-medium text-slate-600">${esc(f)} ${hint}</label>
        <input type="${inputType}" ${inputMode} name="${esc(f)}" value="${esc(val)}" placeholder="${esc(schema.placeholder || '')}" class="px-3 py-1.5 border rounded-lg text-sm" />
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
    try {
      const data = validateAndCoercePayload_(fields, form);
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
