import { INITIAL_APL01 } from '../data/mockData';
import {
  APL01Data,
  APL01DocValidationItem,
  APL01MainDocKey,
  Asesi,
  Asesor,
  SkemaSertifikasi
} from '../types';

export const APL01_SUBMISSIONS_STORAGE_KEY = 'lsp_unindra_apl01_submissions_v1';
export const APL01_USER_KEY_PREFIX = 'lsp_unindra_apl01_v1_';

export interface MainDocDefinition {
  key: APL01MainDocKey;
  label: string;
  shortLabel: string;
  required: boolean;
}

export const APL01_MAIN_DOC_DEFS: MainDocDefinition[] = [
  {
    key: 'ktpKtm',
    label: 'KTP / KTM Asli (Identitas Pemohon)',
    shortLabel: 'KTP / KTM',
    required: true
  },
  {
    key: 'transkripNilai',
    label: 'Transkrip Nilai / Ijazah Terakhir',
    shortLabel: 'Transkrip / Ijazah',
    required: true
  },
  {
    key: 'pasFoto',
    label: 'Pas Foto Terbaru 3x4',
    shortLabel: 'Pas Foto 3x4',
    required: true
  },
  {
    key: 'sertifikatPelatihan',
    label: 'Sertifikat Pelatihan / Kursus Relevan',
    shortLabel: 'Sertifikat Pelatihan',
    required: false
  },
  {
    key: 'portofolio',
    label: 'Portofolio / Bukti Pengalaman Kerja',
    shortLabel: 'Portofolio / Bukti Kerja',
    required: true
  }
];

const sanitizeFileSlug = (value: string): string =>
  value
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Asesi';

export const findMatchingAsesorForSkema = (
  skemaId: string | undefined,
  namaSkema: string | undefined,
  asesorList: Asesor[],
  skemaList: SkemaSertifikasi[] = []
): Asesor | undefined => {
  if (!asesorList || asesorList.length === 0) return undefined;
  const targetSkemaObj = skemaList.find(
    (s) => s.id === skemaId || s.namaSkema.toLowerCase() === (namaSkema || '').toLowerCase()
  );
  const kodeSkema = (targetSkemaObj?.kodeSkema || '').toLowerCase();
  const namaSkemaLower = (namaSkema || targetSkemaObj?.namaSkema || '').toLowerCase();

  return (
    asesorList.find((asr) => {
      const asrKode = (asr.kompetensiTeknisKodeSkema || '').toLowerCase();
      const asrSkema = (asr.kompetensiTeknisSkema || '').toLowerCase();
      if (kodeSkema && asrKode && asrKode === kodeSkema) return true;
      if (namaSkemaLower && asrSkema) {
        if (asrSkema === namaSkemaLower) return true;
        if (asrSkema.includes(namaSkemaLower) || namaSkemaLower.includes(asrSkema)) return true;
      }
      return false;
    }) ||
    asesorList.find((asr) => {
      const words = namaSkemaLower.split(/\s+/).filter((w) => w.length > 4);
      const bidang = `${asr.kompetensiTeknisSkema || ''} ${asr.bidangKeahlian || ''}`.toLowerCase();
      return words.some((w) => bidang.includes(w));
    })
  );
};

const buildValidDocMap = (
  fileUrls: APL01Data['fileUrls'],
  status: APL01DocValidationItem['status']
): Partial<Record<APL01MainDocKey, APL01DocValidationItem>> => {
  const result: Partial<Record<APL01MainDocKey, APL01DocValidationItem>> = {};
  APL01_MAIN_DOC_DEFS.forEach(({ key }) => {
    if (fileUrls[key]) {
      result[key] = { status };
    }
  });
  return result;
};

