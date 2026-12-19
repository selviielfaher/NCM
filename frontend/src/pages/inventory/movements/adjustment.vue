<script setup>
import { useInventoryStore } from '@/stores/inventory'
import inventoryService from '@/services/inventory.service'
import { getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'inventory:movement:adjust',
  },
})

const router = useRouter()
const inventoryStore = useInventoryStore()
const submitting = ref(false)
const snackbar = ref({ show: false, color: 'error', text: '' })

const form = ref({
  warehouseId: null,
  itemId: null,
  qty: 0,
  unitCost: null,
  serialNumbers: [],
  notes: '',
})

const selectedItem = computed(() =>
  inventoryStore.items.find(i => i._id === form.value.itemId) || null,
)

const submitAdjustment = async () => {
  submitting.value = true
  try {
    const itemPayload = {
      itemId: form.value.itemId,
      qty: Number(form.value.qty),
      serialNumbers: form.value.serialNumbers || [],
    }
    if (Number(form.value.qty) > 0 && form.value.unitCost !== null && form.value.unitCost !== '')
      itemPayload.unitCost = Number(form.value.unitCost)

    await inventoryService.processAdjustment({
      warehouseId: form.value.warehouseId,
      notes: form.value.notes,
      items: [itemPayload],
    })
    router.push('/inventory/movements')
  } catch (err) {
    snackbar.value = { show: true, color: 'error', text: getErrorMessage(err, 'Gagal memproses adjustment') }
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
      title="Penyesuaian Stok (Stock Adjustment / Opname)"
      max-width="640"
    >
      <VCardText class="d-flex flex-column gap-3">
        <AppSelect
          v-model="form.warehouseId"
          :items="inventoryStore.warehouses.map(w => ({ title: `${w.code} — ${w.name}`, value: w._id }))"
          label="Gudang"
        />
        <AppAutocomplete
          v-model="form.itemId"
          :items="inventoryStore.items.map(i => ({ title: `${i.sku} — ${i.name}`, value: i._id }))"
          label="Item"
        />
        <AppTextField
          v-model.number="form.qty"
          label="Selisih Qty (+ untuk tambah / stok awal / sample, - untuk kurang)"
          type="number"
        />
        <AppTextField
          v-if="Number(form.qty) > 0"
          v-model.number="form.unitCost"
          label="Harga Satuan / HPP (Rp, Opsional untuk barang Non-PO)"
          type="number"
          min="0"
        />
        <SerialScannerInput
          v-if="selectedItem?.itemType === 'serialized' && Number(form.qty) > 0"
          v-model="form.serialNumbers"
          :expected-qty="Number(form.qty) || 0"
          :sku="selectedItem?.sku || ''"
          allow-auto-generate
          label="Serial Number (Scan atau Generate SN Otomatis)"
        />
        <AppTextarea
          v-model="form.notes"
          label="Alasan Penyesuaian / Berita Acara Opname (Wajib)"
          rows="3"
        />
        <div>
          <VBtn
            color="primary"
            :loading="submitting"
            @click="submitAdjustment"
          >
            Simpan Adjustment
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
