const Lead = require('../crm/lead.model')
const Quotation = require('../crm/quotation.model')
const Project = require('../project/project.model')
const Task = require('../project/task.model')
const Item = require('../inventory/item.model')
const StockBalance = require('../inventory/stockBalance.model')
const PurchaseOrder = require('../inventory/purchaseOrder.model')
const Invoice = require('../finance/invoice.model')
const VendorBill = require('../finance/vendorBill.model')
const CashAdvance = require('../finance/cashAdvance.model')
const ChartOfAccount = require('../finance/chartOfAccount.model')
const JournalEntry = require('../finance/journalEntry.model')
const commissionPnlService = require('../finance/commissionPnl.service')
const Employee = require('../hris/employee.model')
const Attendance = require('../hris/attendance.model')
const LeaveRequest = require('../hris/leaveRequest.model')
const EmployeeReport = require('../hris/employeeReport.model')
const Payroll = require('../hris/payroll.model')
const leaveReportKpiService = require('../hris/leaveReportKpi.service')

const getTodayWibDate = () => {
  const now = new Date()
  const wibOffsetMs = 7 * 60 * 60 * 1000
  const wibNow = new Date(now.getTime() + wibOffsetMs)
  return new Date(Date.UTC(wibNow.getUTCFullYear(), wibNow.getUTCMonth(), wibNow.getUTCDate()) - wibOffsetMs)
}

