# Modul 00: Core Foundation & Auth (Fase 0)

Dokumen ini adalah spesifikasi fungsional dan teknis detail untuk **Fase 0** pada **NIRTARA Company Management (NCM)**. Semua modul divisi (CRM, Project, Inventory, Finance, HRIS) bergantung pada pondasi yang dibangun di fase ini.

> **Pengingat untuk AI Coding Agent:**
>
> * Backend **WAJIB JavaScript murni (`.js`)**, tanpa TypeScript.
> * Semua query baca pada koleksi dengan *soft delete* wajib menyertakan filter `{ isDeleted: false }`.
> * Gunakan format response standar dan middleware `requirePermission('module:resource:action')` sesuai `00_master_blueprint.md`.

---

## 1. Tujuan & Cakupan Modul

* **Autentikasi:** Login, Logout, Refresh Token (rotasi token), dan Get Profile (`/me`).
* **Manajemen User & Role (RBAC):** CRUD user, assignment role, manajemen role & matriks permission granular.
* **Document Number Generator:** Penomoran dokumen otomatis lintas divisi dengan format terstandar (contoh: `QUO/2026/12/001`, `INV/2026/12/001`, `PO/2026/12/001`, `BAST/2026/12/001`).
* **Audit Log:** Pencatatan otomatis untuk aksi kritis (`create`, `update`, `delete`, `approve`, `login`, `logout`).
* **Upload File Service:** Utilitas terpusat untuk unggah dokumen/foto (lampiran struk, PDF quotation, foto site visit, BAST) dengan validasi tipe & ukuran file.

---

## 2. Skema Database (MongoDB / Mongoose `.js`)

### A. Koleksi `users`

Menyimpan kredensial akun yang bisa login ke dashboard NCM.

```javascript
{
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  phone: { type: String, trim: true },
  avatarUrl: { type: String, default: null },
  roles: [{ type: ObjectId, ref: 'Role' }],
  employeeId: { type: ObjectId, ref: 'Employee', default: null }, // Diisi saat modul HRIS aktif
  isActive: { type: Boolean, default: true },
  lastLoginAt: { type: Date, default: null },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### B. Koleksi `roles`

Menyimpan daftar role standar dan daftar permission-nya.

```javascript
{
  code: { type: String, required: true, unique: true, lowercase: true, trim: true }, // ex: 'super_admin', 'pm'
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  permissions: [{ type: String, trim: true }], // ex: ['*'] atau ['crm:lead:read', 'crm:lead:create']
  isSystem: { type: Boolean, default: false }, // true untuk role bawaan seeder agar tidak terhapus
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null }
} // timestamps: true
```

### C. Koleksi `refresh_tokens`

Menyimpan hash refresh token aktif untuk mendukung mekanisme *logout* dan *revoke* sesi.

```javascript
{
  userId: { type: ObjectId, ref: 'User', required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  userAgent: { type: String, default: '' },
  ipAddress: { type: String, default: '' },
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } }, // TTL index otomatis hapus
  revokedAt: { type: Date, default: null }
} // timestamps: true
```

### D. Koleksi `document_counters`

Digunakan oleh `docNumberGenerator.js` untuk menghasilkan nomor urut dokumen yang *atomic* (bebas duplikasi saat diakses bersamaan).

```javascript
{
  module: { type: String, required: true }, // ex: 'crm', 'finance', 'inventory'
  prefix: { type: String, required: true }, // ex: 'QUO', 'INV', 'PO', 'DO', 'BAST', 'PRJ'
  year: { type: Number, required: true },
  month: { type: Number, required: true },
  lastSequence: { type: Number, default: 0 }
}
// Compound unique index: { prefix: 1, year: 1, month: 1 }
```

### E. Koleksi `audit_logs`

Menyimpan jejak aktivitas penting pengguna (tidak menggunakan *soft delete*).

```javascript
{
  userId: { type: ObjectId, ref: 'User', default: null },
  action: { type: String, required: true }, // 'LOGIN', 'CREATE', 'UPDATE', 'DELETE', 'APPROVE'
  module: { type: String, required: true }, // 'auth', 'core', 'crm', dll.
  entityType: { type: String, required: true }, // 'User', 'Role', 'Invoice', dll.
  entityId: { type: ObjectId, default: null },
  before: { type: Mixed, default: null },
  after: { type: Mixed, default: null },
  ipAddress: { type: String, default: '' },
  userAgent: { type: String, default: '' }
} // timestamps: true (cukup createdAt)
```

---

## 3. Aturan Bisnis & Utilitas Wajib

1. **Password & Token:**
   * Hash password menggunakan `bcryptjs` (minimal 10 salt rounds).
   * Access Token berlaku **15 menit** (`JWT_SECRET`).
   * Refresh Token berlaku **7 hari** (`JWT_REFRESH_SECRET`), disimpan dalam bentuk hash (SHA-256) di `refresh_tokens`.
   * Saat user di-nonaktifkan (`isActive: false`), tolak login dan cabut semua refresh token aktifnya.
2. **Document Number Generator (`src/utils/docNumberGenerator.js`):**
   * Gunakan `findOneAndUpdate` dengan `$inc: { lastSequence: 1 }` dan `{ new: true, upsert: true }` agar *atomic*.
   * Format default: `<PREFIX>/<YYYY>/<MM>/<SEQ_3_DIGIT>` (contoh: `INV/2026/12/001`).
3. **Upload File (`src/modules/core/upload.service.js`):**
   * Gunakan `multer` dengan penyimpanan lokal di folder `UPLOAD_DIR` (default: `./uploads/<modul>/<YYYY>/<MM>/`).
   * Batas ukuran default: **5 MB**.
   * Tipe file yang diizinkan: `.jpg`, `.jpeg`, `.png`, `.webp`, `.pdf`, `.xlsx`, `.docx`.
   * Nama file wajib di-rename menggunakan UUID/timestamp agar tidak terjadi *path traversal* atau tabrakan nama.
4. **Seeder Awal (`src/scripts/seedCore.js`):**
   * Membuat 8 role standar sesuai `00_master_blueprint.md` (`super_admin`, `director`, `sales`, `pm`, `technician`, `warehouse`, `finance`, `hr`).
   * Membuat 1 akun `super_admin` default (kredensial dibaca dari `.env` atau default development).
   * Idempotent: aman dijalankan berulang kali tanpa membuat data duplikat.

---

## 4. Daftar Endpoint API (`/api/v1/`)

### A. Auth (`/api/v1/auth`)

| Method | Endpoint | Auth / Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | Public | Login dengan email & password, return `accessToken`, `refreshToken`, dan profil user + `permissions`. |
| `POST` | `/auth/refresh` | Public | Tukar `refreshToken` valid dengan pasangan token baru (rotasi). |
| `POST` | `/auth/logout` | `verifyToken` | Revoke `refreshToken` saat ini. |
| `GET` | `/auth/me` | `verifyToken` | Ambil data profil user login beserta daftar role & flattened `permissions`. |
| `PATCH` | `/auth/change-password` | `verifyToken` | Ganti password sendiri (wajib verifikasi password lama). |

### B. Users (`/api/v1/core/users`)

| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/core/users` | `core:user:read` | List user (pagination, search nama/email, filter `role`, `isActive`). |
| `GET` | `/core/users/:id` | `core:user:read` | Detail 1 user. |
| `POST` | `/core/users` | `core:user:create` | Tambah user baru + assign roles. |
| `PUT` | `/core/users/:id` | `core:user:update` | Update profil, role, atau status aktif user. |
| `DELETE` | `/core/users/:id` | `core:user:delete` | *Soft delete* user (tidak boleh menghapus diri sendiri). |

