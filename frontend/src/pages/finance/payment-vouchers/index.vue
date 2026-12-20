<script setup>
import coreService from '@/services/core.service'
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
const uploading = ref(false)
const statusFilter = ref('')
const page = ref(1)
const itemsPerPage = ref(20)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const summary = ref({ pendingCount: 0, approvedCount: 0, paidCount: 0, totalPaidAmount: 0 })
const vouchers = ref([])
const meta = ref({ page: 1, limit: 20, total: 0 })
const payablePool = ref([])
const bankAccounts = ref([])
const expenseAccounts = ref([])

const createDialog = ref(false)
const payDialog = ref(false)
const rejectDialog = ref(false)
const selectedVoucher = ref(null)

const createForm = reactive({
  voucherDate: new Date().toISOString().slice(0, 10),
  payeeName: '',
  payeeBankInfo: '',
  paymentMethod: 'bank_transfer',
  bankAccountId: null,
  notes: '',
  selectedPoolKeys: [],
  manualItems: [],
})

const manualDraft = reactive({
  description: '',
  amount: 0,
  accountId: null,
})

const payForm = reactive({
  transferReference: '',
  paymentDate: new Date().toISOString().slice(0, 10),
  bankAccountId: null,
  transferReceiptUrl: null,
})

const rejectNote = ref('')

const statusColors = {
  pending_approval: 'warning',
  approved: 'info',
  paid: 'success',
  rejected: 'error',
}

const statusLabels = {
  pending_approval: 'Menunggu Approval',
  approved: 'Disetujui (Siap Transfer)',
  paid: 'Sudah Dibayar',
  rejected: 'Ditolak',
}

const selectedPoolItems = computed(() => {
  const keySet = new Set(createForm.selectedPoolKeys)
  return payablePool.value.filter(p => keySet.has(`${p.sourceType}:${p.sourceId}`))
})

const combinedVoucherItems = computed(() => [
  ...selectedPoolItems.value.map(p => ({
    sourceType: p.sourceType,
    sourceId: p.sourceId,
    referenceNumber: p.referenceNumber,
    accountId: p.accountId || null,
    description: p.description,
    amount: p.amount,
  })),
  ...createForm.manualItems,
])

const totalCreateAmount = computed(() =>
  combinedVoucherItems.value.reduce((s, it) => s + Number(it.amount || 0), 0),
)

const showToast = (text, color = 'success') => {
  snackbar.color = color
  snackbar.text = text
  snackbar.show = true
}

const loadAll = async () => {
  loading.value = true
  try {
    const [res, poolRes, bankRes, coaRes] = await Promise.all([
      financeService.getPaymentVouchers({
        page: page.value,
        limit: itemsPerPage.value,
        status: statusFilter.value || undefined,
      }),
      financeService.getPayablePool(),
      financeService.getBankAccounts(),
      financeService.getCoa({ accountType: 'expense' }),
    ])
    summary.value = res.data?.summary || summary.value
    vouchers.value = res.data?.items || []
    meta.value = res.meta || { page: 1, limit: 20, total: vouchers.value.length }
    payablePool.value = poolRes.data || []
    bankAccounts.value = (bankRes.data?.items || []).filter(b => b.isActive)
    expenseAccounts.value = coaRes.data || []
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat data Payment Voucher'), 'error')
  } finally {
    loading.value = false
  }
}

const openCreate = () => {
  createForm.voucherDate = new Date().toISOString().slice(0, 10)
  createForm.payeeName = ''
  createForm.payeeBankInfo = ''
  createForm.paymentMethod = 'bank_transfer'
  createForm.bankAccountId = bankAccounts.value[0]?.coaAccountId?._id || null
  createForm.notes = ''
  createForm.selectedPoolKeys = []
  createForm.manualItems = []
  manualDraft.description = ''
  manualDraft.amount = 0
  manualDraft.accountId = expenseAccounts.value[0]?._id || null
  createDialog.value = true
}

