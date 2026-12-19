# Aturan Pengembangan Frontend — NCM (Vue 3 & Vuexy)

Dokumen ini adalah panduan teknis wajib bagi AI coding agent (Claude Code / Google Antigravity IDE) saat menulis kode di folder `frontend/`.

---

## 1. Aturan Wajib: Template-First Exploration (Non-Negotiable)

Sebelum membuat halaman, modal, tabel, grafik, atau komponen UI baru:

1. **WAJIB eksplorasi folder template Vuexy** terlebih dahulu:
   * `frontend/src/pages/` (contoh halaman siap pakai seperti User List, Roles, Invoice, Kanban, Calendar, Account Settings).
   * `frontend/src/views/` (komponen spesifik aplikasi bawaan Vuexy).
   * `frontend/src/@core/components/` (komponen inti seperti `AppTextField`, `AppSelect`, `TablePagination`, dll.).
2. **Adaptasi, bukan buat dari nol:** Gunakan layout, struktur `VCard`, `VDataTableServer`, `VDialog`, `VNavigationDrawer`, dan skema warna bawaan Vuexy agar tampilan seluruh 5 divisi konsisten.
3. **Icons:** Gunakan **Tabler Icons** (`tabler-...`) melalui komponen `<VIcon icon="tabler-..." />` sesuai standar Vuexy. Jangan menginstal library icon tambahan tanpa izin.

---

## 2. Arsitektur Folder Frontend

Mirroring struktur modul di backend agar mudah dinavigasi oleh AI coding agent maupun developer:

```text
frontend/src/
├── navigation/vertical/     # Definisi menu sidebar per divisi (terhubung ke RBAC)
├── pages/                   # File-based routing Vuexy (sesuai struktur modul)
│   ├── login.vue
│   ├── not-authorized.vue
│   ├── account-settings.vue
│   ├── core/                # Fase 0: users, roles, audit-logs
│   ├── crm/                 # Fase 1: clients, leads, quotations
│   ├── project/             # Fase 2: projects, milestones, tasks, bast
│   ├── inventory/           # Fase 3: items, warehouses, po, movements, serials
│   ├── finance/             # Fase 4: invoices, payments, cash-advances, expenses, coa
│   └── hris/                # Fase 5: employees, attendances, leaves, payrolls
├── services/                # API caller murni per modul (<modul>.service.js)
├── stores/                  # Pinia store per modul (<modul>.js)
├── utils/
│   ├── api.js               # Axios instance + interceptor JWT & Refresh Token
│   └── formatters.js        # Helper format Rupiah, tanggal (id-ID), status badge
└── components/              # Komponen reusable lintas modul NCM (jika belum ada di Vuexy)
```

---

## 3. Aturan API Calling & State Management

1. **Satu Axios Instance (`src/utils/api.js`):**
   * Semua request HTTP **wajib** melalui `src/utils/api.js` (dilarang memakai `fetch` atau `axios.get` langsung di dalam file `.vue`).
   * Base URL dibaca dari `import.meta.env.VITE_API_BASE_URL`.
   * Interceptor request otomatis menyisipkan `Authorization: Bearer <accessToken>`.
   * Interceptor response `401`: otomatis memanggil `POST /api/v1/auth/refresh` **maksimal 1 kali** untuk memperbarui token; jika gagal, bersihkan sesi dan redirect ke `/login`.
2. **Pemisahan Service & Store:**
   * `src/services/<modul>.service.js` hanya berisi pemanggilan endpoint API (contoh: `getUsers(params)`, `createUser(payload)`).
   * `src/stores/<modul>.js` (Pinia) mengelola state (`items`, `meta`, `loading`, `selectedItem`) dan memanggil service.
   * Komponen `.vue` memanggil action dari Pinia store atau service, dengan state `loading` untuk tombol submit dan tabel.

---

## 4. Aturan RBAC & Navigasi

1. **Route Guard:** Setiap route halaman bisnis wajib memiliki metadata `permission` (contoh: `meta: { permission: 'crm:lead:read' }`). Router guard akan mengarahkan ke `/not-authorized` jika `authStore.can(to.meta.permission)` bernilai `false`.
2. **Menu Sidebar Dinamis:** Item menu di `src/navigation/vertical/` wajib menyertakan properti permission yang sesuai agar user hanya melihat divisi/menu yang boleh diaksesnya.
3. **Proteksi Tombol Aksi:** Tombol `Tambah`, `Edit`, `Hapus`, `Approve`, dan `Export` wajib dibungkus `v-if="authStore.can('module:resource:action')"`.

---

## 5. Standar UI/UX, Form, & Tabel

* **Tabel Server-Side (`VDataTableServer`):** Untuk list data dari API, selalu hubungkan `page`, `itemsPerPage`, `sortBy`, dan `search` (dengan *debounce* 300–500ms) ke query param standar backend (`page`, `limit`, `search`, `sortBy`, `sortOrder`).
* **Bahasa UI:** Gunakan **Bahasa Indonesia** yang profesional dan ringkas untuk label, tombol, placeholder, dan pesan notifikasi (kecuali istilah teknis umum seperti *Dashboard*, *Invoice*, *PO*, *BAST*, *Leads*, *Pipeline*).
* **Feedback Aksi:**
  * Gunakan `VSnackbar` (toast) untuk notifikasi sukses atau pesan error dari API (`error.response?.data?.message`).
  * Wajib tampilkan dialog konfirmasi sebelum menjalankan aksi destruktif (`Hapus`, `Void`, `Reject`) atau aksi kritis (`Approve`, `Stock Out`).
* **Format Lokal Indonesia (`src/utils/formatters.js`):**
  * **Mata uang:** Rupiah (`Rp 1.500.000`).
  * **Tanggal:** Format `id-ID` (contoh: `19 Des 2026`).
* **Empty State & Loading:** Selalu sediakan indikator loading (`loading`) saat fetch data dan tampilan *empty state* yang jelas ketika data kosong.

---

## 6. Kebersihan Kode Vue 3

* Gunakan `<script setup>` (Composition API) secara konsisten.
* Hindari *hardcode* URL backend, warna hex acak, atau daftar permission di banyak tempat.
* Setelah selesai membuat/mengubah halaman, pastikan tidak ada error di console browser dan seluruh alur CRUD (Create, Read, Update, Delete) teruji terhadap API backend.
