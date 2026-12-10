import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { APL01Data, MAPA01Data, SkemaSertifikasi } from '../types';
import { sanitizePdfNamePart } from './apl01PdfExport';

type JsPDFWithAutoTable = jsPDF & {
  lastAutoTable?: {
    finalY: number;
  };
};

export interface MAPA01ExportRecord {
  apl01?: APL01Data;
  mapa01: MAPA01Data;
}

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

export const buildMapa01ArchiveFilename = (records: MAPA01ExportRecord[]): string => {
  const today = new Date().toISOString().slice(0, 10);
  if (records.length === 0) {
    return `Arsip_FR_MAPA01_${today}_kosong.pdf`;
  }
  if (records.length === 1) {
    const name = records[0].mapa01.asesiName || records[0].apl01?.namaLengkap || 'Asesi';
    return `Arsip_FR_MAPA01_${today}_${sanitizePdfNamePart(name)}.pdf`;
  }
  const firstName = records[0].mapa01.asesiName || records[0].apl01?.namaLengkap || 'Asesi';
  return `Arsip_FR_MAPA01_${today}_${sanitizePdfNamePart(firstName)}_dkk_${records.length}_asesi.pdf`;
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

const drawRatingFaces = (doc: jsPDF, startX: number, centerY: number) => {
  const r = 1.25;
  const moods: Array<'happy' | 'neutral' | 'sad'> = ['happy', 'neutral', 'sad'];
  moods.forEach((mood, idx) => {
    const cx = startX + idx * 3.6;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.22);
    doc.circle(cx, centerY, r);
    doc.setFillColor(0, 0, 0);
    doc.circle(cx - 0.42, centerY - 0.35, 0.16, 'F');
    doc.circle(cx + 0.42, centerY - 0.35, 0.16, 'F');
    if (mood === 'happy') {
      doc.line(cx - 0.48, centerY + 0.25, cx, centerY + 0.52);
      doc.line(cx, centerY + 0.52, cx + 0.48, centerY + 0.25);
    } else if (mood === 'neutral') {
      doc.line(cx - 0.45, centerY + 0.35, cx + 0.45, centerY + 0.35);
    } else {
      doc.line(cx - 0.45, centerY + 0.5, cx, centerY + 0.22);
      doc.line(cx, centerY + 0.22, cx + 0.45, centerY + 0.5);
    }
  });
};

const checkPageBreak = (doc: jsPDF, currentY: number, neededHeight: number): number => {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + neededHeight > pageHeight - 16) {
    doc.addPage();
    return 18;
  }
  return currentY;
};

interface CheckboxCellMeta {
  col: number;
  checked: boolean;
  facesAfterText?: string;
}

