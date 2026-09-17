# Status Proyek: Radio Dakwah Sunnah Directory

Dokumen ini merangkum status proyek saat ini, data sampel yang tersedia, dan opsi deployment.

## 1. Status Proyek Saat Ini
Proyek ini sudah dibangun sebagai aplikasi **Progressive Web App (PWA)** monolitik. Berikut adalah tumpukan teknologi dan fitur yang sudah ada:

*   **Tech Stack**: SvelteKit (Frontend & Backend), Prisma ORM (Database), Tailwind CSS / Flowbite Svelte (Styling).
*   **Database**: Menggunakan SQLite untuk environment development lokal, dan dirancang untuk menggunakan **Turso** (libSQL) untuk production.
*   **Fitur Publik**: 
    *   Daftar radio dengan status `APPROVED_PUBLIC`.
    *   Pencarian dan filter berdasarkan nama, kota, atau tag.
    *   Pemutar audio persisten (langsung mendengarkan stream URL dari antarmuka web).
    *   Formulir usulan radio baru dari pengunjung.
*   **Fitur Admin**:
    *   Autentikasi (login admin tersimpan aman dengan session token di database, menggunakan Argon2 untuk hashing password).
    *   Manajemen stasiun (Tambah/Ubah/Hapus).
    *   Alur moderasi dan visibilitas stasiun (`PENDING_REVIEW`, `APPROVED_PUBLIC`, dll).

Secara keseluruhan, struktur proyek dan kerangka utama (Frontend, Backend, Database schema) sudah terbentuk dan siap untuk dikembangkan lebih lanjut atau langsung di-deploy.

---

## 2. Sample Data
Proyek ini memiliki skrip _seed_ untuk mengisi database dengan data awal. Anda bisa menjalankan perintah `npm run prisma:seed` untuk memasukkannya ke database lokal.

Data sampel stasiun radio ini diambil dari file `.agent/stations.seed.json`, yang berisi 11 data awal (rata-rata berstatus `PENDING_REVIEW` atau `PENDING_PERMISSION`). Beberapa contohnya:

1.  **Radio Rodja** (Cileungsi, Bogor - 756 AM)
2.  **Radio Tarbiyah Sunnah** (Makassar)
3.  **Radio Muslim** (Yogyakarta)
4.  **Radio Arrisalah** (Batu, Malang)
5.  **Rodja Majalengka** (Majalengka - 93.1 FM)

**Catatan Login Admin Default**:
*   **Email**: `admin@example.com`
*   **Password**: `givemepassword123`

---

## 3. Petunjuk Deployment Live (Opsi Gratis)

Karena aplikasi ini menggunakan **SvelteKit** dan **Prisma (dengan Turso)**, ada beberapa kombinasi layanan gratis (_Free Tier_) yang sangat ideal:

### Database (Wajib)
Semua opsi hosting di bawah ini disarankan menggunakan **Turso** sebagai database production karena ringan, berbasis Edge (libSQL/SQLite), dan memiliki paket gratis yang sangat murah hati.
1.  Buat database di Turso (via CLI: `turso db create radio-salaf`).
2.  Dapatkan Database URL dan Auth Token.
3.  Jalankan `DATABASE_URL="libsql://...turso.io?authToken=..." npx prisma db push` untuk memigrasi skema ke database online.

### Opsi 1: Vercel + Turso (Direkomendasikan & Sudah Dikonfigurasi)
Proyek Anda saat ini sudah menggunakan `@sveltejs/adapter-vercel` di `package.json`, sehingga ini adalah cara paling instan.
1. Push kode Anda ke repositori GitHub.
2. Login ke **Vercel**, buat proyek baru (Import Project) dan pilih repositori GitHub Anda.
3. Di bagian **Environment Variables**, tambahkan:
    *   `TURSO_DATABASE_URL`: `libsql://nama-db-anda.turso.io`
    *   `TURSO_AUTH_TOKEN`: `token-anda-dari-turso`
    *   `DATABASE_URL`: `libsql://nama-db-anda.turso.io?authToken=token-anda-dari-turso`
4. Klik **Deploy**. Vercel akan otomatis mengenali SvelteKit dan mem-build aplikasinya.

### Opsi 2: Netlify + Turso
Netlify juga sangat ramah untuk SvelteKit dan memiliki kuota gratis yang besar.
1. Instal adapter Netlify: `npm i -D @sveltejs/adapter-netlify`
2. Ubah isi `svelte.config.js` untuk menggunakan `adapter-netlify` (gantikan adapter-vercel).
3. Push perubahan ke GitHub.
4. Login ke **Netlify**, import dari GitHub.
5. Set **Environment Variables** yang sama seperti pada opsi Vercel.
6. Klik **Deploy**.

### Opsi 3: Cloudflare Pages + Turso
Cloudflare Pages sangat cepat karena berjalan di Edge network (sama seperti Turso), sehingga latensinya sangat rendah.
1. Instal adapter Cloudflare: `npm i -D @sveltejs/adapter-cloudflare`
2. Ubah isi `svelte.config.js` untuk menggunakan `adapter-cloudflare`.
3. Push ke GitHub.
4. Login ke dasbor **Cloudflare**, masuk ke menu **Workers & Pages** -> **Create application** -> **Pages** -> **Connect to Git**.
5. Set **Environment Variables** yang sama seperti di atas.
6. Klik **Save and Deploy**.
