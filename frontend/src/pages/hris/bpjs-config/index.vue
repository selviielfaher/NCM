<script setup>
import hrisService from '@/services/hris.service'
import { formatCurrency, getErrorMessage } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'hris:payroll:read',
  },
})

const { can } = usePermission()

const loading = ref(false)
const saving = ref(false)
const sampleSalary = ref(8000000)
const snackbar = ref({ show: false, color: 'success', text: '' })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const form = ref({
  isEnabled: true,
  includeFixedAllowance: true,
  healthEmployeePercent: 1,
  healthEmployerPercent: 4,
  healthSalaryCap: 12000000,
  jhtEmployeePercent: 2,
  jhtEmployerPercent: 3.7,
  jpEmployeePercent: 1,
  jpEmployerPercent: 2,
  jpSalaryCap: 11086300,
  jkkPercent: 0.24,
  jkmPercent: 0.3,
  notes: '',
})

const canEdit = computed(() => can('hris:payroll:update') || can('hris:payroll:approve'))

const simHealthEmp = computed(() => {
  if (!form.value.isEnabled) return 0
  const cap = Number(form.value.healthSalaryCap || 0)
  const base = cap > 0 ? Math.min(sampleSalary.value, cap) : sampleSalary.value
  return Math.round((base * Number(form.value.healthEmployeePercent || 0)) / 100)
})

const simJhtEmp = computed(() => {
  if (!form.value.isEnabled) return 0
  return Math.round((sampleSalary.value * Number(form.value.jhtEmployeePercent || 0)) / 100)
})

const simJpEmp = computed(() => {
  if (!form.value.isEnabled) return 0
  const cap = Number(form.value.jpSalaryCap || 0)
  const base = cap > 0 ? Math.min(sampleSalary.value, cap) : sampleSalary.value
  return Math.round((base * Number(form.value.jpEmployeePercent || 0)) / 100)
})

const simTotalEmp = computed(() => simHealthEmp.value + simJhtEmp.value + simJpEmp.value)

const loadConfig = async () => {
  loading.value = true
  try {
    const res = await hrisService.getBpjsConfig()
    if (res.data) {
      form.value = {
        isEnabled: Boolean(res.data.isEnabled),
        includeFixedAllowance: Boolean(res.data.includeFixedAllowance),
        healthEmployeePercent: Number(res.data.healthEmployeePercent ?? 1),
        healthEmployerPercent: Number(res.data.healthEmployerPercent ?? 4),
        healthSalaryCap: Number(res.data.healthSalaryCap ?? 12000000),
        jhtEmployeePercent: Number(res.data.jhtEmployeePercent ?? 2),
        jhtEmployerPercent: Number(res.data.jhtEmployerPercent ?? 3.7),
        jpEmployeePercent: Number(res.data.jpEmployeePercent ?? 1),
        jpEmployerPercent: Number(res.data.jpEmployerPercent ?? 2),
        jpSalaryCap: Number(res.data.jpSalaryCap ?? 11086300),
        jkkPercent: Number(res.data.jkkPercent ?? 0.24),
        jkmPercent: Number(res.data.jkmPercent ?? 0.3),
        notes: res.data.notes || '',
      }
    }
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat pengaturan BPJS'), 'error')
  } finally {
    loading.value = false
  }
}

const resetDefaults = () => {
  form.value = {
    isEnabled: true,
    includeFixedAllowance: true,
    healthEmployeePercent: 1,
    healthEmployerPercent: 4,
    healthSalaryCap: 12000000,
    jhtEmployeePercent: 2,
    jhtEmployerPercent: 3.7,
    jpEmployeePercent: 1,
    jpEmployerPercent: 2,
    jpSalaryCap: 11086300,
    jkkPercent: 0.24,
    jkmPercent: 0.3,
    notes: 'Tarif standar BPJS Kesehatan & BPJS Ketenagakerjaan Indonesia',
  }
}

const saveConfig = async () => {
  saving.value = true
  try {
    await hrisService.updateBpjsConfig(form.value)
    showToast('Pengaturan tarif BPJS berhasil disimpan')
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan pengaturan BPJS'), 'error')
  } finally {
    saving.value = false
  }
}

onMounted(loadConfig)
</script>

