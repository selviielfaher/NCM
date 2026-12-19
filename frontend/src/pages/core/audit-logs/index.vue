<script setup>
import { useCoreStore } from '@/stores/core'
import { formatDateTime, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'core:audit:read',
  },
})

const coreStore = useCoreStore()

const page = ref(1)
const itemsPerPage = ref(20)
const selectedModule = ref(null)
const selectedAction = ref(null)
const startDate = ref('')
const endDate = ref('')

const detailDialog = ref(false)
const selectedLog = ref(null)
const snackbar = ref({ show: false, color: 'error', text: '' })

const moduleOptions = [
  { title: 'Auth', value: 'auth' },
  { title: 'Core', value: 'core' },
  { title: 'CRM', value: 'crm' },
  { title: 'Project', value: 'project' },
  { title: 'Inventory', value: 'inventory' },
  { title: 'Finance', value: 'finance' },
  { title: 'HRIS', value: 'hris' },
]

const actionOptions = ['LOGIN', 'LOGOUT', 'CREATE', 'UPDATE', 'DELETE', 'APPROVE']

const headers = [
  { title: 'Waktu', key: 'createdAt', sortable: false },
  { title: 'Pengguna', key: 'userId', sortable: false },
  { title: 'Modul', key: 'module', sortable: false },
  { title: 'Aksi', key: 'action', sortable: false },
  { title: 'Entitas', key: 'entityType', sortable: false },
  { title: 'IP Address', key: 'ipAddress', sortable: false },
  { title: 'Detail', key: 'actions', sortable: false, align: 'end' },
]

const actionColor = action => {
  const map = {
    CREATE: 'success',
    UPDATE: 'info',
    DELETE: 'error',
    APPROVE: 'primary',
    LOGIN: 'secondary',
    LOGOUT: 'warning',
  }
  return map[action] || 'default'
}

const loadLogs = async () => {
  try {
    await coreStore.fetchAuditLogs({
      page: page.value,
      limit: itemsPerPage.value,
      module: selectedModule.value || undefined,
      action: selectedAction.value || undefined,
      startDate: startDate.value || undefined,
      endDate: endDate.value || undefined,
    })
  } catch (err) {
    snackbar.value = { show: true, color: 'error', text: getErrorMessage(err, 'Gagal memuat audit log') }
  }
}

watch([selectedModule, selectedAction, startDate, endDate], () => {
  page.value = 1
  loadLogs()
})

const onTableOptionsUpdate = options => {
  page.value = options.page
  itemsPerPage.value = options.itemsPerPage
  loadLogs()
}

const openDetail = log => {
  selectedLog.value = log
  detailDialog.value = true
}

onMounted(loadLogs)
</script>

<template>
  <section>
    <VCard>
      <VCardText>
        <h4 class="text-h4">
          Audit Log Sistem
        </h4>
        <p class="text-body-2 mb-0 text-medium-emphasis">
          Riwayat aktivitas penting pengguna lintas divisi (read-only).
        </p>
      </VCardText>

      <VDivider />

      <VCardText>
        <VRow>
          <VCol
            cols="12"
            sm="6"
            md="3"
          >
            <AppSelect
              v-model="selectedModule"
              :items="moduleOptions"
              placeholder="Filter Modul"
              clearable
            />
          </VCol>
          <VCol
            cols="12"
            sm="6"
            md="3"
          >
            <AppSelect
              v-model="selectedAction"
              :items="actionOptions"
              placeholder="Filter Aksi"
              clearable
            />
          </VCol>
          <VCol
            cols="12"
            sm="6"
            md="3"
          >
            <AppTextField
              v-model="startDate"
              type="date"
              label="Dari Tanggal"
            />
          </VCol>
          <VCol
            cols="12"
            sm="6"
            md="3"
          >
            <AppTextField
              v-model="endDate"
              type="date"
              label="Sampai Tanggal"
            />
          </VCol>
        </VRow>
      </VCardText>

      <VDataTableServer
        v-model:items-per-page="itemsPerPage"
        v-model:page="page"
        :headers="headers"
        :items="coreStore.auditLogs"
        :items-length="coreStore.auditLogsMeta.total"
        :loading="coreStore.loading"
        class="text-no-wrap"
        @update:options="onTableOptionsUpdate"
      >
        <template #item.createdAt="{ item }">
          <span>{{ formatDateTime(item.createdAt) }}</span>
        </template>

        <template #item.userId="{ item }">
          <div v-if="item.userId">
            <div class="font-weight-medium">
              {{ item.userId.name }}
            </div>
            <div class="text-caption text-medium-emphasis">
              {{ item.userId.email }}
            </div>
          </div>
          <span v-else>-</span>
        </template>

        <template #item.module="{ item }">
          <VChip
            size="small"
            variant="tonal"
            class="text-uppercase"
          >
            {{ item.module }}
          </VChip>
        </template>

        <template #item.action="{ item }">
          <VChip
            size="small"
            :color="actionColor(item.action)"
            variant="tonal"
          >
            {{ item.action }}
          </VChip>
        </template>

        <template #item.actions="{ item }">
          <VBtn
            icon
            size="small"
            variant="text"
            @click="openDetail(item)"
          >
            <VIcon icon="tabler-eye" />
          </VBtn>
        </template>

        <template #no-data>
          <div class="py-8 text-center text-medium-emphasis">
            Belum ada riwayat aktivitas yang tercatat.
          </div>
        </template>
      </VDataTableServer>
    </VCard>

    <VDialog
      v-model="detailDialog"
      max-width="640"
    >
      <VCard title="Detail Audit Log">
        <VCardText v-if="selectedLog">
          <div class="mb-3">
            <strong>Aksi:</strong> {{ selectedLog.action }} ({{ selectedLog.module }} / {{ selectedLog.entityType }})
          </div>
          <div class="mb-3">
            <strong>Waktu:</strong> {{ formatDateTime(selectedLog.createdAt) }}
          </div>
          <div class="mb-3">
            <strong>User Agent:</strong> {{ selectedLog.userAgent || '-' }}
          </div>
          <VRow>
            <VCol
              cols="12"
              md="6"
            >
              <div class="text-subtitle-2 mb-1">
                Sebelum (Before)
              </div>
              <pre class="pa-3 rounded bg-var-theme-background text-caption overflow-auto">{{ JSON.stringify(selectedLog.before, null, 2) }}</pre>
            </VCol>
            <VCol
              cols="12"
              md="6"
            >
              <div class="text-subtitle-2 mb-1">
                Sesudah (After)
              </div>
              <pre class="pa-3 rounded bg-var-theme-background text-caption overflow-auto">{{ JSON.stringify(selectedLog.after, null, 2) }}</pre>
            </VCol>
          </VRow>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn @click="detailDialog = false">
            Tutup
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
