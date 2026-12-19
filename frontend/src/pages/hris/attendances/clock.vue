<script setup>
import coreService from '@/services/core.service'
import hrisService from '@/services/hris.service'
import projectService from '@/services/project.service'

definePage({
  meta: {
    permission: 'hris:attendance:create',
  },
})

const projects = ref([])
const todayAttendance = ref(null)
const loadingGps = ref(false)
const uploadingPhoto = ref(false)
const submitting = ref(false)
const snackbar = reactive({ show: false, text: '', color: 'success' })

const gps = reactive({
  lat: null,
  lng: null,
  accuracyMeters: null,
  error: '',
})

const form = reactive({
  workType: 'remote',
  projectId: null,
  photoUrl: '',
  overtimeMinutes: 0,
  notes: '',
})

const previewUrl = ref('')

const detectGps = () => {
  if (!navigator.geolocation) {
    gps.error = 'Browser tidak mendukung Geolocation GPS'
    return
  }
  loadingGps.value = true
  gps.error = ''
  navigator.geolocation.getCurrentPosition(
    pos => {
      gps.lat = Number(pos.coords.latitude.toFixed(6))
      gps.lng = Number(pos.coords.longitude.toFixed(6))
      gps.accuracyMeters = Math.round(pos.coords.accuracy || 0)
      loadingGps.value = false
    },
    err => {
      gps.error = `Gagal membaca lokasi GPS (${err.message}). Izinkan akses lokasi di browser.`
      loadingGps.value = false
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
  )
}

const onSelfieCaptured = async event => {
  const file = event?.target?.files?.[0]
  if (!file) return

  previewUrl.value = URL.createObjectURL(file)
  uploadingPhoto.value = true
  try {
    const res = await coreService.uploadFile(file, 'hris')
    form.photoUrl = res.data?.url || ''
    snackbar.color = 'success'
    snackbar.text = 'Foto selfie berhasil diunggah'
    snackbar.show = true
  } catch {
    snackbar.color = 'error'
    snackbar.text = 'Gagal mengunggah foto selfie'
    snackbar.show = true
  } finally {
    uploadingPhoto.value = false
  }
}

const loadTodayStatus = async () => {
  try {
    const todayStr = new Date().toISOString().slice(0, 10)
    const res = await hrisService.getAttendances({ startDate: todayStr, limit: 5 })
    const list = res.data || []
    todayAttendance.value = list[0] || null
  } catch {
    todayAttendance.value = null
  }
}

const submitClockIn = async () => {
  if (gps.lat === null || gps.lng === null) {
    snackbar.color = 'error'
    snackbar.text = 'Koordinat GPS wajib aktif sebelum Check-In'
    snackbar.show = true
    return
  }
  if (!form.photoUrl) {
    snackbar.color = 'error'
    snackbar.text = 'Foto selfie kamera wajib diambil sebelum Check-In'
    snackbar.show = true
    return
  }
  if (form.workType === 'onsite_project' && !form.projectId) {
    snackbar.color = 'error'
    snackbar.text = 'Pilih proyek untuk absensi Onsite Project'
    snackbar.show = true
    return
  }

  submitting.value = true
  try {
    await hrisService.clockIn({
      workType: form.workType,
      projectId: form.workType === 'onsite_project' ? form.projectId : null,
      lat: gps.lat,
      lng: gps.lng,
      accuracyMeters: gps.accuracyMeters,
      photoUrl: form.photoUrl,
      notes: form.notes,
    })
    form.photoUrl = ''
    previewUrl.value = ''
    snackbar.color = 'success'
    snackbar.text = 'Check-In berhasil dicatat!'
    snackbar.show = true
    await loadTodayStatus()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal Check-In'
    snackbar.show = true
  } finally {
    submitting.value = false
  }
}

const submitClockOut = async () => {
  if (gps.lat === null || gps.lng === null || !form.photoUrl) {
    snackbar.color = 'error'
    snackbar.text = 'GPS dan foto selfie kamera wajib diisi untuk Check-Out'
    snackbar.show = true
    return
  }

  submitting.value = true
  try {
    await hrisService.clockOut({
      lat: gps.lat,
      lng: gps.lng,
      accuracyMeters: gps.accuracyMeters,
      photoUrl: form.photoUrl,
      overtimeMinutes: Number(form.overtimeMinutes || 0),
      notes: form.notes,
    })
    form.photoUrl = ''
    previewUrl.value = ''
    snackbar.color = 'success'
    snackbar.text = 'Check-Out berhasil dicatat!'
    snackbar.show = true
    await loadTodayStatus()
  } catch (err) {
    snackbar.color = 'error'
    snackbar.text = err?.response?.data?.message || 'Gagal Check-Out'
    snackbar.show = true
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  detectGps()
  const [, projRes] = await Promise.all([
    loadTodayStatus(),
    projectService.getProjects({ limit: 100 }).catch(() => ({ data: [] })),
  ])
  projects.value = projRes.data || []
})
</script>

<template>
  <div>
    <VRow justify="center">
      <VCol cols="12" md="7" lg="6">
        <VCard>
          <VCardItem>
            <VCardTitle class="d-flex align-center justify-space-between">
              <div class="d-flex align-center gap-2">
                <VIcon icon="tabler-map-pin-check" color="primary" />
                <span>Absensi Fleksibel (GPS + Selfie)</span>
              </div>
              <VBtn size="small" variant="tonal" to="/hris/attendances">Riwayat</VBtn>
            </VCardTitle>
            <VCardSubtitle>
              Performance-based — tanpa penalti keterlambatan. Wajib lokasi GPS & foto selfie kamera.
            </VCardSubtitle>
          </VCardItem>

          <VCardText>
            <!-- Status Hari Ini -->
            <VAlert
              v-if="todayAttendance?.clockIn?.time"
              :type="todayAttendance?.clockOut?.time ? 'success' : 'info'"
              variant="tonal"
              class="mb-4"
            >
              <div>
                <strong>Check-In:</strong> {{ new Date(todayAttendance.clockIn.time).toLocaleTimeString('id-ID') }}
                ({{ todayAttendance.workType }})
              </div>
              <div v-if="todayAttendance?.clockOut?.time">
                <strong>Check-Out:</strong> {{ new Date(todayAttendance.clockOut.time).toLocaleTimeString('id-ID') }}
              </div>
              <div v-else class="text-caption mt-1">
                Anda sedang aktif bekerja. Ambil foto selfie & GPS untuk Check-Out saat selesai.
              </div>
            </VAlert>

            <!-- GPS Card -->
            <div class="pa-3 border rounded mb-4">
              <div class="d-flex align-center justify-space-between mb-2">
                <span class="font-weight-medium">
                  <VIcon icon="tabler-current-location" size="18" class="me-1" />
                  Koordinat GPS Real-Time
                </span>
                <VBtn size="x-small" variant="tonal" :loading="loadingGps" @click="detectGps">
                  Refresh GPS
                </VBtn>
              </div>
              <div v-if="gps.lat !== null" class="text-body-2 text-success">
                Lat: {{ gps.lat }}, Lng: {{ gps.lng }} (Akurasi ±{{ gps.accuracyMeters }}m)
              </div>
              <div v-else-if="gps.error" class="text-body-2 text-error">
                {{ gps.error }}
              </div>
              <div v-else class="text-body-2 text-medium-emphasis">
                Mendeteksi lokasi GPS...
              </div>
            </div>

            <!-- Form Fields -->
            <template v-if="!todayAttendance?.clockIn?.time">
              <AppSelect
                v-model="form.workType"
                label="Tipe Aktivitas Kerja"
                :items="[
                  { title: 'Remote / WFH', value: 'remote' },
                  { title: 'Onsite Project (Dapat Tunjangan Site)', value: 'onsite_project' },
                  { title: 'Kantor (Office)', value: 'office' },
                ]"
                class="mb-3"
              />

              <AppAutocomplete
                v-if="form.workType === 'onsite_project'"
                v-model="form.projectId"
                label="Pilih Proyek Lokasi Site *"
                :items="projects"
                item-title="name"
                item-value="_id"
                class="mb-3"
              >
                <template #item="{ props, item }">
                  <VListItem v-bind="props" :subtitle="item.raw.projectNumber" />
                </template>
              </AppAutocomplete>
            </template>

            <template v-else-if="!todayAttendance?.clockOut?.time">
              <AppTextField
                v-model.number="form.overtimeMinutes"
                label="Durasi Lembur Hari Ini (Menit, Opsional)"
                type="number"
                min="0"
                class="mb-3"
              />
            </template>

            <!-- Camera Selfie Input -->
            <div v-if="!todayAttendance?.clockOut?.time" class="pa-3 border rounded mb-4">
              <div class="font-weight-medium mb-2">
                <VIcon icon="tabler-camera" size="18" class="me-1" />
                Ambil Foto Selfie Langsung *
              </div>
              <input
                type="file"
                accept="image/*"
                capture="user"
                @change="onSelfieCaptured"
              >
              <VProgressLinear v-if="uploadingPhoto" indeterminate color="primary" class="mt-2" />
              <div v-if="previewUrl" class="mt-3 text-center">
                <img :src="previewUrl" alt="Selfie Preview" style="max-height: 200px; border-radius: 8px;">
              </div>
            </div>

            <AppTextarea
              v-if="!todayAttendance?.clockOut?.time"
              v-model="form.notes"
              label="Catatan Aktivitas (Opsional)"
              rows="2"
              class="mb-4"
            />

            <VBtn
              v-if="!todayAttendance?.clockIn?.time"
              block
              size="large"
              color="primary"
              :loading="submitting || uploadingPhoto"
              prepend-icon="tabler-login"
              @click="submitClockIn"
            >
              Check-In Sekarang
            </VBtn>

            <VBtn
              v-else-if="!todayAttendance?.clockOut?.time"
              block
              size="large"
              color="warning"
              :loading="submitting || uploadingPhoto"
              prepend-icon="tabler-logout"
              @click="submitClockOut"
            >
              Check-Out Sekarang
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
