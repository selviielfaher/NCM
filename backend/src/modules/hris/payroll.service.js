const Employee = require('./employee.model')
const BpjsConfig = require('./bpjsConfig.model')
const Attendance = require('./attendance.model')
const LeaveRequest = require('./leaveRequest.model')
const Payroll = require('./payroll.model')
const PayrollItem = require('./payrollItem.model')
const ProjectCommission = require('../finance/projectCommission.model')
const CashAdvance = require('../finance/cashAdvance.model')
const coaJournalService = require('../finance/coaJournal.service')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')
const { parseListQuery, buildMeta } = require('../../utils/queryHelper')

const parsePeriodBounds = period => {
  const [yStr, mStr] = period.split('-')
  const year = Number(yStr)
  const month = Number(mStr) // 1..12
  const periodStart = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0))
  const periodEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999))
  return { periodStart, periodEnd }
}

const calcItemTotals = item => {
  const grossPay = Number(item.baseSalary || 0)
    + Number(item.fixedAllowance || 0)
    + Number(item.siteAllowanceTotal || 0)
    + Number(item.overtimePay || 0)
    + Number(item.commissionTotal || 0)
    + Number(item.otherEarnings || 0)

  const totalDeductions = Number(item.cashAdvanceDeduction || 0)
    + Number(item.unpaidLeaveDeduction || 0)
    + Number(item.bpjsDeduction || 0)
    + Number(item.taxPph21 || 0)
    + Number(item.otherDeductions || 0)

  const netPay = grossPay - totalDeductions
  return { grossPay, totalDeductions, netPay }
}

const syncPayrollHeaderTotals = async (payrollId, opts = {}) => {
  const items = await PayrollItem.find({ payrollId }, null, opts).lean()
  const totalEmployees = items.length
  const totalGrossPay = items.reduce((s, it) => s + Number(it.grossPay || 0), 0)
  const totalDeductions = items.reduce((s, it) => s + Number(it.totalDeductions || 0), 0)
  const totalNetPay = items.reduce((s, it) => s + Number(it.netPay || 0), 0)

  await Payroll.updateOne(
    { _id: payrollId },
    { $set: { totalEmployees, totalGrossPay, totalDeductions, totalNetPay } },
    opts,
  )
}

const listPayrolls = async query => {
  const { page, limit, skip, sort } = parseListQuery(query, ['period', 'createdAt'])
  const filter = { isDeleted: false }
  if (query.status)
    filter.status = query.status

  const [items, total] = await Promise.all([
    Payroll.find(filter)
      .populate('createdBy', 'name')
      .populate('approval.reviewedBy', 'name')
      .populate('bankAccountId', 'code name')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Payroll.countDocuments(filter),
  ])

  return { items, meta: buildMeta({ page, limit, total }) }
}

const getPayrollById = async id => {
  const payroll = await Payroll.findOne({ _id: id, isDeleted: false })
    .populate('createdBy', 'name')
    .populate('approval.reviewedBy', 'name')
    .populate('bankAccountId', 'code name')
    .lean()
  if (!payroll)
    throw new ApiError(404, 'Batch payroll tidak ditemukan')

  const items = await PayrollItem.find({ payrollId: payroll._id })
    .populate('employeeId', 'employeeNumber fullName department position bankName bankAccountNumber')
    .populate('commissionIds', 'commissionNumber commissionAmount')
    .populate('cashAdvanceIds', 'advanceNumber outstandingAmount')
    .sort({ createdAt: 1 })
    .lean()

  return { ...payroll, items }
}

