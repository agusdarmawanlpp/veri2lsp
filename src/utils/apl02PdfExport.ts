import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { APL01Data, APL02SubmissionData, SkemaSertifikasi } from '../types';
import { sanitizePdfNamePart } from './apl01PdfExport';

type JsPDFWithAutoTable = jsPDF & {
  lastAutoTable?: {
    finalY: number;
  };
};

export interface APL02ExportRecord {
  apl01: APL01Data;
  apl02?: APL02SubmissionData | null;
}

const getLastY = (doc: JsPDFWithAutoTable, fallback: number): number =>
  doc.lastAutoTable?.finalY ?? fallback;

export const buildApl02ArchiveFilename = (records: APL02ExportRecord[]): string => {
  const today = new Date().toISOString().slice(0, 10);
  if (records.length === 0) {
    return `Arsip_FR_APL02_${today}_kosong.pdf`;
  }
  if (records.length === 1) {
    const name = records[0].apl02?.namaAsesi || records[0].apl01.namaLengkap;
    return `Arsip_FR_APL02_${today}_${sanitizePdfNamePart(name)}.pdf`;
  }
  const firstName = records[0].apl02?.namaAsesi || records[0].apl01.namaLengkap;
  return `Arsip_FR_APL02_${today}_${sanitizePdfNamePart(firstName)}_dkk_${records.length}_asesi.pdf`;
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

const checkPageBreak = (doc: jsPDF, currentY: number, neededHeight: number): number => {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + neededHeight > pageHeight - 18) {
    doc.addPage();
    return 18;
  }
  return currentY;
};

const sanitizePdfText = (value?: string): string =>
  (value || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '-')
    .replace(/[\u2713\u2714]/g, 'v')
    .replace(/\u00A0/g, ' ');

const drawVectorCheckmark = (doc: jsPDF, x: number, baselineY: number) => {
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.35);
  doc.line(x, baselineY - 1.1, x + 0.8, baselineY - 0.15);
  doc.line(x + 0.8, baselineY - 0.15, x + 2.1, baselineY - 2.3);
  doc.setLineWidth(0.28);
};

const drawPanduanAsesmenMandiri = (
  doc: jsPDF,
  leftM: number,
  startY: number,
  contentW: number
): number => {
  doc.setDrawColor(0, 0, 0);
  doc.setTextColor(0, 0, 0);
  doc.setLineWidth(0.28);

  // Header bar: PANDUAN ASESMEN MANDIRI
  const headerH = 6.2;
  doc.rect(leftM, startY, contentW, headerH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.text('PANDUAN ASESMEN MANDIRI', leftM + 2.4, startY + 4.3);

  // Instruction box
  const bodyTop = startY + headerH;
  const textX = leftM + 7.2;
  const bulletCenterX = leftM + 4.4;
  const maxTextW = contentW - 10.2; // Safe margin on both left and right borders
  const lineH = 3.9;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.1);

  const bulletItems = [
    {
      text: 'Baca setiap pertanyaan di kolom sebelah kiri.',
      hasCheckmark: false
    },
    {
      text: 'Beri tanda centang (   ) pada kotak jika Anda yakin dapat melakukan tugas yang dijelaskan.',
      hasCheckmark: true
    },
    {
      text: 'Isi kolom di sebelah kanan dengan mendaftar bukti yang Anda miliki untuk menunjukkan bahwa Anda melakukan tugas-tugas ini.',
      hasCheckmark: false
    }
  ];

  const wrappedItems = bulletItems.map((item) => ({
    ...item,
    lines: doc.splitTextToSize(item.text, maxTextW) as string[]
  }));

  const totalBulletLines = wrappedItems.reduce((acc, item) => acc + item.lines.length, 0);
  const bodyH = 6.8 + totalBulletLines * lineH + (wrappedItems.length - 1) * 0.6 + 2.2;

  doc.rect(leftM, bodyTop, contentW, bodyH);

  // Label: Instruksi:
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.1);
  doc.text('Instruksi:', leftM + 2.4, bodyTop + 4.4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.1);

  let lineY = bodyTop + 8.6;
  wrappedItems.forEach((item) => {
    item.lines.forEach((line, lIdx) => {
      if (lIdx === 0) {
        doc.setFillColor(0, 0, 0);
        doc.circle(bulletCenterX, lineY - 0.95, 0.52, 'F');
      }
      doc.text(line, textX, lineY);
      if (item.hasCheckmark && lIdx === 0) {
        const prefixW = doc.getTextWidth('Beri tanda centang (');
        drawVectorCheckmark(doc, textX + prefixW + 0.55, lineY);
      }
      lineY += lineH;
    });
    lineY += 0.6;
  });

  return bodyTop + bodyH;
};

