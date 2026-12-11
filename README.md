# Radio Dakwah Sunnah Directory (PWA)

Aplikasi repositori/direktori streaming radio dakwah sunnah/salaf terpusat berbasis web. Dibangun sebagai aplikasi monolith PWA (Progressive Web App) menggunakan **SvelteKit**, **Prisma ORM**, **SQLite/Turso**, dan **Vite PWA**.

## Fitur Utama

### 📻 Halaman Publik (Tanpa Login)

- **Daftar Radio Publik**: Menampilkan stasiun radio yang telah mendapatkan persetujuan/izin publik (`APPROVED_PUBLIC`).
- **Pencarian & Filter**: Memudahkan pencarian radio berdasarkan nama, kota, maupun tag kategori.
- **Audio Player Persisten**: Mendengarkan siaran langsung radio langsung dari antarmuka web (stream audio ditarik langsung dari URL asal radio).
- **Usulkan Radio**: Formulir bagi pengunjung untuk mengusulkan stasiun radio baru yang belum terdaftar.
- **Dukungan PWA**: Aplikasi dapat diinstal ke layar beranda perangkat mobile/desktop dan memuat shell aplikasi secara offline.
- **Chrome Extension (Laptop / Desktop)**: Ekstensi Manifest V3 di folder `chrome-extension/` (dan otomatis terpaket menjadi `/radio-sunnah-chrome-extension.zip` saat build) sehingga pengguna laptop cukup klik ikon di toolbar / Side Panel Chrome tanpa harus membuka tab browser, dengan audio tetap menyala di latar belakang (`chrome.offscreen`).

### 🛡️ Dashboard Admin

- **Autentikasi Sederhana**: Login terproteksi menggunakan session cookie berbasis token aman di database.
- **Manajemen Stasiun**: Menambah, mengubah, atau menghapus data stasiun radio secara manual.
- **Alur Izin & Visibilitas**: Mengatur status izin radio (`PENDING_REVIEW`, `PENDING_PERMISSION`, `APPROVED_PUBLIC`, `APPROVED_PRIVATE`, `REJECTED`).
- **Moderasi Usulan**: Memproses (menolak atau menyetujui) usulan radio baru dari publik.
- **Analitik Pengunjung & Radio (`/admin/analytics`)**: Memantau jumlah pengunjung unik & sesi aktif real-time, lokasi asal (kota & negara), durasi kunjungan di web, serta stasiun radio yang diputar beserta durasi dengarnya dengan filter lengkap.

---

## Spesifikasi Teknologi

- **Framework**: SvelteKit
- **Bahasa**: TypeScript
- **ORM**: Prisma ORM
- **Database**: SQLite (Development) / Turso/libSQL (Production)
- **PWA**: `@vite-pwa/sveltekit`
- **Deployment**: Netlify

---

## Panduan Pengembangan Lokal

### 1. Prasyarat

Pastikan Anda memiliki **Node.js** terinstal di komputer Anda.

### 2. Instalasi Dependency

```sh
npm install
```

### 3. Konfigurasi Environment

Buat atau edit file `.env` di root direktori proyek:

```env
DATABASE_URL="file:./dev.db"
```

### 4. Setup Database & Migrasi

Jalankan perintah berikut untuk menginisialisasi database SQLite lokal dan membuat tabel yang diperlukan:

```sh
npx prisma migrate dev
```

### 5. Memasukkan Seed Data Awal

Masukkan stasiun radio awal serta akun admin default ke database dengan running:

```sh
npm run prisma:seed
```

_(Akun admin default dapat Anda lihat detailnya di dalam file [prisma/seed.js](../RadioSalafDirectory/prisma/seed.js))._

### 6. Menjalankan Server Development

```sh
npm run dev
```

