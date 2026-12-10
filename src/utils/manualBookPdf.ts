import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  MANUAL_BOOK_METADATA,
  MANUAL_ROLE_SECTIONS,
  MANUAL_TROUBLESHOOTING,
  ManualRoleKey,
  ManualRoleSection
} from '../data/manualBookData';
import { LspProfileConfig } from '../types';
import { LSP_LOGO_URL } from './brandAssets';

const sanitizePdfText = (value?: string): string =>
  (value || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '-')
    .replace(/\u2794/g, '->')
    .replace(/[\u2713\u2714]/g, 'v')
    .replace(/\u00A0/g, ' ');

let cachedLogoDataUrl: string | null | undefined;

const loadLogoPng = async (url: string): Promise<string | null> => {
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

const drawHeaderBanner = (
  doc: jsPDF,
  logoDataUrl: string | null,
  lspProfile?: LspProfileConfig,
  scopeTitle?: string
): number => {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;

  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', marginX, 11, 18, 18);
    } catch {
      // ignore logo error
    }
  }

  const textX = logoDataUrl ? marginX + 22 : marginX;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(
    sanitizePdfText(lspProfile?.namaLembaga || 'LSP P1 UNIVERSITAS INDRAPRASTA PGRI'),
    textX,
    16
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    sanitizePdfText(
      `${MANUAL_BOOK_METADATA.license} (${lspProfile?.noLisensiBnsp || 'LISP-1829-ID'})`
    ),
    textX,
    21
  );
  doc.text(
    sanitizePdfText(lspProfile?.alamatSekretariat || MANUAL_BOOK_METADATA.address),
    textX,
    26,
    { maxWidth: pageWidth - textX - marginX }
  );

  doc.setDrawColor(13, 110, 253);
  doc.setLineWidth(0.7);
  doc.line(marginX, 32, pageWidth - marginX, 32);

  doc.setFillColor(239, 246, 255);
  doc.roundedRect(marginX, 36, pageWidth - marginX * 2, 18, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(13, 110, 253);
  doc.text(sanitizePdfText(MANUAL_BOOK_METADATA.title.toUpperCase()), marginX + 4, 43);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text(
    sanitizePdfText(
      scopeTitle
        ? `${MANUAL_BOOK_METADATA.systemName} | Fokus: ${scopeTitle}`
        : `${MANUAL_BOOK_METADATA.systemName} | ${MANUAL_BOOK_METADATA.version}`
    ),
    marginX + 4,
    50
  );

  return 60;
};

