# Modul 02: Project Management (Fase 2)

Dokumen ini adalah spesifikasi fungsional dan teknis detail untuk **Fase 2: Project Management** pada **NIRTARA Company Management (NCM)**. Modul ini mengelola seluruh siklus pelaksanaan proyek B2B—mulai dari konversi Lead/Quotation dari CRM, perencanaan kebutuhan barang (**BoQ**), **milestone/termin** (pemicu invoice Finance), **task & work report teknisi**, dokumen **BAST** (dengan generate PDF otomatis), hingga **Client Progress Micro-site** (landing page progres real-time untuk klien).

> **Pengingat untuk AI Coding Agent:**
>
> * Backend **WAJIB JavaScript murni (`.js`)**, tanpa TypeScript.
> * Semua query baca pada koleksi dengan *soft delete* wajib menyertakan filter `{ isDeleted: false }`.
> * Terapkan **filter penugasan teknisi (`teamMemberIds` / `assigneeId`)** dan **sembunyikan `contractValue`** dari user tanpa permission finansial.
> * Pastikan seluruh permission baru (`project:project:read_financial`, `project:boq:*`, `project:work_report:*`, `project:bast:export`) didaftarkan di **seeder role Fase 0** (`pm`, `technician`, `director`, `finance`, `warehouse`).
> * Frontend wajib mengikuti `.agent/02_frontend_rules.md` (**eksplorasi template Vuexy** seperti Kanban Board, DataTable, dan Timeline terlebih dahulu).

---

## 1. Tujuan & Cakupan Modul

* **Induk Proyek (`projects`):** Lahir dari konversi Lead/Quotation `won`/`accepted` di CRM atau dibuat manual oleh PM (untuk proyek maintenance/internal). Nomor otomatis: `PRJ/YYYY/MM/001`.
* **BoQ / Rencana Kebutuhan Barang (`project_boqs`):** Daftar material & jasa yang dibutuhkan proyek sejak awal. Berfungsi sebagai dasar pengeluaran barang (*Stock Out*) oleh tim gudang di **Fase 3 (Inventory)**.
* **Milestone & Termin (`milestones`):** Mengatur bobot progres proyek sekaligus menjadi **pemicu penagihan (Invoice)** di **Fase 4 (Finance)**.
* **Manajemen Task Teknisi (`tasks`):** Tampilan **Kanban Board** & **List View** dengan checklist subtask dan upload foto bukti pekerjaan lapangan.
* **Work Report Teknisi (`work_reports`):** Laporan harian/kunjungan lapangan dari teknisi berisi tipe kerja (`onsite`/`remote`), ringkasan pekerjaan, kendala, rekomendasi/tindak lanjut, serta foto dokumentasi site.
* **Berita Acara Serah Terima (`bast_documents`):** Nomor otomatis `BAST/YYYY/MM/001`, edit draft sebelum cetak, **generate PDF otomatis**, pencatatan tanda tangan klien, upload scan BAST, dan pelacakan masa garansi (`warrantyEndDate`).
* **Client Progress Micro-site (Public Portal):** Landing page read-only berbasis **token rahasia (`shareToken`)** yang dapat dibagikan ke klien untuk memantau progres proyek, timeline milestone, dokumentasi Work Report (yang sudah di-review PM), dan status BAST secara real-time tanpa perlu login.

---

## 2. Skema Database (MongoDB / Mongoose `.js`)

### A. Koleksi `projects`

