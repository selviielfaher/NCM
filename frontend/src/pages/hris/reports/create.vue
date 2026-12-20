<script setup>
import coreService from '@/services/core.service'
import hrisService from '@/services/hris.service'
import projectService from '@/services/project.service'
import { useAuthStore } from '@/stores/auth'
import { formatDate } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'hris:report:create',
  },
})

const router = useRouter()
const authStore = useAuthStore()

const saving = ref(false)
const savingMode = ref('submitted')
const uploadingFile = ref(false)
const loadingContext = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const toIsoDate = d => {
  const yr = d.getFullYear()
  const mo = String(d.getMonth() + 1).padStart(2, '0')
  const dy = String(d.getDate()).padStart(2, '0')
  return `${yr}-${mo}-${dy}`
}

const getPeriodByType = type => {
  const now = new Date()
  if (type === 'weekly') {
    const day = now.getDay() || 7
    const start = new Date(now)
    start.setDate(now.getDate() - day + 1)
    const end = new Date(start)
    end.setDate(start.getDate() + 6)
    return { start: toIsoDate(start), end: toIsoDate(end) }
  }
  if (type === 'monthly') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1)
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0)
    return { start: toIsoDate(start), end: toIsoDate(end) }
  }
  const today = toIsoDate(now)
  return { start: today, end: today }
}

const initialPeriod = getPeriodByType('daily')

const form = reactive({
  reportType: 'daily',
  periodStart: initialPeriod.start,
  periodEnd: initialPeriod.end,
  achievements: '',
  tasksText: '',
  blockers: '',
  nextPlan: '',
  attachments: [],
})

const newTaskInput = ref('')
const monthlyPeriod = ref(toIsoDate(new Date()).slice(0, 7))
const myReports = ref([])
const lastReport = ref(null)
const doneTasks = ref([])
const myKpis = ref([])
const autoSummary = ref(null)
const loadingAutoSummary = ref(false)

const taskItems = computed(() =>
  form.tasksText
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean),
)

const periodMeta = computed(() => {
  if (form.reportType === 'weekly') {
    return {
      achievementsLabel: 'Ringkasan Capaian Minggu Ini *',
      achievementsPlaceholder: 'Tuliskan highlight capaian & progres utama sepanjang minggu ini...',
      blockersLabel: 'Kendala / Butuh Eskalasi Minggu Ini (Opsional)',
      nextPlanLabel: 'Rencana Minggu Depan (Opsional)',
      nextPlanPlaceholder: 'Target & prioritas kerja untuk minggu depan...',
    }
  }
  if (form.reportType === 'monthly') {
    return {
      achievementsLabel: 'Ringkasan Evaluasi & Capaian Bulan Ini *',
      achievementsPlaceholder: 'Tuliskan hasil utama terhadap target KPI & pencapaian penting bulan ini...',
      blockersLabel: 'Kendala / Catatan Evaluasi Bulanan (Opsional)',
      nextPlanLabel: 'Prioritas Bulan Depan (Opsional)',
      nextPlanPlaceholder: 'Fokus utama & target perbaikan untuk bulan depan...',
    }
  }
  return {
    achievementsLabel: 'Ringkasan Hasil Hari Ini *',
    achievementsPlaceholder: 'Contoh: Menyelesaikan instalasi 4 unit CCTV lantai 2 & mengirimkan revisi penawaran ke klien...',
    blockersLabel: 'Kendala Hari Ini (Opsional)',
    nextPlanLabel: 'Rencana Besok (Opsional)',
    nextPlanPlaceholder: 'Prioritas pekerjaan untuk esok hari...',
  }
})

watch(() => form.reportType, newType => {
  const p = getPeriodByType(newType)
  form.periodStart = p.start
  form.periodEnd = p.end
  if (newType === 'monthly') {
    monthlyPeriod.value = p.start.slice(0, 7)
  }
})

