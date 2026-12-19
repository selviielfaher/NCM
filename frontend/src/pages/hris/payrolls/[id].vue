<script setup>
import hrisService from '@/services/hris.service'
import { useFinanceStore } from '@/stores/finance'
import { useHrisStore } from '@/stores/hris'
import { formatDate, formatRupiah } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'hris:payroll:read',
  },
})

const route = useRoute()
const hrisStore = useHrisStore()
const financeStore = useFinanceStore()
const { can } = usePermission()

const actionLoading = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

// Dialogs
const editItemDialog = ref(false)
const selectedItem = ref(null)
const itemForm = reactive({
  fixedAllowance: 0,
  siteAllowanceTotal: 0,
  overtimePay: 0,
  otherEarnings: 0,
  cashAdvanceDeduction: 0,
  unpaidLeaveDeduction: 0,
  bpjsDeduction: 0,
  taxPph21: 0,
  otherDeductions: 0,
  notes: '',
})

const rejectDialog = ref(false)
const rejectNote = ref('')

const payDialog = ref(false)
const payForm = reactive({ bankAccountId: null, note: '' })

const payroll = computed(() => hrisStore.selectedPayroll)
const bankAccounts = computed(() =>
  financeStore.coaList.filter(a => a.accountType === 'asset' && ['1101', '1102', '1103'].includes(a.code)),
)

const statusColorMap = {
  draft: 'secondary',
  pending_approval: 'warning',
  approved: 'info',
  paid: 'success',
  rejected: 'error',
}

const loadDetail = async () => {
  await hrisStore.fetchPayrollById(route.params.id)
}

const openEditItem = item => {
  selectedItem.value = item
  itemForm.fixedAllowance = item.fixedAllowance || 0
  itemForm.siteAllowanceTotal = item.siteAllowanceTotal || 0
  itemForm.overtimePay = item.overtimePay || 0
  itemForm.otherEarnings = item.otherEarnings || 0
  itemForm.cashAdvanceDeduction = item.cashAdvanceDeduction || 0
  itemForm.unpaidLeaveDeduction = item.unpaidLeaveDeduction || 0
  itemForm.bpjsDeduction = item.bpjsDeduction || 0
  itemForm.taxPph21 = item.taxPph21 || 0
  itemForm.otherDeductions = item.otherDeductions || 0
  itemForm.notes = item.notes || ''
  editItemDialog.value = true
}

