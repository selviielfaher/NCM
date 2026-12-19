const Project = require('../project/project.model')
const Lead = require('../crm/lead.model')
const User = require('../core/user.model')
const Role = require('../core/role.model')
const StockMovement = require('../inventory/stockMovement.model')
const Invoice = require('./invoice.model')
const VendorBill = require('./vendorBill.model')
const CashAdvance = require('./cashAdvance.model')
const Expense = require('./expense.model')
const CommissionConfig = require('./commissionConfig.model')
const ProjectCommission = require('./projectCommission.model')
const coaJournalService = require('./coaJournal.service')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')

// ---- Project P&L Calculation ----
const calculateSingleProjectPnl = async projectId => {
  const project = await Project.findOne({ _id: projectId, isDeleted: false })
    .populate('clientId', 'code companyName')
    .populate('pmId', 'name')
    .lean()

  if (!project)
    throw new ApiError(404, 'Proyek tidak ditemukan')

  const [invoices, stockOuts, subconBills, cashAdvances, expenses] = await Promise.all([
    Invoice.find({ projectId, isDeleted: false, status: { $ne: 'void' } }).lean(),
    StockMovement.find({ projectId, movementType: 'out_project' }).lean(),
    VendorBill.find({ projectId, billType: 'subcon_service', isDeleted: false, status: { $ne: 'void' } }).lean(),
    CashAdvance.find({ projectId, isDeleted: false, status: { $in: ['partially_settled', 'settled', 'deducted_payroll'] } }).lean(),
    Expense.find({ projectId, isDeleted: false, status: { $in: ['approved', 'paid'] } }).lean(),
  ])

  const revenueExTax = invoices.reduce((s, inv) => s + Math.max(0, (inv.subtotal || 0) - (inv.discountAmount || 0)), 0)
  const revenueCollected = invoices.reduce((s, inv) => s + (inv.paidAmount || 0), 0)
  const hppMaterial = stockOuts.reduce(
    (s, mv) => s + (mv.items || []).reduce((is, it) => is + (it.totalCost || 0), 0),
    0,
  )
  const hppSubcon = subconBills.reduce((s, b) => s + (b.subtotal || 0), 0)
  const cashAdvanceSettled = cashAdvances.reduce((s, ca) => s + (ca.settledAmount || 0), 0)
  const projectExpenses = expenses.reduce((s, e) => s + (e.amount || 0), 0)

  const totalCost = hppMaterial + hppSubcon + cashAdvanceSettled + projectExpenses
  const grossProfit = revenueExTax - totalCost
  const marginPercent = revenueExTax > 0 ? Number(((grossProfit / revenueExTax) * 100).toFixed(2)) : 0

  const costBudget = {
    material: Number(project.costBudget?.material || 0),
    subcon: Number(project.costBudget?.subcon || 0),
    cashAdvance: Number(project.costBudget?.cashAdvance || 0),
    expense: Number(project.costBudget?.expense || 0),
    notes: project.costBudget?.notes || '',
  }
  const totalBudget = costBudget.material + costBudget.subcon + costBudget.cashAdvance + costBudget.expense
  const budgetRemaining = totalBudget - totalCost
  const budgetUsagePercent = totalBudget > 0 ? Math.round((totalCost / totalBudget) * 100) : 0

  return {
    projectId: project._id,
    projectNumber: project.projectNumber,
    projectName: project.name,
    clientName: project.clientId?.companyName || '-',
    pmName: project.pmId?.name || '-',
    status: project.status,
    contractValue: project.contractValue || 0,
    revenueExTax,
    revenueCollected,
    hppMaterial,
    hppSubcon,
    cashAdvanceSettled,
    projectExpenses,
    totalCost,
    grossProfit,
    marginPercent,
    costBudget,
    totalBudget,
    budgetRemaining,
    budgetUsagePercent,
    isOverBudget: totalBudget > 0 && totalCost > totalBudget,
  }
}

