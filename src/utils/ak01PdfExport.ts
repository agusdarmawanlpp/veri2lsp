import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AK01Data, APL01Data } from '../types';
import { sanitizePdfNamePart } from './apl01PdfExport';

type JsPDFWithAutoTable = jsPDF & {
  lastAutoTable?: {
    finalY: number;
  };
};

export interface AK01ExportRecord {
  apl01?: APL01Data;
  ak01: AK01Data;
}

export const AK01_BUKTI_OPTIONS = [
  'Hasil Verifikasi Portofolio',
  'Hasil Reviu Produk',
  'Hasil Observasi Langsung',
  'Hasil Kegiatan Terstruktur',
  'Hasil Pertanyaan Lisan',
  'Hasil Pertanyaan Tertulis',
  'Hasil Pertanyaan Wawancara'
] as const;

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

export const buildAk01ArchiveFilename = (records: AK01ExportRecord[]): string => {
  const today = new Date().toISOString().slice(0, 10);
  if (records.length === 0) {
    return `Arsip_FR_AK01_${today}_kosong.pdf`;
  }
  if (records.length === 1) {
    const name = records[0].ak01.namaAsesi || records[0].apl01?.namaLengkap || 'Asesi';
    return `Arsip_FR_AK01_${today}_${sanitizePdfNamePart(name)}.pdf`;
  }
  const firstName = records[0].ak01.namaAsesi || records[0].apl01?.namaLengkap || 'Asesi';
  return `Arsip_FR_AK01_${today}_${sanitizePdfNamePart(firstName)}_dkk_${records.length}_asesi.pdf`;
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
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.28);
  doc.rect(x, y, size, size);
  if (checked) {
    doc.setLineWidth(0.45);
    doc.line(x + size * 0.2, y + size * 0.55, x + size * 0.42, y + size * 0.8);
    doc.line(x + size * 0.42, y + size * 0.8, x + size * 0.85, y + size * 0.2);
  }
};

