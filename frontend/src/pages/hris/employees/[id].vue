<script setup>
import hrisService from '@/services/hris.service'
import { useHrisStore } from '@/stores/hris'
import { formatRupiah } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'hris:employee:read',
  },
})

const route = useRoute()
const hrisStore = useHrisStore()
const { can } = usePermission()

const tab = ref('profile')
const saving = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const form = reactive({
  fullName: '',
  department: 'engineering',
  position: '',
  employmentType: 'permanent',
  joinDate: '',
  status: 'active',
  leaveBalance: 12,
  baseSalary: 0,
  fixedAllowance: 0,
  siteAllowancePerDay: 0,
  bankName: '',
  bankAccountNumber: '',
  bankAccountHolder: '',
  npwp: '',
  ptkpStatus: 'TK/0',
  bpjsHealthNumber: '',
  bpjsEmploymentNumber: '',
})

const emp = computed(() => hrisStore.selectedEmployee)

const loadDetail = async () => {
  const data = await hrisStore.fetchEmployeeById(route.params.id)
  if (!data) return
  form.fullName = data.fullName || ''
  form.department = data.department || 'engineering'
  form.position = data.position || ''
  form.employmentType = data.employmentType || 'permanent'
  form.joinDate = data.joinDate ? new Date(data.joinDate).toISOString().slice(0, 10) : ''
  form.status = data.status || 'active'
  form.leaveBalance = data.leaveBalance ?? 12
  if (data.baseSalary !== undefined) {
    form.baseSalary = data.baseSalary
    form.fixedAllowance = data.fixedAllowance || 0
    form.siteAllowancePerDay = data.siteAllowancePerDay || 0
    form.bankName = data.bankName || ''
    form.bankAccountNumber = data.bankAccountNumber || ''
    form.bankAccountHolder = data.bankAccountHolder || ''
    form.npwp = data.npwp || ''
    form.ptkpStatus = data.ptkpStatus || 'TK/0'
    form.bpjsHealthNumber = data.bpjsHealthNumber || ''
    form.bpjsEmploymentNumber = data.bpjsEmploymentNumber || ''
  }
}

const saveProfile = async () => {
  saving.value = true
  try {
    const payload = {
      fullName: form.fullName,
      department: form.department,
      position: form.position,
      employmentType: form.employmentType,
      joinDate: form.joinDate || undefined,
      status: form.status,
      leaveBalance: Number(form.leaveBalance),
    }
    if (can('hris:employee:read_salary')) {
      Object.assign(payload, {
        baseSalary: Number(form.baseSalary),
        fixedAllowance: Number(form.fixedAllowance),
        siteAllowancePerDay: Number(form.siteAllowancePerDay),
        bankName: form.bankName,
        bankAccountNumber: form.bankAccountNumber,
        bankAccountHolder: form.bankAccountHolder,
        npwp: form.npwp,
        ptkpStatus: form.ptkpStatus,
        bpjsHealthNumber: form.bpjsHealthNumber,
        bpjsEmploymentNumber: form.bpjsEmploymentNumber,
      })
    }
    await hrisService.updateEmployee(route.params.id, payload)
    snackbar.color = 'success'
    snackbar.text = 'Profil karyawan berhasil diperbarui'
    snackbar.show = true
    await loadDetail()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal memperbarui data karyawan'
    snackbar.show = true
  } finally {
    saving.value = false
  }
}

onMounted(loadDetail)
</script>

