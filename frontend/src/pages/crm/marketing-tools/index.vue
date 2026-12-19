<script setup>
import { useAuthStore } from '@/stores/auth'
import { useCrmStore } from '@/stores/crm'
import crmService from '@/services/crm.service'
import coreService from '@/services/core.service'
import { API_BASE_URL } from '@/utils/api'
import { formatDate, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'crm:marketing_tool:read',
  },
})

const authStore = useAuthStore()
const crmStore = useCrmStore()

const search = ref('')
const selectedCategory = ref(null)
const isFormDialogOpen = ref(false)
const isDeleteDialogOpen = ref(false)
const isEditMode = ref(false)
const submitting = ref(false)
const uploading = ref(false)
const formRef = ref()
const deletingItem = ref(null)
const snackbar = ref({ show: false, color: 'success', text: '' })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const CATEGORIES = [
  { title: 'Brosur', value: 'brochure', icon: 'tabler-book' },
  { title: 'Datasheet', value: 'datasheet', icon: 'tabler-file-description' },
  { title: 'Company Profile', value: 'company_profile', icon: 'tabler-building-skyscraper' },
  { title: 'Presentasi', value: 'presentation', icon: 'tabler-presentation' },
  { title: 'Template Proposal', value: 'proposal_template', icon: 'tabler-file-text' },
  { title: 'Video / Link', value: 'video_link', icon: 'tabler-video' },
  { title: 'Lainnya', value: 'other', icon: 'tabler-folder' },
]

const categoryMeta = val => CATEGORIES.find(c => c.value === val) || CATEGORIES[6]

const emptyForm = () => ({
  id: null,
  title: '',
  category: 'brochure',
  description: '',
  version: 'v1.0',
  fileUrl: '',
  fileName: '',
  fileSizeBytes: 0,
  mimeType: '',
  tagsInput: '',
  isActive: true,
})

const form = ref(emptyForm())

const loadMaterials = async () => {
  try {
    await crmStore.fetchMarketingMaterials({
      limit: 100,
      search: search.value || undefined,
      category: selectedCategory.value || undefined,
    })
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat Marketing Tools'), 'error')
  }
}

let searchTimer
watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(loadMaterials, 400)
})

watch(selectedCategory, loadMaterials)

const openCreateDialog = () => {
  isEditMode.value = false
  form.value = emptyForm()
  isFormDialogOpen.value = true
}

const openEditDialog = item => {
  isEditMode.value = true
  form.value = {
    id: item._id,
    title: item.title,
    category: item.category,
    description: item.description || '',
    version: item.version || 'v1.0',
    fileUrl: item.fileUrl,
    fileName: item.fileName || '',
    fileSizeBytes: item.fileSizeBytes || 0,
    mimeType: item.mimeType || '',
    tagsInput: (item.tags || []).join(', '),
    isActive: item.isActive,
  }
  isFormDialogOpen.value = true
}

const handleFileUpload = async event => {
  const file = event.target?.files?.[0]
  if (!file)
    return
  uploading.value = true
  try {
    const res = await coreService.uploadFile(file, 'crm')
    form.value.fileUrl = res.data.url
    form.value.fileName = res.data.originalName || res.data.filename
    form.value.fileSizeBytes = res.data.size || 0
    form.value.mimeType = res.data.mimeType || ''
    showToast('File materi berhasil diunggah')
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengunggah file'), 'error')
  } finally {
    uploading.value = false
  }
}

const submitForm = async () => {
  const { valid } = await formRef.value.validate()
  if (!valid)
    return

  submitting.value = true
  try {
    const payload = {
      title: form.value.title,
      category: form.value.category,
      description: form.value.description,
      version: form.value.version,
      fileUrl: form.value.fileUrl,
      fileName: form.value.fileName,
      fileSizeBytes: form.value.fileSizeBytes,
      mimeType: form.value.mimeType,
      tags: form.value.tagsInput.split(',').map(t => t.trim()).filter(Boolean),
      isActive: form.value.isActive,
    }

    if (isEditMode.value) {
      await crmService.updateMarketingMaterial(form.value.id, payload)
      showToast('Materi marketing berhasil diperbarui')
    } else {
      await crmService.createMarketingMaterial(payload)
      showToast('Materi marketing baru berhasil ditambahkan')
    }

    isFormDialogOpen.value = false
    await loadMaterials()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan materi marketing'), 'error')
  } finally {
    submitting.value = false
  }
}

const handleDownload = async item => {
  try {
    const res = await crmService.downloadMarketingMaterial(item._id)
    const fileUrl = res.data.fileUrl
    const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '')
    const finalUrl = fileUrl.startsWith('http') ? fileUrl : `${backendOrigin}${fileUrl}`
    window.open(finalUrl, '_blank', 'noopener')
    await loadMaterials()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengunduh materi'), 'error')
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
    await crmService.deleteMarketingMaterial(deletingItem.value._id)
    showToast('Materi marketing berhasil dihapus')
    isDeleteDialogOpen.value = false
    await loadMaterials()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus materi'), 'error')
  } finally {
    submitting.value = false
  }
}

onMounted(loadMaterials)
</script>

