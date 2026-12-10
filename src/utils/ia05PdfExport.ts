import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { IA05ExamAttempt, IA05ExamKeyBundle, IA05ExamPackage } from '../types';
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

export const buildIa05PdfFilename = (attempt: IA05ExamAttempt): string => {
  const today = new Date().toISOString().slice(0, 10);
  const name = sanitizePdfNamePart(attempt.asesiName || 'Asesi');
  return `Arsip_FR_IA05_${today}_${name}.pdf`;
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

export const exportIa05Pdf = async (
  attempt: IA05ExamAttempt,
  exam: IA05ExamPackage,
  keyBundle?: IA05ExamKeyBundle | null
): Promise<void> => {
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
  doc.text('FR.IA.05. PERTANYAAN TERTULIS & LEMBAR JAWABAN ASESI', marginX, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Lembaga Sertifikasi Profesi (LSP) Universitas Indraprasta PGRI - Perangkat Asesmen Resmi BNSP',
    marginX,
    21
  );

  const submittedDate = attempt.submittedAtMs
    ? new Date(attempt.submittedAtMs).toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  autoTable(doc, {
    startY: 25,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.3,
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
        { content: `: ${sanitizePdfText(attempt.namaSkema)}`, colSpan: 3 }
      ],
      [
        { content: 'Nomor', styles: { fontStyle: 'bold' } },
        { content: `: ${sanitizePdfText(exam.kodeSkema || '-')}`, colSpan: 3 }
      ],
      [
        { content: 'Paket Ujian / Jadwal', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        {
          content: `${sanitizePdfText(attempt.judulUjian)} (${sanitizePdfText(
            exam.kodeJadwal || '-'
          )} - ${sanitizePdfText(exam.tuk || '-')})`,
          colSpan: 4
        }
      ],
      [
        { content: 'Nama Asesi', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: sanitizePdfText(attempt.asesiName), colSpan: 2 },
        { content: 'Tanggal Ujian', styles: { fontStyle: 'bold', cellWidth: 25 } },
        { content: submittedDate, styles: { cellWidth: 30 } }
      ],
      [
        { content: 'Nama Asesor', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: sanitizePdfText(attempt.asesorName || exam.asesorName), colSpan: 2 },
        { content: 'Master MUK', styles: { fontStyle: 'bold' } },
        { content: sanitizePdfText(exam.kodeMuk || 'FR.IA.05') }
      ],
      [
        { content: 'Ringkasan Nilai', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        {
          content: `Objektif: ${attempt.skorObjektif} | Uraian: ${attempt.skorUraian} | Total: ${attempt.skorTotal}/${attempt.totalBobot} (${attempt.nilaiPersen}%) | Passing Grade: ${attempt.passingGrade}%`,
          colSpan: 4
        }
      ]
    ]
  });

  const ansMap = new Map(attempt.answers.map((a) => [a.questionId, a]));
  const keyMap = new Map((keyBundle?.keys || []).map((k) => [k.questionId, k]));

  const rows =
    exam.questions.length > 0
      ? exam.questions.map((q, idx) => {
          const ans = ansMap.get(q.id);
          const key = keyMap.get(q.id);
          const keyInfo = key
            ? q.tipe === 'Uraian'
              ? key.rubrikUraian
                ? `\n[Rubrik: ${sanitizePdfText(key.rubrikUraian)}]`
                : ''
              : key.kunciJawaban
                ? `\n[Kunci: ${sanitizePdfText(key.kunciJawaban)}]`
                : ''
            : '';

          return [
            String(idx + 1),
            `${sanitizePdfText(q.kodeUnit)}\nKUK ${sanitizePdfText(q.kodeKuk || '-')}\n(${q.tipe})`,
            `${sanitizePdfText(q.pertanyaan)}${keyInfo}`,
            sanitizePdfText(ans?.jawabanAsesi || '-'),
            `${ans?.skorDiperoleh ?? 0}/${q.bobot}`,
            sanitizePdfText(ans?.catatanAsesor || '-')
          ];
        })
      : [['1', '-', 'Belum ada butir soal tercatat', '-', '0/0', '-']];

  let cursorY = getLastY(doc, 82) + 5;
  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.7,
      cellPadding: 2,
      lineColor,
      lineWidth: 0.2,
      textColor: [15, 23, 42],
      overflow: 'linebreak'
    },
    head: [
      [
        {
          content: 'REKAPITULASI BUTIR PERTANYAAN TERTULIS, JAWABAN ASESI & SKOR PENILAIAN',
          colSpan: 6,
          styles: { fillColor: [226, 232, 240], fontStyle: 'bold', textColor: [15, 23, 42] }
        }
      ],
      [
        { content: 'No', styles: { halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 8 } },
        { content: 'Unit / KUK / Tipe', styles: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 30 } },
        { content: 'Pertanyaan Tertulis', styles: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 52 } },
        { content: 'Jawaban Asesi', styles: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 46 } },
        { content: 'Skor', styles: { halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 16 } },
        { content: 'Catatan Asesor', styles: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 30 } }
      ]
    ],
    body: rows,
    columnStyles: {
      0: { halign: 'center' },
      4: { halign: 'center', fontStyle: 'bold' }
    }
  });

  cursorY = getLastY(doc, cursorY + 40) + 5;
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
        { content: 'Rekomendasi Asesor', styles: { fontStyle: 'bold', cellWidth: 48, fillColor: [248, 250, 252] } },
        {
          content: `${sanitizePdfText(attempt.rekomendasi)} (Nilai Akhir: ${attempt.nilaiPersen}% | Ambang Kompeten: ${attempt.passingGrade}%)`
        }
      ],
      [
        { content: 'Umpan Balik Asesor', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        { content: sanitizePdfText(attempt.umpanBalikAsesor || '-') }
      ]
    ]
  });

  const sigStartY = getLastY(doc, cursorY + 25) + 5;
  const pageHeight = doc.internal.pageSize.getHeight();
  let finalSigY = sigStartY;
  if (finalSigY + 40 > pageHeight - 12) {
    doc.addPage();
    finalSigY = 18;
  }

  const asesorPng = await rasterizeDataUrlToPng(attempt.tandaTanganAsesor);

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
          content: 'Identitas Asesi',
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
          content: `Nama Asesi: ${sanitizePdfText(attempt.asesiName)}\nStatus Pengerjaan: ${sanitizePdfText(attempt.status)}\nTanggal Kirim: ${submittedDate}`,
          styles: { minCellHeight: 26 }
        },
        {
          content: `\n\n\n\nNama: ${sanitizePdfText(attempt.asesorName || exam.asesorName)}\nTanggal: ${submittedDate}`,
          styles: { minCellHeight: 26 }
        }
      ]
    ],
    didDrawCell: (hookData) => {
      if (hookData.section === 'body' && hookData.column.index === 1 && asesorPng) {
        try {
          doc.addImage(asesorPng, 'PNG', hookData.cell.x + 8, hookData.cell.y + 2, 32, 13);
        } catch {
          // ignore image error
        }
      }
    }
  });

  doc.save(buildIa05PdfFilename(attempt));
};
