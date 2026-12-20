const express = require('express')
const ctrl = require('./finance.controller')
const budgetPettyCashCtrl = require('./budgetPettyCash.controller')
const shareholderCtrl = require('./shareholderStatement.controller')
const {
  idParamSchema,
  projectIdParamSchema,
  createCoaSchema,
  updateCoaSchema,
  createJournalSchema,
  createInvoiceSchema,
  updateInvoiceSchema,
  createPaymentSchema,
  createVendorBillSchema,
  updateVendorBillSchema,
  createCashAdvanceSchema,
  approveCashAdvanceSchema,
  rejectNoteSchema,
  disburseCashAdvanceSchema,
  settleCashAdvanceSchema,
  createExpenseSchema,
  updateExpenseSchema,
  updateCommissionConfigSchema,
  calculateCommissionSchema,
  payCommissionSchema,
  upsertBudgetSchema,
  upsertAnnualBudgetSchema,
  pettyCashTopupSchema,
  pettyCashExpenseSchema,
  createShareholderSchema,
  updateShareholderSchema,
  distributeDividendSchema,
  createTaxPaymentSchema,
  payTaxPaymentSchema,
  createBankAccountSchema,
  updateBankAccountSchema,
  transferBankFundsSchema,
  accountingPeriodActionSchema,
  createFixedAssetSchema,
  depreciateFixedAssetsSchema,
  disposeFixedAssetSchema,
  createPaymentVoucherSchema,
  payPaymentVoucherSchema,
} = require('./finance.validation')
const validate = require('../../middlewares/validate.middleware')
const { verifyToken } = require('../../middlewares/auth.middleware')
const { requirePermission } = require('../../middlewares/rbac.middleware')

const router = express.Router()

router.use(verifyToken)

// COA
router.get('/coa', requirePermission('finance:coa:read'), ctrl.listCoa)
router.post('/coa', requirePermission('finance:coa:create'), validate(createCoaSchema), ctrl.createCoa)
router.put('/coa/:id', requirePermission('finance:coa:update'), validate(idParamSchema, 'params'), validate(updateCoaSchema), ctrl.updateCoa)

// Journals
router.get('/journals', requirePermission('finance:ledger:read'), ctrl.listJournals)
router.get('/journals/:id', requirePermission('finance:ledger:read'), validate(idParamSchema, 'params'), ctrl.getJournalById)
router.post('/journals', requirePermission('finance:ledger:create'), validate(createJournalSchema), ctrl.createManualJournal)

// Invoices & Payments
router.get('/invoices', requirePermission('finance:invoice:read'), ctrl.listInvoices)
router.get('/invoices/:id', requirePermission('finance:invoice:read'), validate(idParamSchema, 'params'), ctrl.getInvoiceById)
router.post('/invoices', requirePermission('finance:invoice:create'), validate(createInvoiceSchema), ctrl.createInvoice)
router.put('/invoices/:id', requirePermission('finance:invoice:update'), validate(idParamSchema, 'params'), validate(updateInvoiceSchema), ctrl.updateInvoice)
router.get('/invoices/:id/pdf', requirePermission('finance:invoice:export'), validate(idParamSchema, 'params'), ctrl.exportInvoicePdf)
router.post('/payments', requirePermission('finance:payment:create'), validate(createPaymentSchema), ctrl.createPayment)

// Vendor Bills (AP & Subcon)
router.get('/vendor-bills', requirePermission('finance:bill:read'), ctrl.listVendorBills)
router.post('/vendor-bills', requirePermission('finance:bill:create'), validate(createVendorBillSchema), ctrl.createVendorBill)
router.put('/vendor-bills/:id', requirePermission('finance:bill:update'), validate(idParamSchema, 'params'), validate(updateVendorBillSchema), ctrl.updateVendorBill)

// Cash Advances (Kasbon)
router.get('/cash-advances', requirePermission('finance:cash_advance:read'), ctrl.listCashAdvances)
router.post('/cash-advances', requirePermission('finance:cash_advance:create'), validate(createCashAdvanceSchema), ctrl.createCashAdvance)
router.post('/cash-advances/:id/approve', requirePermission('finance:cash_advance:approve'), validate(idParamSchema, 'params'), validate(approveCashAdvanceSchema), ctrl.approveCashAdvance)
router.post('/cash-advances/:id/reject', requirePermission('finance:cash_advance:approve'), validate(idParamSchema, 'params'), validate(rejectNoteSchema), ctrl.rejectCashAdvance)
router.post('/cash-advances/:id/disburse', requirePermission('finance:cash_advance:disburse'), validate(idParamSchema, 'params'), validate(disburseCashAdvanceSchema), ctrl.disburseCashAdvance)
router.post('/cash-advances/:id/settle', requirePermission('finance:cash_advance:create'), validate(idParamSchema, 'params'), validate(settleCashAdvanceSchema), ctrl.settleCashAdvance)

