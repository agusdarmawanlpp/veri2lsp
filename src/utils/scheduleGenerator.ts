import {
  Asesi,
  Asesor,
  AsesorSkemaRelation,
  JadwalAsesiRecord,
  JadwalSesiRecord,
  JadwalUji,
  SkemaSertifikasi,
  TUK
} from '../types';
import { computeDailySessionSlots, DailySessionSlot } from './excelAsesiJadwal';
import { deriveAsesorSkemaFromLegacy, sanitizeSafeId } from './masterFirestore';

export interface EligibleAsesorItem {
  asesor: Asesor;
  relation: AsesorSkemaRelation;
  expiryDate?: string;
  metExpiryDate?: string;
}

export interface IneligibleAsesorItem {
  asesor: Asesor;
  relation?: AsesorSkemaRelation;
  reason: string;
}

export type ScheduleConflictCategory =
  | 'asesor_competence'
  | 'asesor_conflict'
  | 'tuk_conflict'
  | 'asesi_conflict'
  | 'capacity'
  | 'insufficient_asesor'
  | 'unverified_excluded';

export interface ScheduleConflictItem {
  id: string;
  severity: 'blocking' | 'warning';
  category: ScheduleConflictCategory;
  title: string;
  detail: string;
}

export interface ScheduleSimulationParams {
  skema: SkemaSertifikasi | null;
  asesiList: Asesi[];
  selectedAsesorIds: string[];
  asesorList: Asesor[];
  asesorSkemaList: AsesorSkemaRelation[];
  tukList: TUK[];
  selectedTukId: string; // 'AUTO' or specific TUK id/nama
  existingJadwalList: JadwalUji[];
  existingSesiList: JadwalSesiRecord[];
  existingJadwalAsesiList: JadwalAsesiRecord[];
  replacePreviousAuto: boolean;
  skipAlreadyScheduledAsesi?: boolean;
  tanggalMulai: string;
  jamOperasionalMulai: string;
  jamOperasionalSelesai: string;
  jumlahSesiPerHari: number;
  durasiMenit: number;
  gunakanIstirahat: boolean;
  istirahatMulai: string;
  istirahatSelesai: string;
  kuotaPerSesi: number;
  namaKegiatanPrefix?: string;
}

export interface ScheduleSimulationResult {
  skema: SkemaSertifikasi | null;
  totalAsesiInSkema: number;
  verifiedAsesiInSkema: Asesi[];
  unverifiedAsesiInSkema: Asesi[];
  alreadyScheduledAsesi: Asesi[];
  candidateAsesi: Asesi[];
  slotsPerDay: DailySessionSlot[];
  slotWarning?: string;
  eligibleAsesors: EligibleAsesorItem[];
  ineligibleAsesors: IneligibleAsesorItem[];
  selectedEligibleAsesors: EligibleAsesorItem[];
  generatedJadwals: JadwalUji[];
  generatedSesi: JadwalSesiRecord[];
  generatedPeserta: JadwalAsesiRecord[];
  conflicts: ScheduleConflictItem[];
  hasBlockingConflicts: boolean;
  canSave: boolean;
  summary: {
    totalSesiTerbentuk: number;
    totalHariDibutuhkan: number;
    totalAsesiDijadwalkan: number;
    totalAsesiBelumTerjadwal: number;
    totalAsesorBertugas: number;
    kapasitasEfektifPerSesi: number;
  };
}

const normalizeText = (value?: string): string =>
  (value || '').trim().toLowerCase().replace(/\s+/g, ' ');