const generatePayroll = async ({ period }, actor, context = {}) => {
  const existing = await Payroll.findOne({ period, isDeleted: false }).lean()
  if (existing)
    throw new ApiError(409, `Payroll untuk periode ${period} sudah pernah digenerate (${existing.payrollNumber})`)

  const { periodStart, periodEnd } = parsePeriodBounds(period)
  const employees = await Employee.find({ status: 'active', isDeleted: false }).lean()
  if (!employees.length)
    throw new ApiError(400, 'Tidak ada karyawan aktif untuk digenerate payroll')

  const payrollNumber = await docNumberGenerator.generate('PR', 'hris')
  const bpjsConfig = await getBpjsConfig()

  const payrollId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const [payroll] = await Payroll.create([{
      payrollNumber,
      period,
      periodStart,
      periodEnd,
      status: 'draft',
      createdBy: actor.id,
    }], opts)

    const itemDocs = []
    for (const emp of employees) {
      // 1. Tunjangan site dari absensi onsite_project
      const onsiteCount = await Attendance.countDocuments({
        employeeId: emp._id,
        workType: 'onsite_project',
        status: 'present',
        attendanceDate: { $gte: periodStart, $lte: periodEnd },
      })
      const siteAllowanceTotal = onsiteCount * Number(emp.siteAllowancePerDay || 0)

      // 2. Komisi proyek berstatus approved dari Finance (Fase 4)
      const approvedComms = await ProjectCommission.find({
        recipientId: emp.userId,
        status: 'approved',
        isDeleted: false,
      }).select('_id commissionAmount').lean()
      const commissionTotal = approvedComms.reduce((s, c) => s + Number(c.commissionAmount || 0), 0)
      const commissionIds = approvedComms.map(c => c._id)

      // 3. Sisa kasbon outstanding dari Finance (Fase 4)
      const outstandingCas = await CashAdvance.find({
        requesterId: emp.userId,
        status: { $in: ['disbursed', 'partially_settled'] },
        outstandingAmount: { $gt: 0 },
        isDeleted: false,
      }).select('_id outstandingAmount').lean()
      const cashAdvanceDeduction = outstandingCas.reduce((s, ca) => s + Number(ca.outstandingAmount || 0), 0)
      const cashAdvanceIds = outstandingCas.map(ca => ca._id)

      // 4. Potongan unpaid leave yang disetujui pada periode ini
      const unpaidLeaves = await LeaveRequest.find({
        employeeId: emp._id,
        leaveType: 'unpaid',
        status: 'approved',
        isDeleted: false,
        startDate: { $lte: periodEnd },
        endDate: { $gte: periodStart },
      }).select('totalDays').lean()
      const unpaidDays = unpaidLeaves.reduce((s, lv) => s + Number(lv.totalDays || 0), 0)
      const unpaidLeaveDeduction = unpaidDays > 0 ? Math.round((Number(emp.baseSalary || 0) / 22) * unpaidDays) : 0

      const baseItem = {
        payrollId: payroll._id,
        employeeId: emp._id,
        userId: emp.userId,
        baseSalary: Number(emp.baseSalary || 0),
        fixedAllowance: Number(emp.fixedAllowance || 0),
        siteAllowanceTotal,
        overtimePay: 0,
        commissionTotal,
        commissionIds,
        otherEarnings: 0,
        cashAdvanceDeduction,
        cashAdvanceIds,
        unpaidLeaveDeduction,
        bpjsDeduction: calculateBpjsEmployeeDeduction(emp, bpjsConfig),
        taxPph21: 0,
        otherDeductions: 0,
      }

      const totals = calcItemTotals(baseItem)
      itemDocs.push({ ...baseItem, ...totals })
    }

    if (itemDocs.length)
      await PayrollItem.insertMany(itemDocs, opts)

    await syncPayrollHeaderTotals(payroll._id, opts)
    return payroll._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'hris',
    entityType: 'Payroll',
    entityId: payrollId,
    after: { payrollNumber, period, employeeCount: employees.length },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getPayrollById(payrollId)
}

