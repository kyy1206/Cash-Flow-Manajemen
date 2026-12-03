# Laporan Fungsi dan Relasi Role Bocor Halus

**Status dokumen:** Gambaran implementasi saat ini  
**Tanggal pemeriksaan:** 15 November 2026

## 1. Ringkasan sistem

Bocor Halus adalah aplikasi pencatatan dan pengawasan keuangan operasional usaha. Sistem mengelola transaksi pemasukan/pengeluaran, sumber dana, pengajuan biaya, anggaran, utang-piutang, rekonsiliasi kas, laporan, notifikasi, dan akun pengguna.

Sistem ini **bukan POS**: tidak mengelola pesanan, katalog barang, stok, atau pencetakan struk. Penjualan dicatat sebagai transaksi keuangan, bukan sebagai detail pesanan.

Setiap data usaha dipisahkan menggunakan identitas usaha (`business_id`). Satu penerapan aplikasi dapat memiliki lebih dari satu usaha yang berdiri sendiri; pengguna hanya bekerja pada usaha yang terhubung ke akunnya.

## 2. Prinsip pembagian kewenangan

- **Owner menetapkan kebijakan dan mengelola usaha.**
- **Supervisor mengawasi serta memeriksa pekerjaan operasional, tetapi tidak mengambil alih kontrol Owner.**
- **Staff mencatat aktivitasnya sendiri dan mengikuti proses validasi.**
- Persetujuan atau pengajuan yang masih menunggu tidak mengubah saldo. Saldo mengikuti transaksi yang sudah berstatus `posted`.
- Transaksi yang sudah `posted` tidak diedit atau dihapus; koreksi dilakukan melalui reversal agar jejak transaksi tetap tersedia.
- Menu frontend membantu pengguna menemukan fungsi, tetapi pembatasan utama juga ditegakkan oleh API.

## 3. Fungsi dan batas setiap role

### Owner — pengelola dan pengendali usaha

**Fungsi yang tersedia**

- Melihat transaksi, saldo kas/rekening bersama, dashboard, laporan, pengajuan, utang-piutang, rekonsiliasi, dan audit usaha.
- Membuat serta mengubah akun Supervisor dan Staff, termasuk role dan status aktif.
- Mengelola sumber dana, kategori, aturan kategori wajib approval, anggaran, target bulanan, nama usaha, dan ambang approval.
- Melakukan transfer antar sumber dana.
- Menyetujui atau meminta perbaikan atas transaksi Supervisor yang perlu persetujuan.
- Mencatat pembayaran utang atau penerimaan piutang.
- Membalik transaksi yang telah diposting dengan alasan yang tercatat.

**Batas yang diterapkan**

- Tidak mencatat pemasukan/pengeluaran operasional biasa sebagai transaksi langsung.
- Tidak mengambil alih persetujuan pengajuan pengeluaran Staff; keputusan pengajuan Staff berada pada Supervisor.
- Tidak mengubah transaksi `posted` secara langsung dan tidak menghapus riwayatnya.

**Area menu utama:** Dashboard, Monitoring Transaksi, Pengawasan Pengajuan, Kas & Rekening, Utang & Piutang, Rekonsiliasi Kas, Laporan Keuangan, Anggaran Operasional, Kategori Arus Kas, Pengguna & Staf, Audit Trail, Pengaturan & Approval, serta AKUN.

### Supervisor — pengawas operasional dan approver

**Fungsi yang tersedia**

- Melihat transaksi usaha dan laporan usaha.
- Memeriksa transaksi Staff: memvalidasi atau meminta perbaikan dengan catatan.
- Menyetujui, menolak, atau meminta revisi pengajuan biaya Staff. Catatan keputusan wajib untuk penolakan atau permintaan revisi.
- Mencatat pemasukan dan pengeluaran operasional rutin; transaksi tersebut langsung diposting.
- Meninjau rekonsiliasi kas dan meminta hitung ulang. Review tidak mengubah saldo.
- Memantau anggaran dan mengirim rekomendasi penyesuaian kepada Owner.
- Memantau utang-piutang, menambahkan catatan verifikasi/follow-up, dan meneruskan utang supplier terbuka kepada Owner setelah pemeriksaan.

**Batas yang diterapkan**

- Tidak mengelola pengguna, sumber dana, kategori, pengaturan usaha, atau nilai anggaran.
- Tidak melakukan transfer antar kas/rekening.
- Tidak mencatat pengeluaran yang wajib approval atau mencapai/melewati ambang approval sebagai transaksi yang langsung diposting. Transaksi Supervisor tersebut menunggu Owner.
- Tidak menyetujui transaksinya sendiri.
- Tidak membuat hasil hitung rekonsiliasi dan tidak mengubah saldo melalui proses review.
- Tidak membuat utang/piutang atau mencatat penyelesaian/pembayarannya.

