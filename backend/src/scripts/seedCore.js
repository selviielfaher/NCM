const bcrypt = require('bcryptjs')
const mongoose = require('mongoose')
const env = require('../config/env')
const { connectDB } = require('../config/db')
const Role = require('../modules/core/role.model')
const User = require('../modules/core/user.model')
const logger = require('../utils/logger')

const DEFAULT_ROLES = [
  {
    code: 'super_admin',
    name: 'Super Admin / IT',
    description: 'Akses penuh ke seluruh sistem, user, role, audit log, dan konfigurasi lintas divisi.',
    permissions: ['*'],
    isSystem: true,
  },
  {
    code: 'director',
    name: 'Direktur / Management',
    description: 'Akses baca & export seluruh 5 divisi, Executive Dashboard (BoD), serta approval strategis.',
    permissions: [
      'core:dashboard:executive',
      'core:user:read',
      'core:role:read',
      'core:audit:read',
      'core:delete_request:read', 'core:delete_request:approve',
      // CRM
      'crm:client:read', 'crm:client:read_all', 'crm:client:delete',
      'crm:lead:read', 'crm:lead:read_all', 'crm:lead:delete',
      'crm:quotation:read', 'crm:quotation:read_all', 'crm:quotation:approve', 'crm:quotation:export',
      'crm:marketing_tool:read', 'crm:marketing_tool:delete',
      // Project
      'project:project:read', 'project:project:read_all', 'project:project:read_financial', 'project:project:delete',
      'project:boq:read', 'project:boq:delete',
      'project:milestone:read', 'project:milestone:delete',
      'project:task:read', 'project:task:read_all', 'project:task:delete',
      'project:work_report:read', 'project:work_report:read_all', 'project:work_report:delete',
      'project:bast:read', 'project:bast:export',
      // Inventory
      'inventory:item:read', 'inventory:item:delete', 'inventory:cost:read',
      'inventory:warehouse:read',
      'inventory:serial:read', 'inventory:serial:export',
      'inventory:supplier:read',
      'inventory:po:read', 'inventory:po:approve', 'inventory:po:export',
      'inventory:movement:read',
      'inventory:rma:read',
      // Finance
      'finance:coa:read', 'finance:ledger:read',
      'finance:invoice:read', 'finance:invoice:export',
      'finance:bill:read',
      'finance:cash_advance:read', 'finance:cash_advance:approve',
      'finance:expense:read', 'finance:expense:approve',
      'finance:commission:config', 'finance:commission:read', 'finance:commission:approve',
      'finance:report:read', 'finance:report:export',
      'finance:budget:read', 'finance:budget:manage',
      'finance:petty_cash:read', 'finance:petty_cash:create',
      // HRIS
      'hris:employee:read', 'hris:employee:read_salary',
      'hris:attendance:read', 'hris:attendance:read_all',
      'hris:leave:read', 'hris:leave:approve',
      'hris:report:read', 'hris:report:read_all', 'hris:report:approve',
      'hris:kpi:read', 'hris:kpi:read_all', 'hris:kpi:create', 'hris:kpi:update', 'hris:kpi:delete',
      'hris:payroll:read', 'hris:payroll:approve',
    ],
    isSystem: true,
  },
  {
    code: 'manager',
    name: 'Manager Divisi',
    description: 'Manajer operasional divisi dengan hak kelola, hapus langsung, dan approval permintaan hapus dari staff.',
    permissions: [
      'core:user:read',
      'core:delete_request:read', 'core:delete_request:approve',
      'crm:client:read', 'crm:client:read_all', 'crm:client:create', 'crm:client:update', 'crm:client:delete',
      'crm:lead:read', 'crm:lead:read_all', 'crm:lead:create', 'crm:lead:update', 'crm:lead:delete', 'crm:lead:convert',
      'crm:quotation:read', 'crm:quotation:read_all', 'crm:quotation:create', 'crm:quotation:update', 'crm:quotation:approve', 'crm:quotation:export',
      'crm:marketing_tool:read', 'crm:marketing_tool:create', 'crm:marketing_tool:update', 'crm:marketing_tool:delete',
      'project:project:read', 'project:project:read_all', 'project:project:create', 'project:project:update', 'project:project:delete', 'project:project:read_financial',
      'project:boq:read', 'project:boq:create', 'project:boq:update', 'project:boq:delete',
      'project:milestone:read', 'project:milestone:create', 'project:milestone:update', 'project:milestone:delete',
      'project:task:read', 'project:task:read_all', 'project:task:create', 'project:task:update', 'project:task:delete',
      'project:work_report:read', 'project:work_report:read_all', 'project:work_report:approve', 'project:work_report:delete',
      'inventory:item:read', 'inventory:item:create', 'inventory:item:update', 'inventory:item:delete', 'inventory:cost:read',
      'inventory:warehouse:read', 'inventory:supplier:read', 'inventory:po:read', 'inventory:po:approve', 'inventory:movement:read', 'inventory:serial:read',
      'finance:cash_advance:read', 'finance:cash_advance:create', 'finance:cash_advance:approve',
      'finance:expense:read', 'finance:expense:create', 'finance:expense:approve',
      'finance:budget:read', 'finance:budget:manage',
      'finance:petty_cash:read', 'finance:petty_cash:create',
      'hris:attendance:read', 'hris:attendance:read_all', 'hris:attendance:create',
      'hris:leave:read', 'hris:leave:create', 'hris:leave:approve',
      'hris:report:read', 'hris:report:read_all', 'hris:report:create', 'hris:report:update', 'hris:report:approve',
      'hris:kpi:read', 'hris:kpi:read_all', 'hris:kpi:create', 'hris:kpi:update', 'hris:kpi:delete',
    ],
    isSystem: true,
  },
  {
    code: 'sales',
    name: 'Sales / Marketing',
    description: 'Kelola klien, leads/tender, quotation milik sendiri, baca katalog barang & Marketing Tools Library.',
    permissions: [
      'core:delete_request:read', 'core:delete_request:create',
      'crm:client:read', 'crm:client:create', 'crm:client:update',
      'crm:lead:read', 'crm:lead:create', 'crm:lead:update', 'crm:lead:convert',
      'crm:quotation:read', 'crm:quotation:create', 'crm:quotation:update', 'crm:quotation:export',
      'crm:marketing_tool:read',
      'inventory:item:read',
      'project:project:read',
      'finance:commission:read',
      'finance:cash_advance:read', 'finance:cash_advance:create',
      'finance:expense:read', 'finance:expense:create',
      'hris:attendance:read', 'hris:attendance:create',
      'hris:leave:read', 'hris:leave:create',
      'hris:report:read', 'hris:report:create', 'hris:report:update',
      'hris:kpi:read',
    ],
    isSystem: true,
  },
  {
    code: 'pm',
    name: 'Project Manager',
    description: 'Kelola proyek, BoQ, milestone, task, work report, BAST, dan approval kasbon/cuti tim proyek.',
    permissions: [
      'core:delete_request:read', 'core:delete_request:approve',
      'project:project:read', 'project:project:read_all', 'project:project:create', 'project:project:update', 'project:project:delete', 'project:project:read_financial',
      'project:boq:read', 'project:boq:create', 'project:boq:update', 'project:boq:delete',
      'project:milestone:read', 'project:milestone:create', 'project:milestone:update', 'project:milestone:delete',
      'project:task:read', 'project:task:read_all', 'project:task:create', 'project:task:update', 'project:task:delete',
      'project:work_report:read', 'project:work_report:read_all', 'project:work_report:create', 'project:work_report:update', 'project:work_report:approve', 'project:work_report:delete',
      'project:bast:read', 'project:bast:create', 'project:bast:update', 'project:bast:approve', 'project:bast:export',
      'inventory:item:read', 'inventory:movement:read', 'inventory:movement:create', 'inventory:serial:read',
      'finance:expense:read', 'finance:expense:create', 'finance:expense:approve',
      'finance:budget:read', 'finance:budget:manage',
      'finance:petty_cash:read', 'finance:petty_cash:create',
      'finance:cash_advance:read', 'finance:cash_advance:create', 'finance:cash_advance:approve',
      'hris:attendance:read', 'hris:attendance:create',
      'hris:leave:read', 'hris:leave:create', 'hris:leave:approve',
      'hris:report:read', 'hris:report:create', 'hris:report:update', 'hris:report:approve',
      'hris:kpi:read',
    ],
    isSystem: true,
  },
  {
    code: 'technician',
    name: 'Teknisi / Engineer',
    description: 'Kelola task & work report proyek yang ditugaskan, scan QR riwayat unit (tanpa harga modal), absensi site, cuti, dan kasbon pribadi.',
    permissions: [
      'core:delete_request:read', 'core:delete_request:create',
      'project:project:read',
      'project:boq:read',
      'project:milestone:read',
      'project:task:read', 'project:task:update',
      'project:work_report:read', 'project:work_report:create', 'project:work_report:update',
      'inventory:serial:read',
      'finance:cash_advance:read', 'finance:cash_advance:create',
      'finance:expense:read', 'finance:expense:create',
      'hris:attendance:read', 'hris:attendance:create',
      'hris:leave:read', 'hris:leave:create',
      'hris:report:read', 'hris:report:create', 'hris:report:update',
      'hris:kpi:read',
    ],
    isSystem: true,
  },
  {
    code: 'warehouse',
    name: 'Admin Gudang / Inventory',
    description: 'Kelola katalog barang, multi-gudang, PO, GRN, stock out ke proyek, serial number, RMA, dan cetak label QR.',
    permissions: [
      'core:delete_request:read', 'core:delete_request:create',
      'inventory:item:read', 'inventory:item:create', 'inventory:item:update',
      'inventory:cost:read',
      'inventory:warehouse:read', 'inventory:warehouse:create', 'inventory:warehouse:update',
      'inventory:serial:read', 'inventory:serial:export',
      'inventory:supplier:read', 'inventory:supplier:create', 'inventory:supplier:update',
      'inventory:po:read', 'inventory:po:create', 'inventory:po:update', 'inventory:po:export',
      'inventory:movement:read', 'inventory:movement:create', 'inventory:movement:adjust',
      'inventory:rma:read', 'inventory:rma:create', 'inventory:rma:update',
      'project:project:read', 'project:project:read_all', 'project:boq:read',
      'finance:cash_advance:read', 'finance:cash_advance:create',
      'finance:expense:read', 'finance:expense:create',
      'hris:attendance:read', 'hris:attendance:create',
      'hris:leave:read', 'hris:leave:create',
      'hris:report:read', 'hris:report:create', 'hris:report:update',
      'hris:kpi:read',
    ],
    isSystem: true,
  },
  {
    code: 'finance',
    name: 'Finance & Accounting',
    description: 'Kelola COA, jurnal, invoice AR, vendor bill AP/subkon, pembayaran, kasbon, reimburse, komisi, dan laporan Laba Rugi proyek.',
    permissions: [
      'core:delete_request:read', 'core:delete_request:create',
      'finance:coa:read', 'finance:coa:create', 'finance:coa:update',
      'finance:ledger:read', 'finance:ledger:create',
      'finance:invoice:read', 'finance:invoice:create', 'finance:invoice:update', 'finance:invoice:export',
      'finance:payment:create',
      'finance:bill:read', 'finance:bill:create', 'finance:bill:update',
      'finance:cash_advance:read', 'finance:cash_advance:create', 'finance:cash_advance:approve', 'finance:cash_advance:disburse',
      'finance:expense:read', 'finance:expense:create', 'finance:expense:update', 'finance:expense:approve',
      'finance:commission:read', 'finance:commission:create', 'finance:commission:approve',
      'finance:report:read', 'finance:report:export',
      'finance:budget:read', 'finance:budget:manage',
      'finance:petty_cash:read', 'finance:petty_cash:create',
      'crm:quotation:read', 'crm:quotation:read_all',
      'project:project:read', 'project:project:read_all', 'project:project:read_financial', 'project:milestone:read',
      'inventory:item:read', 'inventory:cost:read', 'inventory:po:read', 'inventory:movement:read',
      'hris:attendance:read', 'hris:attendance:create',
      'hris:leave:read', 'hris:leave:create',
      'hris:report:read', 'hris:report:create', 'hris:report:update',
      'hris:kpi:read',
    ],
    isSystem: true,
  },
  {
    code: 'hr',
    name: 'HR / Personalia',
    description: 'Kelola karyawan, absensi, cuti, work report, KPI, dan penggajian (Payroll) terintegrasi kasbon & komisi Finance.',
    permissions: [
      'core:delete_request:read', 'core:delete_request:create',
      'hris:employee:read', 'hris:employee:create', 'hris:employee:update', 'hris:employee:read_salary',
      'hris:attendance:read', 'hris:attendance:read_all', 'hris:attendance:create',
      'hris:leave:read', 'hris:leave:create', 'hris:leave:approve',
      'hris:report:read', 'hris:report:read_all', 'hris:report:create', 'hris:report:update', 'hris:report:approve',
      'hris:kpi:read', 'hris:kpi:read_all', 'hris:kpi:create', 'hris:kpi:update',
      'hris:payroll:read', 'hris:payroll:create', 'hris:payroll:update',
      'finance:cash_advance:read', 'finance:cash_advance:create',
      'finance:commission:read',
      'finance:expense:read', 'finance:expense:create',
    ],
    isSystem: true,
  },
]

