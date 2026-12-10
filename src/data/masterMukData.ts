import { FRIAKode, KUKItem, MasterMUK, SkemaSertifikasi } from '../types';

export interface FRIACatalogEntry {
  kode: FRIAKode;
  nama: string;
  defaultMetode: string;
  ringkasan: string;
}

export const FR_IA_CATALOG: FRIACatalogEntry[] = [
  {
    kode: 'FR.IA.01',
    nama: 'Ceklis Observasi Aktivitas di Tempat Kerja / Simulasi',
    defaultMetode: 'Observasi Langsung',
    ringkasan: 'Pengamatan langsung aktivitas unjuk kerja asesi terhadap tolok ukur KUK.'
  },
  {
    kode: 'FR.IA.02',
    nama: 'Tugas Praktik Demonstrasi',
    defaultMetode: 'Praktik / Demonstrasi',
    ringkasan: 'Skenario instruksi kerja praktik untuk mendemonstrasikan keterampilan teknis.'
  },
  {
    kode: 'FR.IA.03',
    nama: 'Pertanyaan untuk Mendukung Observasi',
    defaultMetode: 'Tanya Jawab Observasi',
    ringkasan: 'Daftar pertanyaan lisan pendukung untuk mengklarifikasi pemahaman saat praktik.'
  },
  {
    kode: 'FR.IA.04',
    nama: 'Penjelasan Singkat Proyek Terkait Pekerjaan',
    defaultMetode: 'Kegiatan Terstruktur / Proyek',
    ringkasan: 'Penilaian terstruktur terhadap proyek terapan atau studi kasus kerja.'
  },
  {
    kode: 'FR.IA.05',
    nama: 'Pertanyaan Tertulis Pilihan Ganda',
    defaultMetode: 'Tes Tertulis (PG / CBT)',
    ringkasan: 'Butir soal objektif pilihan ganda untuk menguji pengetahuan konseptual.'
  },
  {
    kode: 'FR.IA.06',
    nama: 'Pertanyaan Tertulis Esai',
    defaultMetode: 'Tes Tertulis Esai',
    ringkasan: 'Pertanyaan uraian tertulis untuk mengukur analisis dan pemecahan masalah.'
  },
  {
    kode: 'FR.IA.07',
    nama: 'Pertanyaan Lisan',
    defaultMetode: 'Tes Lisan',
    ringkasan: 'Pertanyaan lisan terstruktur beserta kunci jawaban untuk verifikasi kompetensi.'
  },
  {
    kode: 'FR.IA.08',
    nama: 'Ceklis Verifikasi Portofolio',
    defaultMetode: 'Verifikasi Portofolio',
    ringkasan: 'Instrumen evaluasi bukti hasil karya atau dokumen portofolio asesi.'
  },
  {
    kode: 'FR.IA.09',
    nama: 'Pertanyaan Wawancara',
    defaultMetode: 'Wawancara',
    ringkasan: 'Panduan wawancara mendalam untuk mengonfirmasi bukti tidak langsung.'
  },
  {
    kode: 'FR.IA.10',
    nama: 'Klarifikasi Bukti Pihak Ketiga',
    defaultMetode: 'Verifikasi Pihak Ketiga',
    ringkasan: 'Formulir konfirmasi kompetensi asesi dari atasan/pembimbing/klien.'
  },
  {
    kode: 'FR.IA.11',
    nama: 'Ceklis Meninjau Instrumen Asesmen',
    defaultMetode: 'Peninjauan Instrumen',
    ringkasan: 'Validasi kelayakan perangkat asesmen terhadap prinsip valid, reliabel, fleksibel, adil.'
  }
];

export const METODE_ASESMEN_OPTIONS = [
  'Observasi Langsung',
  'Praktik / Demonstrasi',
  'Tanya Jawab Observasi',
  'Kegiatan Terstruktur / Proyek',
  'Tes Tertulis (PG / CBT)',
  'Tes Tertulis Esai',
  'Tes Lisan',
  'Verifikasi Portofolio',
  'Wawancara',
  'Verifikasi Pihak Ketiga',
  'Peninjauan Instrumen'
];

