<script setup>
import { useAuthStore } from '@/stores/auth'
import { useProjectStore } from '@/stores/project'
import { useInventoryStore } from '@/stores/inventory'
import { useCoreStore } from '@/stores/core'
import projectService from '@/services/project.service'
import inventoryService from '@/services/inventory.service'
import financeService from '@/services/finance.service'
import coreService from '@/services/core.service'
import { API_BASE_URL } from '@/utils/api'
import { formatCurrency, formatDate, getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    permission: 'project:project:read',
  },
})

const route = useRoute()
const authStore = useAuthStore()
const projectStore = useProjectStore()
const inventoryStore = useInventoryStore()
const coreStore = useCoreStore()

const activeTab = ref('overview')
const submitting = ref(false)
const snackbar = ref({ show: false, color: 'success', text: '' })

const showToast = (text, color = 'success') => {
  snackbar.value = { show: true, color, text }
}

const projectId = computed(() => String(route.params.id))
const project = computed(() => projectStore.selectedProject)
const canReadFinancial = computed(() => authStore.can('project:project:read_financial'))

const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '')
const resolveFileUrl = url => (url && !url.startsWith('http') ? `${backendOrigin}${url}` : url)

const userOptions = computed(() =>
  coreStore.users.map(u => ({ title: `${u.name} (${u.email})`, value: u._id })),
)

const suppliers = ref([])
const supplierOptions = computed(() =>
  suppliers.value.map(s => ({ title: `${s.name} (${s.code})`, value: s._id })),
)

// ---- Edit Proyek & Tim ----
const editProjectDialog = ref(false)
const editProjectForm = ref({
  name: '',
  siteAddress: '',
  clientPoNumber: '',
  contractValue: 0,
  startDate: '',
  targetEndDate: '',
  teamMemberIds: [],
  notes: '',
})

const openEditProject = () => {
  const p = project.value
  editProjectForm.value = {
    name: p.name || '',
    siteAddress: p.siteAddress || '',
    clientPoNumber: p.clientPoNumber || '',
    contractValue: p.contractValue || 0,
    startDate: p.startDate ? new Date(p.startDate).toISOString().slice(0, 10) : '',
    targetEndDate: p.targetEndDate ? new Date(p.targetEndDate).toISOString().slice(0, 10) : '',
    teamMemberIds: (p.teamMemberIds || []).map(m => m._id || m),
    notes: p.notes || '',
  }
  editProjectDialog.value = true
}

const saveEditProject = async () => {
  submitting.value = true
  try {
    const payload = { ...editProjectForm.value }
    if (!canReadFinancial.value)
      delete payload.contractValue
    await projectService.updateProject(projectId.value, payload)
    editProjectDialog.value = false
    showToast('Data proyek & tim berhasil diperbarui')
    await projectStore.fetchProjectDetail(projectId.value)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memperbarui proyek'), 'error')
  } finally {
    submitting.value = false
  }
}

// ---- Public Share Modal ----
const shareDialog = ref(false)
const shareForm = ref({ isEnabled: false, shareToken: '', expiresAt: '' })

const publicLink = computed(() =>
  shareForm.value.shareToken ? `${window.location.origin}/track/${shareForm.value.shareToken}` : '',
)

const openShareDialog = () => {
  shareForm.value = {
    isEnabled: Boolean(project.value?.publicShare?.isEnabled),
    shareToken: project.value?.publicShare?.shareToken || '',
    expiresAt: project.value?.publicShare?.expiresAt
      ? new Date(project.value.publicShare.expiresAt).toISOString().slice(0, 10)
      : '',
  }
  shareDialog.value = true
}

const savePublicShare = async (regenerateToken = false) => {
  submitting.value = true
  try {
    const res = await projectService.updatePublicShare(projectId.value, {
      isEnabled: shareForm.value.isEnabled,
      regenerateToken,
      expiresAt: shareForm.value.expiresAt || null,
    })
    shareForm.value.shareToken = res.data.shareToken || ''
    shareForm.value.isEnabled = res.data.isEnabled
    showToast(regenerateToken ? 'Token tautan klien diperbarui' : 'Pengaturan link publik disimpan')
    await projectStore.fetchProjectDetail(projectId.value)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memperbarui link publik'), 'error')
  } finally {
    submitting.value = false
  }
}

const copyPublicLink = async () => {
  if (!publicLink.value)
    return
  await navigator.clipboard.writeText(publicLink.value)
  showToast('Link progres klien disalin ke clipboard')
}

const updateProjectStatus = async status => {
  submitting.value = true
  try {
    await projectService.updateProject(projectId.value, { status })
    showToast(`Status proyek diubah ke ${status}`)
    await projectStore.fetchProjectDetail(projectId.value)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengubah status proyek'), 'error')
  } finally {
    submitting.value = false
  }
}

// ---- BoQ (Create + Edit + Delete) ----
const boqDialog = ref(false)
const boqEditId = ref(null)
const boqForm = ref({ itemId: null, itemType: 'product', itemName: '', specification: '', unit: 'unit', plannedQty: 1, notes: '' })

const catalogOptions = computed(() =>
  inventoryStore.items.map(i => ({ title: `${i.sku} — ${i.name}`, value: i._id })),
)

const onSelectCatalogBoq = id => {
  boqForm.value.itemId = id || null
  const found = inventoryStore.items.find(i => i._id === id)
  if (!found)
    return
  boqForm.value.itemType = found.itemType === 'service' ? 'service' : found.itemType === 'consumable' ? 'consumable' : 'product'
  boqForm.value.itemName = found.name
  boqForm.value.specification = [found.brand, found.model, found.description].filter(Boolean).join(' — ')
  boqForm.value.unit = found.unit || 'unit'
}

const openCreateBoq = () => {
  boqEditId.value = null
  boqForm.value = { itemId: null, itemType: 'product', itemName: '', specification: '', unit: 'unit', plannedQty: 1, notes: '' }
  boqDialog.value = true
}

const openEditBoq = item => {
  boqEditId.value = item._id
  boqForm.value = {
    itemId: item.itemId?._id || item.itemId || null,
    itemType: item.itemType || 'product',
    itemName: item.itemName,
    specification: item.specification || '',
    unit: item.unit || 'unit',
    plannedQty: item.plannedQty,
    notes: item.notes || '',
  }
  boqDialog.value = true
}

const submitBoq = async () => {
  submitting.value = true
  try {
    if (boqEditId.value) {
      await projectService.updateBoq(projectId.value, boqEditId.value, boqForm.value)
      showToast('Item BoQ berhasil diperbarui')
    } else {
      await projectService.createBoq(projectId.value, boqForm.value)
      showToast('Item BoQ ditambahkan')
    }
    boqDialog.value = false
    await projectStore.fetchBoq(projectId.value)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan BoQ'), 'error')
  } finally {
    submitting.value = false
  }
}

const deleteBoqItem = async id => {
  try {
    await projectService.deleteBoq(projectId.value, id)
    showToast('Item BoQ dihapus')
    await projectStore.fetchBoq(projectId.value)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus item BoQ'), 'error')
  }
}

// ---- Milestones (Create + Edit + Toggle + Delete) ----
const milestoneDialog = ref(false)
const milestoneEditId = ref(null)
const milestoneForm = ref({ title: '', description: '', dueDate: '', weightPercent: 20, isBillable: false, billingPercent: 0, billingAmount: 0 })

const usedWeight = computed(() =>
  projectStore.milestones.reduce((s, m) => s + (Number(m.weightPercent) || 0), 0),
)

const openCreateMilestone = () => {
  milestoneEditId.value = null
  milestoneForm.value = { title: '', description: '', dueDate: '', weightPercent: 20, isBillable: false, billingPercent: 0, billingAmount: 0 }
  milestoneDialog.value = true
}

const openEditMilestone = m => {
  milestoneEditId.value = m._id
  milestoneForm.value = {
    title: m.title,
    description: m.description || '',
    dueDate: m.dueDate ? new Date(m.dueDate).toISOString().slice(0, 10) : '',
    weightPercent: m.weightPercent || 0,
    isBillable: Boolean(m.isBillable),
    billingPercent: m.billingPercent || 0,
    billingAmount: m.billingAmount || 0,
  }
  milestoneDialog.value = true
}

const submitMilestone = async () => {
  submitting.value = true
  try {
    if (milestoneEditId.value) {
      await projectService.updateMilestone(projectId.value, milestoneEditId.value, milestoneForm.value)
      showToast('Milestone diperbarui')
    } else {
      await projectService.createMilestone(projectId.value, milestoneForm.value)
      showToast('Milestone ditambahkan')
    }
    milestoneDialog.value = false
    await Promise.all([projectStore.fetchMilestones(projectId.value), projectStore.fetchProjectDetail(projectId.value)])
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan milestone'), 'error')
  } finally {
    submitting.value = false
  }
}

const toggleMilestoneStatus = async m => {
  const next = m.status === 'completed' ? 'in_progress' : 'completed'
  try {
    await projectService.updateMilestone(projectId.value, m._id, { status: next })
    showToast(`Milestone "${m.title}" ditandai ${next}`)
    await Promise.all([projectStore.fetchMilestones(projectId.value), projectStore.fetchProjectDetail(projectId.value)])
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengubah status milestone'), 'error')
  }
}

const deleteMilestoneItem = async id => {
  try {
    await projectService.deleteMilestone(projectId.value, id)
    showToast('Milestone dihapus')
    await Promise.all([projectStore.fetchMilestones(projectId.value), projectStore.fetchProjectDetail(projectId.value)])
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus milestone'), 'error')
  }
}

// ---- Tasks (Kanban + Edit Detail + Checklist + Foto Bukti + Delete) ----
const TASK_COLS = [
  { key: 'todo', label: 'To Do', color: 'secondary' },
  { key: 'in_progress', label: 'In Progress', color: 'primary' },
  { key: 'review', label: 'Review', color: 'warning' },
  { key: 'done', label: 'Done', color: 'success' },
]

const taskDialog = ref(false)
const taskEditId = ref(null)
const newChecklistLabel = ref('')
const uploadingTaskPhoto = ref(false)
const taskForm = ref({
  title: '',
  description: '',
  assigneeId: null,
  executorType: 'internal',
  subconSupplierId: null,
  subconSpkNumber: '',
  priority: 'medium',
  dueDate: '',
  checklists: [],
  attachments: [],
})
const draggedTaskId = ref(null)

