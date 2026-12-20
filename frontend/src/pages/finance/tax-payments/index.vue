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
const taxTypeFilter = ref('')
const page = ref(1)
const itemsPerPage = ref(20)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const summary = ref({
  balances: { ppnOutput: 0, ppnInput: 0, ppnNetPayable: 0, pph23: 0, pph21: 0 },
  unsettledInvoices: [],
})
const items = ref([])
const meta = ref({ page: 1, limit: 20, total: 0 })
const bankAccounts = ref([])

const createDialog = ref(false)
const payDialog = ref(false)
const rejectDialog = ref(false)
const selectedItem = ref(null)

const createForm = reactive({
  taxType: 'ppn_invoice',
  taxPeriod: new Date().toISOString().slice(0, 7),
  invoiceIds: [],
  ppnOutputAmount: 0,
  ppnInputAmount: 0,
  netPayableAmount: 0,
  ebillingCode: '',
  notes: '',
})

const payForm = reactive({
  ebillingCode: '',
  ntpn: '',
  paymentDate: new Date().toISOString().slice(0, 10),
  bankAccountId: null,
  receiptUrl: null,
})

const rejectNote = ref('')

const taxTypeLabels = {
  ppn_invoice: 'PPN per Invoice',
  ppn_masa: 'PPN Masa (Kompensasi)',
  pph21: 'PPh 21 & BPJS',
  pph23: 'Hutang PPh 23',
}

const statusColorMap = {
  pending_approval: 'warning',
  approved: 'info',
  paid: 'success',
  rejected: 'error',
}

const statusLabelMap = {
  pending_approval: 'Menunggu Approval',
  approved: 'Disetujui (Siap Bayar)',
  paid: 'Sudah Disetor',
  rejected: 'Ditolak',
}

const selectedInvoiceTotalPpn = computed(() => {
  const set = new Set(createForm.invoiceIds)
  return (summary.value.unsettledInvoices || [])
    .filter(inv => set.has(inv._id))
    .reduce((s, inv) => s + Number(inv.taxAmount || 0), 0)
})

const computedNetPayable = computed(() => {
  if (createForm.taxType === 'ppn_invoice')
    return selectedInvoiceTotalPpn.value
  if (createForm.taxType === 'ppn_masa')
    return Math.max(0, Number(createForm.ppnOutputAmount || 0) - Number(createForm.ppnInputAmount || 0))
  return Number(createForm.netPayableAmount || 0)
})

const showToast = (text, color = 'success') => {
  snackbar.color = color
  snackbar.text = text
  snackbar.show = true
}

const loadAll = async () => {
  loading.value = true
  try {
    const [sumRes, listRes, coaRes] = await Promise.all([
      financeService.getTaxSummary(),
      financeService.getTaxPayments({
        page: page.value,
        limit: itemsPerPage.value,
        status: statusFilter.value || undefined,
        taxType: taxTypeFilter.value || undefined,
      }),
      financeService.getCoa({ accountType: 'asset' }),
    ])
    summary.value = sumRes.data || summary.value
    items.value = listRes.data || []
    meta.value = listRes.meta || { page: 1, limit: 20, total: items.value.length }
    const coas = coaRes.data || []
    bankAccounts.value = coas.filter(a => a.code === '1101' || a.name.toLowerCase().includes('bank') || a.name.toLowerCase().includes('kas'))
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat data setor pajak'), 'error')
  } finally {
    loading.value = false
  }
}

const openCreate = () => {
  createForm.taxType = 'ppn_invoice'
  createForm.taxPeriod = new Date().toISOString().slice(0, 7)
  createForm.invoiceIds = []
  createForm.ppnOutputAmount = summary.value.balances.ppnOutput || 0
  createForm.ppnInputAmount = summary.value.balances.ppnInput || 0
  createForm.netPayableAmount = 0
  createForm.ebillingCode = ''
  createForm.notes = ''
  createDialog.value = true
}

watch(() => createForm.taxType, val => {
  if (val === 'ppn_masa') {
    createForm.ppnOutputAmount = summary.value.balances.ppnOutput || 0
    createForm.ppnInputAmount = summary.value.balances.ppnInput || 0
  } else if (val === 'pph23') {
    createForm.netPayableAmount = summary.value.balances.pph23 || 0
  } else if (val === 'pph21') {
    createForm.netPayableAmount = summary.value.balances.pph21 || 0
  }
})

