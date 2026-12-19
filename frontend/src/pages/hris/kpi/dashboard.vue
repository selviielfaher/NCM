<script setup>
import { useHrisStore } from '@/stores/hris'

definePage({
  meta: {
    permission: 'hris:kpi:read_all',
  },
})

const hrisStore = useHrisStore()
const period = ref(new Date().toISOString().slice(0, 7))

const loadDashboard = async () => {
  await hrisStore.fetchKpiDashboard({ period: period.value || undefined })
}

const scoreColor = score => {
  if (score >= 90) return 'success'
  if (score >= 70) return 'warning'
  return 'error'
}

watch(period, loadDashboard)
onMounted(loadDashboard)
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-center justify-space-between gap-3 mb-4">
      <div class="d-flex align-center gap-2">
        <VIcon icon="tabler-chart-dots" color="primary" size="28" />
        <div>
          <h4 class="text-h4">Dashboard KPI Director</h4>
          <span class="text-body-2 text-medium-emphasis">Perbandingan skor performa lintas divisi & peringkat capaian karyawan</span>
        </div>
      </div>

      <div class="d-flex align-center gap-2">
        <AppTextField v-model="period" placeholder="YYYY-MM" density="compact" style="width: 150px;" />
        <VBtn variant="tonal" color="primary" to="/hris/kpi">Kelola Target KPI</VBtn>
      </div>
    </div>

    <VProgressLinear v-if="hrisStore.loading" indeterminate color="primary" class="mb-4" />

    <VRow>
      <!-- Skor Per Divisi -->
      <VCol cols="12" lg="5">
        <VCard class="h-100">
          <VCardTitle>Perbandingan Skor Lintas Divisi ({{ hrisStore.kpiDashboard.period }})</VCardTitle>
          <VCardText>
            <div v-if="hrisStore.kpiDashboard.departments.length">
              <div
                v-for="dept in hrisStore.kpiDashboard.departments"
                :key="dept.department"
                class="mb-4"
              >
                <div class="d-flex justify-space-between align-center mb-1">
                  <div>
                    <span class="text-uppercase font-weight-semibold">{{ dept.department }}</span>
                    <span class="text-caption text-medium-emphasis ms-2">({{ dept.metricCount }} metrik, bobot {{ dept.totalWeight }}%)</span>
                  </div>
                  <VChip :color="scoreColor(dept.totalScore)" size="small" variant="tonal">
                    {{ dept.totalScore }} / 100
                  </VChip>
                </div>
                <VProgressLinear
                  :model-value="Math.min(dept.totalScore, 100)"
                  :color="scoreColor(dept.totalScore)"
                  height="10"
                  rounded
                />
              </div>
            </div>
            <div v-else class="text-center text-medium-emphasis py-8">
              Belum ada KPI divisi tercatat pada periode {{ period }}.
            </div>
          </VCardText>
        </VCard>
      </VCol>

      <!-- Peringkat Karyawan -->
      <VCol cols="12" lg="7">
        <VCard class="h-100">
          <VCardTitle>Peringkat Capaian KPI Karyawan</VCardTitle>
          <VCardText>
            <VTable density="comfortable" class="text-no-wrap">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Karyawan</th>
                  <th>Divisi</th>
                  <th class="text-end">Metrik / Bobot</th>
                  <th class="text-end">Skor Akhir</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(emp, idx) in hrisStore.kpiDashboard.employees" :key="emp.employeeId">
                  <td class="font-weight-bold">{{ idx + 1 }}</td>
                  <td>
                    <div class="font-weight-semibold">{{ emp.fullName }}</div>
                    <div class="text-caption text-medium-emphasis">{{ emp.employeeNumber }} — {{ emp.position }}</div>
                  </td>
                  <td>
                    <VChip size="x-small" color="info" variant="tonal" class="text-uppercase">{{ emp.department }}</VChip>
                  </td>
                  <td class="text-end">{{ emp.metricCount }} ({{ emp.totalWeight }}%)</td>
                  <td class="text-end">
                    <VChip :color="scoreColor(emp.totalScore)" size="small" variant="tonal" class="font-weight-bold">
                      {{ emp.totalScore }}
                    </VChip>
                  </td>
                </tr>
                <tr v-if="!hrisStore.kpiDashboard.employees.length">
                  <td colspan="5" class="text-center text-medium-emphasis py-8">
                    Belum ada KPI individu tercatat pada periode {{ period }}.
                  </td>
                </tr>
              </tbody>
            </VTable>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>
  </div>
</template>
