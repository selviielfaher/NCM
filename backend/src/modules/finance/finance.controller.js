const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const coaJournalService = require('./coaJournal.service')
const invoicePaymentService = require('./invoicePayment.service')
const vendorBillService = require('./vendorBill.service')
const caExpService = require('./cashAdvanceExpense.service')
const comPnlService = require('./commissionPnl.service')
const exportService = require('./financeExport.service')
const taxPaymentService = require('./taxPayment.service')
const agingReportService = require('./agingReport.service')
const cashFlowService = require('./cashFlow.service')
const bankAccountService = require('./bankAccount.service')
const accountingPeriodService = require('./accountingPeriod.service')
const fixedAssetService = require('./fixedAsset.service')
const paymentVoucherService = require('./paymentVoucher.service')
const { streamPaymentVoucherPdf } = require('./paymentVoucherPdf.service')

const ctx = req => ({
  ipAddress: req.ip || req.connection?.remoteAddress || '',
  userAgent: req.headers['user-agent'] || '',
})

// ---- COA ----
const listCoa = asyncHandler(async (req, res) => {
  const data = await coaJournalService.listCoa(req.query)
  return sendSuccess(res, { message: 'Daftar COA berhasil diambil', data })
})

const createCoa = asyncHandler(async (req, res) => {
  const data = await coaJournalService.createCoa(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Akun COA berhasil ditambahkan', data })
})

const updateCoa = asyncHandler(async (req, res) => {
  const data = await coaJournalService.updateCoa(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Akun COA berhasil diperbarui', data })
})

// ---- Journals ----
const listJournals = asyncHandler(async (req, res) => {
  const { items, meta } = await coaJournalService.listJournals(req.query)
  return sendSuccess(res, { message: 'Daftar jurnal berhasil diambil', data: items, meta })
})

const getJournalById = asyncHandler(async (req, res) => {
  const data = await coaJournalService.getJournalById(req.params.id)
  return sendSuccess(res, { message: 'Detail jurnal berhasil diambil', data })
})

const createManualJournal = asyncHandler(async (req, res) => {
  const data = await coaJournalService.postJournalEntry({
    ...req.body,
    referenceType: 'manual',
    createdBy: req.user.id,
  })
  return sendSuccess(res, { statusCode: 201, message: 'Jurnal umum berhasil diposting', data })
})

// ---- Invoices & Payments ----
const listInvoices = asyncHandler(async (req, res) => {
  const { items, meta } = await invoicePaymentService.listInvoices(req.query)
  return sendSuccess(res, { message: 'Daftar invoice berhasil diambil', data: items, meta })
})

const getInvoiceById = asyncHandler(async (req, res) => {
  const data = await invoicePaymentService.getInvoiceById(req.params.id)
  return sendSuccess(res, { message: 'Detail invoice berhasil diambil', data })
})

const createInvoice = asyncHandler(async (req, res) => {
  const data = await invoicePaymentService.createInvoice(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Draft invoice berhasil dibuat', data })
})

const updateInvoice = asyncHandler(async (req, res) => {
  const data = await invoicePaymentService.updateInvoice(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Invoice berhasil diperbarui', data })
})

const exportInvoicePdf = asyncHandler(async (req, res) => {
  const inv = await invoicePaymentService.getInvoiceById(req.params.id)
  return exportService.streamInvoicePdf(res, inv)
})

const createPayment = asyncHandler(async (req, res) => {
  const data = await invoicePaymentService.recordPayment(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Pembayaran berhasil dicatat & jurnal diposting', data })
})

// ---- Vendor Bills ----
const listVendorBills = asyncHandler(async (req, res) => {
  const { items, meta } = await vendorBillService.listVendorBills(req.query)
  return sendSuccess(res, { message: 'Daftar vendor bill berhasil diambil', data: items, meta })
})

const createVendorBill = asyncHandler(async (req, res) => {
  const data = await vendorBillService.createVendorBill(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Vendor bill berhasil dibuat', data })
})

const updateVendorBill = asyncHandler(async (req, res) => {
  const data = await vendorBillService.updateVendorBill(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Vendor bill berhasil diperbarui', data })
})

// ---- Cash Advances ----
const listCashAdvances = asyncHandler(async (req, res) => {
  const { items, meta } = await caExpService.listCashAdvances(req.query, req.user)
  return sendSuccess(res, { message: 'Daftar kasbon berhasil diambil', data: items, meta })
})

const createCashAdvance = asyncHandler(async (req, res) => {
  const data = await caExpService.createCashAdvance(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Pengajuan kasbon berhasil dikirim', data })
})

const approveCashAdvance = asyncHandler(async (req, res) => {
  const data = await caExpService.approveCashAdvance(req.params.id, req.body || {}, req.user, ctx(req))
  return sendSuccess(res, { message: 'Persetujuan kasbon berhasil diproses', data })
})

const rejectCashAdvance = asyncHandler(async (req, res) => {
  const data = await caExpService.rejectCashAdvance(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Pengajuan kasbon ditolak', data })
})

const disburseCashAdvance = asyncHandler(async (req, res) => {
  const data = await caExpService.disburseCashAdvance(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Kasbon berhasil dicairkan', data })
})

const settleCashAdvance = asyncHandler(async (req, res) => {
  const data = await caExpService.settleCashAdvance(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Settlement kasbon berhasil dicatat', data })
})

// ---- Expenses ----
const listExpenses = asyncHandler(async (req, res) => {
  const { items, meta } = await caExpService.listExpenses(req.query, req.user)
  return sendSuccess(res, { message: 'Daftar reimburse/expense berhasil diambil', data: items, meta })
})

const createExpense = asyncHandler(async (req, res) => {
  const data = await caExpService.createExpense(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Pengajuan reimburse berhasil dikirim', data })
})

const updateExpense = asyncHandler(async (req, res) => {
  const data = await caExpService.updateExpense(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Status reimburse/expense berhasil diperbarui', data })
})

// ---- Commissions ----
const getCommissionConfigs = asyncHandler(async (req, res) => {
  const data = await comPnlService.getCommissionConfigs()
  return sendSuccess(res, { message: 'Konfigurasi komisi berhasil diambil', data })
})

const updateCommissionConfig = asyncHandler(async (req, res) => {
  const data = await comPnlService.updateCommissionConfig(req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Konfigurasi komisi berhasil diperbarui', data })
})

const listCommissions = asyncHandler(async (req, res) => {
  const data = await comPnlService.listCommissions(req.query, req.user)
  return sendSuccess(res, { message: 'Daftar komisi proyek berhasil diambil', data })
})

const calculateCommissions = asyncHandler(async (req, res) => {
  const data = await comPnlService.calculateProjectCommissions(req.params.projectId, req.body || {}, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Perhitungan komisi proyek berhasil dibuat', data })
})

const approveCommission = asyncHandler(async (req, res) => {
  const data = await comPnlService.approveCommission(req.params.id, req.user, ctx(req))
  return sendSuccess(res, { message: 'Komisi berhasil disetujui', data })
})

const payCommission = asyncHandler(async (req, res) => {
  const data = await comPnlService.payCommission(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Komisi berhasil dibayarkan & jurnal diposting', data })
})

// ---- Project P&L & Exports ----
const getAllProjectsPnl = asyncHandler(async (req, res) => {
  const data = await comPnlService.getAllProjectsPnl(req.query)
  return sendSuccess(res, { message: 'Laporan Laba Rugi seluruh proyek berhasil diambil', data })
})

const exportAllProjectsPnl = asyncHandler(async (req, res) => {
  const { rows } = await comPnlService.getAllProjectsPnl(req.query)
  if (req.query.format === 'xlsx')
    return exportService.streamPnlExcel(res, rows)
  return exportService.streamPnlPdf(res, rows)
})

const getSingleProjectPnl = asyncHandler(async (req, res) => {
  const data = await comPnlService.calculateSingleProjectPnl(req.params.projectId)
  return sendSuccess(res, { message: 'Laporan Laba Rugi proyek berhasil diambil', data })
})

const exportSingleProjectPnl = asyncHandler(async (req, res) => {
  const row = await comPnlService.calculateSingleProjectPnl(req.params.projectId)
  if (req.query.format === 'xlsx')
    return exportService.streamPnlExcel(res, [row])
  return exportService.streamPnlPdf(res, [row], `Laporan Laba Rugi — ${row.projectNumber}`)
})

// ---- Tax Payments (Setor Pajak / PPN) ----
const getTaxSummary = asyncHandler(async (req, res) => {
  const data = await taxPaymentService.getTaxSummary()
  return sendSuccess(res, { data })
})

const listTaxPayments = asyncHandler(async (req, res) => {
  const { items, meta } = await taxPaymentService.listTaxPayments(req.query)
  return sendSuccess(res, { data: items, meta })
})

const createTaxPayment = asyncHandler(async (req, res) => {
  const data = await taxPaymentService.createTaxPayment(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Pengajuan setor pajak berhasil dibuat', data })
})

const approveTaxPayment = asyncHandler(async (req, res) => {
  const data = await taxPaymentService.approveTaxPayment(req.params.id, req.user, ctx(req))
  return sendSuccess(res, { message: 'Pengajuan setor pajak disetujui', data })
})

const rejectTaxPayment = asyncHandler(async (req, res) => {
  const data = await taxPaymentService.rejectTaxPayment(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Pengajuan setor pajak ditolak', data })
})

const payTaxPayment = asyncHandler(async (req, res) => {
  const data = await taxPaymentService.payTaxPayment(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Setoran pajak berhasil dibayarkan & jurnal otomatis tercatat', data })
})

// ---- Aging Report (AR & AP) ----
const getAgingReport = asyncHandler(async (req, res) => {
  const data = await agingReportService.getAgingReport(req.query)
  return sendSuccess(res, { data })
})

const exportAgingReport = asyncHandler(async (req, res) => {
  const report = await agingReportService.getAgingReport(req.query)
  return agingReportService.streamAgingExcel(res, report)
})

// ---- Cash Flow Statement (Laporan Arus Kas) ----
const getCashFlowStatement = asyncHandler(async (req, res) => {
  const data = await cashFlowService.getCashFlowStatement(req.query)
  return sendSuccess(res, { data })
})

const exportCashFlowStatement = asyncHandler(async (req, res) => {
  const report = await cashFlowService.getCashFlowStatement(req.query)
  return cashFlowService.streamCashFlowExcel(res, report)
})

// ---- Multi-Bank Accounts & Transfers ----
const listBankAccounts = asyncHandler(async (req, res) => {
  const data = await bankAccountService.listBankAccounts(req.user)
  return sendSuccess(res, { data })
})

const createBankAccount = asyncHandler(async (req, res) => {
  const data = await bankAccountService.createBankAccount(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Rekening bank/kas berhasil ditambahkan', data })
})

const updateBankAccount = asyncHandler(async (req, res) => {
  const data = await bankAccountService.updateBankAccount(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Rekening bank/kas berhasil diperbarui', data })
})

const transferBankFunds = asyncHandler(async (req, res) => {
  const data = await bankAccountService.transferFunds(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Transfer antar kas/bank berhasil & jurnal tercatat', data })
})

// ---- Accounting Periods (Tutup Buku Bulanan) ----
const listAccountingPeriods = asyncHandler(async (req, res) => {
  const data = await accountingPeriodService.listPeriods()
  return sendSuccess(res, { data })
})

const closeAccountingPeriod = asyncHandler(async (req, res) => {
  const data = await accountingPeriodService.closePeriod(req.body, req.user, ctx(req))
  return sendSuccess(res, { message: `Tutup buku periode ${req.body.period} berhasil`, data })
})

const reopenAccountingPeriod = asyncHandler(async (req, res) => {
  const data = await accountingPeriodService.reopenPeriod(req.body, req.user, ctx(req))
  return sendSuccess(res, { message: `Periode ${req.body.period} dibuka kembali`, data })
})

// ---- Fixed Assets (Aset Tetap & Penyusutan) ----
const listFixedAssets = asyncHandler(async (req, res) => {
  const data = await fixedAssetService.listAssets(req.query)
  return sendSuccess(res, { data })
})

const createFixedAsset = asyncHandler(async (req, res) => {
  const data = await fixedAssetService.createAsset(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Aset tetap berhasil ditambahkan', data })
})

const runFixedAssetDepreciation = asyncHandler(async (req, res) => {
  const data = await fixedAssetService.runMonthlyDepreciation(req.body, req.user, ctx(req))
  return sendSuccess(res, {
    message: data.processedCount > 0
      ? `Penyusutan ${data.processedCount} aset periode ${data.period} berhasil diposting (${data.journalNumber})`
      : `Tidak ada aset yang perlu disusutkan untuk periode ${data.period}`,
    data,
  })
})

const disposeFixedAsset = asyncHandler(async (req, res) => {
  const data = await fixedAssetService.disposeAsset(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Pelepasan aset tetap berhasil dicatat', data })
})

// ---- Payment Vouchers ----
const getPayablePool = asyncHandler(async (req, res) => {
  const data = await paymentVoucherService.getPayablePool()
  return sendSuccess(res, { data })
})

const listPaymentVouchers = asyncHandler(async (req, res) => {
  const { summary, items, meta } = await paymentVoucherService.listVouchers(req.query)
  return sendSuccess(res, { data: { summary, items }, meta })
})

const createPaymentVoucher = asyncHandler(async (req, res) => {
  const data = await paymentVoucherService.createVoucher(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Payment Voucher berhasil dibuat', data })
})

const approvePaymentVoucher = asyncHandler(async (req, res) => {
  const data = await paymentVoucherService.approveVoucher(req.params.id, req.user, ctx(req))
  return sendSuccess(res, { message: 'Payment Voucher disetujui', data })
})

const rejectPaymentVoucher = asyncHandler(async (req, res) => {
  const data = await paymentVoucherService.rejectVoucher(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Payment Voucher ditolak', data })
})

const payPaymentVoucher = asyncHandler(async (req, res) => {
  const data = await paymentVoucherService.payVoucher(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Payment Voucher berhasil dibayarkan & jurnal otomatis tercatat', data })
})

const exportPaymentVoucherPdf = asyncHandler(async (req, res) => {
  const pv = await paymentVoucherService.getVoucherById(req.params.id)
  return streamPaymentVoucherPdf(res, pv)
})

module.exports = {
  listCoa,
  createCoa,
  updateCoa,
  listJournals,
  getJournalById,
  createManualJournal,
  listInvoices,
  getInvoiceById,
  createInvoice,
  updateInvoice,
  exportInvoicePdf,
  createPayment,
  listVendorBills,
  createVendorBill,
  updateVendorBill,
  listCashAdvances,
  createCashAdvance,
  approveCashAdvance,
  rejectCashAdvance,
  disburseCashAdvance,
  settleCashAdvance,
  listExpenses,
  createExpense,
  updateExpense,
  getCommissionConfigs,
  updateCommissionConfig,
  listCommissions,
  calculateCommissions,
  approveCommission,
  payCommission,
  getAllProjectsPnl,
  exportAllProjectsPnl,
  getSingleProjectPnl,
  exportSingleProjectPnl,
  getTaxSummary,
  listTaxPayments,
  createTaxPayment,
  approveTaxPayment,
  rejectTaxPayment,
  payTaxPayment,
  getAgingReport,
  exportAgingReport,
  getCashFlowStatement,
  exportCashFlowStatement,
  listBankAccounts,
  createBankAccount,
  updateBankAccount,
  transferBankFunds,
  listAccountingPeriods,
  closeAccountingPeriod,
  reopenAccountingPeriod,
  listFixedAssets,
  createFixedAsset,
  runFixedAssetDepreciation,
  disposeFixedAsset,
  getPayablePool,
  listPaymentVouchers,
  createPaymentVoucher,
  approvePaymentVoucher,
  rejectPaymentVoucher,
  payPaymentVoucher,
  exportPaymentVoucherPdf,
}
