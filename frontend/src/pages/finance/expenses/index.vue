<script setup>
import coreService from '@/services/core.service'
import financeService from '@/services/finance.service'
import projectService from '@/services/project.service'
import { useFinanceStore } from '@/stores/finance'
import { formatDate, formatRupiah } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'finance:expense:read',
  },
})

const financeStore = useFinanceStore()
const { can } = usePermission()

const projects = ref([])
const statusFilter = ref('')
const page = ref(1)
const itemsPerPage = ref(20)
const actionLoading = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const createDialog = ref(false)
const form = reactive({
  projectId: null,
  expenseAccountId: null,
  category: 'transport',
  expenseDate: new Date().toISOString().slice(0, 10),
  amount: 0,
  description: '',
  receiptUrl: '',
  noReceipt: false,
})

const opexCategoryOptions = [
  { title: 'Transportasi, BBM, Tol & Parkir', value: 'transport' },
  { title: 'Internet & Telekomunikasi', value: 'internet_telecom' },
  { title: 'IT, Domain, SSL, Email & SaaS', value: 'it_subscription' },
  { title: 'ATK & Perlengkapan Kantor', value: 'office_supplies' },
  { title: 'Utilitas (Listrik, Air, Gas)', value: 'utilities' },
  { title: 'Sewa & Pemeliharaan', value: 'rent_maintenance' },
  { title: 'Konsumsi / Operasional Lainnya', value: 'other' },
]

const projectCategoryOptions = [
  { title: 'Supporting Material / Perlengkapan Lapangan', value: 'supporting_material' },
  { title: 'Transportasi, BBM, Tol & Parkir Proyek', value: 'project_transport' },
  { title: 'Akomodasi / Hotel & Perjalanan Dinas', value: 'accommodation' },
  { title: 'Jamuan / Entertain Klien', value: 'client_entertainment' },
  { title: 'Konsumsi Tim Lapangan', value: 'project_meals' },
  { title: 'Sewa Alat / Jasa Lapangan', value: 'subcon_tools' },
  { title: 'Operasional Proyek Lainnya', value: 'other' },
]

const categoryOptions = computed(() =>
  form.projectId ? projectCategoryOptions : opexCategoryOptions,
)

watch(() => form.projectId, () => {
  const validValues = categoryOptions.value.map(c => c.value)
  if (!validValues.includes(form.category))
    form.category = validValues[0]
})

const expenseAccounts = computed(() =>
  financeStore.coaList.filter(a => a.accountType === 'expense'),
)

const statusColorMap = {
  pending_pm: 'warning',
  pending_finance: 'warning',
  pending_director: 'error',
  approved: 'info',
  paid: 'success',
  rejected: 'secondary',
}

const headers = [
  { title: 'No. Expense', key: 'expenseNumber', sortable: false },
  { title: 'Pemohon & Tanggal', key: 'requesterId', sortable: false },
  { title: 'Akun Beban / Proyek', key: 'expenseAccountId', sortable: false },
  { title: 'Deskripsi', key: 'description', sortable: false },
  { title: 'Nominal', key: 'amount', align: 'end', sortable: false },
  { title: 'Status', key: 'status', sortable: false },
  { title: 'Aksi', key: 'actions', align: 'end', sortable: false },
]

const loadExpenses = async () => {
  await financeStore.fetchExpenses({
    page: page.value,
    limit: itemsPerPage.value,
    status: statusFilter.value || undefined,
  })
}

const openCreate = () => {
  form.projectId = null
  form.expenseAccountId = can('finance:coa:read') ? (expenseAccounts.value[0]?._id || null) : null
  form.category = 'transport'
  form.expenseDate = new Date().toISOString().slice(0, 10)
  form.amount = 0
  form.description = ''
  form.receiptUrl = ''
  form.noReceipt = false
  createDialog.value = true
}

