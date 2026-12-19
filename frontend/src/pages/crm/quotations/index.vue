<script setup>
import { useAuthStore } from '@/stores/auth'
import { useCrmStore } from '@/stores/crm'
import { formatCurrency, formatDate, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'crm:quotation:read',
  },
})

const authStore = useAuthStore()
const crmStore = useCrmStore()

const search = ref('')
const selectedStatus = ref(null)
const page = ref(1)
const itemsPerPage = ref(20)
const snackbar = ref({ show: false, color: 'error', text: '' })

const statusOptions = [
  { title: 'Draft', value: 'draft' },
  { title: 'Menunggu Approval', value: 'pending_approval' },
  { title: 'Disetujui (Approved)', value: 'approved' },
  { title: 'Ditolak (Rejected)', value: 'rejected' },
  { title: 'Dikirim (Sent)', value: 'sent' },
  { title: 'Diterima Klien (Accepted)', value: 'accepted' },
  { title: 'Kedaluwarsa (Expired)', value: 'expired' },
]

const statusColor = status => {
  const map = {
    draft: 'secondary',
    pending_approval: 'warning',
    approved: 'info',
    rejected: 'error',
    sent: 'primary',
    accepted: 'success',
    expired: 'error',
    superseded: 'default',
  }
  return map[status] || 'default'
}

const headers = [
  { title: 'No. Quotation', key: 'quotationNumber', sortable: true },
  { title: 'Klien & Lead', key: 'clientId', sortable: false },
  { title: 'Grand Total', key: 'grandTotal', sortable: true },
  { title: 'Berlaku s/d', key: 'validUntil', sortable: true },
  { title: 'Status', key: 'status', sortable: false },
  { title: 'Sales', key: 'ownerId', sortable: false },
  { title: 'Aksi', key: 'actions', sortable: false, align: 'end' },
]

const loadQuotations = async () => {
  try {
    await crmStore.fetchQuotations({
      page: page.value,
      limit: itemsPerPage.value,
      search: search.value || undefined,
      status: selectedStatus.value || undefined,
    })
  } catch (err) {
    snackbar.value = { show: true, color: 'error', text: getErrorMessage(err, 'Gagal memuat daftar quotation') }
  }
}

let searchTimer
watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    loadQuotations()
  }, 400)
})

watch(selectedStatus, () => {
  page.value = 1
  loadQuotations()
})

const onTableOptionsUpdate = options => {
  page.value = options.page
  itemsPerPage.value = options.itemsPerPage
  loadQuotations()
}

onMounted(loadQuotations)
</script>

<template>
  <section>
    <VCard>
      <VCardText class="d-flex flex-wrap justify-space-between align-center gap-4">
        <div>
          <h4 class="text-h4">
            Penawaran Harga (Quotations)
          </h4>
          <p class="text-body-2 mb-0 text-medium-emphasis">
            Kelola penawaran resmi, approval Director, multi-revisi, dan export PDF.
          </p>
        </div>

        <VBtn
          v-if="authStore.can('crm:quotation:create')"
          prepend-icon="tabler-plus"
          to="/crm/quotations/create"
        >
          Buat Quotation
        </VBtn>
      </VCardText>

      <VDivider />

      <VCardText>
        <VRow>
          <VCol
            cols="12"
            md="5"
          >
            <AppTextField
              v-model="search"
              placeholder="Cari nomor quotation..."
              prepend-inner-icon="tabler-search"
              clearable
            />
          </VCol>
          <VCol
            cols="12"
            md="4"
          >
            <AppSelect
              v-model="selectedStatus"
              :items="statusOptions"
              placeholder="Filter Status"
              clearable
            />
          </VCol>
        </VRow>
      </VCardText>

      <VDataTableServer
        v-model:items-per-page="itemsPerPage"
        v-model:page="page"
        :headers="headers"
        :items="crmStore.quotations"
        :items-length="crmStore.quotationsMeta.total"
        :loading="crmStore.loading"
        class="text-no-wrap"
        @update:options="onTableOptionsUpdate"
      >
        <template #item.quotationNumber="{ item }">
          <RouterLink
            :to="`/crm/quotations/${item._id}`"
            class="font-weight-medium text-primary"
          >
            {{ item.quotationNumber }}
          </RouterLink>
        </template>

        <template #item.clientId="{ item }">
          <div>
            <div class="font-weight-medium">
              {{ item.clientId?.companyName || '-' }}
            </div>
            <div class="text-caption text-medium-emphasis">
              {{ item.leadId?.title || '-' }}
            </div>
          </div>
        </template>

        <template #item.grandTotal="{ item }">
          <span class="font-weight-medium">{{ formatCurrency(item.grandTotal) }}</span>
        </template>

        <template #item.validUntil="{ item }">
          <span>{{ formatDate(item.validUntil) }}</span>
        </template>

        <template #item.status="{ item }">
          <VChip
            size="small"
            :color="statusColor(item.status)"
            variant="tonal"
            class="text-uppercase"
          >
            {{ item.status }}
          </VChip>
        </template>

        <template #item.ownerId="{ item }">
          <span>{{ item.ownerId?.name || '-' }}</span>
        </template>

        <template #item.actions="{ item }">
          <VBtn
            icon
            size="small"
            variant="text"
            :to="`/crm/quotations/${item._id}`"
          >
            <VIcon icon="tabler-eye" />
          </VBtn>
        </template>

        <template #no-data>
          <div class="py-8 text-center text-medium-emphasis">
            Belum ada data quotation.
          </div>
        </template>
      </VDataTableServer>
    </VCard>

    <VSnackbar
      v-model="snackbar.show"
      :color="snackbar.color"
      location="top end"
    >
      {{ snackbar.text }}
    </VSnackbar>
  </section>
</template>
