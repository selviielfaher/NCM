import api from '@/utils/api'

export const financeService = {
  // COA
  getCoa(params) {
    return api.get('/finance/coa', { params }).then(res => res.data)
  },
  createCoa(payload) {
    return api.post('/finance/coa', payload).then(res => res.data)
  },
  updateCoa(id, payload) {
    return api.put(`/finance/coa/${id}`, payload).then(res => res.data)
  },

  // Journals
  getJournals(params) {
    return api.get('/finance/journals', { params }).then(res => res.data)
  },
  createJournal(payload) {
    return api.post('/finance/journals', payload).then(res => res.data)
  },

  // Invoices & Payments
  getInvoices(params) {
    return api.get('/finance/invoices', { params }).then(res => res.data)
  },
  getInvoiceById(id) {
    return api.get(`/finance/invoices/${id}`).then(res => res.data)
  },
  createInvoice(payload) {
    return api.post('/finance/invoices', payload).then(res => res.data)
  },
  updateInvoice(id, payload) {
    return api.put(`/finance/invoices/${id}`, payload).then(res => res.data)
  },
  downloadInvoicePdf(id) {
    return api.get(`/finance/invoices/${id}/pdf`, { responseType: 'blob' })
  },
  createPayment(payload) {
    return api.post('/finance/payments', payload).then(res => res.data)
  },

  // Vendor Bills
  getVendorBills(params) {
    return api.get('/finance/vendor-bills', { params }).then(res => res.data)
  },
  createVendorBill(payload) {
    return api.post('/finance/vendor-bills', payload).then(res => res.data)
  },
  updateVendorBill(id, payload) {
    return api.put(`/finance/vendor-bills/${id}`, payload).then(res => res.data)
  },

  // Cash Advances
  getCashAdvances(params) {
    return api.get('/finance/cash-advances', { params }).then(res => res.data)
  },
  createCashAdvance(payload) {
    return api.post('/finance/cash-advances', payload).then(res => res.data)
  },
  approveCashAdvance(id, payload = {}) {
    return api.post(`/finance/cash-advances/${id}/approve`, payload).then(res => res.data)
  },
  rejectCashAdvance(id, payload) {
    return api.post(`/finance/cash-advances/${id}/reject`, payload).then(res => res.data)
  },
  disburseCashAdvance(id, payload) {
    return api.post(`/finance/cash-advances/${id}/disburse`, payload).then(res => res.data)
  },
  settleCashAdvance(id, payload) {
    return api.post(`/finance/cash-advances/${id}/settle`, payload).then(res => res.data)
  },

  // Expenses
  getExpenses(params) {
    return api.get('/finance/expenses', { params }).then(res => res.data)
  },
  createExpense(payload) {
    return api.post('/finance/expenses', payload).then(res => res.data)
  },
  updateExpense(id, payload) {
    return api.put(`/finance/expenses/${id}`, payload).then(res => res.data)
  },

  // Commissions
  getCommissionConfigs() {
    return api.get('/finance/commissions/config').then(res => res.data)
  },
  updateCommissionConfig(payload) {
    return api.put('/finance/commissions/config', payload).then(res => res.data)
  },
  getCommissions(params) {
    return api.get('/finance/commissions', { params }).then(res => res.data)
  },
  calculateCommissions(projectId, payload = {}) {
    return api.post(`/finance/commissions/calculate/${projectId}`, payload).then(res => res.data)
  },
  approveCommission(id) {
    return api.post(`/finance/commissions/${id}/approve`).then(res => res.data)
  },
  payCommission(id, payload) {
    return api.post(`/finance/commissions/${id}/pay`, payload).then(res => res.data)
  },

  // Project P&L Reports & Export
  getAllProjectsPnl(params) {
    return api.get('/finance/reports/project-pnl', { params }).then(res => res.data)
  },
  exportAllProjectsPnl(format = 'pdf', params = {}) {
    return api.get('/finance/reports/project-pnl/export', { params: { ...params, format }, responseType: 'blob' })
  },
  exportSingleProjectPnl(projectId, format = 'pdf') {
    return api.get(`/finance/reports/project-pnl/${projectId}/export`, { params: { format }, responseType: 'blob' })
  },

  // Operational Budgets (Non-Proyek)
  getBudgets(params) {
    return api.get('/finance/budgets', { params }).then(res => res.data)
  },
  getAnnualBudgets(params) {
    return api.get('/finance/budgets/annual', { params }).then(res => res.data)
  },
  upsertBudget(payload) {
    return api.post('/finance/budgets', payload).then(res => res.data)
  },
  upsertAnnualBudget(payload) {
    return api.post('/finance/budgets/annual', payload).then(res => res.data)
  },
  deleteBudget(id) {
    return api.delete(`/finance/budgets/${id}`).then(res => res.data)
  },
  deleteAnnualBudget(params) {
    return api.delete('/finance/budgets/annual', { params }).then(res => res.data)
  },

  // Petty Cash (Kas Kecil)
  getPettyCashOverview(params) {
    return api.get('/finance/petty-cash', { params }).then(res => res.data)
  },
  topupPettyCash(payload) {
    return api.post('/finance/petty-cash/topup', payload).then(res => res.data)
  },
  recordPettyCashExpense(payload) {
    return api.post('/finance/petty-cash/expense', payload).then(res => res.data)
  },

  // Company Statements (Income Statement & Balance Sheet)
  getCompanyStatements(params) {
    return api.get('/finance/reports/company-statements', { params }).then(res => res.data)
  },

  // Shareholders & Dividends
  getShareholders() {
    return api.get('/finance/shareholders').then(res => res.data)
  },
  createShareholder(payload) {
    return api.post('/finance/shareholders', payload).then(res => res.data)
  },
  updateShareholder(id, payload) {
    return api.put(`/finance/shareholders/${id}`, payload).then(res => res.data)
  },
  deleteShareholder(id) {
    return api.delete(`/finance/shareholders/${id}`).then(res => res.data)
  },
  getDividends() {
    return api.get('/finance/dividends').then(res => res.data)
  },
  distributeDividend(payload) {
    return api.post('/finance/dividends', payload).then(res => res.data)
  },

  // Tax Payments (Setor Pajak / PPN)
  getTaxSummary() {
    return api.get('/finance/tax-payments/summary').then(res => res.data)
  },
  getTaxPayments(params) {
    return api.get('/finance/tax-payments', { params }).then(res => res.data)
  },
  createTaxPayment(payload) {
    return api.post('/finance/tax-payments', payload).then(res => res.data)
  },
  approveTaxPayment(id) {
    return api.post(`/finance/tax-payments/${id}/approve`).then(res => res.data)
  },
  rejectTaxPayment(id, payload = {}) {
    return api.post(`/finance/tax-payments/${id}/reject`, payload).then(res => res.data)
  },
  payTaxPayment(id, payload) {
    return api.post(`/finance/tax-payments/${id}/pay`, payload).then(res => res.data)
  },

  // Aging Report (AR & AP)
  getAgingReport(params) {
    return api.get('/finance/reports/aging', { params }).then(res => res.data)
  },
  exportAgingReport(params) {
    return api.get('/finance/reports/aging/export', { params, responseType: 'blob' })
  },

  // Cash Flow Statement (Laporan Arus Kas)
  getCashFlowStatement(params) {
    return api.get('/finance/reports/cash-flow', { params }).then(res => res.data)
  },
  exportCashFlowStatement(params) {
    return api.get('/finance/reports/cash-flow/export', { params, responseType: 'blob' })
  },

  // Multi-Bank Accounts & Transfers
  getBankAccounts() {
    return api.get('/finance/bank-accounts').then(res => res.data)
  },
  createBankAccount(payload) {
    return api.post('/finance/bank-accounts', payload).then(res => res.data)
  },
  updateBankAccount(id, payload) {
    return api.put(`/finance/bank-accounts/${id}`, payload).then(res => res.data)
  },
  transferBankFunds(payload) {
    return api.post('/finance/bank-accounts/transfer', payload).then(res => res.data)
  },

  // Accounting Periods (Tutup Buku Bulanan)
  getAccountingPeriods() {
    return api.get('/finance/periods').then(res => res.data)
  },
  closeAccountingPeriod(payload) {
    return api.post('/finance/periods/close', payload).then(res => res.data)
  },
  reopenAccountingPeriod(payload) {
    return api.post('/finance/periods/reopen', payload).then(res => res.data)
  },

  // Fixed Assets (Aset Tetap & Penyusutan)
  getFixedAssets(params) {
    return api.get('/finance/fixed-assets', { params }).then(res => res.data)
  },
  createFixedAsset(payload) {
    return api.post('/finance/fixed-assets', payload).then(res => res.data)
  },
  runFixedAssetDepreciation(payload) {
    return api.post('/finance/fixed-assets/depreciate', payload).then(res => res.data)
  },
  disposeFixedAsset(id, payload) {
    return api.post(`/finance/fixed-assets/${id}/dispose`, payload).then(res => res.data)
  },

  // Payment Vouchers
  getPayablePool() {
    return api.get('/finance/payment-vouchers/pool').then(res => res.data)
  },
  getPaymentVouchers(params) {
    return api.get('/finance/payment-vouchers', { params }).then(res => res.data)
  },
  createPaymentVoucher(payload) {
    return api.post('/finance/payment-vouchers', payload).then(res => res.data)
  },
  approvePaymentVoucher(id) {
    return api.post(`/finance/payment-vouchers/${id}/approve`).then(res => res.data)
  },
  rejectPaymentVoucher(id, payload = {}) {
    return api.post(`/finance/payment-vouchers/${id}/reject`, payload).then(res => res.data)
  },
  payPaymentVoucher(id, payload) {
    return api.post(`/finance/payment-vouchers/${id}/pay`, payload).then(res => res.data)
  },
  downloadPaymentVoucherPdf(id) {
    return api.get(`/finance/payment-vouchers/${id}/pdf`, { responseType: 'blob' })
  },
}

export default financeService
