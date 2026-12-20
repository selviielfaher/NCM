<script setup>
import { useAuthStore } from '@/stores/auth'
import { useProjectStore } from '@/stores/project'
import { useCrmStore } from '@/stores/crm'
import { useCoreStore } from '@/stores/core'
import projectService from '@/services/project.service'
import { formatCurrency, formatDate, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'project:project:read',
  },
})

const authStore = useAuthStore()
const projectStore = useProjectStore()
const crmStore = useCrmStore()
const coreStore = useCoreStore()

const search = ref('')
const selectedStatus = ref(null)
const page = ref(1)
const itemsPerPage = ref(20)

const isCreateDialogOpen = ref(false)
const submitting = ref(false)
const formRef = ref()
const snackbar = ref({ show: false, color: 'success', text: '' })
const pendingLeads = ref([])

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const canReadFinancial = computed(() => authStore.can('project:project:read_financial'))

const STATUS_OPTIONS = [
  { title: 'Planning', value: 'planning', color: 'secondary' },
  { title: 'In Progress', value: 'in_progress', color: 'primary' },
  { title: 'On Hold', value: 'on_hold', color: 'warning' },
  { title: 'Completed', value: 'completed', color: 'success' },
  { title: 'Cancelled', value: 'cancelled', color: 'error' },
]

const TYPE_OPTIONS = [
  { title: 'Instalasi Baru', value: 'installation' },
  { title: 'Maintenance', value: 'maintenance' },
  { title: 'Upgrade', value: 'upgrade' },
  { title: 'Internal', value: 'internal' },
]

const statusColor = val => STATUS_OPTIONS.find(s => s.value === val)?.color || 'default'

const headers = computed(() => {
  const cols = [
    { title: 'No. Proyek', key: 'projectNumber', sortable: true },
    { title: 'Nama Proyek & Klien', key: 'name', sortable: true },
    { title: 'PM', key: 'pmId', sortable: false },
    { title: 'Progres', key: 'progressPercent', sortable: true },
    { title: 'Status', key: 'status', sortable: false },
    { title: 'Target Selesai', key: 'targetEndDate', sortable: true },
  ]
  if (canReadFinancial.value)
    cols.push({ title: 'Nilai Kontrak', key: 'contractValue', sortable: false })
  cols.push({ title: 'Aksi', key: 'actions', sortable: false, align: 'end' })
  return cols
})

const form = ref({
  name: '',
  projectType: 'installation',
  quotationId: null,
  copyBoqFromQuotation: true,
  clientId: null,
  clientPoNumber: '',
  siteAddress: '',
  contractValue: 0,
  startDate: '',
  targetEndDate: '',
  pmId: null,
  teamMemberIds: [],
  notes: '',
})

const clientOptions = computed(() =>
  crmStore.clients.map(c => ({ title: `${c.companyName} (${c.code})`, value: c._id })),
)

const quotationOptions = computed(() =>
  crmStore.quotations
    .filter(q => ['accepted', 'approved'].includes(q.status))
    .map(q => ({
      title: `${q.quotationNumber} — ${q.clientId?.companyName || '-'} (${formatCurrency(q.grandTotal)})`,
      value: q._id,
    })),
)

const userOptions = computed(() =>
  coreStore.users.map(u => ({ title: `${u.name} (${u.email})`, value: u._id })),
)

const onSelectQuotation = quotationId => {
  form.value.quotationId = quotationId || null
  if (!quotationId)
    return
  const q = crmStore.quotations.find(item => item._id === quotationId)
  if (!q)
    return
  form.value.clientId = q.clientId?._id || q.clientId
  if (!form.value.name)
    form.value.name = q.leadId?.title || `Proyek ${q.clientId?.companyName || ''}`
  form.value.contractValue = q.grandTotal || 0
  if (q.clientPoNumber)
    form.value.clientPoNumber = q.clientPoNumber
}

const loadProjects = async () => {
  try {
    await projectStore.fetchProjects({
      page: page.value,
      limit: itemsPerPage.value,
      search: search.value || undefined,
      status: selectedStatus.value || undefined,
    })
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat daftar proyek'), 'error')
  }
}

let searchTimer
watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    loadProjects()
  }, 400)
})

watch(selectedStatus, () => {
  page.value = 1
  loadProjects()
})

const openCreateDialog = async () => {
  form.value = {
    name: '',
    projectType: 'installation',
    quotationId: null,
    copyBoqFromQuotation: true,
    clientId: null,
    clientPoNumber: '',
    siteAddress: '',
    contractValue: 0,
    startDate: '',
    targetEndDate: '',
    pmId: authStore.user?.id || null,
    teamMemberIds: [],
    notes: '',
  }
  isCreateDialogOpen.value = true
  await Promise.allSettled([
    crmStore.fetchClients({ limit: 100 }),
    crmStore.fetchQuotations({ limit: 100 }),
    authStore.can('core:user:read') ? coreStore.fetchUsers({ limit: 100 }) : Promise.resolve(),
  ])
}

