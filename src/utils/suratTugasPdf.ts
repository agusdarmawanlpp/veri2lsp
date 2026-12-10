import { jsPDF } from 'jspdf';
import { LspProfileConfig, SuratTugasAsesor } from '../types';
import { LSP_LOGO_URL } from './brandAssets';
import { sanitizePdfNamePart } from './apl01PdfExport';
import { DEFAULT_URAIAN_TUGAS, formatIndonesianDate } from './suratTugasFirestore';

const sanitizePdfText = (value?: string): string =>
  (value || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '-')
    .replace(/[\u2713\u2714]/g, 'v')
    .replace(/\u00A0/g, ' ');

let cachedLogoDataUrl: string | null | undefined;

const loadLogoAsPngDataUrl = async (url: string): Promise<string | null> => {
  if (cachedLogoDataUrl !== undefined) return cachedLogoDataUrl;
  if (typeof window === 'undefined' || !url) {
    cachedLogoDataUrl = null;
    return null;
  }

  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const timeout = window.setTimeout(() => {
        cachedLogoDataUrl = null;
        resolve(null);
      }, 2500);

      img.onload = () => {
        window.clearTimeout(timeout);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 240;
          canvas.height = img.naturalHeight || 240;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            cachedLogoDataUrl = null;
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/png');
          cachedLogoDataUrl = dataUrl;
          resolve(dataUrl);
        } catch {
          cachedLogoDataUrl = null;
          resolve(null);
        }
      };

      img.onerror = () => {
        window.clearTimeout(timeout);
        cachedLogoDataUrl = null;
        resolve(null);
      };

      img.src = url;
    } catch {
      cachedLogoDataUrl = null;
      resolve(null);
    }
  });
};

const drawKeyValueRow = (
  doc: jsPDF,
  label: string,
  value: string,
  labelX: number,
  colonX: number,
  valueX: number,
  maxValueWidth: number,
  y: number,
  options?: { boldValue?: boolean; lineHeight?: number }
): number => {
  const lh = options?.lineHeight ?? 5.2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  doc.text(sanitizePdfText(label), labelX, y);
  doc.text(':', colonX, y);

  doc.setFont('helvetica', options?.boldValue ? 'bold' : 'normal');
  const wrapped = doc.splitTextToSize(sanitizePdfText(value || '-'), maxValueWidth) as string[];
  wrapped.forEach((line, idx) => {
    doc.text(line, valueX, y + idx * lh);
  });

  return y + Math.max(1, wrapped.length) * lh + 1.2;
};

