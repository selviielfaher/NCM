<script setup>
import financeService from '@/services/finance.service'
import { useAuthStore } from '@/stores/auth'
import { formatCurrency, formatDate, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'finance:report:read',
  },
})

const authStore = useAuthStore()
const canManage = computed(() => authStore.can('core:dashboard:executive') || authStore.can('finance:coa:create'))

const loading = ref(false)
const saving = ref(false)
const shSummary = ref({ count: 0, totalOwnershipPercent: 0, totalPaidInCapital: 0 })
const shareholders = ref([])
const totalDistributed = ref(0)
const dividends = ref([])
const bankAccounts = ref([])

const shDialog = ref(false)
const editingId = ref(null)
const shForm = ref({
  name: '',
  email: '',
  phone: '',
  identityNumber: '',
  ownershipPercent: 0,
  paidInCapital: 0,
  joinDate: new Date().toISOString().slice(0, 10),
  recordCapitalJournal: true,
  notes: '',
})

const divDialog = ref(false)
const divForm = ref({
  period: `${new Date().getFullYear()}-Q4`,
  distributionDate: new Date().toISOString().slice(0, 10),
  totalAmount: 0,
  bankAccountId: null,
  notes: '',
})

const snackbar = ref({ show: false, color: 'success', text: '' })
const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const loadAll = async () => {
  loading.value = true
  try {
    const [shRes, divRes, coaRes] = await Promise.all([
      financeService.getShareholders(),
      financeService.getDividends(),
      financeService.getCoa({ accountType: 'asset' }),
    ])
    shSummary.value = shRes.data?.summary || { count: 0, totalOwnershipPercent: 0, totalPaidInCapital: 0 }
    shareholders.value = shRes.data?.items || []
    totalDistributed.value = divRes.data?.totalDistributed || 0
    dividends.value = divRes.data?.items || []
    bankAccounts.value = (coaRes.data || [])
      .filter(a => a.code.startsWith('1101') || /kas|bank/i.test(a.name))
      .map(a => ({ title: `${a.code} — ${a.name}`, value: a._id }))
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat data pemegang saham'), 'error')
  } finally {
    loading.value = false
  }
}

const openAddShareholder = () => {
  editingId.value = null
  shForm.value = {
    name: '',
    email: '',
    phone: '',
    identityNumber: '',
    ownershipPercent: Math.max(0, Number((100 - shSummary.value.totalOwnershipPercent).toFixed(2))),
    paidInCapital: 0,
    joinDate: new Date().toISOString().slice(0, 10),
    recordCapitalJournal: true,
    notes: '',
  }
  shDialog.value = true
}