const updatePayrollItem = async (itemId, payload, actor, context = {}) => {
  const item = await PayrollItem.findById(itemId)
  if (!item)
    throw new ApiError(404, 'Rincian slip gaji tidak ditemukan')

  const payroll = await Payroll.findOne({ _id: item.payrollId, isDeleted: false })
  if (!payroll)
    throw new ApiError(404, 'Batch payroll tidak ditemukan')
  if (!['draft', 'rejected'].includes(payroll.status))
    throw new ApiError(400, 'Komponen gaji hanya dapat diubah saat payroll berstatus draft atau rejected')

  Object.assign(item, payload)
  const { grossPay, totalDeductions, netPay } = calcItemTotals(item)
  item.grossPay = grossPay
  item.totalDeductions = totalDeductions
  item.netPay = netPay
  await item.save()

  await syncPayrollHeaderTotals(payroll._id)

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'hris',
    entityType: 'PayrollItem',
    entityId: item._id,
    after: { grossPay, totalDeductions, netPay },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return PayrollItem.findById(item._id)
    .populate('employeeId', 'employeeNumber fullName department position')
    .lean()
}

const submitPayroll = async (id, actor, context = {}) => {
  const payroll = await Payroll.findOne({ _id: id, isDeleted: false })
  if (!payroll)
    throw new ApiError(404, 'Batch payroll tidak ditemukan')
  if (!['draft', 'rejected'].includes(payroll.status))
    throw new ApiError(400, 'Hanya payroll draft/rejected yang dapat diajukan ke Director')

  payroll.status = 'pending_approval'
  payroll.approval.requestedAt = new Date()
  await payroll.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'hris',
    entityType: 'PayrollSubmit',
    entityId: payroll._id,
    after: { status: 'pending_approval' },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getPayrollById(payroll._id)
}

const approvePayroll = async (id, { note = '' }, actor, context = {}) => {
  const payroll = await Payroll.findOne({ _id: id, isDeleted: false })
  if (!payroll)
    throw new ApiError(404, 'Batch payroll tidak ditemukan')
  if (payroll.status !== 'pending_approval')
    throw new ApiError(400, 'Hanya payroll berstatus pending_approval yang dapat disetujui Director')

  payroll.status = 'approved'
  payroll.approval.reviewedBy = actor.id
  payroll.approval.reviewedAt = new Date()
  payroll.approval.note = note
  await payroll.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'hris',
    entityType: 'Payroll',
    entityId: payroll._id,
    after: { status: 'approved', note },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getPayrollById(payroll._id)
}

const rejectPayroll = async (id, { note }, actor, context = {}) => {
  const payroll = await Payroll.findOne({ _id: id, isDeleted: false })
  if (!payroll)
    throw new ApiError(404, 'Batch payroll tidak ditemukan')
  if (payroll.status !== 'pending_approval')
    throw new ApiError(400, 'Hanya payroll berstatus pending_approval yang dapat ditolak')

  payroll.status = 'rejected'
  payroll.approval.reviewedBy = actor.id
  payroll.approval.reviewedAt = new Date()
  payroll.approval.note = note
  await payroll.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'REJECT',
    module: 'hris',
    entityType: 'Payroll',
    entityId: payroll._id,
    after: { status: 'rejected', note },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getPayrollById(payroll._id)
}