const parseTimeToMinutes = (timeStr?: string): number | null => {
  if (!timeStr) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (isNaN(hh) || isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
};

const intervalsOverlap = (aStart: number, aEnd: number, bStart: number, bEnd: number): boolean =>
  aStart < bEnd && bStart < aEnd;

const addDaysIso = (isoDate: string, offset: number): string => {
  const base = isoDate ? new Date(`${isoDate}T00:00:00`) : new Date();
  if (isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + offset);
    return fallback.toISOString().slice(0, 10);
  }
  base.setDate(base.getDate() + offset);
  const yyyy = base.getFullYear();
  const mm = String(base.getMonth() + 1).padStart(2, '0');
  const dd = String(base.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const isValidIsoDate = (dateStr?: string): boolean =>
  Boolean(dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim()));

export const isAsesiVerified = (asesi: Asesi): boolean => {
  const apl01 = normalizeText(asesi.statusAPL01);
  const verif = normalizeText(asesi.statusVerifikasi);

  if (
    apl01.includes('tolak') ||
    apl01.includes('pending') ||
    apl01.includes('draft') ||
    verif.includes('tolak') ||
    verif.includes('pending') ||
    verif.includes('draft') ||
    verif.includes('belum') ||
    verif.includes('tunggu') ||
    verif.includes('reject')
  ) {
    return false;
  }

  if (apl01 === 'terverifikasi') return true;

  return (
    verif.includes('verif') ||
    verif.includes('terima') ||
    verif.includes('valid') ||
    verif.includes('approv') ||
    verif === 'ok'
  );
};

export const doesAsesiMatchSkema = (asesi: Asesi, skema: SkemaSertifikasi): boolean => {
  const sId = normalizeText(skema.id);
  const sKode = normalizeText(skema.kodeSkema);
  const sNama = normalizeText(skema.namaSkema);

  const aSkemaId = normalizeText(asesi.skemaId);
  const aSkemaNama = normalizeText(asesi.namaSkema);

  if (aSkemaId && (aSkemaId === sId || aSkemaId === sKode)) return true;
  if (
    aSkemaNama &&
    (aSkemaNama === sNama ||
      aSkemaNama === sKode ||
      (sNama.length >= 6 && (aSkemaNama.includes(sNama) || sNama.includes(aSkemaNama))))
  ) {
    return true;
  }
  return false;
};

export const filterAsesiBySkema = (asesiList: Asesi[], skema: SkemaSertifikasi | null) => {
  if (!skema) {
    return {
      allInSkema: [] as Asesi[],
      verifiedInSkema: [] as Asesi[],
      unverifiedInSkema: [] as Asesi[]
    };
  }
  const allInSkema = asesiList.filter((a) => doesAsesiMatchSkema(a, skema));
  const verifiedInSkema = allInSkema.filter(isAsesiVerified);
  const unverifiedInSkema = allInSkema.filter((a) => !isAsesiVerified(a));
  return { allInSkema, verifiedInSkema, unverifiedInSkema };
};

export const getEffectiveAsesorSkemaRelations = (
  asesorSkemaList: AsesorSkemaRelation[],
  asesorList: Asesor[],
  skemaList: SkemaSertifikasi[]
): AsesorSkemaRelation[] => {
  if (asesorSkemaList.length > 0) {
    return asesorSkemaList;
  }
  return deriveAsesorSkemaFromLegacy(asesorList, skemaList);
};

export const relationMatchesSkema = (
  rel: AsesorSkemaRelation,
  skema: SkemaSertifikasi
): boolean => {
  const sId = normalizeText(skema.id);
  const sKode = normalizeText(skema.kodeSkema);
  const sNama = normalizeText(skema.namaSkema);

  const rId = normalizeText(rel.skemaId);
  const rKode = normalizeText(rel.kodeSkema);
  const rNama = normalizeText(rel.namaSkema);

  return (
    (rId !== '' && (rId === sId || rId === sKode)) ||
    (rKode !== '' && rKode === sKode) ||
    (rNama !== '' && rNama === sNama)
  );
};

export const getEligibleAsesorsForSkema = (params: {
  skema: SkemaSertifikasi | null;
  asesorList: Asesor[];
  asesorSkemaList: AsesorSkemaRelation[];
  skemaList?: SkemaSertifikasi[];
  referenceDate?: string;
}): {
  eligible: EligibleAsesorItem[];
  ineligible: IneligibleAsesorItem[];
} => {
  const { skema, asesorList, asesorSkemaList, skemaList = [], referenceDate } = params;
  if (!skema) {
    return { eligible: [], ineligible: [] };
  }

  const refDate = isValidIsoDate(referenceDate)
    ? referenceDate!.trim()
    : new Date().toISOString().slice(0, 10);

  const effectiveRelations = getEffectiveAsesorSkemaRelations(
    asesorSkemaList,
    asesorList,
    skemaList.length > 0 ? skemaList : [skema]
  );

  const matchingRelations = effectiveRelations.filter((rel) => relationMatchesSkema(rel, skema));
  const asesorById = new Map<string, Asesor>();
  asesorList.forEach((a) => asesorById.set(a.id, a));

  const eligibleMap = new Map<string, EligibleAsesorItem>();
  const ineligibleMap = new Map<string, IneligibleAsesorItem>();

  matchingRelations.forEach((rel) => {
    const asesor =
      asesorById.get(rel.asesorId) ||
      asesorList.find((a) => normalizeText(a.nama) === normalizeText(rel.asesorName));
    if (!asesor) return;

    if (rel.status !== 'Aktif') {
      if (!eligibleMap.has(asesor.id) && !ineligibleMap.has(asesor.id)) {
        ineligibleMap.set(asesor.id, {
          asesor,
          relation: rel,
          reason: `Relasi skema ${skema.kodeSkema} berstatus Nonaktif`
        });
      }
      return;
    }

    if (asesor.status !== 'Aktif') {
      if (!eligibleMap.has(asesor.id) && !ineligibleMap.has(asesor.id)) {
        ineligibleMap.set(asesor.id, {
          asesor,
          relation: rel,
          reason: `Status asesor saat ini "${asesor.status}"`
        });
      }
      return;
    }

    const skemaExpiry = isValidIsoDate(rel.tanggalSertifikatBerakhir)
      ? rel.tanggalSertifikatBerakhir!.trim()
      : isValidIsoDate(asesor.kompetensiTeknisTanggalBerakhir)
        ? asesor.kompetensiTeknisTanggalBerakhir!.trim()
        : undefined;

    if (skemaExpiry && skemaExpiry < refDate) {
      if (!eligibleMap.has(asesor.id) && !ineligibleMap.has(asesor.id)) {
        ineligibleMap.set(asesor.id, {
          asesor,
          relation: rel,
          reason: `Sertifikat kompetensi skema kedaluwarsa (${skemaExpiry} < ${refDate})`
        });
      }
      return;
    }

    const metExpiry = isValidIsoDate(asesor.tanggalSertifikatBerakhir)
      ? asesor.tanggalSertifikatBerakhir!.trim()
      : undefined;

    if (metExpiry && metExpiry < refDate) {
      if (!eligibleMap.has(asesor.id) && !ineligibleMap.has(asesor.id)) {
        ineligibleMap.set(asesor.id, {
          asesor,
          relation: rel,
          reason: `Sertifikat Asesor MET kedaluwarsa (${metExpiry} < ${refDate})`
        });
      }
      return;
    }

    ineligibleMap.delete(asesor.id);
    if (!eligibleMap.has(asesor.id)) {
      eligibleMap.set(asesor.id, {
        asesor,
        relation: rel,
        expiryDate: skemaExpiry,
        metExpiryDate: metExpiry
      });
    }
  });

  return {
    eligible: Array.from(eligibleMap.values()),
    ineligible: Array.from(ineligibleMap.values())
  };
};

interface BusyInterval {
  startMin: number;
  endMin: number;
  label: string;
}

const hasBusyOverlap = (
  map: Map<string, BusyInterval[]>,
  key: string,
  startMin: number,
  endMin: number
): BusyInterval | undefined => {
  const list = map.get(key);
  if (!list) return undefined;
  return list.find((item) => intervalsOverlap(item.startMin, item.endMin, startMin, endMin));
};

const pushBusyInterval = (
  map: Map<string, BusyInterval[]>,
  key: string,
  interval: BusyInterval
) => {
  const list = map.get(key) || [];
  list.push(interval);
  map.set(key, list);
};

export const simulateAndValidateScheduleGeneration = (
  params: ScheduleSimulationParams
): ScheduleSimulationResult => {
  const {
    skema,
    asesiList,
    selectedAsesorIds,
    asesorList,
    asesorSkemaList,
    tukList,
    selectedTukId,
    existingJadwalList,
    existingSesiList,
    existingJadwalAsesiList,
    replacePreviousAuto,
    skipAlreadyScheduledAsesi = true,
    tanggalMulai,
    jamOperasionalMulai,
    jamOperasionalSelesai,
    jumlahSesiPerHari,
    durasiMenit,
    gunakanIstirahat,
    istirahatMulai,
    istirahatSelesai,
    kuotaPerSesi,
    namaKegiatanPrefix
  } = params;

  const conflicts: ScheduleConflictItem[] = [];
  const { slots: slotsPerDay, warning: slotWarning } = computeDailySessionSlots({
    jamOperasionalMulai,
    jamOperasionalSelesai,
    jumlahSesiPerHari,
    durasiMenit,
    gunakanIstirahat,
    istirahatMulai,
    istirahatSelesai
  });

  if (slotWarning) {
    conflicts.push({
      id: 'slot-warning',
      severity: 'warning',
      category: 'capacity',
      title: 'Penyesuaian Slot Harian',
      detail: slotWarning
    });
  }

  if (!skema) {
    conflicts.push({
      id: 'no-skema',
      severity: 'blocking',
      category: 'asesor_competence',
      title: 'Skema Sertifikasi Belum Dipilih',
      detail: 'Pilih skema sertifikasi terlebih dahulu sebelum menjalankan simulasi jadwal.'
    });
    return {
      skema: null,
      totalAsesiInSkema: 0,
      verifiedAsesiInSkema: [],
      unverifiedAsesiInSkema: [],
      alreadyScheduledAsesi: [],
      candidateAsesi: [],
      slotsPerDay,
      slotWarning,
      eligibleAsesors: [],
      ineligibleAsesors: [],
      selectedEligibleAsesors: [],
      generatedJadwals: [],
      generatedSesi: [],
      generatedPeserta: [],
      conflicts,
      hasBlockingConflicts: true,
      canSave: false,
      summary: {
        totalSesiTerbentuk: 0,
        totalHariDibutuhkan: 0,
        totalAsesiDijadwalkan: 0,
        totalAsesiBelumTerjadwal: 0,
        totalAsesorBertugas: 0,
        kapasitasEfektifPerSesi: kuotaPerSesi
      }
    };
  }

  if (skema.status !== 'Aktif') {
    conflicts.push({
      id: 'skema-inactive',
      severity: 'blocking',
      category: 'asesor_competence',
      title: 'Skema Sertifikasi Nonaktif',
      detail: `Skema "${skema.namaSkema}" berstatus Nonaktif dan tidak dapat dijadwalkan.`
    });
  }

  const { allInSkema, verifiedInSkema, unverifiedInSkema } = filterAsesiBySkema(asesiList, skema);

  if (unverifiedInSkema.length > 0) {
    conflicts.push({
      id: 'unverified-asesi',
      severity: 'warning',
      category: 'unverified_excluded',
      title: `${unverifiedInSkema.length} Asesi Belum Terverifikasi Dikecualikan`,
      detail: `Dari ${allInSkema.length} asesi pada skema ${skema.namaSkema}, hanya ${verifiedInSkema.length} asesi Terverifikasi yang dihitung dalam simulasi. Asesi belum terverifikasi: ${unverifiedInSkema
        .slice(0, 5)
        .map((a) => `${a.nama} (${a.statusAPL01})`)
        .join(', ')}${unverifiedInSkema.length > 5 ? ', ...' : ''}.`
    });
  }

  // Determine which existing schedules/sessions remain active (excluding autoGenerated if replacePreviousAuto is true)
  const replacedJadwalIds = new Set(
    replacePreviousAuto
      ? existingJadwalList.filter((j) => j.autoGenerated).map((j) => j.id)
      : []
  );

  const activeExistingJadwal = existingJadwalList.filter((j) => !replacedJadwalIds.has(j.id));
  const activeExistingSesi = existingSesiList.filter((s) => !replacedJadwalIds.has(s.jadwalId));
  const activeExistingPeserta = existingJadwalAsesiList.filter(
    (p) => !replacedJadwalIds.has(p.jadwalId) && p.statusPenjadwalan !== 'Dibatalkan'
  );

  // Check Asesi already scheduled on the SAME skema
  const scheduledSameSkemaAsesiIds = new Set<string>();
  activeExistingPeserta.forEach((p) => {
    if (
      normalizeText(p.skemaId) === normalizeText(skema.id) ||
      normalizeText(p.namaSkema) === normalizeText(skema.namaSkema)
    ) {
      scheduledSameSkemaAsesiIds.add(p.asesiId);
    }
  });
  activeExistingJadwal.forEach((j) => {
    const sameSkema =
      normalizeText(j.skemaId) === normalizeText(skema.id) ||
      normalizeText(j.namaSkema) === normalizeText(skema.namaSkema);
    if (sameSkema && Array.isArray(j.asesiList)) {
      j.asesiList.forEach((a) => scheduledSameSkemaAsesiIds.add(a.id));
    }
  });

  const alreadyScheduledAsesi = skipAlreadyScheduledAsesi
    ? verifiedInSkema.filter((a) => scheduledSameSkemaAsesiIds.has(a.id))
    : [];
  const candidateAsesi = skipAlreadyScheduledAsesi
    ? verifiedInSkema.filter((a) => !scheduledSameSkemaAsesiIds.has(a.id))
    : verifiedInSkema;

  if (alreadyScheduledAsesi.length > 0) {
    conflicts.push({
      id: 'already-scheduled-asesi',
      severity: 'warning',
      category: 'asesi_conflict',
      title: `${alreadyScheduledAsesi.length} Asesi Terverifikasi Sudah Terjadwal pada Skema Ini`,
      detail: `Sistem otomatis melewati ${alreadyScheduledAsesi.length} asesi yang sudah memiliki jadwal aktif pada skema ${skema.namaSkema} agar tidak terjadi duplikasi.`
    });
  }

  if (candidateAsesi.length === 0) {
    conflicts.push({
      id: 'no-candidate-asesi',
      severity: 'blocking',
      category: 'unverified_excluded',
      title: 'Tidak Ada Asesi Terverifikasi yang Siap Dijadwalkan',
      detail:
        verifiedInSkema.length === 0
          ? `Tidak ditemukan asesi berstatus Terverifikasi pada skema ${skema.namaSkema}.`
          : `Seluruh ${verifiedInSkema.length} asesi terverifikasi pada skema ini sudah masuk jadwal aktif.`
    });
  }

  const { eligible: eligibleAsesors, ineligible: ineligibleAsesors } = getEligibleAsesorsForSkema({
    skema,
    asesorList,
    asesorSkemaList,
    skemaList: [skema],
    referenceDate: tanggalMulai
  });

  const eligibleById = new Map<string, EligibleAsesorItem>();
  eligibleAsesors.forEach((item) => eligibleById.set(item.asesor.id, item));

  const ineligibleById = new Map<string, IneligibleAsesorItem>();
  ineligibleAsesors.forEach((item) => ineligibleById.set(item.asesor.id, item));

  const selectedEligibleAsesors: EligibleAsesorItem[] = [];
  selectedAsesorIds.forEach((asesorId) => {
    const ok = eligibleById.get(asesorId);
    if (ok) {
      selectedEligibleAsesors.push(ok);
      return;
    }
    const bad = ineligibleById.get(asesorId);
    if (bad) {
      conflicts.push({
        id: `invalid-asesor-${asesorId}`,
        severity: 'blocking',
        category: 'asesor_competence',
        title: `Asesor Tidak Memenuhi Syarat: ${bad.asesor.nama}`,
        detail: bad.reason
      });
    } else {
      const unknownAsesor = asesorList.find((a) => a.id === asesorId);
      conflicts.push({
        id: `unlinked-asesor-${asesorId}`,
        severity: 'blocking',
        category: 'asesor_competence',
        title: `Kompetensi Asesor Tidak Sesuai Skema`,
        detail: `${unknownAsesor?.nama || asesorId} tidak memiliki relasi aktif pada skema ${skema.namaSkema} di koleksi asesor_skema.`
      });
    }
  });

  if (selectedEligibleAsesors.length === 0) {
    conflicts.push({
      id: 'no-selected-asesor',
      severity: 'blocking',
      category: 'insufficient_asesor',
      title: 'Asesor Kompeten Belum Dipilih / Tidak Tersedia',
      detail:
        eligibleAsesors.length === 0
          ? `Belum ada asesor berstatus Aktif dengan sertifikat berlaku untuk skema ${skema.namaSkema}. Tambahkan atau perbarui relasi pada Master Asesor.`
          : 'Pilih minimal 1 asesor kompeten yang tersedia untuk skema ini.'
    });
  }

  // Resolve TUK pool
  const selectedTukPool: TUK[] =
    selectedTukId && selectedTukId !== 'AUTO'
      ? tukList.filter((t) => t.id === selectedTukId || t.namaTUK === selectedTukId)
      : tukList;

  if (selectedTukPool.length === 0) {
    conflicts.push({
      id: 'no-tuk',
      severity: 'blocking',
      category: 'tuk_conflict',
      title: 'TUK Tidak Tersedia',
      detail: 'Belum ada data TUK aktif yang dipilih untuk pelaksanaan uji kompetensi.'
    });
  }

  const requestedKuota = Math.max(1, Number(kuotaPerSesi) || 1);
  const minTukCapacity =
    selectedTukPool.length > 0
      ? Math.min(...selectedTukPool.map((t) => Math.max(1, Number(t.kapasitas) || requestedKuota)))
      : requestedKuota;

  if (selectedTukPool.some((t) => requestedKuota > (t.kapasitas || requestedKuota))) {
    conflicts.push({
      id: 'capacity-tuk-cap',
      severity: 'warning',
      category: 'capacity',
      title: 'Kapasitas Sesi Disesuaikan dengan Kapasitas TUK',
      detail: `Kuota input (${requestedKuota} peserta/sesi) melebihi kapasitas ruangan TUK (${minTukCapacity}). Kapasitas tiap sesi otomatis dibatasi sesuai kapasitas maksimal TUK.`
    });
  }

  // Build occupied time maps from active existing schedules/sessions/participants
  const asesorBusyMap = new Map<string, BusyInterval[]>();
  const tukBusyMap = new Map<string, BusyInterval[]>();
  const asesiBusyMap = new Map<string, BusyInterval[]>();

  const registerScheduleBusy = (paramsItem: {
    tanggalUji: string;
    waktuMulai?: string;
    waktuSelesai?: string;
    kodeJadwal: string;
    asesorId?: string;
    asesorName?: string;
    tukId?: string;
    tukNama?: string;
    asesiIds?: string[];
  }) => {
    const startMin = parseTimeToMinutes(paramsItem.waktuMulai) ?? 8 * 60;
    const endMin = parseTimeToMinutes(paramsItem.waktuSelesai) ?? startMin + 240;
    const label = `${paramsItem.kodeJadwal} (${paramsItem.waktuMulai || '08:00'}–${paramsItem.waktuSelesai || '12:00'})`;
    const dateKey = paramsItem.tanggalUji.trim();
    if (!dateKey) return;

    if (paramsItem.asesorId) {
      pushBusyInterval(asesorBusyMap, `id:${paramsItem.asesorId}__${dateKey}`, {
        startMin,
        endMin,
        label
      });
    }
    if (paramsItem.asesorName) {
      pushBusyInterval(asesorBusyMap, `name:${normalizeText(paramsItem.asesorName)}__${dateKey}`, {
        startMin,
        endMin,
        label
      });
    }
    if (paramsItem.tukId) {
      pushBusyInterval(tukBusyMap, `id:${paramsItem.tukId}__${dateKey}`, {
        startMin,
        endMin,
        label
      });
    }
    if (paramsItem.tukNama) {
      pushBusyInterval(tukBusyMap, `name:${normalizeText(paramsItem.tukNama)}__${dateKey}`, {
        startMin,
        endMin,
        label
      });
    }
    (paramsItem.asesiIds || []).forEach((aid) => {
      if (aid) {
        pushBusyInterval(asesiBusyMap, `${aid}__${dateKey}`, { startMin, endMin, label });
      }
    });
  };

  activeExistingJadwal.forEach((j) => {
    registerScheduleBusy({
      tanggalUji: j.tanggalUji,
      waktuMulai: j.waktuMulai,
      waktuSelesai: j.waktuSelesai,
      kodeJadwal: j.kodeJadwal,
      asesorId: j.asesorId,
      asesorName: j.asesorName,
      tukId: j.tukId,
      tukNama: j.tuk,
      asesiIds: (j.asesiList || []).map((a) => a.id)
    });
  });

  activeExistingSesi.forEach((s) => {
    registerScheduleBusy({
      tanggalUji: s.tanggalUji,
      waktuMulai: s.waktuMulai,
      waktuSelesai: s.waktuSelesai,
      kodeJadwal: s.kodeJadwal,
      asesorId: s.asesorId,
      asesorName: s.asesorName,
      tukId: s.tukId,
      tukNama: s.tukNama
    });
  });

  activeExistingPeserta.forEach((p) => {
    const startMin = parseTimeToMinutes(p.waktuMulai) ?? 8 * 60;
    const endMin = parseTimeToMinutes(p.waktuSelesai) ?? startMin + 240;
    pushBusyInterval(asesiBusyMap, `${p.asesiId}__${p.tanggalUji.trim()}`, {
      startMin,
      endMin,
      label: `${p.kodeJadwal} (${p.waktuMulai}–${p.waktuSelesai})`
    });
  });

  const generatedJadwals: JadwalUji[] = [];
  const generatedSesi: JadwalSesiRecord[] = [];
  const generatedPeserta: JadwalAsesiRecord[] = [];

  const hasInitialBlockers = conflicts.some((c) => c.severity === 'blocking');
  if (hasInitialBlockers) {
    return {
      skema,
      totalAsesiInSkema: allInSkema.length,
      verifiedAsesiInSkema: verifiedInSkema,
      unverifiedAsesiInSkema: unverifiedInSkema,
      alreadyScheduledAsesi,
      candidateAsesi,
      slotsPerDay,
      slotWarning,
      eligibleAsesors,
      ineligibleAsesors,
      selectedEligibleAsesors,
      generatedJadwals,
      generatedSesi,
      generatedPeserta,
      conflicts,
      hasBlockingConflicts: true,
      canSave: false,
      summary: {
        totalSesiTerbentuk: 0,
        totalHariDibutuhkan: 0,
        totalAsesiDijadwalkan: 0,
        totalAsesiBelumTerjadwal: candidateAsesi.length,
        totalAsesorBertugas: 0,
        kapasitasEfektifPerSesi: Math.min(requestedKuota, minTukCapacity)
      }
    };
  }

  // Greedy conflict-free assignment across days, slots, TUKs, and eligible assessors
  let remainingQueue = [...candidateAsesi];
  const asesorLoadCount = new Map<string, number>();
  selectedEligibleAsesors.forEach((item) => asesorLoadCount.set(item.asesor.id, 0));

  const seenSkippedNotes = new Set<string>();
  const batchStamp = Date.now();
  const MAX_DAYS = 60;
  let globalSessionSeq = 0;

  for (let dayOffset = 0; dayOffset < MAX_DAYS && remainingQueue.length > 0; dayOffset++) {
    const tanggalUji = addDaysIso(tanggalMulai, dayOffset);

    for (let slotIdx = 0; slotIdx < slotsPerDay.length && remainingQueue.length > 0; slotIdx++) {
      const slot = slotsPerDay[slotIdx];
      const slotStart = parseTimeToMinutes(slot.waktuMulai) ?? 8 * 60;
      const slotEnd = parseTimeToMinutes(slot.waktuSelesai) ?? slotStart + slot.durasiMenit;

      // Check which selected assessors are free at (tanggalUji, slot) & still have valid cert on tanggalUji
      const freeAsesors = selectedEligibleAsesors
        .filter((item) => {
          const skemaExp = item.expiryDate;
          const metExp = item.metExpiryDate;
          if ((skemaExp && skemaExp < tanggalUji) || (metExp && metExp < tanggalUji)) {
            const noteKey = `exp-${item.asesor.id}-${tanggalUji}`;
            if (!seenSkippedNotes.has(noteKey)) {
              seenSkippedNotes.add(noteKey);
              conflicts.push({
                id: noteKey,
                severity: 'warning',
                category: 'asesor_competence',
                title: `Kompetensi Asesor Berakhir Sebelum ${tanggalUji}`,
                detail: `${item.asesor.nama} tidak ditugaskan pada tanggal ${tanggalUji} karena sertifikat berlaku sampai ${skemaExp || metExp}.`
              });
            }
            return false;
          }

          const byId = hasBusyOverlap(
            asesorBusyMap,
            `id:${item.asesor.id}__${tanggalUji}`,
            slotStart,
            slotEnd
          );
          const byName = hasBusyOverlap(
            asesorBusyMap,
            `name:${normalizeText(item.asesor.nama)}__${tanggalUji}`,
            slotStart,
            slotEnd
          );
          const conflict = byId || byName;
          if (conflict) {
            const noteKey = `busy-asr-${item.asesor.id}-${tanggalUji}-${slot.sessionNumber}`;
            if (!seenSkippedNotes.has(noteKey)) {
              seenSkippedNotes.add(noteKey);
              conflicts.push({
                id: noteKey,
                severity: 'warning',
                category: 'asesor_conflict',
                title: `Bentrok Jadwal Asesor Dilewati (${tanggalUji} Sesi ${slot.sessionNumber})`,
                detail: `${item.asesor.nama} sudah memiliki jadwal ${conflict.label}, sehingga digeser ke slot lain yang tersedia.`
              });
            }
            return false;
          }
          return true;
        })
        .sort(
          (a, b) =>
            (asesorLoadCount.get(a.asesor.id) || 0) - (asesorLoadCount.get(b.asesor.id) || 0)
        );

      // Check which TUKs are free at (tanggalUji, slot)
      const freeTuks = selectedTukPool.filter((tuk) => {
        const byId = hasBusyOverlap(tukBusyMap, `id:${tuk.id}__${tanggalUji}`, slotStart, slotEnd);
        const byName = hasBusyOverlap(
          tukBusyMap,
          `name:${normalizeText(tuk.namaTUK)}__${tanggalUji}`,
          slotStart,
          slotEnd
        );
        const conflict = byId || byName;
        if (conflict) {
          const noteKey = `busy-tuk-${tuk.id}-${tanggalUji}-${slot.sessionNumber}`;
          if (!seenSkippedNotes.has(noteKey)) {
            seenSkippedNotes.add(noteKey);
            conflicts.push({
              id: noteKey,
              severity: 'warning',
              category: 'tuk_conflict',
              title: `Bentrok TUK Dilewati (${tanggalUji} Sesi ${slot.sessionNumber})`,
              detail: `${tuk.namaTUK} sudah digunakan oleh ${conflict.label}, sehingga sistem memilih slot/TUK lain.`
            });
          }
          return false;
        }
        return true;
      });

      const parallelRooms = Math.min(freeAsesors.length, freeTuks.length);
      for (let pairIdx = 0; pairIdx < parallelRooms && remainingQueue.length > 0; pairIdx++) {
        const chosenAsesor = freeAsesors[pairIdx];
        const chosenTuk = freeTuks[pairIdx];
        const sessionQuota = Math.max(
          1,
          Math.min(requestedKuota, Number(chosenTuk.kapasitas) || requestedKuota)
        );

        const placedForSession: Asesi[] = [];
        const stillUnplaced: Asesi[] = [];

        remainingQueue.forEach((asesi) => {
          if (placedForSession.length < sessionQuota) {
            const asesiConflict = hasBusyOverlap(
              asesiBusyMap,
              `${asesi.id}__${tanggalUji}`,
              slotStart,
              slotEnd
            );
            if (!asesiConflict) {
              placedForSession.push(asesi);
              return;
            }
            const noteKey = `busy-asi-${asesi.id}-${tanggalUji}-${slot.sessionNumber}`;
            if (!seenSkippedNotes.has(noteKey)) {
              seenSkippedNotes.add(noteKey);
              conflicts.push({
                id: noteKey,
                severity: 'warning',
                category: 'asesi_conflict',
                title: `Bentrok Jadwal Asesi (${asesi.nama})`,
                detail: `${asesi.nama} sudah terjadwal pada ${asesiConflict.label} tanggal ${tanggalUji}, sehingga ditempatkan di sesi berikutnya.`
              });
            }
          }
          stillUnplaced.push(asesi);
        });

        remainingQueue = stillUnplaced;
        if (placedForSession.length === 0) {
          continue;
        }

        globalSessionSeq++;
        const jadwalId = sanitizeSafeId(
          `JDW-AUTO-${batchStamp}-${globalSessionSeq}`,
          `JDW_AUTO_${globalSessionSeq}`
        );
        const sesiId = sanitizeSafeId(
          `SES-AUTO-${batchStamp}-${globalSessionSeq}`,
          `SES_AUTO_${globalSessionSeq}`
        );
        const kodeJadwal = `UK-${skema.kodeSkema.replace(/[^A-Z0-9]/gi, '').slice(0, 6)}-${tanggalUji
          .replace(/-/g, '')
          .slice(2)}-${String(globalSessionSeq).padStart(2, '0')}`;
        const prefix = namaKegiatanPrefix?.trim() || 'Uji Kompetensi';

        const jadwalItem: JadwalUji = {
          id: jadwalId,
          kodeJadwal,
          namaKegiatan: `${prefix} ${skema.namaSkema} — Sesi ${slot.sessionNumber}`,
          skemaId: skema.id,
          kodeSkema: skema.kodeSkema,
          namaSkema: skema.namaSkema,
          lsp: 'LSP P1 UNINDRA',
          tukId: chosenTuk.id,
          tuk: chosenTuk.namaTUK,
          tanggalUji,
          waktuMulai: slot.waktuMulai,
          waktuSelesai: slot.waktuSelesai,
          sesiKe: slot.sessionNumber,
          durasiMenit: slot.durasiMenit,
          kuota: sessionQuota,
          terdaftar: placedForSession.length,
          asesorId: chosenAsesor.asesor.id,
          asesorIds: [chosenAsesor.asesor.id],
          asesorName: chosenAsesor.asesor.nama,
          asesorKodeSkema: skema.kodeSkema,
          asesorSkema: skema.namaSkema,
          status: 'Buka',
          autoGenerated: true,
          asesiList: placedForSession.map((a) => ({
            id: a.id,
            nama: a.nama,
            nik: a.nik || a.npm,
            phone: a.phone,
            statusVerifikasi: a.statusVerifikasi || a.statusAPL01
          }))
        };

        const sesiItem: JadwalSesiRecord = {
          id: sesiId,
          jadwalId,
          kodeJadwal,
          skemaId: skema.id,
          kodeSkema: skema.kodeSkema,
          namaSkema: skema.namaSkema,
          tukId: chosenTuk.id,
          tukNama: chosenTuk.namaTUK,
          tanggalUji,
          sesiKe: slot.sessionNumber,
          waktuMulai: slot.waktuMulai,
          waktuSelesai: slot.waktuSelesai,
          durasiMenit: slot.durasiMenit,
          kuota: sessionQuota,
          terdaftar: placedForSession.length,
          asesorId: chosenAsesor.asesor.id,
          asesorName: chosenAsesor.asesor.nama,
          asesorEmail:
            chosenAsesor.asesor.email && chosenAsesor.asesor.email !== '-'
              ? chosenAsesor.asesor.email
              : undefined,
          status: 'Buka'
        };

        generatedJadwals.push(jadwalItem);
        generatedSesi.push(sesiItem);

        placedForSession.forEach((asesi) => {
          generatedPeserta.push({
            id: sanitizeSafeId(`JA-${sesiId}-${asesi.id}`, `JA_${globalSessionSeq}_${asesi.id}`),
            jadwalId,
            jadwalSesiId: sesiId,
            kodeJadwal,
            asesiId: asesi.id,
            asesiNpm: asesi.npm,
            asesiNik: asesi.nik,
            asesiName: asesi.nama,
            asesiEmail: asesi.email && asesi.email !== '-' ? asesi.email : undefined,
            skemaId: skema.id,
            namaSkema: skema.namaSkema,
            asesorId: chosenAsesor.asesor.id,
            asesorName: chosenAsesor.asesor.nama,
            asesorEmail:
              chosenAsesor.asesor.email && chosenAsesor.asesor.email !== '-'
                ? chosenAsesor.asesor.email
                : undefined,
            tukId: chosenTuk.id,
            tukNama: chosenTuk.namaTUK,
            tanggalUji,
            waktuMulai: slot.waktuMulai,
            waktuSelesai: slot.waktuSelesai,
            sesiKe: slot.sessionNumber,
            statusVerifikasi: asesi.statusVerifikasi || asesi.statusAPL01 || 'Terverifikasi',
            statusPenjadwalan: 'Terjadwal'
          });
        });

        registerScheduleBusy({
          tanggalUji,
          waktuMulai: slot.waktuMulai,
          waktuSelesai: slot.waktuSelesai,
          kodeJadwal,
          asesorId: chosenAsesor.asesor.id,
          asesorName: chosenAsesor.asesor.nama,
          tukId: chosenTuk.id,
          tukNama: chosenTuk.namaTUK,
          asesiIds: placedForSession.map((a) => a.id)
        });

        asesorLoadCount.set(
          chosenAsesor.asesor.id,
          (asesorLoadCount.get(chosenAsesor.asesor.id) || 0) + 1
        );
      }
    }
  }

  if (remainingQueue.length > 0) {
    conflicts.push({
      id: 'unplaced-asesi-horizon',
      severity: 'blocking',
      category: 'insufficient_asesor',
      title: `${remainingQueue.length} Asesi Belum Dapat Dijadwalkan`,
      detail: `Setelah memeriksa 60 hari operasional ke depan, masih tersisa ${remainingQueue.length} asesi terverifikasi yang belum memperoleh slot bebas bentrok (jumlah asesor kompeten / TUK atau masa berlaku sertifikat tidak mencukupi).`
    });
  }

  const distinctDays = new Set(generatedSesi.map((s) => s.tanggalUji));
  const distinctAsesors = new Set(generatedSesi.map((s) => s.asesorId || s.asesorName));
  const hasBlockingConflicts = conflicts.some((c) => c.severity === 'blocking');

  return {
    skema,
    totalAsesiInSkema: allInSkema.length,
    verifiedAsesiInSkema: verifiedInSkema,
    unverifiedAsesiInSkema: unverifiedInSkema,
    alreadyScheduledAsesi,
    candidateAsesi,
    slotsPerDay,
    slotWarning,
    eligibleAsesors,
    ineligibleAsesors,
    selectedEligibleAsesors,
    generatedJadwals,
    generatedSesi,
    generatedPeserta,
    conflicts,
    hasBlockingConflicts,
    canSave: generatedSesi.length > 0 && !hasBlockingConflicts,
    summary: {
      totalSesiTerbentuk: generatedSesi.length,
      totalHariDibutuhkan: distinctDays.size,
      totalAsesiDijadwalkan: generatedPeserta.length,
      totalAsesiBelumTerjadwal: remainingQueue.length,
      totalAsesorBertugas: distinctAsesors.size,
      kapasitasEfektifPerSesi: Math.min(requestedKuota, minTukCapacity)
    }
  };
};

export const validateManualScheduleInput = (params: {
  editingJadwalId?: string;
  skema: SkemaSertifikasi | null;
  asesor: Asesor | null;
  tuk: TUK | null;
  tukName: string;
  ruang?: string;
  tanggalUji: string;
  waktuMulai: string;
  waktuSelesai: string;
  kuota: number;
  terdaftar: number;
  asesorSkemaList: AsesorSkemaRelation[];
  asesorList: Asesor[];
  skemaList: SkemaSertifikasi[];
  existingJadwalList: JadwalUji[];
}): { valid: boolean; errors: string[]; warnings: string[] } => {
  const {
    editingJadwalId,
    skema,
    asesor,
    tuk,
    tukName,
    ruang,
    tanggalUji,
    waktuMulai,
    waktuSelesai,
    kuota,
    terdaftar,
    asesorSkemaList,
    asesorList,
    skemaList,
    existingJadwalList
  } = params;

  const errors: string[] = [];
  const warnings: string[] = [];

  if (!skema) {
    errors.push('Skema sertifikasi wajib dipilih.');
  }

  if (asesor && skema) {
    const { eligible, ineligible } = getEligibleAsesorsForSkema({
      skema,
      asesorList,
      asesorSkemaList,
      skemaList,
      referenceDate: tanggalUji
    });
    const isOk = eligible.some((e) => e.asesor.id === asesor.id);
    if (!isOk) {
      const bad = ineligible.find((i) => i.asesor.id === asesor.id);
      errors.push(
        bad
          ? `Asesor ${asesor.nama} tidak memenuhi syarat untuk skema ini: ${bad.reason}.`
          : `Asesor ${asesor.nama} tidak terdaftar pada relasi skema ${skema.namaSkema} (asesor_skema).`
      );
    }
  } else if (!asesor) {
    errors.push('Asesor penguji wajib dipilih dari daftar asesor kompeten skema.');
  }

  const startMin = parseTimeToMinutes(waktuMulai);
  const endMin = parseTimeToMinutes(waktuSelesai);
  if (startMin === null || endMin === null || endMin <= startMin) {
    errors.push('Waktu selesai harus lebih besar dari waktu mulai (format HH:MM).');
  }

  if (terdaftar > kuota) {
    errors.push(`Jumlah terdaftar (${terdaftar}) tidak boleh melebihi kuota sesi (${kuota}).`);
  }
  if (tuk && kuota > tuk.kapasitas) {
    warnings.push(
      `Kuota (${kuota}) melebihi kapasitas TUK ${tuk.namaTUK} (${tuk.kapasitas} peserta).`
    );
  }

  if (startMin !== null && endMin !== null && tanggalUji) {
    existingJadwalList.forEach((other) => {
      if (editingJadwalId && other.id === editingJadwalId) return;
      if (other.tanggalUji !== tanggalUji) return;

      const oStart = parseTimeToMinutes(other.waktuMulai) ?? 8 * 60;
      const oEnd = parseTimeToMinutes(other.waktuSelesai) ?? oStart + 240;
      if (!intervalsOverlap(startMin, endMin, oStart, oEnd)) return;

      const sameAsesor =
        asesor &&
        (other.asesorId === asesor.id ||
          normalizeText(other.asesorName) === normalizeText(asesor.nama));
      if (sameAsesor) {
        errors.push(
          `Bentrok jadwal asesor: ${asesor!.nama} sudah terjadwal pada ${other.kodeJadwal} (${other.waktuMulai || '08:00'}–${other.waktuSelesai || '12:00'}).`
        );
      }

      const sameTuk =
        (tuk && other.tukId === tuk.id) ||
        normalizeText(other.tuk) === normalizeText(tuk?.namaTUK || tukName);
      if (sameTuk) {
        const curRoom = normalizeText(ruang);
        const otherRoom = normalizeText(other.ruang);
        if (!curRoom || !otherRoom || curRoom === otherRoom) {
          errors.push(
            `Bentrok ruangan TUK: ${tuk?.namaTUK || tukName}${ruang ? ` (${ruang})` : ''} sudah digunakan pada ${other.kodeJadwal} (${other.waktuMulai || '08:00'}–${other.waktuSelesai || '12:00'}).`
          );
        }
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
};
