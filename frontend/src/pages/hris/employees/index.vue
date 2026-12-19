<script setup>
import coreService from '@/services/core.service'
import hrisService from '@/services/hris.service'
import { useHrisStore } from '@/stores/hris'
import { formatDate, formatRupiah } from '@/utils/formatters'
import { usePermission } from '@/utils/permissions'

definePage({
  meta: {
    permission: 'hris:employee:read',
  },
})

const hrisStore = useHrisStore()
const router = useRouter()
const { can } = usePermission()

const search = ref('')
const deptFilter = ref('')
const statusFilter = ref('')
const page = ref(1)
const itemsPerPage = ref(20)
const users = ref([])
const createDialog = ref(false)
const saving = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const departments = [
  { title: 'Sales', value: 'sales' },
  { title: 'Project', value: 'project' },
  { title: 'Engineering / Teknisi', value: 'engineering' },
  { title: 'Warehouse', value: 'warehouse' },
  { title: 'Finance', value: 'finance' },
  { title: 'HR', value: 'hr' },
  { title: 'Management', value: 'management' },
]

const form = reactive({
  userId: null,
  fullName: '',
  department: 'engineering',
  position: '',
  employmentType: 'permanent',
  joinDate: new Date().toISOString().slice(0, 10),
  baseSalary: 0,
  fixedAllowance: 0,
  siteAllowancePerDay: 0,
  bankName: '',
  bankAccountNumber: '',
  bankAccountHolder: '',
  leaveBalance: 12,
})

watch(() => form.userId, uid => {
  const u = users.value.find(x => x._id === uid)
  if (u && !form.fullName) form.fullName = u.name || ''
})

const headers = computed(() => {
  const cols = [
    { title: 'NIP / Nama', key: 'employeeNumber', sortable: false },
    { title: 'Divisi & Jabatan', key: 'department', sortable: false },
    { title: 'Tipe / Tgl Masuk', key: 'joinDate', sortable: false },
    { title: 'Sisa Cuti', key: 'leaveBalance', align: 'end', sortable: false },
  ]
  if (can('hris:employee:read_salary'))
    cols.push({ title: 'Gaji Pokok', key: 'baseSalary', align: 'end', sortable: false })
  cols.push(
    { title: 'Status', key: 'status', sortable: false },
    { title: 'Aksi', key: 'actions', align: 'end', sortable: false },
  )
  return cols
})

const loadEmployees = async () => {
  await hrisStore.fetchEmployees({
    page: page.value,
    limit: itemsPerPage.value,
    search: search.value || undefined,
    department: deptFilter.value || undefined,
    status: statusFilter.value || undefined,
  })
}

const openCreate = async () => {
  if (!users.value.length && can('core:user:read')) {
    try {
      const res = await coreService.getUsers({ limit: 100 })
      users.value = res.data || []
    } catch {
      users.value = []
    }
  }
  form.userId = null
  form.fullName = ''
  form.department = 'engineering'
  form.position = ''
  form.employmentType = 'permanent'
  form.joinDate = new Date().toISOString().slice(0, 10)
  form.baseSalary = 0
  form.fixedAllowance = 0
  form.siteAllowancePerDay = 0
  form.bankName = ''
  form.bankAccountNumber = ''
  form.bankAccountHolder = ''
  form.leaveBalance = 12
  createDialog.value = true
}

const submitCreate = async () => {
  if (!form.userId || !form.fullName.trim() || !form.position.trim()) {
    snackbar.color = 'error'
    snackbar.text = 'Akun User, Nama Lengkap, dan Jabatan wajib diisi'
    snackbar.show = true
    return
  }

  saving.value = true
  try {
    await hrisService.createEmployee({
      ...form,
      fullName: form.fullName.trim(),
      position: form.position.trim(),
    })
    createDialog.value = false
    snackbar.color = 'success'
    snackbar.text = 'Data karyawan berhasil ditambahkan'
    snackbar.show = true
    await loadEmployees()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal menambah karyawan'
    snackbar.show = true
  } finally {
    saving.value = false
  }
}

watch([page, itemsPerPage, deptFilter, statusFilter], loadEmployees)
let timer = null
watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    page.value = 1
    loadEmployees()
  }, 350)
})

onMounted(loadEmployees)
</script>