const payPayroll = async (id, { bankAccountId, note = '' }, actor, context = {}) => {
  const paidPayrollId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const payroll = await Payroll.findOne({ _id: id, isDeleted: false }, null, opts)
    if (!payroll)
      throw new ApiError(404, 'Batch payroll tidak ditemukan')
    if (payroll.status !== 'approved')
      throw new ApiError(400, 'Payroll wajib disetujui Director (approved) sebelum dibayarkan')

    const items = await PayrollItem.find({ payrollId: payroll._id }, null, opts)
    const now = new Date()

    let totalCommission = 0
    let totalCashAdvance = 0
    let totalTaxAndBpjs = 0
    let totalUnpaidAndOtherDed = 0
    let totalNetPay = 0
    let totalGrossPay = 0

    for (const it of items) {
      totalGrossPay += Number(it.grossPay || 0)
      totalCommission += Number(it.commissionTotal || 0)
      totalCashAdvance += Number(it.cashAdvanceDeduction || 0)
      totalTaxAndBpjs += Number(it.bpjsDeduction || 0) + Number(it.taxPph21 || 0)
      totalUnpaidAndOtherDed += Number(it.unpaidLeaveDeduction || 0) + Number(it.otherDeductions || 0)
      totalNetPay += Number(it.netPay || 0)

      // 1. Update status ProjectCommission -> included_in_payroll
      if (it.commissionIds?.length) {
        await ProjectCommission.updateMany(
          { _id: { $in: it.commissionIds }, status: 'approved' },
          { $set: { status: 'included_in_payroll', paidAt: now } },
          opts,
        )
      }

      // 2. Kurangi outstandingAmount Kasbon (mendukung pelunasan penuh maupun cicilan parsial)
      let remainingDed = Number(it.cashAdvanceDeduction || 0)
      if (remainingDed > 0 && it.cashAdvanceIds?.length) {
        const cas = await CashAdvance.find({ _id: { $in: it.cashAdvanceIds } }, null, opts).sort({ createdAt: 1 })
        for (const ca of cas) {
          if (remainingDed <= 0) break
          const currentOut = Number(ca.outstandingAmount || 0)
          if (currentOut <= 0) continue

          const applied = Math.min(currentOut, remainingDed)
          ca.outstandingAmount = currentOut - applied
          remainingDed -= applied
          ca.status = ca.outstandingAmount === 0 ? 'deducted_payroll' : 'partially_settled'
          await ca.save(opts)
        }
      }
    }

    payroll.status = 'paid'
    payroll.paidAt = now
    payroll.bankAccountId = bankAccountId
    if (note)
      payroll.approval.note = payroll.approval.note ? `${payroll.approval.note} | ${note}` : note
    await payroll.save(opts)

    // 3. Auto-post Jurnal Umum Double-Entry (referenceType: 'payroll')
    const salaryExpAcc = await coaJournalService.getAccountByCode('6101', session)
    const commExpAcc = await coaJournalService.getAccountByCode('6102', session)
    const kasbonAcc = await coaJournalService.getAccountByCode('1103', session)
    const taxBpjsAcc = await coaJournalService.getAccountByCode('2105', session)

    const salaryExpenseNet = totalGrossPay - totalCommission - totalUnpaidAndOtherDed
    const lines = []

    if (salaryExpenseNet > 0)
      lines.push({ accountId: salaryExpAcc._id, debit: salaryExpenseNet, credit: 0, memo: `Beban Gaji ${payroll.period}` })
    if (totalCommission > 0)
      lines.push({ accountId: commExpAcc._id, debit: totalCommission, credit: 0, memo: `Komisi Payroll ${payroll.period}` })
    if (totalNetPay > 0)
      lines.push({ accountId: bankAccountId, debit: 0, credit: totalNetPay, memo: `Pembayaran Gaji ${payroll.payrollNumber}` })
    if (totalCashAdvance > 0)
      lines.push({ accountId: kasbonAcc._id, debit: 0, credit: totalCashAdvance, memo: `Potongan Kasbon ${payroll.period}` })
    if (totalTaxAndBpjs > 0)
      lines.push({ accountId: taxBpjsAcc._id, debit: 0, credit: totalTaxAndBpjs, memo: `Potongan PPh 21 & BPJS ${payroll.period}` })

    if (lines.length >= 2) {
      await coaJournalService.postJournalEntry({
        referenceType: 'payroll',
        referenceId: payroll._id,
        description: `Pembayaran Payroll ${payroll.payrollNumber} (${payroll.period})`,
        lines,
        createdBy: actor.id,
        session,
      })
    }

    return payroll._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'hris',
    entityType: 'PayrollPay',
    entityId: paidPayrollId,
    after: { status: 'paid', bankAccountId },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getPayrollById(paidPayrollId)
}

