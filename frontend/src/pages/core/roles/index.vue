<script setup>
import { useAuthStore } from '@/stores/auth'
import { useCoreStore } from '@/stores/core'
import { PERMISSION_GROUPS } from '@/utils/permissions'
import { getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'core:role:read',
  },
})

const authStore = useAuthStore()
const coreStore = useCoreStore()

const isFormDialogOpen = ref(false)
const isDeleteDialogOpen = ref(false)
const isEditMode = ref(false)
const submitting = ref(false)
const formRef = ref()
const deletingRole = ref(null)
const snackbar = ref({ show: false, color: 'success', text: '' })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const form = ref({
  id: null,
  code: '',
  name: '',
  description: '',
  permissions: [],
  isSystem: false,
})

const loadRoles = async () => {
  try {
    await coreStore.fetchRoles({ limit: 100 })
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat daftar role'), 'error')
  }
}

const openCreateDialog = () => {
  isEditMode.value = false
  form.value = {
    id: null,
    code: '',
    name: '',
    description: '',
    permissions: [],
    isSystem: false,
  }
  isFormDialogOpen.value = true
}

const openEditDialog = role => {
  isEditMode.value = true
  form.value = {
    id: role._id,
    code: role.code,
    name: role.name,
    description: role.description || '',
    permissions: [...(role.permissions || [])],
    isSystem: role.isSystem,
  }
  isFormDialogOpen.value = true
}

const isGroupFullySelected = group => {
  return group.permissions.every(p => form.value.permissions.includes(p.key))
}

const toggleGroup = group => {
  const keys = group.permissions.map(p => p.key)
  if (isGroupFullySelected(group)) {
    form.value.permissions = form.value.permissions.filter(p => !keys.includes(p))
  } else {
    form.value.permissions = Array.from(new Set([...form.value.permissions, ...keys]))
  }
}

const submitForm = async () => {
  const { valid } = await formRef.value.validate()
  if (!valid)
    return

  submitting.value = true
  try {
    if (isEditMode.value) {
      await coreStore.updateRole(form.value.id, {
        name: form.value.name,
        description: form.value.description,
        permissions: form.value.permissions,
      })
      showToast('Role berhasil diperbarui')
    } else {
      await coreStore.createRole({
        code: form.value.code,
        name: form.value.name,
        description: form.value.description,
        permissions: form.value.permissions,
      })
      showToast('Role baru berhasil dibuat')
    }

    isFormDialogOpen.value = false
    await loadRoles()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan role'), 'error')
  } finally {
    submitting.value = false
  }
}

const confirmDelete = role => {
  deletingRole.value = role
  isDeleteDialogOpen.value = true
}

const handleDelete = async () => {
  if (!deletingRole.value)
    return

  submitting.value = true
  try {
    await coreStore.deleteRole(deletingRole.value._id)
    showToast('Role berhasil dihapus')
    isDeleteDialogOpen.value = false
    await loadRoles()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus role'), 'error')
  } finally {
    submitting.value = false
  }
}

onMounted(loadRoles)
</script>

