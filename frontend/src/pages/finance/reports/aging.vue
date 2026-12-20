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

const loading = ref(false)
const exporting = ref(false)
const activeTab = ref('reminders')
const asOfDate = ref(new Date().toISOString().slice(0, 10))
const bucketFilter = ref('')
const searchQuery = ref('')
const snackbar = reactive({ show: false, text: '', color: 'success' })

const report = ref({
  asOfDate: new Date().toISOString(),
  bucketKeys: ['current', '1_30', '31_60', '61_90', 'over_90'],
  bucketLabels: {
    current: 'Belum Jatuh Tempo',
    '1_30': '1–30 Hari',
    '31_60': '31–60 Hari',
    '61_90': '61–90 Hari',
    over_90: '> 90 Hari',
  },
  arSummary: { totalOutstanding: 0, overdueTotal: 0, overdueCount: 0, dueSoonTotal: 0, dueSoonCount: 0, buckets: {} },
  apSummary: { totalOutstanding: 0, overdueTotal: 0, overdueCount: 0, dueSoonTotal: 0, dueSoonCount: 0, buckets: {} },
  reminders: [],
  arItems: [],
  apItems: [],
})

const bucketColor = key => {
  if (key === 'over_90') return 'error'
  if (key === '61_90' || key === '31_60') return 'warning'
  if (key === '1_30') return 'info'
  return 'success'
}

const formatOverdueLabel = item => {
  if (item.daysOverdue > 0) return `Lewat ${item.daysOverdue} hari`
  if (item.daysOverdue === 0) return 'Jatuh tempo hari ini'
  return `${Math.abs(item.daysOverdue)} hari lagi`
}