const addManualItem = () => {
  if (!manualDraft.description.trim() || !manualDraft.amount || Number(manualDraft.amount) <= 0) {
    showToast('Isi deskripsi dan nominal item manual', 'error')
    return
  }
  createForm.manualItems.push({
    sourceType: 'other',
    sourceId: null,
    referenceNumber: '',
    accountId: manualDraft.accountId,
    description: manualDraft.description.trim(),
    amount: Number(manualDraft.amount),
  })
  manualDraft.description = ''
  manualDraft.amount = 0
}

const removeManualItem = idx => {
  createForm.manualItems.splice(idx, 1)
}

watch(() => createForm.selectedPoolKeys, () => {
  if (!createForm.payeeName.trim() && selectedPoolItems.value.length === 1 && selectedPoolItems.value[0].payeeHint) {
    createForm.payeeName = selectedPoolItems.value[0].payeeHint
  }
})

const submitCreate = async () => {
  if (!createForm.payeeName.trim()) {
    showToast('Nama penerima wajib diisi', 'error')
    return
  }
  if (!combinedVoucherItems.value.length) {
    showToast('Pilih minimal 1 kebutuhan pembayaran atau tambah baris manual', 'error')
    return
  }
  saving.value = true
  try {
    await financeService.createPaymentVoucher({
      voucherDate: createForm.voucherDate,
      payeeName: createForm.payeeName.trim(),
      payeeBankInfo: createForm.payeeBankInfo.trim(),
      paymentMethod: createForm.paymentMethod,
      bankAccountId: createForm.bankAccountId,
      notes: createForm.notes.trim(),
      items: combinedVoucherItems.value,
    })
    createDialog.value = false
    showToast('Payment Voucher berhasil dibuat & siap dicetak untuk tanda tangan')
    await loadAll()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal membuat Payment Voucher'), 'error')
  } finally {
    saving.value = false
  }
}

