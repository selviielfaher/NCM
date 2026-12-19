# Modul 04: Finance & Accounting (Fase 4)

Dokumen ini adalah spesifikasi fungsional dan teknis detail untuk **Fase 4: Finance & Accounting** pada **NIRTARA Company Management (NCM)**. Modul ini menyatukan **operasional keuangan harian** (**Invoice AR**, **Vendor Bill AP** untuk Supplier & **Subkontraktor Jasa Instalasi**, **Kasbon / Cash Advance**, **Reimburse / Expense**, **Laba Rugi per Proyek & Perbandingan Seluruh Proyek + Export PDF/Excel**, **Komisi Sales & Director berbasis Gross Margin**) sekaligus **akuntansi standar** (**Chart of Accounts / COA** & **Jurnal Umum otomatis double-entry**).

> **Pengingat untuk AI Coding Agent:**
>
> * Backend **WAJIB JavaScript murni (`.js`)**, tanpa TypeScript.
> * Semua operasi pembayaran, pencairan kasbon, settlement, void/reversal, pembayaran komisi, dan posting jurnal **WAJIB** menggunakan **Mongoose Session/Transaction**.
> * **Double-Entry Invariant:** Setiap dokumen `journal_entries` yang di-post **WAJIB balance** (`totalDebit === totalCredit`). Tolak transaksi dengan `400 Bad Request` jika tidak balance. Jurnal yang sudah `posted` **tidak boleh dihapus**; pembatalan wajib menggunakan **jurnal pembalik (*reversal entry*)**.
> * **Proteksi Data Keuangan:** Seluruh angka keuangan, arus kas, COA, jurnal, dan Laba Rugi Proyek **hanya** boleh diakses user dengan permission `finance:ledger:read` / `finance:report:read` (`finance`, `director`, `super_admin`). Karyawan/teknisi/PM hanya boleh melihat pengajuan **kasbon & reimburse miliknya sendiri** (atau milik tim proyek untuk PM). Role `sales` **hanya** boleh melihat nominal akhir komisi miliknya sendiri **tanpa** rincian HPP proyek.
> * Pastikan seluruh permission baru (`finance:coa:*`, `finance:ledger:*`, `finance:bill:*`, `finance:cash_advance:disburse`, `finance:report:read`, `finance:report:export`, `finance:commission:*`) didaftarkan di **seeder role Fase 0**.
> * Frontend wajib mengikuti `.agent/02_frontend_rules.md` (**eksplorasi template Vuexy** seperti Invoice, DataTable, dan Form Layouts terlebih dahulu).

---

## 1. Tujuan & Cakupan Modul

* **Chart of Accounts (`chart_of_accounts`) & Jurnal Umum (`journal_entries`):** Pencatatan akuntansi *double-entry* otomatis setiap kali terjadi Invoice, Pembayaran (AR/AP), Vendor Bill (PO/Subkon), Pencairan/Settlement Kasbon, Reimburse, Komisi Proyek, dan HPP Material Inventory.
* **Piutang Usaha / Invoice Klien (`invoices` & `payments` - AR):** Penomoran `INV/YYYY/MM/001`, terhubung ke **Milestone Project (Fase 2)**, mendukung pembayaran parsial (anti *overpayment*), PPN 11%, PPh 23 (2%), serta **generate PDF resmi**.
* **Hutang Usaha / Vendor Bills (`vendor_bills` - AP):**
  * **`po_goods`:** Tagihan pembelian perangkat/material dari **PO & GRN (Fase 3)**.
  * **`subcon_service`:** Tagihan **Subkontraktor Jasa Instalasi** yang terhubung langsung ke `projectId`, mendukung nomor SPK Subkon (`subconSpkNumber`), upload BAST/laporan subkon, dan potongan **PPh 23 (2%)** otomatis—langsung masuk ke **HPP Jasa Proyek**.
* **Kasbon / Cash Advance (`cash_advances`):**
  * Form pengajuan **self-service** untuk **Teknisi, PM, dan staff proyek lainnya** (`CA/YYYY/MM/001`).
  * Alur approval berjenjang: **PM + Finance**, dan **wajib tambahan approval Director** jika nominal **> Rp 5.000.000**.
  * Pertanggungjawaban (*settlement*) dengan upload nota/struk belanja (mendukung `partially_settled` dan penanganan selisih *over-spent* / reimburse). Sisa kasbon yang belum lunas (`outstanding`) siap ditarik untuk potongan gaji di **HRIS / Payroll (Fase 5)**.
