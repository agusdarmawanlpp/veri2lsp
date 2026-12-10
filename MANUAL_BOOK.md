# MANUAL BOOK / PANDUAN OPERASIONAL
## Sistem Informasi Sertifikasi Profesi — LSP P1 Universitas Indraprasta PGRI (UNINDRA)

**Versi Dokumen:** 1.0  
**Lembaga:** LSP P1 Universitas Indraprasta PGRI (Terlisensi BNSP No. LISP-1829-ID)  
**Alamat Sekretariat:** Jl. Rangkapan Jaya, Kec. Pancoran Mas, Kota Depok, Jawa Barat 16435  

---

## Daftar Isi

1. [Gambaran Umum & Arsitektur Peran (Role)](#1-gambaran-umum--arsitektur-peran-role)
2. [Ketentuan Autentikasi Ganda (Dual Login) & Keamanan Akun](#2-ketentuan-autentikasi-ganda-dual-login--keamanan-akun)
3. [Panduan Operasional Asesi (Peserta Sertifikasi)](#3-panduan-operasional-asesi-peserta-sertifikasi)
4. [Panduan Operasional Admin / Admin LSP](#4-panduan-operasional-admin--admin-lsp)
5. [Panduan Operasional Admin TUK](#5-panduan-operasional-admin-tuk)
6. [Panduan Operasional Asesor Kompetensi](#6-panduan-operasional-asesor-kompetensi)
7. [Matriks Akses Menu per Role & Penanganan Masalah (Troubleshooting)](#7-matriks-akses-menu-per-role--penanganan-masalah-troubleshooting)

---

## 1. Gambaran Umum & Arsitektur Peran (Role)

Sistem Informasi Sertifikasi Profesi **LSP P1 UNINDRA** adalah platform web terintegrasi (Firebase Authentication & Cloud Firestore) untuk mengelola seluruh siklus sertifikasi profesi berstandar BNSP/SKKNI, mulai dari pendaftaran asesi, verifikasi administrasi (**FR.APL.01**), asesmen mandiri (**FR.APL.02**), penjadwalan uji kompetensi, penerbitan **Surat Tugas Asesor**, pelaksanaan uji (**CBT Online**, **FR.MAPA.01–02**, **FR.AK.01**, **FR.IA.01–05**, **FR.AK.03**), penetapan keputusan **Kompeten (K) / Belum Kompeten (BK)** (**FR.AK.02**), hingga penerbitan **Sertifikat Kompetensi** ber-QR Code.

Sistem membagi hak akses ke dalam **5 Role** berbasis database:

| Role ID | Nama Role di Sistem | Peran Utama |
| :---: | :--- | :--- |
| **1** | **Admin** (`Administrator LSP`) | Kontrol penuh atas seluruh master data, user, verifikasi APL-01, jadwal uji, Surat Tugas Asesor, keputusan, sertifikat, laporan, dan pengaturan hak akses role. |
| **2** | **Asesor** (`Asesor Penguji`) | Login dengan Nomor MET, mengunduh Surat Tugas, memeriksa kelayakan APL-01 & portofolio APL-02, melaksanakan perangkat asesmen (MAPA/AK/IA), dan menetapkan rekomendasi **K / BK** pada FR.AK.02. |
| **3** | **Asesi** (`Asesi / Peserta`) | Mendaftar & login, memilih skema, mengajukan APL-01 & berkas persyaratan, mengisi APL-02, melihat jadwal, mengikuti Ujian Online (CBT) & instrumen uji, mengecek status kelulusan, serta melihat/mengunduh sertifikat. |
| **4** | **Admin LSP** (`Pimpinan / Admin LSP`) | Pemantauan eksekutif seluruh operasional LSP, daftar jadwal, Surat Tugas Asesor, hasil keputusan K/BK, sertifikat terbit, dan laporan rekapitulasi. |
| **5** | **Admin TUK** (`Pengelola Tempat Uji Kompetensi`) | Mengelola master data Tempat Uji Kompetensi (TUK), memverifikasi kesiapan jadwal dan kapasitas ruang uji, serta memantau keterlaksanaan uji di TUK. |

---

## 2. Ketentuan Autentikasi Ganda (Dual Login) & Keamanan Akun

Pada halaman login (`Portal Beranda` ➔ klik tombol **`Login Sistem`** di pojok kanan atas, atau klik **`Daftar Sertifikasi`**), sistem menyediakan **Dual Authentication** terintegrasi Firebase:

### 2.1 Metode 1: Login Menggunakan Username (NIK / NPM / MET) & Password
1. Pilih tab peran di bagian atas kartu login (**`Admin`**, **`Admin TUK`**, **`Asesor`**, atau **`Asesi`**) dan pastikan tab mode berada pada **`Masuk Akun Terdaftar`**.
2. Pada kolom **`Username (NIK/NPM/MET)`**, masukkan identitas yang tersimpan pada database:
   - **Asesi:** NIK atau NPM (contoh: `202243500123`)
   - **Asesor:** Nomor Registrasi Asesor / MET (contoh: `MET.000.003412 2022`)
   - **Admin / Admin LSP / Admin TUK:** Username yang didaftarkan administrator (contoh: `admin.lsp`, `admintuk.kb`)
3. Masukkan **`Kata Sandi (Password)`**.
   > **Catatan Password Awal:** Akun yang dibuat otomatis oleh Administrator dari menu `Data Asesi`, `Data Asesor`, atau `Data User` memiliki password awal **`lsp123`**.
4. *(Opsional)* Centang **`Ingat Saya (Persist Sesi)`** agar sesi tetap tersimpan di browser.
5. Klik tombol **`Masuk Sistem [Role]`**.

### 2.2 Metode 2: Login Menggunakan Akun Google
1. Pada halaman login, klik tombol **`Masuk dengan Google (Akun Terdaftar)`**.
2. Pilih akun Google Anda pada jendela pop-up Google Sign-In.
3. Sistem memverifikasi apakah **email Google tersebut sudah terdaftar dan berstatus Aktif** di koleksi `master_users` Firestore.
4. **Ketentuan Keamanan Penting:**
   - Jika email Google **belum terdaftar** atau berstatus **Nonaktif**, akses login akan **ditolak** (sistem tidak otomatis membuat akun LSP baru dari Google Sign-In).
   - Akun Google dan akun Username/Password yang merujuk pada pengguna yang sama terhubung ke satu identitas akun LSP (UID) yang sama tanpa duplikasi data.

### 2.3 Aktivasi Login Pertama (Wajib Ganti Password Awal `lsp123`)
Apabila Anda login pertama kali menggunakan password awal **`lsp123`**, sistem akan menampilkan layar **`Aktivasi Login Pertama Wajib Ganti Sandi`** (`Buat Kata Sandi Baru`):
1. Isi kolom **`Kata Sandi Baru`** (minimal 6 karakter dan tidak boleh sama dengan `lsp123`).
2. Isi kolom **`Konfirmasi Kata Sandi Baru`** dengan sandi yang sama.
3. Klik **`Simpan Kata Sandi & Masuk Dashboard`** untuk mengaktifkan akses penuh ke dashboard.

---

## 3. Panduan Operasional Asesi (Peserta Sertifikasi)

Ikuti 10 langkah berurutan berikut mulai dari pendaftaran akun hingga mengunduh sertifikat kompetensi:

### Langkah 1: Registrasi Akun Baru (Jika Belum Memiliki Akun dari Admin)
1. Buka Portal Beranda LSP UNINDRA lalu klik tombol **`Login Sistem`** (atau klik **`Daftar Sertifikasi`** pada skema yang diminati).
2. Klik tab peran **`Asesi`**, lalu pindah ke tab **`Daftar Akun Baru`**.
3. Lengkapi data berikut:
   - **`Nama Lengkap Sesuai Identitas`**
   - **`Email Pendaftaran Baru`** (gunakan email aktif)
   - **`Kata Sandi (Password)`** (minimal 6 karakter)
4. Klik tombol **`Daftar Akun Email Baru`**.
5. Buka kotak masuk (Inbox / Spam) email Anda dan klik **tautan verifikasi email** yang dikirim oleh sistem.
6. Kembali ke aplikasi pada layar **`Verifikasi Email Diperlukan`**, lalu klik **`Saya Sudah Verifikasi (Muat Ulang)`**. Jika email belum masuk, klik **`Kirim Ulang Email Verifikasi`**.

### Langkah 2: Login ke Portal Asesi
- **Dengan NIK/NPM:** Pilih tab **`Masuk Akun Terdaftar`**, masukkan NIK/NPM pada kolom **`Username (NIK/NPM/MET)`** dan kata sandi, lalu klik **`Masuk Sistem Asesi`**. Jika memakai password awal `lsp123`, selesaikan penggantian sandi pada layar **`Buat Kata Sandi Baru`**.
- **Dengan Google:** Klik **`Masuk dengan Google (Akun Terdaftar)`** menggunakan email Google yang sudah terdaftar dan aktif di sistem.

### Langkah 3: Pengisian Profil Biodata & Pemilihan Skema Sertifikasi
1. Setelah masuk ke **`Dashboard Utama`**, buka menu sidebar **`Pelaksanaan Sertifikasi`** ➔ klik **`APL 01 (Permohonan)`** (atau klik **`Daftar Sertifikasi`** dari Portal Beranda).
2. Pada **`Bagian 1 : Rincian Data Pemohon Sertifikasi`**, periksa dan lengkapi biodata diri:
   - Nama Lengkap, NIK/NPM, Tempat & Tanggal Lahir, Jenis Kelamin, Kebangsaan, Alamat Rumah, Kode Pos, No. Telepon/HP, Email aktif, Kualifikasi Pendidikan, serta Data Pekerjaan/Institusi.
3. Pada bagian pilihan skema, pilih **`Skema Sertifikasi`** yang akan diikuti (contoh: *Junior Web Developer*, *Programmer*, *Network Administrator*, dsb.) dan tentukan **`Tujuan Asesmen`** (`Sertifikasi`, `PKT`, `RPL`, atau `Lainnya`).

### Langkah 4: Unggah Berkas Persyaratan & Pengajuan FR.APL.01
1. Gulir ke **`Bagian 2 : Kelengkapan & Upload Dokumen Persyaratan (ASESI)`**.
2. Unggah **3 dokumen wajib** pada kotak `Dropzone` (format PDF/JPG/PNG):
   - **`1. Identitas KTP / Kartu Tanda Mahasiswa (KTM)`** *(Wajib)*
   - **`2. Transkrip Nilai Akademik / Ijazah Terakhir`** *(Wajib)*
   - **`3. Pas Foto 3x4 (Latar Belakang Merah)`** *(Wajib)*
3. Unggah dokumen pendukung bila tersedia:
   - **`4. Sertifikat Pelatihan / Surat Pengalaman Kerja`**
   - **`5. Portofolio Karya / Bukti Hasil Kerja Kompetensi`**
4. Untuk melampirkan berkas tambahan di bagian **`Unggah Dokumen Pendukung Tambahan`**:
   - Isi **`Nama / Judul Dokumen`**, pilih **`Kategori Dokumen`**, unggah file pada **`Pilih File Dokumen Tambahan`**, lalu klik **`Tambahkan Dokumen ke APL-01`**.
   - Klik ikon mata (**`Pratinjau Dokumen`**) untuk memastikan file terbaca dengan jelas.
5. Pada **`Bagian 3 : Pernyataan Kebenaran & Tanda Tangan`**, bubuhkan tanda tangan digital pada kotak **`Tanda Tangan Elektronik Pemohon (Asesi)`**.
6. Klik tombol biru **`Simpan & Ajukan Dokumen APL-01`**.

### Langkah 5: Pantau Verifikasi Admin & Rekomendasi Asesor
1. Buka kembali menu **`APL 01 (Permohonan)`** dan periksa panel **`Status Verifikasi Admin LSP`**:
   - Jika terdapat dokumen berstatus **`Dokumen Perlu Revisi dari Admin`**, baca catatannya, unggah ulang berkas perbaikan pada Bagian 2, lalu klik **`Simpan & Ajukan Dokumen APL-01`** kembali.
   - Jika status sudah **`Diterima`** dan diteruskan ke Asesor, tunggu peninjauan Asesor.
2. Setelah Asesor menyetujui permohonan pada bagian **`Rekomendasi Review Asesor`** (`Diterima / Lanjut ke APL-02`), klik tombol hijau **`Lanjut ke APL 02 (Asesmen Mandiri)`**.

### Langkah 6: Pengisian Asesmen Mandiri (FR.APL.02)
1. Buka menu **`Pelaksanaan Sertifikasi`** ➔ **`APL 02 (Asesmen Mandiri)`**.
2. Baca setiap pertanyaan kompetensi (`Dapatkah saya ...?`) beserta daftar **Kriteria Unjuk Kerja (KUK)** pada tiap Unit Kompetensi.
3. Pada kolom **`Penilaian Mandiri`**, klik tombol **`K`** (Kompeten) atau **`BK`** (Belum Kompeten) untuk setiap elemen *(atau gunakan tombol **`Tandai Semua Kompeten (K)`** jika seluruh elemen telah dikuasai)*.
4. Pada kolom **`Bukti yang Relevan (dari APL-01)`**, pilih dokumen bukti yang sesuai dari daftar dropdown (atau ketik bukti lainnya).
5. Bubuhkan tanda tangan pada **`Tanda Tangan Pemohon (Asesi)`**, lalu klik tombol **`Simpan & Kirim APL-02 ke Asesor`**.

### Langkah 7: Melihat Jadwal Uji Kompetensi
1. Buka menu **`Pelaksanaan Sertifikasi`** ➔ **`Jadwal Uji Kompetensi`**.
2. Catat detail jadwal pelaksanaan Anda: **Kode Jadwal**, **Skema Sertifikasi**, **Tanggal Pelaksanaan**, **Waktu Sesi**, **Nama & Alamat TUK**, serta **Nama Asesor Penguji**.

### Langkah 8: Persetujuan Asesmen & Pelaksanaan Uji Kompetensi
Pada hari pelaksanaan atau sesuai arahan Asesor/Admin TUK, selesaikan instrumen berikut di sidebar:
1. **`FR.AK.01 (Persetujuan Asesmen)`**: Baca detail jadwal, metode asesmen, dan pernyataan kerahasiaan, bubuhkan tanda tangan digital Asesi, lalu klik **`Simpan Persetujuan FR.AK.01`**.
2. **`💻 Ujian Online (CBT)`**:
   - Buka menu utama **`Ujian Online (CBT)`** (berlabel `LIVE`).
   - Pilih paket ujian/skema yang aktif, baca instruksi, klik mulai ujian, jawab seluruh pertanyaan sebelum timer berakhir, lalu klik tombol **`Kirim Jawaban Ujian`**.
3. **`FR.IA.02 (Tugas Praktik Demonstrasi)`**:
   - Baca skenario tugas praktik pada skema Anda.
   - Tambahkan bukti hasil praktik pada bagian **`Daftar Bukti Kompetensi Hasil Demonstrasi`** (tautan repositori/aplikasi, screenshot, atau berkas kerja), isi waktu selesai, bubuhkan **`Tanda Tangan Digital Asesi`**, lalu klik **`Kirim Hasil Pelaksanaan & Bukti ke Asesor`**.
4. **`FR.IA.05 (Pertanyaan Tertulis)`**: Jika diinstruksikan Asesor pada jadwal Anda, buka menu ini, klik **`Mulai Ujian Tertulis`**, isi jawaban pilihan ganda/uraian, lalu kirim jawaban.
5. **`FR.AK.03 (Umpan Balik Asesi)`**: Setelah seluruh rangkaian uji selesai, berikan penilaian objektif terhadap proses asesmen dan simpan formulir umpan balik.

### Langkah 9: Mengecek Keputusan Kelulusan (K/BK)
1. Buka menu **`Pelaksanaan Sertifikasi`** ➔ **`Keputusan Asesmen (K/BK)`**.
2. Pada tab **`Hasil Keputusan Asesmen Anda (FR.AK.02)`**, periksa ringkasan bukti per unit dan keputusan resmi Asesor (**`Kompeten (K)`** atau **`Belum Kompeten (BK)`**).
3. Bubuhkan **`Tanda Tangan Digital Asesi`** pada panel konfirmasi penerimaan hasil keputusan untuk mengesahkan penerimaan hasil, lalu klik **`Unduh PDF FR.AK.02`** bila membutuhkan arsip pribadi.

### Langkah 10: Melihat Status & Mengunduh Sertifikat Kompetensi
1. Jika dinyatakan **`Kompeten (K)`** dan Admin LSP telah menerbitkan data sertifikat, buka menu **`Penerbitan Sertifikat`**.
2. Periksa **`Daftar Sertifikat Terbit`** di sisi kanan untuk melihat nomor sertifikat, nomor registrasi BNSP, masa berlaku, dan badge status (**`Aktif`**, **`Proses Cetak`**, atau **`Dicabut`**).
3. Pada pratinjau kartu sertifikat (berisi QR Code validasi digital), klik tombol **`Cetak PDF Official`** untuk mengunduh/mencetak sertifikat atau **`Kirim Email E-Sertifikat`** jika diperlukan.

---

## 4. Panduan Operasional Admin / Admin LSP

> **Catatan Peran:** **Admin (Role 1)** mengelola seluruh operasional teknis, verifikasi, penjadwalan, dan penerbitan surat/sertifikat; sedangkan **Admin LSP / Pimpinan (Role 4)** berfokus pada pemantauan eksekutif (`Dashboard Utama`, `Jadwal Uji Kompetensi`, `Daftar Surat Tugas`, `Riwayat Surat Tugas`, `Keputusan Asesmen`, `Penerbitan Sertifikat`, dan `Laporan & Rekapitulasi`).

### Langkah 1: Pengelolaan Master Data & Provisioning Akun
Melalui menu **`Master Data`** di sidebar, Administrator memastikan data referensi siap sebelum uji berjalan:
1. **`Skema Sertifikasi`**, **`Unit Kompetensi`**, **`Elemen Kompetensi`**, **`KUK`**, **`Kelompok Kerja`**, & **`Master MUK`**: Mengelola struktur unit kompetensi, elemen, KUK, serta bank materi uji kompetensi (MUK).
2. **`Tempat Uji Kompetensi (TUK)`**: Menambahkan/memperbarui data laboratorium/ruangan uji beserta kapasitasnya.
3. **`Data Asesor`**: Menginput daftar asesor penguji lengkap dengan **Nomor Registrasi (MET)**, email aktif, dan kompetensi teknis skema. *(Perubahan data asesor otomatis tersinkronisasi ke jadwal, data asesi, APL-01, dan direktori asesor publik).*
4. **`Data Asesi` & `Data User`**: Mengelola data peserta sertifikasi dan mengaktifkan akun login Firebase Auth (`Sync Akun Asesi` / `Sync Akun Asesor`, password awal default: `lsp123`, wajib ganti sandi saat login pertama).

### Langkah 2: Verifikasi Pendaftaran & Berkas Asesi (APL-01)
1. Buka menu **`Pelaksanaan Sertifikasi`** ➔ **`APL 01 (Daftar Permohonan)`**.
2. Gunakan filter status (**`Menunggu Validasi`**, **`Valid / Diterima`**, **`Perlu Revisi`**) atau kotak pencarian.
3. Pada baris permohonan berstatus pending, klik tombol **`Periksa & Validasi`**.
4. Di dalam modal validasi:
   - Klik **`Pratinjau`** pada setiap berkas utama (`KTP/KTM`, `Transkrip/Ijazah`, `Pas Foto 3x4`, `Sertifikat Pelatihan`, `Portofolio`) dan dokumen tambahan.
   - Tandai masing-masing dokumen dengan tombol **`Valid`** atau **`Perlu Revisi`** *(atau klik **`Tandai Semua Terunggah Valid`** setelah memeriksa seluruh dokumen)*.
   - **Jika berkas kurang/salah:** Klik **`Rangkum Catatan Dokumen`**, lengkapi catatan, lalu klik **`Tolak / Minta Revisi`** agar Asesi memperbaiki unggahan.
   - **Jika berkas lengkap & sah:** Pada bagian **`Keputusan Validasi & Penerusan ke Asesor Penguji`**, pilih **`Asesor Penguji Tujuan (Penerima Berkas APL-01)`**, isi catatan resmi, lalu klik tombol hijau **`Validasi Sah & Teruskan ke Asesor`**.
5. Untuk pengarsipan, gunakan **`Pratinjau Cetak`** atau **`Cetak APL.01`** (mendukung cetak satuan maupun massal untuk beberapa asesi sekaligus).

### Langkah 3: Penetapan Jadwal Uji Kompetensi & Penugasan Asesor
1. Buka menu **`Pelaksanaan Sertifikasi`** ➔ **`Jadwal Uji Kompetensi`**.
2. **Cara Manual:** Klik tombol tambah jadwal manual, pilih Skema, TUK, Asesor Penguji, tanggal, waktu sesi, kuota, dan peserta, lalu klik **`Simpan Jadwal`**.
3. **Cara Generate Otomatis:**
   - Atur tanggal pelaksanaan, jam mulai/selesai, durasi per sesi (menit), TUK tujuan, dan daftar Asesor penguji.
   - Periksa hasil pembagian sesi pada **`Live Session Slot Preview`**.
   - Klik tombol **`Generate Jadwal Otomatis`**.
4. Setelah jadwal terbentuk di daftar tabel, Admin dapat mengklik tombol **`Buat Surat Tugas`** langsung pada baris jadwal yang diinginkan.

### Langkah 4: Penerbitan Surat Tugas Asesor (Cetak / PDF)
1. Buka menu sidebar **`Surat Tugas Asesor`** ➔ **`Buat Surat Tugas`** (atau klik tombol **`Buat Surat Tugas`** dari tabel jadwal di `Jadwal Uji Kompetensi` / tab `Daftar Jadwal Siap Surat Tugas`).
2. Pilih **Jadwal Uji Kompetensi** yang sudah ter-generate. Data **Nama Skema**, **Tanggal Pelaksanaan**, **Waktu**, **Tempat Pelaksanaan (TUK)**, **Alamat TUK**, **Nama Asesor**, dan **Nomor Registrasi (MET)** akan terisi otomatis dari database.
3. Tentukan mode pembuatan:
   - **`Satu Asesor`** (untuk menerbitkan surat tugas per 1 asesor), atau
   - **`Banyak Asesor / Batch`** (untuk menerbitkan surat tugas serentak bagi beberapa asesor pada jadwal yang sama dengan penomoran otomatis berurutan).
4. Periksa / sesuaikan **13 field formulir** (Nomor Surat Tugas otomatis & dapat diedit, Tanggal Penerbitan Surat, Identitas Asesor, Skema, Hari/Tanggal, Waktu, Tempat/TUK, Alamat TUK, Dasar Penugasan, Uraian Tugas Asesor, Nama & Jabatan Penandatangan).
5. Klik **`Preview Surat Resmi (A4)`** untuk meninjau tampilan resmi ber-Kop Surat LSP P1 UNINDRA.
6. Pilih **`Simpan sebagai Draft`** (jika masih menunggu konfirmasi) atau **`Terbitkan Surat Tugas`** (status menjadi **`Diterbitkan`** dan langsung muncul di akun Asesor terkait).
7. Pada sub-menu **`Daftar Surat Tugas`** dan **`Riwayat Surat Tugas`**:
   - Filter berdasarkan status (**`Draft`** / **`Diterbitkan`**), jadwal, atau asesor.
   - Gunakan aksi **`Terbitkan`** pada draft, **`Preview / Cetak`**, **`PDF`** untuk mengunduh PDF A4 resmi, atau centang beberapa baris lalu klik **`Cetak Terpilih`** / unduh PDF gabungan.

### Langkah 5: Pemantauan Hasil Asesmen & Rekapitulasi Laporan
1. Pantau hasil penetapan akhir asesor di menu **`Pelaksanaan Sertifikasi`** ➔ **`Keputusan Asesmen (K/BK)`**.
2. Buka menu **`Laporan & Rekapitulasi`** untuk melihat statistik kelulusan peserta.
3. Atur filter **Periode Tahun**, **Skema**, **TUK**, **Asesor**, atau **Status Keputusan** (`Kompeten (K)` / `Belum Kompeten (BK)`).
4. Klik **`Export Laporan PDF`** atau tombol ekspor Excel untuk mengunduh laporan resmi LSP.

### Langkah 6: Penerbitan Data Sertifikat Kelulusan
1. Buka menu **`Penerbitan Sertifikat`**.
2. Sistem otomatis menampilkan banner kandidat berkeputusan **Kompeten (K)** dari **FR.AK.02** yang belum memiliki sertifikat. Klik **`Terbitkan untuk [Nama Asesi]`** *(atau klik tombol **`Terbitkan Sertifikat`** untuk input manual)*.
3. Pada modal **`Terbitkan Sertifikat Kompetensi Baru`**, pilih Asesi (auto-isi NPM/NIK & Skema), masukkan **`No. Sertifikat`**, **`No. Registrasi`**, **`Tgl Terbit`**, **`Masa Berlaku`**, dan pilih **`Status`** (`Aktif`).
4. Klik **`Simpan ke Firestore`**. QR Code verifikasi sertifikat akan dibuat otomatis.
5. Gunakan tombol **`Cetak PDF Official`** untuk mencetak sertifikat atau **`Kirim Email E-Sertifikat`** untuk notifikasi kepada pemegang sertifikat.

---

## 5. Panduan Operasional Admin TUK

**Admin TUK (Role 5)** bertanggung jawab atas kesiapan sarana prasarana Tempat Uji Kompetensi dan keterlaksanaan jadwal di lokasi ujian.

### Langkah 1: Login ke Portal Admin TUK
1. Buka halaman login, pilih tab peran **`Admin TUK`**.
2. Masuk menggunakan username TUK (contoh: `admintuk.kb`) pada kolom **`Username (NIK/NPM/MET)`** atau klik **`Masuk dengan Google (Akun Terdaftar)`**.

### Langkah 2: Pengelolaan Tempat Uji Kompetensi (TUK)
1. Buka menu sidebar **`Master Data`** ➔ **`Tempat Uji Kompetensi (TUK)`**.
2. Untuk mendaftarkan ruangan/laboratorium TUK baru, klik tombol **`Tambah Data Baru`** dan lengkapi:
   - **`Kode TUK`** (misal: `TUK-KB-LAB01`)
   - **`Nama Tempat Uji`** (misal: `Lab Komputer 1 Kampus B`)
   - **`Jenis TUK`** (`Mandiri`, `Sewaktu`, atau `Tempat Kerja`)
   - **`Kapasitas (Orang)`**
   - **`Penanggung Jawab`**
3. Gunakan tombol **`Detail`**, **`Edit`**, atau **`Hapus`** pada baris data untuk memperbarui informasi fasilitas TUK, serta tombol ekspor PDF/Excel untuk dokumentasi TUK.

### Langkah 3: Verifikasi Kesiapan Jadwal & Fasilitas
1. Buka menu **`Pelaksanaan Sertifikasi`** ➔ **`Jadwal Uji Kompetensi`**.
2. Periksa seluruh jadwal yang menggunakan lokasi TUK Anda:
   - Cocokkan **Tanggal & Waktu Sesi** agar tidak terjadi bentrok ruang.
   - Pastikan **Jumlah Peserta** tidak melebihi **Kapasitas TUK**.
   - Verifikasi ketersediaan **Asesor Penguji** yang tercantum pada jadwal.
3. Perbarui status kesiapan jadwal (**`Terverifikasi`**, **`Pending`**, atau **`Draft`**) sesuai kondisi fisik ruangan dan peralatan uji.

### Langkah 4: Pemantauan Peserta & Pelaksanaan Ujian di TUK
1. Cek daftar kehadiran peserta melalui **`Master Data`** ➔ **`Data Asesi`** dan **`Pendaftaran Asesi`**.
2. Pantau jalannya **`Ujian Online (CBT)`** selama sesi berlangsung di ruang TUK.
3. Lihat rekap hasil akhir pada **`Keputusan Asesmen (K/BK)`**, **`Penerbitan Sertifikat`**, dan **`Laporan & Rekapitulasi`**.

---

## 6. Panduan Operasional Asesor Kompetensi

### Langkah 1: Login Menggunakan Nomor Registrasi Asesor (MET)
1. Buka halaman login, pilih tab peran **`Asesor`**.
2. Pada kolom **`Username (NIK/NPM/MET)`**, masukkan **Nomor MET** Anda persis seperti yang terdaftar di sistem (contoh: `MET.000.003412 2022`), lalu masukkan kata sandi (password awal akun baru: `lsp123`). *(Anda juga dapat masuk via **`Masuk dengan Google (Akun Terdaftar)`** jika email Google Anda sudah terhubung).*
3. Klik **`Masuk Sistem Asesor`**. Jika diminta mengganti sandi awal, isi sandi baru pada layar **`Buat Kata Sandi Baru`** dan klik **`Simpan Kata Sandi & Masuk Dashboard`**.

### Langkah 2: Melihat & Mengunduh Surat Tugas Asesor
1. Buka menu sidebar **`Surat Tugas Asesor`** ➔ **`Daftar Surat Tugas`** (atau **`Riwayat Surat Tugas`**).
2. Daftar surat tugas otomatis tersaring hanya untuk **Surat Tugas berstatus `Diterbitkan`** yang ditujukan kepada Anda.
3. Klik tombol **`Preview / Cetak`** untuk membaca detail tugas (Skema, Hari/Tanggal, Waktu, Tempat & Alamat TUK, Uraian Tugas, dan Penandatangan).
4. Klik tombol **`PDF`** (atau **`Unduh PDF`** di jendela pratinjau) untuk menyimpan dokumen resmi Surat Tugas ber-Kop LSP P1 UNINDRA dalam format A4.

### Langkah 3: Memeriksa Kelayakan Permohonan Asesi (APL-01)
1. Buka menu **`Pelaksanaan Sertifikasi`** ➔ **`APL 01 (Daftar Asesi yang Ditugaskan)`**.
2. Aktifkan toggle **`Filter: Tugas Saya`** untuk fokus pada daftar asesi yang sudah divalidasi Admin LSP dan diteruskan kepada Anda.
3. Klik **`Review & Rekomendasi`** pada baris nama asesi.
4. Periksa biodata, seluruh dokumen persyaratan di tabel **`Bukti Kelengkapan Persyaratan APL-01 (Tervalidasi Admin)`** menggunakan tombol **`Lihat`**, dan tanda tangan pemohon.
5. Pada bagian **`2. Rekomendasi Review dari Asesor (FR.APL.01)`**:
   - Pilih **`Diterima — Bukti APL-01 Sudah Sesuai`** (untuk membuka akses APL-02 bagi asesi) atau **`Tidak Memenuhi Syarat (Tunda APL-02)`**.
   - Isi **`Catatan Rekomendasi Asesor`** (dapat memakai tombol **`Isi Template Catatan`**) dan bubuhkan tanda tangan pada **`Tanda Tangan Asesor Penguji`**.
   - Klik **`Simpan Rekomendasi & Buka APL-02 Asesi`**. *(Gunakan **`Cetak PDF APL-01`** untuk arsip formulir)*.

### Langkah 4: Memeriksa Portofolio & Asesmen Mandiri Asesi (APL-02)
1. Buka menu **`Pelaksanaan Sertifikasi`** ➔ **`APL 02 (Asesmen Mandiri)`**.
2. Pilih nama asesi pada dropdown atau klik langsung dari tabel **`Daftar Pemohon FR.APL.02`**.
3. Periksa kesesuaian penilaian mandiri (`K` / `BK`) pada setiap elemen/KUK terhadap **`Bukti yang Relevan (dari APL-01)`**.
4. Bubuhkan tanda tangan pengesahan dan klik **`Simpan & Verifikasi APL-02`**. Klik **`Cetak APL.02`** untuk mengarsipkan formulir FR.APL.02.

### Langkah 5: Perencanaan & Pelaksanaan Uji Kompetensi (MAPA & IA)
Laksanakan instrumen uji kompetensi secara berurutan pada menu **`Pelaksanaan Sertifikasi`**:
1. **`FR.MAPA.01 (Perencanaan)` & `FR.MAPA.02 (Peta Asesmen)`**: Menetapkan pendekatan asesmen, metode uji, dan pemetaan instrumen berdasarkan Master MUK.
2. **`FR.AK.01 (Persetujuan Asesmen)`**: Memverifikasi kesepakatan jadwal, TUK, metode, dan kerahasiaan bersama asesi, lalu klik **`Simpan Persetujuan FR.AK.01`**.
3. **`FR.IA.01 (Ceklis Observasi)`**:
   - Pilih Asesi, Skema, dan Jadwal Uji.
   - Lakukan observasi langsung pada tiap KUK (`K` / `BK` atau gunakan **`Tandai Semua Kompeten (K)`** bila semua terpenuhi), tentukan rekomendasi unit, bubuhkan **`Tanda Tangan Digital Asesor Penguji`**, dan klik **`Simpan & Finalisasi ke Database`**.
4. **`FR.IA.02 (Tugas Praktik Demonstrasi)`**:
   - Tinjau daftar bukti kompetensi yang telah dikirimkan oleh asesi pada panel hasil kerja.
   - Nilai setiap KUK berbasis bukti kerja teramati (`K` / `BK`), bubuhkan tanda tangan digital, dan simpan finalisasi.
5. **`FR.IA.03 (Pertanyaan Pendukung)`**:
   - Pilih Unit Kompetensi, generate/susun pertanyaan klarifikasi berbasis Master MUK, catat jawaban lisan asesi, pilih **`K (Kompeten)`** atau **`BK (Belum Kompeten)`**, lalu klik **`Simpan & Finalisasi Penilaian Unit`**.
6. **`FR.IA.05 (Pertanyaan Tertulis)`**:
   - Periksa hasil jawaban tertulis asesi (pilihan ganda/uraian), lengkapi koreksi & tanda tangan digital asesor, lalu simpan penilaian.

### Langkah 6: Menginput Rekomendasi Akhir Kompeten (K) / Belum Kompeten (BK) (FR.AK.02)
1. Buka menu **`Pelaksanaan Sertifikasi`** ➔ **`Keputusan Asesmen (K/BK)`**.
2. Pada tab formulir penetapan, pilih **`Identitas Asesi`**, **`Skema Sertifikasi`**, dan **`Jadwal Uji Kompetensi`**.
3. Sistem menampilkan ringkasan bukti aktual yang telah terkumpul dari modul APL-01, APL-02, CBT, IA-01, IA-02, IA-03, dan IA-05.
4. **Penetapan Per Unit Kompetensi (Otoritas Penuh Asesor):** Pada tabel **`3. Pencatatan Bukti Relevan & Penetapan Keputusan Per Unit Kompetensi`**, centang jenis bukti yang relevan dan klik **`K`** (Kompeten) atau **`BK`** (Belum Kompeten) secara manual untuk setiap unit kompetensi *(keputusan tidak dihitung otomatis oleh sistem)*.
5. Pada bagian **`Keputusan Kompetensi Akhir (Ditetapkan Langsung oleh Asesor)`**, pilih tombol **`Kompeten`** atau **`Belum Kompeten`**. Jika `Belum Kompeten`, lengkapi kotak **`Identifikasi Kesenjangan Kompetensi`**.
6. Centang kotak **`Pernyataan Asesor`**, bubuhkan **`Tanda Tangan Digital Asesor Penguji`**, lalu klik tombol biru **`Tetapkan Keputusan Resmi (K/BK)`**.
7. Klik **`Unduh PDF FR.AK.02`** untuk mengunduh rekaman keputusan resmi.
8. Terakhir, pantau hasil umpan balik peserta melalui menu **`FR.AK.03 (Umpan Balik Asesi)`**.

---

## 7. Matriks Akses Menu per Role & Penanganan Masalah (Troubleshooting)

### 7.1 Ringkasan Menu Utama per Role

| Modul / Menu | Admin (R1) | Asesor (R2) | Asesi (R3) | Admin LSP (R4) | Admin TUK (R5) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `Dashboard Utama` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `Manual Book & Panduan` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `Ujian Online (CBT)` | ✅ | ✅ | ✅ | ❌ | ✅ |
| `Master Data (Skema, MUK, User, Asesor, Asesi)` | ✅ | Asesi saja | ❌ | Pantau Asesi/Asesor/Skema | Asesi/Skema/TUK |
| `Tempat Uji Kompetensi (TUK)` | ✅ | ❌ | ❌ | ❌ | ✅ (Kelola Penuh) |
| `Jadwal Uji Kompetensi` | ✅ (Kelola & Auto) | ✅ (Lihat) | ✅ (Lihat) | ✅ (Pantau) | ✅ (Verifikasi TUK) |
| `APL 01 (Permohonan)` | ✅ | ✅ | ✅ (Ajukan) | ❌ | ✅ |
| `APL 01 (Daftar Permohonan)` | ✅ (Validasi) | ❌ | ❌ | ❌ | ❌ |
| `APL 01 (Daftar Asesi yang Ditugaskan)` | ✅ | ✅ (Review) | ❌ | ❌ | ❌ |
| `APL 02 (Asesmen Mandiri)` | ✅ | ✅ (Verifikasi) | ✅ (Isi) | ❌ | ❌ |
| `FR.MAPA.01–02 & FR.IA.01–03` | ✅ | ✅ | IA-02 saja | ❌ | ❌ |
| `FR.IA.05 (Pertanyaan Tertulis)` | ✅ | ✅ | ✅ | ❌ | ❌ |
| `FR.AK.01 & FR.AK.03` | ✅ | ✅ | ✅ | AK-03 saja | ❌ |
| `Keputusan Asesmen (K/BK)` | ✅ | ✅ (Tetapkan) | ✅ (Lihat & TTD) | ✅ (Pantau) | ✅ (Pantau) |
| `Surat Tugas Asesor` | ✅ (Buat & Terbitkan) | ✅ (Lihat & Unduh) | ❌ | ✅ (Daftar & Riwayat) | ❌ |
| `Penerbitan Sertifikat` | ✅ (Terbitkan) | ❌ | ✅ (Lihat & Unduh) | ✅ (Pantau) | ✅ (Pantau) |
| `Laporan & Rekapitulasi` | ✅ | ✅ | ❌ | ✅ | ✅ |
| `Pengaturan Menu Role & Sistem` | ✅ | ❌ | ❌ | ❌ | ❌ |

### 7.2 Penanganan Masalah Umum (Troubleshooting)

- **Login Google Ditolak ("Email belum terdaftar"):** Pastikan alamat email Google Anda sudah ditambahkan dan berstatus **`Aktif`** di menu `Master Data` ➔ `Data User` oleh Admin LSP.
- **Tidak Bisa Masuk Setelah Daftar Akun Baru:** Periksa email Anda (termasuk folder Spam) dan klik tautan verifikasi, lalu tekan tombol **`Saya Sudah Verifikasi (Muat Ulang)`**.
- **Username NIK/NPM/MET Tidak Dikenal:** Pastikan tidak ada spasi berlebih dan format sesuai dengan data pada `Data Asesi` / `Data Asesor` (contoh Asesor: `MET.000.003412 2022`).
- **Diminta Mengganti Kata Sandi Setelah Login:** Akun baru buatan admin menggunakan sandi awal `lsp123`. Buat sandi baru minimal 6 karakter yang berbeda dari `lsp123` pada jendela `Buat Kata Sandi Baru`.
- **Menu APL-02 Belum Bisa Diisi Asesi:** Pastikan berkas APL-01 Anda sudah divalidasi **`Diterima`** oleh Admin LSP dan telah diberi rekomendasi **`Diterima / Lanjut ke APL-02`** oleh Asesor penguji.
- **Surat Tugas Belum Muncul di Akun Asesor:** Surat Tugas berstatus **`Draft`** hanya terlihat oleh Admin. Pastikan Admin LSP telah mengklik tombol **`Terbitkan Surat Tugas`** sehingga statusnya menjadi **`Diterbitkan`**.
