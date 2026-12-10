import { Role, RoleId, RoleMenuPermissions, User } from '../types';

export interface MenuDefinition {
  id: string;
  label: string;
  group: 'main' | 'master' | 'pelaksanaan' | 'surat-tugas' | 'sistem';
  groupLabel: string;
}

export const ROLE_ID_BY_ROLE: Record<Role, RoleId> = {
  admin: 1,
  asesor: 2,
  asesi: 3,
  pimpinan: 4, // 4 = Admin LSP
  adminTUK: 5
};

export const getRoleIdFromRole = (role: Role): RoleId => ROLE_ID_BY_ROLE[role] || 3;

export const normalizeRoleFromDb = (rawRole: unknown, rawRoleId?: unknown): Role => {
  if (typeof rawRole === 'string') {
    const cleaned = rawRole.trim();
    const lower = cleaned.toLowerCase();
    if (cleaned === 'admin' || lower === 'admin') return 'admin';
    if (cleaned === 'asesor' || lower === 'asesor') return 'asesor';
    if (cleaned === 'asesi' || lower === 'asesi') return 'asesi';
    if (cleaned === 'pimpinan' || lower === 'pimpinan' || lower === 'adminlsp' || lower === 'admin_lsp' || lower === 'admin lsp') {
      return 'pimpinan';
    }
    if (cleaned === 'adminTUK' || lower === 'admintuk' || lower === 'admin_tuk' || lower === 'admin tuk') {
      return 'adminTUK';
    }
  }
  const numId = Number(rawRoleId);
  if (numId === 1) return 'admin';
  if (numId === 2) return 'asesor';
  if (numId === 3) return 'asesi';
  if (numId === 4) return 'pimpinan';
  if (numId === 5) return 'adminTUK';
  return 'asesi';
};

