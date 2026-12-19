<script setup>
import { useAuthStore } from '@/stores/auth'
import { useCrmStore } from '@/stores/crm'
import crmService from '@/services/crm.service'
import coreService from '@/services/core.service'
import { API_BASE_URL } from '@/utils/api'
import { formatCurrency, formatDate, formatDateTime, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'crm:quotation:read',
  },
})

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const crmStore = useCrmStore()

const submitting = ref(false)
const snackbar = ref({ show: false, color: 'success', text: '' })

const rejectDialog = ref(false)
const rejectNote = ref('')

const reviseDialog = ref(false)
const revisionReason = ref('')

const acceptDialog = ref(false)
const acceptForm = ref({ clientPoNumber: '', clientPoUrl: '' })
const uploadingPo = ref(false)

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '')
const resolveFileUrl = url => (url && !url.startsWith('http') ? `${backendOrigin}${url}` : url)

const quotation = computed(() => crmStore.selectedQuotation)

const canExportPdf = computed(() =>
  ['approved', 'sent', 'accepted'].includes(quotation.value?.status) && authStore.can('crm:quotation:export'),
)

const canRevise = computed(() =>
  ['rejected', 'sent', 'approved', 'expired'].includes(quotation.value?.status) && authStore.can('crm:quotation:create'),
)

const loadDetail = async () => {
  try {
    await crmStore.fetchQuotationById(route.params.id)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat detail quotation'), 'error')
  }
}

watch(() => route.params.id, loadDetail)

const handleSubmitApproval = async () => {
  submitting.value = true
  try {
    await crmService.submitQuotation(route.params.id)
    showToast('Quotation berhasil diajukan ke Director')
    await loadDetail()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengajukan approval'), 'error')
  } finally {
    submitting.value = false
  }
}

const handleApprove = async () => {
  submitting.value = true
  try {
    await crmService.approveQuotation(route.params.id, { note: 'Disetujui' })
    showToast('Quotation berhasil disetujui')
    await loadDetail()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyetujui quotation'), 'error')
  } finally {
    submitting.value = false
  }
}

const handleReject = async () => {
  if (!rejectNote.value.trim()) {
    showToast('Alasan penolakan wajib diisi', 'error')
    return
  }
  submitting.value = true
  try {
    await crmService.rejectQuotation(route.params.id, { note: rejectNote.value })
    rejectDialog.value = false
    rejectNote.value = ''
    showToast('Quotation ditolak')
    await loadDetail()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menolak quotation'), 'error')
  } finally {
    submitting.value = false
  }
}

const handleRevise = async () => {
  if (!revisionReason.value.trim()) {
    showToast('Alasan revisi wajib diisi', 'error')
    return
  }
  submitting.value = true
  try {
    const res = await crmService.reviseQuotation(route.params.id, { revisionReason: revisionReason.value })
    reviseDialog.value = false
    revisionReason.value = ''
    showToast(`Revisi baru ${res.data.quotationNumber} berhasil dibuat`)
    router.push(`/crm/quotations/${res.data._id}`)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal membuat revisi'), 'error')
  } finally {
    submitting.value = false
  }
}

const handleMarkSent = async () => {
  submitting.value = true
  try {
    await crmService.updateQuotationStatus(route.params.id, { status: 'sent' })
    showToast('Quotation ditandai telah dikirim ke klien')
    await loadDetail()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memperbarui status'), 'error')
  } finally {
    submitting.value = false
  }
}

const handlePoFileUpload = async event => {
  const file = event.target?.files?.[0]
  if (!file)
    return
  uploadingPo.value = true
  try {
    const res = await coreService.uploadFile(file, 'crm')
    acceptForm.value.clientPoUrl = res.data.url
    showToast('File PO/SPK berhasil diunggah')
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengunggah file PO/SPK'), 'error')
  } finally {
    uploadingPo.value = false
  }
}

const handleMarkAccepted = async () => {
  submitting.value = true
  try {
    await crmService.updateQuotationStatus(route.params.id, {
      status: 'accepted',
      clientPoNumber: acceptForm.value.clientPoNumber,
      clientPoUrl: acceptForm.value.clientPoUrl || null,
    })
    acceptDialog.value = false
    showToast('Quotation ditandai Diterima (Accepted)')
    await loadDetail()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menandai accepted'), 'error')
  } finally {
    submitting.value = false
  }
}

const hasSolutionAttachment = computed(() => Boolean(quotation.value?.solutionAttachmentUrl))

