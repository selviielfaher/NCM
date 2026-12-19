<script setup>
import { useAuthStore } from '@/stores/auth'
import { useCoreStore } from '@/stores/core'
import { formatDateTime, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'core:user:read',
  },
})

const authStore = useAuthStore()
const coreStore = useCoreStore()

const search = ref('')
const selectedRole = ref(null)
const selectedStatus = ref(null)
const page = ref(1)
const itemsPerPage = ref(20)
const sortBy = ref([{ key: 'createdAt', order: 'desc' }])

const isFormDialogOpen = ref(false)
const isDeleteDialogOpen = ref(false)
const isEditMode = ref(false)
const submitting = ref(false)
const formRef = ref()
const deletingUser = ref(null)

const snackbar = ref({ show: false, color: 'success', text: '' })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const form = ref({
  id: null,
  name: '',
  email: '',
  phone: '',
  password: '',
  roles: [],
  isActive: true,
})

const headers = [
  { title: 'Nama & Email', key: 'name', sortable: true },
  { title: 'Telepon', key: 'phone', sortable: false },
  { title: 'Role', key: 'roles', sortable: false },
  { title: 'Status', key: 'isActive', sortable: false },
  { title: 'Login Terakhir', key: 'lastLoginAt', sortable: true },
  { title: 'Aksi', key: 'actions', sortable: false, align: 'end' },
]

const statusOptions = [
  { title: 'Aktif', value: 'true' },
  { title: 'Nonaktif', value: 'false' },
]

const roleOptions = computed(() =>
  coreStore.roles.map(r => ({ title: r.name, value: r._id, code: r.code })),
)

const loadUsers = async () => {
  const sortItem = sortBy.value?.[0]
  try {
    await coreStore.fetchUsers({
      page: page.value,
      limit: itemsPerPage.value,
      search: search.value || undefined,
      role: selectedRole.value || undefined,
      isActive: selectedStatus.value ?? undefined,
      sortBy: sortItem?.key || 'createdAt',
      sortOrder: sortItem?.order || 'desc',
    })
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat daftar pengguna'), 'error')
  }
}

let searchTimer
watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    loadUsers()
  }, 400)
})

watch([selectedRole, selectedStatus], () => {
  page.value = 1
  loadUsers()
})

const onTableOptionsUpdate = options => {
  page.value = options.page
  itemsPerPage.value = options.itemsPerPage
  sortBy.value = options.sortBy
  loadUsers()
}

const openCreateDialog = () => {
  isEditMode.value = false
  form.value = {
    id: null,
    name: '',
    email: '',
    phone: '',
    password: '',
    roles: [],
    isActive: true,
  }
  isFormDialogOpen.value = true
}

const openEditDialog = user => {
  isEditMode.value = true
  form.value = {
    id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    password: '',
    roles: (user.roles || []).map(r => r._id || r),
    isActive: user.isActive,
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
      name: form.value.name,
      email: form.value.email,
      phone: form.value.phone,
      roles: form.value.roles,
      isActive: form.value.isActive,
    }
    if (form.value.password)
      payload.password = form.value.password

    if (isEditMode.value) {
      await coreStore.updateUser(form.value.id, payload)
      showToast('Data pengguna berhasil diperbarui')
    } else {
      await coreStore.createUser(payload)
      showToast('Pengguna baru berhasil ditambahkan')
    }

    isFormDialogOpen.value = false
    await loadUsers()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan data pengguna'), 'error')
  } finally {
    submitting.value = false
  }
}

const confirmDelete = user => {
  deletingUser.value = user
  isDeleteDialogOpen.value = true
}

const handleDelete = async () => {
  if (!deletingUser.value)
    return

  submitting.value = true
  try {
    await coreStore.deleteUser(deletingUser.value._id)
    showToast('Pengguna berhasil dihapus')
    isDeleteDialogOpen.value = false
    await loadUsers()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus pengguna'), 'error')
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  if (authStore.can('core:role:read')) {
    try {
      await coreStore.fetchRoles({ limit: 100 })
    } catch {
      // Abaikan jika gagal memuat daftar role
    }
  }
  await loadUsers()
})
</script>

