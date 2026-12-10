import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AK02DecisionData } from '../types';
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

export const buildAk02PdfFilename = (records: AK02DecisionData[]): string => {
  const today = new Date().toISOString().slice(0, 10);
  if (records.length === 1) {
    return `Arsip_FR_AK02_Keputusan_${today}_${sanitizePdfNamePart(records[0].asesiName || 'Asesi')}.pdf`;
  }
  return `Arsip_FR_AK02_Keputusan_${today}_Rekap_${records.length}_Asesi.pdf`;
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
    doc.line(x + 0.6, y + size * 0.55, x + size * 0.42, y + size - 0.6);
    doc.line(x + size * 0.42, y + size - 0.6, x + size - 0.5, y + 0.6);
  }
};

const renderSingleAk02Page = async (
  doc: JsPDFWithAutoTable,
  record: AK02DecisionData
): Promise<void> => {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const contentWidth = pageWidth - marginX * 2;
  const lineColor: [number, number, number] = [30, 41, 59];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  doc.text('FR.AK.02. REKAMAN ASESMEN KOMPETENSI & KEPUTUSAN ASESMEN', marginX, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Lembaga Sertifikasi Profesi (LSP) Universitas Indraprasta PGRI - Perangkat Asesmen Resmi BNSP',
    marginX,
    20
  );

  // Header metadata table
  autoTable(doc, {
    startY: 23,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.1,
      cellPadding: 1.9,
      textColor: [15, 23, 42],
      lineColor,
      lineWidth: 0.25,
      overflow: 'linebreak'
    },
    columnStyles: {
      0: { cellWidth: 36, fontStyle: 'bold', fillColor: [241, 245, 249] },
      1: { cellWidth: contentWidth / 2 - 36 },
      2: { cellWidth: 34, fontStyle: 'bold', fillColor: [241, 245, 249] },
      3: { cellWidth: contentWidth / 2 - 34 }
    },
    body: [
      [
        'Skema Sertifikasi',
        sanitizePdfText(`${record.kodeSkema ? `[${record.kodeSkema}] ` : ''}${record.namaSkema}`),
        'TUK',
        sanitizePdfText(record.tuk || '-')
      ],
      [
        'Nama Asesi',
        sanitizePdfText(record.asesiName),
        'Tanggal Asesmen',
        sanitizePdfText(record.tanggalAsesmen || '-')
      ],
      [
        'Nama Asesor',
        sanitizePdfText(
          `${record.asesorName}${record.asesorNoReg ? ` (${record.asesorNoReg})` : ''}`
        ),
        'Tanggal Keputusan',
        sanitizePdfText(record.tanggalKeputusan || '-')
      ],
      [
        'Jadwal Uji',
        sanitizePdfText(`${record.kodeJadwal ? `[${record.kodeJadwal}] ` : ''}${record.namaJadwal || record.jadwalId}`),
        'Status Dokumen',
        sanitizePdfText(record.status)
      ]
    ]
  });

  // Instruction banner
  let y = getLastY(doc, 54) + 3;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.6);
  doc.setTextColor(51, 65, 85);
  doc.text(
    'Beri tanda centang (v) pada kolom bukti yang relevan untuk setiap unit kompetensi dan tetapkan Keputusan (K / BK).',
    marginX,
    y
  );

  // Unit & Evidence Matrix Table
  const unitRows = record.unitDecisions.map((unit, idx) => [
    String(idx + 1),
    sanitizePdfText(`${unit.kodeUnit}\n${unit.judulUnit}`),
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    unit.keputusanUnit === 'K' ? 'K' : unit.keputusanUnit === 'BK' ? 'BK' : '-'
  ]);

  autoTable(doc, {
    startY: y + 2,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.4,
      cellPadding: 1.6,
      textColor: [15, 23, 42],
      lineColor,
      lineWidth: 0.22,
      valign: 'middle',
      overflow: 'linebreak'
    },
    headStyles: {
      fillColor: [226, 232, 240],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 7
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 64 },
      2: { cellWidth: 14, halign: 'center' },
      3: { cellWidth: 14, halign: 'center' },
      4: { cellWidth: 14, halign: 'center' },
      5: { cellWidth: 14, halign: 'center' },
      6: { cellWidth: 14, halign: 'center' },
      7: { cellWidth: 14, halign: 'center' },
      8: { cellWidth: 14, halign: 'center' },
      9: { cellWidth: contentWidth - 170, halign: 'center', fontStyle: 'bold' }
    },
    head: [
      [
        'No',
        'Unit Kompetensi',
        'Obs.\nDemo',
        'Porto-\nfolio',
        'Pihak\nKe-3',
        'Tanya\nLisan',
        'Tes\nTulis',
        'Proyek\nKerja',
        'Lain-\nnya',
        'K/BK'
      ]
    ],
    body: unitRows,
    didDrawCell: (data) => {
      if (data.section === 'body' && data.column.index >= 2 && data.column.index <= 8) {
        const unit = record.unitDecisions[data.row.index];
        if (!unit) return;
        const checkedMap = [
          unit.buktiObservasi,
          unit.buktiPortofolio,
          unit.buktiPihakKetiga,
          unit.buktiPertanyaanLisan,
          unit.buktiPertanyaanTertulis,
          unit.buktiProyekKerja,
          unit.buktiLainnya
        ];
        const checked = Boolean(checkedMap[data.column.index - 2]);
        const boxSize = 3.2;
        const bx = data.cell.x + (data.cell.width - boxSize) / 2;
        const by = data.cell.y + (data.cell.height - boxSize) / 2;
        drawVectorCheckbox(doc, bx, by, boxSize, checked);
      }
    }
  });

  // Final Recommendation & Rationale Box
  y = getLastY(doc, 130) + 4;
  if (y > 225) {
    doc.addPage();
    y = 18;
  }

  const rekomText =
    record.keputusan === 'Kompeten'
      ? '[X] KOMPETEN (K)    [ ] BELUM KOMPETEN (BK)'
      : record.keputusan === 'Belum Kompeten'
        ? '[ ] KOMPETEN (K)    [X] BELUM KOMPETEN (BK)'
        : '[ ] KOMPETEN (K)    [ ] BELUM KOMPETEN (BK)  (Belum Diputuskan)';

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.1,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
      lineColor,
      lineWidth: 0.25,
      overflow: 'linebreak'
    },
    columnStyles: {
      0: { cellWidth: 46, fontStyle: 'bold', fillColor: [241, 245, 249] },
      1: { cellWidth: contentWidth - 46 }
    },
    body: [
      ['Keputusan Akhir Asesmen', rekomText],
      [
        'Pertimbangan Profesional Asesor',
        sanitizePdfText(record.catatanPertimbanganAsesor || '-')
      ],
      [
        'Saran Tindak Lanjut',
        sanitizePdfText(record.tindakLanjut || '-')
      ],
      [
        'Identifikasi Kesenjangan Kompetensi',
        sanitizePdfText(record.identifikasiKesenjangan || '-')
      ],
      [
        'Umpan Balik / Catatan Asesi',
        sanitizePdfText(record.umpanBalikAsesi || '-')
      ]
    ]
  });

  // Signatures block
  y = getLastY(doc, 190) + 4;
  if (y > 240) {
    doc.addPage();
    y = 18;
  }

  const asesiSigPng = await rasterizeDataUrlToPng(record.tandaTanganAsesi);
  const asesorSigPng = await rasterizeDataUrlToPng(record.tandaTanganAsesor);

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.1,
      cellPadding: 2.4,
      textColor: [15, 23, 42],
      lineColor,
      lineWidth: 0.25
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      halign: 'center'
    },
    columnStyles: {
      0: { cellWidth: contentWidth / 2 },
      1: { cellWidth: contentWidth / 2 }
    },
    head: [['Asesor Kompetensi (Pengambil Keputusan)', 'Asesi (Penerima Keputusan)']],
    body: [
      [
        sanitizePdfText(
          `Nama: ${record.asesorName}\nNo. Reg: ${record.asesorNoReg || '-'}\nTanggal: ${record.tanggalTandaTanganAsesor || record.tanggalKeputusan || '-'}\n\n\n\n(Tanda Tangan Digital Asesor)`
        ),
        sanitizePdfText(
          `Nama: ${record.asesiName}\nStatus Penerimaan: ${record.pernyataanAsesiDiterima ? 'Diterima & Dipahami' : 'Menunggu Konfirmasi'}\nTanggal: ${record.tanggalTandaTanganAsesi || '-'}\n\n\n\n(Tanda Tangan Digital Asesi)`
        )
      ]
    ],
    didDrawCell: (data) => {
      if (data.section === 'body' && data.column.index === 0 && asesorSigPng) {
        try {
          doc.addImage(asesorSigPng, 'PNG', data.cell.x + 18, data.cell.y + 13, 38, 13);
        } catch {
          // ignore invalid image
        }
      }
      if (data.section === 'body' && data.column.index === 1 && asesiSigPng) {
        try {
          doc.addImage(asesiSigPng, 'PNG', data.cell.x + 18, data.cell.y + 13, 38, 13);
        } catch {
          // ignore invalid image
        }
      }
    }
  });
};

export const exportAk02Pdf = async (
  records: AK02DecisionData[]
): Promise<string> => {
  if (!records.length) {
    throw new Error('Tidak ada data keputusan asesmen FR.AK.02 untuk diekspor.');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  }) as JsPDFWithAutoTable;

  for (let i = 0; i < records.length; i += 1) {
    if (i > 0) doc.addPage();
    await renderSingleAk02Page(doc, records[i]);
  }

  const filename = buildAk02PdfFilename(records);
  doc.save(filename);
  return filename;
};