export const buildApl01FromAsesi = (
  asesi: Asesi,
  skemaList: SkemaSertifikasi[] = [],
  asesorList: Asesor[] = []
): APL01Data => {
  const matchedAsesor =
    asesorList.find((a) => a.nama === asesi.asesorPenguji) ||
    findMatchingAsesorForSkema(asesi.skemaId, asesi.namaSkema, asesorList, skemaList);

  if (asesi.id === 'ASI-2026-001') {
    const fileUrls: APL01Data['fileUrls'] = {
      ...INITIAL_APL01.fileUrls,
      sertifikatPelatihan:
        INITIAL_APL01.fileUrls.sertifikatPelatihan || 'Sertifikat_Pelatihan_Rizky.pdf'
    };
    return {
      ...INITIAL_APL01,
      fileUrls,
      validasiDokumen: buildValidDocMap(fileUrls, 'Valid'),
      diteruskanKeAsesor: true,
      asesorTujuanId: matchedAsesor?.id || 'ASR-001',
      asesorTujuanNama: asesi.asesorPenguji || matchedAsesor?.nama || 'Dr. Ir. Hendra Saputra, M.T.',
      tanggalValidasiAdmin: INITIAL_APL01.tanggalPermohonan,
      tanggalDiteruskan: INITIAL_APL01.tanggalPermohonan,
      validatedBy: 'Administrator LSP',
      rekomendasiAsesor: 'Diterima / Lanjut ke APL-02',
      catatanRekomendasiAsesor:
        'Berdasarkan hasil review bukti persyaratan FR.APL.01, seluruh dokumen telah sesuai dan pemohon direkomendasikan melanjutkan ke FR.APL.02 (Asesmen Mandiri).',
      tanggalReviewAsesor: INITIAL_APL01.tanggalPermohonan,
      direviewOlehAsesor:
        asesi.asesorPenguji || matchedAsesor?.nama || 'Dr. Ir. Hendra Saputra, M.T.',
      lanjutKeApl02: true
    };
  }

  const slug = sanitizeFileSlug(asesi.nama.split(' ').slice(0, 2).join('_'));
  const skemaObj =
    skemaList.find((s) => s.id === asesi.skemaId) ||
    skemaList.find((s) => s.namaSkema.toLowerCase() === (asesi.namaSkema || '').toLowerCase());

  const isVerified = asesi.statusAPL01 === 'Terverifikasi';
  const isRejected = asesi.statusAPL01 === 'Ditolak';
  const isPending = asesi.statusAPL01 === 'Pending';

  const hasCoreSampleDocs = isVerified || isPending || isRejected;

  const fileUrls: APL01Data['fileUrls'] = hasCoreSampleDocs
    ? {
        ktpKtm: `KTP_KTM_${slug}.pdf`,
        transkripNilai: `Transkrip_Nilai_${slug}.pdf`,
        pasFoto: `PasFoto_3x4_${slug}.jpg`,
        sertifikatPelatihan: isVerified || isPending ? `Sertifikat_Pelatihan_${slug}.pdf` : undefined,
        portofolio: `Portofolio_Karya_${slug}.pdf`
      }
    : {};

  const statusVerifikasi: APL01Data['statusVerifikasi'] = isVerified
    ? 'Diterima'
    : isRejected
      ? 'Ditolak'
      : 'Pending';

  const validasiDokumen: Partial<Record<APL01MainDocKey, APL01DocValidationItem>> = isVerified
    ? buildValidDocMap(fileUrls, 'Valid')
    : isRejected
      ? {
          ktpKtm: { status: 'Valid' },
          transkripNilai: { status: 'Valid' },
          pasFoto: { status: 'Valid' },
          portofolio: {
            status: 'Perlu Revisi',
            catatan: 'Dokumen portofolio belum mencantumkan deskripsi peran & hasil karya terbaru.'
          }
        }
      : buildValidDocMap(fileUrls, 'Belum Diperiksa');

  const noIndex = String(asesi.no || 1).padStart(3, '0');
  const tgl = asesi.tanggalDaftar || new Date().toISOString().slice(0, 10);

  const alreadyReviewedByAsesor =
    isVerified &&
    (asesi.statusAsesmen === 'Kompeten (K)' || asesi.statusAPL02 === 'Terverifikasi');

  return {
    id: `APL01-${asesi.id}`,
    noPermohonan: `APL01/LSP-UNINDRA/${tgl.slice(0, 4)}/${tgl.slice(5, 7)}/${noIndex}`,
    asesiId: asesi.id,
    namaLengkap: asesi.nama,
    npmNik:
      asesi.nik && asesi.npm && asesi.nik !== asesi.npm
        ? `${asesi.npm} / ${asesi.nik}`
        : asesi.nik || asesi.npm || '-',
    tempatTglLahir: 'Jakarta, 15 Mei 2002',
    jenisKelamin: 'Laki-Laki',
    kebangsaan: 'Indonesia',
    alamatRumah: asesi.alamatTinggal || asesi.alamatKtp || 'Jakarta Selatan, DKI Jakarta',
    kodePos: '12530',
    noHp: asesi.phone || '-',
    email: asesi.email || '-',
    kualifikasiPendidikan: asesi.pendidikan || asesi.prodi || 'S1',
    namaInstansi: asesi.lsp || 'Universitas Indraprasta PGRI (UNINDRA)',
    jabatan: asesi.pekerjaan || 'Mahasiswa / Peserta Sertifikasi',
    skemaId: asesi.skemaId || skemaObj?.id || 'SKM-001',
    namaSkema: asesi.namaSkema || skemaObj?.namaSkema || 'Pemrogram Web (Junior Web Developer)',
    tujuanAsesmen: 'Sertifikasi',
    dokumenPersyaratan: {
      ktpKtm: Boolean(fileUrls.ktpKtm),
      transkripNilai: Boolean(fileUrls.transkripNilai),
      pasFoto: Boolean(fileUrls.pasFoto),
      sertifikatPelatihan: Boolean(fileUrls.sertifikatPelatihan),
      portofolio: Boolean(fileUrls.portofolio)
    },
    fileUrls,
    filePreviews: {},
    dokumenTambahan: isPending || (isVerified && !alreadyReviewedByAsesor)
      ? [
          {
            id: `DOC-EXTRA-${asesi.id}-1`,
            judul: 'Surat Keterangan Pengalaman Proyek / Praktikum',
            kategori: 'Surat Pengalaman Kerja',
            fileName: `Surat_Pengalaman_${slug}.pdf`,
            fileSize: 245760,
            fileType: 'application/pdf',
            uploadedAt: tgl
          }
        ]
      : [],
    validasiDokumen,
    validasiDokumenTambahan: {},
    diteruskanKeAsesor: isVerified,
    asesorTujuanId: matchedAsesor?.id,
    asesorTujuanNama: isVerified
      ? asesi.asesorPenguji || matchedAsesor?.nama
      : undefined,
    tanggalValidasiAdmin: isVerified || isRejected ? tgl : undefined,
    tanggalDiteruskan: isVerified ? tgl : undefined,
    validatedBy: isVerified || isRejected ? 'Administrator LSP' : undefined,
    rekomendasiAsesor: isVerified
      ? alreadyReviewedByAsesor
        ? 'Diterima / Lanjut ke APL-02'
        : 'Menunggu Review'
      : undefined,
    catatanRekomendasiAsesor: alreadyReviewedByAsesor
      ? 'Dokumen bukti persyaratan APL-01 sesuai dan dapat dilanjutkan ke FR.APL.02.'
      : undefined,
    tanggalReviewAsesor: alreadyReviewedByAsesor ? tgl : undefined,
    direviewOlehAsesor: alreadyReviewedByAsesor
      ? asesi.asesorPenguji || matchedAsesor?.nama
      : undefined,
    lanjutKeApl02: alreadyReviewedByAsesor,
    statusVerifikasi,
    catatanVerifikator: isVerified
      ? 'Seluruh dokumen bukti persyaratan valid dan telah diteruskan ke Asesor Penguji.'
      : isRejected
        ? 'Terdapat dokumen bukti yang perlu diperbaiki. Mohon cek catatan per dokumen.'
        : 'Menunggu pemeriksaan kelengkapan & keabsahan dokumen bukti oleh Admin LSP.',
    tanggalPermohonan: tgl
  };
};

