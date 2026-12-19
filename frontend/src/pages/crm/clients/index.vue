<script setup>
import { useAuthStore } from '@/stores/auth'
import { useCrmStore } from '@/stores/crm'
import crmService from '@/services/crm.service'
import { getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'crm:client:read',
  },
})

const authStore = useAuthStore()
const crmStore = useCrmStore()

const search = ref('')
const page = ref(1)
const itemsPerPage = ref(20)
const sortBy = ref([{ key: 'createdAt', order: 'desc' }])

const isFormDialogOpen = ref(false)
const isDeleteDialogOpen = ref(false)
const isEditMode = ref(false)
const submitting = ref(false)
const formRef = ref()
const deletingClient = ref(null)
const snackbar = ref({ show: false, color: 'success', text: '' })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const emptyForm = () => ({
  id: null,
  companyName: '',
  industry: '',
  npwp: '',
  city: '',
  phone: '',
  email: '',
  billingAddress: '',
  siteAddress: '',
  notes: '',
  contacts: [{ name: '', role: '', phone: '', email: '', isPrimary: true }],
})

const form = ref(emptyForm())

const headers = [
  { title: 'Kode', key: 'code', sortable: true },
  { title: 'Perusahaan', key: 'companyName', sortable: true },
  { title: 'Kota', key: 'city', sortable: true },
  { title: 'PIC Utama', key: 'contacts', sortable: false },
  { title: 'Sales Owner', key: 'ownerId', sortable: false },
  { title: 'Aksi', key: 'actions', sortable: false, align: 'end' },
]

const loadClients = async () => {
  const sortItem = sortBy.value?.[0]
  try {
    await crmStore.fetchClients({
      page: page.value,
      limit: itemsPerPage.value,
      search: search.value || undefined,
      sortBy: sortItem?.key || 'createdAt',
      sortOrder: sortItem?.order || 'desc',
    })
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat daftar klien'), 'error')
  }
}

let searchTimer
watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    loadClients()
  }, 400)
})

const onTableOptionsUpdate = options => {
  page.value = options.page
  itemsPerPage.value = options.itemsPerPage
  sortBy.value = options.sortBy
  loadClients()
}

const openCreateDialog = () => {
  isEditMode.value = false
  form.value = emptyForm()
  isFormDialogOpen.value = true
}

const openEditDialog = client => {
  isEditMode.value = true
  form.value = {
    id: client._id,
    companyName: client.companyName,
    industry: client.industry || '',
    npwp: client.npwp || '',
    city: client.city || '',
    phone: client.phone || '',
    email: client.email || '',
    billingAddress: client.billingAddress || '',
    siteAddress: client.siteAddress || '',
    notes: client.notes || '',
    contacts: client.contacts?.length
      ? client.contacts.map(c => ({ ...c }))
      : [{ name: '', role: '', phone: '', email: '', isPrimary: true }],
  }
  isFormDialogOpen.value = true
}

const addContact = () => {
  form.value.contacts.push({ name: '', role: '', phone: '', email: '', isPrimary: false })
}

const removeContact = idx => {
  form.value.contacts.splice(idx, 1)
}

const submitForm = async () => {
  const { valid } = await formRef.value.validate()
  if (!valid)
    return

  submitting.value = true
  try {
    const payload = {
      companyName: form.value.companyName,
      industry: form.value.industry,
      npwp: form.value.npwp,
      city: form.value.city,
      phone: form.value.phone,
      email: form.value.email,
      billingAddress: form.value.billingAddress,
      siteAddress: form.value.siteAddress,
      notes: form.value.notes,
      contacts: form.value.contacts.filter(c => c.name?.trim()),
    }

    if (isEditMode.value) {
      await crmService.updateClient(form.value.id, payload)
      showToast('Data klien berhasil diperbarui')
    } else {
      await crmService.createClient(payload)
      showToast('Klien baru berhasil ditambahkan')
    }

    isFormDialogOpen.value = false
    await loadClients()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan data klien'), 'error')
  } finally {
    submitting.value = false
  }
}

