<script setup>
import coreService from '@/services/core.service'
import hrisService from '@/services/hris.service'

definePage({
  meta: {
    permission: 'hris:report:create',
  },
})

const router = useRouter()
const saving = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const today = new Date().toISOString().slice(0, 10)
const form = reactive({
  reportType: 'daily',
  periodStart: today,
  periodEnd: today,
  achievements: '',
  tasksText: '',
  blockers: '',
  nextPlan: '',
  attachments: [],
  status: 'submitted',
})

const uploadingFile = ref(false)

const uploadAttachment = async event => {
  const file = event?.target?.files?.[0]
  if (!file) return
  uploadingFile.value = true
  try {
    const res = await coreService.uploadFile(file, 'hris')
    if (res.data?.url) form.attachments.push(res.data.url)
    snackbar.color = 'success'
    snackbar.text = 'Lampiran berhasil diunggah'
    snackbar.show = true
  } catch {
    snackbar.color = 'error'
    snackbar.text = 'Gagal mengunggah lampiran'
    snackbar.show = true
  } finally {
    uploadingFile.value = false
  }
}

const submit = async () => {
  if (!form.achievements.trim()) {
    snackbar.color = 'error'
    snackbar.text = 'Ringkasan capaian kerja utama wajib diisi'
    snackbar.show = true
    return
  }

  const tasksCompleted = form.tasksText
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean)

  saving.value = true
  try {
    await hrisService.createReport({
      reportType: form.reportType,
      periodStart: form.periodStart,
      periodEnd: form.periodEnd,
      achievements: form.achievements.trim(),
      tasksCompleted,
      blockers: form.blockers.trim(),
      nextPlan: form.nextPlan.trim(),
      attachments: form.attachments,
      status: form.status,
    })
    router.push('/hris/reports')
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal menyimpan work report'
    snackbar.show = true
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <div class="d-flex align-center gap-2 mb-4">
      <VBtn icon variant="tonal" size="small" to="/hris/reports">
        <VIcon icon="tabler-arrow-left" />
      </VBtn>
      <h4 class="text-h4">Buat Work Report Karyawan</h4>
    </div>

    <VRow>
      <VCol cols="12" md="8">
        <VCard>
          <VCardText>
            <VRow class="mb-2">
              <VCol cols="12" md="4">
                <AppSelect
                  v-model="form.reportType"
                  label="Tipe Laporan *"
                  :items="[
                    { title: 'Harian (Daily)', value: 'daily' },
                    { title: 'Mingguan (Weekly)', value: 'weekly' },
                    { title: 'Bulanan (Monthly)', value: 'monthly' },
                  ]"
                />
              </VCol>
              <VCol cols="6" md="4">
                <AppTextField v-model="form.periodStart" label="Mulai Periode *" type="date" />
              </VCol>
              <VCol cols="6" md="4">
                <AppTextField v-model="form.periodEnd" label="Akhir Periode *" type="date" />
              </VCol>
            </VRow>

            <AppTextarea
              v-model="form.achievements"
              label="Ringkasan Hasil / Capaian Utama *"
              placeholder="Tuliskan hasil/output utama yang berhasil dicapai pada periode ini..."
              rows="3"
              class="mb-3"
            />

            <AppTextarea
              v-model="form.tasksText"
              label="Daftar Pekerjaan Selesai (1 item per baris)"
              placeholder="Contoh:&#10;Follow-up 5 prospek klien baru&#10;Finalisasi penawaran proyek RS X"
              rows="4"
              class="mb-3"
            />

            <AppTextarea
              v-model="form.blockers"
              label="Kendala / Butuh Eskalasi (Opsional)"
              rows="2"
              class="mb-3"
            />

            <AppTextarea
              v-model="form.nextPlan"
              label="Rencana Periode Berikutnya (Opsional)"
              rows="2"
              class="mb-3"
            />

            <div class="mb-4">
              <div class="text-caption text-medium-emphasis mb-1">Lampiran Pendukung (Opsional)</div>
              <input type="file" accept="image/*,.pdf,.doc,.docx,.xlsx" @change="uploadAttachment">
              <VProgressLinear v-if="uploadingFile" indeterminate color="primary" class="mt-2" />
              <div v-if="form.attachments.length" class="d-flex flex-wrap gap-2 mt-2">
                <VChip
                  v-for="(url, i) in form.attachments"
                  :key="i"
                  size="small"
                  closable
                  @click:close="form.attachments.splice(i, 1)"
                >
                  Lampiran #{{ i + 1 }}
                </VChip>
              </div>
            </div>

            <VBtn color="primary" :loading="saving" prepend-icon="tabler-send" @click="submit">
              Kirim Work Report
            </VBtn>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
