<script setup>
import financeService from '@/services/finance.service'
import { useFinanceStore } from '@/stores/finance'
import { formatDate, formatRupiah } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'finance:bill:read',
  },
})

const financeStore = useFinanceStore()
const { can } = usePermission()

const search = ref('')
const billTypeFilter = ref('')
const statusFilter = ref('')
const page = ref(1)
const itemsPerPage = ref(20)
const actionLoading = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const payDialog = ref(false)
const selectedBill = ref(null)
const payForm = reactive({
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

const billTypeOptions = [
  { title: 'Semua Tipe', value: '' },
  { title: 'PO Barang (Inventory)', value: 'po_goods' },
  { title: 'Jasa Subkontraktor', value: 'subcon_service' },
  { title: 'Vendor Umum', value: 'general_vendor' },
]

const billTypeLabels = {
  po_goods: 'PO Barang',
  subcon_service: 'Jasa Subkon',
  general_vendor: 'Vendor Umum',
}

const billTypeColors = {
  po_goods: 'primary',
  subcon_service: 'warning',
  general_vendor: 'secondary',
}

const statusOptions = [
  { title: 'Semua Status', value: '' },
  { title: 'Draft', value: 'draft' },
  { title: 'Disetujui (Approved)', value: 'approved' },
  { title: 'Dibayar Sebagian', value: 'partially_paid' },
  { title: 'Lunas (Paid)', value: 'paid' },
  { title: 'Void', value: 'void' },
]

const statusColorMap = {
  draft: 'secondary',
  approved: 'info',
  partially_paid: 'warning',
  paid: 'success',
  void: 'default',
}

const headers = [
  { title: 'No. Bill / Ref', key: 'billNumber', sortable: false },
  { title: 'Tipe', key: 'billType', sortable: false },
  { title: 'Vendor / Proyek', key: 'supplierId', sortable: false },
  { title: 'Jatuh Tempo', key: 'dueDate', sortable: false },
  { title: 'Net Tagihan', key: 'netPayable', align: 'end', sortable: false },
  { title: 'Terbayar / Sisa', key: 'paidAmount', align: 'end', sortable: false },
  { title: 'Status', key: 'status', sortable: false },
  { title: 'Aksi', key: 'actions', align: 'end', sortable: false },
]

const loadBills = async () => {
  await financeStore.fetchVendorBills({
    page: page.value,
    limit: itemsPerPage.value,
    search: search.value || undefined,
    billType: billTypeFilter.value || undefined,
    status: statusFilter.value || undefined,
  })
}

const updateStatus = async (bill, status) => {
  actionLoading.value = true
  try {
    await financeService.updateVendorBill(bill._id, { status })
    snackbar.color = 'success'
    snackbar.text = status === 'approved'
      ? `Vendor Bill ${bill.billNumber} disetujui & Jurnal AP otomatis tercatat`
      : `Vendor Bill ${bill.billNumber} dibatalkan (Void)`
    snackbar.show = true
    await loadBills()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal mengubah status Vendor Bill'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const openPayDialog = bill => {
  selectedBill.value = bill
  const remaining = Math.max(0, (bill.netPayable ?? bill.grandTotal) - (bill.paidAmount || 0))
  payForm.amount = remaining
  payForm.paymentDate = new Date().toISOString().slice(0, 10)
  payForm.method = 'bank_transfer'
  payForm.bankAccountId = bankAccounts.value[0]?._id || null
  payForm.referenceNo = ''
  payForm.notes = ''
  payDialog.value = true
}

const submitPayment = async () => {
  if (!selectedBill.value || !payForm.bankAccountId || Number(payForm.amount) <= 0) {
    snackbar.color = 'error'
    snackbar.text = 'Nominal dan akun Kas/Bank sumber wajib diisi'
    snackbar.show = true
    return
  }

  actionLoading.value = true
  try {
    await financeService.createPayment({
      paymentDirection: 'out_ap',
      vendorBillId: selectedBill.value._id,
      amount: Number(payForm.amount),
      paymentDate: payForm.paymentDate,
      method: payForm.method,
      bankAccountId: payForm.bankAccountId,
      referenceNo: payForm.referenceNo,
      notes: payForm.notes,
    })
    payDialog.value = false
    snackbar.color = 'success'
    snackbar.text = 'Pembayaran AP berhasil dicatat & jurnal otomatis terposting'
    snackbar.show = true
    await loadBills()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal mencatat pembayaran AP'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

watch([page, itemsPerPage, billTypeFilter, statusFilter], loadBills)
let timer = null
watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    page.value = 1
    loadBills()
  }, 350)
})

onMounted(async () => {
  await Promise.all([financeStore.fetchCoa(), loadBills()])
})
</script>

<template>
  <div>
    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-receipt" color="primary" />
            <span>Tagihan Vendor & Subkontraktor (Accounts Payable)</span>
          </div>

          <VBtn
            v-if="can('finance:bill:create')"
            color="primary"
            prepend-icon="tabler-plus"
            to="/finance/vendor-bills/create"
          >
            Catat Tagihan Vendor
          </VBtn>
        </VCardTitle>
      </VCardItem>

      <VCardText>
        <VRow class="mb-2">
          <VCol cols="12" md="5">
            <AppTextField
              v-model="search"
              placeholder="Cari nomor bill, SPK subkon, atau faktur vendor..."
              prepend-inner-icon="tabler-search"
              clearable
            />
          </VCol>
          <VCol cols="6" md="3">
            <AppSelect v-model="billTypeFilter" :items="billTypeOptions" />
          </VCol>
          <VCol cols="6" md="4">
            <AppSelect v-model="statusFilter" :items="statusOptions" />
          </VCol>
        </VRow>

        <VDataTableServer
          v-model:page="page"
          v-model:items-per-page="itemsPerPage"
          :headers="headers"
          :items="financeStore.vendorBills"
          :items-length="financeStore.vendorBillsMeta.total"
          :loading="financeStore.loading"
          class="text-no-wrap"
        >
          <template #item.billNumber="{ item }">
            <div class="font-weight-semibold">{{ item.billNumber }}</div>
            <div v-if="item.subconSpkNumber" class="text-caption text-warning">
              SPK: {{ item.subconSpkNumber }}
            </div>
            <div v-else-if="item.supplierInvoiceNumber" class="text-caption text-medium-emphasis">
              Inv: {{ item.supplierInvoiceNumber }}
            </div>
          </template>

          <template #item.billType="{ item }">
            <VChip :color="billTypeColors[item.billType] || 'secondary'" size="small" variant="tonal">
              {{ billTypeLabels[item.billType] || item.billType }}
            </VChip>
          </template>

          <template #item.supplierId="{ item }">
            <div class="font-weight-medium">{{ item.supplierId?.name || '-' }}</div>
            <div v-if="item.projectId" class="text-caption text-medium-emphasis">
              {{ item.projectId.projectNumber }} — {{ item.projectId.name }}
            </div>
          </template>

          <template #item.dueDate="{ item }">
            {{ formatDate(item.dueDate) }}
          </template>

          <template #item.netPayable="{ item }">
            <div class="font-weight-semibold">{{ formatRupiah(item.netPayable ?? item.grandTotal) }}</div>
            <div v-if="item.pph23Amount > 0" class="text-caption text-warning">
              PPh 23: -{{ formatRupiah(item.pph23Amount) }}
            </div>
          </template>

          <template #item.paidAmount="{ item }">
            <div class="text-success">{{ formatRupiah(item.paidAmount) }}</div>
            <div class="text-caption text-medium-emphasis">
              Sisa: {{ formatRupiah(Math.max(0, (item.netPayable ?? item.grandTotal) - (item.paidAmount || 0))) }}
            </div>
          </template>

          <template #item.status="{ item }">
            <VChip :color="statusColorMap[item.status] || 'secondary'" size="small" variant="tonal">
              {{ item.status }}
            </VChip>
          </template>

          <template #item.actions="{ item }">
            <div class="d-flex justify-end gap-1">
              <VBtn
                v-if="item.status === 'draft' && can('finance:bill:update')"
                size="small"
                variant="tonal"
                color="info"
                :loading="actionLoading"
                @click="updateStatus(item, 'approved')"
              >
                Approve
              </VBtn>

              <VBtn
                v-if="['approved', 'partially_paid'].includes(item.status) && can('finance:payment:create')"
                size="small"
                variant="tonal"
                color="success"
                @click="openPayDialog(item)"
              >
                Bayar AP
              </VBtn>

              <VBtn
                v-if="['draft', 'approved'].includes(item.status) && (item.paidAmount || 0) === 0 && can('finance:bill:update')"
                icon
                size="small"
                variant="text"
                color="error"
                @click="updateStatus(item, 'void')"
              >
                <VIcon icon="tabler-ban" />
                <VTooltip activator="parent">Void Tagihan</VTooltip>
              </VBtn>
            </div>
          </template>
        </VDataTableServer>
      </VCardText>
    </VCard>

    <VDialog v-model="payDialog" max-width="500">
      <VCard v-if="selectedBill">
        <VCardTitle>Catat Pembayaran AP — {{ selectedBill.billNumber }}</VCardTitle>
        <VCardText>
          <VAlert type="info" variant="tonal" density="compact" class="mb-4">
            Vendor: <strong>{{ selectedBill.supplierId?.name }}</strong><br>
            Sisa hutang: <strong>{{ formatRupiah(Math.max(0, (selectedBill.netPayable ?? selectedBill.grandTotal) - (selectedBill.paidAmount || 0))) }}</strong>
          </VAlert>

          <AppTextField v-model.number="payForm.amount" label="Nominal Dibayar (Rp) *" type="number" min="1" class="mb-3" />
          <VRow>
            <VCol cols="6">
              <AppTextField v-model="payForm.paymentDate" label="Tanggal Bayar" type="date" />
            </VCol>
            <VCol cols="6">
              <AppSelect
                v-model="payForm.method"
                label="Metode"
                :items="[
                  { title: 'Transfer Bank', value: 'bank_transfer' },
                  { title: 'Tunai / Kas', value: 'cash' },
                  { title: 'Cek / Giro', value: 'check' },
                ]"
              />
            </VCol>
          </VRow>

          <AppSelect
            v-model="payForm.bankAccountId"
            label="Akun Kas / Bank Sumber *"
            :items="bankAccounts"
            :item-title="a => `${a.code} — ${a.name}`"
            item-value="_id"
            class="my-3"
          />

          <AppTextField v-model="payForm.referenceNo" label="No. Referensi Transfer" class="mb-3" />
          <AppTextarea v-model="payForm.notes" label="Catatan" rows="2" />
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="payDialog = false">Batal</VBtn>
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
