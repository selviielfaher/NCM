<script setup>
import coreService from '@/services/core.service'
import { formatDateTime, getErrorMessage } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'core:delete_request:read',
  },
})

const { can } = usePermission()

const items = ref([])
const total = ref(0)
const loading = ref(false)
const statusFilter = ref('pending')
const page = ref(1)
const itemsPerPage = ref(20)
const actionLoading = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const reviewDialog = ref(false)
const reviewMode = ref('approve') // 'approve' | 'reject'
const selectedReq = ref(null)
const reviewNote = ref('')

const statusColorMap = {
  pending: 'warning',
  approved: 'success',
  rejected: 'error',
}

const headers = [
  { title: 'No. Request', key: 'requestNumber', sortable: false },
  { title: 'Modul & Data Target', key: 'entityLabel', sortable: false },
  { title: 'Alasan Pengajuan', key: 'reason', sortable: false },
  { title: 'Pemohon', key: 'requestedBy', sortable: false },
  { title: 'Status', key: 'status', sortable: false },
  { title: 'Aksi', key: 'actions', align: 'end', sortable: false },
]

const loadRequests = async () => {
  loading.value = true
  try {
    const res = await coreService.getDeleteRequests({
      page: page.value,
      limit: itemsPerPage.value,
      status: statusFilter.value || undefined,
    })
    items.value = res.data || []
    total.value = res.meta?.total || items.value.length
  } finally {
    loading.value = false
  }
}

const openReview = (item, mode) => {
  selectedReq.value = item
  reviewMode.value = mode
  reviewNote.value = ''
  reviewDialog.value = true
}

const submitReview = async () => {
  if (!selectedReq.value) return
  actionLoading.value = true
  try {
    if (reviewMode.value === 'approve') {
      await coreService.approveDeleteRequest(selectedReq.value._id, { reviewNote: reviewNote.value.trim() })
      snackbar.color = 'success'
      snackbar.text = `Permintaan ${selectedReq.value.requestNumber} disetujui — data telah dihapus`
    } else {
      await coreService.rejectDeleteRequest(selectedReq.value._id, { reviewNote: reviewNote.value.trim() })
      snackbar.color = 'warning'
      snackbar.text = `Permintaan ${selectedReq.value.requestNumber} ditolak`
    }
    reviewDialog.value = false
    snackbar.show = true
    await loadRequests()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = getErrorMessage(err, 'Gagal memproses permintaan hapus')
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

watch([page, itemsPerPage, statusFilter], loadRequests)
onMounted(loadRequests)
</script>

<template>
  <div>
    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-trash-off" color="warning" />
            <span>Permintaan Hapus Data (Delete Requests)</span>
          </div>
        </VCardTitle>
        <VCardSubtitle>
          Standar kontrol ERP: hanya Super Admin, Director, Manager, dan PM yang dapat menyetujui penghapusan data dari staff.
        </VCardSubtitle>
      </VCardItem>

      <VCardText>
        <VRow class="mb-2">
          <VCol cols="12" md="4">
            <AppSelect
              v-model="statusFilter"
              :items="[
                { title: 'Semua Status', value: '' },
                { title: 'Menunggu Persetujuan (Pending)', value: 'pending' },
                { title: 'Disetujui (Approved)', value: 'approved' },
                { title: 'Ditolak (Rejected)', value: 'rejected' },
              ]"
            />
          </VCol>
        </VRow>

        <VDataTableServer
          v-model:page="page"
          v-model:items-per-page="itemsPerPage"
          :headers="headers"
          :items="items"
          :items-length="total"
          :loading="loading"
          class="text-no-wrap"
        >
          <template #item.requestNumber="{ item }">
            <div class="font-weight-semibold">{{ item.requestNumber }}</div>
            <div class="text-caption text-medium-emphasis">{{ formatDateTime(item.createdAt) }}</div>
          </template>

          <template #item.entityLabel="{ item }">
            <VChip size="x-small" color="info" variant="tonal" class="text-uppercase me-1">
              {{ item.module }} / {{ item.entityType }}
            </VChip>
            <div class="font-weight-medium mt-1">{{ item.entityLabel }}</div>
          </template>

          <template #item.reason="{ item }">
            <div style="max-width: 260px; white-space: normal;">{{ item.reason }}</div>
            <div v-if="item.reviewNote" class="text-caption text-info mt-1">
              Catatan Reviewer: {{ item.reviewNote }}
            </div>
          </template>

          <template #item.requestedBy="{ item }">
            <div class="font-weight-medium">{{ item.requestedBy?.name || '-' }}</div>
            <div class="text-caption text-medium-emphasis">{{ item.requestedBy?.email }}</div>
          </template>

          <template #item.status="{ item }">
            <VChip :color="statusColorMap[item.status] || 'secondary'" size="small" variant="tonal">
              {{ item.status }}
            </VChip>
            <div v-if="item.reviewedBy" class="text-caption text-medium-emphasis">
              oleh {{ item.reviewedBy.name }}
            </div>
          </template>

          <template #item.actions="{ item }">
            <div v-if="item.status === 'pending' && can('core:delete_request:approve')" class="d-flex justify-end gap-1">
              <VBtn size="small" variant="tonal" color="error" @click="openReview(item, 'approve')">
                Approve Hapus
              </VBtn>
              <VBtn size="small" variant="tonal" color="secondary" @click="openReview(item, 'reject')">
                Tolak
              </VBtn>
            </div>
            <span v-else class="text-caption text-medium-emphasis">-</span>
          </template>
        </VDataTableServer>
      </VCardText>
    </VCard>

    <VDialog v-model="reviewDialog" max-width="460">
      <VCard v-if="selectedReq" :title="reviewMode === 'approve' ? 'Setujui Penghapusan Data' : 'Tolak Permintaan Hapus'">
        <VCardText>
          <VAlert :type="reviewMode === 'approve' ? 'error' : 'warning'" variant="tonal" density="compact" class="mb-3">
            Target: <strong>{{ selectedReq.entityType }} — {{ selectedReq.entityLabel }}</strong>
          </VAlert>
          <AppTextarea
            v-model="reviewNote"
            label="Catatan Keputusan (Opsional)"
            rows="3"
          />
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn variant="tonal" color="secondary" @click="reviewDialog = false">Batal</VBtn>
          <VBtn
            :color="reviewMode === 'approve' ? 'error' : 'warning'"
            :loading="actionLoading"
            @click="submitReview"
          >
            {{ reviewMode === 'approve' ? 'Setujui & Hapus Data' : 'Tolak Permintaan' }}
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
