<script setup>
import { useAuthStore } from '@/stores/auth'
import { useInventoryStore } from '@/stores/inventory'
import inventoryService from '@/services/inventory.service'
import SerialScannerInput from '@/components/SerialScannerInput.vue'
import { formatCurrency, formatDate, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'inventory:po:read',
  },
})

const route = useRoute()
const authStore = useAuthStore()
const inventoryStore = useInventoryStore()

const submitting = ref(false)
const rejectDialog = ref(false)
const rejectNote = ref('')

const grnDialog = ref(false)
const grnForm = ref({ supplierInvoiceNumber: '', notes: '', items: [] })
const lastGrnSerials = ref([])

const snackbar = ref({ show: false, color: 'success', text: '' })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const po = computed(() => inventoryStore.selectedPo)
const canReadCost = computed(() => authStore.can('inventory:cost:read'))

const loadDetail = async () => {
  try {
    await inventoryStore.fetchPoById(route.params.id)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat detail PO'), 'error')
  }
}

const handleSubmitPo = async () => {
  submitting.value = true
  try {
    await inventoryService.submitPurchaseOrder(route.params.id)
    showToast('PO diajukan ke Director untuk persetujuan')
    await loadDetail()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengajukan PO'), 'error')
  } finally {
    submitting.value = false
  }
}

const handleApprove = async () => {
  submitting.value = true
  try {
    await inventoryService.approvePurchaseOrder(route.params.id, { note: 'Disetujui' })
    showToast('PO berhasil disetujui')
    await loadDetail()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyetujui PO'), 'error')
  } finally {
    submitting.value = false
  }
}

const handleReject = async () => {
  submitting.value = true
  try {
    await inventoryService.rejectPurchaseOrder(route.params.id, { note: rejectNote.value })
    rejectDialog.value = false
    rejectNote.value = ''
    showToast('PO ditolak')
    await loadDetail()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menolak PO'), 'error')
  } finally {
    submitting.value = false
  }
}

