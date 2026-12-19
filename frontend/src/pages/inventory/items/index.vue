<script setup>
import { useAuthStore } from '@/stores/auth'
import { useInventoryStore } from '@/stores/inventory'
import inventoryService from '@/services/inventory.service'
import { formatCurrency, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'inventory:item:read',
  },
})

const authStore = useAuthStore()
const inventoryStore = useInventoryStore()

const search = ref('')
const selectedCategory = ref(null)
const selectedType = ref(null)
const page = ref(1)
const itemsPerPage = ref(20)

const isFormDialogOpen = ref(false)
const isDeleteDialogOpen = ref(false)
const isEditMode = ref(false)
const submitting = ref(false)
const formRef = ref()
const deletingItem = ref(null)
const snackbar = ref({ show: false, color: 'success', text: '' })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const canReadCost = computed(() => authStore.can('inventory:cost:read'))

const CATEGORY_OPTIONS = [
  { title: 'Hardware / Terminal', value: 'hardware' },
  { title: 'Reader (QR / RFID / Face)', value: 'reader' },
  { title: 'Controller', value: 'controller' },
  { title: 'Sensor / Barrier / Lock', value: 'sensor' },
  { title: 'Kabel & Konektor', value: 'cable' },
  { title: 'Aksesoris', value: 'accessory' },
  { title: 'Jasa / Instalasi', value: 'service' },
]

const TYPE_OPTIONS = [
  { title: 'Serialized (Wajib SN)', value: 'serialized' },
  { title: 'Consumable / Material', value: 'consumable' },
  { title: 'Jasa / Service', value: 'service' },
]

const headers = computed(() => {
  const cols = [
    { title: 'SKU', key: 'sku', sortable: true },
    { title: 'Nama Produk / Hardware', key: 'name', sortable: true },
    { title: 'Kategori', key: 'category', sortable: false },
    { title: 'Tipe', key: 'itemType', sortable: false },
    { title: 'Harga Rekomendasi', key: 'recommendedPrice', sortable: true },
  ]
  if (canReadCost.value)
    cols.push({ title: 'Harga Modal (HPP)', key: 'averageCost', sortable: false })

  cols.push({ title: 'Status', key: 'isActive', sortable: false })
  if (authStore.can('inventory:item:update') || authStore.can('inventory:item:delete'))
    cols.push({ title: 'Aksi', key: 'actions', sortable: false, align: 'end' })

  return cols
})

const emptyForm = () => ({
  id: null,
  sku: '',
  name: '',
  category: 'hardware',
  brand: '',
  model: '',
  itemType: 'serialized',
  unit: 'unit',
  recommendedPrice: 0,
  averageCost: 0,
  defaultWarrantyMonths: 12,
  minStock: 0,
  description: '',
  isActive: true,
})

const form = ref(emptyForm())

const loadItems = async () => {
  try {
    await inventoryStore.fetchItems({
      page: page.value,
      limit: itemsPerPage.value,
      search: search.value || undefined,
      category: selectedCategory.value || undefined,
      itemType: selectedType.value || undefined,
    })
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat katalog produk'), 'error')
  }
}

let searchTimer
watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    loadItems()
  }, 400)
})

watch([selectedCategory, selectedType], () => {
  page.value = 1
  loadItems()
})

const onTableOptionsUpdate = options => {
  page.value = options.page
  itemsPerPage.value = options.itemsPerPage
  loadItems()
}

const openCreateDialog = () => {
  isEditMode.value = false
  form.value = emptyForm()
  isFormDialogOpen.value = true
}

const openEditDialog = item => {
  isEditMode.value = true
  form.value = {
    id: item._id,
    sku: item.sku,
    name: item.name,
    category: item.category || 'hardware',
    brand: item.brand || '',
    model: item.model || '',
    itemType: item.itemType || 'serialized',
    unit: item.unit || 'unit',
    recommendedPrice: item.recommendedPrice || 0,
    averageCost: item.averageCost || 0,
    defaultWarrantyMonths: item.defaultWarrantyMonths ?? 12,
    minStock: item.minStock ?? 0,
    description: item.description || '',
    isActive: item.isActive,
  }
  isFormDialogOpen.value = true
}

