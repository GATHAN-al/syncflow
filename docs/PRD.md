# Product Requirements Document (PRD)

**Nama Produk:** SyncFlow — Collaborative Project Management SaaS

**Versi:** 1.0 (MVP)

**Target Posisi Portofolio:** Fullstack / Frontend Engineer

**Bahasa & Stack Utama:** TypeScript, Next.js, Node.js, PostgreSQL, Socket.io

## 1. Ringkasan Eksekutif

**SyncFlow** adalah aplikasi web *Software-as-a-Service* (SaaS) manajemen proyek kolaboratif berbasis *Kanban Board* (serupa dengan versi ringkas Linear/Trello). Aplikasi ini dirancang untuk memungkinkan tim mengelola tugas secara *real-time*, mengatur hak akses berdasarkan peran (*Role-Based Access Control*), dan melacak progres pekerjaan dengan performa tinggi.

Proyek ini dibuat untuk mendemonstrasikan standar industri dalam pengembangan *Fullstack* modern, meliputi keamanan autentikasi, arsitektur *multi-tenant* (*workspace*), sinkronisasi *real-time* menggunakan WebSockets, serta optimasi *query* di sisi *server*.

## 2. Tujuan & Metrik Keberhasilan (Success Metrics)

* **Tujuan Teknis:** Membangun aplikasi *end-to-end* dengan *clean architecture*, *type-safety* penuh (TypeScript), dan *automated testing* pada fitur kritikal.

* **Metrik Keberhasilan (Untuk Ditulis di CV):**

  * Sinkronisasi perpindahan kartu (*drag-and-drop*) antar pengguna terjadi dalam waktu `< 200ms` via WebSockets.

  * Skor Google Lighthouse untuk *Performance* dan *Accessibility* mencapai `> 90`.

  * Cakupan *unit/integration test* pada logika autentikasi dan RBAC mencapai `> 80%`.

  * Aplikasi berjalan stabil di *production* (Vercel + Railway/Render/Supabase) lengkap dengan akun demo.

## 3. Target Pengguna & Hak Akses (RBAC)

Sistem menerapkan *Role-Based Access Control* (RBAC) di tingkat **Workspace**:

| Peran (Role) | Deskripsi & Hak Akses | 
| ----- | ----- | 
| **Owner** | Pembuat *workspace*. Memiliki akses penuh: mengubah/menghapus *workspace*, mengundang/menghapus anggota, mengubah *role* anggota, serta mengelola semua *board* dan *task*. | 
| **Admin** | Pengelola proyek. Dapat membuat/menghapus *board*, mengundang anggota baru (sebagai *Member*), dan mengelola seluruh *task* di dalam *workspace*. Tidak dapat menghapus *workspace* atau menurunkan *role* Owner. | 
| **Member** | Anggota tim reguler. Dapat melihat *board*, membuat *task* baru, memindahkan *task* (*drag-and-drop*), mengomentari *task*, dan mengedit *task* yang ditugaskan kepadanya. | 

## 4. Arsitektur & Tech Stack

* **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS, Shadcn/UI, `@dnd-kit` (untuk *drag-and-drop* Kanban), TanStack Query (React Query) untuk *server-state & caching*.

* **Backend:** Node.js dengan Express.js atau NestJS (TypeScript), Zod (validasi *request payload*).

* **Real-time Engine:** Socket.io (dengan sistem *Rooms* per *Board ID* agar *broadcast* hanya dikirim ke pengguna yang membuka *board* yang sama).

* **Database & ORM:** PostgreSQL dengan Prisma ORM.

* **Autentikasi:** JWT (*Access Token* berdurasi pendek + *Refresh Token* di *HttpOnly Cookie*) & OAuth 2.0 (Google / GitHub).

* **Testing & DevOps:** Vitest / Jest, GitHub Actions (CI/CD), Vercel (Frontend), Railway/Render (Backend & PostgreSQL).

## 5. Fitur Utama & Spesifikasi Fungsional

### Modul 1: Autentikasi & Manajemen Akun

* **Registrasi & Login Email/Password:** Password di-hash menggunakan `bcrypt` atau `argon2`.

* **OAuth 2.0:** Login cepat menggunakan akun Google atau GitHub.

* **Session Management:** Menggunakan mekanisme *Access Token* (15 menit) dan *Refresh Token* (7 hari) yang disimpan aman di *HttpOnly Cookie* untuk mencegah serangan XSS.

* **Demo Account:** Tombol *"Login as Demo User"* di halaman login agar HRD/Rekruter bisa langsung mencoba aplikasi tanpa mendaftar.

### Modul 2: Manajemen Workspace & Undangan Anggota

* Pengguna dapat membuat lebih dari satu *Workspace* (misal: *"Tim Engineering"*, *"Proyek Pribadi"*).

* **Invite Member:** *Owner/Admin* dapat mengundang anggota lain melalui email atau *shareable invite link* (dengan token yang memiliki masa berlaku).

* **Role Management:** *Owner* dapat mengubah peran anggota (*Admin* ↔ *Member*) atau mengeluarkan anggota dari *workspace*.

### Modul 3: Kanban Board & Real-Time Collaboration

* **Multi-Board:** Setiap *workspace* dapat memiliki beberapa *board* proyek.

* **Kolom Dinamis:** Default kolom (*To Do*, *In Progress*, *In Review*, *Done*), pengguna *Admin/Owner* dapat menambah atau mengubah urutan kolom.