const getAllProjectsPnl = async (query = {}) => {
  const filter = { isDeleted: false }
  if (query.status)
    filter.status = query.status
  if (query.clientId)
    filter.clientId = query.clientId
  if (query.startDate || query.endDate) {
    filter.createdAt = {}
    if (query.startDate) filter.createdAt.$gte = new Date(query.startDate)
    if (query.endDate) {
      const end = new Date(query.endDate)
      end.setHours(23, 59, 59, 999)
      filter.createdAt.$lte = end
    }
  }
  if (query.search)
    filter.$or = [{ name: new RegExp(query.search, 'i') }, { projectNumber: new RegExp(query.search, 'i') }]

  const projects = await Project.find(filter).select('_id').sort({ createdAt: -1 }).lean()
  const rows = await Promise.all(projects.map(p => calculateSingleProjectPnl(p._id)))

  if (query.sortBy === 'grossProfit')
    rows.sort((a, b) => (query.sortOrder === 'asc' ? a.grossProfit - b.grossProfit : b.grossProfit - a.grossProfit))
  else if (query.sortBy === 'marginPercent')
    rows.sort((a, b) => (query.sortOrder === 'asc' ? a.marginPercent - b.marginPercent : b.marginPercent - a.marginPercent))

  const summary = rows.reduce(
    (acc, r) => ({
      totalRevenueExTax: acc.totalRevenueExTax + r.revenueExTax,
      totalCost: acc.totalCost + r.totalCost,
      totalGrossProfit: acc.totalGrossProfit + r.grossProfit,
    }),
    { totalRevenueExTax: 0, totalCost: 0, totalGrossProfit: 0 },
  )
  summary.averageMarginPercent = summary.totalRevenueExTax > 0
    ? Number(((summary.totalGrossProfit / summary.totalRevenueExTax) * 100).toFixed(2))
    : 0

  return { rows, summary }
}

// ---- Commission Configs ----
const getCommissionConfigs = async () => CommissionConfig.find().sort({ roleType: 1 }).lean()