export const ALL_MENU_ITEMS: MenuDefinition[] = [
  // Main Menu
  { id: 'dashboard', label: 'Dashboard Utama', group: 'main', groupLabel: 'Menu Utama' },
  { id: 'ujian-online', label: 'Ujian Online (CBT)', group: 'main', groupLabel: 'Menu Utama' },

  // Master Data
  { id: 'master-user', label: 'Data User', group: 'master', groupLabel: 'Master Data' },
  { id: 'master-asesi', label: 'Data Asesi', group: 'master', groupLabel: 'Master Data' },
  { id: 'master-asesor', label: 'Data Asesor', group: 'master', groupLabel: 'Master Data' },
  { id: 'master-skema', label: 'Skema Sertifikasi', group: 'master', groupLabel: 'Master Data' },
  { id: 'master-unit', label: 'Unit Kompetensi', group: 'master', groupLabel: 'Master Data' },
  { id: 'master-elemen', label: 'Elemen Kompetensi', group: 'master', groupLabel: 'Master Data' },
  { id: 'master-kuk', label: 'KUK (Kriteria Unjuk Kerja)', group: 'master', groupLabel: 'Master Data' },
  { id: 'master-pokja', label: 'Kelompok Kerja', group: 'master', groupLabel: 'Master Data' },
  { id: 'master-muk', label: 'Master MUK', group: 'master', groupLabel: 'Master Data' },
  { id: 'master-tuk', label: 'Tempat Uji Kompetensi (TUK)', group: 'master', groupLabel: 'Master Data' },

  // Pelaksanaan Sertifikasi
  { id: 'pelaksanaan-jadwal', label: 'Jadwal Uji Kompetensi', group: 'pelaksanaan', groupLabel: 'Pelaksanaan Sertifikasi' },
  { id: 'pelaksanaan-pendaftaran', label: 'Pendaftaran Asesi', group: 'pelaksanaan', groupLabel: 'Pelaksanaan Sertifikasi' },
  { id: 'pelaksanaan-apl01', label: 'APL 01 (Permohonan)', group: 'pelaksanaan', groupLabel: 'Pelaksanaan Sertifikasi' },
  { id: 'pelaksanaan-apl01-daftar', label: 'APL 01 (Daftar Permohonan)', group: 'pelaksanaan', groupLabel: 'Pelaksanaan Sertifikasi' },
  { id: 'pelaksanaan-apl01-asesor', label: 'APL 01 (Daftar Asesi yang Ditugaskan)', group: 'pelaksanaan', groupLabel: 'Pelaksanaan Sertifikasi' },
  { id: 'pelaksanaan-apl02', label: 'APL 02 (Asesmen Mandiri)', group: 'pelaksanaan', groupLabel: 'Pelaksanaan Sertifikasi' },
  { id: 'pelaksanaan-mapa01', label: 'FR.MAPA.01 (Perencanaan)', group: 'pelaksanaan', groupLabel: 'Pelaksanaan Sertifikasi' },
  { id: 'pelaksanaan-mapa02', label: 'FR.MAPA.02 (Peta Asesmen)', group: 'pelaksanaan', groupLabel: 'Pelaksanaan Sertifikasi' },
  { id: 'pelaksanaan-ak01', label: 'FR.AK.01 (Persetujuan Asesmen)', group: 'pelaksanaan', groupLabel: 'Pelaksanaan Sertifikasi' },
  { id: 'pelaksanaan-ia01', label: 'FR.IA.01 (Ceklis Observasi)', group: 'pelaksanaan', groupLabel: 'Pelaksanaan Sertifikasi' },
  { id: 'pelaksanaan-ia02', label: 'FR.IA.02 (Tugas Praktik Demonstrasi)', group: 'pelaksanaan', groupLabel: 'Pelaksanaan Sertifikasi' },
  { id: 'pelaksanaan-ia03', label: 'FR.IA.03 (Pertanyaan Pendukung)', group: 'pelaksanaan', groupLabel: 'Pelaksanaan Sertifikasi' },
  { id: 'pelaksanaan-ia05', label: 'FR.IA.05 (Pertanyaan Tertulis)', group: 'pelaksanaan', groupLabel: 'Pelaksanaan Sertifikasi' },
  { id: 'pelaksanaan-umpanbalik', label: 'FR.AK.03 (Umpan Balik Asesi)', group: 'pelaksanaan', groupLabel: 'Pelaksanaan Sertifikasi' },
  { id: 'pelaksanaan-keputusan', label: 'Keputusan Asesmen (K/BK)', group: 'pelaksanaan', groupLabel: 'Pelaksanaan Sertifikasi' },

  // Surat Tugas Asesor
  { id: 'surat-tugas-daftar', label: 'Daftar Surat Tugas', group: 'surat-tugas', groupLabel: 'Surat Tugas Asesor' },
  { id: 'surat-tugas-buat', label: 'Buat Surat Tugas', group: 'surat-tugas', groupLabel: 'Surat Tugas Asesor' },
  { id: 'surat-tugas-riwayat', label: 'Riwayat Surat Tugas', group: 'surat-tugas', groupLabel: 'Surat Tugas Asesor' },

  // Sertifikat, Laporan & Pengaturan
  { id: 'sertifikat', label: 'Penerbitan Sertifikat', group: 'sistem', groupLabel: 'Sertifikat, Laporan & Sistem' },
  { id: 'laporan', label: 'Laporan & Rekapitulasi', group: 'sistem', groupLabel: 'Sertifikat, Laporan & Sistem' },
  { id: 'database-drive', label: 'Database Sheet & Drive', group: 'sistem', groupLabel: 'Sertifikat, Laporan & Sistem' },
  { id: 'manual-book', label: 'Manual Book & Panduan', group: 'sistem', groupLabel: 'Sertifikat, Laporan & Sistem' },
  { id: 'pengaturan-role', label: 'Pengaturan Menu Role', group: 'sistem', groupLabel: 'Sertifikat, Laporan & Sistem' },
  { id: 'pengaturan', label: 'Pengaturan Sistem', group: 'sistem', groupLabel: 'Sertifikat, Laporan & Sistem' }
];

export const ALL_MENU_IDS = ALL_MENU_ITEMS.map((m) => m.id);

