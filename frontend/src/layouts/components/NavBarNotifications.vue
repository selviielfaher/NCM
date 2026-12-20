<script setup>
import coreService from '@/services/core.service'
import projectService from '@/services/project.service'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const authStore = useAuthStore()

const notifications = ref([])

const loadNotifications = async () => {
  if (!authStore.isAuthenticated)
    return

  const items = []

  try {
    if (authStore.can('core:dashboard:executive')) {
      const res = await coreService.getExecutiveDashboard()
      const pending = res.data?.pendingApprovals || {}

      if (pending.quotations > 0) {
        items.push({
          id: 'pending-quotations',
          icon: 'tabler-file-invoice',
          color: 'primary',
          title: `${pending.quotations} Quotation Menunggu Approval`,
          subtitle: 'Klik untuk meninjau & menyetujui penawaran',
          time: 'Pending',
          isSeen: false,
          to: '/crm/quotations',
        })
      }
      if (pending.purchaseOrders > 0) {
        items.push({
          id: 'pending-po',
          icon: 'tabler-shopping-cart',
          color: 'info',
          title: `${pending.purchaseOrders} Purchase Order Menunggu Approval`,
          subtitle: 'Klik untuk meninjau PO masuk',
          time: 'Pending',
          isSeen: false,
          to: '/inventory/purchase-orders',
        })
      }
      if (pending.cashAdvances > 0) {
        items.push({
          id: 'pending-kasbon',
          icon: 'tabler-cash',
          color: 'warning',
          title: `${pending.cashAdvances} Pengajuan Kasbon`,
          subtitle: 'Menunggu persetujuan pencairan',
          time: 'Pending',
          isSeen: false,
          to: '/finance/cash-advances',
        })
      }
      if (pending.payrolls > 0) {
        items.push({
          id: 'pending-payroll',
          icon: 'tabler-cash-banknote',
          color: 'success',
          title: `${pending.payrolls} Payroll Menunggu Approval`,
          subtitle: 'Klik untuk meninjau penggajian',
          time: 'Pending',
          isSeen: false,
          to: '/hris/payrolls',
        })
      }
      if (pending.leaves > 0) {
        items.push({
          id: 'pending-leaves',
          icon: 'tabler-beach',
          color: 'secondary',
          title: `${pending.leaves} Pengajuan Cuti / Izin`,
          subtitle: 'Menunggu persetujuan',
          time: 'Pending',
          isSeen: false,
          to: '/hris/leaves',
        })
      }
    } else {
      const res = await coreService.getPersonalDashboard()
      const data = res.data || {}

      if (!data.checkedInToday) {
        items.push({
          id: 'personal-checkin',
          icon: 'tabler-map-pin-check',
          color: 'warning',
          title: 'Belum Check-In Hari Ini',
          subtitle: 'Klik untuk melakukan absensi GPS',
          time: 'Hari ini',
          isSeen: false,
          to: '/hris/attendances/clock',
        })
      }
      if (data.openTasksCount > 0) {
        items.push({
          id: 'personal-tasks',
          icon: 'tabler-checklist',
          color: 'info',
          title: `${data.openTasksCount} Tugas Proyek Aktif`,
          subtitle: 'Lihat daftar tugas yang ditugaskan ke Anda',
          time: 'Aktif',
          isSeen: false,
          to: '/project/tasks/my-tasks',
        })
      }
      if (data.pendingLeavesCount > 0) {
        items.push({
          id: 'personal-leaves',
          icon: 'tabler-beach',
          color: 'secondary',
          title: `${data.pendingLeavesCount} Pengajuan Cuti Pending`,
          subtitle: 'Menunggu persetujuan atasan/HR',
          time: 'Pending',
          isSeen: false,
          to: '/hris/leaves',
        })
      }
      if (data.outstandingKasbonAmount > 0) {
        items.push({
          id: 'personal-kasbon',
          icon: 'tabler-wallet',
          color: 'warning',
          title: 'Kasbon Belum LPJ',
          subtitle: 'Segera selesaikan pertanggungjawaban kasbon Anda',
          time: 'Aktif',
          isSeen: false,
          to: '/finance/cash-advances',
        })
      }
    }

    if (authStore.can('project:project:create')) {
      const leadRes = await projectService.getPendingLeads()
      const pendingLeads = leadRes.data || []
      if (pendingLeads.length > 0) {
        const first = pendingLeads[0]
        items.push({
          id: 'pending-project-leads',
          icon: 'tabler-briefcase-2',
          color: 'success',
          title: `${pendingLeads.length} Deal Won Siap Dibuatkan Proyek`,
          subtitle: `${first.title}${first.clientId?.companyName ? ` (${first.clientId.companyName})` : ''} — Klik untuk buat proyek`,
          time: 'Perlu Tindakan',
          isSeen: false,
          to: '/project/projects',
        })
      }
    }

    // Tambahkan pengingat meeting terjadwal hari ini / mendatang
    const meetingRes = await coreService.getMeetings({ status: 'scheduled' })
    const now = new Date()
    const myUpcoming = (meetingRes.data || [])
      .filter(m => {
        const end = new Date(m.endAt || m.startAt)
        if (end < now)
          return false
        const isOrganizer = m.organizerId?._id === authStore.user?.id
        const isParticipant = (m.participantIds || []).some(p => (p._id || p) === authStore.user?.id)
        return isOrganizer || isParticipant
      })
      .slice(0, 3)

    for (const m of myUpcoming) {
      items.push({
        id: `meeting-${m._id}`,
        icon: 'tabler-calendar-event',
        color: 'primary',
        title: `Meeting: ${m.title}`,
        subtitle: m.location ? `Lokasi: ${m.location}` : 'Lihat detail di Kalender & Meeting',
        time: new Date(m.startAt).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }),
        isSeen: false,
        to: '/calendar',
      })
    }
  } catch {
    // Abaikan jika gagal memuat notifikasi agar navbar tetap bersih
  }

  notifications.value = items
}

const removeNotification = notificationId => {
  const index = notifications.value.findIndex(item => item.id === notificationId)
  if (index !== -1)
    notifications.value.splice(index, 1)
}

const markRead = notificationIds => {
  notifications.value.forEach(item => {
    if (notificationIds.includes(item.id))
      item.isSeen = true
  })
}

const markUnRead = notificationIds => {
  notifications.value.forEach(item => {
    if (notificationIds.includes(item.id))
      item.isSeen = false
  })
}

const handleNotificationClick = notification => {
  if (!notification.isSeen)
    markRead([notification.id])

  if (notification.to)
    router.push(notification.to)
}

onMounted(loadNotifications)
</script>

<template>
  <Notifications
    :notifications="notifications"
    @remove="removeNotification"
    @read="markRead"
    @unread="markUnRead"
    @click:notification="handleNotificationClick"
  />
</template>
