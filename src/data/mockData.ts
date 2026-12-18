import {
  SkemaSertifikasi,
  SkemaDokumenRecord,
  Asesi,
  Asesor,
  JadwalUji,
  TUK,
  SertifikatData,
  APL01Data,
  MAPA01Data,
  MAPA02Data
} from '../types';

export const INITIAL_MAIN_FIVE_SKEMA: SkemaSertifikasi[] = [
  {
    id: 'SKM-MAIN-01',
    kodeSkema: '',
    namaSkema: 'Digital Marketing',
    nomorRegistrasi: '',
    versi: '1.0',
    jenjangKualifikasi: '',
    tanggalBerlaku: '',
    dokumenSkemaPdf: '',
    dokumenSkemaNama: '',
    isMainInitial: true,
    kategori: 'Bisnis & Pemasaran',
    level: 4,
    jumlahUnit: 0,
    biaya: 0,
    status: 'Aktif',
    deskripsi: 'Kompetensi pemasaran digital, strategi media sosial, dan kampanye digital.',
    persyaratan: [],
    kelompokKerjaList: [],
    unitKompetensiList: []
  },
  {
    id: 'SKM-MAIN-02',
    kodeSkema: '',
    namaSkema: 'Desainer Grafis Muda',
    nomorRegistrasi: '',
    versi: '1.0',
    jenjangKualifikasi: '',
    tanggalBerlaku: '',
    dokumenSkemaPdf: '',
    dokumenSkemaNama: '',
    isMainInitial: true,
    kategori: 'Desain Komunikasi Visual',
    level: 3,
    jumlahUnit: 0,
    biaya: 0,
    status: 'Aktif',
    deskripsi: 'Kompetensi desain visual dan komunikasi grafis.',
    persyaratan: [],
    kelompokKerjaList: [],
    unitKompetensiList: []
  },
  {
    id: 'SKM-MAIN-03',
    kodeSkema: '',
    namaSkema: 'Asisten Pengembang Web',
    nomorRegistrasi: '',
    versi: '1.0',
    jenjangKualifikasi: '',
    tanggalBerlaku: '',
    dokumenSkemaPdf: '',
    dokumenSkemaNama: '',
    isMainInitial: true,
    kategori: 'Teknologi Informasi',
    level: 4,
    jumlahUnit: 0,
    biaya: 0,
    status: 'Aktif',
    deskripsi: 'Kompetensi pembuatan, pengelolaan, dan pengembangan dasar situs web.',
    persyaratan: [],
    kelompokKerjaList: [],
    unitKompetensiList: []
  },
  {
    id: 'SKM-MAIN-04',
    kodeSkema: '',
    namaSkema: 'Supervisor Insinyur Data',
    nomorRegistrasi: '',
    versi: '1.0',
    jenjangKualifikasi: '',
    tanggalBerlaku: '',
    dokumenSkemaPdf: '',
    dokumenSkemaNama: '',
    isMainInitial: true,
    kategori: 'Data Science & Analytics',
    level: 5,
    jumlahUnit: 0,
    biaya: 0,
    status: 'Aktif',
    deskripsi:
      'Kompetensi pengelolaan dan rekayasa data, dengan referensi skema Associate Data Engineer berlisensi BNSP yang harus diverifikasi.',
    persyaratan: [],
    kelompokKerjaList: [],
    unitKompetensiList: []
  },
  {
    id: 'SKM-MAIN-05',
    kodeSkema: '',
    namaSkema: 'Staf Operator Perkantoran',
    nomorRegistrasi: '',
    versi: '1.0',
    jenjangKualifikasi: '',
    tanggalBerlaku: '',
    dokumenSkemaPdf: '',
    dokumenSkemaNama: '',
    isMainInitial: true,
    kategori: 'Administrasi Perkantoran',
    level: 3,
    jumlahUnit: 0,
    biaya: 0,
    status: 'Aktif',
    deskripsi: 'Kompetensi administrasi dan operasional perkantoran.',
    persyaratan: [],
    kelompokKerjaList: [],
    unitKompetensiList: []
  }
];

export const INITIAL_SKEMA_DOKUMEN: SkemaDokumenRecord[] = [];

