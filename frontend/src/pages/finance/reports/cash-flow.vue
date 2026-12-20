<script setup>
import financeService from '@/services/finance.service'
import { formatDate, formatRupiah, getErrorMessage } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'finance:report:read',
  },
})

const { can } = usePermission()

const now = new Date()
const startDate = ref(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`)
const endDate = ref(now.toISOString().slice(0, 10))
const loading = ref(false)
const exporting = ref(false)
const activeTab = ref('summary')
const activityFilter = ref('')
const snackbar = reactive({ show: false, text: '', color: 'success' })

const report = ref({
  period: { startDate: startDate.value, endDate: endDate.value },
  openingCashBalance: 0,
  closingCashBalance: 0,
  netCashChange: 0,
  summary: {
    operatingInflow: 0,
    operatingOutflow: 0,
    operatingNet: 0,
    investingNet: 0,
    financingNet: 0,
  },
  sections: { operating: [], investing: [], financing: [] },
  transactions: [],
  cashAccounts: [],
})

const activityLabels = {
  operating: 'Operasi',
  investing: 'Investasi',
  financing: 'Pendanaan',
}

const activityColors = {
  operating: 'primary',
  investing: 'warning',
  financing: 'info',
}

const filteredTransactions = computed(() => {
  if (!activityFilter.value) return report.value.transactions || []
  return (report.value.transactions || []).filter(tx => tx.activity === activityFilter.value)
})

const loadCashFlow = async () => {
  loading.value = true
  try {
    const res = await financeService.getCashFlowStatement({
      startDate: startDate.value,
      endDate: endDate.value,
    })
    if (res.data) report.value = res.data
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = getErrorMessage(err, 'Gagal memuat Laporan Arus Kas')
    snackbar.show = true
  } finally {
    loading.value = false
  }
}

const handleExportExcel = async () => {
  exporting.value = true
  try {
    const res = await financeService.exportCashFlowStatement({
      startDate: startDate.value,
      endDate: endDate.value,
    })
    const blob = new Blob([res.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `arus-kas-${startDate.value}_${endDate.value}.xlsx`
    link.click()
    window.URL.revokeObjectURL(url)
  } catch {
    snackbar.color = 'error'
    snackbar.text = 'Gagal mengekspor Laporan Arus Kas'
    snackbar.show = true
  } finally {
    exporting.value = false
  }
}

watch([startDate, endDate], loadCashFlow)
onMounted(loadCashFlow)
</script>

<template>
  <div>
    <!-- Summary Cards -->
    <VRow class="mb-4">
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="secondary">
          <VCardText class="pa-4">
            <div class="text-caption">Saldo Kas Awal Periode</div>
            <div class="text-h5 font-weight-bold">{{ formatRupiah(report.openingCashBalance) }}</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="success">
          <VCardText class="pa-4">
            <div class="text-caption">Kas Masuk Operasi</div>
            <div class="text-h5 font-weight-bold">{{ formatRupiah(report.summary.operatingInflow) }}</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="error">
          <VCardText class="pa-4">
            <div class="text-caption">Kas Keluar Operasi</div>
            <div class="text-h5 font-weight-bold">{{ formatRupiah(report.summary.operatingOutflow) }}</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="primary">
          <VCardText class="pa-4">
            <div class="text-caption">Saldo Kas Akhir Periode</div>
            <div class="text-h5 font-weight-bold">{{ formatRupiah(report.closingCashBalance) }}</div>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-cash-register" color="primary" />
            <span>Laporan Arus Kas (Cash Flow Statement — Metode Langsung)</span>
          </div>
          <div class="d-flex flex-wrap align-center gap-2">
            <AppTextField v-model="startDate" type="date" density="compact" style="max-width: 160px;" />
            <span class="text-caption">s/d</span>
            <AppTextField v-model="endDate" type="date" density="compact" style="max-width: 160px;" />
            <VBtn
              v-if="can('finance:report:export')"
              color="success"
              variant="tonal"
              prepend-icon="tabler-file-spreadsheet"
              :loading="exporting"
              @click="handleExportExcel"
            >
              Export Excel
            </VBtn>
          </div>
        </VCardTitle>
      </VCardItem>

      <VTabs v-model="activeTab" class="px-4">
        <VTab value="summary" prepend-icon="tabler-report-money">Ringkasan Arus Kas</VTab>
        <VTab value="transactions" prepend-icon="tabler-list-details">Detail Mutasi Kas ({{ report.transactions.length }})</VTab>
      </VTabs>

      <VCardText>
        <VProgressLinear v-if="loading" indeterminate color="primary" class="mb-3" />

        <div v-show="activeTab === 'summary'">
          <VTable density="comfortable" class="border rounded">
            <thead>
              <tr>
                <th>Pos Arus Kas</th>
                <th class="text-end">Kas Masuk</th>
                <th class="text-end">Kas Keluar</th>
                <th class="text-end">Arus Kas Bersih</th>
              </tr>
            </thead>
            <tbody>
              <tr class="bg-var-theme-background font-weight-bold">
                <td colspan="3">SALDO KAS AWAL PERIODE</td>
                <td class="text-end">{{ formatRupiah(report.openingCashBalance) }}</td>
              </tr>

              <!-- Operasi -->
              <tr class="font-weight-bold text-primary">
                <td colspan="4">A. Arus Kas dari Aktivitas Operasi</td>
              </tr>
              <tr v-if="!report.sections.operating.length">
                <td colspan="4" class="text-medium-emphasis ps-6">Tidak ada transaksi kas operasi pada periode ini.</td>
              </tr>
              <tr v-for="row in report.sections.operating" :key="`op-${row.label}`">
                <td class="ps-6">{{ row.label }} ({{ row.count }})</td>
                <td class="text-end text-success">{{ row.inflow ? formatRupiah(row.inflow) : '-' }}</td>
                <td class="text-end text-error">{{ row.outflow ? formatRupiah(row.outflow) : '-' }}</td>
                <td class="text-end font-weight-semibold">{{ formatRupiah(row.net) }}</td>
              </tr>
              <tr class="font-weight-bold">
                <td colspan="3">Arus Kas Bersih Aktivitas Operasi</td>
                <td class="text-end">{{ formatRupiah(report.summary.operatingNet) }}</td>
              </tr>

              <!-- Investasi -->
              <tr class="font-weight-bold text-warning">
                <td colspan="4">B. Arus Kas dari Aktivitas Investasi</td>
              </tr>
              <tr v-if="!report.sections.investing.length">
                <td colspan="4" class="text-medium-emphasis ps-6">Tidak ada transaksi kas investasi pada periode ini.</td>
              </tr>
              <tr v-for="row in report.sections.investing" :key="`inv-${row.label}`">
                <td class="ps-6">{{ row.label }} ({{ row.count }})</td>
                <td class="text-end text-success">{{ row.inflow ? formatRupiah(row.inflow) : '-' }}</td>
                <td class="text-end text-error">{{ row.outflow ? formatRupiah(row.outflow) : '-' }}</td>
                <td class="text-end font-weight-semibold">{{ formatRupiah(row.net) }}</td>
              </tr>
              <tr class="font-weight-bold">
                <td colspan="3">Arus Kas Bersih Aktivitas Investasi</td>
                <td class="text-end">{{ formatRupiah(report.summary.investingNet) }}</td>
              </tr>

              <!-- Pendanaan -->
              <tr class="font-weight-bold text-info">
                <td colspan="4">C. Arus Kas dari Aktivitas Pendanaan</td>
              </tr>
              <tr v-if="!report.sections.financing.length">
                <td colspan="4" class="text-medium-emphasis ps-6">Tidak ada transaksi kas pendanaan pada periode ini.</td>
              </tr>
              <tr v-for="row in report.sections.financing" :key="`fin-${row.label}`">
                <td class="ps-6">{{ row.label }} ({{ row.count }})</td>
                <td class="text-end text-success">{{ row.inflow ? formatRupiah(row.inflow) : '-' }}</td>
                <td class="text-end text-error">{{ row.outflow ? formatRupiah(row.outflow) : '-' }}</td>
                <td class="text-end font-weight-semibold">{{ formatRupiah(row.net) }}</td>
              </tr>
              <tr class="font-weight-bold">
                <td colspan="3">Arus Kas Bersih Aktivitas Pendanaan</td>
                <td class="text-end">{{ formatRupiah(report.summary.financingNet) }}</td>
              </tr>

              <!-- Total -->
              <tr class="font-weight-bold bg-var-theme-background">
                <td colspan="3">KENAIKAN / (PENURUNAN) KAS BERSIH (A + B + C)</td>
                <td class="text-end" :class="report.netCashChange >= 0 ? 'text-success' : 'text-error'">
                  {{ formatRupiah(report.netCashChange) }}
                </td>
              </tr>
              <tr class="font-weight-bold text-primary bg-var-theme-background">
                <td colspan="3">SALDO KAS AKHIR PERIODE</td>
                <td class="text-end">{{ formatRupiah(report.closingCashBalance) }}</td>
              </tr>
            </tbody>
          </VTable>
        </div>

        <div v-show="activeTab === 'transactions'">
          <VRow class="mb-3">
            <VCol cols="12" md="4">
              <AppSelect
                v-model="activityFilter"
                :items="[
                  { title: 'Semua Aktivitas', value: '' },
                  { title: 'Operasi', value: 'operating' },
                  { title: 'Investasi', value: 'investing' },
                  { title: 'Pendanaan', value: 'financing' },
                ]"
              />
            </VCol>
          </VRow>

          <VTable density="comfortable" class="border rounded">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>No. Jurnal</th>
                <th>Aktivitas</th>
                <th>Kategori & Deskripsi</th>
                <th class="text-end">Kas Masuk</th>
                <th class="text-end">Kas Keluar</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!filteredTransactions.length">
                <td colspan="6" class="text-center text-medium-emphasis py-6">Tidak ada mutasi kas pada periode ini.</td>
              </tr>
              <tr v-for="tx in filteredTransactions" :key="tx._id">
                <td>{{ formatDate(tx.entryDate) }}</td>
                <td class="font-weight-semibold">{{ tx.journalNumber }}</td>
                <td>
                  <VChip size="small" :color="activityColors[tx.activity]" variant="tonal">
                    {{ activityLabels[tx.activity] || tx.activity }}
                  </VChip>
                </td>
                <td>
                  <div class="font-weight-medium">{{ tx.categoryLabel }}</div>
                  <div class="text-caption text-medium-emphasis">{{ tx.description }}</div>
                </td>
                <td class="text-end text-success font-weight-semibold">{{ tx.inflow ? formatRupiah(tx.inflow) : '-' }}</td>
                <td class="text-end text-error font-weight-semibold">{{ tx.outflow ? formatRupiah(tx.outflow) : '-' }}</td>
              </tr>
            </tbody>
          </VTable>
        </div>
      </VCardText>
    </VCard>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
