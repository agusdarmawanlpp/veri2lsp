import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AK03FeedbackData } from '../types';
import { sanitizePdfNamePart } from './apl01PdfExport';

type JsPDFWithAutoTable = jsPDF & {
  lastAutoTable?: {
    finalY: number;
  };
};

const getLastY = (doc: JsPDFWithAutoTable, fallback: number): number =>
  doc.lastAutoTable?.finalY ?? fallback;

const sanitizePdfText = (value?: string): string =>
  (value || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '-')
    .replace(/[\u2713\u2714]/g, 'v')
    .replace(/\u00A0/g, ' ');

export const buildAk03PdfFilename = (records: AK03FeedbackData[]): string => {
  const today = new Date().toISOString().slice(0, 10);
  if (records.length === 1) {
    return `Arsip_FR_AK03_${today}_${sanitizePdfNamePart(records[0].asesiName || 'Asesi')}.pdf`;
  }
  return `Arsip_FR_AK03_${today}_Rekap_${records.length}_Asesi.pdf`;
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

const drawVectorCheckbox = (
  doc: jsPDF,
  x: number,
  y: number,
  size: number,
  checked: boolean
) => {
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.28);
  doc.rect(x, y, size, size);
  if (checked) {
    doc.setLineWidth(0.42);
    doc.line(x + 0.7, y + size * 0.55, x + size * 0.42, y + size - 0.7);
    doc.line(x + size * 0.42, y + size - 0.7, x + size - 0.6, y + 0.7);
  }
};