const uploadReceipt = async event => {
  const file = event?.target?.files?.[0]
  if (!file) return
  try {
    const res = await coreService.uploadFile(file, 'finance')
    form.receiptUrl = res.data?.url || ''
    snackbar.color = 'success'
    snackbar.text = 'Bukti struk berhasil diunggah'
    snackbar.show = true
  } catch {
    snackbar.color = 'error'
    snackbar.text = 'Gagal mengunggah struk'
    snackbar.show = true
  }
}

const submitCreate = async () => {
  if (!form.description.trim() || Number(form.amount) <= 0) {
    snackbar.color = 'error'
    snackbar.text = 'Deskripsi dan nominal wajib diisi'
    snackbar.show = true
    return
  }

  actionLoading.value = true
  try {
    const rawDesc = form.description.trim()
    const finalDesc = form.noReceipt && !rawDesc.includes('[Tanpa Bon]')
      ? `${rawDesc} [Tanpa Bon]`
      : rawDesc

    await financeService.createExpense({
      projectId: form.projectId || null,
      expenseAccountId: form.expenseAccountId || undefined,
      category: form.category,
      expenseDate: form.expenseDate,
      amount: Number(form.amount),
      description: finalDesc,
      receiptUrl: form.noReceipt ? null : (form.receiptUrl || null),
    })
    createDialog.value = false
    snackbar.color = 'success'
    snackbar.text = 'Pengajuan reimburse / biaya berhasil dibuat'
    snackbar.show = true
    await loadExpenses()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal mencatat biaya'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const updateStatus = async (item, status) => {
  actionLoading.value = true
  try {
    await financeService.updateExpense(item._id, { status })
    snackbar.color = 'success'
    snackbar.text = `Status biaya ${item.expenseNumber} diperbarui ke ${status}`
    snackbar.show = true
    await loadExpenses()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal memperbarui status biaya'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

watch([page, itemsPerPage, statusFilter], loadExpenses)

onMounted(async () => {
  const tasks = [
    projectService.getProjects({ limit: 100 }),
    loadExpenses(),
  ]
  if (can('finance:coa:read'))
    tasks.push(financeStore.fetchCoa())

  const [projResult] = await Promise.allSettled(tasks)
  if (projResult.status === 'fulfilled')
    projects.value = projResult.value?.data || []
})
</script>

<template>
  <div>
    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-receipt-2" color="primary" />
            <span>Reimburse & Biaya Operasional (Expenses)</span>
          </div>

          <VBtn
            v-if="can('finance:expense:create')"
            color="primary"
            prepend-icon="tabler-plus"
            @click="openCreate"
          >
            Ajukan Reimburse / Biaya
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
                { title: 'Menunggu PM', value: 'pending_pm' },
                { title: 'Menunggu Finance', value: 'pending_finance' },
                { title: 'Disetujui', value: 'approved' },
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
          :items="financeStore.expenses"
          :items-length="financeStore.expensesMeta.total"
          :loading="financeStore.loading"
          class="text-no-wrap"
        >
          <template #item.expenseNumber="{ item }">
            <div class="font-weight-semibold">{{ item.expenseNumber }}</div>
            <div class="text-caption text-medium-emphasis">{{ item.category }}</div>
          </template>

          <template #item.requesterId="{ item }">
            <div class="font-weight-medium">{{ item.requesterId?.name || '-' }}</div>
            <div class="text-caption text-medium-emphasis">{{ formatDate(item.expenseDate) }}</div>
          </template>

          <template #item.expenseAccountId="{ item }">
            <div>{{ item.expenseAccountId?.code }} — {{ item.expenseAccountId?.name }}</div>
            <div v-if="item.projectId" class="text-caption text-primary">
              {{ item.projectId.projectNumber }} — {{ item.projectId.name }}
            </div>
          </template>

          <template #item.description="{ item }">
            <div style="max-width: 240px; white-space: normal;">{{ item.description }}</div>
          </template>

          <template #item.amount="{ item }">
            <span class="font-weight-semibold">{{ formatRupiah(item.amount) }}</span>
          </template>

          <template #item.status="{ item }">
            <VChip :color="statusColorMap[item.status] || 'secondary'" size="small" variant="tonal">
              {{ item.status }}
            </VChip>
          </template>

          <template #item.actions="{ item }">
            <div class="d-flex justify-end gap-1">
              <VBtn
                v-if="['pending_pm', 'pending_finance', 'pending_director'].includes(item.status) && can('finance:expense:approve')"
                size="small"
                variant="tonal"
                color="info"
                :loading="actionLoading"
                @click="updateStatus(item, 'approved')"
              >
                Approve
              </VBtn>
              <VBtn
                v-if="item.status === 'approved' && can('finance:expense:approve')"
                size="small"
                variant="tonal"
                color="success"
                :loading="actionLoading"
                @click="updateStatus(item, 'paid')"
              >
                Tandai Lunas
              </VBtn>
              <VBtn
                v-if="['pending_pm', 'pending_finance', 'pending_director'].includes(item.status) && can('finance:expense:approve')"
                icon
                size="small"
                variant="text"
                color="error"
                @click="updateStatus(item, 'rejected')"
              >
                <VIcon icon="tabler-x" />
              </VBtn>
            </div>
          </template>
        </VDataTableServer>
      </VCardText>
    </VCard>

    <VDialog v-model="createDialog" max-width="560">
      <VCard>
        <VCardTitle>Ajukan Reimburse / Biaya Operasional</VCardTitle>
        <VCardText>
          <AppSelect
            v-if="can('finance:coa:read')"
            v-model="form.expenseAccountId"
            label="Akun Beban (COA) (Opsional — Otomatis jika kosong)"
            :items="expenseAccounts"
            :item-title="a => `${a.code} — ${a.name}`"
            item-value="_id"
            clearable
            class="mb-3"
          />

          <AppAutocomplete
            v-model="form.projectId"
            label="Alokasi Proyek (Opsional)"
            :items="projects"
            item-title="name"
            item-value="_id"
            clearable
            class="mb-3"
          >
            <template #item="{ props, item }">
              <VListItem v-bind="props" :subtitle="item.raw.projectCode" />
            </template>
          </AppAutocomplete>

          <VRow class="mb-1">
            <VCol cols="6">
              <AppTextField v-model="form.expenseDate" label="Tanggal" type="date" />
            </VCol>
            <VCol cols="6">
              <AppTextField v-model.number="form.amount" label="Nominal (Rp) *" type="number" min="1" />
            </VCol>
          </VRow>

          <AppSelect
            v-model="form.category"
            label="Kategori Pengeluaran *"
            :items="categoryOptions"
            class="mb-3"
          />
          <AppTextarea v-model="form.description" label="Deskripsi Pengeluaran *" rows="3" class="mb-3" />
          <VCheckbox
            v-model="form.noReceipt"
            label="Tanpa Bon / Struk (Tunai Kecil / Warung)"
            color="warning"
            density="compact"
            hide-details
            class="mb-3"
          />
          <template v-if="!form.noReceipt">
            <div class="mb-2">
              <div class="text-caption text-medium-emphasis mb-1">Upload Bukti Struk / Kwitansi</div>
              <input type="file" accept="image/*,.pdf" @change="uploadReceipt">
            </div>
            <AppTextField v-model="form.receiptUrl" label="URL Bukti Struk / Kwitansi (Otomatis terisi setelah upload)" placeholder="https://..." />
          </template>
          <VAlert v-else type="info" variant="tonal" density="compact">
            Pengeluaran akan ditandai <strong>[Tanpa Bon]</strong> pada deskripsi. Pastikan keterangan jelas untuk audit Finance.
          </VAlert>
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="createDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="actionLoading" @click="submitCreate">Simpan</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
