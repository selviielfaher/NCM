<script setup>
import { useCrmStore } from '@/stores/crm'
import { useInventoryStore } from '@/stores/inventory'
import crmService from '@/services/crm.service'
import coreService from '@/services/core.service'
import { API_BASE_URL } from '@/utils/api'
import { formatCurrency, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'crm:quotation:create',
  },
})

const route = useRoute()
const router = useRouter()
const crmStore = useCrmStore()
const inventoryStore = useInventoryStore()

const formRef = ref()
const attachmentInputRef = ref()
const submitting = ref(false)
const uploadingAttachment = ref(false)
const editId = computed(() => (route.query.editId ? String(route.query.editId) : null))
const isEditMode = computed(() => Boolean(editId.value))
const snackbar = ref({ show: false, color: 'success', text: '' })

const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '')
const resolveFileUrl = url => (url && !url.startsWith('http') ? `${backendOrigin}${url}` : url)

const defaultValidUntil = () => {
  const d = new Date()
  d.setDate(d.getDate() + 90)
  return d.toISOString().slice(0, 10)
}

const form = ref({
  leadId: route.query.leadId ? String(route.query.leadId) : null,
  validUntil: defaultValidUntil(),
  subject: '',
  attentionTo: '',
  projectLocation: '',
  documentCity: 'Cibinong',
  discountAmount: 0,
  isTaxInclusive: false,
  taxPercent: 11,
  paymentTerms: '50% Down Payment,\n40% Material Onsite,\n10% Testing Commissioning',
  termsAndConditions: '',
  includeSolutionAttachment: false,
  solutionAttachmentUrl: null,
  solutionAttachmentName: '',
  items: [
    { itemId: null, itemType: 'product', sku: '', name: '', description: '', qty: 1, unit: 'unit', unitPrice: 0, discountPercent: 0 },
  ],
})

const leadOptions = computed(() =>
  crmStore.leads.map(l => ({
    title: `${l.leadNumber} — ${l.title} (${l.clientId?.companyName || '-'})`,
    value: l._id,
  })),
)

const catalogOptions = computed(() =>
  inventoryStore.items.map(item => ({
    title: `${item.sku} — ${item.name} (${formatCurrency(item.recommendedPrice)})`,
    value: item._id,
    raw: item,
  })),
)

const onSelectCatalogItem = (row, selectedId) => {
  row.itemId = selectedId || null
  if (!selectedId)
    return

  const found = inventoryStore.items.find(i => i._id === selectedId)
  if (!found)
    return

  row.itemType = found.itemType === 'service' ? 'service' : 'product'
  row.sku = found.sku || ''
  row.name = found.name
  row.description = [found.brand, found.model, found.description].filter(Boolean).join(' — ')
  row.unit = found.unit || 'unit'
  row.unitPrice = Number(found.recommendedPrice) || 0
}

const lineTotal = item => {
  const gross = (Number(item.qty) || 0) * (Number(item.unitPrice) || 0)
  return Math.round(gross * (1 - (Number(item.discountPercent) || 0) / 100))
}

const totalBarang = computed(() =>
  form.value.items.filter(i => i.itemType !== 'service').reduce((sum, i) => sum + lineTotal(i), 0),
)
const totalJasa = computed(() =>
  form.value.items.filter(i => i.itemType === 'service').reduce((sum, i) => sum + lineTotal(i), 0),
)
const subtotal = computed(() => form.value.items.reduce((sum, item) => sum + lineTotal(item), 0))
const taxableBase = computed(() => Math.max(0, subtotal.value - (Number(form.value.discountAmount) || 0)))

const taxAmount = computed(() => {
  const rate = Number(form.value.taxPercent) || 0
  if (rate <= 0)
    return 0
  if (form.value.isTaxInclusive)
    return Math.round(taxableBase.value - taxableBase.value / (1 + rate / 100))
  return Math.round((taxableBase.value * rate) / 100)
})

const grandTotal = computed(() =>
  form.value.isTaxInclusive ? taxableBase.value : taxableBase.value + taxAmount.value,
)

const addItem = () => {
  form.value.items.push({
    itemId: null,
    itemType: 'product',
    sku: '',
    name: '',
    description: '',
    qty: 1,
    unit: 'unit',
    unitPrice: 0,
    discountPercent: 0,
  })
}

const removeItem = idx => form.value.items.splice(idx, 1)