**Area menu utama:** Dashboard, Monitoring Transaksi, Pusat Approval Pengajuan, Monitoring Kas & Rekening, Utang & Piutang, Rekonsiliasi Kas, Laporan Operasional, Pengawasan Anggaran, serta AKUN.

### Staff — pencatat aktivitas harian

**Fungsi yang tersedia**

- Melihat dashboard aktivitas, transaksi, laporan, pengajuan, rekonsiliasi, dan utang-piutang dalam cakupan miliknya.
- Mengirim transaksi beserta bukti untuk divalidasi Supervisor.
- Memperbaiki dan mengirim ulang transaksi yang diminta revisi.
- Membuat pengajuan pengeluaran; setelah disetujui, mencatat pembayaran pengajuan sendiri.
- Mengirim hasil hitung rekonsiliasi; hanya pembuat catatan yang dapat mengirim ulang setelah diminta hitung ulang.
- Mencatat utang/piutang sendiri dan menyelesaikan piutang miliknya. Pembayaran utang supplier dibatasi kepada Owner.
- Menggunakan OCR untuk membantu mengisi rancangan transaksi; hasil OCR tidak membuat transaksi otomatis.

**Batas yang diterapkan**

- Tidak melihat transaksi atau laporan aktivitas pengguna lain.
- Tidak melihat atau mengelola anggaran bersama maupun pengaturan usaha; tidak mengelola kategori, sumber dana, atau pengguna.
- Tidak menyetujui pengajuan sendiri, tidak melakukan transfer, dan tidak meninjau rekonsiliasi.
- Pengeluaran yang memerlukan approval harus diajukan kepada Supervisor sebelum dibayarkan.
- Transaksi yang menunggu validasi belum mengubah saldo.

**Area menu utama:** Dashboard, Transaksi, Pengajuan, Kas & Rekening, Utang & Piutang, Rekonsiliasi, Laporan, serta AKUN. Kas/rekening dan saldo sumber dana merupakan data bersama usaha; ini tidak berarti Staff dapat melihat transaksi milik rekan kerja.

## 4. Matriks kewenangan

| Kemampuan | Owner | Supervisor | Staff |
|---|---|---|---|
| Melihat transaksi usaha | Semua | Semua | Miliknya sendiri |
| Melihat saldo sumber dana usaha | Ya | Ya | Ya, saldo bersama |
| Mencatat transaksi rutin | Tidak untuk pemasukan/pengeluaran; transfer diperbolehkan | Ya, langsung diposting bila tidak perlu approval | Mengirim untuk validasi |
| Memeriksa transaksi Staff | Tidak | Validasi atau minta revisi | Memperbaiki catatan sendiri |
| Menyetujui pengajuan biaya Staff | Tidak | Ya | Tidak |
| Pengeluaran Supervisor yang perlu approval | Menyetujui atau meminta revisi | Tidak dapat menyetujui sendiri | Tidak berlaku |
| Transfer antar sumber dana | Ya | Tidak | Tidak |
| Mengelola sumber dana/kategori | Ya | Baca | Baca seperlunya untuk pencatatan |
| Melihat/mengelola anggaran | Ya | Baca dan mengirim rekomendasi | Tidak |
| Meninjau rekonsiliasi | Tidak | Ya | Tidak |
| Membuat/mengirim hasil hitung rekonsiliasi | Ya | Tidak | Ya |
| Mengelola pengguna dan pengaturan usaha | Ya | Tidak | Tidak |
| Melihat laporan | Usaha | Usaha | Aktivitas sendiri |
| Mengelola profil dan notifikasi sendiri | Ya | Ya | Ya |

## 5. Alur kerja nyata

### A. Pencatatan transaksi Staff

1. Staff mengisi transaksi dan melampirkan bukti.
2. Sistem menyimpan transaksi sebagai Draft/menunggu validasi.
3. Supervisor memvalidasi atau meminta perbaikan disertai catatan.
4. Staff mengirim ulang jika diminta revisi.
5. Saldo baru berubah setelah transaksi tervalidasi dan diposting.

### B. Pengajuan biaya Staff

Alur status: `pending` → `approved`, `rejected`, atau `needs_revision`. Hanya pemohon Staff yang dapat memperbaiki dan mengirim ulang pengajuan `needs_revision`. Setelah disetujui, pemohon mencatat pembayaran sehingga pengajuan menjadi `paid` dan transaksi memengaruhi saldo. Persetujuan saja belum mengubah saldo.

### C. Transaksi Supervisor yang memerlukan persetujuan

