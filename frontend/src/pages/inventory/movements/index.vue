<script setup>
import { useAuthStore } from '@/stores/auth'
import { useInventoryStore } from '@/stores/inventory'
import { useProjectStore } from '@/stores/project'
import coreService from '@/services/core.service'
import inventoryService from '@/services/inventory.service'
import SerialScannerInput from '@/components/SerialScannerInput.vue'
import { API_BASE_URL } from '@/utils/api'
import { formatDateTime, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'inventory:movement:read',
  },
})

const router = useRouter()
const authStore = useAuthStore()
const inventoryStore = useInventoryStore()
const projectStore = useProjectStore()

const selectedType = ref(null)
const searchQuery = ref('')
const page = ref(1)
const itemsPerPage = ref(20)

const returnDialog = ref(false)
const grnShortcutDialog = ref(false)
const pendingGrnPos = ref([])
const loadingPendingPos = ref(false)
const submitting = ref(false)
const returnForm = ref({
  warehouseId: null,
  projectId: null,
  boqId: null,
  condition: 'defective',
  itemId: null,
  qty: 1,
  serialNumbers: [],
  notes: '',
})

const snackbar = ref({ show: false, color: 'success', text: '' })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const MOVEMENT_TYPES = [
  { title: 'GRN Masuk (PO)', value: 'in_po' },
  { title: 'Stock Out Proyek', value: 'out_project' },
  { title: 'Stock Out Non-Proyek', value: 'out_non_project' },
  { title: 'Retur Kondisi Baik', value: 'return_project_good' },
  { title: 'Retur Rusak / DOA', value: 'return_project_defective' },
  { title: 'Transfer Antar Gudang', value: 'transfer' },
  { title: 'Stock Adjustment / Opname', value: 'adjustment' },
]

const TYPE_META = {
  in_po: { label: 'GRN Masuk', color: 'success', icon: 'tabler-package-import' },
  out_project: { label: 'Stock Out Proyek', color: 'primary', icon: 'tabler-package-export' },
  out_non_project: { label: 'Stock Out Non-Proyek', color: 'warning', icon: 'tabler-package-export' },
  return_project_good: { label: 'Retur Baik', color: 'info', icon: 'tabler-arrow-back-up' },
  return_project_defective: { label: 'Retur Rusak', color: 'error', icon: 'tabler-alert-triangle' },
  transfer: { label: 'Transfer', color: 'warning', icon: 'tabler-arrows-left-right' },
  adjustment: { label: 'Adjustment', color: 'secondary', icon: 'tabler-adjustments' },
}

const getTypeMeta = type => TYPE_META[type] || { label: type, color: 'secondary', icon: 'tabler-box' }

const headers = [
  { title: 'No. Dokumen', key: 'movementNumber', sortable: false },
  { title: 'Tipe', key: 'movementType', sortable: false },
  { title: 'Gudang', key: 'warehouseId', sortable: false },
  { title: 'Referensi / Catatan', key: 'ref', sortable: false },
  { title: 'Item', key: 'items', sortable: false },
  { title: 'DO Bertanda Tangan', key: 'signedDo', sortable: false },
  { title: 'Tanggal', key: 'movementDate', sortable: false },
]

const filteredMovements = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const list = inventoryStore.movements || []
  if (!q)
    return list
  return list.filter(m =>
    m.movementNumber?.toLowerCase().includes(q)
    || m.projectId?.projectNumber?.toLowerCase().includes(q)
    || m.projectId?.name?.toLowerCase().includes(q)
    || m.purchaseOrderId?.poNumber?.toLowerCase().includes(q)
    || m.notes?.toLowerCase().includes(q),
  )
})

const kpiStats = computed(() => {
  const list = inventoryStore.movements || []
  return [
    {
      title: 'Total Pergerakan',
      value: inventoryStore.movementsMeta.total || list.length,
      icon: 'tabler-arrows-exchange',
      color: 'primary',
    },
    {
      title: 'GRN Masuk (PO)',
      value: list.filter(m => m.movementType === 'in_po').length,
      icon: 'tabler-package-import',
      color: 'success',
    },
    {
      title: 'Stock Out (DO)',
      value: list.filter(m => ['out_project', 'out_non_project'].includes(m.movementType)).length,
      icon: 'tabler-package-export',
      color: 'info',
    },
    {
      title: 'Retur & Opname',
      value: list.filter(m => ['return_project_good', 'return_project_defective', 'adjustment'].includes(m.movementType)).length,
      icon: 'tabler-clipboard-check',
      color: 'warning',
    },
  ]
})

