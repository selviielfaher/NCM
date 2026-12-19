<script setup>
import { useTheme } from 'vuetify'
import coreService from '@/services/core.service'
import { useAuthStore } from '@/stores/auth'
import { formatRupiah } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

const vuetifyTheme = useTheme()
const authStore = useAuthStore()
const { can } = usePermission()

const isExecutive = computed(() => can('core:dashboard:executive'))
const loading = ref(false)
const execData = ref(null)
const personalData = ref(null)

const loadDashboard = async () => {
  loading.value = true
  try {
    if (isExecutive.value) {
      const res = await coreService.getExecutiveDashboard()
      execData.value = res.data
    } else {
      const res = await coreService.getPersonalDashboard()
      personalData.value = res.data
    }
  } finally {
    loading.value = false
  }
}

const stageLabels = {
  new: 'New',
  contacted: 'Contacted',
  survey: 'Survey',
  proposal_sent: 'Proposal',
  negotiation: 'Negosiasi',
  won: 'Won',
  lost: 'Lost',
}

const stageChartOptions = computed(() => {
  const isDark = vuetifyTheme.current.value.dark
  const labelColor = isDark ? 'rgba(228, 230, 244, 0.72)' : 'rgba(47, 43, 61, 0.68)'
  const gridColor = isDark ? 'rgba(228, 230, 244, 0.12)' : 'rgba(47, 43, 61, 0.12)'

  return {
    chart: {
      type: 'bar',
      toolbar: { show: false },
      background: 'transparent',
    },
    theme: {
      mode: isDark ? 'dark' : 'light',
    },
    tooltip: {
      theme: isDark ? 'dark' : 'light',
    },
    plotOptions: { bar: { borderRadius: 6, columnWidth: '48%' } },
    dataLabels: { enabled: true },
    grid: {
      borderColor: gridColor,
    },
    xaxis: {
      categories: Object.keys(stageLabels).map(k => stageLabels[k]),
      labels: {
        style: { colors: labelColor },
      },
      axisBorder: { color: gridColor },
      axisTicks: { color: gridColor },
    },
    yaxis: {
      labels: {
        style: { colors: labelColor },
        formatter: val => Math.round(val),
      },
    },
    colors: ['#7367F0'],
  }
})

const stageChartSeries = computed(() => {
  const counts = execData.value?.crm?.stageCounts || {}
  return [{
    name: 'Jumlah Lead',
    data: Object.keys(stageLabels).map(k => counts[k] || 0),
  }]
})

const marginColor = pct => {
  if (pct >= 25) return 'success'
  if (pct >= 10) return 'warning'
  return 'error'
}

const kpiColor = score => {
  if (score >= 90) return 'success'
  if (score >= 70) return 'warning'
  return 'error'
}

const cashflowHealthColor = status => {
  if (status === 'healthy') return 'success'
  if (status === 'warning') return 'warning'
  return 'error'
}

onMounted(loadDashboard)
</script>

