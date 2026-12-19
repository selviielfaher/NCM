# Modul 05: HRIS, Performance & Payroll (Fase 5)

Dokumen ini adalah spesifikasi fungsional dan teknis detail untuk **Fase 5: HRIS, Performance & Payroll** pada **NIRTARA Company Management (NCM)**. Modul ini mengelola data karyawan internal, pencatatan aktivitas kerja/kehadiran fleksibel (**result/performance-based**, tanpa penalti jam terlambat, dengan **GPS + foto selfie** untuk validasi site/onsite), pengajuan cuti/izin, **Work Report karyawan (`daily`, `weekly`, `monthly`)**, **KPI Tracking (individu & divisi)** untuk `director`, serta **penggajian (Payroll)** bulanan yang terintegrasi otomatis dengan **Finance (Fase 4)** untuk pemotongan **Kasbon**, pencairan **Komisi Proyek**, dan **Jurnal Umum otomatis**.

> **Catatan Batas Modul (Subkontraktor & Work Report Proyek):**
>
> * Modul HRIS ini **khusus untuk karyawan internal** (termasuk `permanent`, `contract`, `probation`, `freelance` internal). **Absensi dan foto pekerjaan subkontraktor jasa instalasi** dikelola melalui **Work Report** di **Modul 02 (Project Management)** oleh PM/pengawas, dan pembayarannya melalui **Vendor Bill (`subcon_service`)** di **Modul 04 (Finance)** — bukan melalui Payroll HRIS.
> * **`work_reports` (Modul 02)** fokus pada **laporan teknis lapangan per proyek** (tampil di *Client Progress Micro-site*), sedangkan **`employee_reports` (Modul 05)** fokus pada **laporan capaian kerja karyawan lintas divisi** (`daily`, `weekly`, `monthly`) untuk evaluasi performa dan **KPI** oleh atasan/`director`.

> **Pengingat untuk AI Coding Agent:**
>
> * Backend **WAJIB JavaScript murni (`.js`)**, tanpa TypeScript.
> * Semua operasi **generate/approve/pay Payroll** yang memperbarui status komisi, kasbon, & jurnal di Finance **WAJIB** menggunakan **Mongoose Session/Transaction**.
> * **Proteksi Data Sensitif:** Gaji pokok (`baseSalary`), tunjangan, nomor rekening, dan slip gaji **hanya** boleh diakses oleh `hr`, `director`, `super_admin`, serta **pemilik data itu sendiri**.
> * Pastikan seluruh permission baru (`hris:employee:*`, `hris:attendance:*`, `hris:leave:*`, `hris:report:*`, `hris:kpi:*`, `hris:payroll:*`, `hris:payroll:approve`) didaftarkan di **seeder role Fase 0**.
> * Frontend wajib mengikuti `.agent/02_frontend_rules.md` (**eksplorasi template Vuexy** terlebih dahulu).

---

## 1. Tujuan & Cakupan Modul

* **Master Karyawan (`employees`):** Terhubung 1-ke-1 dengan akun login `users.employeeId` (Fase 0). Menyimpan NIP (`EMP/YYYY/001`), departemen, jabatan, status kerja, rekening bank, NPWP/PTKP, BPJS, saldo cuti, serta komponen gaji dasar.
* **Absensi Fleksibel / Site Check-in (`attendances`):**
  * **Kultur *Performance / Result-Based*:** Tidak mewajibkan datang ke kantor dan **tidak ada penalti jam masuk / status `late`**.
  * `clockIn` dan `clockOut` mendukung tipe `office`, `onsite_project` (terhubung ke `projectId`), dan `remote` — utamanya untuk mencatat **kehadiran di lokasi proyek (`onsite_project`)** sebagai dasar perhitungan `siteAllowanceTotal`.
  * **Wajib koordinat GPS (`lat`, `lng`) dan foto selfie** langsung dari kamera (`getUserMedia` / `capture="user"` di frontend, bukan pilih dari galeri) sebagai bukti aktivitas lapangan.