const confirmDelete = client => {
  deletingClient.value = client
  isDeleteDialogOpen.value = true
}

const handleDelete = async () => {
  if (!deletingClient.value)
    return
  submitting.value = true
  try {
    await crmService.deleteClient(deletingClient.value._id)
    showToast('Klien berhasil dihapus')
    isDeleteDialogOpen.value = false
    await loadClients()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus klien'), 'error')
  } finally {
    submitting.value = false
  }
}

const getPrimaryContact = contacts => {
  if (!contacts?.length)
    return null
  return contacts.find(c => c.isPrimary) || contacts[0]
}

onMounted(loadClients)
</script>

<template>
  <section>
    <VCard>
      <VCardText class="d-flex flex-wrap justify-space-between align-center gap-4">
        <div>
          <h4 class="text-h4">
            Master Klien
          </h4>
          <p class="text-body-2 mb-0 text-medium-emphasis">
            Kelola data perusahaan klien dan daftar kontak PIC (IT, Procurement, Finance).
          </p>
        </div>

        <VBtn
          v-if="authStore.can('crm:client:create')"
          prepend-icon="tabler-plus"
          @click="openCreateDialog"
        >
          Tambah Klien
        </VBtn>
      </VCardText>

      <VDivider />

      <VCardText>
        <AppTextField
          v-model="search"
          placeholder="Cari nama perusahaan, kode klien, kota, atau NPWP..."
          prepend-inner-icon="tabler-search"
          clearable
          style="max-width: 420px;"
        />
      </VCardText>

      <VDataTableServer
        v-model:items-per-page="itemsPerPage"
        v-model:page="page"
        v-model:sort-by="sortBy"
        :headers="headers"
        :items="crmStore.clients"
        :items-length="crmStore.clientsMeta.total"
        :loading="crmStore.loading"
        class="text-no-wrap"
        @update:options="onTableOptionsUpdate"
      >
        <template #item.code="{ item }">
          <RouterLink
            :to="`/crm/clients/${item._id}`"
            class="font-weight-medium text-primary"
          >
            {{ item.code }}
          </RouterLink>
        </template>

        <template #item.companyName="{ item }">
          <div>
            <RouterLink
              :to="`/crm/clients/${item._id}`"
              class="font-weight-medium text-high-emphasis"
            >
              {{ item.companyName }}
            </RouterLink>
            <div class="text-caption text-medium-emphasis">
              {{ item.industry || 'Industri belum diisi' }}
            </div>
          </div>
        </template>

        <template #item.contacts="{ item }">
          <div v-if="getPrimaryContact(item.contacts)">
            <div class="font-weight-medium">
              {{ getPrimaryContact(item.contacts).name }}
            </div>
            <div class="text-caption text-medium-emphasis">
              {{ getPrimaryContact(item.contacts).role || '-' }} • {{ getPrimaryContact(item.contacts).phone || '-' }}
            </div>
          </div>
          <span v-else>-</span>
        </template>

        <template #item.ownerId="{ item }">
          <span>{{ item.ownerId?.name || '-' }}</span>
        </template>

        <template #item.actions="{ item }">
          <VBtn
            icon
            variant="text"
            size="small"
            :to="`/crm/clients/${item._id}`"
          >
            <VIcon icon="tabler-eye" />
          </VBtn>
          <VBtn
            v-if="authStore.can('crm:client:update')"
            icon
            variant="text"
            size="small"
            @click="openEditDialog(item)"
          >
            <VIcon icon="tabler-edit" />
          </VBtn>
          <DeleteOrRequestButton
            delete-permission="crm:client:delete"
            module="crm"
            entity-type="Client"
            :entity-id="item._id"
            :entity-label="`${item.code} — ${item.companyName}`"
            @confirm-delete="confirmDelete(item)"
          />
        </template>

        <template #no-data>
          <div class="py-8 text-center text-medium-emphasis">
            Belum ada data klien.
          </div>
        </template>
      </VDataTableServer>
    </VCard>

    <!-- Dialog Tambah / Edit Klien -->
    <VDialog
      v-model="isFormDialogOpen"
      max-width="760"
      scrollable
    >
      <VCard :title="isEditMode ? 'Edit Klien' : 'Tambah Klien Baru'">
        <VCardText style="max-height: 75vh;">
          <VForm
            ref="formRef"
            @submit.prevent="submitForm"
          >
            <VRow>
              <VCol
                cols="12"
                md="8"
              >
                <AppTextField
                  v-model="form.companyName"
                  label="Nama Perusahaan"
                  placeholder="PT Contoh Sejahtera"
                  :rules="[requiredValidator]"
                />
              </VCol>
              <VCol
                cols="12"
                md="4"
              >
                <AppTextField
                  v-model="form.industry"
                  label="Industri"
                  placeholder="Properti / Gedung"
                />
              </VCol>
              <VCol
                cols="12"
                md="4"
              >
                <AppTextField
                  v-model="form.npwp"
                  label="NPWP"
                  placeholder="00.000.000.0-000.000"
                />
              </VCol>
              <VCol
                cols="12"
                md="4"
              >
                <AppTextField
                  v-model="form.city"
                  label="Kota"
                  placeholder="Jakarta Selatan"
                />
              </VCol>
              <VCol
                cols="12"
                md="4"
              >
                <AppTextField
                  v-model="form.phone"
                  label="Telepon Kantor"
                  placeholder="021-xxxxxxx"
                />
              </VCol>
              <VCol
                cols="12"
                md="6"
              >
                <AppTextField
                  v-model="form.email"
                  label="Email Perusahaan"
                  type="email"
                />
              </VCol>
              <VCol
                cols="12"
                md="6"
              >
                <AppTextField
                  v-model="form.billingAddress"
                  label="Alamat Penagihan"
                />
              </VCol>
              <VCol cols="12">
                <AppTextField
                  v-model="form.siteAddress"
                  label="Alamat Lokasi / Site"
                />
              </VCol>
            </VRow>

            <VDivider class="my-4" />

            <div class="d-flex justify-space-between align-center mb-3">
              <h6 class="text-h6">
                Daftar Kontak PIC
              </h6>
              <VBtn
                size="small"
                variant="tonal"
                prepend-icon="tabler-plus"
                @click="addContact"
              >
                Tambah PIC
              </VBtn>
            </div>

            <VCard
              v-for="(contact, idx) in form.contacts"
              :key="idx"
              variant="outlined"
              class="mb-3 pa-3"
            >
              <VRow dense>
                <VCol
                  cols="12"
                  sm="6"
                  md="3"
                >
                  <AppTextField
                    v-model="contact.name"
                    label="Nama PIC"
                    placeholder="Nama"
                  />
                </VCol>
                <VCol
                  cols="12"
                  sm="6"
                  md="3"
                >
                  <AppTextField
                    v-model="contact.role"
                    label="Jabatan / Divisi"
                    placeholder="IT / Procurement"
                  />
                </VCol>
                <VCol
                  cols="12"
                  sm="6"
                  md="3"
                >
                  <AppTextField
                    v-model="contact.phone"
                    label="No. HP"
                  />
                </VCol>
                <VCol
                  cols="12"
                  sm="6"
                  md="3"
                >
                  <AppTextField
                    v-model="contact.email"
                    label="Email"
                  />
                </VCol>
                <VCol
                  cols="12"
                  class="d-flex justify-space-between align-center"
                >
                  <VCheckbox
                    v-model="contact.isPrimary"
                    label="Kontak Utama"
                    density="compact"
                    hide-details
                  />
                  <VBtn
                    v-if="form.contacts.length > 1"
                    size="x-small"
                    color="error"
                    variant="text"
                    @click="removeContact(idx)"
                  >
                    Hapus PIC
                  </VBtn>
                </VCol>
              </VRow>
            </VCard>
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
            Simpan Klien
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Konfirmasi Hapus -->
    <VDialog
      v-model="isDeleteDialogOpen"
      max-width="420"
    >
      <VCard title="Hapus Klien?">
        <VCardText>
          Apakah Anda yakin ingin menghapus klien <strong>{{ deletingClient?.companyName }}</strong>?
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