const downloadPdf = async () => {
  try {
    const res = await inventoryService.downloadPoPdf(route.params.id)
    const blob = new Blob([res.data], { type: 'application/pdf' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${po.value.poNumber.replace(/\//g, '-')}.pdf`
    link.click()
    window.URL.revokeObjectURL(url)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengunduh PDF PO'), 'error')
  }
}

const openGrnDialog = () => {
  grnForm.value = {
    supplierInvoiceNumber: '',
    notes: '',
    items: (po.value?.items || [])
      .filter(i => i.qtyOrdered > i.qtyReceived)
      .map(i => ({
        itemId: i.itemId._id,
        sku: i.itemId.sku || '',
        name: `${i.itemId.sku} — ${i.itemId.name}`,
        itemType: i.itemId.itemType,
        remaining: i.qtyOrdered - i.qtyReceived,
        qty: i.qtyOrdered - i.qtyReceived,
        defectiveQty: 0,
        serialNumbers: [],
        defectiveSerialNumbers: [],
      })),
  }
  grnDialog.value = true
}

const submitGrn = async () => {
  submitting.value = true
  try {
    const itemsPayload = grnForm.value.items
      .filter(i => Number(i.qty) > 0 || Number(i.defectiveQty) > 0)
      .map(i => ({
        itemId: i.itemId,
        qty: Number(i.qty) || 0,
        defectiveQty: Number(i.defectiveQty) || 0,
        serialNumbers: i.serialNumbers || [],
        defectiveSerialNumbers: i.defectiveSerialNumbers || [],
      }))

    const res = await inventoryService.processGrn({
      purchaseOrderId: po.value._id,
      supplierInvoiceNumber: grnForm.value.supplierInvoiceNumber,
      notes: grnForm.value.notes,
      items: itemsPayload,
    })

    const collectedSns = (res.data.items || []).flatMap(i => i.serialNumbers || [])
    lastGrnSerials.value = collectedSns
    grnDialog.value = false
    showToast(`GRN ${res.data.movementNumber} berhasil diproses!`)
    await loadDetail()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memproses GRN'), 'error')
  } finally {
    submitting.value = false
  }
}

const printLastGrnLabels = async (format = 'a4_grid') => {
  if (!lastGrnSerials.value.length)
    return
  try {
    const res = await inventoryService.downloadBatchLabelsPdf(lastGrnSerials.value, format)
    const blob = new Blob([res.data], { type: 'application/pdf' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `qr-batch-${po.value.poNumber.replace(/\//g, '-')}.pdf`
    link.click()
    window.URL.revokeObjectURL(url)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mencetak label QR batch'), 'error')
  }
}

onMounted(async () => {
  await loadDetail()
  if (
    route.query.openGrn === '1'
    && po.value
    && ['approved', 'partially_received'].includes(po.value.status)
    && authStore.can('inventory:movement:create')
  ) {
    openGrnDialog()
  }
})
</script>

<template>
  <section>
    <div class="d-flex flex-wrap justify-space-between align-center gap-3 mb-4">
      <VBtn
        variant="tonal"
        prepend-icon="tabler-arrow-left"
        to="/inventory/purchase-orders"
      >
        Kembali ke Daftar PO
      </VBtn>

      <div
        v-if="po"
        class="d-flex flex-wrap gap-2"
      >
        <VBtn
          v-if="['draft', 'rejected'].includes(po.status) && authStore.can('inventory:po:update')"
          variant="tonal"
          prepend-icon="tabler-edit"
          :to="`/inventory/purchase-orders/create?editId=${po._id}`"
        >
          Edit Draft
        </VBtn>
        <VBtn
          v-if="['draft', 'rejected'].includes(po.status) && authStore.can('inventory:po:update')"
          color="warning"
          prepend-icon="tabler-send"
          :loading="submitting"
          @click="handleSubmitPo"
        >
          Ajukan Approval
        </VBtn>
        <VBtn
          v-if="po.status === 'pending_approval' && authStore.can('inventory:po:approve')"
          color="success"
          prepend-icon="tabler-check"
          :loading="submitting"
          @click="handleApprove"
        >
          Approve
        </VBtn>
        <VBtn
          v-if="po.status === 'pending_approval' && authStore.can('inventory:po:approve')"
          color="error"
          variant="tonal"
          prepend-icon="tabler-x"
          @click="rejectDialog = true"
        >
          Reject
        </VBtn>
        <VBtn
          v-if="['approved', 'partially_received', 'received'].includes(po.status) && authStore.can('inventory:po:export')"
          color="secondary"
          prepend-icon="tabler-file-type-pdf"
          @click="downloadPdf"
        >
          Download PDF PO
        </VBtn>
        <VBtn
          v-if="['approved', 'partially_received'].includes(po.status) && authStore.can('inventory:movement:create')"
          color="primary"
          prepend-icon="tabler-package-import"
          @click="openGrnDialog"
        >
          Proses GRN (Terima Barang)
        </VBtn>
      </div>
    </div>

    <VAlert
      v-if="lastGrnSerials.length"
      type="success"
      variant="tonal"
      class="mb-4"
    >
      <div class="d-flex flex-wrap justify-space-between align-center gap-2">
        <span>GRN selesai dengan <strong>{{ lastGrnSerials.length }}</strong> unit bernomor seri!</span>
        <div class="d-flex gap-2">
          <VBtn
            size="small"
            color="primary"
            prepend-icon="tabler-qrcode"
            @click="printLastGrnLabels('a4_grid')"
          >
            Cetak Label QR Batch (A4)
          </VBtn>
          <VBtn
            size="small"
            variant="tonal"
            prepend-icon="tabler-printer"
            @click="printLastGrnLabels('thermal_50x30')"
          >
            Thermal 50x30
          </VBtn>
        </div>
      </div>
    </VAlert>

    <VCard v-if="po">
      <VCardText>
        <div class="d-flex justify-space-between align-start flex-wrap gap-3 mb-4">
          <div>
            <h4 class="text-h4">
              {{ po.poNumber }}
            </h4>
            <div class="text-body-2 text-medium-emphasis">
              Supplier: <strong>{{ po.supplierId?.name }}</strong> • Gudang: {{ po.warehouseId?.code }} — {{ po.warehouseId?.name }}
            </div>
            <div class="text-caption text-disabled">
              Tanggal PO: {{ formatDate(po.orderDate) }} • Est. Tiba: {{ formatDate(po.expectedDate) }}
            </div>
          </div>
          <VChip
            color="primary"
            class="text-uppercase"
          >
            {{ po.status }}
          </VChip>
        </div>

        <VTable class="mb-4">
          <thead>
            <tr>
              <th>SKU &amp; Barang</th>
              <th class="text-end">
                Qty Order
              </th>
              <th class="text-end">
                Qty Diterima
              </th>
              <th
                v-if="canReadCost"
                class="text-end"
              >
                Harga Beli
              </th>
              <th
                v-if="canReadCost"
                class="text-end"
              >
                Subtotal
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="item in po.items"
              :key="item._id"
            >
              <td>
                <div class="font-weight-medium">
                  {{ item.itemId?.name }}
                </div>
                <div class="text-caption text-disabled">
                  {{ item.itemId?.sku }} ({{ item.itemId?.itemType }})
                </div>
              </td>
              <td class="text-end">
                {{ item.qtyOrdered }} {{ item.itemId?.unit }}
              </td>
              <td class="text-end">
                <VChip
                  size="x-small"
                  :color="item.qtyReceived >= item.qtyOrdered ? 'success' : 'warning'"
                >
                  {{ item.qtyReceived }} {{ item.itemId?.unit }}
                </VChip>
              </td>
              <td
                v-if="canReadCost"
                class="text-end"
              >
                {{ formatCurrency(item.unitCost) }}
              </td>
              <td
                v-if="canReadCost"
                class="text-end font-weight-medium"
              >
                {{ formatCurrency(item.lineTotal) }}
              </td>
            </tr>
          </tbody>
        </VTable>

        <div
          v-if="canReadCost"
          class="d-flex justify-end"
        >
          <div style="min-width: 260px;">
            <div class="d-flex justify-space-between mb-1">
              <span>Subtotal:</span><span>{{ formatCurrency(po.subtotal) }}</span>
            </div>
            <div class="d-flex justify-space-between mb-2">
              <span>PPN ({{ po.taxPercent }}%):</span><span>{{ formatCurrency(po.taxAmount) }}</span>
            </div>
            <VDivider class="mb-2" />
            <div class="d-flex justify-space-between text-h6 text-primary">
              <span>Grand Total:</span><span>{{ formatCurrency(po.grandTotal) }}</span>
            </div>
          </div>
        </div>
      </VCardText>
    </VCard>

    <!-- Dialog Reject PO -->
    <VDialog
      v-model="rejectDialog"
      max-width="460"
    >
      <VCard title="Tolak Purchase Order">
        <VCardText>
          <AppTextarea
            v-model="rejectNote"
            label="Alasan Penolakan (Wajib)"
            rows="3"
          />
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="rejectDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            color="error"
            :loading="submitting"
            @click="handleReject"
          >
            Tolak PO
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Proses GRN -->
    <VDialog
      v-model="grnDialog"
      max-width="700"
      scrollable
    >
      <VCard title="Proses Penerimaan Barang (GRN)">
        <VCardText
          class="d-flex flex-column gap-4"
          style="max-height: 75vh;"
        >
          <VRow>
            <VCol
              cols="12"
              sm="6"
            >
              <AppTextField
                v-model="grnForm.supplierInvoiceNumber"
                label="No. Invoice / Surat Jalan Supplier (Opsional)"
              />
            </VCol>
            <VCol
              cols="12"
              sm="6"
            >
              <AppTextField
                v-model="grnForm.notes"
                label="Catatan Penerimaan"
              />
            </VCol>
          </VRow>

          <VCard
            v-for="row in grnForm.items"
            :key="row.itemId"
            variant="outlined"
            class="pa-3"
          >
            <div class="d-flex justify-space-between align-center mb-2">
              <strong>{{ row.name }}</strong>
              <VChip size="x-small">
                Sisa PO: {{ row.remaining }} • {{ row.itemType }}
              </VChip>
            </div>
            <VRow dense class="mb-2">
              <VCol cols="6">
                <AppTextField
                  v-model.number="row.qty"
                  label="Qty Kondisi Bagus"
                  type="number"
                  min="0"
                  :max="row.remaining"
                />
              </VCol>
              <VCol cols="6">
                <AppTextField
                  v-model.number="row.defectiveQty"
                  label="Qty Rusak / Reject QC"
                  type="number"
                  min="0"
                  :max="row.remaining"
                />
              </VCol>
            </VRow>
            <SerialScannerInput
              v-if="row.itemType === 'serialized' && Number(row.qty) > 0"
              v-model="row.serialNumbers"
              :expected-qty="Number(row.qty) || 0"
              :sku="row.sku"
              allow-auto-generate
              label="Serial Number (Kondisi Bagus)"
              class="mb-2"
            />
            <SerialScannerInput
              v-if="row.itemType === 'serialized' && Number(row.defectiveQty) > 0"
              v-model="row.defectiveSerialNumbers"
              :expected-qty="Number(row.defectiveQty) || 0"
              :sku="`${row.sku}DOA`"
              allow-auto-generate
              label="Serial Number (Rusak / DOA)"
            />
          </VCard>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="grnDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            color="primary"
            :loading="submitting"
            @click="submitGrn"
          >
            Simpan GRN &amp; Update Stok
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
