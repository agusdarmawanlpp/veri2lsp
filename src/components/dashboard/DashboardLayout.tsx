import React, { useState } from 'react';
import {
  Award,
  LayoutDashboard,
  Database,
  FileCheck,
  Award as CertificateIcon,
  BarChart3,
  Settings,
  ChevronDown,
  ChevronRight,
  Menu,
  X,
  Bell,
  Search,
  User as UserIcon,
  LogOut,
  Globe,
  Users,
  ShieldAlert,
  Calendar,
  FileText,
  CheckCircle,
  Clock,
  Layers,
  FolderOpen,
  Laptop,
  ShieldCheck,
  Cloud,
  ArrowLeftRight,
  LogIn
} from 'lucide-react';
import { Role, RoleMenuPermissions, User } from '../../types';
import { ImpersonationOrigin } from '../../utils/sheetsApiClient';
import { isMenuAllowed, ROLE_META } from '../../utils/roleMenuConfig';
import { LSP_LOGO_URL } from '../../utils/brandAssets';

interface DashboardLayoutProps {
  user: User;
  activeMenu: string;
  onSelectMenu: (menuId: string) => void;
  onLogout: () => void;
  onBackToPublic: () => void;
  rolePermissions: RoleMenuPermissions;
  onSwitchRole?: (role: Role) => void;
  simulatableUsers?: User[];
  onSimulateUser?: (userId: string) => void;
  onExitSimulation?: () => void;
  impersonatingAdmin?: ImpersonationOrigin | null;
  simulatingLoading?: boolean;
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  user,
  activeMenu,
  onSelectMenu,
  onLogout,
  onBackToPublic,
  rolePermissions,
  onSwitchRole,
  simulatableUsers = [],
  onSimulateUser,
  onExitSimulation,
  impersonatingAdmin,
  simulatingLoading = false,
  children
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [openSubmenus, setOpenSubmenus] = useState<{ [key: string]: boolean }>({
    userMgmt: true,
    master: true,
    pelaksanaan: true
  });
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const toggleSubmenu = (key: string) => {
    setOpenSubmenus((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const userManagementSubmenus = [
    { id: 'master-user', label: 'Data User' },
    { id: 'master-user-auth-sync', label: 'Status Akun & Log Aktivitas' }
  ];

  const masterDataSubmenus = [
    { id: 'master-asesi', label: 'Data Asesi' },
    { id: 'master-asesor', label: 'Data Asesor' },
    { id: 'master-skema', label: 'Daftar Skema Sertifikasi' },
    { id: 'master-unit', label: 'Unit Kompetensi' },
    { id: 'master-skema-dokumen', label: 'Dokumen Skema' },
    { id: 'master-skema-asesor', label: 'Pemetaan Skema Asesor' },
    { id: 'master-elemen', label: 'Elemen Kompetensi' },
    { id: 'master-kuk', label: 'KUK (Kriteria Unjuk Kerja)' },
    { id: 'master-pokja', label: 'Kelompok Kerja' },
    { id: 'master-muk', label: 'Master MUK' },
    { id: 'master-tuk', label: 'Tempat Uji Kompetensi (TUK)' },
  ];

  const pelaksanaanSubmenus = [
    { id: 'ujian-online', label: '💻 Ujian Online (CBT)' },
    { id: 'pelaksanaan-jadwal', label: 'Jadwal Uji Kompetensi' },
    { id: 'pelaksanaan-pendaftaran', label: 'Pendaftaran Asesi' },
    { id: 'pelaksanaan-apl01', label: 'APL 01 (Permohonan)' },
    { id: 'pelaksanaan-apl01-daftar', label: 'APL 01 (Daftar Permohonan)' },
    { id: 'pelaksanaan-apl01-asesor', label: 'APL 01 (Daftar Asesi yang Ditugaskan)' },
    { id: 'pelaksanaan-apl02', label: 'APL 02 (Asesmen Mandiri)' },
    { id: 'pelaksanaan-mapa01', label: 'FR.MAPA.01 (Perencanaan)' },
    { id: 'pelaksanaan-mapa02', label: 'FR.MAPA.02 (Peta Asesmen)' },
    { id: 'pelaksanaan-ak01', label: 'FR.AK.01 (Persetujuan Asesmen)' },
    { id: 'pelaksanaan-ia01', label: 'FR.IA.01 (Ceklis Observasi)' },
    { id: 'pelaksanaan-ia02', label: 'FR.IA.02 (Tugas Praktik Demonstrasi)' },
    { id: 'pelaksanaan-ia03', label: 'FR.IA.03 (Pertanyaan Pendukung)' },
    { id: 'pelaksanaan-ia05', label: 'FR.IA.05 (Pertanyaan Tertulis)' },
    { id: 'pelaksanaan-umpanbalik', label: 'FR.AK.03 (Umpan Balik Asesi)' },
    { id: 'pelaksanaan-keputusan', label: 'Keputusan Asesmen (K/BK)' },
  ];

  const visibleUserMgmtSubmenus = userManagementSubmenus.filter((sub) =>
    isMenuAllowed(user.role, sub.id, rolePermissions)
  );

  const visibleMasterSubmenus = masterDataSubmenus.filter((sub) =>
    isMenuAllowed(user.role, sub.id, rolePermissions)
  );

  const visiblePelaksanaanSubmenus = pelaksanaanSubmenus.filter((sub) =>
    isMenuAllowed(user.role, sub.id, rolePermissions)
  );

  const canDashboard = isMenuAllowed(user.role, 'dashboard', rolePermissions);
  const canUjianOnline = isMenuAllowed(user.role, 'ujian-online', rolePermissions);
  const canSertifikat = isMenuAllowed(user.role, 'sertifikat', rolePermissions);
  const canLaporan = isMenuAllowed(user.role, 'laporan', rolePermissions);
  const canDatabaseDrive = isMenuAllowed(user.role, 'database-drive', rolePermissions);
  const canPengaturanRole = isMenuAllowed(user.role, 'pengaturan-role', rolePermissions);
  const canPengaturan = isMenuAllowed(user.role, 'pengaturan', rolePermissions);

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col font-sans text-gray-800">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white border-b border-gray-200/80 shadow-sm h-16 flex items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-4">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-2 text-gray-600 hover:text-[#0D6EFD] hover:bg-gray-100 rounded-xl transition-colors"
            title="Toggle Sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Logo Brand */}
          <div className="flex items-center gap-2.5 cursor-pointer" onClick={() => onSelectMenu('dashboard')}>
            <div className="w-10 h-10 rounded-lg bg-white border border-gray-200 flex items-center justify-center p-0.5 shadow-sm overflow-hidden">
              <img
                src={LSP_LOGO_URL}
                alt="Logo LSP UNINDRA"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <span className="font-extrabold text-base text-gray-900 tracking-tight">
                LSP UNINDRA
              </span>
              <span className="hidden sm:inline-block text-[11px] text-gray-500 font-medium ml-2 border-l border-gray-300 pl-2">
                Professional System
              </span>
            </div>
            <div className="hidden md:block px-3 py-1 bg-blue-50 text-[#0D6EFD] text-[10px] font-bold rounded-full uppercase tracking-tighter border border-blue-100/80 ml-2">
              Live System
            </div>
          </div>
        </div>

        {/* Search & Top Action Utilities */}
        <div className="flex items-center gap-3">
          {/* Quick Search */}
          <div className="hidden md:flex items-center relative w-64">
            <Search className="w-4 h-4 text-gray-400 absolute left-3" />
            <input
              type="text"
              placeholder="Cari asesi, skema, dokumen..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-gray-100 border border-transparent rounded-xl focus:bg-white focus:border-[#0D6EFD] transition-all focus:outline-none"
            />
          </div>

          {/* Simulasi Masuk ke Akun Pengguna (Server-Verified) */}
          {onSimulateUser && simulatableUsers.length > 0 ? (
            <div className="hidden lg:flex items-center gap-1.5 bg-slate-100 px-2.5 py-1 rounded-xl border border-gray-200 text-[11px] max-w-[280px]">
              <LogIn className="w-3.5 h-3.5 text-[#0D6EFD] shrink-0" />
              <span className="text-gray-500 font-semibold shrink-0">Simulasi:</span>
              <select
                value={user.id}
                disabled={simulatingLoading}
                onChange={(e) => {
                  const targetId = e.target.value;
                  if (targetId && targetId !== user.id) {
                    onSimulateUser(targetId);
                  }
                }}
                className="bg-transparent font-bold text-[#0D6EFD] focus:outline-none cursor-pointer truncate max-w-[185px] disabled:opacity-50"
                title="Masuk ke dalam akun masing-masing pengguna untuk simulasi"
              >
                {impersonatingAdmin && (
                  <option value={impersonatingAdmin.id}>
                    [Admin Utama] {impersonatingAdmin.name} (@{impersonatingAdmin.username})
                  </option>
                )}
                {simulatableUsers
                  .filter((u) => u.status !== 'Nonaktif' && u.isActive !== false && u.is_active !== false)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      [{ROLE_META[u.role]?.shortLabel || u.role}] {u.name} ({u.username})
                    </option>
                  ))}
              </select>
            </div>
          ) : onSwitchRole ? (
            <div className="hidden lg:flex items-center gap-1.5 bg-slate-100 px-2.5 py-1 rounded-xl border border-gray-200 text-[11px]">
              <span className="text-gray-500 font-semibold">Role:</span>
              <select
                value={user.role}
                onChange={(e) => onSwitchRole(e.target.value as Role)}
                className="bg-transparent font-bold text-[#0D6EFD] focus:outline-none cursor-pointer"
                title="Ganti Role Aktif untuk Simulasi Akses Menu"
              >
                <option value="admin">Admin (Semua Menu)</option>
                <option value="adminTUK">Admin TUK</option>
                <option value="asesor">Asesor</option>
                <option value="asesi">Asesi</option>
                <option value="pimpinan">Pimpinan</option>
              </select>
            </div>
          ) : null}

          {/* Back to Public Web */}
          <button
            onClick={onBackToPublic}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0D6EFD] bg-blue-50 hover:bg-blue-100 rounded-xl border border-blue-200/80 transition-colors"
          >
            <Globe className="w-3.5 h-3.5" /> Portal Beranda
          </button>

          {/* Notification Badge */}
          <div className="relative">
            <button
              onClick={() => setNotificationsOpen(!notificationsOpen)}
              className="p-2 text-gray-500 hover:text-[#0D6EFD] hover:bg-gray-100 rounded-xl relative transition-colors"
            >
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-rose-500 rounded-full ring-2 ring-white" />
            </button>

            {notificationsOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-2xl border border-gray-100 p-4 z-50 text-xs space-y-3 animate-in fade-in duration-150">
                <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                  <h4 className="font-bold text-gray-900">Notifikasi Sistem</h4>
                  <span className="text-[10px] text-[#0D6EFD] bg-blue-50 px-2 py-0.5 rounded font-semibold">
                    3 Baru
                  </span>
                </div>
                <div className="space-y-2.5">
                  <div className="p-2 bg-blue-50/70 rounded-xl space-y-0.5">
                    <p className="font-semibold text-gray-900">Permohonan APL 01 Baru</p>
                    <p className="text-gray-600 text-[11px]">Rizky Pratama mengajukan pendaftaran skema Web Programmer.</p>
                  </div>
                  <div className="p-2 bg-emerald-50/70 rounded-xl space-y-0.5">
                    <p className="font-semibold text-gray-900">Verifikasi Berhasil</p>
                    <p className="text-gray-600 text-[11px]">Dokumen APL 02 Siti Nurhaliza disetujui Asesor.</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* User Profile Menu */}
          <div className="relative border-l border-gray-200 pl-3">
            <button
              onClick={() => setUserDropdownOpen(!userDropdownOpen)}
              className="flex items-center gap-2.5 hover:bg-gray-100 p-1.5 rounded-xl transition-colors"
            >
              <div className="w-8 h-8 rounded-full bg-[#0D6EFD] text-white font-bold flex items-center justify-center text-xs shadow-sm border border-gray-100">
                {user.name.charAt(0)}
              </div>
              <div className="hidden lg:block text-left">
                <p className="text-xs font-bold text-gray-900 leading-tight">{user.name}</p>
                <p className="text-[10px] text-[#0D6EFD] font-bold uppercase tracking-wider">
                  {ROLE_META[user.role]?.shortLabel || user.role}
                </p>
              </div>
              <ChevronDown className="w-4 h-4 text-gray-400" />
            </button>

            {userDropdownOpen && (
              <div className="absolute right-0 mt-2 w-52 bg-white rounded-2xl shadow-2xl border border-gray-100 p-2 z-50 text-xs space-y-1 animate-in fade-in duration-150">
                <div className="p-2.5 border-b border-gray-100">
                  <p className="font-bold text-gray-900">{user.name}</p>
                  <p className="text-gray-500 text-[11px]">{user.email}</p>
                </div>
                {canPengaturan && (
                  <button
                    onClick={() => {
                      setUserDropdownOpen(false);
                      onSelectMenu('pengaturan');
                    }}
                    className="w-full text-left p-2 rounded-xl hover:bg-gray-100 flex items-center gap-2 font-medium text-gray-700"
                  >
                    <UserIcon className="w-4 h-4 text-[#0D6EFD]" /> Profil & Pengaturan
                  </button>
                )}
                {canPengaturanRole && (
                  <button
                    onClick={() => {
                      setUserDropdownOpen(false);
                      onSelectMenu('pengaturan-role');
                    }}
                    className="w-full text-left p-2 rounded-xl hover:bg-gray-100 flex items-center gap-2 font-medium text-gray-700"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-600" /> Pengaturan Menu Role
                  </button>
                )}
                <button
                  onClick={() => {
                    setUserDropdownOpen(false);
                    onLogout();
                  }}
                  className="w-full text-left p-2 rounded-xl hover:bg-rose-50 text-rose-600 font-semibold flex items-center gap-2"
                >
                  <LogOut className="w-4 h-4" /> Keluar (Logout)
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Banner Mode Simulasi Akun */}
      {impersonatingAdmin && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-950">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-900 font-bold text-[10px] uppercase tracking-wider shrink-0">
              Mode Simulasi Akun
            </span>
            <p className="truncate">
              Sedang masuk sebagai <strong>{user.name}</strong> (
              <code className="font-mono font-semibold">@{user.username}</code> ·{' '}
              <strong>{ROLE_META[user.role]?.shortLabel || user.role}</strong>) dari sesi Admin{' '}
              <strong>{impersonatingAdmin.name}</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onSimulateUser && simulatableUsers.length > 0 && (
              <div className="flex items-center gap-1 bg-white border border-amber-300 rounded-lg px-2 py-1 lg:hidden">
                <ArrowLeftRight className="w-3.5 h-3.5 text-amber-700" />
                <select
                  value={user.id}
                  disabled={simulatingLoading}
                  onChange={(e) => {
                    const targetId = e.target.value;
                    if (targetId && targetId !== user.id) {
                      onSimulateUser(targetId);
                    }
                  }}
                  className="text-[11px] font-semibold bg-transparent focus:outline-none max-w-[170px]"
                >
                  {simulatableUsers
                    .filter((u) => u.status !== 'Nonaktif' && u.isActive !== false && u.is_active !== false)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        [{ROLE_META[u.role]?.shortLabel || u.role}] {u.name}
                      </option>
                    ))}
                </select>
              </div>
            )}
            {onExitSimulation && (
              <button
                type="button"
                disabled={simulatingLoading}
                onClick={onExitSimulation}
                className="px-3 py-1.5 rounded-lg bg-amber-900 hover:bg-amber-950 text-white font-semibold text-[11px] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                {simulatingLoading ? 'Mengalihkan...' : 'Kembali ke Akun Admin'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Container Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar Navigation */}
        <aside
          className={`bg-[#1e2d3b] text-white w-64 shrink-0 transition-all duration-300 flex flex-col justify-between overflow-y-auto shadow-xl ${
            sidebarOpen ? 'ml-0' : '-ml-64'
          }`}
        >
          <div className="space-y-4">
            {/* Sidebar Header Block */}
            <div className="p-5 flex items-center gap-3 border-b border-gray-700/80 bg-[#16212c]">
              <div className="w-11 h-11 bg-white rounded-xl flex items-center justify-center p-1 shadow shrink-0 overflow-hidden">
                <img
                  src={LSP_LOGO_URL}
                  alt="Logo LSP UNINDRA"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="leading-tight">
                <h1 className="font-bold text-sm tracking-wide uppercase text-white">LSP UNINDRA</h1>
                <p className="text-[10px] text-gray-400">Professional System</p>
              </div>
            </div>

            {/* Sidebar User Info Card */}
            <div className="px-4">
              <div className="bg-[#16212c] rounded-xl p-3 border border-gray-700/50 flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#0D6EFD] text-white font-bold flex items-center justify-center text-xs shadow">
                  {user.name.charAt(0)}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">{user.name}</p>
                  <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                    <span className="inline-block text-[9px] font-bold text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-800/80 uppercase">
                      {ROLE_META[user.role]?.shortLabel || user.role}
                    </span>
                    {impersonatingAdmin && (
                      <span className="inline-block text-[9px] font-bold text-amber-300 bg-amber-950/80 px-1.5 py-0.5 rounded border border-amber-700/70 uppercase">
                        Simulasi
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Sidebar Menu List */}
            <nav className="px-3 space-y-1 text-xs pb-4">
              <div className="px-3 py-1.5 text-[10px] uppercase text-gray-500 font-bold tracking-wider">Main Menu</div>
              
              {/* Dashboard Menu */}
              {canDashboard && (
                <button
                  onClick={() => onSelectMenu('dashboard')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-semibold transition-all ${
                    activeMenu === 'dashboard'
                      ? 'bg-[#0D6EFD] text-white shadow-md'
                      : 'text-gray-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4" />
                  <span>Dashboard Utama</span>
                </button>
              )}

              {/* Ujian Online (CBT) Main Button */}
              {canUjianOnline && (
                <button
                  onClick={() => onSelectMenu('ujian-online')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-bold transition-all ${
                    activeMenu === 'ujian-online'
                      ? 'bg-[#0D6EFD] text-white shadow-md'
                      : 'text-emerald-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Laptop className="w-4 h-4 text-emerald-400" />
                  <span className="flex items-center gap-1.5">
                    Ujian Online (CBT)
                    <span className="bg-emerald-500/30 text-emerald-300 text-[9px] font-bold px-1.5 py-0.2 rounded border border-emerald-400/40">
                      LIVE
                    </span>
                  </span>
                </button>
              )}

              {/* Manajemen Pengguna Collapsible Submenu */}
              {visibleUserMgmtSubmenus.length > 0 && (
                <div className="pt-2">
                  <button
                    onClick={() => toggleSubmenu('userMgmt')}
                    className="w-full flex items-center justify-between px-3 py-1.5 text-gray-500 hover:text-white font-bold uppercase tracking-wider text-[10px]"
                  >
                    <span className="flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-sky-400" /> Manajemen Pengguna
                    </span>
                    {openSubmenus.userMgmt ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {openSubmenus.userMgmt && (
                    <div className="ml-2 pl-3 border-l border-gray-700/60 space-y-1 mt-1">
                      {visibleUserMgmtSubmenus.map((sub) => (
                        <button
                          key={sub.id}
                          onClick={() => onSelectMenu(sub.id)}
                          className={`w-full text-left px-3 py-1.5 rounded-lg text-[11px] transition-colors ${
                            activeMenu === sub.id
                              ? 'bg-[#0D6EFD] text-white font-bold'
                              : 'text-gray-400 hover:text-white hover:bg-white/5'
                          }`}
                        >
                          {sub.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Master Data Collapsible Submenu */}
              {visibleMasterSubmenus.length > 0 && (
                <div className="pt-2">
                  <button
                    onClick={() => toggleSubmenu('master')}
                    className="w-full flex items-center justify-between px-3 py-1.5 text-gray-500 hover:text-white font-bold uppercase tracking-wider text-[10px]"
                  >
                    <span className="flex items-center gap-2">
                      <Database className="w-3.5 h-3.5 text-blue-400" /> Master Data
                    </span>
                    {openSubmenus.master ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  </button>

                  {openSubmenus.master && (
                    <div className="ml-2 pl-3 border-l border-gray-700/60 space-y-1 mt-1">
                      {visibleMasterSubmenus.map((sub) => (
                        <button
                          key={sub.id}
                          onClick={() => onSelectMenu(sub.id)}
                          className={`w-full text-left px-3 py-1.5 rounded-lg text-[11px] transition-colors ${
                            activeMenu === sub.id
                              ? 'bg-[#0D6EFD] text-white font-bold'
                              : 'text-gray-400 hover:text-white hover:bg-white/5'
                          }`}
                        >
                          {sub.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Pelaksanaan Sertifikasi Submenu */}
              {visiblePelaksanaanSubmenus.length > 0 && (
                <div className="pt-2">
                  <button
                    onClick={() => toggleSubmenu('pelaksanaan')}
                    className="w-full flex items-center justify-between px-3 py-1.5 text-gray-500 hover:text-white font-bold uppercase tracking-wider text-[10px]"
                  >
                    <span className="flex items-center gap-2">
                      <FileCheck className="w-3.5 h-3.5 text-emerald-400" /> Pelaksanaan Sertifikasi
                    </span>
                    {openSubmenus.pelaksanaan ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  </button>

                  {openSubmenus.pelaksanaan && (
                    <div className="ml-2 pl-3 border-l border-gray-700/60 space-y-1 mt-1">
                      {visiblePelaksanaanSubmenus.map((sub) => (
                        <button
                          key={sub.id}
                          onClick={() => onSelectMenu(sub.id)}
                          className={`w-full text-left px-3 py-1.5 rounded-lg text-[11px] transition-colors ${
                            activeMenu === sub.id
                              ? 'bg-[#0D6EFD] text-white font-bold'
                              : 'text-gray-400 hover:text-white hover:bg-white/5'
                          }`}
                        >
                          {sub.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Sertifikat Menu */}
              {canSertifikat && (
                <button
                  onClick={() => onSelectMenu('sertifikat')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-semibold transition-all mt-2 ${
                    activeMenu === 'sertifikat'
                      ? 'bg-[#0D6EFD] text-white shadow-md'
                      : 'text-gray-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <CertificateIcon className="w-4 h-4 text-amber-400" />
                  <span>Penerbitan Sertifikat</span>
                </button>
              )}

              {/* Laporan Menu */}
              {canLaporan && (
                <button
                  onClick={() => onSelectMenu('laporan')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-semibold transition-all ${
                    activeMenu === 'laporan'
                      ? 'bg-[#0D6EFD] text-white shadow-md'
                      : 'text-gray-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <BarChart3 className="w-4 h-4 text-sky-400" />
                  <span>Laporan & Rekapitulasi</span>
                </button>
              )}

              {/* Database Sheet & Drive Menu */}
              {canDatabaseDrive && (
                <button
                  onClick={() => onSelectMenu('database-drive')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-semibold transition-all ${
                    activeMenu === 'database-drive'
                      ? 'bg-[#0D6EFD] text-white shadow-md'
                      : 'text-emerald-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Cloud className="w-4 h-4 text-emerald-400" />
                  <span>Database Google Sheets</span>
                </button>
              )}

              {/* Pengaturan Menu Role */}
              {canPengaturanRole && (
                <button
                  onClick={() => onSelectMenu('pengaturan-role')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-semibold transition-all ${
                    activeMenu === 'pengaturan-role'
                      ? 'bg-[#0D6EFD] text-white shadow-md'
                      : 'text-gray-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Pengaturan Menu Role</span>
                </button>
              )}

              {/* Pengaturan Menu */}
              {canPengaturan && (
                <button
                  onClick={() => onSelectMenu('pengaturan')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-semibold transition-all ${
                    activeMenu === 'pengaturan'
                      ? 'bg-[#0D6EFD] text-white shadow-md'
                      : 'text-gray-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Settings className="w-4 h-4 text-gray-400" />
                  <span>Pengaturan Sistem</span>
                </button>
              )}
            </nav>
          </div>

          <div className="p-4 bg-[#16212c] text-xs text-center border-t border-gray-700/80">
            <p className="opacity-60 text-[11px] text-gray-400">&copy; 2026 LSP UNINDRA • BNSP RI</p>
          </div>
        </aside>

        {/* Content View Container */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-[#F8F9FA]">
          {children}
        </main>
      </div>
    </div>
  );
};
