<script setup>
import { useAuthStore } from '@/stores/auth'
import { useCrmStore } from '@/stores/crm'
import crmService from '@/services/crm.service'
import coreService from '@/services/core.service'
import projectService from '@/services/project.service'
import { API_BASE_URL } from '@/utils/api'
import { formatCurrency, formatDate, formatDateTime, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'crm:lead:read',
  },
})

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const crmStore = useCrmStore()

const activeTab = ref('activities')
const submitting = ref(false)
const uploadingAct = ref(false)
const editDialog = ref(false)
const deleteDialog = ref(false)
const snackbar = ref({ show: false, color: 'success', text: '' })

const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '')
const resolveFileUrl = url => (url && !url.startsWith('http') ? `${backendOrigin}${url}` : url)

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const activityForm = ref({
  type: 'call',
  description: '',
  attachments: [],
})

const editForm = ref({
  title: '',
  source: 'other',
  estimatedValue: 0,
  expectedCloseDate: '',
  nextFollowUpDate: '',
})

const ACTIVITY_TYPES = [
  { title: 'Telepon', value: 'call' },
  { title: 'Meeting', value: 'meeting' },
  { title: 'Email', value: 'email' },
  { title: 'Site Survey', value: 'site_survey' },
  { title: 'Catatan', value: 'note' },
]

const SOURCE_OPTIONS = [
  { title: 'Referral', value: 'referral' },
  { title: 'Website', value: 'website' },
  { title: 'Tender', value: 'tender' },
  { title: 'Repeat Order', value: 'repeat_order' },
  { title: 'Cold Call', value: 'cold_call' },
  { title: 'Lainnya', value: 'other' },
]

const lead = computed(() => crmStore.selectedLead)

const loadLead = async () => {
  try {
    await crmStore.fetchLeadById(route.params.id)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat detail lead'), 'error')
  }
}

const openEditDialog = () => {
  const l = lead.value
  editForm.value = {
    title: l.title || '',
    source: l.source || 'other',
    estimatedValue: l.estimatedValue || 0,
    expectedCloseDate: l.expectedCloseDate ? new Date(l.expectedCloseDate).toISOString().slice(0, 10) : '',
    nextFollowUpDate: l.nextFollowUpDate ? new Date(l.nextFollowUpDate).toISOString().slice(0, 10) : '',
  }
  editDialog.value = true
}

const saveEditLead = async () => {
  submitting.value = true
  try {
    await crmService.updateLead(route.params.id, editForm.value)
    editDialog.value = false
    showToast('Data lead berhasil diperbarui')
    await loadLead()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memperbarui lead'), 'error')
  } finally {
    submitting.value = false
  }
}

const handleDeleteLead = async () => {
  submitting.value = true
  try {
    await crmService.deleteLead(route.params.id)
    showToast('Lead berhasil dihapus')
    router.push('/crm/leads')
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus lead'), 'error')
  } finally {
    submitting.value = false
  }
}

const handleActivityUpload = async event => {
  const file = event.target?.files?.[0]
  if (!file)
    return
  uploadingAct.value = true
  try {
    const res = await coreService.uploadFile(file, 'crm')
    activityForm.value.attachments.push(res.data.url)
    showToast('Lampiran aktivitas terunggah')
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengunggah lampiran'), 'error')
  } finally {
    uploadingAct.value = false
  }
}

const submitActivity = async () => {
  if (!activityForm.value.description.trim()) {
    showToast('Deskripsi aktivitas wajib diisi', 'error')
    return
  }

  submitting.value = true
  try {
    await crmService.addLeadActivity(route.params.id, activityForm.value)
    activityForm.value = { type: 'call', description: '', attachments: [] }
    showToast('Log aktivitas berhasil ditambahkan')
    await loadLead()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menambah aktivitas'), 'error')
  } finally {
    submitting.value = false
  }
}

const handleConvertToProject = async () => {
  submitting.value = true
  try {
    const res = await crmService.convertLeadToProject(route.params.id)
    const conv = res.data

    if (authStore.can('project:project:create')) {
      const projRes = await projectService.createProject({
        name: conv.title,
        projectType: 'installation',
        clientId: conv.client?._id || conv.client,
        leadId: conv.leadId,
        quotationId: conv.quotation?.id,
        copyBoqFromQuotation: true,
        siteAddress: conv.client?.siteAddress || '',
      })
      showToast('Lead berhasil dikonversi menjadi Proyek!')
      router.push(`/project/projects/${projRes.data._id}`)
      return
    }

    showToast('Validasi lulus! Lead siap dikonversi menjadi Project oleh PM.')
    await loadLead()
  } catch (err) {
    showToast(getErrorMessage(err, 'Lead belum memenuhi syarat konversi'), 'error')
  } finally {
    submitting.value = false
  }
}