* **Pengajuan Cuti, Izin & Sakit (`leave_requests`):** Self-service karyawan (`LV/YYYY/MM/001`) dengan validasi anti-*overlap* tanggal, fitur pembatalan (`cancelled`), dan alur approval atasan langsung (`pm` untuk teknisi) atau `hr`.
* **Work Report Karyawan (`employee_reports`):**
  * Laporan capaian kerja lintas divisi (`daily`, `weekly`, `monthly`) dengan penomoran otomatis (`ER/YYYY/MM/001`).
  * Mencatat daftar tugas selesai, *achievements*, kendala (*blockers*), rencana periode berikutnya, serta opsi lampiran.
  * Alur review oleh atasan/`director`: `submitted` $\rightarrow$ `reviewed` (dengan *rating* dan catatan feedback).
* **KPI Tracking & Dashboard Director (`kpi_metrics`):**
  * Penetapan target KPI per **divisi** maupun per **individu** (bobot %, target angka, realisasi aktual, skor akhir otomatis).
  * **Dashboard KPI Director:** Menampilkan perbandingan skor performa lintas divisi (`sales`, `project`, `engineering`, `warehouse`, `finance`, `hr`) dan peringkat capaian karyawan secara real-time.
* **Penggajian / Payroll (`payrolls` & `payroll_items`):**
  * Generate massal bulanan (`2026-12`).
  * **Integrasi Otomatis Finance (Fase 4):** Menarik **komisi proyek berstatus `approved`** (`project_commissions`) sebagai pendapatan (+), **sisa kasbon `outstanding`** (`cash_advances`) sebagai potongan (-, mendukung cicilan parsial), dan otomatis mem-posting **Jurnal Umum (`payroll`)** saat berstatus `paid`.
  * **Approval Wajib `director`** sebelum status berubah menjadi `paid` dan slip gaji bisa di-download karyawan.
  * **Generate PDF Slip Gaji** resmi per karyawan.

---

## 2. Skema Database (MongoDB / Mongoose `.js`)

### A. Koleksi `employees`

