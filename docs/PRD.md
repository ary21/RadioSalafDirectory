# Product Requirements Document (PRD)
## Radio Dakwah Sunnah Directory

### 1. Pendahuluan
**Tujuan**: Menyediakan repositori/direktori streaming radio dakwah sunnah/salaf yang terpusat dan mudah diakses oleh pengguna melalui web dan perangkat seluler (sebagai PWA).
**Target Pengguna**: Pendengar radio dakwah Islam, pencari kajian sunnah, dan administrator direktori.

### 2. Spesifikasi Teknologi
*   **Frontend & Backend**: SvelteKit (TypeScript)
*   **Database**: Prisma ORM, SQLite (Development), Turso/libSQL (Production)
*   **Styling**: Tailwind CSS & Flowbite Svelte
*   **PWA Support**: `@vite-pwa/sveltekit`
*   **Deployment Target**: Vercel (Frontend & Serverless API) + Turso (Database Edge)

### 3. Fitur Utama (Features)

#### A. Halaman Publik (User-Facing)
1.  **Katalog Radio**: Menampilkan daftar stasiun radio aktif yang berstatus `APPROVED_PUBLIC`.
2.  **Pencarian & Filter**: Pengguna dapat mencari berdasarkan nama stasiun radio, lokasi (kota), atau tag kategori.
3.  **Pemutar Audio (Audio Player)**: 
    *   Pemutar audio terintegrasi (persisten) yang memutar URL stream radio secara langsung.
    *   Dapat berjalan di latar belakang (background play) pada perangkat mobile yang mendukung.
4.  **Formulir Usulan Radio**: Pengunjung dapat mengusulkan (submit) radio dakwah baru yang belum ada di daftar.
5.  **Progressive Web App (PWA)**: Aplikasi dapat diinstal ke layar beranda (Home Screen) di Android/iOS/Desktop dan mendukung cache aset statis.

#### B. Dashboard Admin (Administrator)
1.  **Sistem Autentikasi**: Login terproteksi menggunakan sesi token via cookies (password di-hash dengan Argon2).
2.  **Manajemen Stasiun (CRUD)**:
    *   Menambahkan stasiun radio baru.
    *   Mengedit detail stasiun (Nama, Frekuensi, Stream URL, Website, Lokasi, dsb).
    *   Menghapus stasiun radio.
3.  **Manajemen Status & Visibilitas**:
    *   Mengubah status radio (`PENDING_REVIEW`, `PENDING_PERMISSION`, `APPROVED_PUBLIC`, `APPROVED_PRIVATE`, `REJECTED`).
    *   Mengatur visibilitas (`PUBLIC` atau `PRIVATE`).
4.  **Moderasi Usulan**: Memeriksa, menyetujui, atau menolak usulan radio dari halaman publik.

### 4. Non-Functional Requirements (NFR)
1.  **Kinerja (Performance)**: Aplikasi harus dimuat dengan cepat, memanfaatkan Server-Side Rendering (SSR) dan caching dari Vercel/SvelteKit.
2.  **Responsivitas (Mobile-First)**: UI harus ramah seluler (mobile-friendly) dan mudah digunakan pada layar sentuh.
3.  **Keamanan**: Halaman admin tidak dapat diakses tanpa autentikasi yang sah. Hash password harus menggunakan standar industri (Argon2).

### 5. Fase Mendatang (Future Roadmap)
*   Favorit pengguna (menyimpan daftar radio favorit menggunakan Local Storage atau Akun Pengguna).
*   Jadwal siaran langsung/kajian untuk setiap stasiun radio.
*   Integrasi laporan radio mati (User Reporting).
