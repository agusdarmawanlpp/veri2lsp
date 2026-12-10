export type ManualRoleKey = 'umum' | 'asesi' | 'admin' | 'adminTUK' | 'asesor';

export interface ManualStepItem {
  stepNumber: number;
  title: string;
  menuPath?: string;
  summary: string;
  actions: string[];
  buttonLabels?: string[];
  tips?: string;
}

export interface ManualRoleSection {
  id: ManualRoleKey;
  badge: string;
  title: string;
  subtitle: string;
  roleInfo: string;
  steps: ManualStepItem[];
}

export interface TroubleshootingItem {
  issue: string;
  cause: string;
  resolution: string;
}

export const MANUAL_BOOK_METADATA = {
  title: 'Manual Book & Panduan Operasional',
  systemName: 'Sistem Informasi Sertifikasi Profesi — LSP P1 UNINDRA',
  license: 'Terlisensi BNSP No. LISP-1829-ID',
  address: 'Jl. Rangkapan Jaya, Kec. Pancoran Mas, Kota Depok, Jawa Barat 16435',
  version: 'Versi 1.0 • Tahun 2026'
};

export const MANUAL_ROLE_SECTIONS: ManualRoleSection[] = [
  {
    id: 'umum',
    badge: 'Autentikasi & Peran',
    title: 'Dual Authentication & Ketentuan Dasar Sistem',
    subtitle: 'Panduan metode masuk ganda (Google Account & Username/Password) serta kebijakan password awal.',
    roleInfo: 'Berlaku untuk seluruh pengguna: Role 1 (Admin), Role 2 (Asesor), Role 3 (Asesi), Role 4 (Admin LSP), dan Role 5 (Admin TUK).',
    steps: [
      {
        stepNumber: 1,
        title: 'Memilih Role & Mode Masuk di Halaman Login',
        menuPath: 'Portal Beranda ➔ Login Sistem',
        summary: 'Dari Portal Beranda, buka halaman autentikasi dan pilih peran sesuai akun Anda.',
        actions: [
          'Klik tombol Login Sistem pada navbar kanan atas (atau Daftar Sertifikasi pada skema yang dipilih).',
          'Pilih tab konteks peran di bagian atas kartu login: Admin, Admin TUK, Asesor, atau Asesi.',
          'Pastikan tab mode aktif pada Masuk Akun Terdaftar (atau Daftar Akun Baru khusus pendaftaran mandiri Asesi).'
        ],
        buttonLabels: ['Login Sistem', 'Masuk Akun Terdaftar', 'Daftar Akun Baru']
      },
      {
        stepNumber: 2,
        title: 'Metode 1 — Login dengan Username (NIK/NPM/MET) & Password',
        menuPath: 'Halaman Login ➔ Masuk Akun Terdaftar',
        summary: 'Login tanpa harus mengetik alamat email menggunakan identitas unik yang terdaftar di koleksi master_users.',
        actions: [
          'Asesi memasukkan NIK atau NPM pada kolom Username (NIK/NPM/MET) (contoh: 202243500123).',
          'Asesor memasukkan Nomor Registrasi Asesor / MET (contoh: MET.000.003412 2022).',
          'Admin / Admin LSP / Admin TUK memasukkan username masing-masing (contoh: admin.lsp, admintuk.kb).',
          'Masukkan Kata Sandi (Password). Password awal akun yang dibuat oleh admin adalah lsp123.',
          'Centang Ingat Saya (Persist Sesi) bila ingin mempertahankan sesi, lalu klik tombol Masuk Sistem.'
        ],
        buttonLabels: ['Masuk Sistem Admin', 'Masuk Sistem Asesor', 'Masuk Sistem Asesi'],
        tips: 'Verifikasi password diproses aman melalui server Firebase Authentication tanpa menyimpan sandi teks biasa di Firestore.'
      },
      {
        stepNumber: 3,
        title: 'Metode 2 — Login dengan Google Account (Akun Terdaftar)',
        menuPath: 'Halaman Login ➔ Masuk dengan Google',
        summary: 'Masuk satu klik menggunakan akun Google yang emailnya sudah terdaftar aktif pada Data User LSP.',
        actions: [
          'Klik tombol Masuk dengan Google (Akun Terdaftar) lalu pilih akun Google Anda pada pop-up.',
          'Sistem mencocokkan email Google ke koleksi master_users dan memastikan status akun Aktif.',
          'Jika email belum terdaftar atau nonaktif, sistem otomatis menolak akses dan tidak membuat akun duplikat baru.'
        ],
        buttonLabels: ['Masuk dengan Google (Akun Terdaftar)'],
        tips: 'Pastikan Administrator LSP sudah mendaftarkan alamat email Gmail Anda di Master Data ➔ Data User sebelum menggunakan login Google.'
      },
      {
        stepNumber: 4,
        title: 'Aktivasi Login Pertama (Wajib Ganti Password Awal lsp123)',
        menuPath: 'Modal Buat Kata Sandi Baru',
        summary: 'Demi keamanan akun, pengguna baru buatan administrator wajib mengganti kata sandi awal sebelum masuk ke dashboard.',
        actions: [
          'Ketika login pertama dengan sandi awal lsp123, layar Aktivasi Login Pertama Wajib Ganti Sandi akan tampil.',
          'Isi kolom Kata Sandi Baru (minimal 6 karakter dan tidak boleh sama dengan lsp123).',
          'Isi kolom Konfirmasi Kata Sandi Baru agar identik.',
          'Klik Simpan Kata Sandi & Masuk Dashboard.'
        ],
        buttonLabels: ['Simpan Kata Sandi & Masuk Dashboard', 'Keluar / Ganti Akun']
      }
    ]
  },
  {
    id: 'asesi',
    badge: 'Role 3 • Peserta',
    title: 'Panduan Lengkap Asesi (Peserta Sertifikasi)',
    subtitle: 'Alur berurutan mulai dari registrasi, pendaftaran APL-01 & APL-02, uji kompetensi, hingga unduh sertifikat.',
    roleInfo: 'Menu utama Asesi: Dashboard Utama, Ujian Online (CBT), Jadwal Uji Kompetensi, Pendaftaran Asesi, APL 01, APL 02, FR.AK.01, FR.IA.02, FR.IA.05, FR.AK.03, Keputusan Asesmen (K/BK), Penerbitan Sertifikat.',
    steps: [
      {
        stepNumber: 1,
        title: 'Registrasi Akun & Verifikasi Email',
        menuPath: 'Login Sistem ➔ Tab Asesi ➔ Daftar Akun Baru',
        summary: 'Calon peserta yang belum didaftarkan Admin dapat membuat akun mandiri menggunakan email aktif.',
        actions: [
          'Pilih peran Asesi lalu klik tab Daftar Akun Baru.',
          'Isi Nama Lengkap Sesuai Identitas, Email Pendaftaran Baru, dan Kata Sandi (Password).',
          'Klik Daftar Akun Email Baru.',
          'Buka inbox/spam email Anda, klik tautan verifikasi Firebase, lalu klik Saya Sudah Verifikasi (Muat Ulang) di aplikasi.'
        ],
        buttonLabels: ['Daftar Akun Email Baru', 'Saya Sudah Verifikasi (Muat Ulang)', 'Kirim Ulang Email Verifikasi']
      },
      {
        stepNumber: 2,
        title: 'Login Portal Asesi (Google atau NIK/NPM)',
        menuPath: 'Login Sistem ➔ Masuk Akun Terdaftar',
        summary: 'Masuk ke dashboard Asesi menggunakan NIK/NPM + kata sandi atau akun Google terdaftar.',
        actions: [
          'Pilih peran Asesi, masukkan NIK atau NPM pada kolom Username (NIK/NPM/MET) dan kata sandi, lalu klik Masuk Sistem Asesi.',
          'Atau klik Masuk dengan Google (Akun Terdaftar) jika email Google Anda telah terhubung.',
          'Jika memakai password awal lsp123, selesaikan penggantian password pada layar Buat Kata Sandi Baru.'
        ],
        buttonLabels: ['Masuk Sistem Asesi', 'Masuk dengan Google (Akun Terdaftar)']
      },
      {
        stepNumber: 3,
        title: 'Pengisian Profil Biodata & Pemilihan Skema Sertifikasi',
        menuPath: 'Pelaksanaan Sertifikasi ➔ APL 01 (Permohonan)',
        summary: 'Lengkapi identitas diri pemohon dan pilih skema sertifikasi kompetensi yang ingin diikuti.',
        actions: [
          'Anda dapat langsung memilih skema dari Portal Beranda dengan tombol Daftar Sertifikasi, atau membuka menu APL 01 (Permohonan) di sidebar.',
          'Pada Bagian 1 : Rincian Data Pemohon Sertifikasi, isi Nama Lengkap, NIK/NPM, Tempat/Tanggal Lahir, Jenis Kelamin, Alamat, No. HP, Pendidikan, dan Data Pekerjaan.',
          'Pilih Skema Sertifikasi pada dropdown pilihan skema serta Tujuan Asesmen (Sertifikasi / PKT / RPL / Lainnya).'
        ],
        buttonLabels: ['Daftar Sertifikasi', 'APL 01 (Permohonan)']
      },
      {
        stepNumber: 4,
        title: 'Unggah Berkas Persyaratan & Pengajuan FR.APL.01',
        menuPath: 'APL 01 (Permohonan) ➔ Bagian 2 & Bagian 3',
        summary: 'Unggah 3 berkas wajib dan bukti pendukung, lalu kirim permohonan lengkap dengan tanda tangan digital.',
        actions: [
          'Pada Bagian 2 : Kelengkapan & Upload Dokumen Persyaratan, unggah 3 berkas wajib: KTP/KTM, Transkrip Nilai/Ijazah, dan Pas Foto 3x4.',
          'Unggah dokumen pendukung bila ada: Sertifikat Pelatihan / Pengalaman Kerja dan Portofolio Karya.',
          'Untuk melampirkan dokumen lain, isi Nama/Judul Dokumen, Kategori Dokumen, unggah file, lalu klik Tambahkan Dokumen ke APL-01.',
          'Pada Bagian 3, bubuhkan Tanda Tangan Elektronik Pemohon (Asesi), lalu klik Simpan & Ajukan Dokumen APL-01.'
        ],
        buttonLabels: ['Tambahkan Dokumen ke APL-01', 'Simpan & Ajukan Dokumen APL-01'],
        tips: 'Jika Admin LSP menandai dokumen Perlu Revisi, cek catatan di Bagian 3, unggah ulang berkas revisi, lalu klik Simpan & Ajukan Dokumen APL-01.'
      },
      {
        stepNumber: 5,
        title: 'Cek Persetujuan APL-01 & Isi Asesmen Mandiri (FR.APL.02)',
        menuPath: 'Pelaksanaan Sertifikasi ➔ APL 02 (Asesmen Mandiri)',
        summary: 'Setelah permohonan APL-01 lolos verifikasi Admin dan direkomendasikan Asesor, lengkapi penilaian mandiri tiap unit.',
        actions: [
          'Setelah Asesor menyetujui APL-01 (Diterima / Lanjut ke APL-02), klik tombol Lanjut ke APL 02 (Asesmen Mandiri) atau buka menu APL 02 dari sidebar.',
          'Pada tiap Elemen Kompetensi & KUK, pilih K (Kompeten) atau BK (Belum Kompeten) — atau klik Tandai Semua Kompeten (K).',
          'Pilih berkas bukti yang relevan dari dropdown Bukti yang Relevan (dari APL-01).',
          'Bubuhkan Tanda Tangan Pemohon (Asesi) dan klik Simpan & Kirim APL-02 ke Asesor.'
        ],
        buttonLabels: ['Lanjut ke APL 02 (Asesmen Mandiri)', 'Tandai Semua Kompeten (K)', 'Simpan & Kirim APL-02 ke Asesor']
      },
      {
        stepNumber: 6,
        title: 'Melihat Jadwal Uji Kompetensi',
        menuPath: 'Pelaksanaan Sertifikasi ➔ Jadwal Uji Kompetensi',
        summary: 'Pantau tanggal, sesi waktu, ruangan TUK, dan nama Asesor Penguji yang ditetapkan untuk Anda.',
        actions: [
          'Buka menu Jadwal Uji Kompetensi pada kelompok Pelaksanaan Sertifikasi.',
          'Periksa informasi Kode Jadwal, Skema Sertifikasi, Tanggal, Jam/Sesi, Nama & Alamat TUK, serta Asesor Penguji.'
        ]
      },
      {
        stepNumber: 7,
        title: 'Mengikuti Uji Kompetensi (AK-01, CBT, IA-02, IA-05, AK-03)',
        menuPath: 'Sidebar ➔ Ujian Online (CBT) & Pelaksanaan Sertifikasi',
        summary: 'Selesaikan seluruh instrumen asesmen sesuai arahan jadwal dan Asesor.',
        actions: [
          'FR.AK.01 (Persetujuan Asesmen): Tinjau metode & pernyataan kerahasiaan, tanda tangani secara digital, lalu klik Simpan Persetujuan FR.AK.01.',
          'Ujian Online (CBT): Buka menu Ujian Online (CBT), pilih paket skema aktif, kerjakan soal dalam batas waktu, dan klik Kirim Jawaban Ujian.',
          'FR.IA.02 (Tugas Praktik Demonstrasi): Unggah/tambahkan bukti hasil karya di Daftar Bukti Kompetensi Hasil Demonstrasi, bubuhkan tanda tangan, lalu klik Kirim Hasil Pelaksanaan & Bukti ke Asesor.',
          'FR.IA.05 (Pertanyaan Tertulis): Jika diaktifkan untuk sesi Anda, klik Mulai Ujian Tertulis dan kirim jawaban.',
          'FR.AK.03 (Umpan Balik Asesi): Isi evaluasi pelaksanaan asesmen setelah uji selesai dan simpan formulir.'
        ],
        buttonLabels: ['Simpan Persetujuan FR.AK.01', 'Kirim Jawaban Ujian', 'Kirim Hasil Pelaksanaan & Bukti ke Asesor', 'Mulai Ujian Tertulis']
      },
      {
        stepNumber: 8,
        title: 'Cek Hasil Keputusan Kelulusan (K/BK) & Unduh Sertifikat',
        menuPath: 'Keputusan Asesmen (K/BK) & Penerbitan Sertifikat',
        summary: 'Konfirmasi penerimaan keputusan akhir Asesor dan lihat/unduh sertifikat kompetensi ber-QR Code.',
        actions: [
          'Buka menu Keputusan Asesmen (K/BK) untuk melihat rincian keputusan tiap unit dan hasil akhir Kompeten (K) atau Belum Kompeten (BK).',
          'Bubuhkan Tanda Tangan Digital Asesi pada panel konfirmasi penerimaan dan klik Unduh PDF FR.AK.02 untuk arsip.',
          'Bila dinyatakan Kompeten (K) dan sertifikat telah diterbitkan Admin, buka menu Penerbitan Sertifikat.',
          'Cek status sertifikat (Aktif / Proses Cetak), pratinjau QR Code BNSP, lalu klik Cetak PDF Official atau Kirim Email E-Sertifikat.'
        ],
        buttonLabels: ['Unduh PDF FR.AK.02', 'Cetak PDF Official', 'Kirim Email E-Sertifikat']
      }
    ]
  },
  {
    id: 'admin',
    badge: 'Role 1 & 4 • Administrator / Admin LSP',
    title: 'Panduan Lengkap Admin & Admin LSP',
    subtitle: 'Alur pengelolaan master data, verifikasi berkas APL-01, penjadwalan, Surat Tugas Asesor, rekapitulasi, hingga penerbitan sertifikat.',
    roleInfo: 'Admin (Role 1) memiliki akses penuh seluruh modul operasional & konfigurasi. Admin LSP / Pimpinan (Role 4) memiliki akses pemantauan jadwal, Surat Tugas, K/BK, sertifikat, dan laporan.',
    steps: [
      {
        stepNumber: 1,
        title: 'Pengelolaan Master Data, Skema, MUK & Provisioning Akun',
        menuPath: 'Master Data ➔ Skema / MUK / TUK / Asesor / Asesi / Data User',
        summary: 'Siapkan data skema SKKNI, unit/elemen/KUK, bank soal MUK, TUK, asesor, asesi, dan sinkronisasi akun Auth.',
        actions: [
          'Kelola Skema Sertifikasi, Unit Kompetensi, Elemen Kompetensi, KUK, Kelompok Kerja, dan Master MUK.',
          'Kelola Data Asesor (termasuk Nomor MET & email aktif) dan Data Asesi; sistem otomatis menyinkronkan perubahan data asesor ke jadwal dan permohonan terkait.',
          'Buka Data User untuk melakukan Sync Akun Asesi / Sync Akun Asesor ke Firebase Authentication dengan password awal default lsp123.'
        ],
        buttonLabels: ['Data User', 'Data Asesi', 'Data Asesor', 'Master MUK', 'Pengaturan Menu Role']
      },
      {
        stepNumber: 2,
        title: 'Verifikasi Berkas Pendaftaran Asesi (APL-01) & Penerusan ke Asesor',
        menuPath: 'Pelaksanaan Sertifikasi ➔ APL 01 (Daftar Permohonan)',
        summary: 'Periksa keabsahan seluruh berkas persyaratan yang diajukan Asesi sebelum menugaskan Asesor penguji.',
        actions: [
          'Buka menu APL 01 (Daftar Permohonan), lalu klik tombol Periksa & Validasi pada permohonan berstatus Menunggu Validasi.',
          'Klik Pratinjau pada tiap berkas utama (KTP/KTM, Transkrip, Foto 3x4, Sertifikat, Portofolio) & dokumen tambahan, lalu pilih Valid atau Perlu Revisi (atau klik Tandai Semua Terunggah Valid).',
          'Jika dokumen kurang/tidak sesuai, klik Rangkum Catatan Dokumen lalu klik Tolak / Minta Revisi.',
          'Jika seluruh syarat sah, pilih Asesor Penguji Tujuan (Penerima Berkas APL-01), isi catatan resmi, lalu klik Validasi Sah & Teruskan ke Asesor.',
          'Gunakan tombol Pratinjau Cetak atau Cetak APL.01 untuk mencetak arsip PDF permohonan (satuan maupun massal).'
        ],
        buttonLabels: ['Periksa & Validasi', 'Tandai Semua Terunggah Valid', 'Tolak / Minta Revisi', 'Validasi Sah & Teruskan ke Asesor', 'Cetak APL.01']
      },
      {
        stepNumber: 3,
        title: 'Penetapan Jadwal Uji Kompetensi & Penugasan Asesor',
        menuPath: 'Pelaksanaan Sertifikasi ➔ Jadwal Uji Kompetensi',
        summary: 'Tetapkan jadwal pelaksanaan uji kompetensi baik secara manual maupun generator sesi otomatis.',
        actions: [
          'Untuk input manual: klik tombol tambah jadwal, tentukan Skema, TUK, Asesor Penguji, tanggal, waktu, kuota, dan peserta, lalu klik Simpan Jadwal.',
          'Untuk penjadwalan massal: atur tanggal, durasi per sesi (menit), pilihan TUK, dan Asesor pada panel generator, periksa Live Session Slot Preview, lalu klik Generate Jadwal Otomatis.',
          'Setelah jadwal tersimpan, klik tombol Buat Surat Tugas langsung pada baris jadwal yang diinginkan.'
        ],
        buttonLabels: ['Simpan Jadwal', 'Generate Jadwal Otomatis', 'Buat Surat Tugas']
      },
      {
        stepNumber: 4,
        title: 'Penerbitan & Pengarsipan Surat Tugas Asesor (Cetak / PDF)',
        menuPath: 'Surat Tugas Asesor ➔ Buat Surat Tugas / Daftar Surat Tugas / Riwayat Surat Tugas',
        summary: 'Buat surat tugas resmi ber-Kop LSP P1 UNINDRA langsung dari data jadwal dan asesor yang tersedia.',
        actions: [
          'Buka Surat Tugas Asesor ➔ Buat Surat Tugas (atau klik Buat Surat Tugas dari tabel jadwal). Pilih jadwal uji; data skema, tanggal, waktu, nama/alamat TUK, asesor, dan jumlah peserta otomatis terisi.',
          'Pilih mode Satu Asesor atau Banyak Asesor / Batch bila satu jadwal menugaskan beberapa asesor sekaligus.',
          'Sesuaikan Nomor Surat Tugas (otomatis & dapat diedit), Dasar Penugasan, Uraian Tugas Asesor, serta Nama & Jabatan Penandatangan.',
          'Klik Preview Surat Resmi (A4) untuk meninjau layout surat resmi, Simpan sebagai Draft, atau Terbitkan Surat Tugas agar langsung tampil di portal Asesor.',
          'Pada Daftar Surat Tugas & Riwayat Surat Tugas, gunakan aksi Terbitkan, Preview / Cetak, PDF, atau Cetak Terpilih untuk cetak gabungan.'
        ],
        buttonLabels: ['Preview Surat Resmi (A4)', 'Simpan sebagai Draft', 'Terbitkan Surat Tugas', 'Cetak Terpilih']
      },
      {
        stepNumber: 5,
        title: 'Rekapitulasi Hasil Asesmen & Laporan Eksekutif',
        menuPath: 'Laporan & Rekapitulasi',
        summary: 'Rekap tingkat kelulusan Kompeten (K) dan Belum Kompeten (BK) per periode, skema, TUK, dan asesor.',
        actions: [
          'Buka menu Laporan & Rekapitulasi (dapat diakses Admin & Admin LSP/Pimpinan).',
          'Filter data berdasarkan Tahun, Skema Sertifikasi, TUK, Asesor, atau Keputusan (Kompeten (K) / Belum Kompeten (BK)).',
          'Klik Export Laporan PDF atau ekspor spreadsheet untuk arsip laporan BNSP/Pimpinan.'
        ],
        buttonLabels: ['Export Laporan PDF']
      },
      {
        stepNumber: 6,
        title: 'Penerbitan Data Sertifikat Kelulusan BNSP',
        menuPath: 'Sistem ➔ Penerbitan Sertifikat',
        summary: 'Terbitkan E-Sertifikat resmi lengkap dengan QR Code validasi bagi asesi yang berkeputusan Kompeten (FR.AK.02).',
        actions: [
          'Buka menu Penerbitan Sertifikat. Sistem otomatis menampilkan daftar kandidat berstatus KOMPETEN (FR.AK.02) di banner atas.',
          'Klik Terbitkan untuk [Nama Asesi] atau klik Terbitkan Sertifikat untuk membuka formulir penerbitan.',
          'Periksa data pemegang & skema, lengkapi No. Sertifikat, No. Registrasi, Tgl Terbit, Masa Berlaku, dan Status (Aktif), lalu klik Simpan ke Firestore.',
          'Klik Cetak PDF Official untuk mencetak sertifikat atau Kirim Email E-Sertifikat.'
        ],
        buttonLabels: ['Terbitkan Sertifikat', 'Simpan ke Firestore', 'Cetak PDF Official', 'Kirim Email E-Sertifikat']
      }
    ]
  },
  {
    id: 'adminTUK',
    badge: 'Role 5 • Pengelola TUK',
    title: 'Panduan Lengkap Admin TUK',
    subtitle: 'Pengelolaan master Tempat Uji Kompetensi (TUK), verifikasi kesiapan jadwal/kapasitas ruang, dan pemantauan uji.',
    roleInfo: 'Menu utama Admin TUK: Dashboard Utama, Tempat Uji Kompetensi (TUK), Data Asesi, Skema Sertifikasi, Jadwal Uji Kompetensi, Pendaftaran Asesi, Ujian Online (CBT), APL 01, Keputusan Asesmen (K/BK), Penerbitan Sertifikat, Laporan & Rekapitulasi.',
    steps: [
      {
        stepNumber: 1,
        title: 'Login ke Portal Admin TUK',
        menuPath: 'Login Sistem ➔ Tab Admin TUK',
        summary: 'Masuk sebagai pengelola fasilitas TUK menggunakan username TUK atau akun Google terdaftar.',
        actions: [
          'Buka halaman login dan pilih tab peran Admin TUK.',
          'Masukkan username TUK (contoh: admintuk.kb) pada kolom Username (NIK/NPM/MET) dan kata sandi, lalu klik Masuk Sistem Admin TUK.',
          'Atau gunakan tombol Masuk dengan Google (Akun Terdaftar).'
        ],
        buttonLabels: ['Masuk Sistem Admin TUK', 'Masuk dengan Google (Akun Terdaftar)']
      },
      {
        stepNumber: 2,
        title: 'Pengelolaan Master Data Tempat Uji Kompetensi (TUK)',
        menuPath: 'Master Data ➔ Tempat Uji Kompetensi (TUK)',
        summary: 'Daftarkan dan perbarui ruangan uji, jenis TUK, kapasitas maksimum peserta, serta penanggung jawab.',
        actions: [
          'Buka menu Master Data ➔ Tempat Uji Kompetensi (TUK).',
          'Klik tombol Tambah Data Baru untuk menambahkan TUK (isi Kode TUK, Nama Tempat Uji, Jenis TUK: Mandiri/Sewaktu/Tempat Kerja, Kapasitas (Orang), dan Penanggung Jawab).',
          'Gunakan ikon Edit untuk memperbarui kapasitas atau nama penanggung jawab, ikon Detail untuk melihat rincian, serta tombol ekspor PDF/Excel bila diperlukan.'
        ],
        buttonLabels: ['Tambah Data Baru', 'Edit', 'Hapus', 'Detail']
      },
      {
        stepNumber: 3,
        title: 'Verifikasi Kesiapan Jadwal & Kapasitas Fasilitas Uji',
        menuPath: 'Pelaksanaan Sertifikasi ➔ Jadwal Uji Kompetensi',
        summary: 'Pastikan setiap jadwal pelaksanaan di TUK memiliki ruangan siap pakai tanpa bentrok sesi maupun kelebihan kapasitas.',
        actions: [
          'Buka menu Jadwal Uji Kompetensi.',
          'Periksa jadwal pelaksanaan terkait TUK Anda: pastikan Tanggal, Jam Sesi, Lokasi TUK, Asesor Penguji, dan Jumlah Peserta sesuai daya tampung TUK.',
          'Verifikasi atau perbarui status kesiapan jadwal (Terverifikasi / Pending / Draft) sesuai hasil pengecekan laboratorium/peralatan TUK.'
        ],
        buttonLabels: ['Jadwal Uji Kompetensi']
      },
      {
        stepNumber: 4,
        title: 'Pemantauan Peserta & Sesi Ujian Online (CBT) di TUK',
        menuPath: 'Data Asesi & Ujian Online (CBT)',
        summary: 'Pantau kesiapan daftar hadir asesi di lokasi TUK serta keterlaksanaan sesi CBT online.',
        actions: [
          'Periksa daftar peserta terdaftar pada Master Data ➔ Data Asesi dan Pendaftaran Asesi.',
          'Saat uji berlangsung, pantau modul Ujian Online (CBT) untuk memastikan sesi berjalan lancar.',
          'Lihat ringkasan hasil akhir melalui Keputusan Asesmen (K/BK) dan Laporan & Rekapitulasi.'
        ],
        buttonLabels: ['Data Asesi', 'Ujian Online (CBT)', 'Laporan & Rekapitulasi']
      }
    ]
  },
  {
    id: 'asesor',
    badge: 'Role 2 • Asesor Penguji',
    title: 'Panduan Lengkap Asesor Kompetensi',
    subtitle: 'Alur login dengan nomor MET, unduh Surat Tugas, review APL-01 & APL-02, pengisian perangkat asesmen, hingga keputusan K/BK.',
    roleInfo: 'Menu utama Asesor: Dashboard Utama, Daftar Surat Tugas, Riwayat Surat Tugas, APL 01 (Daftar Asesi yang Ditugaskan), APL 02 (Asesmen Mandiri), FR.MAPA.01–02, FR.AK.01, FR.IA.01–05, Keputusan Asesmen (K/BK), FR.AK.03.',
    steps: [
      {
        stepNumber: 1,
        title: 'Login Menggunakan Nomor Registrasi Asesor (MET)',
        menuPath: 'Login Sistem ➔ Tab Asesor',
        summary: 'Masuk ke portal Asesor dengan Nomor MET tanpa harus mengetik email, atau gunakan Google terdaftar.',
        actions: [
          'Pilih tab peran Asesor pada halaman login.',
          'Masukkan Nomor MET pada kolom Username (NIK/NPM/MET) (contoh: MET.000.003412 2022) dan kata sandi (sandi awal akun baru: lsp123).',
          'Klik Masuk Sistem Asesor (atau klik Masuk dengan Google (Akun Terdaftar)).',
          'Jika baru pertama kali login menggunakan sandi awal lsp123, buat sandi baru pada layar Buat Kata Sandi Baru lalu klik Simpan Kata Sandi & Masuk Dashboard.'
        ],
        buttonLabels: ['Masuk Sistem Asesor', 'Simpan Kata Sandi & Masuk Dashboard']
      },
      {
        stepNumber: 2,
        title: 'Melihat & Mengunduh Surat Tugas Asesor',
        menuPath: 'Surat Tugas Asesor ➔ Daftar Surat Tugas / Riwayat Surat Tugas',
        summary: 'Akses dan unduh PDF surat tugas resmi yang telah diterbitkan oleh Admin LSP untuk Anda.',
        actions: [
          'Buka menu Surat Tugas Asesor ➔ Daftar Surat Tugas (atau Riwayat Surat Tugas).',
          'Sistem menampilkan daftar surat tugas berstatus Diterbitkan yang ditujukan langsung kepada Anda.',
          'Klik Preview / Cetak untuk melihat rincian skema, tanggal, waktu, nama & alamat TUK, dan uraian tugas.',
          'Klik tombol PDF untuk mengunduh berkas Surat Tugas resmi ber-Kop LSP P1 UNINDRA (ukuran A4).'
        ],
        buttonLabels: ['Preview / Cetak', 'PDF']
      },
      {
        stepNumber: 3,
        title: 'Memeriksa Permohonan & Bukti Awal Asesi (APL-01)',
        menuPath: 'Pelaksanaan Sertifikasi ➔ APL 01 (Daftar Asesi yang Ditugaskan)',
        summary: 'Tinjau permohonan asesi yang telah divalidasi Admin LSP dan tentukan kelayakan lanjut ke APL-02.',
        actions: [
          'Buka menu APL 01 (Daftar Asesi yang Ditugaskan) dan aktifkan Filter: Tugas Saya.',
          'Klik tombol Review & Rekomendasi pada baris asesi yang menunggu review.',
          'Periksa identitas pemohon, tanda tangan asesi, dan pratinjau dokumen bukti lewat tombol Lihat.',
          'Pilih rekomendasi Diterima — Bukti APL-01 Sudah Sesuai (atau Tidak Memenuhi Syarat), isi Catatan Rekomendasi Asesor (dapat klik Isi Template Catatan), bubuhkan Tanda Tangan Asesor Penguji, lalu klik Simpan Rekomendasi & Buka APL-02 Asesi.'
        ],
        buttonLabels: ['Filter: Tugas Saya', 'Review & Rekomendasi', 'Isi Template Catatan', 'Simpan Rekomendasi & Buka APL-02 Asesi', 'Cetak PDF APL-01']
      },
      {
        stepNumber: 4,
        title: 'Memeriksa Portofolio & Asesmen Mandiri (APL-02)',
        menuPath: 'Pelaksanaan Sertifikasi ➔ APL 02 (Asesmen Mandiri)',
        summary: 'Verifikasi kecukupan bukti portofolio dan penilaian mandiri K/BK yang diajukan asesi.',
        actions: [
          'Buka menu APL 02 (Asesmen Mandiri) dan pilih nama asesi dari daftar pemohon.',
          'Tinjau pilihan K / BK serta kolom Bukti yang Relevan (dari APL-01) pada setiap unit dan elemen kompetensi.',
          'Lakukan verifikasi dengan mengklik Simpan & Verifikasi APL-02, dan gunakan tombol Cetak APL.02 untuk arsip dokumen.'
        ],
        buttonLabels: ['Simpan & Verifikasi APL-02', 'Pratinjau Cetak', 'Cetak APL.02']
      },
      {
        stepNumber: 5,
        title: 'Perencanaan & Penilaian Perangkat Uji Kompetensi (MAPA, AK-01, IA-01 s.d. IA-05)',
        menuPath: 'Pelaksanaan Sertifikasi ➔ FR.MAPA / FR.AK.01 / FR.IA',
        summary: 'Susun perencanaan uji dan input hasil observasi praktik, pertanyaan lisan/pendukung, serta tes tertulis.',
        actions: [
          'FR.MAPA.01 & FR.MAPA.02: Susun perencanaan dan peta kelompok instrumen asesmen berbasis Master MUK.',
          'FR.AK.01 (Persetujuan Asesmen): Sahkan kesepakatan metode & kerahasiaan lalu klik Simpan Persetujuan FR.AK.01.',
          'FR.IA.01 (Ceklis Observasi): Nilai K / BK pada tiap KUK (atau Tandai Semua Kompeten (K)), tanda tangani, dan klik Simpan & Finalisasi ke Database.',
          'FR.IA.02 (Tugas Praktik Demonstrasi): Tinjau bukti karya yang diunggah asesi, nilai KUK berbasis bukti, dan simpan finalisasi.',
          'FR.IA.03 (Pertanyaan Pendukung): Generate pertanyaan dari Master MUK, catat jawaban asesi, tandai K / BK, lalu klik Simpan & Finalisasi Penilaian Unit.',
          'FR.IA.05 (Pertanyaan Tertulis): Koreksi jawaban tertulis asesi, bubuhkan tanda tangan, dan simpan penilaian.'
        ],
        buttonLabels: ['Simpan Persetujuan FR.AK.01', 'Simpan & Finalisasi ke Database', 'Simpan & Finalisasi Penilaian Unit']
      },
      {
        stepNumber: 6,
        title: 'Menetapkan Keputusan Akhir Kompeten (K) / Belum Kompeten (BK)',
        menuPath: 'Pelaksanaan Sertifikasi ➔ Keputusan Asesmen (K/BK) & FR.AK.03',
        summary: 'Tetapkan rekomendasi resmi per unit maupun keputusan kelulusan akhir secara langsung oleh Asesor.',
        actions: [
          'Buka menu Keputusan Asesmen (K/BK). Pilih Asesi, Skema Sertifikasi, dan Jadwal Uji Kompetensi.',
          'Periksa rangkuman bukti aktual dari modul APL-01, APL-02, CBT, IA-01, IA-02, IA-03, dan IA-05 yang ditarik sistem.',
          'Pada tabel unit kompetensi, centang bukti relevan dan pilih K atau BK secara manual untuk setiap unit kompetensi (keputusan tidak dihitung otomatis).',
          'Pilih Keputusan Kompetensi Akhir: Kompeten atau Belum Kompeten (isi identifikasi kesenjangan jika Belum Kompeten).',
          'Centang Pernyataan Asesor, bubuhkan Tanda Tangan Digital Asesor Penguji, dan klik Tetapkan Keputusan Resmi (K/BK).',
          'Unduh arsip melalui tombol Unduh PDF FR.AK.02, lalu pantau evaluasi asesi di menu FR.AK.03 (Umpan Balik Asesi).'
        ],
        buttonLabels: ['Kompeten', 'Belum Kompeten', 'Simpan Draft', 'Tetapkan Keputusan Resmi (K/BK)', 'Unduh PDF FR.AK.02']
      }
    ]
  }
];

