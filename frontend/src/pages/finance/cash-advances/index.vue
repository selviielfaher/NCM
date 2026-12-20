<script setup>
import coreService from '@/services/core.service'
import financeService from '@/services/finance.service'
import { useFinanceStore } from '@/stores/finance'
import { formatDate, formatRupiah } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'finance:cash_advance:read',
  },
})

const financeStore = useFinanceStore()
const { can } = usePermission()

const statusFilter = ref('')
const page = ref(1)
const itemsPerPage = ref(20)
const actionLoading = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

// Dialog states
const approveDialog = ref(false)
const rejectDialog = ref(false)
const disburseDialog = ref(false)
const settleDialog = ref(false)
const selectedCa = ref(null)

const approveForm = reactive({ approvedAmount: 0, note: '' })
const rejectForm = reactive({ note: '' })
const disburseForm = reactive({ bankAccountId: null, note: '' })
const settleForm = reactive({
  returnedAmount: 0,
  bankAccountId: null,
  settlementItems: [{ category: 'transport', description: '', amount: 0, receiptUrl: '' }],
})

const bankAccounts = computed(() =>
  financeStore.coaList.filter(a => a.accountType === 'asset' && ['1101', '1102', '1103'].includes(a.code)),
)

const statusOptions = [
  { title: 'Semua Status', value: '' },
  { title: 'Menunggu PM', value: 'pending_pm' },
  { title: 'Menunggu Finance', value: 'pending_finance' },
  { title: 'Menunggu Direktur (>5jt)', value: 'pending_director' },
  { title: 'Disetujui (Siap Cair)', value: 'approved' },
  { title: 'Sudah Dicairkan', value: 'disbursed' },
  { title: 'LPJ Sebagian', value: 'partially_settled' },
  { title: 'Selesai (Settled)', value: 'settled' },
  { title: 'Ditolak', value: 'rejected' },
]

const statusColorMap = {
  pending_pm: 'warning',
  pending_finance: 'warning',
  pending_director: 'error',
  approved: 'info',
  disbursed: 'primary',
  partially_settled: 'warning',
  settled: 'success',
  rejected: 'secondary',
}

const statusLabelMap = {
  pending_pm: 'Menunggu PM',
  pending_finance: 'Menunggu Finance',
  pending_director: 'Menunggu Direktur',
  approved: 'Siap Dicairkan',
  disbursed: 'Dicairkan',
  partially_settled: 'LPJ Sebagian',
  settled: 'Selesai (LPJ)',
  rejected: 'Ditolak',
}

const headers = [
  { title: 'No. Kasbon', key: 'advanceNumber', sortable: false },
  { title: 'Pemohon & Proyek', key: 'requesterId', sortable: false },
  { title: 'Keperluan', key: 'purpose', sortable: false },
  { title: 'Diminta / Disetujui', key: 'requestedAmount', align: 'end', sortable: false },
  { title: 'Realisasi LPJ', key: 'settledAmount', align: 'end', sortable: false },
  { title: 'Status', key: 'status', sortable: false },
  { title: 'Aksi', key: 'actions', align: 'end', sortable: false },
]

const loadCashAdvances = async () => {
  await financeStore.fetchCashAdvances({
    page: page.value,
    limit: itemsPerPage.value,
    status: statusFilter.value || undefined,
  })
}

const openApprove = ca => {
  selectedCa.value = ca
  approveForm.approvedAmount = ca.approvedAmount || ca.requestedAmount
  approveForm.note = ''
  approveDialog.value = true
}

