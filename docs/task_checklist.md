# Task Checklist

Berikut adalah checklist tugas untuk pengembangan dan deployment proyek **Radio Dakwah Sunnah Directory**.

## 1. Setup & Environment
- [x] Inisialisasi proyek SvelteKit.
- [x] Konfigurasi Tailwind CSS dan Flowbite Svelte.
- [x] Setup Prisma ORM dengan SQLite (lokal).
- [x] Buat skrip migrasi database awal (`npx prisma migrate dev`).
- [x] Buat skrip seed untuk data awal (`prisma/seed.js`).

## 2. Pengembangan Fitur Utama (Development)
- [x] Buat layout utama UI publik.
- [x] Implementasi daftar radio dari database.
- [x] Implementasi fitur pencarian dan filter radio.
- [x] Buat komponen Audio Player persisten.
- [x] Buat halaman form usulan radio baru.
- [x] Konfigurasi Vite PWA plugin.

## 3. Pengembangan Dashboard Admin
- [x] Setup sistem routing proteksi khusus Admin (`/admin`).
- [x] Implementasi halaman Login Admin dengan hashing Argon2.
- [x] Buat halaman daftar manajemen radio (Tabel Admin).
- [x] Fitur Tambah/Ubah/Hapus data radio.
- [x] Fitur update status & visibilitas radio (Moderasi).

## 4. Persiapan Deployment (Turso + Vercel)
- [ ] Buat akun dan database baru di **Turso** (`turso db create radio-salaf`).
- [ ] Dapatkan Auth Token Turso (`turso db tokens create radio-salaf`).
- [ ] Lakukan push schema ke database Turso (`npx prisma db push`).
- [ ] Login dan sambungkan repository GitHub ke **Vercel**.
- [ ] Set Environment Variables di Vercel:
  - `TURSO_DATABASE_URL`
  - `TURSO_AUTH_TOKEN`
  - `DATABASE_URL`
- [ ] Lakukan deploy (build aplikasi) di Vercel.

## 5. Post-Deployment & Maintenance
- [ ] Verifikasi login Admin di environment production.
- [ ] Verifikasi pemutar audio berjalan lancar tanpa error CORS.
- [ ] Cek fungsionalitas PWA (tes install di mobile device).
- [ ] Pastikan form usulan radio berfungsi dan data masuk ke panel Admin.
- [x] Jalankan linter dan formatter untuk memastikan kebersihan kode (`npm run check`).