export const INITIAL_MASTER_MUK: MasterMUK[] = [
  {
    id: 'MUK-001',
    skemaId: 'SKM-001',
    kodeMuk: 'MUK-SKM-INFT-01',
    namaMuk: 'Master MUK Pemrogram Web (Junior Web Developer)',
    versi: '2026.1',
    penyusun: 'Pokja Pengembangan Perangkat Lunak UNINDRA',
    status: 'Aktif',
    catatan: 'Perangkat asesmen lengkap berbasis SKKNI 2019-282 untuk skema Junior Web Developer.',
    updatedAt: '2026-07-05',
    instruments: [
      {
        id: 'INS-001-01',
        kodeInstrumen: 'IA.01-WEB-01',
        jenisFRIA: 'FR.IA.01',
        namaInstrumen: 'Ceklis Observasi Implementasi Struktur Data & Logika Pemrograman Web',
        metodeAsesmen: 'Observasi Langsung',
        deskripsi: 'Mengamati kemampuan asesi memilih struktur data, menulis kode sesuai guidelines, dan menerapkan algoritma.',
        durasiMenit: 60,
        kukIds: ['KUK-001-1.1', 'KUK-001-2.1', 'KUK-003-1.1', 'KUK-003-1.2', 'KUK-004-1.1'],
        updatedAt: '2026-07-05'
      },
      {
        id: 'INS-001-02',
        kodeInstrumen: 'IA.02-WEB-01',
        jenisFRIA: 'FR.IA.02',
        namaInstrumen: 'Tugas Praktik Demonstrasi Membangun Modul Web CRUD & Debugging',
        metodeAsesmen: 'Praktik / Demonstrasi',
        deskripsi: 'Asesi diminta membangun aplikasi web dinamis, mengoptimalkan akses struktur data, dan melakukan debugging.',
        durasiMenit: 120,
        kukIds: ['KUK-001-2.1', 'KUK-001-2.2', 'KUK-004-1.2', 'KUK-005-1.1', 'KUK-006-1.1', 'KUK-006-1.2'],
        updatedAt: '2026-07-05'
      },
      {
        id: 'INS-001-03',
        kodeInstrumen: 'IA.03-WEB-01',
        jenisFRIA: 'FR.IA.03',
        namaInstrumen: 'Pertanyaan Pendukung Observasi Pemilihan Struktur Data & Spesifikasi',
        metodeAsesmen: 'Tanya Jawab Observasi',
        deskripsi: 'Klarifikasi alasan pemilihan struktur data dan kesesuaian spesifikasi teknis program.',
        durasiMenit: 20,
        kukIds: ['KUK-001-1.2', 'KUK-002-1.1', 'KUK-002-1.2'],
        updatedAt: '2026-07-05'
      },
      {
        id: 'INS-001-04',
        kodeInstrumen: 'IA.05-WEB-01',
        jenisFRIA: 'FR.IA.05',
        namaInstrumen: 'Tes Tertulis Pilihan Ganda (CBT) Konsep Algoritma, Guidelines & Dokumentasi',
        metodeAsesmen: 'Tes Tertulis (PG / CBT)',
        deskripsi: '25 butir soal pilihan ganda mencakup teori struktur data, kompleksitas algoritma, dan standar dokumentasi.',
        durasiMenit: 45,
        kukIds: ['KUK-001-1.1', 'KUK-002-1.1', 'KUK-004-1.1', 'KUK-007-1.1'],
        updatedAt: '2026-07-05'
      },
      {
        id: 'INS-001-05',
        kodeInstrumen: 'IA.08-WEB-01',
        jenisFRIA: 'FR.IA.08',
        namaInstrumen: 'Ceklis Verifikasi Portofolio Kode & Dokumentasi API',
        metodeAsesmen: 'Verifikasi Portofolio',
        deskripsi: 'Memeriksa kelengkapan komentar kode, README, dan riwayat repositori aplikasi web asesi.',
        durasiMenit: 30,
        kukIds: ['KUK-004-1.2', 'KUK-007-1.1'],
        updatedAt: '2026-07-05'
      }
    ]
  },
  {
    id: 'MUK-002',
    skemaId: 'SKM-002',
    kodeMuk: 'MUK-SKM-INFT-02',
    namaMuk: 'Master MUK Pemrogram Mobil (Mobile Application Developer)',
    versi: '2026.1',
    penyusun: 'Pokja Mobile & Cloud Computing UNINDRA',
    status: 'Aktif',
    catatan: 'Instrumen uji praktik antarmuka mobile, konsumsi REST API, dan build APK/AAB.',
    updatedAt: '2026-07-08',
    instruments: [
      {
        id: 'INS-002-01',
        kodeInstrumen: 'IA.01-MOB-01',
        jenisFRIA: 'FR.IA.01',
        namaInstrumen: 'Ceklis Observasi Perancangan UI Responsif & State Management',
        metodeAsesmen: 'Observasi Langsung',
        deskripsi: 'Mengobservasi penyusunan layout adaptif dan pengelolaan state pada perangkat bergerak.',
        durasiMenit: 45,
        kukIds: ['KUK-M01-1.1', 'KUK-M01-1.2', 'KUK-M02-1.2'],
        updatedAt: '2026-07-08'
      },
      {
        id: 'INS-002-02',
        kodeInstrumen: 'IA.02-MOB-01',
        jenisFRIA: 'FR.IA.02',
        namaInstrumen: 'Tugas Praktik Integrasi REST API & Build Paket Rilis Mobile',
        metodeAsesmen: 'Praktik / Demonstrasi',
        deskripsi: 'Membuat aplikasi mobile terhubung REST API dengan autentikasi token serta menghasilkan rilis APK.',
        durasiMenit: 120,
        kukIds: ['KUK-M02-1.1', 'KUK-M02-1.2', 'KUK-M03-1.1', 'KUK-M03-1.2'],
        updatedAt: '2026-07-08'
      },
      {
        id: 'INS-002-03',
        kodeInstrumen: 'IA.05-MOB-01',
        jenisFRIA: 'FR.IA.05',
        namaInstrumen: 'Soal Pilihan Ganda Arsitektur Mobile & Siklus Hidup Aplikasi',
        metodeAsesmen: 'Tes Tertulis (PG / CBT)',
        deskripsi: 'Evaluasi pengetahuan protokol HTTP, penyimpanan lokal aman, dan prinsip UX mobile.',
        durasiMenit: 40,
        kukIds: ['KUK-M01-1.2', 'KUK-M02-1.1', 'KUK-M03-1.1'],
        updatedAt: '2026-07-08'
      }
    ]
  },
  {
    id: 'MUK-003',
    skemaId: 'SKM-003',
    kodeMuk: 'MUK-SKM-DKV-01',
    namaMuk: 'Master MUK Desainer Grafis Muda (Junior Graphic Designer)',
    versi: '2026.1',
    penyusun: 'Pokja Desain Komunikasi Visual UNINDRA',
    status: 'Aktif',
    catatan: 'Perangkat uji berbasis studio desain grafis, eksekusi brief, dan kesiapan file cetak/digital.',
    updatedAt: '2026-07-10',
    instruments: [
      {
        id: 'INS-003-01',
        kodeInstrumen: 'IA.02-DKV-01',
        jenisFRIA: 'FR.IA.02',
        namaInstrumen: 'Tugas Praktik Pembuatan Identitas Visual & Media Promosi Sesuai Brief',
        metodeAsesmen: 'Praktik / Demonstrasi',
        deskripsi: 'Merancang poster dan media branding berdasarkan design brief hingga ekspor file siap cetak.',
        durasiMenit: 150,
        kukIds: ['KUK-D01-1.1', 'KUK-D01-1.2', 'KUK-D02-1.1', 'KUK-D03-1.1', 'KUK-D03-1.2'],
        updatedAt: '2026-07-10'
      },
      {
        id: 'INS-003-02',
        kodeInstrumen: 'IA.08-DKV-01',
        jenisFRIA: 'FR.IA.08',
        namaInstrumen: 'Ceklis Verifikasi Portofolio Karya Desain Grafis',
        metodeAsesmen: 'Verifikasi Portofolio',
        deskripsi: 'Meninjau portofolio layout, pemilihan tipografi, warna, dan standar teknis pre-press.',
        durasiMenit: 30,
        kukIds: ['KUK-D01-1.1', 'KUK-D01-1.2', 'KUK-D03-1.1'],
        updatedAt: '2026-07-10'
      },
      {
        id: 'INS-003-03',
        kodeInstrumen: 'IA.09-DKV-01',
        jenisFRIA: 'FR.IA.09',
        namaInstrumen: 'Panduan Wawancara Rasionalitas Konsep & Interpretasi Brief',
        metodeAsesmen: 'Wawancara',
        deskripsi: 'Menggali alasan konseptual pemilihan elemen visual sesuai target audiens pada brief.',
        durasiMenit: 20,
        kukIds: ['KUK-D02-1.1'],
        updatedAt: '2026-07-10'
      }
    ]
  },
  {
    id: 'MUK-004',
    skemaId: 'SKM-004',
    kodeMuk: 'MUK-SKM-INFT-03',
    namaMuk: 'Master MUK Administrator Jaringan Komputer',
    versi: '2026.1',
    penyusun: 'Pokja Infrastruktur Jaringan & Keamanan Siber UNINDRA',
    status: 'Aktif',
    catatan: 'Mengacu SKKNI 2016-321 dengan uji lab router/switch, subnetting VLSM, dan ACL.',
    updatedAt: '2026-07-12',
    instruments: [
      {
        id: 'INS-004-01',
        kodeInstrumen: 'IA.01-NET-01',
        jenisFRIA: 'FR.IA.01',
        namaInstrumen: 'Ceklis Observasi Konfigurasi VLAN, Routing & Pengujian Konektivitas',
        metodeAsesmen: 'Observasi Langsung',
        deskripsi: 'Observasi konfigurasi perangkat jaringan, verifikasi ping/traceroute, dan penerapan ACL.',
        durasiMenit: 60,
        kukIds: ['KUK-N02-1.2', 'KUK-N03-1.1', 'KUK-N03-1.2'],
        updatedAt: '2026-07-12'
      },
      {
        id: 'INS-004-02',
        kodeInstrumen: 'IA.02-NET-01',
        jenisFRIA: 'FR.IA.02',
        namaInstrumen: 'Tugas Praktik Perancangan Pengalamatan VLSM & Topologi Multi-Router',
        metodeAsesmen: 'Praktik / Demonstrasi',
        deskripsi: 'Menyusun tabel pengalamatan IP VLSM dan mengimplementasikan routing antar segmen.',
        durasiMenit: 120,
        kukIds: ['KUK-N01-1.1', 'KUK-N02-1.1', 'KUK-N02-1.2', 'KUK-N03-1.1'],
        updatedAt: '2026-07-12'
      },
      {
        id: 'INS-004-03',
        kodeInstrumen: 'IA.06-NET-01',
        jenisFRIA: 'FR.IA.06',
        namaInstrumen: 'Pertanyaan Tertulis Esai Analisis Topologi & Keamanan Gateway',
        metodeAsesmen: 'Tes Tertulis Esai',
        deskripsi: 'Studi kasus perhitungan subnetting dan perancangan kebijakan firewall.',
        durasiMenit: 45,
        kukIds: ['KUK-N01-1.1', 'KUK-N02-1.1', 'KUK-N03-1.2'],
        updatedAt: '2026-07-12'
      }
    ]
  },
  {
    id: 'MUK-005',
    skemaId: 'SKM-005',
    kodeMuk: 'MUK-SKM-DATA-01',
    namaMuk: 'Master MUK Analis Data (Data Analyst)',
    versi: '2026.1',
    penyusun: 'Pokja Data Science & Statistika Terapan UNINDRA',
    status: 'Aktif',
    catatan: 'Perangkat uji pengolahan dataset mentah, data cleaning, dan dashboard insight bisnis.',
    updatedAt: '2026-07-15',
    instruments: [
      {
        id: 'INS-005-01',
        kodeInstrumen: 'IA.02-DTA-01',
        jenisFRIA: 'FR.IA.02',
        namaInstrumen: 'Tugas Praktik Data Cleaning & Pembuatan Dashboard Visualisasi',
        metodeAsesmen: 'Praktik / Demonstrasi',
        deskripsi: 'Membersihkan dataset transaksi dengan Python/SQL dan menyajikan grafik analitik.',
        durasiMenit: 120,
        kukIds: ['KUK-DA01-1.1', 'KUK-DA01-1.2', 'KUK-DA02-1.1'],
        updatedAt: '2026-07-15'
      },
      {
        id: 'INS-005-02',
        kodeInstrumen: 'IA.07-DTA-01',
        jenisFRIA: 'FR.IA.07',
        namaInstrumen: 'Pertanyaan Lisan Presentasi Insight & Rekomendasi Bisnis',
        metodeAsesmen: 'Tes Lisan',
        deskripsi: 'Asesi mempresentasikan temuan data dan menjawab pertanyaan kritis terkait objektivitas analisis.',
        durasiMenit: 25,
        kukIds: ['KUK-DA02-1.1', 'KUK-DA02-1.2'],
        updatedAt: '2026-07-15'
      }
    ]
  },
  {
    id: 'MUK-006',
    skemaId: 'SKM-006',
    kodeMuk: 'MUK-SKM-MKT-01',
    namaMuk: 'Master MUK Spesialis Pemasaran Digital',
    versi: '2026.1',
    penyusun: 'Pokja Bisnis Digital & Komunikasi Pemasaran UNINDRA',
    status: 'Revisi',
    catatan: 'Sedang penyesuaian butir evaluasi metrik konversi kampanye iklan tahun 2026.',
    updatedAt: '2026-07-18',
    instruments: [
      {
        id: 'INS-006-01',
        kodeInstrumen: 'IA.04-MKT-01',
        jenisFRIA: 'FR.IA.04',
        namaInstrumen: 'Penjelasan Proyek Perencanaan Riset Kata Kunci & Kalender Konten',
        metodeAsesmen: 'Kegiatan Terstruktur / Proyek',
        deskripsi: 'Menilai rencana strategi konten digital, riset kata kunci, dan penetapan KPI kampanye.',
        durasiMenit: 60,
        kukIds: ['KUK-MK01-1.1', 'KUK-MK01-1.2'],
        updatedAt: '2026-07-18'
      },
      {
        id: 'INS-006-02',
        kodeInstrumen: 'IA.05-MKT-01',
        jenisFRIA: 'FR.IA.05',
        namaInstrumen: 'Tes Tertulis Pilihan Ganda Strategi SEO & Metrik Iklan (CTR, CPC, ROAS)',
        metodeAsesmen: 'Tes Tertulis (PG / CBT)',
        deskripsi: 'Menguji pemahaman perhitungan performa kampanye berbayar dan segmentasi audiens.',
        durasiMenit: 45,
        kukIds: ['KUK-MK01-1.1', 'KUK-MK02-1.1', 'KUK-MK02-1.2'],
        updatedAt: '2026-07-18'
      }
    ]
  }
];

