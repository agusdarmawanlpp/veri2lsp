import React, { Component, ErrorInfo, ReactNode, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, User as FirebaseUser } from 'firebase/auth';
import {
  AlertTriangle,
  Calendar,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  CloudOff,
  Database,
  Lock,
  RotateCcw,
  Save,
  ShieldCheck,
  XCircle
} from 'lucide-react';
import { auth, googleAuthProvider } from '../../firebase';
import { INITIAL_SKEMA } from '../../data/mockData';
import {
  APL01Data,
  Asesi,
  IA01ObservationData,
  IA01ObservasiItem,
  JadwalUji,
  SkemaSertifikasi,
  User
} from '../../types';
import {
  sanitizeSafeId,
  saveIA01ObservationToFirestore,
  subscribeIA01Observations
} from '../../utils/ia01Firestore';
import { SignaturePad } from '../common/SignaturePad';
import { SweetAlert } from '../common/SweetAlert';

interface FRIA01FormProps {
  currentUser?: User | null;
  submissions?: APL01Data[];
  skemaList?: SkemaSertifikasi[];
  asesiList?: Asesi[];
  jadwalList?: JadwalUji[];
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class IA01ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  declare readonly props: Readonly<{ children: ReactNode }>;
  declare setState: (
    state: ErrorBoundaryState | ((prevState: Readonly<ErrorBoundaryState>) => ErrorBoundaryState)
  ) => void;
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('FRIA01 ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-2xl border border-rose-200 p-6 space-y-3 text-xs">
          <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
            <AlertTriangle className="w-5 h-5" />
            <span>Terjadi Kesalahan Sinkronisasi Database FR.IA.01</span>
          </div>
          <p className="text-gray-600">
            Silakan periksa hak akses database atau muat ulang formulir. Detail: {this.state.errorMessage}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, errorMessage: '' })}
            className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold text-xs"
          >
            Muat Ulang Komponen
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const IA01_LOCAL_PREFIX = 'lsp_unindra_ia01_v1_';

const loadLocalIa01 = (docId: string): IA01ObservationData | null => {
  try {
    const raw = localStorage.getItem(`${IA01_LOCAL_PREFIX}${docId}`);
    if (!raw) return null;
    return JSON.parse(raw) as IA01ObservationData;
  } catch {
    return null;
  }
};