watch(monthlyPeriod, val => {
  if (form.reportType !== 'monthly' || !val) return
  const [yr, mo] = val.split('-').map(Number)
  if (!yr || !mo) return
  const start = new Date(yr, mo - 1, 1)
  const end = new Date(yr, mo, 0)
  form.periodStart = toIsoDate(start)
  form.periodEnd = toIsoDate(end)
})

const onDailyDateChange = val => {
  form.periodStart = val
  form.periodEnd = val
}

const sourceReportsInPeriod = computed(() => {
  if (form.reportType === 'daily') return []
  const allowedTypes = form.reportType === 'weekly' ? ['daily'] : ['weekly', 'daily']
  const startMs = new Date(`${form.periodStart}T00:00:00`).getTime()
  const endMs = new Date(`${form.periodEnd}T23:59:59`).getTime()
  return myReports.value.filter(r => {
    if (!allowedTypes.includes(r.reportType)) return false
    const t = new Date(r.periodStart).getTime()
    return t >= startMs && t <= endMs
  })
})

const summarizeFromChildReports = () => {
  const list = sourceReportsInPeriod.value
  if (!list.length) return
  let addedTasks = 0
  const achievementLines = []
  for (const r of list) {
    if (r.achievements) {
      achievementLines.push(`• (${formatDate(r.periodStart)}) ${r.achievements}`)
    }
    for (const t of (r.tasksCompleted || [])) {
      if (!taskItems.value.includes(t)) {
        addTaskItem(t)
        addedTasks++
      }
    }
  }
  if (!form.achievements.trim() && achievementLines.length) {
    form.achievements = achievementLines.join('\n')
  }
  snackbar.color = 'success'
  snackbar.text = `Merangkum ${list.length} laporan (${addedTasks} pekerjaan selesai ditambahkan)`
  snackbar.show = true
}

const setYesterday = () => {
  const y = new Date()
  y.setDate(y.getDate() - 1)
  const iso = toIsoDate(y)
  form.reportType = 'daily'
  form.periodStart = iso
  form.periodEnd = iso
}

const addTaskItem = text => {
  const clean = String(text || '').trim()
  if (!clean) return
  if (taskItems.value.includes(clean)) return
  form.tasksText = form.tasksText.trim()
    ? `${form.tasksText.trim()}\n${clean}`
    : clean
}

const handleQuickAddTask = () => {
  if (!newTaskInput.value.trim()) return
  addTaskItem(newTaskInput.value)
  newTaskInput.value = ''
}

const removeTaskItem = idx => {
  const list = [...taskItems.value]
  list.splice(idx, 1)
  form.tasksText = list.join('\n')
}

const importAllDoneTasks = () => {
  let added = 0
  for (const t of doneTasks.value) {
    const label = t.projectId?.code ? `[${t.projectId.code}] ${t.title}` : t.title
    if (!taskItems.value.includes(label)) {
      addTaskItem(label)
      added++
    }
  }
  snackbar.color = added > 0 ? 'success' : 'info'
  snackbar.text = added > 0
    ? `${added} task selesai berhasil dimasukkan ke laporan`
    : 'Semua task selesai sudah ada di daftar'
  snackbar.show = true
}

const copyLastPlanToTasks = () => {
  if (!lastReport.value?.nextPlan) return
  const lines = lastReport.value.nextPlan.split('\n').map(s => s.trim()).filter(Boolean)
  lines.forEach(addTaskItem)
  snackbar.color = 'success'
  snackbar.text = 'Rencana periode sebelumnya disalin ke daftar pekerjaan'
  snackbar.show = true
}