const submitApprove = async () => {
  actionLoading.value = true
  try {
    await financeService.approveCashAdvance(selectedCa.value._id, {
      approvedAmount: Number(approveForm.approvedAmount),
      note: approveForm.note,
    })
    approveDialog.value = false
    snackbar.color = 'success'
    snackbar.text = 'Persetujuan kasbon berhasil dicatat'
    snackbar.show = true
    await loadCashAdvances()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal menyetujui kasbon'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const openReject = ca => {
  selectedCa.value = ca
  rejectForm.note = ''
  rejectDialog.value = true
}

const submitReject = async () => {
  if (!rejectForm.note.trim()) return
  actionLoading.value = true
  try {
    await financeService.rejectCashAdvance(selectedCa.value._id, { note: rejectForm.note.trim() })
    rejectDialog.value = false
    snackbar.color = 'warning'
    snackbar.text = 'Pengajuan kasbon ditolak'
    snackbar.show = true
    await loadCashAdvances()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal menolak kasbon'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const openDisburse = ca => {
  selectedCa.value = ca
  disburseForm.bankAccountId = bankAccounts.value[0]?._id || null
  disburseForm.note = ''
  disburseDialog.value = true
}

const submitDisburse = async () => {
  if (!disburseForm.bankAccountId) return
  actionLoading.value = true
  try {
    await financeService.disburseCashAdvance(selectedCa.value._id, {
      bankAccountId: disburseForm.bankAccountId,
      note: disburseForm.note,
    })
    disburseDialog.value = false
    snackbar.color = 'success'
    snackbar.text = 'Kasbon dicairkan & Jurnal Uang Muka (1105) otomatis tercatat'
    snackbar.show = true
    await loadCashAdvances()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal mencairkan kasbon'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const openSettle = ca => {
  selectedCa.value = ca
  settleForm.returnedAmount = 0
  settleForm.bankAccountId = bankAccounts.value[0]?._id || null
  settleForm.settlementItems = [{ category: 'transport', description: '', amount: 0, receiptUrl: '' }]
  settleDialog.value = true
}

const addSettleItem = () => {
  settleForm.settlementItems.push({ category: 'akomodasi', description: '', amount: 0, receiptUrl: '' })
}

const uploadSettleReceipt = async (idx, event) => {
  const file = event?.target?.files?.[0]
  if (!file) return
  try {
    const res = await coreService.uploadFile(file, 'finance')
    settleForm.settlementItems[idx].receiptUrl = res.data?.url || ''
    snackbar.color = 'success'
    snackbar.text = 'Bukti struk berhasil diunggah'
    snackbar.show = true
  } catch {
    snackbar.color = 'error'
    snackbar.text = 'Gagal mengunggah bukti struk'
    snackbar.show = true
  }
}

const totalSettleItems = computed(() =>
  settleForm.settlementItems.reduce((s, it) => s + Number(it.amount || 0), 0),
)

const submitSettle = async () => {
  const validItems = settleForm.settlementItems.filter(it => it.description.trim() && Number(it.amount) >= 0)
  actionLoading.value = true
  try {
    await financeService.settleCashAdvance(selectedCa.value._id, {
      returnedAmount: Number(settleForm.returnedAmount || 0),
      bankAccountId: Number(settleForm.returnedAmount || 0) > 0 ? settleForm.bankAccountId : null,
      settlementItems: validItems.map(it => ({
        category: it.category,
        description: it.description.trim(),
        amount: Number(it.amount),
        receiptUrl: it.receiptUrl || null,
      })),
    })
    settleDialog.value = false
    snackbar.color = 'success'
    snackbar.text = 'LPJ / Pertanggungjawaban Kasbon berhasil dicatat'
    snackbar.show = true
    await loadCashAdvances()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal menyimpan LPJ kasbon'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

watch([page, itemsPerPage, statusFilter], loadCashAdvances)

const onWindowFocus = () => loadCashAdvances()

onMounted(async () => {
  const tasks = [loadCashAdvances()]
  if (can('finance:coa:read'))
    tasks.push(financeStore.fetchCoa())
  await Promise.allSettled(tasks)
  window.addEventListener('focus', onWindowFocus)
})

onUnmounted(() => {
  window.removeEventListener('focus', onWindowFocus)
})
</script>

<template>
  <div>
    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-wallet" color="primary" />
            <span>Kasbon Proyek (Cash Advance)</span>
          </div>

          <div class="d-flex flex-wrap gap-2">
            <VBtn
              variant="tonal"
              color="secondary"
              prepend-icon="tabler-refresh"
              :loading="financeStore.loading"
              @click="loadCashAdvances"
            >
              Refresh
            </VBtn>
            <VBtn
              v-if="can('finance:cash_advance:create')"
              color="primary"
              prepend-icon="tabler-plus"
              to="/finance/cash-advances/create"
            >
              Ajukan Kasbon
            </VBtn>
          </div>
        </VCardTitle>
      </VCardItem>

      <VCardText>
        <VRow class="mb-2">
          <VCol cols="12" md="4">
            <AppSelect v-model="statusFilter" :items="statusOptions" />
          </VCol>
        </VRow>

        <VDataTableServer
          v-model:page="page"
          v-model:items-per-page="itemsPerPage"
          :headers="headers"
          :items="financeStore.cashAdvances"
          :items-length="financeStore.cashAdvancesMeta.total"
          :loading="financeStore.loading"
          class="text-no-wrap"
        >
          <template #item.advanceNumber="{ item }">
            <div class="font-weight-semibold">{{ item.advanceNumber }}</div>
            <div class="text-caption text-medium-emphasis">{{ formatDate(item.createdAt) }}</div>
            <VChip v-if="item.requiresDirectorApproval" size="x-small" color="error" variant="tonal" class="mt-1">
              &gt; 5 Jt (Butuh Direktur)
            </VChip>
          </template>

          <template #item.requesterId="{ item }">
            <div class="font-weight-medium">{{ item.requesterId?.name || '-' }}</div>
            <div class="text-caption text-medium-emphasis">
              {{ item.projectId?.projectNumber }} — {{ item.projectId?.name }}
            </div>
          </template>

          <template #item.purpose="{ item }">
            <div style="max-width: 240px; white-space: normal;">
              {{ item.purpose }}
            </div>
          </template>

          <template #item.requestedAmount="{ item }">
            <div>{{ formatRupiah(item.requestedAmount) }}</div>
            <div v-if="item.approvedAmount > 0 && ['approved', 'disbursed', 'partially_settled', 'settled'].includes(item.status)" class="text-caption text-success">
              Disetujui: {{ formatRupiah(item.approvedAmount) }}
            </div>
          </template>

          <template #item.settledAmount="{ item }">
            <div>LPJ: {{ formatRupiah(item.settledAmount || 0) }}</div>
            <div v-if="item.returnedAmount > 0" class="text-caption text-info">
              Kembali: {{ formatRupiah(item.returnedAmount) }}
            </div>
            <div v-if="item.outstandingAmount > 0" class="text-caption text-error">
              Sisa Hutang: {{ formatRupiah(item.outstandingAmount) }}
            </div>
            <div v-else-if="item.outstandingAmount < 0" class="text-caption text-warning">
              Over-spent (Reimburse): {{ formatRupiah(Math.abs(item.outstandingAmount)) }}
            </div>
          </template>

          <template #item.status="{ item }">
            <VChip :color="statusColorMap[item.status] || 'secondary'" size="small" variant="tonal">
              {{ statusLabelMap[item.status] || item.status }}
            </VChip>
          </template>

          <template #item.actions="{ item }">
            <div class="d-flex justify-end gap-1">
              <VBtn
                v-if="['pending_pm', 'pending_finance', 'pending_director'].includes(item.status) && can('finance:cash_advance:approve')"
                size="small"
                variant="tonal"
                color="success"
                @click="openApprove(item)"
              >
                Approve
              </VBtn>

              <VBtn
                v-if="['pending_pm', 'pending_finance', 'pending_director'].includes(item.status) && can('finance:cash_advance:approve')"
                icon
                size="small"
                variant="text"
                color="error"
                @click="openReject(item)"
              >
                <VIcon icon="tabler-x" />
                <VTooltip activator="parent">Tolak Kasbon</VTooltip>
              </VBtn>

              <VBtn
                v-if="item.status === 'approved' && can('finance:cash_advance:disburse')"
                size="small"
                variant="tonal"
                color="primary"
                @click="openDisburse(item)"
              >
                Cairkan
              </VBtn>

              <VBtn
                v-if="['disbursed', 'partially_settled'].includes(item.status) && can('finance:cash_advance:create')"
                size="small"
                variant="tonal"
                color="warning"
                @click="openSettle(item)"
              >
                LPJ / Settle
              </VBtn>
            </div>
          </template>
        </VDataTableServer>
      </VCardText>
    </VCard>

    <!-- Approve Dialog -->
    <VDialog v-model="approveDialog" max-width="460">
      <VCard v-if="selectedCa">
        <VCardTitle>Setujui Kasbon — {{ selectedCa.advanceNumber }}</VCardTitle>
        <VCardText>
          <div class="text-body-2 mb-3">
            Tahap saat ini: <strong>{{ statusLabelMap[selectedCa.status] }}</strong>
          </div>
          <AppTextField
            v-model.number="approveForm.approvedAmount"
            label="Nominal Disetujui (Rp)"
            type="number"
            min="1"
            class="mb-3"
          />
          <AppTextarea v-model="approveForm.note" label="Catatan Approval (Opsional)" rows="2" />
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="approveDialog = false">Batal</VBtn>
          <VBtn color="success" :loading="actionLoading" @click="submitApprove">Setujui</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Reject Dialog -->
    <VDialog v-model="rejectDialog" max-width="440">
      <VCard v-if="selectedCa">
        <VCardTitle>Tolak Kasbon — {{ selectedCa.advanceNumber }}</VCardTitle>
        <VCardText>
          <AppTextarea v-model="rejectForm.note" label="Alasan Penolakan *" rows="3" />
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="rejectDialog = false">Batal</VBtn>
          <VBtn color="error" :loading="actionLoading" @click="submitReject">Tolak</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Disburse Dialog -->
    <VDialog v-model="disburseDialog" max-width="460">
      <VCard v-if="selectedCa">
        <VCardTitle>Pencairan Kasbon — {{ selectedCa.advanceNumber }}</VCardTitle>
        <VCardText>
          <VAlert type="info" variant="tonal" density="compact" class="mb-3">
            Nominal dicairkan: <strong>{{ formatRupiah(selectedCa.approvedAmount || selectedCa.requestedAmount) }}</strong>
          </VAlert>
          <AppSelect
            v-model="disburseForm.bankAccountId"
            label="Akun Kas / Bank Sumber *"
            :items="bankAccounts"
            :item-title="a => `${a.code} — ${a.name}`"
            item-value="_id"
            class="mb-3"
          />
          <AppTextarea v-model="disburseForm.note" label="Catatan Pencairan" rows="2" />
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="disburseDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="actionLoading" @click="submitDisburse">Cairkan Dana</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Settle / LPJ Dialog -->
    <VDialog v-model="settleDialog" max-width="680">
      <VCard v-if="selectedCa">
        <VCardTitle>Pertanggungjawaban (LPJ) — {{ selectedCa.advanceNumber }}</VCardTitle>
        <VCardText>
          <VAlert type="info" variant="tonal" density="compact" class="mb-4">
            Dicairkan: <strong>{{ formatRupiah(selectedCa.approvedAmount || selectedCa.requestedAmount) }}</strong> |
            Sudah LPJ sebelumnya: <strong>{{ formatRupiah(selectedCa.settledAmount || 0) }}</strong>
          </VAlert>

          <div class="d-flex align-center justify-space-between mb-2">
            <span class="font-weight-medium">Rincian Struk / Pengeluaran Lapangan</span>
            <VBtn size="small" variant="tonal" prepend-icon="tabler-plus" @click="addSettleItem">
              Tambah Struk
            </VBtn>
          </div>

          <div
            v-for="(it, idx) in settleForm.settlementItems"
            :key="idx"
            class="d-flex flex-wrap gap-2 mb-2 pa-2 border rounded"
          >
            <div style="flex: 0 1 130px;">
              <AppSelect
                v-model="it.category"
                label="Kategori"
                :items="['transport', 'akomodasi', 'konsumsi', 'material_darurat', 'lainnya']"
              />
            </div>
            <div style="flex: 2 1 180px;">
              <AppTextField v-model="it.description" label="Deskripsi *" placeholder="BBM, Tol, Hotel..." />
            </div>
            <div style="flex: 1 1 130px;">
              <AppTextField v-model.number="it.amount" label="Nominal (Rp)" type="number" min="0" />
            </div>
            <div style="flex: 1 1 180px;" class="d-flex align-center gap-2">
              <input type="file" accept="image/*,.pdf" style="max-width: 170px;" @change="e => uploadSettleReceipt(idx, e)">
              <VIcon v-if="it.receiptUrl" icon="tabler-check" color="success" size="18" />
            </div>
          </div>

          <VDivider class="my-3" />

          <VRow>
            <VCol cols="12" md="6">
              <AppTextField
                v-model.number="settleForm.returnedAmount"
                label="Sisa Dana Dikembalikan ke Kas/Bank (Rp)"
                type="number"
                min="0"
              />
            </VCol>
            <VCol cols="12" md="6">
              <AppSelect
                v-model="settleForm.bankAccountId"
                label="Akun Kas/Bank Pengembalian"
                :items="bankAccounts"
                :item-title="a => `${a.code} — ${a.name}`"
                item-value="_id"
                :disabled="!settleForm.returnedAmount"
              />
            </VCol>
          </VRow>

          <div class="mt-3 text-body-2">
            Total LPJ batch ini: <strong>{{ formatRupiah(totalSettleItems) }}</strong> +
            Pengembalian: <strong>{{ formatRupiah(settleForm.returnedAmount || 0) }}</strong>
          </div>
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="settleDialog = false">Batal</VBtn>
          <VBtn color="warning" :loading="actionLoading" @click="submitSettle">Simpan LPJ</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
