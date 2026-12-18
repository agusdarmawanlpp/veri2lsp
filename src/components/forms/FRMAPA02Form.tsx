import React, { useEffect, useMemo, useState } from 'react';
import { Save, Printer, Trash2 } from 'lucide-react';
import { INITIAL_MAPA02 } from '../../data/mockData';
import {
  APL01Data,
  Asesi,
  MAPA02Data,
  MasterMUK,
  SkemaSertifikasi,
  User
} from '../../types';
import { SweetAlert } from '../common/SweetAlert';

interface FRMAPA02FormProps {
  currentUser?: User | null;
  submissions?: APL01Data[];
  skemaList?: SkemaSertifikasi[];
  masterMukList?: MasterMUK[];
  asesiList?: Asesi[];
  mapa02Records?: MAPA02Data[];
  onSaveMapa02?: (item: MAPA02Data) => Promise<void> | void;
  onDeleteMapa02?: (id: string) => Promise<void> | void;
}

const buildMapa02FromSkemaAndMuk = (
  asesi: { id: string; nama: string; email: string; skemaId: string; namaSkema: string } | undefined,
  skema: SkemaSertifikasi | undefined,
  masterMukList: MasterMUK[],
  currentUser?: User | null
): MAPA02Data => {
  if (!skema) return INITIAL_MAPA02;
  const matchingMuk = masterMukList.find((m) => m.skemaId === skema.id);
  const instruments = matchingMuk?.instruments || [];
  const units = (skema.unitKompetensiList || []).map((u, uIdx) => ({
    kodeUnit: u.kodeUnit,
    judulUnit: u.judulUnit,
    mukList:
      instruments.length > 0
        ? instruments.map((inst) => ({
            kodeMUK: inst.kodeInstrumen,
            deskripsi: `${inst.jenisFRIA} — ${inst.namaInstrumen}`,
            status: 'K' as const
          }))
        : (u.elemenList || []).map((el, eIdx) => ({
            kodeMUK: `MUK-${uIdx + 1}.${eIdx + 1}`,
            deskripsi: el.namaElemen,
            status: 'K' as const
          }))
  }));

  const safeId = `MAPA02_${asesi?.id || 'DEFAULT'}_${skema.id}`.replace(/[^a-zA-Z0-9_-]/g, '_');

  return {
    id: safeId,
    skemaId: skema.id,
    asesiId: asesi?.id || 'default',
    asesiName: asesi?.nama || 'Peserta Sertifikasi',
    asesiEmail: asesi?.email || '',
    asesorName: currentUser?.role === 'asesor' ? currentUser.name : 'Asesor Kompetensi',
    asesorEmail: currentUser?.role === 'asesor' ? currentUser.email : '',
    skemaName: skema.namaSkema,
    kelompokKerja: matchingMuk?.namaMuk || `Kelompok Pekerjaan - ${skema.kategori}`,
    units: units.length > 0 ? units : INITIAL_MAPA02.units,
    rekomendasi: 'K',
    catatan: ''
  };
};