* **Drag-and-Drop Real-Time:**

  * Saat Pengguna A memindahkan kartu tugas dari *To Do* ke *In Progress*, UI Pengguna A langsung berubah (*Optimistic UI Update*).

  * Backend menyimpan urutan posisi baru (menggunakan algoritma *fractional indexing* atau *lexorank* sederhana agar tidak perlu meng-update semua baris di database).

  * Backend mem-broadcast *event* via Socket.io ke semua pengguna lain yang sedang membuka *board* tersebut sehingga layar mereka otomatis ter-update.

* **Online Presence:** Menampilkan avatar kecil pengguna lain yang sedang aktif melihat *board* yang sama.

### Modul 4: Manajemen Tugas (Task Detail), Search & Pagination

* **Detail Tugas:** Judul, deskripsi (mendukung *Markdown* dasar), prioritas (*Low, Medium, High, Urgent*), *due date*, *assignee* (penanggung jawab), dan label/tag.

* **Komentar Real-Time:** Diskusi di dalam kartu tugas yang langsung muncul tanpa *refresh*.

* **Server-Side Filtering, Search & Pagination:**

  * Tampilan *List View* (selain *Kanban View*) untuk daftar tugas yang mendukung pencarian (*search*), filter berdasarkan *Priority/Assignee/Status*, dan *pagination* yang seluruhnya diproses di *backend* (PostgreSQL).

### Modul 5: Activity Log

* Mencatat riwayat perubahan penting di dalam *workspace* (contoh: *"Gathan memindahkan tugas 'Fix Auth Bug' ke Done"*).

## 6. Rancangan Skema Database (Ringkasan Entitas)

Berikut adalah tabel utama yang perlu dibuat di `schema.prisma`:

1. **`User`**: `id`, `name`, `email` (unique), `passwordHash` (nullable untuk OAuth), `avatarUrl`, `provider`, `createdAt`.

2. **`Workspace`**: `id`, `name`, `slug` (unique), `ownerId` (FK → User), `createdAt`.

3. **`WorkspaceMember`**: `id`, `workspaceId` (FK), `userId` (FK), `role` (Enum: `OWNER`, `ADMIN`, `MEMBER`), `joinedAt`.

4. **`Board`**: `id`, `workspaceId` (FK), `title`, `description`, `createdAt`.

5. **`Column`**: `id`, `boardId` (FK), `title`, `position` (Float/Int).

6. **`Task`**: `id`, `columnId` (FK), `title`, `description`, `priority` (Enum: `LOW`, `MEDIUM`, `HIGH`, `URGENT`), `position` (Float/Int), `assigneeId` (FK → User, nullable), `dueDate`, `createdAt`, `updatedAt`.

7. **`Comment`**: `id`, `taskId` (FK), `userId` (FK), `content`, `createdAt`.

8. **`ActivityLog`**: `id`, `workspaceId` (FK), `userId` (FK), `action`, `entityType`, `entityTitle`, `createdAt`.

## 7. Persyaratan Non-Fungsional (Standar Industri)

* **Keamanan (Security):**

  * Semua *endpoint* dilindungi oleh *Auth Middleware* dan *RBAC Middleware* (memastikan *Member* tidak bisa menembak API *delete workspace* via Postman).

  * Validasi input ketat menggunakan `Zod` di *frontend* dan *backend*.

  * Penerapan *Rate Limiting* pada *endpoint* login/register untuk mencegah *brute-force*.

* **Performa (Performance):**

  * Gunakan *Database Indexing* pada kolom yang sering dicari (`workspaceId`, `boardId`, `columnId`, `email`).

  * Terapkan *Skeleton Loading* pada saat pengambilan data.

* **Kualitas Kode & Testing:**

  * Konfigurasi ESLint & Prettier yang rapi.

  * Minimal 5–10 *unit/integration test* (menggunakan Vitest/Jest) untuk menguji fungsi RBAC, autentikasi, dan perpindahan posisi kartu.

## 8. Roadmap Pengerjaan (Estimasi 4 Minggu)

* **Minggu 1: Fondasi & Autentikasi**

  * Setup *monorepo* atau *repo* terpisah (Next.js + Node.js/Express + Prisma + PostgreSQL).

  * Implementasi skema database dan migrasi awal.

  * Bangun sistem Register, Login (JWT + Refresh Token), OAuth Google, dan *middleware* proteksi *route*.

* **Minggu 2: Workspace, RBAC & CRUD Board**

  * Implementasi pembuatan *Workspace*, sistem *Invite Member*, dan pengecekan *Role* (*Owner/Admin/Member*).

  * Bangun halaman *Dashboard* dan CRUD untuk *Board*, *Column*, dan *Task*.

* **Minggu 3: Kanban Drag-and-Drop & Real-Time (Core Feature)**

  * Integrasikan `@dnd-kit` di Frontend dengan *Optimistic Update*.

  * Integrasikan Socket.io di Backend & Frontend untuk sinkronisasi *drag-and-drop*, komentar *real-time*, dan *online presence*.

  * Bangun *List View* dengan *server-side pagination*, *search*, dan *filter*.

* **Minggu 4: Polish, Testing & Deployment**

  * Tulis *unit/integration test* untuk API krusial.

  * Tambahkan fitur *"Demo User Login"* dan *seed data* yang menarik (agar saat HRD login, *board* tidak kosong).

  * *Deploy* ke Vercel & Railway/Render, uji skor Lighthouse, lalu buat `README.md` yang lengkap dengan *screenshot* dan GIF demo.