<template>
  <div>
    <VCard>
      <VCardItem>
        <VCardTitle class="d-flex flex-wrap align-center justify-space-between gap-4">
          <div class="d-flex align-center gap-2">
            <VIcon icon="tabler-id-badge-2" color="primary" />
            <span>Master Karyawan Internal</span>
          </div>
          <VBtn v-if="can('hris:employee:create')" color="primary" prepend-icon="tabler-plus" @click="openCreate">
            Tambah Karyawan
          </VBtn>
        </VCardTitle>
      </VCardItem>

      <VCardText>
        <VRow class="mb-2">
          <VCol cols="12" md="5">
            <AppTextField v-model="search" placeholder="Cari NIP, nama, atau jabatan..." prepend-inner-icon="tabler-search" clearable />
          </VCol>
          <VCol cols="6" md="4">
            <AppSelect v-model="deptFilter" :items="[{ title: 'Semua Divisi', value: '' }, ...departments]" />
          </VCol>
          <VCol cols="6" md="3">
            <AppSelect
              v-model="statusFilter"
              :items="[
                { title: 'Semua Status', value: '' },
                { title: 'Aktif', value: 'active' },
                { title: 'Nonaktif', value: 'inactive' },
                { title: 'Resign', value: 'resigned' },
              ]"
            />
          </VCol>
        </VRow>

        <VDataTableServer
          v-model:page="page"
          v-model:items-per-page="itemsPerPage"
          :headers="headers"
          :items="hrisStore.employees"
          :items-length="hrisStore.employeesMeta.total"
          :loading="hrisStore.loading"
          class="text-no-wrap"
        >
          <template #item.employeeNumber="{ item }">
            <RouterLink :to="`/hris/employees/${item._id}`" class="font-weight-semibold text-primary text-decoration-none">
              {{ item.employeeNumber }}
            </RouterLink>
            <div class="font-weight-medium">{{ item.fullName }}</div>
            <div class="text-caption text-medium-emphasis">{{ item.userId?.email || '-' }}</div>
          </template>

          <template #item.department="{ item }">
            <VChip size="small" variant="tonal" color="info" class="text-uppercase mb-1">
              {{ item.department }}
            </VChip>
            <div class="text-body-2">{{ item.position }}</div>
          </template>

          <template #item.joinDate="{ item }">
            <div class="text-capitalize">{{ item.employmentType }}</div>
            <div class="text-caption text-medium-emphasis">{{ formatDate(item.joinDate) }}</div>
          </template>

          <template #item.leaveBalance="{ item }">
            <VChip size="small" color="primary" variant="tonal">{{ item.leaveBalance }} hari</VChip>
          </template>

          <template #item.baseSalary="{ item }">
            <span class="font-weight-medium">{{ item.baseSalary !== undefined ? formatRupiah(item.baseSalary) : '-' }}</span>
          </template>

          <template #item.status="{ item }">
            <VChip :color="item.status === 'active' ? 'success' : 'secondary'" size="small" variant="tonal">
              {{ item.status }}
            </VChip>
          </template>

          <template #item.actions="{ item }">
            <VBtn icon size="small" variant="text" color="primary" @click="router.push(`/hris/employees/${item._id}`)">
              <VIcon icon="tabler-eye" />
              <VTooltip activator="parent">Detail & Komponen Gaji</VTooltip>
            </VBtn>
          </template>
        </VDataTableServer>
      </VCardText>
    </VCard>

    <VDialog v-model="createDialog" max-width="640">
      <VCard>
        <VCardTitle>Tambah Profil Karyawan Internal</VCardTitle>
        <VCardText>
          <VRow>
            <VCol cols="12">
              <AppAutocomplete
                v-model="form.userId"
                label="Hubungkan ke Akun Login (User) *"
                :items="users"
                :item-title="u => `${u.name} (${u.email})`"
                item-value="_id"
              />
            </VCol>
            <VCol cols="12" md="6">
              <AppTextField v-model="form.fullName" label="Nama Lengkap *" />
            </VCol>
            <VCol cols="12" md="6">
              <AppSelect v-model="form.department" label="Divisi *" :items="departments" />
            </VCol>
            <VCol cols="12" md="6">
              <AppTextField v-model="form.position" label="Jabatan *" placeholder="Contoh: Field Engineer" />
            </VCol>
            <VCol cols="6" md="3">
              <AppSelect
                v-model="form.employmentType"
                label="Tipe"
                :items="['permanent', 'contract', 'probation', 'freelance']"
              />
            </VCol>
            <VCol cols="6" md="3">
              <AppTextField v-model="form.joinDate" label="Tgl Masuk *" type="date" />
            </VCol>

            <template v-if="can('hris:employee:read_salary')">
              <VCol cols="12"><VDivider class="my-1" /><div class="text-subtitle-2 mt-2">Komponen Gaji & Rekening</div></VCol>
              <VCol cols="12" md="4">
                <AppTextField v-model.number="form.baseSalary" label="Gaji Pokok (Rp)" type="number" min="0" />
              </VCol>
              <VCol cols="12" md="4">
                <AppTextField v-model.number="form.fixedAllowance" label="Tunjangan Tetap (Rp)" type="number" min="0" />
              </VCol>
              <VCol cols="12" md="4">
                <AppTextField v-model.number="form.siteAllowancePerDay" label="Tunjangan Site / Hari (Rp)" type="number" min="0" />
              </VCol>
              <VCol cols="12" md="4">
                <AppTextField v-model="form.bankName" label="Nama Bank" placeholder="BCA / Mandiri" />
              </VCol>
              <VCol cols="12" md="4">
                <AppTextField v-model="form.bankAccountNumber" label="No. Rekening" />
              </VCol>
              <VCol cols="12" md="4">
                <AppTextField v-model="form.bankAccountHolder" label="Atas Nama" />
              </VCol>
            </template>
          </VRow>
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn variant="text" @click="createDialog = false">Batal</VBtn>
          <VBtn color="primary" :loading="saving" @click="submitCreate">Simpan</VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
