<script setup>
import hrisService from '@/services/hris.service'
import { useHrisStore } from '@/stores/hris'
import { formatDate, formatRupiah } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'hris:attendance:create',
  },
})

const hrisStore = useHrisStore()
const snackbar = reactive({ show: false, text: '', color: 'error' })

const downloadSlip = async item => {
  try {
    const res = await hrisService.downloadPayslipPdf(item._id)
    const blob = new Blob([res.data], { type: 'application/pdf' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `Slip-Gaji-${item.payrollId?.period || 'period'}.pdf`
    link.click()
    URL.revokeObjectURL(url)
  } catch (err) {
    snackbar.text = err?.response?.data?.message || 'Gagal mengunduh slip gaji PDF'
    snackbar.show = true
  }
}

onMounted(() => hrisStore.fetchMyPayslips())
</script>

<template>
  <div>
    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex align-center gap-2">
          <VIcon icon="tabler-file-certificate" color="primary" />
          <span>Slip Gaji Saya</span>
        </VCardTitle>
        <VCardSubtitle>Hanya menampilkan slip gaji dari periode payroll yang sudah berstatus Paid (lunas).</VCardSubtitle>
      </VCardItem>

      <VCardText>
        <VProgressLinear v-if="hrisStore.loading" indeterminate color="primary" class="mb-3" />

        <VTable density="comfortable" class="text-no-wrap">
          <thead>
            <tr>
              <th>Periode</th>
              <th>Tanggal Bayar</th>
              <th class="text-end">Total Pendapatan</th>
              <th class="text-end">Total Potongan</th>
              <th class="text-end">Gaji Bersih (Net Pay)</th>
              <th class="text-end">Slip PDF</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in hrisStore.myPayslips" :key="item._id">
              <td>
                <div class="font-weight-semibold">{{ item.payrollId?.period }}</div>
                <div class="text-caption text-medium-emphasis">{{ item.payrollId?.payrollNumber }}</div>
              </td>
              <td>{{ formatDate(item.payrollId?.paidAt) }}</td>
              <td class="text-end">{{ formatRupiah(item.grossPay) }}</td>
              <td class="text-end text-error">- {{ formatRupiah(item.totalDeductions) }}</td>
              <td class="text-end font-weight-bold text-success">{{ formatRupiah(item.netPay) }}</td>
              <td class="text-end">
                <VBtn size="small" variant="tonal" color="primary" prepend-icon="tabler-file-type-pdf" @click="downloadSlip(item)">
                  Unduh PDF
                </VBtn>
              </td>
            </tr>
            <tr v-if="!hrisStore.myPayslips.length && !hrisStore.loading">
              <td colspan="6" class="text-center text-medium-emphasis py-8">
                Belum ada slip gaji yang diterbitkan (paid) untuk akun Anda.
              </td>
            </tr>
          </tbody>
        </VTable>
      </VCardText>
    </VCard>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
