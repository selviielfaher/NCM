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
const statusFilter = ref('')
const categoryFilter = ref('')
const snackbar = reactive({ show: false, text: '', color: 'success' })

const summary = ref({
  totalAcquisitionCost: 0,
  totalAccumulatedDepreciation: 0,
  totalBookValue: 0,
  activeCount: 0,
})
const assets = ref([])
const bankAccounts = ref([])

const createDialog = ref(false)
const deprDialog = ref(false)
const historyDialog = ref(false)
const disposeDialog = ref(false)
const selectedAsset = ref(null)

const createForm = reactive({
  name: '',
  category: 'it_equipment',
  acquisitionDate: new Date().toISOString().slice(0, 10),
  acquisitionCost: 0,
  salvageValue: 0,
  usefulLifeMonths: 48,
  assignedTo: '',
  notes: '',
  recordAcquisitionJournal: true,
  paymentAccountId: null,
})

const deprPeriod = ref(new Date().toISOString().slice(0, 7))
const disposeForm = reactive({
  disposalAmount: 0,
  bankAccountId: null,
  notes: '',
})

const statusColors = {
  active: 'success',
  fully_depreciated: 'info',
  disposed: 'secondary',
}

const statusLabels = {
  active: 'Aktif',
  fully_depreciated: 'Habis Susut',
  disposed: 'Dilepas / Dijual',
}

const showToast = (text, color = 'success') => {
  snackbar.color = color
  snackbar.text = text
  snackbar.show = true
}

const loadAll = async () => {
  loading.value = true
  try {
    const [res, bankRes] = await Promise.all([
      financeService.getFixedAssets({
        status: statusFilter.value || undefined,
        category: categoryFilter.value || undefined,
      }),
      financeService.getBankAccounts(),
    ])
    summary.value = res.data?.summary || summary.value
    assets.value = res.data?.items || []
    bankAccounts.value = (bankRes.data?.items || []).filter(b => b.isActive)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat data aset tetap'), 'error')
  } finally {
    loading.value = false
  }
}

const openCreate = () => {
  createForm.name = ''
  createForm.category = 'it_equipment'
  createForm.acquisitionDate = new Date().toISOString().slice(0, 10)
  createForm.acquisitionCost = 0
  createForm.salvageValue = 0
  createForm.usefulLifeMonths = 48
  createForm.assignedTo = ''
  createForm.notes = ''
  createForm.recordAcquisitionJournal = true
  createForm.paymentAccountId = bankAccounts.value[0]?.coaAccountId?._id || null
  createDialog.value = true
}

const submitCreate = async () => {
  if (!createForm.name.trim() || !createForm.acquisitionCost) {
    showToast('Nama aset dan nilai perolehan wajib diisi', 'error')
    return
  }
  saving.value = true
  try {
    await financeService.createFixedAsset({
      ...createForm,
      name: createForm.name.trim(),
      acquisitionCost: Number(createForm.acquisitionCost),
      salvageValue: Number(createForm.salvageValue || 0),
      usefulLifeMonths: Number(createForm.usefulLifeMonths || 12),
    })
    createDialog.value = false
    showToast('Aset tetap berhasil ditambahkan')
    await loadAll()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menambahkan aset tetap'), 'error')
  } finally {
    saving.value = false
  }
}

const submitDepreciation = async () => {
  if (!deprPeriod.value) return
  saving.value = true
  try {
    const res = await financeService.runFixedAssetDepreciation({ period: deprPeriod.value })
    deprDialog.value = false
    showToast(res.message || 'Penyusutan bulanan berhasil diproses')
    await loadAll()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menjalankan penyusutan bulanan'), 'error')
  } finally {
    saving.value = false
  }
}

const openHistory = item => {
  selectedAsset.value = item
  historyDialog.value = true
}

const openDispose = item => {
  selectedAsset.value = item
  disposeForm.disposalAmount = 0
  disposeForm.bankAccountId = bankAccounts.value[0]?.coaAccountId?._id || null
  disposeForm.notes = ''
  disposeDialog.value = true
}