const submitCreate = async () => {
  saving.value = true
  try {
    await financeService.createTaxPayment({
      taxType: createForm.taxType,
      taxPeriod: createForm.taxPeriod,
      invoiceIds: createForm.taxType === 'ppn_invoice' ? createForm.invoiceIds : [],
      ppnOutputAmount: Number(createForm.ppnOutputAmount || 0),
      ppnInputAmount: Number(createForm.ppnInputAmount || 0),
      netPayableAmount: computedNetPayable.value,
      ebillingCode: createForm.ebillingCode,
      notes: createForm.notes,
    })
    createDialog.value = false
    showToast('Pengajuan setor pajak berhasil dibuat')
    await loadAll()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal membuat pengajuan setor pajak'), 'error')
  } finally {
    saving.value = false
  }
}

const handleApprove = async item => {
  saving.value = true
  try {
    await financeService.approveTaxPayment(item._id)
    showToast(`Pengajuan ${item.taxNumber} disetujui`)
    await loadAll()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyetujui pengajuan'), 'error')
  } finally {
    saving.value = false
  }
}

const openReject = item => {
  selectedItem.value = item
  rejectNote.value = ''
  rejectDialog.value = true
}

const submitReject = async () => {
  saving.value = true
  try {
    await financeService.rejectTaxPayment(selectedItem.value._id, { rejectionNote: rejectNote.value })
    rejectDialog.value = false
    showToast('Pengajuan setor pajak ditolak')
    await loadAll()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menolak pengajuan'), 'error')
  } finally {
    saving.value = false
  }
}

const openPay = item => {
  selectedItem.value = item
  payForm.ebillingCode = item.ebillingCode || ''
  payForm.ntpn = ''
  payForm.paymentDate = new Date().toISOString().slice(0, 10)
  payForm.bankAccountId = bankAccounts.value[0]?._id || null
  payForm.receiptUrl = null
  payDialog.value = true
}

const handleReceiptUpload = async event => {
  const file = event.target?.files?.[0]
  if (!file) return
  uploading.value = true
  try {
    const res = await coreService.uploadFile(file, 'finance')
    payForm.receiptUrl = res.data?.url || null
    showToast('Bukti BPN/NTPN berhasil diunggah')
  } catch {
    showToast('Gagal mengunggah bukti setor', 'error')
  } finally {
    uploading.value = false
  }
}

const submitPay = async () => {
  if (!payForm.ntpn.trim()) {
    showToast('Nomor NTPN wajib diisi', 'error')
    return
  }
  saving.value = true
  try {
    await financeService.payTaxPayment(selectedItem.value._id, {
      ebillingCode: payForm.ebillingCode,
      ntpn: payForm.ntpn.trim(),
      paymentDate: payForm.paymentDate,
      bankAccountId: payForm.bankAccountId,
      receiptUrl: payForm.receiptUrl,
    })
    payDialog.value = false
    showToast('Setoran pajak berhasil dibayarkan & jurnal otomatis tercatat')
    await loadAll()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mencatat pembayaran pajak'), 'error')
  } finally {
    saving.value = false
  }
}

const headers = [
  { title: 'No. Dokumen', key: 'taxNumber', sortable: false },
  { title: 'Jenis & Masa', key: 'taxType', sortable: false },
  { title: 'Referensi Invoice / Detail', key: 'invoiceIds', sortable: false },
  { title: 'Nominal Setor', key: 'netPayableAmount', align: 'end', sortable: false },
  { title: 'e-Billing / NTPN', key: 'ntpn', sortable: false },
  { title: 'Status', key: 'status', sortable: false },
  { title: 'Aksi', key: 'actions', align: 'end', sortable: false },
]

watch([page, itemsPerPage, statusFilter, taxTypeFilter], loadAll)
onMounted(loadAll)
</script>

