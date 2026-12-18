import React, { useState } from 'react';
import {
  ShieldCheck,
  Lock,
  CheckSquare,
  Square,
  RotateCcw,
  Save,
  Users,
  Eye,
  LayoutGrid,
  Table as TableIcon,
  Search,
  Unlock
} from 'lucide-react';
import { Role, RoleMenuPermissions } from '../../types';
import {
  ALL_MENU_ITEMS,
  ALL_MENU_IDS,
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_META
} from '../../utils/roleMenuConfig';
import { SweetAlert } from '../common/SweetAlert';

interface RoleMenuSettingsViewProps {
  permissions: RoleMenuPermissions;
  onSavePermissions: (updated: RoleMenuPermissions) => void;
  currentRole: Role;
  onSwitchDemoRole?: (role: Role) => void;
  isImpersonating?: boolean;
  onExitSimulation?: () => void;
  simulatingLoading?: boolean;
}

const CONFIGURABLE_ROLES: Role[] = ['adminTUK', 'asesor', 'asesi', 'pimpinan'];
const ALL_DISPLAY_ROLES: Role[] = ['admin', 'adminTUK', 'asesor', 'asesi', 'pimpinan'];

export const RoleMenuSettingsView: React.FC<RoleMenuSettingsViewProps> = ({
  permissions,
  onSavePermissions,
  currentRole,
  onSwitchDemoRole,
  isImpersonating = false,
  onExitSimulation,
  simulatingLoading = false
}) => {
  const [draft, setDraft] = useState<RoleMenuPermissions>(() => ({
    ...permissions,
    admin: [...ALL_MENU_IDS]
  }));
  const [viewMode, setViewMode] = useState<'matrix' | 'per-role'>('matrix');
  const [selectedRole, setSelectedRole] = useState<Role>('adminTUK');
  const [searchMenu, setSearchMenu] = useState('');
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');

  const groups: {
    key: 'main' | 'master' | 'pelaksanaan' | 'surat-tugas' | 'sistem';
    title: string;
  }[] = [
    { key: 'main', title: 'Menu Utama' },
    { key: 'master', title: 'Master Data' },
    { key: 'pelaksanaan', title: 'Pelaksanaan Sertifikasi' },
    { key: 'surat-tugas', title: 'Surat Tugas Asesor' },
    { key: 'sistem', title: 'Sertifikat, Laporan & Sistem' }
  ];

  const hasChanges = JSON.stringify(draft) !== JSON.stringify(permissions);

  const toggleMenuForRole = (role: Role, menuId: string) => {
    if (role === 'admin') return; // Admin selalu terbuka semua
    setDraft((prev) => {
      const current = prev[role] || [];
      const exists = current.includes(menuId);
      const next = exists ? current.filter((id) => id !== menuId) : [...current, menuId];
      return {
        ...prev,
        [role]: next,
        admin: [...ALL_MENU_IDS]
      };
    });
  };

  const toggleAllForRole = (role: Role, enable: boolean) => {
    if (role === 'admin') return;
    setDraft((prev) => ({
      ...prev,
      [role]: enable ? [...ALL_MENU_IDS] : ['dashboard'],
      admin: [...ALL_MENU_IDS]
    }));
  };

  const toggleGroupForRole = (role: Role, groupKey: string, enable: boolean) => {
    if (role === 'admin') return;
    const groupIds = ALL_MENU_ITEMS.filter((m) => m.group === groupKey).map((m) => m.id);
    setDraft((prev) => {
      const current = new Set(prev[role] || []);
      groupIds.forEach((id) => {
        if (enable) current.add(id);
        else current.delete(id);
      });
      return {
        ...prev,
        [role]: Array.from(current),
        admin: [...ALL_MENU_IDS]
      };
    });
  };

  const handleSave = () => {
    const normalized: RoleMenuPermissions = {
      ...draft,
      admin: [...ALL_MENU_IDS]
    };
    onSavePermissions(normalized);
    setAlertMessage('Pengaturan hak akses menu per role berhasil disimpan dan langsung diterapkan!');
    setAlertOpen(true);
  };

  const handleResetDefault = () => {
    setDraft({ ...DEFAULT_ROLE_PERMISSIONS, admin: [...ALL_MENU_IDS] });
    onSavePermissions({ ...DEFAULT_ROLE_PERMISSIONS, admin: [...ALL_MENU_IDS] });
    setAlertMessage('Hak akses menu role berhasil dikembalikan ke pengaturan default.');
    setAlertOpen(true);
  };

  const filteredMenus = ALL_MENU_ITEMS.filter(
    (m) =>
      !searchMenu ||
      m.label.toLowerCase().includes(searchMenu.toLowerCase()) ||
      m.groupLabel.toLowerCase().includes(searchMenu.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded border border-blue-100 inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> Kontrol Akses Menu Berbasis Role (RBAC)
          </span>
          <h2 className="text-xl font-bold text-gray-900 mt-1.5">
            Pengaturan Pembatasan Menu Role
          </h2>
          <p className="text-xs text-gray-500">
            Atur menu apa saja yang boleh dibuka oleh <strong>Asesi</strong>, <strong>Asesor</strong>, <strong>Admin TUK</strong>, dan <strong>Pimpinan</strong>. Untuk role <strong>Admin</strong>, seluruh menu selalu terbuka semua secara otomatis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={handleResetDefault}
            className="px-3.5 py-2 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 border border-gray-200 rounded-xl transition-colors flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" /> Reset Default
          </button>

          <button
            onClick={handleSave}
            className={`px-5 py-2 text-xs font-bold text-white rounded-xl shadow-md transition-all flex items-center gap-1.5 ${
              hasChanges
                ? 'bg-emerald-600 hover:bg-emerald-700 animate-pulse'
                : 'bg-[#0D6EFD] hover:bg-blue-700'
            }`}
          >
            <Save className="w-4 h-4" /> Simpan Pengaturan Role
          </button>
        </div>
      </div>

      {/* Role Summary & Quick Test Switcher Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {ALL_DISPLAY_ROLES.map((role) => {
          const meta = ROLE_META[role];
          const count =
            role === 'admin' ? ALL_MENU_IDS.length : (draft[role] || []).length;
          const isCurrent = currentRole === role;

          return (
            <div
              key={role}
              className={`bg-white p-4 rounded-2xl border shadow-sm space-y-2.5 transition-all ${
                isCurrent ? 'border-[#0D6EFD] ring-2 ring-blue-100' : 'border-gray-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase ${meta.badgeClass}`}
                >
                  {meta.shortLabel}
                </span>
                {role === 'admin' ? (
                  <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-1">
                    <Unlock className="w-3 h-3" /> Terbuka Semua
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-gray-700">
                    {count} / {ALL_MENU_IDS.length} Menu
                  </span>
                )}
              </div>

              <div>
                <p className="text-xs font-bold text-gray-900">{meta.label}</p>
                <p className="text-[11px] text-gray-500 line-clamp-2 mt-0.5">
                  {meta.description}
                </p>
              </div>

              {role === 'admin' && isImpersonating && onExitSimulation ? (
                <button
                  type="button"
                  disabled={simulatingLoading}
                  onClick={onExitSimulation}
                  className="w-full py-1.5 rounded-xl text-[11px] font-bold transition-colors flex items-center justify-center gap-1 bg-amber-100 hover:bg-amber-200 text-amber-900 disabled:opacity-50"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {simulatingLoading ? 'Mengalihkan...' : 'Kembali ke Akun Admin'}
                </button>
              ) : onSwitchDemoRole ? (
                <button
                  type="button"
                  onClick={() => onSwitchDemoRole(role)}
                  disabled={isCurrent || simulatingLoading}
                  className={`w-full py-1.5 rounded-xl text-[11px] font-bold transition-colors flex items-center justify-center gap-1 disabled:opacity-60 ${
                    isCurrent
                      ? 'bg-blue-50 text-[#0D6EFD] cursor-default'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  {isCurrent
                    ? 'Sedang Aktif Dipakai'
                    : simulatingLoading
                      ? 'Mengalihkan...'
                      : `Simulasi Akun ${meta.shortLabel}`}
                </button>
              ) : (
                <div
                  className={`w-full py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 ${
                    isCurrent ? 'bg-blue-50 text-[#0D6EFD]' : 'bg-gray-50 text-gray-500'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {isCurrent ? 'Role Sesi Aktif' : 'Otorisasi Server Aktif'}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* View Mode Switcher & Search */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 bg-gray-100 p-1 rounded-xl w-fit">
            <button
              onClick={() => setViewMode('matrix')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                viewMode === 'matrix'
                  ? 'bg-white text-[#0D6EFD] shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" /> Mode Matriks Semua Role
            </button>
            <button
              onClick={() => setViewMode('per-role')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                viewMode === 'per-role'
                  ? 'bg-white text-[#0D6EFD] shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Mode Per Role
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchMenu}
              onChange={(e) => setSearchMenu(e.target.value)}
              placeholder="Cari nama menu..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-[#0D6EFD] focus:bg-white"
            />
          </div>
        </div>

        {/* MODE 1: MATRIX TABLE */}
        {viewMode === 'matrix' && (
          <div className="overflow-x-auto border border-gray-200 rounded-xl">
            <table className="w-full text-left border-collapse min-w-[780px] text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-gray-200 text-[11px] font-bold text-gray-700 uppercase">
                  <th className="py-3 px-4">Daftar Menu & Modul</th>
                  <th className="py-3 px-3 text-center bg-blue-50/70 text-blue-800">
                    <div>Admin</div>
                    <span className="text-[9px] font-semibold normal-case text-blue-600">
                      (Terbuka Semua)
                    </span>
                  </th>
                  {CONFIGURABLE_ROLES.map((r) => {
                    const allChecked = (draft[r] || []).length === ALL_MENU_IDS.length;
                    return (
                      <th key={r} className="py-3 px-3 text-center">
                        <div>{ROLE_META[r].shortLabel}</div>
                        <button
                          type="button"
                          onClick={() => toggleAllForRole(r, !allChecked)}
                          className="mt-1 text-[10px] font-semibold normal-case text-[#0D6EFD] hover:underline"
                        >
                          {allChecked ? 'Batasi Semua' : 'Buka Semua'}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {groups.map((grp) => {
                  const items = filteredMenus.filter((m) => m.group === grp.key);
                  if (items.length === 0) return null;

                  return (
                    <React.Fragment key={grp.key}>
                      <tr className="bg-slate-100/80">
                        <td
                          colSpan={6}
                          className="py-2 px-4 font-extrabold text-[11px] text-gray-700 uppercase tracking-wider"
                        >
                          {grp.title}
                        </td>
                      </tr>
                      {items.map((menu) => (
                        <tr key={menu.id} className="hover:bg-blue-50/20 transition-colors">
                          <td className="py-2.5 px-4 font-medium text-gray-900">
                            {menu.label}
                            <span className="ml-2 text-[10px] text-gray-400 font-mono">
                              ({menu.id})
                            </span>
                          </td>

                          {/* Admin always checked & locked */}
                          <td className="py-2.5 px-3 text-center bg-blue-50/30">
                            <span
                              title="Menu Admin selalu terbuka semua"
                              className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-blue-100 text-blue-700"
                            >
                              <CheckSquare className="w-4 h-4" />
                            </span>
                          </td>

                          {CONFIGURABLE_ROLES.map((r) => {
                            const checked = (draft[r] || []).includes(menu.id);
                            return (
                              <td key={r} className="py-2.5 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => toggleMenuForRole(r, menu.id)}
                                  className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border transition-all ${
                                    checked
                                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                                      : 'bg-gray-50 border-gray-200 text-gray-400 hover:bg-gray-100'
                                  }`}
                                  title={`${checked ? 'Aktif' : 'Dibatasi'} untuk ${ROLE_META[r].shortLabel}`}
                                >
                                  {checked ? (
                                    <CheckSquare className="w-4 h-4" />
                                  ) : (
                                    <Square className="w-4 h-4" />
                                  )}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* MODE 2: PER ROLE DETAIL */}
        {viewMode === 'per-role' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 pb-3">
              {ALL_DISPLAY_ROLES.map((r) => (
                <button
                  key={r}
                  onClick={() => setSelectedRole(r)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                    selectedRole === r
                      ? 'bg-[#0D6EFD] text-white shadow-sm'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  {ROLE_META[r].label}
                </button>
              ))}
            </div>

            {selectedRole === 'admin' ? (
              <div className="p-5 bg-blue-50 border border-blue-200 rounded-2xl text-xs text-blue-900 flex items-center gap-3">
                <Lock className="w-5 h-5 text-blue-600 shrink-0" />
                <div>
                  <p className="font-bold text-sm">Role Admin — Semua Menu Terbuka Otomatis</p>
                  <p className="text-blue-700 mt-0.5">
                    Sesuai kebijakan sistem, akun dengan role <strong>Admin</strong> memiliki akses penuh ke seluruh {ALL_MENU_IDS.length} menu tanpa pembatasan.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {groups.map((grp) => {
                  const items = filteredMenus.filter((m) => m.group === grp.key);
                  if (items.length === 0) return null;
                  const roleList = draft[selectedRole] || [];
                  const allInGroupChecked = items.every((m) => roleList.includes(m.id));

                  return (
                    <div
                      key={grp.key}
                      className="border border-gray-200 rounded-2xl p-4 space-y-3 bg-slate-50/40"
                    >
                      <div className="flex items-center justify-between border-b border-gray-200 pb-2">
                        <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider">
                          {grp.title}
                        </h4>
                        <button
                          type="button"
                          onClick={() =>
                            toggleGroupForRole(selectedRole, grp.key, !allInGroupChecked)
                          }
                          className="text-[11px] font-bold text-[#0D6EFD] hover:underline"
                        >
                          {allInGroupChecked ? 'Hapus Semua Grup' : 'Pilih Semua Grup'}
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        {items.map((menu) => {
                          const isChecked = roleList.includes(menu.id);
                          return (
                            <label
                              key={menu.id}
                              onClick={() => toggleMenuForRole(selectedRole, menu.id)}
                              className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition-all text-xs ${
                                isChecked
                                  ? 'bg-white border-emerald-300 text-gray-900 font-semibold shadow-xs'
                                  : 'bg-gray-50/70 border-gray-200 text-gray-500'
                              }`}
                            >
                              <span>{menu.label}</span>
                              {isChecked ? (
                                <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-gray-400 shrink-0" />
                              )}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <SweetAlert
        isOpen={alertOpen}
        type="success"
        title="Berhasil!"
        message={alertMessage}
        onClose={() => setAlertOpen(false)}
      />
    </div>
  );
};