Buka [http://localhost:5173](http://localhost:5173) pada browser Anda.

---

## Deploy ke Production (Netlify + Turso)

Aplikasi ini dapat di-deploy secara gratis menggunakan kombinasi **Netlify** (`@sveltejs/adapter-netlify`) dan **Turso Database** (libSQL).

### 1. Sinkronisasi Skema ke Database Turso

> *Catatan: Jika skema database Turso Anda sudah pernah di-push sebelumnya, langkah ini tidak perlu diulang.*

#### A. Instalasi & Login Turso CLI (Opsional)

Jika Anda ingin mengelola Turso langsung dari terminal dan perintah `turso` belum terinstal:

- **Instalasi di macOS / Linux (Script):**
  ```sh
  curl -sSfL https://get.tur.so/install.sh | bash
  ```
  *(Atau melalui Homebrew di macOS: `brew install tursodatabase/tap/turso`)*

- **Login ke Akun Turso:**
  ```sh
  turso auth login
  ```

> *Tip: Jika tidak ingin menginstal CLI di komputer, Anda juga bisa mengelola database langsung melalui browser di [Turso Web Dashboard](https://app.turso.tech).*

#### B. Ambil URL & Token Database

Dapatkan **Database URL** dan buat **Auth Token** (melalui Dashboard Turso atau CLI):
```sh
# Cek URL database Anda (contoh: libsql://radio-salaf-username.turso.io)
turso db show <nama-db-anda>

# Buat auth token baru
turso db tokens create <nama-db-anda>
```

#### C. Terapkan Skema Database ke Turso (Hanya Jika Belum Pernah)
- **Cara 1 (Melalui Turso CLI):**
  ```sh
  npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script | turso db shell <nama-db-anda>
  ```
- **Cara 2 (Melalui Dashboard Turso Web):**
  1. Buat file SQL di lokal:
     ```sh
     npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script > prisma/migration.sql
     ```
  2. Buka dashboard Turso di browser, pilih database Anda, buka menu **Edit / Query / SQL Editor**.
  3. Salin seluruh isi file `prisma/migration.sql` dan klik **Run Query**.

- Masukkan data stasiun dan akun admin awal ke database Turso (menggunakan variabel di `.env`):
  ```sh
  npm run prisma:seed:turso
  ```

---

### 2. Konfigurasi Adapter Netlify

Proyek ini sudah dikonfigurasi menggunakan adapter resmi `@sveltejs/adapter-netlify` (di `package.json` dan `svelte.config.js`), serta `prisma generate` otomatis dijalankan pada script `build` dan `postinstall`.

Commit dan push perubahan ke repository GitHub / GitLab Anda:
```sh
git add .
git commit -m "feat: switch to netlify adapter"
git push origin main
```

---

### 3. Deploy di Netlify Dashboard

1. Masuk ke [Netlify Dashboard](https://app.netlify.com).
2. Klik **Add new site** → **Import an existing project** (**Import from Git**).
3. Hubungkan akun Git Anda dan pilih repository **RadioSalafDirectory**.
4. Framework **SvelteKit** akan terdeteksi otomatis oleh Netlify:
   - **Build command**: `npm run build` *(sudah mencakup `prisma generate && vite build`)*
   - **Publish directory**: `build`
5. Buka bagian **Environment variables** (atau setelah site dibuat melalui **Site configuration → Environment variables**) dan tambahkan:
   - `TURSO_DATABASE_URL` = `libsql://<nama-db-anda>.turso.io`
   - `TURSO_AUTH_TOKEN` = `<token-anda>`
   *(Catatan: `DATABASE_URL` sudah diatur otomatis di `netlify.toml` beserta `SECRETS_SCAN_OMIT_KEYS` agar tidak terdeteksi sebagai kebocoran secret oleh scanner Netlify).*
6. Klik **Deploy site**. Netlify akan otomatis menjalankan `npm install`, `prisma generate`, dan `vite build`, lalu mempublikasikan aplikasi Anda.


# RESOURCES:
- https://radioislamindonesia.com/
- https://radio.garden/