const Employee = require('./employee.model')
const EmployeeReport = require('./employeeReport.model')
const Attendance = require('./attendance.model')
const LeaveRequest = require('./leaveRequest.model')
const Lead = require('../crm/lead.model')
const Quotation = require('../crm/quotation.model')
const Project = require('../project/project.model')
const Task = require('../project/task.model')
const WorkReport = require('../project/workReport.model')
const StockMovement = require('../inventory/stockMovement.model')
const StockBalance = require('../inventory/stockBalance.model')
const PurchaseOrder = require('../inventory/purchaseOrder.model')
const Invoice = require('../finance/invoice.model')
const Payment = require('../finance/payment.model')
const Expense = require('../finance/expense.model')

const formatIdr = amount => `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(Number(amount) || 0))}`

const normalizeDateRange = (periodStart, periodEnd) => {
  const start = new Date(periodStart)
  start.setUTCHours(0, 0, 0, 0)
  const end = new Date(periodEnd || periodStart)
  end.setUTCHours(23, 59, 59, 999)
  return { start, end }
}

const buildDivisionAutoSummary = async ({ department, userId, periodStart, periodEnd }) => {
  const { start, end } = normalizeDateRange(periodStart, periodEnd)
  const metrics = []
  const suggestedTasks = []

  if (department === 'sales') {
    const [newLeads, wonLeads, quotations] = await Promise.all([
      Lead.find({ ownerId: userId, isDeleted: false, createdAt: { $gte: start, $lte: end } })
        .select('title estimatedValue stage')
        .lean(),
      Lead.find({ ownerId: userId, isDeleted: false, stage: 'won', updatedAt: { $gte: start, $lte: end } })
        .select('title estimatedValue')
        .lean(),
      Quotation.find({ ownerId: userId, isDeleted: false, issueDate: { $gte: start, $lte: end } })
        .select('quotationNumber status grandTotal')
        .lean(),
    ])

    const wonValue = wonLeads.reduce((s, l) => s + Number(l.estimatedValue || 0), 0)
    const quotValue = quotations.reduce((s, q) => s + Number(q.grandTotal || 0), 0)

    metrics.push(
      { key: 'new_leads', label: 'Lead Baru', value: newLeads.length, formattedValue: `${newLeads.length} lead` },
      { key: 'won_leads', label: 'Deal Won', value: wonLeads.length, formattedValue: `${wonLeads.length} deal (${formatIdr(wonValue)})` },
      { key: 'quotations', label: 'Quotation Terbit', value: quotations.length, formattedValue: `${quotations.length} dok (${formatIdr(quotValue)})` },
    )

    for (const q of quotations.slice(0, 5))
      suggestedTasks.push(`Quotation ${q.quotationNumber} (${q.status}) — ${formatIdr(q.grandTotal)}`)
    for (const l of wonLeads.slice(0, 5))
      suggestedTasks.push(`Deal Won: ${l.title} (${formatIdr(l.estimatedValue)})`)
  } else if (department === 'project' || department === 'engineering') {
    const [doneTasks, activeTasks, workReports, activeProjects] = await Promise.all([
      Task.find({ assigneeId: userId, isDeleted: false, status: 'done', updatedAt: { $gte: start, $lte: end } })
        .populate('projectId', 'projectNumber name')
        .select('title projectId')
        .lean(),
      Task.countDocuments({ assigneeId: userId, isDeleted: false, status: { $in: ['todo', 'in_progress', 'review'] } }),
      WorkReport.find({ technicianId: userId, isDeleted: false, reportDate: { $gte: start, $lte: end } })
        .select('reportNumber workSummary workType')
        .lean(),
      department === 'project'
        ? Project.countDocuments({ pmId: userId, isDeleted: false, status: 'in_progress' })
        : Promise.resolve(0),
    ])

    metrics.push(
      { key: 'tasks_done', label: 'Task Selesai', value: doneTasks.length, formattedValue: `${doneTasks.length} task` },
      { key: 'tasks_active', label: 'Task Aktif', value: activeTasks, formattedValue: `${activeTasks} task` },
      { key: 'work_reports', label: 'Work Report Lapangan', value: workReports.length, formattedValue: `${workReports.length} laporan` },
    )
    if (department === 'project') {
      metrics.push({
        key: 'active_projects',
        label: 'Proyek Dikelola',
        value: activeProjects,
        formattedValue: `${activeProjects} proyek`,
      })
    }

    for (const t of doneTasks.slice(0, 6)) {
      const prefix = t.projectId?.projectNumber ? `[${t.projectId.projectNumber}] ` : ''
      suggestedTasks.push(`${prefix}${t.title}`)
    }
    for (const wr of workReports.slice(0, 4))
      suggestedTasks.push(`[${wr.reportNumber}] ${wr.workSummary}`)
  } else if (department === 'warehouse') {
    const [movements, posCreated, lowStockRows] = await Promise.all([
      StockMovement.find({ movementDate: { $gte: start, $lte: end } })
        .select('movementNumber movementType items')
        .lean(),
      PurchaseOrder.countDocuments({ isDeleted: false, orderDate: { $gte: start, $lte: end } }),
      StockBalance.find({}).populate('itemId', 'minStock').lean(),
    ])

    const inCount = movements.filter(m => m.movementType === 'in_po').length
    const outCount = movements.filter(m => m.movementType === 'out_project').length
    const adjCount = movements.filter(m => ['adjustment', 'transfer', 'return_project_good', 'return_project_defective'].includes(m.movementType)).length
    const lowStockCount = lowStockRows.filter(b => b.itemId && b.qtyOnHand <= (b.itemId.minStock || 0)).length

    metrics.push(
      { key: 'stock_in', label: 'Stock In (PO)', value: inCount, formattedValue: `${inCount} transaksi` },
      { key: 'stock_out', label: 'Stock Out (Proyek)', value: outCount, formattedValue: `${outCount} transaksi` },
      { key: 'stock_other', label: 'Adjustment / Retur / Transfer', value: adjCount, formattedValue: `${adjCount} transaksi` },
      { key: 'po_created', label: 'Purchase Order', value: posCreated, formattedValue: `${posCreated} PO` },
      { key: 'low_stock', label: 'Item Low Stock', value: lowStockCount, formattedValue: `${lowStockCount} item` },
    )

    for (const m of movements.slice(0, 6))
      suggestedTasks.push(`${m.movementNumber} (${m.movementType}) — ${m.items?.length || 0} item`)
  } else if (department === 'finance') {
    const [invoices, payments, expenses] = await Promise.all([
      Invoice.find({ isDeleted: false, issueDate: { $gte: start, $lte: end } })
        .select('invoiceNumber grandTotal status')
        .lean(),
      Payment.find({ isDeleted: false, paymentDate: { $gte: start, $lte: end } })
        .select('paymentNumber amount')
        .lean(),
      Expense.find({ isDeleted: false, expenseDate: { $gte: start, $lte: end } })
        .select('expenseNumber amount status')
        .lean(),
    ])

    const invTotal = invoices.reduce((s, i) => s + Number(i.grandTotal || 0), 0)
    const payTotal = payments.reduce((s, p) => s + Number(p.amount || 0), 0)
    const expTotal = expenses.reduce((s, e) => s + Number(e.amount || 0), 0)

    metrics.push(
      { key: 'invoices_issued', label: 'Invoice Terbit', value: invoices.length, formattedValue: `${invoices.length} (${formatIdr(invTotal)})` },
      { key: 'payments_received', label: 'Pembayaran Masuk', value: payments.length, formattedValue: `${payments.length} (${formatIdr(payTotal)})` },
      { key: 'expenses', label: 'Biaya / Expense', value: expenses.length, formattedValue: `${expenses.length} (${formatIdr(expTotal)})` },
    )

    for (const inv of invoices.slice(0, 5))
      suggestedTasks.push(`Invoice ${inv.invoiceNumber} — ${formatIdr(inv.grandTotal)}`)
  } else if (department === 'hr') {
    const [presentCount, leavesCount, reportsSubmitted, reportsReviewed] = await Promise.all([
      Attendance.countDocuments({ attendanceDate: { $gte: start, $lte: end }, status: 'present' }),
      LeaveRequest.countDocuments({ isDeleted: false, createdAt: { $gte: start, $lte: end } }),
      EmployeeReport.countDocuments({ isDeleted: false, periodStart: { $gte: start, $lte: end }, status: 'submitted' }),
      EmployeeReport.countDocuments({ isDeleted: false, periodStart: { $gte: start, $lte: end }, status: 'reviewed' }),
    ])

    metrics.push(
      { key: 'attendance_present', label: 'Total Absensi Hadir', value: presentCount, formattedValue: `${presentCount} record` },
      { key: 'leave_requests', label: 'Pengajuan Cuti', value: leavesCount, formattedValue: `${leavesCount} pengajuan` },
      { key: 'reports_pending', label: 'Report Menunggu Review', value: reportsSubmitted, formattedValue: `${reportsSubmitted} laporan` },
      { key: 'reports_reviewed', label: 'Report Direview', value: reportsReviewed, formattedValue: `${reportsReviewed} laporan` },
    )
  } else {
    // management
    const [activeProjects, wonLeads, invoices, pendingReports] = await Promise.all([
      Project.countDocuments({ isDeleted: false, status: 'in_progress' }),
      Lead.countDocuments({ isDeleted: false, stage: 'won', updatedAt: { $gte: start, $lte: end } }),
      Invoice.countDocuments({ isDeleted: false, issueDate: { $gte: start, $lte: end } }),
      EmployeeReport.countDocuments({ isDeleted: false, status: 'submitted' }),
    ])

    metrics.push(
      { key: 'active_projects', label: 'Proyek Berjalan', value: activeProjects, formattedValue: `${activeProjects} proyek` },
      { key: 'won_leads', label: 'Deal Won Periode Ini', value: wonLeads, formattedValue: `${wonLeads} deal` },
      { key: 'invoices_issued', label: 'Invoice Terbit', value: invoices, formattedValue: `${invoices} invoice` },
      { key: 'pending_reports', label: 'Report Menunggu Review', value: pendingReports, formattedValue: `${pendingReports} laporan` },
    )
  }

  return {
    department,
    periodStart: start,
    periodEnd: end,
    generatedAt: new Date(),
    metrics,
    suggestedTasks,
  }
}