// Expenses / Reimburse
router.get('/expenses', requirePermission('finance:expense:read'), ctrl.listExpenses)
router.post('/expenses', requirePermission('finance:expense:create'), validate(createExpenseSchema), ctrl.createExpense)
router.put('/expenses/:id', requirePermission(['finance:expense:update', 'finance:expense:approve']), validate(idParamSchema, 'params'), validate(updateExpenseSchema), ctrl.updateExpense)

// Commissions
router.get('/commissions/config', requirePermission('finance:commission:config'), ctrl.getCommissionConfigs)
router.put('/commissions/config', requirePermission('finance:commission:config'), validate(updateCommissionConfigSchema), ctrl.updateCommissionConfig)
router.get('/commissions', requirePermission('finance:commission:read'), ctrl.listCommissions)
router.post('/commissions/calculate/:projectId', requirePermission('finance:commission:create'), validate(projectIdParamSchema, 'params'), validate(calculateCommissionSchema), ctrl.calculateCommissions)
router.post('/commissions/:id/approve', requirePermission('finance:commission:approve'), validate(idParamSchema, 'params'), ctrl.approveCommission)
router.post('/commissions/:id/pay', requirePermission('finance:commission:approve'), validate(idParamSchema, 'params'), validate(payCommissionSchema), ctrl.payCommission)

// Reports (Project P&L + Aging AR/AP + PDF/Excel Export)
router.get('/reports/aging', requirePermission('finance:report:read'), ctrl.getAgingReport)
router.get('/reports/aging/export', requirePermission('finance:report:export'), ctrl.exportAgingReport)
router.get('/reports/cash-flow', requirePermission('finance:report:read'), ctrl.getCashFlowStatement)
router.get('/reports/cash-flow/export', requirePermission('finance:report:export'), ctrl.exportCashFlowStatement)
router.get('/reports/project-pnl', requirePermission('finance:report:read'), ctrl.getAllProjectsPnl)
router.get('/reports/project-pnl/export', requirePermission('finance:report:export'), ctrl.exportAllProjectsPnl)
router.get('/reports/project-pnl/:projectId', requirePermission('finance:report:read'), validate(projectIdParamSchema, 'params'), ctrl.getSingleProjectPnl)
router.get('/reports/project-pnl/:projectId/export', requirePermission('finance:report:export'), validate(projectIdParamSchema, 'params'), ctrl.exportSingleProjectPnl)

// Operational Budgets (Non-Proyek)
router.get('/budgets/annual', requirePermission('finance:budget:read'), budgetPettyCashCtrl.getAnnualBudgets)
router.post('/budgets/annual', requirePermission('finance:budget:manage'), validate(upsertAnnualBudgetSchema), budgetPettyCashCtrl.upsertAnnualBudget)
router.delete('/budgets/annual', requirePermission('finance:budget:manage'), budgetPettyCashCtrl.deleteAnnualBudget)
router.get('/budgets', requirePermission('finance:budget:read'), budgetPettyCashCtrl.listBudgets)
router.post('/budgets', requirePermission('finance:budget:manage'), validate(upsertBudgetSchema), budgetPettyCashCtrl.upsertBudget)
router.delete('/budgets/:id', requirePermission('finance:budget:manage'), validate(idParamSchema, 'params'), budgetPettyCashCtrl.deleteBudget)

// Petty Cash (Kas Kecil)
router.get('/petty-cash', requirePermission('finance:petty_cash:read'), budgetPettyCashCtrl.getPettyCashOverview)
router.post('/petty-cash/topup', requirePermission('finance:petty_cash:create'), validate(pettyCashTopupSchema), budgetPettyCashCtrl.topupPettyCash)
router.post('/petty-cash/expense', requirePermission('finance:petty_cash:create'), validate(pettyCashExpenseSchema), budgetPettyCashCtrl.recordPettyCashExpense)

// Company Statements (Income Statement & Balance Sheet)
router.get('/reports/company-statements', requirePermission('finance:report:read'), shareholderCtrl.getCompanyStatements)