const loadPendingLeads = async () => {
  if (!authStore.can('project:project:create')) return
  try {
    const res = await projectService.getPendingLeads()
    pendingLeads.value = res.data || []
  } catch {
    pendingLeads.value = []
  }
}

const openCreateFromLead = async lead => {
  await openCreateDialog()
  form.value.name = lead.title || `Proyek ${lead.clientId?.companyName || ''}`
  form.value.clientId = lead.clientId?._id || null
  form.value.quotationId = lead.quotation?._id || null
  form.value.clientPoNumber = lead.quotation?.clientPoNumber || ''
  form.value.contractValue = lead.quotation?.grandTotal || 0
  form.value.siteAddress = lead.clientId?.siteAddress || ''
}

const submitCreate = async () => {
  const { valid } = await formRef.value.validate()
  if (!valid)
    return
  submitting.value = true
  try {
    await projectService.createProject(form.value)
    showToast('Proyek baru berhasil dibuat')
    isCreateDialogOpen.value = false
    await Promise.all([loadProjects(), loadPendingLeads()])
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal membuat proyek'), 'error')
  } finally {
    submitting.value = false
  }
}

const deleteProjectDirect = async id => {
  try {
    await projectService.deleteProject(id)
    showToast('Proyek berhasil dihapus')
    await loadProjects()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus proyek'), 'error')
  }
}

onMounted(() => {
  loadProjects()
  loadPendingLeads()
})
</script>

