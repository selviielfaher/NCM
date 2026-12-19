<script setup>
import hrisService from '@/services/hris.service'
import { useHrisStore } from '@/stores/hris'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'hris:kpi:read',
  },
})

const hrisStore = useHrisStore()
const { can } = usePermission()

const periodFilter = ref(new Date().toISOString().slice(0, 7))
const scopeFilter = ref('')
const deptFilter = ref('')
const employees = ref([])
const dialog = ref(false)
const editId = ref(null)
const saving = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const form = reactive({
  period: new Date().toISOString().slice(0, 7),
  scope: 'department',
  department: 'sales',
  employeeId: null,
  title: '',
  unit: '%',
  targetValue: 100,
  actualValue: 0,
  weightPercent: 25,
  dataSource: 'manual',
  notes: '',
})

const loadKpi = async () => {
  await hrisStore.fetchKpi({
    period: periodFilter.value || undefined,
    scope: scopeFilter.value || undefined,
    department: deptFilter.value || undefined,
  })
}

const openCreate = () => {
  editId.value = null
  form.period = periodFilter.value || new Date().toISOString().slice(0, 7)
  form.scope = 'department'
  form.department = 'sales'
  form.employeeId = null
  form.title = ''
  form.unit = '%'
  form.targetValue = 100
  form.actualValue = 0
  form.weightPercent = 25
  form.dataSource = 'manual'
  form.notes = ''
  dialog.value = true
}

const openEdit = item => {
  editId.value = item._id
  form.period = item.period
  form.scope = item.scope
  form.department = item.department
  form.employeeId = item.employeeId?._id || null
  form.title = item.title
  form.unit = item.unit
  form.targetValue = item.targetValue
  form.actualValue = item.actualValue
  form.weightPercent = item.weightPercent
  form.dataSource = item.dataSource
  form.notes = item.notes || ''
  dialog.value = true
}

const saveKpi = async () => {
  if (!form.title.trim()) return
  saving.value = true
  try {
    if (editId.value) {
      await hrisService.updateKpi(editId.value, {
        title: form.title.trim(),
        unit: form.unit,
        targetValue: Number(form.targetValue),
        actualValue: Number(form.actualValue),
        weightPercent: Number(form.weightPercent),
        dataSource: form.dataSource,
        notes: form.notes,
      })
    } else {
      await hrisService.createKpi({
        ...form,
        title: form.title.trim(),
        employeeId: form.scope === 'individual' ? form.employeeId : null,
        targetValue: Number(form.targetValue),
        actualValue: Number(form.actualValue),
        weightPercent: Number(form.weightPercent),
      })
    }
    dialog.value = false
    snackbar.color = 'success'
    snackbar.text = editId.value ? 'KPI berhasil diperbarui' : 'Target KPI berhasil ditambahkan'
    snackbar.show = true
    await loadKpi()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal menyimpan KPI'
    snackbar.show = true
  } finally {
    saving.value = false
  }
}

const deleteKpi = async item => {
  try {
    await hrisService.deleteKpi(item._id)
    snackbar.color = 'warning'
    snackbar.text = 'Metrik KPI dihapus'
    snackbar.show = true
    await loadKpi()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal menghapus KPI'
    snackbar.show = true
  }
}

watch([periodFilter, scopeFilter, deptFilter], loadKpi)

onMounted(async () => {
  await loadKpi()
  if (can('hris:employee:read')) {
    const res = await hrisService.getEmployees({ limit: 100 }).catch(() => ({ data: [] }))
    employees.value = res.data || []
  }
})
</script>

