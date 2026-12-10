import * as XLSX from 'xlsx';
import { Asesor } from '../types';

export interface AsesorColumnGroup {
  groupKey: string;
  groupLabel: string;
  colSpan: number;
  isStandalone?: boolean;
  columns: {
    field: keyof Asesor;
    label: string;
  }[];
}

export const ASESOR_BNSP_HEADER_GROUPS: AsesorColumnGroup[] = [
  {
    groupKey: 'no',
    groupLabel: 'No',
    colSpan: 1,
    isStandalone: true,
    columns: [{ field: 'no', label: 'No' }]
  },
  {
    groupKey: 'lsp',
    groupLabel: 'LSP',
    colSpan: 1,
    isStandalone: true,
    columns: [{ field: 'lsp', label: 'LSP' }]
  },
  {
    groupKey: 'profile',
    groupLabel: 'Data Profile',
    colSpan: 2,
    columns: [
      { field: 'noReg', label: 'Nomor Registrasi' },
      { field: 'nama', label: 'Nama' }
    ]
  },
  {
    groupKey: 'alamat_ktp',
    groupLabel: 'Alamat KTP',
    colSpan: 3,
    columns: [
      { field: 'alamatKtpProvinsi', label: 'Provinsi' },
      { field: 'alamatKtpKabKota', label: 'Kabupaten / Kota' },
      { field: 'alamatKtp', label: 'Alamat' }
    ]
  },
  {
    groupKey: 'alamat_tinggal',
    groupLabel: 'Alamat Tempat Tinggal',
    colSpan: 4,
    columns: [
      { field: 'statusTempatTinggal', label: 'Status Tempat Tinggal' },
      { field: 'alamatTinggalProvinsi', label: 'Provinsi' },
      { field: 'alamatTinggalKabKota', label: 'Kabupaten / Kota' },
      { field: 'alamatTinggal', label: 'Alamat' }
    ]
  },
  {
    groupKey: 'data_lainnya',
    groupLabel: 'Data Lainnya',
    colSpan: 6,
    columns: [
      { field: 'phone', label: 'No Hp' },
      { field: 'email', label: 'Email' },
      { field: 'nip', label: 'NIP' },
      { field: 'negara', label: 'Negara' },
      { field: 'pendidikan', label: 'Pendidikan' },
      { field: 'pekerjaan', label: 'Pekerjaan' }
    ]
  },
  {
    groupKey: 'asesor_kompetensi',
    groupLabel: 'Asesor Kompetensi',
    colSpan: 6,
    columns: [
      { field: 'nomerMet', label: 'Nomer MET' },
      { field: 'nomerBlanko', label: 'Nomer Blanko' },
      { field: 'nomerSertifikat', label: 'Nomer Sertifikat' },
      { field: 'tanggalSertifikatBerlaku', label: 'Tanggal Sertifikat Berlaku' },
      { field: 'tanggalSertifikatBerakhir', label: 'Tanggal Sertifikat Berakhir' },
      { field: 'kategori', label: 'Kategori' }
    ]
  },
  {
    groupKey: 'kompetensi_teknis',
    groupLabel: 'Kompetensi Teknis',
    colSpan: 9,
    columns: [
      { field: 'kompetensiTeknisLsp', label: 'LSP' },
      { field: 'kompetensiTeknisJenis', label: 'Jenis' },
      { field: 'kompetensiTeknisKodeSkema', label: 'Kode Skema' },
      { field: 'kompetensiTeknisSkema', label: 'Skema' },
      { field: 'kompetensiTeknisNoBlanko', label: 'No. Blanko' },
      { field: 'kompetensiTeknisNoSertifikat', label: 'No. Sertifikat' },
      { field: 'kompetensiTeknisTanggalBerlaku', label: 'Tanggal Berlaku' },
      { field: 'kompetensiTeknisTanggalBerakhir', label: 'Tanggal Berakhir' },
      { field: 'kompetensiTeknisDokumenLampiran', label: 'Dokumen Lampiran' }
    ]
  }
];