<template>
  <section>
    <VAlert
      v-if="pendingLeads.length && authStore.can('project:project:create')"
      type="info"
      variant="tonal"
      class="mb-4"
    >
      <div class="font-weight-bold mb-2">
        Ada {{ pendingLeads.length }} Deal Won dari Sales yang siap dibuatkan Proyek:
      </div>
      <div class="d-flex flex-column gap-2">
        <div
          v-for="lead in pendingLeads"
          :key="lead._id"
          class="d-flex flex-wrap align-center justify-space-between gap-2 pa-2 rounded border bg-surface"
        >
          <div class="text-body-2">
            <strong>{{ lead.leadNumber }}</strong> — {{ lead.title }}
            <span class="text-medium-emphasis">({{ lead.clientId?.companyName || '-' }} | PO: {{ lead.quotation?.clientPoNumber || '-' }})</span>
          </div>
          <VBtn
            size="small"
            color="primary"
            prepend-icon="tabler-folder-plus"
            @click="openCreateFromLead(lead)"
          >
            Buat Proyek
          </VBtn>
        </div>
      </div>
    </VAlert>

    <VCard>
      <VCardText class="d-flex flex-wrap justify-space-between align-center gap-4">
        <div>
          <h4 class="text-h4">
            Daftar Proyek
          </h4>
          <p class="text-body-2 mb-0 text-medium-emphasis">
            Kelola pelaksanaan proyek, BoQ material, milestone termin, task teknisi, work report, dan BAST.
          </p>
        </div>

        <VBtn
          v-if="authStore.can('project:project:create')"
          prepend-icon="tabler-plus"
          @click="openCreateDialog"
        >
          Buat Proyek
        </VBtn>
      </VCardText>

      <VDivider />

      <VCardText>
        <VRow>
          <VCol
            cols="12"
            md="5"
          >
            <AppTextField
              v-model="search"
              placeholder="Cari nomor proyek, nama proyek, atau No. PO..."
              prepend-inner-icon="tabler-search"
              clearable
            />
          </VCol>
          <VCol
            cols="12"
            md="4"
          >
            <AppSelect
              v-model="selectedStatus"
              :items="STATUS_OPTIONS"
              placeholder="Filter Status"
              clearable
            />
          </VCol>
        </VRow>
      </VCardText>

      <VDataTableServer
        v-model:items-per-page="itemsPerPage"
        v-model:page="page"
        :headers="headers"
        :items="projectStore.projects"
        :items-length="projectStore.projectsMeta.total"
        :loading="projectStore.loading"
        class="text-no-wrap"
        @update:options="loadProjects"
      >
        <template #item.projectNumber="{ item }">
          <RouterLink
            :to="`/project/projects/${item._id}`"
            class="font-weight-medium text-primary"
          >
            {{ item.projectNumber }}
          </RouterLink>
        </template>

        <template #item.name="{ item }">
          <div class="py-1">
            <RouterLink
              :to="`/project/projects/${item._id}`"
              class="font-weight-medium text-high-emphasis"
            >
              {{ item.name }}
            </RouterLink>
            <div class="text-caption text-medium-emphasis">
              {{ item.clientId?.companyName || '-' }} • {{ item.projectType }}
            </div>
          </div>
        </template>

        <template #item.pmId="{ item }">
          <span>{{ item.pmId?.name || '-' }}</span>
        </template>

        <template #item.progressPercent="{ item }">
          <div
            class="d-flex align-center gap-2"
            style="min-width: 120px;"
          >
            <VProgressLinear
              :model-value="item.progressPercent || 0"
              color="primary"
              height="6"
              rounded
            />
            <span class="text-caption font-weight-medium">{{ item.progressPercent || 0 }}%</span>
          </div>
        </template>

        <template #item.status="{ item }">
          <VChip
            size="small"
            :color="statusColor(item.status)"
            variant="tonal"
            class="text-uppercase"
          >
            {{ item.status }}
          </VChip>
        </template>

        <template #item.targetEndDate="{ item }">
          <span>{{ formatDate(item.targetEndDate) }}</span>
        </template>

        <template
          v-if="canReadFinancial"
          #item.contractValue="{ item }"
        >
          <span class="font-weight-medium">{{ formatCurrency(item.contractValue) }}</span>
        </template>

        <template #item.actions="{ item }">
          <VBtn
            icon
            size="small"
            variant="text"
            :to="`/project/projects/${item._id}`"
          >
            <VIcon icon="tabler-eye" />
          </VBtn>
          <DeleteOrRequestButton
            delete-permission="project:project:delete"
            module="project"
            entity-type="Project"
            :entity-id="item._id"
            :entity-label="`${item.projectNumber} — ${item.name}`"
            @confirm-delete="deleteProjectDirect"
          />
        </template>

        <template #no-data>
          <div class="py-8 text-center text-medium-emphasis">
            Belum ada proyek terdaftar.
          </div>
        </template>
      </VDataTableServer>
    </VCard>

    <!-- Dialog Buat Proyek -->
    <VDialog
      v-model="isCreateDialogOpen"
      max-width="720"
      scrollable
    >
      <VCard title="Buat Proyek Baru">
        <VCardText style="max-height: 75vh;">
          <VForm
            ref="formRef"
            @submit.prevent="submitCreate"
          >
            <VRow>
              <VCol cols="12">
                <AppSelect
                  :model-value="form.quotationId"
                  :items="quotationOptions"
                  label="Tarik dari Quotation CRM (Opsional)"
                  placeholder="Pilih quotation accepted/approved untuk auto-isi data & BoQ"
                  clearable
                  @update:model-value="onSelectQuotation"
                />
              </VCol>
              <VCol
                v-if="form.quotationId"
                cols="12"
              >
                <VCheckbox
                  v-model="form.copyBoqFromQuotation"
                  label="Salin otomatis item Quotation menjadi draft BoQ Proyek"
                  density="compact"
                  hide-details
                />
              </VCol>
              <VCol
                cols="12"
                md="8"
              >
                <AppTextField
                  v-model="form.name"
                  label="Nama Proyek"
                  placeholder="Contoh: Instalasi Access Control Gedung A"
                  :rules="[requiredValidator]"
                />
              </VCol>
              <VCol
                cols="12"
                md="4"
              >
                <AppSelect
                  v-model="form.projectType"
                  :items="TYPE_OPTIONS"
                  label="Tipe Proyek"
                />
              </VCol>
              <VCol
                cols="12"
                md="6"
              >
                <AppSelect
                  v-model="form.clientId"
                  :items="clientOptions"
                  label="Klien"
                  :rules="[requiredValidator]"
                />
              </VCol>
              <VCol
                cols="12"
                md="6"
              >
                <AppTextField
                  v-model="form.clientPoNumber"
                  label="No. PO / SPK Klien"
                />
              </VCol>
              <VCol
                v-if="canReadFinancial"
                cols="12"
                md="6"
              >
                <AppTextField
                  v-model.number="form.contractValue"
                  label="Nilai Kontrak (Rp)"
                  type="number"
                  min="0"
                />
              </VCol>
              <VCol
                cols="12"
                md="6"
              >
                <AppTextField
                  v-model="form.siteAddress"
                  label="Alamat Lokasi / Site"
                />
              </VCol>
              <VCol
                cols="12"
                sm="6"
              >
                <AppTextField
                  v-model="form.startDate"
                  label="Tanggal Mulai"
                  type="date"
                />
              </VCol>
              <VCol
                cols="12"
                sm="6"
              >
                <AppTextField
                  v-model="form.targetEndDate"
                  label="Target Selesai"
                  type="date"
                />
              </VCol>
              <VCol
                v-if="userOptions.length"
                cols="12"
              >
                <AppSelect
                  v-model="form.teamMemberIds"
                  :items="userOptions"
                  label="Tim Teknisi / Engineer"
                  multiple
                  chips
                  closable-chips
                />
              </VCol>
              <VCol cols="12">
                <AppTextarea
                  v-model="form.notes"
                  label="Catatan Internal Proyek"
                  rows="2"
                />
              </VCol>
            </VRow>
          </VForm>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="isCreateDialogOpen = false"
          >
            Batal
          </VBtn>
          <VBtn
            :loading="submitting"
            @click="submitCreate"
          >
            Simpan Proyek
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar
      v-model="snackbar.show"
      :color="snackbar.color"
      location="top end"
    >
      {{ snackbar.text }}
    </VSnackbar>
  </section>
</template>