const getExecutiveDashboard = async () => {
  const currentPeriod = new Date().toISOString().slice(0, 7)
  const todayWib = getTodayWibDate()

  const [
    leads,
    pendingQuotations,
    projects,
    items,
    stockBalances,
    pendingPos,
    invoices,
    vendorBills,
    pendingCashAdvances,
    pendingPayrolls,
    pnlData,
    activeEmployeesCount,
    todayAttendances,
    pendingLeavesCount,
    kpiDashboard,
  ] = await Promise.all([
    Lead.find({ isDeleted: false }).select('stage estimatedValue').lean(),
    Quotation.countDocuments({ isDeleted: false, status: 'pending_approval' }),
    Project.find({ isDeleted: false })
      .populate('clientId', 'companyName')
      .select('projectNumber name status progressPercent contractValue clientId targetEndDate')
      .sort({ createdAt: -1 })
      .lean(),
    Item.find({ isDeleted: false, isActive: true }).select('sku name unit minStock averageCost').lean(),
    StockBalance.find({}).select('itemId qtyOnHand qtyReserved').lean(),
    PurchaseOrder.countDocuments({ isDeleted: false, status: 'pending_approval' }),
    Invoice.find({ isDeleted: false, status: { $ne: 'void' } }).select('grandTotal paidAmount status').lean(),
    VendorBill.find({ isDeleted: false, status: { $ne: 'void' } }).select('grandTotal paidAmount status').lean(),
    CashAdvance.countDocuments({ isDeleted: false, status: { $in: ['pending_pm', 'pending_finance', 'pending_director'] } }),
    Payroll.countDocuments({ isDeleted: false, status: 'pending_approval' }),
    commissionPnlService.getAllProjectsPnl({ sortBy: 'grossProfit', sortOrder: 'desc' }),
    Employee.countDocuments({ isDeleted: false, status: 'active' }),
    Attendance.find({ attendanceDate: todayWib }).select('workType').lean(),
    LeaveRequest.countDocuments({ isDeleted: false, status: 'pending' }),
    leaveReportKpiService.getKpiDashboard({ period: currentPeriod }),
  ])

  // Cash & Bank (1101) Balance & Monthly Cashflow
  const cashAccount = await ChartOfAccount.findOne({ code: '1101', isDeleted: false }).select('_id').lean()
  let cashBalance = 0
  let monthlyCashIn = 0
  let monthlyCashOut = 0

  if (cashAccount?._id) {
    const monthStart = new Date(`${currentPeriod}-01T00:00:00.000Z`)
    const entries = await JournalEntry.find({
      status: 'posted',
      'lines.accountId': cashAccount._id,
    })
      .select('entryDate lines')
      .lean()

    const cashIdStr = String(cashAccount._id)
    for (const entry of entries) {
      const isThisMonth = entry.entryDate && new Date(entry.entryDate) >= monthStart
      for (const line of entry.lines || []) {
        if (String(line.accountId) !== cashIdStr)
          continue
        const debit = Number(line.debit || 0)
        const credit = Number(line.credit || 0)
        cashBalance += debit - credit
        if (isThisMonth) {
          monthlyCashIn += debit
          monthlyCashOut += credit
        }
      }
    }
  }

  // 1. CRM Pipeline
  const stageCounts = { new: 0, contacted: 0, survey: 0, proposal_sent: 0, negotiation: 0, won: 0, lost: 0 }
  let activePipelineValue = 0
  let wonValue = 0
  for (const l of leads) {
    if (stageCounts[l.stage] !== undefined) stageCounts[l.stage] += 1
    if (!['won', 'lost'].includes(l.stage)) activePipelineValue += Number(l.estimatedValue || 0)
    if (l.stage === 'won') wonValue += Number(l.estimatedValue || 0)
  }

  // 2. Projects
  const projectCounts = { planning: 0, in_progress: 0, on_hold: 0, completed: 0, cancelled: 0 }
  let progressSum = 0
  let activeProjCount = 0
  for (const p of projects) {
    if (projectCounts[p.status] !== undefined) projectCounts[p.status] += 1
    if (p.status === 'in_progress') {
      progressSum += Number(p.progressPercent || 0)
      activeProjCount += 1
    }
  }
  const avgActiveProgress = activeProjCount > 0 ? Math.round(progressSum / activeProjCount) : 0

  // 3. Inventory & Critical Stock
  const stockByItem = new Map()
  for (const sb of stockBalances) {
    const key = String(sb.itemId)
    const cur = stockByItem.get(key) || { onHand: 0, available: 0 }
    cur.onHand += Number(sb.qtyOnHand || 0)
    cur.available += Math.max(0, Number(sb.qtyOnHand || 0) - Number(sb.qtyReserved || 0))
    stockByItem.set(key, cur)
  }

  let totalInventoryValue = 0
  const lowStockItems = []
  for (const it of items) {
    const bal = stockByItem.get(String(it._id)) || { onHand: 0, available: 0 }
    totalInventoryValue += bal.onHand * Number(it.averageCost || 0)
    if (Number(it.minStock || 0) > 0 && bal.available <= Number(it.minStock)) {
      lowStockItems.push({
        sku: it.sku,
        name: it.name,
        unit: it.unit,
        available: bal.available,
        minStock: it.minStock,
      })
    }
  }

  // 4. Finance AR / AP & P&L
  const totalInvoiced = invoices.reduce((s, i) => s + Number(i.grandTotal || 0), 0)
  const totalArCollected = invoices.reduce((s, i) => s + Number(i.paidAmount || 0), 0)
  const outstandingAr = Math.max(0, totalInvoiced - totalArCollected)

  const totalApBilled = vendorBills.reduce((s, b) => s + Number(b.grandTotal || 0), 0)
  const totalApPaid = vendorBills.reduce((s, b) => s + Number(b.paidAmount || 0), 0)
  const outstandingAp = Math.max(0, totalApBilled - totalApPaid)

  const monthlyNetCashflow = monthlyCashIn - monthlyCashOut
  const netLiquidity = cashBalance + outstandingAr - outstandingAp

  let cashflowHealth = 'healthy'
  let cashflowHealthLabel = 'Sehat'
  if (cashBalance <= 0 || (netLiquidity < 0 && monthlyNetCashflow < 0)) {
    cashflowHealth = 'critical'
    cashflowHealthLabel = 'Kritis'
  } else if (cashBalance < outstandingAp || monthlyNetCashflow < 0) {
    cashflowHealth = 'warning'
    cashflowHealthLabel = 'Waspada'
  }

  // 5. HRIS
  const onsiteTodayCount = todayAttendances.filter(a => a.workType === 'onsite_project').length

  return {
    generatedAt: new Date().toISOString(),
    period: currentPeriod,
    finance: {
      totalRevenueExTax: pnlData.summary.totalRevenueExTax,
      totalProjectCost: pnlData.summary.totalCost,
      totalGrossProfit: pnlData.summary.totalGrossProfit,
      averageMarginPercent: pnlData.summary.averageMarginPercent,
      totalArCollected,
      outstandingAr,
      outstandingAp,
      cashBalance,
      monthlyCashIn,
      monthlyCashOut,
      monthlyNetCashflow,
      netLiquidity,
      cashflowHealth,
      cashflowHealthLabel,
      topProjectsPnl: pnlData.rows.slice(0, 5),
    },
    crm: {
      totalLeads: leads.length,
      activeLeads: leads.filter(l => !['won', 'lost'].includes(l.stage)).length,
      activePipelineValue,
      wonValue,
      stageCounts,
    },
    project: {
      totalProjects: projects.length,
      counts: projectCounts,
      avgActiveProgress,
      recentProjects: projects.slice(0, 5),
    },
    inventory: {
      totalSkus: items.length,
      totalInventoryValue: Math.round(totalInventoryValue),
      lowStockCount: lowStockItems.length,
      lowStockItems: lowStockItems.slice(0, 5),
    },
    hris: {
      activeEmployees: activeEmployeesCount,
      checkedInToday: todayAttendances.length,
      onsiteToday: onsiteTodayCount,
      pendingLeaves: pendingLeavesCount,
      departmentKpis: kpiDashboard.departments,
      topEmployeesKpi: kpiDashboard.employees.slice(0, 5),
    },
    pendingApprovals: {
      quotations: pendingQuotations,
      purchaseOrders: pendingPos,
      cashAdvances: pendingCashAdvances,
      payrolls: pendingPayrolls,
      leaves: pendingLeavesCount,
      total: pendingQuotations + pendingPos + pendingCashAdvances + pendingPayrolls + pendingLeavesCount,
    },
  }
}