<template>
  <div>
    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-target-arrow" color="primary" />
            <span>KPI Tracking (Individu & Divisi)</span>
          </div>
          <div class="d-flex gap-2">
            <VBtn v-if="can('hris:kpi:read_all')" variant="tonal" color="info" prepend-icon="tabler-chart-dots" to="/hris/kpi/dashboard">
              Dashboard KPI Director
            </VBtn>
            <VBtn v-if="can('hris:kpi:create')" color="primary" prepend-icon="tabler-plus" @click="openCreate">
              Tambah Target KPI
            </VBtn>
          </div>
        </VCardTitle>
      </VCardItem>

      <VCardText>
        <VRow class="mb-3">
          <VCol cols="4">
            <AppTextField v-model="periodFilter" label="Periode (YYYY-MM)" placeholder="2026-12" />
          </VCol>
          <VCol cols="4">
            <AppSelect
              v-model="scopeFilter"
              label="Scope"
              :items="[
                { title: 'Semua Scope', value: '' },
                { title: 'Divisi (Department)', value: 'department' },
                { title: 'Individu', value: 'individual' },
              ]"
            />
          </VCol>
          <VCol cols="4">
            <AppSelect
              v-model="deptFilter"
              label="Divisi"
              :items="[
                { title: 'Semua Divisi', value: '' },
                { title: 'Sales', value: 'sales' },
                { title: 'Project', value: 'project' },
                { title: 'Engineering', value: 'engineering' },
                { title: 'Warehouse', value: 'warehouse' },
                { title: 'Finance', value: 'finance' },
                { title: 'HR', value: 'hr' },
                { title: 'Management', value: 'management' },
              ]"
            />
          </VCol>
        </VRow>

        <VTable density="comfortable" class="text-no-wrap">
          <thead>
            <tr>
              <th>Periode & Scope</th>
              <th>Divisi / Karyawan</th>
              <th>Indikator KPI</th>
              <th class="text-end">Target</th>
              <th class="text-end">Realisasi</th>
              <th class="text-end">Bobot</th>
              <th class="text-end">Capaian / Skor</th>
              <th class="text-end">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in hrisStore.kpiList" :key="item._id">
              <td>
                <div class="font-weight-semibold">{{ item.period }}</div>
                <VChip size="x-small" variant="tonal" :color="item.scope === 'department' ? 'primary' : 'info'">
                  {{ item.scope }}
                </VChip>
              </td>
              <td>
                <div class="text-uppercase font-weight-medium">{{ item.department }}</div>
                <div v-if="item.employeeId" class="text-caption text-medium-emphasis">{{ item.employeeId.fullName }}</div>
              </td>
              <td>
                <div class="font-weight-medium">{{ item.title }}</div>
                <div v-if="item.notes" class="text-caption text-medium-emphasis">{{ item.notes }}</div>
              </td>
              <td class="text-end">{{ item.targetValue }} {{ item.unit }}</td>
              <td class="text-end font-weight-medium">{{ item.actualValue }} {{ item.unit }}</td>
              <td class="text-end">{{ item.weightPercent }}%</td>
              <td class="text-end">
                <VChip :color="item.achievementPercent >= 100 ? 'success' : item.achievementPercent >= 75 ? 'warning' : 'error'" size="small" variant="tonal">
                  {{ item.achievementPercent }}% → {{ item.weightedScore }}
                </VChip>
              </td>
              <td class="text-end">
                <VBtn v-if="can('hris:kpi:update')" icon size="small" variant="text" color="primary" @click="openEdit(item)">
                  <VIcon icon="tabler-edit" />
                </VBtn>
                <VBtn v-if="can('hris:kpi:delete')" icon size="small" variant="text" color="error" @click="deleteKpi(item)">
                  <VIcon icon="tabler-trash" />
                </VBtn>
              </td>
            </tr>
            <tr v-if="!hrisStore.kpiList.length">
              <td colspan="8" class="text-center text-medium-emphasis py-8">Belum ada metrik KPI pada periode ini.</td>
            </tr>
          </tbody>
        </VTable>
      </VCardText>
    </VCard>

    <VDialog v-model="dialog" max-width="580">
      <VCard>
        <VCardTitle>{{ editId ? 'Update Realisasi / Target KPI' : 'Tambah Target KPI Baru' }}</VCardTitle>
        <VCardText>
          <VRow>
            <VCol cols="6">
              <AppTextField v-model="form.period" label="Periode *" placeholder="2026-12" :disabled="!!editId" />
            </VCol>
            <VCol cols="6">
              <AppSelect
                v-model="form.scope"
                label="Scope *"
                :items="[{ title: 'Divisi', value: 'department' }, { title: 'Individu', value: 'individual' }]"
                :disabled="!!editId"
              />
            </VCol>
            <VCol cols="6">
              <AppSelect
                v-model="form.department"
                label="Divisi *"
                :items="['sales', 'project', 'engineering', 'warehouse', 'finance', 'hr', 'management']"
                :disabled="!!editId"
              />
            </VCol>
            <VCol v-if="form.scope === 'individual'" cols="6">
              <AppAutocomplete
                v-model="form.employeeId"
                label="Karyawan *"
                :items="employees"
                item-title="fullName"
                item-value="_id"
                :disabled="!!editId"
              />
            </VCol>
            <VCol cols="12">
              <AppTextField v-model="form.title" label="Nama Indikator KPI *" placeholder="Contoh: Total Closing Revenue Bulanan" />
            </VCol>
            <VCol cols="4">
              <AppTextField v-model.number="form.targetValue" label="Target *" type="number" min="0" />
            </VCol>
            <VCol cols="4">
              <AppTextField v-model.number="form.actualValue" label="Realisasi Aktual" type="number" min="0" />
            </VCol>
            <VCol cols="4">
              <AppTextField v-model="form.unit" label="Satuan" placeholder="% / Rp / proyek" />
            </VCol>
            <VCol cols="6">
              <AppTextField v-model.number="form.weightPercent" label="Bobot (%) * (Maks total 100%)" type="number" min="1" max="100" />
            </VCol>
            <VCol cols="6">
              <AppSelect
                v-model="form.dataSource"
                label="Sumber Data"
                :items="['manual', 'crm_sales', 'project_completion', 'inventory_ops', 'finance_collection']"
              />
            </VCol>
            <VCol cols="12">
              <AppTextarea v-model="form.notes" label="Catatan Evaluasi" rows="2" />
            </VCol>
          </VRow>
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="dialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="saving" @click="saveKpi">Simpan KPI</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
