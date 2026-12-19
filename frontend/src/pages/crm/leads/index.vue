<script setup>
import { PerfectScrollbar } from 'vue3-perfect-scrollbar'
import { useAuthStore } from '@/stores/auth'
import { useCrmStore } from '@/stores/crm'
import crmService from '@/services/crm.service'
import LeadKanbanColumn from '@/views/crm/LeadKanbanColumn.vue'
import { formatCurrency, formatDate, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'crm:lead:read',
  },
})

const authStore = useAuthStore()
const crmStore = useCrmStore()
const router = useRouter()

const viewMode = ref('kanban')
const search = ref('')
const selectedStage = ref(null)
const page = ref(1)
const itemsPerPage = ref(50)

const isCreateDialogOpen = ref(false)
const isLostDialogOpen = ref(false)
const isDrawerOpen = ref(false)
const activeDrawerLead = ref(null)
const submitting = ref(false)
const formRef = ref()
const snackbar = ref({ show: false, color: 'success', text: '' })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const STAGES = [
  { key: 'new', label: 'Baru', color: 'secondary', icon: 'tabler-sparkles' },
  { key: 'contacted', label: 'Dihubungi', color: 'info', icon: 'tabler-phone-call' },
  { key: 'site_survey', label: 'Site Survey', color: 'warning', icon: 'tabler-map-pin-search' },
  { key: 'proposal_sent', label: 'Penawaran Dikirim', color: 'primary', icon: 'tabler-file-invoice' },
  { key: 'negotiation', label: 'Negosiasi', color: 'primary', icon: 'tabler-messages' },
  { key: 'won', label: 'Won', color: 'success', icon: 'tabler-trophy' },
  { key: 'lost', label: 'Lost', color: 'error', icon: 'tabler-circle-x' },
]

const SOURCE_OPTIONS = [
  { title: 'Referral', value: 'referral' },
  { title: 'Website', value: 'website' },
  { title: 'Tender', value: 'tender' },
  { title: 'Repeat Order', value: 'repeat_order' },
  { title: 'Cold Call', value: 'cold_call' },
  { title: 'Lainnya', value: 'other' },
]

const form = ref({
  title: '',
  clientId: null,
  source: 'other',
  estimatedValue: 0,
  expectedCloseDate: '',
  nextFollowUpDate: '',
})

const drawerForm = ref({
  title: '',
  stage: 'new',
  estimatedValue: 0,
  nextFollowUpDate: '',
})

const lostTarget = ref({ id: null, title: '', lostReason: '' })
const kanbanScrollRef = ref(null)

const scrollKanbanBy = offset => {
  kanbanScrollRef.value?.scrollBy({ left: offset, behavior: 'smooth' })
}

const scrollToStage = stageKey => {
  const el = kanbanScrollRef.value?.querySelector(`[data-stage-col="${stageKey}"]`)
  if (el)
    el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
}

const headers = [
  { title: 'No. Lead', key: 'leadNumber', sortable: false },
  { title: 'Judul Prospek', key: 'title', sortable: true },
  { title: 'Klien', key: 'clientId', sortable: false },
  { title: 'Stage', key: 'stage', sortable: false },
  { title: 'Estimasi Nilai', key: 'estimatedValue', sortable: true },
  { title: 'Next Follow-up', key: 'nextFollowUpDate', sortable: true },
  { title: 'Aksi', key: 'actions', sortable: false, align: 'end' },
]

const clientOptions = computed(() =>
  crmStore.clients.map(c => ({ title: `${c.companyName} (${c.code})`, value: c._id })),
)

const stageMeta = key => STAGES.find(s => s.key === key) || { label: key, color: 'default', icon: 'tabler-circle' }
const normalizeStage = stage => (stage === 'survey' ? 'site_survey' : stage)
const leadsByStage = stageKey => crmStore.leads.filter(l => normalizeStage(l.stage) === stageKey)