<template>
  <div>
    <div class="d-flex align-center gap-2 mb-4">
      <VBtn icon variant="tonal" size="small" to="/hris/employees">
        <VIcon icon="tabler-arrow-left" />
      </VBtn>
      <div>
        <h4 class="text-h4">{{ emp?.fullName || 'Detail Karyawan' }}</h4>
        <span class="text-body-2 text-medium-emphasis">{{ emp?.employeeNumber }} — {{ emp?.position }}</span>
      </div>
    </div>

    <VCard v-if="emp">
      <VTabs v-model="tab">
        <VTab value="profile">Profil & Kepegawaian</VTab>
        <VTab v-if="emp.baseSalary !== undefined" value="salary">Gaji, Rekening & Pajak</VTab>
      </VTabs>
      <VDivider />

      <VCardText>
        <VWindow v-model="tab">
          <VWindowItem value="profile">
            <VRow>
              <VCol cols="12" md="6">
                <AppTextField v-model="form.fullName" label="Nama Lengkap" :readonly="!can('hris:employee:update')" />
              </VCol>
              <VCol cols="12" md="6">
                <AppSelect
                  v-model="form.department"
                  label="Divisi"
                  :items="['sales', 'project', 'engineering', 'warehouse', 'finance', 'hr', 'management']"
                  :readonly="!can('hris:employee:update')"
                />
              </VCol>
              <VCol cols="12" md="6">
                <AppTextField v-model="form.position" label="Jabatan" :readonly="!can('hris:employee:update')" />
              </VCol>
              <VCol cols="6" md="3">
                <AppSelect
                  v-model="form.employmentType"
                  label="Tipe Kerja"
                  :items="['permanent', 'contract', 'probation', 'freelance']"
                  :readonly="!can('hris:employee:update')"
                />
              </VCol>
              <VCol cols="6" md="3">
                <AppSelect
                  v-model="form.status"
                  label="Status"
                  :items="['active', 'inactive', 'resigned']"
                  :readonly="!can('hris:employee:update')"
                />
              </VCol>
              <VCol cols="6" md="3">
                <AppTextField v-model="form.joinDate" label="Tanggal Masuk" type="date" :readonly="!can('hris:employee:update')" />
              </VCol>
              <VCol cols="6" md="3">
                <AppTextField v-model.number="form.leaveBalance" label="Saldo Cuti Tahunan (Hari)" type="number" min="0" :readonly="!can('hris:employee:update')" />
              </VCol>
            </VRow>
          </VWindowItem>

          <VWindowItem v-if="emp.baseSalary !== undefined" value="salary">
            <VAlert type="info" variant="tonal" density="compact" class="mb-4">
              Total Gaji Tetap Bulanan (sebelum tunjangan site & komisi):
              <strong>{{ formatRupiah((form.baseSalary || 0) + (form.fixedAllowance || 0)) }}</strong>
            </VAlert>
            <VRow>
              <VCol cols="12" md="4">
                <AppTextField v-model.number="form.baseSalary" label="Gaji Pokok (Rp)" type="number" min="0" :readonly="!can('hris:employee:update')" />
              </VCol>
              <VCol cols="12" md="4">
                <AppTextField v-model.number="form.fixedAllowance" label="Tunjangan Tetap (Rp)" type="number" min="0" :readonly="!can('hris:employee:update')" />
              </VCol>
              <VCol cols="12" md="4">
                <AppTextField v-model.number="form.siteAllowancePerDay" label="Tunjangan Site / Hari (Rp)" type="number" min="0" :readonly="!can('hris:employee:update')" />
              </VCol>
              <VCol cols="12" md="4">
                <AppTextField v-model="form.bankName" label="Nama Bank" :readonly="!can('hris:employee:update')" />
              </VCol>
              <VCol cols="12" md="4">
                <AppTextField v-model="form.bankAccountNumber" label="No. Rekening" :readonly="!can('hris:employee:update')" />
              </VCol>
              <VCol cols="12" md="4">
                <AppTextField v-model="form.bankAccountHolder" label="Atas Nama" :readonly="!can('hris:employee:update')" />
              </VCol>
              <VCol cols="12" md="3">
                <AppTextField v-model="form.npwp" label="NPWP" :readonly="!can('hris:employee:update')" />
              </VCol>
              <VCol cols="12" md="3">
                <AppTextField v-model="form.ptkpStatus" label="Status PTKP" :readonly="!can('hris:employee:update')" />
              </VCol>
              <VCol cols="12" md="3">
                <AppTextField v-model="form.bpjsHealthNumber" label="No. BPJS Kesehatan" :readonly="!can('hris:employee:update')" />
              </VCol>
              <VCol cols="12" md="3">
                <AppTextField v-model="form.bpjsEmploymentNumber" label="No. BPJS Ketenagakerjaan" :readonly="!can('hris:employee:update')" />
              </VCol>
            </VRow>
          </VWindowItem>
        </VWindow>

        <div v-if="can('hris:employee:update')" class="mt-6">
          <VBtn color="primary" :loading="saving" prepend-icon="tabler-device-floppy" @click="saveProfile">
            Simpan Perubahan
          </VBtn>
        </div>
      </VCardText>
    </VCard>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
