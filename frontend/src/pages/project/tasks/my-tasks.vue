<script setup>
import { useAuthStore } from '@/stores/auth'
import { useCoreStore } from '@/stores/core'
import { useProjectStore } from '@/stores/project'
import projectService from '@/services/project.service'
import inventoryService from '@/services/inventory.service'
import coreService from '@/services/core.service'
import { API_BASE_URL } from '@/utils/api'
import { formatDate, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'project:task:read',
  },
})

const authStore = useAuthStore()
const coreStore = useCoreStore()
const projectStore = useProjectStore()

const snackbar = ref({ show: false, color: 'success', text: '' })
const uploadingTaskId = ref(null)
const statusTab = ref('active') // 'active' | 'done' | 'all'

// Scope filter: default strictly 'mine' (tasks assigned to current user's email/account)
const canReadAll = computed(() => authStore.can('project:task:read_all'))
const canCreateTask = computed(() => authStore.can('project:task:create'))
const currentUserId = computed(() => authStore.user?.id || authStore.user?._id)
const scopeMode = ref('mine') // 'mine' | 'all'
const filterAssigneeId = ref(null)

// Work Report history map keyed by taskId
const taskReportsMap = ref({})
const historyDialog = ref(false)
const historyTask = ref(null)

// Quick Assign Task modal (for PM / Director / Super Admin)
const assignDialog = ref(false)
const assignSubmitting = ref(false)
const suppliers = ref([])
const assignForm = ref({
  projectId: null,
  assigneeId: null,
  executorType: 'internal',
  subconSupplierId: null,
  subconSpkNumber: '',
  title: '',
  description: '',
  priority: 'medium',
  dueDate: '',
})

// Quick Work Report modal (lengkap dengan jam, foto kamera, nextAction & auto-update status)
const wrDialog = ref(false)
const wrSubmitting = ref(false)
const wrUploadingPhoto = ref(false)
const wrTargetTask = ref(null)
const wrForm = ref({
  workType: 'onsite',
  startTime: '08:30',
  endTime: '17:00',
  workSummary: '',
  issuesFound: '',
  nextAction: '',
  attachments: [],
  nextTaskStatus: 'review',
})

// Photo Lightbox
const lightboxDialog = ref(false)
const lightboxUrl = ref('')

const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '')
const resolveFileUrl = url => (url && !url.startsWith('http') ? `${backendOrigin}${url}` : url)

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const STATUS_OPTIONS = [
  { title: 'To Do', value: 'todo' },
  { title: 'In Progress', value: 'in_progress' },
  { title: 'Review', value: 'review' },
  { title: 'Done', value: 'done' },
]

const PRIORITY_COLORS = {
  low: 'secondary',
  medium: 'info',
  high: 'warning',
  urgent: 'error',
}

const userOptions = computed(() =>
  coreStore.users.map(u => ({ title: `${u.name} (${u.email})`, value: u._id })),
)

const projectOptions = computed(() =>
  projectStore.projects.map(p => ({ title: `${p.projectNumber} — ${p.name}`, value: p._id })),
)

const supplierOptions = computed(() =>
  suppliers.value.map(s => ({ title: `${s.name} (${s.code})`, value: s._id })),
)

const router = useRouter()
const goCreateSubconBill = task => {
  router.push({
    path: '/finance/vendor-bills/create',
    query: {
      projectId: task.projectId?._id || task.projectId || '',
      supplierId: task.subconSupplierId?._id || task.subconSupplierId || '',
      spk: task.subconSpkNumber || '',
      title: `Jasa Subkon: ${task.title}`,
    },
  })
}

const activeCount = computed(() => projectStore.tasks.filter(t => t.status !== 'done').length)
const doneCount = computed(() => projectStore.tasks.filter(t => t.status === 'done').length)

const filteredTasks = computed(() => {
  if (statusTab.value === 'active')
    return projectStore.tasks.filter(t => t.status !== 'done')
  if (statusTab.value === 'done')
    return projectStore.tasks.filter(t => t.status === 'done')
  return projectStore.tasks
})

const isOverdue = task => {
  if (!task.dueDate || task.status === 'done') return false
  const due = new Date(task.dueDate)
  due.setHours(23, 59, 59, 999)
  return due < new Date()
}