const pipelineSummary = computed(() => {
  const all = crmStore.leads || []
  const active = all.filter(l => !['won', 'lost'].includes(l.stage))
  const won = all.filter(l => l.stage === 'won')
  const closed = all.filter(l => ['won', 'lost'].includes(l.stage))
  return {
    totalCount: all.length,
    activeCount: active.length,
    activeValue: active.reduce((s, l) => s + Number(l.estimatedValue || 0), 0),
    wonCount: won.length,
    wonValue: won.reduce((s, l) => s + Number(l.estimatedValue || 0), 0),
    winRate: closed.length ? Math.round((won.length / closed.length) * 100) : 0,
  }
})

const loadLeads = async () => {
  try {
    await crmStore.fetchLeads({
      page: page.value,
      limit: viewMode.value === 'kanban' ? 100 : itemsPerPage.value,
      search: search.value || undefined,
      stage: selectedStage.value || undefined,
    })
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat daftar leads'), 'error')
  }
}

let searchTimer
watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    loadLeads()
  }, 400)
})

watch([selectedStage, viewMode], () => {
  page.value = 1
  loadLeads()
})

const openCreateDialog = async () => {
  if (!crmStore.clients.length) {
    try {
      await crmStore.fetchClients({ limit: 100 })
    } catch {
      // Abaikan
    }
  }
  form.value = {
    title: '',
    clientId: null,
    source: 'other',
    estimatedValue: 0,
    expectedCloseDate: '',
    nextFollowUpDate: '',
  }
  isCreateDialogOpen.value = true
}

const submitCreate = async () => {
  const { valid } = await formRef.value.validate()
  if (!valid)
    return

  submitting.value = true
  try {
    await crmService.createLead(form.value)
    showToast('Lead baru berhasil ditambahkan')
    isCreateDialogOpen.value = false
    await loadLeads()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menambahkan lead'), 'error')
  } finally {
    submitting.value = false
  }
}

const moveStage = async ({ lead, targetStage }) => {
  if (!lead || normalizeStage(lead.stage) === targetStage)
    return

  if (targetStage === 'lost') {
    lostTarget.value = { id: lead._id, title: lead.title, lostReason: '' }
    isLostDialogOpen.value = true
    await loadLeads()
    return
  }

  try {
    await crmService.updateLeadStage(lead._id, { stage: targetStage })
    showToast(`Stage lead dipindahkan ke ${stageMeta(targetStage).label}`)
    await loadLeads()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memindahkan stage lead'), 'error')
    await loadLeads()
  }
}

const confirmLostStage = async () => {
  if (!lostTarget.value.lostReason.trim()) {
    showToast('Alasan kalah wajib diisi', 'error')
    return
  }

  submitting.value = true
  try {
    await crmService.updateLeadStage(lostTarget.value.id, {
      stage: 'lost',
      lostReason: lostTarget.value.lostReason,
    })
    showToast('Lead ditandai sebagai Lost')
    isLostDialogOpen.value = false
    await loadLeads()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengubah stage'), 'error')
  } finally {
    submitting.value = false
  }
}

// Vuexy Native Edit Drawer
const openLeadDrawer = lead => {
  activeDrawerLead.value = lead
  drawerForm.value = {
    title: lead.title || '',
    stage: normalizeStage(lead.stage),
    estimatedValue: Number(lead.estimatedValue || 0),
    nextFollowUpDate: lead.nextFollowUpDate ? new Date(lead.nextFollowUpDate).toISOString().slice(0, 10) : '',
  }
  isDrawerOpen.value = true
}

const saveDrawerUpdate = async () => {
  if (!activeDrawerLead.value) return
  submitting.value = true
  try {
    await crmService.updateLead(activeDrawerLead.value._id, {
      title: drawerForm.value.title,
      estimatedValue: Number(drawerForm.value.estimatedValue || 0),
      nextFollowUpDate: drawerForm.value.nextFollowUpDate || undefined,
    })
    if (drawerForm.value.stage !== normalizeStage(activeDrawerLead.value.stage)) {
      if (drawerForm.value.stage === 'lost') {
        isDrawerOpen.value = false
        lostTarget.value = { id: activeDrawerLead.value._id, title: drawerForm.value.title, lostReason: '' }
        isLostDialogOpen.value = true
        return
      }
      await crmService.updateLeadStage(activeDrawerLead.value._id, { stage: drawerForm.value.stage })
    }
    showToast('Lead berhasil diperbarui')
    isDrawerOpen.value = false
    await loadLeads()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memperbarui lead'), 'error')
  } finally {
    submitting.value = false
  }
}

