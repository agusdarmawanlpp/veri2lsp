import * as XLSX from 'xlsx';
import { Asesi, Asesor, JadwalUji, SkemaSertifikasi, TUK } from '../types';
import { findMatchedSkema } from './skemaAccess';

export const ASESI_XLS_HEADERS = [
  'No',
  'Nama',
  'NIK',
  'No Handphone',
  'Email',
  'Link Foto Profil',
  'LSP',
  'Status Verifikasi',
  'Asesor Penguji',
  'Pekerjaan',
  'Pendidikan',
  'Alamat KTP',
  'Alamat Tempat Tinggal'
] as const;

export interface AutoScheduleOptions {
  tanggalMulai: string;
  kuotaPerSesi: number;
  tukList: TUK[];
  selectedTukName?: string;
  onlyVerified: boolean;
  groupByLsp: boolean;
  namaKegiatanPrefix?: string;
  jamOperasionalMulai?: string;
  jamOperasionalSelesai?: string;
  jumlahSesiPerHari?: number;
  durasiMenit?: number;
  gunakanIstirahat?: boolean;
  istirahatMulai?: string;
  istirahatSelesai?: string;
  asesorList?: Asesor[];
}

export interface DailySessionSlot {
  sessionNumber: number;
  waktuMulai: string;
  waktuSelesai: string;
  durasiMenit: number;
}