const checklistProgress = task => {
  const list = task.checklists || []
  if (!list.length) return null
  const done = list.filter(c => c.isDone).length
  return { done, total: list.length, pct: Math.round((done / list.length) * 100) }
}

const loadWorkReportsForTasks = async tasks => {
  const projIds = [...new Set(tasks.map(t => t.projectId?._id || t.projectId).filter(Boolean))]
  const map = {}
  await Promise.all(
    projIds.map(async pid => {
      try {
        const res = await projectService.getWorkReports(pid)
        for (const wr of (res.data || [])) {
          const tid = wr.taskId?._id || wr.taskId
          if (!tid) continue
          if (!map[tid]) map[tid] = []
          map[tid].push(wr)
        }
      } catch {
        // Abaikan jika user tidak punya akses baca work report proyek
      }
    }),
  )
  taskReportsMap.value = map
}

const loadMyTasks = async () => {
  try {
    const params = { limit: 100 }
    if (canReadAll.value) {
      if (scopeMode.value === 'mine')
        params.assigneeId = currentUserId.value
      else if (filterAssigneeId.value)
        params.assigneeId = filterAssigneeId.value
    }
    await projectStore.fetchTasks(params)
    await loadWorkReportsForTasks(projectStore.tasks)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat daftar tugas'), 'error')
  }
}

watch([scopeMode, filterAssigneeId], loadMyTasks)

const openAssignDialog = async () => {
  const tasksToLoad = []
  if (!coreStore.users.length && authStore.can('core:user:read'))
    tasksToLoad.push(coreStore.fetchUsers({ limit: 100 }).catch(() => {}))
  if (!projectStore.projects.length)
    tasksToLoad.push(projectStore.fetchProjects({ limit: 100 }).catch(() => {}))
  if (!suppliers.value.length)
    tasksToLoad.push(inventoryService.getSuppliers({ limit: 100 }).then(r => { suppliers.value = r.data || [] }).catch(() => {}))
  if (tasksToLoad.length) await Promise.all(tasksToLoad)

  assignForm.value = {
    projectId: projectStore.projects[0]?._id || null,
    assigneeId: currentUserId.value || null,
    executorType: 'internal',
    subconSupplierId: null,
    subconSpkNumber: '',
    title: '',
    description: '',
    priority: 'medium',
    dueDate: '',
  }
  assignDialog.value = true
}

const submitAssignTask = async () => {
  if (!assignForm.value.projectId || !assignForm.value.assigneeId || !assignForm.value.title.trim()) {
    showToast('Proyek, Email User penerima tugas, dan Judul Tugas wajib diisi', 'error')
    return
  }

  assignSubmitting.value = true
  try {
    await projectService.createTask({
      projectId: assignForm.value.projectId,
      assigneeId: assignForm.value.assigneeId,
      executorType: assignForm.value.executorType,
      subconSupplierId: assignForm.value.executorType === 'subcon' ? assignForm.value.subconSupplierId : null,
      subconSpkNumber: assignForm.value.executorType === 'subcon' ? assignForm.value.subconSpkNumber.trim() : '',
      title: assignForm.value.title.trim(),
      description: assignForm.value.description.trim(),
      priority: assignForm.value.priority,
      dueDate: assignForm.value.dueDate || undefined,
    })
    assignDialog.value = false
    showToast('Tugas berhasil di-assign ke user terkait')
    await loadMyTasks()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menambahkan tugas'), 'error')
  } finally {
    assignSubmitting.value = false
  }
}

const changeStatus = async (task, status) => {
  try {
    await projectService.updateTaskStatus(task._id, status)
    showToast('Status tugas diperbarui')
    await loadMyTasks()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memperbarui status tugas'), 'error')
  }
}

const toggleChecklist = async (task, idx) => {
  const updated = (task.checklists || []).map((c, i) => ({
    label: c.label,
    isDone: i === idx ? !c.isDone : Boolean(c.isDone),
  }))
  try {
    await projectService.updateTask(task._id, { checklists: updated })
    await loadMyTasks()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memperbarui checklist'), 'error')
  }
}