// Shareholders & Dividends
router.get('/shareholders', requirePermission(['finance:report:read', 'core:dashboard:executive']), shareholderCtrl.listShareholders)
router.post('/shareholders', requirePermission(['core:dashboard:executive', 'finance:coa:create']), validate(createShareholderSchema), shareholderCtrl.createShareholder)
router.put('/shareholders/:id', requirePermission(['core:dashboard:executive', 'finance:coa:update']), validate(idParamSchema, 'params'), validate(updateShareholderSchema), shareholderCtrl.updateShareholder)
router.delete('/shareholders/:id', requirePermission(['core:dashboard:executive']), validate(idParamSchema, 'params'), shareholderCtrl.deleteShareholder)
router.get('/dividends', requirePermission(['finance:report:read', 'core:dashboard:executive']), shareholderCtrl.listDividends)
router.post('/dividends', requirePermission(['core:dashboard:executive']), validate(distributeDividendSchema), shareholderCtrl.distributeDividend)

// Tax Payments (Setor Pajak / PPN)
router.get('/tax-payments/summary', requirePermission('finance:ledger:read'), ctrl.getTaxSummary)
router.get('/tax-payments', requirePermission('finance:ledger:read'), ctrl.listTaxPayments)
router.post('/tax-payments', requirePermission('finance:ledger:create'), validate(createTaxPaymentSchema), ctrl.createTaxPayment)
router.post('/tax-payments/:id/approve', requirePermission('finance:expense:approve'), validate(idParamSchema, 'params'), ctrl.approveTaxPayment)
router.post('/tax-payments/:id/reject', requirePermission('finance:expense:approve'), validate(idParamSchema, 'params'), validate(rejectNoteSchema), ctrl.rejectTaxPayment)
router.post('/tax-payments/:id/pay', requirePermission('finance:payment:create'), validate(idParamSchema, 'params'), validate(payTaxPaymentSchema), ctrl.payTaxPayment)

// Multi-Bank Accounts & Transfers
router.get('/bank-accounts', requirePermission('finance:ledger:read'), ctrl.listBankAccounts)
router.post('/bank-accounts', requirePermission('finance:coa:create'), validate(createBankAccountSchema), ctrl.createBankAccount)
router.put('/bank-accounts/:id', requirePermission('finance:coa:update'), validate(idParamSchema, 'params'), validate(updateBankAccountSchema), ctrl.updateBankAccount)
router.post('/bank-accounts/transfer', requirePermission('finance:payment:create'), validate(transferBankFundsSchema), ctrl.transferBankFunds)

// Accounting Periods (Tutup Buku Bulanan)
router.get('/periods', requirePermission('finance:ledger:read'), ctrl.listAccountingPeriods)
router.post('/periods/close', requirePermission('finance:coa:update'), validate(accountingPeriodActionSchema), ctrl.closeAccountingPeriod)
router.post('/periods/reopen', requirePermission('finance:coa:update'), validate(accountingPeriodActionSchema), ctrl.reopenAccountingPeriod)

// Fixed Assets (Aset Tetap & Penyusutan)
router.get('/fixed-assets', requirePermission('finance:ledger:read'), ctrl.listFixedAssets)
router.post('/fixed-assets', requirePermission('finance:coa:create'), validate(createFixedAssetSchema), ctrl.createFixedAsset)
router.post('/fixed-assets/depreciate', requirePermission('finance:ledger:create'), validate(depreciateFixedAssetsSchema), ctrl.runFixedAssetDepreciation)
router.post('/fixed-assets/:id/dispose', requirePermission('finance:coa:update'), validate(idParamSchema, 'params'), validate(disposeFixedAssetSchema), ctrl.disposeFixedAsset)

// Payment Vouchers
router.get('/payment-vouchers/pool', requirePermission('finance:ledger:read'), ctrl.getPayablePool)
router.get('/payment-vouchers', requirePermission('finance:ledger:read'), ctrl.listPaymentVouchers)
router.post('/payment-vouchers', requirePermission('finance:ledger:create'), validate(createPaymentVoucherSchema), ctrl.createPaymentVoucher)
router.get('/payment-vouchers/:id/pdf', requirePermission('finance:ledger:read'), validate(idParamSchema, 'params'), ctrl.exportPaymentVoucherPdf)
router.post('/payment-vouchers/:id/approve', requirePermission('finance:expense:approve'), validate(idParamSchema, 'params'), ctrl.approvePaymentVoucher)
router.post('/payment-vouchers/:id/reject', requirePermission('finance:expense:approve'), validate(idParamSchema, 'params'), validate(rejectNoteSchema), ctrl.rejectPaymentVoucher)
router.post('/payment-vouchers/:id/pay', requirePermission('finance:payment:create'), validate(idParamSchema, 'params'), validate(payPaymentVoucherSchema), ctrl.payPaymentVoucher)

module.exports = router