const saveLocalIa01 = (data: IA01ObservationData): void => {
  try {
    localStorage.setItem(`${IA01_LOCAL_PREFIX}${data.id}`, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
};

const buildObservasiItemsFromSkema = (skema: SkemaSertifikasi | undefined): IA01ObservasiItem[] => {
  if (!skema) return [];
  const items: IA01ObservasiItem[] = [];
  (skema.unitKompetensiList || []).forEach((unit) => {
    (unit.elemenList || []).forEach((el) => {
      if ((el.kukList || []).length > 0) {
        el.kukList.forEach((kuk, kIdx) => {
          items.push({
            kukId: sanitizeSafeId(kuk.id || `${el.id}_${kIdx + 1}`, `kuk_${items.length + 1}`),
            kodeUnit: unit.kodeUnit,
            kodeKuk: kuk.kodeKuk || `${el.kodeElemen}.${kIdx + 1}`,
            benchmark: kuk.deskripsi,
            penilaian: '',
            catatan: ''
          });
        });
      } else {
        items.push({
          kukId: sanitizeSafeId(el.id, `el_${items.length + 1}`),
          kodeUnit: unit.kodeUnit,
          kodeKuk: el.kodeElemen,
          benchmark: el.namaElemen,
          penilaian: '',
          catatan: ''
        });
      }
    });
  });
  return items.slice(0, 150);
};

const buildDefaultIa01 = (
  apl01: APL01Data | undefined,
  skema: SkemaSertifikasi | undefined,
  jadwalList: JadwalUji[],
  currentUser?: User | null
): IA01ObservationData => {
  const safeAsesiId = sanitizeSafeId(apl01?.asesiId || 'ASI_2026_001', 'ASI_DEFAULT');
  const safeSkemaId = sanitizeSafeId(skema?.id || apl01?.skemaId || 'SKM_001', 'SKM_DEFAULT');
  const docId = sanitizeSafeId(`IA01_${safeAsesiId}`, 'IA01_DEFAULT');

  const matchedJadwal = jadwalList.find(
    (j) =>
      (skema && j.namaSkema.toLowerCase() === skema.namaSkema.toLowerCase()) ||
      j.asesiList?.some((a) => a.id === apl01?.asesiId)
  );

  const items = buildObservasiItemsFromSkema(skema);

  return {
    id: docId,
    asesiId: safeAsesiId,
    skemaId: safeSkemaId,
    kodeSkema: skema?.kodeSkema || '',
    namaSkema: skema?.namaSkema || apl01?.namaSkema || 'Skema Sertifikasi',
    asesiName: apl01?.namaLengkap || 'Rizky Pratama Kurniawan',
    asesorName:
      apl01?.direviewOlehAsesor ||
      apl01?.asesorTujuanNama ||
      (currentUser?.role === 'asesor' ? currentUser.name : 'Dr. Ir. Hendra Saputra, M.T.'),
    tuk: matchedJadwal?.tuk || 'TUK Komputer Lab A3 Kampus A UNINDRA',
    tanggalAsesmen: matchedJadwal?.tanggalUji || new Date().toISOString().slice(0, 10),
    rekomendasi: 'Proses',
    umpanBalik: '',
    totalKuk: items.length,
    kompetenCount: 0,
    belumKompetenCount: 0,
    observasiItems: items,
    tandaTanganAsesor: apl01?.tandaTanganAsesor || ''
  };
};

const FRIA01FormContent: React.FC<FRIA01FormProps> = ({
  currentUser,
  submissions = [],
  skemaList = INITIAL_SKEMA,
  asesiList = [],
  jadwalList = []
}) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(() => auth.currentUser);
  const [isConnectingAuth, setIsConnectingAuth] = useState(false);
  const [firestoreRecords, setFirestoreRecords] = useState<Record<string, IA01ObservationData>>(
    {}
  );
  const [firestoreError, setFirestoreError] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (!user) {
        setFirestoreRecords({});
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!firebaseUser) return;
    setFirestoreError('');
    const unsub = subscribeIA01Observations(
      firebaseUser.uid,
      firebaseUser.email,
      (list) => {
        const map: Record<string, IA01ObservationData> = {};
        list.forEach((rec) => {
          map[rec.id] = rec;
          saveLocalIa01(rec);
        });
        setFirestoreRecords(map);
      },
      (err) => {
        setFirestoreError(err.message);
      }
    );
    return () => unsub();
  }, [firebaseUser]);

  const [selectedAsesiId, setSelectedAsesiId] = useState<string>(
    () =>
      submissions.find((s) => s.lanjutKeApl02 || s.statusVerifikasi === 'Diterima')
        ?.asesiId ||
      submissions[0]?.asesiId ||
      asesiList[0]?.id ||
      'ASI-2026-001'
  );

  const activeApl01 = useMemo(
    () =>
      submissions.find((s) => s.asesiId === selectedAsesiId) ||
      submissions[0] ||
      undefined,
    [submissions, selectedAsesiId]
  );

  const activeSkema = useMemo(() => {
    if (activeApl01) {
      return (
        skemaList.find(
          (s) =>
            s.id === activeApl01.skemaId ||
            s.namaSkema.toLowerCase() === activeApl01.namaSkema.toLowerCase()
        ) || skemaList[0]
      );
    }
    return skemaList[0];
  }, [activeApl01, skemaList]);

  const activeDocId = useMemo(
    () =>
      sanitizeSafeId(
        `IA01_${sanitizeSafeId(activeApl01?.asesiId || selectedAsesiId, 'ASI_DEFAULT')}`,
        'IA01_DEFAULT'
      ),
    [activeApl01, selectedAsesiId]
  );

  const [ia01Data, setIa01Data] = useState<IA01ObservationData>(() => {
    const local = loadLocalIa01(activeDocId);
    if (local) return local;
    return buildDefaultIa01(activeApl01, activeSkema, jadwalList, currentUser);
  });

  useEffect(() => {
    const fromCloud = firestoreRecords[activeDocId];
    const fromLocal = loadLocalIa01(activeDocId);
    const chosen = fromCloud || fromLocal;
    if (chosen) {
      // Merge with current skema items if empty
      if ((chosen.observasiItems || []).length === 0 && activeSkema) {
        const freshItems = buildObservasiItemsFromSkema(activeSkema);
        setIa01Data({
          ...chosen,
          observasiItems: freshItems,
          totalKuk: freshItems.length
        });
      } else {
        setIa01Data(chosen);
      }
    } else {
      setIa01Data(buildDefaultIa01(activeApl01, activeSkema, jadwalList, currentUser));
    }
  }, [activeDocId, firestoreRecords, activeApl01, activeSkema, jadwalList, currentUser]);

  const [alertState, setAlertState] = useState<{
    isOpen: boolean;
    type: 'success' | 'info' | 'warning' | 'error';
    title: string;
    message: string;
  }>({
    isOpen: false,
    type: 'success',
    title: '',
    message: ''
  });

  const existingInFirestore = firestoreRecords[activeDocId];
  const isLockedTerminalForNonAdmin = Boolean(
    existingInFirestore &&
      existingInFirestore.rekomendasi !== 'Proses' &&
      firebaseUser?.email !== 'agusdarmawanlpp@gmail.com'
  );

  const handleConnectFirebase = async (): Promise<FirebaseUser | null> => {
    setIsConnectingAuth(true);
    try {
      const res = await signInWithPopup(auth, googleAuthProvider);
      setFirebaseUser(res.user);
      return res.user;
    } catch (err) {
      setAlertState({
        isOpen: true,
        type: 'warning',
        title: 'Autentikasi Database Diperlukan',
        message:
          err instanceof Error
            ? `Gagal menghubungkan akun Google untuk akses Firestore: ${err.message}`
            : 'Gagal menghubungkan akun Google untuk database.'
      });
      return null;
    } finally {
      setIsConnectingAuth(false);
    }
  };

  const itemMap = useMemo(() => {
    const map: Record<string, IA01ObservasiItem> = {};
    ia01Data.observasiItems.forEach((it) => {
      map[it.kukId] = it;
    });
    return map;
  }, [ia01Data.observasiItems]);

  const kompetenCount = useMemo(
    () => ia01Data.observasiItems.filter((i) => i.penilaian === 'K').length,
    [ia01Data.observasiItems]
  );
  const belumKompetenCount = useMemo(
    () => ia01Data.observasiItems.filter((i) => i.penilaian === 'BK').length,
    [ia01Data.observasiItems]
  );
  const totalKuk = ia01Data.observasiItems.length;
  const assessedCount = kompetenCount + belumKompetenCount;

  const updateKukItem = (kukId: string, patch: Partial<IA01ObservasiItem>) => {
    setIa01Data((prev) => {
      const updatedItems = prev.observasiItems.map((it) =>
        it.kukId === kukId ? { ...it, ...patch } : it
      );
      return {
        ...prev,
        observasiItems: updatedItems,
        totalKuk: updatedItems.length,
        kompetenCount: updatedItems.filter((i) => i.penilaian === 'K').length,
        belumKompetenCount: updatedItems.filter((i) => i.penilaian === 'BK').length
      };
    });
  };

  const handleMarkAll = (rating: 'K' | '') => {
    setIa01Data((prev) => {
      const updatedItems = prev.observasiItems.map((it) => ({
        ...it,
        penilaian: rating
      }));
      return {
        ...prev,
        observasiItems: updatedItems,
        totalKuk: updatedItems.length,
        kompetenCount: rating === 'K' ? updatedItems.length : 0,
        belumKompetenCount: 0,
        rekomendasi: rating === 'K' ? 'Kompeten' : 'Proses'
      };
    });
  };

  const handleSaveObservation = async (targetRekomendasi?: IA01ObservationData['rekomendasi']) => {
    if (isSaving) return;

    const chosenRekomendasi =
      targetRekomendasi ||
      (assessedCount === totalKuk && totalKuk > 0
        ? belumKompetenCount > 0
          ? 'Belum Kompeten'
          : 'Kompeten'
        : ia01Data.rekomendasi);

    if (chosenRekomendasi !== 'Proses' && assessedCount < totalKuk && totalKuk > 0) {
      setAlertState({
        isOpen: true,
        type: 'warning',
        title: 'Penilaian Unjuk Kerja Belum Lengkap',
        message: `Mohon lengkapi penilaian K / BK pada seluruh KUK terlebih dahulu (${assessedCount}/${totalKuk} terisi).`
      });
      return;
    }

    const payload: IA01ObservationData = {
      ...ia01Data,
      id: activeDocId,
      rekomendasi: chosenRekomendasi,
      totalKuk,
      kompetenCount,
      belumKompetenCount,
      updatedAtLocal: new Date().toISOString().slice(0, 10)
    };

    // Save local backup immediately
    saveLocalIa01(payload);
    setIa01Data(payload);

    let activeAuthUser = firebaseUser;
    if (!activeAuthUser) {
      activeAuthUser = await handleConnectFirebase();
      if (!activeAuthUser) {
        setAlertState({
          isOpen: true,
          type: 'info',
          title: 'Tersimpan di Cache Lokal',
          message:
            'Penilaian FR.IA.01 tersimpan secara lokal di browser. Hubungkan akun Google Anda untuk menyinkronkannya ke database Firestore.'
        });
        return;
      }
    }

    setIsSaving(true);
    try {
      const saved = await saveIA01ObservationToFirestore(
        payload,
        activeAuthUser.uid,
        Boolean(existingInFirestore)
      );
      saveLocalIa01(saved);
      setIa01Data(saved);
      setAlertState({
        isOpen: true,
        type: 'success',
        title: 'FR.IA.01 Tersimpan ke Database!',
        message: `Hasil ceklis observasi unjuk kerja untuk ${saved.asesiName} (${saved.kompetenCount} K / ${saved.belumKompetenCount} BK · Rekomendasi: ${saved.rekomendasi}) berhasil disimpan ke database Firestore.`
      });
    } catch (err) {
      setAlertState({
        isOpen: true,
        type: 'error',
        title: 'Gagal Menyimpan ke Firestore',
        message:
          err instanceof Error
            ? `Data tersimpan lokal, namun penulisan Firestore gagal: ${err.message}`
            : 'Gagal menyimpan ke database Firestore.'
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Combine Firestore + Local records for summary list
  const savedList = useMemo(() => {
    const byId: Record<string, IA01ObservationData> = { ...firestoreRecords };
    submissions.forEach((s) => {
      const docId = sanitizeSafeId(`IA01_${sanitizeSafeId(s.asesiId, 'ASI')}`, 'IA01');
      if (!byId[docId]) {
        const local = loadLocalIa01(docId);
        if (local) byId[docId] = local;
      }
    });
    return Object.values(byId);
  }, [firestoreRecords, submissions]);

  const units = activeSkema?.unitKompetensiList || [];

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-[#0D6EFD] bg-blue-50 px-2.5 py-0.5 rounded border border-blue-200">
              FR.IA.01
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded font-bold text-[11px] border ${
                ia01Data.rekomendasi === 'Kompeten'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : ia01Data.rekomendasi === 'Belum Kompeten'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {ia01Data.rekomendasi === 'Kompeten' ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : ia01Data.rekomendasi === 'Belum Kompeten' ? (
                <XCircle className="w-3.5 h-3.5" />
              ) : null}
              Status: {ia01Data.rekomendasi}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded font-semibold text-[11px] border ${
                firebaseUser
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-50 text-gray-600 border-gray-200'
              }`}
            >
              {firebaseUser ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Database Terhubung ({firebaseUser.email})</span>
                </>
              ) : (
                <>
                  <CloudOff className="w-3.5 h-3.5 text-gray-400" />
                  <span>Database Belum Terhubung</span>
                </>
              )}
            </span>
          </div>
          <h2 className="text-xl font-bold text-gray-900">
            Ceklis Observasi Aktivitas di Tempat Kerja / Simulasi (FR.IA.01)
          </h2>
          <p className="text-xs text-gray-500">
            Instrumen penilaian unjuk kerja langsung oleh Asesor berdasarkan Kriteria Unjuk Kerja (KUK) setiap unit kompetensi.
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
          {submissions.length > 0 && (
            <select
              value={activeApl01?.asesiId || selectedAsesiId}
              onChange={(e) => setSelectedAsesiId(e.target.value)}
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-800 focus:outline-none focus:border-[#0D6EFD]"
            >
              {submissions.map((s) => (
                <option key={s.id} value={s.asesiId}>
                  {s.namaLengkap} ({s.namaSkema})
                </option>
              ))}
            </select>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <div className="px-3 py-2 rounded-xl bg-slate-50 border border-gray-200 text-xs font-bold text-gray-800 tabular-nums">
              Dinilai: {assessedCount}/{totalKuk} KUK ({kompetenCount} K · {belumKompetenCount} BK)
            </div>
            {!firebaseUser && (
              <button
                type="button"
                onClick={handleConnectFirebase}
                disabled={isConnectingAuth}
                className="px-3.5 py-2 text-xs font-bold text-white bg-[#0D6EFD] hover:bg-blue-700 rounded-xl shadow-sm inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Database className="w-3.5 h-3.5" />
                <span>{isConnectingAuth ? 'Menghubungkan...' : 'Hubungkan Database'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {firestoreError && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Gagal memuat sinkronisasi database: {firestoreError}</span>
        </div>
      )}

      {isLockedTerminalForNonAdmin && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Penilaian FR.IA.01 untuk Asesi ini telah difinalisasi sebagai{' '}
            <strong>{existingInFirestore?.rekomendasi}</strong>. Perubahan lanjutan memerlukan akun Administrator LSP.
          </span>
        </div>
      )}

      {/* Identitas Pelaksanaan Observasi */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
          <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#0D6EFD]" />
            Identitas Asesi, Asesor &amp; Skema Observasi
          </h3>
          <span className="text-[11px] font-mono text-gray-500">
            {ia01Data.kodeSkema || activeSkema?.kodeSkema}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Nama Asesi</label>
            <input
              type="text"
              value={ia01Data.asesiName}
              onChange={(e) => setIa01Data({ ...ia01Data, asesiName: e.target.value })}
              maxLength={150}
              className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-semibold text-gray-900"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Nama Asesor</label>
            <input
              type="text"
              value={ia01Data.asesorName}
              onChange={(e) => setIa01Data({ ...ia01Data, asesorName: e.target.value })}
              maxLength={150}
              className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl font-semibold text-gray-900"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Tempat Uji Kompetensi (TUK)</label>
            <input
              type="text"
              value={ia01Data.tuk || ''}
              onChange={(e) => setIa01Data({ ...ia01Data, tuk: e.target.value })}
              maxLength={200}
              className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Tanggal Observasi</label>
            <input
              type="date"
              value={ia01Data.tanggalAsesmen || ''}
              onChange={(e) => setIa01Data({ ...ia01Data, tanggalAsesmen: e.target.value })}
              className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl"
            />
          </div>
        </div>
      </div>

      {/* Checklist Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white px-5 py-3.5 rounded-2xl border border-gray-200 shadow-sm text-xs">
        <div className="flex items-center gap-2 font-bold text-gray-800">
          <ClipboardCheck className="w-4 h-4 text-[#0D6EFD]" />
          <span>
            Ceklis Observasi Unjuk Kerja ({units.length} Unit · {totalKuk} KUK)
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isLockedTerminalForNonAdmin}
            onClick={() => handleMarkAll('')}
            className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-[11px] inline-flex items-center gap-1 disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
          <button
            type="button"
            disabled={isLockedTerminalForNonAdmin}
            onClick={() => handleMarkAll('K')}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-[11px] inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <CheckCheck className="w-3.5 h-3.5" /> Tandai Semua Kompeten (K)
          </button>
        </div>
      </div>

      {/* Unit & KUK Observation Tables */}
      {units.map((unit, uIdx) => (
        <div
          key={unit.id}
          className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden"
        >
          <div className="px-5 py-3.5 bg-slate-50 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-mono font-bold text-[#0D6EFD]">
                Unit {uIdx + 1} · {unit.kodeUnit}
              </span>
              <h3 className="font-bold text-sm text-gray-900">{unit.judulUnit}</h3>
            </div>
            <span className="text-[11px] font-semibold text-gray-500">
              {unit.standarSkkni}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[780px]">
              <thead>
                <tr className="bg-white border-b border-gray-200 text-[11px] font-bold text-gray-600 uppercase">
                  <th className="py-2.5 px-4 w-24">Kode KUK</th>
                  <th className="py-2.5 px-4">Elemen &amp; Benchmark (Kriteria Unjuk Kerja)</th>
                  <th className="py-2.5 px-4 w-36 text-center">Pencapaian</th>
                  <th className="py-2.5 px-4 w-64">Penilaian Lanjut / Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(unit.elemenList || []).map((el) => {
                  const kuks =
                    (el.kukList || []).length > 0
                      ? el.kukList
                      : [
                          {
                            id: el.id,
                            kodeKuk: el.kodeElemen,
                            deskripsi: el.namaElemen,
                            elemenId: el.id,
                            unitId: unit.id
                          }
                        ];
                  return (
                    <React.Fragment key={el.id}>
                      <tr className="bg-slate-50/70">
                        <td
                          colSpan={4}
                          className="py-2 px-4 text-[11px] font-bold text-gray-800 border-y border-gray-100"
                        >
                          Elemen {el.kodeElemen}: {el.namaElemen}
                        </td>
                      </tr>
                      {kuks.map((kuk, kIdx) => {
                        const safeKukId = sanitizeSafeId(
                          kuk.id || `${el.id}_${kIdx + 1}`,
                          `kuk_${kIdx + 1}`
                        );
                        const current = itemMap[safeKukId] || {
                          kukId: safeKukId,
                          kodeUnit: unit.kodeUnit,
                          kodeKuk: kuk.kodeKuk || `${el.kodeElemen}.${kIdx + 1}`,
                          benchmark: kuk.deskripsi,
                          penilaian: '',
                          catatan: ''
                        };

                        return (
                          <tr key={safeKukId} className="hover:bg-blue-50/20">
                            <td className="py-3 px-4 font-mono font-bold text-gray-600 align-top">
                              {current.kodeKuk}
                            </td>
                            <td className="py-3 px-4 text-gray-800 align-top leading-relaxed">
                              {kuk.deskripsi}
                            </td>
                            <td className="py-3 px-4 align-top text-center">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isLockedTerminalForNonAdmin}
                                  onClick={() => updateKukItem(safeKukId, { penilaian: 'K' })}
                                  className={`px-3 py-1.5 rounded-lg border font-bold text-xs transition-colors disabled:opacity-50 ${
                                    current.penilaian === 'K'
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-white text-gray-600 border-gray-300 hover:bg-emerald-50'
                                  }`}
                                >
                                  K
                                </button>
                                <button
                                  type="button"
                                  disabled={isLockedTerminalForNonAdmin}
                                  onClick={() => updateKukItem(safeKukId, { penilaian: 'BK' })}
                                  className={`px-3 py-1.5 rounded-lg border font-bold text-xs transition-colors disabled:opacity-50 ${
                                    current.penilaian === 'BK'
                                      ? 'bg-rose-600 text-white border-rose-600'
                                      : 'bg-white text-gray-600 border-gray-300 hover:bg-rose-50'
                                  }`}
                                >
                                  BK
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-4 align-top">
                              <input
                                type="text"
                                value={current.catatan || ''}
                                disabled={isLockedTerminalForNonAdmin}
                                maxLength={300}
                                onChange={(e) =>
                                  updateKukItem(safeKukId, { catatan: e.target.value })
                                }
                                placeholder="Catatan bukti observasi..."
                                className="w-full p-2 text-[11px] bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-[#0D6EFD] disabled:bg-gray-100"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {/* Rekomendasi, Umpan Balik & Pengesahan Asesor */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5 text-xs">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
          <ShieldCheck className="w-5 h-5 text-[#0D6EFD]" />
          <h3 className="font-bold text-sm text-gray-900">
            Rekomendasi Hasil Observasi &amp; Pengesahan Asesor
          </h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="space-y-4">
            <div>
              <label className="block font-semibold text-gray-700 mb-1.5">
                Rekomendasi Penilaian Unjuk Kerja
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Proses', 'Kompeten', 'Belum Kompeten'] as const).map((recOpt) => (
                  <button
                    key={recOpt}
                    type="button"
                    disabled={isLockedTerminalForNonAdmin}
                    onClick={() => setIa01Data({ ...ia01Data, rekomendasi: recOpt })}
                    className={`py-2.5 px-3 rounded-xl border font-bold text-xs transition-all disabled:opacity-50 ${
                      ia01Data.rekomendasi === recOpt
                        ? recOpt === 'Kompeten'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                          : recOpt === 'Belum Kompeten'
                            ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                            : 'bg-amber-500 text-white border-amber-500 shadow-sm'
                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    {recOpt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">
                Umpan Balik untuk Asesi
              </label>
              <textarea
                rows={4}
                maxLength={2000}
                disabled={isLockedTerminalForNonAdmin}
                value={ia01Data.umpanBalik || ''}
                onChange={(e) => setIa01Data({ ...ia01Data, umpanBalik: e.target.value })}
                placeholder="Tuliskan umpan balik objektif terkait performa unjuk kerja Asesi..."
                className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-[#0D6EFD] disabled:opacity-75"
              />
            </div>
          </div>

          <SignaturePad
            key={`ia01-sig-${activeDocId}`}
            initialValue={ia01Data.tandaTanganAsesor}
            onSave={(url) => setIa01Data((prev) => ({ ...prev, tandaTanganAsesor: url }))}
            label="Tanda Tangan Digital Asesor Penguji"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-gray-100">
          <button
            type="button"
            disabled={isSaving || isLockedTerminalForNonAdmin}
            onClick={() => handleSaveObservation('Proses')}
            className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-gray-800 border border-gray-300 font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-4 h-4" /> Simpan Draft ke Database
          </button>
          <button
            type="button"
            disabled={isSaving || isLockedTerminalForNonAdmin}
            onClick={() => handleSaveObservation()}
            className="px-6 py-2.5 rounded-xl bg-[#0D6EFD] hover:bg-blue-700 text-white font-bold text-xs shadow-md inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Database className="w-4 h-4" />
            <span>{isSaving ? 'Menyimpan ke Firestore...' : 'Simpan & Finalisasi ke Database'}</span>
          </button>
        </div>
      </div>

      {/* Daftar Hasil Observasi FR.IA.01 Tersimpan */}
      {savedList.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-gray-200 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-xs text-gray-900 uppercase tracking-wider">
                Rekap Hasil Observasi FR.IA.01 Tersimpan
              </h3>
              <p className="text-[11px] text-gray-500">
                Klik baris Asesi untuk memuat atau memperbarui catatan observasi dari database.
              </p>
            </div>
            <span className="text-[11px] font-bold text-[#0D6EFD]">
              {savedList.length} Dokumen
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[700px]">
              <thead>
                <tr className="bg-white border-b border-gray-200 text-[11px] font-bold text-gray-600 uppercase">
                  <th className="py-2.5 px-4">Nama Asesi</th>
                  <th className="py-2.5 px-4">Skema</th>
                  <th className="py-2.5 px-4">Asesor</th>
                  <th className="py-2.5 px-4 text-center">Hasil KUK</th>
                  <th className="py-2.5 px-4">Rekomendasi</th>
                  <th className="py-2.5 px-4 text-center">Sinkronisasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {savedList.map((rec) => {
                  const inCloud = Boolean(firestoreRecords[rec.id]);
                  return (
                    <tr
                      key={rec.id}
                      onClick={() => {
                        setSelectedAsesiId(rec.asesiId);
                        setIa01Data(rec);
                      }}
                      className={`cursor-pointer hover:bg-blue-50/40 transition-colors ${
                        activeDocId === rec.id ? 'bg-blue-50/50' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-bold text-gray-900">{rec.asesiName}</td>
                      <td className="py-3 px-4 text-gray-800">{rec.namaSkema}</td>
                      <td className="py-3 px-4 text-gray-700">{rec.asesorName}</td>
                      <td className="py-3 px-4 text-center font-mono">
                        <span className="text-emerald-700 font-bold">{rec.kompetenCount} K</span>
                        {' / '}
                        <span className="text-rose-700 font-bold">{rec.belumKompetenCount} BK</span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded font-bold text-[10px] border ${
                            rec.rekomendasi === 'Kompeten'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : rec.rekomendasi === 'Belum Kompeten'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {rec.rekomendasi}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold text-[10px] ${
                            inCloud
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {inCloud ? (
                            <>
                              <Cloud className="w-3 h-3" /> Firestore
                            </>
                          ) : (
                            'Lokal'
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <SweetAlert
        isOpen={alertState.isOpen}
        type={alertState.type}
        title={alertState.title}
        message={alertState.message}
        onClose={() => setAlertState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};

export const FRIA01Form: React.FC<FRIA01FormProps> = (props) => (
  <IA01ErrorBoundary>
    <FRIA01FormContent {...props} />
  </IA01ErrorBoundary>
);
