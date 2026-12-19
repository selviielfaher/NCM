<script setup>
import profileBanner from '@images/pages/ncm-profile-iot-banner.jpg'
import nirtaraLogo from '@images/nirtara-logo.png'
import { useAuthStore } from '@/stores/auth'
import coreService from '@/services/core.service'
import { API_BASE_URL } from '@/utils/api'
import { PERMISSION_GROUPS } from '@/utils/permissions'
import { formatDate, formatDateTime, getErrorMessage } from '@/utils/formatters'

const authStore = useAuthStore()

const activeTab = ref('overview')
const loadingProfile = ref(false)
const uploadingAvatar = ref(false)
const showSensitive = ref(false)
const avatarInputRef = ref()
const profileFormRef = ref()
const passwordFormRef = ref()
const snackbar = ref({ show: false, color: 'success', text: '' })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '')
const resolveFileUrl = url => (url && !url.startsWith('http') ? `${backendOrigin}${url}` : url)

const user = computed(() => authStore.user || {})
const employee = computed(() => user.value?.employee || null)

const initials = computed(() => {
  const parts = String(user.value?.name || 'U').trim().split(/\s+/)
  return parts.slice(0, 2).map(p => p[0]?.toUpperCase() || '').join('') || 'U'
})

const profileForm = ref({
  name: user.value?.name || '',
  email: user.value?.email || '',
  phone: user.value?.phone || '',
})

const passwordForm = ref({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
})

const showCurrent = ref(false)
const showNew = ref(false)
const showConfirm = ref(false)

const departmentLabels = {
  sales: 'Sales & Marketing',
  project: 'Project Management',
  engineering: 'Engineering',
  warehouse: 'Warehouse & Inventory',
  finance: 'Finance & Accounting',
  hr: 'HRIS & GA',
  management: 'Management / BoD',
}

const employmentTypeLabels = {
  permanent: 'Karyawan Tetap',
  contract: 'Kontrak',
  probation: 'Probation',
  freelance: 'Freelance',
}

const maskValue = value => {
  if (!value)
    return '-'
  if (showSensitive.value)
    return value
  const str = String(value)
  if (str.length <= 4)
    return '••••'
  return `${'•'.repeat(Math.max(4, str.length - 4))}${str.slice(-4)}`
}

const permissionSummary = computed(() => {
  const perms = authStore.permissions || []
  const isSuperAll = perms.includes('*')

  return PERMISSION_GROUPS.map(group => {
    const granted = isSuperAll
      ? group.permissions
      : group.permissions.filter(p => authStore.can(p.key))

    return {
      module: group.module,
      label: group.label,
      grantedCount: granted.length,
      totalCount: group.permissions.length,
      granted,
    }
  }).filter(g => g.grantedCount > 0)
})

const quickLinks = computed(() => {
  const links = []
  if (authStore.can('hris:attendance:create'))
    links.push({ title: 'Absensi GPS', subtitle: 'Check-In / Check-Out harian', icon: 'tabler-map-pin-check', color: 'primary', to: '/hris/attendances/clock' })
  if (authStore.can('project:task:read'))
    links.push({ title: 'Tugas Proyek Saya', subtitle: 'Daftar task yang ditugaskan', icon: 'tabler-checklist', color: 'info', to: '/project/tasks/my-tasks' })
  if (authStore.can('hris:attendance:create'))
    links.push({ title: 'Slip Gaji Saya', subtitle: 'Lihat riwayat slip gaji', icon: 'tabler-file-certificate', color: 'success', to: '/hris/my-payslips' })
  if (authStore.can('hris:leave:read'))
    links.push({ title: 'Cuti & Izin', subtitle: 'Ajukan atau cek status cuti', icon: 'tabler-beach', color: 'warning', to: '/hris/leaves' })
  links.push({ title: 'Pengaturan Akun', subtitle: 'Kelola preferensi akun', icon: 'tabler-user-cog', color: 'secondary', to: '/account-settings' })
  return links
})

const syncFormFromUser = u => {
  profileForm.value = {
    name: u?.name || '',
    email: u?.email || '',
    phone: u?.phone || '',
  }
}

const loadProfile = async () => {
  loadingProfile.value = true
  try {
    const me = await authStore.fetchMe()
    syncFormFromUser(me)
  } catch (err) {
    syncFormFromUser(authStore.user)
    showToast(getErrorMessage(err, 'Gagal memuat profil terbaru'), 'error')
  } finally {
    loadingProfile.value = false
  }
}

