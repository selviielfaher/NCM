<script setup>
import coreService from '@/services/core.service'
import { usePermission } from '@/utils/permissions'
import { getErrorMessage } from '@/utils/formatters'

const props = defineProps({
  deletePermission: {
    type: String,
    required: true,
  },
  module: {
    type: String,
    required: true,
  },
  entityType: {
    type: String,
    required: true,
  },
  entityId: {
    type: String,
    required: true,
  },
  entityLabel: {
    type: String,
    required: true,
  },
  iconOnly: {
    type: Boolean,
    default: true,
  },
})

const emit = defineEmits(['confirmDelete', 'requested'])
const { can } = usePermission()

const canDirectDelete = computed(() => can(props.deletePermission))
const canRequestDelete = computed(() => !canDirectDelete.value && can('core:delete_request:create'))

const dialogOpen = ref(false)
const reason = ref('')
const submitting = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const handleClick = () => {
  reason.value = ''
  dialogOpen.value = true
}

const confirmDirect = () => {
  dialogOpen.value = false
  emit('confirmDelete', props.entityId)
}

const submitRequest = async () => {
  if (!reason.value.trim() || reason.value.trim().length < 3) {
    snackbar.color = 'error'
    snackbar.text = 'Alasan penghapusan wajib diisi (minimal 3 karakter)'
    snackbar.show = true
    return
  }

  submitting.value = true
  try {
    await coreService.createDeleteRequest({
      module: props.module,
      entityType: props.entityType,
      entityId: props.entityId,
      entityLabel: props.entityLabel,
      reason: reason.value.trim(),
    })
    dialogOpen.value = false
    snackbar.color = 'success'
    snackbar.text = 'Permintaan hapus berhasil diajukan ke Manager / PM / Director'
    snackbar.show = true
    emit('requested')
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = getErrorMessage(err, 'Gagal mengajukan permintaan hapus')
    snackbar.show = true
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <template v-if="canDirectDelete || canRequestDelete">
    <VBtn
      v-if="iconOnly"
      icon
      size="small"
      variant="text"
      :color="canDirectDelete ? 'error' : 'warning'"
      @click.stop="handleClick"
    >
      <VIcon :icon="canDirectDelete ? 'tabler-trash' : 'tabler-trash-off'" size="18" />
      <VTooltip activator="parent">
        {{ canDirectDelete ? 'Hapus Data' : 'Ajukan Permintaan Hapus' }}
      </VTooltip>
    </VBtn>

    <VBtn
      v-else
      size="small"
      variant="tonal"
      :color="canDirectDelete ? 'error' : 'warning'"
      :prepend-icon="canDirectDelete ? 'tabler-trash' : 'tabler-trash-off'"
      @click.stop="handleClick"
    >
      {{ canDirectDelete ? 'Hapus' : 'Ajukan Hapus' }}
    </VBtn>

    <VDialog v-model="dialogOpen" max-width="460">
      <VCard :title="canDirectDelete ? 'Konfirmasi Hapus Data' : 'Ajukan Permintaan Hapus'">
        <VCardText>
          <template v-if="canDirectDelete">
            Apakah Anda yakin ingin menghapus <strong>{{ entityLabel }}</strong>? Data akan diarsipkan (*soft delete*) dan tercatat di Audit Log.
          </template>
          <template v-else>
            <VAlert type="warning" variant="tonal" density="compact" class="mb-3">
              Penghapusan data memerlukan persetujuan <strong>Manager / PM / Director / Super Admin</strong>.
            </VAlert>
            <div class="text-body-2 mb-3">
              Target data: <strong>{{ entityLabel }}</strong>
            </div>
            <AppTextarea
              v-model="reason"
              label="Alasan Penghapusan *"
              placeholder="Contoh: Data duplikat atau salah input klien"
              rows="3"
            />
          </template>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn variant="tonal" color="secondary" @click="dialogOpen = false">Batal</VBtn>
          <VBtn
            v-if="canDirectDelete"
            color="error"
            @click="confirmDirect"
          >
            Ya, Hapus
          </VBtn>
          <VBtn
            v-else
            color="warning"
            :loading="submitting"
            @click="submitRequest"
          >
            Kirim Permintaan
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </template>
</template>