const norm = (val: any): string =>
  String(val ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();

const mapGroupAndSubToField = (groupRaw: string, subRaw: string): keyof Asesor | null => {
  const g = norm(groupRaw);
  const s = norm(subRaw);

  if (!s && !g) return null;

  // Standalone No & LSP
  if (s === 'no' || g === 'no') return 'no';
  if ((s === 'lsp' || g === 'lsp') && !g.includes('kompetensiteknis') && !g.includes('teknis')) {
    return 'lsp';
  }

  // Group-specific disambiguation
  if (g.includes('profile') || g.includes('profil')) {
    if (s.includes('registrasi') || s === 'noreg') return 'noReg';
    if (s.includes('nama')) return 'nama';
  }

  if (g.includes('alamatktp') || g === 'ktp') {
    if (s.includes('provinsi')) return 'alamatKtpProvinsi';
    if (s.includes('kabupaten') || s.includes('kota')) return 'alamatKtpKabKota';
    if (s.includes('alamat')) return 'alamatKtp';
  }

  if (g.includes('alamattempattinggal') || g.includes('tempattinggal') || g.includes('tinggal')) {
    if (s.includes('statustempattinggal') || s === 'status') return 'statusTempatTinggal';
    if (s.includes('provinsi')) return 'alamatTinggalProvinsi';
    if (s.includes('kabupaten') || s.includes('kota')) return 'alamatTinggalKabKota';
    if (s.includes('alamat')) return 'alamatTinggal';
  }

  if (g.includes('datalainnya') || g.includes('lainnya')) {
    if (s.includes('nohp') || s.includes('handphone') || s.includes('hp') || s.includes('telp'))
      return 'phone';
    if (s.includes('email')) return 'email';
    if (s === 'nip') return 'nip';
    if (s.includes('negara')) return 'negara';
    if (s.includes('pendidikan')) return 'pendidikan';
    if (s.includes('pekerjaan')) return 'pekerjaan';
  }

  if (g.includes('asesorkompetensi')) {
    if (s.includes('met')) return 'nomerMet';
    if (s.includes('blanko')) return 'nomerBlanko';
    if (s.includes('sertifikat') && !s.includes('tanggal')) return 'nomerSertifikat';
    if (s.includes('berlaku')) return 'tanggalSertifikatBerlaku';
    if (s.includes('berakhir')) return 'tanggalSertifikatBerakhir';
    if (s.includes('kategori')) return 'kategori';
  }

  if (g.includes('kompetensiteknis') || g.includes('teknis')) {
    if (s === 'lsp') return 'kompetensiTeknisLsp';
    if (s === 'jenis') return 'kompetensiTeknisJenis';
    if (s.includes('kodeskema')) return 'kompetensiTeknisKodeSkema';
    if (s === 'skema') return 'kompetensiTeknisSkema';
    if (s.includes('blanko')) return 'kompetensiTeknisNoBlanko';
    if (s.includes('sertifikat') && !s.includes('tanggal')) return 'kompetensiTeknisNoSertifikat';
    if (s.includes('berlaku')) return 'kompetensiTeknisTanggalBerlaku';
    if (s.includes('berakhir')) return 'kompetensiTeknisTanggalBerakhir';
    if (s.includes('dokumen') || s.includes('lampiran'))
      return 'kompetensiTeknisDokumenLampiran';
  }

  // Fallback for flat 1-row headers
  if (s === 'nomorregistrasi' || s === 'noregistrasi' || s === 'noreg') return 'noReg';
  if (s === 'nama' || s === 'namaasesor' || s === 'namalengkap') return 'nama';
  if (s === 'nohp' || s === 'nohandphone' || s === 'telepon') return 'phone';
  if (s === 'email') return 'email';
  if (s === 'nip') return 'nip';
  if (s === 'negara') return 'negara';
  if (s === 'pendidikan') return 'pendidikan';
  if (s === 'pekerjaan') return 'pekerjaan';
  if (s === 'nomermet' || s === 'nomormet') return 'nomerMet';
  if (s === 'nomerblanko') return 'nomerBlanko';
  if (s === 'nomersertifikat') return 'nomerSertifikat';
  if (s === 'tanggalsertifikatberlaku') return 'tanggalSertifikatBerlaku';
  if (s === 'tanggalsertifikatberakhir') return 'tanggalSertifikatBerakhir';
  if (s === 'kategori') return 'kategori';
  if (s === 'kodeskema') return 'kompetensiTeknisKodeSkema';
  if (s === 'skema') return 'kompetensiTeknisSkema';
  if (s === 'dokumenlampiran') return 'kompetensiTeknisDokumenLampiran';
  if (s === 'statustempattinggal') return 'statusTempatTinggal';

  return null;
};

export const parseAsesorExcelFile = async (file: File): Promise<Asesor[]> => {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('File Excel tidak memiliki sheet yang valid.');
  }

  const worksheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<any[]>(worksheet, {
    header: 1,
    defval: '',
    raw: false
  });

  if (!matrix || matrix.length < 2) {
    throw new Error('File Excel kosong atau tidak memiliki header yang valid.');
  }

  // Detect 2-row BNSP grouped header vs 1-row flat header
  let headerRow1Idx = -1;
  let headerRow2Idx = -1;

  for (let r = 0; r < Math.min(matrix.length, 10); r++) {
    const rowNorm = (matrix[r] || []).map(norm);
    if (
      rowNorm.some((c) => c.includes('dataprofile')) ||
      rowNorm.some((c) => c.includes('asesorkompetensi')) ||
      rowNorm.some((c) => c.includes('kompetensiteknis'))
    ) {
      headerRow1Idx = r;
      headerRow2Idx = r + 1;
      break;
    }
  }

  // Expand merges horizontally for header rows if present
  const merges: XLSX.Range[] = worksheet['!merges'] || [];

  const getCellWithMergeForward = (r: number, c: number): string => {
    const direct = String(matrix[r]?.[c] ?? '').trim();
    if (direct) return direct;
    for (const m of merges) {
      if (r >= m.s.r && r <= m.e.r && c >= m.s.c && c <= m.e.c) {
        return String(matrix[m.s.r]?.[m.s.c] ?? '').trim();
      }
    }
    return '';
  };

  let colFieldMap: (keyof Asesor | null)[] = [];
  let dataStartRowIdx = 1;

  if (headerRow1Idx >= 0 && headerRow2Idx < matrix.length) {
    const row1 = matrix[headerRow1Idx] || [];
    const row2 = matrix[headerRow2Idx] || [];
    const totalCols = Math.max(row1.length, row2.length);

    // Forward-fill group header across merged/empty cells on headerRow1Idx
    const expandedGroupRow: string[] = [];
    let currentGroup = '';
    for (let c = 0; c < totalCols; c++) {
      const mergedVal = getCellWithMergeForward(headerRow1Idx, c);
      if (mergedVal) {
        currentGroup = mergedVal;
      }
      expandedGroupRow.push(currentGroup);
    }

    // Track occurrences of duplicate column labels in case headerRow1 wasn't merged cleanly
    colFieldMap = [];
    for (let c = 0; c < totalCols; c++) {
      const grp = expandedGroupRow[c] || '';
      const sub = getCellWithMergeForward(headerRow2Idx, c) || grp;
      colFieldMap.push(mapGroupAndSubToField(grp, sub));
    }
    dataStartRowIdx = headerRow2Idx + 1;
  } else {
    // Flat 1-row header fallback
    let flatHeaderIdx = 0;
    for (let r = 0; r < Math.min(matrix.length, 10); r++) {
      const rowNorm = (matrix[r] || []).map(norm);
      if (rowNorm.includes('nama') || rowNorm.includes('nomorregistrasi') || rowNorm.includes('nomermet')) {
        flatHeaderIdx = r;
        break;
      }
    }
    const flatRow = matrix[flatHeaderIdx] || [];
    colFieldMap = flatRow.map((cell) => mapGroupAndSubToField('', String(cell ?? '')));
    dataStartRowIdx = flatHeaderIdx + 1;
  }

  const parsedAsesor: Asesor[] = [];
  let lastAsesorProfile: Partial<Asesor> | null = null;

  for (let r = dataStartRowIdx; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const draft: Record<string, string> = {};
    let hasAnyValue = false;

    colFieldMap.forEach((field, cIdx) => {
      if (!field) return;
      const val = String(row[cIdx] ?? '').trim();
      if (val) hasAnyValue = true;
      if (val && !draft[field]) {
        draft[field] = val;
      }
    });

    if (!hasAnyValue) continue;

    // Handle BNSP multi-row technical competencies where profile cells are vertically merged/empty
    const isContinuationRow =
      !draft.nama &&
      !draft.noReg &&
      !draft.nomerMet &&
      Boolean(draft.kompetensiTeknisSkema || draft.kompetensiTeknisKodeSkema) &&
      lastAsesorProfile !== null;

    const base = isContinuationRow && lastAsesorProfile ? lastAsesorProfile : {};

    const nama = draft.nama || base.nama || '';
    const noReg = draft.noReg || draft.nomerMet || base.noReg || '';
    const nomerMet = draft.nomerMet || draft.noReg || base.nomerMet || '';

    if (!nama && !noReg && !nomerMet && !draft.kompetensiTeknisSkema) {
      continue;
    }

    const rowNo =
      draft.no && !isNaN(Number(draft.no))
        ? Number(draft.no)
        : parsedAsesor.length + 1;

    const skemaText = draft.kompetensiTeknisSkema || base.kompetensiTeknisSkema || '';
    const kategoriText = draft.kategori || base.kategori || 'Asesor Kompetensi';

    const item: Asesor = {
      id: `ASR-XLS-${Date.now()}-${r}`,
      no: rowNo,
      lsp: draft.lsp || base.lsp || 'LSP P1 UNINDRA',
      noReg: noReg || '-',
      nama: nama || `Asesor ${parsedAsesor.length + 1}`,
      alamatKtpProvinsi: draft.alamatKtpProvinsi || base.alamatKtpProvinsi || '-',
      alamatKtpKabKota: draft.alamatKtpKabKota || base.alamatKtpKabKota || '-',
      alamatKtp: draft.alamatKtp || base.alamatKtp || '-',
      statusTempatTinggal: draft.statusTempatTinggal || base.statusTempatTinggal || '-',
      alamatTinggalProvinsi: draft.alamatTinggalProvinsi || base.alamatTinggalProvinsi || '-',
      alamatTinggalKabKota: draft.alamatTinggalKabKota || base.alamatTinggalKabKota || '-',
      alamatTinggal: draft.alamatTinggal || base.alamatTinggal || '-',
      phone: draft.phone || base.phone || '-',
      email: draft.email || base.email || '-',
      nip: draft.nip || base.nip || '-',
      negara: draft.negara || base.negara || 'Indonesia',
      pendidikan: draft.pendidikan || base.pendidikan || '-',
      pekerjaan: draft.pekerjaan || base.pekerjaan || '-',
      nomerMet: nomerMet || '-',
      nomerBlanko: draft.nomerBlanko || base.nomerBlanko || '-',
      nomerSertifikat: draft.nomerSertifikat || base.nomerSertifikat || '-',
      tanggalSertifikatBerlaku:
        draft.tanggalSertifikatBerlaku || base.tanggalSertifikatBerlaku || '-',
      tanggalSertifikatBerakhir:
        draft.tanggalSertifikatBerakhir || base.tanggalSertifikatBerakhir || '-',
      kategori: kategoriText,
      kompetensiTeknisLsp: draft.kompetensiTeknisLsp || draft.lsp || base.lsp || '-',
      kompetensiTeknisJenis: draft.kompetensiTeknisJenis || '-',
      kompetensiTeknisKodeSkema: draft.kompetensiTeknisKodeSkema || '-',
      kompetensiTeknisSkema: skemaText || '-',
      kompetensiTeknisNoBlanko: draft.kompetensiTeknisNoBlanko || '-',
      kompetensiTeknisNoSertifikat: draft.kompetensiTeknisNoSertifikat || '-',
      kompetensiTeknisTanggalBerlaku: draft.kompetensiTeknisTanggalBerlaku || '-',
      kompetensiTeknisTanggalBerakhir: draft.kompetensiTeknisTanggalBerakhir || '-',
      kompetensiTeknisDokumenLampiran: draft.kompetensiTeknisDokumenLampiran || '-',
      bidangKeahlian: skemaText || draft.pekerjaan || base.pekerjaan || kategoriText,
      jumlahAsesiDiuji: 0,
      status: 'Aktif'
    };

    if (!isContinuationRow) {
      lastAsesorProfile = item;
    }

    parsedAsesor.push(item);
  }

  if (parsedAsesor.length === 0) {
    throw new Error(
      'Baris data Asesor tidak cocok. Pastikan file berasal dari format asesor-kompetensi (BNSP) dengan kolom Data Profile, Alamat, Data Lainnya, Asesor Kompetensi, dan Kompetensi Teknis.'
    );
  }

  return parsedAsesor;
};

