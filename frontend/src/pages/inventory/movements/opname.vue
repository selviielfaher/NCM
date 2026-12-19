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

const loading = ref(false)
const submitting = ref(false)
const warehouseId = ref(null)
const search = ref('')
const notes = ref('')
const rows = ref([])
const snackbar = ref({ show: false, color: 'success', text: '' })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const loadWarehouseOpname = async () => {
  if (!warehouseId.value) {
    rows.value = []
    return
  }

  loading.value = true
  try {
    const [balRes] = await Promise.all([
      inventoryService.getStockBalances({ warehouseId: warehouseId.value }),
      inventoryStore.items.length ? Promise.resolve() : inventoryStore.fetchItems({ limit: 200 }),
    ])

    const balMap = new Map()
    for (const b of balRes.data || []) {
      const id = b.itemId?._id || b.itemId
      balMap.set(String(id), Number(b.qtyOnHand || 0))
    }

    rows.value = (inventoryStore.items || []).map(item => {
      const systemQty = balMap.get(String(item._id)) ?? 0
      return {
        itemId: item._id,
        sku: item.sku,
        name: item.name,
        unit: item.unit || 'unit',
        itemType: item.itemType,
        systemQty,
        physicalQty: systemQty,
      }
    })
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat data stok gudang'), 'error')
  } finally {
    loading.value = false
  }
}

const filteredRows = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q)
    return rows.value
  return rows.value.filter(r =>
    r.sku.toLowerCase().includes(q) || r.name.toLowerCase().includes(q),
  )
})

const changedRows = computed(() =>
  rows.value
    .map(r => ({
      ...r,
      diff: (Number(r.physicalQty) || 0) - r.systemQty,
    }))
    .filter(r => r.diff !== 0),
)

const submitOpname = async () => {
  if (!warehouseId.value) {
    showToast('Pilih gudang terlebih dahulu', 'warning')
    return
  }
  if (!changedRows.value.length) {
    showToast('Tidak ada selisih stok untuk disimpan', 'info')
    return
  }
  if (!notes.value.trim() || notes.value.trim().length < 3) {
    showToast('Alasan / Berita Acara Stock Opname wajib diisi (min. 3 karakter)', 'error')
    return
  }

  submitting.value = true
  try {
    await inventoryService.processAdjustment({
      warehouseId: warehouseId.value,
      notes: `Stock Opname: ${notes.value.trim()}`,
      items: changedRows.value.map(r => ({
        itemId: r.itemId,
        qty: r.diff,
      })),
    })
    showToast(`Stock Opname berhasil disimpan (${changedRows.value.length} item disesuaikan)`)
    setTimeout(() => router.push('/inventory/movements'), 800)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan Stock Opname'), 'error')
  } finally {
    submitting.value = false
  }
}

watch(warehouseId, loadWarehouseOpname)

onMounted(async () => {
  await Promise.allSettled([
    inventoryStore.fetchWarehouses(),
    inventoryStore.fetchItems({ limit: 200 }),
  ])
  if (inventoryStore.warehouses.length)
    warehouseId.value = inventoryStore.warehouses[0]._id
})
</script>

<template>
  <section>
    <div class="d-flex flex-wrap justify-space-between align-center gap-3 mb-4">
      <VBtn
        variant="tonal"
        prepend-icon="tabler-arrow-left"
        to="/inventory/movements"
      >
        Kembali ke Pergerakan Stok
      </VBtn>
      <VChip
        v-if="changedRows.length"
        color="warning"
        variant="tonal"
      >
        {{ changedRows.length }} item memiliki selisih stok
      </VChip>
    </div>

    <VCard title="Lembar Stock Opname Massal">
      <VCardText>
        <VRow class="mb-3" align="end">
          <VCol cols="12" md="4">
            <AppSelect
              v-model="warehouseId"
              :items="inventoryStore.warehouses.map(w => ({ title: `${w.code} — ${w.name}`, value: w._id }))"
              label="Pilih Gudang"
            />
          </VCol>
          <VCol cols="12" md="4">
            <AppTextField
              v-model="search"
              label="Cari SKU / Nama Barang"
              placeholder="Ketik SKU atau nama..."
              prepend-inner-icon="tabler-search"
              clearable
            />
          </VCol>
          <VCol cols="12" md="4">
            <AppTextField
              v-model="notes"
              label="Berita Acara / Catatan Opname (Wajib)"
              placeholder="Contoh: Opname Bulanan Desember 2026"
            />
          </VCol>
        </VRow>

        <VProgressLinear v-if="loading" indeterminate color="primary" class="mb-3" />

        <VTable density="comfortable" class="text-no-wrap">
          <thead>
            <tr>
              <th>SKU</th>
              <th>Nama Barang</th>
              <th class="text-end">Stok Sistem</th>
              <th style="width: 170px;">Stok Fisik</th>
              <th class="text-end">Selisih</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in filteredRows" :key="row.itemId">
              <td class="font-weight-semibold">{{ row.sku }}</td>
              <td>
                <div>{{ row.name }}</div>
                <div class="text-caption text-medium-emphasis">{{ row.itemType }} • {{ row.unit }}</div>
              </td>
              <td class="text-end font-weight-medium">{{ row.systemQty }}</td>
              <td>
                <AppTextField
                  v-model.number="row.physicalQty"
                  type="number"
                  min="0"
                  density="compact"
                  hide-details
                />
              </td>
              <td
                class="text-end font-weight-bold"
                :class="((Number(row.physicalQty) || 0) - row.systemQty) === 0 ? 'text-medium-emphasis' : ((Number(row.physicalQty) || 0) - row.systemQty) > 0 ? 'text-success' : 'text-error'"
              >
                {{ ((Number(row.physicalQty) || 0) - row.systemQty) > 0 ? `+${(Number(row.physicalQty) || 0) - row.systemQty}` : (Number(row.physicalQty) || 0) - row.systemQty }}
              </td>
            </tr>
            <tr v-if="!filteredRows.length && !loading">
              <td colspan="5" class="text-center text-medium-emphasis py-6">
                Tidak ada item di gudang ini.
              </td>
            </tr>
          </tbody>
        </VTable>

        <div class="d-flex justify-end mt-5">
          <VBtn
            color="primary"
            prepend-icon="tabler-device-floppy"
            :disabled="!changedRows.length"
            :loading="submitting"
            @click="submitOpname"
          >
            Simpan Hasil Opname ({{ changedRows.length }} Item)
          </VBtn>
        </div>
      </VCardText>
    </VCard>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" location="top end">
      {{ snackbar.text }}
    </VSnackbar>
  </section>
</template>
