<script setup>
import projectService from '@/services/project.service'
import { API_BASE_URL } from '@/utils/api'
import { formatDate, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    layout: 'blank',
    public: true,
  },
})

const route = useRoute()
const loading = ref(true)
const errorMessage = ref('')
const project = ref(null)

// Lightbox foto lapangan
const lightboxDialog = ref(false)
const lightboxUrl = ref('')

const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '')
const resolveFileUrl = url => (url && !url.startsWith('http') ? `${backendOrigin}${url}` : url)
const isImageUrl = url => /\.(jpg|jpeg|png|webp|gif)$/i.test(String(url || ''))

const openLightbox = url => {
  lightboxUrl.value = resolveFileUrl(url)
  lightboxDialog.value = true
}

onMounted(async () => {
  try {
    const res = await projectService.getPublicProject(String(route.params.shareToken))
    project.value = res.data
  } catch (err) {
    errorMessage.value = getErrorMessage(err, 'Tautan progres proyek tidak ditemukan atau sudah tidak aktif.')
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="min-h-screen pa-4 pa-md-8 bg-var-theme-background">
    <VContainer style="max-width: 960px;">
      <!-- Brand Header -->
      <div class="d-flex justify-space-between align-center mb-6">
        <div>
          <h4 class="text-h4 font-weight-bold text-primary">
            NIRTARA
          </h4>
          <span class="text-caption text-medium-emphasis">Client Project Progress Portal</span>
        </div>
        <VChip
          v-if="project"
          color="primary"
          variant="tonal"
          class="text-uppercase"
        >
          {{ project.status }}
        </VChip>
      </div>

      <VProgressLinear
        v-if="loading"
        indeterminate
        color="primary"
      />

      <VAlert
        v-else-if="errorMessage"
        type="error"
        variant="tonal"
      >
        {{ errorMessage }}
      </VAlert>

      <template v-else-if="project">
        <!-- Hero Progress Card -->
        <VCard class="mb-6">
          <VCardText>
            <div class="text-caption text-disabled mb-1">
              {{ project.projectNumber }} • {{ project.clientName }}
            </div>
            <h3 class="text-h3 mb-2">
              {{ project.name }}
            </h3>
            <p
              v-if="project.siteAddress"
              class="text-body-2 text-medium-emphasis mb-4"
            >
              <VIcon
                icon="tabler-map-pin"
                size="16"
                class="me-1"
              />
              {{ project.siteAddress }}
            </p>

            <div class="d-flex justify-space-between text-body-1 mb-1">
              <span>Progres Keseluruhan</span>
              <strong class="text-primary">{{ project.progressPercent }}%</strong>
            </div>
            <VProgressLinear
              :model-value="project.progressPercent"
              color="primary"
              height="12"
              rounded
              class="mb-4"
            />

            <VRow
              dense
              class="text-body-2"
            >
              <VCol
                cols="6"
                sm="3"
              >
                <div class="text-caption text-disabled">
                  Project Manager
                </div>
                <div class="font-weight-medium">
                  {{ project.pmName }}
                </div>
              </VCol>
              <VCol
                cols="6"
                sm="3"
              >
                <div class="text-caption text-disabled">
                  Tanggal Mulai
                </div>
                <div class="font-weight-medium">
                  {{ formatDate(project.startDate) }}
                </div>
              </VCol>
              <VCol
                cols="6"
                sm="3"
              >
                <div class="text-caption text-disabled">
                  Target Selesai
                </div>
                <div class="font-weight-medium">
                  {{ formatDate(project.targetEndDate) }}
                </div>
              </VCol>
              <VCol
                cols="6"
                sm="3"
              >
                <div class="text-caption text-disabled">
                  Masa Garansi s/d
                </div>
                <div class="font-weight-medium">
                  {{ formatDate(project.warrantyEndDate) }}
                </div>
              </VCol>
            </VRow>
          </VCardText>
        </VCard>

        <!-- Timeline Milestone -->
        <VCard
          title="Timeline Milestone Proyek"
          class="mb-6"
        >
          <VCardText>
            <VTimeline
              v-if="project.milestones?.length"
              side="end"
              density="compact"
            >
              <VTimelineItem
                v-for="(m, idx) in project.milestones"
                :key="idx"
                :dot-color="m.status === 'completed' ? 'success' : 'warning'"
                size="small"
              >
                <div class="d-flex justify-space-between align-center flex-wrap gap-2">
                  <strong>{{ m.title }} ({{ m.weightPercent }}%)</strong>
                  <VChip
                    size="x-small"
                    :color="m.status === 'completed' ? 'success' : 'warning'"
                  >
                    {{ m.status }}
                  </VChip>
                </div>
                <div class="text-caption text-medium-emphasis">
                  Target: {{ formatDate(m.dueDate) }}
                  <span v-if="m.completedAt"> • Selesai: {{ formatDate(m.completedAt) }}</span>
                </div>
              </VTimelineItem>
            </VTimeline>
            <div
              v-else
              class="text-center py-4 text-medium-emphasis"
            >
              Milestone proyek sedang disiapkan.
            </div>
          </VCardText>
        </VCard>

        <!-- Log Work Report + Galeri Foto Lightbox -->
        <VCard
          title="Dokumentasi &amp; Laporan Progres Lapangan"
          class="mb-6"
        >
          <VCardText>
            <div
              v-for="wr in project.workReports || []"
              :key="wr.reportNumber"
              class="mb-4 pa-4 rounded border"
            >
              <div class="d-flex justify-space-between align-center mb-1">
                <strong>{{ wr.reportNumber }}</strong>
                <span class="text-caption text-disabled">{{ formatDate(wr.reportDate) }} • {{ wr.workType }}</span>
              </div>
              <p class="text-body-2 mb-3">
                {{ wr.workSummary }}
              </p>
              <div
                v-if="wr.attachments?.length"
                class="d-flex flex-wrap gap-3"
              >
                <template
                  v-for="(att, i) in wr.attachments"
                  :key="i"
                >
                  <VImg
                    v-if="isImageUrl(att)"
                    :src="resolveFileUrl(att)"
                    width="110"
                    height="82"
                    cover
                    class="rounded cursor-pointer border"
                    @click="openLightbox(att)"
                  />
                  <VBtn
                    v-else
                    size="x-small"
                    variant="tonal"
                    :href="resolveFileUrl(att)"
                    target="_blank"
                  >
                    Lampiran {{ i + 1 }} ↗
                  </VBtn>
                </template>
              </div>
            </div>
            <div
              v-if="!project.workReports?.length"
              class="text-center py-4 text-medium-emphasis"
            >
              Belum ada laporan progres terverifikasi.
            </div>
          </VCardText>
        </VCard>

        <!-- Dokumen BAST Signed -->
        <VCard
          v-if="project.bastDocuments?.length"
          title="Berita Acara Serah Terima (BAST)"
        >
          <VList>
            <VListItem
              v-for="b in project.bastDocuments"
              :key="b.bastNumber"
            >
              <VListItemTitle>{{ b.bastNumber }}</VListItemTitle>
              <VListItemSubtitle>Serah terima: {{ formatDate(b.handoverDate) }}</VListItemSubtitle>
              <template #append>
                <VBtn
                  v-if="b.signedFileUrl"
                  size="small"
                  variant="tonal"
                  :href="resolveFileUrl(b.signedFileUrl)"
                  target="_blank"
                >
                  Lihat Dokumen
                </VBtn>
              </template>
            </VListItem>
          </VList>
        </VCard>
      </template>
    </VContainer>

    <!-- Lightbox Modal Foto Lapangan -->
    <VDialog
      v-model="lightboxDialog"
      max-width="820"
    >
      <VCard>
        <VImg
          :src="lightboxUrl"
          max-height="80vh"
          contain
        />
        <VCardActions class="justify-end pa-3">
          <VBtn
            variant="tonal"
            @click="lightboxDialog = false"
          >
            Tutup
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>
  </div>
</template>