const filterItems = list => {
  const q = searchQuery.value.trim().toLowerCase()
  return (list || []).filter(item => {
    if (bucketFilter.value && item.bucket !== bucketFilter.value) return false
    if (q) {
      const hay = `${item.docNumber} ${item.partyName} ${item.projectLabel}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
}

const filteredAr = computed(() => filterItems(report.value.arItems))
const filteredAp = computed(() => filterItems(report.value.apItems))
const filteredReminders = computed(() => filterItems(report.value.reminders))

const loadAging = async () => {
  loading.value = true
  try {
    const res = await financeService.getAgingReport({ asOfDate: asOfDate.value })
    if (res.data) report.value = res.data
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = getErrorMessage(err, 'Gagal memuat laporan aging AR/AP')
    snackbar.show = true
  } finally {
    loading.value = false
  }
}

const handleExportExcel = async () => {
  exporting.value = true
  try {
    const res = await financeService.exportAgingReport({ asOfDate: asOfDate.value })
    const blob = new Blob([res.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `aging-ar-ap-${asOfDate.value}.xlsx`
    link.click()
    window.URL.revokeObjectURL(url)
  } catch {
    snackbar.color = 'error'
    snackbar.text = 'Gagal mengekspor Aging Report'
    snackbar.show = true
  } finally {
    exporting.value = false
  }
}

watch(asOfDate, loadAging)
onMounted(loadAging)
</script>

<template>
  <div>
    <!-- Summary KPI Cards -->
    <VRow class="mb-4">
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="primary">
          <VCardText class="pa-4">
            <div class="text-caption">Total Piutang Usaha (AR)</div>
            <div class="text-h5 font-weight-bold">{{ formatRupiah(report.arSummary.totalOutstanding) }}</div>
            <div class="text-caption mt-1">{{ report.arItems.length }} invoice aktif</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="error">
          <VCardText class="pa-4">
            <div class="text-caption">Piutang Lewat Jatuh Tempo</div>
            <div class="text-h5 font-weight-bold">{{ formatRupiah(report.arSummary.overdueTotal) }}</div>
            <div class="text-caption mt-1">{{ report.arSummary.overdueCount }} invoice overdue</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="warning">
          <VCardText class="pa-4">
            <div class="text-caption">Total Hutang Vendor (AP)</div>
            <div class="text-h5 font-weight-bold">{{ formatRupiah(report.apSummary.totalOutstanding) }}</div>
            <div class="text-caption mt-1">{{ report.apItems.length }} tagihan aktif</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="info">
          <VCardText class="pa-4">
            <div class="text-caption">Pengingat Jatuh Tempo (≤ 7 Hari & Overdue)</div>
            <div class="text-h5 font-weight-bold">{{ report.reminders.length }} Dokumen</div>
            <div class="text-caption mt-1">Perlu tindak lanjut segera</div>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <!-- Bucket Breakdown -->
    <VRow class="mb-4">
      <VCol cols="12" md="6">
        <VCard>
          <VCardTitle class="text-subtitle-1">Umur Piutang (AR Aging Buckets)</VCardTitle>
          <VCardText>
            <div v-for="k in report.bucketKeys" :key="`ar-${k}`" class="d-flex align-center justify-space-between mb-2">
              <VChip size="small" :color="bucketColor(k)" variant="tonal">{{ report.bucketLabels[k] }}</VChip>
              <span class="font-weight-semibold">{{ formatRupiah(report.arSummary.buckets[k] || 0) }}</span>
            </div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" md="6">
        <VCard>
          <VCardTitle class="text-subtitle-1">Umur Hutang (AP Aging Buckets)</VCardTitle>
          <VCardText>
            <div v-for="k in report.bucketKeys" :key="`ap-${k}`" class="d-flex align-center justify-space-between mb-2">
              <VChip size="small" :color="bucketColor(k)" variant="tonal">{{ report.bucketLabels[k] }}</VChip>
              <span class="font-weight-semibold">{{ formatRupiah(report.apSummary.buckets[k] || 0) }}</span>
            </div>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <!-- Main Table Card -->
    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-calendar-stats" color="primary" />
            <span>Aging Report Piutang (AR) & Hutang (AP)</span>
          </div>
          <div class="d-flex flex-wrap align-center gap-2">
            <AppTextField v-model="asOfDate" type="date" density="compact" style="max-width: 170px;" />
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
        <VTab value="reminders" prepend-icon="tabler-bell-ringing">
          Pengingat Jatuh Tempo ({{ report.reminders.length }})
        </VTab>
        <VTab value="ar" prepend-icon="tabler-file-invoice">
          Aging Piutang / AR ({{ report.arItems.length }})
        </VTab>
        <VTab value="ap" prepend-icon="tabler-receipt">
          Aging Hutang / AP ({{ report.apItems.length }})
        </VTab>
      </VTabs>

      <VCardText>
        <VRow class="mb-3">
          <VCol cols="12" md="5">
            <AppTextField
              v-model="searchQuery"
              placeholder="Cari nomor dokumen, klien/vendor, atau proyek..."
              prepend-inner-icon="tabler-search"
              clearable
            />
          </VCol>
          <VCol cols="12" md="4">
            <AppSelect
              v-model="bucketFilter"
              :items="[
                { title: 'Semua Kategori Umur', value: '' },
                { title: 'Belum Jatuh Tempo', value: 'current' },
                { title: '1–30 Hari', value: '1_30' },
                { title: '31–60 Hari', value: '31_60' },
                { title: '61–90 Hari', value: '61_90' },
                { title: '> 90 Hari', value: 'over_90' },
              ]"
            />
          </VCol>
        </VRow>

        <VProgressLinear v-if="loading" indeterminate color="primary" class="mb-3" />

        <!-- Tab Reminders -->
        <VTable v-show="activeTab === 'reminders'" density="comfortable" class="border rounded">
          <thead>
            <tr>
              <th>Tipe</th>
              <th>No. Dokumen</th>
              <th>Klien / Vendor</th>
              <th>Jatuh Tempo</th>
              <th>Status Umur</th>
              <th class="text-end">Sisa Tagihan</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!filteredReminders.length">
              <td colspan="6" class="text-center text-medium-emphasis py-6">
                Tidak ada tagihan yang jatuh tempo dalam 7 hari ke depan atau overdue.
              </td>
            </tr>
            <tr v-for="item in filteredReminders" :key="`rem-${item.type}-${item._id}`">
              <td>
                <VChip size="small" :color="item.type === 'AR' ? 'primary' : 'warning'" variant="tonal">
                  {{ item.type === 'AR' ? 'Piutang (AR)' : 'Hutang (AP)' }}
                </VChip>
              </td>
              <td>
                <RouterLink
                  :to="item.type === 'AR' ? `/finance/invoices/${item._id}` : '/finance/vendor-bills'"
                  class="font-weight-semibold text-primary"
                >
                  {{ item.docNumber }}
                </RouterLink>
              </td>
              <td>
                <div class="font-weight-medium">{{ item.partyName }}</div>
                <div v-if="item.partyContact" class="text-caption text-medium-emphasis">{{ item.partyContact }}</div>
              </td>
              <td>{{ formatDate(item.dueDate) }}</td>
              <td>
                <VChip size="small" :color="item.isOverdue ? 'error' : 'warning'" variant="tonal">
                  {{ formatOverdueLabel(item) }}
                </VChip>
              </td>
              <td class="text-end font-weight-bold">{{ formatRupiah(item.outstandingAmount) }}</td>
            </tr>
          </tbody>
        </VTable>

        <!-- Tab AR -->
        <VTable v-show="activeTab === 'ar'" density="comfortable" class="border rounded">
          <thead>
            <tr>
              <th>No. Invoice</th>
              <th>Klien</th>
              <th>Proyek</th>
              <th>Jatuh Tempo</th>
              <th>Kategori Umur</th>
              <th class="text-end">Sisa Piutang</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!filteredAr.length">
              <td colspan="6" class="text-center text-medium-emphasis py-6">Tidak ada piutang terbuka.</td>
            </tr>
            <tr v-for="item in filteredAr" :key="item._id">
              <td>
                <RouterLink :to="`/finance/invoices/${item._id}`" class="font-weight-semibold text-primary">
                  {{ item.docNumber }}
                </RouterLink>
              </td>
              <td>{{ item.partyName }}</td>
              <td class="text-caption">{{ item.projectLabel }}</td>
              <td>
                <div>{{ formatDate(item.dueDate) }}</div>
                <div class="text-caption text-medium-emphasis">{{ formatOverdueLabel(item) }}</div>
              </td>
              <td>
                <VChip size="small" :color="bucketColor(item.bucket)" variant="tonal">{{ item.bucketLabel }}</VChip>
              </td>
              <td class="text-end font-weight-bold">{{ formatRupiah(item.outstandingAmount) }}</td>
            </tr>
          </tbody>
        </VTable>

        <!-- Tab AP -->
        <VTable v-show="activeTab === 'ap'" density="comfortable" class="border rounded">
          <thead>
            <tr>
              <th>No. Vendor Bill</th>
              <th>Supplier / Vendor</th>
              <th>Proyek</th>
              <th>Jatuh Tempo</th>
              <th>Kategori Umur</th>
              <th class="text-end">Sisa Hutang</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!filteredAp.length">
              <td colspan="6" class="text-center text-medium-emphasis py-6">Tidak ada hutang vendor terbuka.</td>
            </tr>
            <tr v-for="item in filteredAp" :key="item._id">
              <td>
                <RouterLink to="/finance/vendor-bills" class="font-weight-semibold text-primary">
                  {{ item.docNumber }}
                </RouterLink>
              </td>
              <td>{{ item.partyName }}</td>
              <td class="text-caption">{{ item.projectLabel }}</td>
              <td>
                <div>{{ formatDate(item.dueDate) }}</div>
                <div class="text-caption text-medium-emphasis">{{ formatOverdueLabel(item) }}</div>
              </td>
              <td>
                <VChip size="small" :color="bucketColor(item.bucket)" variant="tonal">{{ item.bucketLabel }}</VChip>
              </td>
              <td class="text-end font-weight-bold">{{ formatRupiah(item.outstandingAmount) }}</td>
            </tr>
          </tbody>
        </VTable>
      </VCardText>
    </VCard>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
