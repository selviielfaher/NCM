<script setup>
import { useInventoryStore } from '@/stores/inventory'
import inventoryService from '@/services/inventory.service'
import { formatCurrency, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'inventory:po:create',
  },
})

const route = useRoute()
const router = useRouter()
const inventoryStore = useInventoryStore()

const editId = computed(() => (route.query.editId ? String(route.query.editId) : null))
const submitting = ref(false)
const snackbar = ref({ show: false, color: 'success', text: '' })

const form = ref({
  supplierId: null,
  warehouseId: null,
  expectedDate: '',
  taxPercent: 11,
  notes: '',
  items: [{ itemId: null, qtyOrdered: 1, unitCost: 0 }],
})

const supplierOptions = computed(() =>
  inventoryStore.suppliers.map(s => ({ title: `${s.name} (${s.code})`, value: s._id })),
)

const warehouseOptions = computed(() =>
  inventoryStore.warehouses.map(w => ({ title: `${w.code} — ${w.name}`, value: w._id })),
)

const itemOptions = computed(() =>
  inventoryStore.items.map(i => ({ title: `${i.sku} — ${i.name}`, value: i._id })),
)

const subtotal = computed(() =>
  form.value.items.reduce((sum, i) => sum + (Number(i.qtyOrdered) || 0) * (Number(i.unitCost) || 0), 0),
)
const taxAmount = computed(() => Math.round((subtotal.value * (Number(form.value.taxPercent) || 0)) / 100))
const grandTotal = computed(() => subtotal.value + taxAmount.value)

const addRow = () => form.value.items.push({ itemId: null, qtyOrdered: 1, unitCost: 0 })
const removeRow = idx => form.value.items.splice(idx, 1)

const submitForm = async () => {
  submitting.value = true
  try {
    const res = editId.value
      ? await inventoryService.updatePurchaseOrder(editId.value, form.value)
      : await inventoryService.createPurchaseOrder(form.value)
    router.push(`/inventory/purchase-orders/${res.data._id}`)
  } catch (err) {
    snackbar.value = { show: true, color: 'error', text: getErrorMessage(err, 'Gagal menyimpan PO') }
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  await Promise.allSettled([
    inventoryStore.fetchSuppliers({ limit: 100 }),
    inventoryStore.fetchWarehouses(),
    inventoryStore.fetchItems({ limit: 100, isActive: true }),
  ])

  if (editId.value) {
    try {
      const po = await inventoryStore.fetchPoById(editId.value)
      form.value = {
        supplierId: po.supplierId?._id || po.supplierId,
        warehouseId: po.warehouseId?._id || po.warehouseId,
        expectedDate: po.expectedDate ? new Date(po.expectedDate).toISOString().slice(0, 10) : '',
        taxPercent: po.taxPercent ?? 11,
        notes: po.notes || '',
        items: (po.items || []).map(i => ({
          itemId: i.itemId?._id || i.itemId,
          qtyOrdered: i.qtyOrdered,
          unitCost: i.unitCost || 0,
        })),
      }
    } catch (err) {
      snackbar.value = { show: true, color: 'error', text: getErrorMessage(err, 'Gagal memuat draft PO') }
    }
  }
})
</script>

<template>
  <section>
    <div class="mb-4">
      <VBtn
        variant="tonal"
        prepend-icon="tabler-arrow-left"
        to="/inventory/purchase-orders"
      >
        Kembali ke Daftar PO
      </VBtn>
    </div>

    <VRow>
      <VCol
        cols="12"
        lg="9"
      >
        <VCard :title="editId ? 'Edit Draft Purchase Order' : 'Buat Draft Purchase Order'">
          <VCardText>
            <VRow>
              <VCol
                cols="12"
                md="5"
              >
                <AppSelect
                  v-model="form.supplierId"
                  :items="supplierOptions"
                  label="Supplier"
                />
              </VCol>
              <VCol
                cols="12"
                md="4"
              >
                <AppSelect
                  v-model="form.warehouseId"
                  :items="warehouseOptions"
                  label="Gudang Penerima"
                />
              </VCol>
              <VCol
                cols="12"
                md="3"
              >
                <AppTextField
                  v-model="form.expectedDate"
                  label="Estimasi Tiba"
                  type="date"
                />
              </VCol>
            </VRow>

            <VDivider class="my-4" />

            <div class="d-flex justify-space-between align-center mb-3">
              <h6 class="text-h6">
                Daftar Barang PO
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

            <VRow
              v-for="(row, idx) in form.items"
              :key="idx"
              dense
              class="mb-2 align-center"
            >
              <VCol
                cols="12"
                md="5"
              >
                <AppAutocomplete
                  v-model="row.itemId"
                  :items="itemOptions"
                  label="Barang"
                />
              </VCol>
              <VCol
                cols="5"
                md="2"
              >
                <AppTextField
                  v-model.number="row.qtyOrdered"
                  label="Qty"
                  type="number"
                  min="1"
                />
              </VCol>
              <VCol
                cols="5"
                md="3"
              >
                <AppTextField
                  v-model.number="row.unitCost"
                  label="Harga Beli (Rp)"
                  type="number"
                  min="0"
                />
              </VCol>
              <VCol
                cols="2"
                md="2"
                class="d-flex align-center justify-space-between"
              >
                <span class="text-caption font-weight-medium">{{ formatCurrency(row.qtyOrdered * row.unitCost) }}</span>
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
            </VRow>

            <VDivider class="my-4" />
            <AppTextarea
              v-model="form.notes"
              label="Catatan PO"
              rows="2"
            />
          </VCardText>
        </VCard>
      </VCol>

      <VCol
        cols="12"
        lg="3"
      >
        <VCard title="Ringkasan PO">
          <VCardText class="d-flex flex-column gap-3">
            <AppTextField
              v-model.number="form.taxPercent"
              label="PPN (%)"
              type="number"
              min="0"
            />
            <VDivider />
            <div class="d-flex justify-space-between text-body-2">
              <span>Subtotal:</span>
              <strong>{{ formatCurrency(subtotal) }}</strong>
            </div>
            <div class="d-flex justify-space-between text-body-2">
              <span>PPN:</span>
              <span>{{ formatCurrency(taxAmount) }}</span>
            </div>
            <div class="d-flex justify-space-between text-h6 text-primary">
              <span>Grand Total:</span>
              <span>{{ formatCurrency(grandTotal) }}</span>
            </div>
            <VBtn
              block
              class="mt-2"
              :loading="submitting"
              @click="submitForm"
            >
              Simpan PO
            </VBtn>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VSnackbar
      v-model="snackbar.show"
      :color="snackbar.color"
      location="top end"
    >
      {{ snackbar.text }}
    </VSnackbar>
  </section>
</template>