```javascript
{
  userId: { type: ObjectId, ref: 'User', required: true, unique: true },
  employeeNumber: { type: String, required: true, unique: true }, // ex: 'EMP/2026/001'
  fullName: { type: String, required: true, trim: true },
  department: {
    type: String,
    enum: ['sales', 'project', 'engineering', 'warehouse', 'finance', 'hr', 'management'],
    required: true,
    index: true
  },
  position: { type: String, required: true, trim: true },
  employmentType: {
    type: String,
    enum: ['permanent', 'contract', 'probation', 'freelance'],
    default: 'permanent'
  },
  joinDate: { type: Date, required: true },
  resignDate: { type: Date, default: null },
  status: { type: String, enum: ['active', 'inactive', 'resigned'], default: 'active', index: true },
  // Data Finansial & Pajak (SENSITIF: strip dari user selain HR/Director/SuperAdmin/Pemilik)
  baseSalary: { type: Number, default: 0, min: 0 },
  fixedAllowance: { type: Number, default: 0, min: 0 },
  siteAllowancePerDay: { type: Number, default: 0, min: 0 }, // Tunjangan harian saat absen onsite_project
  bankName: { type: String, default: '' },
  bankAccountNumber: { type: String, default: '' },
  bankAccountHolder: { type: String, default: '' },
  npwp: { type: String, default: '' },
  ptkpStatus: { type: String, default: 'TK/0' }, // ex: 'TK/0', 'K/0', 'K/1'
  bpjsHealthNumber: { type: String, default: '' },
  bpjsEmploymentNumber: { type: String, default: '' },
  leaveBalance: { type: Number, default: 12, min: 0 }, // Sisa cuti tahunan
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### B. Koleksi `attendances` (Check-In Fleksibel GPS + Selfie)

```javascript
{
  employeeId: { type: ObjectId, ref: 'Employee', required: true, index: true },
  userId: { type: ObjectId, ref: 'User', required: true, index: true },
  attendanceDate: { type: Date, required: true, index: true }, // Normalisasi 00:00:00 WIB
  workType: {
    type: String,
    enum: ['office', 'onsite_project', 'remote'],
    default: 'remote'
  },
  projectId: { type: ObjectId, ref: 'Project', default: null }, // Wajib diisi jika workType === 'onsite_project'
  clockIn: {
    time: { type: Date, default: null },
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    accuracyMeters: { type: Number, default: null },
    photoUrl: { type: String, default: null } // Foto selfie wajib dari /core/upload
  },
  clockOut: {
    time: { type: Date, default: null },
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    accuracyMeters: { type: Number, default: null },
    photoUrl: { type: String, default: null } // Foto selfie wajib dari /core/upload
  },
  status: {
    type: String,
    enum: ['present', 'absent', 'leave', 'holiday'], // Tanpa status 'late' (performance-based)
    default: 'present'
  },
  overtimeMinutes: { type: Number, default: 0, min: 0 },
  notes: { type: String, default: '' }
} // timestamps: true
// Compound unique index: { employeeId: 1, attendanceDate: 1 }
```

### C. Koleksi `leave_requests` (Cuti, Izin, & Sakit)

```javascript
{
  leaveNumber: { type: String, required: true, unique: true }, // ex: 'LV/2026/12/001'
  employeeId: { type: ObjectId, ref: 'Employee', required: true, index: true },
  userId: { type: ObjectId, ref: 'User', required: true, index: true },
  leaveType: {
    type: String,
    enum: ['annual', 'sick', 'unpaid', 'other'],
    required: true
  },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  totalDays: { type: Number, required: true, min: 1 },
  reason: { type: String, required: true },
  attachmentUrl: { type: String, default: null }, // Opsional surat dokter
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'cancelled'],
    default: 'pending',
    index: true
  },
  reviewedBy: { type: ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  reviewNote: { type: String, default: '' },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### D. Koleksi `employee_reports` (Work Report Karyawan: Daily, Weekly, Monthly)

```javascript
{
  reportNumber: { type: String, required: true, unique: true }, // ex: 'ER/2026/12/001'
  employeeId: { type: ObjectId, ref: 'Employee', required: true, index: true },
  userId: { type: ObjectId, ref: 'User', required: true, index: true },
  department: {
    type: String,
    enum: ['sales', 'project', 'engineering', 'warehouse', 'finance', 'hr', 'management'],
    required: true,
    index: true
  },
  reportType: {
    type: String,
    enum: ['daily', 'weekly', 'monthly'],
    required: true,
    index: true
  },
  periodStart: { type: Date, required: true },
  periodEnd: { type: Date, required: true },
  achievements: { type: String, required: true }, // Ringkasan hasil/result utama
  tasksCompleted: [{ type: String }], // Daftar item pekerjaan yang diselesaikan
  blockers: { type: String, default: '' }, // Kendala / butuh eskalasi
  nextPlan: { type: String, default: '' }, // Rencana periode berikutnya
  attachments: [{ type: String }], // Opsional URL file pendukung dari /core/upload
  status: {
    type: String,
    enum: ['draft', 'submitted', 'reviewed'],
    default: 'submitted',
    index: true
  },
  reviewedBy: { type: ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  rating: { type: Number, min: 1, max: 5, default: null }, // Opsional penilaian atasan/director
  reviewNote: { type: String, default: '' },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### E. Koleksi `kpi_metrics` (Target & Realisasi KPI Individu / Divisi)

```javascript
{
  period: { type: String, required: true, index: true }, // Format 'YYYY-MM' atau 'YYYY-Q4'
  scope: { type: String, enum: ['individual', 'department'], required: true, index: true },
  department: {
    type: String,
    enum: ['sales', 'project', 'engineering', 'warehouse', 'finance', 'hr', 'management'],
    required: true,
    index: true
  },
  employeeId: { type: ObjectId, ref: 'Employee', default: null, index: true }, // Wajib jika scope === 'individual'
  title: { type: String, required: true, trim: true }, // ex: 'Total Closing Revenue', 'Penyelesaian Proyek Tepat Waktu'
  unit: { type: String, default: '%' }, // '%', 'Rp', 'unit', 'proyek', 'dokumen'
  targetValue: { type: Number, required: true, min: 0 },
  actualValue: { type: Number, default: 0, min: 0 },
  weightPercent: { type: Number, required: true, min: 0, max: 100 }, // Total bobot per scope+periode <= 100%
  achievementPercent: { type: Number, default: 0, min: 0 }, // (actualValue / targetValue) * 100
  weightedScore: { type: Number, default: 0, min: 0 }, // (min(achievementPercent, 120) / 100) * weightPercent
  dataSource: {
    type: String,
    enum: ['manual', 'crm_sales', 'project_completion', 'inventory_ops', 'finance_collection'],
    default: 'manual'
  },
  notes: { type: String, default: '' },
  evaluatedBy: { type: ObjectId, ref: 'User', default: null },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### F. Koleksi `payrolls` (Batch Penggajian Bulanan)

```javascript
{
  payrollNumber: { type: String, required: true, unique: true }, // ex: 'PR/2026/12/001'
  period: { type: String, required: true, unique: true }, // Format 'YYYY-MM', ex: '2026-12'
  periodStart: { type: Date, required: true },
  periodEnd: { type: Date, required: true },
  status: {
    type: String,
    enum: ['draft', 'pending_approval', 'approved', 'paid', 'rejected'],
    default: 'draft',
    index: true
  },
  totalEmployees: { type: Number, default: 0 },
  totalGrossPay: { type: Number, default: 0 },
  totalDeductions: { type: Number, default: 0 },
  totalNetPay: { type: Number, default: 0 },
  bankAccountId: { type: ObjectId, ref: 'ChartOfAccount', default: null }, // Akun Kas/Bank pembayaran gaji
  approval: {
    requestedAt: { type: Date, default: null },
    reviewedBy: { type: ObjectId, ref: 'User', default: null }, // Director
    reviewedAt: { type: Date, default: null },
    note: { type: String, default: '' }
  },
  paidAt: { type: Date, default: null },
  createdBy: { type: ObjectId, ref: 'User', required: true },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### G. Koleksi `payroll_items` (Rincian Slip Gaji per Karyawan)

```javascript
{
  payrollId: { type: ObjectId, ref: 'Payroll', required: true, index: true },
  employeeId: { type: ObjectId, ref: 'Employee', required: true, index: true },
  userId: { type: ObjectId, ref: 'User', required: true, index: true },
  // Komponen Pendapatan (+)
  baseSalary: { type: Number, default: 0 },
  fixedAllowance: { type: Number, default: 0 },
  siteAllowanceTotal: { type: Number, default: 0 }, // jumlah hari onsite_project * siteAllowancePerDay
  overtimePay: { type: Number, default: 0 },
  commissionTotal: { type: Number, default: 0 }, // Ditarik dari project_commissions (approved)
  commissionIds: [{ type: ObjectId, ref: 'ProjectCommission' }],
  otherEarnings: { type: Number, default: 0 },
  grossPay: { type: Number, default: 0 },
  // Komponen Potongan (-)
  cashAdvanceDeduction: { type: Number, default: 0 }, // Ditarik dari cash_advances (outstandingAmount > 0)
  cashAdvanceIds: [{ type: ObjectId, ref: 'CashAdvance' }],
  unpaidLeaveDeduction: { type: Number, default: 0 },
  bpjsDeduction: { type: Number, default: 0 },
  taxPph21: { type: Number, default: 0 },
  otherDeductions: { type: Number, default: 0 },
  totalDeductions: { type: Number, default: 0 },
  // Gaji Bersih
  netPay: { type: Number, default: 0 },
  notes: { type: String, default: '' }
} // timestamps: true
// Compound unique index: { payrollId: 1, employeeId: 1 }
```

---

## 3. Aturan Bisnis & RBAC Wajib

1. **Absensi Fleksibel GPS + Selfie (`clockIn` / `clockOut`):**
   * Tidak ada aturan jam masuk wajib atau penalti keterlambatan (`late`) karena sistem menganut *performance/result-based*.
   * Frontend wajib mengambil koordinat dari `navigator.geolocation.getCurrentPosition({ enableHighAccuracy: true })` dan mengambil **foto selfie langsung dari kamera** (`capture="user"`).
   * Backend menolak `clockIn` / `clockOut` jika `lat`, `lng`, atau `photoUrl` kosong (`400 Bad Request`).
   * Jika `workType === 'onsite_project'`, `projectId` wajib diisi.
   * **Validasi Anti-Fake Dasar:** Backend menyimpan `accuracyMeters` dan timestamp server (`new Date()`) agar waktu tidak bisa dimanipulasi dari jam perangkat pengguna.
2. **Alur Cuti (`leave_requests`):**
   * **Anti-Overlap:** Backend menolak pengajuan cuti jika rentang `startDate`–`endDate` beririsan dengan pengajuan cuti lain milik user yang masih `pending` atau `approved` (`409 Conflict`).
   * Jika `leaveType === 'annual'`, validasi `employee.leaveBalance >= totalDays`. Saat disetujui (`approved`), kurangi `leaveBalance` secara atomik.
   * Karyawan dapat membatalkan pengajuan cuti miliknya sendiri (`PATCH /leaves/:id/cancel`) selama status masih `pending`.
3. **Work Report Karyawan (`employee_reports`):**
   * Setiap karyawan dapat mengisi laporan `daily`, `weekly`, atau `monthly`.
   * User tanpa `hris:report:read_all` hanya bisa melihat dan mengedit laporan miliknya sendiri (`userId === req.user.id`).
   * Laporan berstatus **`reviewed`** bersifat **read-only (terkunci)** bagi karyawan.
   * `director` dan atasan (`hris:report:approve`) dapat memberikan `rating` (1–5) dan `reviewNote`.
4. **KPI Tracking & Dashboard Director (`kpi_metrics`):**
   * Total `weightPercent` dalam satu `period` + `scope` (per divisi atau per karyawan) **tidak boleh melebihi `100%`** (`400 Bad Request`).
   * Backend otomatis menghitung `achievementPercent` dan `weightedScore` (cap maksimal 120% agar satu metrik tidak mendistorsi skor total).
   * Dashboard KPI (`GET /kpi/dashboard`) merangkum skor akhir per **divisi** dan per **karyawan**, khusus untuk `director`, `hr`, dan `super_admin` (`hris:kpi:read_all`).
5. **Generate Payroll & Integrasi Otomatis Finance (Fase 4):**
   * Saat HR memanggil `POST /payrolls/generate` untuk periode tertentu (ex: `2026-12`), backend mengambil seluruh karyawan berstatus `active` dan menghitung per `payroll_items`:
     * **Tunjangan Site:** Menghitung jumlah hari absen `onsite_project` dalam periode tersebut $\times$ `siteAllowancePerDay`.
     * **Komisi Proyek (`+`):** Mencari seluruh `project_commissions` (Fase 4) dengan `recipientId === employee.userId` dan `status === 'approved'`. Jumlahkan nominalnya dan simpan referensinya di `commissionIds`.
     * **Potongan Kasbon (`-`):** Mencari seluruh `cash_advances` (Fase 4) dengan `requesterId === employee.userId`, `status` di `['disbursed', 'partially_settled']`, dan `outstandingAmount > 0`. Jumlahkan nilainya dan simpan referensinya di `cashAdvanceIds`.
     * *Catatan:* HR masih dapat melakukan penyesuaian manual (`otherEarnings`, `overtimePay`, `bpjsDeduction`, `taxPph21`, atau menyesuaikan nominal potongan kasbon jika dicicil) selama status Payroll masih `draft` / `rejected`.
6. **Alur Approval Wajib `director`, Pencairan Payroll (`paid`) & Jurnal Otomatis:**
   * `draft` (disiapkan HR) $\rightarrow$ `pending_approval` (`POST /payrolls/:id/submit`) $\rightarrow$ **wajib disetujui `director`** (`POST /payrolls/:id/approve` dengan permission `hris:payroll:approve`) $\rightarrow$ `approved` $\rightarrow$ `paid` (`POST /payrolls/:id/pay`).
   * Saat Payroll diubah menjadi **`paid`** (dalam **Mongoose Transaction**):
     * Update seluruh `project_commissions` di `commissionIds` menjadi `status: 'included_in_payroll'` dan isi `paidAt`.
     * **Potongan Kasbon (Penuh / Cicilan):** Kurangi `outstandingAmount` kasbon terkait sebesar `cashAdvanceDeduction` yang dipotong. Jika sisa `outstandingAmount === 0`, ubah status ke `deducted_payroll`; jika masih `> 0`, biarkan di `partially_settled`.
     * **Jurnal Umum Otomatis (`journal_entries`):**
       * Debit: *Beban Gaji & Tunjangan* (+ *Beban Komisi Proyek* jika ada `commissionTotal`).
       * Kredit: *Kas/Bank* (`totalNetPay`) + *Uang Muka / Kasbon Karyawan* (`totalCashAdvanceDeduction`) + *Hutang PPh 21 / BPJS* (jika ada).
   * **Download Slip Gaji PDF:** Pada `GET /payrolls/items/:itemId/pdf`, jika user bukan pemilik slip (`item.userId !== req.user.id`), wajib punya `hris:payroll:read`. Bagi karyawan pemilik slip, status Payroll induk **wajib `paid`** sebelum PDF dapat di-download.
7. **Proteksi Data Pribadi & Gaji:**
   * Karyawan hanya bisa melihat `attendances`, `leave_requests`, `employee_reports`, `kpi_metrics` (individu), dan `payroll_items` miliknya sendiri (`userId === req.user.id`).
   * Field finansial di `employees` (`baseSalary`, `fixedAllowance`, `bankAccountNumber`, dll.) disembunyikan dari user tanpa `hris:employee:read_salary`.

---

## 4. Daftar Endpoint API (`/api/v1/hris`)

| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` / `POST` / `PUT` | `/employees`, `/employees/:id` | `hris:employee:*` | CRUD master karyawan (strip gaji tanpa `hris:employee:read_salary`). |
| `GET` | `/attendances` | `hris:attendance:read` | List absensi (filter `userId === req.user.id` jika tanpa `:read_all`). |
| `POST` | `/attendances/clock-in` | `hris:attendance:create` | Check-in fleksibel wajib `workType`, `lat`, `lng`, `photoUrl` (selfie). |
| `POST` | `/attendances/clock-out` | `hris:attendance:create` | Check-out wajib `lat`, `lng`, `photoUrl` (selfie). |
| `GET` / `POST` | `/leaves` | `hris:leave:read`/`create` | List (self-service / all) & pengajuan cuti/izin/sakit (cek *overlap* tanggal). |
| `PATCH` | `/leaves/:id/cancel` | `hris:leave:create` | Batalkan pengajuan cuti milik sendiri (hanya selama status `pending`). |
| `POST` | `/leaves/:id/approve` / `reject` | `hris:leave:approve` | Approval cuti & potong saldo `leaveBalance` jika `annual`. |
| `GET` / `POST` / `PUT` | `/reports`, `/reports/:id` | `hris:report:read`/`create`/`update` | CRUD **Work Report karyawan (`daily`/`weekly`/`monthly`)**; filter `userId` tanpa `:read_all`. |
| `PATCH` | `/reports/:id/review` | `hris:report:approve` | Review laporan oleh atasan/`director` (isi `rating` 1–5 & `reviewNote`). |
| `GET` / `POST` / `PUT` / `DELETE` | `/kpi`, `/kpi/:id` | `hris:kpi:*` | CRUD target & realisasi KPI (validasi total bobot `<= 100%`). |
| `GET` | `/kpi/dashboard` | `hris:kpi:read_all` | Ringkasan skor KPI **per divisi & per karyawan** untuk `director`. |
| `GET` | `/payrolls` | `hris:payroll:read` | List batch payroll bulanan. |
| `POST` | `/payrolls/generate` | `hris:payroll:create` | Generate draft payroll bulanan (otomatis tarik **komisi `approved`** & **kasbon `outstanding`** dari Finance). |
| `GET` / `PUT` | `/payrolls/:id`, `/payrolls/items/:itemId` | `hris:payroll:read`/`update` | Detail payroll & penyesuaian komponen gaji selama `draft`/`rejected`. |
| `POST` | `/payrolls/:id/submit` | `hris:payroll:update` | Ajukan payroll ke Director (`pending_approval`). |
| `POST` | `/payrolls/:id/approve` / `reject` | `hris:payroll:approve` | Approval/penolakan Payroll oleh **Director**. |
| `POST` | `/payrolls/:id/pay` | `hris:payroll:update` | Tandai Payroll `paid` + update komisi, kasbon (penuh/cicilan), & **posting Jurnal Otomatis** (Transaction). |
| `GET` | `/payrolls/my-slips` | `hris:attendance:create` | Self-service daftar slip gaji milik user login (hanya yang `paid`). |
| `GET` | `/payrolls/items/:itemId/pdf` | `hris:payroll:read` / owner | Download/stream file PDF resmi Slip Gaji (wajib `paid` untuk karyawan biasa). |

---

## 5. Spesifikasi Frontend (Vuexy Vue.js)

Eksplorasi template Vuexy (`datatables`, `form-layouts`, `invoice`, `charts`), lalu bangun halaman di `frontend/src/pages/hris/`:

1. **`employees/index.vue` & `[id].vue`** — Master karyawan & tab komponen gaji/rekening (hanya muncul jika `can('hris:employee:read_salary')`).
2. **`attendances/clock.vue` & `index.vue`** — Halaman **Check-In / Check-Out mobile-friendly** dengan akses kamera selfie langsung, indikator koordinat GPS real-time, pilihan tipe (`Remote`, `Onsite Project`, `Office`), dan dropdown proyek.
3. **`leaves/index.vue`** — Pengajuan cuti/izin mandiri (beserta tombol **Batalkan** saat `pending`) & tabel approval HR/PM.
4. **`reports/index.vue` & `create.vue`** — Daftar & form **Work Report karyawan (`daily` / `weekly` / `monthly`)** dengan filter divisi/periode serta dialog review & *rating* (1–5) untuk atasan/`director`.
5. **`kpi/index.vue` & `dashboard.vue`** — Manajemen target KPI (individu & divisi) serta **Dashboard KPI Director** dengan grafik perbandingan skor antar divisi & peringkat capaian karyawan.
6. **`payrolls/index.vue` & `[id].vue`** — Form generate payroll bulanan, tabel rincian `payroll_items` (menampilkan kolom **Komisi Proyek (+)** dan **Potongan Kasbon (-)** dari Finance), tombol **Ajukan Approval**, **Approve / Reject** (`director`), **Tandai Paid**, serta **Download Slip Gaji PDF**.
7. **`my-payslips.vue`** — Halaman self-service karyawan untuk melihat riwayat & download **Slip Gaji PDF** (hanya periode berstatus `paid`).

---

## 6. Kriteria Selesai (Definition of Done)

* [ ] Check-in & Check-out fleksibel mewajibkan koordinat GPS (`lat`, `lng`) dan foto selfie kamera tanpa penalti jam terlambat (`late`).
* [ ] Pengajuan cuti memvalidasi anti-*overlap* tanggal, dapat dibatalkan saat `pending`, dan memotong `leaveBalance` secara atomik saat disetujui.
* [ ] Karyawan dapat membuat **Work Report (`daily`, `weekly`, `monthly`)**, terkunci setelah status `reviewed`, dan dapat diberi `rating` oleh atasan/`director`.
* [ ] Target KPI memvalidasi total bobot `<= 100%`, menghitung `weightedScore` otomatis, dan **Dashboard KPI Director** menampilkan ringkasan skor per divisi & per karyawan.
* [ ] `POST /payrolls/generate` otomatis menarik **komisi proyek `approved`** dan **kasbon `outstanding`** dari Finance (Fase 4).
* [ ] Payroll wajib melalui approval **`director`** (`hris:payroll:approve`) sebelum status `paid`.
* [ ] Saat Payroll berstatus `paid`, status komisi berubah ke `included_in_payroll`, kasbon dikurangi penuh/cicilan (`deducted_payroll` jika lunas), dan **jurnal otomatis `payroll` ter-posting** dalam Mongoose Transaction.
* [ ] Download PDF Slip Gaji hanya terbuka setelah status `paid` dan terisolasi per pemilik akun.
