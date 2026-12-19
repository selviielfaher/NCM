<script setup>
import financeService from '@/services/finance.service'
import { useFinanceStore } from '@/stores/finance'
import { formatRupiah } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'finance:report:read',
  },
})

const financeStore = useFinanceStore()

const search = ref('')
const statusFilter = ref('')
const startDate = ref('')
const endDate = ref('')
const sortBy = ref('')
const exporting = ref(false)
const detailDialog = ref(false)
const selectedRow = ref(null)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const loadPnl = async () => {
  await financeStore.fetchAllProjectsPnl({
    search: search.value || undefined,
    status: statusFilter.value || undefined,
    startDate: startDate.value || undefined,
    endDate: endDate.value || undefined,
    sortBy: sortBy.value || undefined,
  })
}

const triggerDownload = (blobData, filename, mimeType) => {
  const blob = new Blob([blobData], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

const exportAll = async format => {
  exporting.value = true
  try {
    const res = await financeService.exportAllProjectsPnl(format, {
      search: search.value || undefined,
      status: statusFilter.value || undefined,
      startDate: startDate.value || undefined,
      endDate: endDate.value || undefined,
      sortBy: sortBy.value || undefined,
    })
    const ext = format === 'xlsx' ? 'xlsx' : 'pdf'
    const mime = format === 'xlsx'
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'application/pdf'
    triggerDownload(res.data, `NCM-Laporan-PnL-Proyek.${ext}`, mime)
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = `Gagal mengekspor laporan ${format.toUpperCase()}`
    snackbar.show = true
  } finally {
    exporting.value = false
  }
}

const exportSingle = async (row, format) => {
  exporting.value = true
  try {
    const res = await financeService.exportSingleProjectPnl(row.projectId, format)
    const ext = format === 'xlsx' ? 'xlsx' : 'pdf'
    const mime = format === 'xlsx'
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'application/pdf'
    triggerDownload(res.data, `PnL-${row.projectNumber}.${ext}`, mime)
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = `Gagal mengekspor P&L proyek ${row.projectNumber}`
    snackbar.show = true
  } finally {
    exporting.value = false
  }
}

const openDetail = row => {
  selectedRow.value = row
  detailDialog.value = true
}

const marginColor = pct => {
  if (pct >= 25) return 'success'
  if (pct >= 10) return 'warning'
  return 'error'
}

watch([statusFilter, startDate, endDate, sortBy], loadPnl)
let timer = null
watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(loadPnl, 350)
})

onMounted(loadPnl)
</script>

