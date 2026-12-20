<script setup>
import financeService from '@/services/finance.service'
import { formatDate, formatRupiah, getErrorMessage } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'finance:ledger:read',
  },
})

const { can } = usePermission()

const loading = ref(false)
const saving = ref(false)
const activeTab = ref('accounts')
const snackbar = reactive({ show: false, text: '', color: 'success' })

const summary = ref({ totalBalance: 0, activeCount: 0, transferCount: 0 })
const accounts = ref([])
const transfers = ref([])

const accountDialog = ref(false)
const editingAccount = ref(null)
const transferDialog = ref(false)

const accountForm = reactive({
  bankName: '',
  accountNumber: '',
  accountHolder: '',
  accountKind: 'bank',
  openingBalance: 0,
  isDefault: false,
  isActive: true,
  notes: '',
})

const transferForm = reactive({
  fromAccountId: null,
  toAccountId: null,
  amount: 0,
  adminFee: 0,
  transferDate: new Date().toISOString().slice(0, 10),
  notes: '',
})

const activeAccounts = computed(() => accounts.value.filter(a => a.isActive))

const showToast = (text, color = 'success') => {
  snackbar.color = color
  snackbar.text = text
  snackbar.show = true
}

const loadAll = async () => {
  loading.value = true
  try {
    const res = await financeService.getBankAccounts()
    summary.value = res.data?.summary || summary.value
    accounts.value = res.data?.items || []
    transfers.value = res.data?.transfers || []
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat data rekening bank'), 'error')
  } finally {
    loading.value = false
  }
}

const openCreateAccount = () => {
  editingAccount.value = null
  accountForm.bankName = ''
  accountForm.accountNumber = ''
  accountForm.accountHolder = ''
  accountForm.accountKind = 'bank'
  accountForm.openingBalance = 0
  accountForm.isDefault = false
  accountForm.isActive = true
  accountForm.notes = ''
  accountDialog.value = true
}

const openEditAccount = item => {
  editingAccount.value = item
  accountForm.bankName = item.bankName
  accountForm.accountNumber = item.accountNumber || ''
  accountForm.accountHolder = item.accountHolder || ''
  accountForm.accountKind = item.accountKind || 'bank'
  accountForm.openingBalance = 0
  accountForm.isDefault = Boolean(item.isDefault)
  accountForm.isActive = Boolean(item.isActive)
  accountForm.notes = item.notes || ''
  accountDialog.value = true
}

const saveAccount = async () => {
  if (!accountForm.bankName.trim()) {
    showToast('Nama bank / kas wajib diisi', 'error')
    return
  }
  saving.value = true
  try {
    if (editingAccount.value) {
      await financeService.updateBankAccount(editingAccount.value._id, {
        bankName: accountForm.bankName.trim(),
        accountNumber: accountForm.accountNumber.trim(),
        accountHolder: accountForm.accountHolder.trim(),
        accountKind: accountForm.accountKind,
        isDefault: accountForm.isDefault,
        isActive: accountForm.isActive,
        notes: accountForm.notes.trim(),
      })
      showToast('Rekening berhasil diperbarui')
    } else {
      await financeService.createBankAccount({
        bankName: accountForm.bankName.trim(),
        accountNumber: accountForm.accountNumber.trim(),
        accountHolder: accountForm.accountHolder.trim(),
        accountKind: accountForm.accountKind,
        openingBalance: Number(accountForm.openingBalance || 0),
        isDefault: accountForm.isDefault,
        notes: accountForm.notes.trim(),
      })
      showToast('Rekening baru & akun COA berhasil dibuat')
    }
    accountDialog.value = false
    await loadAll()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan rekening'), 'error')
  } finally {
    saving.value = false
  }
}

const openTransfer = () => {
  transferForm.fromAccountId = activeAccounts.value[0]?._id || null
  transferForm.toAccountId = activeAccounts.value[1]?._id || null
  transferForm.amount = 0
  transferForm.adminFee = 0
  transferForm.transferDate = new Date().toISOString().slice(0, 10)
  transferForm.notes = ''
  transferDialog.value = true
}

const submitTransfer = async () => {
  if (!transferForm.fromAccountId || !transferForm.toAccountId) {
    showToast('Pilih rekening sumber dan tujuan', 'error')
    return
  }
  if (transferForm.fromAccountId === transferForm.toAccountId) {
    showToast('Rekening sumber dan tujuan tidak boleh sama', 'error')
    return
  }
  if (!transferForm.amount || Number(transferForm.amount) <= 0) {
    showToast('Nominal transfer harus lebih dari 0', 'error')
    return
  }
  saving.value = true
  try {
    await financeService.transferBankFunds({
      fromAccountId: transferForm.fromAccountId,
      toAccountId: transferForm.toAccountId,
      amount: Number(transferForm.amount),
      adminFee: Number(transferForm.adminFee || 0),
      transferDate: transferForm.transferDate,
      notes: transferForm.notes.trim(),
    })
    transferDialog.value = false
    showToast('Transfer antar kas/bank berhasil & jurnal tercatat')
    await loadAll()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memproses transfer'), 'error')
  } finally {
    saving.value = false
  }
}