```javascript
{
  projectNumber: { type: String, required: true, unique: true }, // ex: 'PRJ/2026/12/001'
  name: { type: String, required: true, trim: true },
  projectType: {
    type: String,
    enum: ['installation', 'maintenance', 'upgrade', 'internal'],
    default: 'installation'
  },
  clientId: { type: ObjectId, ref: 'Client', required: true, index: true },
  leadId: { type: ObjectId, ref: 'Lead', default: null },
  quotationId: { type: ObjectId, ref: 'Quotation', default: null },
  clientPoNumber: { type: String, default: '' },
  clientPoUrl: { type: String, default: null },
  siteAddress: { type: String, default: '' },
  contractValue: { type: Number, default: 0, min: 0 }, // SENSITIF: disembunyikan dari role teknisi & publik
  status: {
    type: String,
    enum: ['planning', 'in_progress', 'on_hold', 'completed', 'cancelled'],
    default: 'planning',
    index: true
  },
  progressPercent: { type: Number, default: 0, min: 0, max: 100 }, // Dihitung otomatis dari milestone/task
  startDate: { type: Date, default: null },
  targetEndDate: { type: Date, default: null },
  actualEndDate: { type: Date, default: null },
  warrantyEndDate: { type: Date, default: null }, // Terisi saat BAST final berstatus 'signed'
  pmId: { type: ObjectId, ref: 'User', required: true, index: true }, // Project Manager penanggung jawab
  teamMemberIds: [{ type: ObjectId, ref: 'User', index: true }], // Teknisi/engineer yang ditugaskan
  // Konfigurasi Client Progress Micro-site
  publicShare: {
    isEnabled: { type: Boolean, default: false },
    shareToken: { type: String, unique: true, sparse: true, index: true }, // UUID/hex acak 32+ karakter
    expiresAt: { type: Date, default: null } // Opsional, null = aktif selama proyek berjalan
  },
  notes: { type: String, default: '' },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### B. Koleksi `project_boqs` (Bill of Quantities / Rencana Kebutuhan Barang)

```javascript
{
  projectId: { type: ObjectId, ref: 'Project', required: true, index: true },
  itemType: { type: String, enum: ['product', 'consumable', 'service'], default: 'product' },
  itemId: { type: ObjectId, ref: 'Item', default: null }, // Opsional, terhubung ke katalog Inventory di Fase 3
  itemName: { type: String, required: true, trim: true },
  specification: { type: String, default: '' },
  unit: { type: String, default: 'unit' },
  plannedQty: { type: Number, required: true, min: 1 }, // Wajib >= issuedQty saat update
  issuedQty: { type: Number, default: 0, min: 0 }, // Terisi otomatis saat Stock Out di Fase 3
  notes: { type: String, default: '' },
  createdBy: { type: ObjectId, ref: 'User', required: true },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### C. Koleksi `milestones`

```javascript
{
  projectId: { type: ObjectId, ref: 'Project', required: true, index: true },
  title: { type: String, required: true, trim: true }, // ex: 'DP 30%', 'Instalasi Hardware', 'BAST'
  description: { type: String, default: '' },
  dueDate: { type: Date, default: null },
  weightPercent: { type: Number, default: 0, min: 0, max: 100 }, // Total seluruh milestone per proyek <= 100%
  isBillable: { type: Boolean, default: false }, // True jika milestone memicu invoice Finance
  billingPercent: { type: Number, default: 0, min: 0, max: 100 },
  billingAmount: { type: Number, default: 0, min: 0 }, // SENSITIF: disembunyikan dari teknisi & publik
  status: {
    type: String,
    enum: ['pending', 'in_progress', 'completed'],
    default: 'pending',
    index: true
  },
  completedAt: { type: Date, default: null },
  invoiceId: { type: ObjectId, ref: 'Invoice', default: null }, // Terisi saat Fase 4 (Finance)
  sortOrder: { type: Number, default: 0 },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### D. Koleksi `tasks`

```javascript
{
  projectId: { type: ObjectId, ref: 'Project', required: true, index: true },
  milestoneId: { type: ObjectId, ref: 'Milestone', default: null },
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  assigneeId: { type: ObjectId, ref: 'User', required: true, index: true }, // Teknisi penanggung jawab
  priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' },
  status: {
    type: String,
    enum: ['todo', 'in_progress', 'review', 'done'],
    default: 'todo',
    index: true
  },
  dueDate: { type: Date, default: null },
  checklists: [{
    label: { type: String, required: true },
    isDone: { type: Boolean, default: false }
  }],
  attachments: [{ type: String }], // Foto bukti pekerjaan lapangan dari /core/upload
  createdBy: { type: ObjectId, ref: 'User', required: true },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### E. Koleksi `work_reports` (Laporan Kerja / Kunjungan Teknisi Lapangan)

```javascript
{
  reportNumber: { type: String, required: true, unique: true }, // ex: 'WR/2026/12/001'
  projectId: { type: ObjectId, ref: 'Project', required: true, index: true },
  taskId: { type: ObjectId, ref: 'Task', default: null }, // Opsional, relasi ke task tertentu
  technicianId: { type: ObjectId, ref: 'User', required: true, index: true }, // Pembuat laporan
  workType: { type: String, enum: ['onsite', 'remote'], default: 'onsite' }, // Pekerjaan di lokasi klien atau remote
  reportDate: { type: Date, required: true, default: Date.now },
  startTime: { type: String, default: '' }, // ex: '08:30'
  endTime: { type: String, default: '' }, // ex: '17:00'
  workSummary: { type: String, required: true }, // Ringkasan pekerjaan yang dilakukan
  issuesFound: { type: String, default: '' }, // Kendala lapangan jika ada
  nextAction: { type: String, default: '' }, // Rencana tindak lanjut / kebutuhan support
  progressNotes: { type: String, default: '' },
  attachments: [{ type: String }], // Foto dokumentasi lapangan dari /core/upload
  status: {
    type: String,
    enum: ['submitted', 'reviewed'],
    default: 'submitted',
    index: true
  },
  reviewedBy: { type: ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  pmNotes: { type: String, default: '' }, // Catatan/feedback internal PM (disembunyikan dari publik)
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### F. Koleksi `bast_documents`

```javascript
{
  bastNumber: { type: String, required: true, unique: true }, // ex: 'BAST/2026/12/001'
  projectId: { type: ObjectId, ref: 'Project', required: true, index: true },
  isFinal: { type: Boolean, default: true }, // false jika BAST parsial/tahap awal
  handoverDate: { type: Date, default: Date.now },
  clientRepresentativeName: { type: String, required: true },
  clientRepresentativeRole: { type: String, default: '' },
  summary: { type: String, default: '' },
  punchListNotes: { type: String, default: '' }, // Catatan revisi minor jika ada
  warrantyMonths: { type: Number, default: 12, min: 0 },
  status: {
    type: String,
    enum: ['draft', 'submitted', 'signed'],
    default: 'draft',
    index: true
  },
  signedFileUrl: { type: String, default: null }, // Scan BAST bertanda tangan dari /core/upload
  signedAt: { type: Date, default: null },
  createdBy: { type: ObjectId, ref: 'User', required: true },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

---

## 3. Aturan Bisnis & RBAC Wajib

1. **Isolasi Akses Teknisi Lapangan:**
   * User dengan permission `project:project:read` **tanpa** `project:project:read_all` (seperti role `technician`) **HANYA** boleh melihat proyek di mana `req.user.id` ada di `teamMemberIds` (atau `pmId`).
   * User tanpa `project:task:read_all` **HANYA** boleh melihat dan mengupdate status/checklist/foto pada `tasks` dengan `assigneeId === req.user.id`.
   * User tanpa `project:work_report:read_all` **HANYA** boleh melihat dan mengedit `work_reports` dengan `technicianId === req.user.id`.
   * **Proteksi Data Finansial:** Jika user **tidak** memiliki permission `project:project:read_financial`, backend **WAJIB** menghapus/mengosongkan field `contractValue` pada `projects` serta `billingAmount` pada `milestones` sebelum mengirim response JSON.
2. **Syarat Penyelesaian Proyek (`completed`):**
   * Status proyek **tidak boleh** diubah menjadi `completed` sebelum minimal ada 1 dokumen **BAST berstatus `signed`** (pengecualian untuk `projectType === 'internal'`). Saat status berubah menjadi `completed`, isi `actualEndDate` secara otomatis jika belum diisi.
3. **Integrasi & Validasi BoQ (`project_boqs`):**
   * Saat proyek dibuat dari konversi CRM (`quotationId`), sistem dapat menyediakan opsi untuk menyalin *line items* produk dari Quotation ke `project_boqs` sebagai draft awal kebutuhan barang.
   * Field `issuedQty` hanya boleh diubah oleh sistem/modul Inventory saat terjadi pengeluaran barang (Fase 3), tidak diedit manual di form BoQ biasa.
   * Saat update item BoQ, backend **wajib menolak** jika `plannedQty < issuedQty` (`400 Bad Request`). Item juga tidak boleh dihapus jika `issuedQty > 0`.
4. **Validasi Bobot Milestone & Kalkulasi `billingAmount`:**
   * Total `weightPercent` seluruh milestone aktif (`isDeleted: false`) dalam satu proyek **tidak boleh melebihi `100%`** (`400 Bad Request`).
   * Jika `isBillable: true` dan `billingAmount` tidak dikirim manual (atau `0`), backend otomatis menghitung `(billingPercent / 100) * project.contractValue`.
   * Setiap kali status `milestone` diubah menjadi `completed` (atau dibatalkan kembali), backend menghitung ulang `progressPercent` pada `projects`.
5. **Work Report Teknisi (`work_reports`):**
   * Penomoran otomatis via `docNumberGenerator.js` (`WR/YYYY/MM/001`).
   * Teknisi hanya dapat membuat work report pada proyek yang menugaskan dirinya (`teamMemberIds`).
   * Laporan berstatus `reviewed` bersifat **read-only (terkunci)** bagi teknisi dan tidak dapat diedit/dihapus lagi.
6. **BAST, Generate PDF Otomatis & Masa Garansi:**
   * Dokumen BAST hanya boleh diedit (`PUT`) selama status masih `draft`.
   * Backend menyediakan endpoint **`GET /projects/:projectId/bast/:id/pdf`** (menggunakan `pdfkit` atau `puppeteer`) yang men-stream file PDF BAST resmi berisi kop surat/logo NIRTARA, nomor BAST, data proyek & klien, daftar ringkasan pekerjaan/punch list, masa garansi, serta kolom tanda tangan pihak NIRTARA dan Klien.
   * Saat `bast_documents` diubah statusnya menjadi `signed` (wajib upload `signedFileUrl`), backend menggunakan Mongoose **Transaction** untuk:
     * Mengisi `signedAt`.
     * Jika `isFinal === true`, menghitung dan menyimpan `warrantyEndDate` (`handoverDate + warrantyMonths`) pada dokumen `projects`.
7. **Keamanan & Filter Data Client Progress Micro-site:**
   * PM/Admin dapat mengaktifkan, menonaktifkan, atau me-regenerate `shareToken` (`crypto.randomBytes(24).toString('hex')`).
   * Endpoint publik **WAJIB** menggunakan *allowlist/projection* ketat:
     * **BOLEH tampil:** `projectNumber`, `name`, `clientName`, `siteAddress`, `status`, `progressPercent`, `startDate`, `targetEndDate`, `warrantyEndDate`, `pmName`, daftar `milestones` (`title`, `dueDate`, `weightPercent`, `status`, `completedAt`), daftar `work_reports` yang sudah berstatus **`reviewed`** (`reportNumber`, `reportDate`, `workType`, `workSummary`, `attachments`), serta daftar `bast_documents` berstatus **`signed`** (`bastNumber`, `handoverDate`, `signedFileUrl`).
     * **DILARANG tampil:** `contractValue`, `billingAmount`, `billingPercent`, `isBillable`, data `project_boqs`, `notes` internal proyek, `pmNotes` pada work report, dan work report yang masih `submitted`.
   * Jika `publicShare.isEnabled === false` atau `expiresAt < now`, kembalikan `404 Not Found`.

---

## 4. Daftar Endpoint API (`/api/v1/project` & `/api/v1/public`)

### A. Projects (`/projects`)

| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/projects` | `project:project:read` | List proyek (filter otomatis `teamMemberIds` jika tanpa `:read_all`; strip `contractValue` jika tanpa `:read_financial`). |
| `GET` | `/projects/:id` | `project:project:read` | Detail proyek + ringkasan progres. |
| `POST` | `/projects` | `project:project:create` | Buat proyek baru (manual atau dari `quotationId` CRM). |
| `PUT` | `/projects/:id` | `project:project:update` | Update info proyek, status (cek syarat BAST `signed` untuk `completed`), `pmId`, `teamMemberIds`. |
| `PATCH` | `/projects/:id/public-share` | `project:project:update` | Aktifkan/nonaktifkan micro-site, atur `expiresAt`, atau regenerate `shareToken`. |
| `DELETE` | `/projects/:id` | `project:project:delete` | *Soft delete* proyek. |

### B. BoQ / Rencana Kebutuhan Barang (`/projects/:projectId/boq`)

| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/projects/:projectId/boq` | `project:boq:read` | List seluruh item BoQ proyek beserta status `plannedQty` vs `issuedQty`. |
| `POST` | `/projects/:projectId/boq` | `project:boq:create` | Tambah item BoQ baru. |
| `PUT` | `/projects/:projectId/boq/:id` | `project:boq:update` | Edit item BoQ (ditolak jika `plannedQty < issuedQty`). |
| `DELETE` | `/projects/:projectId/boq/:id` | `project:boq:delete` | *Soft delete* item BoQ (ditolak jika `issuedQty > 0`). |

### C. Milestones (`/projects/:projectId/milestones`)

| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/projects/:projectId/milestones` | `project:milestone:read` | List milestone (strip `billingAmount` jika tanpa `project:project:read_financial`). |
| `POST` | `/projects/:projectId/milestones` | `project:milestone:create` | Tambah milestone baru (validasi total `weightPercent <= 100`). |
| `PUT` | `/projects/:projectId/milestones/:id` | `project:milestone:update` | Update milestone, validasi bobot, & hitung ulang `progressPercent` proyek. |
| `DELETE` | `/projects/:projectId/milestones/:id` | `project:milestone:delete` | *Soft delete* milestone. |

### D. Tasks (`/tasks`)

| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/tasks` | `project:task:read` | List/Kanban task (filter otomatis `assigneeId` jika tanpa `:read_all`). |
| `POST` | `/tasks` | `project:task:create` | Buat task baru & tugaskan ke teknisi (`assigneeId`). |
| `PATCH` | `/tasks/:id/status` | `project:task:update` | Pindah kolom Kanban (`todo` / `in_progress` / `review` / `done`). |
| `PUT` | `/tasks/:id` | `project:task:update` | Update detail, checklist, atau upload foto bukti kerja. |
| `DELETE` | `/tasks/:id` | `project:task:delete` | *Soft delete* task. |

### E. Work Reports (`/projects/:projectId/work-reports`)

| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/projects/:projectId/work-reports` | `project:work_report:read` | List laporan kerja teknisi (filter otomatis `technicianId` jika tanpa `:read_all`). |
| `POST` | `/projects/:projectId/work-reports` | `project:work_report:create` | Buat laporan kerja/kunjungan lapangan baru (`reportNumber` otomatis). |
| `PUT` | `/projects/:projectId/work-reports/:id` | `project:work_report:update` | Edit laporan kerja (hanya selama status `submitted`). |
| `PATCH` | `/projects/:projectId/work-reports/:id/review` | `project:work_report:approve` | PM meninjau laporan (`reviewed`) dan menambahkan `pmNotes`. |
| `DELETE` | `/projects/:projectId/work-reports/:id` | `project:work_report:delete` | *Soft delete* laporan kerja (ditolak jika sudah `reviewed`). |

### F. BAST (`/projects/:projectId/bast`)

| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/projects/:projectId/bast` | `project:bast:read` | List dokumen BAST proyek. |
| `POST` | `/projects/:projectId/bast` | `project:bast:create` | Buat draft BAST (`bastNumber` otomatis). |
| `PUT` | `/projects/:projectId/bast/:id` | `project:bast:update` | Edit draft BAST (hanya selama status `draft`). |
| `GET` | `/projects/:projectId/bast/:id/pdf` | `project:bast:export` | Download/stream file PDF resmi BAST. |
| `PATCH` | `/projects/:projectId/bast/:id/sign` | `project:bast:approve` | Upload scan BAST bertanda tangan, set status `signed`, & update `warrantyEndDate` proyek (jika `isFinal`). |

### G. Public Micro-site (`/api/v1/public/projects`)

| Method | Endpoint | Auth | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/public/projects/:shareToken` | Public | Ambil ringkasan progres proyek real-time (tanpa data sensitif/finansial). |

---

## 5. Spesifikasi Frontend (Vuexy Vue.js)

Eksplorasi template Vuexy terlebih dahulu (`kanban`, `datatables`, `timeline`, dan `front-pages` / `blank layout`), lalu bangun halaman di `frontend/src/pages/`:

1. **`project/projects/index.vue`**
   * `VDataTableServer` daftar proyek dengan badge status, progress bar, nama PM, dan kolom nilai kontrak (hanya muncul jika `can('project:project:read_financial')`).
2. **`project/projects/[id].vue`** (Tab Layout Vuexy)
   * Header dilengkapi tombol **"Bagikan Link Klien"** (modal toggle `isEnabled`, salin URL `/track/<shareToken>`, dan regenerate token).
   * **Tab Overview:** Info proyek, klien, nomor PO/SPK, masa garansi, dan anggota tim.
   * **Tab BoQ (Kebutuhan Barang):** Tabel item BoQ (`plannedQty` vs `issuedQty`) + modal tambah/edit item.
   * **Tab Milestones:** Daftar termin/milestone + progress bobot (sisa dari 100%) + penanda *Billable*.
   * **Tab Tasks (Kanban):** Adaptasi Kanban Board Vuexy untuk drag-and-drop tugas teknisi.
   * **Tab Work Reports:** Daftar & form laporan kerja harian teknisi (tipe `onsite`/`remote`, ringkasan, kendala, foto lapangan) + aksi review PM.
   * **Tab BAST:** Daftar dokumen BAST + tombol **Edit Draft**, **Download PDF**, dan dialog upload scan bertanda tangan.
3. **`project/tasks/my-tasks.vue`**
   * Halaman ringkas khusus teknisi lapangan (mobile-friendly) untuk melihat daftar tugas pribadi, centang checklist, ubah status, upload foto bukti kerja, dan akses cepat buat **Work Report**.
4. **`track/[shareToken].vue`** *(Client Progress Micro-site — `meta: { layout: 'blank', public: true }`)*
   * Landing page bersih & responsif (brand NIRTARA) tanpa sidebar/login.
   * Menampilkan: Hero status & overall progress bar (`progressPercent`), info jadwal proyek & PM, **Timeline Milestone** (tanpa harga), **Galeri/Log Work Report** yang sudah di-review PM (lengkap dengan lightbox foto lapangan), dan daftar dokumen **BAST `signed`**.

---

## 6. Kriteria Selesai (Definition of Done)

* [ ] Teknisi hanya melihat proyek (`teamMemberIds`), task (`assigneeId`), dan work report (`technicianId`) miliknya sendiri.
* [ ] Field `contractValue` dan `billingAmount` benar-benar hilang dari response API untuk user tanpa `project:project:read_financial`.
* [ ] CRUD BoQ proyek berjalan lancar dan menolak `plannedQty < issuedQty` maupun penghapusan item jika `issuedQty > 0`.
* [ ] Total `weightPercent` milestone per proyek tervalidasi `<= 100%` dan otomatis memperbarui `progressPercent` proyek.
* [ ] Proyek non-internal tidak dapat diubah ke `completed` sebelum minimal ada 1 BAST `signed`.
* [ ] Teknisi dapat membuat Work Report (`onsite`/`remote`) dengan foto dokumentasi, dan laporan berstatus `reviewed` terkunci dari edit/hapus teknisi.
* [ ] Edit draft BAST, generate PDF BAST, dan penandatanganan BAST (`signed`) berfungsi normal serta memperbarui `warrantyEndDate` jika `isFinal`.
* [ ] Client Progress Micro-site (`/track/:shareToken`) tampil bersih tanpa login, real-time sesuai data DB, dan **terbukti bebas dari kebocoran data finansial/internal**.
* [ ] Seluruh halaman Vuexy (Projects, BoQ, Milestones, Kanban Tasks, Work Reports, BAST, dan Micro-site) terintegrasi tanpa error console.