<template>
  <section>
    <div class="d-flex flex-wrap justify-space-between align-center gap-4 mb-6">
      <div>
        <h4 class="text-h4">
          Role &amp; Matriks Permission
        </h4>
        <p class="text-body-2 mb-0 text-medium-emphasis">
          Atur hak akses granular per divisi untuk setiap role pengguna NCM.
        </p>
      </div>

      <VBtn
        v-if="authStore.can('core:role:create')"
        prepend-icon="tabler-plus"
        @click="openCreateDialog"
      >
        Tambah Role
      </VBtn>
    </div>

    <VProgressLinear
      v-if="coreStore.loading"
      indeterminate
      color="primary"
      class="mb-4"
    />

    <VRow>
      <VCol
        v-for="role in coreStore.roles"
        :key="role._id"
        cols="12"
        sm="6"
        lg="4"
      >
        <VCard class="h-100 d-flex flex-column">
          <VCardText class="flex-grow-1">
            <div class="d-flex justify-space-between align-center mb-2">
              <span class="text-body-2 text-medium-emphasis">
                Total {{ role.userCount || 0 }} pengguna
              </span>
              <VChip
                v-if="role.isSystem"
                size="x-small"
                color="info"
                variant="tonal"
              >
                Sistem
              </VChip>
            </div>

            <h5 class="text-h5 mb-1">
              {{ role.name }}
            </h5>
            <div class="text-caption text-disabled mb-2">
              Kode: <code>{{ role.code }}</code>
            </div>
            <p class="text-body-2 text-medium-emphasis mb-3">
              {{ role.description || 'Tidak ada deskripsi' }}
            </p>

            <VChip
              size="small"
              color="primary"
              variant="tonal"
            >
              {{ role.permissions?.includes('*') ? 'Akses Penuh (*)' : `${role.permissions?.length || 0} permission` }}
            </VChip>
          </VCardText>

          <VDivider />

          <VCardActions class="justify-space-between px-4 py-2">
            <VBtn
              v-if="authStore.can('core:role:update')"
              variant="text"
              size="small"
              prepend-icon="tabler-edit"
              @click="openEditDialog(role)"
            >
              Edit Permission
            </VBtn>
            <VBtn
              v-if="authStore.can('core:role:delete') && !role.isSystem"
              variant="text"
              size="small"
              color="error"
              icon="tabler-trash"
              @click="confirmDelete(role)"
            />
          </VCardActions>
        </VCard>
      </VCol>
    </VRow>

    <!-- Dialog Tambah / Edit Role & Matriks Permission -->
    <VDialog
      v-model="isFormDialogOpen"
      max-width="920"
      scrollable
    >
      <VCard :title="isEditMode ? `Edit Role: ${form.name}` : 'Tambah Role Custom Baru'">
        <VCardText style="max-height: 75vh;">
          <VForm
            ref="formRef"
            @submit.prevent="submitForm"
          >
            <VRow>
              <VCol
                cols="12"
                md="4"
              >
                <AppTextField
                  v-model="form.code"
                  label="Kode Role"
                  placeholder="contoh: sales_lead"
                  :disabled="isEditMode"
                  :rules="[requiredValidator]"
                />
              </VCol>
              <VCol
                cols="12"
                md="8"
              >
                <AppTextField
                  v-model="form.name"
                  label="Nama Role"
                  placeholder="Contoh: Sales Supervisor"
                  :rules="[requiredValidator]"
                />
              </VCol>
              <VCol cols="12">
                <AppTextField
                  v-model="form.description"
                  label="Deskripsi"
                  placeholder="Ringkasan cakupan akses role ini"
                />
              </VCol>
            </VRow>

            <VDivider class="my-4" />

            <div class="d-flex justify-space-between align-center mb-3">
              <h6 class="text-h6">
                Matriks Permission Per Divisi
              </h6>
              <VChip
                v-if="form.permissions.includes('*')"
                color="warning"
                size="small"
              >
                Wildcard (*) — Akses Penuh Semua Modul
              </VChip>
            </div>

            <div
              v-if="!form.permissions.includes('*')"
              class="d-flex flex-column gap-4"
            >
              <VCard
                v-for="group in PERMISSION_GROUPS"
                :key="group.module"
                variant="outlined"
              >
                <VCardText class="pb-2">
                  <div class="d-flex justify-space-between align-center mb-2">
                    <span class="font-weight-semibold text-body-1">{{ group.label }}</span>
                    <VBtn
                      size="x-small"
                      variant="tonal"
                      @click="toggleGroup(group)"
                    >
                      {{ isGroupFullySelected(group) ? 'Hapus Semua' : 'Pilih Semua' }}
                    </VBtn>
                  </div>
                  <VRow dense>
                    <VCol
                      v-for="perm in group.permissions"
                      :key="perm.key"
                      cols="12"
                      sm="6"
                      md="4"
                    >
                      <VCheckbox
                        v-model="form.permissions"
                        :value="perm.key"
                        :label="perm.label"
                        density="compact"
                        hide-details
                      />
                    </VCol>
                  </VRow>
                </VCardText>
              </VCard>
            </div>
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
            Simpan Role
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Konfirmasi Hapus -->
    <VDialog
      v-model="isDeleteDialogOpen"
      max-width="420"
    >
      <VCard title="Hapus Role?">
        <VCardText>
          Apakah Anda yakin ingin menghapus role <strong>{{ deletingRole?.name }}</strong>?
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