const uploadEvidence = async (task, event) => {
  const files = Array.from(event.target?.files || [])
  if (!files.length) return
  uploadingTaskId.value = task._id
  try {
    const uploadedUrls = []
    for (const file of files) {
      const res = await coreService.uploadFile(file, 'project')
      if (res.data?.url) uploadedUrls.push(res.data.url)
    }
    const nextAttachments = [...(task.attachments || []), ...uploadedUrls]
    await projectService.updateTask(task._id, { attachments: nextAttachments })
    showToast(`${uploadedUrls.length} foto bukti kerja berhasil diunggah`)
    await loadMyTasks()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengunggah foto bukti'), 'error')
  } finally {
    uploadingTaskId.value = null
    if (event.target) event.target.value = ''
  }
}

const openQuickWr = task => {
  wrTargetTask.value = task
  wrForm.value = {
    workType: 'onsite',
    startTime: '08:30',
    endTime: '17:00',
    workSummary: '',
    issuesFound: '',
    nextAction: '',
    // Otomatis sertakan foto bukti task yang sudah ada agar teknisi tidak perlu upload 2x
    attachments: [...(task.attachments || [])],
    nextTaskStatus: task.status === 'done' ? 'keep' : 'review',
  }
  wrDialog.value = true
}

const uploadWrPhotos = async event => {
  const files = Array.from(event.target?.files || [])
  if (!files.length) return
  wrUploadingPhoto.value = true
  try {
    for (const file of files) {
      const res = await coreService.uploadFile(file, 'project')
      if (res.data?.url) wrForm.value.attachments.push(res.data.url)
    }
    showToast(`${files.length} foto dokumentasi ditambahkan ke Work Report`)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengunggah foto Work Report'), 'error')
  } finally {
    wrUploadingPhoto.value = false
    if (event.target) event.target.value = ''
  }
}

const submitQuickWr = async () => {
  if (!wrForm.value.workSummary.trim()) {
    showToast('Ringkasan pekerjaan wajib diisi', 'error')
    return
  }
  wrSubmitting.value = true
  try {
    await projectService.createWorkReport(wrTargetTask.value.projectId._id, {
      taskId: wrTargetTask.value._id,
      workType: wrForm.value.workType,
      startTime: wrForm.value.startTime,
      endTime: wrForm.value.endTime,
      workSummary: wrForm.value.workSummary.trim(),
      issuesFound: wrForm.value.issuesFound.trim(),
      nextAction: wrForm.value.nextAction.trim(),
      attachments: wrForm.value.attachments,
    })

    if (wrForm.value.nextTaskStatus && wrForm.value.nextTaskStatus !== 'keep' && wrForm.value.nextTaskStatus !== wrTargetTask.value.status) {
      await projectService.updateTaskStatus(wrTargetTask.value._id, wrForm.value.nextTaskStatus)
    }

    wrDialog.value = false
    showToast('Work Report berhasil dikirim & status tugas disinkronkan')
    await loadMyTasks()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengirim Work Report'), 'error')
  } finally {
    wrSubmitting.value = false
  }
}

const openHistory = task => {
  historyTask.value = task
  historyDialog.value = true
}

const openLightbox = url => {
  lightboxUrl.value = resolveFileUrl(url)
  lightboxDialog.value = true
}

onMounted(async () => {
  await loadMyTasks()
  if (canReadAll.value && authStore.can('core:user:read') && !coreStore.users.length) {
    await coreStore.fetchUsers({ limit: 100 }).catch(() => {})
  }
})
</script>

