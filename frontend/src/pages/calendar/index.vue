<script setup>
import FullCalendar from '@fullcalendar/vue3'
import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin from '@fullcalendar/interaction'
import listPlugin from '@fullcalendar/list'
import timeGridPlugin from '@fullcalendar/timegrid'
import idLocale from '@fullcalendar/core/locales/id'
import { useAuthStore } from '@/stores/auth'
import coreService from '@/services/core.service'
import crmService from '@/services/crm.service'
import { formatDateTime, getErrorMessage } from '@/utils/formatters'

const authStore = useAuthStore()
const { isLeftSidebarOpen } = useResponsiveLeftSidebar()

const refCalendar = ref()
const formRef = ref()
const loading = ref(false)
const saving = ref(false)
const dialogOpen = ref(false)
const meetings = ref([])
const participants = ref([])
const clients = ref([])
const snackbar = ref({ show: false, color: 'success', text: '' })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const categories = [
  { value: 'internal', label: 'Internal Tim', color: 'primary' },
  { value: 'client', label: 'Meeting Klien', color: 'success' },
  { value: 'project', label: 'Proyek', color: 'info' },
  { value: 'survey', label: 'Site Survey', color: 'warning' },
  { value: 'other', label: 'Lainnya', color: 'secondary' },
]

const categoryColorMap = {
  internal: 'primary',
  client: 'success',
  project: 'info',
  survey: 'warning',
  other: 'secondary',
}

const statusOptions = [
  { title: 'Terjadwal', value: 'scheduled' },
  { title: 'Selesai', value: 'completed' },
  { title: 'Dibatalkan', value: 'cancelled' },
]

const selectedCategories = ref(categories.map(c => c.value))

const checkAll = computed({
  get: () => selectedCategories.value.length === categories.length,
  set: val => {
    selectedCategories.value = val ? categories.map(c => c.value) : []
  },
})

