<script setup>
import financeService from '@/services/finance.service'
import coreService from '@/services/core.service'
import { API_BASE_URL } from '@/utils/api'
import { formatCurrency, formatDate, getErrorMessage } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'finance:petty_cash:read',
  },
})

const { can } = usePermission()

const loading = ref(false)
const submitting = ref(false)
const uploading = ref(false)
const selectedPeriod = ref(new Date().toISOString().slice(0, 7))
const summary = ref({ balance: 0, monthlyTopup: 0, monthlyExpense: 0 })
const transactions = ref([])
const expenseAccounts = ref([])
const topupDialog = ref(false)
const expenseDialog = ref(false)
const snackbar = ref({ show: false, color: 'success', text: '' })

const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '')
const resolveFileUrl = url => (url && !url.startsWith('http') ? `${backendOrigin}${url}` : url)

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const categoryOptions = [
  { title: 'Utilitas (Listrik, Air, Gas)', value: 'utilities' },
  { title: 'Internet & Telekomunikasi', value: 'internet_telecom' },
  { title: 'IT, Domain, SSL, Email & SaaS', value: 'it_subscription' },
  { title: 'ATK & Perlengkapan Kantor', value: 'office_supplies' },
  { title: 'Sewa & Pemeliharaan Kantor', value: 'rent_maintenance' },
  { title: 'Transportasi & BBM Non-Proyek', value: 'transport' },
  { title: 'Operasional Lainnya', value: 'other' },
]

const categoryLabel = val => {
  if (val === 'topup') return 'Top-Up Kas Kecil'
  return categoryOptions.find(c => c.value === val)?.title || val
}

const topupForm = ref({
  txDate: new Date().toISOString().slice(0, 10),
  amount: 0,
  description: 'Pengisian Kembali Kas Kecil (Petty Cash)',
  receiptUrl: null,
})

const expenseForm = ref({
  txDate: new Date().toISOString().slice(0, 10),
  category: 'utilities',
  accountId: null,
  amount: 0,
  description: '',
  receiptUrl: null,
  noReceipt: false,
})

const loadOverview = async () => {
  loading.value = true
  try {
    const res = await financeService.getPettyCashOverview({ period: selectedPeriod.value })
    summary.value = res.data?.summary || { balance: 0, monthlyTopup: 0, monthlyExpense: 0 }
    transactions.value = res.data?.items || []
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat data Petty Cash'), 'error')
  } finally {
    loading.value = false
  }
}

const handleReceiptUpload = async (event, targetForm) => {
  const file = event.target?.files?.[0]
  if (!file)
    return
  uploading.value = true
  try {
    const res = await coreService.uploadFile(file, 'finance')
    targetForm.receiptUrl = res.data.url
    showToast('Bukti/struk berhasil diunggah')
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengunggah bukti'), 'error')
  } finally {
    uploading.value = false
    event.target.value = ''
  }
}

const submitTopup = async () => {
  submitting.value = true
  try {
    await financeService.topupPettyCash(topupForm.value)
    topupDialog.value = false
    showToast('Top-Up Petty Cash berhasil & jurnal otomatis terbentuk')
    await loadOverview()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal melakukan Top-Up Petty Cash'), 'error')
  } finally {
    submitting.value = false
  }
}

const submitExpense = async () => {
  submitting.value = true
  try {
    const rawDesc = String(expenseForm.value.description || '').trim()
    const finalDesc = expenseForm.value.noReceipt && !rawDesc.includes('[Tanpa Bon]')
      ? `${rawDesc} [Tanpa Bon]`
      : rawDesc

    await financeService.recordPettyCashExpense({
      txDate: expenseForm.value.txDate,
      category: expenseForm.value.category,
      accountId: expenseForm.value.accountId || null,
      amount: expenseForm.value.amount,
      description: finalDesc,
      receiptUrl: expenseForm.value.noReceipt ? null : (expenseForm.value.receiptUrl || null),
    })
    expenseDialog.value = false
    expenseForm.value = {
      txDate: new Date().toISOString().slice(0, 10),
      category: 'utilities',
      accountId: null,
      amount: 0,
      description: '',
      receiptUrl: null,
      noReceipt: false,
    }
    showToast('Pengeluaran Petty Cash berhasil dicatat & jurnal otomatis terbentuk')
    await loadOverview()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mencatat pengeluaran Petty Cash'), 'error')
  } finally {
    submitting.value = false
  }
}