const handleAttachmentUpload = async event => {
  const file = event.target?.files?.[0]
  if (!file)
    return

  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    snackbar.value = { show: true, color: 'error', text: 'Lampiran harus berupa file PDF (.pdf)' }
    event.target.value = ''
    return
  }

  uploadingAttachment.value = true
  try {
    const res = await coreService.uploadFile(file, 'crm')
    form.value.solutionAttachmentUrl = res.data.url
    form.value.solutionAttachmentName = res.data.originalName || file.name
    form.value.includeSolutionAttachment = true
    snackbar.value = { show: true, color: 'success', text: 'File PDF lampiran berhasil diunggah' }
  } catch (err) {
    snackbar.value = { show: true, color: 'error', text: getErrorMessage(err, 'Gagal mengunggah file PDF lampiran') }
  } finally {
    uploadingAttachment.value = false
    event.target.value = ''
  }
}

const removeAttachment = () => {
  form.value.solutionAttachmentUrl = null
  form.value.solutionAttachmentName = ''
}

const buildPayload = () => ({
  leadId: form.value.leadId,
  validUntil: form.value.validUntil,
  subject: form.value.subject || '',
  attentionTo: form.value.attentionTo || '',
  projectLocation: form.value.projectLocation || '',
  documentCity: form.value.documentCity || 'Cibinong',
  discountAmount: Number(form.value.discountAmount) || 0,
  isTaxInclusive: Boolean(form.value.isTaxInclusive),
  taxPercent: form.value.taxPercent === '' || form.value.taxPercent === null ? 11 : Number(form.value.taxPercent),
  paymentTerms: form.value.paymentTerms || '',
  termsAndConditions: form.value.termsAndConditions || '',
  includeSolutionAttachment: Boolean(form.value.includeSolutionAttachment && form.value.solutionAttachmentUrl),
  solutionAttachmentUrl: form.value.includeSolutionAttachment ? (form.value.solutionAttachmentUrl || null) : null,
  solutionAttachmentName: form.value.includeSolutionAttachment ? (form.value.solutionAttachmentName || '') : '',
  items: form.value.items.map(i => ({
    itemId: i.itemId || null,
    itemType: i.itemType || 'product',
    sku: i.sku || '',
    name: i.name,
    description: i.description || '',
    qty: Number(i.qty) || 1,
    unit: i.unit || 'unit',
    unitPrice: Number(i.unitPrice) || 0,
    discountPercent: Number(i.discountPercent) || 0,
  })),
})

const submitForm = async () => {
  const { valid } = await formRef.value.validate()
  if (!valid)
    return

  if (form.value.includeSolutionAttachment && !form.value.solutionAttachmentUrl) {
    snackbar.value = { show: true, color: 'warning', text: 'Silakan unggah file PDF lampiran atau matikan toggle lampiran.' }
    return
  }

  submitting.value = true
  try {
    const payload = buildPayload()
    if (isEditMode.value) {
      const res = await crmService.updateQuotation(editId.value, payload)
      snackbar.value = { show: true, color: 'success', text: 'Draft quotation berhasil diperbarui' }
      router.push(`/crm/quotations/${res.data._id}`)
    } else {
      const res = await crmService.createQuotation(payload)
      snackbar.value = { show: true, color: 'success', text: 'Draft quotation berhasil dibuat' }
      router.push(`/crm/quotations/${res.data._id}`)
    }
  } catch (err) {
    snackbar.value = { show: true, color: 'error', text: getErrorMessage(err, 'Gagal menyimpan quotation') }
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  await Promise.allSettled([
    crmStore.fetchLeads({ limit: 100 }),
    inventoryStore.fetchItems({ limit: 100, isActive: true }),
  ])

  if (editId.value) {
    try {
      const q = await crmStore.fetchQuotationById(editId.value)
      form.value = {
        leadId: q.leadId?._id || q.leadId,
        validUntil: q.validUntil ? new Date(q.validUntil).toISOString().slice(0, 10) : defaultValidUntil(),
        subject: q.subject || '',
        attentionTo: q.attentionTo || '',
        projectLocation: q.projectLocation || '',
        documentCity: q.documentCity || 'Cibinong',
        discountAmount: q.discountAmount || 0,
        isTaxInclusive: Boolean(q.isTaxInclusive),
        taxPercent: q.taxPercent ?? 11,
        paymentTerms: q.paymentTerms || '',
        termsAndConditions: q.termsAndConditions || '',
        includeSolutionAttachment: Boolean(q.includeSolutionAttachment),
        solutionAttachmentUrl: q.solutionAttachmentUrl || null,
        solutionAttachmentName: q.solutionAttachmentName || '',
        items: (q.items || []).map(i => ({
          itemId: i.itemId?._id || i.itemId || null,
          itemType: i.itemType || 'product',
          sku: i.sku || i.itemId?.sku || '',
          name: i.name,
          description: i.description || '',
          qty: i.qty,
          unit: i.unit || 'unit',
          unitPrice: i.unitPrice,
          discountPercent: i.discountPercent || 0,
        })),
      }
    } catch (err) {
      snackbar.value = { show: true, color: 'error', text: getErrorMessage(err, 'Gagal memuat draft quotation') }
    }
  }
})
</script>