const buildAsesorBnspAoA = (asesorList: Asesor[]) => {
  const row1: string[] = [];
  const row2: string[] = [];
  const merges: XLSX.Range[] = [];

  let colIdx = 0;
  ASESOR_BNSP_HEADER_GROUPS.forEach((grp) => {
    if (grp.isStandalone) {
      row1.push(grp.groupLabel);
      row2.push('');
      merges.push({ s: { r: 0, c: colIdx }, e: { r: 1, c: colIdx } });
      colIdx += 1;
    } else {
      const startCol = colIdx;
      grp.columns.forEach((col, i) => {
        row1.push(i === 0 ? grp.groupLabel : '');
        row2.push(col.label);
        colIdx += 1;
      });
      if (grp.columns.length > 1) {
        merges.push({ s: { r: 0, c: startCol }, e: { r: 0, c: colIdx - 1 } });
      }
    }
  });

  const dataRows = asesorList.map((a, idx) =>
    ASESOR_BNSP_HEADER_GROUPS.flatMap((grp) =>
      grp.columns.map((col) => {
        if (col.field === 'no') return a.no ?? idx + 1;
        if (col.field === 'nomerMet') return a.nomerMet || a.noReg || '-';
        return (a[col.field] as string) || '-';
      })
    )
  );

  return { aoa: [row1, row2, ...dataRows], merges };
};