export const FRMAPA02Form: React.FC<FRMAPA02FormProps> = ({
  currentUser,
  submissions = [],
  skemaList = [],
  masterMukList = [],
  asesiList = [],
  mapa02Records = [],
  onSaveMapa02,
  onDeleteMapa02
}) => {
  const candidates = useMemo(() => {
    const map = new Map<
      string,
      { id: string; nama: string; email: string; skemaId: string; namaSkema: string }
    >();
    submissions.forEach((s) => {
      map.set(s.asesiId, {
        id: s.asesiId,
        nama: s.namaLengkap,
        email: s.email || '',
        skemaId: s.skemaId,
        namaSkema: s.namaSkema
      });
    });
    asesiList.forEach((a) => {
      if (!map.has(a.id)) {
        map.set(a.id, {
          id: a.id,
          nama: a.nama,
          email: a.email || '',
          skemaId: a.skemaId,
          namaSkema: a.namaSkema
        });
      }
    });
    return Array.from(map.values());
  }, [submissions, asesiList]);

  const [selectedAsesiId, setSelectedAsesiId] = useState<string>(
    () => candidates[0]?.id || 'default'
  );
  const [selectedSkemaId, setSelectedSkemaId] = useState<string>(
    () => candidates[0]?.skemaId || skemaList[0]?.id || ''
  );

  useEffect(() => {
    const cand = candidates.find((c) => c.id === selectedAsesiId);
    if (cand?.skemaId) {
      setSelectedSkemaId(cand.skemaId);
    } else if (!selectedSkemaId && skemaList[0]?.id) {
      setSelectedSkemaId(skemaList[0].id);
    }
  }, [selectedAsesiId, candidates, skemaList, selectedSkemaId]);

  const activeCandidate = candidates.find((c) => c.id === selectedAsesiId) || candidates[0];
  const activeSkema =
    skemaList.find((s) => s.id === selectedSkemaId) || skemaList[0];

  const existingSaved = useMemo(
    () =>
      mapa02Records.find(
        (r) =>
          (activeCandidate && r.asesiId === activeCandidate.id && (!r.skemaId || r.skemaId === activeSkema?.id)) ||
          (activeSkema && r.skemaId === activeSkema.id && !activeCandidate)
      ),
    [mapa02Records, activeCandidate, activeSkema]
  );

  const [mapa02, setMapa02] = useState<MAPA02Data>(() =>
    existingSaved || buildMapa02FromSkemaAndMuk(activeCandidate, activeSkema, masterMukList, currentUser)
  );
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertMsg, setAlertMsg] = useState(
    'Hasil ceklis pengujian observasi MUK (FR.MAPA.02) telah disimpan ke database Google Sheets.'
  );
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (existingSaved) {
      setMapa02(existingSaved);
    } else {
      setMapa02(
        buildMapa02FromSkemaAndMuk(activeCandidate, activeSkema, masterMukList, currentUser)
      );
    }
  }, [existingSaved, activeCandidate, activeSkema, masterMukList, currentUser]);

  const toggleStatus = (unitIdx: number, mukIdx: number) => {
    const updatedUnits = mapa02.units.map((u, ui) =>
      ui !== unitIdx
        ? u
        : {
            ...u,
            mukList: u.mukList.map((m, mi) =>
              mi !== mukIdx
                ? m
                : { ...m, status: (m.status === 'K' ? 'BK' : 'K') as 'K' | 'BK' }
            )
          }
    );
    const hasBK = updatedUnits.some((u) => u.mukList.some((m) => m.status === 'BK'));
    setMapa02({
      ...mapa02,
      units: updatedUnits,
      rekomendasi: hasBK ? 'BK' : 'K'
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const payload: MAPA02Data = {
        ...mapa02,
        asesiId: activeCandidate?.id || mapa02.asesiId,
        asesiName: activeCandidate?.nama || mapa02.asesiName,
        asesiEmail: activeCandidate?.email || mapa02.asesiEmail,
        skemaId: activeSkema?.id || mapa02.skemaId
      };
      if (onSaveMapa02) {
        await onSaveMapa02(payload);
      }
      setAlertMsg(
        `Hasil ceklis pemetaan MUK (FR.MAPA.02) untuk ${payload.asesiName || payload.skemaName} telah disimpan ke Google Sheets.`
      );
      setAlertOpen(true);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!existingSaved || !onDeleteMapa02) return;
    await onDeleteMapa02(existingSaved.id);
    setAlertMsg('Rekaman FR.MAPA.02 berhasil dihapus dari Google Sheets.');
    setAlertOpen(true);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold text-purple-700 bg-purple-50 px-2.5 py-0.5 rounded border border-purple-200">
            FR.MAPA.02
          </span>
          <h2 className="text-xl font-bold text-gray-900 mt-1">
            Peta Asesmen &amp; Ceklis Observasi MUK
          </h2>
          <p className="text-xs text-gray-500">
            Peta pencapaian elemen dan kriteria unjuk kerja (KUK) berdasarkan Materi Uji Kompetensi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {candidates.length > 0 && (
            <select
              value={activeCandidate?.id || ''}
              onChange={(e) => setSelectedAsesiId(e.target.value)}
              className="px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-800 focus:outline-none focus:border-[#0D6EFD]"
            >
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nama} ({c.namaSkema})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" /> Cetak PDF
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Table MUK & Checklist */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3 text-xs">
            <div>
              <p className="font-bold text-gray-900 text-sm">{mapa02.skemaName}</p>
              <p className="text-gray-500">
                {mapa02.kelompokKerja}
                {mapa02.asesiName ? ` · Asesi: ${mapa02.asesiName}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-gray-700">Rekomendasi Asesor:</span>
              <select
                value={mapa02.rekomendasi}
                onChange={(e) =>
                  setMapa02({ ...mapa02, rekomendasi: e.target.value as 'K' | 'BK' })
                }
                className={`px-3 py-1 font-extrabold rounded-lg border ${
                  mapa02.rekomendasi === 'K'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : 'bg-rose-100 text-rose-800 border-rose-300'
                }`}
              >
                <option value="K">KOMPETEN (K)</option>
                <option value="BK">BELUM KOMPETEN (BK)</option>
              </select>
            </div>
          </div>

          {mapa02.units.map((unit, uIdx) => (
            <div
              key={`${unit.kodeUnit}-${uIdx}`}
              className="border border-gray-200 rounded-2xl overflow-hidden space-y-0"
            >
              <div className="bg-slate-50 p-3 border-b border-gray-200 text-xs font-bold text-gray-800 flex justify-between items-center">
                <span>
                  Unit {uIdx + 1}: {unit.kodeUnit} - {unit.judulUnit}
                </span>
                <span className="text-[10px] text-blue-600 bg-blue-50 px-2 py-0.5 rounded font-semibold">
                  SKKNI Valid
                </span>
              </div>

              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-white text-[11px] font-bold text-gray-600 uppercase border-b border-gray-200">
                    <th className="py-2.5 px-4 w-32">Kode MUK</th>
                    <th className="py-2.5 px-4">Kriteria Unjuk Kerja / Deskripsi Pengujian</th>
                    <th className="py-2.5 px-4 w-40 text-center">Hasil Penilaian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-xs text-gray-800">
                  {unit.mukList.map((muk, mIdx) => (
                    <tr key={`${muk.kodeMUK}-${mIdx}`} className="hover:bg-gray-50">
                      <td className="py-3 px-4 font-bold text-blue-600">{muk.kodeMUK}</td>
                      <td className="py-3 px-4 font-medium">{muk.deskripsi}</td>
                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => toggleStatus(uIdx, mIdx)}
                          className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                            muk.status === 'K'
                              ? 'bg-emerald-600 text-white shadow-sm'
                              : 'bg-rose-600 text-white shadow-sm'
                          }`}
                        >
                          {muk.status === 'K' ? '✓ Kompeten' : '✕ Belum Kompeten'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              Catatan Asesor (FR.MAPA.02)
            </label>
            <textarea
              rows={2}
              value={mapa02.catatan || ''}
              onChange={(e) => setMapa02({ ...mapa02, catatan: e.target.value })}
              placeholder="Catatan tambahan peta instrumen asesmen..."
              className="w-full p-2.5 text-xs bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:border-[#0D6EFD]"
            />
          </div>

          <div className="pt-4 border-t border-gray-100 flex items-center justify-end gap-2">
            {existingSaved && onDeleteMapa02 && (
              <button
                type="button"
                onClick={handleDelete}
                className="px-4 py-2.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Hapus Rekaman
              </button>
            )}
            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md flex items-center gap-2 disabled:opacity-60"
            >
              <Save className="w-4 h-4" /> {isSaving ? 'Menyimpan...' : 'Simpan FR.MAPA.02'}
            </button>
          </div>
        </div>
      </form>

      <SweetAlert
        isOpen={alertOpen}
        type="success"
        title="Peta Asesmen Tersimpan!"
        message={alertMsg}
        onClose={() => setAlertOpen(false)}
      />
    </div>
  );
};