export const INITIAL_SKEMA: SkemaSertifikasi[] = [
  ...INITIAL_MAIN_FIVE_SKEMA,
  {
    id: 'SKM-001',
    kodeSkema: 'SKM-INFT-01',
    namaSkema: 'Pemrogram Web (Junior Web Developer)',
    kategori: 'Teknologi Informasi',
    level: 4,
    jumlahUnit: 7,
    biaya: 550000,
    status: 'Aktif',
    deskripsi: 'Skema sertifikasi kompetensi untuk jabatan kerja Junior Web Developer tingkat nasional berbasis SKKNI Bidang Pemrograman Web.',
    persyaratan: [
      'Mahasiswa UNINDRA minimal semester 5 prodi Informatika/SI/Pendidikan Informatika',
      'Lulus mata kuliah Pemrograman Web / Algoritma & Pemrograman',
      'Menyerahkan Portofolio Aplikasi Web / Project Mandiri',
      'Pas Foto 3x4 Latar Belakang Merah'
    ],
    unitKompetensiList: [
      {
        id: 'U-01',
        kodeUnit: 'J.620100.004.01',
        judulUnit: 'Menggunakan Struktur Data',
        standarSkkni: 'SKKNI 2019-282',
        jumlahElemen: 2,
        elemenList: [
          {
            id: 'E-01-01',
            kodeElemen: '01',
            namaElemen: 'Mengidentifikasi konsep data dan struktur data',
            kukList: [
              { id: 'KUK-001-1.1', kodeKuk: '1.1', deskripsi: 'Konsep data dan struktur data diidentifikasi sesuai dengan konteks permasalahan.', elemenId: 'E-01-01', unitId: 'U-01' },
              { id: 'KUK-001-1.2', kodeKuk: '1.2', deskripsi: 'Alternatif struktur data dibandingkan kelebihan dan kekurangannya untuk konteks permasalahan yang diselesaikan.', elemenId: 'E-01-01', unitId: 'U-01' }
            ]
          },
          {
            id: 'E-01-02',
            kodeElemen: '02',
            namaElemen: 'Menerapkan struktur data dan akses terhadap struktur data tersebut',
            kukList: [
              { id: 'KUK-001-2.1', kodeKuk: '2.1', deskripsi: 'Struktur data diimplementasikan sesuai dengan bahasa pemrograman yang dipergunakan.', elemenId: 'E-01-02', unitId: 'U-01' },
              { id: 'KUK-001-2.2', kodeKuk: '2.2', deskripsi: 'Akses terhadap data dinyatakan dalam algoritma yang efisiensi sesuai bahasa pemrograman yang dipakai.', elemenId: 'E-01-02', unitId: 'U-01' }
            ]
          }
        ]
      },
      {
        id: 'U-02',
        kodeUnit: 'J.620100.009.01',
        judulUnit: 'Menggunakan Spesifikasi Kode Program',
        standarSkkni: 'SKKNI 2019-282',
        jumlahElemen: 2,
        elemenList: [
          {
            id: 'E-02-01',
            kodeElemen: '01',
            namaElemen: 'Mengidentifikasi spesifikasi program sesuai kebutuhan',
            kukList: [
              { id: 'KUK-002-1.1', kodeKuk: '1.1', deskripsi: 'Spesifikasi program yang relevan dengan kebutuhan diidentifikasi dengan tepat.', elemenId: 'E-02-01', unitId: 'U-02' },
              { id: 'KUK-002-1.2', kodeKuk: '1.2', deskripsi: 'Kesesuaian metode pengembangan program dengan spesifikasi dianalisis.', elemenId: 'E-02-01', unitId: 'U-02' }
            ]
          }
        ]
      },
      {
        id: 'U-03',
        kodeUnit: 'J.620100.010.01',
        judulUnit: 'Menerapkan Perintah Pemrograman Dasar',
        standarSkkni: 'SKKNI 2019-282',
        jumlahElemen: 2,
        elemenList: [
          {
            id: 'E-03-01',
            kodeElemen: '01',
            namaElemen: 'Menerapkan perintah eksekusi bahasa pemrograman berbasis teks, grafik, dan multimedia',
            kukList: [
              { id: 'KUK-003-1.1', kodeKuk: '1.1', deskripsi: 'Tipe data, variabel, dan konstanta diidentifikasi sesuai bahasa pemrograman.', elemenId: 'E-03-01', unitId: 'U-03' },
              { id: 'KUK-003-1.2', kodeKuk: '1.2', deskripsi: 'Kontrol percabangan dan perulangan program dibuat sesuai logika bisnis aplikasi web.', elemenId: 'E-03-01', unitId: 'U-03' }
            ]
          }
        ]
      },
      {
        id: 'U-04',
        kodeUnit: 'J.620100.016.01',
        judulUnit: 'Menulis Kode dengan Prinsip Sesuai Guidelines',
        standarSkkni: 'SKKNI 2019-282',
        jumlahElemen: 2,
        elemenList: [
          {
            id: 'E-04-01',
            kodeElemen: '01',
            namaElemen: 'Menerapkan coding guidelines dan best practices',
            kukList: [
              { id: 'KUK-004-1.1', kodeKuk: '1.1', deskripsi: 'Kode program ditulis mengikuti standar penulisan (coding guidelines) yang berlaku.', elemenId: 'E-04-01', unitId: 'U-04' },
              { id: 'KUK-004-1.2', kodeKuk: '1.2', deskripsi: 'Struktur modular fungsi dan komponen diorganisasikan agar mudah dipelihara.', elemenId: 'E-04-01', unitId: 'U-04' }
            ]
          }
        ]
      },
      {
        id: 'U-05',
        kodeUnit: 'J.620100.017.02',
        judulUnit: 'Implementasi Algoritma Pemrograman',
        standarSkkni: 'SKKNI 2019-282',
        jumlahElemen: 2,
        elemenList: [
          {
            id: 'E-05-01',
            kodeElemen: '01',
            namaElemen: 'Menjelaskan varian dan invarian algoritma serta kompleksitasnya',
            kukList: [
              { id: 'KUK-005-1.1', kodeKuk: '1.1', deskripsi: 'Algoritma pencarian dan pengurutan diimplementasikan ke dalam kode aplikasi web.', elemenId: 'E-05-01', unitId: 'U-05' }
            ]
          }
        ]
      },
      {
        id: 'U-06',
        kodeUnit: 'J.620100.019.01',
        judulUnit: 'Melakukan Debugging Program Web',
        standarSkkni: 'SKKNI 2019-282',
        jumlahElemen: 2,
        elemenList: [
          {
            id: 'E-06-01',
            kodeElemen: '01',
            namaElemen: 'Mempersiapkan dan memperbaiki kesalahan kode program',
            kukList: [
              { id: 'KUK-006-1.1', kodeKuk: '1.1', deskripsi: 'Kesalahan sintaks dan logika program diidentifikasi menggunakan perangkat debugging.', elemenId: 'E-06-01', unitId: 'U-06' },
              { id: 'KUK-006-1.2', kodeKuk: '1.2', deskripsi: 'Perbaikan bug diverifikasi ulang sehingga program berjalan sesuai skenario uji.', elemenId: 'E-06-01', unitId: 'U-06' }
            ]
          }
        ]
      },
      {
        id: 'U-07',
        kodeUnit: 'J.620100.023.01',
        judulUnit: 'Membuat Dokumen Kode Program',
        standarSkkni: 'SKKNI 2019-282',
        jumlahElemen: 2,
        elemenList: [
          {
            id: 'E-07-01',
            kodeElemen: '01',
            namaElemen: 'Mendokumentasikan modul dan fungsi program',
            kukList: [
              { id: 'KUK-007-1.1', kodeKuk: '1.1', deskripsi: 'Komentar dokumentasi pada fungsi, class, dan endpoint dibuat secara lengkap.', elemenId: 'E-07-01', unitId: 'U-07' }
            ]
          }
        ]
      }
    ]
  },
  {
    id: 'SKM-002',
    kodeSkema: 'SKM-INFT-02',
    namaSkema: 'Pemrogram Mobil (Mobile Application Developer)',
    kategori: 'Teknologi Informasi',
    level: 5,
    jumlahUnit: 3,
    biaya: 500000,
    status: 'Aktif',
    deskripsi: 'Sertifikasi kompetensi pengembang aplikasi mobile berbasis Android/iOS mengacu standar industri.',
    persyaratan: [
      'Mahasiswa aktif UNINDRA minimal semester 5',
      'Lulus MK Pemrograman Perangkat Bergerak',
      'Memiliki portofolio APK / Project App'
    ],
    kelompokKerjaList: [
      {
        id: 'POKJA-M01',
        kodePokja: 'PK-01',
        namaPokja: 'Kelompok Kerja 1: Antarmuka & Pengalaman Pengguna Mobile',
        deskripsi: 'Fokus pada perancangan layout responsif dan interaksi aplikasi.'
      },
      {
        id: 'POKJA-M02',
        kodePokja: 'PK-02',
        namaPokja: 'Kelompok Kerja 2: Integrasi Layanan API & Rilis Aplikasi',
        deskripsi: 'Fokus pada integrasi REST API, pengujian, dan build paket APK/AAB.'
      }
    ],
    unitKompetensiList: [
      {
        id: 'U-M01',
        kodeUnit: 'J.620100.025.02',
        judulUnit: 'Merancang Antarmuka Pengguna Aplikasi Mobile',
        standarSkkni: 'SKKNI 2019-282',
        jumlahElemen: 2,
        kelompokKerjaId: 'POKJA-M01',
        elemenList: [
          {
            id: 'E-M01-01',
            kodeElemen: '01',
            namaElemen: 'Menyusun tata letak responsif perangkat bergerak',
            kukList: [
              { id: 'KUK-M01-1.1', kodeKuk: '1.1', deskripsi: 'Komponen navigasi dan layout antarmuka mobile dibuat responsif sesuai ukuran layar.', elemenId: 'E-M01-01', unitId: 'U-M01' },
              { id: 'KUK-M01-1.2', kodeKuk: '1.2', deskripsi: 'Pedoman aksesibilitas dan interaksi sentuh diterapkan pada rancangan layar.', elemenId: 'E-M01-01', unitId: 'U-M01' }
            ]
          }
        ]
      },
      {
        id: 'U-M02',
        kodeUnit: 'J.620100.026.02',
        judulUnit: 'Mengintegrasikan Aplikasi Mobile dengan Layanan REST API',
        standarSkkni: 'SKKNI 2019-282',
        jumlahElemen: 2,
        kelompokKerjaId: 'POKJA-M02',
        elemenList: [
          {
            id: 'E-M02-01',
            kodeElemen: '01',
            namaElemen: 'Mengelola pertukaran data JSON dan autentikasi token',
            kukList: [
              { id: 'KUK-M02-1.1', kodeKuk: '1.1', deskripsi: 'Permintaan HTTP asinkron ke endpoint REST API diimplementasikan dengan penanganan error.', elemenId: 'E-M02-01', unitId: 'U-M02' },
              { id: 'KUK-M02-1.2', kodeKuk: '1.2', deskripsi: 'Penyimpanan state dan cache lokal pada perangkat dikelola secara aman.', elemenId: 'E-M02-01', unitId: 'U-M02' }
            ]
          }
        ]
      },
      {
        id: 'U-M03',
        kodeUnit: 'J.620100.027.01',
        judulUnit: 'Melakukan Pengujian & Build Rilis Aplikasi Mobile',
        standarSkkni: 'SKKNI 2019-282',
        jumlahElemen: 1,
        kelompokKerjaId: 'POKJA-M02',
        elemenList: [
          {
            id: 'E-M03-01',
            kodeElemen: '01',
            namaElemen: 'Menjalankan pengujian fungsional dan menghasilkan paket rilis',
            kukList: [
              { id: 'KUK-M03-1.1', kodeKuk: '1.1', deskripsi: 'Aplikasi diuji pada emulator dan perangkat fisik tanpa crash fatal.', elemenId: 'E-M03-01', unitId: 'U-M03' },
              { id: 'KUK-M03-1.2', kodeKuk: '1.2', deskripsi: 'Paket APK/AAB bertanda tangan digital dihasilkan siap distribusi.', elemenId: 'E-M03-01', unitId: 'U-M03' }
            ]
          }
        ]
      }
    ]
  },
  {
    id: 'SKM-003',
    kodeSkema: 'SKM-DKV-01',
    namaSkema: 'Desainer Grafis Muda (Junior Graphic Designer)',
    kategori: 'Desain Komunikasi Visual',
    level: 3,
    jumlahUnit: 3,
    biaya: 400000,
    status: 'Aktif',
    deskripsi: 'Sertifikasi kualifikasi nasional desainer visual grafis, branding, & media cetak/digital.',
    persyaratan: [
      'Mahasiswa DKV / Arsitektur UNINDRA',
      'Portofolio karya desain (Katalog / Brand Identity)'
    ],
    unitKompetensiList: [
      {
        id: 'U-D01',
        kodeUnit: 'M.74100.001.02',
        judulUnit: 'Mengaplikasikan Prinsip Dasar Desain',
        standarSkkni: 'SKKNI 2016-301',
        jumlahElemen: 2,
        elemenList: [
          {
            id: 'E-D01-01',
            kodeElemen: '01',
            namaElemen: 'Menerapkan materi informasi yang berkaitan dengan pengetahuan dasar desain',
            kukList: [
              { id: 'KUK-D01-1.1', kodeKuk: '1.1', deskripsi: 'Prinsip komposisi, keseimbangan, ritme, dan hirarki visual diterapkan pada karya grafis.', elemenId: 'E-D01-01', unitId: 'U-D01' },
              { id: 'KUK-D01-1.2', kodeKuk: '1.2', deskripsi: 'Tipografi dan palet warna dipilih sesuai karakter pesan komunikasi visual.', elemenId: 'E-D01-01', unitId: 'U-D01' }
            ]
          }
        ]
      },
      {
        id: 'U-D02',
        kodeUnit: 'M.74100.005.02',
        judulUnit: 'Menerapkan Design Brief',
        standarSkkni: 'SKKNI 2016-301',
        jumlahElemen: 1,
        elemenList: [
          {
            id: 'E-D02-01',
            kodeElemen: '01',
            namaElemen: 'Menganalisis kebutuhan brief klien ke dalam konsep visual',
            kukList: [
              { id: 'KUK-D02-1.1', kodeKuk: '1.1', deskripsi: 'Tujuan desain, target audiens, dan media publikasi dirumuskan berdasarkan design brief.', elemenId: 'E-D02-01', unitId: 'U-D02' }
            ]
          }
        ]
      },
      {
        id: 'U-D03',
        kodeUnit: 'M.74100.009.02',
        judulUnit: 'Mengoperasikan Perangkat Lunak Desain',
        standarSkkni: 'SKKNI 2016-301',
        jumlahElemen: 1,
        elemenList: [
          {
            id: 'E-D03-01',
            kodeElemen: '01',
            namaElemen: 'Membuat aset vektor dan bitmap siap produksi cetak dan digital',
            kukList: [
              { id: 'KUK-D03-1.1', kodeKuk: '1.1', deskripsi: 'File master desain diekspor sesuai standar resolusi dan profil warna (CMYK/RGB).', elemenId: 'E-D03-01', unitId: 'U-D03' },
              { id: 'KUK-D03-1.2', kodeKuk: '1.2', deskripsi: 'Layer, bleed, dan margin cetak diatur dengan presisi.', elemenId: 'E-D03-01', unitId: 'U-D03' }
            ]
          }
        ]
      }
    ]
  },
  {
    id: 'SKM-004',
    kodeSkema: 'SKM-INFT-03',
    namaSkema: 'Administrator Jaringan Komputer (Network Administrator)',
    kategori: 'Jaringan & Infrastruktur',
    level: 5,
    jumlahUnit: 3,
    biaya: 500000,
    status: 'Aktif',
    deskripsi: 'Kompetensi perancangan, konfigurasi routing switching, dan keamanan jaringan LAN/WAN.',
    persyaratan: [
      'Mahasiswa Teknik Informatika / Pendidikan Informatika',
      'Transkrip Nilai Jaringan Komputer minimal B'
    ],
    kelompokKerjaList: [
      {
        id: 'POKJA-N01',
        kodePokja: 'PK-01',
        namaPokja: 'Kelompok Kerja 1: Analisis & Perancangan Topologi Jaringan',
        deskripsi: 'Survei kebutuhan bandwidth dan perencanaan pengalamatan IP/VLAN.'
      },
      {
        id: 'POKJA-N02',
        kodePokja: 'PK-02',
        namaPokja: 'Kelompok Kerja 2: Konfigurasi Routing & Keamanan Gateway',
        deskripsi: 'Implementasi routing antar segmen serta kebijakan keamanan ACL/Firewall.'
      }
    ],
    unitKompetensiList: [
      {
        id: 'U-N01',
        kodeUnit: 'J.611000.001.01',
        judulUnit: 'Mengumpulkan Kebutuhan Teknis Pengguna yang Menggunakan Jaringan',
        standarSkkni: 'SKKNI 2016-321',
        jumlahElemen: 1,
        kelompokKerjaId: 'POKJA-N01',
        elemenList: [
          {
            id: 'E-N01-01',
            kodeElemen: '01',
            namaElemen: 'Melakukan survei dan pendataan kebutuhan bandwidth serta segmen jaringan',
            kukList: [
              { id: 'KUK-N01-1.1', kodeKuk: '1.1', deskripsi: 'Daftar kebutuhan pengguna, jumlah node, dan aplikasi layanan jaringan terdokumentasi.', elemenId: 'E-N01-01', unitId: 'U-N01' }
            ]
          }
        ]
      },
      {
        id: 'U-N02',
        kodeUnit: 'J.611000.004.01',
        judulUnit: 'Merancang Pengalamatan Jaringan',
        standarSkkni: 'SKKNI 2016-321',
        jumlahElemen: 1,
        kelompokKerjaId: 'POKJA-N01',
        elemenList: [
          {
            id: 'E-N02-01',
            kodeElemen: '01',
            namaElemen: 'Menghitung subnetting VLSM dan pemetaan VLAN',
            kukList: [
              { id: 'KUK-N02-1.1', kodeKuk: '1.1', deskripsi: 'Alokasi IP Address dan subnet mask dihitung sesuai jumlah host tiap segmen.', elemenId: 'E-N02-01', unitId: 'U-N02' },
              { id: 'KUK-N02-1.2', kodeKuk: '1.2', deskripsi: 'Skema segmentasi VLAN dirancang untuk memisahkan trafik manajemen dan pengguna.', elemenId: 'E-N02-01', unitId: 'U-N02' }
            ]
          }
        ]
      },
      {
        id: 'U-N03',
        kodeUnit: 'J.611000.012.02',
        judulUnit: 'Mengkonfigurasi Routing pada Perangkat Jaringan Antar Autonomous System',
        standarSkkni: 'SKKNI 2016-321',
        jumlahElemen: 1,
        kelompokKerjaId: 'POKJA-N02',
        elemenList: [
          {
            id: 'E-N03-01',
            kodeElemen: '01',
            namaElemen: 'Mengimplementasikan routing statis, dinamis, dan aturan firewall dasar',
            kukList: [
              { id: 'KUK-N03-1.1', kodeKuk: '1.1', deskripsi: 'Tabel routing antar segmen terkonfigurasi dan teruji konektivitas end-to-end.', elemenId: 'E-N03-01', unitId: 'U-N03' },
              { id: 'KUK-N03-1.2', kodeKuk: '1.2', deskripsi: 'Kebijakan filter paket (ACL/Firewall) diterapkan untuk mengamankan gateway jaringan.', elemenId: 'E-N03-01', unitId: 'U-N03' }
            ]
          }
        ]
      }
    ]
  },
  {
    id: 'SKM-005',
    kodeSkema: 'SKM-DATA-01',
    namaSkema: 'Analis Data (Data Analyst)',
    kategori: 'Data Science & Analytics',
    level: 6,
    jumlahUnit: 2,
    biaya: 550000,
    status: 'Aktif',
    deskripsi: 'Sertifikasi pemrosesan data, pembersihan, eksplorasi visualisasi, dan laporan intelijen bisnis.',
    persyaratan: [
      'Mahasiswa Teknik Informatika / MIPA / Teknik Industri',
      'Memiliki sertifikat/project analisis data'
    ],
    kelompokKerjaList: [
      {
        id: 'POKJA-DA01',
        kodePokja: 'PK-01',
        namaPokja: 'Kelompok Kerja 1: Pra-Pemrosesan & Pembersihan Dataset',
        deskripsi: 'Validasi integritas, normalisasi format, dan pembersihan anomali data.'
      },
      {
        id: 'POKJA-DA02',
        kodePokja: 'PK-02',
        namaPokja: 'Kelompok Kerja 2: Visualisasi & Pelaporan Intelijen Bisnis',
        deskripsi: 'Pemilihan grafik analitik dan penyusunan rekomendasi strategis.'
      }
    ],
    unitKompetensiList: [
      {
        id: 'U-DA01',
        kodeUnit: 'J.62DTA00.005.1',
        judulUnit: 'Menelaah dan Membersihkan Data (Data Cleaning)',
        standarSkkni: 'SKKNI 2020-299',
        jumlahElemen: 1,
        kelompokKerjaId: 'POKJA-DA01',
        elemenList: [
          {
            id: 'E-DA01-01',
            kodeElemen: '01',
            namaElemen: 'Menangani missing values, duplikasi, dan normalisasi format data',
            kukList: [
              { id: 'KUK-DA01-1.1', kodeKuk: '1.1', deskripsi: 'Anomali data, nilai kosong, dan duplikasi diidentifikasi menggunakan skrip analitik.', elemenId: 'E-DA01-01', unitId: 'U-DA01' },
              { id: 'KUK-DA01-1.2', kodeKuk: '1.2', deskripsi: 'Dataset bersih dihasilkan dengan dokumentasi transformasi yang dapat direproduksi.', elemenId: 'E-DA01-01', unitId: 'U-DA01' }
            ]
          }
        ]
      },
      {
        id: 'U-DA02',
        kodeUnit: 'J.62DTA00.011.1',
        judulUnit: 'Membuat Visualisasi dan Laporan Hasil Analisis Data',
        standarSkkni: 'SKKNI 2020-299',
        jumlahElemen: 1,
        kelompokKerjaId: 'POKJA-DA02',
        elemenList: [
          {
            id: 'E-DA02-01',
            kodeElemen: '01',
            namaElemen: 'Menyajikan grafik analitik dan insight pengambilan keputusan',
            kukList: [
              { id: 'KUK-DA02-1.1', kodeKuk: '1.1', deskripsi: 'Jenis grafik visualisasi dipilih secara tepat sesuai karakteristik distribusi data.', elemenId: 'E-DA02-01', unitId: 'U-DA02' },
              { id: 'KUK-DA02-1.2', kodeKuk: '1.2', deskripsi: 'Ringkasan temuan dan rekomendasi bisnis disampaikan secara akurat dan objektif.', elemenId: 'E-DA02-01', unitId: 'U-DA02' }
            ]
          }
        ]
      }
    ]
  },
  {
    id: 'SKM-006',
    kodeSkema: 'SKM-MKT-01',
    namaSkema: 'Spesialis Pemasaran Digital (Digital Marketing Specialist)',
    kategori: 'Bisnis & Pemasaran',
    level: 4,
    jumlahUnit: 2,
    biaya: 400000,
    status: 'Aktif',
    deskripsi: 'Kompetensi strategi SEO, Social Media Ads, Content Strategy, dan Analytics.',
    persyaratan: [
      'Mahasiswa Komunikasi / Bisnis / Manajemen UNINDRA'
    ],
    unitKompetensiList: [
      {
        id: 'U-MK01',
        kodeUnit: 'M.70MKT00.009.2',
        judulUnit: 'Merencanakan Riset Pasar dan Strategi Konten Digital',
        standarSkkni: 'SKKNI 2020-124',
        jumlahElemen: 1,
        elemenList: [
          {
            id: 'E-MK01-01',
            kodeElemen: '01',
            namaElemen: 'Menyusun persona audiens dan kalender editorial pemasaran',
            kukList: [
              { id: 'KUK-MK01-1.1', kodeKuk: '1.1', deskripsi: 'Riset kata kunci dan segmentasi target audiens terdokumentasi sesuai tujuan kampanye.', elemenId: 'E-MK01-01', unitId: 'U-MK01' },
              { id: 'KUK-MK01-1.2', kodeKuk: '1.2', deskripsi: 'Rencana konten lintas kanal digital dijadwalkan dengan indikator KPI yang terukur.', elemenId: 'E-MK01-01', unitId: 'U-MK01' }
            ]
          }
        ]
      },
      {
        id: 'U-MK02',
        kodeUnit: 'M.70MKT00.014.2',
        judulUnit: 'Mengelola Kampanye Iklan Digital dan Evaluasi Metrik Konversi',
        standarSkkni: 'SKKNI 2020-124',
        jumlahElemen: 1,
        elemenList: [
          {
            id: 'E-MK02-01',
            kodeElemen: '01',
            namaElemen: 'Mengoptimalkan performa iklan berbayar berdasarkan metrik CTR & ROAS',
            kukList: [
              { id: 'KUK-MK02-1.1', kodeKuk: '1.1', deskripsi: 'Penargetan audiens dan anggaran kampanye iklan dikonfigurasi sesuai objektif konversi.', elemenId: 'E-MK02-01', unitId: 'U-MK02' },
              { id: 'KUK-MK02-1.2', kodeKuk: '1.2', deskripsi: 'Laporan evaluasi metrik kinerja kampanye (CTR, CPC, ROAS) disusun untuk optimasi.', elemenId: 'E-MK02-01', unitId: 'U-MK02' }
            ]
          }
        ]
      }
    ]
  }
];