const deleteLeadDirect = async id => {
  try {
    await crmService.deleteLead(id)
    showToast('Lead berhasil dihapus')
    isDrawerOpen.value = false
    await loadLeads()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus lead'), 'error')
  }
}

onMounted(loadLeads)
</script>

<template>
  <section>
    <!-- Row 1: Vuexy KPI Stat Cards -->
    <VRow class="mb-4">
      <VCol cols="12" sm="6" lg="3">
        <VCard>
          <VCardText class="d-flex align-center justify-space-between py-4">
            <div>
              <div class="text-body-2 text-medium-emphasis mb-1">
                Pipeline Aktif
              </div>
              <h4 class="text-h4 font-weight-bold text-primary">
                {{ formatCurrency(pipelineSummary.activeValue) }}
              </h4>
              <div class="text-caption text-medium-emphasis mt-1">
                {{ pipelineSummary.activeCount }} prospek sedang berjalan
              </div>
            </div>
            <VAvatar color="primary" variant="tonal" rounded size="44">
              <VIcon icon="tabler-chart-infographic" size="24" />
            </VAvatar>
          </VCardText>
        </VCard>
      </VCol>

      <VCol cols="12" sm="6" lg="3">
        <VCard>
          <VCardText class="d-flex align-center justify-space-between py-4">
            <div>
              <div class="text-body-2 text-medium-emphasis mb-1">
                Closing Won
              </div>
              <h4 class="text-h4 font-weight-bold text-success">
                {{ formatCurrency(pipelineSummary.wonValue) }}
              </h4>
              <div class="text-caption text-medium-emphasis mt-1">
                {{ pipelineSummary.wonCount }} deal berhasil ditutup
              </div>
            </div>
            <VAvatar color="success" variant="tonal" rounded size="44">
              <VIcon icon="tabler-trophy" size="24" />
            </VAvatar>
          </VCardText>
        </VCard>
      </VCol>

      <VCol cols="12" sm="6" lg="3">
        <VCard>
          <VCardText class="d-flex align-center justify-space-between py-4">
            <div>
              <div class="text-body-2 text-medium-emphasis mb-1">
                Win Rate
              </div>
              <h4 class="text-h4 font-weight-bold text-info">
                {{ pipelineSummary.winRate }}%
              </h4>
              <div class="text-caption text-medium-emphasis mt-1">
                Rasio keberhasilan closing
              </div>
            </div>
            <VAvatar color="info" variant="tonal" rounded size="44">
              <VIcon icon="tabler-percentage" size="24" />
            </VAvatar>
          </VCardText>
        </VCard>
      </VCol>

      <VCol cols="12" sm="6" lg="3">
        <VCard>
          <VCardText class="d-flex align-center justify-space-between py-4">
            <div>
              <div class="text-body-2 text-medium-emphasis mb-1">
                Total Leads
              </div>
              <h4 class="text-h4 font-weight-bold">
                {{ pipelineSummary.totalCount }}
              </h4>
              <div class="text-caption text-medium-emphasis mt-1">
                Seluruh tahap pipeline
              </div>
            </div>
            <VAvatar color="warning" variant="tonal" rounded size="44">
              <VIcon icon="tabler-users-group" size="24" />
            </VAvatar>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <!-- Toolbar + Stage Quick-Jump -->
    <VCard class="mb-4">
      <VCardText class="d-flex flex-wrap justify-space-between align-center gap-3 py-3">
        <div class="d-flex flex-wrap align-center gap-3 flex-grow-1">
          <div style="min-width: 240px; max-width: 360px; flex: 1;">
            <AppTextField
              v-model="search"
              placeholder="Cari judul prospek atau nomor lead..."
              prepend-inner-icon="tabler-search"
              density="compact"
              clearable
            />
          </div>

          <div v-if="viewMode === 'list'" style="min-width: 200px;">
            <AppSelect
              v-model="selectedStage"
              :items="STAGES.map(s => ({ title: s.label, value: s.key }))"
              placeholder="Filter Stage"
              density="compact"
              clearable
            />
          </div>
        </div>

        <div class="d-flex flex-wrap align-center gap-3">
          <div class="d-flex pa-1 rounded border bg-var-theme-background gap-1">
            <VBtn
              size="small"
              :variant="viewMode === 'kanban' ? 'flat' : 'text'"
              :color="viewMode === 'kanban' ? 'primary' : 'default'"
              prepend-icon="tabler-layout-kanban"
              class="px-4"
              @click="viewMode = 'kanban'"
            >
              Kanban
            </VBtn>
            <VBtn
              size="small"
              :variant="viewMode === 'list' ? 'flat' : 'text'"
              :color="viewMode === 'list' ? 'primary' : 'default'"
              prepend-icon="tabler-list"
              class="px-4"
              @click="viewMode = 'list'"
            >
              List
            </VBtn>
          </div>

          <VBtn
            v-if="authStore.can('crm:lead:create')"
            color="primary"
            prepend-icon="tabler-plus"
            @click="openCreateDialog"
          >
            Tambah Lead
          </VBtn>
        </div>
      </VCardText>

      <!-- Stage Quick-Jump & Left/Right Scroll Buttons (Kanban Only) -->
      <template v-if="viewMode === 'kanban'">
        <VDivider />
        <VCardText class="d-flex flex-wrap align-center justify-space-between gap-2 py-2">
          <div class="d-flex flex-wrap align-center gap-2">
            <span class="text-caption text-medium-emphasis me-1">Lompat ke tahap:</span>
            <VChip
              v-for="st in STAGES"
              :key="st.key"
              size="small"
              color="secondary"
              variant="outlined"
              class="cursor-pointer"
              @click="scrollToStage(st.key)"
            >
              {{ st.label }} ({{ leadsByStage(st.key).length }})
            </VChip>
          </div>
          <div class="d-flex align-center gap-1">
            <VBtn icon size="small" variant="tonal" color="secondary" @click="scrollKanbanBy(-340)">
              <VIcon icon="tabler-chevron-left" size="18" />
              <VTooltip activator="parent">Geser Kiri</VTooltip>
            </VBtn>
            <VBtn icon size="small" variant="tonal" color="secondary" @click="scrollKanbanBy(340)">
              <VIcon icon="tabler-chevron-right" size="18" />
              <VTooltip activator="parent">Geser Kanan</VTooltip>
            </VBtn>
          </div>
        </VCardText>
      </template>
    </VCard>

    <VProgressLinear
      v-if="crmStore.loading"
      indeterminate
      color="primary"
      class="mb-4"
    />

    <!-- VUEXY NATIVE KANBAN BOARD VIEW (Viewport-fit so horizontal scrollbar is ALWAYS visible) -->
    <div
      v-if="viewMode === 'kanban'"
      ref="kanbanScrollRef"
      class="kanban-main-wrapper d-flex gap-4"
    >
      <div class="d-flex ga-6 align-stretch">
        <div
          v-for="stage in STAGES"
          :key="stage.key"
          :data-stage-col="stage.key"
          class="kanban-col-wrap"
        >
          <LeadKanbanColumn
            :stage="stage"
            :leads="leadsByStage(stage.key)"
            :can-update="authStore.can('crm:lead:update')"
            :can-create="authStore.can('crm:lead:create')"
            @select-lead="openLeadDrawer"
            @open-detail="lead => router.push(`/crm/leads/${lead._id}`)"
            @move-stage="moveStage"
            @add-lead-in-stage="openCreateDialog"
          />
        </div>
      </div>
    </div>

    <!-- LIST VIEW -->
    <VCard v-else>
      <VDataTableServer
        v-model:items-per-page="itemsPerPage"
        v-model:page="page"
        :headers="headers"
        :items="crmStore.leads"
        :items-length="crmStore.leadsMeta.total"
        :loading="crmStore.loading"
        class="text-no-wrap"
        @update:options="loadLeads"
      >
        <template #item.leadNumber="{ item }">
          <RouterLink :to="`/crm/leads/${item._id}`" class="font-weight-medium text-primary">
            {{ item.leadNumber }}
          </RouterLink>
        </template>

        <template #item.clientId="{ item }">
          <span>{{ item.clientId?.companyName || '-' }}</span>
        </template>

        <template #item.stage="{ item }">
          <VChip size="small" :color="stageMeta(normalizeStage(item.stage)).color" variant="tonal">
            {{ stageMeta(normalizeStage(item.stage)).label }}
          </VChip>
        </template>

        <template #item.estimatedValue="{ item }">
          <span class="font-weight-medium">{{ formatCurrency(item.estimatedValue) }}</span>
        </template>

        <template #item.nextFollowUpDate="{ item }">
          <span>{{ formatDate(item.nextFollowUpDate) }}</span>
        </template>

        <template #item.actions="{ item }">
          <VBtn icon size="small" variant="text" :to="`/crm/leads/${item._id}`">
            <VIcon icon="tabler-eye" />
          </VBtn>
          <DeleteOrRequestButton
            delete-permission="crm:lead:delete"
            module="crm"
            entity-type="Lead"
            :entity-id="item._id"
            :entity-label="`${item.leadNumber} — ${item.title}`"
            @confirm-delete="deleteLeadDirect"
          />
        </template>
      </VDataTableServer>
    </VCard>

    <!-- Vuexy Native Right Slide-Over Edit Drawer -->
    <VNavigationDrawer
      v-model="isDrawerOpen"
      temporary
      location="end"
      :width="400"
      :border="0"
      class="scrollable-content"
    >
      <AppDrawerHeaderSection
        :title="activeDrawerLead?.leadNumber || 'Edit Prospek'"
        @cancel="isDrawerOpen = false"
      />
      <VDivider />
      <PerfectScrollbar :options="{ wheelPropagation: false }">
        <VCard flat>
          <VCardText v-if="activeDrawerLead" class="d-flex flex-column gap-4">
            <div class="d-flex align-center justify-space-between">
              <div>
                <div class="text-caption text-medium-emphasis">Klien</div>
                <div class="font-weight-semibold">{{ activeDrawerLead.clientId?.companyName || '-' }}</div>
              </div>
              <VBtn
                size="small"
                variant="tonal"
                color="primary"
                prepend-icon="tabler-external-link"
                :to="`/crm/leads/${activeDrawerLead._id}`"
              >
                Detail Lengkap
              </VBtn>
            </div>

            <VDivider />

            <AppTextField
              v-model="drawerForm.title"
              label="Judul Prospek"
              :readonly="!authStore.can('crm:lead:update')"
            />

            <AppSelect
              v-model="drawerForm.stage"
              :items="STAGES.map(s => ({ title: s.label, value: s.key }))"
              label="Stage Pipeline"
              :readonly="!authStore.can('crm:lead:update')"
            />

            <AppTextField
              v-model.number="drawerForm.estimatedValue"
              label="Estimasi Nilai (Rp)"
              type="number"
              min="0"
              :readonly="!authStore.can('crm:lead:update')"
            />

            <AppTextField
              v-model="drawerForm.nextFollowUpDate"
              label="Jadwal Follow-up"
              type="date"
              :readonly="!authStore.can('crm:lead:update')"
            />

            <div class="d-flex flex-wrap gap-3 mt-2">
              <VBtn v-if="authStore.can('crm:lead:update')" color="primary" :loading="submitting" @click="saveDrawerUpdate">
                Simpan Perubahan
              </VBtn>
              <DeleteOrRequestButton
                delete-permission="crm:lead:delete"
                module="crm"
                entity-type="Lead"
                :entity-id="activeDrawerLead._id"
                :entity-label="`${activeDrawerLead.leadNumber} — ${activeDrawerLead.title}`"
                :icon-only="false"
                @confirm-delete="deleteLeadDirect"
                @requested="isDrawerOpen = false"
              />
              <VBtn variant="tonal" color="secondary" @click="isDrawerOpen = false">
                Tutup
              </VBtn>
            </div>
          </VCardText>
        </VCard>
      </PerfectScrollbar>
    </VNavigationDrawer>

    <!-- Dialog Tambah Lead -->
    <VDialog v-model="isCreateDialogOpen" max-width="560">
      <VCard title="Tambah Lead Baru">
        <VCardText>
          <VForm ref="formRef" @submit.prevent="submitCreate">
            <VRow>
              <VCol cols="12">
                <AppTextField
                  v-model="form.title"
                  label="Judul Proyek / Prospek"
                  placeholder="Contoh: Instalasi Access Control Gedung A"
                  :rules="[requiredValidator]"
                />
              </VCol>
              <VCol cols="12">
                <AppSelect
                  v-model="form.clientId"
                  :items="clientOptions"
                  label="Klien"
                  placeholder="Pilih klien"
                  :rules="[requiredValidator]"
                />
              </VCol>
              <VCol cols="12" sm="6">
                <AppSelect v-model="form.source" :items="SOURCE_OPTIONS" label="Sumber Lead" />
              </VCol>
              <VCol cols="12" sm="6">
                <AppTextField v-model.number="form.estimatedValue" label="Estimasi Nilai (Rp)" type="number" min="0" />
              </VCol>
              <VCol cols="12" sm="6">
                <AppTextField v-model="form.expectedCloseDate" label="Target Closing" type="date" />
              </VCol>
              <VCol cols="12" sm="6">
                <AppTextField v-model="form.nextFollowUpDate" label="Jadwal Follow-up Berikutnya" type="date" />
              </VCol>
            </VRow>
          </VForm>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn variant="tonal" color="secondary" @click="isCreateDialogOpen = false">Batal</VBtn>
          <VBtn :loading="submitting" @click="submitCreate">Simpan Lead</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Lost Reason -->
    <VDialog v-model="isLostDialogOpen" max-width="460">
      <VCard title="Tandai Lead Sebagai Lost">
        <VCardText>
          <p class="text-body-2 mb-3">
            Masukkan alasan kalah untuk lead <strong>{{ lostTarget.title }}</strong>:
          </p>
          <AppTextarea v-model="lostTarget.lostReason" label="Alasan Kalah (Wajib)" rows="3" />
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn variant="tonal" color="secondary" @click="isLostDialogOpen = false">Batal</VBtn>
          <VBtn color="error" :loading="submitting" @click="confirmLostStage">Simpan Status Lost</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" location="top end">
      {{ snackbar.text }}
    </VSnackbar>
  </section>