const renderSingleSuratTugasPage = (
  doc: jsPDF,
  record: SuratTugasAsesor,
  lspProfile: LspProfileConfig | undefined,
  logoDataUrl: string | null
) => {
  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 22;
  const rightX = pageWidth - marginX;
  const contentWidth = pageWidth - marginX * 2; // 166mm

  let y = 14;

  // --- KOP SURAT ---
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', marginX, y, 20, 20);
    } catch {
      // skip if image decode fails
    }
  }

  const headerTextCenterX = logoDataUrl ? marginX + 24 + (contentWidth - 24) / 2 : pageWidth / 2;
  const headerMaxWidth = logoDataUrl ? contentWidth - 26 : contentWidth;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  doc.text('LEMBAGA SERTIFIKASI PROFESI (LSP) P1', headerTextCenterX, y + 4.5, {
    align: 'center'
  });

  doc.setFontSize(13.5);
  doc.setTextColor(13, 71, 161);
  doc.text('UNIVERSITAS INDRAPRASTA PGRI', headerTextCenterX, y + 10.2, {
    align: 'center'
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    sanitizePdfText(`Lisensi BNSP: ${lspProfile?.noLisensiBnsp || 'LISP-1829-ID'}`),
    headerTextCenterX,
    y + 15.2,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const addressText = sanitizePdfText(
    `Sekretariat: ${
      lspProfile?.alamatSekretariat ||
      'Jl. Rangkapan Jaya, Kec. Pancoran Mas, Kota Depok, Jawa Barat 16435'
    }`
  );
  const addressLines = doc.splitTextToSize(addressText, headerMaxWidth) as string[];
  addressLines.slice(0, 2).forEach((line, idx) => {
    doc.text(line, headerTextCenterX, y + 19.6 + idx * 3.8, { align: 'center' });
  });

  y += Math.max(24, 19.6 + addressLines.slice(0, 2).length * 3.8 + 2);

  // Double institutional horizontal rule
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.95);
  doc.line(marginX, y, rightX, y);
  doc.setLineWidth(0.32);
  doc.line(marginX, y + 1.3, rightX, y + 1.3);

  y += 10;

  // --- JUDUL SURAT ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  const titleText = 'SURAT TUGAS';
  doc.text(titleText, pageWidth / 2, y, { align: 'center' });
  const titleWidth = doc.getTextWidth(titleText);
  doc.setLineWidth(0.45);
  doc.line((pageWidth - titleWidth) / 2, y + 1.2, (pageWidth + titleWidth) / 2, y + 1.2);

  y += 6.2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(sanitizePdfText(`Nomor: ${record.nomor_surat || '-'}`), pageWidth / 2, y, {
    align: 'center'
  });

  if (record.status === 'Draft') {
    y += 4.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(180, 83, 9);
    doc.text('[ STATUS: DRAFT - BELUM DITERBITKAN ]', pageWidth / 2, y, { align: 'center' });
    doc.setTextColor(30, 41, 59);
  }

  y += 9;

  // --- PENANDATANGAN ---
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  doc.text('Yang bertanda tangan di bawah ini:', marginX, y);
  y += 6.2;

  const labelX = marginX + 4;
  const colonX = marginX + 44;
  const valueX = marginX + 48;
  const valueWidth = rightX - valueX;

  y = drawKeyValueRow(
    doc,
    'Nama',
    record.nama_penandatangan || 'Dr. Anna Nurfarhana',
    labelX,
    colonX,
    valueX,
    valueWidth,
    y,
    { boldValue: true }
  );
  y = drawKeyValueRow(
    doc,
    'Jabatan',
    record.jabatan_penandatangan ||
      'Ketua Lembaga Sertifikasi Profesi P1 Universitas Indraprasta PGRI',
    labelX,
    colonX,
    valueX,
    valueWidth,
    y
  );

  y += 3;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Dengan ini menugaskan kepada:', marginX, y);
  y += 6.2;

  // --- DATA ASESOR ---
  y = drawKeyValueRow(doc, 'Nama', record.nama_asesor, labelX, colonX, valueX, valueWidth, y, {
    boldValue: true
  });
  y = drawKeyValueRow(
    doc,
    'Nomor Registrasi',
    record.nomor_registrasi || '-',
    labelX,
    colonX,
    valueX,
    valueWidth,
    y
  );

  if (record.dasar_penugasan && record.dasar_penugasan.trim()) {
    y += 2;
    y = drawKeyValueRow(
      doc,
      'Dasar Penugasan',
      record.dasar_penugasan,
      labelX,
      colonX,
      valueX,
      valueWidth,
      y
    );
  }

  y += 3.5;

  // --- RINCIAN UJI KOMPETENSI ---
  const introLines = doc.splitTextToSize(
    'Untuk melaksanakan tugas sebagai Asesor Kompetensi pada kegiatan Uji Kompetensi dengan rincian:',
    contentWidth
  ) as string[];
  introLines.forEach((line, idx) => {
    doc.text(line, marginX, y + idx * 5.2);
  });
  y += introLines.length * 5.2 + 2.5;

  const detailItems: [string, string, boolean?][] = [
    ['Skema Sertifikasi', record.nama_skema || '-', true],
    ['Hari/Tanggal', formatIndonesianDate(record.tanggal_asesmen, true), false],
    ['Waktu', record.waktu_asesmen || '-', false],
    ['Tempat', record.nama_tuk || '-', false],
    ['Alamat', record.alamat_tuk || '-', false]
  ];

  detailItems.forEach(([lbl, val, isBold]) => {
    y = drawKeyValueRow(doc, lbl, val, labelX, colonX, valueX, valueWidth, y, {
      boldValue: Boolean(isBold)
    });
  });

  y += 4;

  // --- URAIAN TUGAS ASESOR ---
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Adapun tugas asesor adalah:', marginX, y);
  y += 6;

  const tugasRaw = (record.uraian_tugas || DEFAULT_URAIAN_TUGAS).trim();
  const tugasLines = tugasRaw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  tugasLines.forEach((rawLine, idx) => {
    const match = rawLine.match(/^(\d+[.)]?)\s+(.*)$/);
    const numLabel = match ? (match[1].endsWith('.') ? match[1] : `${match[1]}.`) : `${idx + 1}.`;
    const bodyText = match ? match[2] : rawLine;
    const wrappedBody = doc.splitTextToSize(sanitizePdfText(bodyText), contentWidth - 10) as string[];

    if (y + wrappedBody.length * 5 > pageHeight - 58) {
      doc.addPage('a4', 'portrait');
      y = 20;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(numLabel, marginX + 2, y);
    wrappedBody.forEach((line, lIdx) => {
      doc.text(line, marginX + 9, y + lIdx * 5);
    });
    y += wrappedBody.length * 5 + 1.4;
  });

  y += 4;

  const closingText =
    'Demikian surat tugas ini dibuat untuk dilaksanakan dengan penuh tanggung jawab sesuai pedoman BNSP dan ketentuan LSP P1 Universitas Indraprasta PGRI.';
  const closingLines = doc.splitTextToSize(closingText, contentWidth) as string[];
  if (y + closingLines.length * 5 + 42 > pageHeight - 16) {
    doc.addPage('a4', 'portrait');
    y = 22;
  }

  closingLines.forEach((line, idx) => {
    doc.text(line, marginX, y + idx * 5.1);
  });
  y += closingLines.length * 5.1 + 10;

  // --- BLOK TANDA TANGAN ---
  const sigX = pageWidth - marginX - 72;
  const sigWidth = 72;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Depok, ${formatIndonesianDate(record.tanggal_surat)}`, sigX, y);
  y += 5.2;

  const jabatanTitle = sanitizePdfText(
    record.jabatan_penandatangan || 'Ketua/Pimpinan LSP P1 Universitas Indraprasta PGRI'
  );
  const jabatanLines = doc.splitTextToSize(jabatanTitle, sigWidth) as string[];
  jabatanLines.slice(0, 3).forEach((line, idx) => {
    doc.text(line, sigX, y + idx * 4.8);
  });

  y += jabatanLines.slice(0, 3).length * 4.8 + 20;

  const signerName = sanitizePdfText(record.nama_penandatangan || 'Dr. Anna Nurfarhana');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(signerName, sigX, y);
  const signerWidth = Math.min(sigWidth, doc.getTextWidth(signerName));
  doc.setLineWidth(0.35);
  doc.line(sigX, y + 1.1, sigX + signerWidth, y + 1.1);

  if (record.kodeJadwal) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      sanitizePdfText(
        `Kode Jadwal: ${record.kodeJadwal}${
          typeof record.jumlahPeserta === 'number' ? ` | Peserta: ${record.jumlahPeserta} Asesi` : ''
        }`
      ),
      marginX,
      pageHeight - 12
    );
  }
};

export const buildSuratTugasPdfFilename = (items: SuratTugasAsesor[]): string => {
  const today = new Date().toISOString().slice(0, 10);
  if (items.length === 1) {
    const item = items[0];
    return `Surat_Tugas_${sanitizePdfNamePart(item.nama_asesor || 'Asesor')}_${sanitizePdfNamePart(
      item.kodeJadwal || item.nomor_surat || today
    )}.pdf`;
  }
  return `Surat_Tugas_Asesor_Batch_${today}_${items.length}_Surat.pdf`;
};

export const downloadSuratTugasPdf = async (
  input: SuratTugasAsesor | SuratTugasAsesor[],
  lspProfile?: LspProfileConfig
): Promise<void> => {
  const items = Array.isArray(input) ? input : [input];
  if (items.length === 0) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const logoDataUrl = await loadLogoAsPngDataUrl(LSP_LOGO_URL);

  items.forEach((record, index) => {
    if (index > 0) {
      doc.addPage('a4', 'portrait');
    }
    renderSingleSuratTugasPage(doc, record, lspProfile, logoDataUrl);
  });

  doc.save(buildSuratTugasPdfFilename(items));
};