const submitDispose = async () => {
  saving.value = true
  try {
    await financeService.disposeFixedAsset(selectedAsset.value._id, {
      disposalAmount: Number(disposeForm.disposalAmount || 0),
      bankAccountId: disposeForm.bankAccountId,
      notes: disposeForm.notes.trim(),
    })
    disposeDialog.value = false
    showToast('Pelepasan aset tetap berhasil dicatat')
    await loadAll()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memproses pelepasan aset'), 'error')
  } finally {
    saving.value = false
  }
}

watch([statusFilter, categoryFilter], loadAll)
onMounted(loadAll)
</script>

<template>
  <div>
    <VRow class="mb-4">
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="primary">
          <VCardText class="pa-4">
            <div class="text-caption">Total Nilai Perolehan</div>
            <div class="text-h5 font-weight-bold">{{ formatRupiah(summary.totalAcquisitionCost) }}</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="warning">
          <VCardText class="pa-4">
            <div class="text-caption">Akumulasi Penyusutan</div>
            <div class="text-h5 font-weight-bold">{{ formatRupiah(summary.totalAccumulatedDepreciation) }}</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="success">
          <VCardText class="pa-4">
            <div class="text-caption">Nilai Buku Bersih (NBV)</div>
            <div class="text-h5 font-weight-bold">{{ formatRupiah(summary.totalBookValue) }}</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="6" md="3">
        <VCard variant="tonal" color="info">
          <VCardText class="pa-4">
            <div class="text-caption">Aset Aktif Disusutkan</div>
            <div class="text-h5 font-weight-bold">{{ summary.activeCount }} Unit</div>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-device-laptop" color="primary" />
            <span>Manajemen Aset Tetap & Penyusutan Otomatis</span>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <VBtn
              v-if="can('finance:ledger:create')"
              color="warning"
              variant="tonal"
              prepend-icon="tabler-calculator"
              @click="deprDialog = true"
            >
              Jalankan Penyusutan Bulanan
            </VBtn>
            <VBtn
              v-if="can('finance:coa:create')"
              color="primary"
              prepend-icon="tabler-plus"
              @click="openCreate"
            >
              Tambah Aset Tetap
            </VBtn>
          </div>
        </VCardTitle>
      </VCardItem>

      <VCardText>
        <VRow class="mb-3">
          <VCol cols="12" md="4">
            <AppSelect
              v-model="categoryFilter"
              :items="[
                { title: 'Semua Kategori', value: '' },
                { title: 'Perangkat IT & Komputer', value: 'it_equipment' },
                { title: 'Kendaraan Operasional', value: 'vehicle' },
                { title: 'Alat Kerja & Mesin', value: 'machinery_tools' },
                { title: 'Furnitur & Perlengkapan Kantor', value: 'furniture' },
                { title: 'Bangunan & Renovasi', value: 'building' },
                { title: 'Aset Lainnya', value: 'other' },
              ]"
            />
          </VCol>
          <VCol cols="12" md="4">
            <AppSelect
              v-model="statusFilter"
              :items="[
                { title: 'Semua Status', value: '' },
                { title: 'Aktif', value: 'active' },
                { title: 'Habis Susut', value: 'fully_depreciated' },
                { title: 'Dilepas / Dijual', value: 'disposed' },
              ]"
            />
          </VCol>
        </VRow>

        <VProgressLinear v-if="loading" indeterminate color="primary" class="mb-3" />

        <VTable density="comfortable" class="border rounded">
          <thead>
            <tr>
              <th>Kode & Nama Aset</th>
              <th>Kategori & PIC</th>
              <th>Tgl Perolehan</th>
              <th class="text-end">Nilai Perolehan</th>
              <th class="text-end">Akum. Susut</th>
              <th class="text-end">Nilai Buku</th>
              <th>Status</th>
              <th class="text-end">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!assets.length">
              <td colspan="8" class="text-center text-medium-emphasis py-6">Belum ada aset tetap terdaftar.</td>
            </tr>
            <tr v-for="item in assets" :key="item._id">
              <td>
                <div class="font-weight-semibold">{{ item.assetCode }}</div>
                <div>{{ item.name }}</div>
                <div class="text-caption text-medium-emphasis">Susut/bln: {{ formatRupiah(item.monthlyDepreciation) }} ({{ item.usefulLifeMonths }} bln)</div>
              </td>
              <td>
                <VChip size="x-small" color="info" variant="tonal" class="mb-1">{{ item.categoryLabel }}</VChip>
                <div class="text-caption">{{ item.assignedTo || '-' }}</div>
              </td>
              <td>{{ formatDate(item.acquisitionDate) }}</td>
              <td class="text-end">{{ formatRupiah(item.acquisitionCost) }}</td>
              <td class="text-end text-warning">{{ formatRupiah(item.accumulatedDepreciation) }}</td>
              <td class="text-end font-weight-bold text-success">{{ formatRupiah(item.bookValue) }}</td>
              <td>
                <VChip size="small" :color="statusColors[item.status]" variant="tonal">
                  {{ statusLabels[item.status] || item.status }}
                </VChip>
              </td>
              <td class="text-end">
                <div class="d-flex justify-end gap-1">
                  <VBtn icon size="small" variant="text" @click="openHistory(item)">
                    <VIcon icon="tabler-history" />
                    <VTooltip activator="parent">Riwayat Penyusutan</VTooltip>
                  </VBtn>
                  <VBtn
                    v-if="item.status !== 'disposed' && can('finance:coa:update')"
                    icon
                    size="small"
                    variant="text"
                    color="error"
                    @click="openDispose(item)"
                  >
                    <VIcon icon="tabler-archive-off" />
                    <VTooltip activator="parent">Pelepasan / Jual Aset</VTooltip>
                  </VBtn>
                </div>
              </td>
            </tr>
          </tbody>
        </VTable>
      </VCardText>
    </VCard>

    <!-- Dialog Tambah Aset -->
    <VDialog v-model="createDialog" max-width="620">
      <VCard>
        <VCardTitle>Tambah Aset Tetap Baru</VCardTitle>
        <VCardText>
          <VRow>
            <VCol cols="12" md="7">
              <AppTextField v-model="createForm.name" label="Nama Aset *" placeholder="Contoh: MacBook Pro M3 / OTDR" />
            </VCol>
            <VCol cols="12" md="5">
              <AppSelect
                v-model="createForm.category"
                label="Kategori *"
                :items="[
                  { title: 'Perangkat IT & Komputer', value: 'it_equipment' },
                  { title: 'Kendaraan Operasional', value: 'vehicle' },
                  { title: 'Alat Kerja & Mesin', value: 'machinery_tools' },
                  { title: 'Furnitur & Perlengkapan Kantor', value: 'furniture' },
                  { title: 'Bangunan & Renovasi', value: 'building' },
                  { title: 'Aset Lainnya', value: 'other' },
                ]"
              />
            </VCol>
            <VCol cols="12" md="4">
              <AppTextField v-model="createForm.acquisitionDate" label="Tgl Perolehan *" type="date" />
            </VCol>
            <VCol cols="12" md="4">
              <AppTextField v-model.number="createForm.acquisitionCost" label="Nilai Perolehan (Rp) *" type="number" />
            </VCol>
            <VCol cols="12" md="4">
              <AppTextField v-model.number="createForm.usefulLifeMonths" label="Masa Manfaat (Bulan) *" type="number" />
            </VCol>
            <VCol cols="12" md="6">
              <AppTextField v-model.number="createForm.salvageValue" label="Nilai Residu (Opsional, Rp)" type="number" />
            </VCol>
            <VCol cols="12" md="6">
              <AppTextField v-model="createForm.assignedTo" label="PIC / Divisi Pemegang" placeholder="Contoh: Divisi Engineering" />
            </VCol>
            <VCol cols="12">
              <VSwitch v-model="createForm.recordAcquisitionJournal" label="Catat Jurnal Perolehan Otomatis (Debit 1301 Aset Tetap)" color="primary" />
            </VCol>
            <VCol v-if="createForm.recordAcquisitionJournal" cols="12">
              <AppSelect
                v-model="createForm.paymentAccountId"
                label="Sumber Pembayaran (Kas / Bank)"
                :items="bankAccounts.map(b => ({ title: `${b.bankName} (${b.coaAccountId?.code})`, value: b.coaAccountId?._id }))"
              />
            </VCol>
            <VCol cols="12">
              <AppTextarea v-model="createForm.notes" label="Catatan" rows="2" />
            </VCol>
          </VRow>
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="createDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="saving" @click="submitCreate">Simpan Aset</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Jalankan Penyusutan -->
    <VDialog v-model="deprDialog" max-width="460">
      <VCard>
        <VCardTitle>Jalankan Penyusutan Bulanan</VCardTitle>
        <VCardText>
          <VAlert type="info" variant="tonal" class="mb-4">
            Sistem akan menghitung penyusutan garis lurus seluruh aset aktif pada periode ini dan memposting jurnal <strong>Debit 6105 — Beban Penyusutan</strong> vs <strong>Kredit 1302 — Akumulasi Penyusutan</strong>.
          </VAlert>
          <AppTextField v-model="deprPeriod" label="Periode Penyusutan (YYYY-MM) *" type="month" />
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="deprDialog = false">Batal</VBtn>
          <VBtn color="warning" :loading="saving" @click="submitDepreciation">Proses Penyusutan</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Riwayat Penyusutan -->
    <VDialog v-model="historyDialog" max-width="520">
      <VCard v-if="selectedAsset">
        <VCardTitle>Riwayat Penyusutan — {{ selectedAsset.assetCode }}</VCardTitle>
        <VCardText>
          <div class="mb-3 font-weight-medium">{{ selectedAsset.name }}</div>
          <VTable density="compact" class="border rounded">
            <thead>
              <tr>
                <th>Periode</th>
                <th>Tanggal Posting</th>
                <th class="text-end">Nominal Susut</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!selectedAsset.depreciationHistory?.length">
                <td colspan="3" class="text-center text-medium-emphasis py-4">Belum ada riwayat penyusutan.</td>
              </tr>
              <tr v-for="h in selectedAsset.depreciationHistory" :key="h.period">
                <td class="font-weight-semibold">{{ h.period }}</td>
                <td>{{ formatDate(h.postedAt) }}</td>
                <td class="text-end">{{ formatRupiah(h.amount) }}</td>
              </tr>
            </tbody>
          </VTable>
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="historyDialog = false">Tutup</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Pelepasan Aset -->
    <VDialog v-model="disposeDialog" max-width="480">
      <VCard v-if="selectedAsset">
        <VCardTitle>Pelepasan / Penjualan Aset — {{ selectedAsset.assetCode }}</VCardTitle>
        <VCardText>
          <div class="mb-3 text-body-2">Nilai Buku saat ini: <strong>{{ formatRupiah(selectedAsset.bookValue) }}</strong></div>
          <AppTextField v-model.number="disposeForm.disposalAmount" label="Nilai Jual / Pelepasan (0 jika dihapusbukukan)" type="number" class="mb-3" />
          <AppSelect
            v-if="disposeForm.disposalAmount > 0"
            v-model="disposeForm.bankAccountId"
            label="Masuk ke Kas / Bank"
            class="mb-3"
            :items="bankAccounts.map(b => ({ title: `${b.bankName} (${b.coaAccountId?.code})`, value: b.coaAccountId?._id }))"
          />
          <AppTextarea v-model="disposeForm.notes" label="Alasan Pelepasan" rows="2" />
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="disposeDialog = false">Batal</VBtn>
          <VBtn color="error" :loading="saving" @click="submitDispose">Proses Pelepasan</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
