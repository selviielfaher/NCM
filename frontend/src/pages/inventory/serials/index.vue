<script setup>
import { useAuthStore } from '@/stores/auth'
import { useInventoryStore } from '@/stores/inventory'
import inventoryService from '@/services/inventory.service'
import SerialScannerInput from '@/components/SerialScannerInput.vue'
import { extractSerialNumber } from '@/utils/serialParser'
import { formatDate, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'inventory:serial:read',
  },
})

const router = useRouter()
const authStore = useAuthStore()
const inventoryStore = useInventoryStore()

const search = ref('')
const quickScanVal = ref([])
const selectedStatus = ref(null)
const selectedSerials = ref([])
const page = ref(1)
const itemsPerPage = ref(20)
const snackbar = ref({ show: false, color: 'success', text: '' })

const STATUS_OPTIONS = [
  { title: 'In Stock', value: 'in_stock' },
  { title: 'Issued to Project', value: 'issued_to_project' },
  { title: 'Issued Non-Proyek', value: 'issued_non_project' },
  { title: 'Defective', value: 'defective' },
  { title: 'RMA in Progress', value: 'rma_in_progress' },
  { title: 'Replaced', value: 'replaced' },
]

const headers = [
  { title: 'Serial Number', key: 'serialNumber', sortable: true },
  { title: 'Produk', key: 'itemId', sortable: false },
  { title: 'Lokasi / Proyek', key: 'location', sortable: false },
  { title: 'Status', key: 'status', sortable: false },
  { title: 'Garansi s/d', key: 'warrantyEndDate', sortable: true },
  { title: 'Aksi', key: 'actions', sortable: false, align: 'end' },
]

const loadSerials = async () => {
  try {
    const cleanSearch = search.value ? extractSerialNumber(search.value) : undefined
    await inventoryStore.fetchSerials({
      page: page.value,
      limit: itemsPerPage.value,
      search: cleanSearch || undefined,
      status: selectedStatus.value || undefined,
    })
  } catch (err) {
    snackbar.value = { show: true, color: 'error', text: getErrorMessage(err, 'Gagal memuat serial number') }
  }
}

const onQuickScan = sn => {
  if (sn)
    router.push(`/inventory/serials/${encodeURIComponent(sn)}`)
}

let timer
watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    page.value = 1
    loadSerials()
  }, 400)
})

watch(selectedStatus, () => {
  page.value = 1
  loadSerials()
})

const printBatchLabels = async (format = 'a4_grid') => {
  if (!selectedSerials.value.length)
    return
  try {
    const res = await inventoryService.downloadBatchLabelsPdf(selectedSerials.value, format)
    const blob = new Blob([res.data], { type: 'application/pdf' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `nirtara-qr-batch-${format}.pdf`
    link.click()
    window.URL.revokeObjectURL(url)
  } catch (err) {
    snackbar.value = { show: true, color: 'error', text: getErrorMessage(err, 'Gagal mencetak label batch') }
  }
}

onMounted(loadSerials)
</script>

<template>
  <section>
    <VCard>
      <VCardText class="d-flex flex-wrap justify-space-between align-center gap-3">
        <div>
          <h4 class="text-h4">
            Pelacakan Serial Number &amp; Label QR
          </h4>
          <p class="text-body-2 text-medium-emphasis mb-0">
            Lacak riwayat lengkap setiap unit perangkat, garansi, RMA, dan cetak stiker QR/Barcode.
          </p>
        </div>

        <div
          v-if="selectedSerials.length && authStore.can('inventory:serial:export')"
          class="d-flex gap-2"
        >
          <VBtn
            color="primary"
            prepend-icon="tabler-qrcode"
            @click="printBatchLabels('a4_grid')"
          >
            Cetak QR Batch A4 ({{ selectedSerials.length }})
          </VBtn>
          <VBtn
            variant="tonal"
            prepend-icon="tabler-printer"
            @click="printBatchLabels('thermal_50x30')"
          >
            Thermal 50x30
          </VBtn>
        </div>
      </VCardText>

      <VDivider />

      <VCardText>
        <VRow class="mb-2">
          <VCol cols="12">
            <SerialScannerInput
              v-model="quickScanVal"
              single-mode
              label="Scan Cepat QR / Barcode (Langsung Buka Riwayat Unit)"
              placeholder="Scan QR stiker NIRTARA atau Barcode SN lalu Enter, atau klik Kamera..."
              @scanned="onQuickScan"
            />
          </VCol>
        </VRow>
        <VRow>
          <VCol
            cols="12"
            md="5"
          >
            <AppTextField
              v-model="search"
              placeholder="Filter daftar berdasarkan Serial Number..."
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
              placeholder="Filter Status Unit"
              clearable
            />
          </VCol>
        </VRow>
      </VCardText>

      <VDataTableServer
        v-model="selectedSerials"
        v-model:items-per-page="itemsPerPage"
        v-model:page="page"
        :headers="headers"
        :items="inventoryStore.serials"
        :items-length="inventoryStore.serialsMeta.total"
        :loading="inventoryStore.loading"
        item-value="serialNumber"
        show-select
        class="text-no-wrap"
        @update:options="loadSerials"
      >
        <template #item.serialNumber="{ item }">
          <RouterLink
            :to="`/inventory/serials/${encodeURIComponent(item.serialNumber)}`"
            class="font-weight-semibold text-primary"
          >
            {{ item.serialNumber }}
          </RouterLink>
        </template>

        <template #item.itemId="{ item }">
          <div>
            <div class="font-weight-medium">
              {{ item.itemId?.name }}
            </div>
            <div class="text-caption text-disabled">
              {{ item.itemId?.sku }}
            </div>
          </div>
        </template>

        <template #item.location="{ item }">
          <span v-if="item.currentProjectId">{{ item.currentProjectId.projectNumber }} — {{ item.currentProjectId.name }}</span>
          <span v-else-if="item.warehouseId">{{ item.warehouseId.code }} — {{ item.warehouseId.name }}</span>
          <span v-else>-</span>
        </template>

        <template #item.status="{ item }">
          <VChip
            size="x-small"
            :color="item.status === 'in_stock' ? 'success' : item.status === 'defective' ? 'error' : 'primary'"
            variant="tonal"
            class="text-uppercase"
          >
            {{ item.status }}
          </VChip>
        </template>

        <template #item.warrantyEndDate="{ item }">
          <span>{{ formatDate(item.warrantyEndDate) }}</span>
        </template>

        <template #item.actions="{ item }">
          <VBtn
            icon
            size="small"
            variant="text"
            :to="`/inventory/serials/${encodeURIComponent(item.serialNumber)}`"
          >
            <VIcon icon="tabler-timeline" />
          </VBtn>
        </template>
      </VDataTableServer>
    </VCard>

    <VSnackbar
      v-model="snackbar.show"
      :color="snackbar.color"
      location="top end"
    >
      {{ snackbar.text }}
    </VSnackbar>
  </section>
</template>