* **Reimburse & Biaya Operasional (`expenses`):** Klaim biaya langsung kantor/lapangan (`EXP/YYYY/MM/001`) dengan `projectId` opsional agar langsung masuk ke HPP proyek.
* **Laporan Laba Rugi per Proyek (Project P&L):**
  * Real-time perbandingan Revenue (Invoice) vs HPP Material (Inventory) + HPP Jasa Subkon (`vendor_bills`) + Expenses/Kasbon proyek.
  * **Perbandingan Seluruh Proyek:** Tabel ringkasan lintas proyek sekaligus untuk analisa profitabilitas portofolio.
  * **Export PDF & Excel (`.xlsx`):** Siap cetak/kirim untuk presentasi ke `director` (baik satuan per proyek maupun perbandingan seluruh proyek).
* **Konfigurasi & Perhitungan Komisi Proyek (`commission_configs` & `project_commissions`):**
  * Persentase komisi **Sales** dan **Director** dapat dikonfigurasi secara dinamis mengikuti kebijakan bisnis (tidak di-*hardcode*).
  * Dihitung dari **Gross Margin Proyek** (bukan omzet) agar perusahaan terlindungi dari diskon berlebih atau proyek *over-budget*.
  * Komisi baru berstatus **`eligible` / siap dibayar** setelah proyek `completed` (BAST `signed`) **dan** seluruh invoice proyek `paid` (lunas).

---

## 2. Skema Database (MongoDB / Mongoose `.js`)

### A. Koleksi `chart_of_accounts` (COA)

```javascript
{
  code: { type: String, required: true, unique: true, trim: true }, // ex: '1101', '1201', '4101', '5101'
  name: { type: String, required: true, trim: true }, // ex: 'Kas & Bank', 'Piutang Usaha', 'HPP Material Proyek'
  accountType: {
    type: String,
    enum: ['asset', 'liability', 'equity', 'revenue', 'expense'],
    required: true,
    index: true
  },
  normalBalance: { type: String, enum: ['debit', 'credit'], required: true },
  parentId: { type: ObjectId, ref: 'ChartOfAccount', default: null },
  isSystem: { type: Boolean, default: false }, // true untuk akun default seeder (Kas, AR, AP, PPN, PPh 23, HPP, Kasbon, Beban Komisi)
  isActive: { type: Boolean, default: true },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### B. Koleksi `journal_entries` (Jurnal Umum Double-Entry)

```javascript
{
  journalNumber: { type: String, required: true, unique: true }, // ex: 'JRN/2026/12/001'
  entryDate: { type: Date, required: true, default: Date.now },
  referenceType: {
    type: String,
    enum: ['manual', 'invoice', 'payment_ar', 'vendor_bill', 'payment_ap', 'cash_advance', 'cash_advance_settlement', 'expense', 'inventory_hpp', 'commission', 'reversal'],
    default: 'manual'
  },
  referenceId: { type: ObjectId, default: null },
  reversedJournalId: { type: ObjectId, ref: 'JournalEntry', default: null }, // Diisi jika entry ini membalik jurnal sebelumnya
  projectId: { type: ObjectId, ref: 'Project', default: null, index: true }, // Opsional untuk filter Laba Rugi proyek
  description: { type: String, required: true },
  lines: [{
    accountId: { type: ObjectId, ref: 'ChartOfAccount', required: true },
    debit: { type: Number, default: 0, min: 0 },
    credit: { type: Number, default: 0, min: 0 },
    memo: { type: String, default: '' }
  }],
  totalDebit: { type: Number, required: true },
  totalCredit: { type: Number, required: true },
  status: { type: String, enum: ['draft', 'posted', 'void'], default: 'posted' },
  createdBy: { type: ObjectId, ref: 'User', required: true }
} // timestamps: true
```

### C. Koleksi `invoices` & `payments` (Piutang Usaha / AR)

```javascript
// invoices
{
  invoiceNumber: { type: String, required: true, unique: true }, // ex: 'INV/2026/12/001'
  clientId: { type: ObjectId, ref: 'Client', required: true, index: true },
  projectId: { type: ObjectId, ref: 'Project', default: null, index: true },
  milestoneId: { type: ObjectId, ref: 'Milestone', default: null },
  issueDate: { type: Date, default: Date.now },
  dueDate: { type: Date, required: true },
  items: [{
    description: { type: String, required: true },
    qty: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 }
  }],
  subtotal: { type: Number, required: true, min: 0 },
  discountAmount: { type: Number, default: 0, min: 0 },
  taxPercent: { type: Number, default: 11 }, // PPN
  taxAmount: { type: Number, default: 0, min: 0 },
  pph23Percent: { type: Number, default: 0 }, // Opsional 2% untuk jasa
  pph23Amount: { type: Number, default: 0, min: 0 },
  grandTotal: { type: Number, required: true, min: 0 }, // subtotal - discount + tax - pph23
  paidAmount: { type: Number, default: 0, min: 0 },
  status: {
    type: String,
    enum: ['draft', 'sent', 'partially_paid', 'paid', 'overdue', 'void'],
    default: 'draft',
    index: true
  },
  notes: { type: String, default: '' },
  createdBy: { type: ObjectId, ref: 'User', required: true },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true

