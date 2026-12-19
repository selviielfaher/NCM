<script setup>
import financeService from '@/services/finance.service'
import { formatCurrency, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'finance:report:read',
  },
})

const loading = ref(false)
const startDate = ref('')
const endDate = ref('')
const asOfDate = ref(new Date().toISOString().slice(0, 10))
const statements = ref({
  incomeStatement: { revenues: [], expenses: [], totalRevenue: 0, totalExpense: 0, netProfit: 0, netMarginPercent: 0 },
  balanceSheet: { assets: [], liabilities: [], equities: [], currentEarnings: 0, totalAssets: 0, totalLiabilities: 0, totalEquity: 0, totalLiabilitiesAndEquity: 0, isBalanced: true },
})
const snackbar = ref({ show: false, color: 'error', text: '' })

const loadStatements = async () => {
  loading.value = true
  try {
    const res = await financeService.getCompanyStatements({
      startDate: startDate.value || undefined,
      endDate: endDate.value || undefined,
      asOfDate: asOfDate.value || undefined,
    })
    if (res.data)
      statements.value = res.data
  } catch (err) {
    snackbar.value = { show: true, color: 'error', text: getErrorMessage(err, 'Gagal memuat laporan keuangan perusahaan') }
  } finally {
    loading.value = false
  }
}

watch([startDate, endDate, asOfDate], loadStatements)
onMounted(loadStatements)
</script>

