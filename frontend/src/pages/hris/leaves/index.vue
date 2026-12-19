<script setup>
import coreService from '@/services/core.service'
import hrisService from '@/services/hris.service'
import { useAuthStore } from '@/stores/auth'
import { useHrisStore } from '@/stores/hris'
import { formatDate } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'hris:leave:read',
  },
})

const hrisStore = useHrisStore()
const authStore = useAuthStore()
const { can } = usePermission()

const statusFilter = ref('')
const page = ref(1)
const itemsPerPage = ref(20)
const actionLoading = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const createDialog = ref(false)
const form = reactive({
  leaveType: 'annual',
  startDate: new Date().toISOString().slice(0, 10),
  endDate: new Date().toISOString().slice(0, 10),
  reason: '',
  attachmentUrl: '',
})

const statusColorMap = {
  pending: 'warning',
  approved: 'success',
  rejected: 'error',
  cancelled: 'secondary',
}

const headers = [
  { title: 'No. Pengajuan', key: 'leaveNumber', sortable: false },
  { title: 'Karyawan', key: 'employeeId', sortable: false },
  { title: 'Jenis & Rentang', key: 'leaveType', sortable: false },
  { title: 'Durasi', key: 'totalDays', align: 'end', sortable: false },
  { title: 'Alasan', key: 'reason', sortable: false },
  { title: 'Status', key: 'status', sortable: false },
  { title: 'Aksi', key: 'actions', align: 'end', sortable: false },
]

const loadLeaves = async () => {
  await hrisStore.fetchLeaves({
    page: page.value,
    limit: itemsPerPage.value,
    status: statusFilter.value || undefined,
  })
}

const uploadAttachment = async event => {
  const file = event?.target?.files?.[0]
  if (!file) return
  try {
    const res = await coreService.uploadFile(file, 'hris')
    form.attachmentUrl = res.data?.url || ''
    snackbar.color = 'success'
    snackbar.text = 'Lampiran berhasil diunggah'
    snackbar.show = true
  } catch {
    snackbar.color = 'error'
    snackbar.text = 'Gagal mengunggah lampiran'
    snackbar.show = true
  }
}