export const INITIAL_ASESI: Asesi[] = [
  {
    id: 'ASI-2026-001',
    no: 1,
    npm: '202243500123',
    nik: '3174092104010003',
    nama: 'Rizky Pratama Kurniawan',
    email: 'rizky.pratama@unindra.ac.id',
    phone: '081298765432',
    prodi: 'Teknik Informatika (S1)',
    skemaId: 'SKM-001',
    namaSkema: 'Pemrogram Web (Junior Web Developer)',
    lsp: 'LSP P1 UNINDRA',
    statusAPL01: 'Terverifikasi',
    statusVerifikasi: 'Terverifikasi',
    statusAPL02: 'Mandiri Kompeten',
    statusAsesmen: 'Kompeten (K)',
    asesorPenguji: 'Dr. Ir. Hendra Saputra, M.T.',
    pekerjaan: 'Mahasiswa / Web Developer Intern',
    pendidikan: 'S1 Teknik Informatika',
    alamatKtp: 'Jl. Raya Lenteng Agung No. 42, Jagakarsa, Jakarta Selatan',
    alamatTinggal: 'Jl. Raya Lenteng Agung No. 42, Jagakarsa, Jakarta Selatan',
    tanggalDaftar: '2026-07-10',
    fotoUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80'
  },
  {
    id: 'ASI-2026-002',
    no: 2,
    npm: '202243500245',
    nik: '3175035508020007',
    nama: 'Siti Nurhaliza Aulia',
    email: 'siti.aulia@unindra.ac.id',
    phone: '085711223344',
    prodi: 'Desain Komunikasi Visual (S1)',
    skemaId: 'SKM-003',
    namaSkema: 'Desainer Grafis Muda (Junior Graphic Designer)',
    lsp: 'LSP P1 UNINDRA',
    statusAPL01: 'Terverifikasi',
    statusVerifikasi: 'Terverifikasi',
    statusAPL02: 'Terverifikasi',
    statusAsesmen: 'Proses Asesmen',
    asesorPenguji: 'Ahmad Nasobandi, S.Kom., M.Pd.',
    pekerjaan: 'Freelance Graphic Designer',
    pendidikan: 'S1 Desain Komunikasi Visual',
    alamatKtp: 'Jl. Raya Bogor KM 24, Ciracas, Jakarta Timur',
    alamatTinggal: 'Jl. Nangka No. 12, Tanjung Barat, Jakarta Selatan',
    tanggalDaftar: '2026-07-15',
    fotoUrl: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80'
  },
  {
    id: 'ASI-2026-003',
    no: 3,
    npm: '202243500389',
    nik: '3276021403010011',
    nama: 'Ahmad Fauzi Rahmad',
    email: 'fauzi.rahmad@unindra.ac.id',
    phone: '081388990011',
    prodi: 'Pendidikan Informatika (S1)',
    skemaId: 'SKM-004',
    namaSkema: 'Administrator Jaringan Komputer (Network Administrator)',
    lsp: 'LSP P1 UNINDRA',
    statusAPL01: 'Pending',
    statusVerifikasi: 'Pending',
    statusAPL02: 'Belum Asesmen',
    statusAsesmen: 'Belum Diuji',
    asesorPenguji: 'Agus Gunawan, S.T., M.T.',
    pekerjaan: 'IT Support',
    pendidikan: 'S1 Pendidikan Informatika',
    alamatKtp: 'Jl. Margonda Raya No. 88, Beji, Kota Depok',
    alamatTinggal: 'Jl. Margonda Raya No. 88, Beji, Kota Depok',
    tanggalDaftar: '2026-07-28',
    fotoUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80'
  },
  {
    id: 'ASI-2026-004',
    no: 4,
    npm: '202143500901',
    nik: '3174046109000004',
    nama: 'Dewi Anjani Pertiwi',
    email: 'dewi.anjani@unindra.ac.id',
    phone: '081900112233',
    prodi: 'Teknik Informatika (S1)',
    skemaId: 'SKM-002',
    namaSkema: 'Pemrogram Mobil (Mobile Application Developer)',
    lsp: 'LSP P1 UNINDRA',
    statusAPL01: 'Terverifikasi',
    statusVerifikasi: 'Terverifikasi',
    statusAPL02: 'Mandiri Kompeten',
    statusAsesmen: 'Kompeten (K)',
    asesorPenguji: 'Ir. Ratna Dewi, M.Kom.',
    pekerjaan: 'Mobile App Developer',
    pendidikan: 'S1 Teknik Informatika',
    alamatKtp: 'Jl. TB Simatupang Kav. 18, Pasar Minggu, Jakarta Selatan',
    alamatTinggal: 'Jl. TB Simatupang Kav. 18, Pasar Minggu, Jakarta Selatan',
    tanggalDaftar: '2026-06-20',
    fotoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
  },
  {
    id: 'ASI-2026-005',
    no: 5,
    npm: '202243500512',
    nik: '3275011911010009',
    nama: 'Bagas Aditya Putra',
    email: 'bagas.aditya@unindra.ac.id',
    phone: '081233445566',
    prodi: 'Teknik Industri (S1)',
    skemaId: 'SKM-005',
    namaSkema: 'Analis Data (Data Analyst)',
    lsp: 'LSP P1 UNINDRA',
    statusAPL01: 'Terverifikasi',
    statusVerifikasi: 'Terverifikasi',
    statusAPL02: 'Mandiri Kompeten',
    statusAsesmen: 'Belum Diuji',
    asesorPenguji: 'Dr. Ir. Hendra Saputra, M.T.',
    pekerjaan: 'Junior Data Analyst',
    pendidikan: 'S1 Teknik Industri',
    alamatKtp: 'Jl. Cut Meutia No. 55, Bekasi Timur, Kota Bekasi',
    alamatTinggal: 'Jl. Raya Tengah No. 21, Pasar Rebo, Jakarta Timur',
    tanggalDaftar: '2026-08-01',
    fotoUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80'
  }
];