const loadMovements = async () => {
  try {
    await inventoryStore.fetchMovements({
      page: page.value,
      limit: itemsPerPage.value,
      movementType: selectedType.value || undefined,
    })
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat riwayat pergerakan stok'), 'error')
  }
}

watch(selectedType, () => {
  page.value = 1
  loadMovements()
})

watch(() => returnForm.value.projectId, async projectId => {
  returnForm.value.boqId = null
  if (projectId)
    await projectStore.fetchBoq(projectId).catch(() => {})
})

const openReturnDialog = async () => {
  returnDialog.value = true
  await Promise.allSettled([
    inventoryStore.fetchWarehouses(),
    inventoryStore.fetchItems({ limit: 100 }),
    projectStore.fetchProjects({ limit: 100 }),
  ])
}

const submitReturn = async () => {
  submitting.value = true
  try {
    await inventoryService.processReturn({
      warehouseId: returnForm.value.warehouseId,
      projectId: returnForm.value.projectId,
      condition: returnForm.value.condition,
      notes: returnForm.value.notes,
      items: [{
        itemId: returnForm.value.itemId,
        boqId: returnForm.value.boqId || null,
        qty: Number(returnForm.value.qty),
        serialNumbers: returnForm.value.serialNumbers || [],
      }],
    })
    returnDialog.value = false
    showToast('Retur barang dari proyek berhasil diproses')
    await loadMovements()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memproses retur'), 'error')
  } finally {
    submitting.value = false
  }
}

const doDialog = ref(false)
const uploadingDo = ref(false)
const selectedMovement = ref(null)
const doForm = ref({
  signedDeliveryOrderUrl: '',
  receivedBy: '',
  deliveredAt: new Date().toISOString().slice(0, 10),
})

const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '')
const resolveFileUrl = url => (url && !url.startsWith('http') ? `${backendOrigin}${url}` : url)

const openDoDialog = movement => {
  selectedMovement.value = movement
  doForm.value = {
    signedDeliveryOrderUrl: movement.signedDeliveryOrderUrl || '',
    receivedBy: movement.receivedBy || '',
    deliveredAt: movement.deliveredAt ? new Date(movement.deliveredAt).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
  }
  doDialog.value = true
}

const handleDoUpload = async event => {
  const file = event.target?.files?.[0]
  if (!file) return
  uploadingDo.value = true
  try {
    const res = await coreService.uploadFile(file, 'inventory')
    doForm.value.signedDeliveryOrderUrl = res.data?.url || ''
    showToast('File DO berhasil diunggah')
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengunggah file DO'), 'error')
  } finally {
    uploadingDo.value = false
  }
}

const submitSignedDo = async () => {
  if (!doForm.value.signedDeliveryOrderUrl) {
    showToast('Upload file scan/foto DO terlebih dahulu', 'error')
    return
  }
  submitting.value = true
  try {
    await inventoryService.uploadSignedDeliveryOrder(selectedMovement.value._id, doForm.value)
    doDialog.value = false
    showToast('DO bertanda tangan berhasil disimpan')
    await loadMovements()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan DO bertanda tangan'), 'error')
  } finally {
    submitting.value = false
  }
}

const openGrnShortcutDialog = async () => {
  grnShortcutDialog.value = true
  loadingPendingPos.value = true
  try {
    const res = await inventoryService.getPurchaseOrders({ limit: 100 })
    pendingGrnPos.value = (res.data || []).filter(po => ['approved', 'partially_received'].includes(po.status))
  } catch {
    pendingGrnPos.value = []
  } finally {
    loadingPendingPos.value = false
  }
}

const goToPoGrn = poId => {
  grnShortcutDialog.value = false
  router.push(`/inventory/purchase-orders/${poId}?openGrn=1`)
}

