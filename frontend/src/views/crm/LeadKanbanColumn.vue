<script setup>
import {
  animations,
  handleEnd,
  performTransfer,
} from '@formkit/drag-and-drop'
import { dragAndDrop } from '@formkit/drag-and-drop/vue'
import { formatCurrency, formatDate } from '@/utils/formatters'

const props = defineProps({
  stage: {
    type: Object,
    required: true,
  },
  leads: {
    type: Array,
    required: true,
  },
  canUpdate: {
    type: Boolean,
    default: false,
  },
  canCreate: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits([
  'selectLead',
  'openDetail',
  'moveStage',
  'addLeadInStage',
])

const SOURCE_META = {
  referral: { label: 'Referral', color: 'info' },
  website: { label: 'Website', color: 'primary' },
  tender: { label: 'Tender', color: 'warning' },
  repeat_order: { label: 'Repeat Order', color: 'success' },
  cold_call: { label: 'Cold Call', color: 'secondary' },
  direct: { label: 'Direct', color: 'info' },
  other: { label: 'Lainnya', color: 'secondary' },
}

const refDropZone = ref()
const localLeads = ref([...props.leads])
const syncingFromProps = ref(false)

const normalizeStage = stage => (stage === 'survey' ? 'site_survey' : stage)

watch(() => props.leads, val => {
  syncingFromProps.value = true
  localLeads.value = [...val]
  nextTick(() => {
    syncingFromProps.value = false
  })
}, { deep: true })

// Deteksi akurat setiap kali kartu berpindah masuk ke kolom ini via drag-and-drop
watch(localLeads, newList => {
  if (syncingFromProps.value || !props.canUpdate) return
  const incoming = newList.find(l => l && normalizeStage(l.stage) !== props.stage.key)
  if (incoming) {
    emit('moveStage', { lead: incoming, targetStage: props.stage.key })
  }
}, { deep: true })

const stageTotalValue = computed(() =>
  localLeads.value.reduce((sum, l) => sum + Number(l.estimatedValue || 0), 0),
)

const getInitials = name => {
  if (!name) return 'NR'
  return name.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase()
}

const getMenuOptions = lead => [
  {
    title: 'Buka Halaman Detail',
    prependIcon: 'tabler-external-link',
    onClick: () => emit('openDetail', lead),
  },
  {
    title: 'Edit Cepat (Drawer)',
    prependIcon: 'tabler-edit',
    onClick: () => emit('selectLead', lead),
  },
  ...(props.canUpdate && props.stage.key !== 'won'
    ? [{
        title: 'Tandai Won (Closing)',
        prependIcon: 'tabler-trophy',
        onClick: () => emit('moveStage', { lead, targetStage: 'won' }),
      }]
    : []),
  ...(props.canUpdate && props.stage.key !== 'lost'
    ? [{
        title: 'Tandai Lost',
        prependIcon: 'tabler-circle-x',
        onClick: () => emit('moveStage', { lead, targetStage: 'lost' }),
      }]
    : []),
]

// Vuexy native @formkit/drag-and-drop with smooth animations
dragAndDrop({
  parent: refDropZone,
  values: localLeads,
  group: 'ncm-crm-pipeline',
  draggable: child => props.canUpdate && child.classList.contains('kanban-card'),
  plugins: [animations()],
  performTransfer: (state, data) => {
    performTransfer(state, data)
  },
  handleEnd: data => {
    handleEnd(data)
  },
})
</script>

<template>
  <div class="kanban-board">
    <!-- Vuexy Native Board Header -->
    <div class="kanban-board-header pb-4">
      <div class="d-flex align-center justify-space-between">
        <div class="d-flex align-center gap-2 text-truncate">
          <VIcon
            :icon="stage.icon"
            :color="stage.color"
            size="20"
          />
          <h4 class="text-lg font-weight-medium text-truncate mb-0">
            {{ stage.label }}
          </h4>
          <VChip
            size="x-small"
            :color="stage.color"
            variant="tonal"
          >
            {{ localLeads.length }}
          </VChip>
        </div>
      </div>
      <div class="text-caption text-medium-emphasis mt-1">
        {{ formatCurrency(stageTotalValue) }}
      </div>
      <VDivider class="mt-3" />
    </div>

    <!-- Vuexy Native Draggable Drop Zone -->
    <div
      ref="refDropZone"
      class="kanban-board-drop-zone rounded d-flex flex-column gap-4"
      :class="localLeads.length ? 'mb-4' : ''"
    >
      <VCard
        v-for="lead in localLeads"
        :key="lead._id"
        :ripple="false"
        :link="false"
        class="kanban-card position-relative"
        @click="emit('selectLead', lead)"
      >
        <VCardText class="d-flex flex-column gap-2">
          <!-- Top Row: Label Chip + Hover More Options -->
          <div class="d-flex align-start gap-2">
            <div class="d-flex flex-wrap gap-2">
              <VChip
                size="small"
                :color="(SOURCE_META[lead.source] || SOURCE_META.other).color"
                variant="tonal"
              >
                {{ (SOURCE_META[lead.source] || SOURCE_META.other).label }}
              </VChip>
              <VChip
                size="small"
                color="secondary"
                variant="tonal"
              >
                {{ lead.leadNumber }}
              </VChip>
            </div>

            <VSpacer />

            <VMenu>
              <template #activator="{ props: p, isActive }">
                <VIcon
                  v-bind="p"
                  icon="tabler-dots-vertical"
                  class="position-absolute more-options"
                  style="inset-block-start: 16px; inset-inline-end: 10px;"
                  :style="isActive ? 'opacity: 1' : ''"
                  size="20"
                  @click.stop
                />
              </template>
              <VList
                :items="getMenuOptions(lead)"
                item-props
              />
            </VMenu>
          </div>

          <!-- Lead Title -->
          <p class="text-base text-high-emphasis font-weight-medium mb-0">
            {{ lead.title }}
          </p>

          <!-- Client -->
          <div class="d-flex align-center gap-1 text-body-2 text-medium-emphasis">
            <VIcon
              size="16"
              icon="tabler-building"
            />
            <span class="text-truncate">{{ lead.clientId?.companyName || '-' }}</span>
          </div>

          <!-- Estimated Value -->
          <div class="text-body-1 font-weight-semibold text-primary">
            {{ formatCurrency(lead.estimatedValue) }}
          </div>

          <!-- Vuexy Native Card Footer -->
          <div class="task-footer d-flex align-center flex-wrap justify-space-between pt-1">
            <div class="d-flex align-center gap-3 text-medium-emphasis">
              <div
                v-if="lead.nextFollowUpDate"
                class="d-flex align-center gap-1 text-caption text-warning"
              >
                <VIcon
                  size="16"
                  icon="tabler-calendar-event"
                />
                <span>{{ formatDate(lead.nextFollowUpDate) }}</span>
              </div>
              <div
                v-if="lead.activities?.length"
                class="d-flex align-center gap-1"
              >
                <VIcon
                  size="18"
                  icon="tabler-message-2"
                />
                <span class="text-body-2">{{ lead.activities.length }}</span>
              </div>
            </div>

            <div class="v-avatar-group">
              <VAvatar
                size="30"
                :color="stage.color"
                variant="tonal"
              >
                <span class="text-caption font-weight-semibold">
                  {{ getInitials(lead.ownerId?.name) }}
                </span>
                <VTooltip activator="parent">
                  {{ lead.ownerId?.name || 'Sales Owner' }}
                </VTooltip>
              </VAvatar>
            </div>
          </div>
        </VCardText>
      </VCard>

      <!-- Vuexy Native "+ Add New Item" Trigger -->
      <div
        v-if="canCreate"
        class="add-new-form"
      >
        <h6
          class="text-base font-weight-regular cursor-pointer ms-2 text-medium-emphasis"
          @click="emit('addLeadInStage', stage.key)"
        >
          <VIcon
            size="15"
            icon="tabler-plus"
          />
          Tambah Lead
        </h6>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.kanban-card {
  flex-shrink: 0;
  cursor: grab;

  &:active {
    cursor: grabbing;
  }

  &[style^="z-index"] {
    cursor: grabbing !important;
  }

  .more-options {
    opacity: 0;
    transition: opacity 0.15s ease;
  }

  &:hover .more-options {
    opacity: 1;
  }
}
</style>