const saveItem = async () => {
  actionLoading.value = true
  try {
    await hrisService.updatePayrollItem(selectedItem.value._id, {
      fixedAllowance: Number(itemForm.fixedAllowance),
      siteAllowanceTotal: Number(itemForm.siteAllowanceTotal),
      overtimePay: Number(itemForm.overtimePay),
      otherEarnings: Number(itemForm.otherEarnings),
      cashAdvanceDeduction: Number(itemForm.cashAdvanceDeduction),
      unpaidLeaveDeduction: Number(itemForm.unpaidLeaveDeduction),
      bpjsDeduction: Number(itemForm.bpjsDeduction),
      taxPph21: Number(itemForm.taxPph21),
      otherDeductions: Number(itemForm.otherDeductions),
      notes: itemForm.notes,
    })
    editItemDialog.value = false
    snackbar.color = 'success'
    snackbar.text = 'Komponen slip gaji berhasil diperbarui'
    snackbar.show = true
    await loadDetail()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal memperbarui item gaji'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const submitToDirector = async () => {
  actionLoading.value = true
  try {
    await hrisService.submitPayroll(payroll.value._id)
    snackbar.color = 'success'
    snackbar.text = 'Payroll diajukan untuk persetujuan Director'
    snackbar.show = true
    await loadDetail()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal mengajukan payroll'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const approveByDirector = async () => {
  actionLoading.value = true
  try {
    await hrisService.approvePayroll(payroll.value._id, { note: 'Disetujui Director' })
    snackbar.color = 'success'
    snackbar.text = 'Payroll disetujui Director dan siap dibayarkan'
    snackbar.show = true
    await loadDetail()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal menyetujui payroll'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const submitReject = async () => {
  if (!rejectNote.value.trim()) return
  actionLoading.value = true
  try {
    await hrisService.rejectPayroll(payroll.value._id, { note: rejectNote.value.trim() })
    rejectDialog.value = false
    rejectNote.value = ''
    snackbar.color = 'warning'
    snackbar.text = 'Payroll ditolak dan dikembalikan ke HR untuk revisi'
    snackbar.show = true
    await loadDetail()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal menolak payroll'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const openPayDialog = async () => {
  if (!financeStore.coaList.length)
    await financeStore.fetchCoa().catch(() => {})
  payForm.bankAccountId = bankAccounts.value[0]?._id || null
  payForm.note = ''
  payDialog.value = true
}

const submitPay = async () => {
  if (!payForm.bankAccountId) return
  actionLoading.value = true
  try {
    await hrisService.payPayroll(payroll.value._id, {
      bankAccountId: payForm.bankAccountId,
      note: payForm.note,
    })
    payDialog.value = false
    snackbar.color = 'success'
    snackbar.text = 'Payroll dibayarkan! Komisi, Kasbon & Jurnal Umum otomatis terupdate.'
    snackbar.show = true
    await loadDetail()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal memproses pembayaran payroll'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const downloadSlipPdf = async item => {
  try {
    const res = await hrisService.downloadPayslipPdf(item._id)
    const blob = new Blob([res.data], { type: 'application/pdf' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `Slip-Gaji-${item.employeeId?.employeeNumber || 'EMP'}-${payroll.value.period}.pdf`
    link.click()
    URL.revokeObjectURL(url)
  } catch {
    snackbar.color = 'error'
    snackbar.text = 'Gagal mengunduh PDF slip gaji'
    snackbar.show = true
  }
}

onMounted(loadDetail)
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-center justify-space-between gap-3 mb-4">
      <div class="d-flex align-center gap-2">
        <VBtn icon variant="tonal" size="small" to="/hris/payrolls">
          <VIcon icon="tabler-arrow-left" />
        </VBtn>
        <div>
          <h4 class="text-h4">{{ payroll?.payrollNumber || 'Detail Payroll' }}</h4>
          <span v-if="payroll" class="text-body-2 text-medium-emphasis">
            Periode {{ payroll.period }} ({{ payroll.totalEmployees }} karyawan)
          </span>
        </div>
        <VChip v-if="payroll" :color="statusColorMap[payroll.status] || 'secondary'" variant="tonal" class="ms-2">
          {{ payroll.status }}
        </VChip>
      </div>

      <div v-if="payroll" class="d-flex flex-wrap gap-2">
        <VBtn
          v-if="['draft', 'rejected'].includes(payroll.status) && can('hris:payroll:update')"
          color="warning"
          prepend-icon="tabler-send"
          :loading="actionLoading"
          @click="submitToDirector"
        >
          Ajukan Approval Director
        </VBtn>

        <VBtn
          v-if="payroll.status === 'pending_approval' && can('hris:payroll:approve')"
          color="success"
          prepend-icon="tabler-check"
          :loading="actionLoading"
          @click="approveByDirector"
        >
          Approve (Director)
        </VBtn>

        <VBtn
          v-if="payroll.status === 'pending_approval' && can('hris:payroll:approve')"
          color="error"
          variant="tonal"
          prepend-icon="tabler-x"
          @click="rejectDialog = true"
        >
          Reject
        </VBtn>

        <VBtn
          v-if="payroll.status === 'approved' && can('hris:payroll:update')"
          color="primary"
          prepend-icon="tabler-cash"
          @click="openPayDialog"
        >
          Tandai Paid & Posting Jurnal
        </VBtn>
      </div>
    </div>

    <VRow v-if="payroll" class="mb-4">
      <VCol cols="12" md="4">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">Total Gross Pay</div>
            <div class="text-h5 font-weight-bold text-primary mt-1">{{ formatRupiah(payroll.totalGrossPay) }}</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" md="4">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">Total Potongan (Kasbon, BPJS, PPh 21)</div>
            <div class="text-h5 font-weight-bold text-error mt-1">- {{ formatRupiah(payroll.totalDeductions) }}</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" md="4">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">Total Net Pay (Take Home Pay)</div>
            <div class="text-h5 font-weight-bold text-success mt-1">{{ formatRupiah(payroll.totalNetPay) }}</div>
            <div v-if="payroll.paidAt" class="text-caption text-medium-emphasis">Dibayarkan: {{ formatDate(payroll.paidAt) }}</div>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VCard v-if="payroll">
      <VCardTitle>Rincian Slip Gaji Karyawan</VCardTitle>
      <VCardText>
        <VTable density="comfortable" class="text-no-wrap">
          <thead>
            <tr>
              <th>Karyawan</th>
              <th class="text-end">Gaji + Tunjangan</th>
              <th class="text-end">Komisi Proyek (+)</th>
              <th class="text-end">Pot. Kasbon (-)</th>
              <th class="text-end">BPJS / PPh 21 (-)</th>
              <th class="text-end">Net Pay</th>
              <th class="text-end">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in payroll.items" :key="item._id">
              <td>
                <div class="font-weight-semibold">{{ item.employeeId?.fullName || '-' }}</div>
                <div class="text-caption text-medium-emphasis">
                  {{ item.employeeId?.employeeNumber }} — {{ item.employeeId?.department }}
                </div>
              </td>
              <td class="text-end">
                <div>{{ formatRupiah((item.baseSalary || 0) + (item.fixedAllowance || 0) + (item.siteAllowanceTotal || 0) + (item.overtimePay || 0) + (item.otherEarnings || 0)) }}</div>
                <div v-if="item.siteAllowanceTotal > 0" class="text-caption text-info">
                  Site: {{ formatRupiah(item.siteAllowanceTotal) }}
                </div>
              </td>
              <td class="text-end text-success font-weight-medium">
                {{ item.commissionTotal > 0 ? `+ ${formatRupiah(item.commissionTotal)}` : '-' }}
              </td>
              <td class="text-end text-error font-weight-medium">
                {{ item.cashAdvanceDeduction > 0 ? `- ${formatRupiah(item.cashAdvanceDeduction)}` : '-' }}
              </td>
              <td class="text-end">
                {{ (item.bpjsDeduction + item.taxPph21 + item.unpaidLeaveDeduction + item.otherDeductions) > 0
                  ? `- ${formatRupiah(item.bpjsDeduction + item.taxPph21 + item.unpaidLeaveDeduction + item.otherDeductions)}`
                  : '-' }}
              </td>
              <td class="text-end font-weight-bold text-primary">
                {{ formatRupiah(item.netPay) }}
              </td>
              <td class="text-end">
                <VBtn
                  v-if="['draft', 'rejected'].includes(payroll.status) && can('hris:payroll:update')"
                  icon
                  size="small"
                  variant="text"
                  color="warning"
                  @click="openEditItem(item)"
                >
                  <VIcon icon="tabler-edit" />
                  <VTooltip activator="parent">Sesuaikan Komponen Gaji</VTooltip>
                </VBtn>
                <VBtn icon size="small" variant="text" color="error" @click="downloadSlipPdf(item)">
                  <VIcon icon="tabler-file-type-pdf" />
                  <VTooltip activator="parent">Unduh Slip Gaji PDF</VTooltip>
                </VBtn>
              </td>
            </tr>
          </tbody>
        </VTable>
      </VCardText>
    </VCard>

    <!-- Edit Item Dialog -->
    <VDialog v-model="editItemDialog" max-width="600">
      <VCard v-if="selectedItem">
        <VCardTitle>Sesuaikan Gaji — {{ selectedItem.employeeId?.fullName }}</VCardTitle>
        <VCardText>
          <VRow>
            <VCol cols="6"><AppTextField v-model.number="itemForm.fixedAllowance" label="Tunjangan Tetap (Rp)" type="number" min="0" /></VCol>
            <VCol cols="6"><AppTextField v-model.number="itemForm.siteAllowanceTotal" label="Tunjangan Site (Rp)" type="number" min="0" /></VCol>
            <VCol cols="6"><AppTextField v-model.number="itemForm.overtimePay" label="Lembur / Overtime (Rp)" type="number" min="0" /></VCol>
            <VCol cols="6"><AppTextField v-model.number="itemForm.otherEarnings" label="Pendapatan Lainnya (Rp)" type="number" min="0" /></VCol>
            <VCol cols="12"><VDivider /></VCol>
            <VCol cols="6"><AppTextField v-model.number="itemForm.cashAdvanceDeduction" label="Potongan Kasbon / Cicilan (Rp)" type="number" min="0" /></VCol>
            <VCol cols="6"><AppTextField v-model.number="itemForm.unpaidLeaveDeduction" label="Potongan Unpaid Leave (Rp)" type="number" min="0" /></VCol>
            <VCol cols="6"><AppTextField v-model.number="itemForm.bpjsDeduction" label="Potongan BPJS (Rp)" type="number" min="0" /></VCol>
            <VCol cols="6"><AppTextField v-model.number="itemForm.taxPph21" label="Potongan PPh 21 (Rp)" type="number" min="0" /></VCol>
            <VCol cols="6"><AppTextField v-model.number="itemForm.otherDeductions" label="Potongan Lainnya (Rp)" type="number" min="0" /></VCol>
            <VCol cols="12"><AppTextarea v-model="itemForm.notes" label="Catatan Slip Gaji" rows="2" /></VCol>
          </VRow>
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="editItemDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="actionLoading" @click="saveItem">Simpan</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Reject Dialog -->
    <VDialog v-model="rejectDialog" max-width="440">
      <VCard>
        <VCardTitle>Tolak Payroll (Director)</VCardTitle>
        <VCardText>
          <AppTextarea v-model="rejectNote" label="Alasan Penolakan / Revisi *" rows="3" />
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="rejectDialog = false">Batal</VBtn>
          <VBtn color="error" :loading="actionLoading" @click="submitReject">Tolak Payroll</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Pay Dialog -->
    <VDialog v-model="payDialog" max-width="480">
      <VCard v-if="payroll">
        <VCardTitle>Bayar Payroll & Posting Jurnal Otomatis</VCardTitle>
        <VCardText>
          <VAlert type="info" variant="tonal" density="compact" class="mb-4">
            Total Net Pay keluar kas/bank: <strong>{{ formatRupiah(payroll.totalNetPay) }}</strong>.<br>
            Komisi proyek akan berstatus <strong>included_in_payroll</strong> dan sisa kasbon akan terpotong otomatis.
          </VAlert>
          <AppSelect
            v-model="payForm.bankAccountId"
            label="Akun Kas / Bank Sumber *"
            :items="bankAccounts"
            :item-title="a => `${a.code} — ${a.name}`"
            item-value="_id"
            class="mb-3"
          />
          <AppTextarea v-model="payForm.note" label="Catatan Pencairan" rows="2" />
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="payDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="actionLoading" @click="submitPay">Proses Bayar</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
