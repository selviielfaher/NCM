# NIRTARA Company Management (NCM) — Master Blueprint

Dokumen ini adalah panduan arsitektur utama (*single source of truth*) dan **indeks navigasi** untuk pengembangan **NIRTARA Company Management (NCM)**, sistem operasional bisnis terpadu lintas divisi menggunakan stack **MEVN** dengan template **Vuexy (Vue.js)**.

> **Instruksi untuk AI Coding Agent:**\
> Dokumen ini hanya berisi arsitektur induk, aturan global, RBAC, dan peta integrasi lintas divisi. Untuk **skema database detail, aturan bisnis, endpoint API, dan spesifikasi UI**, kamu **WAJIB** membaca dokumen spesifikasi modul terkait di folder `.agent/modules/` sebelum menulis kode.

---

## 1. Tech Stack & Aturan Wajib (Non-Negotiable)

| Layer | Teknologi | Aturan Wajib untuk AI Agent |
| :--- | :--- | :--- |
| **Frontend** | Vue.js 3 + Vuexy Template | **WAJIB eksplorasi folder template Vuexy terlebih dahulu** sebelum membuat halaman/komponen baru. Gunakan ulang layout, `views/`, dan komponen bawaan Vuexy yang paling cocok (misal: `VDataTable`, `Kanban`, `Invoice`, `User/Roles`). Gunakan **Pinia**, **Vue Router**, dan **Tabler Icons**. |
| **Backend** | Node.js + Express.js | **WAJIB JavaScript murni (`.js`)**. **DILARANG keras menggunakan TypeScript (`.ts`)** atau menambahkan konfigurasi `tsconfig.json`. |
| **Database** | MongoDB + Mongoose | Gunakan `timestamps: true`, `ObjectId` references yang konsisten, serta *soft delete* (`isDeleted: Boolean`, `deletedAt: Date`). Semua query baca wajib memfilter `{ isDeleted: false }`. |
| **Auth & Security** | JWT (Access + Refresh Token) | Autentikasi stateless dengan middleware `verifyToken`, penyimpanan/revoke refresh token di DB, dan RBAC granular (`module:resource:action`). |
| **Format API** | RESTful JSON API | Semua endpoint wajib diawali `/api/v1/` dengan format response standar. |

### Standar Format Response & Query API

```json
{
  "success": true,
  "message": "Pesan deskriptif singkat",
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 100
  }
}
```

* **Error response:** `"success": false`, `"message"`, dan `"errors"` (jika ada validasi gagal) dengan HTTP status code standar (`400`, `401`, `403`, `404`, `409`, `500`).
* **Query param list standar:** `?page=1&limit=20&search=...&sortBy=createdAt&sortOrder=desc`.
* **Transaksi Database:** Operasi yang mengubah lebih dari satu koleksi secara bersamaan (misal: *Stock Out* mengurangi saldo + ubah serial number, atau *Payment* + update status *Invoice*) **WAJIB** menggunakan Mongoose Session/Transaction.
* **Environment Variables (`.env`):** `PORT`, `MONGODB_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGIN`, dan `UPLOAD_DIR`.

---

## 2. Arsitektur Folder Monorepo

Struktur ini dirancang modular per divisi agar AI coding agent dapat membaca konteks per modul dengan efisien tanpa mencampuradukkan kode lintas divisi.

```text
ncm-root/
├── .agent/
│   ├── 00_master_blueprint.md    # Dokumen induk ini (index & aturan global)
│   ├── 01_backend_rules.md       # Konvensi detail Express JS + Mongoose
│   ├── 02_frontend_rules.md      # Konvensi detail Vuexy + Pinia + Tabler Icons
│   └── modules/                  # Spesifikasi fungsional & skema DB detail per divisi
│       ├── 00_core_auth.md
│       ├── 01_crm.md
│       ├── 02_project.md
│       ├── 03_inventory.md
│       ├── 04_finance.md
│       └── 05_hris.md
├── backend/                      # Express.js (PURE JAVASCRIPT .js)
│   ├── package.json
│   └── src/
│       ├── config/               # db.js, env.js, cors.js
│       ├── middlewares/          # auth.middleware.js, rbac.middleware.js, error.middleware.js
│       ├── utils/                # apiResponse.js, docNumberGenerator.js, logger.js
│       ├── modules/              # Modular per domain bisnis (route, controller, service, model)
│       │   ├── auth/
│       │   ├── core/
│       │   ├── crm/
│       │   ├── project/
│       │   ├── inventory/
│       │   ├── finance/
│       │   └── hris/
│       ├── routes.js             # Aggregator semua route /api/v1/*
│       └── server.js             # Entry point server
└── frontend/                     # Source code Vuexy Vue.js
    └── src/
        ├── navigation/           # Menu sidebar dinamis berbasis RBAC
        ├── pages/                # View per modul (mirroring backend/src/modules)
        ├── stores/               # Pinia stores per modul
        ├── services/             # API caller per modul
        └── utils/                # Axios instance dengan interceptor JWT
```