<template>
  <section>
    <div class="d-flex flex-wrap align-center justify-space-between gap-3 mb-5">
      <div>
        <h4 class="text-h4">
          Pengaturan Tarif &amp; Aturan BPJS
        </h4>
        <span class="text-body-2 text-medium-emphasis">
          Otomatis menghitung potongan BPJS pada saat Generate Payroll untuk karyawan yang memiliki nomor BPJS.
        </span>
      </div>
      <VBtn
        v-if="canEdit"
        variant="tonal"
        color="secondary"
        prepend-icon="tabler-rotate-clockwise"
        @click="resetDefaults"
      >
        Reset Standar Indonesia
      </VBtn>
    </div>

    <VProgressLinear v-if="loading" indeterminate color="primary" class="mb-4" />

    <VRow>
      <VCol cols="12" lg="8">
        <VCard>
          <VCardText>
            <VForm @submit.prevent="saveConfig">
              <div class="d-flex flex-wrap gap-6 mb-5">
                <VSwitch
                  v-model="form.isEnabled"
                  label="Aktifkan Kalkulasi Otomatis BPJS saat Generate Payroll"
                  color="primary"
                  :readonly="!canEdit"
                  hide-details
                />
                <VSwitch
                  v-model="form.includeFixedAllowance"
                  label="Sertakan Tunjangan Tetap dalam Dasar Upah BPJS"
                  color="info"
                  :readonly="!canEdit"
                  hide-details
                />
              </div>

              <VDivider class="my-4" />
              <h6 class="text-h6 mb-3">BPJS Kesehatan</h6>
              <VRow>
                <VCol cols="12" md="4">
                  <AppTextField
                    v-model.number="form.healthEmployeePercent"
                    label="Potongan Karyawan (%)"
                    type="number"
                    step="0.01"
                    min="0"
                    :readonly="!canEdit"
                  />
                </VCol>
                <VCol cols="12" md="4">
                  <AppTextField
                    v-model.number="form.healthEmployerPercent"
                    label="Tanggungan Perusahaan (%)"
                    type="number"
                    step="0.01"
                    min="0"
                    :readonly="!canEdit"
                  />
                </VCol>
                <VCol cols="12" md="4">
                  <AppTextField
                    v-model.number="form.healthSalaryCap"
                    label="Batas Maksimal Upah (Rp)"
                    type="number"
                    min="0"
                    :readonly="!canEdit"
                  />
                </VCol>
              </VRow>

              <VDivider class="my-4" />
              <h6 class="text-h6 mb-3">BPJS Ketenagakerjaan (JHT, JP, JKK, JKM)</h6>
              <VRow>
                <VCol cols="12" md="4">
                  <AppTextField
                    v-model.number="form.jhtEmployeePercent"
                    label="JHT Karyawan (%)"
                    type="number"
                    step="0.01"
                    min="0"
                    :readonly="!canEdit"
                  />
                </VCol>
                <VCol cols="12" md="4">
                  <AppTextField
                    v-model.number="form.jhtEmployerPercent"
                    label="JHT Perusahaan (%)"
                    type="number"
                    step="0.01"
                    min="0"
                    :readonly="!canEdit"
                  />
                </VCol>
                <VCol cols="12" md="4">
                  <AppTextField
                    v-model.number="form.jpSalaryCap"
                    label="Batas Maksimal Upah JP (Rp)"
                    type="number"
                    min="0"
                    :readonly="!canEdit"
                  />
                </VCol>
                <VCol cols="12" md="3">
                  <AppTextField
                    v-model.number="form.jpEmployeePercent"
                    label="JP Karyawan (%)"
                    type="number"
                    step="0.01"
                    min="0"
                    :readonly="!canEdit"
                  />
                </VCol>
                <VCol cols="12" md="3">
                  <AppTextField
                    v-model.number="form.jpEmployerPercent"
                    label="JP Perusahaan (%)"
                    type="number"
                    step="0.01"
                    min="0"
                    :readonly="!canEdit"
                  />
                </VCol>
                <VCol cols="12" md="3">
                  <AppTextField
                    v-model.number="form.jkkPercent"
                    label="JKK Perusahaan (%)"
                    type="number"
                    step="0.01"
                    min="0"
                    :readonly="!canEdit"
                  />
                </VCol>
                <VCol cols="12" md="3">
                  <AppTextField
                    v-model.number="form.jkmPercent"
                    label="JKM Perusahaan (%)"
                    type="number"
                    step="0.01"
                    min="0"
                    :readonly="!canEdit"
                  />
                </VCol>
                <VCol cols="12">
                  <AppTextarea
                    v-model="form.notes"
                    label="Catatan Aturan"
                    rows="2"
                    :readonly="!canEdit"
                  />
                </VCol>
              </VRow>

              <VBtn
                v-if="canEdit"
                type="submit"
                color="primary"
                class="mt-4"
                :loading="saving"
              >
                Simpan Pengaturan BPJS
              </VBtn>
            </VForm>
          </VCardText>
        </VCard>
      </VCol>

      <VCol cols="12" lg="4">
        <VCard title="Simulasi Potongan Karyawan">
          <VCardText class="d-flex flex-column gap-3">
            <AppTextField
              v-model.number="sampleSalary"
              label="Contoh Gaji + Tunjangan Tetap (Rp)"
              type="number"
              min="0"
            />
            <VDivider />
            <div class="d-flex justify-space-between text-body-2">
              <span>BPJS Kesehatan ({{ form.healthEmployeePercent }}%):</span>
              <strong>{{ formatCurrency(simHealthEmp) }}</strong>
            </div>
            <div class="d-flex justify-space-between text-body-2">
              <span>JHT ({{ form.jhtEmployeePercent }}%):</span>
              <strong>{{ formatCurrency(simJhtEmp) }}</strong>
            </div>
            <div class="d-flex justify-space-between text-body-2">
              <span>Jaminan Pensiun ({{ form.jpEmployeePercent }}%):</span>
              <strong>{{ formatCurrency(simJpEmp) }}</strong>
            </div>
            <VDivider />
            <div class="d-flex justify-space-between text-h6 text-primary">
              <span>Total Potongan Slip Gaji:</span>
              <span>{{ formatCurrency(simTotalEmp) }}</span>
            </div>
            <VAlert type="info" variant="tonal" density="compact" class="mt-2">
              Hanya diterapkan pada karyawan yang sudah memiliki No. BPJS Kesehatan / Ketenagakerjaan di Master Karyawan.
            </VAlert>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" location="top end">
      {{ snackbar.text }}
    </VSnackbar>
  </section>
</template>
