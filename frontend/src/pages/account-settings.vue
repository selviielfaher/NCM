<script setup>
import { useAuthStore } from '@/stores/auth'
import { getErrorMessage } from '@/utils/formatters'

const authStore = useAuthStore()

const activeTab = ref('profile')
const profileFormRef = ref()
const passwordFormRef = ref()
const snackbar = ref({ show: false, color: 'success', text: '' })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const profileForm = ref({
  name: authStore.user?.name || '',
  email: authStore.user?.email || '',
  phone: authStore.user?.phone || '',
})

const passwordForm = ref({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
})

const showCurrent = ref(false)
const showNew = ref(false)
const showConfirm = ref(false)

const saveProfile = async () => {
  const { valid } = await profileFormRef.value.validate()
  if (!valid)
    return

  try {
    await authStore.updateProfile({
      name: profileForm.value.name,
      phone: profileForm.value.phone,
    })
    showToast('Profil akun berhasil diperbarui')
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memperbarui profil'), 'error')
  }
}

const savePassword = async () => {
  const { valid } = await passwordFormRef.value.validate()
  if (!valid)
    return

  if (passwordForm.value.newPassword !== passwordForm.value.confirmPassword) {
    showToast('Konfirmasi password baru tidak sama', 'error')
    return
  }

  try {
    await authStore.changePassword({
      currentPassword: passwordForm.value.currentPassword,
      newPassword: passwordForm.value.newPassword,
    })
    passwordForm.value = { currentPassword: '', newPassword: '', confirmPassword: '' }
    showToast('Password berhasil diubah')
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengubah password'), 'error')
  }
}

onMounted(async () => {
  try {
    const me = await authStore.fetchMe()
    profileForm.value = {
      name: me.name || '',
      email: me.email || '',
      phone: me.phone || '',
    }
  } catch {
    // Gunakan data cache lokal jika fetchMe gagal
  }
})
</script>

<template>
  <section>
    <div class="d-flex flex-wrap align-center justify-space-between gap-3 mb-4">
      <h4 class="text-h4">
        Pengaturan Akun
      </h4>
      <VBtn
        variant="tonal"
        prepend-icon="tabler-user-circle"
        to="/profile"
      >
        Lihat Halaman Profil
      </VBtn>
    </div>

    <VTabs
      v-model="activeTab"
      class="v-tabs-pill mb-4"
    >
      <VTab value="profile">
        <VIcon
          icon="tabler-user"
          size="20"
          class="me-2"
        />
        Profil
      </VTab>
      <VTab value="security">
        <VIcon
          icon="tabler-lock"
          size="20"
          class="me-2"
        />
        Keamanan &amp; Password
      </VTab>
    </VTabs>

    <VWindow v-model="activeTab">
      <VWindowItem value="profile">
        <VCard title="Informasi Profil">
          <VCardText>
            <VForm
              ref="profileFormRef"
              @submit.prevent="saveProfile"
            >
              <VRow>
                <VCol
                  cols="12"
                  md="6"
                >
                  <AppTextField
                    v-model="profileForm.name"
                    label="Nama Lengkap"
                    :rules="[requiredValidator]"
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="6"
                >
                  <AppTextField
                    v-model="profileForm.email"
                    label="Email"
                    disabled
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="6"
                >
                  <AppTextField
                    v-model="profileForm.phone"
                    label="Nomor Telepon"
                    placeholder="0812xxxxxxxx"
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="6"
                >
                  <div class="text-body-2 mb-2">
                    Role Aktif
                  </div>
                  <div class="d-flex flex-wrap gap-2">
                    <VChip
                      v-for="role in authStore.user?.roles || []"
                      :key="role.id"
                      color="primary"
                      variant="tonal"
                    >
                      {{ role.name }}
                    </VChip>
                  </div>
                </VCol>
                <VCol cols="12">
                  <VBtn
                    type="submit"
                    :loading="authStore.loading"
                  >
                    Simpan Perubahan
                  </VBtn>
                </VCol>
              </VRow>
            </VForm>
          </VCardText>
        </VCard>
      </VWindowItem>

      <VWindowItem value="security">
        <VCard title="Ganti Password">
          <VCardText>
            <VForm
              ref="passwordFormRef"
              @submit.prevent="savePassword"
            >
              <VRow>
                <VCol
                  cols="12"
                  md="6"
                >
                  <AppTextField
                    v-model="passwordForm.currentPassword"
                    label="Password Saat Ini"
                    :type="showCurrent ? 'text' : 'password'"
                    :append-inner-icon="showCurrent ? 'tabler-eye-off' : 'tabler-eye'"
                    :rules="[requiredValidator]"
                    @click:append-inner="showCurrent = !showCurrent"
                  />
                </VCol>
              </VRow>
              <VRow>
                <VCol
                  cols="12"
                  md="6"
                >
                  <AppTextField
                    v-model="passwordForm.newPassword"
                    label="Password Baru"
                    :type="showNew ? 'text' : 'password'"
                    :append-inner-icon="showNew ? 'tabler-eye-off' : 'tabler-eye'"
                    :rules="[requiredValidator, v => v.length >= 6 || 'Minimal 6 karakter']"
                    @click:append-inner="showNew = !showNew"
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="6"
                >
                  <AppTextField
                    v-model="passwordForm.confirmPassword"
                    label="Konfirmasi Password Baru"
                    :type="showConfirm ? 'text' : 'password'"
                    :append-inner-icon="showConfirm ? 'tabler-eye-off' : 'tabler-eye'"
                    :rules="[requiredValidator]"
                    @click:append-inner="showConfirm = !showConfirm"
                  />
                </VCol>
                <VCol cols="12">
                  <VBtn
                    type="submit"
                    :loading="authStore.loading"
                  >
                    Ubah Password
                  </VBtn>
                </VCol>
              </VRow>
            </VForm>
          </VCardText>
        </VCard>
      </VWindowItem>
    </VWindow>

    <VSnackbar
      v-model="snackbar.show"
      :color="snackbar.color"
      location="top end"
    >
      {{ snackbar.text }}
    </VSnackbar>
  </section>
</template>