const tasksByCol = key => projectStore.tasks.filter(t => t.status === key)

const openCreateTask = async () => {
  taskEditId.value = null
  newChecklistLabel.value = ''
  if (!suppliers.value.length)
    suppliers.value = (await inventoryService.getSuppliers({ limit: 100 }).catch(() => ({ data: [] }))).data || []
  taskForm.value = {
    title: '',
    description: '',
    assigneeId: authStore.user?.id || null,
    executorType: 'internal',
    subconSupplierId: null,
    subconSpkNumber: '',
    priority: 'medium',
    dueDate: '',
    checklists: [],
    attachments: [],
  }
  taskDialog.value = true
}

const openEditTask = async task => {
  taskEditId.value = task._id
  newChecklistLabel.value = ''
  if (!suppliers.value.length)
    suppliers.value = (await inventoryService.getSuppliers({ limit: 100 }).catch(() => ({ data: [] }))).data || []
  taskForm.value = {
    title: task.title,
    description: task.description || '',
    assigneeId: task.assigneeId?._id || task.assigneeId || null,
    executorType: task.executorType || 'internal',
    subconSupplierId: task.subconSupplierId?._id || task.subconSupplierId || null,
    subconSpkNumber: task.subconSpkNumber || '',
    priority: task.priority || 'medium',
    dueDate: task.dueDate ? new Date(task.dueDate).toISOString().slice(0, 10) : '',
    checklists: (task.checklists || []).map(c => ({ label: c.label, isDone: Boolean(c.isDone) })),
    attachments: [...(task.attachments || [])],
  }
  taskDialog.value = true
}

const addChecklistItem = () => {
  if (!newChecklistLabel.value.trim())
    return
  taskForm.value.checklists.push({ label: newChecklistLabel.value.trim(), isDone: false })
  newChecklistLabel.value = ''
}

const removeChecklistItem = idx => {
  taskForm.value.checklists.splice(idx, 1)
}

const handleTaskPhotoUpload = async event => {
  const file = event.target?.files?.[0]
  if (!file)
    return
  uploadingTaskPhoto.value = true
  try {
    const res = await coreService.uploadFile(file, 'project')
    taskForm.value.attachments.push(res.data.url)
    showToast('Foto bukti pekerjaan terunggah')
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengunggah foto bukti'), 'error')
  } finally {
    uploadingTaskPhoto.value = false
  }
}

const submitTask = async () => {
  submitting.value = true
  try {
    if (taskEditId.value) {
      await projectService.updateTask(taskEditId.value, taskForm.value)
      showToast('Task berhasil diperbarui')
    } else {
      await projectService.createTask({ ...taskForm.value, projectId: projectId.value })
      showToast('Task berhasil ditambahkan')
    }
    taskDialog.value = false
    await projectStore.fetchTasks({ projectId: projectId.value, limit: 100 })
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan task'), 'error')
  } finally {
    submitting.value = false
  }
}

const deleteTaskItem = async id => {
  try {
    await projectService.deleteTask(id)
    taskDialog.value = false
    showToast('Task berhasil dihapus')
    await projectStore.fetchTasks({ projectId: projectId.value, limit: 100 })
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus task'), 'error')
  }
}

const onDropTaskCol = async colKey => {
  if (!draggedTaskId.value || !authStore.can('project:task:update'))
    return
  const id = draggedTaskId.value
  draggedTaskId.value = null
  try {
    await projectService.updateTaskStatus(id, colKey)
    await projectStore.fetchTasks({ projectId: projectId.value, limit: 100 })
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal memindahkan task'), 'error')
  }
}

// ---- Work Reports (Create + Edit + Delete + Dialog Review PM) ----
const wrDialog = ref(false)
const wrEditId = ref(null)
const wrForm = ref({ workType: 'onsite', startTime: '08:30', endTime: '17:00', workSummary: '', issuesFound: '', nextAction: '', attachments: [] })
const uploadingWr = ref(false)

const reviewDialog = ref(false)
const reviewingWr = ref(null)
const reviewPmNotes = ref('')

const openCreateWr = () => {
  wrEditId.value = null
  wrForm.value = { workType: 'onsite', startTime: '08:30', endTime: '17:00', workSummary: '', issuesFound: '', nextAction: '', attachments: [] }
  wrDialog.value = true
}

const openEditWr = wr => {
  wrEditId.value = wr._id
  wrForm.value = {
    workType: wr.workType || 'onsite',
    startTime: wr.startTime || '',
    endTime: wr.endTime || '',
    workSummary: wr.workSummary || '',
    issuesFound: wr.issuesFound || '',
    nextAction: wr.nextAction || '',
    attachments: [...(wr.attachments || [])],
  }
  wrDialog.value = true
}

const handleWrPhotoUpload = async event => {
  const file = event.target?.files?.[0]
  if (!file)
    return
  uploadingWr.value = true
  try {
    const res = await coreService.uploadFile(file, 'project')
    wrForm.value.attachments.push(res.data.url)
    showToast('Foto dokumentasi terunggah')
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengunggah foto'), 'error')
  } finally {
    uploadingWr.value = false
  }
}

const submitWorkReport = async () => {
  submitting.value = true
  try {
    if (wrEditId.value) {
      await projectService.updateWorkReport(projectId.value, wrEditId.value, wrForm.value)
      showToast('Work report berhasil diperbarui')
    } else {
      await projectService.createWorkReport(projectId.value, wrForm.value)
      showToast('Work report berhasil dikirim')
    }
    wrDialog.value = false
    await projectStore.fetchWorkReports(projectId.value)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan work report'), 'error')
  } finally {
    submitting.value = false
  }
}

const deleteWrItem = async wr => {
  try {
    await projectService.deleteWorkReport(projectId.value, wr._id)
    showToast('Work report dihapus')
    await projectStore.fetchWorkReports(projectId.value)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus work report'), 'error')
  }
}

const openReviewDialog = wr => {
  reviewingWr.value = wr
  reviewPmNotes.value = wr.pmNotes || ''
  reviewDialog.value = true
}

const submitReviewWr = async () => {
  submitting.value = true
  try {
    await projectService.reviewWorkReport(projectId.value, reviewingWr.value._id, { pmNotes: reviewPmNotes.value })
    reviewDialog.value = false
    showToast('Work report ditandai Reviewed (tampil di Micro-site Klien)')
    await projectStore.fetchWorkReports(projectId.value)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal review work report'), 'error')
  } finally {
    submitting.value = false
  }
}

// ---- BAST (Create + Edit Draft + PDF + Sign) ----
const bastDialog = ref(false)
const bastEditId = ref(null)
const bastForm = ref({ isFinal: true, clientRepresentativeName: '', clientRepresentativeRole: '', summary: '', punchListNotes: '', warrantyMonths: 12, supportingDocs: [] })
const bastSupportingPool = ref({ clientPoNumber: '', clientPoUrl: null, deliveryOrders: [], workReportPhotos: [] })
const supportingDocDraft = ref({ docType: 'test_commissioning', title: '', fileUrl: '' })
const uploadingSupportingDoc = ref(false)
const workReportPhotoDialog = ref(false)
const selectedWrPhotos = ref([])

const PHOTO_STAGE_PRESETS = [
  'Material On Site',
  'Pekerjaan Instalasi',
  'Konfigurasi',
  'Terminasi',
  'Test Commissioning',
]

const signDialog = ref(false)
const signingBast = ref(null)
const signedFileUrl = ref('')
const uploadingBast = ref(false)

const supportingDocTypeLabel = t => ({
  spk_po: 'Copy SPK / PO',
  delivery_order: 'Delivery Order (DO)',
  test_commissioning: 'Test & Commissioning',
  photo_evidence: 'Dokumentasi Foto',
  other: 'Dokumen Lainnya',
}[t] || t)

const loadBastSupportingPool = async () => {
  if (!authStore.can('project:bast:read')) return
  try {
    const res = await projectService.getBastSupportingPool(projectId.value)
    bastSupportingPool.value = res.data || bastSupportingPool.value
  } catch {
    // ignore
  }
}

const attachPoolDocToBast = (docType, title, fileUrl) => {
  if (!fileUrl) return
  if (bastForm.value.supportingDocs.some(d => d.fileUrl === fileUrl)) {
    showToast('Dokumen tersebut sudah dilampirkan', 'info')
    return
  }
  bastForm.value.supportingDocs.push({ docType, title, fileUrl })
}

const handleSupportingDocUpload = async event => {
  const files = Array.from(event.target?.files || [])
  if (!files.length) return
  uploadingSupportingDoc.value = true
  let uploadedCount = 0
  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      const res = await coreService.uploadFile(file, 'project')
      const url = res.data?.url || ''
      if (url) {
        const baseTitle = supportingDocDraft.value.title.trim() || supportingDocTypeLabel(supportingDocDraft.value.docType)
        const title = files.length > 1 ? `${baseTitle} (${i + 1})` : baseTitle
        bastForm.value.supportingDocs.push({
          docType: supportingDocDraft.value.docType,
          title,
          fileUrl: url,
        })
        uploadedCount += 1
      }
    }
    if (uploadedCount > 0) {
      supportingDocDraft.value.title = ''
      showToast(`${uploadedCount} lampiran berhasil ditambahkan`)
    }
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengunggah dokumen pendukung'), 'error')
  } finally {
    uploadingSupportingDoc.value = false
    if (event.target) event.target.value = ''
  }
}

const openWorkReportPhotoPicker = () => {
  selectedWrPhotos.value = []
  workReportPhotoDialog.value = true
}

const confirmWorkReportPhotos = () => {
  let added = 0
  for (const photo of selectedWrPhotos.value) {
    if (bastForm.value.supportingDocs.some(d => d.fileUrl === photo.fileUrl))
      continue
    bastForm.value.supportingDocs.push({
      docType: 'photo_evidence',
      title: `${photo.reportNumber} — ${(photo.workSummary || 'Dokumentasi').trim()}`,
      fileUrl: photo.fileUrl,
    })
    added += 1
  }
  workReportPhotoDialog.value = false
  if (added > 0)
    showToast(`${added} foto Work Report dilampirkan ke BAST`)
}