export const exportAsesorToXls = (
  asesorList: Asesor[],
  filename = `asesor-kompetensi-${new Date().toISOString().slice(0, 10)}.xls`
) => {
  const { aoa, merges } = buildAsesorBnspAoA(asesorList);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = merges;
  ws['!cols'] = aoa[1].map((_, i) => ({ wch: i === 0 ? 5 : i === 1 || i === 3 ? 28 : 20 }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Asesor Kompetensi');
  XLSX.writeFile(wb, filename, {
    bookType: filename.toLowerCase().endsWith('.xlsx') ? 'xlsx' : 'biff8'
  });
};

export const downloadAsesorTemplateXls = () => {
  const sample: Asesor[] = [
    {
      id: 'TPL-1',
      no: 1,
      lsp: 'LSP P1 Universitas Indraprasta PGRI',
      noReg: 'MET.000.002938 2021',
      nama: 'Dr. Ir. Hendra Saputra, M.T.',
      alamatKtpProvinsi: 'DKI Jakarta',
      alamatKtpKabKota: 'Jakarta Selatan',
      alamatKtp: 'Jl. Nangka No. 58C, Tanjung Barat, Jagakarsa',
      statusTempatTinggal: 'Milik Sendiri',
      alamatTinggalProvinsi: 'DKI Jakarta',
      alamatTinggalKabKota: 'Jakarta Selatan',
      alamatTinggal: 'Jl. Nangka No. 58C, Tanjung Barat, Jagakarsa',
      phone: '0811882233',
      email: 'hendra.saputra@unindra.ac.id',
      nip: '197804122005011002',
      negara: 'Indonesia',
      pendidikan: 'S3 Teknik Informatika',
      pekerjaan: 'Dosen / Asesor Kompetensi',
      nomerMet: 'MET.000.002938 2021',
      nomerBlanko: 'BNSP-BLK-2021-002938',
      nomerSertifikat: 'REG.MET.2021.002938',
      tanggalSertifikatBerlaku: '2021-06-15',
      tanggalSertifikatBerakhir: '2027-06-15',
      kategori: 'Asesor Kompetensi',
      kompetensiTeknisLsp: 'LSP P1 Universitas Indraprasta PGRI',
      kompetensiTeknisJenis: 'Okupasi',
      kompetensiTeknisKodeSkema: 'SKM-INFT-01',
      kompetensiTeknisSkema: 'Pemrogram Web (Junior Web Developer)',
      kompetensiTeknisNoBlanko: 'KT-BLK-00129',
      kompetensiTeknisNoSertifikat: 'KT-SRT-2023-00129',
      kompetensiTeknisTanggalBerlaku: '2023-08-01',
      kompetensiTeknisTanggalBerakhir: '2026-08-01',
      kompetensiTeknisDokumenLampiran: 'Sertifikat_Teknis_Web.pdf',
      bidangKeahlian: 'Software Engineering',
      jumlahAsesiDiuji: 0,
      status: 'Aktif'
    }
  ];

  exportAsesorToXls(sample, 'Template_asesor-kompetensi.xls');
};
