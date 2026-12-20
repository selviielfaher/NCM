export default [
  {
    title: 'Dashboard Utama',
    to: { path: '/dashboard' },
    icon: { icon: 'tabler-dashboard' },
  },
  {
    title: 'Kalender & Meeting',
    to: { path: '/calendar' },
    icon: { icon: 'tabler-calendar-event' },
  },
  {
    title: 'Work Report',
    to: { path: '/hris/reports' },
    icon: { icon: 'tabler-clipboard-text' },
    permission: 'hris:report:read',
  },
  {
    title: 'Sales & Marketing',
    icon: { icon: 'tabler-briefcase' },
    children: [
      {
        title: 'Master Klien',
        to: { path: '/crm/clients' },
        icon: { icon: 'tabler-building' },
        permission: 'crm:client:read',
      },
      {
        title: 'Leads / Pipeline',
        to: { path: '/crm/leads' },
        icon: { icon: 'tabler-layout-kanban' },
        permission: 'crm:lead:read',
      },
      {
        title: 'Quotations',
        to: { path: '/crm/quotations' },
        icon: { icon: 'tabler-file-invoice' },
        permission: 'crm:quotation:read',
      },
      {
        title: 'Marketing Tools',
        to: { path: '/crm/marketing-tools' },
        icon: { icon: 'tabler-presentation' },
        permission: 'crm:marketing_tool:read',
      },
    ],
  },
  {
    title: 'Project Management',
    icon: { icon: 'tabler-folders' },
    children: [
      {
        title: 'Daftar Proyek',
        to: { path: '/project/projects' },
        icon: { icon: 'tabler-folder-bolt' },
        permission: 'project:project:read',
      },
      {
        title: 'Tugas Saya',
        to: { path: '/project/tasks/my-tasks' },
        icon: { icon: 'tabler-checklist' },
        permission: 'project:task:read',
      },
    ],
  },
  {
    title: 'Inventory',
    icon: { icon: 'tabler-building-warehouse' },
    children: [
      {
        title: 'Katalog Produk',
        to: { path: '/inventory/items' },
        icon: { icon: 'tabler-cpu' },
        permission: 'inventory:item:read',
      },
      {
        title: 'Gudang & Stok',
        to: { path: '/inventory/warehouses' },
        icon: { icon: 'tabler-packages' },
        permission: 'inventory:warehouse:read',
      },
      {
        title: 'Master Supplier',
        to: { path: '/inventory/suppliers' },
        icon: { icon: 'tabler-truck-delivery' },
        permission: 'inventory:supplier:read',
      },
      {
        title: 'Purchase Orders',
        to: { path: '/inventory/purchase-orders' },
        icon: { icon: 'tabler-shopping-cart' },
        permission: 'inventory:po:read',
      },
      {
        title: 'Pergerakan Stok',
        to: { path: '/inventory/movements' },
        icon: { icon: 'tabler-arrows-exchange' },
        permission: 'inventory:movement:read',
      },
      {
        title: 'Serial & Label QR',
        to: { path: '/inventory/serials' },
        icon: { icon: 'tabler-qrcode' },
        permission: 'inventory:serial:read',
      },
    ],
  },
  {
    title: 'Finance & Accounting',
    icon: { icon: 'tabler-report-money' },
    children: [
      {
        title: 'Tagihan & Kas',
        icon: { icon: 'tabler-cash' },
        children: [
          {
            title: 'Invoice (AR)',
            to: { path: '/finance/invoices' },
            icon: { icon: 'tabler-receipt-2' },
            permission: 'finance:invoice:read',
          },
          {
            title: 'Vendor Bill (AP)',
            to: { path: '/finance/vendor-bills' },
            icon: { icon: 'tabler-file-dollar' },
            permission: 'finance:bill:read',
          },
          {
            title: 'Kasbon / Advance',
            to: { path: '/finance/cash-advances' },
            icon: { icon: 'tabler-cash-banknote' },
            permission: 'finance:cash_advance:read',
          },
          {
            title: 'Reimburse & Expense',
            to: { path: '/finance/expenses' },
            icon: { icon: 'tabler-wallet' },
            permission: 'finance:expense:read',
          },
          {
            title: 'Petty Cash (Kas Kecil)',
            to: { path: '/finance/petty-cash' },
            icon: { icon: 'tabler-coin' },
            permission: 'finance:petty_cash:read',
          },
          {
            title: 'Payment Voucher',
            to: { path: '/finance/payment-vouchers' },
            icon: { icon: 'tabler-file-certificate' },
            permission: 'finance:ledger:read',
          },
        ],
      },
      {
        title: 'Anggaran & Komisi',
        icon: { icon: 'tabler-chart-pie' },
        children: [
          {
            title: 'Budgeting OpEx',
            to: { path: '/finance/budgets' },
            icon: { icon: 'tabler-chart-pie' },
            permission: 'finance:budget:read',
          },
          {
            title: 'Komisi Proyek',
            to: { path: '/finance/commissions' },
            icon: { icon: 'tabler-award' },
            permission: 'finance:commission:read',
          },
        ],
      },
      {
        title: 'Laporan Keuangan',
        icon: { icon: 'tabler-report-analytics' },
        children: [
          {
            title: 'Laba Rugi Proyek',
            to: { path: '/finance/reports/project-pnl' },
            icon: { icon: 'tabler-chart-bar' },
            permission: 'finance:report:read',
          },
          {
            title: 'Laba Rugi & Neraca',
            to: { path: '/finance/reports/company-statements' },
            icon: { icon: 'tabler-report-analytics' },
            permission: 'finance:report:read',
          },
          {
            title: 'Aging Piutang & Hutang',
            to: { path: '/finance/reports/aging' },
            icon: { icon: 'tabler-calendar-stats' },
            permission: 'finance:report:read',
          },
          {
            title: 'Laporan Arus Kas',
            to: { path: '/finance/reports/cash-flow' },
            icon: { icon: 'tabler-cash-register' },
            permission: 'finance:report:read',
          },
        ],
      },
      {
        title: 'Akuntansi & Ekuitas',
        icon: { icon: 'tabler-book-2' },
        children: [
          {
            title: 'Pemegang Saham',
            to: { path: '/finance/shareholders' },
            icon: { icon: 'tabler-users-plus' },
            permission: 'finance:report:read',
          },
          {
            title: 'Chart of Accounts',
            to: { path: '/finance/coa' },
            icon: { icon: 'tabler-list-tree' },
            permission: 'finance:coa:read',
          },
          {
            title: 'Jurnal Umum',
            to: { path: '/finance/journals' },
            icon: { icon: 'tabler-book-2' },
            permission: 'finance:ledger:read',
          },
          {
            title: 'Setor Pajak / PPN',
            to: { path: '/finance/tax-payments' },
            icon: { icon: 'tabler-receipt-tax' },
            permission: 'finance:ledger:read',
          },
          {
            title: 'Rekening & Transfer Bank',
            to: { path: '/finance/bank-accounts' },
            icon: { icon: 'tabler-building-bank' },
            permission: 'finance:ledger:read',
          },
          {
            title: 'Tutup Buku Bulanan',
            to: { path: '/finance/periods' },
            icon: { icon: 'tabler-lock-check' },
            permission: 'finance:ledger:read',
          },
          {
            title: 'Aset Tetap & Penyusutan',
            to: { path: '/finance/fixed-assets' },
            icon: { icon: 'tabler-device-laptop' },
            permission: 'finance:ledger:read',
          },
        ],
      },
    ],
  },
  {
    title: 'HRIS & Performance',
    icon: { icon: 'tabler-users-group' },
    children: [
      {
        title: 'Kehadiran & Cuti',
        icon: { icon: 'tabler-calendar-check' },
        children: [
          {
            title: 'Check-In / Out',
            to: { path: '/hris/attendances/clock' },
            icon: { icon: 'tabler-map-pin-check' },
            permission: 'hris:attendance:create',
          },
          {
            title: 'Riwayat Absensi',
            to: { path: '/hris/attendances' },
            icon: { icon: 'tabler-history' },
            permission: 'hris:attendance:read',
          },
          {
            title: 'Cuti & Izin',
            to: { path: '/hris/leaves' },
            icon: { icon: 'tabler-beach' },
            permission: 'hris:leave:read',
          },
        ],
      },
      {
        title: 'Kinerja (KPI)',
        icon: { icon: 'tabler-target-arrow' },
        children: [
          {
            title: 'KPI Tracking',
            to: { path: '/hris/kpi' },
            icon: { icon: 'tabler-list-check' },
            permission: 'hris:kpi:read',
          },
          {
            title: 'Dashboard KPI',
            to: { path: '/hris/kpi/dashboard' },
            icon: { icon: 'tabler-chart-dots' },
            permission: 'hris:kpi:read_all',
          },
        ],
      },
      {
        title: 'Karyawan & Payroll',
        icon: { icon: 'tabler-cash-banknote' },
        children: [
          {
            title: 'Master Karyawan',
            to: { path: '/hris/employees' },
            icon: { icon: 'tabler-id-badge-2' },
            permission: 'hris:employee:read',
          },
          {
            title: 'Penggajian (Payroll)',
            to: { path: '/hris/payrolls' },
            icon: { icon: 'tabler-receipt-2' },
            permission: 'hris:payroll:read',
          },
          {
            title: 'Pengaturan BPJS',
            to: { path: '/hris/bpjs-config' },
            icon: { icon: 'tabler-heart-handshake' },
            permission: 'hris:payroll:read',
          },
          {
            title: 'Slip Gaji Saya',
            to: { path: '/hris/my-payslips' },
            icon: { icon: 'tabler-file-certificate' },
            permission: 'hris:attendance:create',
          },
        ],
      },
    ],
  },
  {
    title: 'Administrasi Sistem',
    icon: { icon: 'tabler-settings' },
    children: [
      {
        title: 'Manajemen Pengguna',
        to: { path: '/core/users' },
        icon: { icon: 'tabler-users' },
        permission: 'core:user:read',
      },
      {
        title: 'Role & Permission',
        to: { path: '/core/roles' },
        icon: { icon: 'tabler-shield-lock' },
        permission: 'core:role:read',
      },
      {
        title: 'Permintaan Hapus',
        to: { path: '/core/delete-requests' },
        icon: { icon: 'tabler-trash-off' },
        permission: 'core:delete_request:read',
      },
      {
        title: 'Audit Log',
        to: { path: '/core/audit-logs' },
        icon: { icon: 'tabler-history' },
        permission: 'core:audit:read',
      },
    ],
  },
  {
    title: 'Profil Saya',
    to: { path: '/profile' },
    icon: { icon: 'tabler-user-circle' },
  },
  {
    title: 'Pengaturan Akun',
    to: { path: '/account-settings' },
    icon: { icon: 'tabler-user-cog' },
  },
]