export const INITIAL_ASESOR: Asesor[] = [
  {
    id: 'ASR-001',
    no: 1,
    lsp: 'LSP P1 Universitas Indraprasta PGRI',
    noReg: 'MET.000.002938 2021',
    nama: 'Dr. Ir. Hendra Saputra, M.T.',
    alamatKtpProvinsi: 'DKI Jakarta',
    alamatKtpKabKota: 'Jakarta Selatan',
    alamatKtp: 'Jl. Nangka No. 58C, Tanjung Barat, Jagakarsa',
    statusTempatTinggal: 'Milik Sendiri',
    alamatTinggalProvinsi: 'DKI Jakarta',
    alamatTinggalKabKota: 'Jakarta Selatan',
    alamatTinggal: 'Jl. Nangka No. 58C, Tanjung Barat, Jagakarsa',
    email: 'hendra.saputra@unindra.ac.id',
    phone: '0811882233',
    nip: '197804122005011002',
    negara: 'Indonesia',
    pendidikan: 'S3 Teknik Informatika',
    pekerjaan: 'Dosen / Asesor Kompetensi',
    nomerMet: 'MET.000.002938 2021',
    nomerBlanko: 'BNSP-BLK-2021-002938',
    nomerSertifikat: 'REG.MET.2021.002938',
    tanggalSertifikatBerlaku: '2021-06-15',
    tanggalSertifikatBerakhir: '2027-06-15',
    kategori: 'Asesor Kompetensi',
    kompetensiTeknisLsp: 'LSP P1 Universitas Indraprasta PGRI',
    kompetensiTeknisJenis: 'Klaster / Okupasi',
    kompetensiTeknisKodeSkema: 'SKM-INFT-01',
    kompetensiTeknisSkema: 'Pemrogram Web (Junior Web Developer)',
    kompetensiTeknisNoBlanko: 'KT-BLK-00129',
    kompetensiTeknisNoSertifikat: 'KT-SRT-2023-00129',
    kompetensiTeknisTanggalBerlaku: '2023-08-01',
    kompetensiTeknisTanggalBerakhir: '2026-08-01',
    kompetensiTeknisDokumenLampiran: 'Sertifikat_Teknis_Web_Hendra.pdf',
    bidangKeahlian: 'Software Engineering & Web Technologies',
    jumlahAsesiDiuji: 142,
    status: 'Aktif'
  },
  {
    id: 'ASR-002',
    no: 2,
    lsp: 'LSP P1 Universitas Indraprasta PGRI',
    noReg: 'MET.000.003412 2022',
    nama: 'Ir. Ratna Dewi, M.Kom.',
    alamatKtpProvinsi: 'DKI Jakarta',
    alamatKtpKabKota: 'Jakarta Timur',
    alamatKtp: 'Jl. Raya Tengah No. 80, Gedong, Pasar Rebo',
    statusTempatTinggal: 'Milik Sendiri',
    alamatTinggalProvinsi: 'DKI Jakarta',
    alamatTinggalKabKota: 'Jakarta Timur',
    alamatTinggal: 'Jl. Raya Tengah No. 80, Gedong, Pasar Rebo',
    email: 'ratna.dewi@unindra.ac.id',
    phone: '0812998877',
    nip: '198209182008012004',
    negara: 'Indonesia',
    pendidikan: 'S2 Ilmu Komputer',
    pekerjaan: 'Dosen Tetap Teknik Informatika',
    nomerMet: 'MET.000.003412 2022',
    nomerBlanko: 'BNSP-BLK-2022-003412',
    nomerSertifikat: 'REG.MET.2022.003412',
    tanggalSertifikatBerlaku: '2022-03-10',
    tanggalSertifikatBerakhir: '2027-03-10',
    kategori: 'Asesor Kompetensi',
    kompetensiTeknisLsp: 'LSP P1 Universitas Indraprasta PGRI',
    kompetensiTeknisJenis: 'Okupasi',
    kompetensiTeknisKodeSkema: 'SKM-INFT-02',
    kompetensiTeknisSkema: 'Pemrogram Mobil (Mobile Application Developer)',
    kompetensiTeknisNoBlanko: 'KT-BLK-00245',
    kompetensiTeknisNoSertifikat: 'KT-SRT-2023-00245',
    kompetensiTeknisTanggalBerlaku: '2023-09-12',
    kompetensiTeknisTanggalBerakhir: '2026-09-12',
    kompetensiTeknisDokumenLampiran: 'Sertifikat_Mobile_Ratna.pdf',
    bidangKeahlian: 'Mobile Computing & Cloud Infrastructure',
    jumlahAsesiDiuji: 98,
    status: 'Aktif'
  },
  {
    id: 'ASR-003',
    no: 3,
    lsp: 'LSP P1 Universitas Indraprasta PGRI',
    noReg: 'MET.000.004105 2023',
    nama: 'Ahmad Nasobandi, S.Kom., M.Pd.',
    alamatKtpProvinsi: 'Jawa Barat',
    alamatKtpKabKota: 'Kota Depok',
    alamatKtp: 'Jl. Margonda Raya No. 112, Beji',
    statusTempatTinggal: 'Milik Keluarga',
    alamatTinggalProvinsi: 'Jawa Barat',
    alamatTinggalKabKota: 'Kota Depok',
    alamatTinggal: 'Jl. Margonda Raya No. 112, Beji',
    email: 'budi.santoso@unindra.ac.id',
    phone: '0813776655',
    nip: '198501222010121001',
    negara: 'Indonesia',
    pendidikan: 'S2 Desain',
    pekerjaan: 'Dosen DKV & Konsultan Branding',
    nomerMet: 'MET.000.004105 2023',
    nomerBlanko: 'BNSP-BLK-2023-004105',
    nomerSertifikat: 'REG.MET.2023.004105',
    tanggalSertifikatBerlaku: '2023-05-20',
    tanggalSertifikatBerakhir: '2028-05-20',
    kategori: 'Asesor Kompetensi',
    kompetensiTeknisLsp: 'LSP P1 Universitas Indraprasta PGRI',
    kompetensiTeknisJenis: 'Klaster',
    kompetensiTeknisKodeSkema: 'SKM-DKV-01',
    kompetensiTeknisSkema: 'Desainer Grafis Muda (Junior Graphic Designer)',
    kompetensiTeknisNoBlanko: 'KT-BLK-00318',
    kompetensiTeknisNoSertifikat: 'KT-SRT-2023-00318',
    kompetensiTeknisTanggalBerlaku: '2023-11-05',
    kompetensiTeknisTanggalBerakhir: '2026-11-05',
    kompetensiTeknisDokumenLampiran: 'Sertifikat_DKV_Budi.pdf',
    bidangKeahlian: 'Visual Communication Design & UI/UX',
    jumlahAsesiDiuji: 115,
    status: 'Aktif'
  },
  {
    id: 'ASR-004',
    no: 4,
    lsp: 'LSP P1 Universitas Indraprasta PGRI',
    noReg: 'MET.000.005291 2023',
    nama: 'Agus Gunawan, S.T., M.T.',
    alamatKtpProvinsi: 'Jawa Barat',
    alamatKtpKabKota: 'Kota Bekasi',
    alamatKtp: 'Jl. Ahmad Yani No. 27, Bekasi Selatan',
    statusTempatTinggal: 'Milik Sendiri',
    alamatTinggalProvinsi: 'Jawa Barat',
    alamatTinggalKabKota: 'Kota Bekasi',
    alamatTinggal: 'Jl. Ahmad Yani No. 27, Bekasi Selatan',
    email: 'agus.gunawan@unindra.ac.id',
    phone: '0815443322',
    nip: '198311082009021003',
    negara: 'Indonesia',
    pendidikan: 'S2 Teknik Elektro',
    pekerjaan: 'Dosen & Network Architect',
    nomerMet: 'MET.000.005291 2023',
    nomerBlanko: 'BNSP-BLK-2023-005291',
    nomerSertifikat: 'REG.MET.2023.005291',
    tanggalSertifikatBerlaku: '2023-07-11',
    tanggalSertifikatBerakhir: '2028-07-11',
    kategori: 'Asesor Kompetensi',
    kompetensiTeknisLsp: 'LSP P1 Universitas Indraprasta PGRI',
    kompetensiTeknisJenis: 'Okupasi',
    kompetensiTeknisKodeSkema: 'SKM-INFT-03',
    kompetensiTeknisSkema: 'Administrator Jaringan Komputer (Network Administrator)',
    kompetensiTeknisNoBlanko: 'KT-BLK-00409',
    kompetensiTeknisNoSertifikat: 'KT-SRT-2024-00409',
    kompetensiTeknisTanggalBerlaku: '2024-02-14',
    kompetensiTeknisTanggalBerakhir: '2027-02-14',
    kompetensiTeknisDokumenLampiran: 'Sertifikat_Jaringan_Agus.pdf',
    bidangKeahlian: 'Network Security & Cisco Infrastructure',
    jumlahAsesiDiuji: 84,
    status: 'Aktif'
  }
];