const renderFrApl02Pages = async (
  doc: JsPDFWithAutoTable,
  record: APL02ExportRecord,
  skemaList: SkemaSertifikasi[],
  addPageBeforeStart: boolean
): Promise<void> => {
  if (addPageBeforeStart) {
    doc.addPage();
  }

  const { apl01, apl02 } = record;
  const matchedSkema =
    skemaList.find((s) => s.id === (apl02?.skemaId || apl01.skemaId)) ||
    skemaList.find(
      (s) =>
        s.namaSkema.toLowerCase() === (apl02?.namaSkema || apl01.namaSkema).toLowerCase()
    ) ||
    skemaList[0];

  const units = matchedSkema?.unitKompetensiList || [];
  const assessments = apl02?.assessments || {};

  const leftM = 22;
  const rightM = 20;
  const contentW = 168; // 210 - 22 - 20

  let curY = 21;
  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(0, 0, 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('FR. APL-02. ASESMEN MANDIRI', leftM, curY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    sanitizePdfText(`Pemohon: ${apl02?.namaAsesi || apl01.namaLengkap} (${apl01.npmNik})`),
    leftM + contentW,
    curY,
    { align: 'right', maxWidth: 95 }
  );

  curY += 5;

  if (units.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(
      sanitizePdfText(`Belum ada unit kompetensi terdaftar untuk skema ${apl01.namaSkema}.`),
      leftM,
      curY + 6,
      { maxWidth: contentW }
    );
    return;
  }

  for (let uIdx = 0; uIdx < units.length; uIdx += 1) {
    const unit = units[uIdx];
    const elements = unit.elemenList || [];

    // Ensure unit box + Panduan (if first unit) + at least header doesn't orphan at bottom
    curY = checkPageBreak(doc, curY, uIdx === 0 ? 74 : 48);

    // 1. Unit Header Box: Skema Sertifikasi (KKNI/Okupasi/Klaster) | Judul / Nomor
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
        3: { cellWidth: 103 }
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
          {
            content: sanitizePdfText(unit.judulUnit || matchedSkema?.namaSkema || '-'),
            styles: { valign: 'middle' }
          }
        ],
        [
          { content: 'Nomor', styles: { valign: 'middle' } },
          { content: ':', styles: { halign: 'center', valign: 'middle' } },
          {
            content: sanitizePdfText(unit.kodeUnit || matchedSkema?.kodeSkema || '-'),
            styles: { valign: 'middle' }
          }
        ]
      ]
    });

    const boxTop = curY;
    const boxBottom = getLastY(doc, curY + 14);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.55);
    doc.rect(leftM, boxTop, contentW, boxBottom - boxTop);

    curY = boxBottom + (uIdx === 0 ? 3 : 1);

    // 2. PANDUAN ASESMEN MANDIRI (only before Unit 1 assessment grid, matching template)
    if (uIdx === 0) {
      curY = drawPanduanAsesmenMandiri(doc, leftM, curY, contentW);
    }

    // 3. Elemen & KUK Self-Assessment Table: Apakah saya dapat ? | K | BK | Bukti
    const elemenRows =
      elements.length > 0
        ? elements.map((el, eIdx) => {
            const kuks = (el.kukList || [])
              .map((k, kIdx) => {
                const kode = k.kodeKuk || `${eIdx + 1}.${kIdx + 1}`;
                return `${kode}  ${sanitizePdfText(k.deskripsi)}`;
              })
              .join('\n');
            const leftText = `${eIdx + 1}.   Elemen : ${sanitizePdfText(el.namaElemen)}${kuks ? `\n${kuks}` : ''}`;
            const assess = assessments[el.id];
            return {
              leftText,
              penilaian: assess?.penilaian || '',
              bukti: sanitizePdfText(assess?.buktiRelevan || '')
            };
          })
        : [
            {
              leftText: `1.   Elemen : ${sanitizePdfText(unit.judulUnit)}`,
              penilaian: '',
              bukti: ''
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
        valign: 'top',
        overflow: 'linebreak'
      },
      headStyles: {
        fontStyle: 'bold',
        fillColor: [255, 255, 255],
        textColor: [0, 0, 0],
        valign: 'middle'
      },
      columnStyles: {
        0: { cellWidth: 102 },
        1: { cellWidth: 10, halign: 'center' },
        2: { cellWidth: 10, halign: 'center' },
        3: { cellWidth: 46 }
      },
      head: [
        [
          'Apakah saya dapat ?',
          { content: 'K', styles: { halign: 'center' } },
          { content: 'BK', styles: { halign: 'center' } },
          'Bukti'
        ]
      ],
      body: elemenRows.map((r) => [r.leftText, '', '', r.bukti]),
      didDrawCell: (data) => {
        if (data.section === 'body') {
          const rowInfo = elemenRows[data.row.index];
          if (!rowInfo) return;
          const boxSize = 3.2;
          if (data.column.index === 1) {
            drawVectorCheckbox(
              doc,
              data.cell.x + (data.cell.width - boxSize) / 2,
              data.cell.y + 2.4,
              boxSize,
              rowInfo.penilaian === 'K'
            );
          } else if (data.column.index === 2) {
            drawVectorCheckbox(
              doc,
              data.cell.x + (data.cell.width - boxSize) / 2,
              data.cell.y + 2.4,
              boxSize,
              rowInfo.penilaian === 'BK'
            );
          }
        }
      }
    });

    curY = getLastY(doc, curY + 32) + 5;
  }

  // 4. Peninjauan oleh Pelatih / Asesor (Page 4 footer block in official template)
  curY = checkPageBreak(doc, curY, 44);

  const asesorSigPng = await rasterizeDataUrlToPng(apl01.tandaTanganAsesor);
  const asesiSigPng = await rasterizeDataUrlToPng(
    apl02?.tandaTanganAsesi || apl01.tandaTanganAsesi
  );

  const asesorName = sanitizePdfText(
    apl02?.asesorNama || apl01.direviewOlehAsesor || apl01.asesorTujuanNama || ''
  );
  const tanggalReview = sanitizePdfText(
    apl02?.tanggalSubmit || apl01.tanggalReviewAsesor || apl01.tanggalPermohonan || ''
  );
  const isVerifiedOrSubmitted =
    apl02?.status === 'Terverifikasi' ||
    apl02?.status === 'Dikirim ke Asesor' ||
    apl01.lanjutKeApl02 === true;

  const colW0 = 42;
  const colW1 = 76;
  const colW2 = 50;
  const headerH = 6.5;
  const bodyH = 35;

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.32);

  // Header row: Ditinjau oleh Pelatih / Asesor
  doc.rect(leftM, curY, contentW, headerH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Ditinjau oleh Pelatih / Asesor', leftM + 2.2, curY + 4.5);

  const rowY = curY + headerH;
  doc.rect(leftM, rowY, colW0, bodyH);
  doc.rect(leftM + colW0, rowY, colW1, bodyH);
  doc.rect(leftM + colW0 + colW1, rowY, colW2, bodyH);

  // Col 0: Nama Pelatih / Asesor
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text('1.  Nama Pelatih', leftM + 2.2, rowY + 4.5);
  doc.text('/Asesor:', leftM + 6.5, rowY + 8.5);
  if (asesorName) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const nameLines = doc.splitTextToSize(asesorName, colW0 - 5).slice(0, 3);
    doc.text(nameLines, leftM + 2.5, rowY + 14.5);
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  const asesiFooterLines = doc
    .splitTextToSize(
      sanitizePdfText(`Asesi: ${apl02?.namaAsesi || apl01.namaLengkap}`),
      colW0 - 5
    )
    .slice(0, 2);
  doc.text(asesiFooterLines, leftM + 2.5, rowY + bodyH - (asesiFooterLines.length > 1 ? 5.2 : 2.5));

  // Col 1: Rekomendasi + Asesmen dilanjutkan melalui checkboxes
  const xMid = leftM + colW0 + 2.2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text('Rekomendasi:', xMid, rowY + 4.5);

  const recPrefix = 'Asesmen ';
  const recDapat = 'dapat';
  const recSlash = '/';
  const recTidak = 'tidak dapat';
  const recTail = ' dilanjutkan *)';

  let rx = xMid;
  const ry = rowY + 9;
  doc.text(recPrefix, rx, ry);
  rx += doc.getTextWidth(recPrefix);

  const dapatStartX = rx;
  doc.text(recDapat, rx, ry);
  const wDapat = doc.getTextWidth(recDapat);
  rx += wDapat;

  doc.text(recSlash, rx, ry);
  rx += doc.getTextWidth(recSlash);

  const tidakStartX = rx;
  doc.text(recTidak, rx, ry);
  const wTidak = doc.getTextWidth(recTidak);
  rx += wTidak;

  doc.text(recTail, rx, ry);

  if (isVerifiedOrSubmitted) {
    doc.setLineWidth(0.32);
    doc.line(tidakStartX, ry - 1, tidakStartX + wTidak, ry - 1);
  } else if (apl01.rekomendasiAsesor === 'Tidak Memenuhi Syarat') {
    doc.setLineWidth(0.32);
    doc.line(dapatStartX, ry - 1, dapatStartX + wDapat, ry - 1);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.1);
  doc.text('Asesmen dilanjutkan melalui :', xMid, rowY + 16.5);

  drawVectorCheckbox(doc, xMid + 1.5, rowY + 19.3, 3, isVerifiedOrSubmitted);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.text('Uji Kompetensi praktek , uji tulis/uji Lisan *)', xMid + 6.5, rowY + 21.8, {
    maxWidth: colW1 - 10
  });

  drawVectorCheckbox(doc, xMid + 1.5, rowY + 26.2, 3, isVerifiedOrSubmitted);
  doc.text('Verifikasi Portofolio dan wawancara', xMid + 6.5, rowY + 28.7, {
    maxWidth: colW1 - 10
  });

  // Col 2: Tanda Tangan dan Tanggal
  const xSig = leftM + colW0 + colW1 + 2.2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text('Tanda Tangan dan Tanggal:', xSig, rowY + 4.5, { maxWidth: colW2 - 4.4 });

  const chosenSig = asesorSigPng || asesiSigPng;
  if (chosenSig) {
    try {
      doc.addImage(chosenSig, 'PNG', xSig + 4, rowY + 8, 36, 12);
    } catch {
      // ignore signature raster error
    }
  }
  if (tanggalReview) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.text(tanggalReview, leftM + colW0 + colW1 + colW2 / 2, rowY + bodyH - 3, {
      align: 'center'
    });
  }

  // Footnote below table
  const footY = rowY + bodyH + 4.5;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.text(
    'Diadaptasi dari templat yang disediakan di Departemen Pendidikan dan Pelatihan, Australia. Merancang instrumen asesmen dalam VET. 2008',
    leftM,
    footY,
    { maxWidth: contentW }
  );
};

export const exportApl02ArchivePdf = async (
  records: APL02ExportRecord[],
  skemaList: SkemaSertifikasi[]
): Promise<string> => {
  if (records.length === 0) {
    throw new Error('Tidak ada data Asesmen Mandiri FR.APL.02 untuk diekspor.');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  }) as JsPDFWithAutoTable;

  const filename = buildApl02ArchiveFilename(records);

  for (let idx = 0; idx < records.length; idx += 1) {
    await renderFrApl02Pages(doc, records[idx], skemaList, idx > 0);
  }

  doc.save(filename);
  return filename;
};
