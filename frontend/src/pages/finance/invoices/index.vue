<script setup>
import { useFinanceStore } from '@/stores/finance'
import { formatDate, formatRupiah } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'finance:invoice:read',
  },
})

const financeStore = useFinanceStore()
const router = useRouter()
const { can } = usePermission()

const search = ref('')
const statusFilter = ref('')
const page = ref(1)
const itemsPerPage = ref(20)

const statusOptions = [
  { title: 'Semua Status', value: '' },
  { title: 'Draft', value: 'draft' },
  { title: 'Terkirim (Sent)', value: 'sent' },
  { title: 'Dibayar Sebagian', value: 'partially_paid' },
  { title: 'Lunas (Paid)', value: 'paid' },
  { title: 'Jatuh Tempo', value: 'overdue' },
  { title: 'Void / Batal', value: 'void' },
]

const statusColorMap = {
  draft: 'secondary',
  sent: 'info',
  partially_paid: 'warning',
  paid: 'success',
  overdue: 'error',
  void: 'default',
}

const statusLabelMap = {
  draft: 'Draft',
  sent: 'Terkirim',
  partially_paid: 'Sebagian',
  paid: 'Lunas',
  overdue: 'Jatuh Tempo',
  void: 'Void',
}

const headers = [
  { title: 'No. Invoice', key: 'invoiceNumber', sortable: false },
  { title: 'Klien / Proyek', key: 'clientId', sortable: false },
  { title: 'Tgl Terbit / Jatuh Tempo', key: 'dueDate', sortable: false },
  { title: 'Tagihan (Grand Total)', key: 'grandTotal', align: 'end', sortable: false },
  { title: 'Terbayar / Sisa', key: 'paidAmount', align: 'end', sortable: false },
  { title: 'Status', key: 'status', sortable: false },
  { title: 'Aksi', key: 'actions', align: 'end', sortable: false },
]

const loadInvoices = async () => {
  await financeStore.fetchInvoices({
    page: page.value,
    limit: itemsPerPage.value,
    search: search.value || undefined,
    status: statusFilter.value || undefined,
  })
}

watch([page, itemsPerPage, statusFilter], loadInvoices)

let searchTimer = null
watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    loadInvoices()
  }, 350)
})

onMounted(loadInvoices)
</script>

<template>
  <div>
    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-file-invoice" color="primary" />
            <span>Invoice Penagihan Klien (Accounts Receivable)</span>
          </div>

          <VBtn
            v-if="can('finance:invoice:create')"
            color="primary"
            prepend-icon="tabler-plus"
            to="/finance/invoices/create"
          >
            Buat Invoice
          </VBtn>
        </VCardTitle>
      </VCardItem>

      <VCardText>
        <VRow class="mb-2">
          <VCol cols="12" md="6">
            <AppTextField
              v-model="search"
              placeholder="Cari nomor invoice atau catatan..."
              prepend-inner-icon="tabler-search"
              clearable
            />
          </VCol>
          <VCol cols="12" md="4">
            <AppSelect
              v-model="statusFilter"
              :items="statusOptions"
              placeholder="Filter Status"
            />
          </VCol>
        </VRow>

        <VDataTableServer
          v-model:page="page"
          v-model:items-per-page="itemsPerPage"
          :headers="headers"
          :items="financeStore.invoices"
          :items-length="financeStore.invoicesMeta.total"
          :loading="financeStore.loading"
          class="text-no-wrap"
        >
          <template #item.invoiceNumber="{ item }">
            <RouterLink
              :to="`/finance/invoices/${item._id}`"
              class="font-weight-medium text-primary text-decoration-none"
            >
              {{ item.invoiceNumber }}
            </RouterLink>
          </template>

          <template #item.clientId="{ item }">
            <div class="font-weight-medium">
              {{ item.clientId?.companyName || '-' }}
            </div>
            <div v-if="item.projectId" class="text-caption text-medium-emphasis">
              {{ item.projectId.projectNumber }} — {{ item.projectId.name }}
            </div>
          </template>

          <template #item.dueDate="{ item }">
            <div>{{ formatDate(item.issueDate) }}</div>
            <div class="text-caption text-medium-emphasis">
              Jatuh tempo: {{ formatDate(item.dueDate) }}
            </div>
          </template>

          <template #item.grandTotal="{ item }">
            <div class="font-weight-semibold">
              {{ formatRupiah(item.grandTotal) }}
            </div>
            <div v-if="item.pph23Amount > 0" class="text-caption text-warning">
              Net PPh 23: {{ formatRupiah(item.netPayable ?? (item.grandTotal - item.pph23Amount)) }}
            </div>
          </template>

          <template #item.paidAmount="{ item }">
            <div class="text-success font-weight-medium">
              {{ formatRupiah(item.paidAmount) }}
            </div>
            <div class="text-caption text-medium-emphasis">
              Sisa: {{ formatRupiah(Math.max(0, (item.netPayable ?? item.grandTotal) - (item.paidAmount || 0))) }}
            </div>
          </template>

          <template #item.status="{ item }">
            <VChip :color="statusColorMap[item.status] || 'secondary'" size="small" variant="tonal">
              {{ statusLabelMap[item.status] || item.status }}
            </VChip>
          </template>

          <template #item.actions="{ item }">
            <VBtn
              icon
              size="small"
              variant="text"
              color="primary"
              @click="router.push(`/finance/invoices/${item._id}`)"
            >
              <VIcon icon="tabler-eye" />
              <VTooltip activator="parent">Detail Invoice & Pembayaran</VTooltip>
            </VBtn>
          </template>
        </VDataTableServer>
      </VCardText>
    </VCard>
  </div>
</template>