const loadAssistantContext = async () => {
  loadingContext.value = true
  try {
    const myId = String(authStore.user?.id || authStore.user?._id || '')
    const [repRes, taskRes, kpiRes] = await Promise.allSettled([
      hrisService.getReports({ page: 1, limit: 40 }),
      projectService.getTasks({ status: 'done', limit: 12 }),
      hrisService.getKpi({ page: 1, limit: 5 }),
    ])

    if (repRes.status === 'fulfilled') {
      const list = repRes.value?.data?.data || []
      myReports.value = list.filter(r => String(r.userId) === myId)
      lastReport.value = myReports.value[0] || list[0] || null
    }
    if (taskRes.status === 'fulfilled') {
      const list = taskRes.value?.data?.data || taskRes.value?.data || []
      doneTasks.value = Array.isArray(list) ? list : []
    }
    if (kpiRes.status === 'fulfilled') {
      const list = kpiRes.value?.data?.data || []
      myKpis.value = Array.isArray(list) ? list : []
    }
  } finally {
    loadingContext.value = false
  }
}

const handleFilesSelected = async files => {
  const list = Array.isArray(files) ? files : files ? [files] : []
  if (!list.length) return
  uploadingFile.value = true
  try {
    for (const file of list) {
      const res = await coreService.uploadFile(file, 'hris')
      if (res.data?.url) form.attachments.push(res.data.url)
    }
    snackbar.color = 'success'
    snackbar.text = `${list.length} lampiran berhasil diunggah`
    snackbar.show = true
  } catch {
    snackbar.color = 'error'
    snackbar.text = 'Gagal mengunggah lampiran'
    snackbar.show = true
  } finally {
    uploadingFile.value = false
  }
}

