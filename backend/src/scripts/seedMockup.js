const bcrypt = require('bcryptjs')
const mongoose = require('mongoose')
const { connectDB } = require('../config/db')
const logger = require('../utils/logger')

// Models
const Role = require('../modules/core/role.model')
const User = require('../modules/core/user.model')
const Client = require('../modules/crm/client.model')
const Lead = require('../modules/crm/lead.model')
const Quotation = require('../modules/crm/quotation.model')
const MarketingMaterial = require('../modules/crm/marketingMaterial.model')
const Project = require('../modules/project/project.model')
const ProjectBoq = require('../modules/project/projectBoq.model')
const Milestone = require('../modules/project/milestone.model')
const Task = require('../modules/project/task.model')
const WorkReport = require('../modules/project/workReport.model')
const BastDocument = require('../modules/project/bastDocument.model')
const Warehouse = require('../modules/inventory/warehouse.model')
const Supplier = require('../modules/inventory/supplier.model')
const Item = require('../modules/inventory/item.model')
const StockBalance = require('../modules/inventory/stockBalance.model')
const ItemSerial = require('../modules/inventory/itemSerial.model')
const PurchaseOrder = require('../modules/inventory/purchaseOrder.model')
const StockMovement = require('../modules/inventory/stockMovement.model')
const ChartOfAccount = require('../modules/finance/chartOfAccount.model')
const JournalEntry = require('../modules/finance/journalEntry.model')
const Invoice = require('../modules/finance/invoice.model')
const Payment = require('../modules/finance/payment.model')
const VendorBill = require('../modules/finance/vendorBill.model')
const CashAdvance = require('../modules/finance/cashAdvance.model')
const Expense = require('../modules/finance/expense.model')
const ProjectCommission = require('../modules/finance/projectCommission.model')
const Employee = require('../modules/hris/employee.model')
const Attendance = require('../modules/hris/attendance.model')
const LeaveRequest = require('../modules/hris/leaveRequest.model')
const EmployeeReport = require('../modules/hris/employeeReport.model')
const KpiMetric = require('../modules/hris/kpiMetric.model')

const getTodayWibDate = () => {
  const now = new Date()
  const wibOffsetMs = 7 * 60 * 60 * 1000
  const wibNow = new Date(now.getTime() + wibOffsetMs)
  return new Date(Date.UTC(wibNow.getUTCFullYear(), wibNow.getUTCMonth(), wibNow.getUTCDate()) - wibOffsetMs)
}

async function upsertUser({ email, name, phone, roleCode, passwordHash }) {
  let user = await User.findOne({ email })
  if (user) return user
  const role = await Role.findOne({ code: roleCode, isDeleted: false }).lean()
  user = await User.create({
    name,
    email,
    phone,
    passwordHash,
    roles: role ? [role._id] : [],
    isActive: true,
  })
  return user
}