// payments (mendukung pembayaran AR dari klien maupun AP ke supplier/subkon)
{
  paymentNumber: { type: String, required: true, unique: true }, // ex: 'PAY/2026/12/001'
  paymentDirection: { type: String, enum: ['in_ar', 'out_ap'], required: true },
  invoiceId: { type: ObjectId, ref: 'Invoice', default: null },
  vendorBillId: { type: ObjectId, ref: 'VendorBill', default: null },
  paymentDate: { type: Date, default: Date.now },
  amount: { type: Number, required: true, min: 1 }, // Wajib <= (grandTotal - paidAmount)
  method: { type: String, enum: ['bank_transfer', 'cash', 'check', 'other'], default: 'bank_transfer' },
  bankAccountId: { type: ObjectId, ref: 'ChartOfAccount', required: true }, // Akun Kas/Bank di COA
  referenceNo: { type: String, default: '' }, // Nomor bukti transfer
  proofUrl: { type: String, default: null }, // Bukti transfer dari /core/upload
  notes: { type: String, default: '' },
  createdBy: { type: ObjectId, ref: 'User', required: true }
} // timestamps: true
```

### D. Koleksi `vendor_bills` (Hutang Usaha / AP — Supplier Barang & Subkontraktor Jasa Instalasi)

```javascript
{
  billNumber: { type: String, required: true, unique: true }, // ex: 'BILL/2026/12/001'
  billType: {
    type: String,
    enum: ['po_goods', 'subcon_service', 'general_vendor'],
    required: true,
    index: true
  },
  supplierId: { type: ObjectId, ref: 'Supplier', required: true, index: true }, // Termasuk vendor subkontraktor
  projectId: { type: ObjectId, ref: 'Project', default: null, index: true }, // Wajib diisi jika billType === 'subcon_service'
  purchaseOrderId: { type: ObjectId, ref: 'PurchaseOrder', default: null }, // Diisi jika billType === 'po_goods'
  supplierInvoiceNumber: { type: String, default: '' },
  subconSpkNumber: { type: String, default: '' }, // Khusus subkontraktor jasa instalasi
  billDate: { type: Date, default: Date.now },
  dueDate: { type: Date, required: true },
  items: [{
    description: { type: String, required: true },
    qty: { type: Number, required: true, min: 1 },
    unitCost: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 }
  }],
  subtotal: { type: Number, required: true, min: 0 },
  taxPercent: { type: Number, default: 0 }, // PPN Masukan (11% jika PKP)
  taxAmount: { type: Number, default: 0, min: 0 },
  pph23Percent: { type: Number, default: 0 }, // Umumnya 2% untuk billType === 'subcon_service'
  pph23Amount: { type: Number, default: 0, min: 0 },
  grandTotal: { type: Number, required: true, min: 0 },
  paidAmount: { type: Number, default: 0, min: 0 },
  status: {
    type: String,
    enum: ['draft', 'approved', 'partially_paid', 'paid', 'overdue', 'void'],
    default: 'draft',
    index: true
  },
  attachmentUrl: { type: String, default: null }, // Scan invoice vendor / BAST subkon
  notes: { type: String, default: '' },
  createdBy: { type: ObjectId, ref: 'User', required: true },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### E. Koleksi `cash_advances` (Kasbon Teknisi, PM, & Staff Proyek)

