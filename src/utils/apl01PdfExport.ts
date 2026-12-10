import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { APL01Data, Asesor, SkemaSertifikasi } from '../types';

type JsPDFWithAutoTable = jsPDF & {
  lastAutoTable?: {
    finalY: number;
  };
};

const getLastY = (doc: JsPDFWithAutoTable, fallback: number): number =>
  doc.lastAutoTable?.finalY ?? fallback;

export const sanitizePdfNamePart = (value: string): string => {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'asesi';
};

export const buildApl01ArchiveFilename = (items: APL01Data[]): string => {
  const today = new Date().toISOString().slice(0, 10);
  if (items.length === 0) {
    return `Arsip_FR_APL01_${today}_kosong.pdf`;
  }
  if (items.length === 1) {
    return `Arsip_FR_APL01_${today}_${sanitizePdfNamePart(items[0].namaLengkap)}.pdf`;
  }
  const firstSlug = sanitizePdfNamePart(items[0].namaLengkap);
  return `Arsip_FR_APL01_${today}_${firstSlug}_dkk_${items.length}_asesi.pdf`;
};

const rasterizeDataUrlToPng = (dataUrl?: string): Promise<string | null> => {
  if (!dataUrl || typeof window === 'undefined') return Promise.resolve(null);
  if (dataUrl.startsWith('data:image/png')) return Promise.resolve(dataUrl);
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
    return Promise.resolve(dataUrl);
  }

  return new Promise((resolve) => {
    try {
      const img = new Image();
      const timeout = window.setTimeout(() => resolve(null), 1500);
      img.onload = () => {
        window.clearTimeout(timeout);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 300;
          canvas.height = img.naturalHeight || 120;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => {
        window.clearTimeout(timeout);
        resolve(null);
      };
      img.src = dataUrl;
    } catch {
      resolve(null);
    }
  });
};

const checkPageBreak = (doc: jsPDF, currentY: number, neededHeight: number): number => {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + neededHeight > pageHeight - 18) {
    doc.addPage();
    return 16;
  }
  return currentY;
};

export const exportApl01ArchivePdf = async (
  items: APL01Data[],
  skemaList: SkemaSertifikasi[],
  asesorList: Asesor[] = [],
  exportedBy = 'Administrator LSP'
): Promise<string> => {
  void asesorList;
  void exportedBy;
  if (items.length === 0) {
    throw new Error('Tidak ada data permohonan APL-01 untuk diekspor.');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  }) as JsPDFWithAutoTable;

  const filename = buildApl01ArchiveFilename(items);

  for (let idx = 0; idx < items.length; idx += 1) {
    await renderFrApl01Pages(doc, items[idx], skemaList, idx > 0);
  }

  doc.save(filename);
  return filename;
};

const drawVectorCheckbox = (
  doc: jsPDF,
  x: number,
  y: number,
  size: number,
  checked: boolean
) => {
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.28);
  doc.rect(x, y, size, size);
  if (checked) {
    doc.setLineWidth(0.45);
    doc.line(x + size * 0.2, y + size * 0.55, x + size * 0.42, y + size * 0.8);
    doc.line(x + size * 0.42, y + size * 0.8, x + size * 0.85, y + size * 0.2);
  }
};

const drawVectorCheckmarkOnly = (doc: jsPDF, cx: number, cy: number) => {
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.42);
  doc.line(cx - 1.4, cy + 0.1, cx - 0.3, cy + 1.3);
  doc.line(cx - 0.3, cy + 1.3, cx + 1.7, cy - 1.2);
};

export const exportFrApl01FormPdf = async (
  item: APL01Data,
  skemaList: SkemaSertifikasi[]
): Promise<string> => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  }) as JsPDFWithAutoTable;

  const today = new Date().toISOString().slice(0, 10);
  const filename = `FR_APL01_${today}_${sanitizePdfNamePart(item.namaLengkap)}.pdf`;

  await renderFrApl01Pages(doc, item, skemaList, false);

  doc.save(filename);
  return filename;
};