export const scanPerUserApl01Drafts = (): APL01Data[] => {
  const drafts: APL01Data[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (
        !key ||
        !key.startsWith(APL01_USER_KEY_PREFIX) ||
        key === `${APL01_USER_KEY_PREFIX}admin_active`
      ) {
        continue;
      }
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.id && parsed.asesiId) {
        drafts.push(parsed as APL01Data);
      }
    }
  } catch {
    // ignore storage read errors
  }
  return drafts;
};

const stripHeavyPreviews = (list: APL01Data[]): APL01Data[] =>
  list.map((item) => ({
    ...item,
    filePreviews: Object.fromEntries(
      Object.entries(item.filePreviews || {}).flatMap(([k, v]) =>
        v && typeof v === 'object' ? [[k, { ...v, dataUrl: undefined }]] : []
      )
    ),
    dokumenTambahan: (item.dokumenTambahan || []).map((doc) => ({
      ...doc,
      dataUrl: undefined
    }))
  }));

export const saveApl01Submissions = (list: APL01Data[]): void => {
  try {
    localStorage.setItem(APL01_SUBMISSIONS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    try {
      localStorage.setItem(
        APL01_SUBMISSIONS_STORAGE_KEY,
        JSON.stringify(stripHeavyPreviews(list))
      );
    } catch {
      // ignore storage quota errors
    }
  }
};

export const syncApl01RecordToUserDraft = (record: APL01Data): void => {
  const candidateKeys = [`${APL01_USER_KEY_PREFIX}${record.asesiId}`];
  if (record.asesiId === 'ASI-2026-001') {
    candidateKeys.push(`${APL01_USER_KEY_PREFIX}USR-ASI-01`);
  }
  candidateKeys.forEach((key) => {
    try {
      const existingRaw = localStorage.getItem(key);
      const existing = existingRaw ? (JSON.parse(existingRaw) as APL01Data) : null;
      const merged: APL01Data = existing
        ? {
            ...existing,
            ...record,
            filePreviews: {
              ...(existing.filePreviews || {}),
              ...(record.filePreviews || {})
            },
            dokumenTambahan:
              record.dokumenTambahan && record.dokumenTambahan.length > 0
                ? record.dokumenTambahan
                : existing.dokumenTambahan || []
          }
        : record;

      try {
        localStorage.setItem(key, JSON.stringify(merged));
      } catch {
        localStorage.setItem(key, JSON.stringify(stripHeavyPreviews([merged])[0]));
      }
    } catch {
      // ignore individual draft sync failures
    }
  });
};

export const loadApl01Submissions = (
  asesiList: Asesi[],
  skemaList: SkemaSertifikasi[],
  asesorList: Asesor[]
): APL01Data[] => {
  let stored: APL01Data[] = [];
  try {
    const raw = localStorage.getItem(APL01_SUBMISSIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        stored = parsed.filter((item) => item && typeof item === 'object' && item.id);
      }
    }
  } catch {
    stored = [];
  }

  const byAsesiOrId = new Map<string, APL01Data>();
  stored.forEach((item) => {
    byAsesiOrId.set(item.asesiId || item.id, item);
  });

  // Merge any per-user drafts saved directly from APL01Form
  const drafts = scanPerUserApl01Drafts();
  drafts.forEach((draft) => {
    const lookupKey = draft.asesiId || draft.id;
    const existing = byAsesiOrId.get(lookupKey);
    if (!existing) {
      byAsesiOrId.set(lookupKey, draft);
    } else {
      // Merge uploaded files/previews/extra docs from user draft while preserving Admin validation if newer
      byAsesiOrId.set(lookupKey, {
        ...existing,
        ...draft,
        validasiDokumen: draft.validasiDokumen || existing.validasiDokumen,
        validasiDokumenTambahan:
          draft.validasiDokumenTambahan || existing.validasiDokumenTambahan,
        diteruskanKeAsesor:
          typeof draft.diteruskanKeAsesor === 'boolean'
            ? draft.diteruskanKeAsesor
            : existing.diteruskanKeAsesor,
        asesorTujuanId: draft.asesorTujuanId || existing.asesorTujuanId,
        asesorTujuanNama: draft.asesorTujuanNama || existing.asesorTujuanNama,
        tanggalValidasiAdmin: draft.tanggalValidasiAdmin || existing.tanggalValidasiAdmin,
        tanggalDiteruskan: draft.tanggalDiteruskan || existing.tanggalDiteruskan,
        validatedBy: draft.validatedBy || existing.validatedBy
      });
    }
  });

  // Ensure every Asesi in asesiList has an APL-01 entry
  const result: APL01Data[] = [];
  const seenKeys = new Set<string>();

  asesiList.forEach((asesi) => {
    const existing = byAsesiOrId.get(asesi.id);
    if (existing) {
      result.push(existing);
      seenKeys.add(asesi.id);
    } else {
      const generated = buildApl01FromAsesi(asesi, skemaList, asesorList);
      result.push(generated);
      seenKeys.add(asesi.id);
    }
  });

  // Keep any extra submissions whose asesiId wasn't in asesiList
  byAsesiOrId.forEach((item, key) => {
    if (!seenKeys.has(key)) {
      result.push(item);
    }
  });

  return result;
};

export const syncNewAsesiIntoSubmissions = (
  current: APL01Data[],
  asesiList: Asesi[],
  skemaList: SkemaSertifikasi[],
  asesorList: Asesor[]
): APL01Data[] => {
  const existingAsesiIds = new Set(current.map((item) => item.asesiId));
  const additions: APL01Data[] = [];

  asesiList.forEach((asesi) => {
    if (!existingAsesiIds.has(asesi.id)) {
      additions.push(buildApl01FromAsesi(asesi, skemaList, asesorList));
    }
  });

  if (additions.length === 0) return current;
  return [...additions, ...current];
};
