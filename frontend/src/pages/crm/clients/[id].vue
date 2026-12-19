<script setup>
import { useCrmStore } from '@/stores/crm'
import { formatDate, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'crm:client:read',
  },
})

const route = useRoute()
const crmStore = useCrmStore()
const snackbar = ref({ show: false, color: 'error', text: '' })

const client = computed(() => crmStore.selectedClient)

onMounted(async () => {
  try {
    await crmStore.fetchClientById(route.params.id)
  } catch (err) {
    snackbar.value = { show: true, color: 'error', text: getErrorMessage(err, 'Gagal memuat detail klien') }
  }
})
</script>

<template>
  <section>
    <div class="d-flex justify-space-between align-center mb-4">
      <VBtn
        variant="tonal"
        prepend-icon="tabler-arrow-left"
        to="/crm/clients"
      >
        Kembali ke Daftar Klien
      </VBtn>
    </div>

    <VProgressLinear
      v-if="crmStore.loading"
      indeterminate
      color="primary"
      class="mb-4"
    />

    <VRow v-if="client">
      <VCol
        cols="12"
        md="5"
      >
        <VCard>
          <VCardText>
            <VChip
              size="small"
              color="primary"
              variant="tonal"
              class="mb-2"
            >
              {{ client.code }}
            </VChip>
            <h4 class="text-h4 mb-1">
              {{ client.companyName }}
            </h4>
            <p class="text-body-2 text-medium-emphasis mb-4">
              {{ client.industry || '-' }} • {{ client.city || '-' }}
            </p>

            <VDivider class="mb-4" />

            <div class="d-flex flex-column gap-2 text-body-2">
              <div><strong>NPWP:</strong> {{ client.npwp || '-' }}</div>
              <div><strong>Telepon:</strong> {{ client.phone || '-' }}</div>
              <div><strong>Email:</strong> {{ client.email || '-' }}</div>
              <div><strong>Alamat Tagihan:</strong> {{ client.billingAddress || '-' }}</div>
              <div><strong>Alamat Site:</strong> {{ client.siteAddress || '-' }}</div>
              <div><strong>Sales Owner:</strong> {{ client.ownerId?.name || '-' }}</div>
              <div><strong>Terdaftar:</strong> {{ formatDate(client.createdAt) }}</div>
              <div v-if="client.notes">
                <strong>Catatan:</strong> {{ client.notes }}
              </div>
            </div>
          </VCardText>
        </VCard>
      </VCol>

      <VCol
        cols="12"
        md="7"
      >
        <VCard title="Daftar Kontak PIC">
          <VCardText>
            <VRow v-if="client.contacts?.length">
              <VCol
                v-for="(pic, idx) in client.contacts"
                :key="idx"
                cols="12"
                sm="6"
              >
                <VCard variant="outlined">
                  <VCardText>
                    <div class="d-flex justify-space-between align-center mb-1">
                      <span class="font-weight-semibold">{{ pic.name }}</span>
                      <VChip
                        v-if="pic.isPrimary"
                        size="x-small"
                        color="success"
                        variant="tonal"
                      >
                        Utama
                      </VChip>
                    </div>
                    <div class="text-caption text-medium-emphasis mb-2">
                      {{ pic.role || 'PIC' }}
                    </div>
                    <div class="text-body-2">
                      <VIcon
                        icon="tabler-phone"
                        size="16"
                        class="me-1"
                      />
                      {{ pic.phone || '-' }}
                    </div>
                    <div class="text-body-2">
                      <VIcon
                        icon="tabler-mail"
                        size="16"
                        class="me-1"
                      />
                      {{ pic.email || '-' }}
                    </div>
                  </VCardText>
                </VCard>
              </VCol>
            </VRow>
            <div
              v-else
              class="text-center py-6 text-medium-emphasis"
            >
              Belum ada kontak PIC terdaftar.
            </div>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VSnackbar
      v-model="snackbar.show"
      :color="snackbar.color"
      location="top end"
    >
      {{ snackbar.text }}
    </VSnackbar>
  </section>
</template>