const submitForm = async () => {
  const { valid } = await formRef.value.validate()
  if (!valid)
    return

  submitting.value = true
  try {
    const payload = {
      sku: form.value.sku,
      name: form.value.name,
      category: form.value.category,
      brand: form.value.brand,
      model: form.value.model,
      itemType: form.value.itemType,
      unit: form.value.unit,
      recommendedPrice: Number(form.value.recommendedPrice) || 0,
      defaultWarrantyMonths: Number(form.value.defaultWarrantyMonths) || 0,
      minStock: Number(form.value.minStock) || 0,
      description: form.value.description,
      isActive: form.value.isActive,
    }
    if (canReadCost.value)
      payload.averageCost = Number(form.value.averageCost) || 0

    if (isEditMode.value) {
      await inventoryService.updateItem(form.value.id, payload)
      showToast('Produk berhasil diperbarui')
    } else {
      await inventoryService.createItem(payload)
      showToast('Produk baru berhasil ditambahkan ke katalog')
    }

    isFormDialogOpen.value = false
    await loadItems()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan produk'), 'error')
  } finally {
    submitting.value = false
  }
}

const confirmDelete = item => {
  deletingItem.value = item
  isDeleteDialogOpen.value = true
}

const handleDelete = async () => {
  if (!deletingItem.value)
    return
  submitting.value = true
  try {
    await inventoryService.deleteItem(deletingItem.value._id)
    showToast('Produk berhasil dihapus')
    isDeleteDialogOpen.value = false
    await loadItems()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus produk'), 'error')
  } finally {
    submitting.value = false
  }
}

onMounted(loadItems)
</script>

