<script setup>
import financeService from '@/services/finance.service'
import { useFinanceStore } from '@/stores/finance'
import { formatDate, formatRupiah } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'finance:invoice:read',
  },
})

const route = useRoute()
const financeStore = useFinanceStore()
const { can } = usePermission()

const invoice = ref(null)
const payments = ref([])
const loading = ref(false)
const actionLoading = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const paymentDialog = ref(false)
const paymentForm = reactive({
  amount: 0,
  paymentDate: new Date().toISOString().slice(0, 10),
  method: 'bank_transfer',
  bankAccountId: null,
  referenceNo: '',
  notes: '',
})

const bankAccounts = computed(() =>
  financeStore.coaList.filter(a => a.accountType === 'asset' && ['1101', '1102', '1103'].includes(a.code)),
)

const statusColorMap = {
  draft: 'secondary',
  sent: 'info',
  partially_paid: 'warning',
  paid: 'success',
  overdue: 'error',
  void: 'default',
}

const remainingAmount = computed(() => {
  if (!invoice.value) return 0
  const target = invoice.value.netPayable ?? (invoice.value.grandTotal - (invoice.value.pph23Amount || 0))
  return Math.max(0, target - (invoice.value.paidAmount || 0))
})

const loadDetail = async () => {
  loading.value = true
  try {
    const data = await financeStore.fetchInvoiceById(route.params.id)
    invoice.value = data.invoice || data
    payments.value = data.payments || []
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal memuat detail invoice'
    snackbar.show = true
  } finally {
    loading.value = false
  }
}