</template>

<style lang="scss">
@use "@styles/variables/_vuetify.scss" as vuetify;

.kanban-main-wrapper {
  overflow-x: auto;
  overflow-y: hidden;
  block-size: calc(100vh - 23rem);
  min-block-size: 380px;
  padding-block-end: 0.75rem;
  scrollbar-width: thin;
  scrollbar-color: rgba(var(--v-theme-primary), 0.45) transparent;

  &::-webkit-scrollbar {
    height: 10px;
  }

  &::-webkit-scrollbar-track {
    border-radius: 999px;
    background: rgba(var(--v-border-color), 0.12);
  }

  &::-webkit-scrollbar-thumb {
    border-radius: 999px;
    background: rgba(var(--v-theme-primary), 0.45);
  }

  .kanban-col-wrap {
    display: flex;
    block-size: 100%;
    padding-inline-end: 1.5rem;
    border-inline-end: 1px dashed rgba(var(--v-border-color), 0.35);

    &:last-child {
      border-inline-end: none;
      padding-inline-end: 0;
    }
  }

  .kanban-board {
    display: flex;
    flex-direction: column;
    block-size: 100%;
    inline-size: 18rem;
    min-inline-size: 18rem;

    .kanban-board-drop-zone {
      flex: 1;
      min-block-size: 0;
      overflow-y: auto;
      padding-inline-end: 6px;
      padding-block-end: 8px;
      scrollbar-width: thin;
    }
  }
}
</style>
