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

const form = ref({
  warehouseId: null,
  projectId: null,
  notes: '',
  items: [{ itemId: null, boqId: null, qty: 1, serialNumbers: [] }],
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
      warehouseId: form.value.warehouseId,
      projectId: form.value.projectId,
      notes: form.value.notes,
      items: form.value.items.map(r => ({
        itemId: r.itemId,
        boqId: r.boqId || null,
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

    <VCard title="Pengeluaran Barang ke Proyek (Stock Out / DO)">
      <VCardText>
        <VRow class="mb-4">
          <VCol
            cols="12"
            md="6"
          >
            <AppSelect
              v-model="form.warehouseId"
              :items="inventoryStore.warehouses.map(w => ({ title: `${w.code} — ${w.name}`, value: w._id }))"
              label="Gudang Asal"
            />
          </VCol>
          <VCol
            cols="12"
            md="6"
          >
            <AppSelect
              v-model="form.projectId"
              :items="projectStore.projects.map(p => ({ title: `${p.projectNumber} — ${p.name}`, value: p._id }))"
              label="Proyek Tujuan"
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
              md="5"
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
                label="Scan QR / Barcode Serial Number (wajib untuk barang serialized)"
              />
            </VCol>
          </VRow>
        </VCard>

        <AppTextField
          v-model="form.notes"
          label="Catatan Pengiriman"
          class="mb-4"
        />

        <VBtn
          color="primary"
          :loading="submitting"
          @click="submitForm"
        >
          Proses Stock Out &amp; Sinkronkan BoQ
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