const renderSingleAk03Page = async (
  doc: JsPDFWithAutoTable,
  record: AK03FeedbackData
): Promise<void> => {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const lineColor: [number, number, number] = [30, 41, 59];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('FR.AK.03. UMPAN BALIK DAN CATATAN ASESMEN', marginX, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Lembaga Sertifikasi Profesi (LSP) Universitas Indraprasta PGRI - Perangkat Asesmen Resmi BNSP',
    marginX,
    21
  );

  autoTable(doc, {
    startY: 25,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.3,
      cellPadding: 2.1,
      lineColor,
      lineWidth: 0.2,
      textColor: [15, 23, 42],
      overflow: 'linebreak'
    },
    body: [
      [
        {
          content: 'Skema Sertifikasi\n(KKNI/Okupasi/Klaster)',
          rowSpan: 2,
          styles: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 42 }
        },
        { content: 'Judul', styles: { fontStyle: 'bold', cellWidth: 20 } },
        { content: `: ${sanitizePdfText(record.namaSkema)}`, colSpan: 3 }
      ],
      [
        { content: 'Nomor', styles: { fontStyle: 'bold' } },
        { content: `: ${sanitizePdfText(record.kodeSkema || '-')}`, colSpan: 3 }
      ],
      [
        { content: 'Nama Asesi', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: sanitizePdfText(record.asesiName), colSpan: 2 },
        { content: 'Tanggal', styles: { fontStyle: 'bold', cellWidth: 22 } },
        { content: sanitizePdfText(record.tanggalAsesmen || '-'), styles: { cellWidth: 28 } }
      ],
      [
        { content: 'Nama Asesor', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: sanitizePdfText(record.asesorName), colSpan: 2 },
        { content: 'TUK / Jadwal', styles: { fontStyle: 'bold' } },
        { content: sanitizePdfText(record.tuk || record.kodeJadwal || '-') }
      ]
    ]
  });

  let cursorY = getLastY(doc, 62) + 4;

  const rows = record.komponenItems.map((item, idx) => [
    String(idx + 1),
    sanitizePdfText(item.komponen),
    '',
    '',
    sanitizePdfText(item.catatan || '-')
  ]);

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      cellPadding: 2,
      lineColor,
      lineWidth: 0.2,
      textColor: [15, 23, 42],
      overflow: 'linebreak'
    },
    head: [
      [
        {
          content: 'No',
          rowSpan: 2,
          styles: { halign: 'center', valign: 'middle', fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 8 }
        },
        {
          content: 'KOMPONEN UMPAN BALIK ASESMEN',
          rowSpan: 2,
          styles: { valign: 'middle', fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 88 }
        },
        {
          content: 'Hasil',
          colSpan: 2,
          styles: { halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249] }
        },
        {
          content: 'Catatan / Komentar Asesi',
          rowSpan: 2,
          styles: { valign: 'middle', fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 60 }
        }
      ],
      [
        { content: 'Ya', styles: { halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 13 } },
        { content: 'Tidak', styles: { halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 13 } }
      ]
    ],
    body: rows,
    columnStyles: {
      0: { halign: 'center' }
    },
    didDrawCell: (hookData) => {
      if (hookData.section === 'body' && (hookData.column.index === 2 || hookData.column.index === 3)) {
        const rowItem = record.komponenItems[hookData.row.index];
        if (!rowItem) return;
        const checked =
          hookData.column.index === 2
            ? rowItem.hasil === 'Ya'
            : rowItem.hasil === 'Tidak';
        const boxSize = 3.4;
        const x = hookData.cell.x + (hookData.cell.width - boxSize) / 2;
        const y = hookData.cell.y + (hookData.cell.height - boxSize) / 2;
        drawVectorCheckbox(doc, x, y, boxSize, checked);
      }
    }
  });

  cursorY = getLastY(doc, cursorY + 60) + 4;
  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: 2.2,
      lineColor,
      lineWidth: 0.2,
      textColor: [15, 23, 42],
      overflow: 'linebreak'
    },
    body: [
      [
        { content: 'Kepuasan & Ringkasan', styles: { fontStyle: 'bold', cellWidth: 46, fillColor: [248, 250, 252] } },
        {
          content: `Rating Kepuasan: ${record.ratingKepuasan} / 5 Bintang | Jawaban Ya: ${record.yaCount}, Tidak: ${record.tidakCount} | Status: ${sanitizePdfText(record.status)}`
        }
      ],
      [
        { content: 'Catatan Tambahan Asesi', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        { content: sanitizePdfText(record.catatanTambahanAsesi || '-') }
      ],
      [
        { content: 'Tindak Lanjut Asesor', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        { content: sanitizePdfText(record.tanggapanAsesor || '-') }
      ]
    ]
  });

  const sigStartY = getLastY(doc, cursorY + 28) + 4;
  const pageHeight = doc.internal.pageSize.getHeight();
  let finalSigY = sigStartY;
  if (finalSigY + 38 > pageHeight - 10) {
    doc.addPage();
    finalSigY = 18;
  }

  const [asesiPng, asesorPng] = await Promise.all([
    rasterizeDataUrlToPng(record.tandaTanganAsesi),
    rasterizeDataUrlToPng(record.tandaTanganAsesor)
  ]);

  autoTable(doc, {
    startY: finalSigY,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.4,
      cellPadding: 2.3,
      lineColor,
      lineWidth: 0.2,
      textColor: [15, 23, 42]
    },
    head: [
      [
        {
          content: 'Tanda Tangan Asesi',
          styles: { halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: contentWidth / 2 }
        },
        {
          content: 'Tanda Tangan Asesor / Penanggung Jawab Tindak Lanjut',
          styles: { halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: contentWidth / 2 }
        }
      ]
    ],
    body: [
      [
        {
          content: `\n\n\n\nNama: ${sanitizePdfText(record.asesiName)}\nTanggal: ${sanitizePdfText(
            record.tanggalTandaTanganAsesi || record.tanggalAsesmen || '-'
          )}`,
          styles: { minCellHeight: 26 }
        },
        {
          content: `\n\n\n\nNama: ${sanitizePdfText(record.asesorName)}\nTanggal: ${sanitizePdfText(
            record.tanggalTanggapanAsesor || '-'
          )}`,
          styles: { minCellHeight: 26 }
        }
      ]
    ],
    didDrawCell: (hookData) => {
      if (hookData.section === 'body') {
        const png = hookData.column.index === 0 ? asesiPng : asesorPng;
        if (png) {
          try {
            doc.addImage(png, 'PNG', hookData.cell.x + 8, hookData.cell.y + 2, 32, 13);
          } catch {
            // ignore image error
          }
        }
      }
    }
  });
};

export const exportAk03Pdf = async (records: AK03FeedbackData[]): Promise<void> => {
  if (records.length === 0) return;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  }) as JsPDFWithAutoTable;

  for (let i = 0; i < records.length; i += 1) {
    if (i > 0) doc.addPage();
    await renderSingleAk03Page(doc, records[i]);
  }

  doc.save(buildAk03PdfFilename(records));
};