const getReportCompliance = async ({ reportType = 'daily', periodStart, periodEnd, department } = {}) => {
  const { start, end } = normalizeDateRange(periodStart || new Date(), periodEnd || periodStart || new Date())

  const empFilter = { status: 'active', isDeleted: false }
  if (department)
    empFilter.department = department

  const reportFilter = {
    isDeleted: false,
    reportType,
    periodStart: { $lte: end },
    periodEnd: { $gte: start },
  }
  if (department)
    reportFilter.department = department

  const [employees, reports] = await Promise.all([
    Employee.find(empFilter).select('employeeNumber fullName department position userId').sort({ department: 1, fullName: 1 }).lean(),
    EmployeeReport.find(reportFilter).select('employeeId reportNumber status rating reviewedAt createdAt').lean(),
  ])

  const reportByEmp = new Map()
  for (const r of reports) {
    const key = String(r.employeeId)
    const existing = reportByEmp.get(key)
    const rank = { reviewed: 3, submitted: 2, draft: 1 }
    if (!existing || (rank[r.status] || 0) > (rank[existing.status] || 0))
      reportByEmp.set(key, r)
  }

  const deptMap = new Map()
  const employeeItems = employees.map(emp => {
    const rep = reportByEmp.get(String(emp._id)) || null
    const complianceStatus = rep ? rep.status : 'missing'

    if (!deptMap.has(emp.department)) {
      deptMap.set(emp.department, {
        department: emp.department,
        totalEmployees: 0,
        reviewedCount: 0,
        submittedCount: 0,
        draftCount: 0,
        missingCount: 0,
        complianceRate: 0,
      })
    }

    const d = deptMap.get(emp.department)
    d.totalEmployees += 1
    if (complianceStatus === 'reviewed') {
      d.reviewedCount += 1
      d.submittedCount += 1
    } else if (complianceStatus === 'submitted') {
      d.submittedCount += 1
    } else if (complianceStatus === 'draft') {
      d.draftCount += 1
    } else {
      d.missingCount += 1
    }

    return {
      employeeId: emp._id,
      employeeNumber: emp.employeeNumber,
      fullName: emp.fullName,
      department: emp.department,
      position: emp.position,
      complianceStatus,
      reportId: rep?._id || null,
      reportNumber: rep?.reportNumber || null,
      rating: rep?.rating || null,
    }
  })

  const departments = Array.from(deptMap.values()).map(d => ({
    ...d,
    complianceRate: d.totalEmployees > 0 ? Number(((d.submittedCount / d.totalEmployees) * 100).toFixed(1)) : 0,
  }))

  const totalEmployees = employeeItems.length
  const submittedCount = departments.reduce((s, d) => s + d.submittedCount, 0)
  const reviewedCount = departments.reduce((s, d) => s + d.reviewedCount, 0)
  const draftCount = departments.reduce((s, d) => s + d.draftCount, 0)
  const missingCount = departments.reduce((s, d) => s + d.missingCount, 0)

  return {
    reportType,
    periodStart: start,
    periodEnd: end,
    summary: {
      totalEmployees,
      submittedCount,
      reviewedCount,
      draftCount,
      missingCount,
      complianceRate: totalEmployees > 0 ? Number(((submittedCount / totalEmployees) * 100).toFixed(1)) : 0,
    },
    departments,
    employees: employeeItems,
  }
}

module.exports = {
  buildDivisionAutoSummary,
  getReportCompliance,
}