const parseTimeToMinutes = (timeStr: string | undefined, fallbackMinutes: number): number => {
  if (!timeStr) return fallbackMinutes;
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return fallbackMinutes;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (isNaN(hours) || isNaN(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return fallbackMinutes;
  }
  return hours * 60 + minutes;
};

const formatMinutesToTime = (totalMinutes: number): string => {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
};

export const findAsesorByName = (
  asesorName: string,
  asesorList?: Asesor[]
): Asesor | undefined => {
  if (!asesorName || !asesorList || asesorList.length === 0) return undefined;
  const normalizedTarget = asesorName.trim().toLowerCase();
  if (!normalizedTarget) return undefined;

  const exact = asesorList.find((a) => a.nama.trim().toLowerCase() === normalizedTarget);
  if (exact) return exact;

  const stripPunctuation = (val: string) => val.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
  const cleanTarget = stripPunctuation(asesorName);
  return asesorList.find((a) => {
    const cleanAsesor = stripPunctuation(a.nama);
    return (
      cleanAsesor === cleanTarget ||
      cleanAsesor.includes(cleanTarget) ||
      cleanTarget.includes(cleanAsesor)
    );
  });
};

export const computeDailySessionSlots = (
  options?: Partial<AutoScheduleOptions>
): { slots: DailySessionSlot[]; warning?: string } => {
  const opStart = parseTimeToMinutes(options?.jamOperasionalMulai, 8 * 60);
  const opEnd = parseTimeToMinutes(options?.jamOperasionalSelesai, 17 * 60);
  const targetSessions = Math.max(1, Math.min(12, Number(options?.jumlahSesiPerHari) || 2));
  const durasiMenit = Math.max(15, Math.min(720, Number(options?.durasiMenit) || 240));

  const useBreak = options?.gunakanIstirahat ?? true;
  const breakStart = parseTimeToMinutes(options?.istirahatMulai, 12 * 60);
  const breakEnd = parseTimeToMinutes(options?.istirahatSelesai, 13 * 60);
  const hasValidBreak = useBreak && breakEnd > breakStart;

  if (opEnd <= opStart) {
    return {
      slots: [
        {
          sessionNumber: 1,
          waktuMulai: formatMinutesToTime(opStart),
          waktuSelesai: formatMinutesToTime(Math.min(23 * 60 + 59, opStart + durasiMenit)),
          durasiMenit
        }
      ],
      warning: 'Jam selesai operasional harus lebih besar dari jam mulai operasional.'
    };
  }

  const slots: DailySessionSlot[] = [];
  let cursor = opStart;

  while (slots.length < targetSessions) {
    if (hasValidBreak) {
      if (cursor >= breakStart && cursor < breakEnd) {
        cursor = breakEnd;
      } else if (cursor < breakStart && cursor + durasiMenit > breakStart) {
        cursor = breakEnd;
      }
    }

    if (cursor + durasiMenit > opEnd) {
      break;
    }

    slots.push({
      sessionNumber: slots.length + 1,
      waktuMulai: formatMinutesToTime(cursor),
      waktuSelesai: formatMinutesToTime(cursor + durasiMenit),
      durasiMenit
    });

    cursor += durasiMenit;
  }

  if (slots.length === 0) {
    const startAfterBreak =
      hasValidBreak && opStart >= breakStart && opStart < breakEnd ? breakEnd : opStart;
    const clampedEnd = Math.min(opEnd, startAfterBreak + durasiMenit);
    const actualDuration = Math.max(15, clampedEnd - startAfterBreak);
    return {
      slots: [
        {
          sessionNumber: 1,
          waktuMulai: formatMinutesToTime(startAfterBreak),
          waktuSelesai: formatMinutesToTime(startAfterBreak + actualDuration),
          durasiMenit: actualDuration
        }
      ],
      warning: `Durasi ${durasiMenit} menit tidak muat pada rentang operasional ${formatMinutesToTime(opStart)}–${formatMinutesToTime(opEnd)}${
        hasValidBreak ? ` dengan istirahat ${formatMinutesToTime(breakStart)}–${formatMinutesToTime(breakEnd)}` : ''
      }. Sistem menyesuaikan 1 sesi fallback.`
    };
  }

  let warning: string | undefined;
  if (slots.length < targetSessions) {
    warning = `Hanya ${slots.length} dari ${targetSessions} sesi yang muat dalam jam operasional ${formatMinutesToTime(opStart)}–${formatMinutesToTime(opEnd)}${
      hasValidBreak ? ` (istirahat ${formatMinutesToTime(breakStart)}–${formatMinutesToTime(breakEnd)})` : ''
    }.`;
  }

  return { slots, warning };
};

const normalizeKey = (key: string): string =>
  key
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();

const mapVerifikasiToAPL01 = (status: string): Asesi['statusAPL01'] => {
  const s = status.toLowerCase();
  if (s.includes('tolak') || s.includes('reject')) return 'Ditolak';
  if (s.includes('draft')) return 'Draft';
  if (s.includes('pending') || s.includes('tunggu') || s.includes('belum')) return 'Pending';
  if (s.includes('verif') || s.includes('terima') || s.includes('ok') || s.includes('valid')) {
    return 'Terverifikasi';
  }
  return 'Terverifikasi';
};

export const mapRawRowsToAsesi = (
  rawRows: Record<string, any>[],
  skemaList: SkemaSertifikasi[] = []
): Asesi[] => {
  if (!rawRows || rawRows.length === 0) {
    throw new Error('Tidak ada baris data ditemukan di dalam file / sheet.');
  }

  const parsedAsesi: Asesi[] = [];

  rawRows.forEach((rawRow, index) => {
    const normalizedMap: Record<string, string> = {};
    Object.entries(rawRow).forEach(([k, v]) => {
      normalizedMap[normalizeKey(k)] = String(v ?? '').trim();
    });

    const getVal = (...aliases: string[]): string => {
      for (const alias of aliases) {
        const val = normalizedMap[normalizeKey(alias)];
        if (val !== undefined && val !== '') return val;
      }
      return '';
    };

    const nama = getVal('Nama', 'Nama Lengkap', 'Nama Asesi');
    const nik = getVal('NIK', 'No KTP', 'Nomor Induk Kependudukan', 'NPM');
    const phone = getVal('No Handphone', 'No HP', 'Handphone', 'Telepon', 'No Telp', 'WA');
    const email = getVal('Email', 'Alamat Email', 'E-mail');
    const fotoUrl = getVal('Link Foto Profil', 'Foto Profil', 'Foto', 'Link Foto', 'URL Foto');
    const lsp = getVal('LSP', 'Nama LSP', 'Lembaga Sertifikasi') || 'LSP P1 UNINDRA';
    const rawSkemaNama = getVal('Skema', 'Nama Skema', 'Skema Sertifikasi', 'Skema Pilihan');
    const rawSkemaKode = getVal('Kode Skema', 'Skema ID');
    const matchedSkema = findMatchedSkema(
      skemaList,
      rawSkemaKode,
      rawSkemaNama || (lsp !== 'LSP P1 UNINDRA' ? lsp : ''),
      rawSkemaKode
    );
    const statusVerifikasi =
      getVal('Status Verifikasi', 'Verifikasi', 'Status') || 'Terverifikasi';
    const asesorPenguji =
      getVal('Asesor Penguji', 'Asesor', 'Nama Asesor') || 'Belum Ditentukan';
    const pekerjaan = getVal('Pekerjaan', 'Profesi', 'Jabatan') || '-';
    const pendidikan = getVal('Pendidikan', 'Pendidikan Terakhir', 'Prodi') || '-';
    const alamatKtp = getVal('Alamat KTP', 'Alamat Sesuai KTP') || '-';
    const alamatTinggal =
      getVal('Alamat Tempat Tinggal', 'Alamat Tinggal', 'Alamat Domisili', 'Alamat') ||
      alamatKtp;
    const noRaw = getVal('No', 'Nomor');

    if (!nama && !nik && !email) {
      return;
    }

    const rowNumber = noRaw && !isNaN(Number(noRaw)) ? Number(noRaw) : parsedAsesi.length + 1;
    const today = new Date().toISOString().slice(0, 10);

    parsedAsesi.push({
      id: `ASI-XLS-${Date.now()}-${index + 1}`,
      no: rowNumber,
      npm: nik || `XLS-${index + 1}`,
      nik: nik || '-',
      nama: nama || `Asesi ${index + 1}`,
      email: email || '-',
      phone: phone || '-',
      prodi: pendidikan !== '-' ? pendidikan : 'Umum',
      skemaId: matchedSkema?.id || 'SKM-001',
      namaSkema: matchedSkema?.namaSkema || rawSkemaNama || lsp,
      lsp,
      statusAPL01: mapVerifikasiToAPL01(statusVerifikasi),
      statusVerifikasi,
      statusAPL02: 'Mandiri Kompeten',
      statusAsesmen: 'Belum Diuji',
      asesorPenguji,
      pekerjaan,
      pendidikan,
      alamatKtp,
      alamatTinggal,
      tanggalDaftar: today,
      fotoUrl: fotoUrl || undefined
    });
  });

  if (parsedAsesi.length === 0) {
    throw new Error(
      'Baris data tidak cocok. Pastikan header memiliki kolom seperti Nama, NIK, No Handphone, Email, dll.'
    );
  }

  return parsedAsesi;
};

export const parseAsesiArrayBuffer = (
  arrayBuffer: ArrayBuffer,
  skemaList: SkemaSertifikasi[] = []
): Asesi[] => {
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('File Excel tidak memiliki sheet yang valid.');
  }

  const worksheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, {
    defval: '',
    raw: false
  });

  return mapRawRowsToAsesi(rawRows, skemaList);
};

