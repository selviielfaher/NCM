<script setup>
import coreService from '@/services/core.service'
import financeService from '@/services/finance.service'
import inventoryService from '@/services/inventory.service'
import projectService from '@/services/project.service'
import { formatRupiah } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'finance:bill:create',
  },
})

const router = useRouter()
const route = useRoute()
const suppliers = ref([])
const projects = ref([])
const purchaseOrders = ref([])
const loadingSubmit = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const defaultDueDate = () => {
  const d = new Date()
  d.setDate(d.getDate() + 14)
  return d.toISOString().slice(0, 10)
}

const form = reactive({
  billType: 'subcon_service',
  supplierId: null,
  projectId: null,
  purchaseOrderId: null,
  supplierInvoiceNumber: '',
  subconSpkNumber: '',
  billDate: new Date().toISOString().slice(0, 10),
  dueDate: defaultDueDate(),
  taxPercent: 0,
  pph23Percent: 2,
  attachmentUrl: '',
  notes: '',
  items: [{ description: '', qty: 1, unitCost: 0 }],
})

watch(() => form.billType, type => {
  if (type === 'subcon_service') {
    form.pph23Percent = 2
    form.purchaseOrderId = null
  } else {
    form.pph23Percent = 0
    form.subconSpkNumber = ''
  }
})

const loadMaster = async () => {
  const [supRes, projRes, poRes] = await Promise.all([
    inventoryService.getSuppliers({ limit: 100 }),
    projectService.getProjects({ limit: 100 }),
    inventoryService.getPurchaseOrders({ limit: 100 }),
  ])
  suppliers.value = supRes.data || []
  projects.value = projRes.data || []
  purchaseOrders.value = poRes.data || []

  // Auto-fill jika dibuka dari shortcut "Buat Bill Subkon" pada Task Proyek
  if (route.query.projectId || route.query.supplierId || route.query.spk) {
    form.billType = 'subcon_service'
    form.pph23Percent = 2
    if (route.query.projectId) form.projectId = String(route.query.projectId)
    if (route.query.supplierId) form.supplierId = String(route.query.supplierId)
    if (route.query.spk) form.subconSpkNumber = String(route.query.spk)
    if (route.query.title) {
      form.items = [{ description: String(route.query.title), qty: 1, unitCost: 0 }]
    }
  }
}

watch(() => form.purchaseOrderId, poId => {
  if (!poId) return
  const po = purchaseOrders.value.find(p => p._id === poId)
  if (!po) return
  if (po.supplierId?._id || po.supplierId) form.supplierId = po.supplierId._id || po.supplierId
  if (po.projectId?._id || po.projectId) form.projectId = po.projectId._id || po.projectId
  if (po.taxPercent !== undefined) form.taxPercent = Number(po.taxPercent)
  if (Array.isArray(po.items) && po.items.length) {
    form.items = po.items.map(it => ({
      description: it.itemId?.name || it.description || 'Barang PO',
      qty: Number(it.qtyOrdered || it.qty || 1),
      unitCost: Number(it.unitCost || 0),
    }))
  }
})

const addItem = () => form.items.push({ description: '', qty: 1, unitCost: 0 })
const removeItem = idx => {
  if (form.items.length > 1) form.items.splice(idx, 1)
}

const subtotal = computed(() => form.items.reduce((s, it) => s + (Number(it.qty || 0) * Number(it.unitCost || 0)), 0))
const taxAmount = computed(() => Math.round(subtotal.value * (Number(form.taxPercent || 0) / 100)))
const grandTotal = computed(() => subtotal.value + taxAmount.value)
const pph23Amount = computed(() => Math.round(subtotal.value * (Number(form.pph23Percent || 0) / 100)))
const netPayable = computed(() => Math.max(0, grandTotal.value - pph23Amount.value))