const downloadPdf = async item => {
  try {
    const res = await financeService.downloadPaymentVoucherPdf(item._id)
    const blob = new Blob([res.data], { type: 'application/pdf' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${item.voucherNumber}.pdf`
    link.click()
    window.URL.revokeObjectURL(url)
  } catch {
    showToast('Gagal mengunduh PDF Payment Voucher', 'error')
  }
}

const handleApprove = async item => {
  saving.value = true
  try {
    await financeService.approvePaymentVoucher(item._id)
    showToast(`${item.voucherNumber} disetujui & siap transfer`)
    await loadAll()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyetujui voucher'), 'error')
  } finally {
    saving.value = false
  }
}

const openReject = item => {
  selectedVoucher.value = item
  rejectNote.value = ''
  rejectDialog.value = true
}

const submitReject = async () => {
  saving.value = true
  try {
    await financeService.rejectPaymentVoucher(selectedVoucher.value._id, { rejectionNote: rejectNote.value })
    rejectDialog.value = false
    showToast('Payment Voucher ditolak')
    await loadAll()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menolak voucher'), 'error')
  } finally {
    saving.value = false
  }
}

const openPay = item => {
  selectedVoucher.value = item
  payForm.transferReference = ''
  payForm.paymentDate = new Date().toISOString().slice(0, 10)
  payForm.bankAccountId = item.bankAccountId?._id || bankAccounts.value[0]?.coaAccountId?._id || null
  payForm.transferReceiptUrl = null
  payDialog.value = true
}

const handleReceiptUpload = async event => {
  const file = event.target?.files?.[0]
  if (!file) return
  uploading.value = true
  try {
    const res = await coreService.uploadFile(file, 'finance')
    payForm.transferReceiptUrl = res.data?.url || null
    showToast('Bukti transfer berhasil diunggah')
  } catch {
    showToast('Gagal mengunggah bukti transfer', 'error')
  } finally {
    uploading.value = false
  }
}

const submitPay = async () => {
  if (!payForm.transferReference.trim()) {
    showToast('Nomor referensi transfer wajib diisi', 'error')
    return
  }
  saving.value = true
  try {
    await financeService.payPaymentVoucher(selectedVoucher.value._id, {
      transferReference: payForm.transferReference.trim(),
      paymentDate: payForm.paymentDate,
      bankAccountId: payForm.bankAccountId,
      transferReceiptUrl: payForm.transferReceiptUrl,
    })
    payDialog.value = false
    showToast('Transfer bank tercatat, status dokumen diperbarui & jurnal otomatis diposting')
    await loadAll()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mencatat pembayaran voucher'), 'error')
  } finally {
    saving.value = false
  }
}

const headers = [
  { title: 'No. Voucher', key: 'voucherNumber', sortable: false },
  { title: 'Penerima', key: 'payeeName', sortable: false },
  { title: 'Rincian Kebutuhan', key: 'items', sortable: false },
  { title: 'Total Nominal', key: 'totalAmount', align: 'end', sortable: false },
  { title: 'Status', key: 'status', sortable: false },
  { title: 'Aksi', key: 'actions', align: 'end', sortable: false },
]

watch([page, itemsPerPage, statusFilter], loadAll)
onMounted(loadAll)
</script>

<template>
  <div>
    <!-- Summary Cards -->
    <VRow class="mb-4">
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="warning">
          <VCardText class="pa-4">
            <div class="text-caption">Menunggu Approval</div>
            <div class="text-h5 font-weight-bold">{{ summary.pendingCount }} Voucher</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="info">
          <VCardText class="pa-4">
            <div class="text-caption">Disetujui (Siap Transfer)</div>
            <div class="text-h5 font-weight-bold">{{ summary.approvedCount }} Voucher</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="success">
          <VCardText class="pa-4">
            <div class="text-caption">Sudah Dibayar</div>
            <div class="text-h5 font-weight-bold">{{ summary.paidCount }} Voucher</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="primary">
          <VCardText class="pa-4">
            <div class="text-caption">Total Dana Terbayar</div>
            <div class="text-h5 font-weight-bold">{{ formatRupiah(summary.totalPaidAmount) }}</div>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-file-certificate" color="primary" />
            <span>Payment Voucher (Gabungan Multi-Kebutuhan & Otorisasi Transfer)</span>
          </div>
          <VBtn
            v-if="can('finance:ledger:create')"
            color="primary"
            prepend-icon="tabler-plus"
            @click="openCreate"
          >
            Buat Payment Voucher
          </VBtn>
        </VCardTitle>
      </VCardItem>

      <VCardText>
        <VRow class="mb-3">
          <VCol cols="12" md="4">
            <AppSelect
              v-model="statusFilter"
              :items="[
                { title: 'Semua Status', value: '' },
                { title: 'Menunggu Approval', value: 'pending_approval' },
                { title: 'Disetujui (Siap Transfer)', value: 'approved' },
                { title: 'Sudah Dibayar', value: 'paid' },
                { title: 'Ditolak', value: 'rejected' },
              ]"
            />
          </VCol>
        </VRow>

        <VDataTableServer
          v-model:page="page"
          v-model:items-per-page="itemsPerPage"
          :headers="headers"
          :items="vouchers"
          :items-length="meta.total"
          :loading="loading"
          class="text-no-wrap"
        >
          <template #item.voucherNumber="{ item }">
            <div class="font-weight-semibold">{{ item.voucherNumber }}</div>
            <div class="text-caption text-medium-emphasis">{{ formatDate(item.voucherDate) }}</div>
          </template>

          <template #item.payeeName="{ item }">
            <div class="font-weight-medium">{{ item.payeeName }}</div>
            <div class="text-caption text-medium-emphasis">{{ item.payeeBankInfo || '-' }}</div>
          </template>

          <template #item.items="{ item }">
            <div style="max-width: 300px; white-space: normal;">
              <div v-for="(it, i) in item.items.slice(0, 3)" :key="i" class="text-caption">
                • {{ it.description }} (<strong>{{ formatRupiah(it.amount) }}</strong>)
              </div>
              <div v-if="item.items.length > 3" class="text-caption text-primary">
                +{{ item.items.length - 3 }} kebutuhan lainnya
              </div>
            </div>
          </template>

          <template #item.totalAmount="{ item }">
            <span class="font-weight-bold">{{ formatRupiah(item.totalAmount) }}</span>
            <div v-if="item.transferReference" class="text-caption text-success">
              Ref: {{ item.transferReference }}
            </div>
          </template>

          <template #item.status="{ item }">
            <VChip size="small" :color="statusColors[item.status]" variant="tonal">
              {{ statusLabels[item.status] || item.status }}
            </VChip>
          </template>

          <template #item.actions="{ item }">
            <div class="d-flex justify-end gap-1">
              <VBtn icon size="small" variant="text" color="info" @click="downloadPdf(item)">
                <VIcon icon="tabler-printer" />
                <VTooltip activator="parent">Cetak PDF Tanda Tangan</VTooltip>
              </VBtn>
              <template v-if="item.status === 'pending_approval' && can('finance:expense:approve')">
                <VBtn size="small" color="success" variant="tonal" :loading="saving" @click="handleApprove(item)">
                  Setujui
                </VBtn>
                <VBtn size="small" color="error" variant="text" @click="openReject(item)">
                  Tolak
                </VBtn>
              </template>
              <VBtn
                v-if="item.status === 'approved' && can('finance:payment:create')"
                size="small"
                color="primary"
                prepend-icon="tabler-transfer"
                @click="openPay(item)"
              >
                Catat Transfer
              </VBtn>
            </div>
          </template>
        </VDataTableServer>
      </VCardText>
    </VCard>

    <!-- Dialog Buat Payment Voucher -->
    <VDialog v-model="createDialog" max-width="760">
      <VCard>
        <VCardTitle>Buat Payment Voucher (Multi-Kebutuhan)</VCardTitle>
        <VCardText>
          <VRow>
            <VCol cols="12" md="4">
              <AppTextField v-model="createForm.voucherDate" label="Tanggal Voucher *" type="date" />
            </VCol>
            <VCol cols="12" md="4">
              <AppTextField v-model="createForm.payeeName" label="Dibayarkan Kepada *" placeholder="Vendor / Karyawan / DJP" />
            </VCol>
            <VCol cols="12" md="4">
              <AppTextField v-model="createForm.payeeBankInfo" label="Rekening Tujuan" placeholder="BCA 1234567890" />
            </VCol>
            <VCol cols="12" md="6">
              <AppSelect
                v-model="createForm.paymentMethod"
                label="Metode Pembayaran"
                :items="[
                  { title: 'Transfer Bank', value: 'bank_transfer' },
                  { title: 'Tunai (Cash)', value: 'cash' },
                  { title: 'Giro / Cek', value: 'giro' },
                  { title: 'Virtual Account', value: 'virtual_account' },
                ]"
              />
            </VCol>
            <VCol cols="12" md="6">
              <AppSelect
                v-model="createForm.bankAccountId"
                label="Sumber Kas / Bank"
                :items="bankAccounts.map(b => ({ title: `${b.bankName} (${b.coaAccountId?.code})`, value: b.coaAccountId?._id }))"
              />
            </VCol>

            <VCol cols="12">
              <AppSelect
                v-model="createForm.selectedPoolKeys"
                label="Pilih Kebutuhan Siap Bayar (Vendor Bill / Expense / Kasbon / Pajak)"
                multiple
                chips
                closable-chips
                :items="payablePool.map(p => ({
                  title: `${p.description} — ${formatRupiah(p.amount)}`,
                  value: `${p.sourceType}:${p.sourceId}`,
                }))"
              />
            </VCol>

            <VCol cols="12">
              <div class="text-subtitle-2 mb-2">Tambah Kebutuhan Manual (Opsional)</div>
              <VRow align="center">
                <VCol cols="12" md="5">
                  <AppTextField v-model="manualDraft.description" placeholder="Deskripsi kebutuhan..." density="compact" />
                </VCol>
                <VCol cols="12" md="3">
                  <AppSelect
                    v-model="manualDraft.accountId"
                    density="compact"
                    :items="expenseAccounts.map(a => ({ title: `${a.code} — ${a.name}`, value: a._id }))"
                  />
                </VCol>
                <VCol cols="8" md="3">
                  <AppTextField v-model.number="manualDraft.amount" type="number" placeholder="Nominal" density="compact" />
                </VCol>
                <VCol cols="4" md="1">
                  <VBtn icon size="small" color="primary" variant="tonal" @click="addManualItem">
                    <VIcon icon="tabler-plus" />
                  </VBtn>
                </VCol>
              </VRow>
            </VCol>

            <VCol v-if="combinedVoucherItems.length" cols="12">
              <VTable density="compact" class="border rounded">
                <thead>
                  <tr>
                    <th>Kebutuhan</th>
                    <th class="text-end">Nominal</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(it, idx) in combinedVoucherItems" :key="idx">
                    <td>{{ it.description }}</td>
                    <td class="text-end font-weight-semibold">{{ formatRupiah(it.amount) }}</td>
                    <td class="text-end">
                      <VBtn
                        v-if="it.sourceType === 'other'"
                        icon
                        size="x-small"
                        variant="text"
                        color="error"
                        @click="removeManualItem(idx - selectedPoolItems.length)"
                      >
                        <VIcon icon="tabler-x" />
                      </VBtn>
                    </td>
                  </tr>
                  <tr class="font-weight-bold bg-var-theme-background">
                    <td>TOTAL PAYMENT VOUCHER</td>
                    <td class="text-end text-primary">{{ formatRupiah(totalCreateAmount) }}</td>
                    <td />
                  </tr>
                </tbody>
              </VTable>
            </VCol>

            <VCol cols="12">
              <AppTextarea v-model="createForm.notes" label="Catatan Tambahan" rows="2" />
            </VCol>
          </VRow>
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="createDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="saving" @click="submitCreate">Simpan Payment Voucher</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Catat Transfer Bank -->
    <VDialog v-model="payDialog" max-width="520">
      <VCard v-if="selectedVoucher">
        <VCardTitle>Catat Transfer Bank — {{ selectedVoucher.voucherNumber }}</VCardTitle>
        <VCardText>
          <VAlert type="info" variant="tonal" class="mb-4">
            Total Transfer: <strong>{{ formatRupiah(selectedVoucher.totalAmount) }}</strong> ke <strong>{{ selectedVoucher.payeeName }}</strong>. Setelah disimpan, jurnal akuntansi & status dokumen terkait otomatis diperbarui.
          </VAlert>
          <AppTextField v-model="payForm.transferReference" label="No. Referensi Transfer / Bukti Bank *" class="mb-3" />
          <AppTextField v-model="payForm.paymentDate" label="Tanggal Transfer *" type="date" class="mb-3" />
          <AppSelect
            v-model="payForm.bankAccountId"
            label="Rekening Sumber Pembayaran *"
            class="mb-3"
            :items="bankAccounts.map(b => ({ title: `${b.bankName} (${b.coaAccountId?.code})`, value: b.coaAccountId?._id }))"
          />
          <VFileInput
            label="Upload Bukti Transfer (Opsional)"
            accept=".pdf,image/*"
            :loading="uploading"
            @change="handleReceiptUpload"
          />
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="payDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="saving" @click="submitPay">Simpan & Posting Jurnal</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Tolak -->
    <VDialog v-model="rejectDialog" max-width="460">
      <VCard>
        <VCardTitle>Tolak Payment Voucher</VCardTitle>
        <VCardText>
          <AppTextarea v-model="rejectNote" label="Alasan Penolakan" rows="3" />
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="rejectDialog = false">Batal</VBtn>
          <VBtn color="error" :loading="saving" @click="submitReject">Tolak</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
