<script setup>
import financeService from '@/services/finance.service'
import projectService from '@/services/project.service'
import { useFinanceStore } from '@/stores/finance'
import { formatDate, formatRupiah } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'finance:commission:read',
  },
})

const financeStore = useFinanceStore()
const { can } = usePermission()

const projects = ref([])
const statusFilter = ref('')
const roleTypeFilter = ref('')
const actionLoading = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const calcDialog = ref(false)
const selectedProjectId = ref(null)

const payDialog = ref(false)
const selectedCommission = ref(null)
const payForm = reactive({ bankAccountId: null, notes: '' })

const bankAccounts = computed(() =>
  financeStore.coaList.filter(a => a.accountType === 'asset' && ['1101', '1102', '1103'].includes(a.code)),
)

const statusColorMap = {
  draft: 'info',
  approved: 'warning',
  paid: 'success',
  included_in_payroll: 'primary',
  cancelled: 'secondary',
}

const loadCommissions = async () => {
  await financeStore.fetchCommissions({
    status: statusFilter.value || undefined,
    roleType: roleTypeFilter.value || undefined,
  })
}

const submitCalculate = async () => {
  if (!selectedProjectId.value) return
  actionLoading.value = true
  try {
    await financeService.calculateCommissions(selectedProjectId.value, {})
    calcDialog.value = false
    snackbar.color = 'success'
    snackbar.text = 'Komisi Sales & Direktur berhasil dihitung dari Gross Margin Proyek'
    snackbar.show = true
    await loadCommissions()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal menghitung komisi proyek'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const approveItem = async item => {
  actionLoading.value = true
  try {
    await financeService.approveCommission(item._id)
    snackbar.color = 'success'
    snackbar.text = 'Komisi disetujui dan siap dibayarkan'
    snackbar.show = true
    await loadCommissions()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal menyetujui komisi'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

const openPay = item => {
  selectedCommission.value = item
  payForm.bankAccountId = bankAccounts.value[0]?._id || null
  payForm.notes = ''
  payDialog.value = true
}

const submitPay = async () => {
  if (!payForm.bankAccountId) return
  actionLoading.value = true
  try {
    await financeService.payCommission(selectedCommission.value._id, {
      bankAccountId: payForm.bankAccountId,
      notes: payForm.notes,
    })
    payDialog.value = false
    snackbar.color = 'success'
    snackbar.text = 'Komisi dibayarkan & Jurnal Beban Komisi (5105 / 6103) otomatis tercatat'
    snackbar.show = true
    await loadCommissions()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal membayar komisi'
    snackbar.show = true
  } finally {
    actionLoading.value = false
  }
}

watch([statusFilter, roleTypeFilter], loadCommissions)

onMounted(async () => {
  const [, projRes] = await Promise.all([
    financeStore.fetchCoa(),
    projectService.getProjects({ limit: 100 }),
    loadCommissions(),
  ])
  projects.value = projRes.data || []
})
</script>

<template>
  <div>
    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-award" color="primary" />
            <span>Komisi Proyek (Sales & Direktur)</span>
          </div>

          <div class="d-flex gap-2">
            <VBtn
              v-if="can('finance:commission:config')"
              variant="tonal"
              color="secondary"
              prepend-icon="tabler-settings"
              to="/finance/commissions/config"
            >
              Konfigurasi Rate
            </VBtn>
            <VBtn
              v-if="can('finance:commission:create')"
              color="primary"
              prepend-icon="tabler-calculator"
              @click="calcDialog = true"
            >
              Hitung Komisi Proyek
            </VBtn>
          </div>
        </VCardTitle>
      </VCardItem>

      <VCardText>
        <VRow class="mb-3">
          <VCol cols="6" md="3">
            <AppSelect
              v-model="roleTypeFilter"
              :items="[
                { title: 'Semua Role', value: '' },
                { title: 'Sales', value: 'sales' },
                { title: 'Direktur', value: 'director' },
              ]"
            />
          </VCol>
          <VCol cols="6" md="3">
            <AppSelect
              v-model="statusFilter"
              :items="[
                { title: 'Semua Status', value: '' },
                { title: 'Draft (Terhitung)', value: 'draft' },
                { title: 'Disetujui (Approved)', value: 'approved' },
                { title: 'Dibayar (Paid)', value: 'paid' },
                { title: 'Masuk Payroll', value: 'included_in_payroll' },
              ]"
            />
          </VCol>
        </VRow>

        <VTable density="comfortable" class="text-no-wrap">
          <thead>
            <tr>
              <th>Proyek</th>
              <th>Penerima</th>
              <th>Role</th>
              <th class="text-end">Revenue Ex-PPN</th>
              <th v-if="can('finance:report:read')" class="text-end">Gross Profit (Margin)</th>
              <th class="text-end">Rate</th>
              <th class="text-end">Nominal Komisi</th>
              <th>Status</th>
              <th class="text-end">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in financeStore.commissions" :key="item._id">
              <td>
                <div class="font-weight-semibold">{{ item.commissionNumber }}</div>
                <div class="text-body-2">{{ item.projectId?.projectNumber || '-' }} — {{ item.projectId?.name }}</div>
              </td>
              <td>{{ item.recipientId?.name || '-' }}</td>
              <td>
                <VChip :color="item.roleType === 'director' ? 'primary' : 'info'" size="small" variant="tonal">
                  {{ item.roleType === 'director' ? 'Direktur' : 'Sales' }}
                </VChip>
              </td>
              <td class="text-end">{{ item.revenueExTax !== undefined ? formatRupiah(item.revenueExTax) : '-' }}</td>
              <td v-if="can('finance:report:read')" class="text-end">
                <span v-if="item.grossMarginAmount !== undefined">
                  {{ formatRupiah(item.grossMarginAmount) }}
                </span>
                <span v-else class="text-medium-emphasis">-</span>
              </td>
              <td class="text-end">{{ item.appliedRatePercent !== undefined ? `${item.appliedRatePercent}%` : '-' }}</td>
              <td class="text-end font-weight-semibold text-success">
                {{ formatRupiah(item.commissionAmount) }}
              </td>
              <td>
                <VChip :color="statusColorMap[item.status] || 'secondary'" size="small" variant="tonal">
                  {{ item.status }}
                </VChip>
                <div v-if="item.paidAt" class="text-caption text-medium-emphasis">
                  {{ formatDate(item.paidAt) }}
                </div>
              </td>
              <td class="text-end">
                <VBtn
                  v-if="item.status === 'draft' && can('finance:commission:approve')"
                  size="small"
                  variant="tonal"
                  color="info"
                  :loading="actionLoading"
                  @click="approveItem(item)"
                >
                  Approve
                </VBtn>
                <VBtn
                  v-if="item.status === 'approved' && can('finance:commission:approve')"
                  size="small"
                  variant="tonal"
                  color="success"
                  @click="openPay(item)"
                >
                  Bayar
                </VBtn>
              </td>
            </tr>
            <tr v-if="!financeStore.commissions.length">
              <td colspan="9" class="text-center text-medium-emphasis py-8">
                Belum ada data komisi proyek. Klik "Hitung Komisi Proyek" untuk proyek yang sudah selesai & lunas.
              </td>
            </tr>
          </tbody>
        </VTable>
      </VCardText>
    </VCard>

    <!-- Calculate Commission Dialog -->
    <VDialog v-model="calcDialog" max-width="500">
      <VCard>
        <VCardTitle>Hitung Komisi Proyek</VCardTitle>
        <VCardText>
          <VAlert type="info" variant="tonal" density="compact" class="mb-4">
            Komisi hanya dapat dihitung untuk proyek berstatus <strong>Completed</strong> dengan seluruh invoice berstatus <strong>Paid (Lunas)</strong>.
          </VAlert>

          <AppAutocomplete
            v-model="selectedProjectId"
            label="Pilih Proyek *"
            :items="projects"
            item-title="name"
            item-value="_id"
            placeholder="Cari proyek selesai..."
          >
            <template #item="{ props, item }">
              <VListItem v-bind="props" :subtitle="`${item.raw.projectNumber} — Status: ${item.raw.status}`" />
            </template>
          </AppAutocomplete>
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="calcDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="actionLoading" @click="submitCalculate">Hitung Sekarang</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Pay Commission Dialog -->
    <VDialog v-model="payDialog" max-width="460">
      <VCard v-if="selectedCommission">
        <VCardTitle>Bayar Komisi</VCardTitle>
        <VCardText>
          <VAlert type="success" variant="tonal" density="compact" class="mb-3">
            Penerima: <strong>{{ selectedCommission.recipientId?.name }}</strong><br>
            Nominal: <strong>{{ formatRupiah(selectedCommission.commissionAmount) }}</strong>
          </VAlert>
          <AppSelect
            v-model="payForm.bankAccountId"
            label="Akun Kas / Bank Sumber *"
            :items="bankAccounts"
            :item-title="a => `${a.code} — ${a.name}`"
            item-value="_id"
            class="mb-3"
          />
          <AppTextarea v-model="payForm.notes" label="Catatan Pembayaran" rows="2" />
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="payDialog = false">Batal</VBtn>
          <VBtn color="success" :loading="actionLoading" @click="submitPay">Proses Bayar</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