const uploadAttachment = async event => {
  const file = event?.target?.files?.[0]
  if (!file) return
  try {
    const res = await coreService.uploadFile(file, 'finance')
    form.attachmentUrl = res.data?.url || ''
    snackbar.color = 'success'
    snackbar.text = 'Lampiran BAST/Invoice vendor berhasil diunggah'
    snackbar.show = true
  } catch {
    snackbar.color = 'error'
    snackbar.text = 'Gagal mengunggah lampiran'
    snackbar.show = true
  }
}

const submitBill = async () => {
  if (!form.supplierId) {
    snackbar.color = 'error'
    snackbar.text = 'Vendor / Subkontraktor wajib dipilih'
    snackbar.show = true
    return
  }

  if (form.billType === 'subcon_service' && !form.projectId) {
    snackbar.color = 'error'
    snackbar.text = 'Proyek wajib dipilih untuk tagihan Jasa Subkontraktor agar masuk HPP Proyek'
    snackbar.show = true
    return
  }

  const validItems = form.items.filter(it => it.description.trim() && Number(it.qty) >= 1)
  if (!validItems.length) {
    snackbar.color = 'error'
    snackbar.text = 'Minimal 1 rincian biaya harus diisi'
    snackbar.show = true
    return
  }

  loadingSubmit.value = true
  try {
    await financeService.createVendorBill({
      billType: form.billType,
      supplierId: form.supplierId,
      projectId: form.projectId || null,
      purchaseOrderId: form.purchaseOrderId || null,
      supplierInvoiceNumber: form.supplierInvoiceNumber,
      subconSpkNumber: form.subconSpkNumber,
      billDate: form.billDate,
      dueDate: form.dueDate,
      items: validItems.map(it => ({
        description: it.description.trim(),
        qty: Number(it.qty),
        unitCost: Number(it.unitCost),
      })),
      taxPercent: Number(form.taxPercent || 0),
      pph23Percent: Number(form.pph23Percent || 0),
      attachmentUrl: form.attachmentUrl || null,
      notes: form.notes,
    })
    router.push('/finance/vendor-bills')
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal mencatat Vendor Bill'
    snackbar.show = true
  } finally {
    loadingSubmit.value = false
  }
}

onMounted(loadMaster)
</script>