export const DEFAULT_ROLE_PERMISSIONS: RoleMenuPermissions = {
  // Admin selalu terbuka semua menu
  admin: [...ALL_MENU_IDS],
  adminTUK: [
    'dashboard',
    'master-asesi',
    'master-tuk',
    'master-skema',
    'pelaksanaan-jadwal',
    'pelaksanaan-pendaftaran',
    'ujian-online',
    'pelaksanaan-apl01',
    'pelaksanaan-keputusan',
    'sertifikat',
    'laporan',
    'database-drive',
    'manual-book'
  ],
  asesor: [
    'dashboard',
    'ujian-online',
    'master-asesi',
    'pelaksanaan-jadwal',
    'pelaksanaan-apl01',
    'pelaksanaan-apl01-asesor',
    'pelaksanaan-apl02',
    'pelaksanaan-mapa01',
    'pelaksanaan-mapa02',
    'pelaksanaan-ak01',
    'pelaksanaan-ia01',
    'pelaksanaan-ia02',
    'pelaksanaan-ia03',
    'pelaksanaan-ia05',
    'pelaksanaan-umpanbalik',
    'pelaksanaan-keputusan',
    'surat-tugas-daftar',
    'surat-tugas-riwayat',
    'laporan',
    'manual-book'
  ],
  asesi: [
    'dashboard',
    'ujian-online',
    'pelaksanaan-jadwal',
    'pelaksanaan-pendaftaran',
    'pelaksanaan-apl01',
    'pelaksanaan-apl02',
    'pelaksanaan-ak01',
    'pelaksanaan-ia02',
    'pelaksanaan-ia05',
    'pelaksanaan-umpanbalik',
    'pelaksanaan-keputusan',
    'sertifikat',
    'manual-book'
  ],
  pimpinan: [
    'dashboard',
    'master-asesi',
    'master-asesor',
    'master-skema',
    'pelaksanaan-jadwal',
    'pelaksanaan-umpanbalik',
    'pelaksanaan-keputusan',
    'surat-tugas-daftar',
    'surat-tugas-riwayat',
    'sertifikat',
    'laporan',
    'manual-book'
  ]
};

export const ROLE_META: Record<
  Role,
  { label: string; shortLabel: string; description: string; badgeClass: string; roleId: RoleId }
> = {
  admin: {
    label: 'Administrator LSP',
    shortLabel: 'Admin',
    description: 'Akses penuh ke seluruh menu sistem (selalu terbuka semua).',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    roleId: 1
  },
  adminTUK: {
    label: 'Admin TUK',
    shortLabel: 'Admin TUK',
    description: 'Pengelola Tempat Uji Kompetensi, jadwal uji, fasilitas TUK, dan peserta.',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    roleId: 5
  },
  asesor: {
    label: 'Asesor Penguji',
    shortLabel: 'Asesor',
    description: 'Asesor kompetensi untuk verifikasi APL, MAPA, instrumen IA/AK, dan keputusan K/BK.',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    roleId: 2
  },
  asesi: {
    label: 'Asesi / Peserta',
    shortLabel: 'Asesi',
    description: 'Peserta sertifikasi untuk pendaftaran APL-01/02, jadwal uji, ujian CBT, dan sertifikat.',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    roleId: 3
  },
  pimpinan: {
    label: 'Admin LSP / Pimpinan',
    shortLabel: 'Admin LSP',
    description: 'Pemantauan eksekutif LSP, sertifikat, dan laporan rekapitulasi.',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    roleId: 4
  }
};

export const DEMO_USERS_BY_ROLE: Record<Role, User> = {
  admin: {
    id: 'USR-ADM-01',
    name: 'Administrator LSP',
    username: 'admin.lsp',
    email: 'admin.lsp@unindra.ac.id',
    role: 'admin',
    role_id: 1,
    is_active: true,
    npmNidn: '10928371'
  },
  adminTUK: {
    id: 'USR-TUK-01',
    name: 'Sri Rahayu, S.T., M.Kom. (Admin TUK)',
    username: 'admintuk.kb',
    email: 'tuk.kampusb@unindra.ac.id',
    role: 'adminTUK',
    role_id: 5,
    is_active: true,
    npmNidn: 'TUK-UNINDRA-KB'
  },
  asesor: {
    id: 'USR-ASR-01',
    name: 'Dr. Ir. Hendra Saputra, M.T.',
    username: 'hendra.asesor',
    email: 'hendra.saputra@unindra.ac.id',
    role: 'asesor',
    role_id: 2,
    is_active: true,
    asesorId: 'ASR-001',
    npmNidn: 'MET.000.002938 2021'
  },
  asesi: {
    id: 'USR-ASI-01',
    name: 'Rizky Pratama Kurniawan',
    username: '202243500123',
    email: 'rizky.pratama@unindra.ac.id',
    role: 'asesi',
    role_id: 3,
    is_active: true,
    asesiId: 'ASI-2026-001',
    id_pendaftaran: 'ASI-2026-001',
    npmNidn: '202243500123',
    prodi: 'Teknik Informatika (S1)'
  },
  pimpinan: {
    id: 'USR-PIM-01',
    name: 'Ketua LSP UNINDRA',
    username: 'ketua.lsp',
    email: 'ketua.lsp@unindra.ac.id',
    role: 'pimpinan',
    role_id: 4,
    is_active: true,
    npmNidn: 'LSP-001'
  }
};

