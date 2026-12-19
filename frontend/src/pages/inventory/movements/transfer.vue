<script setup>
import { useInventoryStore } from '@/stores/inventory'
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
const submitting = ref(false)
const snackbar = ref({ show: false, color: 'error', text: '' })

const form = ref({
  warehouseId: null,
  toWarehouseId: null,
  itemId: null,
  qty: 1,
  serialNumbers: [],
  notes: '',
})

const submitTransfer = async () => {
  submitting.value = true
  try {
    await inventoryService.processTransfer({
      warehouseId: form.value.warehouseId,
      toWarehouseId: form.value.toWarehouseId,
      notes: form.value.notes,
      items: [{
        itemId: form.value.itemId,
        qty: Number(form.value.qty),
        serialNumbers: form.value.serialNumbers || [],
      }],
    })
    router.push('/inventory/movements')
  } catch (err) {
    snackbar.value = { show: true, color: 'error', text: getErrorMessage(err, 'Gagal memproses transfer') }
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  await Promise.allSettled([
    inventoryStore.fetchWarehouses(),
    inventoryStore.fetchItems({ limit: 100 }),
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

    <VCard
      title="Transfer Stok Antar Gudang"
      max-width="680"
    >
      <VCardText class="d-flex flex-column gap-3">
        <VRow>
          <VCol cols="6">
            <AppSelect
              v-model="form.warehouseId"
              :items="inventoryStore.warehouses.map(w => ({ title: `${w.code} — ${w.name}`, value: w._id }))"
              label="Dari Gudang"
            />
          </VCol>
          <VCol cols="6">
            <AppSelect
              v-model="form.toWarehouseId"
              :items="inventoryStore.warehouses.map(w => ({ title: `${w.code} — ${w.name}`, value: w._id }))"
              label="Ke Gudang"
            />
          </VCol>
        </VRow>
        <AppAutocomplete
          v-model="form.itemId"
          :items="inventoryStore.items.map(i => ({ title: `${i.sku} — ${i.name}`, value: i._id }))"
          label="Item"
        />
        <AppTextField
          v-model.number="form.qty"
          label="Qty Transfer"
          type="number"
          min="1"
        />
        <SerialScannerInput
          v-model="form.serialNumbers"
          :expected-qty="Number(form.qty) || 0"
          label="Scan QR / Barcode Serial Number (jika serialized)"
        />
        <AppTextField
          v-model="form.notes"
          label="Catatan Transfer"
        />
        <div>
          <VBtn
            color="primary"
            :loading="submitting"
            @click="submitTransfer"
          >
            Proses Transfer
          </VBtn>
        </div>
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