<template>
  <div>
    <!-- Header Greeting -->
    <div class="d-flex flex-wrap align-center justify-space-between gap-3 mb-5">
      <div>
        <h4 class="text-h4">
          {{ isExecutive ? 'Executive Dashboard (BoD)' : `Halo, ${authStore.user?.name || 'Tim Nirtara'}` }}
        </h4>
        <span class="text-body-2 text-medium-emphasis">
          {{ isExecutive
            ? 'Ringkasan performa real-time lintas modul CRM, Project, Inventory, Finance & HRIS'
            : 'Ringkasan aktivitas harian, tugas proyek, absensi & pengajuan pribadi Anda' }}
        </span>
      </div>
      <VBtn variant="tonal" color="primary" prepend-icon="tabler-refresh" :loading="loading" @click="loadDashboard">
        Refresh Data
      </VBtn>
    </div>

    <VProgressLinear v-if="loading" indeterminate color="primary" class="mb-4" />

    <!-- ========================================================= -->
    <!-- EXECUTIVE DASHBOARD (BoD / Super Admin / Director)        -->
    <!-- ========================================================= -->
    <template v-if="isExecutive && execData">
      <!-- Row 1: Primary Financial & Operational KPIs -->
      <VRow class="mb-5">
        <VCol cols="12" sm="6" lg="3">
          <VCard class="h-100">
            <VCardText class="pa-6 d-flex align-center justify-space-between gap-3">
              <div>
                <div class="text-subtitle-1 font-weight-medium text-medium-emphasis">Gross Profit Proyek</div>
                <div class="text-h3 font-weight-bold text-success my-2">
                  {{ formatRupiah(execData.finance.totalGrossProfit) }}
                </div>
                <div class="text-body-2 text-medium-emphasis">
                  Margin rata-rata: <strong class="text-high-emphasis">{{ execData.finance.averageMarginPercent }}%</strong>
                </div>
              </div>
              <VAvatar color="success" variant="tonal" rounded size="56">
                <VIcon icon="tabler-trending-up" size="30" />
              </VAvatar>
            </VCardText>
          </VCard>
        </VCol>

        <VCol cols="12" sm="6" lg="3">
          <VCard class="h-100">
            <VCardText class="pa-6 d-flex align-center justify-space-between gap-3">
              <div>
                <div class="text-subtitle-1 font-weight-medium text-medium-emphasis">Piutang (AR) / Hutang (AP)</div>
                <div class="text-h4 font-weight-bold text-primary my-2">
                  AR: {{ formatRupiah(execData.finance.outstandingAr) }}
                </div>
                <div class="text-body-1 font-weight-semibold text-error">
                  AP: {{ formatRupiah(execData.finance.outstandingAp) }}
                </div>
              </div>
              <VAvatar color="primary" variant="tonal" rounded size="56">
                <VIcon icon="tabler-cash" size="30" />
              </VAvatar>
            </VCardText>
          </VCard>
        </VCol>

        <VCol cols="12" sm="6" lg="3">
          <VCard class="h-100">
            <VCardText class="pa-6 d-flex align-center justify-space-between gap-3">
              <div>
                <div class="text-subtitle-1 font-weight-medium text-medium-emphasis">CRM Pipeline Aktif</div>
                <div class="text-h3 font-weight-bold text-info my-2">
                  {{ formatRupiah(execData.crm.activePipelineValue) }}
                </div>
                <div class="text-body-2 text-medium-emphasis">
                  {{ execData.crm.activeLeads }} leads aktif dari {{ execData.crm.totalLeads }} total
                </div>
              </div>
              <VAvatar color="info" variant="tonal" rounded size="56">
                <VIcon icon="tabler-layout-kanban" size="30" />
              </VAvatar>
            </VCardText>
          </VCard>
        </VCol>

        <VCol cols="12" sm="6" lg="3">
          <VCard class="h-100">
            <VCardText class="pa-6 d-flex align-center justify-space-between gap-3">
              <div>
                <div class="text-subtitle-1 font-weight-medium text-medium-emphasis">Nilai Aset Stok Gudang</div>
                <div class="text-h3 font-weight-bold text-warning my-2">
                  {{ formatRupiah(execData.inventory.totalInventoryValue) }}
                </div>
                <div class="text-body-2 text-medium-emphasis">
                  {{ execData.inventory.totalSkus }} SKU |
                  <span :class="execData.inventory.lowStockCount > 0 ? 'text-error font-weight-semibold' : ''">
                    {{ execData.inventory.lowStockCount }} stok kritis
                  </span>
                </div>
              </div>
              <VAvatar color="warning" variant="tonal" rounded size="56">
                <VIcon icon="tabler-building-warehouse" size="30" />
              </VAvatar>
            </VCardText>
          </VCard>
        </VCol>
      </VRow>

      <!-- Row 1B: Saldo Kas & Kesehatan Cashflow -->
      <VCard class="mb-5">
        <VCardText class="pa-5">
          <div class="d-flex flex-wrap align-center justify-space-between gap-3 mb-4">
            <div class="d-flex align-center gap-3">
              <VAvatar :color="cashflowHealthColor(execData.finance.cashflowHealth)" variant="tonal" rounded size="44">
                <VIcon icon="tabler-building-bank" size="24" />
              </VAvatar>
              <div>
                <div class="d-flex align-center gap-2">
                  <h6 class="text-h6 mb-0">Saldo Kas &amp; Kesehatan Cashflow Perusahaan</h6>
                  <VChip
                    :color="cashflowHealthColor(execData.finance.cashflowHealth)"
                    size="small"
                    variant="tonal"
                    class="font-weight-semibold"
                  >
                    {{ execData.finance.cashflowHealthLabel || 'Sehat' }}
                  </VChip>
                </div>
                <span class="text-caption text-medium-emphasis">
                  Akun Kas &amp; Bank (1101) • Periode {{ execData.period }}
                </span>
              </div>
            </div>
            <VBtn size="small" variant="tonal" color="primary" to="/finance/journals" prepend-icon="tabler-book-2">
              Lihat Jurnal Umum
            </VBtn>
          </div>

          <VRow>
            <VCol cols="12" sm="6" md="3">
              <div class="text-caption text-medium-emphasis">Saldo Kas &amp; Bank (1101)</div>
              <div
                class="text-h4 font-weight-bold mt-1"
                :class="(execData.finance.cashBalance || 0) >= 0 ? 'text-primary' : 'text-error'"
              >
                {{ formatRupiah(execData.finance.cashBalance || 0) }}
              </div>
            </VCol>

            <VCol cols="12" sm="6" md="3">
              <div class="text-caption text-medium-emphasis">Kas Masuk vs Keluar (Bulan Ini)</div>
              <div class="text-body-1 font-weight-semibold text-success mt-1">
                + {{ formatRupiah(execData.finance.monthlyCashIn || 0) }}
              </div>
              <div class="text-body-2 font-weight-medium text-error">
                - {{ formatRupiah(execData.finance.monthlyCashOut || 0) }}
              </div>
            </VCol>

            <VCol cols="12" sm="6" md="3">
              <div class="text-caption text-medium-emphasis">Net Cashflow Bulan Ini</div>
              <div
                class="text-h5 font-weight-bold mt-1"
                :class="(execData.finance.monthlyNetCashflow || 0) >= 0 ? 'text-success' : 'text-error'"
              >
                {{ (execData.finance.monthlyNetCashflow || 0) >= 0 ? '+' : '' }}{{ formatRupiah(execData.finance.monthlyNetCashflow || 0) }}
              </div>
            </VCol>

            <VCol cols="12" sm="6" md="3">
              <div class="text-caption text-medium-emphasis">Likuiditas Bersih (Kas + AR - AP)</div>
              <div
                class="text-h5 font-weight-bold mt-1"
                :class="(execData.finance.netLiquidity || 0) >= 0 ? 'text-info' : 'text-error'"
              >
                {{ formatRupiah(execData.finance.netLiquidity || 0) }}
              </div>
            </VCol>
          </VRow>
        </VCardText>
      </VCard>

      <!-- Row 2: Pending Approvals Action Bar -->
      <VCard class="mb-4">
        <VCardText class="d-flex flex-wrap align-center justify-space-between gap-3 py-3">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-bell-ringing" color="warning" />
            <span class="font-weight-semibold">Antrean Persetujuan (Pending Approvals):</span>
            <VChip :color="execData.pendingApprovals.total > 0 ? 'error' : 'success'" size="small" variant="tonal">
              {{ execData.pendingApprovals.total }} item
            </VChip>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <VBtn size="small" variant="tonal" color="primary" to="/crm/quotations">
              Quotation ({{ execData.pendingApprovals.quotations }})
            </VBtn>
            <VBtn size="small" variant="tonal" color="info" to="/inventory/purchase-orders">
              PO ({{ execData.pendingApprovals.purchaseOrders }})
            </VBtn>
            <VBtn size="small" variant="tonal" color="warning" to="/finance/cash-advances">
              Kasbon ({{ execData.pendingApprovals.cashAdvances }})
            </VBtn>
            <VBtn size="small" variant="tonal" color="success" to="/hris/payrolls">
              Payroll ({{ execData.pendingApprovals.payrolls }})
            </VBtn>
            <VBtn size="small" variant="tonal" color="secondary" to="/hris/leaves">
              Cuti ({{ execData.pendingApprovals.leaves }})
            </VBtn>
          </div>
        </VCardText>
      </VCard>

      <!-- Row 3: CRM Pipeline Chart + Project & HRIS Overview -->
      <VRow class="mb-4">
        <VCol cols="12" lg="7">
          <VCard class="h-100">
            <VCardTitle class="d-flex align-center justify-space-between">
              <span>Distribusi CRM Leads per Stage</span>
              <VBtn size="small" variant="text" to="/crm/leads">Buka Pipeline</VBtn>
            </VCardTitle>
            <VCardText>
              <VueApexCharts type="bar" height="250" :options="stageChartOptions" :series="stageChartSeries" />
            </VCardText>
          </VCard>
        </VCol>

        <VCol cols="12" lg="5">
          <VCard class="h-100">
            <VCardTitle>Status Proyek & Kehadiran Tim Hari Ini</VCardTitle>
            <VCardText>
              <VRow class="mb-4">
                <VCol cols="4" class="text-center">
                  <div class="text-h4 font-weight-bold text-primary">{{ execData.project.counts.in_progress }}</div>
                  <div class="text-caption text-medium-emphasis">Proyek Aktif</div>
                </VCol>
                <VCol cols="4" class="text-center">
                  <div class="text-h4 font-weight-bold text-success">{{ execData.project.counts.completed }}</div>
                  <div class="text-caption text-medium-emphasis">Selesai</div>
                </VCol>
                <VCol cols="4" class="text-center">
                  <div class="text-h4 font-weight-bold text-info">{{ execData.project.avgActiveProgress }}%</div>
                  <div class="text-caption text-medium-emphasis">Rata-rata Progres</div>
                </VCol>
              </VRow>

              <VDivider class="my-3" />

              <div class="d-flex justify-space-between align-center mb-2">
                <span class="font-weight-medium">Karyawan Aktif</span>
                <VChip size="small" color="primary" variant="tonal">{{ execData.hris.activeEmployees }} orang</VChip>
              </div>
              <div class="d-flex justify-space-between align-center mb-2">
                <span class="font-weight-medium">Check-In Hari Ini</span>
                <VChip size="small" color="success" variant="tonal">
                  {{ execData.hris.checkedInToday }} orang ({{ execData.hris.onsiteToday }} onsite)
                </VChip>
              </div>

              <VDivider class="my-3" />
              <div class="d-flex justify-space-between align-center mb-2">
                <span class="text-subtitle-2">Skor KPI Divisi ({{ execData.period }})</span>
                <RouterLink to="/hris/kpi/dashboard" class="text-caption text-primary text-decoration-none">
                  Detail KPI →
                </RouterLink>
              </div>
              <div v-if="execData.hris.departmentKpis.length">
                <div v-for="d in execData.hris.departmentKpis.slice(0, 4)" :key="d.department" class="mb-2">
                  <div class="d-flex justify-space-between text-caption mb-1">
                    <span class="text-uppercase font-weight-medium">{{ d.department }}</span>
                    <strong>{{ d.totalScore }} / 100</strong>
                  </div>
                  <VProgressLinear :model-value="Math.min(d.totalScore, 100)" :color="kpiColor(d.totalScore)" height="6" rounded />
                </div>
              </div>
              <div v-else class="text-caption text-medium-emphasis">
                Belum ada metrik KPI divisi pada periode {{ execData.period }}.
              </div>
            </VCardText>
          </VCard>
        </VCol>
      </VRow>

      <!-- Row 4: Top Projects P&L + Critical Low Stock -->
      <VRow>
        <VCol cols="12" lg="7">
          <VCard>
            <VCardTitle class="d-flex align-center justify-space-between">
              <span>Top 5 Laba Rugi Proyek (P&L)</span>
              <VBtn size="small" variant="text" to="/finance/reports/project-pnl">Laporan Lengkap</VBtn>
            </VCardTitle>
            <VCardText>
              <VTable density="compact" class="text-no-wrap">
                <thead>
                  <tr>
                    <th>Proyek</th>
                    <th class="text-end">Revenue</th>
                    <th class="text-end">Gross Profit</th>
                    <th class="text-end">Margin</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="p in execData.finance.topProjectsPnl" :key="p.projectId">
                    <td>
                      <div class="font-weight-semibold">{{ p.projectNumber }}</div>
                      <div class="text-caption text-medium-emphasis">{{ p.projectName }}</div>
                    </td>
                    <td class="text-end">{{ formatRupiah(p.revenueExTax) }}</td>
                    <td class="text-end font-weight-semibold" :class="p.grossProfit >= 0 ? 'text-success' : 'text-error'">
                      {{ formatRupiah(p.grossProfit) }}
                    </td>
                    <td class="text-end">
                      <VChip :color="marginColor(p.marginPercent)" size="x-small" variant="tonal">
                        {{ p.marginPercent }}%
                      </VChip>
                    </td>
                  </tr>
                  <tr v-if="!execData.finance.topProjectsPnl.length">
                    <td colspan="4" class="text-center text-medium-emphasis py-6">Belum ada data proyek.</td>
                  </tr>
                </tbody>
              </VTable>
            </VCardText>
          </VCard>
        </VCol>

        <VCol cols="12" lg="5">
          <VCard>
            <VCardTitle class="d-flex align-center justify-space-between">
              <span>Peringatan Stok Kritis Gudang</span>
              <VBtn size="small" variant="text" to="/inventory/warehouses">Cek Stok</VBtn>
            </VCardTitle>
            <VCardText>
              <VTable density="compact" class="text-no-wrap">
                <thead>
                  <tr>
                    <th>SKU / Barang</th>
                    <th class="text-end">Tersedia</th>
                    <th class="text-end">Min</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="it in execData.inventory.lowStockItems" :key="it.sku">
                    <td>
                      <div class="font-weight-medium">{{ it.name }}</div>
                      <div class="text-caption text-medium-emphasis">{{ it.sku }}</div>
                    </td>
                    <td class="text-end text-error font-weight-bold">{{ it.available }} {{ it.unit }}</td>
                    <td class="text-end">{{ it.minStock }} {{ it.unit }}</td>
                  </tr>
                  <tr v-if="!execData.inventory.lowStockItems.length">
                    <td colspan="3" class="text-center text-success py-6">
                      Semua stok barang berada di atas batas minimum.
                    </td>
                  </tr>
                </tbody>
              </VTable>
            </VCardText>
          </VCard>
        </VCol>
      </VRow>
    </template>

    <!-- ========================================================= -->
    <!-- PERSONAL WORKSPACE (Non-Executive Roles)                  -->
    <!-- ========================================================= -->
    <template v-else-if="!isExecutive && personalData">
      <VRow class="mb-4">
        <VCol cols="12" sm="6" lg="3">
          <VCard>
            <VCardText>
              <div class="text-caption text-medium-emphasis">Status Absensi Hari Ini</div>
              <div class="text-h6 font-weight-bold mt-1" :class="personalData.checkedInToday ? 'text-success' : 'text-warning'">
                {{ personalData.checkedOutToday ? 'Sudah Check-Out' : personalData.checkedInToday ? 'Sedang Bekerja' : 'Belum Check-In' }}
              </div>
              <VBtn size="small" variant="tonal" color="primary" class="mt-3" to="/hris/attendances/clock">
                Buka Absensi GPS
              </VBtn>
            </VCardText>
          </VCard>
        </VCol>

        <VCol cols="12" sm="6" lg="3">
          <VCard>
            <VCardText>
              <div class="text-caption text-medium-emphasis">Tugas Proyek Aktif</div>
              <div class="text-h4 font-weight-bold text-primary mt-1">{{ personalData.openTasksCount }}</div>
              <VBtn size="small" variant="tonal" color="info" class="mt-2" to="/project/tasks/my-tasks">
                Lihat Tugas Saya
              </VBtn>
            </VCardText>
          </VCard>
        </VCol>

        <VCol cols="12" sm="6" lg="3">
          <VCard>
            <VCardText>
              <div class="text-caption text-medium-emphasis">Sisa Cuti Tahunan</div>
              <div class="text-h4 font-weight-bold text-success mt-1">
                {{ personalData.employee?.leaveBalance ?? '-' }} hari
              </div>
              <div class="text-caption text-medium-emphasis mt-1">
                {{ personalData.pendingLeavesCount }} pengajuan pending
              </div>
            </VCardText>
          </VCard>
        </VCol>

        <VCol cols="12" sm="6" lg="3">
          <VCard>
            <VCardText>
              <div class="text-caption text-medium-emphasis">Sisa Kasbon Belum LPJ</div>
              <div class="text-h6 font-weight-bold text-warning mt-1">
                {{ formatRupiah(personalData.outstandingKasbonAmount) }}
              </div>
              <VBtn size="small" variant="tonal" color="warning" class="mt-3" to="/finance/cash-advances">
                Kelola Kasbon
              </VBtn>
            </VCardText>
          </VCard>
        </VCol>
      </VRow>

      <VCard>
        <VCardTitle>Akses Cepat Harian</VCardTitle>
        <VCardText class="d-flex flex-wrap gap-3">
          <VBtn color="primary" prepend-icon="tabler-map-pin-check" to="/hris/attendances/clock">Check-In / Out</VBtn>
          <VBtn variant="tonal" color="info" prepend-icon="tabler-clipboard-text" to="/hris/reports/create">Buat Work Report</VBtn>
          <VBtn variant="tonal" color="warning" prepend-icon="tabler-wallet" to="/finance/cash-advances/create">Ajukan Kasbon</VBtn>
          <VBtn variant="tonal" color="success" prepend-icon="tabler-file-certificate" to="/hris/my-payslips">Slip Gaji Saya</VBtn>
        </VCardText>
      </VCard>
    </template>
  </div>
</template>