const seedCore = async () => {
  await connectDB()

  // 1. Upsert 8 role standar secara idempotent
  let superAdminRole = null
  for (const roleData of DEFAULT_ROLES) {
    const role = await Role.findOneAndUpdate(
      { code: roleData.code },
      {
        $set: {
          name: roleData.name,
          description: roleData.description,
          permissions: roleData.permissions,
          isSystem: roleData.isSystem,
          isDeleted: false,
          deletedAt: null,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    )
    if (role.code === 'super_admin')
      superAdminRole = role
  }
  logger.info(`Seeder: ${DEFAULT_ROLES.length} role standar berhasil disinkronkan.`)

  // 2. Pastikan 1 akun super_admin default tersedia (idempotent)
  const adminEmail = env.superAdmin.email.toLowerCase()
  const existingAdmin = await User.findOne({ email: adminEmail, isDeleted: false })

  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(env.superAdmin.password, 10)
    await User.create({
      name: env.superAdmin.name,
      email: adminEmail,
      passwordHash,
      roles: [superAdminRole._id],
      isActive: true,
    })
    logger.info(`Seeder: Akun super_admin default dibuat (${adminEmail}).`)
  } else {
    const hasSuperAdminRole = existingAdmin.roles.some(
      roleId => roleId.toString() === superAdminRole._id.toString(),
    )
    if (!hasSuperAdminRole) {
      existingAdmin.roles.push(superAdminRole._id)
      await existingAdmin.save()
    }
    logger.info(`Seeder: Akun super_admin sudah ada (${adminEmail}), dilewati.`)
  }
}

if (require.main === module) {
  seedCore()
    .then(async () => {
      await mongoose.disconnect()
      process.exit(0)
    })
    .catch(async err => {
      logger.error('Seeder gagal:', err)
      await mongoose.disconnect()
      process.exit(1)
    })
}

module.exports = {
  seedCore,
  DEFAULT_ROLES,
}
