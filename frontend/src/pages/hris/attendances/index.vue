<script setup>
import { useHrisStore } from '@/stores/hris'
import { formatDate } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'hris:attendance:read',
  },
})

const hrisStore = useHrisStore()
const { can } = usePermission()

const workTypeFilter = ref('')
const startDate = ref('')
const endDate = ref('')
const page = ref(1)
const itemsPerPage = ref(20)
const photoDialog = ref(false)
const selectedPhoto = reactive({ title: '', url: '' })

const openPhoto = (title, url) => {
  selectedPhoto.title = title
  selectedPhoto.url = url
  photoDialog.value = true
}

const headers = [
  { title: 'Tanggal', key: 'attendanceDate', sortable: false },
  { title: 'Karyawan', key: 'employeeId', sortable: false },
  { title: 'Tipe / Proyek', key: 'workType', sortable: false },
  { title: 'Check-In (GPS)', key: 'clockIn', sortable: false },
  { title: 'Check-Out (GPS)', key: 'clockOut', sortable: false },
  { title: 'Lembur', key: 'overtimeMinutes', align: 'end', sortable: false },
]

const loadAttendances = async () => {
  await hrisStore.fetchAttendances({
    page: page.value,
    limit: itemsPerPage.value,
    workType: workTypeFilter.value || undefined,
    startDate: startDate.value || undefined,
    endDate: endDate.value || undefined,
  })
}

watch([page, itemsPerPage, workTypeFilter, startDate, endDate], loadAttendances)
onMounted(loadAttendances)
</script>

<template>
  <div>
    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-calendar-check" color="primary" />
            <span>Riwayat Absensi & Site Check-In</span>
          </div>
          <VBtn v-if="can('hris:attendance:create')" color="primary" prepend-icon="tabler-map-pin-check" to="/hris/attendances/clock">
            Check-In / Out
          </VBtn>
        </VCardTitle>
      </VCardItem>

      <VCardText>
        <VRow class="mb-2" align="end">
          <VCol cols="12" md="4">
            <AppSelect
              v-model="workTypeFilter"
              label="Tipe Kerja"
              :items="[
                { title: 'Semua Tipe Kerja', value: '' },
                { title: 'Onsite Project', value: 'onsite_project' },
                { title: 'Remote / WFH', value: 'remote' },
                { title: 'Office', value: 'office' },
              ]"
            />
          </VCol>
          <VCol cols="6" md="4">
            <AppTextField v-model="startDate" type="date" label="Dari Tanggal" />
          </VCol>
          <VCol cols="6" md="4">
            <AppTextField v-model="endDate" type="date" label="Sampai Tanggal" />
          </VCol>
        </VRow>

        <VDataTableServer
          v-model:page="page"
          v-model:items-per-page="itemsPerPage"
          :headers="headers"
          :items="hrisStore.attendances"
          :items-length="hrisStore.attendancesMeta.total"
          :loading="hrisStore.loading"
          class="text-no-wrap"
        >
          <template #item.attendanceDate="{ item }">
            <span class="font-weight-medium">{{ formatDate(item.attendanceDate) }}</span>
          </template>

          <template #item.employeeId="{ item }">
            <div class="font-weight-medium">{{ item.employeeId?.fullName || '-' }}</div>
            <div class="text-caption text-medium-emphasis">{{ item.employeeId?.employeeNumber }} ({{ item.employeeId?.department }})</div>
          </template>

          <template #item.workType="{ item }">
            <VChip :color="item.workType === 'onsite_project' ? 'warning' : 'info'" size="small" variant="tonal">
              {{ item.workType }}
            </VChip>
            <div v-if="item.projectId" class="text-caption text-primary mt-1">
              {{ item.projectId.projectNumber }} — {{ item.projectId.name }}
            </div>
          </template>

          <template #item.clockIn="{ item }">
            <div v-if="item.clockIn?.time">
              <div class="font-weight-medium text-success">
                {{ new Date(item.clockIn.time).toLocaleTimeString('id-ID') }}
              </div>
              <div class="text-caption text-medium-emphasis">
                {{ item.clockIn.lat }}, {{ item.clockIn.lng }}
                <VBtn
                  v-if="item.clockIn.photoUrl"
                  icon
                  size="x-small"
                  variant="text"
                  color="primary"
                  @click="openPhoto(`Selfie Check-In — ${item.employeeId?.fullName}`, item.clockIn.photoUrl)"
                >
                  <VIcon icon="tabler-photo" size="16" />
                </VBtn>
              </div>
            </div>
            <span v-else>-</span>
          </template>

          <template #item.clockOut="{ item }">
            <div v-if="item.clockOut?.time">
              <div class="font-weight-medium">
                {{ new Date(item.clockOut.time).toLocaleTimeString('id-ID') }}
              </div>
              <div class="text-caption text-medium-emphasis">
                {{ item.clockOut.lat }}, {{ item.clockOut.lng }}
                <VBtn
                  v-if="item.clockOut.photoUrl"
                  icon
                  size="x-small"
                  variant="text"
                  color="primary"
                  @click="openPhoto(`Selfie Check-Out — ${item.employeeId?.fullName}`, item.clockOut.photoUrl)"
                >
                  <VIcon icon="tabler-photo" size="16" />
                </VBtn>
              </div>
            </div>
            <span v-else class="text-medium-emphasis">Belum Check-Out</span>
          </template>

          <template #item.overtimeMinutes="{ item }">
            {{ item.overtimeMinutes ? `${item.overtimeMinutes} mnt` : '-' }}
          </template>
        </VDataTableServer>
      </VCardText>
    </VCard>

    <VDialog v-model="photoDialog" max-width="460">
      <VCard>
        <VCardTitle>{{ selectedPhoto.title }}</VCardTitle>
        <VCardText class="text-center">
          <img :src="selectedPhoto.url" alt="Selfie Absensi" style="max-width: 100%; max-height: 400px; border-radius: 8px;">
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="photoDialog = false">Tutup</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>
  </div>
</template>
