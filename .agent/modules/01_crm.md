# Modul 01: Sales & Marketing / CRM (Fase 1)

Dokumen ini adalah spesifikasi fungsional dan teknis detail untuk **Fase 1: Sales & Marketing (CRM)** pada **NIRTARA Company Management (NCM)**. Modul ini mengelola seluruh siklus penjualan B2B / *project-based* mulai dari prospek (*lead*), survei lokasi, penawaran harga (*quotation*), **Marketing Tools Library** (brosur, *datasheet*, company profile, dll.), hingga siap dikonversi menjadi **Project** di Fase 2.

> **Pengingat untuk AI Coding Agent:**
>
> * Backend **WAJIB JavaScript murni (`.js`)**, tanpa TypeScript.
> * Semua query baca pada koleksi dengan *soft delete* wajib menyertakan filter `{ isDeleted: false }`.
> * Terapkan **data ownership filtering (`ownerId`)** sesuai aturan RBAC di bawah ini.
> * Pastikan seluruh permission baru (`crm:marketing_tool:read`, `crm:marketing_tool:create`, `crm:marketing_tool:update`, `crm:marketing_tool:delete`) didaftarkan di **seeder role Fase 0** (`sales` & `director` diberi `:read`, `super_admin` otomatis `*`).
> * Frontend wajib mengikuti `.agent/02_frontend_rules.md` (**eksplorasi template Vuexy** seperti Kanban Board, Invoice/Quotation Preview, dan DataTable terlebih dahulu).

---

## 1. Tujuan & Cakupan Modul

* **Master Klien (`clients`):** Data perusahaan/pengelola gedung dengan dukungan **multi-kontak (PIC)** (IT, Procurement, Finance) dan validasi anti-duplikat antar sales.
* **Pipeline Prospek / Tender (`leads`):** Tampilan **Kanban Board** & **List View** dengan log aktivitas (*follow-up*, meeting, hasil site survey) serta jadwal `nextFollowUpDate`.
* **Penawaran Harga (`quotations`):**
  * Penomoran otomatis via `docNumberGenerator.js` (format: `QUO/YYYY/MM/001`).
  * **Multi-Revisi (`R1`, `R2`, dst.):** Setiap revisi menyimpan *snapshot* harga baru tanpa menghapus histori sebelumnya, dilengkapi alasan revisi (`revisionReason`).
  * **Approval Director:** Quotation wajib disetujui oleh `director` sebelum berstatus `approved` dan boleh dikirim ke klien.
  * **Export PDF:** Generate dokumen PDF penawaran resmi NIRTARA langsung dari backend.
  * **Bukti PO/SPK & Convert to Project:** Pencatatan `clientPoNumber` + upload dokumen PO/SPK klien saat status `accepted`, serta konversi dari Lead `won` menjadi *draft project* untuk Fase 2.
* **Marketing Tools Library (`marketing_materials`):**
  * Repositori terpusat bagi tim **Sales & Marketing** untuk mengunduh **brosur, *datasheet*, company profile, materi presentasi, dan video/link pendukung** yang selalu ter-update.
  * Dikelola (upload, update versi, arsip/hapus) oleh **`super_admin`** (atau role dengan permission `crm:marketing_tool:create/update/delete`).

---

## 2. Skema Database (MongoDB / Mongoose `.js`)

### A. Koleksi `clients`