<template>
  <div>
    <VRow class="mb-4">
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="warning">
          <VCardText class="pa-4">
            <div class="text-caption">Saldo PPN Keluaran (2102)</div>
            <div class="text-h5 font-weight-bold">{{ formatRupiah(summary.balances.ppnOutput) }}</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="info">
          <VCardText class="pa-4">
            <div class="text-caption">Saldo PPN Masukan (1105)</div>
            <div class="text-h5 font-weight-bold">{{ formatRupiah(summary.balances.ppnInput) }}</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="error">
          <VCardText class="pa-4">
            <div class="text-caption">Estimasi PPN Kurang Bayar</div>
            <div class="text-h5 font-weight-bold">{{ formatRupiah(summary.balances.ppnNetPayable) }}</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="secondary">
          <VCardText class="pa-4">
            <div class="text-caption">Invoice PPN Belum Disetor</div>
            <div class="text-h5 font-weight-bold">{{ summary.unsettledInvoices.length }} Invoice</div>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-receipt-tax" color="primary" />
            <span>Pengajuan & Setor Pajak (PPN / PPh)</span>
          </div>
          <VBtn
            v-if="can('finance:ledger:create')"
            color="primary"
            prepend-icon="tabler-plus"
            @click="openCreate"
          >
            Ajukan Setor Pajak
          </VBtn>
        </VCardTitle>
      </VCardItem>

      <VCardText>
        <VRow class="mb-3">
          <VCol cols="12" md="4">
            <AppSelect
              v-model="taxTypeFilter"
              :items="[
                { title: 'Semua Jenis Pajak', value: '' },
                { title: 'PPN per Invoice', value: 'ppn_invoice' },
                { title: 'PPN Masa (Kompensasi)', value: 'ppn_masa' },
                { title: 'PPh 21 & BPJS', value: 'pph21' },
                { title: 'Hutang PPh 23', value: 'pph23' },
              ]"
            />
          </VCol>
          <VCol cols="12" md="4">
            <AppSelect
              v-model="statusFilter"
              :items="[
                { title: 'Semua Status', value: '' },
                { title: 'Menunggu Approval', value: 'pending_approval' },
                { title: 'Disetujui (Siap Bayar)', value: 'approved' },
                { title: 'Sudah Disetor', value: 'paid' },
                { title: 'Ditolak', value: 'rejected' },
              ]"
            />
          </VCol>
        </VRow>

        <VDataTableServer
          v-model:page="page"
          v-model:items-per-page="itemsPerPage"
          :headers="headers"
          :items="items"
          :items-length="meta.total"
          :loading="loading"
          class="text-no-wrap"
        >
          <template #item.taxNumber="{ item }">
            <div class="font-weight-semibold">{{ item.taxNumber }}</div>
            <div class="text-caption text-medium-emphasis">{{ formatDate(item.createdAt) }}</div>
          </template>

          <template #item.taxType="{ item }">
            <VChip size="small" color="primary" variant="tonal" class="mb-1">
              {{ taxTypeLabels[item.taxType] || item.taxType }}
            </VChip>
            <div class="text-caption">Masa: {{ item.taxPeriod }}</div>
          </template>

          <template #item.invoiceIds="{ item }">
            <div v-if="item.invoiceIds?.length" class="d-flex flex-wrap gap-1" style="max-width: 240px;">
              <VChip v-for="inv in item.invoiceIds" :key="inv._id" size="x-small" variant="outlined">
                {{ inv.invoiceNumber }}
              </VChip>
            </div>
            <div v-else-if="item.taxType === 'ppn_masa'" class="text-caption">
              Keluaran: {{ formatRupiah(item.ppnOutputAmount) }} | Masukan: {{ formatRupiah(item.ppnInputAmount) }}
            </div>
            <span v-else class="text-caption text-medium-emphasis">{{ item.notes || '-' }}</span>
          </template>

          <template #item.netPayableAmount="{ item }">
            <span class="font-weight-bold">{{ formatRupiah(item.netPayableAmount) }}</span>
          </template>

          <template #item.ntpn="{ item }">
            <div class="text-caption">Billing: {{ item.ebillingCode || '-' }}</div>
            <div class="text-caption font-weight-semibold text-success">NTPN: {{ item.ntpn || '-' }}</div>
          </template>

          <template #item.status="{ item }">
            <VChip size="small" :color="statusColorMap[item.status] || 'secondary'" variant="tonal">
              {{ statusLabelMap[item.status] || item.status }}
            </VChip>
          </template>

          <template #item.actions="{ item }">
            <div class="d-flex justify-end gap-1">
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
                prepend-icon="tabler-cash"
                @click="openPay(item)"
              >
                Bayar & Catat NTPN
              </VBtn>
            </div>
          </template>
        </VDataTableServer>
      </VCardText>
    </VCard>

    <!-- Dialog Ajukan Setor Pajak -->
    <VDialog v-model="createDialog" max-width="640">
      <VCard>
        <VCardTitle>Ajukan Setor Pajak / PPN</VCardTitle>
        <VCardText>
          <VRow>
            <VCol cols="12" md="6">
              <AppSelect
                v-model="createForm.taxType"
                label="Jenis Setoran *"
                :items="[
                  { title: 'PPN per Invoice', value: 'ppn_invoice' },
                  { title: 'PPN Masa (Kompensasi Keluaran - Masukan)', value: 'ppn_masa' },
                  { title: 'PPh 21 & BPJS', value: 'pph21' },
                  { title: 'Hutang PPh 23', value: 'pph23' },
                ]"
              />
            </VCol>
            <VCol cols="12" md="6">
              <AppTextField v-model="createForm.taxPeriod" label="Masa Pajak (YYYY-MM) *" type="month" />
            </VCol>

            <VCol v-if="createForm.taxType === 'ppn_invoice'" cols="12">
              <AppSelect
                v-model="createForm.invoiceIds"
                label="Pilih Invoice yang Disetor PPN-nya *"
                multiple
                chips
                closable-chips
                :items="summary.unsettledInvoices.map(inv => ({
                  title: `${inv.invoiceNumber} — ${inv.clientId?.companyName || ''} (PPN: ${formatRupiah(inv.taxAmount)})`,
                  value: inv._id,
                }))"
              />
            </VCol>

            <template v-else-if="createForm.taxType === 'ppn_masa'">
              <VCol cols="12" md="6">
                <AppTextField v-model.number="createForm.ppnOutputAmount" label="PPN Keluaran (2102)" type="number" />
              </VCol>
              <VCol cols="12" md="6">
                <AppTextField v-model.number="createForm.ppnInputAmount" label="PPN Masukan Dikreditkan (1105)" type="number" />
              </VCol>
            </template>

            <VCol v-else cols="12">
              <AppTextField v-model.number="createForm.netPayableAmount" label="Nominal Setor (Rp) *" type="number" />
            </VCol>

            <VCol cols="12" md="6">
              <AppTextField v-model="createForm.ebillingCode" label="Kode ID Billing DJP (Opsional)" placeholder="Contoh: 012345678901234" />
            </VCol>
            <VCol cols="12" md="6">
              <AppTextField
                :model-value="formatRupiah(computedNetPayable)"
                label="Total PPN / Pajak Disetor"
                readonly
              />
            </VCol>
            <VCol cols="12">
              <AppTextarea v-model="createForm.notes" label="Catatan" rows="2" />
            </VCol>
          </VRow>
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="createDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="saving" @click="submitCreate">Ajukan</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Bayar & Catat NTPN -->
    <VDialog v-model="payDialog" max-width="540">
      <VCard v-if="selectedItem">
        <VCardTitle>Catat Pembayaran Pajak — {{ selectedItem.taxNumber }}</VCardTitle>
        <VCardText>
          <VAlert type="info" variant="tonal" class="mb-4">
            Total Disetor: <strong>{{ formatRupiah(selectedItem.netPayableAmount) }}</strong>. Setelah disimpan, jurnal akuntansi otomatis diposting ke Buku Besar.
          </VAlert>
          <AppTextField v-model="payForm.ntpn" label="Nomor NTPN (Bukti Penerimaan Negara) *" class="mb-3" />
          <AppTextField v-model="payForm.ebillingCode" label="Kode ID Billing DJP" class="mb-3" />
          <AppTextField v-model="payForm.paymentDate" label="Tanggal Setor *" type="date" class="mb-3" />
          <AppSelect
            v-model="payForm.bankAccountId"
            label="Dibayar dari Akun Kas / Bank *"
            class="mb-3"
            :items="bankAccounts.map(a => ({ title: `${a.code} — ${a.name}`, value: a._id }))"
          />
          <VFileInput
            label="Upload Bukti Setor / BPN (Opsional)"
            accept=".pdf,image/*"
            :loading="uploading"
            @change="handleReceiptUpload"
          />
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="payDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="saving" @click="submitPay">Bayar & Posting Jurnal</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Tolak -->
    <VDialog v-model="rejectDialog" max-width="460">
      <VCard>
        <VCardTitle>Tolak Pengajuan Setor Pajak</VCardTitle>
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