watch(selectedPeriod, loadOverview)

onMounted(async () => {
  await Promise.allSettled([
    loadOverview(),
    financeService.getCoa({ accountType: 'expense' }).then(res => {
      expenseAccounts.value = (res.data || []).map(a => ({ title: `${a.code} — ${a.name}`, value: a._id }))
    }),
  ])
})
</script>

<template>
  <section>
    <div class="d-flex flex-wrap align-center justify-space-between gap-3 mb-5">
      <div>
        <h4 class="text-h4">
          Petty Cash (Kas Kecil) &amp; Utilitas
        </h4>
        <span class="text-body-2 text-medium-emphasis">
          Kelola saldo Kas Kecil (1106), pengisian kembali dari Kas Utama (1101), serta pengeluaran harian/utilitas non-proyek.
        </span>
      </div>
      <div class="d-flex flex-wrap align-center gap-2">
        <AppTextField
          v-model="selectedPeriod"
          type="month"
          density="compact"
          hide-details
          style="min-width: 170px;"
        />
        <VBtn
          v-if="can('finance:petty_cash:create')"
          variant="tonal"
          color="success"
          prepend-icon="tabler-wallet-off"
          @click="topupDialog = true"
        >
          Top-Up Kas Kecil
        </VBtn>
        <VBtn
          v-if="can('finance:petty_cash:create')"
          color="primary"
          prepend-icon="tabler-receipt"
          @click="expenseDialog = true"
        >
          Catat Pengeluaran
        </VBtn>
      </div>
    </div>

    <VRow class="mb-5">
      <VCol cols="12" md="4">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">Saldo Kas Kecil Saat Ini (1106)</div>
            <div class="text-h3 font-weight-bold text-primary mt-1">{{ formatCurrency(summary.balance) }}</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="4">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">Total Top-Up ({{ selectedPeriod }})</div>
            <div class="text-h4 font-weight-bold text-success mt-1">+ {{ formatCurrency(summary.monthlyTopup) }}</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="4">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">Pengeluaran Petty Cash ({{ selectedPeriod }})</div>
            <div class="text-h4 font-weight-bold text-error mt-1">- {{ formatCurrency(summary.monthlyExpense) }}</div>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VProgressLinear v-if="loading" indeterminate color="primary" class="mb-4" />

    <VCard title="Mutasi Kas Kecil (Petty Cash)">
      <VCardText>
        <VTable class="text-no-wrap">
          <thead>
            <tr>
              <th>No. Transaksi</th>
              <th>Tanggal</th>
              <th>Tipe / Kategori</th>
              <th>Keterangan</th>
              <th>Akun COA</th>
              <th class="text-end">Nominal</th>
              <th>Bukti</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="tx in transactions" :key="tx._id">
              <td class="font-weight-semibold">{{ tx.txNumber }}</td>
              <td>{{ formatDate(tx.txDate) }}</td>
              <td>
                <VChip
                  size="small"
                  :color="tx.txType === 'topup' ? 'success' : 'warning'"
                  variant="tonal"
                >
                  {{ categoryLabel(tx.category) }}
                </VChip>
              </td>
              <td>{{ tx.description }}</td>
              <td>{{ tx.accountId ? `${tx.accountId.code} — ${tx.accountId.name}` : '-' }}</td>
              <td class="text-end font-weight-bold" :class="tx.txType === 'topup' ? 'text-success' : 'text-error'">
                {{ tx.txType === 'topup' ? '+' : '-' }} {{ formatCurrency(tx.amount) }}
              </td>
              <td>
                <a
                  v-if="tx.receiptUrl"
                  :href="resolveFileUrl(tx.receiptUrl)"
                  target="_blank"
                  class="text-primary text-decoration-none"
                >
                  Lihat ↗
                </a>
                <span v-else class="text-medium-emphasis">-</span>
              </td>
            </tr>
            <tr v-if="!transactions.length">
              <td colspan="7" class="text-center text-medium-emphasis py-6">
                Belum ada transaksi Petty Cash.
              </td>
            </tr>
          </tbody>
        </VTable>
      </VCardText>
    </VCard>

    <!-- Dialog Top-Up -->
    <VDialog v-model="topupDialog" max-width="480">
      <VCard title="Top-Up Kas Kecil (dari Kas & Bank 1101)">
        <VCardText>
          <VForm @submit.prevent="submitTopup">
            <VRow>
              <VCol cols="12">
                <AppTextField v-model="topupForm.txDate" label="Tanggal" type="date" />
              </VCol>
              <VCol cols="12">
                <AppTextField v-model.number="topupForm.amount" label="Nominal Top-Up (Rp)" type="number" min="1" />
              </VCol>
              <VCol cols="12">
                <AppTextarea v-model="topupForm.description" label="Keterangan" rows="2" />
              </VCol>
              <VCol cols="12">
                <label class="text-body-2 d-block mb-1">Bukti Transfer (Opsional)</label>
                <input type="file" accept=".pdf,.jpg,.jpeg,.png" @change="e => handleReceiptUpload(e, topupForm)">
              </VCol>
            </VRow>
            <div class="d-flex justify-end gap-2 mt-4">
              <VBtn variant="tonal" color="secondary" @click="topupDialog = false">Batal</VBtn>
              <VBtn type="submit" color="success" :loading="submitting || uploading">Simpan Top-Up</VBtn>
            </div>
          </VForm>
        </VCardText>
      </VCard>
    </VDialog>

    <!-- Dialog Pengeluaran -->
    <VDialog v-model="expenseDialog" max-width="520">
      <VCard title="Catat Pengeluaran Petty Cash / Utilitas">
        <VCardText>
          <VForm @submit.prevent="submitExpense">
            <VRow>
              <VCol cols="12" md="6">
                <AppTextField v-model="expenseForm.txDate" label="Tanggal" type="date" />
              </VCol>
              <VCol cols="12" md="6">
                <AppSelect v-model="expenseForm.category" :items="categoryOptions" label="Kategori" />
              </VCol>
              <VCol cols="12">
                <AppSelect
                  v-model="expenseForm.accountId"
                  :items="expenseAccounts"
                  label="Akun Beban COA (Opsional, default 6103)"
                  clearable
                />
              </VCol>
              <VCol cols="12">
                <AppTextField v-model.number="expenseForm.amount" label="Nominal (Rp)" type="number" min="1" />
              </VCol>
              <VCol cols="12">
                <AppTextarea v-model="expenseForm.description" label="Keterangan Pengeluaran" placeholder="Contoh: Bayar tagihan listrik & internet bulan ini" rows="2" />
              </VCol>
              <VCol cols="12">
                <VCheckbox
                  v-model="expenseForm.noReceipt"
                  label="Tanpa Bon / Struk (Tunai Kecil / Warung)"
                  color="warning"
                  density="compact"
                  hide-details
                />
              </VCol>
              <VCol v-if="!expenseForm.noReceipt" cols="12">
                <label class="text-body-2 d-block mb-1">Upload Struk / Bukti (Opsional)</label>
                <input type="file" accept=".pdf,.jpg,.jpeg,.png" @change="e => handleReceiptUpload(e, expenseForm)">
              </VCol>
              <VCol v-else cols="12">
                <VAlert type="info" variant="tonal" density="compact">
                  Pengeluaran akan ditandai <strong>[Tanpa Bon]</strong> pada keterangan untuk audit Finance.
                </VAlert>
              </VCol>
            </VRow>
            <div class="d-flex justify-end gap-2 mt-4">
              <VBtn variant="tonal" color="secondary" @click="expenseDialog = false">Batal</VBtn>
              <VBtn type="submit" :loading="submitting || uploading">Simpan Pengeluaran</VBtn>
            </div>
          </VForm>
        </VCardText>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" location="top end">
      {{ snackbar.text }}
    </VSnackbar>
  </section>
</template>