```javascript
{
  code: { type: String, required: true, unique: true }, // ex: 'CLT/2026/001'
  companyName: { type: String, required: true, trim: true },
  normalizedCompanyName: { type: String, required: true, index: true }, // lowercase, tanpa spasi berlebih untuk cek duplikat
  industry: { type: String, default: '' },
  npwp: { type: String, default: '', index: true },
  billingAddress: { type: String, default: '' },
  siteAddress: { type: String, default: '' },
  city: { type: String, default: '' },
  phone: { type: String, default: '' },
  email: { type: String, lowercase: true, trim: true },
  contacts: [{
    name: { type: String, required: true },
    role: { type: String, default: '' }, // 'IT', 'Procurement', 'Finance', 'Building Manager'
    phone: { type: String, default: '' },
    email: { type: String, lowercase: true, default: '' },
    isPrimary: { type: Boolean, default: false }
  }],
  ownerId: { type: ObjectId, ref: 'User', required: true, index: true }, // Sales pemilik klien
  notes: { type: String, default: '' },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### B. Koleksi `leads`

```javascript
{
  leadNumber: { type: String, required: true, unique: true }, // ex: 'LD/2026/12/001'
  title: { type: String, required: true, trim: true }, // ex: 'Instalasi Access Control Gedung A'
  clientId: { type: ObjectId, ref: 'Client', required: true, index: true },
  stage: {
    type: String,
    enum: ['new', 'contacted', 'site_survey', 'proposal_sent', 'negotiation', 'won', 'lost'],
    default: 'new',
    index: true
  },
  source: {
    type: String,
    enum: ['referral', 'website', 'tender', 'repeat_order', 'cold_call', 'other'],
    default: 'other'
  },
  estimatedValue: { type: Number, default: 0, min: 0 },
  expectedCloseDate: { type: Date, default: null },
  nextFollowUpDate: { type: Date, default: null, index: true }, // Jadwal pengingat follow-up berikutnya
  lostReason: { type: String, default: '' }, // Wajib diisi jika stage === 'lost'
  ownerId: { type: ObjectId, ref: 'User', required: true, index: true },
  activities: [{
    type: { type: String, enum: ['call', 'meeting', 'email', 'site_survey', 'note'], required: true },
    description: { type: String, required: true },
    activityDate: { type: Date, default: Date.now },
    attachments: [{ type: String }], // URL dari /core/upload
    createdBy: { type: ObjectId, ref: 'User', required: true }
  }],
  convertedProjectId: { type: ObjectId, ref: 'Project', default: null }, // Terisi saat Fase 2
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### C. Koleksi `quotations`

Mendukung **multi-revisi** (`R0`/`R1`/`R2`) dengan `baseQuotationNumber` yang sama.

```javascript
{
  quotationNumber: { type: String, required: true, unique: true }, // ex: 'QUO/2026/12/001' atau 'QUO/2026/12/001-R1'
  baseQuotationNumber: { type: String, required: true, index: true }, // ex: 'QUO/2026/12/001'
  revisionNumber: { type: Number, default: 0 }, // 0 = awal, 1 = R1, 2 = R2, dst.
  revisionReason: { type: String, default: '' }, // Alasan revisi (wajib diisi saat revisionNumber > 0)
  parentQuotationId: { type: ObjectId, ref: 'Quotation', default: null },
  isLatestRevision: { type: Boolean, default: true },
  leadId: { type: ObjectId, ref: 'Lead', required: true, index: true },
  clientId: { type: ObjectId, ref: 'Client', required: true, index: true },
  ownerId: { type: ObjectId, ref: 'User', required: true, index: true },
  issueDate: { type: Date, default: Date.now },
  validUntil: { type: Date, required: true },
  status: {
    type: String,
    enum: ['draft', 'pending_approval', 'approved', 'rejected', 'sent', 'accepted', 'expired', 'superseded'],
    default: 'draft',
    index: true
  },
  items: [{
    itemType: { type: String, enum: ['product', 'service'], default: 'product' },
    itemId: { type: ObjectId, ref: 'Item', default: null }, // Opsional, terhubung saat Fase 3
    name: { type: String, required: true },
    description: { type: String, default: '' },
    qty: { type: Number, required: true, min: 1 },
    unit: { type: String, default: 'unit' },
    unitPrice: { type: Number, required: true, min: 0 },
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    lineTotal: { type: Number, required: true, min: 0 }
  }],
  subtotal: { type: Number, required: true, min: 0 },
  discountAmount: { type: Number, default: 0, min: 0 },
  isTaxInclusive: { type: Boolean, default: false }, // false = harga exclude PPN, true = include PPN
  taxPercent: { type: Number, default: 11 }, // PPN default 11% (bisa 0 untuk non-PKP)
  taxAmount: { type: Number, default: 0, min: 0 },
  grandTotal: { type: Number, required: true, min: 0 },
  termsAndConditions: { type: String, default: '' },
  approval: {
    requestedAt: { type: Date, default: null },
    reviewedBy: { type: ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    note: { type: String, default: '' }
  },
  sentAt: { type: Date, default: null },
  acceptedAt: { type: Date, default: null },
  clientPoNumber: { type: String, default: '' }, // Nomor PO/SPK dari klien saat accepted
  clientPoUrl: { type: String, default: null }, // File scan PO/SPK klien dari /core/upload
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### D. Koleksi `marketing_materials` (Marketing Tools Library)

```javascript
{
  title: { type: String, required: true, trim: true }, // ex: 'Brosur Access Control 2026'
  category: {
    type: String,
    enum: ['brochure', 'datasheet', 'company_profile', 'presentation', 'proposal_template', 'video_link', 'other'],
    default: 'brochure',
    index: true
  },
  description: { type: String, default: '' },
  version: { type: String, default: 'v1.0', trim: true }, // ex: 'v1.0', 'v2.1'
  fileUrl: { type: String, required: true }, // URL file dari /core/upload atau link eksternal (untuk video_link)
  fileName: { type: String, default: '' },
  fileSizeBytes: { type: Number, default: 0 },
  mimeType: { type: String, default: '' },
  tags: [{ type: String, trim: true }], // ex: ['face-recognition', 'qr-reader', 'parkir']
  isActive: { type: Boolean, default: true, index: true }, // false = disembunyikan dari tim sales
  downloadCount: { type: Number, default: 0 },
  uploadedBy: { type: ObjectId, ref: 'User', required: true }, // Super Admin
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

---

## 3. Aturan Bisnis & RBAC Wajib

1. **Isolasi Data Kepemilikan (`ownerId`) & Anti-Duplikat Klien:**
   * User dengan permission `crm:client:read` / `crm:lead:read` / `crm:quotation:read` **tanpa** `:read_all` **HANYA** boleh melihat dan mengubah data dengan `ownerId === req.user.id`.
   * Role `director` (dan `super_admin`) memiliki permission `:read_all` sehingga dapat melihat seluruh data lintas sales.
   * Filter `ownerId` wajib diterapkan di layer **Service** pada setiap query `find`, `findOne`, `update`, dan `export`.
   * **Anti-duplikat klien (`POST /clients`):** Sebelum menyimpan klien baru, backend wajib mengecek seluruh koleksi `clients` (`isDeleted: false`) berdasarkan `npwp` (jika diisi) atau `normalizedCompanyName`. Jika sudah ada milik sales lain, kembalikan `409 Conflict` dengan pesan generik (`"Klien sudah terdaftar di sistem oleh tim sales lain"`) tanpa membocorkan detail transaksi.
2. **Alur Approval Director (Wajib Sebelum Kirim):**
   * Quotation baru selalu dimulai dari status `draft`.
   * Sales mengajukan approval (`POST /quotations/:id/submit`) $\rightarrow$ status berubah menjadi `pending_approval`.
   * Hanya user dengan permission `crm:quotation:approve` (`director` / `super_admin`) yang boleh melakukan `approve` atau `reject` (wajib isi catatan alasan saat `reject`).
   * **Export PDF resmi** dan perubahan status menjadi `sent` **HANYA** diizinkan jika status Quotation sudah `approved` (atau `sent` / `accepted`).
   * Saat status diubah menjadi `accepted`, simpan `acceptedAt` serta dukung input `clientPoNumber` dan upload `clientPoUrl`.
3. **Aturan Multi-Revisi (`R1`, `R2`, dst.) & Expired:**
   * Revisi hanya bisa dibuat dari Quotation yang sudah melewati `draft` (`rejected`, `sent`, `approved`, `expired`).
   * Sales **wajib** mengisi `revisionReason` saat memanggil `POST /quotations/:id/revise`.
   * Saat revisi baru dibuat:
     * Gunakan Mongoose **Transaction**: set dokumen lama `isLatestRevision: false` dan status `superseded` (jika belum `accepted`).
     * Buat dokumen baru dengan `baseQuotationNumber` yang sama, `revisionNumber + 1`, `quotationNumber: "${base}-R${rev}"`, dan status kembali ke `draft`. **Seluruh revisi wajib approval ulang dari Director.**
   * **Validitas (`expired`):** Pada saat mengambil detail/list quotation atau mengubah status ke `sent`/`accepted`, backend mengecek apakah `validUntil < today` (untuk status `approved`/`sent`). Jika sudah lewat, status otomatis diperbarui menjadi `expired` (atau dapat dijalankan juga via *scheduled job* harian).
4. **Export PDF Quotation (`pdfkit` atau `puppeteer`):**
   * Backend menyediakan endpoint `GET /api/v1/crm/quotations/:id/pdf` yang men-stream file PDF berisi kop surat/logo NIRTARA, nomor & revisi quotation, detail klien, tabel item, subtotal/diskon/PPN/grand total, syarat & ketentuan, serta tanda tangan/status approval.
5. **Convert to Project (Persiapan Fase 2):**
   * Jika Lead berstatus `won` dan memiliki Quotation berstatus `accepted` (atau `approved`), backend menyediakan endpoint `POST /leads/:id/convert-to-project` (`crm:lead:convert`) yang memvalidasi syarat dan menyimpan referensi `convertedProjectId`.
6. **Marketing Tools Library (`marketing_materials`):**
   * Tim `sales` dan `director` hanya melihat materi dengan `isActive: true` dan `isDeleted: false`.
   * **`super_admin`** (permission `crm:marketing_tool:create/update/delete`) dapat mengunggah materi baru, memperbarui file + nomor `version` agar sales selalu mendapatkan versi terbaru, atau menonaktifkan (`isActive: false`) materi yang sudah usang.
   * Setiap kali file diunduh melalui endpoint download, backend menaikkan `downloadCount` secara atomik (`$inc: { downloadCount: 1 }`).

---

## 4. Daftar Endpoint API (`/api/v1/crm`)

### A. Clients (`/clients`)

| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/clients` | `crm:client:read` | List klien (filter otomatis `ownerId` jika tanpa `:read_all`). |
| `GET` | `/clients/:id` | `crm:client:read` | Detail klien + daftar kontak PIC. |
| `POST` | `/clients` | `crm:client:create` | Tambah klien baru (`ownerId` default `req.user.id`, cek anti-duplikat `npwp`/`normalizedCompanyName`). |
| `PUT` | `/clients/:id` | `crm:client:update` | Update data klien & kontak PIC. |
| `DELETE` | `/clients/:id` | `crm:client:delete` | *Soft delete* klien. |

### B. Leads (`/leads`)

| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/leads` | `crm:lead:read` | List/Kanban leads (filter `stage`, `ownerId`, `source`, `search`, `nextFollowUpDate`). |
| `GET` | `/leads/:id` | `crm:lead:read` | Detail lead + riwayat aktivitas + daftar quotation terkait. |
| `POST` | `/leads` | `crm:lead:create` | Buat lead baru (`leadNumber` otomatis). |
| `PUT` | `/leads/:id` | `crm:lead:update` | Update data lead (termasuk `nextFollowUpDate`). |
| `PATCH` | `/leads/:id/stage` | `crm:lead:update` | Pindah stage Kanban (wajib `lostReason` jika `stage === 'lost'`). |
| `POST` | `/leads/:id/activities` | `crm:lead:update` | Tambah log follow-up / catatan survey. |
| `POST` | `/leads/:id/convert-to-project` | `crm:lead:convert` | Validasi Lead `won` & siapkan konversi ke Project (Fase 2). |
| `DELETE` | `/leads/:id` | `crm:lead:delete` | *Soft delete* lead. |

### C. Quotations (`/quotations`)

| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/quotations` | `crm:quotation:read` | List quotation (default `isLatestRevision: true`, filter `status`, `ownerId`). |
| `GET` | `/quotations/:id` | `crm:quotation:read` | Detail quotation + riwayat revisi berdasarkan `baseQuotationNumber`. |
| `POST` | `/quotations` | `crm:quotation:create` | Buat quotation draft baru (hitung otomatis subtotal, diskon, PPN, grandTotal). |
| `PUT` | `/quotations/:id` | `crm:quotation:update` | Edit quotation (hanya jika status `draft`). |
| `POST` | `/quotations/:id/submit` | `crm:quotation:update` | Ajukan ke Director (`pending_approval`). |
| `POST` | `/quotations/:id/approve` | `crm:quotation:approve` | Director menyetujui (`approved`). |
| `POST` | `/quotations/:id/reject` | `crm:quotation:approve` | Director menolak (`rejected`) dengan catatan alasan. |
| `POST` | `/quotations/:id/revise` | `crm:quotation:create` | Buat revisi baru (`R1`, `R2`, dst.) dari quotation sebelumnya (wajib `revisionReason`). |
| `PATCH` | `/quotations/:id/status` | `crm:quotation:update` | Update status `sent` (catat `sentAt`) / `accepted` (catat `acceptedAt`, `clientPoNumber`, `clientPoUrl`). |
| `GET` | `/quotations/:id/pdf` | `crm:quotation:export` | Download/stream file PDF resmi quotation. |

### D. Marketing Tools Library (`/marketing-materials`)

| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/marketing-materials` | `crm:marketing_tool:read` | List materi aktif (filter `category`, `search`, `tags`). |
| `POST` | `/marketing-materials` | `crm:marketing_tool:create` | Upload brosur/datasheet/materi baru (**Super Admin**). |
| `PUT` | `/marketing-materials/:id` | `crm:marketing_tool:update` | Update detail, ganti file, naikkan `version`, atau toggle `isActive`. |
| `GET` | `/marketing-materials/:id/download` | `crm:marketing_tool:read` | Increment `downloadCount` & return/redirect file download terbaru. |
| `DELETE` | `/marketing-materials/:id` | `crm:marketing_tool:delete` | *Soft delete* materi marketing. |

---

## 5. Spesifikasi Frontend (Vuexy Vue.js)

Eksplorasi template Vuexy terlebih dahulu (`kanban`, `invoice`, dan `datatables`), lalu bangun halaman berikut di `frontend/src/pages/crm/`:

1. **`clients/index.vue` & `clients/[id].vue`**
   * `VDataTableServer` daftar klien + modal/drawer tambah klien & manajemen multi-kontak PIC.
2. **`leads/index.vue` & `leads/[id].vue`**
   * Toggle tampilan **Kanban Board** (adaptasi template Kanban Vuexy untuk drag-and-drop stage) dan **List View**.
   * Halaman detail lead memuat jadwal `nextFollowUpDate`, timeline aktivitas follow-up, tab daftar quotation terkait, dan tombol **Convert to Project** (`can('crm:lead:convert')`).
3. **`quotations/index.vue`, `quotations/create.vue`, & `quotations/[id].vue`**
   * Form quotation dinamis (adaptasi template Invoice Add/Edit Vuexy) dengan opsi *include/exclude* PPN dan kalkulasi otomatis subtotal, diskon, PPN, dan grand total.
   * Halaman detail menampilkan badge status, alasan & riwayat revisi (`R0`, `R1`, `R2`), form upload bukti PO/SPK saat `accepted`, tombol **Ajukan Approval**, **Approve / Reject** (khusus `director` via `can('crm:quotation:approve')`), **Buat Revisi**, dan **Download PDF**.
4. **`marketing-tools/index.vue`**
   * Katalog kartu/tabel **Marketing Tools Library** dengan filter kategori (`Brosur`, `Datasheet`, `Company Profile`, `Presentasi`, `Template Proposal`, `Video`), pencarian, badge versi, tanggal update terbaru, dan tombol **Download**.
   * Tombol **Upload / Edit / Hapus** hanya tampil jika `can('crm:marketing_tool:create')` (`super_admin`).

---

## 6. Kriteria Selesai (Definition of Done)

* [ ] Isolasi `ownerId` teruji: user `sales` A tidak bisa membaca/mengedit data milik `sales` B, sementara `director` bisa melihat semua.
* [ ] Anti-duplikat klien (`npwp` / `normalizedCompanyName`) mengembalikan `409 Conflict` tanpa membocorkan detail transaksi sales lain.
* [ ] Alur `draft` $\rightarrow$ `pending_approval` $\rightarrow$ `approved` / `rejected` berjalan sesuai permission `crm:quotation:approve`.
* [ ] Multi-revisi (`QUO/.../001-R1`, `R2`) menyimpan `revisionReason` dan histori versi lama dengan benar tanpa duplikasi nomor.
* [ ] Status `accepted` mencatat `acceptedAt`, `clientPoNumber`, dan `clientPoUrl`.
* [ ] Export PDF Quotation menghasilkan dokumen rapi dengan nominal & info klien akurat.
* [ ] **Marketing Tools Library** berjalan penuh: `super_admin` dapat upload/update versi materi, dan tim `sales` dapat mencari serta mengunduh materi terbaru dengan `downloadCount` yang bertambah otomatis.
* [ ] Kanban Leads, CRUD Klien multi-kontak, Quotations, dan Marketing Tools terintegrasi penuh di Vuexy tanpa error console.
