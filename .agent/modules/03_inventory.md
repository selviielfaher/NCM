# Modul 03: Inventory Management (Fase 3)

Dokumen ini adalah spesifikasi fungsional dan teknis detail untuk **Fase 3: Inventory Management** pada **NIRTARA Company Management (NCM)**. Modul ini mengelola katalog perangkat & material, multi-gudang, pengadaan supplier (**Purchase Order** + **GRN**), pengeluaran barang berbasis **BoQ Proyek (Fase 2)**, perhitungan HPP dengan metode **Average Cost (Moving Average)**, serta **pelacakan Serial Number (SN) & riwayat lengkap per unit barang** (termasuk retur, RMA/penggantian unit rusak, dan **cetak label Barcode/QR**).

> **Pengingat untuk AI Coding Agent:**
>
> * Backend **WAJIB JavaScript murni (`.js`)**, tanpa TypeScript.
> * Semua operasi yang mengubah stok (`GRN`, `Stock Out`, `Return`, `Adjustment`, `Transfer`, `RMA Replacement`) **WAJIB** menggunakan **Mongoose Session/Transaction**.
> * **Proteksi Harga Modal:** Field `averageCost`, `unitCost`, `totalCost`, dan nominal harga di `purchase_orders` **WAJIB disembunyikan** dari user tanpa permission `inventory:cost:read`.
> * Pastikan seluruh permission baru (`inventory:cost:read`, `inventory:po:approve`, `inventory:po:export`, `inventory:serial:read`, `inventory:serial:export`, `inventory:movement:adjust`, `inventory:rma:*`) didaftarkan di **seeder role Fase 0**. Khusus role `technician`, berikan `inventory:serial:read` **tanpa** `inventory:cost:read` agar bisa scan QR riwayat/garansi unit di lapangan.
> * Frontend wajib mengikuti `.agent/02_frontend_rules.md` (**eksplorasi template Vuexy** terlebih dahulu).

---

## 1. Tujuan & Cakupan Modul

* **Katalog Barang & Multi-Gudang (`items`, `warehouses`, `stock_balances`):** Mendukung barang `serialized` (wajib Serial Number, ex: QR code reader, controller, terminal) dan `non_serialized` / `consumable` (ex: kabel, konektor).
* **Supplier & Purchase Order (`suppliers`, `purchase_orders`):**
  * Penomoran otomatis `PO/YYYY/MM/001`.
  * **Approval wajib `director`** sebelum PO berstatus `approved` dan dikirim ke supplier.
  * **Generate PDF otomatis** dokumen PO resmi NIRTARA.
* **Goods Receipt Note / GRN (`stock_movements` tipe `in_po`):** Penerimaan barang dari PO (mendukung parsial dengan validasi anti *over-receiving*), input Serial Number wajib untuk barang `serialized`, `supplierInvoiceNumber` opsional untuk rekonsiliasi Finance (AP), dan pembaruan otomatis **`averageCost` (Moving Average)**.
* **Stock Out ke Proyek (`DO/YYYY/MM/001`):** Pengeluaran barang terhubung langsung ke `projectId` dan **`project_boqs` (Fase 2)**—otomatis menambah `issuedQty` pada BoQ dan mencatat nilai HPP material proyek.
* **Stock Adjustment & Transfer Antar Gudang:** Penyesuaian saldo hasil *stock opname* (wajib alasan & permission `inventory:movement:adjust`) serta perpindahan stok antar gudang (`TRF/YYYY/MM/001`).
* **Retur, RMA & Riwayat Lengkap Unit (`item_serials.history[]`):** Melacak seluruh perjalanan setiap unit barang bernomor seri—mulai dari PO masuk, dikirim ke proyek A, diretur karena rusak/defective, proses RMA/garansi supplier, hingga tautan unit pengganti (`replacedBySerialId` / `replacesSerialId`).
* **Cetak Label Barcode/QR Unit:** Generate stiker label (PDF siap cetak A4 grid atau thermal label) berisi **QR Code / Barcode** (mengarah ke SN atau URL riwayat unit), nama barang, SKU, Serial Number, dan branding singkat **NIRTARA**, mendukung cetak **satuan** maupun **batch** (setelah GRN masuk).