export const MANUAL_TROUBLESHOOTING: TroubleshootingItem[] = [
  {
    issue: 'Login Google ditolak sistem ("Email belum terdaftar")',
    cause: 'Email Google yang dipilih belum ditambahkan ke koleksi master_users atau status akunnya Nonaktif.',
    resolution: 'Hubungi Admin LSP untuk mendaftarkan/mengaktifkan alamat email Anda di menu Master Data ➔ Data User.'
  },
  {
    issue: 'Tidak bisa masuk ke dashboard setelah Daftar Akun Baru',
    cause: 'Kebijakan Firestore mewajibkan tautan verifikasi email diklik sebelum akun dapat membaca/menulis data.',
    resolution: 'Buka kotak masuk/spam email Anda, klik tautan verifikasi, lalu klik Saya Sudah Verifikasi (Muat Ulang).'
  },
  {
    issue: 'Username NIK/NPM/MET tidak ditemukan saat login',
    cause: 'Penulisan identitas pada kolom Username (NIK/NPM/MET) berbeda spasi/format dengan database.',
    resolution: 'Pastikan format sama persis dengan yang tersimpan di Data Asesi / Data Asesor (contoh: MET.000.003412 2022).'
  },
  {
    issue: 'Menu APL-02 Asesmen Mandiri belum terbuka pada akun Asesi',
    cause: 'Berkas APL-01 belum divalidasi Diterima oleh Admin atau belum direkomendasikan Asesor.',
    resolution: 'Cek status verifikasi di halaman APL 01 (Permohonan). Jika ada dokumen Perlu Revisi, segera unggah ulang.'
  },
  {
    issue: 'Surat Tugas Asesor belum terlihat di akun Asesor',
    cause: 'Surat tugas masih disimpan dengan status Draft oleh Admin LSP.',
    resolution: 'Minta Admin LSP membuka Daftar Surat Tugas dan menekan tombol Terbitkan pada surat tugas terkait.'
  }
];