export const downloadManualBookPdf = async (
  roleFilter: ManualRoleKey | 'all' = 'all',
  lspProfile?: LspProfileConfig
): Promise<void> => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const logoDataUrl = await loadLogoPng(LSP_LOGO_URL);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;

  const sections: ManualRoleSection[] =
    roleFilter === 'all'
      ? MANUAL_ROLE_SECTIONS
      : MANUAL_ROLE_SECTIONS.filter((sec) => sec.id === roleFilter);

  const scopeTitle =
    roleFilter === 'all'
      ? 'Seluruh Peran (Asesi, Admin/Admin LSP, Admin TUK, Asesor)'
      : sections[0]?.title || '';

  let cursorY = drawHeaderBanner(doc, logoDataUrl, lspProfile, scopeTitle);

  if (roleFilter === 'all') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Ringkasan Pembagian Peran Pengguna (Role 1 - 5)', marginX, cursorY);
    cursorY += 3;

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [['Role ID', 'Nama Peran', 'Fokus Tugas Operasional']],
      body: [
        ['Role 1', 'Admin (Administrator LSP)', 'Master Data, Data User, Verifikasi APL-01, Jadwal, Surat Tugas, Keputusan, Sertifikat, Laporan & Hak Akses Role'],
        ['Role 2', 'Asesor (Asesor Penguji)', 'Login No. MET, Unduh Surat Tugas, Review APL-01 & APL-02, Instrumen MAPA/AK/IA, Penetapan Keputusan K/BK'],
        ['Role 3', 'Asesi (Peserta Sertifikasi)', 'Registrasi, Login Google/NIK/NPM, Profil & Skema, APL-01 & Berkas, APL-02, Jadwal, Ujian CBT/IA, Cek K/BK & Sertifikat'],
        ['Role 4', 'Admin LSP (Pimpinan)', 'Pemantauan Eksekutif Jadwal, Daftar/Riwayat Surat Tugas, Keputusan K/BK, Sertifikat & Laporan Rekapitulasi'],
        ['Role 5', 'Admin TUK', 'Pengelolaan Master Data TUK, Verifikasi Kesiapan Jadwal & Kapasitas Ruang, Pemantauan Sesi CBT & Peserta']
      ],
      styles: { fontSize: 8, cellPadding: 2.2, textColor: [30, 41, 59] },
      headStyles: { fillColor: [30, 45, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 46, fontStyle: 'bold' }
      }
    });

    cursorY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || cursorY) + 8;
  }

  sections.forEach((section, secIdx) => {
    if (cursorY > pageHeight - 45) {
      doc.addPage();
      cursorY = 16;
    } else if (secIdx > 0) {
      cursorY += 4;
    }

    doc.setFillColor(30, 45, 59);
    doc.roundedRect(marginX, cursorY, pageWidth - marginX * 2, 13, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text(sanitizePdfText(`${section.badge.toUpperCase()} — ${section.title}`), marginX + 3, cursorY + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(203, 213, 225);
    doc.text(sanitizePdfText(section.subtitle), marginX + 3, cursorY + 10.5, {
      maxWidth: pageWidth - marginX * 2 - 6
    });
    cursorY += 15;

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    const infoLines = doc.splitTextToSize(sanitizePdfText(section.roleInfo), pageWidth - marginX * 2);
    doc.text(infoLines, marginX, cursorY + 2);
    cursorY += infoLines.length * 4 + 3;

    const tableRows = section.steps.map((step) => {
      const actionText = step.actions.map((a, i) => `${i + 1}. ${a}`).join('\n');
      const buttonsText =
        step.buttonLabels && step.buttonLabels.length > 0
          ? `\nTombol/Menu: [${step.buttonLabels.join('] [')}]`
          : '';
      const tipsText = step.tips ? `\nCatatan: ${step.tips}` : '';
      return [
        `${step.stepNumber}`,
        sanitizePdfText(`${step.title}${step.menuPath ? `\n\nMenu: ${step.menuPath}` : ''}`),
        sanitizePdfText(`${step.summary}\n\n${actionText}${buttonsText}${tipsText}`)
      ];
    });

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [['No', 'Tahapan & Lokasi Menu', 'Langkah Operasional & Tombol Aksi']],
      body: tableRows,
      styles: {
        fontSize: 8,
        cellPadding: 2.5,
        textColor: [30, 41, 59],
        valign: 'top',
        overflow: 'linebreak'
      },
      headStyles: {
        fillColor: [13, 110, 253],
        textColor: [255, 255, 255],
        fontStyle: 'bold'
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 50, fontStyle: 'bold' }
      }
    });

    cursorY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || cursorY) + 6;
  });

  if (cursorY > pageHeight - 50) {
    doc.addPage();
    cursorY = 16;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Penanganan Masalah Umum (Troubleshooting)', marginX, cursorY);
  cursorY += 3;

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [['Kendala / Pesan', 'Penyebab Utama', 'Solusi Operasional']],
    body: MANUAL_TROUBLESHOOTING.map((t) => [
      sanitizePdfText(t.issue),
      sanitizePdfText(t.cause),
      sanitizePdfText(t.resolution)
    ]),
    styles: { fontSize: 8, cellPadding: 2.3, textColor: [30, 41, 59], valign: 'top' },
    headStyles: { fillColor: [30, 45, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 48, fontStyle: 'bold' },
      1: { cellWidth: 58 }
    }
  });

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      sanitizePdfText('Manual Book Operasional — Sistem Informasi Sertifikasi Profesi LSP P1 UNINDRA'),
      marginX,
      pageHeight - 8
    );
    doc.text(`Halaman ${i} dari ${totalPages}`, pageWidth - marginX, pageHeight - 8, {
      align: 'right'
    });
  }

  const suffix = roleFilter === 'all' ? 'Lengkap' : roleFilter.toUpperCase();
  doc.save(`Manual_Book_LSP_UNINDRA_${suffix}.pdf`);
};
