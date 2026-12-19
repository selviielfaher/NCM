<script setup>
import { useAuthStore } from '@/stores/auth'
import { useInventoryStore } from '@/stores/inventory'
import inventoryService from '@/services/inventory.service'
import { getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'inventory:supplier:read',
  },
})

const authStore = useAuthStore()
const inventoryStore = useInventoryStore()

const search = ref('')
const dialog = ref(false)
const editId = ref(null)
const submitting = ref(false)
const snackbar = ref({ show: false, color: 'success', text: '' })

const form = ref({ name: '', contactPerson: '', phone: '', email: '', address: '', npwp: '', paymentTermsDays: 30 })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const loadSuppliers = async () => {
  try {
    await inventoryStore.fetchSuppliers({ limit: 100, search: search.value || undefined })
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat supplier'), 'error')
  }
}

let timer
watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(loadSuppliers, 400)
})

const openCreate = () => {
  editId.value = null
  form.value = { name: '', contactPerson: '', phone: '', email: '', address: '', npwp: '', paymentTermsDays: 30 }
  dialog.value = true
}

const openEdit = s => {
  editId.value = s._id
  form.value = {
    name: s.name,
    contactPerson: s.contactPerson || '',
    phone: s.phone || '',
    email: s.email || '',
    address: s.address || '',
    npwp: s.npwp || '',
    paymentTermsDays: s.paymentTermsDays ?? 30,
  }
  dialog.value = true
}

const submitForm = async () => {
  submitting.value = true
  try {
    if (editId.value) {
      await inventoryService.updateSupplier(editId.value, form.value)
      showToast('Supplier berhasil diperbarui')
    } else {
      await inventoryService.createSupplier(form.value)
      showToast('Supplier baru berhasil ditambahkan')
    }
    dialog.value = false
    await loadSuppliers()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan supplier'), 'error')
  } finally {
    submitting.value = false
  }
}

onMounted(loadSuppliers)
</script>

<template>
  <section>
    <VCard>
      <VCardText class="d-flex flex-wrap justify-space-between align-center gap-4">
        <div>
          <h4 class="text-h4">
            Master Supplier &amp; Subkontraktor
          </h4>
          <p class="text-body-2 text-medium-emphasis mb-0">
            Kelola data vendor perangkat, material, dan subkontraktor jasa instalasi.
          </p>
        </div>

        <VBtn
          v-if="authStore.can('inventory:supplier:create')"
          prepend-icon="tabler-plus"
          @click="openCreate"
        >
          Tambah Supplier
        </VBtn>
      </VCardText>

      <VDivider />

      <VCardText>
        <AppTextField
          v-model="search"
          placeholder="Cari nama supplier, kode, atau PIC..."
          prepend-inner-icon="tabler-search"
          clearable
          style="max-width: 400px;"
        />
      </VCardText>

      <VTable>
        <thead>
          <tr>
            <th>Kode</th>
            <th>Nama Supplier</th>
            <th>PIC &amp; Kontak</th>
            <th>TOP (Hari)</th>
            <th class="text-end">
              Aksi
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="s in inventoryStore.suppliers"
            :key="s._id"
          >
            <td><code>{{ s.code }}</code></td>
            <td>
              <div class="font-weight-medium">
                {{ s.name }}
              </div>
              <div class="text-caption text-medium-emphasis">
                {{ s.address || '-' }}
              </div>
            </td>
            <td>
              <div>{{ s.contactPerson || '-' }}</div>
              <div class="text-caption text-medium-emphasis">
                {{ s.phone || '-' }} • {{ s.email || '-' }}
              </div>
            </td>
            <td>{{ s.paymentTermsDays }} hari</td>
            <td class="text-end">
              <VBtn
                v-if="authStore.can('inventory:supplier:update')"
                icon
                size="small"
                variant="text"
                @click="openEdit(s)"
              >
                <VIcon icon="tabler-edit" />
              </VBtn>
            </td>
          </tr>
          <tr v-if="!inventoryStore.suppliers.length">
            <td
              colspan="5"
              class="text-center py-6 text-medium-emphasis"
            >
              Belum ada data supplier.
            </td>
          </tr>
        </tbody>
      </VTable>
    </VCard>

    <VDialog
      v-model="dialog"
      max-width="560"
    >
      <VCard :title="editId ? 'Edit Supplier' : 'Tambah Supplier Baru'">
        <VCardText class="d-flex flex-column gap-3">
          <AppTextField
            v-model="form.name"
            label="Nama Supplier / Vendor"
          />
          <VRow>
            <VCol cols="6">
              <AppTextField
                v-model="form.contactPerson"
                label="Nama PIC"
              />
            </VCol>
            <VCol cols="6">
              <AppTextField
                v-model="form.phone"
                label="Telepon"
              />
            </VCol>
          </VRow>
          <VRow>
            <VCol cols="6">
              <AppTextField
                v-model="form.email"
                label="Email"
              />
            </VCol>
            <VCol cols="6">
              <AppTextField
                v-model.number="form.paymentTermsDays"
                label="Termin Pembayaran (Hari)"
                type="number"
                min="0"
              />
            </VCol>
          </VRow>
          <AppTextField
            v-model="form.npwp"
            label="NPWP"
          />
          <AppTextarea
            v-model="form.address"
            label="Alamat"
            rows="2"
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