<template>
  <section>
    <VCard>
      <VCardText class="d-flex flex-wrap justify-space-between align-center gap-4">
        <div>
          <h4 class="text-h4">
            Manajemen Pengguna
          </h4>
          <p class="text-body-2 mb-0 text-medium-emphasis">
            Kelola akun pengguna, penugasan role, dan status aktif akses NCM.
          </p>
        </div>

        <VBtn
          v-if="authStore.can('core:user:create')"
          prepend-icon="tabler-plus"
          @click="openCreateDialog"
        >
          Tambah Pengguna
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
              placeholder="Cari nama, email, atau nomor telepon..."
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
              v-model="selectedRole"
              :items="roleOptions"
              placeholder="Filter Role"
              clearable
            />
          </VCol>
          <VCol
            cols="12"
            sm="6"
            md="3"
          >
            <AppSelect
              v-model="selectedStatus"
              :items="statusOptions"
              placeholder="Filter Status"
              clearable
            />
          </VCol>
        </VRow>
      </VCardText>

      <VDataTableServer
        v-model:items-per-page="itemsPerPage"
        v-model:page="page"
        v-model:sort-by="sortBy"
        :headers="headers"
        :items="coreStore.users"
        :items-length="coreStore.usersMeta.total"
        :loading="coreStore.loading"
        class="text-no-wrap"
        @update:options="onTableOptionsUpdate"
      >
        <template #item.name="{ item }">
          <div class="d-flex align-center gap-x-3 py-2">
            <VAvatar
              size="34"
              color="primary"
              variant="tonal"
            >
              <VIcon icon="tabler-user" />
            </VAvatar>
            <div>
              <div class="font-weight-medium">
                {{ item.name }}
              </div>
              <div class="text-body-2 text-medium-emphasis">
                {{ item.email }}
              </div>
            </div>
          </div>
        </template>

        <template #item.phone="{ item }">
          <span>{{ item.phone || '-' }}</span>
        </template>

        <template #item.roles="{ item }">
          <div class="d-flex flex-wrap gap-1">
            <VChip
              v-for="role in item.roles || []"
              :key="role._id"
              size="small"
              color="primary"
              variant="tonal"
            >
              {{ role.name }}
            </VChip>
          </div>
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

        <template #item.lastLoginAt="{ item }">
          <span>{{ formatDateTime(item.lastLoginAt) }}</span>
        </template>

        <template #item.actions="{ item }">
          <VBtn
            v-if="authStore.can('core:user:update')"
            icon
            variant="text"
            size="small"
            color="medium-emphasis"
            @click="openEditDialog(item)"
          >
            <VIcon icon="tabler-edit" />
          </VBtn>
          <VBtn
            v-if="authStore.can('core:user:delete') && item._id !== authStore.user?.id"
            icon
            variant="text"
            size="small"
            color="error"
            @click="confirmDelete(item)"
          >
            <VIcon icon="tabler-trash" />
          </VBtn>
        </template>

        <template #no-data>
          <div class="py-8 text-center text-medium-emphasis">
            Belum ada data pengguna yang sesuai filter.
          </div>
        </template>
      </VDataTableServer>
    </VCard>

    <!-- Dialog Tambah / Edit Pengguna -->
    <VDialog
      v-model="isFormDialogOpen"
      max-width="560"
    >
      <VCard :title="isEditMode ? 'Edit Pengguna' : 'Tambah Pengguna Baru'">
        <VCardText>
          <VForm
            ref="formRef"
            @submit.prevent="submitForm"
          >
            <VRow>
              <VCol cols="12">
                <AppTextField
                  v-model="form.name"
                  label="Nama Lengkap"
                  placeholder="Contoh: Budi Santoso"
                  :rules="[requiredValidator]"
                />
              </VCol>
              <VCol cols="12">
                <AppTextField
                  v-model="form.email"
                  label="Email"
                  type="email"
                  placeholder="budi@nirtara.co.id"
                  :rules="[requiredValidator, emailValidator]"
                />
              </VCol>
              <VCol cols="12">
                <AppTextField
                  v-model="form.phone"
                  label="Nomor Telepon"
                  placeholder="0812xxxxxxxx"
                />
              </VCol>
              <VCol cols="12">
                <AppTextField
                  v-model="form.password"
                  :label="isEditMode ? 'Password Baru (kosongkan jika tidak diubah)' : 'Password'"
                  type="password"
                  placeholder="Minimal 6 karakter"
                  :rules="isEditMode ? [] : [requiredValidator]"
                />
              </VCol>
              <VCol cols="12">
                <AppSelect
                  v-model="form.roles"
                  :items="roleOptions"
                  label="Role"
                  placeholder="Pilih role pengguna"
                  multiple
                  chips
                  closable-chips
                  :rules="[v => (v && v.length > 0) || 'Minimal pilih 1 role']"
                />
              </VCol>
              <VCol cols="12">
                <VSwitch
                  v-model="form.isActive"
                  label="Akun Aktif"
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
            Simpan
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Konfirmasi Hapus -->
    <VDialog
      v-model="isDeleteDialogOpen"
      max-width="420"
    >
      <VCard title="Hapus Pengguna?">
        <VCardText>
          Apakah Anda yakin ingin menghapus pengguna <strong>{{ deletingUser?.name }}</strong>? Sesi aktif pengguna ini akan langsung dicabut.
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