const renderFrApl01Pages = async (
  doc: JsPDFWithAutoTable,
  item: APL01Data,
  skemaList: SkemaSertifikasi[],
  addPageBeforeStart = false
): Promise<void> => {
  if (addPageBeforeStart) {
    doc.addPage();
  }

  const matchedSkema =
    skemaList.find((s) => s.id === item.skemaId) ||
    skemaList.find((s) => s.namaSkema === item.namaSkema);
  const kodeSkema = matchedSkema?.kodeSkema || item.skemaId || '-';
  const units = matchedSkema?.unitKompetensiList || [];

  const leftM = 22;
  const rightEdge = 190;
  const contentW = rightEdge - leftM; // 168mm

  // =========================================================================
  // HALAMAN 1 — FR.APL.01 Bagian 1: Rincian Data Pemohon Sertifikasi
  // =========================================================================
  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(0, 0, 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('FR.APL.01. PERMOHONAN SERTIFIKASI KOMPETENSI', leftM, 23);

  doc.setFontSize(10);
  doc.text('Bagian 1 : Rincian Data Pemohon Sertifikasi', leftM, 33);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  const intro1 = doc.splitTextToSize(
    'Pada bagian ini, cantumkan data pribadi, data pendidikan formal serta data pekerjaan anda pada saat ini.',
    contentW
  );
  doc.text(intro1, leftM, 39.5);

  let y = 51;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('a. Data Pribadi', leftM, y);
  y += 9;

  const xLabel = 28;
  const xColon = 73;
  const xVal = 77;
  const valWidth = rightEdge - xVal;

  const drawSingleUnderlineRow = (label: string, value: string, thickBottom = false) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.text(label, xLabel, y);
    doc.text(':', xColon, y);
    if (value) {
      const clipped = doc.splitTextToSize(value, valWidth - 2)[0] || '';
      doc.text(clipped, xVal, y - 0.6);
    }
    doc.setLineWidth(thickBottom ? 0.72 : 0.25);
    doc.line(xVal, y + 1.6, rightEdge, y + 1.6);
    y += 9;
  };

  drawSingleUnderlineRow('Nama lengkap', item.namaLengkap || '');
  drawSingleUnderlineRow('No. KTP/NIK/Paspor', item.npmNik || '');
  drawSingleUnderlineRow('Tempat / tgl. Lahir', item.tempatTglLahir || '');

  // Jenis kelamin : Laki-laki / Wanita *)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.text('Jenis kelamin', xLabel, y);
  doc.text(':', xColon, y);
  const jkMale = 'Laki-laki';
  const jkSep = ' / ';
  const jkFemale = 'Wanita';
  const jkSuffix = ' *)';
  doc.text(`${jkMale}${jkSep}${jkFemale}${jkSuffix}`, xVal, y);
  const wMale = doc.getTextWidth(jkMale);
  const wSep = doc.getTextWidth(jkSep);
  const wFemale = doc.getTextWidth(jkFemale);
  doc.setLineWidth(0.32);
  if (item.jenisKelamin === 'Laki-Laki') {
    doc.line(xVal + wMale + wSep, y - 1.1, xVal + wMale + wSep + wFemale, y - 1.1);
  } else if (item.jenisKelamin === 'Perempuan') {
    doc.line(xVal, y - 1.1, xVal + wMale, y - 1.1);
  }
  y += 9;

  drawSingleUnderlineRow('Kebangsaan', item.kebangsaan || 'Indonesia');

  // Alamat rumah (2 lines + Kode pos on 2nd line + thick bottom line)
  const alamatLines = doc.splitTextToSize(item.alamatRumah || '', valWidth - 2);
  const alamatLine1 = alamatLines[0] || '';
  const alamatLine2 = alamatLines.slice(1).join(' ');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.text(':', xColon, y);
  if (alamatLine1) {
    doc.text(alamatLine1, xVal, y - 0.6);
  }
  doc.setLineWidth(0.25);
  doc.line(xVal, y + 1.6, rightEdge, y + 1.6);
  y += 8;

  doc.text('Alamat rumah', xLabel, y - 2);
  if (alamatLine2) {
    const clippedLine2 = doc.splitTextToSize(alamatLine2, 56)[0] || '';
    doc.text(clippedLine2, xVal, y - 0.6);
  }
  doc.text(`Kode pos : ${item.kodePos || ''}`, 136, y - 0.6);
  doc.setLineWidth(0.72);
  doc.line(xVal, y + 1.6, rightEdge, y + 1.6);
  y += 8.5;

  // No. Telepon/E-mail (2 rows: Rumah / Kantor & HP / E-mail)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.text(':', xColon, y);
  doc.text(`Rumah : ${item.telpRumah || ''}`, xVal, y - 0.4);
  doc.text(`Kantor : ${item.telpKantor || ''}`, 130, y - 0.4);
  doc.setLineWidth(0.25);
  doc.line(xVal, y + 1.6, rightEdge, y + 1.6);
  y += 8;

  doc.text('No. Telepon/E-mail', xLabel, y - 2.5);
  doc.text(':', xColon, y);
  doc.text(`HP : ${item.noHp || ''}`, xVal, y - 0.4);
  doc.text(`E-mail : ${item.email || ''}`, 130, y - 0.4);
  doc.setLineWidth(0.25);
  doc.line(xVal, y + 1.6, 124, y + 1.6);
  doc.line(130, y + 1.6, rightEdge, y + 1.6);
  y += 9;

  drawSingleUnderlineRow('Kualifikasi Pendidikan', item.kualifikasiPendidikan || '', true);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text('*Coret yang tidak perlu', xLabel, y - 1);
  y += 10;

  // b. Data Pekerjaan Sekarang
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('b. Data Pekerjaan Sekarang', leftM, y);
  y += 9;

  // Nama Institusi / Perusahaan (2 lines)
  const instLines = doc.splitTextToSize(item.namaInstansi || '', valWidth - 2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.text('Nama Institusi /', xLabel, y);
  doc.text('Perusahaan', xLabel, y + 4.5);
  doc.text(':', xColon, y);
  if (instLines[0]) doc.text(instLines[0], xVal, y - 0.5);
  doc.setLineWidth(0.25);
  doc.line(xVal, y + 1.6, rightEdge, y + 1.6);
  y += 8.5;

  if (instLines.length > 1) {
    doc.text(instLines.slice(1).join(' '), xVal, y - 0.5);
  }
  doc.line(xVal, y + 1.6, rightEdge, y + 1.6);
  y += 9;

  drawSingleUnderlineRow('Jabatan', item.jabatan || '');

  // Alamat Kantor (2 lines + Kode pos)
  const kantorLines = doc.splitTextToSize(item.alamatKantor || '', valWidth - 2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.text('Alamat Kantor', xLabel, y);
  doc.text(':', xColon, y);
  if (kantorLines[0]) doc.text(kantorLines[0], xVal, y - 0.5);
  doc.setLineWidth(0.25);
  doc.line(xVal, y + 1.6, rightEdge, y + 1.6);
  y += 8.5;

  if (kantorLines.length > 1) {
    const clippedKantor2 = doc.splitTextToSize(kantorLines.slice(1).join(' '), 56)[0] || '';
    doc.text(clippedKantor2, xVal, y - 0.5);
  }
  doc.text(`Kode pos : ${item.kodePosKantor || ''}`, 136, y - 0.5);
  doc.setLineWidth(0.25);
  doc.line(xVal, y + 1.6, rightEdge, y + 1.6);
  y += 9.5;

  // No. Telp/Fax/E-mail
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.text('No. Telp/Fax/E-mail', xLabel, y);
  doc.text(':', xColon, y);
  doc.text(`Telp   : ${item.telpKantor || ''}`, xVal, y - 0.5);
  doc.text(`Fax : ${item.faxKantor || ''}`, 130, y - 0.5);
  doc.setLineWidth(0.68);
  doc.line(xVal, y + 1.6, 126, y + 1.6);
  doc.line(130, y + 1.6, rightEdge, y + 1.6);
  y += 8.5;

  doc.text(`E-mail : ${item.emailKantor || ''}`, xVal, y - 0.5);
  doc.setLineWidth(0.72);
  doc.line(xVal, y + 1.6, rightEdge, y + 1.6);

  // =========================================================================
  // HALAMAN 2 — Bagian 2 : Data Sertifikasi & Bagian 3 : Bukti Kelengkapan
  // =========================================================================
  doc.addPage();
  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(0, 0, 0);

  let y2 = 22;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Bagian 2 : Data Sertifikasi', leftM, y2);
  y2 += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  const intro2 = doc.splitTextToSize(
    'Tuliskan Judul dan Nomor Skema Sertifikasi yang anda ajukan berikut Daftar Unit Kompetensi sesuai kemasan pada skema sertifikasi untuk mendapatkan pengakuan sesuai dengan latar belakang pendidikan, pelatihan serta pengalaman kerja yang anda miliki.',
    contentW
  );
  doc.text(intro2, leftM, y2);
  y2 += intro2.length * 4 + 2;

  const tujuanOptions: Array<{ label: string; matched: boolean }> = [
    { label: 'Sertifikasi', matched: item.tujuanAsesmen === 'Sertifikasi' },
    {
      label: 'Pengakuan Kompetensi Terkini (PKT)',
      matched: item.tujuanAsesmen === 'Pengakuan Kompetensi Terkini (PKT)'
    },
    {
      label: 'Rekognisi Pembelajaran Lampau (RPL)',
      matched: item.tujuanAsesmen === 'Rekognisi Pembelajaran Lampau (RPL)'
    },
    { label: 'Lainnya', matched: item.tujuanAsesmen === 'Lainnya' }
  ];

  autoTable(doc, {
    startY: y2,
    margin: { left: leftM, right: 20 },
    tableWidth: contentW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.6,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.3,
      fillColor: [255, 255, 255],
      cellPadding: 2
    },
    columnStyles: {
      0: { cellWidth: 44 },
      1: { cellWidth: 18 },
      2: { cellWidth: 6, halign: 'center' },
      3: { cellWidth: 100 }
    },
    body: [
      [
        {
          content: 'Skema Sertifikasi\n(KKNI/Okupasi/Klaster)',
          rowSpan: 6,
          styles: { valign: 'middle' }
        },
        { content: 'Judul', styles: { valign: 'middle' } },
        { content: ':', styles: { halign: 'center', valign: 'middle' } },
        { content: item.namaSkema || '-', styles: { fontStyle: 'bold', valign: 'middle' } }
      ],
      [
        { content: 'Nomor', styles: { valign: 'middle' } },
        { content: ':', styles: { halign: 'center', valign: 'middle' } },
        { content: kodeSkema, styles: { valign: 'middle' } }
      ],
      [
        { content: 'Tujuan Asesmen', rowSpan: 4, styles: { valign: 'top' } },
        { content: ':', rowSpan: 4, styles: { halign: 'center', valign: 'top' } },
        {
          content: tujuanOptions[0].label,
          styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 9 } }
        }
      ],
      [
        {
          content: tujuanOptions[1].label,
          styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 9 } }
        }
      ],
      [
        {
          content: tujuanOptions[2].label,
          styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 9 } }
        }
      ],
      [
        {
          content: tujuanOptions[3].label,
          styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 9 } }
        }
      ]
    ],
    didDrawCell: (data) => {
      if (data.section === 'body' && data.column.index === 3 && data.row.index >= 2) {
        const optIdx = data.row.index - 2;
        const opt = tujuanOptions[optIdx];
        if (opt) {
          const boxSize = 3.2;
          const bx = data.cell.x + 3.2;
          const by = data.cell.y + (data.cell.height - boxSize) / 2;
          drawVectorCheckbox(doc, bx, by, boxSize, opt.matched);
        }
      }
    }
  });

  y2 = getLastY(doc, y2 + 40) + 5.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Daftar Unit Kompetensi sesuai kemasan:', leftM, y2);
  y2 += 2.5;

  const unitBody =
    units.length > 0
      ? units.map((u, idx) => [
          `${idx + 1}.`,
          u.kodeUnit,
          u.judulUnit,
          u.standarSkkni || 'SKKNI'
        ])
      : [['1.', '-', `Unit kompetensi sesuai skema ${item.namaSkema}`, 'SKKNI']];

  autoTable(doc, {
    startY: y2,
    margin: { left: leftM, right: 20 },
    tableWidth: contentW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.3,
      fillColor: [255, 255, 255],
      cellPadding: 1.6
    },
    headStyles: {
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle',
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0]
    },
    columnStyles: {
      0: { cellWidth: 11, halign: 'center' },
      1: { cellWidth: 33 },
      2: { cellWidth: 84 },
      3: { cellWidth: 40 }
    },
    head: [['No.', 'Kode Unit', 'Judul Unit', 'Standar Kompetensi Kerja']],
    body: unitBody
  });

  y2 = getLastY(doc, y2 + 36) + 5.5;
  y2 = checkPageBreak(doc, y2, 42);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.text('Bagian 3 : Bukti Kelengkapan Pemohon', leftM, y2);
  y2 += 5;

  doc.setFontSize(9);
  doc.text('3.1 Bukti Persyaratan Dasar Pemohon', leftM, y2);
  y2 += 2.5;

  const dasarRows: Array<{
    no: string;
    label: string;
    uploaded: boolean;
    valid: boolean;
    revisi: boolean;
  }> = [
    {
      no: '1.',
      label: `Fotokopi KTP / KTM / Identitas Diri${item.fileUrls.ktpKtm ? ` (${item.fileUrls.ktpKtm})` : ''}`,
      uploaded: Boolean(item.fileUrls.ktpKtm),
      valid:
        Boolean(item.fileUrls.ktpKtm) &&
        item.validasiDokumen?.ktpKtm?.status !== 'Perlu Revisi',
      revisi: item.validasiDokumen?.ktpKtm?.status === 'Perlu Revisi'
    },
    {
      no: '2.',
      label: `Fotokopi Ijazah / Transkrip Nilai Terakhir${item.fileUrls.transkripNilai ? ` (${item.fileUrls.transkripNilai})` : ''}`,
      uploaded: Boolean(item.fileUrls.transkripNilai),
      valid:
        Boolean(item.fileUrls.transkripNilai) &&
        item.validasiDokumen?.transkripNilai?.status !== 'Perlu Revisi',
      revisi: item.validasiDokumen?.transkripNilai?.status === 'Perlu Revisi'
    },
    {
      no: '3.',
      label: `Sertifikat Pelatihan / Surat Pengalaman Kerja${item.fileUrls.sertifikatPelatihan ? ` (${item.fileUrls.sertifikatPelatihan})` : ''}`,
      uploaded: Boolean(item.fileUrls.sertifikatPelatihan),
      valid:
        Boolean(item.fileUrls.sertifikatPelatihan) &&
        item.validasiDokumen?.sertifikatPelatihan?.status !== 'Perlu Revisi',
      revisi: item.validasiDokumen?.sertifikatPelatihan?.status === 'Perlu Revisi'
    }
  ];

  autoTable(doc, {
    startY: y2,
    margin: { left: leftM, right: 20 },
    tableWidth: contentW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.3,
      fillColor: [255, 255, 255],
      cellPadding: 2,
      minCellHeight: 8.5
    },
    headStyles: {
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle',
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0]
    },
    columnStyles: {
      0: { cellWidth: 11, halign: 'center', valign: 'middle' },
      1: { cellWidth: 83, valign: 'middle' },
      2: { cellWidth: 24, halign: 'center', valign: 'middle' },
      3: { cellWidth: 26, halign: 'center', valign: 'middle' },
      4: { cellWidth: 24, halign: 'center', valign: 'middle' }
    },
    head: [
      [
        { content: 'No.', rowSpan: 2 },
        { content: 'Bukti Persyaratan Dasar', rowSpan: 2 },
        { content: 'Ada', colSpan: 2 },
        { content: 'Tidak Ada', rowSpan: 2 }
      ],
      ['Memenuhi\nSyarat', 'Tidak\nMemenuhi\nSyarat']
    ],
    body: dasarRows.map((r) => [r.no, r.label, '', '', '']),
    didDrawCell: (data) => {
      if (data.section === 'body') {
        const rowData = dasarRows[data.row.index];
        if (!rowData) return;
        const boxSize = 3.3;
        if (data.column.index === 2) {
          drawVectorCheckbox(
            doc,
            data.cell.x + (data.cell.width - boxSize) / 2,
            data.cell.y + (data.cell.height - boxSize) / 2,
            boxSize,
            rowData.valid
          );
        } else if (data.column.index === 3) {
          drawVectorCheckbox(
            doc,
            data.cell.x + (data.cell.width - boxSize) / 2,
            data.cell.y + (data.cell.height - boxSize) / 2,
            boxSize,
            rowData.revisi
          );
        } else if (data.column.index === 4 && !rowData.uploaded) {
          drawVectorCheckmarkOnly(
            doc,
            data.cell.x + data.cell.width / 2,
            data.cell.y + data.cell.height / 2
          );
        }
      }
    }
  });

  y2 = getLastY(doc, y2 + 30) + 5;
  y2 = checkPageBreak(doc, y2, 40);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('3.2 Bukti Administratif', leftM, y2);
  y2 += 2.5;

  const adminRows: Array<{
    no: string;
    label: string;
    uploaded: boolean;
    valid: boolean;
    revisi: boolean;
    isBlankPlaceholder?: boolean;
  }> = [
    {
      no: '1.',
      label: `Pas Foto Berwarna Terbaru 3x4${item.fileUrls.pasFoto ? ` (${item.fileUrls.pasFoto})` : ''}`,
      uploaded: Boolean(item.fileUrls.pasFoto),
      valid:
        Boolean(item.fileUrls.pasFoto) &&
        item.validasiDokumen?.pasFoto?.status !== 'Perlu Revisi',
      revisi: item.validasiDokumen?.pasFoto?.status === 'Perlu Revisi'
    },
    {
      no: '2.',
      label: `Portofolio / Bukti Hasil Kerja Kompetensi${item.fileUrls.portofolio ? ` (${item.fileUrls.portofolio})` : ''}`,
      uploaded: Boolean(item.fileUrls.portofolio),
      valid:
        Boolean(item.fileUrls.portofolio) &&
        item.validasiDokumen?.portofolio?.status !== 'Perlu Revisi',
      revisi: item.validasiDokumen?.portofolio?.status === 'Perlu Revisi'
    }
  ];

  const extraList = item.dokumenTambahan || [];
  if (extraList.length > 0) {
    extraList.forEach((ext, idx) => {
      const extVal = item.validasiDokumenTambahan?.[ext.id];
      adminRows.push({
        no: `${idx + 3}.`,
        label: `${ext.kategori}: ${ext.judul} (${ext.fileName})`,
        uploaded: true,
        valid: extVal?.status !== 'Perlu Revisi',
        revisi: extVal?.status === 'Perlu Revisi'
      });
    });
  } else {
    adminRows.push({
      no: '3.',
      label: 'Dokumen Pendukung Tambahan (Jika Ada)',
      uploaded: false,
      valid: false,
      revisi: false,
      isBlankPlaceholder: true
    });
  }

  autoTable(doc, {
    startY: y2,
    margin: { left: leftM, right: 20 },
    tableWidth: contentW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.3,
      fillColor: [255, 255, 255],
      cellPadding: 2,
      minCellHeight: 8.5
    },
    headStyles: {
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle',
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0]
    },
    columnStyles: {
      0: { cellWidth: 11, halign: 'center', valign: 'middle' },
      1: { cellWidth: 83, valign: 'middle' },
      2: { cellWidth: 24, halign: 'center', valign: 'middle' },
      3: { cellWidth: 26, halign: 'center', valign: 'middle' },
      4: { cellWidth: 24, halign: 'center', valign: 'middle' }
    },
    head: [
      [
        { content: 'No.', rowSpan: 2 },
        { content: 'Bukti Administratif', rowSpan: 2 },
        { content: 'Ada', colSpan: 2 },
        { content: 'Tidak Ada', rowSpan: 2 }
      ],
      ['Memenuhi\nSyarat', 'Tidak\nMemenuhi\nSyarat']
    ],
    body: adminRows.map((r) => [r.no, r.label, '', '', '']),
    didDrawCell: (data) => {
      if (data.section === 'body') {
        const rowData = adminRows[data.row.index];
        if (!rowData) return;
        const boxSize = 3.3;
        if (data.column.index === 2) {
          drawVectorCheckbox(
            doc,
            data.cell.x + (data.cell.width - boxSize) / 2,
            data.cell.y + (data.cell.height - boxSize) / 2,
            boxSize,
            rowData.valid
          );
        } else if (data.column.index === 3) {
          drawVectorCheckbox(
            doc,
            data.cell.x + (data.cell.width - boxSize) / 2,
            data.cell.y + (data.cell.height - boxSize) / 2,
            boxSize,
            rowData.revisi
          );
        } else if (
          data.column.index === 4 &&
          !rowData.uploaded &&
          !rowData.isBlankPlaceholder
        ) {
          drawVectorCheckmarkOnly(
            doc,
            data.cell.x + data.cell.width / 2,
            data.cell.y + data.cell.height / 2
          );
        }
      }
    }
  });

  // =========================================================================
  // HALAMAN 3 — Rekomendasi (diisi oleh LSP), Pemohon/Kandidat, Catatan, Admin LSP
  // =========================================================================
  doc.addPage();
  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(0, 0, 0);

  const asesiSigPng = await rasterizeDataUrlToPng(item.tandaTanganAsesi);
  const y3 = 24;
  const leftW = 84;
  const rightX = leftM + leftW;
  const rightLabelW = 28;
  const rightValW = 56;
  const topRowH0 = 7;
  const topRowH1 = 8;
  const topRowH2 = 18;
  const topBlockH = topRowH0 + topRowH1 + topRowH2; // 33mm

  const botRowH0 = 7;
  const botRowH1 = 8;
  const botRowH2 = 18;
  const botBlockH = botRowH0 + botRowH1 + botRowH2; // 33mm

  // Outer borders + inner cells for Top Half
  doc.setLineWidth(0.38);
  doc.rect(leftM, y3, leftW, topBlockH);
  doc.rect(rightX, y3, rightLabelW + rightValW, topRowH0);
  doc.rect(rightX, y3 + topRowH0, rightLabelW, topRowH1);
  doc.rect(rightX + rightLabelW, y3 + topRowH0, rightValW, topRowH1);
  doc.rect(rightX, y3 + topRowH0 + topRowH1, rightLabelW, topRowH2);
  doc.rect(rightX + rightLabelW, y3 + topRowH0 + topRowH1, rightValW, topRowH2);

  // Left Top Cell content: Rekomendasi
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.text('Rekomendasi (diisi oleh LSP):', leftM + 2.5, y3 + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const rekLines = doc.splitTextToSize(
    'Berdasarkan ketentuan persyaratan dasar, maka pemohon:',
    leftW - 5
  );
  doc.text(rekLines, leftM + 2.5, y3 + 10);

  const decY = y3 + 10 + rekLines.length * 4 + 0.5;
  const opt1 = 'Diterima';
  const optSep = '/ ';
  const opt2 = 'Tidak diterima';
  const optTail = ' *) sebagai peserta sertifikasi';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.text(opt1, leftM + 2.5, decY);
  const wOpt1 = doc.getTextWidth(opt1);

  doc.setFont('helvetica', 'normal');
  doc.text(optSep, leftM + 2.5 + wOpt1, decY);
  const wOptSep = doc.getTextWidth(optSep);

  doc.setFont('helvetica', 'bolditalic');
  doc.text(opt2, leftM + 2.5 + wOpt1 + wOptSep, decY);
  const wOpt2 = doc.getTextWidth(opt2);

  doc.setFont('helvetica', 'normal');
  const tailLines = doc.splitTextToSize(optTail, leftW - 5 - (wOpt1 + wOptSep + wOpt2));
  if (tailLines.length > 0 && wOpt1 + wOptSep + wOpt2 < leftW - 22) {
    doc.text(tailLines[0], leftM + 2.5 + wOpt1 + wOptSep + wOpt2, decY);
    if (tailLines.length > 1) {
      doc.text(tailLines.slice(1).join(' '), leftM + 2.5, decY + 4);
    }
  } else {
    doc.text('*) sebagai peserta sertifikasi', leftM + 2.5, decY + 4);
  }

  doc.setLineWidth(0.32);
  if (item.statusVerifikasi === 'Diterima') {
    doc.line(
      leftM + 2.5 + wOpt1 + wOptSep,
      decY - 1,
      leftM + 2.5 + wOpt1 + wOptSep + wOpt2,
      decY - 1
    );
  } else if (item.statusVerifikasi === 'Ditolak') {
    doc.line(leftM + 2.5, decY - 1, leftM + 2.5 + wOpt1, decY - 1);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text('* coret yang tidak sesuai', leftM + 2.5, y3 + topBlockH - 3.5);

  // Right Top Cells: Pemohon/ Kandidat
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.text('Pemohon/ Kandidat :', rightX + 2.5, y3 + 4.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Nama', rightX + 2.5, y3 + topRowH0 + 5.2);
  const pemohonNama = doc.splitTextToSize(item.namaLengkap || '', rightValW - 4)[0] || '';
  doc.text(pemohonNama, rightX + rightLabelW + 2.5, y3 + topRowH0 + 5.2);

  doc.text('Tanda tangan/\nTanggal', rightX + 2.5, y3 + topRowH0 + topRowH1 + 5.5);
  if (asesiSigPng) {
    try {
      doc.addImage(
        asesiSigPng,
        'PNG',
        rightX + rightLabelW + 6,
        y3 + topRowH0 + topRowH1 + 1.5,
        36,
        11
      );
    } catch {
      // ignore signature image errors
    }
  }
  if (item.tanggalPermohonan) {
    doc.setFontSize(7.8);
    doc.text(
      item.tanggalPermohonan,
      rightX + rightLabelW + rightValW / 2,
      y3 + topBlockH - 2,
      { align: 'center' }
    );
  }

  // Bottom Half: Catatan & Admin LSP
  const yBot = y3 + topBlockH;
  doc.setLineWidth(0.38);
  doc.rect(leftM, yBot, leftW, botBlockH);
  doc.rect(rightX, yBot, rightLabelW + rightValW, botRowH0);
  doc.rect(rightX, yBot + botRowH0, rightLabelW, botRowH1);
  doc.rect(rightX + rightLabelW, yBot + botRowH0, rightValW, botRowH1);
  doc.rect(rightX, yBot + botRowH0 + botRowH1, rightLabelW, botRowH2);
  doc.rect(rightX + rightLabelW, yBot + botRowH0 + botRowH1, rightValW, botRowH2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.text('Catatan :', leftM + 2.5, yBot + 5);

  const catatanParts: string[] = [];
  if (item.catatanVerifikator) catatanParts.push(item.catatanVerifikator);
  if (item.rekomendasiAsesor && item.rekomendasiAsesor !== 'Menunggu Review') {
    const revLine = `Review Asesor (${item.direviewOlehAsesor || item.asesorTujuanNama || '-'}): ${item.rekomendasiAsesor}${item.catatanRekomendasiAsesor ? ` — ${item.catatanRekomendasiAsesor}` : ''}`;
    catatanParts.push(revLine);
  } else if (item.catatanRekomendasiAsesor) {
    catatanParts.push(item.catatanRekomendasiAsesor);
  }
  const catatanContent = catatanParts.join(' | ');
  if (catatanContent) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.1);
    const catLines = doc.splitTextToSize(catatanContent, leftW - 5).slice(0, 5);
    doc.text(catLines, leftM + 2.5, yBot + 10.5);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.text('Admin LSP :', rightX + 2.5, yBot + 4.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Nama :', rightX + 2.5, yBot + botRowH0 + 5.2);
  const adminNama = doc.splitTextToSize(item.validatedBy || '', rightValW - 4)[0] || '';
  if (adminNama) {
    doc.text(adminNama, rightX + rightLabelW + 2.5, yBot + botRowH0 + 5.2);
  }

  doc.text('Tanda tangan/\nTanggal', rightX + 2.5, yBot + botRowH0 + botRowH1 + 5.5);
  if (item.tanggalValidasiAdmin) {
    doc.setFontSize(7.8);
    doc.text(
      item.tanggalValidasiAdmin,
      rightX + rightLabelW + rightValW / 2,
      yBot + botBlockH - 2,
      { align: 'center' }
    );
  }
};