onMounted(loadMovements)
</script>

<template>
  <section>
    <!-- KPI Summary Cards (Vuexy Pattern) -->
    <VRow class="mb-5">
      <VCol
        v-for="stat in kpiStats"
        :key="stat.title"
        cols="12"
        sm="6"
        lg="3"
      >
        <VCard>
          <VCardText class="d-flex align-center justify-space-between">
            <div>
              <div class="text-body-2 text-medium-emphasis">
                {{ stat.title }}
              </div>
              <div class="text-h4 font-weight-bold mt-1">
                {{ stat.value }}
              </div>
            </div>
            <VAvatar
              :color="stat.color"
              variant="tonal"
              rounded
              size="44"
            >
              <VIcon
                :icon="stat.icon"
                size="24"
              />
            </VAvatar>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <!-- Main DataTable Card -->
    <VCard>
      <VCardText class="d-flex flex-wrap justify-space-between align-center gap-4">
        <div>
          <h4 class="text-h5 font-weight-semibold">
            Riwayat Pergerakan Stok
          </h4>
          <p class="text-body-2 text-medium-emphasis mb-0">
            Catatan GRN, Pengeluaran Proyek (DO), Retur, Transfer Gudang, Adjustment &amp; Stock Opname.
          </p>
        </div>

        <div class="d-flex flex-wrap gap-2">
          <VBtn
            v-if="authStore.can('inventory:movement:create')"
            color="success"
            variant="tonal"
            prepend-icon="tabler-package-import"
            @click="openGrnShortcutDialog"
          >
            Terima Barang (GRN)
          </VBtn>

          <VBtn
            v-if="authStore.can('inventory:movement:create')"
            color="primary"
            prepend-icon="tabler-package-export"
            to="/inventory/movements/stock-out"
          >
            Stock Out / DO
          </VBtn>

          <VMenu v-if="authStore.can('inventory:movement:create') || authStore.can('inventory:movement:adjust')">
            <template #activator="{ props }">
              <VBtn
                v-bind="props"
                variant="tonal"
                color="secondary"
                prepend-icon="tabler-tools"
                append-icon="tabler-chevron-down"
              >
                Operasi Gudang
              </VBtn>
            </template>
            <VList density="compact">
              <VListItem
                v-if="authStore.can('inventory:movement:create')"
                prepend-icon="tabler-arrow-back-up"
                title="Retur dari Proyek"
                @click="openReturnDialog"
              />
              <VListItem
                v-if="authStore.can('inventory:movement:create')"
                prepend-icon="tabler-arrows-left-right"
                title="Transfer Antar Gudang"
                to="/inventory/movements/transfer"
              />
              <VListItem
                v-if="authStore.can('inventory:movement:adjust')"
                prepend-icon="tabler-adjustments"
                title="Adjustment / Stok Awal Non-PO"
                to="/inventory/movements/adjustment"
              />
              <VListItem
                v-if="authStore.can('inventory:movement:adjust')"
                prepend-icon="tabler-clipboard-check"
                title="Lembar Stock Opname Massal"
                to="/inventory/movements/opname"
              />
            </VList>
          </VMenu>
        </div>
      </VCardText>

      <VDivider />

      <VCardText>
        <VRow align="end">
          <VCol
            cols="12"
            sm="6"
            md="4"
          >
            <AppTextField
              v-model="searchQuery"
              label="Cari Transaksi"
              placeholder="No. Dokumen, proyek, PO, atau catatan..."
              prepend-inner-icon="tabler-search"
              clearable
            />
          </VCol>
          <VCol
            cols="12"
            sm="6"
            md="4"
          >
            <AppSelect
              v-model="selectedType"
              label="Tipe Pergerakan"
              :items="MOVEMENT_TYPES"
              placeholder="Semua Tipe"
              clearable
            />
          </VCol>
        </VRow>
      </VCardText>

      <VDataTableServer
        v-model:items-per-page="itemsPerPage"
        v-model:page="page"
        :headers="headers"
        :items="filteredMovements"
        :items-length="inventoryStore.movementsMeta.total"
        :loading="inventoryStore.loading"
        class="text-no-wrap"
        @update:options="loadMovements"
      >
        <template #item.movementNumber="{ item }">
          <span class="font-weight-semibold text-primary">
            {{ item.movementNumber }}
          </span>
        </template>

        <template #item.movementType="{ item }">
          <VChip
            size="small"
            :color="getTypeMeta(item.movementType).color"
            variant="tonal"
            :prepend-icon="getTypeMeta(item.movementType).icon"
          >
            {{ getTypeMeta(item.movementType).label }}
          </VChip>
        </template>

        <template #item.warehouseId="{ item }">
          <div class="font-weight-medium">
            {{ item.warehouseId?.code || '-' }}
            <span v-if="item.toWarehouseId" class="text-primary">
              → {{ item.toWarehouseId.code }}
            </span>
          </div>
        </template>

        <template #item.ref="{ item }">
          <div v-if="item.projectId">
            <span class="font-weight-medium">{{ item.projectId.projectNumber }}</span>
            <div class="text-caption text-medium-emphasis">
              {{ item.projectId.name }}
            </div>
          </div>
          <div v-else-if="item.purchaseOrderId">
            <span class="font-weight-medium">{{ item.purchaseOrderId.poNumber }}</span>
            <div v-if="item.supplierInvoiceNumber" class="text-caption text-medium-emphasis">
              SJ/Inv: {{ item.supplierInvoiceNumber }}
            </div>
          </div>
          <div v-else-if="item.movementType === 'out_non_project'">
            <span class="font-weight-medium">{{ item.recipientName || 'Non-Proyek' }}</span>
            <div class="text-caption text-medium-emphasis">
              {{ item.notes || '-' }}
            </div>
          </div>
          <span v-else class="text-body-2">{{ item.notes || '-' }}</span>
        </template>

        <template #item.items="{ item }">
          <div class="d-flex flex-wrap gap-1">
            <VChip
              v-for="i in item.items || []"
              :key="i._id"
              size="x-small"
              variant="outlined"
            >
              {{ i.itemId?.sku }} × {{ i.qty }}
            </VChip>
          </div>
        </template>

        <template #item.signedDo="{ item }">
          <template v-if="['out_project', 'out_non_project'].includes(item.movementType)">
            <div class="d-flex align-center gap-1">
              <VBtn
                v-if="item.signedDeliveryOrderUrl"
                size="x-small"
                color="success"
                variant="tonal"
                prepend-icon="tabler-file-check"
                :href="resolveFileUrl(item.signedDeliveryOrderUrl)"
                target="_blank"
              >
                Lihat DO
              </VBtn>
              <VBtn
                v-if="authStore.can('inventory:movement:create')"
                size="x-small"
                :color="item.signedDeliveryOrderUrl ? 'secondary' : 'warning'"
                variant="tonal"
                prepend-icon="tabler-upload"
                @click="openDoDialog(item)"
              >
                {{ item.signedDeliveryOrderUrl ? 'Ganti' : 'Upload DO' }}
              </VBtn>
            </div>
            <div v-if="item.receivedBy" class="text-caption text-medium-emphasis mt-1">
              Diterima: {{ item.receivedBy }}
            </div>
          </template>
          <span v-else class="text-caption text-medium-emphasis">-</span>
        </template>

        <template #item.movementDate="{ item }">
          <span class="text-body-2">{{ formatDateTime(item.movementDate) }}</span>
        </template>
      </VDataTableServer>
    </VCard>

    <!-- Dialog Shortcut Terima Barang (GRN) -->
    <VDialog
      v-model="grnShortcutDialog"
      max-width="560"
    >
      <VCard title="Terima Barang dari Purchase Order (GRN)">
        <VCardText>
          <VProgressLinear v-if="loadingPendingPos" indeterminate color="success" class="mb-3" />
          <div v-else-if="!pendingGrnPos.length" class="text-body-2 text-medium-emphasis py-4 text-center">
            Tidak ada Purchase Order berstatus <strong>Approved</strong> atau <strong>Partially Received</strong> yang menunggu penerimaan barang.
          </div>
          <div v-else class="d-flex flex-column gap-2">
            <div
              v-for="po in pendingGrnPos"
              :key="po._id"
              class="d-flex flex-wrap align-center justify-space-between gap-2 pa-3 rounded border"
            >
              <div>
                <div class="font-weight-semibold text-primary">{{ po.poNumber }}</div>
                <div class="text-caption text-medium-emphasis">
                  {{ po.supplierId?.name || '-' }} • Gudang: {{ po.warehouseId?.code || '-' }} • Status: {{ po.status }}
                </div>
              </div>
              <VBtn
                size="small"
                color="success"
                prepend-icon="tabler-package-import"
                @click="goToPoGrn(po._id)"
              >
                Proses GRN
              </VBtn>
            </div>
          </div>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn variant="tonal" color="secondary" @click="grnShortcutDialog = false">Tutup</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Upload DO Bertanda Tangan -->
    <VDialog
      v-model="doDialog"
      max-width="480"
    >
      <VCard title="Upload Delivery Order (DO) Bertanda Tangan">
        <VCardText class="d-flex flex-column gap-3">
          <div class="text-body-2">
            No. Surat Jalan: <strong>{{ selectedMovement?.movementNumber }}</strong>
          </div>
          <AppTextField
            v-model="doForm.receivedBy"
            label="Nama Penerima di Klien"
            placeholder="Contoh: Bpk. Budi (IT Manager)"
          />
          <AppTextField
            v-model="doForm.deliveredAt"
            label="Tanggal Diterima"
            type="date"
          />
          <div>
            <div class="text-caption text-medium-emphasis mb-1">Scan / Foto DO Bertanda Tangan *</div>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              @change="handleDoUpload"
            >
            <div v-if="uploadingDo" class="text-caption text-primary mt-1">Mengunggah file...</div>
            <div v-else-if="doForm.signedDeliveryOrderUrl" class="text-caption text-success mt-1">
              File siap disimpan
            </div>
          </div>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn variant="tonal" color="secondary" @click="doDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="submitting" @click="submitSignedDo">Simpan DO</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Retur dari Proyek -->
    <VDialog
      v-model="returnDialog"
      max-width="560"
    >
      <VCard title="Retur Barang dari Proyek">
        <VCardText class="d-flex flex-column gap-3">
          <AppSelect
            v-model="returnForm.condition"
            :items="[
              { title: 'Kondisi Baik (Kembali ke Stok Tersedia)', value: 'good' },
              { title: 'Rusak / Defective (Masuk Stok Defective / RMA)', value: 'defective' },
            ]"
            label="Kondisi Barang Retur"
          />
          <AppSelect
            v-model="returnForm.projectId"
            :items="projectStore.projects.map(p => ({ title: `${p.projectNumber} — ${p.name}`, value: p._id }))"
            label="Asal Proyek"
          />
          <AppSelect
            v-if="returnForm.condition === 'good' && projectStore.boqItems.length"
            v-model="returnForm.boqId"
            :items="projectStore.boqItems.map(b => ({ title: `${b.itemName} (Issued: ${b.issuedQty})`, value: b._id }))"
            label="Tautkan ke BoQ Proyek (Kurangi Issued Qty)"
            clearable
          />
          <AppSelect
            v-model="returnForm.warehouseId"
            :items="inventoryStore.warehouses.map(w => ({ title: `${w.code} — ${w.name}`, value: w._id }))"
            label="Gudang Penerima Retur"
          />
          <AppAutocomplete
            v-model="returnForm.itemId"
            :items="inventoryStore.items.map(i => ({ title: `${i.sku} — ${i.name}`, value: i._id }))"
            label="Barang"
          />
          <AppTextField
            v-model.number="returnForm.qty"
            label="Qty Retur"
            type="number"
            min="1"
          />
          <SerialScannerInput
            v-model="returnForm.serialNumbers"
            :expected-qty="Number(returnForm.qty) || 0"
            label="Scan QR / Barcode Serial Number (jika serialized)"
          />
          <AppTextField
            v-model="returnForm.notes"
            label="Catatan Retur"
          />
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="returnDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            color="warning"
            :loading="submitting"
            @click="submitReturn"
          >
            Proses Retur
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
