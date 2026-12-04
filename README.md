# Bocor Halus

Bocor Halus adalah aplikasi web progresif (PWA) untuk mencatat dan memantau keuangan usaha/UMKM. Aplikasi menyediakan buku transaksi, saldo kas dan rekening, kontrol pengajuan pengeluaran, rekonsiliasi, utang-piutang, anggaran, laporan, serta pengelolaan akses berdasarkan role.

> **Cakupan:** satu deployment dapat melayani beberapa usaha dengan data yang terpisah. Aplikasi ini bukan POS/kasir: tidak mengelola pesanan, katalog produk, pencetakan struk, atau stok barang. Pemasukan penjualan dicatat sebagai transaksi keuangan aktual. Owner dan Supervisor dapat memantau data usaha; Staff melihat transaksi dan laporan aktivitas yang dicatatnya sendiri. Kas/rekening merupakan sumber dana usaha bersama.

Lihat [Laporan Fungsi dan Relasi Role](./LAPORAN-FUNGSI-DAN-RELASI-ROLE.md) untuk uraian peran, batas kewenangan, alur kerja nyata, pemisahan data, dan catatan kondisi implementasi.

## Daftar isi

- [Fitur](#fitur)
- [Role dan hak akses](#role-dan-hak-akses)
- [Laporan Fungsi dan Relasi Role](./LAPORAN-FUNGSI-DAN-RELASI-ROLE.md)
- [Alur bisnis penting](#alur-bisnis-penting)
- [Teknologi](#teknologi)
- [Struktur proyek](#struktur-proyek)
- [Menjalankan secara lokal](#menjalankan-secara-lokal)
- [Konfigurasi](#konfigurasi)
- [Docker untuk Azure](#docker-untuk-azure)
- [Halaman aplikasi](#halaman-aplikasi)
- [Ringkasan API](#ringkasan-api)
- [Data utama](#data-utama)
- [Menjalankan pengujian](#menjalankan-pengujian)
- [Batasan dan catatan operasional](#batasan-dan-catatan-operasional)

## Fitur

- **Dashboard usaha:** ringkasan saldo, pemasukan dan pengeluaran berdasarkan periode, pengajuan yang menunggu, kas/rekening, aktivitas terbaru, dan pemakaian anggaran kategori.
- **Buku transaksi:** catat pemasukan, pengeluaran, dan transfer internal; simpan kategori, sumber dana, tanggal, merchant, metode pembayaran, dan keterangan; filter serta cari riwayat.
- **Bukan POS:** penjualan harian dapat dicatat sebagai satu transaksi pemasukan tanpa input pesanan atau barang satu per satu. Penjualan kredit dicatat sebagai piutang; kas baru bertambah saat pembayaran diterima.
- **Kas dan rekening:** kelola beberapa sumber dana bertipe kas tunai, rekening bank, atau lainnya. Saldo dihitung dari saldo awal dan transaksi yang sudah diposting.
- **Persetujuan pengeluaran:** Staff dapat mengajukan pengeluaran dan melampirkan bukti JPG/PNG/PDF maksimal 5 MB. Supervisor dapat menyetujui atau menolak dengan catatan. Pengeluaran yang disetujui baru memengaruhi saldo setelah Staff mencatat pembayarannya.
- **Baca struk (OCR):** Staff dapat mengunggah JPG, PNG, WEBP, atau PDF untuk mengisi rancangan transaksi. Hasilnya harus ditinjau dan dikoreksi sebelum disimpan.
- **Anggaran:** Owner mengatur target bulanan dan alokasi per kategori; Supervisor memantau realisasi dan dapat mengirim rekomendasi penyesuaian kepada Owner tanpa mengubah pagu.
- **Kategori:** kelola kategori pemasukan/pengeluaran; kategori pengeluaran dapat ditandai wajib melalui approval.
- **Utang dan piutang:** catat pihak terkait, nominal, deskripsi, dan tanggal jatuh tempo; catat pembayaran/penerimaan untuk memperbarui sisa dan buku transaksi. Supervisor memantau, menyimpan catatan pemeriksaan/follow-up, dan dapat meneruskan utang supplier kepada Owner tanpa mengeksekusi pembayaran.
- **Rekonsiliasi:** bandingkan saldo sistem dengan hasil hitung kas/rekening dan minta Supervisor melakukan review.
- **Laporan:** ringkasan tahunan, arus kas bulanan, pengeluaran per kategori dan per hari, serta perbandingan terhadap anggaran.
- **Pengguna dan audit trail:** Owner dapat membuat akun Staff/Supervisor, mengubah data/role, mereset password, menonaktifkan atau mengaktifkannya, serta melihat riwayat tindakan yang tercatat.
- **Profil dan notifikasi:** ubah profil/kredensial, lihat notifikasi approval, peringatan anggaran, dan pengingat subscription.
- **Progressive Web App (PWA):** shell aplikasi dan aset build dapat dibuka setelah pernah dimuat. Data API dan data akun tidak tersedia offline.

## Role dan hak akses

| Kemampuan | Owner | Supervisor | Staff |
|---|:---:|:---:|:---:|
| Dashboard dan saldo kas/rekening bersama | Ya | Ya | Ya |
| Melihat transaksi usaha | Semua | Semua | Transaksi sendiri |
| Mencatat pemasukan/pengeluaran langsung | Tidak; Owner memantau dan mengoreksi transaksi | Pemasukan/pengeluaran rutin langsung diposting; pengeluaran wajib approval atau mencapai ambang menunggu Owner | Draft menunggu validasi Supervisor sebelum memengaruhi saldo |
| Memeriksa transaksi Staff | Tidak | Validasi atau minta perbaikan dengan catatan | Mengirim ulang transaksi yang diminta untuk diperbaiki |
| Transfer antar kas/rekening | Ya | Tidak | Tidak |
| Mengajukan pengeluaran dan mencatat pembayaran pengajuan sendiri | Tidak untuk pengajuan baru | Tidak untuk pengajuan baru | Ya |
| Menyetujui, menolak, atau meminta revisi pengajuan Staff | Tidak | Ya; catatan revisi/penolakan wajib | Tidak; hanya pemohon yang dapat memperbaiki dan mengirim ulang |
| Mengelola sumber dana (membuat dan mengubah) | Ya | Lihat | Lihat |
| Mengelola kategori dan aturan wajib approval | Ya | Lihat | Lihat |
| Melihat dan mengelola target bulanan serta anggaran kategori | Ya | Lihat | Tidak |
| Mengajukan rekomendasi penyesuaian anggaran | Menerima notifikasi dan meninjau | Ya; permintaan tidak mengubah anggaran | Tidak |
| Laporan | Semua data | Semua data | Terbatas ke transaksi sendiri |
| Membuat/mengubah akun Staff dan Supervisor, mengatur role/status, reset password | Ya | Tidak | Tidak |
| Mengubah pengaturan usaha dan ambang approval | Ya | Tidak | Tidak |
| Membalikkan/koreksi transaksi melalui pencatatan reversal | Ya | Tidak | Tidak |
| Mengirim dan melihat rekonsiliasi | Ya | Ya | Ya (daftar Staff dibatasi ke miliknya) |
| Review rekonsiliasi | Tidak melalui endpoint review saat ini | Ya | Tidak |
| Utang/piutang | Semua data; dapat mencatat pembayaran/penerimaan | Semua data; catatan pemeriksaan/follow-up dan eskalasi saja, tanpa membuat catatan atau menyelesaikan utang/piutang | Mencatat dan mengelola catatan sendiri |
| Notifikasi dan profil sendiri | Ya | Ya | Ya |

Owner sekaligus menjalankan fungsi Admin; tidak ada role Admin tersendiri. Keputusan atas pengajuan Staff tetap menjadi wewenang Supervisor; Owner meninjau pengeluaran berisiko yang dicatat Supervisor. Role dicek kembali oleh middleware/API, tidak hanya dengan menyembunyikan navigasi. Akun nonaktif tidak dapat login dan ditolak oleh pemeriksaan role.

### Persetujuan pengeluaran

Staff tidak dapat langsung memposting pengeluaran apabila kategori ditandai **wajib approval**, atau jika nominalnya **sama dengan atau lebih besar dari ambang approval** usaha; Staff harus mengajukan pengeluaran kepada Supervisor. Pengeluaran Supervisor yang memenuhi salah satu aturan tersebut menjadi Draft dan menunggu persetujuan Owner, sehingga Supervisor tidak menyetujui transaksinya sendiri. Pemasukan dan pengeluaran rutin Supervisor diposting langsung. Transfer antar-kas/rekening hanya dapat dicatat Owner. Jika ambang tidak diatur, hanya aturan kategori yang berlaku. Owner mengatur nama usaha dan ambang melalui **Pengaturan Usaha**. Owner tidak mencatat pemasukan/pengeluaran operasional dan tidak menyetujui pengajuan Staff.

Alur status pengajuan Staff: `pending` → `approved`, `rejected`, atau `needs_revision`; pengajuan `needs_revision` hanya dapat diperbaiki dan dikirim ulang oleh Staff pemohon, lalu kembali ke `pending`. Setelah disetujui, Staff mencatat pembayaran → `paid`. Pengajuan yang masih menunggu, diminta revisi, atau baru disetujui belum membuat transaksi dan tidak mengubah saldo. Staff tidak dapat menyetujui pengajuannya sendiri. Pengeluaran Supervisor yang perlu approval mengikuti alur Draft → persetujuan atau permintaan revisi Owner; setelah dikirim ulang, transaksi kembali menunggu Owner dan saldo baru berubah setelah disetujui.

## Alur bisnis penting

1. **Setup Owner:** halaman `/setup` membuat akun Owner dan usaha baru. Sistem membuat kas tunai dengan saldo awal nol dan empat kategori awal (Penjualan, Pemasukan Lain, Bahan Baku, Operasional). Endpoint setup saat ini dapat dipakai untuk membuat lebih dari satu usaha; pembuatan akun Supervisor/Staff untuk suatu usaha dilakukan oleh Owner terkait.
2. **Operasi harian:** transaksi usaha tercatat dalam satu buku. Owner/Supervisor dapat memantau seluruh transaksi, sedangkan Staff hanya melihat transaksi yang dicatatnya. Saldo kas/rekening bersama berasal dari saldo awal ditambah pemasukan, dikurangi pengeluaran, dan disesuaikan transfer internal; transfer tidak dihitung sebagai pemasukan/pengeluaran.
3. **OCR struk:** backend meneruskan file ke OCR.Space dan mengembalikan usulan merchant, nominal, tanggal, metode pembayaran, serta deskripsi. OCR tidak membuat transaksi dengan sendirinya.
4. **Koreksi transaksi:** transaksi yang sudah diposting tidak dapat diedit atau dihapus. Owner membalik transaksi dengan alasan yang tercatat, bukan menghapus riwayat keuangan secara diam-diam.
5. **Anggaran dan notifikasi:** peringatan dapat dibuat saat pengeluaran mencapai 50% atau 80% anggaran, atau melewati 100%. Supervisor dapat mengirim usulan top-up atau relokasi ke Owner; Owner meninjau permintaan dan tetap melakukan perubahan melalui kontrol anggaran Owner. Mengirim atau meninjau permintaan tidak mengubah target maupun alokasi secara otomatis. Pengingat subscription aktif dibuat untuk tanggal jatuh tempo dalam tujuh hari. Notifikasi dapat ditandai satu per satu atau sekaligus telah dibaca.

## Teknologi

- **Frontend:** React 19, Vite 8, React Router 7, Axios.
- **Backend:** PHP 8.3+, Laravel 13, Laravel Sanctum.
- **Database:** MySQL 8.4.
- **OCR struk:** OCR.Space API (opsional).

## Struktur proyek

```text
.
├── backend/       # Laravel REST API, migrasi, model, dan feature tests
├── frontend/      # React SPA, halaman, dan aset PWA
├── README.md      # Dokumentasi utama aplikasi
└── LAPORAN-FUNGSI-DAN-RELASI-ROLE.md
```

## Menjalankan secara lokal

Pastikan PHP 8.3+, Composer, Node.js/npm, MySQL, dan ekstensi PHP yang dibutuhkan Laravel termasuk `pdo_mysql` tersedia.

### 1. Siapkan backend

Buka terminal di folder `backend`:

```powershell
cd backend
composer install
Copy-Item .env.example .env
php artisan key:generate
php artisan migrate
php artisan serve
```

Pastikan MySQL aktif dan nilai `DB_DATABASE`, `DB_USERNAME`, serta `DB_PASSWORD` di `.env` cocok dengan database dan akun MySQL yang sudah dibuat. Jika `.env` sudah tersedia, jangan menimpanya; cukup pastikan konfigurasi database dan `APP_KEY` sudah benar.

API berjalan secara default di `http://localhost:8000/api`.

### 2. Siapkan frontend

Buka terminal lain di folder `frontend`:

```powershell
cd frontend
npm install
npm run dev
```

Vite akan menampilkan alamat lokal (biasanya `http://localhost:5173`). Frontend secara default mengakses `http://localhost:8000/api`. Untuk API di alamat lain, buat `frontend/.env`:

```dotenv
VITE_API_URL=http://localhost:8000/api
```

### 3. Buat Owner pertama

Buka `/setup` (atau `/register`) pada alamat frontend dan isi nama, email, nama usaha, serta password minimal 8 karakter yang memiliki huruf besar, huruf kecil, angka, dan simbol untuk membuat akun Owner dan usaha. Aturan yang sama berlaku ketika Owner membuat atau mereset akun tim dan ketika pengguna mengganti password. Saat login, password lama tetap diterima agar akun yang sudah ada tidak terkunci. Endpoint setup dapat diakses publik dan dibatasi rate limit; setiap pendaftaran Owner membuat usaha baru yang terpisah. Untuk menambahkan anggota tim ke usaha yang sudah ada, Owner membuat akun Supervisor/Staff dari halaman **Pengguna**.

## Konfigurasi

Konfigurasi backend berada di `backend/.env`; konfigurasi database memakai MySQL dan mail driver `log`.

| Variabel | Kegunaan |
|---|---|
| `APP_URL` | URL backend Laravel |
| `FRONTEND_URL` | Origin frontend yang diizinkan mengakses API; pisahkan beberapa origin dengan koma |
| `DB_CONNECTION` | Driver database; gunakan `mysql` |
| `DB_HOST`, `DB_PORT` | Host dan port MySQL |
| `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` | Database dan kredensial MySQL; jangan commit password |
| `RECEIPT_OCR_API_KEY` | Kunci OCR.Space (opsional; tetap di backend, jangan masukkan ke frontend) |
| `RECEIPT_OCR_LANGUAGE` | Bahasa OCR; default `auto` |
| `RECEIPT_OCR_ENGINE` | Engine OCR.Space; default `2` |
| `VITE_API_URL` | URL dasar API frontend; development default `http://localhost:8000/api`, production wajib HTTPS atau `/api` bila API di-proxy pada origin yang sama |

Endpoint OCR menerima berkas maksimal 10 MB dalam format JPG/JPEG, PNG, WEBP, atau PDF. Tanpa `RECEIPT_OCR_API_KEY`, input manual tetap tersedia tetapi OCR mengembalikan status layanan belum dikonfigurasi.

## Docker untuk Azure

Compose menjalankan MySQL 8.4, Laravel `artisan serve`, dan Vite development server. Ini hanya untuk demo/testing, bukan production. MySQL tidak dipublikasikan ke host; database dan file backend disimpan dalam named volumes.

Pastikan Docker Engine dan Compose plugin sudah terpasang di VM. Dari root repository, salin `.env.docker.example` menjadi `.env.docker`, lalu isi:

- `PUBLIC_URL`: `http://` diikuti IP publik VM, tanpa port atau garis miring di akhir.
- `APP_KEY`: hasilkan dengan `printf 'base64:%s\n' "$(openssl rand -base64 32 | tr -d '\n')"`.
- `DB_PASSWORD` dan `MYSQL_ROOT_PASSWORD`: dua password acak yang berbeda. Jangan commit `.env.docker`; file tersebut sudah diabaikan Git.

Jalankan stack:

```bash
docker compose --env-file .env.docker up --build -d
docker compose --env-file .env.docker logs -f backend frontend
```

Compose menunggu MySQL sehat, lalu menjalankan migrasi sebelum Laravel mulai. Buka `http://IP-PUBLIK-VM:5173`; API tersedia pada port `8000`. Di Azure Network Security Group, batasi inbound TCP `5173` dan `8000` ke IP klien yang diperlukan; jangan membuka port `3306`. Untuk menghentikan stack tanpa menghapus data:

```bash
docker compose --env-file .env.docker down
```

`APP_DEBUG=true` dan development server hanya sesuai untuk pengujian terbatas. Jangan jadikan konfigurasi ini deployment production publik.

## Persiapan deployment production

### Azure VM dengan HTTPS dan Docker Compose

Compose demo di atas tetap untuk testing terbatas. Untuk deployment publik, gunakan konfigurasi production terpisah berikut.

1. Gunakan Static Public IP Azure dan buat DNS label pada IP tersebut, misalnya `aplikasi.<region>.cloudapp.azure.com`. Label DNS Azure memberi hostname tanpa perlu membeli domain. Pastikan hostname mengarah ke VM.
2. Pada Azure Network Security Group, buka TCP `80` dan `443` untuk publik agar Caddy dapat menerima trafik dan memperoleh sertifikat HTTPS. Jangan buka port `3306`, `5173`, atau `8000`.
3. Dari root repository di VM, salin template environment lalu isi `AZURE_HOSTNAME`, `APP_KEY`, `DB_PASSWORD`, dan `MYSQL_ROOT_PASSWORD` dengan nilai unik:

   ```bash
   cp deploy/azure-production.env.example .env.production
   nano .env.production
   ```

   Buat APP_KEY dengan `printf 'base64:%s\n' "$(openssl rand -base64 32 | tr -d '\n')"` dan buat dua password database yang panjang serta berbeda. Jangan commit atau membagikan `.env.production`.
4. Jalankan stack production:

   ```bash
   docker compose --env-file .env.production -f compose.production.yaml up --build -d
   docker compose --env-file .env.production -f compose.production.yaml ps
   docker compose --env-file .env.production -f compose.production.yaml logs --tail=100 backend caddy
   ```

   Caddy mengurus HTTPS otomatis untuk hostname Azure. Frontend dan API tersedia pada hostname yang sama; hanya port `80` dan `443` yang dipublikasikan. Migrasi dijalankan saat backend mulai. Database tidak di-seed otomatis; buat Owner melalui halaman `/register`.
5. Untuk update manual setelah push ke Git:

   ```bash
   git pull origin main
   docker compose --env-file .env.production -f compose.production.yaml up --build -d
   ```

   Pastikan branch sesuai dengan branch yang Anda gunakan. Jangan jalankan `docker compose down -v`, karena dapat menghapus data database dan sertifikat pada volume.

Konfigurasi production menggunakan PHP-FPM, Nginx untuk frontend/API, dan Caddy sebagai TLS reverse proxy. Data MySQL, file aplikasi, dan sertifikat HTTPS disimpan pada named volumes. Tetap jadwalkan backup database/volume secara terpisah.

### Hosting frontend dan backend terpisah

Frontend dan backend dapat di-host terpisah. Domain provider belum ditentukan di repository ini, jadi sesuaikan URL dan aturan fallback SPA pada platform yang dipilih.

### Backend

1. Arahkan domain API ke folder `backend/public` dan aktifkan HTTPS.
2. Atur environment production, minimal `APP_ENV=production`, `APP_DEBUG=false`, `APP_URL=https://api.domain-anda`, dan `FRONTEND_URL=https://app.domain-anda`. `FRONTEND_URL` boleh berisi beberapa origin dipisahkan koma.
3. Isi `APP_KEY` dengan key unik hasil `php artisan key:generate`; jangan commit `.env` atau membagikan key.
4. Gunakan database MySQL production yang persisten dan kredensial khusus dengan password kuat.
5. Jalankan migrasi dengan `php artisan migrate --force`.

### Frontend dan PWA

1. Atur build environment variable `VITE_API_URL` di provider frontend, contohnya `https://api.domain-anda/api`. Gunakan `/api` hanya bila provider/reverse proxy meneruskan path tersebut ke backend pada domain frontend.
2. Jalankan `npm run build` dan publish isi `frontend/dist`.
3. Arahkan domain frontend ke HTTPS dan aktifkan fallback SPA ke `index.html` untuk path seperti `/dashboard`. Aplikasi saat ini mengasumsikan dipasang pada root domain, bukan subfolder.
4. Pastikan `/manifest.webmanifest` dan `/service-worker.js` dapat diakses dari origin frontend. Service worker menyimpan shell/aset frontend, bukan API atau data transaksi.
5. Setelah deploy, periksa DevTools → Application → Manifest dan Service Workers, lalu uji login/API dan pemasangan aplikasi di perangkat. Browser harus mengakses frontend dan API melalui HTTPS.

Vite menolak production build bila `VITE_API_URL` tidak diatur, masih memakai localhost, atau bukan URL HTTPS yang berakhir dengan `/api` maupun path same-origin `/api`. Ini mencegah build production terhubung tanpa sengaja ke backend lokal atau koneksi tidak aman.

## Halaman aplikasi

| URL | Fungsi | Akses |
|---|---|---|
| `/setup`, `/register` | Membuat akun Owner dan usaha baru | Publik; endpoint setup dibatasi rate limit |
| `/login` | Login | Publik |
| `/dashboard` | Ringkasan keuangan per bulan | Semua role |
| `/transactions` | Catat transaksi; lihat transaksi usaha oleh Owner/Supervisor dan transaksi sendiri oleh Staff; OCR untuk Staff | Semua role |
| `/requests` | Pengajuan, keputusan, dan pencatatan pembayaran | Semua role, aksi mengikuti role |
| `/wallets` | Lihat kas/rekening; Owner dapat mengelola | Semua role |
| `/debts` | Membaca, mencatat, memfilter, dan menyelesaikan utang/piutang sesuai role | Semua role |
| `/debts/{id}/supervisor-actions`, `/debts/{id}/escalate` | Catatan pemeriksaan supplier, arahan follow-up piutang, dan eskalasi tagihan ke Owner; hanya Supervisor |
| `/reconciliations` | Staff mengirim hasil hitung untuk review; Owner dapat melihat dan mencatat hasil hitung; Supervisor meninjau atau meminta hitung ulang |
| `/budgets` | Lihat dan kelola rencana/anggaran | Owner/Supervisor; perubahan data oleh Owner |
| `/categories` | Kategori dan aturan approval | Owner |
| `/reports` | Laporan keuangan (transaksi sendiri untuk Staff) | Semua role |
| `/users` | Buat, ubah role/data, reset password, dan aktifkan/nonaktifkan Staff/Supervisor | Owner |
| `/settings` | Nama usaha dan ambang approval | Owner |
| `/audit` | Riwayat aktivitas | Owner |
| `/notifications` | Riwayat notifikasi; Supervisor dapat memfilter approval dan rekonsiliasi serta melihat antrean review aktif | Semua role |
| `/profile` | Profil dan password akun | Semua role |
| `/subscriptions` | Pengelolaan catatan subscription pribadi per akun; bukan bagian dari menu role | Semua role terautentikasi; modul terpisah |

`/setup` mengarah ke formulir `/register`. Rute lama `/expenses`, `/expenses/manual`, dan `/expenses/ocr` diarahkan ke `/transactions`.

## Ringkasan API

Semua endpoint memakai prefix `/api`. Kecuali setup dan login, endpoint berikut memerlukan token Sanctum.

| Endpoint | Fungsi / pembatasan utama |
|---|---|
| `GET /setup/status`, `POST /setup/owner` | Memeriksa dan membuat Owner pertama |
| `POST /login`, `POST /logout` | Login dan logout |
| `GET/PATCH /profile`, `GET /user` | Profil dan pengguna yang sedang login |
| `/dashboard`, `/reports` | Ringkasan periode; laporan untuk Owner/Supervisor mencakup usaha dan laporan Staff hanya mencakup transaksinya sendiri |
| `/transactions` | Daftar, buat, dan lihat transaksi. Supervisor memeriksa transaksi Staff; Owner menyetujui pengeluaran Supervisor yang wajib approval/di atas ambang. Transaksi yang sudah diposting tidak dapat diubah atau dihapus; transfer hanya oleh Owner dan koreksi dilakukan melalui `POST /transactions/{id}/reverse` |
| `/wallets`, `/categories` | Data sumber dana dan kategori; perubahan dibatasi ke Owner |
| `/monthly-plans`, `/budgets` | Baca oleh Owner/Supervisor, perubahan oleh Owner |
| `/budget-adjustment-requests` | Supervisor mengirim rekomendasi; Owner melihat permintaan usaha dan menandainya ditinjau. Tidak mengubah pagu/alokasi |
| `/expense-requests` | Mengajukan, melihat bukti, menyetujui/menolak/meminta revisi oleh Supervisor, mengirim ulang revisi oleh Staff pemohon, dan mencatat pembayaran sesuai role |
| `/debts`, `/debts/{id}/settle` | Membaca/mencatat serta menyelesaikan utang/piutang; Supervisor tidak dapat mencatat atau menyelesaikan |
| `/debts/{id}/supervisor-actions`, `/debts/{id}/escalate` | Menyimpan catatan Supervisor dan mengirim notifikasi eskalasi ke Owner; tidak mengubah sisa utang/piutang atau saldo kas |
| `/reconciliations` | Mengirim/melihat hasil rekonsiliasi sesuai role; Supervisor tidak membuat hasil hitung |
| `/reconciliations/{id}/review`, `/request-recount`, `/resubmit` | Review dan minta hitung ulang oleh Supervisor; kirim ulang hanya oleh Staff pencatat |
| `POST /receipt-extractions` | Ekstraksi OCR untuk Staff; tidak membuat transaksi |
| `/subscriptions` | Operasi CRUD subscription |
| `/notifications`, `/notifications/{id}/read`, `/notifications/read-all` | Melihat, memfilter kategori approval/rekonsiliasi/anggaran/tagihan/utang-piutang, dan menandai notifikasi |
| `/users`, `/business-settings`, `/audit-logs` | Manajemen usaha khusus Owner |

## Data utama

- `users`: identitas akun, role, dan status aktif.
- `business_settings`: identitas usaha serta ambang persetujuan.
- `wallets`: sumber dana dan saldo awal; saldo berjalan dihitung dari transaksi.
- `categories`: jenis kategori dan penanda kewajiban approval.
- `transactions`: pemasukan, pengeluaran, transfer, sumber transaksi, dan status posting.
- `monthly_plans` dan `budgets`: target bulanan dan alokasi kategori.
- `budget_adjustment_requests`: usulan top-up/relokasi Supervisor beserta status tinjauan Owner; tidak menjalankan perubahan anggaran.
- `expense_requests` dan `approval_logs`: pengajuan dan jejak keputusan.
- `debts` dan `debt_supervisor_actions`: utang/piutang serta catatan pemeriksaan, arahan follow-up, dan eskalasi Supervisor yang dapat ditelusuri. Catatan dan eskalasi tidak mengubah sisa utang/piutang atau saldo kas.
- `reconciliations`: pemeriksaan saldo berstatus `pending`, `needs_recount`, atau `reviewed`; hasil review dan instruksi hitung ulang dicatat terpisah dari catatan Staff. Proses ini tidak mengubah saldo kas.
- `audit_logs` dan `notifications`: jejak perubahan dan pemberitahuan pengguna; pengajuan dan pengiriman ulang rekonsiliasi memberi notifikasi kepada Supervisor aktif.
- `subscriptions`: data subscription dan tanggal jatuh tempo.

Skema database dibuat dan diperbarui melalui Laravel migrations di `backend/database/migrations`.

## Menjalankan pengujian

Dari folder `backend`:

```powershell
php artisan test
```

Dari folder `frontend`:

```powershell
npm run lint
npm run build
```

## Batasan dan catatan operasional

- OCR meneruskan berkas struk ke layanan pihak ketiga OCR.Space. Jangan unggah data sensitif tanpa meninjau kebijakan privasi dan ketentuan layanan provider.
- Hasil OCR bersifat perkiraan; pengguna harus memeriksa nominal, tanggal, merchant, metode pembayaran, dan kategori sebelum menyimpan transaksi.
- PWA hanya menyimpan shell dan aset frontend. Permintaan API, transaksi, dan data akun tidak tersedia saat offline.
- Berkas bukti pengajuan disimpan pada disk privat backend dan hanya dapat diunduh oleh pembuatnya, Owner, atau Supervisor.
- Pencatatan pembayaran utang/piutang tersedia sesuai role; pembayaran bertahap didukung oleh API.
- Role untuk operasi sensitif tetap ditegakkan oleh backend; pembatasan tampilan frontend bukan pengganti otorisasi API.
- Staff tidak menerima data target maupun alokasi anggaran bersama melalui dashboard atau laporan; laporan Staff hanya memuat aktivitas transaksinya sendiri.
- Semua endpoint API terautentikasi memeriksa status aktif akun. Saat akun dinonaktifkan oleh Owner, seluruh token API akun tersebut dicabut.