const changeStatus = async newStatus => {
  actionLoading.value = true
  try {
    await financeService.updateInvoice(invoice.value._id, { status: newStatus })
    snackbar.color = 'success'
    snackbar.text = newStatus === 'sent'
      ? 'Invoice diterbitkan dan Jurnal Piutang (AR) otomatis tercatat'
      : 'Invoice dibatalkan (Void) dan Jurnal Pembalik otomatis tercatat'
    snackbar.show = true
    await loadDetail()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal memperbarui status invoice'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const openPaymentDialog = () => {
  paymentForm.amount = remainingAmount.value
  paymentForm.paymentDate = new Date().toISOString().slice(0, 10)
  paymentForm.method = 'bank_transfer'
  paymentForm.bankAccountId = bankAccounts.value[0]?._id || null
  paymentForm.referenceNo = ''
  paymentForm.notes = ''
  paymentDialog.value = true
}

const submitPayment = async () => {
  if (!paymentForm.bankAccountId || Number(paymentForm.amount) <= 0) {
    snackbar.color = 'error'
    snackbar.text = 'Nominal dan akun Kas/Bank penerima wajib diisi'
    snackbar.show = true
    return
  }

  actionLoading.value = true
  try {
    await financeService.createPayment({
      paymentDirection: 'in_ar',
      invoiceId: invoice.value._id,
      amount: Number(paymentForm.amount),
      paymentDate: paymentForm.paymentDate,
      method: paymentForm.method,
      bankAccountId: paymentForm.bankAccountId,
      referenceNo: paymentForm.referenceNo,
      notes: paymentForm.notes,
    })
    paymentDialog.value = false
    snackbar.color = 'success'
    snackbar.text = 'Pembayaran AR berhasil dicatat & jurnal otomatis terposting'
    snackbar.show = true
    await loadDetail()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal mencatat pembayaran'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const downloadPdf = async () => {
  try {
    const res = await financeService.downloadInvoicePdf(invoice.value._id)
    const blob = new Blob([res.data], { type: 'application/pdf' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${invoice.value.invoiceNumber}.pdf`
    link.click()
    URL.revokeObjectURL(url)
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = 'Gagal mengunduh PDF invoice'
    snackbar.show = true
  }
}

onMounted(async () => {
  await Promise.all([financeStore.fetchCoa(), loadDetail()])
})
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-center justify-space-between gap-3 mb-4">
      <div class="d-flex align-center gap-2">
        <VBtn icon variant="tonal" size="small" to="/finance/invoices">
          <VIcon icon="tabler-arrow-left" />
        </VBtn>
        <div>
          <h4 class="text-h4">
            {{ invoice?.invoiceNumber || 'Detail Invoice' }}
          </h4>
          <span v-if="invoice" class="text-body-2 text-medium-emphasis">
            {{ invoice.clientId?.companyName }}
          </span>
        </div>
        <VChip v-if="invoice" :color="statusColorMap[invoice.status] || 'secondary'" variant="tonal" class="ms-2">
          {{ invoice.status }}
        </VChip>
      </div>

      <div v-if="invoice" class="d-flex flex-wrap gap-2">
        <VBtn variant="tonal" color="secondary" prepend-icon="tabler-file-type-pdf" @click="downloadPdf">
          Unduh PDF
        </VBtn>

        <VBtn
          v-if="invoice.status === 'draft' && can('finance:invoice:update')"
          color="info"
          prepend-icon="tabler-send"
          :loading="actionLoading"
          @click="changeStatus('sent')"
        >
          Terbitkan (Sent)
        </VBtn>

        <VBtn
          v-if="['sent', 'partially_paid', 'overdue'].includes(invoice.status) && can('finance:payment:create')"
          color="success"
          prepend-icon="tabler-cash"
          @click="openPaymentDialog"
        >
          Catat Pembayaran AR
        </VBtn>

        <VBtn
          v-if="['draft', 'sent'].includes(invoice.status) && (invoice.paidAmount || 0) === 0 && can('finance:invoice:update')"
          color="error"
          variant="tonal"
          prepend-icon="tabler-ban"
          :loading="actionLoading"
          @click="changeStatus('void')"
        >
          Void Invoice
        </VBtn>
      </div>
    </div>

    <VProgressLinear v-if="loading" indeterminate color="primary" class="mb-4" />

    <VRow v-if="invoice">
      <VCol cols="12" lg="8">
        <VCard class="mb-4">
          <VCardTitle>Rincian Tagihan</VCardTitle>
          <VCardText>
            <VRow class="mb-4">
              <VCol cols="6" md="3">
                <div class="text-caption text-medium-emphasis">Tanggal Terbit</div>
                <div class="font-weight-medium">{{ formatDate(invoice.issueDate) }}</div>
              </VCol>
              <VCol cols="6" md="3">
                <div class="text-caption text-medium-emphasis">Jatuh Tempo</div>
                <div class="font-weight-medium">{{ formatDate(invoice.dueDate) }}</div>
              </VCol>
              <VCol cols="12" md="6">
                <div class="text-caption text-medium-emphasis">Proyek Terkait</div>
                <div class="font-weight-medium">
                  {{ invoice.projectId ? `${invoice.projectId.projectNumber} — ${invoice.projectId.name}` : 'Non-Proyek' }}
                </div>
              </VCol>
            </VRow>

            <VTable density="comfortable">
              <thead>
                <tr>
                  <th>Deskripsi</th>
                  <th class="text-end">Qty</th>
                  <th class="text-end">Harga Satuan</th>
                  <th class="text-end">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(it, idx) in invoice.items" :key="idx">
                  <td>{{ it.description }}</td>
                  <td class="text-end">{{ it.qty }}</td>
                  <td class="text-end">{{ formatRupiah(it.unitPrice) }}</td>
                  <td class="text-end font-weight-medium">{{ formatRupiah(it.subtotal || (it.qty * it.unitPrice)) }}</td>
                </tr>
              </tbody>
            </VTable>

            <div v-if="invoice.notes" class="mt-4 pa-3 bg-var-theme-background rounded">
              <div class="text-caption text-medium-emphasis mb-1">Catatan</div>
              <div>{{ invoice.notes }}</div>
            </div>
          </VCardText>
        </VCard>

        <VCard>
          <VCardTitle>Riwayat Pembayaran Diterima</VCardTitle>
          <VCardText>
            <VTable v-if="payments.length" density="comfortable">
              <thead>
                <tr>
                  <th>No. Pembayaran</th>
                  <th>Tanggal</th>
                  <th>Metode & Bank</th>
                  <th>Referensi</th>
                  <th class="text-end">Nominal</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="pay in payments" :key="pay._id">
                  <td class="font-weight-medium">{{ pay.paymentNumber }}</td>
                  <td>{{ formatDate(pay.paymentDate) }}</td>
                  <td>{{ pay.method }} — {{ pay.bankAccountId?.name || '-' }}</td>
                  <td>{{ pay.referenceNo || '-' }}</td>
                  <td class="text-end text-success font-weight-semibold">{{ formatRupiah(pay.amount) }}</td>
                </tr>
              </tbody>
            </VTable>
            <div v-else class="text-center text-medium-emphasis py-6">
              Belum ada pembayaran tercatat untuk invoice ini.
            </div>
          </VCardText>
        </VCard>
      </VCol>

      <VCol cols="12" lg="4">
        <VCard>
          <VCardTitle>Ringkasan Nilai</VCardTitle>
          <VCardText>
            <div class="d-flex justify-space-between mb-2">
              <span class="text-medium-emphasis">Subtotal</span>
              <span>{{ formatRupiah(invoice.subtotal) }}</span>
            </div>
            <div v-if="invoice.discountAmount > 0" class="d-flex justify-space-between mb-2">
              <span class="text-medium-emphasis">Diskon</span>
              <span class="text-error">- {{ formatRupiah(invoice.discountAmount) }}</span>
            </div>
            <div class="d-flex justify-space-between mb-2">
              <span class="text-medium-emphasis">PPN ({{ invoice.taxPercent }}%)</span>
              <span>{{ formatRupiah(invoice.taxAmount) }}</span>
            </div>
            <VDivider class="my-2" />
            <div class="d-flex justify-space-between text-h6 mb-2">
              <span>Grand Total</span>
              <span>{{ formatRupiah(invoice.grandTotal) }}</span>
            </div>
            <div v-if="invoice.pph23Amount > 0" class="d-flex justify-space-between text-warning mb-2">
              <span>Potongan PPh 23 ({{ invoice.pph23Percent }}%)</span>
              <span>- {{ formatRupiah(invoice.pph23Amount) }}</span>
            </div>
            <div class="d-flex justify-space-between mb-2">
              <span class="text-medium-emphasis">Total Terbayar</span>
              <span class="text-success font-weight-semibold">{{ formatRupiah(invoice.paidAmount) }}</span>
            </div>
            <VDivider class="my-2" />
            <div class="d-flex justify-space-between text-h6">
              <span>Sisa Piutang</span>
              <span :class="remainingAmount > 0 ? 'text-error' : 'text-success'">
                {{ formatRupiah(remainingAmount) }}
              </span>
            </div>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <!-- Dialog Catat Pembayaran AR -->
    <VDialog v-model="paymentDialog" max-width="520">
      <VCard>
        <VCardTitle>Catat Pembayaran Masuk (AR)</VCardTitle>
        <VCardText>
          <VAlert type="info" variant="tonal" density="compact" class="mb-4">
            Sisa piutang maksimal: <strong>{{ formatRupiah(remainingAmount) }}</strong>
          </VAlert>

          <AppTextField
            v-model.number="paymentForm.amount"
            label="Nominal Diterima (Rp) *"
            type="number"
            min="1"
            :max="remainingAmount"
            class="mb-3"
          />

          <VRow>
            <VCol cols="6">
              <AppTextField v-model="paymentForm.paymentDate" label="Tanggal Bayar" type="date" />
            </VCol>
            <VCol cols="6">
              <AppSelect
                v-model="paymentForm.method"
                label="Metode"
                :items="[
                  { title: 'Transfer Bank', value: 'bank_transfer' },
                  { title: 'Tunai / Kas', value: 'cash' },
                  { title: 'Cek / Giro', value: 'check' },
                  { title: 'Lainnya', value: 'other' },
                ]"
              />
            </VCol>
          </VRow>

          <AppSelect
            v-model="paymentForm.bankAccountId"
            label="Akun Kas / Bank Penerima *"
            :items="bankAccounts"
            :item-title="item => `${item.code} — ${item.name}`"
            item-value="_id"
            class="my-3"
          />

          <AppTextField
            v-model="paymentForm.referenceNo"
            label="No. Referensi / Mutasi Bank"
            placeholder="Contoh: TRF-BCA-20261219"
            class="mb-3"
          />

          <AppTextarea v-model="paymentForm.notes" label="Catatan" rows="2" />
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="paymentDialog = false">Batal</VBtn>
          <VBtn color="success" :loading="actionLoading" @click="submitPayment">
            Simpan Pembayaran
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
