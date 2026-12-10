import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { IA02TaskData } from '../types';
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

export const buildIa02PdfFilename = (task: IA02TaskData): string => {
  const today = new Date().toISOString().slice(0, 10);
  const name = sanitizePdfNamePart(task.asesiName || 'Asesi');
  return `Arsip_FR_IA02_${today}_${name}.pdf`;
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

export const exportIa02Pdf = async (task: IA02TaskData): Promise<void> => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  }) as JsPDFWithAutoTable;

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const lineColor: [number, number, number] = [30, 41, 59];

  // Header LSP UNINDRA & Kode Formulir BNSP
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('FR.IA.02. TUGAS PRAKTIK DEMONSTRASI', marginX, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Lembaga Sertifikasi Profesi (LSP) Universitas Indraprasta PGRI - Perangkat Asesmen Resmi BNSP', marginX, 21);

  // Tabel Identitas Skema, Master MUK, Asesi, dan Asesor
  autoTable(doc, {
    startY: 25,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.2,
      lineColor,
      lineWidth: 0.2,
      textColor: [15, 23, 42],
      overflow: 'linebreak'
    },
    body: [
      [
        { content: 'Skema Sertifikasi\n(KKNI/Okupasi/Klaster)', rowSpan: 2, styles: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 42 } },
        { content: 'Judul', styles: { fontStyle: 'bold', cellWidth: 24 } },
        { content: `: ${sanitizePdfText(task.namaSkema)}`, colSpan: 3 }
      ],
      [
        { content: 'Nomor', styles: { fontStyle: 'bold' } },
        { content: `: ${sanitizePdfText(task.kodeSkema || '-')}`, colSpan: 3 }
      ],
      [
        { content: 'Referensi Master MUK', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: `${sanitizePdfText(task.kodeMuk || '-')} (${sanitizePdfText(task.kodeInstrumen || 'FR.IA.02')})`, colSpan: 4 }
      ],
      [
        { content: 'TUK', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: sanitizePdfText(task.tuk || 'Sewaktu / Tempat Kerja'), colSpan: 2 },
        { content: 'Durasi', styles: { fontStyle: 'bold', cellWidth: 22 } },
        { content: `${task.durasiMenit || 90} Menit`, styles: { cellWidth: 28 } }
      ],
      [
        { content: 'Nama Asesor', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: sanitizePdfText(task.asesorName), colSpan: 2 },
        { content: 'Tanggal', styles: { fontStyle: 'bold' } },
        { content: sanitizePdfText(task.tanggalAsesmen || '-') }
      ],
      [
        { content: 'Nama Asesi', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: sanitizePdfText(task.asesiName), colSpan: 2 },
        { content: 'Status', styles: { fontStyle: 'bold' } },
        { content: sanitizePdfText(task.status) }
      ]
    ]
  });

  // Bagian A: Petunjuk & Skenario Tugas Praktik Demonstrasi
  let cursorY = getLastY(doc, 72) + 5;
  const perlengkapanText =
    task.perlengkapanList.length > 0
      ? task.perlengkapanList.map((p, i) => `${i + 1}. ${sanitizePdfText(p)}`).join('\n')
      : '-';

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.5,
      lineColor,
      lineWidth: 0.2,
      textColor: [15, 23, 42],
      overflow: 'linebreak'
    },
    head: [
      [
        {
          content: `A. INSTRUKSI TUGAS PRAKTIK DEMONSTRASI: ${sanitizePdfText(task.judulTugas).toUpperCase()}`,
          colSpan: 2,
          styles: { fillColor: [226, 232, 240], fontStyle: 'bold', textColor: [15, 23, 42] }
        }
      ]
    ],
    body: [
      [
        { content: 'Petunjuk Umum', styles: { fontStyle: 'bold', cellWidth: 42, fillColor: [248, 250, 252] } },
        { content: sanitizePdfText(task.petunjukUmum || '-') }
      ],
      [
        { content: 'Skenario / Langkah Kerja', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        { content: sanitizePdfText(task.skenarioTugas || '-') }
      ],
      [
        { content: 'Alat, Bahan & Perlengkapan', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        { content: perlengkapanText }
      ]
    ]
  });

  // Bagian B: Daftar Unit Kompetensi, Elemen, KUK (Master MUK) & Hasil Observasi Berbasis Bukti
  cursorY = getLastY(doc, cursorY + 35) + 5;

  const kukRows =
    task.unitKukItems.length > 0
      ? task.unitKukItems.map((item, idx) => [
          String(idx + 1),
          `${sanitizePdfText(item.kodeUnit)}\n${sanitizePdfText(item.judulUnit)}`,
          `${sanitizePdfText(item.kodeKuk)} - ${sanitizePdfText(item.deskripsiKuk)}`,
          sanitizePdfText(item.buktiTeramati || item.buktiTarget || '-'),
          item.penilaian === 'K' ? 'K' : item.penilaian === 'BK' ? 'BK' : '-',
          sanitizePdfText(item.catatanObservasi || '-')
        ])
      : [['1', '-', 'Belum ada KUK Master MUK dipilih', '-', '-', '-']];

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
          content: 'B. UNIT KOMPETENSI, KUK (MASTER MUK) & CATATAN OBSERVASI BERBASIS BUKTI',
          colSpan: 6,
          styles: { fillColor: [226, 232, 240], fontStyle: 'bold', textColor: [15, 23, 42] }
        }
      ],
      [
        { content: 'No', styles: { halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 8 } },
        { content: 'Unit Kompetensi', styles: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 36 } },
        { content: 'Kriteria Unjuk Kerja (KUK)', styles: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 54 } },
        { content: 'Bukti Kompetensi Teramati', styles: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 38 } },
        { content: 'K / BK', styles: { halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 14 } },
        { content: 'Catatan Observasi', styles: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 32 } }
      ]
    ],
    body: kukRows,
    columnStyles: {
      0: { halign: 'center' },
      4: { halign: 'center', fontStyle: 'bold' }
    }
  });

  // Bagian C: Pelaksanaan & Bukti Kompetensi Asesi + Keputusan Asesor
  cursorY = getLastY(doc, cursorY + 40) + 5;
  const buktiLines =
    task.buktiKompetensiList.length > 0
      ? task.buktiKompetensiList
          .map(
            (b, i) =>
              `${i + 1}. [${sanitizePdfText(b.jenisBukti)}] ${sanitizePdfText(b.judulBukti)} -> ${sanitizePdfText(b.tautanAtauBerkas || '-')}${b.keterangan ? ` (${sanitizePdfText(b.keterangan)})` : ''}`
          )
          .join('\n')
      : 'Belum ada bukti kompetensi yang diunggah Asesi.';

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: 2.3,
      lineColor,
      lineWidth: 0.2,
      textColor: [15, 23, 42],
      overflow: 'linebreak'
    },
    head: [
      [
        {
          content: 'C. REKAMAN PELAKSANAAN ASESI & REKOMENDASI ASESOR',
          colSpan: 2,
          styles: { fillColor: [226, 232, 240], fontStyle: 'bold', textColor: [15, 23, 42] }
        }
      ]
    ],
    body: [
      [
        { content: 'Catatan Pelaksanaan Asesi', styles: { fontStyle: 'bold', cellWidth: 46, fillColor: [248, 250, 252] } },
        {
          content: `${sanitizePdfText(task.pelaksanaanCatatan || '-')}\nWaktu Pelaksanaan: ${sanitizePdfText(task.tanggalPelaksanaanAsesi || '-')} (${sanitizePdfText(task.waktuMulaiAsesi || '--:--')} - ${sanitizePdfText(task.waktuSelesaiAsesi || '--:--')})`
        }
      ],
      [
        { content: 'Daftar Bukti Kompetensi Asesi', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        { content: buktiLines }
      ],
      [
        { content: 'Rekomendasi Hasil Demonstrasi', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        {
          content: `${sanitizePdfText(task.rekomendasi)} (${task.kompetenCount} K / ${task.belumKompetenCount} BK dari ${task.totalKuk} KUK)`
        }
      ],
      [
        { content: 'Umpan Balik Asesor', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        { content: sanitizePdfText(task.umpanBalikAsesor || '-') }
      ]
    ]
  });

  // Bagian D: Tanda Tangan Asesi & Asesor
  const sigStartY = getLastY(doc, cursorY + 40) + 5;
  const pageHeight = doc.internal.pageSize.getHeight();
  let finalSigY = sigStartY;
  if (finalSigY + 42 > pageHeight - 12) {
    doc.addPage();
    finalSigY = 18;
  }

  const [asesiPng, asesorPng] = await Promise.all([
    rasterizeDataUrlToPng(task.tandaTanganAsesi),
    rasterizeDataUrlToPng(task.tandaTanganAsesor)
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
        { content: 'Asesi', styles: { halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: contentWidth / 2 } },
        { content: 'Asesor Kompetensi', styles: { halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: contentWidth / 2 } }
      ]
    ],
    body: [
      [
        {
          content: `\n\n\n\nNama: ${sanitizePdfText(task.asesiName)}\nTanggal: ${sanitizePdfText(task.tanggalPelaksanaanAsesi || '-')}`,
          styles: { minCellHeight: 28 }
        },
        {
          content: `\n\n\n\nNama: ${sanitizePdfText(task.asesorName)}\nTanggal: ${sanitizePdfText(task.tanggalObservasiAsesor || task.tanggalAsesmen || '-')}`,
          styles: { minCellHeight: 28 }
        }
      ]
    ],
    didDrawCell: (hookData) => {
      if (hookData.section === 'body') {
        const png = hookData.column.index === 0 ? asesiPng : asesorPng;
        if (png) {
          try {
            doc.addImage(
              png,
              'PNG',
              hookData.cell.x + 8,
              hookData.cell.y + 2,
              32,
              13
            );
          } catch {
            // ignore image draw errors
          }
        }
      }
    }
  });

  doc.save(buildIa02PdfFilename(task));
};
