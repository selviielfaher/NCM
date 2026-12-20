const mongoose = require('mongoose')
const { connectDB } = require('../config/db')
const ChartOfAccount = require('../modules/finance/chartOfAccount.model')
const CommissionConfig = require('../modules/finance/commissionConfig.model')
const logger = require('../utils/logger')

const DEFAULT_COA = [
  { code: '1101', name: 'Kas & Bank', accountType: 'asset', normalBalance: 'debit', isSystem: true },
  { code: '1102', name: 'Piutang Usaha (AR)', accountType: 'asset', normalBalance: 'debit', isSystem: true },
  { code: '1103', name: 'Uang Muka / Kasbon Karyawan', accountType: 'asset', normalBalance: 'debit', isSystem: true },
  { code: '1104', name: 'PPh 23 Dibayar Dimuka', accountType: 'asset', normalBalance: 'debit', isSystem: true },
  { code: '1105', name: 'PPN Masukan', accountType: 'asset', normalBalance: 'debit', isSystem: true },
  { code: '1106', name: 'Kas Kecil (Petty Cash)', accountType: 'asset', normalBalance: 'debit', isSystem: true },
  { code: '1201', name: 'Persediaan Barang', accountType: 'asset', normalBalance: 'debit', isSystem: true },
  { code: '1301', name: 'Aset Tetap & Peralatan', accountType: 'asset', normalBalance: 'debit', isSystem: true },
  { code: '1302', name: 'Akumulasi Penyusutan Aset Tetap', accountType: 'asset', normalBalance: 'credit', isSystem: true },
  { code: '2101', name: 'Hutang Usaha (AP)', accountType: 'liability', normalBalance: 'credit', isSystem: true },
  { code: '2102', name: 'PPN Keluaran', accountType: 'liability', normalBalance: 'credit', isSystem: true },
  { code: '2103', name: 'Hutang PPh 23', accountType: 'liability', normalBalance: 'credit', isSystem: true },
  { code: '2104', name: 'Hutang Reimburse Karyawan', accountType: 'liability', normalBalance: 'credit', isSystem: true },
  { code: '2105', name: 'Hutang PPh 21 & BPJS', accountType: 'liability', normalBalance: 'credit', isSystem: true },
  { code: '3101', name: 'Modal Disetor', accountType: 'equity', normalBalance: 'credit', isSystem: true },
  { code: '4101', name: 'Pendapatan Proyek', accountType: 'revenue', normalBalance: 'credit', isSystem: true },
  { code: '5101', name: 'HPP Material Proyek', accountType: 'expense', normalBalance: 'debit', isSystem: true },
  { code: '5102', name: 'HPP Jasa Subkon Proyek', accountType: 'expense', normalBalance: 'debit', isSystem: true },
  { code: '5103', name: 'Beban Operasional Proyek', accountType: 'expense', normalBalance: 'debit', isSystem: true },
  { code: '6101', name: 'Beban Gaji & Tunjangan', accountType: 'expense', normalBalance: 'debit', isSystem: true },
  { code: '6102', name: 'Beban Komisi Proyek', accountType: 'expense', normalBalance: 'debit', isSystem: true },
  { code: '6103', name: 'Beban Operasional Umum', accountType: 'expense', normalBalance: 'debit', isSystem: true },
  { code: '6104', name: 'Beban IT, Domain & Subscription SaaS', accountType: 'expense', normalBalance: 'debit', isSystem: true },
  { code: '6105', name: 'Beban Penyusutan Aset Tetap', accountType: 'expense', normalBalance: 'debit', isSystem: true },
]

const DEFAULT_COMMISSION_CONFIGS = [
  {
    roleType: 'sales',
    ratePercent: 10,
    calculationBasis: 'gross_margin',
    minMarginPercent: 10,
    isActive: true,
    notes: 'Komisi standar Sales 10% dari Gross Margin proyek (minimal margin 10%)',
  },
  {
    roleType: 'director',
    ratePercent: 5,
    calculationBasis: 'gross_margin',
    minMarginPercent: 10,
    isActive: true,
    notes: 'Komisi standar Director 5% dari Gross Margin proyek (minimal margin 10%)',
  },
]

const seedFinance = async () => {
  await connectDB()

  for (const coa of DEFAULT_COA) {
    await ChartOfAccount.findOneAndUpdate(
      { code: coa.code },
      { $set: { ...coa, isActive: true, isDeleted: false, deletedAt: null } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    )
  }
  logger.info(`Seeder Finance: ${DEFAULT_COA.length} akun COA default berhasil disinkronkan.`)

  for (const cfg of DEFAULT_COMMISSION_CONFIGS) {
    await CommissionConfig.findOneAndUpdate(
      { roleType: cfg.roleType },
      { $setOnInsert: cfg },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    )
  }
  logger.info('Seeder Finance: Konfigurasi komisi default (sales & director) siap.')
}

if (require.main === module) {
  seedFinance()
    .then(async () => {
      await mongoose.disconnect()
      process.exit(0)
    })
    .catch(async err => {
      logger.error('Seeder Finance gagal:', err)
      await mongoose.disconnect()
      process.exit(1)
    })
}

module.exports = {
  seedFinance,
  DEFAULT_COA,
}
