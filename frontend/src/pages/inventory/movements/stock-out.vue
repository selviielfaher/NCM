<script setup>
import { useInventoryStore } from '@/stores/inventory'
import { useProjectStore } from '@/stores/project'
import inventoryService from '@/services/inventory.service'
import SerialScannerInput from '@/components/SerialScannerInput.vue'
import { getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'inventory:movement:create',
  },
})

const router = useRouter()
const inventoryStore = useInventoryStore()
const projectStore = useProjectStore()

const submitting = ref(false)
const snackbar = ref({ show: false, color: 'success', text: '' })

const OUT_MODES = [
  { title: 'Pengeluaran ke Proyek (BoQ)', value: 'project' },
  { title: 'Stock Out Non-Proyek (Internal / Sample / Garansi)', value: 'non_project' },
]

const NON_PROJECT_PURPOSES = [
  { title: 'Pemakaian Internal / Operasional Kantor', value: 'internal' },
  { title: 'Demo / Sample / Promosi Klien', value: 'sample_demo' },
  { title: 'Penggantian Garansi / RMA', value: 'warranty_replacement' },
  { title: 'Penjualan Putus (Direct Sales)', value: 'direct_sale' },
  { title: 'Keperluan Lainnya', value: 'other' },
]

const form = ref({
  outMode: 'project',
  warehouseId: null,
  projectId: null,
  outPurpose: 'internal',
  recipientName: '',
  notes: '',
  items: [{ itemId: null, boqId: null, qty: 1, serialNumbers: [] }],
})

const isProjectMode = computed(() => form.value.outMode === 'project')

watch(() => form.value.outMode, mode => {
  if (mode === 'non_project') {
    form.value.projectId = null
    form.value.items.forEach(r => { r.boqId = null })
  }
})

watch(() => form.value.projectId, async projectId => {
  if (projectId)
    await projectStore.fetchBoq(projectId)
})

const onSelectBoq = (row, boqId) => {
  row.boqId = boqId || null
  const boq = projectStore.boqItems.find(b => b._id === boqId)
  if (!boq)
    return
  if (boq.itemId)
    row.itemId = boq.itemId._id || boq.itemId
  row.qty = Math.max(1, (boq.plannedQty || 1) - (boq.issuedQty || 0))
}

const addRow = () => form.value.items.push({ itemId: null, boqId: null, qty: 1, serialNumbers: [] })
const removeRow = idx => form.value.items.splice(idx, 1)

const submitForm = async () => {
  submitting.value = true
  try {
    const payload = {
      outMode: form.value.outMode,
      warehouseId: form.value.warehouseId,
      projectId: isProjectMode.value ? form.value.projectId : null,
      outPurpose: isProjectMode.value ? null : form.value.outPurpose,
      recipientName: isProjectMode.value ? '' : form.value.recipientName,
      notes: form.value.notes,
      items: form.value.items.map(r => ({
        itemId: r.itemId,
        boqId: isProjectMode.value ? (r.boqId || null) : null,
        qty: Number(r.qty),
        serialNumbers: r.serialNumbers || [],
      })),
    }
    await inventoryService.processStockOut(payload)
    router.push('/inventory/movements')
  } catch (err) {
    snackbar.value = { show: true, color: 'error', text: getErrorMessage(err, 'Gagal memproses Stock Out') }
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  await Promise.allSettled([
    inventoryStore.fetchWarehouses(),
    inventoryStore.fetchItems({ limit: 100 }),
    projectStore.fetchProjects({ limit: 100 }),
  ])
})
</script>