export const INITIAL_JADWAL: JadwalUji[] = [
  {
    id: 'JDW-2026-08',
    kodeJadwal: 'UK-2026-0801',
    namaKegiatan: 'Uji Kompetensi Gelombang IV 2026 - Web Programmer',
    namaSkema: 'Pemrogram Web (Junior Web Developer)',
    tuk: 'TUK Komputer Lab A3 Kampus A UNINDRA',
    tanggalUji: '2026-08-15',
    kuota: 30,
    terdaftar: 28,
    asesorName: 'Dr. Ir. Hendra Saputra, M.T.',
    status: 'Buka'
  },
  {
    id: 'JDW-2026-09',
    kodeJadwal: 'UK-2026-0802',
    namaKegiatan: 'Uji Kompetensi Gelombang IV 2026 - Mobile Dev',
    namaSkema: 'Pemrogram Mobil (Mobile Application Developer)',
    tuk: 'TUK Software Engineering Lab B1 Kampus B UNINDRA',
    tanggalUji: '2026-08-18',
    kuota: 25,
    terdaftar: 25,
    asesorName: 'Ir. Ratna Dewi, M.Kom.',
    status: 'Mendatang'
  },
  {
    id: 'JDW-2026-10',
    kodeJadwal: 'UK-2026-0803',
    namaKegiatan: 'Uji Sertifikasi Desain Grafis Muda Agst 2026',
    namaSkema: 'Desainer Grafis Muda (Junior Graphic Designer)',
    tuk: 'TUK Studio DKV Kampus B UNINDRA',
    tanggalUji: '2026-08-22',
    kuota: 20,
    terdaftar: 14,
    asesorName: 'Ahmad Nasobandi, S.Kom., M.Pd.',
    status: 'Buka'
  },
  {
    id: 'JDW-2026-11',
    kodeJadwal: 'UK-2026-0701',
    namaKegiatan: 'Uji Kompetensi Network Administrator Gelombang III',
    namaSkema: 'Administrator Jaringan Komputer (Network Administrator)',
    tuk: 'TUK Lab Jaringan Kampus A UNINDRA',
    tanggalUji: '2026-07-25',
    kuota: 20,
    terdaftar: 20,
    asesorName: 'Agus Gunawan, S.T., M.T.',
    status: 'Selesai'
  }
];