const handleDownloadPdf = async includeSolution => {
  try {
    const params = includeSolution !== undefined ? { includeSolution } : {}
    const res = await crmService.downloadQuotationPdf(route.params.id, params)
    const blob = new Blob([res.data], { type: 'application/pdf' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    const suffix = includeSolution === false ? '-penawaran-saja' : ''
    link.download = `${quotation.value.quotationNumber.replace(/\//g, '-')}${suffix}.pdf`
    link.click()
    window.URL.revokeObjectURL(url)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengunduh PDF quotation'), 'error')
  }
}

onMounted(loadDetail)
</script>

<template>
  <section>
    <div class="d-flex flex-wrap justify-space-between align-center gap-3 mb-4">
      <VBtn
        variant="tonal"
        prepend-icon="tabler-arrow-left"
        to="/crm/quotations"
      >
        Kembali ke Daftar Quotation
      </VBtn>

      <div
        v-if="quotation"
        class="d-flex flex-wrap gap-2"
      >
        <VBtn
          v-if="quotation.status === 'draft' && authStore.can('crm:quotation:update')"
          variant="tonal"
          prepend-icon="tabler-edit"
          :to="`/crm/quotations/create?editId=${quotation._id}`"
        >
          Edit Draft
        </VBtn>

        <VBtn
          v-if="quotation.status === 'draft' && authStore.can('crm:quotation:update')"
          color="warning"
          prepend-icon="tabler-send"
          :loading="submitting"
          @click="handleSubmitApproval"
        >
          Ajukan Approval
        </VBtn>

        <VBtn
          v-if="quotation.status === 'pending_approval' && authStore.can('crm:quotation:approve')"
          color="success"
          prepend-icon="tabler-check"
          :loading="submitting"
          @click="handleApprove"
        >
          Approve
        </VBtn>

        <VBtn
          v-if="quotation.status === 'pending_approval' && authStore.can('crm:quotation:approve')"
          color="error"
          variant="tonal"
          prepend-icon="tabler-x"
          @click="rejectDialog = true"
        >
          Reject
        </VBtn>

        <VBtn
          v-if="quotation.status === 'approved' && authStore.can('crm:quotation:update')"
          color="primary"
          variant="tonal"
          prepend-icon="tabler-mail-forward"
          :loading="submitting"
          @click="handleMarkSent"
        >
          Tandai Sent
        </VBtn>

        <VBtn
          v-if="['approved', 'sent'].includes(quotation.status) && authStore.can('crm:quotation:update')"
          color="success"
          prepend-icon="tabler-rosette-discount-check"
          @click="acceptDialog = true"
        >
          Tandai Accepted + PO
        </VBtn>

        <VBtn
          v-if="canRevise"
          variant="tonal"
          prepend-icon="tabler-copy"
          @click="reviseDialog = true"
        >
          Buat Revisi
        </VBtn>

        <VMenu v-if="canExportPdf && hasSolutionAttachment">
          <template #activator="{ props }">
            <VBtn
              v-bind="props"
              color="secondary"
              prepend-icon="tabler-file-type-pdf"
              append-icon="tabler-chevron-down"
            >
              Download PDF
            </VBtn>
          </template>
          <VList density="compact">
            <VListItem
              prepend-icon="tabler-paperclip"
              title="Dengan Lampiran Gambaran Solusi"
              @click="handleDownloadPdf(true)"
            />
            <VListItem
              prepend-icon="tabler-file-text"
              title="Tanpa Lampiran (Penawaran Saja)"
              @click="handleDownloadPdf(false)"
            />
          </VList>
        </VMenu>

        <VBtn
          v-else-if="canExportPdf"
          color="secondary"
          prepend-icon="tabler-file-type-pdf"
          @click="handleDownloadPdf(false)"
        >
          Download PDF
        </VBtn>
      </div>
    </div>

    <VProgressLinear
      v-if="crmStore.loading"
      indeterminate
      color="primary"
      class="mb-4"
    />

    <VRow v-if="quotation">
      <VCol
        cols="12"
        lg="8"
      >
        <VCard>
          <VCardText>
            <div class="d-flex justify-space-between align-start flex-wrap gap-3 mb-4">
              <div>
                <h4 class="text-h4">
                  {{ quotation.quotationNumber }}
                </h4>
                <div class="text-body-2 text-medium-emphasis">
                  Klien: <strong>{{ quotation.clientId?.companyName || '-' }}</strong>
                  <span v-if="quotation.attentionTo"> (attn.: {{ quotation.attentionTo }})</span>
                  • Lead: {{ quotation.leadId?.title || '-' }}
                </div>
                <div
                  v-if="quotation.subject"
                  class="text-body-2 font-italic mt-1"
                >
                  Perihal: <strong>{{ quotation.subject }}</strong>
                </div>
              </div>
              <VChip
                color="primary"
                class="text-uppercase"
              >
                {{ quotation.status }}
              </VChip>
            </div>

            <VAlert
              v-if="quotation.status === 'rejected' && quotation.approval?.note"
              type="error"
              variant="tonal"
              class="mb-4"
            >
              <strong>Alasan Penolakan Director:</strong> {{ quotation.approval.note }}
            </VAlert>

            <VAlert
              v-if="quotation.revisionReason"
              type="info"
              variant="tonal"
              class="mb-4"
            >
              <strong>Alasan Revisi (R{{ quotation.revisionNumber }}):</strong> {{ quotation.revisionReason }}
            </VAlert>

            <VTable class="mb-4">
              <thead>
                <tr>
                  <th>Item</th>
                  <th class="text-end">
                    Qty
                  </th>
                  <th class="text-end">
                    Harga Satuan
                  </th>
                  <th class="text-end">
                    Diskon
                  </th>
                  <th class="text-end">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="item in quotation.items"
                  :key="item._id"
                >
                  <td>
                    <div
                      v-if="item.sku || item.itemId?.sku"
                      class="text-caption text-medium-emphasis"
                    >
                      {{ item.sku || item.itemId?.sku }}
                    </div>
                    <div class="font-weight-medium">
                      {{ item.name }}
                    </div>
                    <div
                      v-if="item.description"
                      class="text-caption text-medium-emphasis"
                      style="white-space: pre-line;"
                    >
                      {{ item.description }}
                    </div>
                  </td>
                  <td class="text-end">
                    {{ item.qty }} {{ item.unit }}
                  </td>
                  <td class="text-end">
                    {{ formatCurrency(item.unitPrice) }}
                  </td>
                  <td class="text-end">
                    {{ item.discountPercent }}%
                  </td>
                  <td class="text-end font-weight-medium">
                    {{ formatCurrency(item.lineTotal) }}
                  </td>
                </tr>
              </tbody>
            </VTable>

            <div class="d-flex justify-end">
              <div style="min-width: 280px;">
                <div class="d-flex justify-space-between mb-1">
                  <span>Subtotal:</span>
                  <span>{{ formatCurrency(quotation.subtotal) }}</span>
                </div>
                <div class="d-flex justify-space-between mb-1">
                  <span>Diskon:</span>
                  <span>- {{ formatCurrency(quotation.discountAmount) }}</span>
                </div>
                <div class="d-flex justify-space-between mb-2">
                  <span>PPN {{ quotation.taxPercent }}% {{ quotation.isTaxInclusive ? '(Include)' : '' }}:</span>
                  <span>{{ formatCurrency(quotation.taxAmount) }}</span>
                </div>
                <VDivider class="mb-2" />
                <div class="d-flex justify-space-between text-h6 text-primary">
                  <span>Grand Total:</span>
                  <span>{{ formatCurrency(quotation.grandTotal) }}</span>
                </div>
              </div>
            </div>

            <div
              v-if="quotation.paymentTerms"
              class="mt-6"
            >
              <h6 class="text-h6 mb-1">
                Cara Pembayaran
              </h6>
              <p
                class="text-body-2 text-medium-emphasis"
                style="white-space: pre-line;"
              >
                {{ quotation.paymentTerms }}
              </p>
            </div>

            <div
              v-if="quotation.termsAndConditions"
              class="mt-4"
            >
              <h6 class="text-h6 mb-1">
                Syarat &amp; Ketentuan
              </h6>
              <p
                class="text-body-2 text-medium-emphasis"
                style="white-space: pre-line;"
              >
                {{ quotation.termsAndConditions }}
              </p>
            </div>

            <VDivider class="my-5" />
            <div class="d-flex flex-wrap align-center justify-space-between gap-2">
              <div class="d-flex align-center gap-2">
                <VIcon
                  :icon="quotation.includeSolutionAttachment && hasSolutionAttachment ? 'tabler-paperclip' : 'tabler-file-text'"
                  :color="quotation.includeSolutionAttachment && hasSolutionAttachment ? 'success' : 'secondary'"
                />
                <span class="text-body-2">
                  Lampiran Gambaran Solusi (PDF):
                  <strong>{{ quotation.includeSolutionAttachment && hasSolutionAttachment ? 'Aktif / Di-bundle' : 'Tidak Digunakan' }}</strong>
                </span>
              </div>
              <a
                v-if="hasSolutionAttachment"
                :href="resolveFileUrl(quotation.solutionAttachmentUrl)"
                target="_blank"
                class="text-caption text-primary text-decoration-none"
              >
                {{ quotation.solutionAttachmentName || 'Lihat Lampiran PDF' }} ↗
              </a>
            </div>
          </VCardText>
        </VCard>
      </VCol>

      <VCol
        cols="12"
        lg="4"
      >
        <VCard
          title="Informasi &amp; Bukti PO"
          class="mb-4"
        >
          <VCardText class="d-flex flex-column gap-2 text-body-2">
            <div><strong>Tanggal Terbit:</strong> {{ formatDate(quotation.issueDate) }}</div>
            <div><strong>Berlaku Sampai:</strong> {{ formatDate(quotation.validUntil) }}</div>
            <div><strong>Sales PIC:</strong> {{ quotation.ownerId?.name || '-' }}</div>
            <div v-if="quotation.approval?.reviewedBy">
              <strong>Reviewed Oleh:</strong> {{ quotation.approval.reviewedBy.name }} ({{ formatDateTime(quotation.approval.reviewedAt) }})
            </div>
            <div v-if="quotation.sentAt">
              <strong>Dikirim Pada:</strong> {{ formatDateTime(quotation.sentAt) }}
            </div>
            <div v-if="quotation.acceptedAt">
              <strong>Diterima Pada:</strong> {{ formatDateTime(quotation.acceptedAt) }}
            </div>
            <div v-if="quotation.clientPoNumber">
              <strong>No. PO / SPK Klien:</strong> {{ quotation.clientPoNumber }}
            </div>
            <div v-if="quotation.clientPoUrl">
              <a
                :href="resolveFileUrl(quotation.clientPoUrl)"
                target="_blank"
                class="text-primary"
              >Lihat File Scan PO / SPK ↗</a>
            </div>
          </VCardText>
        </VCard>

        <VCard title="Riwayat Revisi">
          <VList density="compact">
            <VListItem
              v-for="rev in quotation.revisions || []"
              :key="rev._id"
              :to="`/crm/quotations/${rev._id}`"
              :active="rev._id === quotation._id"
            >
              <VListItemTitle>{{ rev.quotationNumber }}</VListItemTitle>
              <VListItemSubtitle>
                {{ formatCurrency(rev.grandTotal) }} • {{ rev.status }}
              </VListItemSubtitle>
            </VListItem>
          </VList>
        </VCard>
      </VCol>
    </VRow>

    <!-- Dialog Reject -->
    <VDialog
      v-model="rejectDialog"
      max-width="460"
    >
      <VCard title="Tolak Quotation">
        <VCardText>
          <AppTextarea
            v-model="rejectNote"
            label="Alasan Penolakan (Wajib)"
            rows="3"
          />
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="rejectDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            color="error"
            :loading="submitting"
            @click="handleReject"
          >
            Tolak Quotation
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Buat Revisi -->
    <VDialog
      v-model="reviseDialog"
      max-width="480"
    >
      <VCard title="Buat Revisi Quotation Baru">
        <VCardText>
          <p class="text-body-2 mb-3">
            Revisi baru akan dibuat dengan nomor <code>-R{{ (quotation?.revisionNumber || 0) + 1 }}</code> berstatus <strong>draft</strong> dan wajib approval ulang Director.
          </p>
          <AppTextarea
            v-model="revisionReason"
            label="Alasan Revisi (Wajib)"
            placeholder="Contoh: Penyesuaian harga diskon setelah negosiasi dengan klien"
            rows="3"
          />
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="reviseDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            :loading="submitting"
            @click="handleRevise"
          >
            Buat Revisi
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Accepted + PO/SPK -->
    <VDialog
      v-model="acceptDialog"
      max-width="500"
    >
      <VCard title="Tandai Quotation Diterima (Accepted)">
        <VCardText class="d-flex flex-column gap-4">
          <AppTextField
            v-model="acceptForm.clientPoNumber"
            label="Nomor PO / SPK Klien"
            placeholder="Contoh: PO/CLIENT/2026/088"
          />
          <div>
            <label class="text-body-2 d-block mb-1">Upload Scan PO / SPK (Opsional)</label>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              @change="handlePoFileUpload"
            >
            <div
              v-if="uploadingPo"
              class="text-caption text-primary mt-1"
            >
              Mengunggah file...
            </div>
            <div
              v-if="acceptForm.clientPoUrl"
              class="text-caption text-success mt-1"
            >
              File terunggah: {{ acceptForm.clientPoUrl }}
            </div>
          </div>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="acceptDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            color="success"
            :loading="submitting"
            @click="handleMarkAccepted"
          >
            Simpan Accepted
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar
      v-model="snackbar.show"
      :color="snackbar.color"
      location="top end"
    >
      {{ snackbar.text }}
    </VSnackbar>
  </section>
</template>
