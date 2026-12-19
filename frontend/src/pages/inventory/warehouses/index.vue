<script setup>
import { useAuthStore } from '@/stores/auth'
import { useInventoryStore } from '@/stores/inventory'
import { useCoreStore } from '@/stores/core'
import inventoryService from '@/services/inventory.service'
import { getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'inventory:warehouse:read',
  },
})

const authStore = useAuthStore()
const inventoryStore = useInventoryStore()
const coreStore = useCoreStore()

const selectedWarehouse = ref(null)
const lowStockOnly = ref(false)
const dialog = ref(false)
const editId = ref(null)
const submitting = ref(false)
const snackbar = ref({ show: false, color: 'success', text: '' })

const form = ref({ code: '', name: '', address: '', picUserId: null, isPrimary: false })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const loadAll = async () => {
  try {
    await Promise.all([
      inventoryStore.fetchWarehouses(),
      inventoryStore.fetchStockBalances({
        warehouseId: selectedWarehouse.value || undefined,
        lowStockOnly: lowStockOnly.value ? 'true' : undefined,
      }),
    ])
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat data gudang'), 'error')
  }
}

watch([selectedWarehouse, lowStockOnly], () => {
  inventoryStore.fetchStockBalances({
    warehouseId: selectedWarehouse.value || undefined,
    lowStockOnly: lowStockOnly.value ? 'true' : undefined,
  })
})

const openCreate = async () => {
  editId.value = null
  form.value = { code: '', name: '', address: '', picUserId: null, isPrimary: false }
  dialog.value = true
  if (authStore.can('core:user:read') && !coreStore.users.length)
    await coreStore.fetchUsers({ limit: 100 }).catch(() => {})
}

const openEdit = async wh => {
  editId.value = wh._id
  form.value = {
    code: wh.code,
    name: wh.name,
    address: wh.address || '',
    picUserId: wh.picUserId?._id || wh.picUserId || null,
    isPrimary: Boolean(wh.isPrimary),
  }
  dialog.value = true
  if (authStore.can('core:user:read') && !coreStore.users.length)
    await coreStore.fetchUsers({ limit: 100 }).catch(() => {})
}

const submitForm = async () => {
  submitting.value = true
  try {
    if (editId.value) {
      await inventoryService.updateWarehouse(editId.value, form.value)
      showToast('Gudang berhasil diperbarui')
    } else {
      await inventoryService.createWarehouse(form.value)
      showToast('Gudang baru berhasil ditambahkan')
    }
    dialog.value = false
    await loadAll()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan gudang'), 'error')
  } finally {
    submitting.value = false
  }
}

onMounted(loadAll)
</script>

<template>
  <section>
    <div class="d-flex flex-wrap justify-space-between align-center gap-3 mb-4">
      <div>
        <h4 class="text-h4">
          Gudang &amp; Saldo Stok
        </h4>
        <p class="text-body-2 text-medium-emphasis mb-0">
          Kelola multi-gudang dan pantau saldo stok tersedia, stok rusak (defective), serta peringatan low stock.
        </p>
      </div>

      <VBtn
        v-if="authStore.can('inventory:warehouse:create')"
        prepend-icon="tabler-plus"
        @click="openCreate"
      >
        Tambah Gudang
      </VBtn>
    </div>

    <VRow class="mb-6">
      <VCol
        v-for="wh in inventoryStore.warehouses"
        :key="wh._id"
        cols="12"
        sm="6"
        md="4"
      >
        <VCard>
          <VCardText>
            <div class="d-flex justify-space-between align-center mb-1">
              <code class="font-weight-semibold text-primary">{{ wh.code }}</code>
              <VChip
                v-if="wh.isPrimary"
                size="x-small"
                color="success"
                variant="tonal"
              >
                Utama
              </VChip>
            </div>
            <h5 class="text-h5 mb-1">
              {{ wh.name }}
            </h5>
            <p class="text-body-2 text-medium-emphasis mb-2">
              {{ wh.address || 'Alamat belum diisi' }}
            </p>
            <VBtn
              v-if="authStore.can('inventory:warehouse:update')"
              size="x-small"
              variant="text"
              prepend-icon="tabler-edit"
              @click="openEdit(wh)"
            >
              Edit Gudang
            </VBtn>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VCard title="Saldo Stok Per Gudang">
      <VCardText>
        <VRow align="center">
          <VCol
            cols="12"
            md="4"
          >
            <AppSelect
              v-model="selectedWarehouse"
              :items="inventoryStore.warehouses.map(w => ({ title: `${w.code} — ${w.name}`, value: w._id }))"
              placeholder="Semua Gudang"
              clearable
            />
          </VCol>
          <VCol
            cols="12"
            md="4"
          >
            <VSwitch
              v-model="lowStockOnly"
              label="Tampilkan Low Stock Saja"
              color="error"
              hide-details
            />
          </VCol>
        </VRow>
      </VCardText>

      <VTable>
        <thead>
          <tr>
            <th>Gudang</th>
            <th>SKU &amp; Barang</th>
            <th class="text-end">
              Stok Tersedia
            </th>
            <th class="text-end">
              Min. Stok
            </th>
            <th class="text-end">
              Stok Defective
            </th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="b in inventoryStore.stockBalances"
            :key="b._id"
          >
            <td>{{ b.warehouseId?.code }} — {{ b.warehouseId?.name }}</td>
            <td>
              <div class="font-weight-medium">
                {{ b.itemId?.name }}
              </div>
              <div class="text-caption text-disabled">
                {{ b.itemId?.sku }}
              </div>
            </td>
            <td class="text-end font-weight-semibold">
              {{ b.qtyOnHand }} {{ b.itemId?.unit }}
            </td>
            <td class="text-end">
              {{ b.itemId?.minStock || 0 }}
            </td>
            <td class="text-end text-error">
              {{ b.qtyDefective || 0 }}
            </td>
            <td>
              <VChip
                size="x-small"
                :color="b.isLowStock ? 'error' : 'success'"
                variant="tonal"
              >
                {{ b.isLowStock ? 'Low Stock' : 'Aman' }}
              </VChip>
            </td>
          </tr>
          <tr v-if="!inventoryStore.stockBalances.length">
            <td
              colspan="6"
              class="text-center py-6 text-medium-emphasis"
            >
              Belum ada saldo stok tercatat.
            </td>
          </tr>
        </tbody>
      </VTable>
    </VCard>

    <VDialog
      v-model="dialog"
      max-width="500"
    >
      <VCard :title="editId ? 'Edit Gudang' : 'Tambah Gudang Baru'">
        <VCardText class="d-flex flex-column gap-3">
          <AppTextField
            v-model="form.code"
            label="Kode Gudang"
            placeholder="WH-HQ"
          />
          <AppTextField
            v-model="form.name"
            label="Nama Gudang"
            placeholder="Gudang Pusat Jakarta"
          />
          <AppTextarea
            v-model="form.address"
            label="Alamat"
            rows="2"
          />
          <AppSelect
            v-if="coreStore.users.length"
            v-model="form.picUserId"
            :items="coreStore.users.map(u => ({ title: `${u.name} (${u.email})`, value: u._id }))"
            label="PIC Gudang (Opsional)"
            clearable
          />
          <VSwitch
            v-model="form.isPrimary"
            label="Jadikan Gudang Utama"
            color="success"
          />
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="dialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            :loading="submitting"
            @click="submitForm"
          >
            Simpan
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