<template>
  <div>
    <!-- KPI Summary Cards -->
    <VRow class="mb-4">
      <VCol cols="12" sm="6" lg="3">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">Total Revenue (Ex-PPN)</div>
            <div class="text-h5 font-weight-bold text-primary mt-1">
              {{ formatRupiah(financeStore.pnlSummary.totalRevenueExTax) }}
            </div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" lg="3">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">Total HPP & Biaya Proyek</div>
            <div class="text-h5 font-weight-bold text-error mt-1">
              {{ formatRupiah(financeStore.pnlSummary.totalCost) }}
            </div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" lg="3">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">Total Gross Profit</div>
            <div class="text-h5 font-weight-bold text-success mt-1">
              {{ formatRupiah(financeStore.pnlSummary.totalGrossProfit) }}
            </div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" lg="3">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">Rata-rata Gross Margin</div>
            <div class="text-h5 font-weight-bold mt-1">
              {{ financeStore.pnlSummary.averageMarginPercent }}%
            </div>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-chart-bar" color="primary" />
            <span>Laporan Laba Rugi Proyek (Project P&L)</span>
          </div>

          <div class="d-flex flex-wrap gap-2">
            <VBtn
              color="error"
              variant="tonal"
              prepend-icon="tabler-file-type-pdf"
              :loading="exporting"
              @click="exportAll('pdf')"
            >
              Export PDF
            </VBtn>
            <VBtn
              color="success"
              variant="tonal"
              prepend-icon="tabler-file-spreadsheet"
              :loading="exporting"
              @click="exportAll('xlsx')"
            >
              Export Excel (.xlsx)
            </VBtn>
          </div>
        </VCardTitle>
      </VCardItem>

      <VCardText>
        <VRow class="mb-3">
          <VCol cols="12" md="3">
            <AppTextField
              v-model="search"
              placeholder="Cari kode atau nama proyek..."
              prepend-inner-icon="tabler-search"
              clearable
            />
          </VCol>
          <VCol cols="6" md="2">
            <AppSelect
              v-model="statusFilter"
              :items="[
                { title: 'Semua Status', value: '' },
                { title: 'In Progress', value: 'in_progress' },
                { title: 'Completed', value: 'completed' },
                { title: 'On Hold', value: 'on_hold' },
              ]"
            />
          </VCol>
          <VCol cols="6" md="2">
            <AppTextField v-model="startDate" type="date" label="Dari Tanggal" />
          </VCol>
          <VCol cols="6" md="2">
            <AppTextField v-model="endDate" type="date" label="Sampai Tanggal" />
          </VCol>
          <VCol cols="6" md="3">
            <AppSelect
              v-model="sortBy"
              :items="[
                { title: 'Urutkan: Terbaru', value: '' },
                { title: 'Urutkan: Gross Profit Tertinggi', value: 'grossProfit' },
                { title: 'Urutkan: Margin % Tertinggi', value: 'marginPercent' },
              ]"
            />
          </VCol>
        </VRow>

        <VProgressLinear v-if="financeStore.loading" indeterminate color="primary" class="mb-2" />

        <VTable density="comfortable" class="text-no-wrap">
          <thead>
            <tr>
              <th>Proyek & Klien</th>
              <th class="text-end">Revenue Ex-PPN</th>
              <th class="text-end">HPP Material</th>
              <th class="text-end">Jasa Subkon</th>
              <th class="text-end">Kasbon & Exp</th>
              <th class="text-end">Total Biaya</th>
              <th class="text-end">RAB &amp; Serapan</th>
              <th class="text-end">Gross Profit</th>
              <th class="text-end">Margin</th>
              <th class="text-end">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in financeStore.pnlRows" :key="row.projectId">
              <td>
                <div class="font-weight-semibold">{{ row.projectNumber }}</div>
                <div class="text-body-2">{{ row.projectName }}</div>
                <div class="text-caption text-medium-emphasis">{{ row.clientName || '-' }}</div>
              </td>
              <td class="text-end font-weight-medium">{{ formatRupiah(row.revenueExTax) }}</td>
              <td class="text-end">{{ formatRupiah(row.hppMaterial || 0) }}</td>
              <td class="text-end">{{ formatRupiah(row.hppSubcon || 0) }}</td>
              <td class="text-end">{{ formatRupiah((row.cashAdvanceSettled || 0) + (row.projectExpenses || 0)) }}</td>
              <td class="text-end text-error">{{ formatRupiah(row.totalCost) }}</td>
              <td class="text-end">
                <template v-if="row.totalBudget > 0">
                  <div>{{ formatRupiah(row.totalBudget) }}</div>
                  <VChip
                    :color="row.isOverBudget ? 'error' : row.budgetUsagePercent >= 85 ? 'warning' : 'success'"
                    size="x-small"
                    variant="tonal"
                  >
                    {{ row.budgetUsagePercent }}%
                  </VChip>
                </template>
                <span v-else class="text-medium-emphasis">-</span>
              </td>
              <td class="text-end font-weight-bold" :class="row.grossProfit >= 0 ? 'text-success' : 'text-error'">
                {{ formatRupiah(row.grossProfit) }}
              </td>
              <td class="text-end">
                <VChip :color="marginColor(row.marginPercent)" size="small" variant="tonal">
                  {{ row.marginPercent }}%
                </VChip>
              </td>
              <td class="text-end">
                <VBtn icon size="small" variant="text" color="primary" @click="openDetail(row)">
                  <VIcon icon="tabler-eye" />
                  <VTooltip activator="parent">Rincian P&L</VTooltip>
                </VBtn>
                <VBtn icon size="small" variant="text" color="error" @click="exportSingle(row, 'pdf')">
                  <VIcon icon="tabler-file-type-pdf" />
                  <VTooltip activator="parent">PDF Proyek</VTooltip>
                </VBtn>
                <VBtn icon size="small" variant="text" color="success" @click="exportSingle(row, 'xlsx')">
                  <VIcon icon="tabler-file-spreadsheet" />
                  <VTooltip activator="parent">Excel Proyek</VTooltip>
                </VBtn>
              </td>
            </tr>
            <tr v-if="!financeStore.pnlRows.length && !financeStore.loading">
              <td colspan="9" class="text-center text-medium-emphasis py-8">
                Belum ada data proyek untuk kalkulasi P&L.
              </td>
            </tr>
          </tbody>
        </VTable>
      </VCardText>
    </VCard>

    <VDialog v-model="detailDialog" max-width="560">
      <VCard v-if="selectedRow">
        <VCardTitle>Rincian P&L — {{ selectedRow.projectNumber }}</VCardTitle>
        <VCardText>
          <div class="text-subtitle-1 font-weight-semibold mb-3">{{ selectedRow.projectName }}</div>

          <div class="d-flex justify-space-between py-1">
            <span>Revenue Proyek (Ex-PPN)</span>
            <strong class="text-primary">{{ formatRupiah(selectedRow.revenueExTax) }}</strong>
          </div>
          <VDivider class="my-2" />
          <div class="d-flex justify-space-between py-1">
            <span>HPP Material & Hardware (5101)</span>
            <span>{{ formatRupiah(selectedRow.hppMaterial || 0) }}</span>
          </div>
          <div class="d-flex justify-space-between py-1">
            <span>Biaya Jasa Subkontraktor (5102)</span>
            <span>{{ formatRupiah(selectedRow.hppSubcon || 0) }}</span>
          </div>
          <div class="d-flex justify-space-between py-1">
            <span>LPJ Kasbon Lapangan (5103/5104)</span>
            <span>{{ formatRupiah(selectedRow.cashAdvanceSettled || 0) }}</span>
          </div>
          <div class="d-flex justify-space-between py-1">
            <span>Reimburse & Expense Proyek</span>
            <span>{{ formatRupiah(selectedRow.projectExpenses || 0) }}</span>
          </div>
          <VDivider class="my-2" />
          <div class="d-flex justify-space-between py-1">
            <strong>Total Biaya Proyek</strong>
            <strong class="text-error">{{ formatRupiah(selectedRow.totalCost) }}</strong>
          </div>
          <div class="d-flex justify-space-between py-2 text-h6">
            <span>Gross Profit ({{ selectedRow.marginPercent }}%)</span>
            <span :class="selectedRow.grossProfit >= 0 ? 'text-success' : 'text-error'">
              {{ formatRupiah(selectedRow.grossProfit) }}
            </span>
          </div>
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="tonal" color="error" prepend-icon="tabler-file-type-pdf" @click="exportSingle(selectedRow, 'pdf')">
            PDF
          </VBtn>
          <VBtn variant="tonal" color="success" prepend-icon="tabler-file-spreadsheet" @click="exportSingle(selectedRow, 'xlsx')">
            Excel
          </VBtn>
          <VBtn variant="text" @click="detailDialog = false">Tutup</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