export const parseAsesiExcelFile = async (
  file: File,
  skemaList: SkemaSertifikasi[] = []
): Promise<Asesi[]> => {
  const arrayBuffer = await file.arrayBuffer();
  return parseAsesiArrayBuffer(arrayBuffer, skemaList);
};

export const buildAsesiJadwalXlsUint8Array = (
  asesiList: Asesi[],
  jadwalList: JadwalUji[]
): Uint8Array => {
  const asesiRows = asesiList.map((a, idx) => ({
    No: a.no ?? idx + 1,
    Nama: a.nama || '-',
    NIK: a.nik || a.npm || '-',
    'No Handphone': a.phone || '-',
    Email: a.email || '-',
    'Link Foto Profil': a.fotoUrl || '-',
    LSP: a.lsp || a.namaSkema || 'LSP P1 UNINDRA',
    'Status Verifikasi': a.statusVerifikasi || a.statusAPL01 || 'Pending',
    'Asesor Penguji': a.asesorPenguji || '-',
    Pekerjaan: a.pekerjaan || '-',
    Pendidikan: a.pendidikan || a.prodi || '-',
    'Alamat KTP': a.alamatKtp || '-',
    'Alamat Tempat Tinggal': a.alamatTinggal || a.alamatKtp || '-'
  }));

  const jadwalRows = jadwalList.map((j, idx) => ({
    No: idx + 1,
    'Kode Jadwal': j.kodeJadwal,
    'Nama Kegiatan': j.namaKegiatan,
    'LSP / Skema': j.lsp || j.namaSkema,
    'Asesor Penguji': j.asesorName,
    'Skema Asesor Penguji': j.asesorSkema
      ? j.asesorKodeSkema
        ? `${j.asesorKodeSkema} - ${j.asesorSkema}`
        : j.asesorSkema
      : '-',
    TUK: j.tuk,
    'Tanggal Uji': j.tanggalUji,
    Waktu: j.waktuMulai && j.waktuSelesai ? `${j.waktuMulai} - ${j.waktuSelesai}` : '08:00 - 12:00',
    Kuota: j.kuota,
    Terdaftar: j.terdaftar,
    Status: j.status
  }));

  const workbook = XLSX.utils.book_new();
  const wsAsesi = XLSX.utils.json_to_sheet(asesiRows, {
    header: [...ASESI_XLS_HEADERS]
  });
  XLSX.utils.book_append_sheet(workbook, wsAsesi, 'Data Asesi');

  const wsJadwal = XLSX.utils.json_to_sheet(jadwalRows);
  XLSX.utils.book_append_sheet(workbook, wsJadwal, 'Jadwal Uji');

  const out = XLSX.write(workbook, { type: 'array', bookType: 'biff8' });
  return new Uint8Array(out);
};