<template>
  <section>
    <VCard class="mb-6">
      <VCardText class="d-flex flex-wrap justify-space-between align-center gap-4">
        <div>
          <h4 class="text-h4">
            Marketing Tools Library
          </h4>
          <p class="text-body-2 mb-0 text-medium-emphasis">
            Repositori resmi brosur, datasheet, company profile, dan materi presentasi NIRTARA versi terbaru.
          </p>
        </div>

        <VBtn
          v-if="authStore.can('crm:marketing_tool:create')"
          prepend-icon="tabler-upload"
          @click="openCreateDialog"
        >
          Upload Materi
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
              placeholder="Cari judul materi, tag, atau versi..."
              prepend-inner-icon="tabler-search"
              clearable
            />
          </VCol>
          <VCol
            cols="12"
            md="4"
          >
            <AppSelect
              v-model="selectedCategory"
              :items="CATEGORIES"
              placeholder="Filter Kategori"
              clearable
            />
          </VCol>
        </VRow>
      </VCardText>
    </VCard>

    <VProgressLinear
      v-if="crmStore.loading"
      indeterminate
      color="primary"
      class="mb-4"
    />

    <VRow>
      <VCol
        v-for="item in crmStore.marketingMaterials"
        :key="item._id"
        cols="12"
        sm="6"
        lg="4"
      >
        <VCard class="h-100 d-flex flex-column">
          <VCardText class="flex-grow-1">
            <div class="d-flex justify-space-between align-center mb-3">
              <VChip
                size="small"
                color="primary"
                variant="tonal"
                :prepend-icon="categoryMeta(item.category).icon"
              >
                {{ categoryMeta(item.category).title }}
              </VChip>
              <div class="d-flex gap-1">
                <VChip
                  size="x-small"
                  color="info"
                >
                  {{ item.version }}
                </VChip>
                <VChip
                  v-if="!item.isActive"
                  size="x-small"
                  color="error"
                >
                  Nonaktif
                </VChip>
              </div>
            </div>

            <h5 class="text-h5 mb-1">
              {{ item.title }}
            </h5>
            <p class="text-body-2 text-medium-emphasis mb-3">
              {{ item.description || 'Tidak ada deskripsi' }}
            </p>

            <div
              v-if="item.tags?.length"
              class="d-flex flex-wrap gap-1 mb-3"
            >
              <VChip
                v-for="tag in item.tags"
                :key="tag"
                size="x-small"
                variant="outlined"
              >
                #{{ tag }}
              </VChip>
            </div>

            <div class="text-caption text-disabled">
              Diperbarui: {{ formatDate(item.updatedAt) }} • {{ item.downloadCount || 0 }}x diunduh
            </div>
          </VCardText>

          <VDivider />

          <VCardActions class="justify-space-between px-4 py-2">
            <VBtn
              size="small"
              color="primary"
              prepend-icon="tabler-download"
              @click="handleDownload(item)"
            >
              Download
            </VBtn>

            <div class="d-flex gap-1">
              <VBtn
                v-if="authStore.can('crm:marketing_tool:update')"
                icon
                size="small"
                variant="text"
                @click="openEditDialog(item)"
              >
                <VIcon icon="tabler-edit" />
              </VBtn>
              <VBtn
                v-if="authStore.can('crm:marketing_tool:delete')"
                icon
                size="small"
                variant="text"
                color="error"
                @click="confirmDelete(item)"
              >
                <VIcon icon="tabler-trash" />
              </VBtn>
            </div>
          </VCardActions>
        </VCard>
      </VCol>

      <VCol
        v-if="!crmStore.loading && !crmStore.marketingMaterials.length"
        cols="12"
      >
        <VCard>
          <VCardText class="text-center py-8 text-medium-emphasis">
            Belum ada materi di Marketing Tools Library.
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <!-- Dialog Upload / Edit Materi -->
    <VDialog
      v-model="isFormDialogOpen"
      max-width="580"
    >
      <VCard :title="isEditMode ? 'Edit Materi Marketing' : 'Upload Materi Marketing Baru'">
        <VCardText>
          <VForm
            ref="formRef"
            @submit.prevent="submitForm"
          >
            <VRow>
              <VCol cols="12">
                <AppTextField
                  v-model="form.title"
                  label="Judul Materi"
                  placeholder="Contoh: Brosur Access Control 2026"
                  :rules="[requiredValidator]"
                />
              </VCol>
              <VCol
                cols="12"
                sm="6"
              >
                <AppSelect
                  v-model="form.category"
                  :items="CATEGORIES"
                  label="Kategori"
                />
              </VCol>
              <VCol
                cols="12"
                sm="6"
              >
                <AppTextField
                  v-model="form.version"
                  label="Versi"
                  placeholder="v1.0"
                />
              </VCol>
              <VCol cols="12">
                <AppTextarea
                  v-model="form.description"
                  label="Deskripsi"
                  rows="2"
                />
              </VCol>
              <VCol cols="12">
                <label class="text-body-2 d-block mb-1">Upload File (PDF / DOCX / XLSX / Gambar, maks 10 MB)</label>
                <input
                  type="file"
                  accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png,.webp"
                  @change="handleFileUpload"
                >
                <div
                  v-if="uploading"
                  class="text-caption text-primary mt-1"
                >
                  Mengunggah file...
                </div>
              </VCol>
              <VCol cols="12">
                <AppTextField
                  v-model="form.fileUrl"
                  label="URL File / Link Video"
                  placeholder="/uploads/crm/... atau https://..."
                  :rules="[requiredValidator]"
                />
              </VCol>
              <VCol cols="12">
                <AppTextField
                  v-model="form.tagsInput"
                  label="Tags (pisahkan dengan koma)"
                  placeholder="face-recognition, qr-reader, parkir"
                />
              </VCol>
              <VCol cols="12">
                <VSwitch
                  v-model="form.isActive"
                  label="Aktif (tampil untuk tim Sales)"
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
            Simpan Materi
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Konfirmasi Hapus -->
    <VDialog
      v-model="isDeleteDialogOpen"
      max-width="420"
    >
      <VCard title="Hapus Materi Marketing?">
        <VCardText>
          Apakah Anda yakin ingin menghapus materi <strong>{{ deletingItem?.title }}</strong>?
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
