<script setup>
import hrisService from '@/services/hris.service'
import { useAuthStore } from '@/stores/auth'
import { useHrisStore } from '@/stores/hris'
import { formatDate } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'hris:report:read',
  },
})

const hrisStore = useHrisStore()
const authStore = useAuthStore()
const { can } = usePermission()

const reportTypeFilter = ref('')
const deptFilter = ref('')
const statusFilter = ref('')
const page = ref(1)
const itemsPerPage = ref(20)
const actionLoading = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const reviewDialog = ref(false)
const editDialog = ref(false)
const selectedReport = ref(null)
const reviewForm = reactive({ rating: 5, reviewNote: '' })
const editForm = reactive({ achievements: '', tasksText: '', blockers: '', nextPlan: '' })

const isOwner = item => String(item.userId) === String(authStore.user?.id || authStore.user?._id)

const openEdit = item => {
  selectedReport.value = item
  editForm.achievements = item.achievements || ''
  editForm.tasksText = (item.tasksCompleted || []).join('\n')
  editForm.blockers = item.blockers || ''
  editForm.nextPlan = item.nextPlan || ''
  editDialog.value = true
}

const submitEdit = async newStatus => {
  if (!editForm.achievements.trim()) return
  actionLoading.value = true
  try {
    const payload = {
      achievements: editForm.achievements.trim(),
      tasksCompleted: editForm.tasksText.split('\n').map(s => s.trim()).filter(Boolean),
      blockers: editForm.blockers.trim(),
      nextPlan: editForm.nextPlan.trim(),
    }
    if (newStatus) payload.status = newStatus
    await hrisService.updateReport(selectedReport.value._id, payload)
    editDialog.value = false
    snackbar.color = 'success'
    snackbar.text = newStatus === 'submitted' ? 'Work report berhasil dikirim' : 'Work report berhasil diperbarui'
    snackbar.show = true
    await loadReports()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal memperbarui laporan'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const headers = [
  { title: 'No. Report', key: 'reportNumber', sortable: false },
  { title: 'Karyawan & Divisi', key: 'employeeId', sortable: false },
  { title: 'Tipe & Periode', key: 'reportType', sortable: false },
  { title: 'Capaian Utama', key: 'achievements', sortable: false },
  { title: 'Status & Rating', key: 'status', sortable: false },
  { title: 'Aksi', key: 'actions', align: 'end', sortable: false },
]

const loadReports = async () => {
  await hrisStore.fetchReports({
    page: page.value,
    limit: itemsPerPage.value,
    reportType: reportTypeFilter.value || undefined,
    department: deptFilter.value || undefined,
    status: statusFilter.value || undefined,
  })
}

const openReview = item => {
  selectedReport.value = item
  reviewForm.rating = item.rating || 5
  reviewForm.reviewNote = item.reviewNote || ''
  reviewDialog.value = true
}

const submitReview = async () => {
  actionLoading.value = true
  try {
    await hrisService.reviewReport(selectedReport.value._id, {
      rating: Number(reviewForm.rating),
      reviewNote: reviewForm.reviewNote,
    })
    reviewDialog.value = false
    snackbar.color = 'success'
    snackbar.text = 'Work report berhasil direview & dikunci'
    snackbar.show = true
    await loadReports()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal mereview laporan'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

watch([page, itemsPerPage, reportTypeFilter, deptFilter, statusFilter], loadReports)
onMounted(loadReports)
</script>

<template>
  <div>
    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-clipboard-text" color="primary" />
            <span>Work Report Karyawan (Daily / Weekly / Monthly)</span>
          </div>
          <VBtn v-if="can('hris:report:create')" color="primary" prepend-icon="tabler-plus" to="/hris/reports/create">
            Buat Work Report
          </VBtn>
        </VCardTitle>
      </VCardItem>

      <VCardText>
        <VRow class="mb-2">
          <VCol cols="4">
            <AppSelect
              v-model="reportTypeFilter"
              :items="[
                { title: 'Semua Tipe', value: '' },
                { title: 'Daily', value: 'daily' },
                { title: 'Weekly', value: 'weekly' },
                { title: 'Monthly', value: 'monthly' },
              ]"
            />
          </VCol>
          <VCol cols="4">
            <AppSelect
              v-model="deptFilter"
              :items="[
                { title: 'Semua Divisi', value: '' },
                { title: 'Sales', value: 'sales' },
                { title: 'Project', value: 'project' },
                { title: 'Engineering', value: 'engineering' },
                { title: 'Warehouse', value: 'warehouse' },
                { title: 'Finance', value: 'finance' },
                { title: 'HR', value: 'hr' },
                { title: 'Management', value: 'management' },
              ]"
            />
          </VCol>
          <VCol cols="4">
            <AppSelect
              v-model="statusFilter"
              :items="[
                { title: 'Semua Status', value: '' },
                { title: 'Submitted', value: 'submitted' },
                { title: 'Reviewed', value: 'reviewed' },
                { title: 'Draft', value: 'draft' },
              ]"
            />
          </VCol>
        </VRow>

        <VDataTableServer
          v-model:page="page"
          v-model:items-per-page="itemsPerPage"
          :headers="headers"
          :items="hrisStore.reports"
          :items-length="hrisStore.reportsMeta.total"
          :loading="hrisStore.loading"
          class="text-no-wrap"
        >
          <template #item.reportNumber="{ item }">
            <div class="font-weight-semibold">{{ item.reportNumber }}</div>
            <div class="text-caption text-medium-emphasis">{{ formatDate(item.createdAt) }}</div>
          </template>

          <template #item.employeeId="{ item }">
            <div class="font-weight-medium">{{ item.employeeId?.fullName || '-' }}</div>
            <VChip size="x-small" color="info" variant="tonal" class="text-uppercase">{{ item.department }}</VChip>
          </template>

          <template #item.reportType="{ item }">
            <VChip size="small" variant="tonal" color="primary" class="text-capitalize mb-1">{{ item.reportType }}</VChip>
            <div class="text-caption">{{ formatDate(item.periodStart) }} — {{ formatDate(item.periodEnd) }}</div>
          </template>

          <template #item.achievements="{ item }">
            <div style="max-width: 280px; white-space: normal;">{{ item.achievements }}</div>
            <div v-if="item.blockers" class="text-caption text-error mt-1">Kendala: {{ item.blockers }}</div>
          </template>

          <template #item.status="{ item }">
            <VChip
              :color="item.status === 'reviewed' ? 'success' : item.status === 'draft' ? 'secondary' : 'warning'"
              size="small"
              variant="tonal"
            >
              {{ item.status === 'reviewed' ? 'Direview' : item.status === 'draft' ? 'Draft' : 'Menunggu Review' }}
            </VChip>
            <div v-if="item.rating" class="text-caption text-warning mt-1">
              ★ {{ item.rating }} / 5
            </div>
          </template>

          <template #item.actions="{ item }">
            <div class="d-flex justify-end gap-1">
              <VBtn
                v-if="item.status !== 'reviewed' && isOwner(item) && can('hris:report:update')"
                icon
                size="small"
                variant="text"
                color="warning"
                @click="openEdit(item)"
              >
                <VIcon icon="tabler-edit" />
                <VTooltip activator="parent">Edit Laporan</VTooltip>
              </VBtn>
              <VBtn
                v-if="can('hris:report:approve') && item.status !== 'reviewed'"
                size="small"
                variant="tonal"
                color="primary"
                @click="openReview(item)"
              >
                Review
              </VBtn>
              <VBtn
                v-else
                icon
                size="small"
                variant="text"
                @click="openReview(item)"
              >
                <VIcon icon="tabler-eye" />
              </VBtn>
            </div>
          </template>
        </VDataTableServer>
      </VCardText>
    </VCard>

    <VDialog v-model="reviewDialog" max-width="580">
      <VCard v-if="selectedReport">
        <VCardTitle>Detail & Review — {{ selectedReport.reportNumber }}</VCardTitle>
        <VCardText>
          <div class="mb-3">
            <strong>Karyawan:</strong> {{ selectedReport.employeeId?.fullName }} ({{ selectedReport.department }})
          </div>
          <div class="mb-3">
            <div class="text-caption text-medium-emphasis">Capaian Utama</div>
            <div>{{ selectedReport.achievements }}</div>
          </div>
          <div v-if="selectedReport.tasksCompleted?.length" class="mb-3">
            <div class="text-caption text-medium-emphasis">Daftar Tugas Selesai</div>
            <ul class="ps-5">
              <li v-for="(t, i) in selectedReport.tasksCompleted" :key="i">{{ t }}</li>
            </ul>
          </div>
          <div v-if="selectedReport.blockers" class="mb-3">
            <div class="text-caption text-medium-emphasis">Kendala / Eskalasi</div>
            <div class="text-error">{{ selectedReport.blockers }}</div>
          </div>
          <div v-if="selectedReport.nextPlan" class="mb-3">
            <div class="text-caption text-medium-emphasis">Rencana Berikutnya</div>
            <div>{{ selectedReport.nextPlan }}</div>
          </div>

          <VDivider class="my-3" />

          <template v-if="can('hris:report:approve') && selectedReport.status !== 'reviewed'">
            <div class="mb-2">Penilaian (1–5 Bintang)</div>
            <VRating v-model="reviewForm.rating" color="warning" class="mb-3" />
            <AppTextarea v-model="reviewForm.reviewNote" label="Catatan Feedback Atasan / Director" rows="3" />
          </template>
          <template v-else-if="selectedReport.status === 'reviewed'">
            <div class="text-warning font-weight-semibold">Rating: ★ {{ selectedReport.rating }} / 5</div>
            <div class="text-body-2 mt-1">Catatan Reviewer: {{ selectedReport.reviewNote || '-' }}</div>
          </template>
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="reviewDialog = false">Tutup</VBtn>
          <VBtn
            v-if="can('hris:report:approve') && selectedReport.status !== 'reviewed'"
            color="primary"
            :loading="actionLoading"
            @click="submitReview"
          >
            Simpan Review
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VDialog v-model="editDialog" max-width="580">
      <VCard v-if="selectedReport">
        <VCardTitle>Edit Work Report — {{ selectedReport.reportNumber }}</VCardTitle>
        <VCardText>
          <AppTextarea v-model="editForm.achievements" label="Capaian Utama *" rows="3" class="mb-3" />
          <AppTextarea v-model="editForm.tasksText" label="Tugas Selesai (1 item per baris)" rows="3" class="mb-3" />
          <AppTextarea v-model="editForm.blockers" label="Kendala" rows="2" class="mb-3" />
          <AppTextarea v-model="editForm.nextPlan" label="Rencana Berikutnya" rows="2" />
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="editDialog = false">Batal</VBtn>
          <VBtn
            v-if="selectedReport.status === 'draft'"
            color="secondary"
            variant="tonal"
            :loading="actionLoading"
            @click="submitEdit('draft')"
          >
            Simpan Draft
          </VBtn>
          <VBtn
            color="primary"
            :loading="actionLoading"
            @click="submitEdit(selectedReport.status === 'draft' ? 'submitted' : undefined)"
          >
            {{ selectedReport.status === 'draft' ? 'Kirim Work Report' : 'Simpan' }}
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