export const INITIAL_TUK: TUK[] = [
  {
    id: 'TUK-01',
    kodeTUK: 'TUK-UNINDRA-KA',
    namaTUK: 'TUK Mandiri Kampus A UNINDRA',
    jenis: 'Mandiri',
    alamat: 'Jl. Nangka No.58C Tanjung Barat, Jagakarsa, Jakarta Selatan',
    kapasitas: 120,
    penanggungJawab: 'Drs. Yudi Sukarna, M.Pd.'
  },
  {
    id: 'TUK-02',
    kodeTUK: 'TUK-UNINDRA-KB',
    namaTUK: 'TUK Mandiri Kampus B UNINDRA',
    jenis: 'Mandiri',
    alamat: 'Jl. Raya Tengah No.80, Gedong, Pasar Rebo, Jakarta Timur',
    kapasitas: 150,
    penanggungJawab: 'Sri Rahayu, S.T., M.Kom.'
  }
];

export const INITIAL_SERTIFIKAT: SertifikatData[] = [
  {
    id: 'SRT-001',
    noSertifikat: '50021 2132 0 000123 2026',
    noRegistrasi: 'REG.MET.2026.009182',
    namaAsesi: 'Rizky Pratama Kurniawan',
    npm: '202243500123',
    namaSkema: 'Pemrogram Web (Junior Web Developer)',
    tanggalTerbit: '2026-07-15',
    tanggalKadaluarsa: '2029-07-15',
    qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=VERIFY-LSP-UNINDRA-SRT-001',
    status: 'Aktif'
  },
  {
    id: 'SRT-002',
    noSertifikat: '50021 2132 0 000124 2026',
    noRegistrasi: 'REG.MET.2026.009183',
    namaAsesi: 'Dewi Anjani Pertiwi',
    npm: '202143500901',
    namaSkema: 'Pemrogram Mobil (Mobile Application Developer)',
    tanggalTerbit: '2026-06-25',
    tanggalKadaluarsa: '2029-06-25',
    qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=VERIFY-LSP-UNINDRA-SRT-002',
    status: 'Aktif'
  }
];