export const exportAsesiToXls = (
  asesiList: Asesi[],
  filename = `Data_Asesi_LSP_${new Date().toISOString().slice(0, 10)}.xls`
) => {
  const rows = asesiList.map((a, idx) => ({
    No: a.no ?? idx + 1,
    Nama: a.nama || '-',
    NIK: a.nik || a.npm || '-',
    'No Handphone': a.phone || '-',
    Email: a.email || '-',
    'Link Foto Profil': a.fotoUrl || '-',
    LSP: a.lsp || a.namaSkema || 'LSP P1 UNINDRA',
    'Status Verifikasi': a.statusVerifikasi || a.statusAPL01 || 'Pending',
    'Asesor Penguji': a.asesorPenguji || '-',
    Pekerjaan: a.pekerjaan || '-',
    Pendidikan: a.pendidikan || a.prodi || '-',
    'Alamat KTP': a.alamatKtp || '-',
    'Alamat Tempat Tinggal': a.alamatTinggal || a.alamatKtp || '-'
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows, {
    header: [...ASESI_XLS_HEADERS]
  });

  worksheet['!cols'] = [
    { wch: 5 },
    { wch: 26 },
    { wch: 18 },
    { wch: 16 },
    { wch: 26 },
    { wch: 36 },
    { wch: 24 },
    { wch: 18 },
    { wch: 28 },
    { wch: 22 },
    { wch: 22 },
    { wch: 34 },
    { wch: 34 }
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Data Asesi');
  XLSX.writeFile(workbook, filename, {
    bookType: filename.toLowerCase().endsWith('.xlsx') ? 'xlsx' : 'biff8'
  });
};

export const downloadAsesiTemplateXls = () => {
  const sampleRows = [
    {
      No: 1,
      Nama: 'Andi Wijaya Kusuma',
      NIK: '3174011205990001',
      'No Handphone': '081234567890',
      Email: 'andi.wijaya@example.com',
      'Link Foto Profil': 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
      LSP: 'LSP P1 UNINDRA',
      'Status Verifikasi': 'Terverifikasi',
      'Asesor Penguji': 'Dr. Ir. Hendra Saputra, M.T.',
      Pekerjaan: 'Software Engineer',
      Pendidikan: 'S1 Teknik Informatika',
      'Alamat KTP': 'Jl. Nangka No. 58C, Tanjung Barat, Jakarta Selatan',
      'Alamat Tempat Tinggal': 'Jl. Nangka No. 58C, Tanjung Barat, Jakarta Selatan'
    },
    {
      No: 2,
      Nama: 'Citra Lestari Putri',
      NIK: '3275024809000002',
      'No Handphone': '085698765432',
      Email: 'citra.lestari@example.com',
      'Link Foto Profil': 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150',
      LSP: 'LSP P1 UNINDRA',
      'Status Verifikasi': 'Terverifikasi',
      'Asesor Penguji': 'Ir. Ratna Dewi, M.Kom.',
      Pekerjaan: 'UI/UX Designer',
      Pendidikan: 'S1 Desain Komunikasi Visual',
      'Alamat KTP': 'Jl. Raya Tengah No. 80, Pasar Rebo, Jakarta Timur',
      'Alamat Tempat Tinggal': 'Jl. Kemang Timur No. 14, Jakarta Selatan'
    }
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleRows, {
    header: [...ASESI_XLS_HEADERS]
  });

  worksheet['!cols'] = [
    { wch: 5 },
    { wch: 24 },
    { wch: 18 },
    { wch: 16 },
    { wch: 26 },
    { wch: 36 },
    { wch: 22 },
    { wch: 18 },
    { wch: 28 },
    { wch: 20 },
    { wch: 24 },
    { wch: 36 },
    { wch: 36 }
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Template Asesi');
  XLSX.writeFile(workbook, 'Template_Import_Asesi_LSP.xls', { bookType: 'biff8' });
};

const addDaysToIsoDate = (isoDate: string, daysToAdd: number): string => {
  const base = isoDate ? new Date(`${isoDate}T00:00:00`) : new Date();
  if (isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + daysToAdd);
    return fallback.toISOString().slice(0, 10);
  }
  base.setDate(base.getDate() + daysToAdd);
  return base.toISOString().slice(0, 10);
};

export const generateAutoSchedulesFromAsesi = (
  asesiList: Asesi[],
  options: AutoScheduleOptions
): JadwalUji[] => {
  const eligibleAsesi = options.onlyVerified
    ? asesiList.filter((a) => {
        const st = (a.statusVerifikasi || a.statusAPL01 || '').toLowerCase();
        return !st.includes('tolak') && !st.includes('pending') && !st.includes('draft');
      })
    : asesiList;

  if (eligibleAsesi.length === 0) {
    return [];
  }

  // Group Asesi by Asesor Penguji (and optionally LSP)
  const groups = new Map<string, { asesor: string; lsp: string; items: Asesi[] }>();

  eligibleAsesi.forEach((asesi) => {
    const asesor = (asesi.asesorPenguji || 'Tim Asesor LSP').trim();
    const lsp = (asesi.lsp || 'LSP P1 UNINDRA').trim();
    const groupKey = options.groupByLsp ? `${asesor}__${lsp}` : asesor;

    if (!groups.has(groupKey)) {
      groups.set(groupKey, { asesor, lsp, items: [] });
    }
    groups.get(groupKey)!.items.push(asesi);
  });

  const kuota = Math.max(1, options.kuotaPerSesi || 20);
  const { slots } = computeDailySessionSlots(options);
  const slotsPerDay = Math.max(1, slots.length);
  const generated: JadwalUji[] = [];
  let sessionIndex = 0;

  groups.forEach((group) => {
    const matchedAsesor = findAsesorByName(group.asesor, options.asesorList);
    const asesorSkema =
      matchedAsesor?.kompetensiTeknisSkema || matchedAsesor?.bidangKeahlian || undefined;
    const asesorKodeSkema = matchedAsesor?.kompetensiTeknisKodeSkema || undefined;

    for (let i = 0; i < group.items.length; i += kuota) {
      const batch = group.items.slice(i, i + kuota);
      const dayOffset = Math.floor(sessionIndex / slotsPerDay);
      const slot = slots[sessionIndex % slotsPerDay];
      const tanggalUji = addDaysToIsoDate(options.tanggalMulai, dayOffset);

      const tukName =
        options.selectedTukName && options.selectedTukName !== 'AUTO'
          ? options.selectedTukName
          : options.tukList.length > 0
            ? options.tukList[sessionIndex % options.tukList.length].namaTUK
            : 'TUK Mandiri Kampus A UNINDRA';

      const batchNum = Math.floor(i / kuota) + 1;
      const prefix = options.namaKegiatanPrefix?.trim() || 'Uji Kompetensi Otomatis';
      const batchSkema = batch[0]?.namaSkema;
      const uniqueSkema =
        batchSkema && batchSkema !== group.lsp && batchSkema !== 'LSP P1 UNINDRA'
          ? batchSkema
          : asesorSkema || batchSkema || group.lsp;

      generated.push({
        id: `JDW-AUTO-${Date.now()}-${sessionIndex + 1}`,
        kodeJadwal: `UK-AUTO-${tanggalUji.replace(/-/g, '').slice(2)}-${String(sessionIndex + 1).padStart(2, '0')}`,
        namaKegiatan: `${prefix} - ${group.asesor} (Sesi ${batchNum})`,
        namaSkema: uniqueSkema,
        lsp: group.lsp,
        tuk: tukName,
        tanggalUji,
        waktuMulai: slot.waktuMulai,
        waktuSelesai: slot.waktuSelesai,
        sesiKe: slot.sessionNumber,
        durasiMenit: slot.durasiMenit,
        kuota,
        terdaftar: batch.length,
        asesorName: group.asesor,
        asesorKodeSkema,
        asesorSkema,
        status: 'Buka',
        autoGenerated: true,
        asesiList: batch.map((a) => ({
          id: a.id,
          nama: a.nama,
          nik: a.nik || a.npm,
          phone: a.phone,
          statusVerifikasi: a.statusVerifikasi || a.statusAPL01
        }))
      });

      sessionIndex++;
    }
  });

  return generated;
};

export const exportJadwalToXls = (
  jadwalList: JadwalUji[],
  filename = `Jadwal_Uji_Kompetensi_${new Date().toISOString().slice(0, 10)}.xls`
) => {
  const summaryRows = jadwalList.map((j, idx) => ({
    No: idx + 1,
    'Kode Jadwal': j.kodeJadwal,
    'Nama Kegiatan': j.namaKegiatan,
    'LSP / Skema': j.lsp || j.namaSkema,
    'Asesor Penguji': j.asesorName,
    'Skema Asesor Penguji': j.asesorSkema
      ? j.asesorKodeSkema
        ? `${j.asesorKodeSkema} - ${j.asesorSkema}`
        : j.asesorSkema
      : '-',
    TUK: j.tuk,
    'Tanggal Uji': j.tanggalUji,
    Waktu: j.waktuMulai && j.waktuSelesai ? `${j.waktuMulai} - ${j.waktuSelesai}` : '08:00 - 12:00',
    'Durasi (Menit)': j.durasiMenit || 240,
    Kuota: j.kuota,
    Terdaftar: j.terdaftar,
    Status: j.status
  }));

  const detailRows: any[] = [];
  jadwalList.forEach((j) => {
    if (j.asesiList && j.asesiList.length > 0) {
      j.asesiList.forEach((a, i) => {
        detailRows.push({
          'Kode Jadwal': j.kodeJadwal,
          'Tanggal Uji': j.tanggalUji,
          Waktu: j.waktuMulai && j.waktuSelesai ? `${j.waktuMulai} - ${j.waktuSelesai}` : '08:00 - 12:00',
          TUK: j.tuk,
          'Asesor Penguji': j.asesorName,
          'Skema Asesor Penguji': j.asesorSkema
            ? j.asesorKodeSkema
              ? `${j.asesorKodeSkema} - ${j.asesorSkema}`
              : j.asesorSkema
            : '-',
          'No Peserta': i + 1,
          'Nama Asesi': a.nama,
          NIK: a.nik || '-',
          'No Handphone': a.phone || '-',
          'Status Verifikasi': a.statusVerifikasi || 'Terverifikasi'
        });
      });
    }
  });

  const workbook = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 5 },
    { wch: 18 },
    { wch: 36 },
    { wch: 28 },
    { wch: 28 },
    { wch: 38 },
    { wch: 32 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 8 },
    { wch: 10 },
    { wch: 14 }
  ];
  XLSX.utils.book_append_sheet(workbook, wsSummary, 'Jadwal Uji');

  if (detailRows.length > 0) {
    const wsDetail = XLSX.utils.json_to_sheet(detailRows);
    wsDetail['!cols'] = [
      { wch: 18 },
      { wch: 14 },
      { wch: 16 },
      { wch: 30 },
      { wch: 26 },
      { wch: 36 },
      { wch: 10 },
      { wch: 26 },
      { wch: 18 },
      { wch: 16 },
      { wch: 18 }
    ];
    XLSX.utils.book_append_sheet(workbook, wsDetail, 'Daftar Peserta Jadwal');
  }

  XLSX.writeFile(workbook, filename, { bookType: 'biff8' });
};

const JADWAL_STORAGE_KEY = 'lsp_unindra_jadwal_list_v1';

export const loadJadwalList = (fallback: JadwalUji[]): JadwalUji[] => {
  try {
    const raw = localStorage.getItem(JADWAL_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
};

export const saveJadwalList = (list: JadwalUji[]): void => {
  try {
    localStorage.setItem(JADWAL_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
};
