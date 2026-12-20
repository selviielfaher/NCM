<script setup>
import financeService from '@/services/finance.service'
import { formatCurrency, getErrorMessage } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'finance:budget:read',
  },
})

const { can } = usePermission()

const viewMode = ref('annual') // 'annual' | 'monthly'
const loading = ref(false)
const saving = ref(false)
const dialogOpen = ref(false)
const annualDialogOpen = ref(false)

const currentYear = new Date().getFullYear()
const selectedPeriod = ref(new Date().toISOString().slice(0, 7))
const selectedYear = ref(String(currentYear))
const yearOptions = [
  String(currentYear - 1),
  String(currentYear),
  String(currentYear + 1),
  String(currentYear + 2),
]

const summary = ref({ totalBudget: 0, totalActual: 0, totalRemaining: 0, overBudgetCount: 0, monthlyBurnRate: 0 })
const budgets = ref([])
const annualBudgets = ref([])
const expenseAccounts = ref([])
const snackbar = ref({ show: false, color: 'success', text: '' })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const categoryOptions = [
  { title: 'Gaji & Tunjangan Karyawan', value: 'payroll' },
  { title: 'Petty Cash (Kas Kecil)', value: 'petty_cash' },
  { title: 'Utilitas (Listrik, Air, Gas)', value: 'utilities' },
  { title: 'Internet & Telekomunikasi', value: 'internet_telecom' },
  { title: 'IT, Domain, SSL, Email & SaaS', value: 'it_subscription' },
  { title: 'ATK & Perlengkapan Kantor', value: 'office_supplies' },
  { title: 'Sewa & Pemeliharaan Kantor', value: 'rent_maintenance' },
  { title: 'Transportasi & BBM Non-Proyek', value: 'transport' },
  { title: 'Operasional Lainnya', value: 'other' },
]

const form = ref({
  period: selectedPeriod.value,
  category: 'utilities',
  accountId: null,
  budgetAmount: 0,
  notes: '',
})

const annualForm = ref({
  year: selectedYear.value,
  category: 'utilities',
  accountId: null,
  annualAmount: 0,
  notes: '',
})

const loadBudgets = async () => {
  loading.value = true
  try {
    if (viewMode.value === 'annual') {
      const res = await financeService.getAnnualBudgets({ year: selectedYear.value })
      summary.value = res.data?.summary || { totalBudget: 0, totalActual: 0, totalRemaining: 0, overBudgetCount: 0, monthlyBurnRate: 0 }
      annualBudgets.value = res.data?.items || []
    } else {
      const res = await financeService.getBudgets({ period: selectedPeriod.value })
      summary.value = res.data?.summary || { totalBudget: 0, totalActual: 0, totalRemaining: 0, overBudgetCount: 0, monthlyBurnRate: 0 }
      budgets.value = res.data?.items || []
    }
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat data budgeting'), 'error')
  } finally {
    loading.value = false
  }
}

const openCreateDialog = () => {
  if (viewMode.value === 'annual') {
    annualForm.value = {
      year: selectedYear.value,
      category: 'utilities',
      accountId: null,
      annualAmount: 0,
      notes: '',
    }
    annualDialogOpen.value = true
  } else {
    form.value = {
      period: selectedPeriod.value,
      category: 'utilities',
      accountId: null,
      budgetAmount: 0,
      notes: '',
    }
    dialogOpen.value = true
  }
}

const openEditDialog = row => {
  form.value = {
    period: row.period,
    category: row.category,
    accountId: row.accountId?._id || row.accountId || null,
    budgetAmount: Number(row.budgetAmount) || 0,
    notes: row.notes || '',
  }
  dialogOpen.value = true
}

const openEditAnnualDialog = row => {
  annualForm.value = {
    year: selectedYear.value,
    category: row.category,
    accountId: row.accountId?._id || row.accountId || null,
    annualAmount: Number(row.annualBudget) || 0,
    notes: row.notes || '',
  }
  annualDialogOpen.value = true
}

const saveBudget = async () => {
  saving.value = true
  try {
    await financeService.upsertBudget(form.value)
    dialogOpen.value = false
    showToast('Anggaran operasional bulanan berhasil disimpan')
    await loadBudgets()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan anggaran'), 'error')
  } finally {
    saving.value = false
  }
}

