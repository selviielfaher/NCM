<script setup>
import { Html5Qrcode } from 'html5-qrcode'
import { extractSerialNumber, parseMultipleSerials } from '@/utils/serialParser'

const props = defineProps({
  modelValue: {
    type: Array,
    default: () => [],
  },
  expectedQty: {
    type: Number,
    default: 0,
  },
  label: {
    type: String,
    default: 'Scan QR / Barcode Serial Number',
  },
  placeholder: {
    type: String,
    default: 'Arahkan scanner USB/Bluetooth lalu Enter, atau klik tombol Kamera...',
  },
  singleMode: {
    type: Boolean,
    default: false,
  },
  allowAutoGenerate: {
    type: Boolean,
    default: false,
  },
  sku: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['update:modelValue', 'scanned'])

const inputVal = ref('')
const feedbackMsg = ref('')
const feedbackType = ref('info')

// Camera Scanner Dialog
const cameraDialog = ref(false)
const cameraError = ref('')
const scannerElementId = `ncm-qr-reader-${Math.random().toString(36).slice(2, 9)}`
let html5QrInstance = null
let lastScanAt = 0

const serialList = computed(() => (Array.isArray(props.modelValue) ? props.modelValue : []))

const counterColor = computed(() => {
  if (!props.expectedQty)
    return 'primary'
  if (serialList.value.length === props.expectedQty)
    return 'success'
  if (serialList.value.length > props.expectedQty)
    return 'error'
  return 'warning'
})

const addRawInput = raw => {
  const parsedList = parseMultipleSerials(raw)
  if (!parsedList.length)
    return

  if (props.singleMode) {
    const sn = parsedList[0]
    emit('update:modelValue', [sn])
    emit('scanned', sn)
    inputVal.value = sn
    feedbackType.value = 'success'
    feedbackMsg.value = `Terbaca: ${sn}`
    return
  }

  const next = [...serialList.value]
  let added = 0
  let duplicates = 0

  for (const sn of parsedList) {
    if (next.includes(sn)) {
      duplicates += 1
    } else {
      next.push(sn)
      added += 1
      emit('scanned', sn)
    }
  }

  emit('update:modelValue', next)
  inputVal.value = ''

  if (duplicates > 0 && added === 0) {
    feedbackType.value = 'warning'
    feedbackMsg.value = `Serial Number sudah pernah di-scan (${parsedList.join(', ')})`
  } else if (duplicates > 0) {
    feedbackType.value = 'warning'
    feedbackMsg.value = `${added} SN ditambahkan, ${duplicates} duplikat dilewati`
  } else {
    feedbackType.value = 'success'
    feedbackMsg.value = `${added} SN berhasil ditambahkan`
  }
}

const onEnterKey = () => {
  if (!inputVal.value.trim())
    return
  addRawInput(inputVal.value)
}

const onPaste = event => {
  const text = event.clipboardData?.getData('text') || ''
  if (text.includes('\n') || text.includes(',') || text.includes('/inventory/serials/')) {
    event.preventDefault()
    addRawInput(text)
  }
}

const removeSerial = sn => {
  emit('update:modelValue', serialList.value.filter(item => item !== sn))
}

const stopCamera = async () => {
  if (html5QrInstance) {
    try {
      if (html5QrInstance.isScanning)
        await html5QrInstance.stop()
      await html5QrInstance.clear()
    } catch {
      // Abaikan error cleanup kamera
    } finally {
      html5QrInstance = null
    }
  }
}

const startCamera = async () => {
  cameraError.value = ''
  cameraDialog.value = true
  await nextTick()

  try {
    html5QrInstance = new Html5Qrcode(scannerElementId)
    await html5QrInstance.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 250, height: 180 } },
      decodedText => {
        const now = Date.now()
        if (now - lastScanAt < 900)
          return
        lastScanAt = now

        const sn = extractSerialNumber(decodedText)
        if (!sn)
          return

        addRawInput(sn)
        if (props.singleMode || (props.expectedQty > 0 && serialList.value.length + 1 >= props.expectedQty))
          closeCamera()
      },
      () => {},
    )
  } catch (err) {
    cameraError.value = err?.message || 'Kamera tidak dapat diakses. Pastikan izin kamera aktif.'
  }
}