export const INITIAL_APL01: APL01Data = {
  id: 'APL01-2026-001',
  noPermohonan: 'APL01/LSP-UNINDRA/2026/08/001',
  asesiId: 'ASI-2026-001',
  namaLengkap: 'Rizky Pratama Kurniawan',
  npmNik: '202243500123 / 3174092104010003',
  tempatTglLahir: 'Jakarta, 12 April 2002',
  jenisKelamin: 'Laki-Laki',
  kebangsaan: 'Indonesia',
  alamatRumah: 'Jl. Raya Lenteng Agung No. 42, Jagakarsa, Jakarta Selatan',
  kodePos: '12610',
  noHp: '081298765432',
  email: 'rizky.pratama@unindra.ac.id',
  kualifikasiPendidikan: 'S1 Teknik Informatika (Semester 7)',
  namaInstansi: 'Universitas Indraprasta PGRI (UNINDRA)',
  jabatan: 'Mahasiswa / Student Developer',
  skemaId: 'SKM-001',
  namaSkema: 'Pemrogram Web (Junior Web Developer)',
  tujuanAsesmen: 'Sertifikasi',
  dokumenPersyaratan: {
    ktpKtm: true,
    transkripNilai: true,
    pasFoto: true,
    sertifikatPelatihan: true,
    portofolio: true
  },
  fileUrls: {
    ktpKtm: 'KTP_KTM_Rizky.pdf',
    transkripNilai: 'Transkrip_Rizky.pdf',
    pasFoto: 'PasFoto_3x4_Rizky.jpg',
    portofolio: 'Portofolio_WebDev_Rizky.pdf'
  },
  tandaTanganAsesi: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="80"><path d="M10 50 Q 30 10, 60 50 T 120 40 T 180 60" fill="none" stroke="%230D6EFD" stroke-width="3"/></svg>',
  statusVerifikasi: 'Diterima',
  catatanVerifikator: 'Dokumen lengkap dan memenuhi kualifikasi persayaratan awal.',
  tanggalPermohonan: '2026-07-10'
};