const STORAGE_KEY = 'lsp_unindra_role_menu_permissions_v1';
const MIGRATION_KEY = 'lsp_unindra_role_menu_apl01_asesor_v1';
const AK01_ASESI_MIGRATION_KEY = 'lsp_unindra_role_menu_ak01_asesi_v1';
const IA02_ASESI_MIGRATION_KEY = 'lsp_unindra_role_menu_ia02_asesi_v1';
const IA05_ASESI_MIGRATION_KEY = 'lsp_unindra_role_menu_ia05_asesi_v1';
const AK03_UMPANBALIK_MIGRATION_KEY = 'lsp_unindra_role_menu_ak03_umpanbalik_v1';
const AK02_KEPUTUSAN_MIGRATION_KEY = 'lsp_unindra_role_menu_ak02_keputusan_v1';
const SURAT_TUGAS_MIGRATION_KEY = 'lsp_unindra_role_menu_surat_tugas_v1';
const MANUAL_BOOK_MIGRATION_KEY = 'lsp_unindra_role_menu_manual_book_v1';

export const ensureSuratTugasDefaultPermissions = (
  perms: RoleMenuPermissions
): RoleMenuPermissions => {
  const nonAdminIds = [
    ...(perms.adminTUK || []),
    ...(perms.asesor || []),
    ...(perms.asesi || []),
    ...(perms.pimpinan || [])
  ];
  const hasAnySuratTugas = nonAdminIds.some((id) => id.startsWith('surat-tugas-'));
  const normalizedAdmin = [...ALL_MENU_IDS];
  const appendManualBook = (list: string[] = []): string[] =>
    list.includes('manual-book') ? list : [...list, 'manual-book'];

  if (hasAnySuratTugas) {
    return {
      ...perms,
      admin: normalizedAdmin,
      adminTUK: appendManualBook(perms.adminTUK),
      asesor: appendManualBook(perms.asesor),
      asesi: appendManualBook(perms.asesi),
      pimpinan: appendManualBook(perms.pimpinan)
    };
  }
  return {
    ...perms,
    admin: normalizedAdmin,
    adminTUK: appendManualBook(perms.adminTUK),
    asesi: appendManualBook(perms.asesi),
    asesor: appendManualBook(
      Array.from(new Set([...(perms.asesor || []), 'surat-tugas-daftar', 'surat-tugas-riwayat']))
    ),
    pimpinan: appendManualBook(
      Array.from(new Set([...(perms.pimpinan || []), 'surat-tugas-daftar', 'surat-tugas-riwayat']))
    )
  };
};

