<script setup>
import financeService from '@/services/finance.service'
import { useFinanceStore } from '@/stores/finance'

definePage({
  meta: {
    permission: 'finance:commission:config',
  },
})

const financeStore = useFinanceStore()
const savingRole = ref('')
const snackbar = reactive({ show: false, text: '', color: 'success' })

const configs = reactive({
  sales: { roleType: 'sales', ratePercent: 10, minMarginPercent: 15, isActive: true, notes: '' },
  director: { roleType: 'director', ratePercent: 5, minMarginPercent: 10, isActive: true, notes: '' },
})

const loadConfigs = async () => {
  const list = await financeStore.fetchCommissionConfigs()
  for (const cfg of list) {
    if (configs[cfg.roleType]) {
      configs[cfg.roleType].ratePercent = cfg.ratePercent
      configs[cfg.roleType].minMarginPercent = cfg.minMarginPercent
      configs[cfg.roleType].isActive = cfg.isActive
      configs[cfg.roleType].notes = cfg.notes || ''
    }
  }
}

const saveConfig = async roleType => {
  savingRole.value = roleType
  try {
    await financeService.updateCommissionConfig({
      roleType,
      ratePercent: Number(configs[roleType].ratePercent),
      minMarginPercent: Number(configs[roleType].minMarginPercent),
      isActive: Boolean(configs[roleType].isActive),
      notes: configs[roleType].notes,
    })
    snackbar.color = 'success'
    snackbar.text = `Konfigurasi komisi ${roleType === 'director' ? 'Direktur' : 'Sales'} berhasil disimpan`
    snackbar.show = true
    await loadConfigs()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal menyimpan konfigurasi komisi'
    snackbar.show = true
  } finally {
    savingRole.value = ''
  }
}

onMounted(loadConfigs)
</script>

<template>
  <div>
    <div class="d-flex align-center gap-2 mb-4">
      <VBtn icon variant="tonal" size="small" to="/finance/commissions">
        <VIcon icon="tabler-arrow-left" />
      </VBtn>
      <h4 class="text-h4">Konfigurasi Persentase Komisi (Gross Margin)</h4>
    </div>

    <VAlert type="info" variant="tonal" class="mb-4">
      Komisi dihitung dari <strong>Gross Profit (Revenue Ex-PPN − Total HPP Proyek)</strong> apabila Margin Proyek memenuhi batas minimum (`minMarginPercent`). Perubahan rate hanya berlaku untuk perhitungan komisi proyek baru.
    </VAlert>

    <VRow>
      <VCol v-for="role in ['sales', 'director']" :key="role" cols="12" md="6">
        <VCard>
          <VCardTitle class="d-flex align-center justify-space-between">
            <span>{{ role === 'director' ? 'Komisi Direktur' : 'Komisi Sales / Marketing' }}</span>
            <VSwitch v-model="configs[role].isActive" label="Aktif" density="compact" hide-details />
          </VCardTitle>
          <VCardText>
            <AppTextField
              v-model.number="configs[role].ratePercent"
              label="Persentase Komisi dari Gross Profit (%)"
              type="number"
              min="0"
              max="100"
              class="mb-3"
            />
            <AppTextField
              v-model.number="configs[role].minMarginPercent"
              label="Minimum Gross Margin Proyek (%)"
              type="number"
              min="0"
              max="100"
              class="mb-3"
            />
            <AppTextarea
              v-model="configs[role].notes"
              label="Catatan Kebijakan"
              rows="2"
              class="mb-4"
            />
            <VBtn
              color="primary"
              :loading="savingRole === role"
              prepend-icon="tabler-device-floppy"
              @click="saveConfig(role)"
            >
              Simpan Konfigurasi {{ role === 'director' ? 'Direktur' : 'Sales' }}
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
