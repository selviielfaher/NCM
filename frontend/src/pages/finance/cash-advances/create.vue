<script setup>
import financeService from '@/services/finance.service'
import projectService from '@/services/project.service'
import { formatRupiah } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'finance:cash_advance:create',
  },
})

const router = useRouter()
const projects = ref([])
const loadingSubmit = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const form = reactive({
  projectId: null,
  purpose: '',
  requestedAmount: 0,
})

const requiresDirector = computed(() => Number(form.requestedAmount || 0) > 5000000)

const submit = async () => {
  if (!form.projectId || !form.purpose.trim() || Number(form.requestedAmount) <= 0) {
    snackbar.color = 'error'
    snackbar.text = 'Proyek, keperluan, dan nominal pengajuan wajib diisi'
    snackbar.show = true
    return
  }

  loadingSubmit.value = true
  try {
    await financeService.createCashAdvance({
      projectId: form.projectId,
      purpose: form.purpose.trim(),
      requestedAmount: Number(form.requestedAmount),
    })
    router.push('/finance/cash-advances')
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal mengajukan kasbon'
    snackbar.show = true
  } finally {
    loadingSubmit.value = false
  }
}

onMounted(async () => {
  const res = await projectService.getProjects({ limit: 100 })
  projects.value = res.data || []
})
</script>

<template>
  <div>
    <div class="d-flex align-center gap-2 mb-4">
      <VBtn icon variant="tonal" size="small" to="/finance/cash-advances">
        <VIcon icon="tabler-arrow-left" />
      </VBtn>
      <h4 class="text-h4">Ajukan Kasbon Operasional Proyek</h4>
    </div>

    <VRow>
      <VCol cols="12" md="7">
        <VCard>
          <VCardText>
            <AppAutocomplete
              v-model="form.projectId"
              label="Proyek *"
              :items="projects"
              item-title="name"
              item-value="_id"
              placeholder="Pilih proyek..."
              class="mb-4"
            >
              <template #item="{ props, item }">
                <VListItem v-bind="props" :subtitle="item.raw.projectNumber" />
              </template>
            </AppAutocomplete>

            <AppTextField
              v-model.number="form.requestedAmount"
              label="Nominal Pengajuan (Rp) *"
              type="number"
              min="1"
              class="mb-4"
            />

            <VAlert
              :type="requiresDirector ? 'warning' : 'info'"
              variant="tonal"
              density="compact"
              class="mb-4"
            >
              <template v-if="requiresDirector">
                Nominal <strong>{{ formatRupiah(form.requestedAmount) }}</strong> melebihi Rp 5.000.000 —
                memerlukan persetujuan berjenjang: <strong>PM → Finance → Direktur</strong>.
              </template>
              <template v-else>
                Alur persetujuan standar: <strong>Project Manager (PM) → Finance</strong>.
              </template>
            </VAlert>

            <AppTextarea
              v-model="form.purpose"
              label="Keperluan / Rincian Penggunaan Dana *"
              placeholder="Contoh: Biaya transportasi, tol, dan penginapan tim instalasi selama 4 hari di site Surabaya"
              rows="4"
              class="mb-4"
            />

            <VBtn
              color="primary"
              block
              size="large"
              :loading="loadingSubmit"
              prepend-icon="tabler-send"
              @click="submit"
            >
              Kirim Pengajuan Kasbon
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