export const INITIAL_MAPA01: MAPA01Data = {
  id: 'MAPA01-001',
  asesiName: 'Rizky Pratama Kurniawan',
  asesorName: 'Dr. Ir. Hendra Saputra, M.T.',
  skemaName: 'Pemrogram Web (Junior Web Developer)',
  pendekatanAsesmen: 'Hasil Pelatihan dan/atau Pengalaman Kerja',
  metodeAsesmen: ['Observasi Langsung / Demo Praktik', 'Tes Tulis Pilihan Ganda & Essai', 'Tanya Jawab / Wawancara Portfolio'],
  perangkatAsesmen: ['FR.IA.01 Ceklis Observasi', 'FR.IA.02 Tugas Praktik', 'FR.IA.03 Pertanyaan Pendukung', 'FR.IA.05 Pertanyaan Tertulis'],
  tujuanAsesmen: 'Sertifikasi Kualifikasi Pekerjaan Nasional',
  lokasiAsesmen: 'TUK Komputer Lab A3 Kampus A UNINDRA',
  tanggalAsesmen: '2026-08-15',
  catatanAsesor: 'Asesi siap melaksanakan asesmen praktik penuh dengan membawa laptop dan hasil pengerjaan project web.',
  status: 'Disetujui'
};

export const INITIAL_MAPA02: MAPA02Data = {
  id: 'MAPA02-001',
  skemaName: 'Pemrogram Web (Junior Web Developer)',
  kelompokKerja: 'Pokja Pengembangan Perangkat Lunak UNINDRA',
  units: [
    {
      kodeUnit: 'J.620100.004.01',
      judulUnit: 'Menggunakan Struktur Data',
      mukList: [
        { kodeMUK: 'MUK-01', deskripsi: 'Struktur data array, stack, queue diimplementasikan sesuai kebutuhan algoritma web.', status: 'K' },
        { kodeMUK: 'MUK-02', deskripsi: 'Manipulasi data JSON/Object untuk konsumsi API dilakukan dengan benar.', status: 'K' }
      ]
    },
    {
      kodeUnit: 'J.620100.010.01',
      judulUnit: 'Menerapkan Perintah Pemrograman Dasar',
      mukList: [
        { kodeMUK: 'MUK-03', deskripsi: 'Sintaks logika percabangan dan perulangan ditulis secara bersih dan terstruktur.', status: 'K' },
        { kodeMUK: 'MUK-04', deskripsi: 'Penanganan error exception handling berfungsi dengan baik.', status: 'K' }
      ]
    }
  ],
  rekomendasi: 'K',
  catatan: 'Seluruh KUK untuk Unit Kompetensi yang diuji telah dipenuhi dengan bukti yang meyakinkan.'
};

export const BERITA_LSP = [
  {
    id: 1,
    judul: 'Pembukaan Pendaftaran Uji Kompetensi Gelombang IV Tahun 2026 LSP UNINDRA',
    kategori: 'Pengumuman',
    tanggal: '02 Agustus 2026',
    ringkasan: 'LSP UNINDRA secara resmi membuka pendaftaran uji sertifikasi kompetensi BNSP untuk mahasiswa seluruh Fakultas Teknik & Ilmu Komputer.',
    gambar: 'https://images.unsplash.com/photo-1524178232363-1fb2b075b655?w=600&auto=format&fit=crop&q=80'
  },
  {
    id: 2,
    judul: 'Penyerahan 350 Sertifikat Kompetensi BNSP kepada Lulusan UNINDRA Periode Wisuda 88',
    kategori: 'Kegiatan',
    tanggal: '25 Juli 2026',
    ringkasan: 'Ketua LSP UNINDRA menyerahkan secara simbolis sertifikat kompetensi berlogo Garuda BNSP kepada perwakilan wisudawan terbaik.',
    gambar: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=600&auto=format&fit=crop&q=80'
  },
  {
    id: 3,
    judul: 'Workshop Upskilling Asesor Kompetensi LSP UNINDRA Bersama Master Asesor BNSP',
    kategori: 'Berita',
    tanggal: '18 Juli 2026',
    ringkasan: 'Sebanyak 45 Asesor Kompetensi mengikuti pembaruan materi MUK 2026 untuk meningkatkan kualitas dan objektivitas verifikasi.',
    gambar: 'https://images.unsplash.com/photo-1531482615713-2afd69097998?w=600&auto=format&fit=crop&q=80'
  }
];

export const TESTIMONI_LIST = [
  {
    id: 1,
    nama: 'Fajar Nugraha, S.Kom.',
    peran: 'Software Engineer di PT Bank Mandiri (Persero) Tbk',
    skema: 'Skema Pemrogram Web BNSP',
    testimoni: 'Sertifikasi kompetensi dari LSP UNINDRA berlogo Garuda BNSP sangat membantu saya dalam proses rekrutmen kerja di perusahaan BUMN. Penguji sangat profesional dan fasilitas TUK sangat memadai!',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80'
  },
  {
    id: 2,
    nama: 'Nabila Putri, S.Ds.',
    peran: 'Lead UI/UX Designer di Unicorn Tech Enterprise',
    skema: 'Skema Desainer Grafis Muda BNSP',
    testimoni: 'Sistem pendaftaran APL-01 & APL-02 online LSP UNINDRA sangat efisien. Hasil asesmen langsung transparan dan sertifikat berstandar internasional.',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=120&auto=format&fit=crop&q=80'
  },
  {
    id: 3,
    nama: 'Muhammad Arifin, S.Kom.',
    peran: 'Cloud & Network Engineer',
    skema: 'Skema Administrator Jaringan BNSP',
    testimoni: 'Pengalaman asesmen yang komprehensif. Soal praktik sesuai tantangan nyata industri jaringan jaringan saat ini.',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=120&auto=format&fit=crop&q=80'
  }
];