const openEditShareholder = row => {
  editingId.value = row._id
  shForm.value = {
    name: row.name,
    email: row.email || '',
    phone: row.phone || '',
    identityNumber: row.identityNumber || '',
    ownershipPercent: Number(row.ownershipPercent || 0),
    paidInCapital: Number(row.paidInCapital || 0),
    joinDate: row.joinDate ? new Date(row.joinDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
    recordCapitalJournal: false,
    notes: row.notes || '',
  }
  shDialog.value = true
}

const saveShareholder = async () => {
  saving.value = true
  try {
    if (editingId.value) {
      await financeService.updateShareholder(editingId.value, shForm.value)
      showToast('Data pemegang saham diperbarui')
    } else {
      await financeService.createShareholder(shForm.value)
      showToast('Pemegang saham berhasil ditambahkan')
    }
    shDialog.value = false
    await loadAll()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan pemegang saham'), 'error')
  } finally {
    saving.value = false
  }
}

const removeShareholder = async id => {
  try {
    await financeService.deleteShareholder(id)
    showToast('Pemegang saham dihapus')
    await loadAll()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus pemegang saham'), 'error')
  }
}

const submitDividend = async () => {
  saving.value = true
  try {
    await financeService.distributeDividend(divForm.value)
    divDialog.value = false
    showToast('Pembagian dividen berhasil dicatat & jurnal otomatis terbentuk')
    await loadAll()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memproses pembagian dividen'), 'error')
  } finally {
    saving.value = false
  }
}

onMounted(loadAll)
</script>

<template>
  <section>
    <div class="d-flex flex-wrap align-center justify-space-between gap-3 mb-5">
      <div>
        <h4 class="text-h4">
          Pemegang Saham, Investor &amp; Dividen
        </h4>
        <span class="text-body-2 text-medium-emphasis">
          Kelola struktur kepemilikan saham, modal disetor (3101), dan distribusi dividen otomatis per porsi saham.
        </span>
      </div>
      <div v-if="canManage" class="d-flex gap-2">
        <VBtn variant="tonal" color="success" prepend-icon="tabler-coin" @click="divDialog = true">
          Bagi Dividen
        </VBtn>
        <VBtn color="primary" prepend-icon="tabler-user-plus" @click="openAddShareholder">
          Tambah Pemegang Saham
        </VBtn>
      </div>
    </div>

    <VRow class="mb-5">
      <VCol cols="12" sm="4">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">Total Kepemilikan Terdaftar</div>
            <div class="text-h4 font-weight-bold text-primary mt-1">{{ shSummary.totalOwnershipPercent }}%</div>
            <div class="text-caption text-medium-emphasis">{{ shSummary.count }} pemegang saham</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="4">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">Total Modal Disetor</div>
            <div class="text-h4 font-weight-bold text-info mt-1">{{ formatCurrency(shSummary.totalPaidInCapital) }}</div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol cols="12" sm="4">
        <VCard>
          <VCardText>
            <div class="text-caption text-medium-emphasis">Total Dividen Dibagikan</div>
            <div class="text-h4 font-weight-bold text-success mt-1">{{ formatCurrency(totalDistributed) }}</div>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VProgressLinear v-if="loading" indeterminate color="primary" class="mb-4" />

    <VCard title="Daftar Pemegang Saham" class="mb-5">
      <VCardText>
        <VTable class="text-no-wrap">
          <thead>
            <tr>
              <th>Nama Pemegang Saham</th>
              <th>Kontak</th>
              <th>NIK / NPWP</th>
              <th class="text-end">Porsi Saham</th>
              <th class="text-end">Modal Disetor</th>
              <th>Tgl Masuk</th>
              <th v-if="canManage" class="text-end">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="sh in shareholders" :key="sh._id">
              <td class="font-weight-semibold">{{ sh.name }}</td>
              <td>
                <div>{{ sh.email || '-' }}</div>
                <div class="text-caption text-medium-emphasis">{{ sh.phone || '' }}</div>
              </td>
              <td>{{ sh.identityNumber || '-' }}</td>
              <td class="text-end">
                <VChip color="primary" size="small" variant="tonal">{{ sh.ownershipPercent }}%</VChip>
              </td>
              <td class="text-end font-weight-medium">{{ formatCurrency(sh.paidInCapital) }}</td>
              <td>{{ formatDate(sh.joinDate) }}</td>
              <td v-if="canManage" class="text-end">
                <VBtn icon size="small" variant="text" @click="openEditShareholder(sh)">
                  <VIcon icon="tabler-edit" />
                </VBtn>
                <VBtn icon size="small" variant="text" color="error" @click="removeShareholder(sh._id)">
                  <VIcon icon="tabler-trash" />
                </VBtn>
              </td>
            </tr>
            <tr v-if="!shareholders.length">
              <td colspan="7" class="text-center text-medium-emphasis py-6">
                Belum ada data pemegang saham.
              </td>
            </tr>
          </tbody>
        </VTable>
      </VCardText>
    </VCard>

    <VCard title="Riwayat Pembagian Dividen">
      <VCardText>
        <VTable class="text-no-wrap">
          <thead>
            <tr>
              <th>No. Dokumen</th>
              <th>Periode</th>
              <th>Tanggal</th>
              <th class="text-end">Total Dividen</th>
              <th>Alokasi per Pemegang Saham</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="d in dividends" :key="d._id">
              <td class="font-weight-semibold">{{ d.distributionNumber }}</td>
              <td>{{ d.period }}</td>
              <td>{{ formatDate(d.distributionDate) }}</td>
              <td class="text-end font-weight-bold text-success">{{ formatCurrency(d.totalAmount) }}</td>
              <td>
                <div class="d-flex flex-wrap gap-1">
                  <VChip v-for="a in d.allocations || []" :key="a.shareholderId" size="x-small" variant="tonal">
                    {{ a.name }} ({{ a.ownershipPercent }}%): {{ formatCurrency(a.amount) }}
                  </VChip>
                </div>
              </td>
            </tr>
            <tr v-if="!dividends.length">
              <td colspan="5" class="text-center text-medium-emphasis py-6">
                Belum ada riwayat pembagian dividen.
              </td>
            </tr>
          </tbody>
        </VTable>
      </VCardText>
    </VCard>

    <!-- Dialog Tambah/Edit Pemegang Saham -->
    <VDialog v-model="shDialog" max-width="560">
      <VCard :title="editingId ? 'Edit Pemegang Saham' : 'Tambah Pemegang Saham'">
        <VCardText>
          <VForm @submit.prevent="saveShareholder">
            <VRow>
              <VCol cols="12">
                <AppTextField v-model="shForm.name" label="Nama Lengkap / Badan Usaha" />
              </VCol>
              <VCol cols="12" md="6">
                <AppTextField v-model="shForm.email" label="Email" type="email" />
              </VCol>
              <VCol cols="12" md="6">
                <AppTextField v-model="shForm.phone" label="Telepon" />
              </VCol>
              <VCol cols="12" md="6">
                <AppTextField v-model="shForm.identityNumber" label="NIK / NPWP" />
              </VCol>
              <VCol cols="12" md="6">
                <AppTextField v-model="shForm.joinDate" label="Tanggal Masuk" type="date" />
              </VCol>
              <VCol cols="12" md="6">
                <AppTextField v-model.number="shForm.ownershipPercent" label="Porsi Kepemilikan (%)" type="number" step="0.01" min="0" max="100" />
              </VCol>
              <VCol cols="12" md="6">
                <AppTextField v-model.number="shForm.paidInCapital" label="Modal Disetor (Rp)" type="number" min="0" />
              </VCol>
              <VCol v-if="!editingId" cols="12">
                <VSwitch
                  v-model="shForm.recordCapitalJournal"
                  label="Catat otomatis ke Jurnal Umum (Debit Kas 1101 / Kredit Modal Disetor 3101)"
                  color="primary"
                  hide-details
                />
              </VCol>
              <VCol cols="12">
                <AppTextarea v-model="shForm.notes" label="Catatan" rows="2" />
              </VCol>
            </VRow>
            <div class="d-flex justify-end gap-2 mt-4">
              <VBtn variant="tonal" color="secondary" @click="shDialog = false">Batal</VBtn>
              <VBtn type="submit" :loading="saving">Simpan</VBtn>
            </div>
          </VForm>
        </VCardText>
      </VCard>
    </VDialog>

    <!-- Dialog Bagi Dividen -->
    <VDialog v-model="divDialog" max-width="520">
      <VCard title="Bagi Dividen ke Pemegang Saham">
        <VCardText>
          <VForm @submit.prevent="submitDividend">
            <VRow>
              <VCol cols="12" md="6">
                <AppTextField v-model="divForm.period" label="Periode Dividen" placeholder="2026-Q4" />
              </VCol>
              <VCol cols="12" md="6">
                <AppTextField v-model="divForm.distributionDate" label="Tanggal Pembayaran" type="date" />
              </VCol>
              <VCol cols="12">
                <AppTextField v-model.number="divForm.totalAmount" label="Total Dana Dividen (Rp)" type="number" min="1" />
              </VCol>
              <VCol cols="12">
                <AppSelect v-model="divForm.bankAccountId" :items="bankAccounts" label="Sumber Kas/Bank (Default 1101)" clearable />
              </VCol>
              <VCol cols="12">
                <AppTextarea v-model="divForm.notes" label="Catatan / Berita Acara RUPS" rows="2" />
              </VCol>
            </VRow>
            <div class="d-flex justify-end gap-2 mt-4">
              <VBtn variant="tonal" color="secondary" @click="divDialog = false">Batal</VBtn>
              <VBtn type="submit" color="success" :loading="saving">Bagikan &amp; Catat Jurnal</VBtn>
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