export function extractAllKuksForSkema(skema: SkemaSertifikasi): KUKItem[] {
  const result: KUKItem[] = [];
  (skema.unitKompetensiList || []).forEach((unit) => {
    (unit.elemenList || []).forEach((el) => {
      (el.kukList || []).forEach((kuk) => {
        result.push({
          ...kuk,
          elemenId: el.id,
          kodeElemen: el.kodeElemen,
          namaElemen: el.namaElemen,
          unitId: unit.id,
          kodeUnit: unit.kodeUnit,
          judulUnit: unit.judulUnit
        });
      });
    });
  });
  return result;
}

export function createDefaultMasterMukForSkema(skema: SkemaSertifikasi): MasterMUK {
  return {
    id: `MUK-${skema.id}`,
    skemaId: skema.id,
    kodeMuk: `MUK-${skema.kodeSkema}`,
    namaMuk: `Master MUK ${skema.namaSkema}`,
    versi: '2026.1',
    penyusun: 'Pokja Skema LSP UNINDRA',
    status: 'Draft',
    catatan: `Master MUK otomatis untuk skema ${skema.namaSkema}.`,
    updatedAt: new Date().toISOString().slice(0, 10),
    instruments: []
  };
}

export function ensureMasterMukForAllSkema(
  skemaList: SkemaSertifikasi[],
  currentMuks: MasterMUK[]
): MasterMUK[] {
  const existingBySkemaId = new Map<string, MasterMUK>();
  currentMuks.forEach((m) => {
    if (!existingBySkemaId.has(m.skemaId)) {
      existingBySkemaId.set(m.skemaId, m);
    }
  });

  return skemaList.map((skema) => {
    const existing = existingBySkemaId.get(skema.id);
    return existing || createDefaultMasterMukForSkema(skema);
  });
}

const MASTER_MUK_STORAGE_KEY = 'lsp_unindra_master_muk_v1';

export function loadMasterMukList(skemaList: SkemaSertifikasi[]): MasterMUK[] {
  try {
    const raw = localStorage.getItem(MASTER_MUK_STORAGE_KEY);
    if (!raw) {
      return ensureMasterMukForAllSkema(skemaList, INITIAL_MASTER_MUK);
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return ensureMasterMukForAllSkema(skemaList, INITIAL_MASTER_MUK);
    }
    return ensureMasterMukForAllSkema(skemaList, parsed);
  } catch {
    return ensureMasterMukForAllSkema(skemaList, INITIAL_MASTER_MUK);
  }
}

export function saveMasterMukList(list: MasterMUK[]): void {
  try {
    localStorage.setItem(MASTER_MUK_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}