export const loadRolePermissions = (): RoleMenuPermissions => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_ROLE_PERMISSIONS;
    const parsed = JSON.parse(raw);
    const merged: RoleMenuPermissions = {
      ...DEFAULT_ROLE_PERMISSIONS,
      ...parsed,
      // Pastikan role admin selalu terbuka semua menu
      admin: [...ALL_MENU_IDS]
    };
    let changed = false;
    if (!localStorage.getItem(MIGRATION_KEY)) {
      if (!merged.asesor.includes('pelaksanaan-apl01-asesor')) {
        merged.asesor = [...merged.asesor, 'pelaksanaan-apl01-asesor'];
        changed = true;
      }
      localStorage.setItem(MIGRATION_KEY, '1');
    }
    if (!localStorage.getItem(AK01_ASESI_MIGRATION_KEY)) {
      if (!merged.asesi.includes('pelaksanaan-ak01')) {
        merged.asesi = [...merged.asesi, 'pelaksanaan-ak01'];
        changed = true;
      }
      localStorage.setItem(AK01_ASESI_MIGRATION_KEY, '1');
    }
    if (!localStorage.getItem(IA02_ASESI_MIGRATION_KEY)) {
      if (!merged.asesi.includes('pelaksanaan-ia02')) {
        merged.asesi = [...merged.asesi, 'pelaksanaan-ia02'];
        changed = true;
      }
      localStorage.setItem(IA02_ASESI_MIGRATION_KEY, '1');
    }
    if (!localStorage.getItem(IA05_ASESI_MIGRATION_KEY)) {
      if (!merged.asesi.includes('pelaksanaan-ia05')) {
        merged.asesi = [...merged.asesi, 'pelaksanaan-ia05'];
        changed = true;
      }
      localStorage.setItem(IA05_ASESI_MIGRATION_KEY, '1');
    }
    if (!localStorage.getItem(AK03_UMPANBALIK_MIGRATION_KEY)) {
      if (!merged.asesor.includes('pelaksanaan-umpanbalik')) {
        merged.asesor = [...merged.asesor, 'pelaksanaan-umpanbalik'];
        changed = true;
      }
      if (!merged.pimpinan.includes('pelaksanaan-umpanbalik')) {
        merged.pimpinan = [...merged.pimpinan, 'pelaksanaan-umpanbalik'];
        changed = true;
      }
      localStorage.setItem(AK03_UMPANBALIK_MIGRATION_KEY, '1');
    }
    if (!localStorage.getItem(AK02_KEPUTUSAN_MIGRATION_KEY)) {
      if (!merged.asesor.includes('pelaksanaan-keputusan')) {
        merged.asesor = [...merged.asesor, 'pelaksanaan-keputusan'];
        changed = true;
      }
      if (!merged.asesi.includes('pelaksanaan-keputusan')) {
        merged.asesi = [...merged.asesi, 'pelaksanaan-keputusan'];
        changed = true;
      }
      if (!merged.pimpinan.includes('pelaksanaan-keputusan')) {
        merged.pimpinan = [...merged.pimpinan, 'pelaksanaan-keputusan'];
        changed = true;
      }
      if (!merged.adminTUK.includes('pelaksanaan-keputusan')) {
        merged.adminTUK = [...merged.adminTUK, 'pelaksanaan-keputusan'];
        changed = true;
      }
      localStorage.setItem(AK02_KEPUTUSAN_MIGRATION_KEY, '1');
    }
    if (!localStorage.getItem(SURAT_TUGAS_MIGRATION_KEY)) {
      ['surat-tugas-daftar', 'surat-tugas-riwayat'].forEach((menuId) => {
        if (!merged.asesor.includes(menuId)) {
          merged.asesor = [...merged.asesor, menuId];
          changed = true;
        }
        if (!merged.pimpinan.includes(menuId)) {
          merged.pimpinan = [...merged.pimpinan, menuId];
          changed = true;
        }
      });
      localStorage.setItem(SURAT_TUGAS_MIGRATION_KEY, '1');
    }
    if (!localStorage.getItem(MANUAL_BOOK_MIGRATION_KEY)) {
      (['adminTUK', 'asesor', 'asesi', 'pimpinan'] as Role[]).forEach((r) => {
        if (!merged[r].includes('manual-book')) {
          merged[r] = [...merged[r], 'manual-book'];
          changed = true;
        }
      });
      localStorage.setItem(MANUAL_BOOK_MIGRATION_KEY, '1');
    }
    if (changed) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    }
    return merged;
  } catch {
    return DEFAULT_ROLE_PERMISSIONS;
  }
};

export const saveRolePermissions = (perms: RoleMenuPermissions): RoleMenuPermissions => {
  const normalized: RoleMenuPermissions = {
    ...perms,
    admin: [...ALL_MENU_IDS]
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    localStorage.setItem(MIGRATION_KEY, '1');
    localStorage.setItem(AK01_ASESI_MIGRATION_KEY, '1');
    localStorage.setItem(IA02_ASESI_MIGRATION_KEY, '1');
    localStorage.setItem(IA05_ASESI_MIGRATION_KEY, '1');
    localStorage.setItem(AK03_UMPANBALIK_MIGRATION_KEY, '1');
    localStorage.setItem(AK02_KEPUTUSAN_MIGRATION_KEY, '1');
    localStorage.setItem(SURAT_TUGAS_MIGRATION_KEY, '1');
    localStorage.setItem(MANUAL_BOOK_MIGRATION_KEY, '1');
  } catch {
    // ignore storage quota errors
  }
  return normalized;
};

export const isMenuAllowed = (
  role: Role,
  menuId: string,
  permissions: RoleMenuPermissions
): boolean => {
  // Menu admin selalu terbuka semua
  if (role === 'admin') return true;
  const allowed = permissions[role] || [];
  return allowed.includes(menuId);
};
