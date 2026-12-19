<script setup>
import { useAuthStore } from '@/stores/auth'
import { useFinanceStore } from '@/stores/finance'
import financeService from '@/services/finance.service'
import { formatCurrency, formatDate, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'finance:ledger:read',
  },
})

const authStore = useAuthStore()
const financeStore = useFinanceStore()

const dialog = ref(false)
const submitting = ref(false)
const snackbar = ref({ show: false, color: 'success', text: '' })

const form = ref({
  description: '',
  lines: [
    { accountId: null, debit: 0, credit: 0, memo: '' },
    { accountId: null, debit: 0, credit: 0, memo: '' },
  ],
})

const totalDebit = computed(() => form.value.lines.reduce((s, l) => s + (Number(l.debit) || 0), 0))
const totalCredit = computed(() => form.value.lines.reduce((s, l) => s + (Number(l.credit) || 0), 0))
const isBalanced = computed(() => totalDebit.value > 0 && totalDebit.value === totalCredit.value)

const addLine = () => form.value.lines.push({ accountId: null, debit: 0, credit: 0, memo: '' })

const submitJournal = async () => {
  submitting.value = true
  try {
    await financeService.createJournal(form.value)
    dialog.value = false
    form.value = { description: '', lines: [{ accountId: null, debit: 0, credit: 0, memo: '' }, { accountId: null, debit: 0, credit: 0, memo: '' }] }
    snackbar.value = { show: true, color: 'success', text: 'Jurnal umum berhasil diposting' }
    await financeStore.fetchJournals({ limit: 50 })
  } catch (err) {
    snackbar.value = { show: true, color: 'error', text: getErrorMessage(err, 'Gagal memposting jurnal') }
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  await Promise.allSettled([
    financeStore.fetchJournals({ limit: 50 }),
    financeStore.fetchCoa(),
  ])
})
</script>

<template>
  <section>
    <VCard>
      <VCardText class="d-flex flex-wrap justify-space-between align-center gap-3">
        <div>
          <h4 class="text-h4">
            Jurnal Umum (Double-Entry Ledger)
          </h4>
          <p class="text-body-2 text-medium-emphasis mb-0">
            Catatan jurnal otomatis dari seluruh transaksi Finance &amp; Inventory serta jurnal manual.
          </p>
        </div>

        <VBtn
          v-if="authStore.can('finance:ledger:create')"
          prepend-icon="tabler-plus"
          @click="dialog = true"
        >
          Input Jurnal Manual
        </VBtn>
      </VCardText>

      <VDivider />

      <VCardText>
        <VCard
          v-for="j in financeStore.journals"
          :key="j._id"
          variant="outlined"
          class="mb-4"
        >
          <VCardText class="pb-2">
            <div class="d-flex justify-space-between align-center flex-wrap gap-2 mb-2">
              <div class="d-flex align-center gap-2">
                <code class="font-weight-bold text-primary">{{ j.journalNumber }}</code>
                <VChip
                  size="x-small"
                  :color="j.referenceType === 'reversal' ? 'error' : 'info'"
                  variant="tonal"
                  class="text-uppercase"
                >
                  {{ j.referenceType }}
                </VChip>
                <span class="text-body-2 font-weight-medium">{{ j.description }}</span>
              </div>
              <span class="text-caption text-disabled">{{ formatDate(j.entryDate) }}</span>
            </div>

            <VTable density="compact">
              <thead>
                <tr>
                  <th>Akun</th>
                  <th>Memo</th>
                  <th class="text-end">
                    Debit
                  </th>
                  <th class="text-end">
                    Kredit
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="l in j.lines"
                  :key="l._id"
                >
                  <td><code>{{ l.accountId?.code }}</code> — {{ l.accountId?.name }}</td>
                  <td class="text-caption text-medium-emphasis">
                    {{ l.memo || '-' }}
                  </td>
                  <td class="text-end">
                    {{ l.debit ? formatCurrency(l.debit) : '-' }}
                  </td>
                  <td class="text-end">
                    {{ l.credit ? formatCurrency(l.credit) : '-' }}
                  </td>
                </tr>
              </tbody>
            </VTable>
          </VCardText>
        </VCard>

        <div
          v-if="!financeStore.journals.length"
          class="text-center py-8 text-medium-emphasis"
        >
          Belum ada entri jurnal tercatat.
        </div>
      </VCardText>
    </VCard>

    <VDialog
      v-model="dialog"
      max-width="760"
    >
      <VCard title="Input Jurnal Umum Manual">
        <VCardText class="d-flex flex-column gap-3">
          <AppTextField
            v-model="form.description"
            label="Deskripsi Jurnal"
          />
          <VRow
            v-for="(line, idx) in form.lines"
            :key="idx"
            dense
          >
            <VCol
              cols="12"
              md="5"
            >
              <AppAutocomplete
                v-model="line.accountId"
                :items="financeStore.coaList.map(c => ({ title: `${c.code} — ${c.name}`, value: c._id }))"
                label="Akun COA"
              />
            </VCol>
            <VCol
              cols="6"
              md="3"
            >
              <AppTextField
                v-model.number="line.debit"
                label="Debit"
                type="number"
                min="0"
              />
            </VCol>
            <VCol
              cols="6"
              md="3"
            >
              <AppTextField
                v-model.number="line.credit"
                label="Kredit"
                type="number"
                min="0"
              />
            </VCol>
          </VRow>
          <div class="d-flex justify-space-between align-center">
            <VBtn
              size="small"
              variant="tonal"
              @click="addLine"
            >
              + Tambah Baris
            </VBtn>
            <VChip
              :color="isBalanced ? 'success' : 'error'"
              size="small"
            >
              Debit: {{ formatCurrency(totalDebit) }} | Kredit: {{ formatCurrency(totalCredit) }} ({{ isBalanced ? 'BALANCE' : 'TIDAK BALANCE' }})
            </VChip>
          </div>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="dialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            :disabled="!isBalanced"
            :loading="submitting"
            @click="submitJournal"
          >
            Posting Jurnal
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
