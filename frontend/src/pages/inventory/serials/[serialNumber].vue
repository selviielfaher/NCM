<script setup>
import { useAuthStore } from '@/stores/auth'
import { useInventoryStore } from '@/stores/inventory'
import inventoryService from '@/services/inventory.service'
import SerialScannerInput from '@/components/SerialScannerInput.vue'
import { formatDate, formatDateTime, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'inventory:serial:read',
  },
})

const route = useRoute()
const authStore = useAuthStore()
const inventoryStore = useInventoryStore()

const rmaDialog = ref(false)
const replacementSnList = ref([])
const rmaNotes = ref('')
const submitting = ref(false)
const snackbar = ref({ show: false, color: 'success', text: '' })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const serial = computed(() => inventoryStore.selectedSerial)

const loadHistory = async () => {
  try {
    await inventoryStore.fetchSerialHistory(String(route.params.serialNumber))
  } catch (err) {
    showToast(getErrorMessage(err, 'Serial Number tidak ditemukan'), 'error')
  }
}

watch(() => route.params.serialNumber, loadHistory)

const printLabel = async (format = 'a4_grid') => {
  try {
    const res = await inventoryService.downloadSingleLabelPdf(serial.value.serialNumber, format)
    const blob = new Blob([res.data], { type: 'application/pdf' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `label-${serial.value.serialNumber}.pdf`
    link.click()
    window.URL.revokeObjectURL(url)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mencetak label QR'), 'error')
  }
}

const submitRma = async () => {
  const sn = replacementSnList.value?.[0]
  if (!sn) {
    showToast('Serial Number unit pengganti wajib diisi / di-scan', 'error')
    return
  }
  submitting.value = true
  try {
    await inventoryService.replaceSerial(serial.value._id, {
      replacementSerialNumber: sn,
      notes: rmaNotes.value,
    })
    rmaDialog.value = false
    replacementSnList.value = []
    rmaNotes.value = ''
    showToast('Penggantian unit (RMA) berhasil diproses')
    await loadHistory()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memproses penggantian RMA'), 'error')
  } finally {
    submitting.value = false
  }
}

onMounted(loadHistory)
</script>

<template>
  <section>
    <div class="d-flex flex-wrap justify-space-between align-center gap-3 mb-4">
      <VBtn
        variant="tonal"
        prepend-icon="tabler-arrow-left"
        to="/inventory/serials"
      >
        Kembali ke Daftar Serial
      </VBtn>

      <div
        v-if="serial"
        class="d-flex flex-wrap gap-2"
      >
        <VBtn
          v-if="authStore.can('inventory:serial:export')"
          variant="tonal"
          prepend-icon="tabler-qrcode"
          @click="printLabel('a4_grid')"
        >
          Cetak Label QR (A4)
        </VBtn>
        <VBtn
          v-if="authStore.can('inventory:serial:export')"
          variant="tonal"
          prepend-icon="tabler-printer"
          @click="printLabel('thermal_50x30')"
        >
          Thermal 50x30
        </VBtn>
        <VBtn
          v-if="['defective', 'rma_in_progress', 'issued_to_project'].includes(serial.status) && authStore.can('inventory:rma:create')"
          color="warning"
          prepend-icon="tabler-replace"
          @click="rmaDialog = true"
        >
          Ganti Unit Baru (RMA)
        </VBtn>
      </div>
    </div>

    <VProgressLinear
      v-if="inventoryStore.loading"
      indeterminate
      color="primary"
      class="mb-4"
    />

    <VRow v-if="serial">
      <VCol
        cols="12"
        md="4"
      >
        <VCard>
          <VCardText>
            <div class="d-flex justify-space-between align-center mb-2">
              <code class="text-h6 text-primary">{{ serial.serialNumber }}</code>
              <VChip
                size="small"
                color="primary"
                class="text-uppercase"
              >
                {{ serial.status }}
              </VChip>
            </div>
            <h5 class="text-h5 mb-1">
              {{ serial.itemId?.name }}
            </h5>
            <p class="text-caption text-medium-emphasis mb-4">
              SKU: {{ serial.itemId?.sku }} • {{ [serial.itemId?.brand, serial.itemId?.model].filter(Boolean).join(' ') }}
            </p>

            <VDivider class="mb-4" />

            <div class="d-flex flex-column gap-2 text-body-2">
              <div><strong>Gudang:</strong> {{ serial.warehouseId ? `${serial.warehouseId.code} — ${serial.warehouseId.name}` : '-' }}</div>
              <div>
                <strong>Proyek Saat Ini:</strong>
                <RouterLink
                  v-if="serial.currentProjectId"
                  :to="`/project/projects/${serial.currentProjectId._id}`"
                  class="text-primary ms-1"
                >
                  {{ serial.currentProjectId.projectNumber }} — {{ serial.currentProjectId.name }}
                </RouterLink>
                <span
                  v-else
                  class="ms-1"
                >-</span>
              </div>
              <div><strong>Asal PO:</strong> {{ serial.purchaseOrderId?.poNumber || '-' }}</div>
              <div><strong>Garansi Sampai:</strong> {{ formatDate(serial.warrantyEndDate) }}</div>
              <div v-if="serial.replacesSerialId">
                <strong>Menggantikan SN:</strong>
                <RouterLink
                  :to="`/inventory/serials/${encodeURIComponent(serial.replacesSerialId.serialNumber)}`"
                  class="text-primary ms-1"
                >
                  {{ serial.replacesSerialId.serialNumber }}
                </RouterLink>
              </div>
              <div v-if="serial.replacedBySerialId">
                <strong>Digantikan Oleh SN:</strong>
                <RouterLink
                  :to="`/inventory/serials/${encodeURIComponent(serial.replacedBySerialId.serialNumber)}`"
                  class="text-primary ms-1"
                >
                  {{ serial.replacedBySerialId.serialNumber }}
                </RouterLink>
              </div>
            </div>
          </VCardText>
        </VCard>
      </VCol>

      <VCol
        cols="12"
        md="8"
      >
        <VCard title="Timeline Riwayat Lengkap Unit">
          <VCardText>
            <VTimeline
              side="end"
              density="compact"
            >
              <VTimelineItem
                v-for="ev in [...(serial.history || [])].reverse()"
                :key="ev._id"
                dot-color="primary"
                size="small"
              >
                <div class="d-flex justify-space-between align-center flex-wrap gap-2 mb-1">
                  <VChip
                    size="x-small"
                    color="primary"
                    variant="tonal"
                    class="text-uppercase"
                  >
                    {{ ev.eventType }}
                  </VChip>
                  <span class="text-caption text-disabled">{{ formatDateTime(ev.eventDate) }}</span>
                </div>
                <div class="font-weight-medium text-body-2">
                  Ref: {{ ev.referenceNumber || '-' }}
                </div>
                <p class="text-body-2 text-medium-emphasis mb-1">
                  {{ ev.notes || '-' }}
                </p>
                <div class="text-caption text-disabled">
                  Oleh: {{ ev.performedBy?.name || '-' }}
                  <span v-if="ev.projectId"> • Proyek: {{ ev.projectId.projectNumber }}</span>
                </div>
              </VTimelineItem>
            </VTimeline>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <!-- Dialog RMA Replace -->
    <VDialog
      v-model="rmaDialog"
      max-width="480"
    >
      <VCard title="Ganti Unit Baru (RMA Replacement)">
        <VCardText class="d-flex flex-column gap-3">
          <p class="text-body-2 mb-0">
            Masukkan Serial Number unit pengganti (berstatus <strong>in_stock</strong> untuk SKU yang sama):
          </p>
          <SerialScannerInput
            v-model="replacementSnList"
            single-mode
            label="Scan / Input Serial Number Unit Pengganti"
            placeholder="Scan QR / Barcode unit pengganti..."
          />
          <AppTextarea
            v-model="rmaNotes"
            label="Catatan Penggantian RMA"
            rows="2"
          />
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="rmaDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            color="warning"
            :loading="submitting"
            @click="submitRma"
          >
            Proses Penggantian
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
