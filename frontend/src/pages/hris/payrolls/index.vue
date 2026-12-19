<script setup>
import hrisService from '@/services/hris.service'
import { useHrisStore } from '@/stores/hris'
import { formatDate, formatRupiah } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'hris:payroll:read',
  },
})

const hrisStore = useHrisStore()
const router = useRouter()
const { can } = usePermission()

const statusFilter = ref('')
const page = ref(1)
const itemsPerPage = ref(20)
const genDialog = ref(false)
const genPeriod = ref(new Date().toISOString().slice(0, 7))
const generating = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const statusColorMap = {
  draft: 'secondary',
  pending_approval: 'warning',
  approved: 'info',
  paid: 'success',
  rejected: 'error',
}

const headers = [
  { title: 'No. Batch / Periode', key: 'payrollNumber', sortable: false },
  { title: 'Karyawan', key: 'totalEmployees', align: 'end', sortable: false },
  { title: 'Total Gross', key: 'totalGrossPay', align: 'end', sortable: false },
  { title: 'Total Potongan', key: 'totalDeductions', align: 'end', sortable: false },
  { title: 'Total Net Pay', key: 'totalNetPay', align: 'end', sortable: false },
  { title: 'Status', key: 'status', sortable: false },
  { title: 'Aksi', key: 'actions', align: 'end', sortable: false },
]

const loadPayrolls = async () => {
  await hrisStore.fetchPayrolls({
    page: page.value,
    limit: itemsPerPage.value,
    status: statusFilter.value || undefined,
  })
}

const submitGenerate = async () => {
  if (!/^\d{4}-\d{2}$/.test(genPeriod.value)) {
    snackbar.color = 'error'
    snackbar.text = 'Format periode wajib YYYY-MM (contoh: 2026-12)'
    snackbar.show = true
    return
  }

  generating.value = true
  try {
    const res = await hrisService.generatePayroll({ period: genPeriod.value })
    genDialog.value = false
    router.push(`/hris/payrolls/${res.data._id}`)
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal menggenerate payroll'
    snackbar.show = true
  } finally {
    generating.value = false
  }
}

watch([page, itemsPerPage, statusFilter], loadPayrolls)
onMounted(loadPayrolls)
</script>

<template>
  <div>
    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-cash-banknote" color="primary" />
            <span>Penggajian Bulanan (Payroll)</span>
          </div>
          <VBtn v-if="can('hris:payroll:create')" color="primary" prepend-icon="tabler-wand" @click="genDialog = true">
            Generate Payroll Bulanan
          </VBtn>
        </VCardTitle>
      </VCardItem>

      <VCardText>
        <VRow class="mb-2">
          <VCol cols="12" md="4">
            <AppSelect
              v-model="statusFilter"
              :items="[
                { title: 'Semua Status', value: '' },
                { title: 'Draft', value: 'draft' },
                { title: 'Menunggu Approval Director', value: 'pending_approval' },
                { title: 'Approved (Siap Bayar)', value: 'approved' },
                { title: 'Paid (Selesai)', value: 'paid' },
                { title: 'Rejected', value: 'rejected' },
              ]"
            />
          </VCol>
        </VRow>

        <VDataTableServer
          v-model:page="page"
          v-model:items-per-page="itemsPerPage"
          :headers="headers"
          :items="hrisStore.payrolls"
          :items-length="hrisStore.payrollsMeta.total"
          :loading="hrisStore.loading"
          class="text-no-wrap"
        >
          <template #item.payrollNumber="{ item }">
            <RouterLink :to="`/hris/payrolls/${item._id}`" class="font-weight-semibold text-primary text-decoration-none">
              {{ item.payrollNumber }}
            </RouterLink>
            <div class="text-body-2">Periode: <strong>{{ item.period }}</strong></div>
          </template>

          <template #item.totalEmployees="{ item }">
            {{ item.totalEmployees }} org
          </template>

          <template #item.totalGrossPay="{ item }">
            {{ formatRupiah(item.totalGrossPay) }}
          </template>

          <template #item.totalDeductions="{ item }">
            <span class="text-error">- {{ formatRupiah(item.totalDeductions) }}</span>
          </template>

          <template #item.totalNetPay="{ item }">
            <span class="font-weight-bold text-success">{{ formatRupiah(item.totalNetPay) }}</span>
          </template>

          <template #item.status="{ item }">
            <VChip :color="statusColorMap[item.status] || 'secondary'" size="small" variant="tonal">
              {{ item.status }}
            </VChip>
            <div v-if="item.paidAt" class="text-caption text-medium-emphasis">{{ formatDate(item.paidAt) }}</div>
          </template>

          <template #item.actions="{ item }">
            <VBtn icon size="small" variant="text" color="primary" @click="router.push(`/hris/payrolls/${item._id}`)">
              <VIcon icon="tabler-eye" />
              <VTooltip activator="parent">Detail & Approval Payroll</VTooltip>
            </VBtn>
          </template>
        </VDataTableServer>
      </VCardText>
    </VCard>

    <VDialog v-model="genDialog" max-width="460">
      <VCard>
        <VCardTitle>Generate Draft Payroll Bulanan</VCardTitle>
        <VCardText>
          <VAlert type="info" variant="tonal" density="compact" class="mb-4">
            Sistem akan menarik otomatis: <strong>Gaji Pokok + Tunjangan Site (Onsite) + Komisi Proyek (Approved) − Potongan Kasbon (Outstanding) − Unpaid Leave</strong>.
          </VAlert>
          <AppTextField v-model="genPeriod" label="Periode Penggajian (YYYY-MM) *" placeholder="2026-12" />
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="genDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="generating" @click="submitGenerate">Generate Sekarang</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
