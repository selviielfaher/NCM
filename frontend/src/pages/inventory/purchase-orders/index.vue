<script setup>
import { useAuthStore } from '@/stores/auth'
import { useInventoryStore } from '@/stores/inventory'
import { formatCurrency, formatDate, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'inventory:po:read',
  },
})

const authStore = useAuthStore()
const inventoryStore = useInventoryStore()

const search = ref('')
const selectedStatus = ref(null)
const page = ref(1)
const itemsPerPage = ref(20)
const snackbar = ref({ show: false, color: 'error', text: '' })

const canReadCost = computed(() => authStore.can('inventory:cost:read'))

const STATUS_OPTIONS = [
  { title: 'Draft', value: 'draft' },
  { title: 'Pending Approval', value: 'pending_approval' },
  { title: 'Approved', value: 'approved' },
  { title: 'Rejected', value: 'rejected' },
  { title: 'Partially Received', value: 'partially_received' },
  { title: 'Received', value: 'received' },
]

const headers = computed(() => {
  const cols = [
    { title: 'No. PO', key: 'poNumber', sortable: true },
    { title: 'Supplier', key: 'supplierId', sortable: false },
    { title: 'Gudang Tujuan', key: 'warehouseId', sortable: false },
    { title: 'Tanggal PO', key: 'orderDate', sortable: true },
    { title: 'Status', key: 'status', sortable: false },
  ]
  if (canReadCost.value)
    cols.push({ title: 'Grand Total', key: 'grandTotal', sortable: true })
  cols.push({ title: 'Aksi', key: 'actions', sortable: false, align: 'end' })
  return cols
})

const loadPos = async () => {
  try {
    await inventoryStore.fetchPurchaseOrders({
      page: page.value,
      limit: itemsPerPage.value,
      search: search.value || undefined,
      status: selectedStatus.value || undefined,
    })
  } catch (err) {
    snackbar.value = { show: true, color: 'error', text: getErrorMessage(err, 'Gagal memuat Purchase Order') }
  }
}

let timer
watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    page.value = 1
    loadPos()
  }, 400)
})

watch(selectedStatus, () => {
  page.value = 1
  loadPos()
})

onMounted(loadPos)
</script>

<template>
  <section>
    <VCard>
      <VCardText class="d-flex flex-wrap justify-space-between align-center gap-4">
        <div>
          <h4 class="text-h4">
            Purchase Orders (PO)
          </h4>
          <p class="text-body-2 text-medium-emphasis mb-0">
            Pengadaan perangkat &amp; material dari supplier dengan approval Director, cetak PDF, dan proses GRN.
          </p>
        </div>

        <VBtn
          v-if="authStore.can('inventory:po:create')"
          prepend-icon="tabler-plus"
          to="/inventory/purchase-orders/create"
        >
          Buat PO Baru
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
              placeholder="Cari nomor PO..."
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
              :items="STATUS_OPTIONS"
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
        :items="inventoryStore.purchaseOrders"
        :items-length="inventoryStore.purchaseOrdersMeta.total"
        :loading="inventoryStore.loading"
        class="text-no-wrap"
        @update:options="loadPos"
      >
        <template #item.poNumber="{ item }">
          <RouterLink
            :to="`/inventory/purchase-orders/${item._id}`"
            class="font-weight-medium text-primary"
          >
            {{ item.poNumber }}
          </RouterLink>
        </template>

        <template #item.supplierId="{ item }">
          <span>{{ item.supplierId?.name || '-' }}</span>
        </template>

        <template #item.warehouseId="{ item }">
          <span>{{ item.warehouseId?.code }} — {{ item.warehouseId?.name }}</span>
        </template>

        <template #item.orderDate="{ item }">
          <span>{{ formatDate(item.orderDate) }}</span>
        </template>

        <template #item.status="{ item }">
          <VChip
            size="small"
            color="primary"
            variant="tonal"
            class="text-uppercase"
          >
            {{ item.status }}
          </VChip>
        </template>

        <template
          v-if="canReadCost"
          #item.grandTotal="{ item }"
        >
          <span class="font-weight-medium">{{ formatCurrency(item.grandTotal) }}</span>
        </template>

        <template #item.actions="{ item }">
          <VBtn
            icon
            size="small"
            variant="text"
            :to="`/inventory/purchase-orders/${item._id}`"
          >
            <VIcon icon="tabler-eye" />
          </VBtn>
        </template>

        <template #no-data>
          <div class="py-8 text-center text-medium-emphasis">
            Belum ada Purchase Order.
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
