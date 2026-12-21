# NIRTARA Company Management (NCM)

Monorepo aplikasi manajemen perusahaan **PT NIRTARA** menggunakan stack **MEVN** (`backend/` Express.js + Mongoose CommonJS, `frontend/` Vue 3 + Vuetify/Vuexy + Pinia).

## Struktur Direktori

- `backend/` — REST API Express.js, Mongoose ODM, PDFKit + `pdf-lib` generator, RBAC & Audit Log.
- `frontend/` — SPA Vue 3, Vite, Vuexy Template, Tabler Icons, Pinia stores.
- `.agent/` — Blueprint arsitektur, aturan backend/frontend, dan spesifikasi modul.
- `AGENTS.md` — Aturan non-negotiable untuk pengembangan (CommonJS `.js`, soft delete `{ isDeleted: false }`, RBAC `requirePermission`, Mongoose transactions).

## Menjalankan di Mesin Baru / Sesi Lanjutan

### 1. Backend
```bash
cd backend
cp .env.example .env   # atau sesuaikan MONGODB_URI, JWT_SECRET, PORT=5000, UPLOAD_DIR=uploads
npm install
npm run dev            # berjalan di http://localhost:5000
```

> **Seed awal (jika database masih kosong):**
> ```bash
> npm run seed:core
> npm run seed:finance
> ```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev            # berjalan di http://localhost:5173
```

> **Build produksi:**
> ```bash
> npm run build
> ```

## Status Terakhir & Catatan Handoff

Perubahan terbaru yang sudah selesai dan terverifikasi build (`vite build` + `node -c`):

1. **Inventory — Stock Out Non-Proyek & Input Manual SN**
   - `frontend/src/pages/inventory/movements/stock-out.vue` & `backend/src/modules/inventory/stockMovement.service.js`: mendukung `outMode: 'project' | 'non_project'` (`out_non_project` untuk pemakaian internal, sample/demo, garansi/RMA, direct sale) dengan auto-posting jurnal ke COA `6103` / `1201`.
   - `frontend/src/components/SerialScannerInput.vue`: selain scan USB/Bluetooth & Kamera, kini mendukung **Input Manual** (bulk paste/ketik) dan **Pilih SN Stok** (`in_stock` per gudang & item).

2. **Project Management — BAST Bundling PDF, Dokumentasi Foto Grid, & Hapus Draft**
   - `backend/src/modules/project/bastPdf.service.js`: menggabungkan lampiran PDF (`pdf-lib`) & gambar ke halaman lanjutan BAST. Lampiran bertipe `photo_evidence` otomatis disusun dalam **Grid 2×2 (4 foto per halaman A4)** dengan caption 2 baris.
   - `frontend/src/pages/project/projects/[id].vue` & `backend/src/modules/project/bast.service.js`: mendukung multi-upload foto dokumentasi, preset tahap (*Material On Site*, *Pekerjaan Instalasi*, *Konfigurasi*, *Terminasi*, *Test Commissioning*), tombol **Ambil Foto dari Work Report**, dan **Hapus Draft BAST** (`DELETE /project/projects/:projectId/bast/:id`, soft delete + audit log, khusus status `draft`).

3. **Auth / UI Login**
   - `frontend/src/pages/login.vue`: ilustrasi 3D isometrik transparan (`frontend/src/assets/images/pages/ncm-login-isometric.png`) dengan animasi floating & glow looping.

## Catatan Penting untuk Sesi Berikutnya
- Folder `backend/uploads/` berisi file upload lokal (termasuk foto mockup `PRJ/2026/12/005`) dan di-ignore oleh git; jika migrasi antar mesin tanpa database/uploads bersama, salin `backend/uploads/` atau jalankan ulang seed sesuai kebutuhan.
- Baca `AGENTS.md` terlebih dahulu sebelum mengubah kode.
