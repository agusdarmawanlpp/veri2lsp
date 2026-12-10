import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { IA03AssessmentData } from '../types';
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

export const buildIa03PdfFilename = (record: IA03AssessmentData): string => {
  const today = new Date().toISOString().slice(0, 10);
  const name = sanitizePdfNamePart(record.asesiName || 'Asesi');
  const unit = sanitizePdfNamePart(record.kodeUnit || 'Unit');
  return `Arsip_FR_IA03_${today}_${name}_${unit}.pdf`;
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

export const exportIa03Pdf = async (record: IA03AssessmentData): Promise<void> => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  }) as JsPDFWithAutoTable;

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const lineColor: [number, number, number] = [30, 41, 59];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('FR.IA.03. PERTANYAAN UNTUK MENDUKUNG OBSERVASI', marginX, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Lembaga Sertifikasi Profesi (LSP) Universitas Indraprasta PGRI - Perangkat Asesmen Resmi BNSP',
    marginX,
    21
  );

  // Identitas Skema, Jadwal, Unit Kompetensi (Master MUK), Asesi, dan Asesor
  autoTable(doc, {
    startY: 25,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.4,
      cellPadding: 2.2,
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
        { content: 'Judul', styles: { fontStyle: 'bold', cellWidth: 22 } },
        { content: `: ${sanitizePdfText(record.namaSkema)}`, colSpan: 3 }
      ],
      [
        { content: 'Nomor', styles: { fontStyle: 'bold' } },
        { content: `: ${sanitizePdfText(record.kodeSkema || '-')}`, colSpan: 3 }
      ],
      [
        { content: 'Jadwal & TUK', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        {
          content: `${sanitizePdfText(record.kodeJadwal || '-')} - ${sanitizePdfText(
            record.namaJadwal || '-'
          )} (${sanitizePdfText(record.tuk || '-')})`,
          colSpan: 4
        }
      ],
      [
        { content: 'Unit Kompetensi\n(Master MUK)', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        {
          content: `${sanitizePdfText(record.kodeUnit)} - ${sanitizePdfText(record.judulUnit)}`,
          colSpan: 4
        }
      ],
      [
        { content: 'Nama Asesor', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: sanitizePdfText(record.asesorName), colSpan: 2 },
        { content: 'Tanggal', styles: { fontStyle: 'bold', cellWidth: 22 } },
        { content: sanitizePdfText(record.tanggalTanyaJawab || record.tanggalJadwal || '-'), styles: { cellWidth: 30 } }
      ],
      [
        { content: 'Nama Asesi', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: sanitizePdfText(record.asesiName), colSpan: 2 },
        { content: 'Master MUK', styles: { fontStyle: 'bold' } },
        { content: sanitizePdfText(record.kodeMuk || 'FR.IA.03') }
      ]
    ]
  });

  // Tabel Pertanyaan Pendukung, Tanggapan Asesi, Pencapaian K/BK & Catatan Asesor
  let cursorY = getLastY(doc, 76) + 5;
  const rows =
    record.pertanyaanItems.length > 0
      ? record.pertanyaanItems.map((item, idx) => [
          String(idx + 1),
          `${sanitizePdfText(item.kodeKuk)}\n${sanitizePdfText(item.deskripsiKuk)}`,
          `Pertanyaan:\n${sanitizePdfText(item.pertanyaan)}${
            item.kunciJawaban ? `\n(Acuan: ${sanitizePdfText(item.kunciJawaban)})` : ''
          }`,
          sanitizePdfText(item.tanggapanAsesi || '-'),
          item.penilaian === 'K' ? 'K' : item.penilaian === 'BK' ? 'BK' : '-',
          sanitizePdfText(item.catatanAsesor || '-')
        ])
      : [['1', '-', 'Belum ada pertanyaan pendukung tercatat', '-', '-', '-']];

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
          content: 'DAFTAR PERTANYAAN PENDUKUNG OBSERVASI, TANGGAPAN ASESI & PENILAIAN',
          colSpan: 6,
          styles: { fillColor: [226, 232, 240], fontStyle: 'bold', textColor: [15, 23, 42] }
        }
      ],
      [
        { content: 'No', styles: { halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 8 } },
        { content: 'KUK (MUK)', styles: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 32 } },
        { content: 'Pertanyaan Pendukung', styles: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 50 } },
        { content: 'Tanggapan / Jawaban Asesi', styles: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 48 } },
        { content: 'K/BK', styles: { halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 12 } },
        { content: 'Catatan Asesor', styles: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 32 } }
      ]
    ],
    body: rows,
    columnStyles: {
      0: { halign: 'center' },
      4: { halign: 'center', fontStyle: 'bold' }
    }
  });

  // Ringkasan Penilaian, Umpan Balik & Rekomendasi
  cursorY = getLastY(doc, cursorY + 38) + 5;
  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.3,
      cellPadding: 2.3,
      lineColor,
      lineWidth: 0.2,
      textColor: [15, 23, 42],
      overflow: 'linebreak'
    },
    body: [
      [
        { content: 'Rekomendasi Unit Kompetensi', styles: { fontStyle: 'bold', cellWidth: 50, fillColor: [248, 250, 252] } },
        {
          content: `${sanitizePdfText(record.rekomendasi)} (${record.kompetenCount} K / ${record.belumKompetenCount} BK dari ${record.totalPertanyaan} Pertanyaan)`
        }
      ],
      [
        { content: 'Catatan Umum Asesor', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        { content: sanitizePdfText(record.catatanUmumAsesor || '-') }
      ],
      [
        { content: 'Umpan Balik untuk Asesi', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        { content: sanitizePdfText(record.umpanBalik || '-') }
      ]
    ]
  });

  // Tanda Tangan Asesi & Asesor
  const sigStartY = getLastY(doc, cursorY + 30) + 5;
  const pageHeight = doc.internal.pageSize.getHeight();
  let finalSigY = sigStartY;
  if (finalSigY + 42 > pageHeight - 12) {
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
      fontSize: 8.5,
      cellPadding: 2.5,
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
          content: 'Tanda Tangan Asesor Kompetensi',
          styles: { halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: contentWidth / 2 }
        }
      ]
    ],
    body: [
      [
        {
          content: `\n\n\n\nNama: ${sanitizePdfText(record.asesiName)}\nTanggal: ${sanitizePdfText(
            record.tanggalTanyaJawab || '-'
          )}`,
          styles: { minCellHeight: 28 }
        },
        {
          content: `\n\n\n\nNama: ${sanitizePdfText(record.asesorName)}\nTanggal: ${sanitizePdfText(
            record.tanggalTanyaJawab || '-'
          )}`,
          styles: { minCellHeight: 28 }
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

  doc.save(buildIa03PdfFilename(record));
};