<template>
  <div>
    <div class="d-flex align-center gap-2 mb-4">
      <VBtn icon variant="tonal" size="small" to="/finance/vendor-bills">
        <VIcon icon="tabler-arrow-left" />
      </VBtn>
      <h4 class="text-h4">Catat Tagihan Vendor / Subkontraktor</h4>
    </div>

    <VRow>
      <VCol cols="12" lg="8">
        <VCard class="mb-4">
          <VCardTitle>Detail Tagihan</VCardTitle>
          <VCardText>
            <VRow>
              <VCol cols="12" md="4">
                <AppSelect
                  v-model="form.billType"
                  label="Tipe Tagihan *"
                  :items="[
                    { title: 'Jasa Subkontraktor (Subcon)', value: 'subcon_service' },
                    { title: 'PO Pembelian Barang', value: 'po_goods' },
                    { title: 'Vendor Umum / Operasional', value: 'general_vendor' },
                  ]"
                />
              </VCol>

              <VCol cols="12" md="8">
                <AppAutocomplete
                  v-model="form.supplierId"
                  label="Vendor / Subkontraktor *"
                  :items="suppliers"
                  item-title="name"
                  item-value="_id"
                  placeholder="Pilih supplier/vendor..."
                />
              </VCol>

              <VCol v-if="form.billType === 'po_goods'" cols="12" md="6">
                <AppAutocomplete
                  v-model="form.purchaseOrderId"
                  label="Referensi Purchase Order (Opsional)"
                  :items="purchaseOrders"
                  item-title="poNumber"
                  item-value="_id"
                  clearable
                />
              </VCol>

              <VCol cols="12" md="6">
                <AppAutocomplete
                  v-model="form.projectId"
                  :label="form.billType === 'subcon_service' ? 'Proyek Terkait * (Masuk HPP Subkon)' : 'Proyek Terkait (Opsional)'"
                  :items="projects"
                  item-title="name"
                  item-value="_id"
                  clearable
                >
                  <template #item="{ props, item }">
                    <VListItem v-bind="props" :subtitle="item.raw.projectNumber" />
                  </template>
                </AppAutocomplete>
              </VCol>

              <VCol v-if="form.billType === 'subcon_service'" cols="12" md="6">
                <AppTextField
                  v-model="form.subconSpkNumber"
                  label="Nomor SPK Subkontraktor"
                  placeholder="Contoh: SPK-SUB-2026-001"
                />
              </VCol>

              <VCol cols="12" md="6">
                <AppTextField
                  v-model="form.supplierInvoiceNumber"
                  label="No. Invoice / Faktur Vendor"
                  placeholder="Nomor invoice dari vendor"
                />
              </VCol>

              <VCol cols="6" md="3">
                <AppTextField v-model="form.billDate" label="Tanggal Tagihan" type="date" />
              </VCol>

              <VCol cols="6" md="3">
                <AppTextField v-model="form.dueDate" label="Jatuh Tempo *" type="date" />
              </VCol>

              <VCol cols="12" md="6">
                <div class="text-caption text-medium-emphasis mb-1">Upload Lampiran Invoice / BAST Subkon</div>
                <input type="file" accept="image/*,.pdf" class="mb-2" @change="uploadAttachment">
                <AppTextField
                  v-model="form.attachmentUrl"
                  label="URL Lampiran (Otomatis terisi setelah upload)"
                  placeholder="https://..."
                />
              </VCol>
            </VRow>
          </VCardText>
        </VCard>

        <VCard>
          <VCardTitle class="d-flex align-center justify-space-between">
            <span>Rincian Item / Pekerjaan</span>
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
                  label="Deskripsi Pekerjaan / Barang *"
                  placeholder="Contoh: Jasa penarikan kabel FO 500m & terminasi"
                />
              </div>
              <div style="flex: 0 1 90px;">
                <AppTextField v-model.number="item.qty" label="Qty" type="number" min="1" />
              </div>
              <div style="flex: 1 1 160px;">
                <AppTextField v-model.number="item.unitCost" label="Biaya Satuan (Rp)" type="number" min="0" />
              </div>
              <div class="text-end font-weight-medium" style="min-width: 130px;">
                <div class="text-caption text-medium-emphasis">Subtotal</div>
                {{ formatRupiah((item.qty || 0) * (item.unitCost || 0)) }}
              </div>
              <VBtn v-if="form.items.length > 1" icon size="small" variant="text" color="error" @click="removeItem(idx)">
                <VIcon icon="tabler-trash" />
              </VBtn>
            </div>

            <AppTextarea v-model="form.notes" label="Catatan Tambahan" rows="2" class="mt-3" />
          </VCardText>
        </VCard>
      </VCol>

      <VCol cols="12" lg="4">
        <VCard>
          <VCardTitle>Ringkasan Hutang & Pajak</VCardTitle>
          <VCardText>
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
              <span class="text-medium-emphasis">PPN ({{ form.taxPercent }}%)</span>
              <span>{{ formatRupiah(taxAmount) }}</span>
            </div>
            <div class="d-flex justify-space-between mb-2">
              <span class="text-medium-emphasis">Grand Total</span>
              <span class="font-weight-semibold">{{ formatRupiah(grandTotal) }}</span>
            </div>
            <div v-if="pph23Amount > 0" class="d-flex justify-space-between text-warning mb-2">
              <span>Potongan PPh 23 ({{ form.pph23Percent }}%)</span>
              <span>- {{ formatRupiah(pph23Amount) }}</span>
            </div>
            <VDivider class="my-2" />
            <div class="d-flex justify-space-between text-h6 mb-4">
              <span>Net Dibayar ke Vendor</span>
              <span class="text-primary">{{ formatRupiah(netPayable) }}</span>
            </div>

            <VBtn block color="primary" :loading="loadingSubmit" prepend-icon="tabler-device-floppy" @click="submitBill">
              Simpan Draft Tagihan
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
