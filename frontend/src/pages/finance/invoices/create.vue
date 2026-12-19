<script setup>
import crmService from '@/services/crm.service'
import financeService from '@/services/finance.service'
import projectService from '@/services/project.service'
import { formatRupiah } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'finance:invoice:create',
  },
})

const router = useRouter()

const clients = ref([])
const projects = ref([])
const milestones = ref([])
const loadingSubmit = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const defaultDueDate = () => {
  const d = new Date()
  d.setDate(d.getDate() + 14)
  return d.toISOString().slice(0, 10)
}

const form = reactive({
  clientId: null,
  projectId: null,
  milestoneId: null,
  issueDate: new Date().toISOString().slice(0, 10),
  dueDate: defaultDueDate(),
  discountAmount: 0,
  taxPercent: 11,
  pph23Percent: 0,
  notes: 'Pembayaran harap ditransfer ke rekening resmi PT Nirtara.',
  items: [
    { description: '', qty: 1, unitPrice: 0 },
  ],
})

const loadMasterData = async () => {
  const [clientRes, projectRes] = await Promise.all([
    crmService.getClients({ limit: 100 }),
    projectService.getProjects({ limit: 100 }),
  ])
  clients.value = clientRes.data || []
  projects.value = projectRes.data || []
}

watch(() => form.projectId, async projectId => {
  form.milestoneId = null
  milestones.value = []
  if (!projectId) return

  const proj = projects.value.find(p => p._id === projectId)
  if (proj?.clientId?._id || proj?.clientId) {
    form.clientId = proj.clientId._id || proj.clientId
  }

  try {
    const res = await projectService.getMilestones(projectId)
    milestones.value = res.data || []
  } catch {
    milestones.value = []
  }
})

watch(() => form.milestoneId, milestoneId => {
  if (!milestoneId) return
  const ms = milestones.value.find(m => m._id === milestoneId)
  if (!ms) return

  const proj = projects.value.find(p => p._id === form.projectId)
  const amount = ms.billingAmount || Math.round(((proj?.contractValue || 0) * (ms.billingPercent || 0)) / 100)
  form.items = [{
    description: `Termin Pembayaran: ${ms.title} (${ms.billingPercent || 0}%)`,
    qty: 1,
    unitPrice: amount,
  }]
})

const addItem = () => {
  form.items.push({ description: '', qty: 1, unitPrice: 0 })
}

const removeItem = idx => {
  if (form.items.length > 1) form.items.splice(idx, 1)
}

const subtotal = computed(() =>
  form.items.reduce((sum, it) => sum + (Number(it.qty || 0) * Number(it.unitPrice || 0)), 0),
)

const dpp = computed(() => Math.max(0, subtotal.value - Number(form.discountAmount || 0)))
const taxAmount = computed(() => Math.round(dpp.value * (Number(form.taxPercent || 0) / 100)))
const grandTotal = computed(() => dpp.value + taxAmount.value)
const pph23Amount = computed(() => Math.round(dpp.value * (Number(form.pph23Percent || 0) / 100)))
const netPayable = computed(() => Math.max(0, grandTotal.value - pph23Amount.value))

const submitInvoice = async () => {
  if (!form.clientId) {
    snackbar.color = 'error'
    snackbar.text = 'Klien wajib dipilih'
    snackbar.show = true
    return
  }

  const validItems = form.items.filter(it => it.description.trim() && Number(it.qty) >= 1)
  if (!validItems.length) {
    snackbar.color = 'error'
    snackbar.text = 'Minimal 1 item penagihan harus diisi'
    snackbar.show = true
    return
  }

  loadingSubmit.value = true
  try {
    const res = await financeService.createInvoice({
      clientId: form.clientId,
      projectId: form.projectId || null,
      milestoneId: form.milestoneId || null,
      issueDate: form.issueDate,
      dueDate: form.dueDate,
      items: validItems.map(it => ({
        description: it.description.trim(),
        qty: Number(it.qty),
        unitPrice: Number(it.unitPrice),
      })),
      discountAmount: Number(form.discountAmount || 0),
      taxPercent: Number(form.taxPercent || 0),
      pph23Percent: Number(form.pph23Percent || 0),
      notes: form.notes,
    })

    router.push(`/finance/invoices/${res.data._id}`)
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal membuat invoice'
    snackbar.show = true
  } finally {
    loadingSubmit.value = false
  }
}

onMounted(loadMasterData)
</script>