<template>
  <section>
    <div class="mb-4">
      <VBtn
        variant="tonal"
        prepend-icon="tabler-arrow-left"
        to="/inventory/movements"
      >
        Kembali ke Pergerakan Stok
      </VBtn>
    </div>

    <VCard title="Pengeluaran Barang (Stock Out / DO)">
      <VCardText>
        <VRow class="mb-4">
          <VCol
            cols="12"
            md="4"
          >
            <AppSelect
              v-model="form.outMode"
              :items="OUT_MODES"
              label="Jenis Pengeluaran"
            />
          </VCol>
          <VCol
            cols="12"
            md="4"
          >
            <AppSelect
              v-model="form.warehouseId"
              :items="inventoryStore.warehouses.map(w => ({ title: `${w.code} — ${w.name}`, value: w._id }))"
              label="Gudang Asal"
            />
          </VCol>
          <VCol
            v-if="isProjectMode"
            cols="12"
            md="4"
          >
            <AppSelect
              v-model="form.projectId"
              :items="projectStore.projects.map(p => ({ title: `${p.projectNumber} — ${p.name}`, value: p._id }))"
              label="Proyek Tujuan"
            />
          </VCol>
          <VCol
            v-else
            cols="12"
            md="4"
          >
            <AppSelect
              v-model="form.outPurpose"
              :items="NON_PROJECT_PURPOSES"
              label="Keperluan Non-Proyek *"
            />
          </VCol>
          <VCol
            v-if="!isProjectMode"
            cols="12"
            md="6"
          >
            <AppTextField
              v-model="form.recipientName"
              label="Penerima / Divisi / Klien (Opsional)"
              placeholder="Contoh: Divisi IT, PT Maju Jaya (Demo)"
            />
          </VCol>
        </VRow>

        <div class="d-flex justify-space-between align-center mb-3">
          <h6 class="text-h6">
            Daftar Barang Dikeluarkan
          </h6>
          <VBtn
            size="small"
            variant="tonal"
            prepend-icon="tabler-plus"
            @click="addRow"
          >
            Tambah Baris
          </VBtn>
        </div>

        <VCard
          v-for="(row, idx) in form.items"
          :key="idx"
          variant="outlined"
          class="mb-3 pa-3"
        >
          <VRow dense>
            <VCol
              v-if="isProjectMode"
              cols="12"
              md="4"
            >
              <AppSelect
                :model-value="row.boqId"
                :items="projectStore.boqItems.map(b => ({ title: `${b.itemName} (Sisa: ${b.plannedQty - b.issuedQty})`, value: b._id }))"
                label="Tautkan ke BoQ Proyek (Opsional)"
                clearable
                @update:model-value="val => onSelectBoq(row, val)"
              />
            </VCol>
            <VCol
              cols="12"
              :md="isProjectMode ? 5 : 9"
            >
              <AppAutocomplete
                v-model="row.itemId"
                :items="inventoryStore.items.map(i => ({ title: `${i.sku} — ${i.name}`, value: i._id }))"
                label="Item Katalog"
              />
            </VCol>
            <VCol
              cols="10"
              md="2"
            >
              <AppTextField
                v-model.number="row.qty"
                label="Qty"
                type="number"
                min="1"
              />
            </VCol>
            <VCol
              cols="2"
              md="1"
              class="d-flex align-center justify-end"
            >
              <VBtn
                v-if="form.items.length > 1"
                icon
                size="small"
                variant="text"
                color="error"
                @click="removeRow(idx)"
              >
                <VIcon icon="tabler-trash" />
              </VBtn>
            </VCol>
            <VCol cols="12">
              <SerialScannerInput
                v-model="row.serialNumbers"
                :expected-qty="Number(row.qty) || 0"
                :warehouse-id="form.warehouseId"
                :item-id="row.itemId"
                label="Scan QR / Barcode atau Input Manual Serial Number (wajib untuk barang serialized)"
              />
            </VCol>
          </VRow>
        </VCard>

        <AppTextField
          v-model="form.notes"
          :label="isProjectMode ? 'Catatan Pengiriman' : 'Catatan / Keterangan Pengeluaran Non-Proyek (Wajib)'"
          :placeholder="isProjectMode ? '' : 'Jelaskan keperluan pengeluaran barang (min. 3 karakter)...'"
          class="mb-4"
        />

        <VBtn
          color="primary"
          :loading="submitting"
          @click="submitForm"
        >
          {{ isProjectMode ? 'Proses Stock Out & Sinkronkan BoQ' : 'Proses Stock Out Non-Proyek' }}
        </VBtn>
      </VCardText>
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