const renderFrMapa01Pages = (
  doc: JsPDFWithAutoTable,
  record: MAPA01ExportRecord,
  skemaList: SkemaSertifikasi[],
  addPageBeforeStart: boolean
): void => {
  if (addPageBeforeStart) {
    doc.addPage();
  }

  const { apl01, mapa01 } = record;
  const matchedSkema =
    skemaList.find((s) => s.id === (mapa01.skemaId || apl01?.skemaId)) ||
    skemaList.find(
      (s) =>
        s.namaSkema.toLowerCase() === (mapa01.skemaName || apl01?.namaSkema || '').toLowerCase()
    ) ||
    skemaList[0];

  const units = matchedSkema?.unitKompetensiList || [];
  const skemaJudul = sanitizePdfText(
    mapa01.skemaName || matchedSkema?.namaSkema || apl01?.namaSkema || '-'
  );
  const skemaNomor = sanitizePdfText(mapa01.kodeSkema || matchedSkema?.kodeSkema || '');

  const leftM = 20;
  const rightM = 20;
  const contentW = 170; // 210 - 20 - 20

  let curY = 20;
  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(0, 0, 0);

  // Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('FR.MAPA.01- MERENCANAKAN AKTIVITAS DAN PROSES ASESMEN', leftM, curY);

  curY += 4.5;

  // Skema Sertifikasi Header Box
  autoTable(doc, {
    startY: curY,
    margin: { left: leftM, right: rightM },
    tableWidth: contentW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.8,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.32,
      fillColor: [255, 255, 255],
      cellPadding: 1.9,
      overflow: 'linebreak'
    },
    columnStyles: {
      0: { cellWidth: 44 },
      1: { cellWidth: 16 },
      2: { cellWidth: 5, halign: 'center' },
      3: { cellWidth: 105 }
    },
    body: [
      [
        {
          content: 'Skema Sertifikasi\n(KKNI/Okupasi/Klaster)',
          rowSpan: 2,
          styles: { valign: 'middle' }
        },
        { content: 'Judul', styles: { valign: 'middle' } },
        { content: ':', styles: { halign: 'center', valign: 'middle' } },
        { content: skemaJudul, styles: { fontStyle: 'bold', valign: 'middle' } }
      ],
      [
        { content: 'Nomor', styles: { valign: 'middle' } },
        { content: ':', styles: { halign: 'center', valign: 'middle' } },
        { content: skemaNomor, styles: { valign: 'middle' } }
      ]
    ]
  });

  const boxTop = curY;
  const boxBottom = getLastY(doc, curY + 14);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.55);
  doc.rect(leftM, boxTop, contentW, boxBottom - boxTop);

  curY = boxBottom + 4.5;

  // =========================================================================
  // BAGIAN 1. MENENTUKAN PENDEKATAN ASESMEN
  // =========================================================================
  const pendekatanLower = (mapa01.pendekatanAsesmen || '').toLowerCase();
  const isAsesiOpt1 =
    pendekatanLower.includes('pelatihan') ||
    pendekatanLower.includes('pendidikan') ||
    !pendekatanLower.includes('berpengalaman');
  const isAsesiOpt2 = pendekatanLower.includes('belum berbasiskompetensi');
  const isAsesiOpt3 =
    pendekatanLower.includes('pekerja berpengalaman') && !pendekatanLower.includes('belum');
  const isAsesiOpt4 =
    pendekatanLower.includes('pekerja berpengalaman') && pendekatanLower.includes('belum');
  const isAsesiOpt5 =
    pendekatanLower.includes('mandiri') || pendekatanLower.includes('otodidak');

  const tujuanLower = (mapa01.tujuanAsesmen || apl01?.tujuanAsesmen || 'Sertifikasi').toLowerCase();
  const isTujuanSert =
    tujuanLower.includes('sertifikasi') || (!tujuanLower.includes('pkt') && !tujuanLower.includes('rpl') && !tujuanLower.includes('lain'));
  const isTujuanPkt = tujuanLower.includes('pkt') || tujuanLower.includes('terkini');
  const isTujuanRpl = tujuanLower.includes('rpl') || tujuanLower.includes('lampau');
  const isTujuanLain = tujuanLower.includes('lain');

  const isTempatNyata = mapa01.lingkunganAsesmen === 'Tempat kerja nyata';
  const isTempatSimulasi = !isTempatNyata;
  const isPeluangTerbatas = mapa01.peluangBukti === 'Terbatas';
  const isPeluangTersedia = !isPeluangTerbatas;

  const hubungan = mapa01.hubunganStandar || ['Bukti untuk mendukung asesmen'];
  const pelaksana = mapa01.pelaksanaAsesmen || ['Lembaga Sertifikasi UNINDRA'];
  const konfirmasi = mapa01.konfirmasiRelevan || ['Manajer sertifikasi LSP'];
  const standar = mapa01.standarIndustri || ['Standar Kompetensi'];

  const sec1Meta: Record<number, CheckboxCellMeta[]> = {};
  const addMeta = (rowIdx: number, items: CheckboxCellMeta[]) => {
    sec1Meta[rowIdx] = items;
  };

  const sec1Body: any[] = [
    [
      { content: '1.', styles: { fontStyle: 'bold', cellPadding: 1.8 } },
      {
        content: 'Menentukan Pendekatan Asesmen',
        colSpan: 4,
        styles: { fontStyle: 'bold', cellPadding: 1.8 }
      }
    ],
    // 1.1 Asesi (5 rows)
    [
      { content: '1.1.', rowSpan: 19, styles: { valign: 'top' } },
      { content: 'Asesi', rowSpan: 5, styles: { valign: 'top' } },
      {
        content:
          'Hasil pelatihan dan / atau pendidikan, dimana Kurikulum dan fasilitaspraktek mampu telusur terhadap standar kompetensi',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content:
          'Hasil pelatihan dan / atau pendidikan, dimana kurikulum belum berbasiskompetensi.',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content:
          'Pekerja berpengalaman, dimana berasal dari industri/tempat kerja yangdalamoperasionalnya mampu telusur dengan standar kompetensi',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content:
          'Pekerja berpengalaman, dimana berasal dari industri/tempat kerja yangdalamoperasionalnya belum berbasis kompetensi.',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content: 'Pelatihan / belajar mandiri atau otodidak.',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    // Tujuan Asesmen (4 rows)
    [
      { content: 'Tujuan Asesmen', rowSpan: 4, styles: { valign: 'top' } },
      {
        content: 'Sertifikasi',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content: 'Pengakuan Kompetensi Terkini (PKT)',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content: 'Rekognisi Pembelajaran Lampau (RPL)',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content: 'Lainnya',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    // Konteks Asesmen (8 rows: Lingkungan 1, Peluang 1, Hubungan 3, Siapa 3)
    [
      { content: 'Konteks Asesmen:', rowSpan: 8, styles: { valign: 'top' } },
      { content: 'Lingkungan', styles: { valign: 'middle' } },
      {
        content: 'Tempat kerja nyata',
        styles: { cellPadding: { top: 2, right: 2, bottom: 2, left: 7.5 }, valign: 'middle' }
      },
      {
        content: 'Tempat kerja simulasi',
        styles: { cellPadding: { top: 2, right: 2, bottom: 2, left: 7.5 }, valign: 'middle' }
      }
    ],
    [
      {
        content: 'Peluang untuk mengumpulkan bukti dalam sejumlah situasi',
        styles: { valign: 'top' }
      },
      {
        content: 'Tersedia',
        styles: { cellPadding: { top: 2, right: 2, bottom: 2, left: 7.5 }, valign: 'middle' }
      },
      {
        content: 'Terbatas',
        styles: { cellPadding: { top: 2, right: 2, bottom: 2, left: 7.5 }, valign: 'middle' }
      }
    ],
    [
      {
        content: 'Hubungan antara standar kompetensi dan:',
        rowSpan: 3,
        styles: { valign: 'top' }
      },
      {
        content: 'Bukti untuk mendukung asesmen :',
        colSpan: 2,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content: 'Aktivitas kerja di tempat kerja Asesi:',
        colSpan: 2,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content: 'Kegiatan Pembelajaran:',
        colSpan: 2,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      { content: 'Siapa yang melakukan asesmen', rowSpan: 3, styles: { valign: 'top' } },
      {
        content: 'Lembaga Sertifikasi UNINDRA',
        colSpan: 2,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content: 'Organisasi Pelatihan',
        colSpan: 2,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content: 'Asesor Perusahaan',
        colSpan: 2,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    // Konfirmasi dengan orang yang relevan (4 rows, first 2 in 1.1 rowSpan 19? wait: total rows in 1.1 = 5+4+8+4 = 21)
    [
      { content: 'Konfirmasi dengan orang yang relevan', rowSpan: 4, styles: { valign: 'top' } },
      {
        content: 'Manajer sertifikasi LSP',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content: 'Master Asesor / Master Trainer / Lead Asesor Kompetensi',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content: 'Manajer Pelatihan Lembaga Training terakreditasi / Lembaga Training terdaftar',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content: 'Manajer atau supervisor ditempat kerja',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    // 1.2 Standar Industri atau Tempat Kerja (5 rows)
    [
      { content: '1.2', rowSpan: 5, styles: { valign: 'top' } },
      { content: 'Standar Industri atau Tempat Kerja', rowSpan: 5, styles: { valign: 'top' } },
      {
        content: 'Standar Kompetensi',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content: 'Kriteria asesmen dari kurikulum pelatihan',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content: 'Spesifikasi kinerja suatu perusahaan atau industri:',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content: 'Spesifikasi Produk:',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ],
    [
      {
        content: 'Pedoman khusus:',
        colSpan: 3,
        styles: { cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 7.5 } }
      }
    ]
  ];

  // Fix 1.1 rowSpan to cover all 21 rows (5 + 4 + 8 + 4)
  sec1Body[1][0].rowSpan = 21;

  // Map checkbox metadata for sec1Body rows
  addMeta(1, [{ col: 2, checked: isAsesiOpt1 && !isAsesiOpt2 }]);
  addMeta(2, [{ col: 2, checked: isAsesiOpt2 }]);
  addMeta(3, [{ col: 2, checked: isAsesiOpt3 }]);
  addMeta(4, [{ col: 2, checked: isAsesiOpt4 }]);
  addMeta(5, [{ col: 2, checked: isAsesiOpt5 }]);

  addMeta(6, [{ col: 2, checked: isTujuanSert }]);
  addMeta(7, [{ col: 2, checked: isTujuanPkt }]);
  addMeta(8, [{ col: 2, checked: isTujuanRpl }]);
  addMeta(9, [{ col: 2, checked: isTujuanLain }]);

  addMeta(10, [
    { col: 3, checked: isTempatNyata },
    { col: 4, checked: isTempatSimulasi }
  ]);
  addMeta(11, [
    { col: 3, checked: isPeluangTersedia },
    { col: 4, checked: isPeluangTerbatas }
  ]);
  addMeta(12, [
    {
      col: 3,
      checked: hubungan.some((h) => h.toLowerCase().includes('bukti')),
      facesAfterText: 'Bukti untuk mendukung asesmen :'
    }
  ]);
  addMeta(13, [
    {
      col: 3,
      checked: hubungan.some((h) => h.toLowerCase().includes('aktivitas')),
      facesAfterText: 'Aktivitas kerja di tempat kerja Asesi:'
    }
  ]);
  addMeta(14, [
    {
      col: 3,
      checked: hubungan.some((h) => h.toLowerCase().includes('pembelajaran')),
      facesAfterText: 'Kegiatan Pembelajaran:'
    }
  ]);
  addMeta(15, [
    { col: 3, checked: pelaksana.some((p) => p.toLowerCase().includes('sertifikasi') || p.toLowerCase().includes('unindra')) }
  ]);
  addMeta(16, [
    { col: 3, checked: pelaksana.some((p) => p.toLowerCase().includes('organisasi')) }
  ]);
  addMeta(17, [
    { col: 3, checked: pelaksana.some((p) => p.toLowerCase().includes('perusahaan')) }
  ]);
  addMeta(18, [
    { col: 2, checked: konfirmasi.some((k) => k.toLowerCase().includes('manajer sertifikasi')) }
  ]);
  addMeta(19, [
    { col: 2, checked: konfirmasi.some((k) => k.toLowerCase().includes('master')) }
  ]);
  addMeta(20, [
    { col: 2, checked: konfirmasi.some((k) => k.toLowerCase().includes('training')) }
  ]);
  addMeta(21, [
    { col: 2, checked: konfirmasi.some((k) => k.toLowerCase().includes('supervisor')) }
  ]);

  addMeta(22, [
    { col: 2, checked: standar.some((s) => s.toLowerCase().includes('kompetensi')) }
  ]);
  addMeta(23, [
    { col: 2, checked: standar.some((s) => s.toLowerCase().includes('kurikulum')) }
  ]);
  addMeta(24, [
    { col: 2, checked: standar.some((s) => s.toLowerCase().includes('kinerja')) }
  ]);
  addMeta(25, [
    { col: 2, checked: standar.some((s) => s.toLowerCase().includes('produk')) }
  ]);
  addMeta(26, [
    { col: 2, checked: standar.some((s) => s.toLowerCase().includes('pedoman')) }
  ]);

  autoTable(doc, {
    startY: curY,
    margin: { left: leftM, right: rightM },
    tableWidth: contentW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.1,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.28,
      fillColor: [255, 255, 255],
      cellPadding: 1.8,
      overflow: 'linebreak'
    },
    columnStyles: {
      0: { cellWidth: 12 },
      1: { cellWidth: 22 },
      2: { cellWidth: 30 },
      3: { cellWidth: 53 },
      4: { cellWidth: 53 }
    },
    body: sec1Body,
    didDrawCell: (data) => {
      if (data.section !== 'body') return;
      const items = sec1Meta[data.row.index];
      if (!items) return;
      const match = items.find((m) => m.col === data.column.index);
      if (!match) return;
      drawVectorCheckbox(doc, data.cell.x + 2.2, data.cell.y + 1.9, 3.2, match.checked);
      if (match.facesAfterText) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.1);
        const tw = doc.getTextWidth(match.facesAfterText);
        const faceX = Math.min(data.cell.x + 7.5 + tw + 3.2, data.cell.x + data.cell.width - 10);
        drawRatingFaces(doc, faceX, data.cell.y + 3.4);
      }
    }
  });

  curY = getLastY(doc, curY + 120) + 5;

  // =========================================================================
  // BAGIAN 2. MEMPERSIAPKAN RENCANA ASESMEN
  // =========================================================================
  curY = checkPageBreak(doc, curY, 55);

  // Header box: 2. Mempersiapkan Rencana Asesmen
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.32);
  doc.rect(leftM, curY, contentW, 6.8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.text('2.      Mempersiapkan Rencana Asesmen', leftM + 2.5, curY + 4.7);
  curY += 10;

  // Kelompok Pekerjaan + Unit Table
  const unitRowsForKelompok =
    units.length > 0
      ? units
      : [
          {
            id: 'default-unit',
            kodeUnit: skemaNomor || '-',
            judulUnit: skemaJudul,
            standarSkkni: 'SKKNI',
            elemenList: []
          }
        ];

  const kelompokBody: any[] = [
    [
      {
        content: sanitizePdfText(
          `Kelompok Pekerjaan 1\nSkema ${skemaJudul}\nLokasi: ${mapa01.lokasiAsesmen || '-'}\nTanggal: ${mapa01.tanggalAsesmen || '-'}`
        ),
        rowSpan: unitRowsForKelompok.length + 1,
        styles: { valign: 'middle' }
      },
      { content: 'No.', styles: { fontStyle: 'bold', halign: 'center' } },
      { content: 'Kode Unit', styles: { fontStyle: 'bold' } },
      { content: 'Judul Unit', styles: { fontStyle: 'bold' } }
    ],
    ...unitRowsForKelompok.map((u, idx) => [
      { content: `${idx + 1}.`, styles: { halign: 'center', valign: 'middle' } },
      { content: sanitizePdfText(u.kodeUnit), styles: { valign: 'middle' } },
      { content: sanitizePdfText(u.judulUnit), styles: { valign: 'middle' } }
    ])
  ];

  autoTable(doc, {
    startY: curY,
    margin: { left: leftM, right: rightM },
    tableWidth: contentW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.1,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.28,
      fillColor: [255, 255, 255],
      cellPadding: 2,
      overflow: 'linebreak'
    },
    columnStyles: {
      0: { cellWidth: 52 },
      1: { cellWidth: 10 },
      2: { cellWidth: 36 },
      3: { cellWidth: 72 }
    },
    body: kelompokBody
  });

  curY = getLastY(doc, curY + 35) + 4;
  curY = checkPageBreak(doc, curY, 72);

  // Rencana Asesmen Matrix Table (with rotated vertical method headers)
  const metodeLower = (mapa01.metodeAsesmen || []).join(' ').toLowerCase();
  const perangkatLower = (mapa01.perangkatAsesmen || []).join(' ').toLowerCase();

  const useObs =
    metodeLower.includes('observasi') ||
    metodeLower.includes('praktik') ||
    perangkatLower.includes('ia.01') ||
    perangkatLower.includes('cl');
  const useTerstruktur =
    metodeLower.includes('studi kasus') ||
    metodeLower.includes('simulasi') ||
    metodeLower.includes('terstruktur') ||
    metodeLower.includes('praktik') ||
    perangkatLower.includes('ia.02') ||
    perangkatLower.includes('dit');
  const useTanyaJawab =
    metodeLower.includes('tanya jawab') ||
    metodeLower.includes('tes tulis') ||
    metodeLower.includes('wawancara') ||
    perangkatLower.includes('ia.05') ||
    perangkatLower.includes('dpt') ||
    perangkatLower.includes('dpl');
  const usePortfolio =
    metodeLower.includes('portofolio') ||
    metodeLower.includes('portfolio') ||
    perangkatLower.includes('cvp');

  const rotatedHeaders = [
    'Obsevasi langsung\n(kerja nyata/aktivitas waktu nyata di tempat kerja di lingkungan tempat kerja yang disimulasikan)',
    'Kegiatan Terstruktur\n(latihan simulasi dan bermain peran, proyek, presentasi, lembar kegiatan)',
    'Tanya Jawab\n(pertanyaan tertulis, wawancara, asesmen diri, tanya jawab lisan, angket, ujian lisan atau tertulis)',
    'Verifikasi Portfolio\n(sampel pekerjaan yang disusun oleh Asesi, produk dengan dokumentasi pendukung, bukti sejarah, jurnal)',
    'Reviu Produk\n(Produk hasil proyek, contoh hasil kerja/produk)',
    'Verifikasi Pihak Ketiga\n(testimoni dan laporan dari atasan, bukti pelatihan, otentikasi pencapaian sebelumnya, wawancara dengan atasan)'
  ];

  const matrixBody: any[] = [];
  unitRowsForKelompok.forEach((u, uIdx) => {
    const unitTitle = sanitizePdfText(u.judulUnit);
    const subRows: Array<{
      bukti: string;
      L: string;
      TL: string;
      T: string;
      obs: string;
      terstruktur: string;
      tanya: string;
      porto: string;
      produk: string;
      pihak3: string;
    }> = [];

    subRows.push({
      bukti: `Kegiatan terstruktur ${unitTitle}`,
      L: 'L',
      TL: '',
      T: '',
      obs: useObs && !useTerstruktur ? 'CL' : '',
      terstruktur: useTerstruktur || !useObs ? 'DIT' : useObs ? 'DIT / CL' : '',
      tanya: '',
      porto: '',
      produk: '',
      pihak3: ''
    });

    if (useTanyaJawab || subRows.length === 1) {
      subRows.push({
        bukti: `Hasil tanya jawab ${unitTitle}`,
        L: '',
        TL: '',
        T: 'T',
        obs: '',
        terstruktur: '',
        tanya: 'DPT',
        porto: '',
        produk: '',
        pihak3: ''
      });
    }

    if (usePortfolio) {
      subRows.push({
        bukti: `Verifikasi portofolio ${unitTitle}`,
        L: '',
        TL: 'TL',
        T: '',
        obs: '',
        terstruktur: '',
        tanya: '',
        porto: 'CVP',
        produk: '',
        pihak3: ''
      });
    }

    subRows.forEach((sr, srIdx) => {
      const row: any[] = [];
      if (srIdx === 0) {
        row.push({
          content: `${uIdx + 1}.  ${unitTitle}`,
          rowSpan: subRows.length,
          styles: { valign: 'top' }
        });
      }
      row.push(
        { content: sr.bukti, styles: { valign: 'top' } },
        { content: sr.L, styles: { halign: 'center', valign: 'middle' } },
        { content: sr.TL, styles: { halign: 'center', valign: 'middle' } },
        { content: sr.T, styles: { halign: 'center', valign: 'middle' } },
        { content: sr.obs, styles: { halign: 'center', valign: 'middle' } },
        { content: sr.terstruktur, styles: { halign: 'center', valign: 'middle' } },
        { content: sr.tanya, styles: { halign: 'center', valign: 'middle' } },
        { content: sr.porto, styles: { halign: 'center', valign: 'middle' } },
        { content: sr.produk, styles: { halign: 'center', valign: 'middle' } },
        { content: sr.pihak3, styles: { halign: 'center', valign: 'middle' } }
      );
      matrixBody.push(row);
    });
  });

  autoTable(doc, {
    startY: curY,
    margin: { left: leftM, right: rightM },
    tableWidth: contentW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.28,
      fillColor: [255, 255, 255],
      cellPadding: 1.7,
      overflow: 'linebreak'
    },
    headStyles: {
      fontStyle: 'bold',
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      valign: 'middle'
    },
    columnStyles: {
      0: { cellWidth: 32 },
      1: { cellWidth: 38 },
      2: { cellWidth: 6 },
      3: { cellWidth: 6 },
      4: { cellWidth: 6 },
      5: { cellWidth: 14 },
      6: { cellWidth: 14 },
      7: { cellWidth: 14 },
      8: { cellWidth: 14 },
      9: { cellWidth: 13 },
      10: { cellWidth: 13 }
    },
    head: [
      [
        {
          content: 'Unit Kompetensi',
          rowSpan: 2,
          styles: { halign: 'center', valign: 'middle' }
        },
        {
          content:
            'Bukti-Bukti\n(Kinerja, Produk, Portofolio, dan /atau Hafalan) diidentifikasi berdasarkan Kriteria Unjuk Kerja dan Pendekatan Asesmen.',
          rowSpan: 2,
          styles: { halign: 'center', valign: 'middle' }
        },
        {
          content: 'Jenis Bukti',
          colSpan: 3,
          styles: { halign: 'center', valign: 'middle' }
        },
        {
          content:
            'Metode dan Perangkat Asesmen\nCL (Ceklis Observasi), DIT (Daftar Instruksi Terstruktur), DPL (Daftar Pertanyaan Lisan), DPT (Daftar Pertanyaan Tertulis), VPK (Verifikasi Pihak Ketiga), CVP (Ceklis VerifikasiPortofolio), CRP (Ceklis Reviu Produk), PW (Pertanyaan Wawancara)',
          colSpan: 6,
          styles: { halign: 'center', valign: 'middle', fontSize: 7.4 }
        }
      ],
      [
        { content: 'L', styles: { halign: 'center', valign: 'middle', minCellHeight: 42 } },
        { content: 'TL', styles: { halign: 'center', valign: 'middle', minCellHeight: 42 } },
        { content: 'T', styles: { halign: 'center', valign: 'middle', minCellHeight: 42 } },
        { content: '', styles: { minCellHeight: 42 } },
        { content: '', styles: { minCellHeight: 42 } },
        { content: '', styles: { minCellHeight: 42 } },
        { content: '', styles: { minCellHeight: 42 } },
        { content: '', styles: { minCellHeight: 42 } },
        { content: '', styles: { minCellHeight: 42 } }
      ]
    ],
    body: matrixBody,
    didDrawCell: (data) => {
      if (data.section === 'head' && data.row.index === 1 && data.column.index >= 5) {
        const text = rotatedHeaders[data.column.index - 5];
        if (!text) return;
        const [title, desc] = text.split('\n');
        const cellBottomY = data.cell.y + data.cell.height - 2;
        const maxRotW = data.cell.height - 4;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.2);
        const titleX = data.cell.x + 4.3;
        doc.text(title, titleX, cellBottomY, { angle: 90, maxWidth: maxRotW });

        if (desc) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(5.4);
          const descLines = (doc.splitTextToSize(desc, maxRotW) as string[]).slice(0, 3);
          descLines.forEach((dl, lIdx) => {
            doc.text(dl, data.cell.x + 7.2 + lIdx * 2.4, cellBottomY, { angle: 90 });
          });
        }
      }
    }
  });

  curY = getLastY(doc, curY + 70) + 6;

  // =========================================================================
  // BAGIAN 3. MODIFIKASI & KONTEKSTUALISASI + KONFIRMASI + PENYUSUN/VALIDATOR
  // =========================================================================
  curY = checkPageBreak(doc, curY, 90);

  const mod = mapa01.modifikasiDetail || {};
  const modRowsMeta = [
    {
      left: '3.1. a. Karakteristik Kandidat:',
      status: mod.karakteristikKandidat || 'Tidak Ada',
      subject: 'karakteristik khusus Kandidat',
      note: sanitizePdfText(mod.catatanKarakteristik || '')
    },
    {
      left: '       b. Kebutuhan kontekstualisasi terkait tempat kerja:',
      status: mod.kebutuhanKontekstualisasi || 'Tidak Ada',
      subject: 'kebutuhan kontekstualisasi',
      note: sanitizePdfText(mod.catatanKontekstualisasi || '')
    },
    {
      left: '3.2. Saran yang diberikan oleh paket pelatihan atau pengembang pelatihan',
      status: mod.saranPelatihan || 'Tidak Ada',
      subject: 'saran',
      note: sanitizePdfText(mod.catatanSaran || '')
    },
    {
      left: '3.3. Penyesuaian perangkat asesmen terkait kebutuhan kontekstualisasi',
      status: mod.penyesuaianPerangkat || 'Tidak Ada',
      subject: 'penyesuaian perangkat',
      note: sanitizePdfText(mod.catatanPenyesuaian || '')
    },
    {
      left: '3.4. Peluang untuk kegiatan asesmen terintegrasi dan mencatat setiap perubahan yang diperlukan untuk alat asesmen',
      status: mod.peluangTerintegrasi || 'Tidak Ada',
      subject: 'peluang',
      note: sanitizePdfText(mod.catatanIntegrasi || mapa01.catatanAsesor || '')
    }
  ];

  autoTable(doc, {
    startY: curY,
    margin: { left: leftM, right: rightM },
    tableWidth: contentW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.1,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.28,
      fillColor: [255, 255, 255],
      cellPadding: 2,
      overflow: 'linebreak'
    },
    columnStyles: {
      0: { cellWidth: 82 },
      1: { cellWidth: 88 }
    },
    body: [
      [
        {
          content: '3.  Mengidentifikasi Persyaratan Modifikasi dan Kontekstualisasi:',
          colSpan: 2,
          styles: { fontStyle: 'bold' }
        }
      ],
      ...modRowsMeta.map((m) => [
        { content: m.left, styles: { valign: 'top' as const } },
        {
          content: `Ada / tidak ada* ${m.subject}\nJika Ada, tuliskan${m.status === 'Ada' && m.note ? `: ${m.note}` : ''}`,
          styles: { valign: 'top' as const }
        }
      ])
    ],
    didDrawCell: (data) => {
      if (data.section === 'body' && data.row.index >= 1 && data.column.index === 1) {
        const meta = modRowsMeta[data.row.index - 1];
        if (!meta) return;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.1);
        const startX = data.cell.x + 2;
        const strikeY = data.cell.y + 4.3;
        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(0.28);
        if (meta.status === 'Ada') {
          const prefixW = doc.getTextWidth('Ada / ');
          const targetW = doc.getTextWidth('tidak ada*');
          doc.line(startX + prefixW, strikeY, startX + prefixW + targetW, strikeY);
        } else {
          const targetW = doc.getTextWidth('Ada');
          doc.line(startX, strikeY, startX + targetW, strikeY);
        }
      }
    }
  });

  curY = getLastY(doc, curY + 55) + 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text('*Coret yang tidak perlu', leftM + 4, curY);

  curY += 5;
  curY = checkPageBreak(doc, curY, 68);

  // Konfirmasi dengan orang yang relevan
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);
  doc.text('Konfirmasi dengan orang yang relevan', leftM, curY);
  curY += 2.5;

  const confRoles = [
    'Manajer sertifikasi LSP',
    'Master Asesor / Master Trainer / Lead Asesor Kompetensi',
    'Manajer pelatihan Lembaga Training terakreditasi / Lembaga Training terdaftar',
    'Manajer atau supervisor ditempat kerja'
  ];

  autoTable(doc, {
    startY: curY,
    margin: { left: leftM, right: rightM },
    tableWidth: contentW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.1,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.28,
      fillColor: [255, 255, 255],
      cellPadding: 2,
      overflow: 'linebreak'
    },
    headStyles: {
      fontStyle: 'bold',
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      halign: 'center',
      valign: 'middle'
    },
    columnStyles: {
      0: { cellWidth: 78 },
      1: { cellWidth: 46 },
      2: { cellWidth: 46 }
    },
    head: [['Orang yang relevan', 'Nama', 'Tandatangan dan Tanggal']],
    body: confRoles.map((role, idx) => [
      role,
      idx === 0 && konfirmasi.some((k) => k.toLowerCase().includes('manajer sertifikasi'))
        ? sanitizePdfText(mapa01.validatorNama || 'Ketua / Manajer Sertifikasi LSP')
        : '',
      idx === 0 && mapa01.tanggalDisusun ? sanitizePdfText(mapa01.tanggalDisusun) : ''
    ])
  });

  curY = getLastY(doc, curY + 38) + 6;
  curY = checkPageBreak(doc, curY, 44);

  // PENYUSUN DAN VALIDATOR
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);
  doc.text('PENYUSUN DAN VALIDATOR', leftM + 2, curY);
  curY += 2;

  const tanggalPenyusun = sanitizePdfText(
    mapa01.tanggalDisusun || mapa01.tanggalAsesmen || new Date().toISOString().slice(0, 10)
  );

  autoTable(doc, {
    startY: curY,
    margin: { left: leftM, right: rightM },
    tableWidth: contentW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.1,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.28,
      fillColor: [255, 255, 255],
      cellPadding: 2,
      overflow: 'linebreak'
    },
    headStyles: {
      fontStyle: 'bold',
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      halign: 'center',
      valign: 'middle'
    },
    columnStyles: {
      0: { cellWidth: 26 },
      1: { cellWidth: 12, halign: 'center' },
      2: { cellWidth: 54 },
      3: { cellWidth: 36 },
      4: { cellWidth: 42 }
    },
    head: [['STATUS', 'NO', 'NAMA', 'NOMOR MET', 'TANDA TANGAN DAN TANGGAL']],
    body: [
      [
        { content: 'PENYUSUN', rowSpan: 2, styles: { valign: 'middle' } },
        '1',
        sanitizePdfText(mapa01.penyusunNama || mapa01.asesorName || ''),
        sanitizePdfText(mapa01.penyusunMet || ''),
        mapa01.asesorName ? tanggalPenyusun : ''
      ],
      ['2', '', '', ''],
      [
        { content: 'VALIDATOR', rowSpan: 2, styles: { valign: 'middle' } },
        '1',
        sanitizePdfText(mapa01.validatorNama || ''),
        sanitizePdfText(mapa01.validatorMet || ''),
        mapa01.validatorNama ? tanggalPenyusun : ''
      ],
      ['2', '', '', '']
    ]
  });
};

export const exportMapa01ArchivePdf = async (
  records: MAPA01ExportRecord[],
  skemaList: SkemaSertifikasi[]
): Promise<string> => {
  if (records.length === 0) {
    throw new Error('Tidak ada data FR.MAPA.01 untuk diekspor.');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  }) as JsPDFWithAutoTable;

  const filename = buildMapa01ArchiveFilename(records);

  records.forEach((rec, idx) => {
    renderFrMapa01Pages(doc, rec, skemaList, idx > 0);
  });

  doc.save(filename);
  return filename;
};