const toLocalInput = dateVal => {
  if (!dateVal)
    return ''
  const d = new Date(dateVal)
  if (Number.isNaN(d.getTime()))
    return ''
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const defaultStartEnd = (dateStr = null) => {
  const base = dateStr ? new Date(dateStr) : new Date()
  if (dateStr && !dateStr.includes('T')) {
    base.setHours(9, 0, 0, 0)
  } else {
    base.setMinutes(0, 0, 0)
    base.setHours(base.getHours() + 1)
  }
  const end = new Date(base.getTime() + 60 * 60 * 1000)
  return {
    startAt: toLocalInput(base),
    endAt: toLocalInput(end),
  }
}

const createEmptyForm = (dateStr = null) => {
  const { startAt, endAt } = defaultStartEnd(dateStr)
  return {
    _id: null,
    title: '',
    category: 'internal',
    startAt,
    endAt,
    allDay: false,
    location: '',
    meetingUrl: '',
    participantIds: [],
    clientId: null,
    status: 'scheduled',
    description: '',
    organizerName: '',
  }
}

const form = ref(createEmptyForm())

const isEditMode = computed(() => Boolean(form.value._id))

const participantOptions = computed(() =>
  participants.value.map(u => ({
    title: `${u.name} (${u.email})`,
    value: u._id,
  })),
)

const clientOptions = computed(() =>
  clients.value.map(c => ({
    title: `${c.code} — ${c.companyName}`,
    value: c._id,
  })),
)

const filteredEvents = computed(() =>
  meetings.value
    .filter(m => selectedCategories.value.includes(m.category))
    .map(m => ({
      id: m._id,
      title: m.status === 'cancelled' ? `[Batal] ${m.title}` : m.title,
      start: m.startAt,
      end: m.endAt,
      allDay: Boolean(m.allDay),
      extendedProps: {
        raw: m,
        calendar: categoryColorMap[m.category] || 'primary',
      },
    })),
)

const upcomingMeetings = computed(() => {
  const now = new Date()
  return meetings.value
    .filter(m => m.status === 'scheduled' && new Date(m.endAt) >= now)
    .slice(0, 5)
})

const loadMeetings = async () => {
  loading.value = true
  try {
    const res = await coreService.getMeetings()
    meetings.value = res.data || []
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memuat jadwal meeting'), 'error')
  } finally {
    loading.value = false
  }
}

const openCreateDialog = (dateStr = null) => {
  form.value = createEmptyForm(dateStr)
  dialogOpen.value = true
}

const openEditDialog = rawMeeting => {
  form.value = {
    _id: rawMeeting._id,
    title: rawMeeting.title || '',
    category: rawMeeting.category || 'internal',
    startAt: toLocalInput(rawMeeting.startAt),
    endAt: toLocalInput(rawMeeting.endAt),
    allDay: Boolean(rawMeeting.allDay),
    location: rawMeeting.location || '',
    meetingUrl: rawMeeting.meetingUrl || '',
    participantIds: (rawMeeting.participantIds || []).map(p => (typeof p === 'object' ? p._id : p)),
    clientId: rawMeeting.clientId?._id || rawMeeting.clientId || null,
    status: rawMeeting.status || 'scheduled',
    description: rawMeeting.description || '',
    organizerName: rawMeeting.organizerId?.name || '-',
  }
  dialogOpen.value = true
}

const saveMeeting = async () => {
  const { valid } = await formRef.value.validate()
  if (!valid)
    return

  saving.value = true
  try {
    const payload = {
      title: form.value.title,
      category: form.value.category,
      startAt: new Date(form.value.startAt).toISOString(),
      endAt: new Date(form.value.endAt || form.value.startAt).toISOString(),
      allDay: Boolean(form.value.allDay),
      location: form.value.location || '',
      meetingUrl: form.value.meetingUrl || '',
      participantIds: form.value.participantIds || [],
      clientId: form.value.clientId || null,
      status: form.value.status || 'scheduled',
      description: form.value.description || '',
    }

    if (isEditMode.value) {
      await coreService.updateMeeting(form.value._id, payload)
      showToast('Jadwal meeting berhasil diperbarui')
    } else {
      await coreService.createMeeting(payload)
      showToast('Jadwal meeting berhasil dibuat')
    }
    dialogOpen.value = false
    await loadMeetings()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan jadwal meeting'), 'error')
  } finally {
    saving.value = false
  }
}

const deleteMeeting = async () => {
  if (!form.value._id)
    return

  saving.value = true
  try {
    await coreService.deleteMeeting(form.value._id)
    dialogOpen.value = false
    showToast('Jadwal meeting berhasil dihapus')
    await loadMeetings()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus jadwal meeting'), 'error')
  } finally {
    saving.value = false
  }
}

const handleEventDropOrResize = async info => {
  const raw = info.event.extendedProps?.raw
  if (!raw)
    return

  try {
    await coreService.updateMeeting(raw._id, {
      startAt: info.event.start.toISOString(),
      endAt: (info.event.end || info.event.start).toISOString(),
      allDay: info.event.allDay,
    })
    showToast('Jadwal meeting berhasil dipindahkan')
    await loadMeetings()
  } catch (err) {
    info.revert()
    showToast(getErrorMessage(err, 'Gagal memindahkan jadwal meeting'), 'error')
  }
}

const jumpToDate = date => {
  refCalendar.value?.getApi()?.gotoDate(new Date(date))
}

const calendarOptions = computed(() => ({
  plugins: [dayGridPlugin, interactionPlugin, timeGridPlugin, listPlugin],
  locale: idLocale,
  initialView: 'dayGridMonth',
  headerToolbar: {
    start: 'drawerToggler,prev,next title',
    end: 'dayGridMonth,timeGridWeek,timeGridDay,listMonth',
  },
  events: filteredEvents.value,
  forceEventDuration: true,
  editable: true,
  eventResizableFromStart: true,
  dragScroll: true,
  dayMaxEvents: 3,
  navLinks: true,
  eventClassNames({ event: calendarEvent }) {
    const colorName = calendarEvent._def.extendedProps.calendar || 'primary'
    return [`bg-light-${colorName} text-${colorName}`]
  },
  dateClick(info) {
    openCreateDialog(info.dateStr)
  },
  eventClick(info) {
    const raw = info.event.extendedProps?.raw
    if (raw)
      openEditDialog(raw)
  },
  eventDrop: handleEventDropOrResize,
  eventResize: handleEventDropOrResize,
  customButtons: {
    drawerToggler: {
      text: 'calendarDrawerToggler',
      click() {
        isLeftSidebarOpen.value = true
      },
    },
  },
}))

onMounted(async () => {
  const tasks = [
    loadMeetings(),
    coreService.getMeetingParticipants().then(res => {
      participants.value = res.data || []
    }),
  ]
  if (authStore.can('crm:client:read')) {
    tasks.push(
      crmService.getClients({ limit: 100 }).then(res => {
        clients.value = res.data || []
      }),
    )
  }
  await Promise.allSettled(tasks)
})
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-center justify-space-between gap-3 mb-4">
      <div>
        <h4 class="text-h4">
          Kalender Perusahaan &amp; Set Meeting
        </h4>
        <span class="text-body-2 text-medium-emphasis">
          Jadwalkan meeting internal tim, meeting klien, maupun site survey dalam satu kalender terpadu.
        </span>
      </div>
      <VBtn
        color="primary"
        prepend-icon="tabler-calendar-plus"
        @click="openCreateDialog()"
      >
        Set Meeting Baru
      </VBtn>
    </div>

    <VProgressLinear
      v-if="loading"
      indeterminate
      color="primary"
      class="mb-4"
    />

    <VCard class="mb-5">
      <VLayout style="z-index: 0;">
        <VNavigationDrawer
          v-model="isLeftSidebarOpen"
          data-allow-mismatch
          width="292"
          absolute
          touchless
          location="start"
          class="calendar-add-event-drawer"
          :temporary="$vuetify.display.mdAndDown"
        >
          <div style="margin: 1.5rem;">
            <VBtn
              block
              prepend-icon="tabler-plus"
              @click="openCreateDialog()"
            >
              Buat Meeting
            </VBtn>
          </div>

          <VDivider />

          <div class="d-flex align-center justify-center pa-2">
            <AppDateTimePicker
              id="ncm-calendar-date-picker"
              :model-value="new Date().toJSON().slice(0, 10)"
              :config="{ inline: true }"
              class="calendar-date-picker"
              @update:model-value="jumpToDate"
            />
          </div>

          <VDivider />

          <div class="pa-6">
            <h6 class="text-lg font-weight-medium mb-4">
              Filter Kategori
            </h6>

            <div class="d-flex flex-column calendars-checkbox">
              <VCheckbox
                id="ncm-check-all-events"
                v-model="checkAll"
                label="Lihat Semua"
              />
              <VCheckbox
                v-for="cat in categories"
                :key="cat.value"
                :id="`cat-${cat.value}`"
                v-model="selectedCategories"
                :value="cat.value"
                :color="cat.color"
                :label="cat.label"
              />
            </div>
          </div>
        </VNavigationDrawer>

        <VMain>
          <VCard flat>
            <FullCalendar
              ref="refCalendar"
              :options="calendarOptions"
            />
          </VCard>
        </VMain>
      </VLayout>
    </VCard>

    <!-- Daftar Meeting Mendatang -->
    <VCard title="Meeting Terjadwal Mendatang">
      <VCardText>
        <VList
          v-if="upcomingMeetings.length"
          density="compact"
        >
          <VListItem
            v-for="m in upcomingMeetings"
            :key="m._id"
            class="px-0"
            @click="openEditDialog(m)"
          >
            <template #prepend>
              <VAvatar
                :color="categoryColorMap[m.category] || 'primary'"
                variant="tonal"
                rounded
                size="38"
              >
                <VIcon icon="tabler-calendar-event" />
              </VAvatar>
            </template>
            <VListItemTitle class="font-weight-semibold">
              {{ m.title }}
            </VListItemTitle>
            <VListItemSubtitle>
              {{ formatDateTime(m.startAt) }}
              <span v-if="m.location"> • {{ m.location }}</span>
              <span v-if="m.clientId?.companyName"> • Klien: {{ m.clientId.companyName }}</span>
            </VListItemSubtitle>
            <template #append>
              <VBtn
                v-if="m.meetingUrl"
                size="small"
                variant="tonal"
                color="info"
                prepend-icon="tabler-video"
                :href="m.meetingUrl"
                target="_blank"
                @click.stop
              >
                Join Link
              </VBtn>
            </template>
          </VListItem>
        </VList>
        <div
          v-else
          class="text-body-2 text-medium-emphasis"
        >
          Belum ada meeting terjadwal mendatang.
        </div>
      </VCardText>
    </VCard>

    <!-- Dialog Set / Edit Meeting -->
    <VDialog
      v-model="dialogOpen"
      max-width="640"
    >
      <VCard :title="isEditMode ? 'Detail &amp; Edit Meeting' : 'Set Meeting Baru'">
        <VCardText>
          <VForm
            ref="formRef"
            @submit.prevent="saveMeeting"
          >
            <VRow>
              <VCol cols="12">
                <AppTextField
                  v-model="form.title"
                  label="Judul / Agenda Meeting"
                  placeholder="Contoh: Kick-off Meeting Proyek Access Control"
                  :rules="[requiredValidator]"
                />
              </VCol>

              <VCol
                cols="12"
                md="6"
              >
                <AppSelect
                  v-model="form.category"
                  :items="categories.map(c => ({ title: c.label, value: c.value }))"
                  label="Kategori"
                />
              </VCol>

              <VCol
                cols="12"
                md="6"
              >
                <AppSelect
                  v-model="form.status"
                  :items="statusOptions"
                  label="Status"
                />
              </VCol>

              <VCol
                cols="12"
                md="6"
              >
                <AppTextField
                  v-model="form.startAt"
                  label="Waktu Mulai"
                  type="datetime-local"
                  :rules="[requiredValidator]"
                />
              </VCol>

              <VCol
                cols="12"
                md="6"
              >
                <AppTextField
                  v-model="form.endAt"
                  label="Waktu Selesai"
                  type="datetime-local"
                  :rules="[requiredValidator]"
                />
              </VCol>

              <VCol cols="12">
                <VSwitch
                  v-model="form.allDay"
                  label="Sepanjang Hari (All Day)"
                  color="primary"
                  hide-details
                />
              </VCol>

              <VCol
                cols="12"
                md="6"
              >
                <AppTextField
                  v-model="form.location"
                  label="Lokasi / Ruang Meeting"
                  placeholder="Contoh: Ruang Rapat Lt. 2 / Onsite Klien"
                />
              </VCol>

              <VCol
                cols="12"
                md="6"
              >
                <AppTextField
                  v-model="form.meetingUrl"
                  label="Link Meeting Online (Opsional)"
                  placeholder="https://meet.google.com/..."
                />
              </VCol>

              <VCol cols="12">
                <AppAutocomplete
                  v-model="form.participantIds"
                  :items="participantOptions"
                  label="Peserta Tim"
                  placeholder="Pilih anggota tim yang diundang"
                  multiple
                  chips
                  closable-chips
                />
              </VCol>

              <VCol
                v-if="clientOptions.length"
                cols="12"
              >
                <AppAutocomplete
                  v-model="form.clientId"
                  :items="clientOptions"
                  label="Terkait Klien (Opsional)"
                  placeholder="Pilih klien jika meeting eksternal"
                  clearable
                />
              </VCol>

              <VCol cols="12">
                <AppTextarea
                  v-model="form.description"
                  label="Catatan / Agenda Detail"
                  rows="3"
                />
              </VCol>

              <VCol
                v-if="isEditMode && form.organizerName"
                cols="12"
                class="text-caption text-medium-emphasis"
              >
                Penyelenggara: <strong>{{ form.organizerName }}</strong>
              </VCol>
            </VRow>

            <div class="d-flex justify-space-between align-center mt-5">
              <VBtn
                v-if="isEditMode"
                color="error"
                variant="tonal"
                prepend-icon="tabler-trash"
                :loading="saving"
                @click="deleteMeeting"
              >
                Hapus
              </VBtn>
              <VSpacer v-else />

              <div class="d-flex gap-2">
                <VBtn
                  variant="tonal"
                  color="secondary"
                  @click="dialogOpen = false"
                >
                  Batal
                </VBtn>
                <VBtn
                  type="submit"
                  :loading="saving"
                >
                  Simpan Meeting
                </VBtn>
              </div>
            </div>
          </VForm>
        </VCardText>
      </VCard>
    </VDialog>

    <VSnackbar
      v-model="snackbar.show"
      :color="snackbar.color"
      location="top end"
    >
      {{ snackbar.text }}
    </VSnackbar>
  </div>
</template>

<style lang="scss">
@use "@core/scss/template/libs/full-calendar";

.calendars-checkbox {
  .v-label {
    color: rgba(var(--v-theme-on-surface), var(--v-high-emphasis-opacity));
    opacity: var(--v-high-emphasis-opacity);
  }
}

.calendar-add-event-drawer {
  &.v-navigation-drawer:not(.v-navigation-drawer--temporary) {
    border-end-start-radius: 0.375rem;
    border-start-start-radius: 0.375rem;
  }
}

.calendar-date-picker {
  display: none;

  + .flatpickr-input {
    + .flatpickr-calendar.inline {
      border: none;
      box-shadow: none;

      .flatpickr-months {
        border-block-end: none;
      }
    }
  }

  & ~ .flatpickr-calendar .flatpickr-weekdays {
    margin-block: 0 4px;
  }
}

@media screen and (max-width: 1279px) {
  .calendar-add-event-drawer {
    border-width: 0;
  }
}
</style>

<style lang="scss" scoped>
.v-layout {
  overflow: visible !important;

  .v-card {
    overflow: visible;
  }
}
</style>