---

## 2. Skema Database (MongoDB / Mongoose `.js`)

### A. Koleksi `items` (Katalog Barang)

```javascript
{
  sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
  name: { type: String, required: true, trim: true },
  category: { type: String, default: 'hardware', index: true }, // ex: 'reader', 'controller', 'sensor', 'cable', 'accessory'
  brand: { type: String, default: '' },
  model: { type: String, default: '' },
  itemType: { type: String, enum: ['serialized', 'consumable', 'service'], default: 'serialized' },
  unit: { type: String, default: 'unit' }, // 'unit', 'pcs', 'meter', 'roll', 'box', 'paket'
  recommendedPrice: { type: Number, default: 0, min: 0 }, // Harga jual rekomendasi untuk Sales (auto-fill editable di Quotation)
  averageCost: { type: Number, default: 0, min: 0 }, // SENSITIF (Moving Average Cost): strip jika tanpa inventory:cost:read
  defaultWarrantyMonths: { type: Number, default: 12 },
  minStock: { type: Number, default: 0 },
  description: { type: String, default: '' },
  isActive: { type: Boolean, default: true },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### B. Koleksi `warehouses` (Multi-Gudang)

```javascript
{
  code: { type: String, required: true, unique: true, uppercase: true }, // ex: 'WH-HQ', 'WH-SBY'
  name: { type: String, required: true, trim: true },
  address: { type: String, default: '' },
  picUserId: { type: ObjectId, ref: 'User', default: null },
  isPrimary: { type: Boolean, default: false },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### C. Koleksi `stock_balances` (Saldo Stok per Barang per Gudang)

```javascript
{
  itemId: { type: ObjectId, ref: 'Item', required: true, index: true },
  warehouseId: { type: ObjectId, ref: 'Warehouse', required: true, index: true },
  qtyOnHand: { type: Number, default: 0, min: 0 },
  qtyDefective: { type: Number, default: 0, min: 0 } // Stok rusak/retur menunggu RMA
} // timestamps: true
// Compound unique index: { itemId: 1, warehouseId: 1 }
```

### D. Koleksi `item_serials` (Pelacakan Serial Number & Riwayat Lengkap Barang)

Setiap unit `serialized` (misal: 1 unit *QR code reader*) memiliki 1 dokumen dengan array `history[]` yang tidak boleh dihapus (*append-only*) agar seluruh riwayat perpindahan, retur proyek, dan penggantian unit baru tercatat utuh.

```javascript
{
  itemId: { type: ObjectId, ref: 'Item', required: true, index: true },
  serialNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
  warehouseId: { type: ObjectId, ref: 'Warehouse', default: null },
  currentProjectId: { type: ObjectId, ref: 'Project', default: null, index: true },
  status: {
    type: String,
    enum: ['in_stock', 'issued_to_project', 'returned_good', 'defective', 'rma_in_progress', 'replaced', 'scrapped'],
    default: 'in_stock',
    index: true
  },
  // Tautan penggantian unit (misal unit A rusak di proyek, diganti unit B baru)
  replacesSerialId: { type: ObjectId, ref: 'ItemSerial', default: null },
  replacedBySerialId: { type: ObjectId, ref: 'ItemSerial', default: null },
  purchaseOrderId: { type: ObjectId, ref: 'PurchaseOrder', default: null },
  warrantyEndDate: { type: Date, default: null }, // Diisi saat grn_in atau diperbarui saat stock_out_project
  // Riwayat lengkap kronologis per unit barang (append-only)
  history: [{
    eventType: {
      type: String,
      enum: ['grn_in', 'stock_out_project', 'return_good', 'return_defective', 'rma_sent', 'rma_resolved', 'replacement_issued', 'transfer', 'adjustment'],
      required: true
    },
    eventDate: { type: Date, default: Date.now },
    referenceNumber: { type: String, default: '' }, // ex: 'PO/2026/12/001', 'DO/2026/12/003', 'RET/2026/12/001'
    projectId: { type: ObjectId, ref: 'Project', default: null },
    warehouseId: { type: ObjectId, ref: 'Warehouse', default: null },
    relatedSerialId: { type: ObjectId, ref: 'ItemSerial', default: null }, // Serial unit pengganti / yang digantikan
    notes: { type: String, default: '' },
    performedBy: { type: ObjectId, ref: 'User', required: true }
  }],
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### E. Koleksi `suppliers` & `purchase_orders`

```javascript
// suppliers
{
  code: { type: String, required: true, unique: true }, // ex: 'SUP/2026/001'
  name: { type: String, required: true, trim: true },
  contactPerson: { type: String, default: '' },
  phone: { type: String, default: '' },
  email: { type: String, lowercase: true, trim: true },
  address: { type: String, default: '' },
  npwp: { type: String, default: '' },
  paymentTermsDays: { type: Number, default: 30 }, // TOP (hari)
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true

// purchase_orders
{
  poNumber: { type: String, required: true, unique: true }, // ex: 'PO/2026/12/001'
  supplierId: { type: ObjectId, ref: 'Supplier', required: true, index: true },
  warehouseId: { type: ObjectId, ref: 'Warehouse', required: true }, // Gudang tujuan penerimaan
  orderDate: { type: Date, default: Date.now },
  expectedDate: { type: Date, default: null },
  status: {
    type: String,
    enum: ['draft', 'pending_approval', 'approved', 'rejected', 'partially_received', 'received', 'cancelled'],
    default: 'draft',
    index: true
  },
  items: [{
    itemId: { type: ObjectId, ref: 'Item', required: true },
    qtyOrdered: { type: Number, required: true, min: 1 },
    qtyReceived: { type: Number, default: 0, min: 0 },
    unitCost: { type: Number, required: true, min: 0 }, // SENSITIF
    lineTotal: { type: Number, required: true, min: 0 } // SENSITIF
  }],
  subtotal: { type: Number, default: 0 }, // SENSITIF
  taxPercent: { type: Number, default: 11 },
  taxAmount: { type: Number, default: 0 }, // SENSITIF
  grandTotal: { type: Number, default: 0 }, // SENSITIF
  approval: {
    requestedAt: { type: Date, default: null },
    reviewedBy: { type: ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    note: { type: String, default: '' }
  },
  notes: { type: String, default: '' },
  createdBy: { type: ObjectId, ref: 'User', required: true },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### F. Koleksi `stock_movements` (Log Pergerakan Stok / GRN / DO / Retur / Transfer / Adjustment)

```javascript
{
  movementNumber: { type: String, required: true, unique: true }, // 'GRN/...', 'DO/...', 'RET/...', 'ADJ/...', 'TRF/...'
  movementType: {
    type: String,
    enum: ['in_po', 'out_project', 'return_project_good', 'return_project_defective', 'adjustment', 'transfer'],
    required: true,
    index: true
  },
  movementDate: { type: Date, default: Date.now },
  warehouseId: { type: ObjectId, ref: 'Warehouse', required: true, index: true },
  toWarehouseId: { type: ObjectId, ref: 'Warehouse', default: null }, // Khusus movementType === 'transfer'
  projectId: { type: ObjectId, ref: 'Project', default: null, index: true },
  purchaseOrderId: { type: ObjectId, ref: 'PurchaseOrder', default: null },
  supplierInvoiceNumber: { type: String, default: '' }, // Opsional saat GRN untuk rekonsiliasi AP di Finance (Fase 4)
  items: [{
    itemId: { type: ObjectId, ref: 'Item', required: true },
    boqId: { type: ObjectId, ref: 'ProjectBoq', default: null }, // Tautan ke BoQ proyek (Fase 2)
    qty: { type: Number, required: true }, // Positif untuk masuk/keluar/transfer, boleh negatif/positif untuk adjustment
    unitCost: { type: Number, default: 0 }, // SENSITIF: snapshot averageCost saat transaksi (dasar HPP Finance)
    totalCost: { type: Number, default: 0 }, // SENSITIF: qty * unitCost
    serialNumbers: [{ type: String }] // Daftar SN yang bergerak (jika serialized)
  }],
  notes: { type: String, default: '' },
  createdBy: { type: ObjectId, ref: 'User', required: true }
} // timestamps: true
```

---

## 3. Aturan Bisnis & RBAC Wajib

1. **Proteksi Harga Modal (`inventory:cost:read`):**
   * Permission ini **hanya** diberikan kepada `warehouse`, `finance`, `director`, dan `super_admin`.
   * Jika user (misal `sales` atau `technician`) tidak memiliki `inventory:cost:read`, backend **WAJIB** menghapus field `averageCost`, `unitCost`, `totalCost`, `subtotal`, `taxAmount`, dan `grandTotal` dari response JSON.
2. **Alur Approval, Edit & PDF Purchase Order (PO):**
   * PO baru dimulai dari `draft` $\rightarrow$ diajukan (`pending_approval`) $\rightarrow$ wajib disetujui `director` (`inventory:po:approve`).
   * **Pembatasan Edit PO:** `PUT /purchase-orders/:id` **hanya diizinkan** selama status PO masih `draft` atau `rejected`. Setelah `approved`, harga dan item PO terkunci.
   * **Generate PDF PO (`GET /purchase-orders/:id/pdf`)** hanya aktif jika status PO sudah `approved` (atau `partially_received` / `received`).
3. **Perhitungan *Average Cost* (Moving Average) & Validasi GRN (`in_po`):**
   * **Anti Over-Receiving:** Backend wajib menolak GRN jika `qtyReceived + qtyMasuk > qtyOrdered` untuk item mana pun pada PO terkait (`400 Bad Request`).
   * **Update Status PO Otomatis:** Jika sebagian barang diterima, ubah status PO menjadi `partially_received`. Jika seluruh item terpenuhi (`qtyReceived === qtyOrdered`), ubah status PO menjadi `received`.
   * **Rumus *Moving Average Cost*** (di dalam Mongoose Transaction, dengan `totalQtyStokLama` adalah **total `qtyOnHand` akumulasi seluruh gudang** untuk `itemId` tersebut):

     $$
     \text{averageCost}_{\text{baru}} = \frac{(\text{totalQtyStokLama} \times \text{averageCost}_{\text{lama}}) + (\text{qtyMasuk} \times \text{unitCostPO})}{\text{totalQtyStokLama} + \text{qtyMasuk}}
     $$

     *(Jika `totalQtyStokLama + qtyMasuk === 0`, hindari pembagian dengan nol dan gunakan `unitCostPO`.)*
   * Jika barang bertipe `serialized`, jumlah `serialNumbers` yang diinput **wajib sama persis** dengan `qty` masuk dan belum pernah terdaftar di `item_serials`.
   * Simpan `supplierInvoiceNumber` (jika diisi) pada dokumen `stock_movements` untuk memudahkan rekonsiliasi Hutang Usaha (AP) pada Fase 4 (Finance).
4. **Stock Out ke Proyek (`out_project`) & Sinkronisasi BoQ:**
   * Wajib dalam Mongoose Transaction:
     * Validasi `stock_balances.qtyOnHand >= qty` (stok tidak boleh minus).
     * Kurangi `qtyOnHand`, ubah status `item_serials` menjadi `issued_to_project`, set `warrantyEndDate` (jika belum diisi, `now + item.defaultWarrantyMonths`), dan **tambahkan entri `stock_out_project` ke `item_serials.history[]`**.
     * Jika terkait `boqId`, otomatis `$inc: { issuedQty: qty }` pada koleksi `project_boqs` (Fase 2).
     * Simpan snapshot `unitCost = item.averageCost` pada `stock_movements` sebagai dasar **HPP Material Proyek** untuk Fase 4 (Finance).
5. **Stock Adjustment & Transfer Antar Gudang:**
   * **Adjustment (`adjustment`):** Wajib menggunakan permission khusus `inventory:movement:adjust` dan wajib menyertakan alasan pada `notes`. Saldo `qtyOnHand` akhir tidak boleh minus.
   * **Transfer (`transfer`):** Mengurangi `qtyOnHand` gudang asal (`warehouseId`) dan menambah `qtyOnHand` gudang tujuan (`toWarehouseId`) dalam satu Mongoose Transaction. Jika barang `serialized`, perbarui `item_serials.warehouseId` dan catat event `transfer` di `history[]`.
6. **Retur Barang dari Proyek & Penggantian Unit Rusak (RMA/Replacement):**
   * **Retur kondisi baik (`return_project_good`):** Tambah `qtyOnHand`, ubah status serial ke `in_stock`, tambahkan log `return_good` ke `history[]`, dan kurangi `issuedQty` pada BoQ terkait.
   * **Retur rusak + Ganti unit baru (`return_project_defective`):**
     * Unit lama (misal *QR code reader* rusak dari proyek): tambah `qtyDefective`, ubah status ke `defective`, catat `return_defective` di `history[]`.
     * Jika langsung diganti unit baru dari stok gudang: set `oldSerial.replacedBySerialId = newSerial._id` (`status: 'replaced'`), `newSerial.replacesSerialId = oldSerial._id` (`status: 'issued_to_project'`), dan catat `replacement_issued` pada **kedua** riwayat `history[]` serial tersebut!
7. **Cetak Label Barcode/QR (`pdfkit` + `qrcode` / `bwip-js`):**
   * Isi QR Code: mengarah ke URL internal aplikasi `<FRONTEND_URL>/inventory/serials/<SERIAL_NUMBER>` agar saat di-scan HP (oleh teknisi/gudang yang sudah login) langsung membuka **riwayat lengkap barang**.
   * Isi visual stiker: Label **NIRTARA**, nama barang singkat, `SKU`, `Serial Number`, dan gambar **QR Code / Barcode**.
   * Mendukung cetak **satuan** (1 unit) maupun **batch** (banyak SN sekaligus, misal semua unit dari 1 dokumen GRN/PO) dengan opsi ukuran kertas (`a4_grid` atau `thermal_50x30`).

---

## 4. Daftar Endpoint API (`/api/v1/inventory`)

| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` / `POST` / `PUT` / `DELETE` | `/items`, `/items/:id` | `inventory:item:*` | CRUD katalog barang (strip `averageCost` tanpa `inventory:cost:read`). |
| `GET` / `POST` / `PUT` | `/warehouses`, `/warehouses/:id` | `inventory:warehouse:*` | CRUD multi-gudang. |
| `GET` | `/stock-balances` | `inventory:item:read` | Saldo stok per barang & gudang + indikator *low stock*. |
| `GET` | `/serials` | `inventory:serial:read` | Pencarian unit berdasarkan Serial Number / status / proyek. |
| `GET` | `/serials/:serialNumber/history` | `inventory:serial:read` | **Riwayat lengkap (timeline)** satu unit barang dari PO masuk, proyek, retur, hingga unit pengganti. |
| `GET` | `/serials/:serialNumber/label-pdf` | `inventory:serial:export` | **Download/cetak stiker label QR/Barcode (PDF)** untuk 1 unit barang. |
| `POST` | `/serials/labels-batch-pdf` | `inventory:serial:export` | **Download/cetak stiker label QR/Barcode (PDF) batch** dari array `serialNumbers` (opsi format: `a4_grid` / `thermal_50x30`). |
| `POST` | `/serials/:id/replace` | `inventory:rma:create` | Tukar/ganti unit rusak di proyek dengan Serial Number baru dari stok gudang (Transaction). |
| `GET` / `POST` / `PUT` | `/suppliers`, `/suppliers/:id` | `inventory:supplier:*` | CRUD master supplier. |
| `GET` / `POST` / `PUT` | `/purchase-orders`, `/purchase-orders/:id` | `inventory:po:*` | CRUD Purchase Order (edit hanya saat status `draft`/`rejected`). |
| `POST` | `/purchase-orders/:id/submit` | `inventory:po:update` | Ajukan PO ke Director (`pending_approval`). |
| `POST` | `/purchase-orders/:id/approve` / `reject` | `inventory:po:approve` | Approval/penolakan PO oleh Director. |
| `GET` | `/purchase-orders/:id/pdf` | `inventory:po:export` | Download/stream file PDF resmi PO. |
| `POST` | `/movements/grn` | `inventory:movement:create` | Terima barang dari PO (validasi over-receiving, update status PO, hitung Moving Average Cost, input SN & `supplierInvoiceNumber`). |
| `POST` | `/movements/stock-out` | `inventory:movement:create` | Pengeluaran barang ke proyek (`DO/...`), sync `issuedQty` BoQ. |
| `POST` | `/movements/return` | `inventory:movement:create` | Retur barang baik atau rusak dari proyek (`RET/...`). |
| `POST` | `/movements/adjustment` | `inventory:movement:adjust` | Penyesuaian stok (*stock opname*), wajib isi `notes`. |
| `POST` | `/movements/transfer` | `inventory:movement:create` | Transfer stok antar gudang (`TRF/...`). |
| `GET` | `/movements` | `inventory:movement:read` | Riwayat seluruh transaksi pergerakan stok. |

---

## 5. Spesifikasi Frontend (Vuexy Vue.js)

Eksplorasi template Vuexy (`datatables`, `invoice`, `timeline`), lalu bangun halaman di `frontend/src/pages/inventory/`:

1. **`items/index.vue` & `warehouses/index.vue`** — Master barang (kolom `averageCost` hanya muncul jika `can('inventory:cost:read')`), stok per gudang, & indikator *low stock*.
2. **`purchase-orders/index.vue`, `create.vue`, & `[id].vue`** — Form & approval PO (adaptasi template Invoice Vuexy) + tombol **Download PDF** & **Proses GRN (Terima Barang)** + shortcut **Cetak Label QR Batch** setelah GRN selesai.
3. **`movements/index.vue`, `stock-out.vue`, `transfer.vue`, & `adjustment.vue`** — Form pengeluaran barang langsung memilih **Proyek & item BoQ**, transfer antar gudang, serta *stock adjustment* (dilindungi `can('inventory:movement:adjust')`).
4. **`serials/index.vue` & `[serialNumber].vue`** — Pencarian cepat Serial Number (misal scan *QR code reader*) yang menampilkan **Timeline Riwayat Lengkap** barang, status garansi, tautan proyek, tombol **Cetak Label QR/Barcode**, checkbox cetak batch di list view, dan tombol **Retur / Ganti Unit Baru (RMA)**.

---

## 6. Kriteria Selesai (Definition of Done)

* [ ] Harga modal (`averageCost` / `unitCost`) benar-benar hilang dari response API untuk user tanpa `inventory:cost:read`.
* [ ] PO melewati alur approval `director`, terkunci dari edit setelah `approved`, dan generate PDF PO berfungsi normal.
* [ ] GRN menolak *over-receiving*, memperbarui status PO otomatis (`partially_received`/`received`), dan menghitung ulang `averageCost` (akumulasi seluruh gudang) dalam Mongoose Transaction.
* [ ] Stock Out mengurangi stok gudang, mengubah status SN, mengisi `warrantyEndDate`, dan otomatis menambah `issuedQty` pada `project_boqs` Fase 2.
* [ ] Stock Adjustment (`inventory:movement:adjust`) dan Transfer antar gudang berjalan atomik dalam Mongoose Transaction.
* [ ] Retur barang rusak + penggantian unit baru mencatat tautan `replacesSerialId` / `replacedBySerialId` dan menampilkan **timeline riwayat lengkap** pada halaman detail Serial Number.
* [ ] Cetak label QR/Barcode (satuan maupun batch) menghasilkan PDF siap cetak (`a4_grid` / `thermal_50x30`) dan saat di-scan mengarah ke riwayat barang yang benar (termasuk bisa diakses role `technician` tanpa melihat harga beli).