const submit = async (status = 'submitted') => {
  if (!form.achievements.trim()) {
    snackbar.color = 'error'
    snackbar.text = 'Ringkasan hasil / capaian utama wajib diisi'
    snackbar.show = true
    return
  }

  savingMode.value = status
  saving.value = true
  try {
    await hrisService.createReport({
      reportType: form.reportType,
      periodStart: form.periodStart,
      periodEnd: form.periodEnd,
      achievements: form.achievements.trim(),
      tasksCompleted: taskItems.value,
      blockers: form.blockers.trim(),
      nextPlan: form.nextPlan.trim(),
      attachments: form.attachments,
      status,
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

const loadAutoSummary = async () => {
  if (!form.periodStart || !form.periodEnd) return
  loadingAutoSummary.value = true
  try {
    const res = await hrisService.getReportAutoSummary({
      reportType: form.reportType,
      periodStart: form.periodStart,
      periodEnd: form.periodEnd,
    })
    autoSummary.value = res.data || null
  } catch {
    autoSummary.value = null
  } finally {
    loadingAutoSummary.value = false
  }
}

const importSuggestedTasks = () => {
  const list = autoSummary.value?.suggestedTasks || []
  if (!list.length) return
  let added = 0
  for (const t of list) {
    if (!taskItems.value.includes(t)) {
      addTaskItem(t)
      added++
    }
  }
  snackbar.color = added > 0 ? 'success' : 'info'
  snackbar.text = added > 0
    ? `${added} aktivitas sistem berhasil ditambahkan ke daftar`
    : 'Semua aktivitas sistem sudah ada di daftar'
  snackbar.show = true
}

watch(
  [() => form.reportType, () => form.periodStart, () => form.periodEnd],
  loadAutoSummary,
)

onMounted(() => {
  loadAssistantContext()
  loadAutoSummary()
})
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-center justify-space-between gap-2 mb-4">
      <div class="d-flex align-center gap-2">
        <VBtn icon variant="tonal" size="small" to="/hris/reports">
          <VIcon icon="tabler-arrow-left" />
        </VBtn>
        <div>
          <h4 class="text-h4">Buat Work Report Karyawan</h4>
          <p class="text-body-2 text-medium-emphasis mb-0">
            Catat capaian kerja, pekerjaan selesai, kendala, dan rencana berikutnya.
          </p>
        </div>
      </div>

      <div class="d-flex align-center gap-2">
        <VBtn
          size="small"
          variant="outlined"
          color="secondary"
          @click="setYesterday"
        >
          Laporan Kemarin
        </VBtn>
      </div>
    </div>

    <VRow>
      <!-- Kolom Kiri: Form Utama -->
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
              <VCol v-if="form.reportType === 'daily'" cols="12" md="8">
                <AppTextField
                  :model-value="form.periodStart"
                  label="Tanggal Laporan *"
                  type="date"
                  @update:model-value="onDailyDateChange"
                />
              </VCol>
              <VCol v-else-if="form.reportType === 'monthly'" cols="12" md="8">
                <AppTextField
                  v-model="monthlyPeriod"
                  label="Bulan Laporan *"
                  type="month"
                />
              </VCol>
              <template v-else>
                <VCol cols="6" md="4">
                  <AppTextField v-model="form.periodStart" label="Mulai Periode *" type="date" />
                </VCol>
                <VCol cols="6" md="4">
                  <AppTextField v-model="form.periodEnd" label="Akhir Periode *" type="date" />
                </VCol>
              </template>
            </VRow>

            <AppTextarea
              v-model="form.achievements"
              :label="periodMeta.achievementsLabel"
              :placeholder="periodMeta.achievementsPlaceholder"
              rows="3"
              class="mb-4"
            />

            <!-- Quick-Add Pekerjaan Selesai + Preview Chips -->
            <div class="mb-4">
              <div class="d-flex align-center justify-space-between mb-1">
                <span class="text-body-2 font-weight-medium">Daftar Pekerjaan Selesai</span>
                <span class="text-caption text-medium-emphasis">{{ taskItems.length }} item</span>
              </div>

              <div class="d-flex gap-2 mb-2">
                <AppTextField
                  v-model="newTaskInput"
                  placeholder="Ketik 1 pekerjaan selesai lalu tekan Enter..."
                  density="compact"
                  hide-details
                  @keyup.enter="handleQuickAddTask"
                />
                <VBtn
                  color="primary"
                  variant="tonal"
                  size="small"
                  prepend-icon="tabler-plus"
                  @click="handleQuickAddTask"
                >
                  Tambah
                </VBtn>
              </div>

              <div v-if="taskItems.length" class="d-flex flex-wrap gap-1 mb-2">
                <VChip
                  v-for="(item, idx) in taskItems"
                  :key="idx"
                  size="small"
                  color="primary"
                  variant="tonal"
                  closable
                  @click:close="removeTaskItem(idx)"
                >
                  {{ item }}
                </VChip>
              </div>

              <AppTextarea
                v-model="form.tasksText"
                placeholder="Atau tempel banyak item sekaligus (1 item per baris)..."
                rows="3"
                density="compact"
              />
            </div>

            <VRow>
              <VCol cols="12" md="6">
                <AppTextarea
                  v-model="form.blockers"
                  :label="periodMeta.blockersLabel"
                  placeholder="Ada hambatan teknis, material, atau menunggu approval?"
                  rows="3"
                  class="mb-3"
                />
              </VCol>
              <VCol cols="12" md="6">
                <AppTextarea
                  v-model="form.nextPlan"
                  :label="periodMeta.nextPlanLabel"
                  :placeholder="periodMeta.nextPlanPlaceholder"
                  rows="3"
                  class="mb-3"
                />
              </VCol>
            </VRow>

            <div class="mb-5">
              <VFileInput
                label="Lampiran Pendukung (Opsional)"
                placeholder="Pilih foto progres, dokumen PDF, atau Excel..."
                prepend-icon=""
                prepend-inner-icon="tabler-paperclip"
                variant="outlined"
                density="comfortable"
                multiple
                accept="image/*,.pdf,.doc,.docx,.xlsx"
                :loading="uploadingFile"
                hide-details
                @update:model-value="handleFilesSelected"
              />
              <div v-if="form.attachments.length" class="d-flex flex-wrap gap-2 mt-2">
                <VChip
                  v-for="(url, i) in form.attachments"
                  :key="i"
                  size="small"
                  color="info"
                  variant="tonal"
                  closable
                  @click:close="form.attachments.splice(i, 1)"
                >
                  Lampiran #{{ i + 1 }}
                </VChip>
              </div>
            </div>

            <div class="d-flex flex-wrap justify-end gap-2">
              <VBtn
                color="secondary"
                variant="tonal"
                :loading="saving && savingMode === 'draft'"
                prepend-icon="tabler-device-floppy"
                @click="submit('draft')"
              >
                Simpan Draft
              </VBtn>
              <VBtn
                color="primary"
                :loading="saving && savingMode === 'submitted'"
                prepend-icon="tabler-send"
                @click="submit('submitted')"
              >
                Kirim Work Report
              </VBtn>
            </div>
          </VCardText>
        </VCard>
      </VCol>

      <!-- Kolom Kanan: Asisten Pengisian Cepat -->
      <VCol cols="12" md="4">
        <VCard v-if="form.reportType !== 'daily'" class="mb-4">
          <VCardTitle class="text-subtitle-1 d-flex align-center gap-2">
            <VIcon icon="tabler-sparkles" size="18" color="warning" />
            Rangkum Laporan Periode Ini
          </VCardTitle>
          <VCardText>
            <template v-if="sourceReportsInPeriod.length">
              <p class="text-caption text-medium-emphasis mb-3">
                Ditemukan <strong>{{ sourceReportsInPeriod.length }}</strong> laporan {{ form.reportType === 'weekly' ? 'harian' : 'harian/mingguan' }} pada periode ini. Tarik otomatis ke form agar tidak mengetik ulang.
              </p>
              <VBtn
                block
                size="small"
                variant="tonal"
                color="warning"
                prepend-icon="tabler-wand"
                @click="summarizeFromChildReports"
              >
                Rangkum {{ sourceReportsInPeriod.length }} Laporan
              </VBtn>
            </template>
            <p v-else class="text-caption text-medium-emphasis mb-0">
              Belum ada laporan {{ form.reportType === 'weekly' ? 'harian' : 'harian/mingguan' }} pada rentang periode ini untuk dirangkum.
            </p>
          </VCardText>
        </VCard>

        <VCard v-if="form.reportType === 'monthly' && myKpis.length" class="mb-4">
          <VCardTitle class="text-subtitle-1 d-flex align-center gap-2">
            <VIcon icon="tabler-target-arrow" size="18" color="success" />
            Referensi Target KPI
          </VCardTitle>
          <VCardText>
            <div v-for="k in myKpis.slice(0, 2)" :key="k._id" class="mb-2">
              <div class="text-caption font-weight-semibold">{{ k.periodLabel || 'KPI Aktif' }}</div>
              <div class="text-caption text-medium-emphasis">
                Skor saat ini: {{ k.totalScore ?? '-' }}%
              </div>
            </div>
          </VCardText>
        </VCard>

        <VCard class="mb-4">
          <VCardTitle class="text-subtitle-1 d-flex align-center gap-2">
            <VIcon icon="tabler-chart-bar" size="18" color="info" />
            Ringkasan Otomatis Divisi
          </VCardTitle>
          <VCardText>
            <VProgressLinear v-if="loadingAutoSummary" indeterminate color="info" class="mb-2" />
            <template v-else-if="autoSummary?.metrics?.length">
              <div class="text-caption text-medium-emphasis mb-2">
                Data sistem periode ini (otomatis dilampirkan saat submit):
              </div>
              <div class="d-flex flex-column gap-2 mb-3">
                <div
                  v-for="m in autoSummary.metrics"
                  :key="m.key"
                  class="d-flex align-center justify-space-between pa-2 rounded border"
                >
                  <span class="text-caption text-medium-emphasis">{{ m.label }}</span>
                  <span class="text-caption font-weight-semibold text-primary">{{ m.formattedValue }}</span>
                </div>
              </div>
              <VBtn
                v-if="autoSummary.suggestedTasks?.length"
                block
                size="small"
                variant="tonal"
                color="info"
                prepend-icon="tabler-download"
                @click="importSuggestedTasks"
              >
                Salin {{ autoSummary.suggestedTasks.length }} Aktivitas Sistem
              </VBtn>
            </template>
            <p v-else class="text-caption text-medium-emphasis mb-0">
              Belum ada aktivitas modul tercatat pada periode ini.
            </p>
          </VCardText>
        </VCard>

        <VCard class="mb-4">
          <VCardTitle class="text-subtitle-1 d-flex align-center gap-2">
            <VIcon icon="tabler-checklist" size="18" color="primary" />
            Tarik Task Selesai
          </VCardTitle>
          <VCardText>
            <VProgressLinear v-if="loadingContext" indeterminate color="primary" class="mb-2" />
            <template v-else-if="doneTasks.length">
              <p class="text-caption text-medium-emphasis mb-2">
                Klik task di bawah untuk langsung masuk ke daftar pekerjaan selesai:
              </p>
              <div class="d-flex flex-column gap-2 mb-3">
                <div
                  v-for="t in doneTasks.slice(0, 6)"
                  :key="t._id"
                  class="d-flex align-center justify-space-between gap-2 pa-2 rounded border"
                >
                  <span class="text-caption text-truncate">
                    {{ t.projectId?.code ? `[${t.projectId.code}] ` : '' }}{{ t.title }}
                  </span>
                  <VBtn
                    size="x-small"
                    variant="tonal"
                    color="primary"
                    icon="tabler-plus"
                    @click="addTaskItem(t.projectId?.code ? `[${t.projectId.code}] ${t.title}` : t.title)"
                  />
                </div>
              </div>
              <VBtn
                block
                size="small"
                variant="tonal"
                color="primary"
                prepend-icon="tabler-download"
                @click="importAllDoneTasks"
              >
                Masukkan Semua ({{ doneTasks.slice(0, 6).length }})
              </VBtn>
            </template>
            <p v-else class="text-caption text-medium-emphasis mb-0">
              Belum ada task berstatus selesai yang tersedia untuk ditarik otomatis.
            </p>
          </VCardText>
        </VCard>

        <VCard class="mb-4">
          <VCardTitle class="text-subtitle-1 d-flex align-center gap-2">
            <VIcon icon="tabler-history" size="18" color="info" />
            Rencana Laporan Terakhir
          </VCardTitle>
          <VCardText>
            <template v-if="lastReport">
              <div class="text-caption text-medium-emphasis mb-1">
                {{ lastReport.reportNumber }} • {{ formatDate(lastReport.periodEnd) }}
              </div>
              <div v-if="lastReport.nextPlan" class="text-body-2 pa-2 rounded bg-var-theme-background mb-2" style="white-space: pre-line;">
                {{ lastReport.nextPlan }}
              </div>
              <div v-else class="text-caption text-medium-emphasis mb-2">
                Tidak ada catatan rencana pada laporan terakhir.
              </div>
              <VBtn
                v-if="lastReport.nextPlan"
                size="small"
                variant="tonal"
                color="info"
                block
                prepend-icon="tabler-copy"
                @click="copyLastPlanToTasks"
              >
                Salin ke Pekerjaan Selesai
              </VBtn>
            </template>
            <p v-else class="text-caption text-medium-emphasis mb-0">
              Belum ada riwayat laporan sebelumnya.
            </p>
          </VCardText>
        </VCard>

        <VCard variant="tonal" color="secondary">
          <VCardText class="text-caption">
            <div class="font-weight-semibold mb-1">Tips Work Report Efektif:</div>
            <ul class="ps-4 mb-0">
              <li>Tulis <strong>output/hasil terukur</strong> di Ringkasan Utama.</li>
              <li>Gunakan <strong>Simpan Draft</strong> jika ingin mencicil dari pagi hingga sore.</li>
              <li>Catat kendala lebih awal agar atasan bisa langsung membantu eskalasi.</li>
            </ul>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
