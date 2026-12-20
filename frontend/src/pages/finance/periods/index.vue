<script setup>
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
const summary = ref({ totalConfigured: 0, closedCount: 0, openCount: 0 })
const periods = ref([])
const snackbar = reactive({ show: false, text: '', color: 'success' })

const closeDialog = ref(false)
const closeForm = reactive({
  period: new Date().toISOString().slice(0, 7),
  notes: '',
})

const showToast = (text, color = 'success') => {
  snackbar.color = color
  snackbar.text = text
  snackbar.show = true
}

const loadPeriods = async () => {
  loading.value = true
  try {
    const res = await financeService.getAccountingPeriods()
    summary.value = res.data?.summary || summary.value
    periods.value = res.data?.items || []
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat data periode akuntansi'), 'error')
  } finally {
    loading.value = false
  }
}

const openCloseDialog = (presetPeriod = null) => {
  closeForm.period = presetPeriod || new Date().toISOString().slice(0, 7)
  closeForm.notes = ''
  closeDialog.value = true
}

const submitClose = async () => {
  if (!closeForm.period) return
  saving.value = true
  try {
    await financeService.closeAccountingPeriod({
      period: closeForm.period,
      notes: closeForm.notes.trim(),
    })
    closeDialog.value = false
    showToast(`Tutup buku periode ${closeForm.period} berhasil & periode terkunci`)
    await loadPeriods()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menutup periode'), 'error')
  } finally {
    saving.value = false
  }
}

const handleReopen = async item => {
  saving.value = true
  try {
    await financeService.reopenAccountingPeriod({
      period: item.period,
      notes: 'Dibuka kembali untuk koreksi akuntansi',
    })
    showToast(`Periode ${item.period} dibuka kembali`)
    await loadPeriods()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal membuka kembali periode'), 'error')
  } finally {
    saving.value = false
  }
}

onMounted(loadPeriods)
</script>

<template>
  <div>
    <VRow class="mb-4">
      <VCol cols="12" sm="4">
        <VCard variant="tonal" color="primary">
          <VCardText class="pa-4">
            <div class="text-caption">Total Periode Tercatat</div>
            <div class="text-h5 font-weight-bold">{{ summary.totalConfigured }} Periode</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="4">
        <VCard variant="tonal" color="error">
          <VCardText class="pa-4">
            <div class="text-caption">Periode Terkunci (Closed)</div>
            <div class="text-h5 font-weight-bold">{{ summary.closedCount }} Bulan</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="4">
        <VCard variant="tonal" color="success">
          <VCardText class="pa-4">
            <div class="text-caption">Periode Terbuka (Open)</div>
            <div class="text-h5 font-weight-bold">{{ summary.openCount }} Bulan</div>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VAlert type="info" variant="tonal" class="mb-4">
      Periode yang berstatus <strong>Terkunci (Closed)</strong> tidak dapat menerima transaksi atau posting jurnal baru (Invoice, Payment, Expense, Kasbon, Payroll, maupun Jurnal Manual) sampai dibuka kembali oleh pihak berwenang.
    </VAlert>

    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-lock-check" color="primary" />
            <span>Tutup Buku Bulanan (Accounting Period Lock)</span>
          </div>
          <VBtn
            v-if="can('finance:coa:update')"
            color="primary"
            prepend-icon="tabler-lock"
            @click="openCloseDialog()"
          >
            Tutup Buku Periode
          </VBtn>
        </VCardTitle>
      </VCardItem>

      <VCardText>
        <VProgressLinear v-if="loading" indeterminate color="primary" class="mb-3" />

        <VTable density="comfortable" class="border rounded">
          <thead>
            <tr>
              <th>Periode</th>
              <th>Status</th>
              <th>Snapshot Ringkasan</th>
              <th>Ditutup / Dibuka Oleh</th>
              <th>Catatan</th>
              <th class="text-end">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!periods.length">
              <td colspan="6" class="text-center text-medium-emphasis py-6">
                Belum ada periode yang ditutup. Semua bulan saat ini masih berstatus terbuka (Open).
              </td>
            </tr>
            <tr v-for="item in periods" :key="item._id">
              <td class="font-weight-bold">{{ item.period }}</td>
              <td>
                <VChip
                  size="small"
                  :color="item.status === 'closed' ? 'error' : 'success'"
                  variant="tonal"
                  :prepend-icon="item.status === 'closed' ? 'tabler-lock' : 'tabler-lock-open'"
                >
                  {{ item.status === 'closed' ? 'Terkunci (Closed)' : 'Terbuka (Open)' }}
                </VChip>
              </td>
              <td>
                <div v-if="item.snapshot" class="text-caption">
                  <div>{{ item.snapshot.journalCount }} jurnal | Pendapatan: {{ formatRupiah(item.snapshot.totalRevenue) }}</div>
                  <div>Beban: {{ formatRupiah(item.snapshot.totalExpense) }} | Laba Bersih: <strong>{{ formatRupiah(item.snapshot.netProfit) }}</strong></div>
                </div>
                <span v-else class="text-caption text-medium-emphasis">-</span>
              </td>
              <td class="text-caption">
                <div v-if="item.closedBy">Ditutup: {{ item.closedBy.name }} ({{ formatDate(item.closedAt) }})</div>
                <div v-if="item.reopenedBy" class="text-warning">Dibuka: {{ item.reopenedBy.name }} ({{ formatDate(item.reopenedAt) }})</div>
              </td>
              <td class="text-caption">{{ item.notes || '-' }}</td>
              <td class="text-end">
                <VBtn
                  v-if="item.status === 'closed' && can('finance:coa:update')"
                  size="small"
                  variant="tonal"
                  color="warning"
                  prepend-icon="tabler-lock-open"
                  :loading="saving"
                  @click="handleReopen(item)"
                >
                  Buka Kembali
                </VBtn>
                <VBtn
                  v-else-if="item.status === 'open' && can('finance:coa:update')"
                  size="small"
                  variant="tonal"
                  color="primary"
                  prepend-icon="tabler-lock"
                  @click="openCloseDialog(item.period)"
                >
                  Tutup Buku
                </VBtn>
              </td>
            </tr>
          </tbody>
        </VTable>
      </VCardText>
    </VCard>

    <VDialog v-model="closeDialog" max-width="480">
      <VCard>
        <VCardTitle>Tutup Buku Periode Akuntansi</VCardTitle>
        <VCardText>
          <VAlert type="warning" variant="tonal" class="mb-4">
            Setelah periode ditutup, seluruh posting jurnal pada bulan tersebut akan dikunci otomatis.
          </VAlert>
          <AppTextField v-model="closeForm.period" label="Periode Bulan (YYYY-MM) *" type="month" class="mb-3" />
          <AppTextarea v-model="closeForm.notes" label="Catatan Tutup Buku" rows="3" placeholder="Contoh: Rekonsiliasi bank & lapor SPT Masa selesai" />
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="closeDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="saving" @click="submitClose">Kunci Periode</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