const getMyPayslips = async actor => {
  const paidPayrolls = await Payroll.find({ status: 'paid', isDeleted: false })
    .select('_id payrollNumber period periodStart periodEnd paidAt')
    .sort({ period: -1 })
    .lean()

  if (!paidPayrolls.length) return []

  const payrollIds = paidPayrolls.map(p => p._id)
  return PayrollItem.find({ userId: actor.id, payrollId: { $in: payrollIds } })
    .populate('payrollId', 'payrollNumber period periodStart periodEnd status paidAt')
    .populate('employeeId', 'employeeNumber fullName department position bankName bankAccountNumber')
    .sort({ createdAt: -1 })
    .lean()
}

const getPayrollItemForPdf = async (itemId, actor) => {
  const item = await PayrollItem.findById(itemId)
    .populate('payrollId', 'payrollNumber period periodStart periodEnd status paidAt')
    .populate('employeeId', 'employeeNumber fullName department position bankName bankAccountNumber bankAccountHolder npwp ptkpStatus')
    .lean()

  if (!item)
    throw new ApiError(404, 'Slip gaji tidak ditemukan')

  const isOwner = String(item.userId) === String(actor.id)
  const canReadAllPayroll = hasPermission(actor.permissions, 'hris:payroll:read')

  if (!isOwner && !canReadAllPayroll)
    throw new ApiError(403, 'Anda tidak memiliki akses ke slip gaji ini')

  if (!canReadAllPayroll && item.payrollId?.status !== 'paid')
    throw new ApiError(403, 'Slip gaji baru dapat diunduh setelah Payroll berstatus paid')

  return item
}

const getBpjsConfig = async () => {
  let config = await BpjsConfig.findOne({ code: 'default' }).lean()
  if (!config) {
    const created = await BpjsConfig.create({ code: 'default' })
    config = created.toObject()
  }
  return config
}

const updateBpjsConfig = async (payload, actor, context = {}) => {
  const existing = await BpjsConfig.findOne({ code: 'default' }).lean()
  const updated = await BpjsConfig.findOneAndUpdate(
    { code: 'default' },
    {
      $set: {
        ...payload,
        updatedBy: actor.id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).lean()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'hris',
    entityType: 'BpjsConfig',
    entityId: updated._id,
    before: existing,
    after: updated,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return updated
}

const calculateBpjsEmployeeDeduction = (employee, config) => {
  if (!config || !config.isEnabled)
    return 0

  const base = Number(employee.baseSalary || 0)
    + (config.includeFixedAllowance ? Number(employee.fixedAllowance || 0) : 0)

  if (base <= 0)
    return 0

  let total = 0

  if (employee.bpjsHealthNumber && String(employee.bpjsHealthNumber).trim()) {
    const healthCap = Number(config.healthSalaryCap || 0)
    const healthBase = healthCap > 0 ? Math.min(base, healthCap) : base
    total += (healthBase * Number(config.healthEmployeePercent || 0)) / 100
  }

  if (employee.bpjsEmploymentNumber && String(employee.bpjsEmploymentNumber).trim()) {
    total += (base * Number(config.jhtEmployeePercent || 0)) / 100
    const jpCap = Number(config.jpSalaryCap || 0)
    const jpBase = jpCap > 0 ? Math.min(base, jpCap) : base
    total += (jpBase * Number(config.jpEmployeePercent || 0)) / 100
  }

  return Math.round(total)
}

module.exports = {
  listPayrolls,
  getPayrollById,
  generatePayroll,
  updatePayrollItem,
  submitPayroll,
  approvePayroll,
  rejectPayroll,
  payPayroll,
  getMyPayslips,
  getPayrollItemForPdf,
  getBpjsConfig,
  updateBpjsConfig,
}