const getPersonalDashboard = async actor => {
  const todayWib = getTodayWibDate()

  const [emp, todayAttendance, myTasksCount, pendingLeaves, myCashAdvances, myReportsCount] = await Promise.all([
    Employee.findOne({ userId: actor.id, isDeleted: false }).select('employeeNumber fullName department position leaveBalance').lean(),
    Attendance.findOne({ userId: actor.id, attendanceDate: todayWib }).lean(),
    Task.countDocuments({ assigneeId: actor.id, isDeleted: false, status: { $ne: 'done' } }),
    LeaveRequest.countDocuments({ userId: actor.id, isDeleted: false, status: 'pending' }),
    CashAdvance.find({ requesterId: actor.id, isDeleted: false, status: { $in: ['disbursed', 'partially_settled'] } })
      .select('advanceNumber outstandingAmount status')
      .lean(),
    EmployeeReport.countDocuments({ userId: actor.id, isDeleted: false }),
  ])

  const totalOutstandingKasbon = myCashAdvances.reduce((s, c) => s + Math.max(0, Number(c.outstandingAmount || 0)), 0)

  return {
    employee: emp || null,
    checkedInToday: Boolean(todayAttendance?.clockIn?.time),
    checkedOutToday: Boolean(todayAttendance?.clockOut?.time),
    todayWorkType: todayAttendance?.workType || null,
    openTasksCount: myTasksCount,
    pendingLeavesCount: pendingLeaves,
    outstandingKasbonAmount: totalOutstandingKasbon,
    totalReportsSubmitted: myReportsCount,
  }
}

module.exports = {
  getExecutiveDashboard,
  getPersonalDashboard,
}