Pengeluaran dengan kategori wajib approval atau nominal sama dengan/melebihi ambang usaha menunggu keputusan Owner. Supervisor tidak dapat menyetujui transaksinya sendiri. Pengeluaran rutin dan pemasukan Supervisor yang tidak terkena aturan tersebut langsung diposting.

### D. Rekomendasi anggaran

Supervisor dapat mengirim usulan top-up atau relokasi. Usulan tidak mengubah pagu maupun alokasi. Owner meninjau usulan dan melakukan perubahan anggaran melalui fungsi Owner.

Relokasi dibatasi sebesar sisa alokasi kategori sumber yang belum terpakai. Anggaran hanya dapat dialokasikan pada kategori pengeluaran.

### E. Rekonsiliasi kas

Owner atau Staff memasukkan hasil hitung dan sistem membandingkannya dengan saldo sistem. Supervisor meninjau hasil atau meminta hitung ulang. Rekonsiliasi adalah catatan pemeriksaan; proses ini tidak mengubah saldo.

### F. Utang dan piutang

Owner dapat mencatat serta menyelesaikan kewajiban. Staff dapat mengelola catatan yang dibuatnya sendiri, dengan pembayaran utang supplier tetap dibatasi kepada Owner. Supervisor hanya memantau, mencatat tindakan pemeriksaan/follow-up, atau mengeskalasi utang supplier ke Owner; tindakan Supervisor tidak mengubah sisa kewajiban atau saldo.

### G. Koreksi transaksi

Transaksi `posted` tidak dapat diedit atau dihapus. Owner membuat transaksi reversal dengan alasan, sehingga transaksi awal dan koreksinya tetap dapat ditelusuri.

## 6. Pemisahan data dan penegakan akses

- API yang memerlukan login menggunakan autentikasi token.
- Route frontend membatasi halaman khusus Owner seperti Pengguna, Pengaturan, Audit, dan Kategori.
- Backend menggunakan middleware role serta pemeriksaan di controller untuk operasi sensitif.
- Data keuangan memakai batas `business_id`; tes backend memeriksa isolasi antarusaha.
- Nama kategori unik per usaha. Jenis kategori tidak dapat diubah, dan kategori tidak dapat dihapus selama masih dirujuk anggaran, transaksi, atau pengajuan.
- Daftar transaksi, laporan, pengajuan, utang/piutang, dan rekonsiliasi Staff dibatasi pada aktivitas/record miliknya. Saldo kas/rekening tetap ditampilkan sebagai saldo bersama.
- Semua endpoint API terautentikasi menolak akun nonaktif. Token API pengguna dicabut saat Owner menonaktifkannya.

## 7. Catatan kondisi implementasi saat ini

1. **Subscription bukan bagian dari submenu role.** Halaman `/subscriptions` dan API subscription masih tersedia jika URL dibuka langsung oleh pengguna terautentikasi. Data subscription dimiliki masing-masing akun, bukan data keuangan bersama usaha. Ini adalah modul lama/terpisah, bukan kewenangan operasional Owner, Supervisor, atau Staff.
2. **Tampilan Staff sudah diseragamkan.** Seluruh halaman role Staff menggunakan `StaffFrame` dengan identitas, sidebar, topbar, warna teal, permukaan, tombol, tabel, dan status yang konsisten. Halaman Owner tetap menggunakan frame biru, sedangkan Supervisor menggunakan frame biru pengawasan.
3. **Endpoint setup Owner saat ini dapat membuat lebih dari satu usaha.** Status setup selalu menyatakan setup diperlukan, sedangkan pembuatan Owner dibatasi rate limit. Pembuatan akun tim setelahnya dilakukan dari menu Pengguna oleh Owner. Karena itu sistem saat ini mendukung beberapa usaha terisolasi dalam satu deployment, bukan hanya satu usaha per instalasi seperti deskripsi lama.
4. Halaman yang dilindungi login meliputi Dashboard, Transaksi, Pengajuan, Kas & Rekening, Utang & Piutang, Rekonsiliasi, Anggaran, Laporan, Notifikasi, Profil, dan modul Subscription. Menu tidak selalu identik antarrole; aksi dan data tetap mengikuti role.

## 8. Verifikasi

Pada pemeriksaan tanggal dokumen ini:

- `php artisan test`: **113 tes lulus, 713 assertions**.
- `npm run lint`: lulus.
- `npm run build`: lulus; Vite masih memberi peringatan bahwa bundle JavaScript utama melebihi 500 kB setelah minifikasi.

Hasil tes mendukung alur dan batas akses yang diuji, tetapi bukan pengganti pengujian operasional pada lingkungan hosting maupun pemeriksaan keamanan menyeluruh.