<template>
  <section>
    <!-- Header -->
    <div class="d-flex flex-wrap justify-space-between align-center gap-3 mb-4">
      <div>
        <h4 class="text-h4 font-weight-bold">
          {{ scopeMode === 'mine' ? 'Tugas Lapangan Saya' : 'Semua Tugas Tim Proyek' }}
        </h4>
        <p class="text-body-2 text-medium-emphasis mb-0">
          {{ scopeMode === 'mine'
            ? `Tugas yang di-assign ke ${authStore.user?.email || 'akun Anda'}. Upload foto langsung dari kamera & kirim Work Report.`
            : 'Pantau dan kelola seluruh tugas yang telah di-assign ke anggota tim.' }}
        </p>
      </div>

      <div class="d-flex flex-wrap align-center gap-3">
        <div
          v-if="canReadAll"
          class="d-flex pa-1 rounded border bg-var-theme-background gap-1"
        >
          <VBtn
            size="small"
            :variant="scopeMode === 'mine' ? 'flat' : 'text'"
            :color="scopeMode === 'mine' ? 'primary' : 'default'"
            class="px-3"
            @click="scopeMode = 'mine'"
          >
            Tugas Saya
          </VBtn>
          <VBtn
            size="small"
            :variant="scopeMode === 'all' ? 'flat' : 'text'"
            :color="scopeMode === 'all' ? 'primary' : 'default'"
            class="px-3"
            @click="scopeMode = 'all'"
          >
            Semua Tim
          </VBtn>
        </div>

        <VBtn
          v-if="canCreateTask"
          color="primary"
          prepend-icon="tabler-user-plus"
          @click="openAssignDialog"
        >
          Assign Tugas
        </VBtn>
      </div>
    </div>

    <!-- Filter Bar: Status Tabs + Assignee Email Filter -->
    <VCard class="mb-4">
      <VCardText class="d-flex flex-wrap align-center justify-space-between gap-3 py-3">
        <div class="d-flex flex-wrap gap-2">
          <VBtn
            size="small"
            :variant="statusTab === 'active' ? 'flat' : 'tonal'"
            :color="statusTab === 'active' ? 'primary' : 'secondary'"
            @click="statusTab = 'active'"
          >
            Aktif ({{ activeCount }})
          </VBtn>
          <VBtn
            size="small"
            :variant="statusTab === 'done' ? 'flat' : 'tonal'"
            :color="statusTab === 'done' ? 'success' : 'secondary'"
            @click="statusTab = 'done'"
          >
            Selesai ({{ doneCount }})
          </VBtn>
          <VBtn
            size="small"
            :variant="statusTab === 'all' ? 'flat' : 'tonal'"
            :color="statusTab === 'all' ? 'info' : 'secondary'"
            @click="statusTab = 'all'"
          >
            Semua ({{ projectStore.tasks.length }})
          </VBtn>
        </div>

        <div v-if="canReadAll && scopeMode === 'all'" style="min-width: 280px;">
          <AppAutocomplete
            v-model="filterAssigneeId"
            :items="userOptions"
            placeholder="Filter berdasarkan email / nama user..."
            clearable
            density="compact"
          />
        </div>
      </VCardText>
    </VCard>

    <VProgressLinear
      v-if="projectStore.loading"
      indeterminate
      color="primary"
      class="mb-4"
    />

    <!-- Task Cards -->
    <VRow>
      <VCol
        v-for="task in filteredTasks"
        :key="task._id"
        cols="12"
        md="6"
      >
        <VCard class="h-100 d-flex flex-column">
          <VCardText class="flex-grow-1">
            <!-- Top Row: Project & Badges -->
            <div class="d-flex justify-space-between align-center gap-2 mb-2">
              <span class="text-caption text-primary font-weight-semibold text-truncate">
                {{ task.projectId?.projectNumber }} — {{ task.projectId?.name }}
              </span>
              <div class="d-flex align-center gap-1 flex-shrink-0">
                <VChip
                  v-if="isOverdue(task)"
                  size="x-small"
                  color="error"
                  variant="flat"
                >
                  Overdue
                </VChip>
                <VChip
                  size="x-small"
                  :color="PRIORITY_COLORS[task.priority] || 'secondary'"
                  variant="tonal"
                  class="text-uppercase font-weight-semibold"
                >
                  {{ task.priority }}
                </VChip>
              </div>
            </div>

            <h5 class="text-h5 mb-1">
              {{ task.title }}
            </h5>

            <div v-if="task.assigneeId" class="d-flex align-center gap-1 text-caption text-info mb-1">
              <VIcon icon="tabler-mail" size="14" />
              <span>{{ task.executorType === 'subcon' ? 'PIC Pengawas:' : 'Assigned ke:' }} {{ task.assigneeId.name }} ({{ task.assigneeId.email }})</span>
            </div>

            <div v-if="task.executorType === 'subcon'" class="d-flex flex-wrap align-center gap-2 mb-2">
              <VChip size="x-small" color="warning" variant="tonal" prepend-icon="tabler-truck-delivery">
                SUBCON: {{ task.subconSupplierId?.name || 'Vendor Subkontraktor' }}
                <template v-if="task.subconSpkNumber"> • SPK: {{ task.subconSpkNumber }}</template>
              </VChip>
              <VBtn
                v-if="authStore.can('finance:bill:create')"
                size="x-small"
                variant="tonal"
                color="success"
                prepend-icon="tabler-file-dollar"
                @click="goCreateSubconBill(task)"
              >
                Buat Bill Subkon
              </VBtn>
            </div>

            <p class="text-body-2 text-medium-emphasis mb-3">
              {{ task.description || 'Tidak ada deskripsi tambahan' }}
            </p>

            <!-- Interactive Checklists + Progress Bar -->
            <div v-if="checklistProgress(task)" class="mb-3 pa-3 rounded bg-var-theme-background">
              <div class="d-flex justify-space-between align-center text-caption mb-1">
                <span class="font-weight-semibold">Checklist Pekerjaan</span>
                <span>{{ checklistProgress(task).done }} / {{ checklistProgress(task).total }} ({{ checklistProgress(task).pct }}%)</span>
              </div>
              <VProgressLinear
                :model-value="checklistProgress(task).pct"
                :color="checklistProgress(task).pct === 100 ? 'success' : 'primary'"
                height="6"
                rounded
                class="mb-2"
              />
              <VCheckbox
                v-for="(chk, idx) in task.checklists"
                :key="idx"
                :model-value="chk.isDone"
                :label="chk.label"
                density="compact"
                hide-details
                @update:model-value="toggleChecklist(task, idx)"
              />
            </div>

            <!-- Evidence Photos Thumbnail Gallery + Camera Button -->
            <div class="mb-3">
              <div class="d-flex align-center justify-space-between mb-2">
                <span class="text-caption font-weight-semibold">Foto Bukti Lapangan ({{ task.attachments?.length || 0 }})</span>
                <label class="v-btn v-btn--density-compact v-btn--size-small v-btn--variant-tonal text-primary px-3 py-1 rounded cursor-pointer d-inline-flex align-center gap-1">
                  <VIcon icon="tabler-camera" size="15" />
                  <span>{{ uploadingTaskId === task._id ? 'Mengunggah...' : 'Ambil / Upload Foto' }}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    multiple
                    class="d-none"
                    @change="e => uploadEvidence(task, e)"
                  >
                </label>
              </div>

              <div v-if="task.attachments?.length" class="d-flex flex-wrap gap-2">
                <div
                  v-for="(att, i) in task.attachments"
                  :key="i"
                  class="evidence-thumb cursor-pointer"
                  @click="openLightbox(att)"
                >
                  <img :src="resolveFileUrl(att)" :alt="`Bukti ${i + 1}`">
                </div>
              </div>
            </div>

            <!-- Work Report Status Indicator -->
            <div v-if="taskReportsMap[task._id]?.length" class="mb-2">
              <VChip
                size="small"
                color="success"
                variant="tonal"
                prepend-icon="tabler-file-check"
                class="cursor-pointer"
                @click="openHistory(task)"
              >
                {{ taskReportsMap[task._id].length }} Work Report Terkirim — Lihat Riwayat
              </VChip>
            </div>
          </VCardText>

          <VDivider />

          <VCardText class="py-3">
            <div class="d-flex justify-space-between align-center gap-2 flex-wrap">
              <AppSelect
                :model-value="task.status"
                :items="STATUS_OPTIONS"
                density="compact"
                style="max-width: 155px;"
                @update:model-value="val => changeStatus(task, val)"
              />
              <div class="d-flex align-center gap-2">
                <span class="text-caption" :class="isOverdue(task) ? 'text-error font-weight-semibold' : 'text-medium-emphasis'">
                  <VIcon icon="tabler-calendar" size="13" class="me-1" />
                  {{ formatDate(task.dueDate) }}
                </span>
                <VBtn
                  size="small"
                  color="info"
                  variant="flat"
                  prepend-icon="tabler-file-report"
                  @click="openQuickWr(task)"
                >
                  Buat Report
                </VBtn>
              </div>
            </div>
          </VCardText>
        </VCard>
      </VCol>

      <VCol
        v-if="!projectStore.loading && !filteredTasks.length"
        cols="12"
      >
        <VCard>
          <VCardText class="text-center py-8 text-medium-emphasis">
            {{ scopeMode === 'mine'
              ? `Tidak ada tugas pada kategori ini untuk ${authStore.user?.email || 'akun Anda'}.`
              : 'Tidak ada tugas pada filter ini.' }}
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <!-- Assign Task Dialog -->
    <VDialog v-model="assignDialog" max-width="560">
      <VCard title="Assign Tugas ke Email User">
        <VCardText class="d-flex flex-column gap-3">
          <AppAutocomplete
            v-model="assignForm.projectId"
            :items="projectOptions"
            label="Pilih Proyek *"
            placeholder="Cari kode atau nama proyek..."
          />
          <AppSelect
            v-model="assignForm.executorType"
            :items="[
              { title: 'Tim Internal (Teknisi Nirtara)', value: 'internal' },
              { title: 'Subkontraktor Jasa Instalasi (Subcon)', value: 'subcon' },
            ]"
            label="Pelaksana Pekerjaan *"
          />
          <template v-if="assignForm.executorType === 'subcon'">
            <AppAutocomplete
              v-model="assignForm.subconSupplierId"
              :items="supplierOptions"
              label="Vendor Subkontraktor *"
              placeholder="Pilih vendor subkon dari Master Supplier..."
            />
            <AppTextField
              v-model="assignForm.subconSpkNumber"
              label="Nomor SPK Subkon (Opsional)"
              placeholder="Contoh: SPK-SUB-2026-021"
            />
          </template>
          <AppAutocomplete
            v-model="assignForm.assigneeId"
            :items="userOptions"
            :label="assignForm.executorType === 'subcon' ? 'PIC / Pengawas Internal (Email User) *' : 'Assign ke Email User *'"
            placeholder="Ketik nama atau email user (contoh: teknisi@nirtara.co.id)"
          />
          <AppTextField
            v-model="assignForm.title"
            label="Judul Tugas *"
            placeholder="Contoh: Pemasangan & Uji Coba Barrier Gate"
          />
          <AppTextarea
            v-model="assignForm.description"
            label="Deskripsi Tugas (Opsional)"
            rows="2"
          />
          <VRow>
            <VCol cols="6">
              <AppSelect v-model="assignForm.priority" :items="['low', 'medium', 'high', 'urgent']" label="Prioritas" />
            </VCol>
            <VCol cols="6">
              <AppTextField v-model="assignForm.dueDate" label="Tenggat Waktu" type="date" />
            </VCol>
          </VRow>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn variant="tonal" color="secondary" @click="assignDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="assignSubmitting" @click="submitAssignTask">Assign Tugas</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Rich Work Report Modal -->
    <VDialog v-model="wrDialog" max-width="600" scrollable>
      <VCard title="Kirim Work Report Lapangan">
        <VCardText class="d-flex flex-column gap-3" style="max-height: 75vh;">
          <VAlert type="info" variant="tonal" density="compact">
            <strong>{{ wrTargetTask?.projectId?.projectNumber }}</strong> — {{ wrTargetTask?.title }}
          </VAlert>

          <VRow>
            <VCol cols="12" sm="4">
              <AppSelect
                v-model="wrForm.workType"
                :items="[{ title: 'Onsite (Lapangan)', value: 'onsite' }, { title: 'Remote', value: 'remote' }]"
                label="Tipe Kerja"
              />
            </VCol>
            <VCol cols="6" sm="4">
              <AppTextField v-model="wrForm.startTime" label="Jam Mulai" type="time" />
            </VCol>
            <VCol cols="6" sm="4">
              <AppTextField v-model="wrForm.endTime" label="Jam Selesai" type="time" />
            </VCol>
          </VRow>

          <AppTextarea
            v-model="wrForm.workSummary"
            label="Ringkasan Hasil Pekerjaan *"
            placeholder="Jelaskan progres & hasil pekerjaan yang dilakukan hari ini..."
            rows="3"
          />

          <AppTextField
            v-model="wrForm.issuesFound"
            label="Kendala Lapangan (Opsional)"
            placeholder="Contoh: Kabel power utama belum aktif dari pihak gedung"
          />

          <AppTextField
            v-model="wrForm.nextAction"
            label="Rencana Tindak Lanjut (Opsional)"
            placeholder="Contoh: Lanjut commissioning & uji RFID besok"
          />

          <!-- Upload Foto Dokumentasi Work Report -->
          <div class="pa-3 rounded border">
            <div class="d-flex justify-space-between align-center mb-2">
              <span class="text-subtitle-2">Foto Dokumentasi Work Report ({{ wrForm.attachments.length }})</span>
              <label class="v-btn v-btn--density-compact v-btn--size-small v-btn--variant-tonal text-primary px-3 py-1 rounded cursor-pointer d-inline-flex align-center gap-1">
                <VIcon icon="tabler-camera-plus" size="15" />
                <span>{{ wrUploadingPhoto ? 'Mengunggah...' : 'Tambah Foto' }}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  multiple
                  class="d-none"
                  @change="uploadWrPhotos"
                >
              </label>
            </div>
            <div v-if="wrForm.attachments.length" class="d-flex flex-wrap gap-2">
              <div
                v-for="(att, idx) in wrForm.attachments"
                :key="idx"
                class="evidence-thumb position-relative"
              >
                <img :src="resolveFileUrl(att)" alt="Dokumentasi" @click="openLightbox(att)">
                <VBtn
                  icon
                  size="x-small"
                  color="error"
                  variant="flat"
                  class="thumb-remove"
                  @click="wrForm.attachments.splice(idx, 1)"
                >
                  <VIcon icon="tabler-x" size="12" />
                </VBtn>
              </div>
            </div>
            <div v-else class="text-caption text-medium-emphasis">
              Foto bukti yang diunggah di sini juga akan tampil di Client Progress Micro-site setelah disetujui PM.
            </div>
          </div>

          <AppSelect
            v-model="wrForm.nextTaskStatus"
            label="Sekalian Perbarui Status Tugas Ini"
            :items="[
              { title: 'Tetap seperti sekarang', value: 'keep' },
              { title: 'In Progress', value: 'in_progress' },
              { title: 'Review (Siap Dicek PM)', value: 'review' },
              { title: 'Done (Selesai)', value: 'done' },
            ]"
          />
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn variant="tonal" color="secondary" @click="wrDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="wrSubmitting || wrUploadingPhoto" prepend-icon="tabler-send" @click="submitQuickWr">
            Kirim Work Report
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Work Report History Dialog -->
    <VDialog v-model="historyDialog" max-width="600">
      <VCard v-if="historyTask" :title="`Riwayat Work Report — ${historyTask.title}`">
        <VCardText>
          <div
            v-for="wr in (taskReportsMap[historyTask._id] || [])"
            :key="wr._id"
            class="pa-3 mb-3 rounded border"
          >
            <div class="d-flex justify-space-between align-center mb-1">
              <span class="font-weight-semibold">{{ formatDate(wr.reportDate || wr.createdAt) }} ({{ wr.startTime || '-' }} – {{ wr.endTime || '-' }})</span>
              <VChip
                size="x-small"
                :color="wr.status === 'approved' ? 'success' : wr.status === 'rejected' ? 'error' : 'warning'"
                variant="tonal"
              >
                {{ wr.status }}
              </VChip>
            </div>
            <div class="text-body-2 mb-1">{{ wr.workSummary }}</div>
            <div v-if="wr.issuesFound" class="text-caption text-error">Kendala: {{ wr.issuesFound }}</div>
            <div v-if="wr.pmNotes" class="text-caption text-info mt-1">Catatan PM: {{ wr.pmNotes }}</div>
            <div v-if="wr.attachments?.length" class="d-flex flex-wrap gap-2 mt-2">
              <div
                v-for="(att, i) in wr.attachments"
                :key="i"
                class="evidence-thumb cursor-pointer"
                @click="openLightbox(att)"
              >
                <img :src="resolveFileUrl(att)" alt="Foto WR">
              </div>
            </div>
          </div>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn variant="text" @click="historyDialog = false">Tutup</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Photo Lightbox Dialog -->
    <VDialog v-model="lightboxDialog" max-width="720">
      <VCard>
        <VCardText class="pa-2 text-center">
          <img :src="lightboxUrl" alt="Preview Foto" style="max-width: 100%; max-height: 75vh; border-radius: 8px;">
        </VCardText>
        <VCardActions class="justify-end">
          <VBtn variant="text" @click="lightboxDialog = false">Tutup</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" location="top end">
      {{ snackbar.text }}
    </VSnackbar>
  </section>
</template>

<style scoped lang="scss">
.evidence-thumb {
  width: 68px;
  height: 68px;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid rgba(var(--v-border-color), 0.35);

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
}

.thumb-remove {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 20px !important;
  height: 20px !important;
}
</style>