<template>
  <section>
    <VCard>
      <VCardText class="d-flex flex-wrap justify-space-between align-center gap-4">
        <div>
          <h4 class="text-h4">
            Katalog Produk &amp; Hardware
          </h4>
          <p class="text-body-2 mb-0 text-medium-emphasis">
            Database perangkat, material, dan jasa beserta harga jual rekomendasi untuk Quotation Sales.
          </p>
        </div>

        <VBtn
          v-if="authStore.can('inventory:item:create')"
          prepend-icon="tabler-plus"
          @click="openCreateDialog"
        >
          Tambah Produk
        </VBtn>
      </VCardText>

      <VDivider />

      <VCardText>
        <VRow>
          <VCol
            cols="12"
            md="5"
          >
            <AppTextField
              v-model="search"
              placeholder="Cari SKU, nama produk, brand, atau model..."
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
              v-model="selectedCategory"
              :items="CATEGORY_OPTIONS"
              placeholder="Filter Kategori"
              clearable
            />
          </VCol>
          <VCol
            cols="12"
            sm="6"
            md="3"
          >
            <AppSelect
              v-model="selectedType"
              :items="TYPE_OPTIONS"
              placeholder="Filter Tipe"
              clearable
            />
          </VCol>
        </VRow>
      </VCardText>

      <VDataTableServer
        v-model:items-per-page="itemsPerPage"
        v-model:page="page"
        :headers="headers"
        :items="inventoryStore.items"
        :items-length="inventoryStore.itemsMeta.total"
        :loading="inventoryStore.loading"
        class="text-no-wrap"
        @update:options="onTableOptionsUpdate"
      >
        <template #item.sku="{ item }">
          <code class="font-weight-semibold text-primary">{{ item.sku }}</code>
        </template>

        <template #item.name="{ item }">
          <div class="py-1">
            <div class="font-weight-medium">
              {{ item.name }}
            </div>
            <div class="text-caption text-medium-emphasis">
              {{ [item.brand, item.model].filter(Boolean).join(' • ') || item.description || '-' }}
            </div>
          </div>
        </template>

        <template #item.category="{ item }">
          <VChip
            size="small"
            variant="tonal"
            class="text-capitalize"
          >
            {{ item.category }}
          </VChip>
        </template>

        <template #item.itemType="{ item }">
          <VChip
            size="x-small"
            :color="item.itemType === 'serialized' ? 'info' : item.itemType === 'service' ? 'primary' : 'secondary'"
            variant="tonal"
          >
            {{ item.itemType }}
          </VChip>
        </template>

        <template #item.recommendedPrice="{ item }">
          <span class="font-weight-semibold text-success">
            {{ formatCurrency(item.recommendedPrice) }} / {{ item.unit }}
          </span>
        </template>

        <template
          v-if="canReadCost"
          #item.averageCost="{ item }"
        >
          <span>{{ formatCurrency(item.averageCost) }}</span>
        </template>

        <template #item.isActive="{ item }">
          <VChip
            size="small"
            :color="item.isActive ? 'success' : 'error'"
            variant="tonal"
          >
            {{ item.isActive ? 'Aktif' : 'Nonaktif' }}
          </VChip>
        </template>

        <template #item.actions="{ item }">
          <VBtn
            v-if="authStore.can('inventory:item:update')"
            icon
            size="small"
            variant="text"
            @click="openEditDialog(item)"
          >
            <VIcon icon="tabler-edit" />
          </VBtn>
          <DeleteOrRequestButton
            delete-permission="inventory:item:delete"
            module="inventory"
            entity-type="Item"
            :entity-id="item._id"
            :entity-label="`${item.sku} — ${item.name}`"
            @confirm-delete="confirmDelete(item)"
          />
        </template>

        <template #no-data>
          <div class="py-8 text-center text-medium-emphasis">
            Belum ada produk/hardware di katalog. Tambahkan produk agar Sales bisa langsung memilihnya di Quotation.
          </div>
        </template>
      </VDataTableServer>
    </VCard>

    <!-- Dialog Tambah / Edit Produk -->
    <VDialog
      v-model="isFormDialogOpen"
      max-width="680"
      scrollable
    >
      <VCard :title="isEditMode ? 'Edit Produk / Hardware' : 'Tambah Produk / Hardware Baru'">
        <VCardText style="max-height: 75vh;">
          <VForm
            ref="formRef"
            @submit.prevent="submitForm"
          >
            <VRow>
              <VCol
                cols="12"
                sm="4"
              >
                <AppTextField
                  v-model="form.sku"
                  label="SKU"
                  placeholder="HW-FR-001"
                  :rules="[requiredValidator]"
                />
              </VCol>
              <VCol
                cols="12"
                sm="8"
              >
                <AppTextField
                  v-model="form.name"
                  label="Nama Produk / Jasa"
                  placeholder="Face Recognition Terminal Pro"
                  :rules="[requiredValidator]"
                />
              </VCol>
              <VCol
                cols="12"
                sm="4"
              >
                <AppSelect
                  v-model="form.category"
                  :items="CATEGORY_OPTIONS"
                  label="Kategori"
                />
              </VCol>
              <VCol
                cols="12"
                sm="4"
              >
                <AppSelect
                  v-model="form.itemType"
                  :items="TYPE_OPTIONS"
                  label="Tipe Item"
                />
              </VCol>
              <VCol
                cols="12"
                sm="4"
              >
                <AppTextField
                  v-model="form.unit"
                  label="Satuan"
                  placeholder="unit / pcs / meter / paket"
                />
              </VCol>
              <VCol
                cols="12"
                sm="6"
              >
                <AppTextField
                  v-model="form.brand"
                  label="Brand / Merek"
                  placeholder="Hikvision / ZKTeco / NIRTARA"
                />
              </VCol>
              <VCol
                cols="12"
                sm="6"
              >
                <AppTextField
                  v-model="form.model"
                  label="Model / Tipe"
                  placeholder="DS-K1T671M"
                />
              </VCol>
              <VCol
                cols="12"
                sm="6"
              >
                <AppTextField
                  v-model.number="form.recommendedPrice"
                  label="Harga Jual Rekomendasi (Rp)"
                  type="number"
                  min="0"
                  hint="Otomatis terisi saat Sales memilih produk di Quotation (tetap editable)"
                  persistent-hint
                />
              </VCol>
              <VCol
                v-if="canReadCost"
                cols="12"
                sm="6"
              >
                <AppTextField
                  v-model.number="form.averageCost"
                  label="Harga Modal / HPP (Rp)"
                  type="number"
                  min="0"
                  hint="Disembunyikan dari Sales & Teknisi"
                  persistent-hint
                />
              </VCol>
              <VCol
                cols="12"
                sm="6"
              >
                <AppTextField
                  v-model.number="form.defaultWarrantyMonths"
                  label="Garansi Default (Bulan)"
                  type="number"
                  min="0"
                />
              </VCol>
              <VCol
                cols="12"
                sm="6"
              >
                <AppTextField
                  v-model.number="form.minStock"
                  label="Minimum Stok (Low Stock Alert)"
                  type="number"
                  min="0"
                />
              </VCol>
              <VCol cols="12">
                <AppTextarea
                  v-model="form.description"
                  label="Spesifikasi Singkat"
                  rows="2"
                />
              </VCol>
              <VCol cols="12">
                <VSwitch
                  v-model="form.isActive"
                  label="Aktif di Katalog"
                  color="success"
                />
              </VCol>
            </VRow>
          </VForm>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="isFormDialogOpen = false"
          >
            Batal
          </VBtn>
          <VBtn
            :loading="submitting"
            @click="submitForm"
          >
            Simpan Produk
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Konfirmasi Hapus -->
    <VDialog
      v-model="isDeleteDialogOpen"
      max-width="420"
    >
      <VCard title="Hapus Produk?">
        <VCardText>
          Apakah Anda yakin ingin menghapus <strong>{{ deletingItem?.name }}</strong> ({{ deletingItem?.sku }}) dari katalog?
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="isDeleteDialogOpen = false"
          >
            Batal
          </VBtn>
          <VBtn
            color="error"
            :loading="submitting"
            @click="handleDelete"
          >
            Ya, Hapus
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