const updateCommissionConfig = async (payload, actor, context = {}) => {
  const updated = await CommissionConfig.findOneAndUpdate(
    { roleType: payload.roleType },
    {
      $set: {
        ratePercent: payload.ratePercent,
        minMarginPercent: payload.minMarginPercent ?? 0,
        isActive: payload.isActive !== undefined ? payload.isActive : true,
        notes: payload.notes || '',
        updatedBy: actor.id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).lean()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'finance',
    entityType: 'CommissionConfig',
    entityId: updated._id,
    after: { roleType: updated.roleType, ratePercent: updated.ratePercent, minMarginPercent: updated.minMarginPercent },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return updated
}

// ---- Project Commissions ----
const canSeeHppDetails = actor => hasPermission(actor.permissions, 'finance:report:read')

const listCommissions = async (query, actor) => {
  const filter = { isDeleted: false }
  const includeHpp = canSeeHppDetails(actor)

  if (!includeHpp)
    filter.recipientId = actor.id
  if (query.status)
    filter.status = query.status
  if (query.roleType)
    filter.roleType = query.roleType
  if (query.projectId)
    filter.projectId = query.projectId

  const items = await ProjectCommission.find(filter)
    .populate('projectId', 'projectNumber name status')
    .populate('recipientId', 'name email')
    .sort({ createdAt: -1 })
    .lean()

  if (!includeHpp) {
    return items.map(c => ({
      _id: c._id,
      commissionNumber: c.commissionNumber,
      projectId: c.projectId,
      recipientId: c.recipientId,
      roleType: c.roleType,
      commissionAmount: c.commissionAmount,
      status: c.status,
      paidAt: c.paidAt,
      createdAt: c.createdAt,
    }))
  }

  return items
}

const calculateProjectCommissions = async (projectId, payload = {}, actor, context = {}) => {
  const project = await Project.findOne({ _id: projectId, isDeleted: false }).lean()
  if (!project)
    throw new ApiError(404, 'Proyek tidak ditemukan')

  if (project.status !== 'completed')
    throw new ApiError(400, 'Komisi hanya dapat dihitung setelah proyek berstatus completed (BAST signed)')

  const activeInvoices = await Invoice.find({ projectId, isDeleted: false, status: { $ne: 'void' } }).lean()
  if (!activeInvoices.length)
    throw new ApiError(400, 'Proyek belum memiliki invoice aktif yang lunas')

  const allPaid = activeInvoices.every(inv => inv.status === 'paid')
  if (!allPaid)
    throw new ApiError(400, 'Seluruh invoice proyek harus berstatus paid (lunas) sebelum menghitung komisi')

  const pnl = await calculateSingleProjectPnl(projectId)
  const configs = await CommissionConfig.find({ isActive: true }).lean()

  // Resolve Sales recipient (dari payload atau Lead.ownerId)
  let salesUserId = payload.salesRecipientId || null
  if (!salesUserId && project.leadId) {
    const lead = await Lead.findById(project.leadId).select('ownerId').lean()
    salesUserId = lead?.ownerId || null
  }

  // Resolve Director recipient (dari payload atau user dengan role director)
  let directorUserId = payload.directorRecipientId || null
  if (!directorUserId) {
    const dirRole = await Role.findOne({ code: 'director', isDeleted: false }).select('_id').lean()
    if (dirRole) {
      const dirUser = await User.findOne({ roles: dirRole._id, isDeleted: false, isActive: true }).select('_id').lean()
      directorUserId = dirUser?._id || null
    }
  }

  const createdList = []
  for (const cfg of configs) {
    const recipientId = cfg.roleType === 'sales' ? salesUserId : directorUserId
    if (!recipientId)
      continue

    const existing = await ProjectCommission.findOne({
      projectId,
      roleType: cfg.roleType,
      isDeleted: false,
      status: { $ne: 'cancelled' },
    }).lean()
    if (existing)
      continue

    const eligibleMargin = pnl.grossProfit > 0 && pnl.marginPercent >= (cfg.minMarginPercent || 0)
    const commissionAmount = eligibleMargin
      ? Math.round((cfg.ratePercent / 100) * pnl.grossProfit)
      : 0

    const commissionNumber = await docNumberGenerator.generate('COM', 'finance')
    const created = await ProjectCommission.create({
      commissionNumber,
      projectId,
      recipientId,
      roleType: cfg.roleType,
      revenueExTax: pnl.revenueExTax,
      totalCost: pnl.totalCost,
      grossMarginAmount: pnl.grossProfit,
      appliedRatePercent: cfg.ratePercent,
      commissionAmount,
      status: 'draft',
    })
    createdList.push(created.toObject())
  }

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'finance',
    entityType: 'ProjectCommission',
    entityId: projectId,
    after: { count: createdList.length, grossProfit: pnl.grossProfit },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return createdList
}

const approveCommission = async (id, actor, context = {}) => {
  const com = await ProjectCommission.findOne({ _id: id, isDeleted: false })
  if (!com)
    throw new ApiError(404, 'Komisi tidak ditemukan')
  if (com.status !== 'draft')
    throw new ApiError(400, 'Hanya komisi berstatus draft yang dapat disetujui')

  com.status = 'approved'
  com.approvedBy = actor.id
  com.approvedAt = new Date()
  await com.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'finance',
    entityType: 'ProjectCommission',
    entityId: com._id,
    after: { status: 'approved' },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return com.toObject()
}

const payCommission = async (id, { bankAccountId, notes = '' }, actor, context = {}) => {
  const updatedId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const com = await ProjectCommission.findOne({ _id: id, isDeleted: false }, null, opts)
    if (!com)
      throw new ApiError(404, 'Komisi tidak ditemukan')
    if (com.status !== 'approved')
      throw new ApiError(400, 'Hanya komisi berstatus approved yang dapat dibayarkan')

    com.status = 'paid'
    com.paidAt = new Date()
    com.bankAccountId = bankAccountId
    if (notes)
      com.notes = notes
    await com.save(opts)

    if (com.commissionAmount > 0) {
      const comExpAcc = await coaJournalService.getAccountByCode('6102', session)
      await coaJournalService.postJournalEntry({
        referenceType: 'commission',
        referenceId: com._id,
        projectId: com.projectId,
        description: `Pembayaran Komisi ${com.commissionNumber} (${com.roleType})`,
        lines: [
          { accountId: comExpAcc._id, debit: com.commissionAmount, credit: 0, memo: com.commissionNumber },
          { accountId: bankAccountId, debit: 0, credit: com.commissionAmount, memo: com.commissionNumber },
        ],
        createdBy: actor.id,
        session,
      })
    }

    return com._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'finance',
    entityType: 'ProjectCommissionPay',
    entityId: updatedId,
    after: { status: 'paid', bankAccountId },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return ProjectCommission.findById(updatedId).populate('recipientId', 'name email').lean()
}

module.exports = {
  calculateSingleProjectPnl,
  getAllProjectsPnl,
  getCommissionConfigs,
  updateCommissionConfig,
  listCommissions,
  calculateProjectCommissions,
  approveCommission,
  payCommission,
}