<template>
  <section>
    <div class="d-flex flex-wrap align-center justify-space-between gap-3 mb-5">
      <div>
        <h4 class="text-h4">
          Laporan Keuangan Perusahaan (Laba Rugi &amp; Neraca)
        </h4>
        <span class="text-body-2 text-medium-emphasis">
          Ringkasan komprehensif seluruh pendapatan, beban operasional, aset, kewajiban, dan ekuitas perusahaan.
        </span>
      </div>
      <VBtn variant="tonal" color="primary" prepend-icon="tabler-refresh" :loading="loading" @click="loadStatements">
        Refresh Laporan
      </VBtn>
    </div>

    <VCard class="mb-5">
      <VCardText>
        <VRow align="end">
          <VCol cols="12" sm="4">
            <AppTextField v-model="startDate" type="date" label="Laba Rugi: Dari Tanggal" clearable />
          </VCol>
          <VCol cols="12" sm="4">
            <AppTextField v-model="endDate" type="date" label="Laba Rugi: Sampai Tanggal" clearable />
          </VCol>
          <VCol cols="12" sm="4">
            <AppTextField v-model="asOfDate" type="date" label="Posisi Neraca per Tanggal" />
          </VCol>
        </VRow>
      </VCardText>
    </VCard>

    <!-- KPI Summary -->
    <VRow class="mb-5">
      <VCol cols="12" sm="6" md="3">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">Total Pendapatan</div>
            <div class="text-h5 font-weight-bold text-primary mt-1">
              {{ formatCurrency(statements.incomeStatement.totalRevenue) }}
            </div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">Total Beban &amp; HPP</div>
            <div class="text-h5 font-weight-bold text-error mt-1">
              {{ formatCurrency(statements.incomeStatement.totalExpense) }}
            </div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">Laba Bersih (Net Profit)</div>
            <div
              class="text-h5 font-weight-bold mt-1"
              :class="statements.incomeStatement.netProfit >= 0 ? 'text-success' : 'text-error'"
            >
              {{ formatCurrency(statements.incomeStatement.netProfit) }}
            </div>
            <div class="text-caption text-medium-emphasis">
              Net Margin: {{ statements.incomeStatement.netMarginPercent }}%
            </div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">Total Aset Perusahaan</div>
            <div class="text-h5 font-weight-bold text-info mt-1">
              {{ formatCurrency(statements.balanceSheet.totalAssets) }}
            </div>
            <VChip
              size="x-small"
              :color="statements.balanceSheet.isBalanced ? 'success' : 'warning'"
              variant="tonal"
              class="mt-1"
            >
              {{ statements.balanceSheet.isBalanced ? 'Neraca Seimbang' : 'Perlu Cek Jurnal' }}
            </VChip>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VProgressLinear v-if="loading" indeterminate color="primary" class="mb-4" />

    <VRow>
      <!-- Laba Rugi Perusahaan -->
      <VCol cols="12" lg="6">
        <VCard title="Laporan Laba Rugi (Income Statement)" class="h-100">
          <VCardText>
            <h6 class="text-subtitle-2 text-uppercase text-primary mb-2">Pendapatan (Revenue)</h6>
            <VTable density="compact" class="mb-4">
              <tbody>
                <tr v-for="r in statements.incomeStatement.revenues" :key="r.code">
                  <td><code>{{ r.code }}</code> — {{ r.name }}</td>
                  <td class="text-end font-weight-medium">{{ formatCurrency(r.amount) }}</td>
                </tr>
                <tr v-if="!statements.incomeStatement.revenues.length">
                  <td colspan="2" class="text-center text-medium-emphasis">Belum ada pendapatan tercatat.</td>
                </tr>
                <tr class="font-weight-bold">
                  <td>Total Pendapatan</td>
                  <td class="text-end text-primary">{{ formatCurrency(statements.incomeStatement.totalRevenue) }}</td>
                </tr>
              </tbody>
            </VTable>

            <h6 class="text-subtitle-2 text-uppercase text-error mb-2">HPP &amp; Beban Operasional (Expense)</h6>
            <VTable density="compact" class="mb-4">
              <tbody>
                <tr v-for="e in statements.incomeStatement.expenses" :key="e.code">
                  <td><code>{{ e.code }}</code> — {{ e.name }}</td>
                  <td class="text-end font-weight-medium">{{ formatCurrency(e.amount) }}</td>
                </tr>
                <tr v-if="!statements.incomeStatement.expenses.length">
                  <td colspan="2" class="text-center text-medium-emphasis">Belum ada beban tercatat.</td>
                </tr>
                <tr class="font-weight-bold">
                  <td>Total Beban</td>
                  <td class="text-end text-error">{{ formatCurrency(statements.incomeStatement.totalExpense) }}</td>
                </tr>
              </tbody>
            </VTable>

            <VDivider class="my-3" />
            <div class="d-flex justify-space-between text-h6">
              <span>Laba / (Rugi) Bersih</span>
              <span :class="statements.incomeStatement.netProfit >= 0 ? 'text-success' : 'text-error'">
                {{ formatCurrency(statements.incomeStatement.netProfit) }}
              </span>
            </div>
          </VCardText>
        </VCard>
      </VCol>

      <!-- Neraca (Balance Sheet) -->
      <VCol cols="12" lg="6">
        <VCard title="Neraca Keuangan (Balance Sheet)" class="h-100">
          <VCardText>
            <h6 class="text-subtitle-2 text-uppercase text-info mb-2">Aset (Assets)</h6>
            <VTable density="compact" class="mb-4">
              <tbody>
                <tr v-for="a in statements.balanceSheet.assets" :key="a.code">
                  <td><code>{{ a.code }}</code> — {{ a.name }}</td>
                  <td class="text-end font-weight-medium">{{ formatCurrency(a.amount) }}</td>
                </tr>
                <tr class="font-weight-bold">
                  <td>Total Aset</td>
                  <td class="text-end text-info">{{ formatCurrency(statements.balanceSheet.totalAssets) }}</td>
                </tr>
              </tbody>
            </VTable>

            <h6 class="text-subtitle-2 text-uppercase text-warning mb-2">Kewajiban (Liabilities)</h6>
            <VTable density="compact" class="mb-4">
              <tbody>
                <tr v-for="l in statements.balanceSheet.liabilities" :key="l.code">
                  <td><code>{{ l.code }}</code> — {{ l.name }}</td>
                  <td class="text-end font-weight-medium">{{ formatCurrency(l.amount) }}</td>
                </tr>
                <tr v-if="!statements.balanceSheet.liabilities.length">
                  <td colspan="2" class="text-center text-medium-emphasis">Tidak ada kewajiban tercatat.</td>
                </tr>
                <tr class="font-weight-bold">
                  <td>Total Kewajiban</td>
                  <td class="text-end text-warning">{{ formatCurrency(statements.balanceSheet.totalLiabilities) }}</td>
                </tr>
              </tbody>
            </VTable>

            <h6 class="text-subtitle-2 text-uppercase text-success mb-2">Ekuitas (Equity)</h6>
            <VTable density="compact" class="mb-4">
              <tbody>
                <tr v-for="eq in statements.balanceSheet.equities" :key="eq.code">
                  <td><code>{{ eq.code }}</code> — {{ eq.name }}</td>
                  <td class="text-end font-weight-medium">{{ formatCurrency(eq.amount) }}</td>
                </tr>
                <tr>
                  <td>Laba Tahun Berjalan</td>
                  <td class="text-end font-weight-medium">{{ formatCurrency(statements.balanceSheet.currentEarnings) }}</td>
                </tr>
                <tr class="font-weight-bold">
                  <td>Total Ekuitas</td>
                  <td class="text-end text-success">{{ formatCurrency(statements.balanceSheet.totalEquity) }}</td>
                </tr>
              </tbody>
            </VTable>

            <VDivider class="my-3" />
            <div class="d-flex justify-space-between text-h6">
              <span>Total Kewajiban + Ekuitas</span>
              <span class="text-primary">{{ formatCurrency(statements.balanceSheet.totalLiabilitiesAndEquity) }}</span>
            </div>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" location="top end">
      {{ snackbar.text }}
    </VSnackbar>
  </section>
</template>