const removeSupportingDoc = idx => {
  bastForm.value.supportingDocs.splice(idx, 1)
}

const autoAttachPoolDocs = () => {
  if (bastSupportingPool.value.clientPoUrl) {
    const existsPo = bastForm.value.supportingDocs.some(d => d.fileUrl === bastSupportingPool.value.clientPoUrl)
    if (!existsPo) {
      bastForm.value.supportingDocs.push({
        docType: 'spk_po',
        title: `Copy PO/SPK (${bastSupportingPool.value.clientPoNumber || 'Klien'})`,
        fileUrl: bastSupportingPool.value.clientPoUrl,
      })
    }
  }
  for (const doItem of (bastSupportingPool.value.deliveryOrders || [])) {
    if (!doItem.signedDeliveryOrderUrl) continue
    const existsDo = bastForm.value.supportingDocs.some(d => d.fileUrl === doItem.signedDeliveryOrderUrl)
    if (!existsDo) {
      bastForm.value.supportingDocs.push({
        docType: 'delivery_order',
        title: `DO ${doItem.movementNumber}${doItem.receivedBy ? ` (${doItem.receivedBy})` : ''}`,
        fileUrl: doItem.signedDeliveryOrderUrl,
      })
    }
  }
}

const openCreateBast = async () => {
  bastEditId.value = null
  bastForm.value = { isFinal: true, clientRepresentativeName: '', clientRepresentativeRole: '', summary: '', punchListNotes: '', warrantyMonths: 12, supportingDocs: [] }
  bastDialog.value = true
  await loadBastSupportingPool()
  autoAttachPoolDocs()
}

const openEditBast = async b => {
  bastEditId.value = b._id
  bastForm.value = {
    isFinal: Boolean(b.isFinal),
    clientRepresentativeName: b.clientRepresentativeName || '',
    clientRepresentativeRole: b.clientRepresentativeRole || '',
    summary: b.summary || '',
    punchListNotes: b.punchListNotes || '',
    warrantyMonths: b.warrantyMonths ?? 12,
    supportingDocs: Array.isArray(b.supportingDocs) ? b.supportingDocs.map(d => ({ ...d })) : [],
  }
  bastDialog.value = true
  await loadBastSupportingPool()
}

const submitBast = async () => {
  submitting.value = true
  try {
    if (bastEditId.value) {
      await projectService.updateBast(projectId.value, bastEditId.value, bastForm.value)
      showToast('Draft BAST berhasil diperbarui')
    } else {
      await projectService.createBast(projectId.value, bastForm.value)
      showToast('Draft BAST berhasil dibuat')
    }
    bastDialog.value = false
    await projectStore.fetchBast(projectId.value)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan BAST'), 'error')
  } finally {
    submitting.value = false
  }
}

const deleteDraftBast = async b => {
  if (!window.confirm(`Hapus draft ${b.bastNumber}?`))
    return
  try {
    await projectService.deleteBast(projectId.value, b._id)
    showToast(`Draft ${b.bastNumber} berhasil dihapus`)
    await projectStore.fetchBast(projectId.value)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menghapus draft BAST'), 'error')
  }
}