<template>
  <section>
    <div class="d-flex justify-space-between align-center mb-4">
      <VBtn
        variant="tonal"
        prepend-icon="tabler-arrow-left"
        to="/crm/quotations"
      >
        Kembali ke Daftar Quotation
      </VBtn>
    </div>

    <VForm
      ref="formRef"
      @submit.prevent="submitForm"
    >
      <VRow>
        <VCol
          cols="12"
          lg="9"
        >
          <!-- Surat Penawaran Utama -->
          <VCard
            :title="isEditMode ? 'Edit Draft Quotation' : 'Buat Draft Quotation Baru'"
            class="mb-5"
          >
            <VCardText>
              <VRow>
                <VCol
                  cols="12"
                  md="8"
                >
                  <AppSelect
                    v-model="form.leadId"
                    :items="leadOptions"
                    label="Pilih Lead / Prospek"
                    placeholder="Pilih lead"
                    :rules="[requiredValidator]"
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="4"
                >
                  <AppTextField
                    v-model="form.validUntil"
                    label="Berlaku Sampai"
                    type="date"
                    :rules="[requiredValidator]"
                  />
                </VCol>

                <VCol
                  cols="12"
                  md="6"
                >
                  <AppTextField
                    v-model="form.subject"
                    label="Perihal Surat"
                    placeholder="Contoh: Penawaran IoT Access QR Code Reader"
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="6"
                >
                  <AppTextField
                    v-model="form.attentionTo"
                    label="Ditujukan Kepada (Attn.)"
                    placeholder="Contoh: Bapak Henri (opsional, default PIC utama)"
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="6"
                >
                  <AppTextField
                    v-model="form.projectLocation"
                    label="Lokasi Pekerjaan"
                    placeholder="Contoh: Jakarta (opsional, default kota klien)"
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="6"
                >
                  <AppTextField
                    v-model="form.documentCity"
                    label="Kota Terbit Dokumen"
                    placeholder="Cibinong"
                  />
                </VCol>
              </VRow>

              <VDivider class="my-5" />

              <div class="d-flex justify-space-between align-center mb-3">
                <div>
                  <h6 class="text-h6">
                    Rincian Item Penawaran
                  </h6>
                  <span class="text-caption text-medium-emphasis">
                    Pilih dari Katalog Produk/Hardware untuk isi otomatis SKU &amp; harga rekomendasi, atau ketik manual.
                  </span>
                </div>
                <VBtn
                  size="small"
                  variant="tonal"
                  prepend-icon="tabler-plus"
                  @click="addItem"
                >
                  Tambah Item
                </VBtn>
              </div>

              <VCard
                v-for="(item, idx) in form.items"
                :key="idx"
                variant="outlined"
                class="mb-3 pa-3"
              >
                <VRow dense>
                  <VCol cols="12">
                    <AppAutocomplete
                      :model-value="item.itemId"
                      :items="catalogOptions"
                      label="Pilih dari Katalog Produk / Hardware (Opsional)"
                      placeholder="Ketik SKU atau nama perangkat untuk auto-isi harga rekomendasi..."
                      clearable
                      prepend-inner-icon="tabler-cpu"
                      @update:model-value="val => onSelectCatalogItem(item, val)"
                    />
                  </VCol>
                  <VCol
                    cols="12"
                    md="3"
                  >
                    <AppSelect
                      v-model="item.itemType"
                      :items="[
                        { title: 'Barang / Hardware', value: 'product' },
                        { title: 'Jasa / Instalasi', value: 'service' },
                      ]"
                      label="Kategori"
                    />
                  </VCol>
                  <VCol
                    cols="12"
                    md="3"
                  >
                    <AppTextField
                      v-model="item.sku"
                      label="Kode / SKU"
                      placeholder="NAM-30-WEB"
                    />
                  </VCol>
                  <VCol
                    cols="12"
                    md="6"
                  >
                    <AppTextField
                      v-model="item.name"
                      label="Nama Item"
                      placeholder="Contoh: NIRTARA IoT Access Server Management"
                      :rules="[requiredValidator]"
                    />
                  </VCol>
                  <VCol cols="12">
                    <AppTextarea
                      v-model="item.description"
                      label="Deskripsi / Spesifikasi Teknis (1 poin per baris)"
                      placeholder="1. Tower Server Intel Xeon&#10;2. Memory 16GB UDIMM, Storage 1TB SSD"
                      rows="3"
                      auto-grow
                    />
                  </VCol>
                  <VCol
                    cols="6"
                    md="2"
                  >
                    <AppTextField
                      v-model.number="item.qty"
                      label="Qty"
                      type="number"
                      min="1"
                    />
                  </VCol>
                  <VCol
                    cols="6"
                    md="2"
                  >
                    <AppTextField
                      v-model="item.unit"
                      label="Satuan"
                    />
                  </VCol>
                  <VCol
                    cols="6"
                    md="3"
                  >
                    <AppTextField
                      v-model.number="item.unitPrice"
                      label="Harga Satuan (Rp)"
                      type="number"
                      min="0"
                    />
                  </VCol>
                  <VCol
                    cols="6"
                    md="2"
                  >
                    <AppTextField
                      v-model.number="item.discountPercent"
                      label="Diskon (%)"
                      type="number"
                      min="0"
                      max="100"
                    />
                  </VCol>
                  <VCol
                    cols="12"
                    md="3"
                    class="d-flex align-end justify-space-between pb-1"
                  >
                    <div>
                      <div class="text-caption text-medium-emphasis">
                        Subtotal Item
                      </div>
                      <div class="font-weight-semibold">
                        {{ formatCurrency(lineTotal(item)) }}
                      </div>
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
                  </VCol>
                </VRow>
              </VCard>

              <VDivider class="my-5" />

              <VRow>
                <VCol
                  cols="12"
                  md="6"
                >
                  <AppTextarea
                    v-model="form.paymentTerms"
                    label="Cara Pembayaran (tampil di surat penawaran)"
                    placeholder="50% Down Payment,&#10;40% Material Onsite,&#10;10% Testing Commissioning"
                    rows="3"
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="6"
                >
                  <AppTextarea
                    v-model="form.termsAndConditions"
                    label="Catatan / Syarat Tambahan (Opsional)"
                    rows="3"
                  />
                </VCol>
              </VRow>
            </VCardText>
          </VCard>

          <!-- Optional Lampiran PDF: Gambaran Solusi -->
          <VCard>
            <VCardText>
              <div class="d-flex flex-wrap justify-space-between align-center gap-3">
                <div>
                  <h6 class="text-h6">
                    Lampiran Gambaran Solusi (PDF Opsional)
                  </h6>
                  <span class="text-caption text-medium-emphasis">
                    Unggah file PDF lampiran (maks. 10 MB). Saat download quotation, file ini akan digabungkan otomatis menjadi satu bundle PDF.
                  </span>
                </div>
                <VSwitch
                  v-model="form.includeSolutionAttachment"
                  color="success"
                  :label="form.includeSolutionAttachment ? 'Digunakan' : 'Tidak Digunakan'"
                  hide-details
                />
              </div>

              <template v-if="form.includeSolutionAttachment">
                <VDivider class="my-4" />

                <input
                  ref="attachmentInputRef"
                  type="file"
                  accept=".pdf,application/pdf"
                  class="d-none"
                  @change="handleAttachmentUpload"
                >

                <VCard
                  v-if="form.solutionAttachmentUrl"
                  variant="outlined"
                  class="pa-4 d-flex flex-wrap align-center justify-space-between gap-3"
                >
                  <div class="d-flex align-center gap-3">
                    <VAvatar
                      color="error"
                      variant="tonal"
                      rounded
                      size="44"
                    >
                      <VIcon
                        icon="tabler-file-type-pdf"
                        size="24"
                      />
                    </VAvatar>
                    <div>
                      <div class="font-weight-semibold">
                        {{ form.solutionAttachmentName || 'lampiran-gambaran-solusi.pdf' }}
                      </div>
                      <a
                        :href="resolveFileUrl(form.solutionAttachmentUrl)"
                        target="_blank"
                        class="text-caption text-primary text-decoration-none"
                      >
                        Lihat File Lampiran PDF ↗
                      </a>
                    </div>
                  </div>
                  <div class="d-flex gap-2">
                    <VBtn
                      size="small"
                      variant="tonal"
                      prepend-icon="tabler-refresh"
                      :loading="uploadingAttachment"
                      @click="attachmentInputRef.click()"
                    >
                      Ganti PDF
                    </VBtn>
                    <VBtn
                      size="small"
                      variant="text"
                      color="error"
                      prepend-icon="tabler-trash"
                      @click="removeAttachment"
                    >
                      Hapus
                    </VBtn>
                  </div>
                </VCard>

                <div
                  v-else
                  class="rounded border-dashed pa-6 text-center"
                >
                  <VIcon
                    icon="tabler-file-upload"
                    size="36"
                    color="primary"
                    class="mb-2"
                  />
                  <div class="text-body-2 mb-3">
                    Pilih file PDF lampiran (Gambaran Solusi, Visitor Flow, Ruang Lingkup, Spesifikasi Teknis, dll.)
                  </div>
                  <VBtn
                    variant="tonal"
                    color="primary"
                    prepend-icon="tabler-upload"
                    :loading="uploadingAttachment"
                    @click="attachmentInputRef.click()"
                  >
                    Unggah File PDF
                  </VBtn>
                  <div class="text-caption text-medium-emphasis mt-2">
                    Format: .pdf • Maksimal 10 MB
                  </div>
                </div>
              </template>
            </VCardText>
          </VCard>
        </VCol>

        <VCol
          cols="12"
          lg="3"
        >
          <VCard title="Ringkasan Harga">
            <VCardText class="d-flex flex-column gap-3">
              <AppTextField
                v-model.number="form.discountAmount"
                label="Diskon Tambahan (Rp)"
                type="number"
                min="0"
              />
              <AppTextField
                v-model.number="form.taxPercent"
                label="PPN (%)"
                type="number"
                min="0"
                max="100"
              />
              <VSwitch
                v-model="form.isTaxInclusive"
                label="Harga Sudah Termasuk PPN"
                color="primary"
                hide-details
              />

              <VDivider class="my-2" />

              <div class="d-flex justify-space-between text-body-2">
                <span>Total Barang:</span>
                <span>{{ formatCurrency(totalBarang) }}</span>
              </div>
              <div class="d-flex justify-space-between text-body-2">
                <span>Total Jasa:</span>
                <span>{{ formatCurrency(totalJasa) }}</span>
              </div>
              <div class="d-flex justify-space-between text-body-2">
                <span>Subtotal:</span>
                <strong>{{ formatCurrency(subtotal) }}</strong>
              </div>
              <div class="d-flex justify-space-between text-body-2">
                <span>Diskon:</span>
                <span>- {{ formatCurrency(form.discountAmount) }}</span>
              </div>
              <div class="d-flex justify-space-between text-body-2">
                <span>PPN ({{ form.taxPercent }}%):</span>
                <span>{{ formatCurrency(taxAmount) }}</span>
              </div>
              <VDivider />
              <div class="d-flex justify-space-between text-h6 text-primary">
                <span>Grand Total:</span>
                <span>{{ formatCurrency(grandTotal) }}</span>
              </div>

              <VChip
                :color="form.includeSolutionAttachment && form.solutionAttachmentUrl ? 'success' : 'secondary'"
                variant="tonal"
                size="small"
                class="justify-center mt-1"
              >
                <VIcon
                  :icon="form.includeSolutionAttachment && form.solutionAttachmentUrl ? 'tabler-paperclip' : 'tabler-file-text'"
                  size="16"
                  class="me-1"
                />
                {{ form.includeSolutionAttachment && form.solutionAttachmentUrl ? 'Bundle + Lampiran PDF' : 'Penawaran Saja' }}
              </VChip>

              <VBtn
                block
                type="submit"
                class="mt-2"
                :loading="submitting"
              >
                Simpan Draft Quotation
              </VBtn>
            </VCardText>
          </VCard>
        </VCol>
      </VRow>
    </VForm>

    <VSnackbar
      v-model="snackbar.show"
      :color="snackbar.color"
      location="top end"
    >
      {{ snackbar.text }}
    </VSnackbar>
  </section>
</template>