const saveAnnualBudget = async () => {
  saving.value = true
  try {
    await financeService.upsertAnnualBudget(annualForm.value)
    annualDialogOpen.value = false
    showToast(`Anggaran OpEx tahun ${annualForm.value.year} (Jan–Des) berhasil disimpan`)
    await loadBudgets()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan anggaran tahunan'), 'error')
  } finally {
    saving.value = false
  }
}

const removeBudget = async id => {
  try {
    await financeService.deleteBudget(id)
    showToast('Anggaran berhasil dihapus')
    await loadBudgets()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus anggaran'), 'error')
  }
}

const removeAnnualBudget = async category => {
  try {
    await financeService.deleteAnnualBudget({ year: selectedYear.value, category })
    showToast(`Anggaran tahunan kategori berhasil dihapus`)
    await loadBudgets()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus anggaran tahunan'), 'error')
  }
}

const progressColor = row => {
  if (row.isOverBudget) return 'error'
  if (row.usagePercent >= 80) return 'warning'
  return 'success'
}

watch([viewMode, selectedPeriod, selectedYear], loadBudgets)

onMounted(async () => {
  await Promise.allSettled([
    loadBudgets(),
    financeService.getCoa({ accountType: 'expense' }).then(res => {
      expenseAccounts.value = (res.data || []).map(a => ({ title: `${a.code} — ${a.name}`, value: a._id }))
    }),
  ])
})
</script>