### C. Roles (`/api/v1/core/roles`)

| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/core/roles` | `core:role:read` | List semua role. |
| `POST` | `/core/roles` | `core:role:create` | Buat role custom baru. |
| `PUT` | `/core/roles/:id` | `core:role:update` | Update nama, deskripsi, dan array `permissions`. |
| `DELETE` | `/core/roles/:id` | `core:role:delete` | *Soft delete* role (ditolak jika `isSystem: true`). |

### D. Audit Logs & Upload (`/api/v1/core`)

| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/core/audit-logs` | `core:audit:read` | List log aktivitas (filter `module`, `action`, `userId`, rentang tanggal). |
| `POST` | `/core/upload` | `verifyToken` | Upload single file (`multipart/form-data`), return `{ filename, url, size, mimeType }`. |

---

## 5. Spesifikasi Frontend (Vuexy Vue.js)

* **Axios Instance (`src/utils/api.js`):**
  * Otomatis menyisipkan header `Authorization: Bearer <accessToken>`.
  * Interceptor response `401`: otomatis memanggil `POST /auth/refresh` **sekali**, mengulang request awal jika sukses, atau mengarahkan ke `/login` jika gagal.
* **Pinia Auth Store (`src/stores/auth.js`):**
  * Menyimpan `user`, `accessToken`, `refreshToken`, dan `permissions`.
  * Getter/helper: `can(permission)` (return `true` jika `permissions` memuat `'*'` atau string permission yang diminta).
* **Route Guard (`src/router/index.js`):**
  * Redirect ke `/login` jika belum login.
  * Redirect ke `/not-authorized` jika `meta.permission` route tidak terpenuhi oleh `authStore.can(...)`.
* **Halaman Vuexy yang Dibangun di Fase 0:**
  1. `src/pages/login.vue` — Integrasi form login Vuexy ke `POST /auth/login`.
  2. `src/pages/core/users/index.vue` — Tabel manajemen user (VDataTable + filter + dialog tambah/edit).
  3. `src/pages/core/roles/index.vue` — Manajemen role & checkbox matriks permission per divisi.
  4. `src/pages/core/audit-logs/index.vue` — Tabel riwayat aktivitas sistem (read-only).
  5. `src/pages/account-settings.vue` — Update profil & ganti password user login.

---

## 6. Kriteria Selesai (Definition of Done)

* [ ] Backend Express `.js` terkoneksi ke MongoDB tanpa error dan tanpa file `.ts`.
* [ ] Seeder `seedCore.js` berhasil membuat 8 role standar dan 1 akun `super_admin`.
* [ ] Login, refresh token otomatis, logout, dan proteksi route RBAC berjalan di Vuexy.
* [ ] CRUD User, Role, tampilan Audit Log, dan endpoint Upload File berfungsi normal.
* [ ] `docNumberGenerator.js` lulus uji generate nomor urut berurutan tanpa duplikasi.