const submitLeave = async () => {
  if (!form.reason.trim()) {
    snackbar.color = 'error'
    snackbar.text = 'Alasan pengajuan cuti/izin wajib diisi'
    snackbar.show = true
    return
  }

  actionLoading.value = true
  try {
    await hrisService.createLeave({
      leaveType: form.leaveType,
      startDate: form.startDate,
      endDate: form.endDate,
      reason: form.reason.trim(),
      attachmentUrl: form.attachmentUrl || null,
    })
    createDialog.value = false
    form.reason = ''
    form.attachmentUrl = ''
    snackbar.color = 'success'
    snackbar.text = 'Pengajuan cuti/izin berhasil dikirim'
    snackbar.show = true
    await loadLeaves()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal mengajukan cuti'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const cancelLeave = async item => {
  actionLoading.value = true
  try {
    await hrisService.cancelLeave(item._id)
    snackbar.color = 'warning'
    snackbar.text = `Pengajuan ${item.leaveNumber} dibatalkan`
    snackbar.show = true
    await loadLeaves()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal membatalkan cuti'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const reviewLeave = async (item, action) => {
  actionLoading.value = true
  try {
    if (action === 'approve')
      await hrisService.approveLeave(item._id, { reviewNote: 'Disetujui' })
    else
      await hrisService.rejectLeave(item._id, { reviewNote: 'Ditolak' })

    snackbar.color = action === 'approve' ? 'success' : 'warning'
    snackbar.text = action === 'approve' ? 'Cuti disetujui & saldo cuti diperbarui' : 'Pengajuan cuti ditolak'
    snackbar.show = true
    await loadLeaves()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal memproses approval cuti'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const isOwner = item => String(item.userId) === String(authStore.user?.id || authStore.user?._id)

watch([page, itemsPerPage, statusFilter], loadLeaves)
onMounted(loadLeaves)
</script>

<template>
  <div>
    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-beach" color="primary" />
            <span>Pengajuan Cuti, Izin & Sakit</span>
          </div>
          <VBtn v-if="can('hris:leave:create')" color="primary" prepend-icon="tabler-plus" @click="createDialog = true">
            Ajukan Cuti / Izin
          </VBtn>
        </VCardTitle>
      </VCardItem>

      <VCardText>
        <VRow class="mb-2">
          <VCol cols="12" md="4">
            <AppSelect
              v-model="statusFilter"
              :items="[
                { title: 'Semua Status', value: '' },
                { title: 'Menunggu (Pending)', value: 'pending' },
                { title: 'Disetujui (Approved)', value: 'approved' },
                { title: 'Ditolak (Rejected)', value: 'rejected' },
                { title: 'Dibatalkan (Cancelled)', value: 'cancelled' },
              ]"
            />
          </VCol>
        </VRow>

        <VDataTableServer
          v-model:page="page"
          v-model:items-per-page="itemsPerPage"
          :headers="headers"
          :items="hrisStore.leaves"
          :items-length="hrisStore.leavesMeta.total"
          :loading="hrisStore.loading"
          class="text-no-wrap"
        >
          <template #item.leaveNumber="{ item }">
            <div class="font-weight-semibold">{{ item.leaveNumber }}</div>
            <div class="text-caption text-medium-emphasis">{{ formatDate(item.createdAt) }}</div>
          </template>

          <template #item.employeeId="{ item }">
            <div class="font-weight-medium">{{ item.employeeId?.fullName || '-' }}</div>
            <div class="text-caption text-medium-emphasis">
              {{ item.employeeId?.department }} — Sisa cuti: {{ item.employeeId?.leaveBalance ?? '-' }} hr
            </div>
          </template>

          <template #item.leaveType="{ item }">
            <VChip size="small" color="info" variant="tonal" class="text-capitalize mb-1">{{ item.leaveType }}</VChip>
            <div class="text-caption">{{ formatDate(item.startDate) }} s/d {{ formatDate(item.endDate) }}</div>
          </template>

          <template #item.totalDays="{ item }">
            <strong>{{ item.totalDays }} hari</strong>
          </template>

          <template #item.reason="{ item }">
            <div style="max-width: 220px; white-space: normal;">{{ item.reason }}</div>
          </template>

          <template #item.status="{ item }">
            <VChip :color="statusColorMap[item.status] || 'secondary'" size="small" variant="tonal">
              {{ item.status }}
            </VChip>
          </template>

          <template #item.actions="{ item }">
            <div class="d-flex justify-end gap-1">
              <VBtn
                v-if="item.status === 'pending' && isOwner(item)"
                size="small"
                variant="tonal"
                color="secondary"
                :loading="actionLoading"
                @click="cancelLeave(item)"
              >
                Batalkan
              </VBtn>
              <VBtn
                v-if="item.status === 'pending' && can('hris:leave:approve')"
                size="small"
                variant="tonal"
                color="success"
                :loading="actionLoading"
                @click="reviewLeave(item, 'approve')"
              >
                Approve
              </VBtn>
              <VBtn
                v-if="item.status === 'pending' && can('hris:leave:approve')"
                icon
                size="small"
                variant="text"
                color="error"
                :loading="actionLoading"
                @click="reviewLeave(item, 'reject')"
              >
                <VIcon icon="tabler-x" />
              </VBtn>
            </div>
          </template>
        </VDataTableServer>
      </VCardText>
    </VCard>

    <VDialog v-model="createDialog" max-width="520">
      <VCard>
        <VCardTitle>Ajukan Cuti / Izin / Sakit</VCardTitle>
        <VCardText>
          <AppSelect
            v-model="form.leaveType"
            label="Jenis Pengajuan *"
            :items="[
              { title: 'Cuti Tahunan (Annual)', value: 'annual' },
              { title: 'Sakit (Sick)', value: 'sick' },
              { title: 'Izin Tanpa Gaji (Unpaid)', value: 'unpaid' },
              { title: 'Lainnya', value: 'other' },
            ]"
            class="mb-3"
          />
          <VRow class="mb-1">
            <VCol cols="6">
              <AppTextField v-model="form.startDate" label="Tanggal Mulai *" type="date" />
            </VCol>
            <VCol cols="6">
              <AppTextField v-model="form.endDate" label="Tanggal Selesai *" type="date" />
            </VCol>
          </VRow>
          <AppTextarea v-model="form.reason" label="Alasan *" rows="3" class="mb-3" />
          <div class="text-caption text-medium-emphasis mb-1">Lampiran Surat Dokter / Pendukung (Opsional)</div>
          <input type="file" accept="image/*,.pdf" @change="uploadAttachment">
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="createDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="actionLoading" @click="submitLeave">Kirim Pengajuan</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
