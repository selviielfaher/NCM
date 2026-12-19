# Aturan Pengembangan Backend — NCM (Express.js & Mongoose)

Dokumen ini adalah panduan teknis wajib bagi AI coding agent (Claude Code / Google Antigravity IDE) saat menulis kode di folder `backend/`.

---

## 1. Aturan Bahasa & Runtime (Non-Negotiable)

* **JavaScript Murni (`.js`):** Dilarang keras menggunakan TypeScript (`.ts`), membuat `tsconfig.json`, atau menambahkan anotasi tipe TypeScript di dalam kode.
* **Module System:** Gunakan **CommonJS (`require` / `module.exports`)** secara konsisten di seluruh file backend (atau sesuaikan dengan `type` di `package.json`—default gunakan CommonJS).
* **Async/Await:** Gunakan `async/await` untuk seluruh operasi asynchronous (database, hashing, file I/O). Hindari *nested callback*.

---

## 2. Arsitektur Folder Per Modul

Setiap modul bisnis di `backend/src/modules/<nama_modul>/` wajib mengikuti pemisahan tanggung jawab **Route -> Controller -> Service -> Model**:

```text
backend/src/modules/<nama_modul>/
├── <entity>.model.js        # Skema Mongoose + index
├── <entity>.validation.js   # Skema validasi request (Joi / Zod)
├── <entity>.service.js      # Logika bisnis murni & query database
├── <entity>.controller.js   # Tangkap req, panggil service, kirim res standar
└── <modul>.routes.js        # Definisi endpoint, middleware auth, RBAC, & validasi
```

* **Controller** dilarang berisi query Mongoose langsung (`Model.find(...)`). Semua query wajib berada di **Service**.
* **Service** dilarang mengakses objek Express (`req`, `res`, `next`). Jika terjadi error bisnis (misal: data tidak ditemukan, stok kurang), lempar error kustom (`throw new ApiError(404, 'Data tidak ditemukan')`).

---

## 3. Standar Format Response & Error Handling

Selalu gunakan helper `src/utils/apiResponse.js` agar format JSON seragam di seluruh endpoint:

```javascript
// Sukses (Single Data / Action)
return res.status(200).json({
  success: true,
  message: 'Data berhasil diambil',
  data: result
});

// Sukses (List dengan Pagination)
return res.status(200).json({
  success: true,
  message: 'Daftar data berhasil diambil',
  data: items,
  meta: { page, limit, total }
});
```

* **Global Error Handler (`error.middleware.js`):** Semua error di controller diteruskan dengan `next(err)` atau dibungkus `asyncHandler`.
* **HTTP Status Code Standar:**
  * `200` OK, `201` Created
  * `400` Bad Request / Validasi gagal
  * `401` Unauthorized (token kosong/invalid/expired)
  * `403` Forbidden (tidak punya permission RBAC)
  * `404` Not Found
  * `409` Conflict (duplikat data unik, misal email atau nomor dokumen)
  * `500` Internal Server Error

---

## 4. Aturan Database (MongoDB & Mongoose)

1. **Timestamps & Soft Delete:**
   * Semua skema koleksi bisnis wajib mengaktifkan `{ timestamps: true }`.
   * Gunakan kolom `isDeleted: { type: Boolean, default: false }` dan `deletedAt: { type: Date, default: null }`.
   * **WAJIB:** Setiap query baca (`find`, `findOne`, `countDocuments`) wajib menyertakan filter `{ isDeleted: false }` (kecuali koleksi log seperti `audit_logs` dan `refresh_tokens`).
2. **Transaksi (Mongoose Sessions):**
   * Operasi yang mengubah **lebih dari 1 koleksi secara atomik** (contoh: *Stock Out* mengurangi saldo + update serial number + catat movement, atau *Payment* + update `paidAmount` di invoice) **wajib** dibungkus dalam `mongoose.startSession()` (`startTransaction`, `commitTransaction`, `abortTransaction`, `endSession`).
3. **Pagination, Search, & Sort Standar:**
   * Gunakan query param standar: `page` (default `1`), `limit` (default `20`, maks `100`), `search`, `sortBy` (default `createdAt`), `sortOrder` (`asc` / `desc`, default `desc`).
4. **Sanitasi Output:**
   * Field sensitif seperti `passwordHash` dan `tokenHash` wajib diberi `select: false` pada skema Mongoose dan tidak pernah dikembalikan ke response API.

---

## 5. Keamanan & RBAC

* **Route Guard:** Setiap endpoint non-publik wajib memakai `verifyToken` dan `requirePermission('module:resource:action')`.
* **Larangan Hardcode Role:** Dilarang menulis pengecekan seperti `if (req.user.role === 'admin')` di dalam controller atau service. Gunakan permission granular.
* **Validasi Input:** Semua `req.body`, `req.query`, dan `req.params` (termasuk format MongoDB `ObjectId`) wajib divalidasi sebelum masuk ke service.
* **Upload File:** Gunakan middleware `multer` dari `src/modules/core/upload.service.js` dengan batas ukuran (5 MB), whitelist ekstensi file, dan nama file acak (UUID) untuk mencegah *path traversal*.

---

## 6. Audit Log & Penomoran Dokumen

* Untuk setiap aksi kritis (`CREATE`, `UPDATE`, `DELETE`, `APPROVE`), panggil helper `auditLogService.record(...)` dari service/controller.
* Untuk dokumen bernomor (`QUO`, `PRJ`, `PO`, `DO`, `INV`, `BAST`), wajib gunakan `docNumberGenerator.generate(prefix, module)` agar nomor urut aman dari duplikasi saat diakses bersamaan.