<template>
  <section>
    <div class="d-flex flex-wrap align-center justify-space-between gap-3 mb-5">
      <div>
        <h4 class="text-h4">
          Budgeting OpEx
        </h4>
        <span class="text-body-2 text-medium-emphasis">
          Rencanakan anggaran OpEx tahunan (otomatis terbagi 12 bulan) serta pantau realisasi &amp; monthly burn rate.
        </span>
      </div>
      <div class="d-flex flex-wrap align-center gap-3">
        <AppSelect
          v-if="viewMode === 'annual'"
          v-model="selectedYear"
          :items="yearOptions"
          density="compact"
          hide-details
          style="min-width: 110px;"
        />
        <AppTextField
          v-else
          v-model="selectedPeriod"
          type="month"
          density="compact"
          hide-details
          style="min-width: 170px;"
        />

        <VBtn
          v-if="can('finance:budget:manage')"
          color="primary"
          prepend-icon="tabler-plus"
          @click="openCreateDialog"
        >
          {{ viewMode === 'annual' ? 'Set OpEx Tahunan' : 'Atur Anggaran Bulan' }}
        </VBtn>
      </div>
    </div>

    <VTabs
      v-model="viewMode"
      class="v-tabs-pill mb-5"
    >
      <VTab value="annual">
        <VIcon icon="tabler-calendar-stats" size="18" start />
        Tahunan (12 Bulan)
      </VTab>
      <VTab value="monthly">
        <VIcon icon="tabler-calendar-month" size="18" start />
        Per Bulan
      </VTab>
    </VTabs>

    <VRow class="mb-5">
      <VCol cols="12" sm="6" md="3">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">
              Total Anggaran ({{ viewMode === 'annual' ? `Tahun ${selectedYear}` : selectedPeriod }})
            </div>
            <div class="text-h4 font-weight-bold text-primary mt-1">{{ formatCurrency(summary.totalBudget) }}</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">
              {{ viewMode === 'annual' ? 'Monthly Burn Rate (Rata-rata/Bln)' : 'Realisasi Terpakai' }}
            </div>
            <div class="text-h4 font-weight-bold text-info mt-1">
              {{ formatCurrency(viewMode === 'annual' ? (summary.monthlyBurnRate || 0) : summary.totalActual) }}
            </div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">
              {{ viewMode === 'annual' ? `Realisasi Tahun ${selectedYear}` : 'Sisa Anggaran' }}
            </div>
            <div
              class="text-h4 font-weight-bold mt-1"
              :class="viewMode === 'annual' ? 'text-warning' : (summary.totalRemaining >= 0 ? 'text-success' : 'text-error')"
            >
              {{ formatCurrency(viewMode === 'annual' ? summary.totalActual : summary.totalRemaining) }}
            </div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">
              {{ viewMode === 'annual' ? 'Sisa Anggaran Tahunan' : 'Kategori Over-Budget' }}
            </div>
            <div
              v-if="viewMode === 'annual'"
              class="text-h4 font-weight-bold mt-1"
              :class="summary.totalRemaining >= 0 ? 'text-success' : 'text-error'"
            >
              {{ formatCurrency(summary.totalRemaining) }}
            </div>
            <div
              v-else
              class="text-h4 font-weight-bold mt-1"
              :class="summary.overBudgetCount > 0 ? 'text-error' : 'text-success'"
            >
              {{ summary.overBudgetCount }} kategori
            </div>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VProgressLinear v-if="loading" indeterminate color="primary" class="mb-4" />

    <!-- Mode Tahunan -->
    <VCard v-if="viewMode === 'annual'" :title="`Rencana OpEx Tahunan ${selectedYear} (Jan–Des)`">
      <VCardText>
        <VTable class="text-no-wrap">
          <thead>
            <tr>
              <th>Kategori OpEx</th>
              <th>Akun COA</th>
              <th class="text-end">Anggaran / Tahun</th>
              <th class="text-end">Rata-rata / Bulan</th>
              <th class="text-end">Realisasi</th>
              <th class="text-end">Sisa</th>
              <th style="min-width: 160px;">Serapan</th>
              <th v-if="can('finance:budget:manage')" class="text-end">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in annualBudgets" :key="row.category">
              <td>
                <div class="font-weight-semibold">{{ row.categoryLabel }}</div>
                <div class="text-caption text-medium-emphasis">{{ row.monthsConfigured }} bulan terkonfigurasi</div>
              </td>
              <td>{{ row.accountId ? `${row.accountId.code} — ${row.accountId.name}` : '-' }}</td>
              <td class="text-end font-weight-semibold">{{ formatCurrency(row.annualBudget) }}</td>
              <td class="text-end text-info">{{ formatCurrency(row.monthlyAverage) }}</td>
              <td class="text-end">{{ formatCurrency(row.actualAmount) }}</td>
              <td class="text-end font-weight-semibold" :class="row.remainingAmount >= 0 ? 'text-success' : 'text-error'">
                {{ formatCurrency(row.remainingAmount) }}
              </td>
              <td>
                <div class="d-flex align-center gap-2">
                  <VProgressLinear
                    :model-value="Math.min(row.usagePercent, 100)"
                    :color="progressColor(row)"
                    height="8"
                    rounded
                  />
                  <span class="text-caption font-weight-semibold" :class="row.isOverBudget ? 'text-error' : ''">
                    {{ row.usagePercent }}%
                  </span>
                </div>
              </td>
              <td v-if="can('finance:budget:manage')" class="text-end">
                <VBtn icon size="small" variant="text" @click="openEditAnnualDialog(row)">
                  <VIcon icon="tabler-edit" />
                </VBtn>
                <VBtn icon size="small" variant="text" color="error" @click="removeAnnualBudget(row.category)">
                  <VIcon icon="tabler-trash" />
                </VBtn>
              </td>
            </tr>
            <tr v-if="!annualBudgets.length">
              <td colspan="8" class="text-center text-medium-emphasis py-6">
                Belum ada rencana OpEx untuk tahun {{ selectedYear }}. Klik "Set OpEx Tahunan" untuk membagi otomatis ke 12 bulan.
              </td>
            </tr>
          </tbody>
        </VTable>
      </VCardText>
    </VCard>

    <!-- Mode Bulanan -->
    <VCard v-else :title="`Budget vs Realisasi Bulan ${selectedPeriod}`">
      <VCardText>
        <VTable class="text-no-wrap">
          <thead>
            <tr>
              <th>Kategori</th>
              <th>Akun COA</th>
              <th class="text-end">Anggaran</th>
              <th class="text-end">Realisasi</th>
              <th class="text-end">Sisa</th>
              <th style="min-width: 170px;">Pemakaian</th>
              <th v-if="can('finance:budget:manage')" class="text-end">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in budgets" :key="row._id">
              <td>
                <div class="font-weight-semibold">{{ row.categoryLabel }}</div>
                <div v-if="row.notes" class="text-caption text-medium-emphasis">{{ row.notes }}</div>
              </td>
              <td>{{ row.accountId ? `${row.accountId.code} — ${row.accountId.name}` : '-' }}</td>
              <td class="text-end font-weight-medium">{{ formatCurrency(row.budgetAmount) }}</td>
              <td class="text-end">{{ formatCurrency(row.actualAmount) }}</td>
              <td class="text-end font-weight-semibold" :class="row.remainingAmount >= 0 ? 'text-success' : 'text-error'">
                {{ formatCurrency(row.remainingAmount) }}
              </td>
              <td>
                <div class="d-flex align-center gap-2">
                  <VProgressLinear
                    :model-value="Math.min(row.usagePercent, 100)"
                    :color="progressColor(row)"
                    height="8"
                    rounded
                  />
                  <span class="text-caption font-weight-semibold" :class="row.isOverBudget ? 'text-error' : ''">
                    {{ row.usagePercent }}%
                  </span>
                </div>
              </td>
              <td v-if="can('finance:budget:manage')" class="text-end">
                <VBtn icon size="small" variant="text" @click="openEditDialog(row)">
                  <VIcon icon="tabler-edit" />
                </VBtn>
                <VBtn icon size="small" variant="text" color="error" @click="removeBudget(row._id)">
                  <VIcon icon="tabler-trash" />
                </VBtn>
              </td>
            </tr>
            <tr v-if="!budgets.length">
              <td colspan="7" class="text-center text-medium-emphasis py-6">
                Belum ada anggaran operasional untuk periode {{ selectedPeriod }}. Klik "Atur Anggaran Bulan" untuk menambahkan.
              </td>
            </tr>
          </tbody>
        </VTable>
      </VCardText>
    </VCard>

    <!-- Dialog Set Anggaran Tahunan (Otomatis 12 Bulan) -->
    <VDialog v-model="annualDialogOpen" max-width="540">
      <VCard title="Set Anggaran OpEx Tahunan (Otomatis 12 Bulan)">
        <VCardText>
          <VForm @submit.prevent="saveAnnualBudget">
            <VRow>
              <VCol cols="12" md="5">
                <AppSelect v-model="annualForm.year" :items="yearOptions" label="Tahun" />
              </VCol>
              <VCol cols="12" md="7">
                <AppSelect v-model="annualForm.category" :items="categoryOptions" label="Kategori OpEx" />
              </VCol>
              <VCol cols="12">
                <AppSelect
                  v-model="annualForm.accountId"
                  :items="expenseAccounts"
                  label="Akun Beban COA (Opsional)"
                  clearable
                />
              </VCol>
              <VCol cols="12">
                <AppTextField
                  v-model.number="annualForm.annualAmount"
                  label="Total Plafon Setahun (Rp)"
                  type="number"
                  min="0"
                />
                <div class="text-caption text-info mt-1">
                  Otomatis dibagi rata ke 12 bulan (Jan–Des {{ annualForm.year }}):
                  <strong>{{ formatCurrency(Math.round((Number(annualForm.annualAmount) || 0) / 12)) }} / bulan</strong>
                </div>
              </VCol>
              <VCol cols="12">
                <AppTextarea v-model="annualForm.notes" label="Catatan (Opsional)" rows="2" />
              </VCol>
            </VRow>
            <div class="d-flex justify-end gap-2 mt-4">
              <VBtn variant="tonal" color="secondary" @click="annualDialogOpen = false">Batal</VBtn>
              <VBtn type="submit" :loading="saving">Simpan untuk 12 Bulan</VBtn>
            </div>
          </VForm>
        </VCardText>
      </VCard>
    </VDialog>

    <!-- Dialog Set Anggaran Bulanan -->
    <VDialog v-model="dialogOpen" max-width="520">
      <VCard title="Atur Anggaran Operasional Bulanan">
        <VCardText>
          <VForm @submit.prevent="saveBudget">
            <VRow>
              <VCol cols="12" md="6">
                <AppTextField v-model="form.period" label="Periode (Bulan)" type="month" />
              </VCol>
              <VCol cols="12" md="6">
                <AppSelect v-model="form.category" :items="categoryOptions" label="Kategori" />
              </VCol>
              <VCol cols="12">
                <AppSelect
                  v-model="form.accountId"
                  :items="expenseAccounts"
                  label="Akun Beban COA (Opsional)"
                  clearable
                />
              </VCol>
              <VCol cols="12">
                <AppTextField
                  v-model.number="form.budgetAmount"
                  label="Plafon Anggaran Bulan Ini (Rp)"
                  type="number"
                  min="0"
                />
              </VCol>
              <VCol cols="12">
                <AppTextarea v-model="form.notes" label="Catatan (Opsional)" rows="2" />
              </VCol>
            </VRow>
            <div class="d-flex justify-end gap-2 mt-4">
              <VBtn variant="tonal" color="secondary" @click="dialogOpen = false">Batal</VBtn>
              <VBtn type="submit" :loading="saving">Simpan Anggaran</VBtn>
            </div>
          </VForm>
        </VCardText>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" location="top end">
      {{ snackbar.text }}
    </VSnackbar>
  </section>
</template>