async function upsertEmployee({ userId, employeeNumber, fullName, department, position, baseSalary, fixedAllowance, siteAllowancePerDay, bankName, bankAccountNumber }) {
  const emp = await Employee.findOneAndUpdate(
    { userId },
    {
      $setOnInsert: {
        userId,
        employeeNumber,
        fullName,
        department,
        position,
        employmentType: 'permanent',
        joinDate: new Date('2024-06-01'),
        status: 'active',
        baseSalary,
        fixedAllowance,
        siteAllowancePerDay,
        bankName,
        bankAccountNumber,
        bankAccountHolder: fullName,
        ptkpStatus: 'TK/0',
        leaveBalance: 12,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )
  await User.updateOne({ _id: userId }, { $set: { employeeId: emp._id } })
  return emp
}

async function seedMockup() {
  await connectDB()
  const now = new Date()
  const period = now.toISOString().slice(0, 7)
  const todayWib = getTodayWibDate()

  // 1. Users & Employees
  const admin = await User.findOne({ email: 'admin@nirtara.co.id' })
  if (!admin) throw new Error('Jalankan seedCore.js terlebih dahulu!')
  const demoHash = await bcrypt.hash('Demo123!', 10)

  const salesUser = await upsertUser({ email: 'sales@nirtara.co.id', name: 'Raka Pratama', phone: '08123456001', roleCode: 'sales', passwordHash: demoHash })
  const pmUser = await upsertUser({ email: 'pm@nirtara.co.id', name: 'Dina Wulandari', phone: '08123456002', roleCode: 'pm', passwordHash: demoHash })
  const techUser = await upsertUser({ email: 'teknisi@nirtara.co.id', name: 'Budi Santoso', phone: '08123456003', roleCode: 'technician', passwordHash: demoHash })
  const whUser = await upsertUser({ email: 'gudang@nirtara.co.id', name: 'Hendra Wijaya', phone: '08123456004', roleCode: 'warehouse', passwordHash: demoHash })
  const finUser = await upsertUser({ email: 'finance@nirtara.co.id', name: 'Siti Rahmawati', phone: '08123456005', roleCode: 'finance', passwordHash: demoHash })

  const empAdmin = await upsertEmployee({ userId: admin._id, employeeNumber: 'EMP/2026/001', fullName: admin.name, department: 'management', position: 'Managing Director', baseSalary: 25000000, fixedAllowance: 5000000, siteAllowancePerDay: 300000, bankName: 'BCA', bankAccountNumber: '8801000001' })
  const empSales = await upsertEmployee({ userId: salesUser._id, employeeNumber: 'EMP/2026/002', fullName: 'Raka Pratama', department: 'sales', position: 'Senior Sales Executive', baseSalary: 8500000, fixedAllowance: 1500000, siteAllowancePerDay: 150000, bankName: 'BCA', bankAccountNumber: '8801000002' })
  const empPm = await upsertEmployee({ userId: pmUser._id, employeeNumber: 'EMP/2026/003', fullName: 'Dina Wulandari', department: 'project', position: 'Project Manager', baseSalary: 12000000, fixedAllowance: 2000000, siteAllowancePerDay: 200000, bankName: 'Mandiri', bankAccountNumber: '1300000003' })
  const empTech = await upsertEmployee({ userId: techUser._id, employeeNumber: 'EMP/2026/004', fullName: 'Budi Santoso', department: 'engineering', position: 'Field System Engineer', baseSalary: 7500000, fixedAllowance: 1000000, siteAllowancePerDay: 200000, bankName: 'BRI', bankAccountNumber: '0021000004' })
  const empWh = await upsertEmployee({ userId: whUser._id, employeeNumber: 'EMP/2026/005', fullName: 'Hendra Wijaya', department: 'warehouse', position: 'Warehouse Coordinator', baseSalary: 6500000, fixedAllowance: 800000, siteAllowancePerDay: 100000, bankName: 'BCA', bankAccountNumber: '8801000005' })
  const empFin = await upsertEmployee({ userId: finUser._id, employeeNumber: 'EMP/2026/006', fullName: 'Siti Rahmawati', department: 'finance', position: 'Finance & Accounting Lead', baseSalary: 10500000, fixedAllowance: 1500000, siteAllowancePerDay: 100000, bankName: 'Mandiri', bankAccountNumber: '1300000006' })

  // 2. CRM: Clients, Leads, Quotations, Marketing Tools
  const clientSpecs = [
    { code: 'CLN/2026/001', companyName: 'RS Medika Utama Jakarta', industry: 'Healthcare', city: 'Jakarta Selatan', address: 'Jl. HR Rasuna Said Kav. 12, Jakarta', contacts: [{ name: 'dr. Arif Nugroho', position: 'Kepala IT', phone: '0811888001', email: 'arif@rsmedika.co.id', isPrimary: true }] },
    { code: 'CLN/2026/002', companyName: 'PT Kawasan Industri Cikarang', industry: 'Manufaktur & Kawasan', city: 'Bekasi', address: 'Jl. Jababeka Raya Blok C-5, Cikarang', contacts: [{ name: 'Ir. Bambang Sutrisno', position: 'Facility Manager', phone: '0811888002', email: 'bambang@kic.co.id', isPrimary: true }] },
    { code: 'CLN/2026/003', companyName: 'Hotel Grand Sentosa Bali', industry: 'Hospitality', city: 'Badung, Bali', address: 'Jl. Sunset Road No. 88, Seminyak', contacts: [{ name: 'Ni Luh Putu Sari', position: 'Chief Engineer', phone: '0811888003', email: 'sari@grandsentosa.com', isPrimary: true }] },
    { code: 'CLN/2026/004', companyName: 'PT Bank Nusantara Tbk', industry: 'Perbankan', city: 'Jakarta Pusat', address: 'Jl. Jend. Sudirman Kav. 45, Jakarta', contacts: [{ name: 'Yusuf Hakim', position: 'VP Procurement', phone: '0811888004', email: 'yusuf@banknusantara.co.id', isPrimary: true }] },
  ]
  const clients = []
  for (const c of clientSpecs) {
    const doc = await Client.findOneAndUpdate(
      { code: c.code },
      { $setOnInsert: { ...c, normalizedCompanyName: c.companyName.toLowerCase(), ownerId: salesUser._id, createdBy: salesUser._id } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    )
    clients.push(doc)
  }

  const leadSpecs = [
    { leadNumber: 'LD/2026/11/001', title: 'Instalasi Access Control & CCTV RS Medika', clientId: clients[0]._id, stage: 'won', estimatedValue: 320000000, source: 'referral' },
    { leadNumber: 'LD/2026/12/002', title: 'Sistem Parkir Barrier Gate Cikarang', clientId: clients[1]._id, stage: 'won', estimatedValue: 480000000, source: 'website' },
    { leadNumber: 'LD/2026/12/003', title: 'Upgrade Smart Door Lock 120 Kamar Hotel', clientId: clients[2]._id, stage: 'won', estimatedValue: 210000000, source: 'cold_call' },
    { leadNumber: 'LD/2026/12/004', title: 'Pengadaan Face Recognition 15 Cabang Bank', clientId: clients[3]._id, stage: 'negotiation', estimatedValue: 650000000, source: 'tender' },
    { leadNumber: 'LD/2026/12/005', title: 'Integrasi Turnstile Lobby Tower B', clientId: clients[1]._id, stage: 'proposal_sent', estimatedValue: 290000000, source: 'repeat_order' },
    { leadNumber: 'LD/2026/12/006', title: 'CCTV AI Perimeter Gedung Baru', clientId: clients[0]._id, stage: 'site_survey', estimatedValue: 185000000, source: 'repeat_order' },
    { leadNumber: 'LD/2026/12/007', title: 'Maintenance Kontrak Access Control 2027', clientId: clients[3]._id, stage: 'contacted', estimatedValue: 140000000, source: 'cold_call' },
  ]
  const leads = []
  for (const l of leadSpecs) {
    const doc = await Lead.findOneAndUpdate(
      { leadNumber: l.leadNumber },
      { $setOnInsert: { ...l, ownerId: salesUser._id, createdBy: salesUser._id } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    )
    leads.push(doc)
  }

  await Quotation.findOneAndUpdate(
    { quotationNumber: 'QT/2026/12/001' },
    {
      $setOnInsert: {
        quotationNumber: 'QT/2026/12/001',
        baseQuotationNumber: 'QT/2026/12/001',
        revisionNumber: 0,
        isLatestRevision: true,
        leadId: leads[3]._id,
        clientId: clients[3]._id,
        ownerId: salesUser._id,
        subject: 'Penawaran Face Recognition Terminal & Instalasi 15 Cabang',
        attentionTo: 'Yusuf Hakim',
        projectLocation: 'Jakarta Pusat',
        documentCity: 'Cibinong',
        paymentTerms: '50% Down Payment,\n40% Material Onsite,\n10% Testing Commissioning',
        validUntil: new Date(Date.now() + 14 * 86400000),
        items: [
          { itemType: 'product', sku: 'FRT-PRO-01', name: 'Face Recognition Terminal Pro', description: 'Dual Lens IR + RFID', qty: 30, unit: 'unit', unitPrice: 12500000, discountPercent: 5, lineTotal: 356250000 },
          { itemType: 'service', sku: 'SVC-INST-15', name: 'Jasa Instalasi & Konfigurasi 15 Cabang', description: 'Termasuk training admin', qty: 15, unit: 'cabang', unitPrice: 15000000, discountPercent: 0, lineTotal: 225000000 },
        ],
        subtotal: 581250000,
        discountAmount: 0,
        isTaxInclusive: false,
        taxPercent: 11,
        taxAmount: 63937500,
        grandTotal: 645187500,
        status: 'pending_approval',
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  await MarketingMaterial.findOneAndUpdate(
    { title: 'Company Profile PT NIRTARA 2026' },
    {
      $setOnInsert: {
        title: 'Company Profile PT NIRTARA 2026',
        category: 'company_profile',
        description: 'Profil perusahaan lengkap beserta portofolio instalasi ELV, Security & Access Control.',
        fileUrl: '/uploads/crm/company-profile-nirtara-2026.pdf',
        fileType: 'application/pdf',
        fileSize: 2450000,
        tags: ['profile', '2026', 'official'],
        uploadedBy: salesUser._id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  // 3. Inventory: Warehouses, Suppliers, Items, Stock Balances, Serials, POs
  const whJkt = await Warehouse.findOneAndUpdate(
    { code: 'WH-JKT' },
    { $setOnInsert: { code: 'WH-JKT', name: 'Gudang Pusat Jakarta', address: 'Kawasan Pergudangan Bizpark Cakung, Jakarta Timur', picId: whUser._id } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )
  await Warehouse.findOneAndUpdate(
    { code: 'WH-SBY' },
    { $setOnInsert: { code: 'WH-SBY', name: 'Gudang Cabang Surabaya', address: 'Rungkut Industri III No. 18, Surabaya', picId: whUser._id } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  const supHik = await Supplier.findOneAndUpdate(
    { code: 'SUP/2026/001' },
    { $setOnInsert: { code: 'SUP/2026/001', name: 'PT Hikvision Distribusi Indonesia', contactName: 'Kevin Tan', phone: '021-5550101', email: 'sales@hikdist.co.id', address: 'Mangga Dua Square, Jakarta', createdBy: whUser._id } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )
  const supSubcon = await Supplier.findOneAndUpdate(
    { code: 'SUP/2026/002' },
    { $setOnInsert: { code: 'SUP/2026/002', name: 'CV Karya Subkon Elektrikal', contactName: 'Agus Setiawan', phone: '0813999002', email: 'agus@karyasubkon.co.id', address: 'Bekasi Barat', createdBy: whUser._id } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  const itemSpecs = [
    { sku: 'HW-FRT-001', name: 'Face Recognition Terminal Pro', category: 'Access Control', unit: 'unit', isSerialized: true, minStock: 10, averageCost: 8500000, recommendedPrice: 12500000, qty: 18 },
    { sku: 'HW-BRG-002', name: 'Automatic Barrier Gate 4M Heavy Duty', category: 'Parking System', unit: 'unit', isSerialized: true, minStock: 5, averageCost: 14000000, recommendedPrice: 21000000, qty: 3 }, // Kritis!
    { sku: 'HW-CAM-003', name: 'IP Camera Dome 4MP ColorVu', category: 'CCTV', unit: 'unit', isSerialized: true, minStock: 20, averageCost: 1250000, recommendedPrice: 1950000, qty: 42 },
    { sku: 'HW-SWP-004', name: 'Managed PoE Switch 24-Port Gigabit', category: 'Networking', unit: 'unit', isSerialized: true, minStock: 6, averageCost: 4200000, recommendedPrice: 6500000, qty: 4 }, // Kritis!
    { sku: 'MAT-UTP-005', name: 'Kabel UTP Cat6 Belden (305m/Box)', category: 'Cabling', unit: 'box', isSerialized: false, minStock: 15, averageCost: 2100000, recommendedPrice: 2850000, qty: 28 },
    { sku: 'HW-SDL-006', name: 'Hotel Smart Door Lock RFID Mifare', category: 'Hospitality', unit: 'unit', isSerialized: true, minStock: 30, averageCost: 1150000, recommendedPrice: 1750000, qty: 65 },
  ]
  const items = []
  for (const it of itemSpecs) {
    const { qty, ...fields } = it
    const doc = await Item.findOneAndUpdate(
      { sku: fields.sku },
      { $setOnInsert: { ...fields, createdBy: whUser._id } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    )
    items.push(doc)
    await StockBalance.findOneAndUpdate(
      { itemId: doc._id, warehouseId: whJkt._id },
      { $setOnInsert: { itemId: doc._id, warehouseId: whJkt._id, qtyOnHand: qty, qtyReserved: 0 } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    )
  }

  // Serial numbers sample
  for (let i = 1; i <= 5; i++) {
    const sn = `SN-FRT-2026-000${i}`
    await ItemSerial.findOneAndUpdate(
      { serialNumber: sn },
      { $setOnInsert: { serialNumber: sn, itemId: items[0]._id, warehouseId: whJkt._id, status: 'in_stock', unitCost: 8500000 } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    )
  }

  // Pending Approval PO
  await PurchaseOrder.findOneAndUpdate(
    { poNumber: 'PO/2026/12/001' },
    {
      $setOnInsert: {
        poNumber: 'PO/2026/12/001',
        supplierId: supHik._id,
        warehouseId: whJkt._id,
        expectedDate: new Date(Date.now() + 7 * 86400000),
        items: [
          { itemId: items[1]._id, qtyOrdered: 6, qtyReceived: 0, unitCost: 14000000, lineTotal: 84000000 },
          { itemId: items[3]._id, qtyOrdered: 5, qtyReceived: 0, unitCost: 4200000, lineTotal: 21000000 },
        ],
        subtotal: 105000000,
        taxPercent: 11,
        taxAmount: 11550000,
        grandTotal: 116550000,
        status: 'pending_approval',
        notes: 'Restock Barrier Gate & Switch PoE stok kritis',
        createdBy: whUser._id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  // 4. Projects, BoQ, Milestones, Tasks, Work Reports, BAST
  const prj1 = await Project.findOneAndUpdate(
    { projectNumber: 'PRJ/2026/11/001' },
    {
      $setOnInsert: {
        projectNumber: 'PRJ/2026/11/001',
        name: 'Instalasi Access Control & CCTV RS Medika Utama',
        clientId: clients[0]._id,
        leadId: leads[0]._id,
        pmId: pmUser._id,
        teamMemberIds: [techUser._id],
        contractValue: 320000000,
        startDate: new Date('2026-10-01'),
        targetEndDate: new Date('2026-11-30'),
        actualEndDate: new Date('2026-11-28'),
        progressPercent: 100,
        status: 'completed',
        siteAddress: 'Jl. HR Rasuna Said Kav. 12, Jakarta',
        createdBy: pmUser._id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  const prj2 = await Project.findOneAndUpdate(
    { projectNumber: 'PRJ/2026/12/002' },
    {
      $setOnInsert: {
        projectNumber: 'PRJ/2026/12/002',
        name: 'Sistem Parkir Barrier Gate Kawasan Industri Cikarang',
        clientId: clients[1]._id,
        leadId: leads[1]._id,
        pmId: pmUser._id,
        teamMemberIds: [techUser._id],
        contractValue: 480000000,
        startDate: new Date('2026-11-15'),
        targetEndDate: new Date('2027-01-31'),
        progressPercent: 65,
        status: 'in_progress',
        siteAddress: 'Jl. Jababeka Raya Blok C-5, Cikarang',
        publicShareEnabled: true,
        shareToken: 'demo-cikarang-gate-2026',
        createdBy: pmUser._id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  const prj3 = await Project.findOneAndUpdate(
    { projectNumber: 'PRJ/2026/12/003' },
    {
      $setOnInsert: {
        projectNumber: 'PRJ/2026/12/003',
        name: 'Upgrade Smart Door Lock Hotel Grand Sentosa Bali',
        clientId: clients[2]._id,
        leadId: leads[2]._id,
        pmId: pmUser._id,
        teamMemberIds: [techUser._id],
        contractValue: 210000000,
        startDate: new Date('2026-12-01'),
        targetEndDate: new Date('2027-02-15'),
        progressPercent: 30,
        status: 'in_progress',
        siteAddress: 'Jl. Sunset Road No. 88, Bali',
        createdBy: pmUser._id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  // Milestones & Tasks for prj2
  const existingMs = await Milestone.countDocuments({ projectId: prj2._id })
  if (!existingMs) {
    await Milestone.insertMany([
      { projectId: prj2._id, title: 'Termin 1 — DP & Mobilisasi Perangkat', weightPercent: 30, billingPercent: 30, billingAmount: 144000000, status: 'completed', dueDate: new Date('2026-12-01') },
      { projectId: prj2._id, title: 'Termin 2 — Instalasi Barrier Gate & Loop Detector', weightPercent: 50, billingPercent: 40, billingAmount: 192000000, status: 'in_progress', dueDate: new Date('2026-12-28') },
      { projectId: prj2._id, title: 'Termin 3 — Commissioning & BAST', weightPercent: 20, billingPercent: 30, billingAmount: 144000000, status: 'pending', dueDate: new Date('2027-01-31') },
    ])
  }

  const existingTask = await Task.countDocuments({ projectId: prj2._id })
  if (!existingTask) {
    await Task.insertMany([
      { projectId: prj2._id, title: 'Pemasangan Pondasi & Unit Barrier Gate Gate-1', assigneeId: techUser._id, status: 'done', priority: 'high', dueDate: new Date('2026-12-10'), createdBy: pmUser._id },
      { projectId: prj2._id, title: 'Penarikan Kabel Power & LAN ke Pos Security', assigneeId: techUser._id, status: 'in_progress', priority: 'high', dueDate: new Date('2026-12-22'), createdBy: pmUser._id },
      { projectId: prj2._id, title: 'Integrasi Software LPR & Pengujian Kartu RFID', assigneeId: techUser._id, status: 'todo', priority: 'medium', dueDate: new Date('2027-01-10'), createdBy: pmUser._id },
    ])
  }

  await BastDocument.findOneAndUpdate(
    { bastNumber: 'BAST/2026/11/001' },
    {
      $setOnInsert: {
        bastNumber: 'BAST/2026/11/001',
        projectId: prj1._id,
        clientId: clients[0]._id,
        handoverDate: new Date('2026-11-28'),
        scopeSummary: 'Serah terima 100% instalasi 12 unit Face Recognition & 24 unit IP Camera RS Medika Utama.',
        clientRepresentativeName: 'dr. Arif Nugroho',
        clientRepresentativeTitle: 'Kepala IT',
        companyRepresentativeName: 'Dina Wulandari',
        status: 'signed',
        signedAt: new Date('2026-11-28'),
        createdBy: pmUser._id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  // Stock Out HPP for projects (so Project P&L has realistic Material HPP!)
  await StockMovement.findOneAndUpdate(
    { movementNumber: 'SM/2026/11/001' },
    {
      $setOnInsert: {
        movementNumber: 'SM/2026/11/001',
        movementType: 'out_project',
        warehouseId: whJkt._id,
        projectId: prj1._id,
        items: [
          { itemId: items[0]._id, qty: 12, unitCost: 8500000, totalCost: 102000000 },
          { itemId: items[2]._id, qty: 24, unitCost: 1250000, totalCost: 30000000 },
        ],
        notes: 'Pengeluaran perangkat proyek RS Medika Utama',
        createdBy: whUser._id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )
  await StockMovement.findOneAndUpdate(
    { movementNumber: 'SM/2026/12/002' },
    {
      $setOnInsert: {
        movementNumber: 'SM/2026/12/002',
        movementType: 'out_project',
        warehouseId: whJkt._id,
        projectId: prj2._id,
        items: [
          { itemId: items[1]._id, qty: 8, unitCost: 14000000, totalCost: 112000000 },
          { itemId: items[4]._id, qty: 10, unitCost: 2100000, totalCost: 21000000 },
        ],
        notes: 'Pengeluaran Barrier Gate & Kabel proyek Cikarang',
        createdBy: whUser._id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  // 5. Finance: Invoices, Payments, Vendor Bills (Subcon), Cash Advances, Expenses, Commissions
  const coaBank = await ChartOfAccount.findOne({ code: '1101' }).lean()
  const coaOpsExp = await ChartOfAccount.findOne({ code: '5103' }).lean()

  const inv1 = await Invoice.findOneAndUpdate(
    { invoiceNumber: 'INV/2026/11/001' },
    {
      $setOnInsert: {
        invoiceNumber: 'INV/2026/11/001',
        clientId: clients[0]._id,
        projectId: prj1._id,
        issueDate: new Date('2026-11-28'),
        dueDate: new Date('2026-12-12'),
        items: [{ description: 'Pelunasan Instalasi Access Control & CCTV RS Medika', qty: 1, unitPrice: 320000000, lineTotal: 320000000 }],
        subtotal: 320000000,
        discountAmount: 0,
        taxPercent: 11,
        taxAmount: 35200000,
        pph23Percent: 0,
        pph23Amount: 0,
        grandTotal: 355200000,
        paidAmount: 355200000,
        status: 'paid',
        createdBy: finUser._id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  await Invoice.findOneAndUpdate(
    { invoiceNumber: 'INV/2026/12/002' },
    {
      $setOnInsert: {
        invoiceNumber: 'INV/2026/12/002',
        clientId: clients[1]._id,
        projectId: prj2._id,
        issueDate: new Date('2026-12-01'),
        dueDate: new Date('2026-12-15'),
        items: [{ description: 'Termin 1 DP 30% Sistem Parkir Cikarang', qty: 1, unitPrice: 144000000, lineTotal: 144000000 }],
        subtotal: 144000000,
        discountAmount: 0,
        taxPercent: 11,
        taxAmount: 15840000,
        grandTotal: 159840000,
        paidAmount: 159840000,
        status: 'paid',
        createdBy: finUser._id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  await Invoice.findOneAndUpdate(
    { invoiceNumber: 'INV/2026/12/003' },
    {
      $setOnInsert: {
        invoiceNumber: 'INV/2026/12/003',
        clientId: clients[1]._id,
        projectId: prj2._id,
        issueDate: new Date('2026-12-15'),
        dueDate: new Date('2026-12-29'),
        items: [{ description: 'Termin 2 Progres 40% Instalasi Barrier Gate', qty: 1, unitPrice: 192000000, lineTotal: 192000000 }],
        subtotal: 192000000,
        discountAmount: 0,
        taxPercent: 11,
        taxAmount: 21120000,
        grandTotal: 213120000,
        paidAmount: 0,
        status: 'sent',
        createdBy: finUser._id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  await Invoice.findOneAndUpdate(
    { invoiceNumber: 'INV/2026/12/004' },
    {
      $setOnInsert: {
        invoiceNumber: 'INV/2026/12/004',
        clientId: clients[2]._id,
        projectId: prj3._id,
        issueDate: new Date('2026-12-05'),
        dueDate: new Date('2026-12-20'),
        items: [{ description: 'Termin 1 DP 50% Smart Door Lock Hotel Bali', qty: 1, unitPrice: 105000000, lineTotal: 105000000 }],
        subtotal: 105000000,
        discountAmount: 0,
        taxPercent: 11,
        taxAmount: 11550000,
        grandTotal: 116550000,
        paidAmount: 60000000,
        status: 'partially_paid',
        createdBy: finUser._id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  if (coaBank) {
    await Payment.findOneAndUpdate(
      { paymentNumber: 'PAY/2026/11/001' },
      {
        $setOnInsert: {
          paymentNumber: 'PAY/2026/11/001',
          paymentDirection: 'in_ar',
          invoiceId: inv1._id,
          paymentDate: new Date('2026-12-05'),
          amount: 355200000,
          method: 'bank_transfer',
          bankAccountId: coaBank._id,
          referenceNo: 'TRF-MEDIKA-20261205',
          createdBy: finUser._id,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    )
  }

  // Vendor Bills (Subcon Jasa Instalasi)
  await VendorBill.findOneAndUpdate(
    { billNumber: 'BILL/2026/11/001' },
    {
      $setOnInsert: {
        billNumber: 'BILL/2026/11/001',
        billType: 'subcon_service',
        supplierId: supSubcon._id,
        projectId: prj1._id,
        subconSpkNumber: 'SPK-SUB-2026-011',
        dueDate: new Date('2026-12-10'),
        items: [{ description: 'Jasa penarikan kabel & pemasangan 36 titik RS Medika', qty: 1, unitCost: 45000000, lineTotal: 45000000 }],
        subtotal: 45000000,
        taxPercent: 0,
        taxAmount: 0,
        pph23Percent: 2,
        pph23Amount: 900000,
        grandTotal: 44100000,
        paidAmount: 44100000,
        status: 'paid',
        createdBy: finUser._id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  await VendorBill.findOneAndUpdate(
    { billNumber: 'BILL/2026/12/002' },
    {
      $setOnInsert: {
        billNumber: 'BILL/2026/12/002',
        billType: 'subcon_service',
        supplierId: supSubcon._id,
        projectId: prj2._id,
        subconSpkNumber: 'SPK-SUB-2026-018',
        dueDate: new Date('2026-12-30'),
        items: [{ description: 'Jasa sipil pondasi & instalasi 8 Barrier Gate Cikarang', qty: 1, unitCost: 55000000, lineTotal: 55000000 }],
        subtotal: 55000000,
        taxPercent: 0,
        taxAmount: 0,
        pph23Percent: 2,
        pph23Amount: 1100000,
        grandTotal: 53900000,
        paidAmount: 0,
        status: 'approved',
        createdBy: finUser._id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  // Cash Advances (1 settled, 1 disbursed outstanding for Payroll demo, 1 pending_director > 5jt)
  await CashAdvance.findOneAndUpdate(
    { advanceNumber: 'CA/2026/11/001' },
    {
      $setOnInsert: {
        advanceNumber: 'CA/2026/11/001',
        requesterId: techUser._id,
        requesterRole: 'technician',
        projectId: prj1._id,
        purpose: 'Transport & konsumsi tim instalasi RS Medika',
        requestedAmount: 4500000,
        approvedAmount: 4500000,
        settledAmount: 4200000,
        returnedAmount: 300000,
        outstandingAmount: 0,
        requiresDirectorApproval: false,
        status: 'settled',
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  await CashAdvance.findOneAndUpdate(
    { advanceNumber: 'CA/2026/12/002' },
    {
      $setOnInsert: {
        advanceNumber: 'CA/2026/12/002',
        requesterId: techUser._id,
        requesterRole: 'technician',
        projectId: prj2._id,
        purpose: 'Biaya operasional & material darurat lapangan Cikarang',
        requestedAmount: 2500000,
        approvedAmount: 2500000,
        settledAmount: 1000000,
        returnedAmount: 0,
        outstandingAmount: 1500000,
        requiresDirectorApproval: false,
        status: 'partially_settled',
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  await CashAdvance.findOneAndUpdate(
    { advanceNumber: 'CA/2026/12/003' },
    {
      $setOnInsert: {
        advanceNumber: 'CA/2026/12/003',
        requesterId: pmUser._id,
        requesterRole: 'pm',
        projectId: prj3._id,
        purpose: 'Tiket pesawat & akomodasi tim instalasi 5 hari di Bali',
        requestedAmount: 8500000,
        approvedAmount: 8500000,
        outstandingAmount: 0,
        requiresDirectorApproval: true,
        status: 'pending_director',
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  if (coaOpsExp) {
    await Expense.findOneAndUpdate(
      { expenseNumber: 'EXP/2026/11/001' },
      {
        $setOnInsert: {
          expenseNumber: 'EXP/2026/11/001',
          requesterId: pmUser._id,
          projectId: prj1._id,
          expenseAccountId: coaOpsExp._id,
          category: 'transport',
          amount: 1800000,
          description: 'Biaya parkir, tol & pengiriman dokumen BAST RS Medika',
          status: 'paid',
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    )
  }

  // Project Commissions for prj1 (Gross Margin = 320jt - (132jt + 45jt + 4.2jt + 1.8jt) = 137jt)
  await ProjectCommission.findOneAndUpdate(
    { commissionNumber: 'COM/2026/12/001' },
    {
      $setOnInsert: {
        commissionNumber: 'COM/2026/12/001',
        projectId: prj1._id,
        recipientId: salesUser._id,
        roleType: 'sales',
        revenueExTax: 320000000,
        totalCost: 183000000,
        grossMarginAmount: 137000000,
        appliedRatePercent: 10,
        commissionAmount: 13700000,
        status: 'approved',
        approvedBy: admin._id,
        approvedAt: now,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  await ProjectCommission.findOneAndUpdate(
    { commissionNumber: 'COM/2026/12/002' },
    {
      $setOnInsert: {
        commissionNumber: 'COM/2026/12/002',
        projectId: prj1._id,
        recipientId: admin._id,
        roleType: 'director',
        revenueExTax: 320000000,
        totalCost: 183000000,
        grossMarginAmount: 137000000,
        appliedRatePercent: 5,
        commissionAmount: 6850000,
        status: 'approved',
        approvedBy: admin._id,
        approvedAt: now,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  // 6. HRIS: Today's Attendances, Leaves, Work Reports, KPIs
  await Attendance.findOneAndUpdate(
    { employeeId: empTech._id, attendanceDate: todayWib },
    {
      $setOnInsert: {
        employeeId: empTech._id,
        userId: techUser._id,
        attendanceDate: todayWib,
        workType: 'onsite_project',
        projectId: prj2._id,
        clockIn: { time: new Date(Date.now() - 4 * 3600000), lat: -6.2845, lng: 107.1705, accuracyMeters: 12, photoUrl: '/uploads/hris/demo-selfie.jpg' },
        status: 'present',
        notes: 'Instalasi Barrier Gate Kawasan Cikarang',
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )
  await Attendance.findOneAndUpdate(
    { employeeId: empPm._id, attendanceDate: todayWib },
    {
      $setOnInsert: {
        employeeId: empPm._id,
        userId: pmUser._id,
        attendanceDate: todayWib,
        workType: 'office',
        clockIn: { time: new Date(Date.now() - 5 * 3600000), lat: -6.2088, lng: 106.8456, accuracyMeters: 15, photoUrl: '/uploads/hris/demo-selfie.jpg' },
        status: 'present',
        notes: 'Koordinasi progres proyek Q4',
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )
  await Attendance.findOneAndUpdate(
    { employeeId: empSales._id, attendanceDate: todayWib },
    {
      $setOnInsert: {
        employeeId: empSales._id,
        userId: salesUser._id,
        attendanceDate: todayWib,
        workType: 'remote',
        clockIn: { time: new Date(Date.now() - 4.5 * 3600000), lat: -6.2211, lng: 106.8123, accuracyMeters: 20, photoUrl: '/uploads/hris/demo-selfie.jpg' },
        status: 'present',
        notes: 'Follow-up penawaran Bank Nusantara',
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  await LeaveRequest.findOneAndUpdate(
    { leaveNumber: 'LV/2026/12/001' },
    {
      $setOnInsert: {
        leaveNumber: 'LV/2026/12/001',
        employeeId: empWh._id,
        userId: whUser._id,
        leaveType: 'annual',
        startDate: new Date(Date.now() + 5 * 86400000),
        endDate: new Date(Date.now() + 6 * 86400000),
        totalDays: 2,
        reason: 'Cuti keluarga akhir tahun',
        status: 'pending',
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  await EmployeeReport.findOneAndUpdate(
    { reportNumber: 'ER/2026/12/001' },
    {
      $setOnInsert: {
        reportNumber: 'ER/2026/12/001',
        employeeId: empSales._id,
        userId: salesUser._id,
        department: 'sales',
        reportType: 'weekly',
        periodStart: new Date(Date.now() - 7 * 86400000),
        periodEnd: now,
        achievements: 'Berhasil mengajukan penawaran Rp 645 Juta ke Bank Nusantara dan closing proyek Hotel Grand Sentosa Bali.',
        tasksCompleted: ['Presentasi teknis Face Recognition Bank Nusantara', 'Negosiasi kontrak Hotel Grand Sentosa', 'Survey site RS Medika Gedung Baru'],
        nextPlan: 'Finalisasi PO Bank Nusantara minggu depan',
        status: 'reviewed',
        reviewedBy: admin._id,
        reviewedAt: now,
        rating: 5,
        reviewNote: 'Pencapaian pipeline sangat solid!',
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  await EmployeeReport.findOneAndUpdate(
    { reportNumber: 'ER/2026/12/002' },
    {
      $setOnInsert: {
        reportNumber: 'ER/2026/12/002',
        employeeId: empTech._id,
        userId: techUser._id,
        department: 'engineering',
        reportType: 'weekly',
        periodStart: new Date(Date.now() - 7 * 86400000),
        periodEnd: now,
        achievements: 'Instalasi 6 dari 8 unit Barrier Gate Cikarang selesai tepat waktu dengan uji coba loop detector 100% normal.',
        tasksCompleted: ['Pondasi & mounting 6 unit Barrier Gate', 'Terminasi kabel LAN pos utama'],
        blockers: 'Menunggu pengiriman 2 unit Barrier Gate tambahan dari gudang',
        nextPlan: 'Integrasi software LPR & pengujian RFID',
        status: 'submitted',
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  // KPI Metrics (Department + Individual) for current period
  const kpiSpecs = [
    { scope: 'department', department: 'sales', title: 'Target Closing Revenue Bulanan', unit: 'Juta Rp', targetValue: 1000, actualValue: 1010, weightPercent: 60 },
    { scope: 'department', department: 'sales', title: 'Penambahan Prospek Qualified Baru', unit: 'lead', targetValue: 10, actualValue: 9, weightPercent: 40 },
    { scope: 'department', department: 'project', title: 'Ketepatan Waktu Penyelesaian Proyek', unit: '%', targetValue: 100, actualValue: 92, weightPercent: 100 },
    { scope: 'department', department: 'engineering', title: 'Zero Rework & SLA Instalasi', unit: '%', targetValue: 100, actualValue: 95, weightPercent: 100 },
    { scope: 'department', department: 'finance', title: 'Rasio Penagihan Piutang (AR Collection)', unit: '%', targetValue: 90, actualValue: 78, weightPercent: 100 },
    { scope: 'department', department: 'warehouse', title: 'Akurasi Stock Opname & Serial Tracking', unit: '%', targetValue: 100, actualValue: 98, weightPercent: 100 },
    { scope: 'individual', department: 'sales', employeeId: empSales._id, title: 'Closing Deal Bulanan', unit: 'Juta Rp', targetValue: 800, actualValue: 910, weightPercent: 100 },
    { scope: 'individual', department: 'project', employeeId: empPm._id, title: 'On-Time Delivery & BAST Signed', unit: '%', targetValue: 100, actualValue: 94, weightPercent: 100 },
    { scope: 'individual', department: 'engineering', employeeId: empTech._id, title: 'Penyelesaian Task Instalasi Lapangan', unit: '%', targetValue: 100, actualValue: 90, weightPercent: 100 },
    { scope: 'individual', department: 'finance', employeeId: empFin._id, title: 'Ketepatan Laporan P&L & Jurnal Bulanan', unit: '%', targetValue: 100, actualValue: 96, weightPercent: 100 },
  ]
  for (const k of kpiSpecs) {
    const ach = Number(((k.actualValue / k.targetValue) * 100).toFixed(2))
    const score = Number(((Math.min(ach, 120) / 100) * k.weightPercent).toFixed(2))
    await KpiMetric.findOneAndUpdate(
      { period, scope: k.scope, department: k.department, title: k.title },
      {
        $setOnInsert: {
          ...k,
          period,
          employeeId: k.employeeId || null,
          achievementPercent: ach,
          weightedScore: score,
          evaluatedBy: admin._id,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    )
  }

  logger.info('✅ Seeder Mockup NCM berhasil dijalankan! Seluruh modul (CRM, Project, Inventory, Finance, HRIS & Executive Dashboard) kini terisi data demo.')
}

if (require.main === module) {
  seedMockup()
    .then(async () => {
      await mongoose.disconnect()
      process.exit(0)
    })
    .catch(async err => {
      logger.error('Seeder Mockup gagal:', err)
      await mongoose.disconnect()
      process.exit(1)
    })
}

module.exports = { seedMockup }