const downloadBastPdf = async bast => {
  try {
    const res = await projectService.downloadBastPdf(projectId.value, bast._id)
    const blob = new Blob([res.data], { type: 'application/pdf' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${bast.bastNumber.replace(/\//g, '-')}.pdf`
    link.click()
    window.URL.revokeObjectURL(url)
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengunduh PDF BAST'), 'error')
  }
}

const openSignDialog = bast => {
  signingBast.value = bast
  signedFileUrl.value = ''
  signDialog.value = true
}

const handleBastScanUpload = async event => {
  const file = event.target?.files?.[0]
  if (!file)
    return
  uploadingBast.value = true
  try {
    const res = await coreService.uploadFile(file, 'project')
    signedFileUrl.value = res.data.url
    showToast('Scan BAST berhasil diunggah')
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengunggah scan BAST'), 'error')
  } finally {
    uploadingBast.value = false
  }
}

const submitSignBast = async () => {
  if (!signedFileUrl.value) {
    showToast('Upload file scan BAST bertanda tangan terlebih dahulu', 'error')
    return
  }
  submitting.value = true
  try {
    await projectService.signBast(projectId.value, signingBast.value._id, { signedFileUrl: signedFileUrl.value })
    signDialog.value = false
    showToast('BAST berhasil ditandai Signed & masa garansi diperbarui')
    await Promise.all([projectStore.fetchBast(projectId.value), projectStore.fetchProjectDetail(projectId.value)])
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menandai BAST signed'), 'error')
  } finally {
    submitting.value = false
  }
}

const loadAll = async () => {
  await projectStore.fetchProjectDetail(projectId.value)
  const tasks = [
    projectStore.fetchBoq(projectId.value),
    projectStore.fetchMilestones(projectId.value),
    projectStore.fetchTasks({ projectId: projectId.value, limit: 100 }),
    projectStore.fetchWorkReports(projectId.value),
    projectStore.fetchBast(projectId.value),
    inventoryStore.fetchItems({ limit: 100, isActive: true }),
    authStore.can('core:user:read') ? coreStore.fetchUsers({ limit: 100 }) : Promise.resolve(),
  ]
  if (canReadFinancial.value || authStore.can('finance:report:read')) {
    tasks.push(loadProjectBudgetPnl())
  } else {
    syncBudgetFormFromProject()
  }
  await Promise.allSettled(tasks)
}

// ---- RAB / Cost Budget Proyek (4 Pos) ----
const projectPnl = ref(null)
const savingBudget = ref(false)
const budgetForm = ref({
  material: 0,
  subcon: 0,
  cashAdvance: 0,
  expense: 0,
  notes: '',
})

const syncBudgetFormFromProject = () => {
  const cb = project.value?.costBudget || {}
  budgetForm.value = {
    material: Number(cb.material || 0),
    subcon: Number(cb.subcon || 0),
    cashAdvance: Number(cb.cashAdvance || 0),
    expense: Number(cb.expense || 0),
    notes: cb.notes || '',
  }
}

const loadProjectBudgetPnl = async () => {
  syncBudgetFormFromProject()
  if (!authStore.can('finance:report:read'))
    return
  try {
    const res = await financeService.getSingleProjectPnl(projectId.value)
    projectPnl.value = res.data || null
  } catch {
    projectPnl.value = null
  }
}

const totalRab = computed(() =>
  (Number(budgetForm.value.material) || 0)
  + (Number(budgetForm.value.subcon) || 0)
  + (Number(budgetForm.value.cashAdvance) || 0)
  + (Number(budgetForm.value.expense) || 0),
)

const totalActualCost = computed(() => Number(projectPnl.value?.totalCost || 0))
const estimatedMarginAmount = computed(() => (Number(project.value?.contractValue || 0) - totalRab.value))

const rabRows = computed(() => {
  const pnl = projectPnl.value || {}
  return [
    { key: 'material', label: 'HPP Material / Perangkat', budget: Number(budgetForm.value.material || 0), actual: Number(pnl.hppMaterial || 0) },
    { key: 'subcon', label: 'Jasa Subkon', budget: Number(budgetForm.value.subcon || 0), actual: Number(pnl.hppSubcon || 0) },
    { key: 'cashAdvance', label: 'Operasional Lapangan / Kasbon', budget: Number(budgetForm.value.cashAdvance || 0), actual: Number(pnl.cashAdvanceSettled || 0) },
    { key: 'expense', label: 'Reimburse & Expense Proyek', budget: Number(budgetForm.value.expense || 0), actual: Number(pnl.projectExpenses || 0) },
  ].map(r => {
    const pct = r.budget > 0 ? Math.round((r.actual / r.budget) * 100) : 0
    return {
      ...r,
      remaining: r.budget - r.actual,
      pct,
      isOver: r.budget > 0 && r.actual > r.budget,
    }
  })
})

const saveProjectBudget = async () => {
  savingBudget.value = true
  try {
    await projectService.updateProject(projectId.value, {
      costBudget: {
        material: Number(budgetForm.value.material || 0),
        subcon: Number(budgetForm.value.subcon || 0),
        cashAdvance: Number(budgetForm.value.cashAdvance || 0),
        expense: Number(budgetForm.value.expense || 0),
        notes: budgetForm.value.notes || '',
      },
    })
    showToast('Draft RAB proyek berhasil disimpan. Ajukan approval Director sebelum pengeluaran dilakukan.')
    await projectStore.fetchProjectDetail(projectId.value)
    await loadProjectBudgetPnl()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyimpan RAB proyek'), 'error')
  } finally {
    savingBudget.value = false
  }
}

const rabStatus = computed(() => project.value?.costBudget?.status || 'draft')
const rabStatusMeta = computed(() => {
  const map = {
    draft: { label: 'Draft (Belum Diajukan)', color: 'secondary' },
    pending_approval: { label: 'Menunggu Approval Director', color: 'warning' },
    approved: { label: 'Disetujui Director', color: 'success' },
    rejected: { label: 'Ditolak Director', color: 'error' },
  }
  return map[rabStatus.value] || map.draft
})

const canApproveRab = computed(() => authStore.can('core:dashboard:executive'))
const rejectRabDialog = ref(false)
const rejectRabNote = ref('')

const handleSubmitRab = async () => {
  savingBudget.value = true
  try {
    await projectService.submitProjectRab(projectId.value)
    showToast('RAB proyek berhasil diajukan ke Director')
    await projectStore.fetchProjectDetail(projectId.value)
    await loadProjectBudgetPnl()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal mengajukan RAB'), 'error')
  } finally {
    savingBudget.value = false
  }
}

const handleApproveRab = async () => {
  savingBudget.value = true
  try {
    await projectService.approveProjectRab(projectId.value, { note: 'Disetujui' })
    showToast('RAB proyek disetujui Director. Pengeluaran proyek kini diizinkan.')
    await projectStore.fetchProjectDetail(projectId.value)
    await loadProjectBudgetPnl()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menyetujui RAB'), 'error')
  } finally {
    savingBudget.value = false
  }
}

const handleRejectRab = async () => {
  if (!rejectRabNote.value.trim() || rejectRabNote.value.trim().length < 3) {
    showToast('Alasan penolakan minimal 3 karakter', 'error')
    return
  }
  savingBudget.value = true
  try {
    await projectService.rejectProjectRab(projectId.value, { note: rejectRabNote.value.trim() })
    rejectRabDialog.value = false
    rejectRabNote.value = ''
    showToast('RAB proyek ditolak')
    await projectStore.fetchProjectDetail(projectId.value)
    await loadProjectBudgetPnl()
  } catch (err) {
    showToast(getErrorMessage(err, 'Gagal menolak RAB'), 'error')
  } finally {
    savingBudget.value = false
  }
}

const calculateMaterialBudgetFromBoq = () => {
  const boqs = projectStore.boqItems || []
  if (!boqs.length) {
    showToast('BoQ proyek masih kosong', 'warning')
    return
  }

  let total = 0
  let counted = 0
  let unpriced = 0

  for (const boq of boqs) {
    if (boq.itemType === 'service')
      continue

    const qty = Number(boq.plannedQty || 0)
    const itemRefId = boq.itemId?._id || boq.itemId
    const catalogItem = itemRefId ? inventoryStore.items.find(it => it._id === itemRefId) : null
    const unitCost = Number(catalogItem?.averageCost || boq.itemId?.averageCost || catalogItem?.recommendedPrice || 0)

    if (unitCost > 0) {
      total += Math.round(qty * unitCost)
      counted += 1
    } else {
      unpriced += 1
    }
  }

  if (counted === 0) {
    showToast('Belum ada item barang di BoQ yang terhubung ke katalog/harga modal', 'warning')
    return
  }

  budgetForm.value.material = total
  const msg = unpriced > 0
    ? `Estimasi Material dihitung dari ${counted} item BoQ (${unpriced} item belum punya harga). Klik Simpan RAB untuk menerapkan.`
    : `Estimasi Material dihitung dari ${counted} item BoQ. Klik Simpan RAB untuk menerapkan.`
  showToast(msg, 'info')
}

onMounted(loadAll)
</script>

<template>
  <section>
    <div class="d-flex flex-wrap justify-space-between align-center gap-3 mb-4">
      <VBtn
        variant="tonal"
        prepend-icon="tabler-arrow-left"
        to="/project/projects"
      >
        Kembali ke Daftar Proyek
      </VBtn>

      <div
        v-if="project"
        class="d-flex flex-wrap gap-2"
      >
        <VBtn
          v-if="authStore.can('project:project:update')"
          variant="tonal"
          prepend-icon="tabler-edit"
          @click="openEditProject"
        >
          Edit Proyek &amp; Tim
        </VBtn>
        <VBtn
          v-if="authStore.can('project:project:update')"
          variant="tonal"
          color="info"
          prepend-icon="tabler-share"
          @click="openShareDialog"
        >
          Bagikan Link Klien
        </VBtn>
        <VBtn
          v-if="authStore.can('project:project:update') && project.status === 'planning'"
          color="primary"
          @click="updateProjectStatus('in_progress')"
        >
          Mulai Proyek
        </VBtn>
        <VBtn
          v-if="authStore.can('project:project:update') && project.status === 'in_progress'"
          color="success"
          @click="updateProjectStatus('completed')"
        >
          Selesaikan Proyek
        </VBtn>
      </div>
    </div>

    <VProgressLinear
      v-if="projectStore.loading"
      indeterminate
      color="primary"
      class="mb-4"
    />

    <template v-if="project">
      <VCard class="mb-4">
        <VCardText class="d-flex flex-wrap justify-space-between align-center gap-4">
          <div>
            <div class="d-flex align-center gap-2 mb-1">
              <span class="text-caption text-disabled">{{ project.projectNumber }}</span>
              <VChip
                size="x-small"
                color="primary"
                class="text-uppercase"
              >
                {{ project.status }}
              </VChip>
            </div>
            <h4 class="text-h4">
              {{ project.name }}
            </h4>
            <div class="text-body-2 text-medium-emphasis">
              {{ project.clientId?.companyName || '-' }} • PM: {{ project.pmId?.name || '-' }}
            </div>
          </div>

          <div style="min-width: 220px;">
            <div class="d-flex justify-space-between text-body-2 mb-1">
              <span>Progres Keseluruhan</span>
              <strong>{{ project.progressPercent || 0 }}%</strong>
            </div>
            <VProgressLinear
              :model-value="project.progressPercent || 0"
              color="primary"
              height="10"
              rounded
            />
          </div>
        </VCardText>
      </VCard>

      <VTabs
        v-model="activeTab"
        class="v-tabs-pill mb-4"
      >
        <VTab value="overview">
          Overview
        </VTab>
        <VTab
          v-if="canReadFinancial || authStore.can('finance:report:read')"
          value="rab"
        >
          RAB / Anggaran
        </VTab>
        <VTab value="boq">
          BoQ ({{ projectStore.boqItems.length }})
        </VTab>
        <VTab value="milestones">
          Milestones ({{ projectStore.milestones.length }})
        </VTab>
        <VTab value="tasks">
          Tasks Kanban ({{ projectStore.tasks.length }})
        </VTab>
        <VTab value="work_reports">
          Work Reports ({{ projectStore.workReports.length }})
        </VTab>
        <VTab value="bast">
          BAST ({{ projectStore.bastList.length }})
        </VTab>
      </VTabs>

      <VWindow v-model="activeTab">
        <!-- TAB OVERVIEW -->
        <VWindowItem value="overview">
          <VCard>
            <VCardText>
              <VRow>
                <VCol
                  cols="12"
                  md="6"
                  class="d-flex flex-column gap-2 text-body-2"
                >
                  <div><strong>Tipe Proyek:</strong> {{ project.projectType }}</div>
                  <div><strong>No. PO / SPK Klien:</strong> {{ project.clientPoNumber || '-' }}</div>
                  <div><strong>Alamat Site:</strong> {{ project.siteAddress || '-' }}</div>
                  <div v-if="canReadFinancial">
                    <strong>Nilai Kontrak:</strong> {{ formatCurrency(project.contractValue) }}
                  </div>
                </VCol>
                <VCol
                  cols="12"
                  md="6"
                  class="d-flex flex-column gap-2 text-body-2"
                >
                  <div><strong>Tanggal Mulai:</strong> {{ formatDate(project.startDate) }}</div>
                  <div><strong>Target Selesai:</strong> {{ formatDate(project.targetEndDate) }}</div>
                  <div><strong>Selesai Aktual:</strong> {{ formatDate(project.actualEndDate) }}</div>
                  <div><strong>Garansi Sampai:</strong> {{ formatDate(project.warrantyEndDate) }}</div>
                </VCol>
              </VRow>
              <VDivider class="my-4" />
              <div class="text-body-2 mb-2">
                <strong>Tim Teknisi / Engineer:</strong>
              </div>
              <div class="d-flex flex-wrap gap-2">
                <VChip
                  v-for="m in project.teamMemberIds || []"
                  :key="m._id"
                  size="small"
                  color="primary"
                  variant="tonal"
                >
                  {{ m.name }}
                </VChip>
                <span
                  v-if="!project.teamMemberIds?.length"
                  class="text-disabled text-body-2"
                >Belum ada teknisi ditugaskan</span>
              </div>
            </VCardText>
          </VCard>
        </VWindowItem>

        <!-- TAB BOQ -->
        <VWindowItem value="boq">
          <VCard>
            <VCardText class="d-flex justify-space-between align-center">
              <h6 class="text-h6">
                Bill of Quantities (Rencana Kebutuhan Barang)
              </h6>
              <VBtn
                v-if="authStore.can('project:boq:create')"
                size="small"
                prepend-icon="tabler-plus"
                @click="openCreateBoq"
              >
                Tambah Item BoQ
              </VBtn>
            </VCardText>
            <VTable>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Tipe</th>
                  <th class="text-end">
                    Planned Qty
                  </th>
                  <th class="text-end">
                    Issued Qty (Gudang)
                  </th>
                  <th class="text-end">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="item in projectStore.boqItems"
                  :key="item._id"
                >
                  <td>
                    <div class="font-weight-medium">
                      {{ item.itemName }}
                    </div>
                    <div class="text-caption text-medium-emphasis">
                      {{ item.specification || '-' }}
                    </div>
                  </td>
                  <td>{{ item.itemType }}</td>
                  <td class="text-end">
                    {{ item.plannedQty }} {{ item.unit }}
                  </td>
                  <td class="text-end">
                    <VChip
                      size="x-small"
                      :color="item.issuedQty >= item.plannedQty ? 'success' : 'warning'"
                    >
                      {{ item.issuedQty }} {{ item.unit }}
                    </VChip>
                  </td>
                  <td class="text-end">
                    <VBtn
                      v-if="authStore.can('project:boq:update')"
                      icon
                      size="small"
                      variant="text"
                      @click="openEditBoq(item)"
                    >
                      <VIcon icon="tabler-edit" />
                    </VBtn>
                    <VBtn
                      v-if="authStore.can('project:boq:delete') && item.issuedQty === 0"
                      icon
                      size="small"
                      variant="text"
                      color="error"
                      @click="deleteBoqItem(item._id)"
                    >
                      <VIcon icon="tabler-trash" />
                    </VBtn>
                  </td>
                </tr>
                <tr v-if="!projectStore.boqItems.length">
                  <td
                    colspan="5"
                    class="text-center py-6 text-medium-emphasis"
                  >
                    Belum ada item BoQ.
                  </td>
                </tr>
              </tbody>
            </VTable>
          </VCard>
        </VWindowItem>

        <!-- TAB MILESTONES -->
        <VWindowItem value="milestones">
          <VCard>
            <VCardText class="d-flex justify-space-between align-center">
              <div>
                <h6 class="text-h6">
                  Milestone &amp; Termin Penagihan
                </h6>
                <span class="text-caption text-medium-emphasis">Total bobot terpakai: {{ usedWeight }}% / 100%</span>
              </div>
              <VBtn
                v-if="authStore.can('project:milestone:create')"
                size="small"
                prepend-icon="tabler-plus"
                @click="openCreateMilestone"
              >
                Tambah Milestone
              </VBtn>
            </VCardText>
            <VTable>
              <thead>
                <tr>
                  <th>Milestone</th>
                  <th>Due Date</th>
                  <th class="text-end">
                    Bobot
                  </th>
                  <th v-if="canReadFinancial">
                    Termin / Billable
                  </th>
                  <th>Status</th>
                  <th class="text-end">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="m in projectStore.milestones"
                  :key="m._id"
                >
                  <td>
                    <div class="font-weight-medium">
                      {{ m.title }}
                    </div>
                    <div class="text-caption text-medium-emphasis">
                      {{ m.description || '-' }}
                    </div>
                  </td>
                  <td>{{ formatDate(m.dueDate) }}</td>
                  <td class="text-end">
                    {{ m.weightPercent }}%
                  </td>
                  <td v-if="canReadFinancial">
                    <VChip
                      v-if="m.isBillable"
                      size="small"
                      color="info"
                      variant="tonal"
                    >
                      {{ m.billingPercent }}% • {{ formatCurrency(m.billingAmount) }}
                    </VChip>
                    <span
                      v-else
                      class="text-disabled"
                    >-</span>
                  </td>
                  <td>
                    <VChip
                      size="small"
                      :color="m.status === 'completed' ? 'success' : 'warning'"
                      variant="tonal"
                    >
                      {{ m.status }}
                    </VChip>
                  </td>
                  <td class="text-end">
                    <VBtn
                      v-if="authStore.can('project:milestone:update')"
                      size="x-small"
                      variant="tonal"
                      class="me-1"
                      :color="m.status === 'completed' ? 'warning' : 'success'"
                      @click="toggleMilestoneStatus(m)"
                    >
                      {{ m.status === 'completed' ? 'Buka' : 'Selesai' }}
                    </VBtn>
                    <VBtn
                      v-if="authStore.can('project:milestone:update')"
                      icon
                      size="small"
                      variant="text"
                      @click="openEditMilestone(m)"
                    >
                      <VIcon icon="tabler-edit" />
                    </VBtn>
                    <VBtn
                      v-if="authStore.can('project:milestone:delete')"
                      icon
                      size="small"
                      variant="text"
                      color="error"
                      @click="deleteMilestoneItem(m._id)"
                    >
                      <VIcon icon="tabler-trash" />
                    </VBtn>
                  </td>
                </tr>
                <tr v-if="!projectStore.milestones.length">
                  <td
                    colspan="6"
                    class="text-center py-6 text-medium-emphasis"
                  >
                    Belum ada milestone.
                  </td>
                </tr>
              </tbody>
            </VTable>
          </VCard>
        </VWindowItem>

        <!-- TAB TASKS KANBAN -->
        <VWindowItem value="tasks">
          <div class="d-flex justify-space-between align-center mb-3">
            <div>
              <h6 class="text-h6">
                Kanban Task Teknisi
              </h6>
              <span class="text-caption text-medium-emphasis">Klik kartu untuk edit checklist &amp; upload foto bukti, atau seret antar kolom.</span>
            </div>
            <VBtn
              v-if="authStore.can('project:task:create')"
              size="small"
              prepend-icon="tabler-plus"
              @click="openCreateTask"
            >
              Tambah Task
            </VBtn>
          </div>
          <div class="d-flex gap-4 overflow-x-auto pb-2">
            <div
              v-for="col in TASK_COLS"
              :key="col.key"
              class="flex-shrink-0"
              style="width: 270px;"
              @dragover.prevent
              @drop="onDropTaskCol(col.key)"
            >
              <VCard variant="tonal">
                <VCardText class="pa-3">
                  <div class="d-flex align-center gap-2 mb-3">
                    <VChip
                      size="small"
                      :color="col.color"
                    >
                      {{ col.label }}
                    </VChip>
                    <span class="text-caption">({{ tasksByCol(col.key).length }})</span>
                  </div>
                  <div class="d-flex flex-column gap-2">
                    <VCard
                      v-for="task in tasksByCol(col.key)"
                      :key="task._id"
                      draggable="true"
                      class="cursor-pointer"
                      @dragstart="draggedTaskId = task._id"
                      @click="openEditTask(task)"
                    >
                      <VCardText class="pa-3">
                        <div class="font-weight-semibold mb-1">
                          {{ task.title }}
                        </div>
                        <div class="text-caption text-medium-emphasis mb-1">
                          PIC: {{ task.assigneeId?.name || '-' }}
                        </div>
                        <div
                          v-if="task.checklists?.length"
                          class="text-caption text-info mb-1"
                        >
                          <VIcon
                            icon="tabler-checklist"
                            size="14"
                            class="me-1"
                          />
                          {{ task.checklists.filter(c => c.isDone).length }}/{{ task.checklists.length }} subtask
                        </div>
                        <div class="d-flex justify-space-between align-center">
                          <VChip
                            size="x-small"
                            variant="outlined"
                            class="text-uppercase"
                          >
                            {{ task.priority }}
                          </VChip>
                          <span class="text-caption text-disabled">{{ formatDate(task.dueDate) }}</span>
                        </div>
                      </VCardText>
                    </VCard>
                  </div>
                </VCardText>
              </VCard>
            </div>
          </div>
        </VWindowItem>

        <!-- TAB WORK REPORTS -->
        <VWindowItem value="work_reports">
          <VCard>
            <VCardText class="d-flex justify-space-between align-center">
              <h6 class="text-h6">
                Work Report Teknisi Lapangan
              </h6>
              <VBtn
                v-if="authStore.can('project:work_report:create')"
                size="small"
                prepend-icon="tabler-plus"
                @click="openCreateWr"
              >
                Buat Work Report
              </VBtn>
            </VCardText>
            <VDivider />
            <VCardText>
              <div
                v-for="wr in projectStore.workReports"
                :key="wr._id"
                class="mb-4 pa-4 rounded border"
              >
                <div class="d-flex justify-space-between align-center flex-wrap gap-2 mb-2">
                  <div class="d-flex align-center gap-2">
                    <strong>{{ wr.reportNumber }}</strong>
                    <VChip
                      size="x-small"
                      color="info"
                      variant="tonal"
                    >
                      {{ wr.workType }}
                    </VChip>
                    <VChip
                      size="x-small"
                      :color="wr.status === 'reviewed' ? 'success' : 'warning'"
                    >
                      {{ wr.status }}
                    </VChip>
                  </div>
                  <div class="d-flex align-center gap-1">
                    <span class="text-caption text-disabled me-2">{{ formatDate(wr.reportDate) }} • {{ wr.technicianId?.name }}</span>
                    <VBtn
                      v-if="wr.status === 'submitted' && authStore.can('project:work_report:update')"
                      icon
                      size="x-small"
                      variant="text"
                      @click="openEditWr(wr)"
                    >
                      <VIcon icon="tabler-edit" />
                    </VBtn>
                    <VBtn
                      v-if="wr.status === 'submitted' && authStore.can('project:work_report:delete')"
                      icon
                      size="x-small"
                      variant="text"
                      color="error"
                      @click="deleteWrItem(wr)"
                    >
                      <VIcon icon="tabler-trash" />
                    </VBtn>
                    <VBtn
                      v-if="wr.status === 'submitted' && authStore.can('project:work_report:approve')"
                      size="x-small"
                      color="success"
                      @click="openReviewDialog(wr)"
                    >
                      Review PM
                    </VBtn>
                  </div>
                </div>
                <p class="text-body-2 mb-1">
                  {{ wr.workSummary }}
                </p>
                <div
                  v-if="wr.issuesFound"
                  class="text-caption text-error"
                >
                  Kendala: {{ wr.issuesFound }}
                </div>
                <div
                  v-if="wr.pmNotes"
                  class="text-caption text-info mt-1"
                >
                  Catatan PM: {{ wr.pmNotes }}
                </div>
                <div
                  v-if="wr.attachments?.length"
                  class="d-flex flex-wrap gap-2 mt-2"
                >
                  <a
                    v-for="(att, i) in wr.attachments"
                    :key="i"
                    :href="resolveFileUrl(att)"
                    target="_blank"
                    class="text-caption text-primary"
                  >
                    Lampiran {{ i + 1 }} ↗
                  </a>
                </div>
              </div>
              <div
                v-if="!projectStore.workReports.length"
                class="text-center py-6 text-medium-emphasis"
              >
                Belum ada laporan kerja teknisi.
              </div>
            </VCardText>
          </VCard>
        </VWindowItem>

        <!-- TAB BAST -->
        <VWindowItem value="bast">
          <VCard>
            <VCardText class="d-flex justify-space-between align-center">
              <h6 class="text-h6">
                Berita Acara Serah Terima (BAST)
              </h6>
              <VBtn
                v-if="authStore.can('project:bast:create')"
                size="small"
                prepend-icon="tabler-plus"
                @click="openCreateBast"
              >
                Buat Draft BAST
              </VBtn>
            </VCardText>
            <VTable>
              <thead>
                <tr>
                  <th>No. BAST</th>
                  <th>Jenis</th>
                  <th>Perwakilan Klien</th>
                  <th>Garansi</th>
                  <th>Status</th>
                  <th class="text-end">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="b in projectStore.bastList"
                  :key="b._id"
                >
                  <td class="font-weight-medium">
                    <div>{{ b.bastNumber }}</div>
                    <div v-if="b.supportingDocs?.length" class="d-flex flex-wrap gap-1 mt-1">
                      <VChip
                        v-for="(doc, i) in b.supportingDocs"
                        :key="i"
                        size="x-small"
                        color="info"
                        variant="tonal"
                        :href="resolveFileUrl(doc.fileUrl)"
                        target="_blank"
                      >
                        {{ doc.title }}
                      </VChip>
                    </div>
                  </td>
                  <td>{{ b.isFinal ? 'Final' : 'Parsial' }}</td>
                  <td>{{ b.clientRepresentativeName }} ({{ b.clientRepresentativeRole || '-' }})</td>
                  <td>{{ b.warrantyMonths }} bulan</td>
                  <td>
                    <VChip
                      size="small"
                      :color="b.status === 'signed' ? 'success' : 'warning'"
                      variant="tonal"
                    >
                      {{ b.status }}
                    </VChip>
                  </td>
                  <td class="text-end">
                    <VBtn
                      v-if="b.status === 'draft' && authStore.can('project:bast:update')"
                      size="x-small"
                      variant="tonal"
                      class="me-1"
                      prepend-icon="tabler-edit"
                      @click="openEditBast(b)"
                    >
                      Edit Draft
                    </VBtn>
                    <VBtn
                      v-if="authStore.can('project:bast:export')"
                      size="x-small"
                      variant="tonal"
                      class="me-1"
                      prepend-icon="tabler-file-type-pdf"
                      @click="downloadBastPdf(b)"
                    >
                      PDF
                    </VBtn>
                    <VBtn
                      v-if="b.status !== 'signed' && authStore.can('project:bast:approve')"
                      size="x-small"
                      color="success"
                      class="me-1"
                      @click="openSignDialog(b)"
                    >
                      Upload Scan Signed
                    </VBtn>
                    <VBtn
                      v-if="b.status === 'draft' && authStore.can('project:bast:update')"
                      size="x-small"
                      color="error"
                      variant="tonal"
                      icon="tabler-trash"
                      @click="deleteDraftBast(b)"
                    />
                  </td>
                </tr>
                <tr v-if="!projectStore.bastList.length">
                  <td
                    colspan="6"
                    class="text-center py-6 text-medium-emphasis"
                  >
                    Belum ada dokumen BAST.
                  </td>
                </tr>
              </tbody>
            </VTable>
          </VCard>
        </VWindowItem>

        <!-- TAB RAB / ANGGARAN BIAYA -->
        <VWindowItem
          v-if="canReadFinancial || authStore.can('finance:report:read')"
          value="rab"
        >
          <VCard class="mb-4">
            <VCardText class="d-flex flex-wrap justify-space-between align-center gap-3 py-3">
              <div class="d-flex flex-wrap align-center gap-2">
                <span class="font-weight-semibold">Status RAB:</span>
                <VChip
                  :color="rabStatusMeta.color"
                  size="small"
                  variant="tonal"
                >
                  {{ rabStatusMeta.label }}
                </VChip>
                <span
                  v-if="project.costBudget?.reviewedBy?.name"
                  class="text-caption text-medium-emphasis"
                >
                  • Oleh {{ project.costBudget.reviewedBy.name }}
                </span>
              </div>

              <div class="d-flex flex-wrap gap-2">
                <VBtn
                  v-if="['draft', 'rejected'].includes(rabStatus) && totalRab > 0 && authStore.can('project:project:update')"
                  color="warning"
                  size="small"
                  prepend-icon="tabler-send"
                  :loading="savingBudget"
                  @click="handleSubmitRab"
                >
                  Ajukan Approval Director
                </VBtn>
                <VBtn
                  v-if="rabStatus === 'pending_approval' && canApproveRab"
                  color="success"
                  size="small"
                  prepend-icon="tabler-check"
                  :loading="savingBudget"
                  @click="handleApproveRab"
                >
                  Approve RAB
                </VBtn>
                <VBtn
                  v-if="rabStatus === 'pending_approval' && canApproveRab"
                  color="error"
                  size="small"
                  variant="tonal"
                  prepend-icon="tabler-x"
                  @click="rejectRabDialog = true"
                >
                  Tolak RAB
                </VBtn>
              </div>
            </VCardText>
            <VAlert
              v-if="rabStatus === 'rejected' && project.costBudget?.reviewNote"
              type="error"
              variant="tonal"
              class="mx-4 mb-3"
              density="compact"
            >
              <strong>Alasan Penolakan Director:</strong> {{ project.costBudget.reviewNote }}
            </VAlert>
            <VAlert
              v-else-if="rabStatus !== 'approved'"
              type="info"
              variant="tonal"
              class="mx-4 mb-3"
              density="compact"
            >
              Pengeluaran proyek (Material, Subkon, Kasbon, Expense) hanya dapat diproses setelah RAB disetujui Director.
            </VAlert>
          </VCard>

          <VRow class="mb-4">
            <VCol cols="12" sm="6" md="3">
              <VCard>
                <VCardText>
                  <div class="text-caption text-medium-emphasis">Nilai Kontrak</div>
                  <div class="text-h5 font-weight-bold text-primary mt-1">{{ formatCurrency(project.contractValue || 0) }}</div>
                </VCardText>
              </VCard>
            </VCol>
            <VCol cols="12" sm="6" md="3">
              <VCard>
                <VCardText>
                  <div class="text-caption text-medium-emphasis">Total RAB (Target Biaya)</div>
                  <div class="text-h5 font-weight-bold text-info mt-1">{{ formatCurrency(totalRab) }}</div>
                </VCardText>
              </VCard>
            </VCol>
            <VCol cols="12" sm="6" md="3">
              <VCard>
                <VCardText>
                  <div class="text-caption text-medium-emphasis">Realisasi Biaya (P&amp;L)</div>
                  <div
                    class="text-h5 font-weight-bold mt-1"
                    :class="totalRab > 0 && totalActualCost > totalRab ? 'text-error' : 'text-warning'"
                  >
                    {{ formatCurrency(totalActualCost) }}
                  </div>
                </VCardText>
              </VCard>
            </VCol>
            <VCol cols="12" sm="6" md="3">
              <VCard>
                <VCardText>
                  <div class="text-caption text-medium-emphasis">Estimasi Gross Margin (Kontrak - RAB)</div>
                  <div
                    class="text-h5 font-weight-bold mt-1"
                    :class="estimatedMarginAmount >= 0 ? 'text-success' : 'text-error'"
                  >
                    {{ formatCurrency(estimatedMarginAmount) }}
                  </div>
                </VCardText>
              </VCard>
            </VCol>
          </VRow>

          <VRow>
            <VCol cols="12" lg="5">
              <VCard title="Atur RAB Proyek (4 Pos Biaya)">
                <VCardText>
                  <VForm @submit.prevent="saveProjectBudget">
                    <div class="d-flex flex-column gap-3">
                      <div>
                        <div class="d-flex justify-space-between align-center mb-1">
                          <span class="text-caption text-medium-emphasis">Pos 1: Material / Perangkat</span>
                          <VBtn
                            v-if="authStore.can('project:project:update') && canReadFinancial"
                            size="x-small"
                            variant="tonal"
                            color="info"
                            prepend-icon="tabler-calculator"
                            @click="calculateMaterialBudgetFromBoq"
                          >
                            Hitung dari BoQ
                          </VBtn>
                        </div>
                        <AppTextField
                          v-model.number="budgetForm.material"
                          label="Budget Material / Perangkat (Rp)"
                          type="number"
                          min="0"
                          :readonly="!authStore.can('project:project:update') || !canReadFinancial"
                        />
                      </div>
                      <AppTextField
                        v-model.number="budgetForm.subcon"
                        label="Budget Jasa Subkon (Rp)"
                        type="number"
                        min="0"
                        :readonly="!authStore.can('project:project:update') || !canReadFinancial"
                      />
                      <AppTextField
                        v-model.number="budgetForm.cashAdvance"
                        label="Budget Kasbon / Lapangan (Rp)"
                        type="number"
                        min="0"
                        :readonly="!authStore.can('project:project:update') || !canReadFinancial"
                      />
                      <AppTextField
                        v-model.number="budgetForm.expense"
                        label="Budget Reimburse & Expense (Rp)"
                        type="number"
                        min="0"
                        :readonly="!authStore.can('project:project:update') || !canReadFinancial"
                      />
                      <AppTextarea
                        v-model="budgetForm.notes"
                        label="Catatan RAB (Opsional)"
                        rows="2"
                        :readonly="!authStore.can('project:project:update') || !canReadFinancial"
                      />
                      <VBtn
                        v-if="authStore.can('project:project:update') && canReadFinancial"
                        type="submit"
                        color="primary"
                        :loading="savingBudget"
                      >
                        Simpan RAB Proyek
                      </VBtn>
                    </div>
                  </VForm>
                </VCardText>
              </VCard>
            </VCol>

            <VCol cols="12" lg="7">
              <VCard title="Monitoring Budget vs Realisasi">
                <VCardText>
                  <VTable class="text-no-wrap">
                    <thead>
                      <tr>
                        <th>Pos Biaya</th>
                        <th class="text-end">RAB</th>
                        <th class="text-end">Realisasi</th>
                        <th class="text-end">Sisa</th>
                        <th style="min-width: 130px;">Serapan</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="r in rabRows" :key="r.key">
                        <td class="font-weight-medium">{{ r.label }}</td>
                        <td class="text-end">{{ formatCurrency(r.budget) }}</td>
                        <td class="text-end">{{ formatCurrency(r.actual) }}</td>
                        <td class="text-end font-weight-semibold" :class="r.remaining >= 0 ? 'text-success' : 'text-error'">
                          {{ formatCurrency(r.remaining) }}
                        </td>
                        <td>
                          <div class="d-flex align-center gap-2">
                            <VProgressLinear
                              :model-value="Math.min(r.pct, 100)"
                              :color="r.isOver ? 'error' : r.pct >= 85 ? 'warning' : 'success'"
                              height="7"
                              rounded
                            />
                            <span class="text-caption font-weight-semibold" :class="r.isOver ? 'text-error' : ''">
                              {{ r.pct }}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </VTable>
                </VCardText>
              </VCard>
            </VCol>
          </VRow>
        </VWindowItem>
      </VWindow>
    </template>

    <!-- Modal Edit Proyek & Tim -->
    <VDialog
      v-model="editProjectDialog"
      max-width="640"
    >
      <VCard title="Edit Informasi Proyek &amp; Tim">
        <VCardText class="d-flex flex-column gap-3">
          <AppTextField
            v-model="editProjectForm.name"
            label="Nama Proyek"
          />
          <AppTextField
            v-model="editProjectForm.clientPoNumber"
            label="No. PO / SPK Klien"
          />
          <AppTextField
            v-model="editProjectForm.siteAddress"
            label="Alamat Site"
          />
          <AppTextField
            v-if="canReadFinancial"
            v-model.number="editProjectForm.contractValue"
            label="Nilai Kontrak (Rp)"
            type="number"
          />
          <VRow>
            <VCol cols="6">
              <AppTextField
                v-model="editProjectForm.startDate"
                label="Tanggal Mulai"
                type="date"
              />
            </VCol>
            <VCol cols="6">
              <AppTextField
                v-model="editProjectForm.targetEndDate"
                label="Target Selesai"
                type="date"
              />
            </VCol>
          </VRow>
          <AppSelect
            v-if="userOptions.length"
            v-model="editProjectForm.teamMemberIds"
            :items="userOptions"
            label="Tim Teknisi / Engineer"
            multiple
            chips
            closable-chips
          />
          <AppTextarea
            v-model="editProjectForm.notes"
            label="Catatan Internal"
            rows="2"
          />
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="editProjectDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            :loading="submitting"
            @click="saveEditProject"
          >
            Simpan
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Modal Bagikan Link Klien -->
    <VDialog
      v-model="shareDialog"
      max-width="540"
    >
      <VCard title="Client Progress Micro-site">
        <VCardText class="d-flex flex-column gap-4">
          <VSwitch
            v-model="shareForm.isEnabled"
            label="Aktifkan Tautan Progres Publik Klien"
            color="success"
          />
          <AppTextField
            v-model="shareForm.expiresAt"
            label="Tanggal Kedaluwarsa Link (Opsional)"
            type="date"
          />
          <div v-if="publicLink && shareForm.isEnabled">
            <AppTextField
              :model-value="publicLink"
              label="URL Micro-site Klien (Read-Only, Tanpa Harga)"
              readonly
              append-inner-icon="tabler-copy"
              @click:append-inner="copyPublicLink"
            />
            <div class="d-flex justify-space-between mt-2">
              <a
                :href="publicLink"
                target="_blank"
                class="text-caption text-primary"
              >Buka Preview Micro-site ↗</a>
              <VBtn
                size="x-small"
                variant="text"
                color="warning"
                @click="savePublicShare(true)"
              >
                Regenerate Token
              </VBtn>
            </div>
          </div>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="shareDialog = false"
          >
            Tutup
          </VBtn>
          <VBtn
            :loading="submitting"
            @click="savePublicShare(false)"
          >
            Simpan Pengaturan
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Modal Tambah / Edit BoQ -->
    <VDialog
      v-model="boqDialog"
      max-width="540"
    >
      <VCard :title="boqEditId ? 'Edit Item BoQ' : 'Tambah Item BoQ'">
        <VCardText class="d-flex flex-column gap-3">
          <AppAutocomplete
            :model-value="boqForm.itemId"
            :items="catalogOptions"
            label="Pilih dari Katalog (Opsional)"
            clearable
            @update:model-value="onSelectCatalogBoq"
          />
          <AppTextField
            v-model="boqForm.itemName"
            label="Nama Barang / Material"
          />
          <AppTextField
            v-model="boqForm.specification"
            label="Spesifikasi"
          />
          <VRow>
            <VCol cols="6">
              <AppTextField
                v-model.number="boqForm.plannedQty"
                label="Planned Qty"
                type="number"
                min="1"
              />
            </VCol>
            <VCol cols="6">
              <AppTextField
                v-model="boqForm.unit"
                label="Satuan"
              />
            </VCol>
          </VRow>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="boqDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            :loading="submitting"
            @click="submitBoq"
          >
            Simpan BoQ
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Modal Tambah / Edit Milestone -->
    <VDialog
      v-model="milestoneDialog"
      max-width="540"
    >
      <VCard :title="milestoneEditId ? 'Edit Milestone' : 'Tambah Milestone Proyek'">
        <VCardText class="d-flex flex-column gap-3">
          <AppTextField
            v-model="milestoneForm.title"
            label="Nama Milestone"
            placeholder="Contoh: Instalasi Hardware"
          />
          <AppTextField
            v-model="milestoneForm.description"
            label="Deskripsi"
          />
          <VRow>
            <VCol cols="6">
              <AppTextField
                v-model="milestoneForm.dueDate"
                label="Target Tanggal"
                type="date"
              />
            </VCol>
            <VCol cols="6">
              <AppTextField
                v-model.number="milestoneForm.weightPercent"
                label="Bobot Progres (%)"
                type="number"
                min="0"
                max="100"
              />
            </VCol>
          </VRow>
          <VSwitch
            v-model="milestoneForm.isBillable"
            label="Memicu Penagihan (Invoice Termin)"
            color="info"
          />
          <AppTextField
            v-if="milestoneForm.isBillable"
            v-model.number="milestoneForm.billingPercent"
            label="Persentase Termin (%)"
            type="number"
            min="0"
            max="100"
          />
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="milestoneDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            :loading="submitting"
            @click="submitMilestone"
          >
            Simpan Milestone
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Modal Tambah / Edit Task + Checklist + Foto Bukti -->
    <VDialog
      v-model="taskDialog"
      max-width="620"
      scrollable
    >
      <VCard :title="taskEditId ? 'Detail &amp; Edit Task' : 'Tambah Task Teknisi'">
        <VCardText
          class="d-flex flex-column gap-3"
          style="max-height: 75vh;"
        >
          <AppTextField
            v-model="taskForm.title"
            label="Judul Task"
          />
          <AppTextarea
            v-model="taskForm.description"
            label="Deskripsi"
            rows="2"
          />
          <AppSelect
            v-model="taskForm.executorType"
            :items="[
              { title: 'Tim Internal (Teknisi Nirtara)', value: 'internal' },
              { title: 'Subkontraktor Jasa Instalasi (Subcon)', value: 'subcon' },
            ]"
            label="Pelaksana Pekerjaan *"
          />
          <template v-if="taskForm.executorType === 'subcon'">
            <AppAutocomplete
              v-model="taskForm.subconSupplierId"
              :items="supplierOptions"
              label="Vendor Subkontraktor *"
              placeholder="Pilih vendor subkon..."
            />
            <AppTextField
              v-model="taskForm.subconSpkNumber"
              label="Nomor SPK Subkon (Opsional)"
              placeholder="Contoh: SPK-SUB-2026-021"
            />
          </template>
          <AppAutocomplete
            v-model="taskForm.assigneeId"
            :items="userOptions"
            :label="taskForm.executorType === 'subcon' ? 'PIC / Pengawas Internal (Email User) *' : 'Assign ke Email User / Teknisi *'"
            placeholder="Cari nama atau email user..."
          />
          <VRow>
            <VCol cols="6">
              <AppSelect
                v-model="taskForm.priority"
                :items="['low', 'medium', 'high', 'urgent']"
                label="Prioritas"
              />
            </VCol>
            <VCol cols="6">
              <AppTextField
                v-model="taskForm.dueDate"
                label="Tenggat"
                type="date"
              />
            </VCol>
          </VRow>

          <VDivider class="my-2" />
          <div class="text-subtitle-2">
            Checklist Subtask
          </div>
          <div class="d-flex gap-2">
            <AppTextField
              v-model="newChecklistLabel"
              placeholder="Tambah item checklist..."
              @keyup.enter="addChecklistItem"
            />
            <VBtn
              variant="tonal"
              @click="addChecklistItem"
            >
              Tambah
            </VBtn>
          </div>
          <div
            v-for="(chk, idx) in taskForm.checklists"
            :key="idx"
            class="d-flex justify-space-between align-center"
          >
            <VCheckbox
              v-model="chk.isDone"
              :label="chk.label"
              density="compact"
              hide-details
            />
            <VBtn
              icon
              size="x-small"
              variant="text"
              color="error"
              @click="removeChecklistItem(idx)"
            >
              <VIcon icon="tabler-x" />
            </VBtn>
          </div>

          <VDivider class="my-2" />
          <div>
            <label class="text-subtitle-2 d-block mb-1">Foto Bukti Pekerjaan</label>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf"
              @change="handleTaskPhotoUpload"
            >
            <div
              v-if="uploadingTaskPhoto"
              class="text-caption text-primary"
            >
              Mengunggah foto...
            </div>
            <div
              v-if="taskForm.attachments.length"
              class="d-flex flex-wrap gap-2 mt-2"
            >
              <a
                v-for="(att, idx) in taskForm.attachments"
                :key="idx"
                :href="resolveFileUrl(att)"
                target="_blank"
                class="text-caption text-primary"
              >
                Bukti {{ idx + 1 }} ↗
              </a>
            </div>
          </div>
        </VCardText>
        <VCardActions class="justify-space-between pa-4">
          <VBtn
            v-if="taskEditId && authStore.can('project:task:delete')"
            color="error"
            variant="text"
            @click="deleteTaskItem(taskEditId)"
          >
            Hapus Task
          </VBtn>
          <div class="d-flex gap-2 ms-auto">
            <VBtn
              variant="tonal"
              color="secondary"
              @click="taskDialog = false"
            >
              Batal
            </VBtn>
            <VBtn
              :loading="submitting"
              @click="submitTask"
            >
              Simpan Task
            </VBtn>
          </div>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Modal Buat / Edit Work Report -->
    <VDialog
      v-model="wrDialog"
      max-width="580"
    >
      <VCard :title="wrEditId ? 'Edit Work Report' : 'Buat Work Report Teknisi'">
        <VCardText class="d-flex flex-column gap-3">
          <VRow>
            <VCol cols="4">
              <AppSelect
                v-model="wrForm.workType"
                :items="[{ title: 'Onsite', value: 'onsite' }, { title: 'Remote', value: 'remote' }]"
                label="Tipe Kerja"
              />
            </VCol>
            <VCol cols="4">
              <AppTextField
                v-model="wrForm.startTime"
                label="Jam Mulai"
              />
            </VCol>
            <VCol cols="4">
              <AppTextField
                v-model="wrForm.endTime"
                label="Jam Selesai"
              />
            </VCol>
          </VRow>
          <AppTextarea
            v-model="wrForm.workSummary"
            label="Ringkasan Pekerjaan"
            rows="3"
          />
          <AppTextField
            v-model="wrForm.issuesFound"
            label="Kendala Lapangan (Opsional)"
          />
          <AppTextField
            v-model="wrForm.nextAction"
            label="Tindak Lanjut (Opsional)"
          />
          <div>
            <label class="text-body-2 d-block mb-1">Upload Foto Dokumentasi</label>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf"
              @change="handleWrPhotoUpload"
            >
            <div
              v-if="uploadingWr"
              class="text-caption text-primary"
            >
              Mengunggah...
            </div>
          </div>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="wrDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            :loading="submitting"
            @click="submitWorkReport"
          >
            Simpan Laporan
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Modal Review PM Work Report -->
    <VDialog
      v-model="reviewDialog"
      max-width="480"
    >
      <VCard title="Review Work Report (PM)">
        <VCardText class="d-flex flex-column gap-3">
          <p class="text-body-2 mb-0">
            Menyetujui laporan <strong>{{ reviewingWr?.reportNumber }}</strong> akan mengunci laporan dari edit teknisi dan menampilkannya di Micro-site Klien.
          </p>
          <AppTextarea
            v-model="reviewPmNotes"
            label="Catatan Internal PM (tidak tampil di klien)"
            rows="3"
          />
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="reviewDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            color="success"
            :loading="submitting"
            @click="submitReviewWr"
          >
            Tandai Reviewed
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Modal Buat / Edit Draft BAST -->
    <VDialog
      v-model="bastDialog"
      max-width="560"
    >
      <VCard :title="bastEditId ? 'Edit Draft BAST' : 'Buat Draft BAST'">
        <VCardText class="d-flex flex-column gap-3">
          <VSwitch
            v-model="bastForm.isFinal"
            label="BAST Final (memulai masa garansi proyek)"
            color="primary"
          />
          <AppTextField
            v-model="bastForm.clientRepresentativeName"
            label="Nama Perwakilan Klien"
          />
          <AppTextField
            v-model="bastForm.clientRepresentativeRole"
            label="Jabatan Perwakilan Klien"
          />
          <AppTextField
            v-model.number="bastForm.warrantyMonths"
            label="Masa Garansi (Bulan)"
            type="number"
            min="0"
          />
          <AppTextarea
            v-model="bastForm.summary"
            label="Ringkasan Serah Terima"
            rows="3"
          />
          <AppTextField
            v-model="bastForm.punchListNotes"
            label="Catatan / Punch List (Opsional)"
          />

          <VDivider class="my-2" />
          <div class="text-subtitle-2">Dokumen Pendukung BAST (Copy SPK/PO, DO, Test Commissioning)</div>

          <div
            v-if="bastSupportingPool.clientPoUrl || bastSupportingPool.deliveryOrders?.some(d => d.signedDeliveryOrderUrl) || bastSupportingPool.workReportPhotos?.length"
            class="d-flex flex-wrap gap-2"
          >
            <VBtn
              v-if="bastSupportingPool.clientPoUrl"
              size="x-small"
              color="info"
              variant="tonal"
              prepend-icon="tabler-paperclip"
              @click="attachPoolDocToBast('spk_po', `Copy PO/SPK (${bastSupportingPool.clientPoNumber || 'Klien'})`, bastSupportingPool.clientPoUrl)"
            >
              Lampirkan Copy PO/SPK
            </VBtn>
            <VBtn
              v-for="doItem in bastSupportingPool.deliveryOrders.filter(d => d.signedDeliveryOrderUrl)"
              :key="doItem._id"
              size="x-small"
              color="success"
              variant="tonal"
              prepend-icon="tabler-paperclip"
              @click="attachPoolDocToBast('delivery_order', `DO ${doItem.movementNumber}`, doItem.signedDeliveryOrderUrl)"
            >
              Lampirkan DO {{ doItem.movementNumber }}
            </VBtn>
            <VBtn
              v-if="bastSupportingPool.workReportPhotos?.length"
              size="x-small"
              variant="tonal"
              color="info"
              prepend-icon="tabler-photo-plus"
              @click="openWorkReportPhotoPicker"
            >
              Ambil Foto dari Work Report ({{ bastSupportingPool.workReportPhotos.length }})
            </VBtn>
          </div>

          <VRow align="center" class="mt-1">
            <VCol cols="12" sm="5">
              <AppSelect
                v-model="supportingDocDraft.docType"
                density="compact"
                label="Jenis Dokumen"
                :items="[
                  { title: 'Test & Commissioning', value: 'test_commissioning' },
                  { title: 'Dokumentasi Foto Lapangan (Grid 4/Hal)', value: 'photo_evidence' },
                  { title: 'Copy SPK / PO', value: 'spk_po' },
                  { title: 'Delivery Order (DO)', value: 'delivery_order' },
                  { title: 'Dokumen Lainnya', value: 'other' },
                ]"
              />
            </VCol>
            <VCol cols="12" sm="7">
              <AppTextField
                v-model="supportingDocDraft.title"
                density="compact"
                label="Judul / Keterangan Lampiran (Opsional)"
                placeholder="Contoh: Material On Site / Form Test Commissioning"
              />
            </VCol>
            <VCol v-if="supportingDocDraft.docType === 'photo_evidence'" cols="12" class="pt-0">
              <div class="d-flex flex-wrap gap-1 align-center">
                <span class="text-caption text-medium-emphasis me-1">Tahap:</span>
                <VChip
                  v-for="preset in PHOTO_STAGE_PRESETS"
                  :key="preset"
                  size="x-small"
                  variant="tonal"
                  color="info"
                  class="cursor-pointer"
                  @click="supportingDocDraft.title = preset"
                >
                  {{ preset }}
                </VChip>
              </div>
            </VCol>
            <VCol cols="12">
              <VAlert
                v-if="supportingDocDraft.docType === 'delivery_order' && !bastSupportingPool.deliveryOrders?.some(d => d.signedDeliveryOrderUrl)"
                type="warning"
                variant="tonal"
                density="compact"
                class="mb-2"
              >
                Belum ada DO bertanda tangan yang di-upload di modul Inventory untuk proyek ini. Anda dapat mengunggahnya langsung di bawah.
              </VAlert>
              <VAlert
                v-else-if="supportingDocDraft.docType === 'spk_po' && !bastSupportingPool.clientPoUrl"
                type="warning"
                variant="tonal"
                density="compact"
                class="mb-2"
              >
                Belum ada file Copy SPK / PO yang di-upload di modul Sales (Lead / Quotation) maupun Proyek ini. Anda dapat mengunggahnya langsung di bawah.
              </VAlert>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                multiple
                @change="handleSupportingDocUpload"
              >
              <span v-if="uploadingSupportingDoc" class="text-caption text-primary ms-2">Mengunggah...</span>
            </VCol>
          </VRow>

          <div v-if="bastForm.supportingDocs.length" class="d-flex flex-column gap-1">
            <div
              v-for="(doc, idx) in bastForm.supportingDocs"
              :key="idx"
              class="d-flex align-center justify-space-between pa-2 rounded border"
            >
              <div class="text-caption">
                <VChip size="x-small" color="primary" variant="tonal" class="me-2">
                  {{ supportingDocTypeLabel(doc.docType) }}
                </VChip>
                <a :href="resolveFileUrl(doc.fileUrl)" target="_blank" class="font-weight-medium">{{ doc.title }}</a>
              </div>
              <VBtn icon size="x-small" variant="text" color="error" @click="removeSupportingDoc(idx)">
                <VIcon icon="tabler-x" />
              </VBtn>
            </div>
          </div>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="bastDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            :loading="submitting"
            @click="submitBast"
          >
            Simpan Draft BAST
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog Pilih Foto dari Work Report -->
    <VDialog
      v-model="workReportPhotoDialog"
      max-width="720"
    >
      <VCard title="Pilih Foto Dokumentasi dari Work Report Proyek">
        <VCardText>
          <VRow>
            <VCol
              v-for="(photo, idx) in bastSupportingPool.workReportPhotos || []"
              :key="idx"
              cols="12"
              sm="6"
              md="4"
            >
              <VCard variant="outlined" class="pa-2">
                <VCheckbox
                  v-model="selectedWrPhotos"
                  :value="photo"
                  density="compact"
                  hide-details
                  class="mb-1"
                >
                  <template #label>
                    <span class="text-caption font-weight-semibold">{{ photo.reportNumber }}</span>
                  </template>
                </VCheckbox>
                <VImg
                  :src="resolveFileUrl(photo.fileUrl)"
                  height="120"
                  cover
                  class="rounded mb-1"
                />
                <div class="text-caption text-medium-emphasis text-truncate">
                  {{ photo.workSummary || '-' }}
                </div>
              </VCard>
            </VCol>
          </VRow>
        </VCardText>
        <VCardActions class="justify-end gap-2 pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="workReportPhotoDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            color="primary"
            :disabled="!selectedWrPhotos.length"
            @click="confirmWorkReportPhotos"
          >
            Lampirkan ({{ selectedWrPhotos.length }})
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Modal Sign BAST -->
    <VDialog
      v-model="signDialog"
      max-width="480"
    >
      <VCard title="Tandai BAST Signed">
        <VCardText class="d-flex flex-column gap-3">
          <p class="text-body-2">
            Upload file scan BAST <strong>{{ signingBast?.bastNumber }}</strong> yang sudah ditandatangani klien:
          </p>
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            @change="handleBastScanUpload"
          >
          <div
            v-if="uploadingBast"
            class="text-caption text-primary"
          >
            Mengunggah scan BAST...
          </div>
          <div
            v-if="signedFileUrl"
            class="text-caption text-success"
          >
            File siap: {{ signedFileUrl }}
          </div>
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="signDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            color="success"
            :loading="submitting"
            @click="submitSignBast"
          >
            Simpan Signed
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

    <!-- Modal Tolak RAB -->
    <VDialog
      v-model="rejectRabDialog"
      max-width="460"
    >
      <VCard title="Tolak RAB Proyek">
        <VCardText>
          <AppTextarea
            v-model="rejectRabNote"
            label="Alasan Penolakan (Wajib)"
            placeholder="Contoh: Budget material terlalu tinggi, sesuaikan ulang dengan BoQ"
            rows="3"
          />
        </VCardText>
        <VCardActions class="justify-end pa-4">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="rejectRabDialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            color="error"
            :loading="savingBudget"
            @click="handleRejectRab"
          >
            Tolak RAB
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>
  </section>
</template>