```javascript
{
  advanceNumber: { type: String, required: true, unique: true }, // ex: 'CA/2026/12/001'
  requesterId: { type: ObjectId, ref: 'User', required: true, index: true }, // Teknisi, PM, atau staff proyek
  requesterRole: { type: String, default: '' },
  projectId: { type: ObjectId, ref: 'Project', required: true, index: true },
  purpose: { type: String, required: true }, // ex: 'Biaya transport & akomodasi instalasi Gedung B'
  requestedAmount: { type: Number, required: true, min: 1 },
  approvedAmount: { type: Number, default: 0, min: 0 },
  settledAmount: { type: Number, default: 0, min: 0 }, // Total nota/struk yang sudah dipertanggungjawabkan
  returnedAmount: { type: Number, default: 0, min: 0 }, // Uang sisa kasbon yang dikembalikan ke perusahaan
  outstandingAmount: { type: Number, default: 0 }, // > 0 = sisa hutang karyawan (potong payroll); < 0 = over-spent (reimburse ke karyawan)
  requiresDirectorApproval: { type: Boolean, default: false }, // Otomatis true jika requestedAmount > 5000000
  status: {
    type: String,
    enum: ['pending_pm', 'pending_finance', 'pending_director', 'approved', 'disbursed', 'partially_settled', 'settled', 'rejected', 'deducted_payroll'],
    default: 'pending_pm',
    index: true
  },
  approvals: {
    pm: { by: { type: ObjectId, ref: 'User', default: null }, at: { type: Date, default: null }, note: { type: String, default: '' } },
    finance: { by: { type: ObjectId, ref: 'User', default: null }, at: { type: Date, default: null }, note: { type: String, default: '' } },
    director: { by: { type: ObjectId, ref: 'User', default: null }, at: { type: Date, default: null }, note: { type: String, default: '' } }
  },
  disbursedAt: { type: Date, default: null },
  bankAccountId: { type: ObjectId, ref: 'ChartOfAccount', default: null }, // Akun Kas/Bank pencairan
  settlementItems: [{
    category: { type: String, required: true }, // 'transport', 'lodging', 'meal', 'material_urgent', 'other'
    description: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    receiptUrl: { type: String, default: null }
  }],
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### F. Koleksi `expenses` (Reimburse & Biaya Operasional)

```javascript
{
  expenseNumber: { type: String, required: true, unique: true }, // ex: 'EXP/2026/12/001'
  requesterId: { type: ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: ObjectId, ref: 'Project', default: null, index: true }, // Opsional
  expenseAccountId: { type: ObjectId, ref: 'ChartOfAccount', required: true }, // Akun Beban di COA
  category: { type: String, default: 'operational' },
  expenseDate: { type: Date, default: Date.now },
  amount: { type: Number, required: true, min: 1 },
  description: { type: String, required: true },
  receiptUrl: { type: String, default: null },
  status: {
    type: String,
    enum: ['pending_pm', 'pending_finance', 'pending_director', 'approved', 'paid', 'rejected'],
    default: 'pending_finance',
    index: true
  },
  requiresDirectorApproval: { type: Boolean, default: false }, // true jika amount > 5000000
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### G. Koleksi `commission_configs` (Konfigurasi Persentase Komisi Fleksibel)

```javascript
{
  roleType: {
    type: String,
    enum: ['sales', 'director'],
    required: true,
    unique: true
  },
  ratePercent: { type: Number, required: true, min: 0, max: 100 }, // ex: Sales 10%, Director 5% (dapat diubah sewaktu-waktu)
  calculationBasis: { type: String, enum: ['gross_margin'], default: 'gross_margin' },
  minMarginPercent: { type: Number, default: 0, min: 0, max: 100 }, // Opsional: komisi hanya cair jika % margin proyek >= nilai ini
  isActive: { type: Boolean, default: true },
  updatedBy: { type: ObjectId, ref: 'User', default: null },
  notes: { type: String, default: '' }
} // timestamps: true
```

### H. Koleksi `project_commissions` (Perhitungan Komisi per Proyek)

```javascript
{
  commissionNumber: { type: String, required: true, unique: true }, // ex: 'COM/2026/12/001'
  projectId: { type: ObjectId, ref: 'Project', required: true, index: true },
  recipientId: { type: ObjectId, ref: 'User', required: true, index: true }, // Sales atau Director
  roleType: { type: String, enum: ['sales', 'director'], required: true },
  // Snapshot finansial saat dihitung (disembunyikan dari role 'sales')
  revenueExTax: { type: Number, required: true, default: 0 },
  totalCost: { type: Number, required: true, default: 0 }, // HPP Material + Subkon + Expense + Kasbon
  grossMarginAmount: { type: Number, required: true, default: 0 },
  appliedRatePercent: { type: Number, required: true, min: 0, max: 100 }, // Snapshot dari commission_configs (bisa di-override Director)
  commissionAmount: { type: Number, required: true, min: 0 }, // (appliedRatePercent / 100) * Math.max(0, grossMarginAmount)
  status: {
    type: String,
    enum: ['draft', 'approved', 'paid', 'included_in_payroll', 'cancelled'],
    default: 'draft',
    index: true
  },
  approvedBy: { type: ObjectId, ref: 'User', default: null },
  approvedAt: { type: Date, default: null },
  paidAt: { type: Date, default: null },
  bankAccountId: { type: ObjectId, ref: 'ChartOfAccount', default: null }, // Diisi jika dibayar langsung via Finance
  notes: { type: String, default: '' },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

---

## 3. Aturan Bisnis & RBAC Wajib

1. **Alur Approval Berjenjang Kasbon (`cash_advances`) & Reimburse (`expenses`):**
   * Saat pengajuan dibuat, jika nominal **`> 5.000.000`** (batas default dari konstanta konfigurasi), backend otomatis mengatur `requiresDirectorApproval = true`.
   * **Urutan Approval Kasbon:**
     * `pending_pm` (`pm` approve) $\rightarrow$ `pending_finance` (`finance` approve) $\rightarrow$ jika `requiresDirectorApproval: true`, lanjut ke `pending_director` (`director` approve) $\rightarrow$ `approved` $\rightarrow$ Finance mencairkan (`disbursed`).
     * Jika pembuat kasbon adalah **PM** itu sendiri, sistem dapat langsung melompat dari `pending_pm` ke `pending_finance`.
   * **Settlement Kasbon & Penanganan *Over-Spent*:**
     * `outstandingAmount = approvedAmount - settledAmount - returnedAmount`.
     * Jika `outstandingAmount > 0`: status menjadi `partially_settled` (jika nota baru masuk sebagian). Sisa yang masih belum lunas dapat dibaca oleh **HRIS / Payroll (Fase 5)** untuk pemotongan gaji otomatis (`deducted_payroll`).
     * Jika `outstandingAmount === 0`: status berubah menjadi `settled`.
     * Jika `outstandingAmount < 0` (*over-spent*, belanja riil lebih besar dari kasbon): status menjadi `settled`, dan selisih minus tersebut dicatat sebagai **hutang perusahaan ke karyawan** (Finance dapat membuatkan reimburse penggantian selisih).
2. **Validasi Anti-*Overpayment* (`POST /payments`):**
   * Backend wajib menolak pembayaran jika `amount > (grandTotal - paidAmount)` (`400 Bad Request`).
   * Saat pembayaran tersimpan (dalam Mongoose Transaction), perbarui `paidAmount` dan ubah status menjadi `partially_paid` (jika masih ada sisa) atau `paid` (jika lunas).
3. **Aturan Komisi Sales & Director (Berbasis *Gross Margin*):**
   * **Konfigurasi Fleksibel (`commission_configs`):** Hanya `director` dan `super_admin` (`finance:commission:config`) yang boleh mengubah `ratePercent` dan `minMarginPercent`. Perubahan konfigurasi **tidak** mengubah dokumen `project_commissions` yang sudah dihitung sebelumnya (*snapshot*).
   * **Syarat Trigger (`eligible`):** Backend memvalidasi bahwa proyek berstatus **`completed`** (BAST `signed`) **DAN** seluruh invoice proyek (non-void) sudah berstatus **`paid`** (lunas) sebelum menghitung komisi.
   * **Rumus Perhitungan:**

     $$
     \text{Gross Margin} = \text{Total Invoice (exclude PPN)} - (\text{HPP Material Inventory} + \text{HPP Jasa Subkon} + \text{Expenses \& Kasbon Settled Proyek})
     $$

     $$
     \text{Komisi} = \begin{cases} \frac{\text{appliedRatePercent}}{100} \times \text{Gross Margin}, & \text{jika } \text{Gross Margin} > 0 \text{ dan } \%\text{Margin} \ge \text{minMarginPercent} \\ 0, & \text{selain itu} \end{cases}
     $$
   * **Proteksi Data HPP untuk Sales:** Saat user dengan role `sales` membuka daftar komisi miliknya (`recipientId === req.user.id`), backend **wajib menyembunyikan** field `totalCost` dan `grossMarginAmount` (hanya mengembalikan `commissionNumber`, `projectId`, `commissionAmount`, dan `status`).
   * Komisi berstatus `approved` dapat dibayar langsung lewat Finance (`paid`) **atau** ditarik ke slip gaji di **HRIS / Payroll (Fase 5)** (`included_in_payroll`).
4. **Aturan Jurnal Otomatis (*Double-Entry*) & Reversal Entry (`void`):**
   * **Invoice Terbit (`sent`):** Debit *Piutang Usaha (AR)*; Kredit *Pendapatan Proyek* + *PPN Keluaran*.
   * **Pembayaran AR (`in_ar`):** Debit *Kas/Bank* (+ *PPh 23 Dibayar Dimuka* jika dipotong klien); Kredit *Piutang Usaha (AR)*.
   * **Vendor Bill (`approved`):**
     * Jika `billType === 'subcon_service'`: Debit *HPP Jasa Subkon Proyek* (+ *PPN Masukan*); Kredit *Hutang Usaha (AP)* (+ *Hutang PPh 23*).
     * Jika `billType === 'po_goods'`: Debit *Persediaan Barang*; Kredit *Hutang Usaha (AP)*.
   * **Pembayaran AP (`out_ap` — Supplier/Subkon):** Debit *Hutang Usaha (AP)*; Kredit *Kas/Bank*.
   * **HPP Material Inventory (`inventory_hpp` saat `stock_out_project` Fase 3):** Debit *HPP Material Proyek*; Kredit *Persediaan Barang*.
   * **Pencairan Kasbon (`disbursed`):** Debit *Uang Muka / Kasbon Karyawan*; Kredit *Kas/Bank*.
   * **Settlement Kasbon:** Debit *Beban/HPP Operasional Proyek* (+ *Kas/Bank* jika ada pengembalian sisa); Kredit *Uang Muka / Kasbon Karyawan* (+ *Hutang Reimburse Karyawan* jika *over-spent*).
   * **Pembayaran Komisi Langsung (`paid`):** Debit *Beban Komisi Proyek*; Kredit *Kas/Bank*.
   * **Pembatalan / Void (`void`):** Jurnal yang sudah `posted` **tidak boleh dihapus**. Saat dokumen (Invoice/Bill) di-`void`, backend otomatis membuat dokumen **jurnal pembalik (*reversal entry*)** dengan `referenceType: 'reversal'`, `reversedJournalId`, serta posisi Debit dan Kredit yang ditukar.
5. **Laporan Laba Rugi per Proyek (Project P&L) & Export PDF/Excel:**

   $$
   \text{Gross Profit} = \text{Total Invoice (exclude PPN)} - (\text{HPP Material Inventory} + \text{HPP Jasa Subkon} + \text{Expenses \& Kasbon Settled Proyek})
   $$
   * **Perbandingan Seluruh Proyek:** Mendukung query agregasi lintas proyek (filter `status`, rentang tanggal `startDate`–`endDate`, `clientId`, serta sorting berdasarkan `grossProfit` atau `marginPercent`).
   * **Export PDF (`pdfkit`):** Format laporan eksekutif siap presentasi ke `director` (logo NIRTARA, ringkasan KPI Revenue/Cost/Gross Profit/Margin %, tabel breakdown biaya).
   * **Export Excel (`exceljs`):** Format `.xlsx` dengan header rapi, format angka Rupiah, dan formula `SUM` untuk kebutuhan analisa lanjutan Finance.
6. **Isolasi Akses:**
   * Karyawan (`technician`, `pm`, staff proyek) **hanya** bisa melihat `cash_advances` dan `expenses` milik mereka sendiri (`requesterId === req.user.id`), kecuali `pm` dapat melihat/approve pengajuan anggota proyeknya.
   * `invoices`, `vendor_bills`, `chart_of_accounts`, `journal_entries`, dan `project-pnl` dilindungi ketat untuk `finance`, `director`, dan `super_admin`.

---

## 4. Daftar Endpoint API (`/api/v1/finance`)

| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` / `POST` / `PUT` | `/coa`, `/coa/:id` | `finance:coa:*` | CRUD Chart of Accounts (COA). |
| `GET` / `POST` | `/journals`, `/journals/:id` | `finance:ledger:*` | List & input Jurnal Umum manual (wajib balance Debit = Kredit). |
| `GET` / `POST` / `PUT` | `/invoices`, `/invoices/:id` | `finance:invoice:*` | CRUD Invoice AR (bisa generate dari `milestoneId` proyek). |
| `GET` | `/invoices/:id/pdf` | `finance:invoice:export` | Download/stream file PDF resmi Invoice. |
| `POST` | `/payments` | `finance:payment:create` | Catat pembayaran AR klien / AP supplier & subkon (anti *overpayment*) + auto jurnal (Transaction). |
| `GET` / `POST` / `PUT` | `/vendor-bills`, `/vendor-bills/:id` | `finance:bill:*` | CRUD Vendor Bill AP (`po_goods` maupun **`subcon_service`** dengan PPh 23). |
| `GET` / `POST` | `/cash-advances` | `finance:cash_advance:read`/`create` | List (self-service / all) & **form pengajuan kasbon Teknisi, PM, & staff proyek**. |
| `POST` | `/cash-advances/:id/approve` / `reject` | `finance:cash_advance:approve` | Approval berjenjang (`pm` $\rightarrow$ `finance` $\rightarrow$ `director` jika > Rp 5 jt). |
| `POST` | `/cash-advances/:id/disburse` | `finance:cash_advance:disburse` | Pencairan kasbon oleh Finance + auto jurnal. |
| `POST` | `/cash-advances/:id/settle` | `finance:cash_advance:create` | Input nota/struk pertanggungjawaban & pengembalian sisa kasbon (`partially_settled`/`settled`). |
| `GET` / `POST` | `/expenses`, `/expenses/:id` | `finance:expense:*` | CRUD pengajuan reimburse / biaya operasional. |
| `GET` / `PUT` | `/commissions/config` | `finance:commission:config` | Baca & ubah konfigurasi persentase komisi (`sales` & `director`) serta `minMarginPercent`. |
| `GET` | `/commissions` | `finance:commission:read` | List komisi (filter `recipientId === req.user.id` & strip HPP untuk role `sales`). |
| `POST` | `/commissions/calculate/:projectId` | `finance:commission:create` | Hitung komisi Sales & Director otomatis berdasarkan *Gross Margin* proyek (`completed` & invoice `paid`). |
| `POST` | `/commissions/:id/approve` / `pay` | `finance:commission:approve` | Approval & pembayaran langsung komisi + auto jurnal. |
| `GET` | `/reports/project-pnl` | `finance:report:read` | **Laporan perbandingan Laba Rugi seluruh proyek sekaligus** (filter `status`, tanggal, `search`, sort). |
| `GET` | `/reports/project-pnl/export` | `finance:report:export` | **Export perbandingan seluruh proyek** ke **PDF atau Excel** (`?format=pdf` / `?format=xlsx`). |
| `GET` | `/reports/project-pnl/:projectId` | `finance:report:read` | Laporan **Laba Rugi detail per Proyek** (Revenue vs HPP Material, Subkon, Kasbon, Expense). |
| `GET` | `/reports/project-pnl/:projectId/export` | `finance:report:export` | **Export detail Laba Rugi 1 proyek** ke **PDF atau Excel** (`?format=pdf` / `?format=xlsx`). |

---

## 5. Spesifikasi Frontend (Vuexy Vue.js)

Eksplorasi template Vuexy (`invoice`, `datatables`, `form-layouts`), lalu bangun halaman di `frontend/src/pages/finance/`:

1. **`coa/index.vue` & `journals/index.vue`** — Tree/tabel Chart of Accounts & daftar Jurnal Umum dengan validasi balance Debit/Kredit dan indikator *reversal entry*.
2. **`invoices/index.vue`, `create.vue`, & `[id].vue`** — Adaptasi template Invoice Vuexy dengan tombol tarik dari **Milestone Proyek**, catat pembayaran parsial, dan **Download PDF**.
3. **`vendor-bills/index.vue` & `create.vue`** — Form tagihan **PO Supplier** dan **Subkontraktor Jasa Instalasi** (`subcon_service` + nomor SPK + hitung otomatis PPh 23).
4. **`cash-advances/index.vue` & `create.vue`** — **Form pengajuan Kasbon** yang ramah HP untuk **Teknisi, PM, & staff proyek**, tracker status approval (`PM` $\rightarrow$ `Finance` $\rightarrow$ `Director`), form pencairan, dan form *settlement* upload nota.
5. **`commissions/index.vue` & `config.vue`** — Daftar komisi proyek (tombol **Hitung Komisi** pada proyek yang selesai & lunas), serta halaman **Konfigurasi Persentase Komisi** (`sales` & `director`, khusus `director`/`super_admin`).
6. **`expenses/index.vue` & `reports/project-pnl.vue`** — Reimburse karyawan & dashboard ringkasan **Laba Rugi per Proyek** (dengan **tabel perbandingan seluruh proyek**, filter status/tanggal, drawer detail breakdown biaya per proyek, serta tombol **Export PDF** & **Export Excel** baik untuk satuan maupun seluruh proyek).

---

## 6. Kriteria Selesai (Definition of Done)

* [ ] Seeder COA default (Kas/Bank, AR, AP, PPN Keluaran/Masukan, PPh 23 Dibayar Dimuka, Hutang PPh 23, Uang Muka Kasbon, Pendapatan Proyek, HPP Material, HPP Jasa Subkon, Beban Komisi Proyek) tersedia dan idempotent.
* [ ] Seeder `commission_configs` default (`sales` & `director`) tersedia dan dapat diubah secara dinamis lewat UI/API.
* [ ] Setiap jurnal otomatis & manual tervalidasi `totalDebit === totalCredit`, dan transaksi `void` menghasilkan **jurnal pembalik (*reversal entry*)**.
* [ ] `POST /payments` menolak *overpayment* dan menghasilkan jurnal otomatis untuk `in_ar` maupun `out_ap`.
* [ ] Vendor Bill bertipe `subcon_service` mendukung nomor SPK Subkon, PPh 23, dan otomatis masuk ke **Laba Rugi Proyek**.
* [ ] Form pengajuan Kasbon dapat diakses Teknisi, PM, & staff proyek, otomatis mewajibkan approval **Director** untuk nominal **> Rp 5.000.000**, menangani `partially_settled` & *over-spent*, serta menghitung `outstandingAmount` untuk integrasi Payroll Fase 5.
* [ ] Perhitungan komisi hanya berjalan jika proyek `completed` & seluruh invoice `paid`, menggunakan *snapshot* persentase dari `commission_configs`, dan menyembunyikan rincian HPP dari role `sales`.
* [ ] Laporan Laba Rugi per Proyek (`GET /reports/project-pnl/:projectId`), perbandingan seluruh proyek (`GET /reports/project-pnl`), serta **Export PDF/Excel** berjalan akurat.
* [ ] Invoice PDF, pembayaran parsial AR/AP, dan jurnal otomatis berjalan akurat dalam Mongoose Transaction.