---

## 3. Peta Relasi & Integrasi Lintas Divisi

Seluruh 5 divisi terhubung dalam satu siklus hidup operasional (*End-to-End Business Flow*):

```text
[CRM: Lead / Tender]
   │  (Status: Won -> Generate Quotation Approved)
   ▼
[Project Management: Project Created] ◄───────┐
   │                                          │
   ├─► [Inventory: Material Request & Stock Out per Project]
   │      (Mengurangi stok gudang + tracking Serial Number -> menghitung HPP Material)
   │
   ├─► [HRIS: Penugasan Teknisi, Absensi Site, Lembur]
   │      (Data lembur/tunjangan lapangan -> masuk ke Payroll)
   │
   └─► [Finance: Milestone Invoice (AR), Cash Advance / Kasbon & Reimburse]
          (Kasbon yang belum lunas -> dapat dipotong otomatis di Payroll HRIS)
          (Total HPP Material + Biaya Operasional vs Nilai Invoice -> Laba Rugi per Proyek)
```

---

## 4. Aturan RBAC (Role-Based Access Control)

NCM menggunakan permission granular dengan pola **`module:resource:action`**.

* **Aksi standar:** `read`, `create`, `update`, `delete`, `approve`, `export`.
* **Wildcard & Konfigurasi Global:** **`super_admin`** memiliki `*` — akses penuh untuk mengelola **seluruh konfigurasi aturan divisi** di NCM (matriks Role/RBAC, **Marketing Tools Library**, **COA / Akun default Finance**, **persentase komisi Sales & Director**, target KPI, dan konfigurasi sistem lainnya).
* **Self-Service Scope:** Aksi seperti pengajuan cuti (`hris:leave:create`), absensi (`hris:attendance:create`), dan kasbon (`finance:cash_advance:create`) terbuka untuk seluruh karyawan, tetapi backend **wajib** memfilter data berdasarkan `employeeId` milik user yang sedang login (kecuali role memiliki permission `:all` atau `:approve`).

### Role Standar (Seeder Awal)

| Role Code | Nama Role | Cakupan Akses Utama |
| :--- | :--- | :--- |
| `super_admin` | Super Admin / IT | Akses penuh (`*`), kelola User, Role, Audit Log, **Marketing Tools Library**, serta **seluruh konfigurasi aturan lintas divisi**. |
| `director` | Direktur / Management | `read` & `export` di seluruh 5 divisi, akses **Executive Dashboard (BoD)** (`core:dashboard:executive`), plus `approve` untuk Quotation besar, PO, Payroll, Kasbon > Rp 5 jt, dan komisi. |
| `sales` | Sales / Marketing | Penuh di `crm:*` (khusus data miliknya atau timnya), `read` **Marketing Tools Library** (`crm:marketing_tool:read`), `read` katalog `inventory:item:read`, `read` status `project:project:read`. |
| `pm` | Project Manager | Penuh di `project:*`, `create`/`read` permintaan barang ke `inventory:movement:*`, `read` ringkasan biaya `finance:expense:read`, `approve` kasbon/lembur anggota tim proyek. |
| `technician` | Teknisi / Engineer | `read` & `update` status `project:task:*` miliknya, `read` riwayat unit/QR (`inventory:serial:read` tanpa harga beli), `create` absensi site, `create` pengajuan kasbon/cuti milik sendiri. |
| `warehouse` | Admin Gudang / Inventory | Penuh di `inventory:*` (items, warehouses, serial numbers, stock in/out, adjustment), `read` `project:project:read` untuk referensi pengiriman. |
| `finance` | Finance & Accounting | Penuh di `finance:*` (invoices, payments, cash advances, expenses, COA), `read` `crm:quotation:read`, `read` `project:milestone:read`, `read` `inventory:item:read` (untuk HPP). |
| `hr` | HR / Personalia | Penuh di `hris:*` (employees, attendances, leaves, reports, KPI, payrolls), `read` potongan kasbon `finance:cash_advance:read` untuk integrasi payroll. |

### Aturan Implementasi RBAC untuk AI Agent

1. **Backend (`rbac.middleware.js`):** Setiap route terproteksi wajib menggunakan middleware `requirePermission('module:resource:action')`. Dilarang hanya mengandalkan pengecekan nama role (`if (role === 'admin')`) di dalam controller.
2. **Frontend (Vuexy):** Simpan array `permissions` user di Pinia Auth Store saat login. Gunakan helper `can('module:resource:action')` untuk menyembunyikan menu sidebar, *route guard*, dan tombol aksi di halaman.

---

