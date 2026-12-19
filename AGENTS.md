# NIRTARA Company Management (NCM) — Agent Rules

Proyek ini adalah monorepo **NIRTARA Company Management (NCM)** menggunakan stack **MEVN** (`backend/` Express.js + Mongoose, `frontend/` Vue 3 + Vuexy Template).

## Dokumen Referensi Wajib

Sebelum menulis atau mengubah kode, selalu baca dan patuhi:

1. **Arsitektur & Aturan Global:** [00_master_blueprint.md](.agent/00_master_blueprint.md)
2. **Aturan Backend:** [01_backend_rules.md](.agent/01_backend_rules.md)
3. **Aturan Frontend:** [02_frontend_rules.md](.agent/02_frontend_rules.md)
4. **Spesifikasi Modul Detail** (baca modul yang relevan dengan tugas):
   - Fase 0 (Core & Auth): [00_core_auth.md](.agent/modules/00_core_auth.md)
   - Fase 1 (CRM): [01_crm.md](.agent/modules/01_crm.md)
   - Fase 2 (Project Management): [02_project.md](.agent/modules/02_project.md)
   - Fase 3 (Inventory): [03_inventory.md](.agent/modules/03_inventory.md)
   - Fase 4 (Finance & Accounting): [04_finance.md](.agent/modules/04_finance.md)
   - Fase 5 (HRIS & Payroll): [05_hris.md](.agent/modules/05_hris.md)

## Aturan Non-Negotiable

- **Backend WAJIB JavaScript murni (`.js`)** dengan CommonJS (`require`/`module.exports`). Dilarang menggunakan TypeScript (`.ts`) atau `tsconfig.json`.
- **Soft Delete:** Semua query baca koleksi bisnis wajib menyertakan `{ isDeleted: false }`.
- **RBAC:** Semua endpoint terproteksi wajib menggunakan `verifyToken` dan `requirePermission('module:resource:action')`. Dilarang hardcode pengecekan nama role di controller/service.
- **Transaksi DB:** Operasi yang mengubah lebih dari 1 koleksi secara atomik wajib menggunakan Mongoose Session/Transaction.
- **Frontend Template-First:** Selalu eksplorasi `frontend/src/pages/`, `frontend/src/views/`, dan `frontend/src/@core/components/` untuk mengadaptasi komponen Vuexy yang sudah ada, menggunakan Pinia, Tabler Icons, dan Bahasa Indonesia untuk UI.