const renderFrAk01Page = async (
  doc: JsPDFWithAutoTable,
  record: AK01ExportRecord,
  addPageBeforeStart: boolean
): Promise<void> => {
  if (addPageBeforeStart) {
    doc.addPage();
  }

  const { ak01 } = record;
  const leftM = 20;
  const rightM = 20;
  const contentW = 170;

  let curY = 20;
  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(0, 0, 0);

  // Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('FR.AK.01. PERSETUJUAN ASESMEN DAN KERAHASIAAN', leftM, curY);

  curY += 5;

  const leftBukti = AK01_BUKTI_OPTIONS.slice(0, 4);
  const rightBukti = AK01_BUKTI_OPTIONS.slice(4);
  const isBuktiSelected = (label: string) =>
    ak01.buktiYangAkanDikumpulkan.some(
      (b) => b.toLowerCase() === label.toLowerCase()
    );

  // Header & Identity Table
  autoTable(doc, {
    startY: curY,
    margin: { left: leftM, right: rightM },
    tableWidth: contentW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.28,
      fillColor: [255, 255, 255],
      cellPadding: 2,
      overflow: 'linebreak'
    },
    columnStyles: {
      0: { cellWidth: 46 },
      1: { cellWidth: 18 },
      2: { cellWidth: 5, halign: 'center' },
      3: { cellWidth: 101 }
    },
    body: [
      [
        {
          content:
            'Persetujuan Asesmen ini untuk menjamin bahwa Asesi telah diberi arahan secara rinci tentang perencanaan dan proses asesmen',
          colSpan: 4,
          styles: { valign: 'middle' }
        }
      ],
      [
        {
          content: 'Skema Sertifikasi\n(KKNI/Okupasi/Klaster)',
          rowSpan: 2,
          styles: { valign: 'middle' }
        },
        { content: 'Judul', styles: { valign: 'middle' } },
        { content: ':', styles: { halign: 'center', valign: 'middle' } },
        { content: sanitizePdfText(ak01.judulSkema), styles: { fontStyle: 'bold', valign: 'middle' } }
      ],
      [
        { content: 'Nomor', styles: { valign: 'middle' } },
        { content: ':', styles: { halign: 'center', valign: 'middle' } },
        { content: sanitizePdfText(ak01.kodeSkema || '-'), styles: { valign: 'middle' } }
      ],
      [
        { content: 'TUK', styles: { valign: 'middle' } },
        { content: ':', styles: { halign: 'center', valign: 'middle' } },
        {
          content: '',
          colSpan: 2,
          styles: { minCellHeight: 8, valign: 'middle' }
        }
      ],
      [
        { content: 'Nama Asesor', styles: { valign: 'middle' } },
        { content: ':', styles: { halign: 'center', valign: 'middle' } },
        {
          content: sanitizePdfText(ak01.namaAsesor),
          colSpan: 2,
          styles: { valign: 'middle' }
        }
      ],
      [
        { content: 'Nama Asesi', styles: { valign: 'middle' } },
        { content: ':', styles: { halign: 'center', valign: 'middle' } },
        {
          content: sanitizePdfText(ak01.namaAsesi),
          colSpan: 2,
          styles: { fontStyle: 'bold', valign: 'middle' }
        }
      ]
    ],
    didDrawCell: (data) => {
      // Draw TUK checkboxes in row 3, col 2..3 (colIndex 2 because colSpan merges 2? Wait: row 3 has col0, col1, col2(colSpan:2) -> colIndex 2!)
      if (data.section === 'body' && data.row.index === 3 && data.column.index === 2) {
        const yBox = data.cell.y + 2.2;
        let xCur = data.cell.x + 2.5;
        const tukTypes: Array<AK01Data['jenisTuk']> = ['Sewaktu', 'Tempat Kerja', 'Mandiri'];
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.3);
        tukTypes.forEach((tType) => {
          const checked = ak01.jenisTuk === tType;
          drawVectorCheckbox(doc, xCur, yBox, 3.2, checked);
          doc.text(tType, xCur + 4.8, yBox + 2.6);
          xCur += 4.8 + doc.getTextWidth(tType) + 8;
        });
      }
    }
  });

  curY = getLastY(doc, curY + 55);

  // Bukti yang akan dikumpulkan Table
  autoTable(doc, {
    startY: curY,
    margin: { left: leftM, right: rightM },
    tableWidth: contentW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.3,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.28,
      fillColor: [255, 255, 255],
      cellPadding: 2,
      overflow: 'linebreak'
    },
    columnStyles: {
      0: { cellWidth: 46 },
      1: { cellWidth: 62 },
      2: { cellWidth: 62 }
    },
    body: [
      [
        {
          content: 'Bukti yang akan dikumpulkan :',
          rowSpan: 4,
          styles: { valign: 'top' }
        },
        {
          content: leftBukti[0],
          styles: { cellPadding: { top: 2, right: 2, bottom: 2, left: 7.5 } }
        },
        {
          content: rightBukti[0],
          styles: { cellPadding: { top: 2, right: 2, bottom: 2, left: 7.5 } }
        }
      ],
      [
        {
          content: leftBukti[1],
          styles: { cellPadding: { top: 2, right: 2, bottom: 2, left: 7.5 } }
        },
        {
          content: rightBukti[1],
          styles: { cellPadding: { top: 2, right: 2, bottom: 2, left: 7.5 } }
        }
      ],
      [
        {
          content: leftBukti[2],
          styles: { cellPadding: { top: 2, right: 2, bottom: 2, left: 7.5 } }
        },
        {
          content: rightBukti[2],
          styles: { cellPadding: { top: 2, right: 2, bottom: 2, left: 7.5 } }
        }
      ],
      [
        {
          content: leftBukti[3],
          styles: { cellPadding: { top: 2, right: 2, bottom: 2, left: 7.5 } }
        },
        {
          content: sanitizePdfText(
            ak01.buktiLainnya ? `Lainnya: ${ak01.buktiLainnya}` : 'Lainnya : .........................'
          ),
          styles: { cellPadding: { top: 2, right: 2, bottom: 2, left: 7.5 } }
        }
      ]
    ],
    didDrawCell: (data) => {
      if (data.section !== 'body') return;
      if (data.column.index === 1) {
        const label = leftBukti[data.row.index];
        if (label) {
          drawVectorCheckbox(doc, data.cell.x + 2.2, data.cell.y + 2.1, 3.2, isBuktiSelected(label));
        }
      } else if (data.column.index === 2) {
        const label = rightBukti[data.row.index];
        const checked = label ? isBuktiSelected(label) : Boolean(ak01.buktiLainnya?.trim());
        drawVectorCheckbox(doc, data.cell.x + 2.2, data.cell.y + 2.1, 3.2, checked);
      }
    }
  });

  curY = getLastY(doc, curY + 34);

  // Pelaksanaan Asesmen + Pernyataan Kerahasiaan
  autoTable(doc, {
    startY: curY,
    margin: { left: leftM, right: rightM },
    tableWidth: contentW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.3,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.28,
      fillColor: [255, 255, 255],
      cellPadding: 2,
      overflow: 'linebreak'
    },
    columnStyles: {
      0: { cellWidth: 46 },
      1: { cellWidth: 32 },
      2: { cellWidth: 5, halign: 'center' },
      3: { cellWidth: 87 }
    },
    body: [
      [
        {
          content: 'Pelaksanaan asesmen disepakati pada:',
          rowSpan: 3,
          styles: { valign: 'top' }
        },
        { content: 'Hari / Tanggal', styles: { valign: 'middle' } },
        { content: ':', styles: { halign: 'center', valign: 'middle' } },
        { content: sanitizePdfText(ak01.hariTanggal), styles: { valign: 'middle' } }
      ],
      [
        { content: 'Waktu', styles: { valign: 'middle' } },
        { content: ':', styles: { halign: 'center', valign: 'middle' } },
        { content: sanitizePdfText(ak01.waktu), styles: { valign: 'middle' } }
      ],
      [
        { content: 'TUK', styles: { valign: 'middle' } },
        { content: ':', styles: { halign: 'center', valign: 'middle' } },
        { content: sanitizePdfText(ak01.tempatTUK || ak01.namaTuk), styles: { valign: 'middle' } }
      ],
      [
        {
          content:
            'Asesi :\nBahwa saya telah mendapatkan penjelasan terkait hak dan prosedur banding asesmen dari Asesor.',
          colSpan: 4,
          styles: { valign: 'top' }
        }
      ],
      [
        {
          content:
            'Asesor :\nMenyatakan tidak akan membuka hasil pekerjaan yang saya peroleh karena penugasan saya sebagai Asesor dalam pekerjaan Asesmen kepada siapapun atau organisasi apapun selain kepada pihak yang berwenang sehubungan dengan kewajiban saya sebagai Asesor yang ditugaskan oleh LSP.',
          colSpan: 4,
          styles: { valign: 'top' }
        }
      ],
      [
        {
          content:
            'Asesi :\nSaya setuju mengikuti asesmen dengan pemahaman bahwa informasi yang dikumpulkan hanya digunakan untuk pengembangan profesional dan hanya dapat diakses oleh orang tertentu saja.',
          colSpan: 4,
          styles: { valign: 'top' }
        }
      ]
    ]
  });

  curY = getLastY(doc, curY + 60);

  // Tanda Tangan Asesi & Asesor Table
  const asesiSigPng = await rasterizeDataUrlToPng(ak01.tandaTanganAsesi);
  const asesorSigPng = await rasterizeDataUrlToPng(ak01.tandaTanganAsesor);

  autoTable(doc, {
    startY: curY,
    margin: { left: leftM, right: rightM },
    tableWidth: contentW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.3,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.28,
      fillColor: [255, 255, 255],
      cellPadding: 2.5,
      overflow: 'linebreak'
    },
    columnStyles: {
      0: { cellWidth: 85 },
      1: { cellWidth: 85 }
    },
    body: [
      [
        {
          content: `Tanda tangan Asesi :\n\n\n\nNama: ${sanitizePdfText(ak01.namaAsesi)}\nTanggal : ${sanitizePdfText(ak01.tanggalTandaTanganAsesi || '-')}`,
          styles: { minCellHeight: 34, valign: 'top' }
        },
        {
          content: `Tanda tangan Asesor :\n\n\n\nNama: ${sanitizePdfText(ak01.namaAsesor)}\nTanggal : ${sanitizePdfText(ak01.tanggalTandaTanganAsesor || '-')}`,
          styles: { minCellHeight: 34, valign: 'top' }
        }
      ]
    ],
    didDrawCell: (data) => {
      if (data.section !== 'body') return;
      if (data.column.index === 0 && asesiSigPng) {
        try {
          doc.addImage(asesiSigPng, 'PNG', data.cell.x + 16, data.cell.y + 7.5, 42, 13);
        } catch {
          // ignore signature raster error
        }
      }
      if (data.column.index === 1 && asesorSigPng) {
        try {
          doc.addImage(asesorSigPng, 'PNG', data.cell.x + 16, data.cell.y + 7.5, 42, 13);
        } catch {
          // ignore signature raster error
        }
      }
    }
  });
};

export const exportAk01ArchivePdf = async (
  records: AK01ExportRecord[]
): Promise<string> => {
  if (records.length === 0) {
    throw new Error('Tidak ada data FR.AK.01 untuk diekspor.');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  }) as JsPDFWithAutoTable;

  const filename = buildAk01ArchiveFilename(records);

  for (let idx = 0; idx < records.length; idx += 1) {
    await renderFrAk01Page(doc, records[idx], idx > 0);
  }

  doc.save(filename);
  return filename;
};