const closeCamera = async () => {
  await stopCamera()
  cameraDialog.value = false
}

const generateAutoSerials = () => {
  const target = Number(props.expectedQty) || 0
  if (target <= 0)
    return

  const prefix = String(props.sku || 'NCM').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8) || 'NCM'
  const now = new Date()
  const yymmdd = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
  const batchTag = Math.random().toString(36).substring(2, 6).toUpperCase()

  const next = [...serialList.value]
  let idx = 1
  while (next.length < target) {
    const candidate = `${prefix}-${yymmdd}-${batchTag}-${String(idx).padStart(2, '0')}`
    if (!next.includes(candidate))
      next.push(candidate)
    idx += 1
  }

  emit('update:modelValue', next)
  feedbackType.value = 'success'
  feedbackMsg.value = `${target} Serial Number unik siap dicetak & ditempel`
}

watch(cameraDialog, val => {
  if (!val)
    stopCamera()
})

onBeforeUnmount(stopCamera)
</script>

<template>
  <div>
    <div class="d-flex justify-space-between align-center mb-1">
      <span class="text-body-2 font-weight-medium">{{ label }}</span>
      <VChip
        v-if="!singleMode && expectedQty > 0"
        size="x-small"
        :color="counterColor"
        variant="tonal"
      >
        {{ serialList.length }} / {{ expectedQty }} SN ter-scan
      </VChip>
    </div>

    <div class="d-flex gap-2 align-center">
      <AppTextField
        v-model="inputVal"
        :placeholder="placeholder"
        prepend-inner-icon="tabler-barcode"
        density="compact"
        hide-details
        @keydown.enter.prevent="onEnterKey"
        @paste="onPaste"
      />
      <VBtn
        v-if="!singleMode"
        size="small"
        variant="tonal"
        @click="onEnterKey"
      >
        Tambah
      </VBtn>
      <VBtn
        size="small"
        color="primary"
        variant="tonal"
        prepend-icon="tabler-camera"
        @click="startCamera"
      >
        Kamera
      </VBtn>
      <VBtn
        v-if="allowAutoGenerate && !singleMode && expectedQty > 0"
        size="small"
        color="success"
        variant="tonal"
        prepend-icon="tabler-sparkles"
        @click="generateAutoSerials"
      >
        Generate SN
      </VBtn>
    </div>

    <div
      v-if="feedbackMsg"
      class="text-caption mt-1"
      :class="feedbackType === 'warning' ? 'text-warning' : 'text-success'"
    >
      {{ feedbackMsg }}
    </div>

    <div
      v-if="!singleMode && serialList.length"
      class="d-flex flex-wrap gap-1 mt-2"
    >
      <VChip
        v-for="sn in serialList"
        :key="sn"
        size="small"
        color="primary"
        variant="tonal"
        closable
        @click:close="removeSerial(sn)"
      >
        {{ sn }}
      </VChip>
    </div>

    <!-- Dialog Kamera QR + Barcode -->
    <VDialog
      v-model="cameraDialog"
      max-width="460"
    >
      <VCard title="Scan QR / Barcode via Kamera">
        <VCardText>
          <VAlert
            v-if="cameraError"
            type="error"
            variant="tonal"
            class="mb-3"
          >
            {{ cameraError }}
          </VAlert>
          <div
            :id="scannerElementId"
            style="width: 100%; min-height: 260px;"
          />
          <p class="text-caption text-medium-emphasis mt-2 mb-0">
            Arahkan kamera ke QR Code atau Barcode 1D (Code128) pada perangkat/stiker NIRTARA.
          </p>
        </VCardText>
        <VCardActions class="justify-end pa-3">
          <VBtn
            variant="tonal"
            @click="closeCamera"
          >
            Tutup Kamera
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>
  </div>
</template>