const handleAvatarUpload = async event => {
  const file = event.target?.files?.[0]
  if (!file)
    return

  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    showToast('Foto profil harus berformat JPG, PNG, atau WebP', 'error')
    event.target.value = ''
    return
  }

  uploadingAvatar.value = true
  try {
    const uploadRes = await coreService.uploadFile(file, 'core')
    const updated = await authStore.updateProfile({ avatarUrl: uploadRes.data.url })
    syncFormFromUser(updated)
    showToast('Foto profil berhasil diperbarui')
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengunggah foto profil'), 'error')
  } finally {
    uploadingAvatar.value = false
    event.target.value = ''
  }
}

const removeAvatar = async () => {
  uploadingAvatar.value = true
  try {
    const updated = await authStore.updateProfile({ avatarUrl: null })
    syncFormFromUser(updated)
    showToast('Foto profil berhasil dihapus')
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus foto profil'), 'error')
  } finally {
    uploadingAvatar.value = false
  }
}

const saveProfile = async () => {
  const { valid } = await profileFormRef.value.validate()
  if (!valid)
    return

  try {
    const updated = await authStore.updateProfile({
      name: profileForm.value.name,
      phone: profileForm.value.phone,
    })
    syncFormFromUser(updated)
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

onMounted(loadProfile)
</script>

<template>
  <section>
    <input
      ref="avatarInputRef"
      type="file"
      accept=".jpg,.jpeg,.png,.webp"
      class="d-none"
      @change="handleAvatarUpload"
    >

    <!-- Header Banner & Avatar Card (Adapted from Vuexy UserProfileHeader) -->
    <VCard class="mb-5">
      <div class="position-relative">
        <VImg
          :src="profileBanner"
          min-height="150"
          max-height="210"
          cover
        />
        <div class="profile-brand-badge">
          <img
            :src="nirtaraLogo"
            alt="NIRTARA"
            class="profile-brand-logo"
          >
        </div>
      </div>

      <VCardText class="d-flex align-bottom flex-sm-row flex-column justify-center gap-x-6 pb-5">
        <div class="d-flex h-0 position-relative mx-auto mx-sm-0">
          <VAvatar
            rounded
            size="120"
            :color="!user.avatarUrl ? 'primary' : undefined"
            :variant="!user.avatarUrl ? 'tonal' : undefined"
            class="user-profile-avatar mx-auto"
          >
            <VImg
              v-if="user.avatarUrl"
              :src="resolveFileUrl(user.avatarUrl)"
              cover
            />
            <span
              v-else
              class="text-h2 font-weight-bold"
            >
              {{ initials }}
            </span>
          </VAvatar>

          <VBtn
            icon
            size="x-small"
            color="primary"
            class="avatar-upload-btn"
            :loading="uploadingAvatar"
            title="Ganti Foto Profil"
            @click="avatarInputRef.click()"
          >
            <VIcon
              icon="tabler-camera"
              size="15"
            />
          </VBtn>
        </div>

        <div class="user-profile-info w-100 mt-16 pt-6 pt-sm-0 mt-sm-0">
          <div class="d-flex flex-wrap align-center justify-center justify-sm-start gap-2 mb-2">
            <h4 class="text-h4 font-weight-medium">
              {{ user.name || 'Pengguna NCM' }}
            </h4>
            <VChip
              :color="user.isActive !== false ? 'success' : 'error'"
              size="small"
              variant="tonal"
            >
              {{ user.isActive !== false ? 'Aktif' : 'Nonaktif' }}
            </VChip>
          </div>

          <div class="d-flex align-center justify-center justify-sm-space-between flex-wrap gap-4">
            <div class="d-flex flex-wrap justify-center justify-sm-start flex-grow-1 gap-x-6 gap-y-2">
              <span class="d-flex gap-x-2 align-center">
                <VIcon
                  size="20"
                  icon="tabler-shield"
                  color="primary"
                />
                <span class="text-body-2 font-weight-medium">
                  {{ authStore.primaryRoleName }}
                </span>
              </span>

              <span
                v-if="employee?.department"
                class="d-flex gap-x-2 align-center"
              >
                <VIcon
                  size="20"
                  icon="tabler-building"
                />
                <span class="text-body-2">
                  {{ departmentLabels[employee.department] || employee.department }}
                </span>
              </span>

              <span
                v-if="employee?.position"
                class="d-flex gap-x-2 align-center"
              >
                <VIcon
                  size="20"
                  icon="tabler-briefcase"
                />
                <span class="text-body-2">
                  {{ employee.position }}
                </span>
              </span>

              <span class="d-flex gap-x-2 align-center">
                <VIcon
                  size="20"
                  icon="tabler-clock"
                />
                <span class="text-body-2">
                  Login terakhir: {{ user.lastLoginAt ? formatDateTime(user.lastLoginAt) : '-' }}
                </span>
              </span>
            </div>

            <div class="d-flex gap-2">
              <VBtn
                variant="tonal"
                prepend-icon="tabler-edit"
                @click="activeTab = 'edit'"
              >
                Edit Profil
              </VBtn>
              <VBtn
                variant="outlined"
                color="secondary"
                prepend-icon="tabler-lock"
                @click="activeTab = 'security'"
              >
                Password
              </VBtn>
            </div>
          </div>
        </div>
      </VCardText>
    </VCard>

    <VProgressLinear
      v-if="loadingProfile"
      indeterminate
      color="primary"
      class="mb-4"
    />

    <!-- Navigation Tabs -->
    <VTabs
      v-model="activeTab"
      class="v-tabs-pill mb-4"
    >
      <VTab value="overview">
        <VIcon
          icon="tabler-user-check"
          size="19"
          start
        />
        Ringkasan
      </VTab>
      <VTab value="edit">
        <VIcon
          icon="tabler-user-edit"
          size="19"
          start
        />
        Edit Profil &amp; Foto
      </VTab>
      <VTab value="security">
        <VIcon
          icon="tabler-lock"
          size="19"
          start
        />
        Keamanan &amp; Password
      </VTab>
    </VTabs>

    <VWindow
      v-model="activeTab"
      class="disable-tab-transition"
    >
      <!-- Tab 1: Ringkasan Profil -->
      <VWindowItem value="overview">
        <VRow>
          <!-- Kolom Kiri: Info Akun & Kepegawaian -->
          <VCol
            cols="12"
            md="5"
            lg="4"
          >
            <VCard
              title="Informasi Akun"
              class="mb-5"
            >
              <VCardText>
                <VList
                  density="compact"
                  class="pa-0"
                >
                  <VListItem class="px-0">
                    <template #prepend>
                      <VIcon
                        icon="tabler-user"
                        size="19"
                        class="me-2 text-medium-emphasis"
                      />
                    </template>
                    <VListItemTitle class="text-body-2">
                      <span class="font-weight-semibold">Nama:</span> {{ user.name || '-' }}
                    </VListItemTitle>
                  </VListItem>

                  <VListItem class="px-0">
                    <template #prepend>
                      <VIcon
                        icon="tabler-mail"
                        size="19"
                        class="me-2 text-medium-emphasis"
                      />
                    </template>
                    <VListItemTitle class="text-body-2">
                      <span class="font-weight-semibold">Email:</span> {{ user.email || '-' }}
                    </VListItemTitle>
                  </VListItem>

                  <VListItem class="px-0">
                    <template #prepend>
                      <VIcon
                        icon="tabler-phone"
                        size="19"
                        class="me-2 text-medium-emphasis"
                      />
                    </template>
                    <VListItemTitle class="text-body-2">
                      <span class="font-weight-semibold">Telepon:</span> {{ user.phone || '-' }}
                    </VListItemTitle>
                  </VListItem>

                  <VListItem class="px-0">
                    <template #prepend>
                      <VIcon
                        icon="tabler-calendar"
                        size="19"
                        class="me-2 text-medium-emphasis"
                      />
                    </template>
                    <VListItemTitle class="text-body-2">
                      <span class="font-weight-semibold">Terdaftar:</span> {{ user.createdAt ? formatDate(user.createdAt) : '-' }}
                    </VListItemTitle>
                  </VListItem>
                </VList>

                <VDivider class="my-3" />

                <div class="text-caption text-medium-emphasis mb-2">
                  Role Aktif
                </div>
                <div class="d-flex flex-wrap gap-2">
                  <VChip
                    v-for="role in user.roles || []"
                    :key="role.id"
                    color="primary"
                    size="small"
                    variant="tonal"
                  >
                    {{ role.name }}
                  </VChip>
                </div>
              </VCardText>
            </VCard>

            <!-- Data Kepegawaian (Jika Terhubung ke HRIS) -->
            <VCard
              v-if="employee"
              title="Data Kepegawaian"
              class="mb-5"
            >
              <VCardText>
                <div class="d-flex flex-column gap-2 text-body-2">
                  <div class="d-flex justify-space-between">
                    <span class="text-medium-emphasis">NIK Karyawan</span>
                    <strong class="font-weight-semibold">{{ employee.employeeNumber }}</strong>
                  </div>
                  <div class="d-flex justify-space-between">
                    <span class="text-medium-emphasis">Departemen</span>
                    <strong>{{ departmentLabels[employee.department] || employee.department }}</strong>
                  </div>
                  <div class="d-flex justify-space-between">
                    <span class="text-medium-emphasis">Jabatan</span>
                    <strong>{{ employee.position }}</strong>
                  </div>
                  <div class="d-flex justify-space-between">
                    <span class="text-medium-emphasis">Status Kerja</span>
                    <VChip
                      size="x-small"
                      color="info"
                      variant="tonal"
                    >
                      {{ employmentTypeLabels[employee.employmentType] || employee.employmentType }}
                    </VChip>
                  </div>
                  <div class="d-flex justify-space-between">
                    <span class="text-medium-emphasis">Tanggal Masuk</span>
                    <strong>{{ formatDate(employee.joinDate) }}</strong>
                  </div>
                  <div class="d-flex justify-space-between">
                    <span class="text-medium-emphasis">Sisa Cuti Tahunan</span>
                    <strong class="text-success">{{ employee.leaveBalance ?? 0 }} hari</strong>
                  </div>
                </div>

                <VDivider class="my-4" />

                <div class="d-flex justify-space-between align-center mb-2">
                  <span class="text-caption text-medium-emphasis font-weight-semibold">
                    Administrasi &amp; Pajak Pribadi
                  </span>
                  <VBtn
                    size="x-small"
                    variant="text"
                    :prepend-icon="showSensitive ? 'tabler-eye-off' : 'tabler-eye'"
                    @click="showSensitive = !showSensitive"
                  >
                    {{ showSensitive ? 'Sembunyikan' : 'Tampilkan' }}
                  </VBtn>
                </div>

                <div class="d-flex flex-column gap-2 text-body-2">
                  <div class="d-flex justify-space-between">
                    <span class="text-medium-emphasis">Bank</span>
                    <span>{{ employee.bankName || '-' }}</span>
                  </div>
                  <div class="d-flex justify-space-between">
                    <span class="text-medium-emphasis">No. Rekening</span>
                    <span>{{ maskValue(employee.bankAccountNumber) }}</span>
                  </div>
                  <div class="d-flex justify-space-between">
                    <span class="text-medium-emphasis">NPWP</span>
                    <span>{{ maskValue(employee.npwp) }}</span>
                  </div>
                  <div class="d-flex justify-space-between">
                    <span class="text-medium-emphasis">Status PTKP</span>
                    <span>{{ employee.ptkpStatus || '-' }}</span>
                  </div>
                  <div class="d-flex justify-space-between">
                    <span class="text-medium-emphasis">BPJS Kesehatan</span>
                    <span>{{ maskValue(employee.bpjsHealthNumber) }}</span>
                  </div>
                  <div class="d-flex justify-space-between">
                    <span class="text-medium-emphasis">BPJS Ketenagakerjaan</span>
                    <span>{{ maskValue(employee.bpjsEmploymentNumber) }}</span>
                  </div>
                </div>
              </VCardText>
            </VCard>

            <VCard
              v-else
              variant="tonal"
              color="info"
              class="mb-5"
            >
              <VCardText class="text-body-2">
                Akun ini belum terhubung ke profil karyawan HRIS. Hubungi admin HR jika Anda memerlukan data kepegawaian dan slip gaji.
              </VCardText>
            </VCard>
          </VCol>

          <!-- Kolom Kanan: Akses Cepat & Hak Akses Modul -->
          <VCol
            cols="12"
            md="7"
            lg="8"
          >
            <VCard
              title="Akses Cepat"
              class="mb-5"
            >
              <VCardText>
                <VRow>
                  <VCol
                    v-for="link in quickLinks"
                    :key="link.to"
                    cols="12"
                    sm="6"
                  >
                    <VCard
                      variant="outlined"
                      :to="link.to"
                      class="pa-3 d-flex align-center gap-3 h-100"
                    >
                      <VAvatar
                        :color="link.color"
                        variant="tonal"
                        rounded
                        size="42"
                      >
                        <VIcon
                          :icon="link.icon"
                          size="22"
                        />
                      </VAvatar>
                      <div>
                        <div class="font-weight-semibold text-body-2">
                          {{ link.title }}
                        </div>
                        <div class="text-caption text-medium-emphasis">
                          {{ link.subtitle }}
                        </div>
                      </div>
                    </VCard>
                  </VCol>
                </VRow>
              </VCardText>
            </VCard>

            <VCard title="Ringkasan Hak Akses Modul">
              <VCardText>
                <VAlert
                  v-if="(authStore.permissions || []).includes('*')"
                  type="success"
                  variant="tonal"
                  class="mb-4"
                >
                  Akun ini memiliki <strong>Akses Penuh (`*`)</strong> ke seluruh modul sistem NCM.
                </VAlert>

                <VRow v-if="permissionSummary.length">
                  <VCol
                    v-for="group in permissionSummary"
                    :key="group.module"
                    cols="12"
                    sm="6"
                  >
                    <VCard
                      variant="outlined"
                      class="pa-3 h-100"
                    >
                      <div class="d-flex justify-space-between align-center mb-2">
                        <span class="font-weight-semibold text-body-2">{{ group.label }}</span>
                        <VChip
                          size="x-small"
                          color="primary"
                          variant="tonal"
                        >
                          {{ group.grantedCount }} / {{ group.totalCount }}
                        </VChip>
                      </div>
                      <VProgressLinear
                        :model-value="Math.round((group.grantedCount / group.totalCount) * 100)"
                        color="primary"
                        height="6"
                        rounded
                      />
                    </VCard>
                  </VCol>
                </VRow>
                <div
                  v-else
                  class="text-body-2 text-medium-emphasis"
                >
                  Belum ada hak akses modul yang ditetapkan.
                </div>
              </VCardText>
            </VCard>
          </VCol>
        </VRow>
      </VWindowItem>

      <!-- Tab 2: Edit Profil & Foto -->
      <VWindowItem value="edit">
        <VCard title="Edit Profil &amp; Foto Akun">
          <VCardText>
            <div class="d-flex flex-wrap align-center gap-5 mb-6">
              <VAvatar
                rounded
                size="96"
                :color="!user.avatarUrl ? 'primary' : undefined"
                :variant="!user.avatarUrl ? 'tonal' : undefined"
              >
                <VImg
                  v-if="user.avatarUrl"
                  :src="resolveFileUrl(user.avatarUrl)"
                  cover
                />
                <span
                  v-else
                  class="text-h3 font-weight-bold"
                >
                  {{ initials }}
                </span>
              </VAvatar>

              <div class="d-flex flex-column gap-2">
                <div class="d-flex flex-wrap gap-2">
                  <VBtn
                    color="primary"
                    prepend-icon="tabler-upload"
                    :loading="uploadingAvatar"
                    @click="avatarInputRef.click()"
                  >
                    Unggah Foto Baru
                  </VBtn>
                  <VBtn
                    v-if="user.avatarUrl"
                    variant="tonal"
                    color="error"
                    prepend-icon="tabler-trash"
                    :loading="uploadingAvatar"
                    @click="removeAvatar"
                  >
                    Hapus Foto
                  </VBtn>
                </div>
                <span class="text-caption text-medium-emphasis">
                  Format yang didukung: JPG, PNG, atau WebP • Maksimal 10 MB
                </span>
              </div>
            </div>

            <VDivider class="mb-6" />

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
                <VCol cols="12">
                  <VBtn
                    type="submit"
                    prepend-icon="tabler-device-floppy"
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

      <!-- Tab 3: Keamanan & Password -->
      <VWindowItem value="security">
        <VCard title="Ubah Password">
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
                    prepend-icon="tabler-lock-check"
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

<style lang="scss">
.user-profile-avatar {
  border: 5px solid rgb(var(--v-theme-surface));
  background-color: rgb(var(--v-theme-surface)) !important;
  inset-block-start: -3rem;

  .v-img__img {
    border-radius: 0.25rem;
  }
}

.avatar-upload-btn {
  position: absolute;
  inset-block-end: -0.75rem;
  inset-inline-end: -0.5rem;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
}

.profile-brand-badge {
  position: absolute;
  inset-block-start: 0;
  inset-inline-end: 0;
  padding: 18px 24px 48px 84px;
  background: radial-gradient(ellipse at top right, rgba(255, 255, 255, 0.92) 0%, rgba(255, 255, 255, 0.65) 45%, rgba(255, 255, 255, 0) 78%);
  pointer-events: none;
}

.profile-brand-logo {
  display: block;
  height: 46px;
  width: auto;
}
</style>