## 5. Executive Dashboard (BoD / Director)

Halaman *command center* real-time lintas 5 divisi untuk membantu **`director` / BoD** memantau kesehatan bisnis dan mengambil keputusan strategis.

* **Endpoint Aggregator:** `GET /api/v1/core/executive-dashboard?period=YYYY-MM` (wajib permission `core:dashboard:executive`, hanya untuk `director` & `super_admin`).
* **Halaman Vuexy:** `frontend/src/pages/dashboard/executive.vue` (mengadaptasi template *Analytics / CRM Dashboard* Vuexy).
* **Komponen Summary Real-Time:**
  1. **Pusat Approval Pending (*Action Center*):** Hitungan & tautan langsung ke item yang menunggu persetujuan `director` (`Quotation`, `Purchase Order`, `Kasbon > Rp 5 jt`, `Payroll`, `Komisi`).
  2. **Finance & Profitabilitas:** Total Revenue (AR terbit & terkumpul), Piutang jatuh tempo (*overdue*), Hutang Vendor/Subkon (AP), **Gross Profit & rata-rata Margin Proyek**, serta kas keluar bulan berjalan.
  3. **Sales & Marketing (CRM):** Total nilai Pipeline aktif per stage, *Win Rate* (`won / (won + lost)`), dan perbandingan omzet vs target bulan ini.
  4. **Project Management:** Jumlah proyek aktif (`in_progress`), proyek terlambat melewati `targetEndDate`, rata-rata `progressPercent`, dan daftar proyek berstatus menunggu BAST `signed`.
  5. **Inventory Management:** Total nilai valuasi persediaan (*Moving Average Cost*), jumlah item ***low stock*** (`qtyOnHand <= minStock`), dan jumlah unit **`defective` / RMA**.
  6. **HRIS & Performance:** Ringkasan **skor KPI per divisi**, jumlah Work Report menunggu review, dan total *outstanding* kasbon karyawan.

---

## 6. Indeks Dokumen Modul & Urutan Pengerjaan (Roadmap)

AI coding agent **wajib** mengerjakan sistem secara berurutan per fase dan merujuk pada file spesifikasi masing-masing modul di bawah ini:

| Fase | Divisi / Modul | File Spesifikasi Detail | Cakupan Singkat |
| :---: | :--- | :--- | :--- |
| **0** | **Core Foundation & Auth** | `.agent/modules/00_core_auth.md` | Auth JWT + Refresh Token, Users, Roles (RBAC), Document Counter otomatis, Audit Log, & Upload File. |
| **1** | **Sales & Marketing (CRM)** | `.agent/modules/01_crm.md` | Master Clients, Leads/Tender (Kanban & List), Quotations, **Marketing Tools Library**, dan konversi ke Project. |
| **2** | **Project Management** | `.agent/modules/02_project.md` | Projects, Milestones, Tasks, Work Reports, penugasan tim lapangan, dokumen BAST, & Client Progress Micro-site. |
| **3** | **Inventory Management** | `.agent/modules/03_inventory.md` | Items, Warehouses, Suppliers/PO, GRN, Stock Out per Project, Serial Number Tracking, & Cetak Label QR. |
| **4** | **Finance & Accounting** | `.agent/modules/04_finance.md` | Invoices (AR), Vendor Bills (AP/Subkon), Cash Advances (Kasbon), Expenses/HPP Proyek, COA/Jurnal, & Komisi. |
| **5** | **HRIS & Performance** | `.agent/modules/05_hris.md` | Employees, Attendances (Site/Office GPS+Selfie), Leave Requests, Work Reports, KPI Dashboard, & Payroll. |

---

## 7. Konvensi Penulisan Kode untuk AI Agent

* **Backend (`.js`):**
  * Gunakan struktur **Route -> Controller -> Service -> Model** di setiap folder modul (`backend/src/modules/<nama_modul>/`).
  * Validasi input wajib dilakukan sebelum masuk ke Service.
  * Gunakan `async/await` dengan penanganan error terpusat melalui `error.middleware.js`.
* **Frontend (Vuexy):**
  * **Template-First Exploration:** Sebelum membuat halaman atau komponen UI baru, AI coding agent **wajib** memindai folder `frontend/src/pages/`, `frontend/src/views/`, dan `frontend/src/@core/components/` untuk mencari template Vuexy yang paling cocok lalu mengadaptasinya—hindari membuat komponen/layout dari nol jika Vuexy sudah menyediakannya.
  * Satu Pinia store per modul (`src/stores/<nama_modul>.js`).
  * Semua pemanggilan API wajib melalui `src/utils/api.js` (Axios instance dengan interceptor JWT).
  * Gunakan *permission guard* (`can(...)`) pada navigasi, route, dan tombol aksi (`Create`, `Edit`, `Delete`, `Approve`).