const transferDisplayAmount = tx => {
  const maxDebit = Math.max(...(tx.lines || []).map(l => Number(l.debit || 0)), 0)
  return maxDebit
}

onMounted(loadAll)
</script>

<template>
  <div>
    <!-- Summary Cards -->
    <VRow class="mb-4">
      <VCol cols="12" sm="4">
        <VCard variant="tonal" color="primary">
          <VCardText class="pa-4">
            <div class="text-caption">Total Saldo Kas & Bank Aktif</div>
            <div class="text-h5 font-weight-bold">{{ formatRupiah(summary.totalBalance) }}</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="4">
        <VCard variant="tonal" color="success">
          <VCardText class="pa-4">
            <div class="text-caption">Jumlah Rekening Aktif</div>
            <div class="text-h5 font-weight-bold">{{ summary.activeCount }} Rekening</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="4">
        <VCard variant="tonal" color="info">
          <VCardText class="pa-4">
            <div class="text-caption">Riwayat Transfer Antar Rekening</div>
            <div class="text-h5 font-weight-bold">{{ summary.transferCount }} Transaksi</div>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-building-bank" color="primary" />
            <span>Multi-Rekening Bank & Transfer Antar Kas/Bank</span>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <VBtn
              v-if="can('finance:payment:create')"
              color="info"
              variant="tonal"
              prepend-icon="tabler-arrows-exchange"
              @click="openTransfer"
            >
              Transfer Antar Kas/Bank
            </VBtn>
            <VBtn
              v-if="can('finance:coa:create')"
              color="primary"
              prepend-icon="tabler-plus"
              @click="openCreateAccount"
            >
              Tambah Rekening
            </VBtn>
          </div>
        </VCardTitle>
      </VCardItem>

      <VTabs v-model="activeTab" class="px-4">
        <VTab value="accounts" prepend-icon="tabler-wallet">Daftar Rekening ({{ accounts.length }})</VTab>
        <VTab value="transfers" prepend-icon="tabler-history">Riwayat Transfer ({{ transfers.length }})</VTab>
      </VTabs>

      <VCardText>
        <VProgressLinear v-if="loading" indeterminate color="primary" class="mb-3" />

        <div v-show="activeTab === 'accounts'">
          <VTable density="comfortable" class="border rounded">
            <thead>
              <tr>
                <th>Bank / Kas</th>
                <th>No. Rekening & Atas Nama</th>
                <th>Akun COA</th>
                <th>Status</th>
                <th class="text-end">Saldo Real-Time</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!accounts.length">
                <td colspan="6" class="text-center text-medium-emphasis py-6">Belum ada rekening terdaftar.</td>
              </tr>
              <tr v-for="item in accounts" :key="item._id">
                <td>
                  <div class="d-flex align-center gap-2">
                    <VIcon :icon="item.accountKind === 'cash' ? 'tabler-coin' : 'tabler-building-bank'" size="18" color="primary" />
                    <span class="font-weight-semibold">{{ item.bankName }}</span>
                    <VChip v-if="item.isDefault" size="x-small" color="primary" variant="tonal">Default</VChip>
                  </div>
                </td>
                <td>
                  <div>{{ item.accountNumber || '-' }}</div>
                  <div class="text-caption text-medium-emphasis">{{ item.accountHolder || '-' }}</div>
                </td>
                <td>
                  <VChip size="small" variant="outlined">
                    {{ item.coaAccountId?.code }} — {{ item.coaAccountId?.name }}
                  </VChip>
                </td>
                <td>
                  <VChip size="small" :color="item.isActive ? 'success' : 'secondary'" variant="tonal">
                    {{ item.isActive ? 'Aktif' : 'Nonaktif' }}
                  </VChip>
                </td>
                <td class="text-end font-weight-bold" :class="item.balance < 0 ? 'text-error' : 'text-success'">
                  {{ formatRupiah(item.balance) }}
                </td>
                <td class="text-end">
                  <VBtn
                    v-if="can('finance:coa:update')"
                    icon
                    size="small"
                    variant="text"
                    @click="openEditAccount(item)"
                  >
                    <VIcon icon="tabler-edit" />
                  </VBtn>
                </td>
              </tr>
            </tbody>
          </VTable>
        </div>

        <div v-show="activeTab === 'transfers'">
          <VTable density="comfortable" class="border rounded">
            <thead>
              <tr>
                <th>No. Jurnal</th>
                <th>Tanggal</th>
                <th>Keterangan Transfer</th>
                <th>Dibuat Oleh</th>
                <th class="text-end">Total Mutasi</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!transfers.length">
                <td colspan="5" class="text-center text-medium-emphasis py-6">Belum ada riwayat transfer antar rekening.</td>
              </tr>
              <tr v-for="tx in transfers" :key="tx._id">
                <td class="font-weight-semibold">{{ tx.journalNumber }}</td>
                <td>{{ formatDate(tx.entryDate) }}</td>
                <td>{{ tx.description }}</td>
                <td>{{ tx.createdBy?.name || '-' }}</td>
                <td class="text-end font-weight-bold">{{ formatRupiah(transferDisplayAmount(tx)) }}</td>
              </tr>
            </tbody>
          </VTable>
        </div>
      </VCardText>
    </VCard>

    <!-- Dialog Tambah / Edit Rekening -->
    <VDialog v-model="accountDialog" max-width="540">
      <VCard>
        <VCardTitle>{{ editingAccount ? 'Edit Rekening Bank / Kas' : 'Tambah Rekening Bank / Kas Baru' }}</VCardTitle>
        <VCardText>
          <VRow>
            <VCol cols="12" md="7">
              <AppTextField v-model="accountForm.bankName" label="Nama Bank / Kas *" placeholder="Contoh: BCA Operasional" />
            </VCol>
            <VCol cols="12" md="5">
              <AppSelect
                v-model="accountForm.accountKind"
                label="Tipe"
                :items="[
                  { title: 'Rekening Bank', value: 'bank' },
                  { title: 'Kas Tunai', value: 'cash' },
                ]"
              />
            </VCol>
            <VCol cols="12" md="6">
              <AppTextField v-model="accountForm.accountNumber" label="Nomor Rekening" placeholder="Contoh: 1234567890" />
            </VCol>
            <VCol cols="12" md="6">
              <AppTextField v-model="accountForm.accountHolder" label="Atas Nama" placeholder="PT NIRTARA" />
            </VCol>
            <VCol v-if="!editingAccount" cols="12">
              <AppTextField
                v-model.number="accountForm.openingBalance"
                label="Saldo Awal Rekening (Opsional, Rp)"
                type="number"
                hint="Jika > 0, sistem otomatis membuat jurnal saldo awal"
                persistent-hint
              />
            </VCol>
            <VCol cols="12">
              <AppTextarea v-model="accountForm.notes" label="Catatan" rows="2" />
            </VCol>
            <VCol cols="6">
              <VSwitch v-model="accountForm.isDefault" label="Jadikan Default" color="primary" />
            </VCol>
            <VCol v-if="editingAccount" cols="6">
              <VSwitch v-model="accountForm.isActive" label="Status Aktif" color="success" />
            </VCol>
          </VRow>
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="accountDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="saving" @click="saveAccount">Simpan</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Transfer Antar Kas/Bank -->
    <VDialog v-model="transferDialog" max-width="520">
      <VCard>
        <VCardTitle>Transfer Antar Kas / Bank</VCardTitle>
        <VCardText>
          <AppSelect
            v-model="transferForm.fromAccountId"
            label="Dari Rekening Sumber *"
            class="mb-3"
            :items="activeAccounts.map(a => ({ title: `${a.bankName} (${formatRupiah(a.balance)})`, value: a._id }))"
          />
          <AppSelect
            v-model="transferForm.toAccountId"
            label="Ke Rekening Tujuan *"
            class="mb-3"
            :items="activeAccounts.map(a => ({ title: `${a.bankName} (${formatRupiah(a.balance)})`, value: a._id }))"
          />
          <VRow class="mb-2">
            <VCol cols="12" md="6">
              <AppTextField v-model.number="transferForm.amount" label="Nominal Transfer (Rp) *" type="number" />
            </VCol>
            <VCol cols="12" md="6">
              <AppTextField v-model.number="transferForm.adminFee" label="Biaya Admin Bank (Opsional)" type="number" />
            </VCol>
          </VRow>
          <AppTextField v-model="transferForm.transferDate" label="Tanggal Transfer *" type="date" class="mb-3" />
          <AppTextarea v-model="transferForm.notes" label="Keterangan / Referensi" rows="2" />
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="transferDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="saving" @click="submitTransfer">Proses Transfer & Jurnal</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