<template>
  <div>
    <div class="d-flex align-center justify-space-between mb-4">
      <div class="d-flex align-center gap-2">
        <VBtn icon variant="tonal" size="small" to="/finance/invoices">
          <VIcon icon="tabler-arrow-left" />
        </VBtn>
        <h4 class="text-h4">Buat Draft Invoice Klien</h4>
      </div>
    </div>

    <VRow>
      <VCol cols="12" lg="8">
        <VCard class="mb-4">
          <VCardTitle>Informasi Proyek & Klien</VCardTitle>
          <VCardText>
            <VRow>
              <VCol cols="12" md="6">
                <AppAutocomplete
                  v-model="form.projectId"
                  label="Tarik dari Proyek (Opsional)"
                  :items="projects"
                  item-title="name"
                  item-value="_id"
                  clearable
                  placeholder="Pilih proyek untuk auto-isi klien & termin..."
                >
                  <template #item="{ props, item }">
                    <VListItem v-bind="props" :subtitle="`${item.raw.projectNumber} — ${item.raw.clientId?.companyName || ''}`" />
                  </template>
                </AppAutocomplete>
              </VCol>

              <VCol cols="12" md="6">
                <AppAutocomplete
                  v-model="form.milestoneId"
                  label="Tarik dari Termin Milestone (Opsional)"
                  :items="milestones"
                  item-title="title"
                  item-value="_id"
                  :disabled="!form.projectId"
                  clearable
                  placeholder="Pilih milestone termin..."
                />
              </VCol>

              <VCol cols="12" md="6">
                <AppAutocomplete
                  v-model="form.clientId"
                  label="Klien *"
                  :items="clients"
                  item-title="companyName"
                  item-value="_id"
                  placeholder="Pilih klien..."
                />
              </VCol>

              <VCol cols="6" md="3">
                <AppTextField v-model="form.issueDate" label="Tanggal Terbit" type="date" />
              </VCol>

              <VCol cols="6" md="3">
                <AppTextField v-model="form.dueDate" label="Jatuh Tempo *" type="date" />
              </VCol>
            </VRow>
          </VCardText>
        </VCard>

        <VCard>
          <VCardTitle class="d-flex align-center justify-space-between">
            <span>Rincian Item Penagihan</span>
            <VBtn size="small" variant="tonal" prepend-icon="tabler-plus" @click="addItem">
              Tambah Baris
            </VBtn>
          </VCardTitle>
          <VCardText>
            <div
              v-for="(item, idx) in form.items"
              :key="idx"
              class="d-flex flex-wrap align-center gap-3 mb-3 pa-3 border rounded"
            >
              <div style="flex: 2 1 240px;">
                <AppTextField
                  v-model="item.description"
                  label="Deskripsi Item / Termin *"
                  placeholder="Contoh: Termin 1 DP 30% Instalasi Sistem"
                />
              </div>
              <div style="flex: 0 1 90px;">
                <AppTextField v-model.number="item.qty" label="Qty" type="number" min="1" />
              </div>
              <div style="flex: 1 1 160px;">
                <AppTextField v-model.number="item.unitPrice" label="Harga Satuan (Rp)" type="number" min="0" />
              </div>
              <div class="text-end font-weight-medium" style="min-width: 130px;">
                <div class="text-caption text-medium-emphasis">Subtotal</div>
                {{ formatRupiah((item.qty || 0) * (item.unitPrice || 0)) }}
              </div>
              <VBtn
                v-if="form.items.length > 1"
                icon
                size="small"
                variant="text"
                color="error"
                @click="removeItem(idx)"
              >
                <VIcon icon="tabler-trash" />
              </VBtn>
            </div>

            <AppTextarea
              v-model="form.notes"
              label="Catatan & Instruksi Transfer"
              rows="3"
              class="mt-4"
            />
          </VCardText>
        </VCard>
      </VCol>

      <VCol cols="12" lg="4">
        <VCard>
          <VCardTitle>Ringkasan Pajak & Total</VCardTitle>
          <VCardText>
            <AppTextField
              v-model.number="form.discountAmount"
              label="Diskon (Rp)"
              type="number"
              min="0"
              class="mb-3"
            />
            <VRow>
              <VCol cols="6">
                <AppTextField v-model.number="form.taxPercent" label="PPN (%)" type="number" min="0" max="100" />
              </VCol>
              <VCol cols="6">
                <AppTextField v-model.number="form.pph23Percent" label="PPh 23 (%)" type="number" min="0" max="100" />
              </VCol>
            </VRow>

            <VDivider class="my-4" />

            <div class="d-flex justify-space-between mb-2">
              <span class="text-medium-emphasis">Subtotal</span>
              <span>{{ formatRupiah(subtotal) }}</span>
            </div>
            <div class="d-flex justify-space-between mb-2">
              <span class="text-medium-emphasis">Diskon</span>
              <span class="text-error">- {{ formatRupiah(form.discountAmount || 0) }}</span>
            </div>
            <div class="d-flex justify-space-between mb-2">
              <span class="text-medium-emphasis">DPP</span>
              <span>{{ formatRupiah(dpp) }}</span>
            </div>
            <div class="d-flex justify-space-between mb-2">
              <span class="text-medium-emphasis">PPN ({{ form.taxPercent }}%)</span>
              <span>{{ formatRupiah(taxAmount) }}</span>
            </div>
            <VDivider class="my-2" />
            <div class="d-flex justify-space-between text-h6 mb-2">
              <span>Grand Total</span>
              <span class="text-primary">{{ formatRupiah(grandTotal) }}</span>
            </div>
            <div v-if="pph23Amount > 0" class="d-flex justify-space-between text-body-2 text-warning mb-1">
              <span>Potongan PPh 23 ({{ form.pph23Percent }}%)</span>
              <span>- {{ formatRupiah(pph23Amount) }}</span>
            </div>
            <div v-if="pph23Amount > 0" class="d-flex justify-space-between font-weight-semibold mb-4">
              <span>Net Kas Diterima</span>
              <span>{{ formatRupiah(netPayable) }}</span>
            </div>

            <VBtn
              block
              color="primary"
              class="mt-4"
              :loading="loadingSubmit"
              prepend-icon="tabler-device-floppy"
              @click="submitInvoice"
            >
              Simpan Draft Invoice
            </VBtn>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VSnackbar v-model="snackbar.show" :color="snackbar.color" timeout="3500">
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>