onMounted(loadLead)
</script>

<template>
  <section>
    <div class="d-flex flex-wrap justify-space-between align-center gap-3 mb-4">
      <VBtn
        variant="tonal"
        prepend-icon="tabler-arrow-left"
        to="/crm/leads"
      >
        Kembali ke Pipeline
      </VBtn>

      <div
        v-if="lead"
        class="d-flex flex-wrap gap-2"
      >
        <VBtn
          v-if="authStore.can('crm:lead:update')"
          variant="tonal"
          prepend-icon="tabler-edit"
          @click="openEditDialog"
        >
          Edit Lead
        </VBtn>
        <VBtn
          v-if="authStore.can('crm:lead:delete')"
          variant="tonal"
          color="error"
          prepend-icon="tabler-trash"
          @click="deleteDialog = true"
        >
          Hapus
        </VBtn>
        <VBtn
          v-if="authStore.can('crm:quotation:create')"
          variant="tonal"
          prepend-icon="tabler-file-plus"
          :to="`/crm/quotations/create?leadId=${lead._id}`"
        >
          Buat Quotation
        </VBtn>
        <VBtn
          v-if="lead.convertedProjectId"
          color="info"
          prepend-icon="tabler-folder-check"
          :to="`/project/projects/${lead.convertedProjectId}`"
        >
          Lihat Proyek
        </VBtn>
        <VBtn
          v-else-if="authStore.can('crm:lead:convert') && lead.stage === 'won'"
          color="success"
          prepend-icon="tabler-rocket"
          :loading="submitting"
          @click="handleConvertToProject"
        >
          Convert to Project
        </VBtn>
      </div>
    </div>

    <VProgressLinear
      v-if="crmStore.loading"
      indeterminate
      color="primary"
      class="mb-4"
    />

    <VRow v-if="lead">
      <VCol
        cols="12"
        md="4"
      >
        <VCard>
          <VCardText>
            <div class="d-flex justify-space-between align-center mb-2">
              <span class="text-caption text-disabled">{{ lead.leadNumber }}</span>
              <VChip
                size="small"
                color="primary"
                class="text-uppercase"
              >
                {{ lead.stage }}
              </VChip>
            </div>
            <h4 class="text-h4 mb-1">
              {{ lead.title }}
            </h4>
            <p class="text-body-2 text-medium-emphasis mb-4">
              {{ lead.clientId?.companyName || '-' }}
            </p>

            <VDivider class="mb-4" />

            <div class="d-flex flex-column gap-2 text-body-2">
              <div><strong>Estimasi Nilai:</strong> {{ formatCurrency(lead.estimatedValue) }}</div>
              <div><strong>Sumber:</strong> {{ lead.source }}</div>
              <div><strong>Target Closing:</strong> {{ formatDate(lead.expectedCloseDate) }}</div>
              <div><strong>Next Follow-up:</strong> {{ formatDate(lead.nextFollowUpDate) }}</div>
              <div><strong>Sales Owner:</strong> {{ lead.ownerId?.name || '-' }}</div>
              <div
                v-if="lead.lostReason"
                class="text-error"
              >
                <strong>Alasan Lost:</strong> {{ lead.lostReason }}
              </div>
            </div>
          </VCardText>
        </VCard>
      </VCol>

      <VCol
        cols="12"
        md="8"
      >
        <VTabs
          v-model="activeTab"
          class="v-tabs-pill mb-4"
        >
          <VTab value="activities">
            Timeline Aktivitas ({{ lead.activities?.length || 0 }})
          </VTab>
          <VTab value="quotations">
            Quotation Terkait ({{ lead.quotations?.length || 0 }})
          </VTab>
        </VTabs>

        <VWindow v-model="activeTab">
          <VWindowItem value="activities">
            <VCard class="mb-4">
              <VCardText v-if="authStore.can('crm:lead:update')">
                <h6 class="text-h6 mb-3">
                  Catat Aktivitas Follow-up
                </h6>
                <VRow dense>
                  <VCol
                    cols="12"
                    sm="4"
                  >
                    <AppSelect
                      v-model="activityForm.type"
                      :items="ACTIVITY_TYPES"
                      label="Jenis Aktivitas"
                    />
                  </VCol>
                  <VCol
                    cols="12"
                    sm="8"
                  >
                    <AppTextField
                      v-model="activityForm.description"
                      label="Catatan / Hasil"
                      placeholder="Ringkasan telepon, meeting, atau site survey..."
                    />
                  </VCol>
                  <VCol
                    cols="12"
                    class="d-flex justify-space-between align-center flex-wrap gap-2 mt-2"
                  >
                    <div>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,.pdf"
                        @change="handleActivityUpload"
                      >
                      <span
                        v-if="uploadingAct"
                        class="text-caption text-primary ms-2"
                      >Mengunggah...</span>
                      <span
                        v-else-if="activityForm.attachments.length"
                        class="text-caption text-success ms-2"
                      >{{ activityForm.attachments.length }} lampiran siap</span>
                    </div>
                    <VBtn
                      size="small"
                      :loading="submitting"
                      @click="submitActivity"
                    >
                      Simpan Log
                    </VBtn>
                  </VCol>
                </VRow>
              </VCardText>
            </VCard>

            <VCard>
              <VCardText>
                <VTimeline
                  v-if="lead.activities?.length"
                  side="end"
                  density="compact"
                >
                  <VTimelineItem
                    v-for="act in [...lead.activities].reverse()"
                    :key="act._id"
                    dot-color="primary"
                    size="x-small"
                  >
                    <div class="d-flex justify-space-between align-center mb-1">
                      <VChip
                        size="x-small"
                        color="primary"
                        variant="tonal"
                        class="text-uppercase"
                      >
                        {{ act.type }}
                      </VChip>
                      <span class="text-caption text-disabled">{{ formatDateTime(act.activityDate) }}</span>
                    </div>
                    <p class="text-body-2 mb-1">
                      {{ act.description }}
                    </p>
                    <div
                      v-if="act.attachments?.length"
                      class="d-flex flex-wrap gap-2 mb-1"
                    >
                      <a
                        v-for="(att, i) in act.attachments"
                        :key="i"
                        :href="resolveFileUrl(att)"
                        target="_blank"
                        class="text-caption text-primary"
                      >
                        Lampiran {{ i + 1 }} ↗
                      </a>
                    </div>
                    <span class="text-caption text-medium-emphasis">
                      Oleh: {{ act.createdBy?.name || '-' }}
                    </span>
                  </VTimelineItem>
                </VTimeline>
                <div
                  v-else
                  class="text-center py-6 text-medium-emphasis"
                >
                  Belum ada catatan aktivitas follow-up.
                </div>
              </VCardText>
            </VCard>
          </VWindowItem>

          <VWindowItem value="quotations">
            <VCard>
              <VTable>
                <thead>
                  <tr>
                    <th>No. Quotation</th>
                    <th>Status</th>
                    <th>Total</th>
                    <th>Berlaku s/d</th>
                    <th class="text-end">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="q in lead.quotations || []"
                    :key="q._id"
                  >
                    <td>{{ q.quotationNumber }}</td>
                    <td>
                      <VChip
                        size="small"
                        variant="tonal"
                        class="text-uppercase"
                      >
                        {{ q.status }}
                      </VChip>
                    </td>
                    <td>{{ formatCurrency(q.grandTotal) }}</td>
                    <td>{{ formatDate(q.validUntil) }}</td>
                    <td class="text-end">
                      <VBtn
                        size="small"
                        variant="text"
                        :to="`/crm/quotations/${q._id}`"
                      >
                        Lihat
                      </VBtn>
                    </td>
                  </tr>
                  <tr v-if="!lead.quotations?.length">
                    <td
                      colspan="5"
                      class="text-center py-6 text-medium-emphasis"
                    >
                      Belum ada quotation untuk lead ini.
                    </td>
                  </tr>
                </tbody>
              </VTable>
            </VCard>
          </VWindowItem>
        </VWindow>
      </VCol>
    </VRow>

    <!-- Dialog Edit Lead -->
    <VDialog
      v-model="editDialog"
      max-width="540"
    >
      <VCard title="Edit Data Lead">
        <VCardText class="d-flex flex-column gap-3">
          <AppTextField
            v-model="editForm.title"
            label="Judul Prospek"
          />
          <AppSelect
            v-model="editForm.source"
            :items="SOURCE_OPTIONS"
            label="Sumber Lead"
          />
          <AppTextField
            v-model.number="editForm.estimatedValue"
            label="Estimasi Nilai (Rp)"
            type="number"
            min="0"
          />
          <VRow>
            <VCol cols="6">
              <AppTextField
                v-model="editForm.expectedCloseDate"
                label="Target Closing"
                type="date"
              />
            </VCol>
            <VCol cols="6">
              <AppTextField
                v-model="editForm.nextFollowUpDate"
                label="Next Follow-up"
                type="date"
              />
            </VCol>
          </VRow>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="editDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            :loading="submitting"
            @click="saveEditLead"
          >
            Simpan Perubahan
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Konfirmasi Hapus Lead -->
    <VDialog
      v-model="deleteDialog"
      max-width="420"
    >
      <VCard title="Hapus Lead?">
        <VCardText>
          Apakah Anda yakin ingin menghapus lead <strong>{{ lead?.title }}</strong>?
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="deleteDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            color="error"
            :loading="submitting"
            @click="handleDeleteLead"
          >
            Ya, Hapus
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
