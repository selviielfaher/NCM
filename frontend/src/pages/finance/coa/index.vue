<script setup>
import { useAuthStore } from '@/stores/auth'
import { useFinanceStore } from '@/stores/finance'
import financeService from '@/services/finance.service'
import { getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'finance:coa:read',
  },
})

const authStore = useAuthStore()
const financeStore = useFinanceStore()

const selectedType = ref(null)
const dialog = ref(false)
const editId = ref(null)
const submitting = ref(false)
const snackbar = ref({ show: false, color: 'success', text: '' })

const form = ref({ code: '', name: '', accountType: 'expense', normalBalance: 'debit', isActive: true })

const TYPES = ['asset', 'liability', 'equity', 'revenue', 'expense']

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const loadCoa = async () => {
  try {
    await financeStore.fetchCoa({ accountType: selectedType.value || undefined })
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat COA'), 'error')
  }
}

watch(selectedType, loadCoa)

const openCreate = () => {
  editId.value = null
  form.value = { code: '', name: '', accountType: 'expense', normalBalance: 'debit', isActive: true }
  dialog.value = true
}

const openEdit = acc => {
  editId.value = acc._id
  form.value = { code: acc.code, name: acc.name, accountType: acc.accountType, normalBalance: acc.normalBalance, isActive: acc.isActive }
  dialog.value = true
}

const submitForm = async () => {
  submitting.value = true
  try {
    if (editId.value) {
      await financeService.updateCoa(editId.value, { name: form.value.name, isActive: form.value.isActive })
      showToast('Akun COA berhasil diperbarui')
    } else {
      await financeService.createCoa(form.value)
      showToast('Akun COA baru berhasil ditambahkan')
    }
    dialog.value = false
    await loadCoa()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan COA'), 'error')
  } finally {
    submitting.value = false
  }
}

onMounted(loadCoa)
</script>

<template>
  <section>
    <VCard>
      <VCardText class="d-flex flex-wrap justify-space-between align-center gap-3">
        <div>
          <h4 class="text-h4">
            Chart of Accounts (COA)
          </h4>
          <p class="text-body-2 text-medium-emphasis mb-0">
            Daftar akun akuntansi standar untuk pencatatan Jurnal Umum otomatis &amp; manual.
          </p>
        </div>

        <VBtn
          v-if="authStore.can('finance:coa:create')"
          prepend-icon="tabler-plus"
          @click="openCreate"
        >
          Tambah Akun COA
        </VBtn>
      </VCardText>

      <VDivider />

      <VCardText>
        <AppSelect
          v-model="selectedType"
          :items="TYPES"
          placeholder="Filter Tipe Akun"
          clearable
          style="max-width: 280px;"
        />
      </VCardText>

      <VTable>
        <thead>
          <tr>
            <th>Kode</th>
            <th>Nama Akun</th>
            <th>Tipe</th>
            <th>Saldo Normal</th>
            <th>Status</th>
            <th class="text-end">
              Aksi
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="acc in financeStore.coaList"
            :key="acc._id"
          >
            <td><code>{{ acc.code }}</code></td>
            <td class="font-weight-medium">
              {{ acc.name }}
              <VChip
                v-if="acc.isSystem"
                size="x-small"
                color="info"
                variant="tonal"
                class="ms-2"
              >
                Sistem
              </VChip>
            </td>
            <td class="text-uppercase">
              {{ acc.accountType }}
            </td>
            <td class="text-uppercase">
              {{ acc.normalBalance }}
            </td>
            <td>
              <VChip
                size="x-small"
                :color="acc.isActive ? 'success' : 'error'"
              >
                {{ acc.isActive ? 'Aktif' : 'Nonaktif' }}
              </VChip>
            </td>
            <td class="text-end">
              <VBtn
                v-if="authStore.can('finance:coa:update')"
                icon
                size="small"
                variant="text"
                @click="openEdit(acc)"
              >
                <VIcon icon="tabler-edit" />
              </VBtn>
            </td>
          </tr>
        </tbody>
      </VTable>
    </VCard>

    <VDialog
      v-model="dialog"
      max-width="480"
    >
      <VCard :title="editId ? 'Edit Akun COA' : 'Tambah Akun COA'">
        <VCardText class="d-flex flex-column gap-3">
          <AppTextField
            v-model="form.code"
            label="Kode Akun"
            :disabled="Boolean(editId)"
            placeholder="6105"
          />
          <AppTextField
            v-model="form.name"
            label="Nama Akun"
          />
          <AppSelect
            v-if="!editId"
            v-model="form.accountType"
            :items="TYPES"
            label="Tipe Akun"
          />
          <AppSelect
            v-if="!editId"
            v-model="form.normalBalance"
            :items="['debit', 'credit']"
            label="Saldo Normal"
          />
          <VSwitch
            v-model="form.isActive"
            label="Aktif"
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
