<script setup>
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()

const allShortcuts = [
  {
    icon: 'tabler-dashboard',
    title: 'Dashboard',
    subtitle: 'Ringkasan Utama',
    to: { path: '/dashboard' },
  },
  {
    icon: 'tabler-calendar-event',
    title: 'Kalender & Meeting',
    subtitle: 'Jadwal Perusahaan',
    to: { path: '/calendar' },
  },
  {
    icon: 'tabler-layout-kanban',
    title: 'Leads / Pipeline',
    subtitle: 'Prospek CRM',
    to: { path: '/crm/leads' },
    permission: 'crm:lead:read',
  },
  {
    icon: 'tabler-file-invoice',
    title: 'Quotations',
    subtitle: 'Penawaran Harga',
    to: { path: '/crm/quotations' },
    permission: 'crm:quotation:read',
  },
  {
    icon: 'tabler-folder-bolt',
    title: 'Daftar Proyek',
    subtitle: 'Project Management',
    to: { path: '/project/projects' },
    permission: 'project:project:read',
  },
  {
    icon: 'tabler-receipt-2',
    title: 'Invoice (AR)',
    subtitle: 'Tagihan Klien',
    to: { path: '/finance/invoices' },
    permission: 'finance:invoice:read',
  },
  {
    icon: 'tabler-user-circle',
    title: 'Profil Saya',
    subtitle: 'Akun & Kepegawaian',
    to: { path: '/profile' },
  },
]

const shortcuts = computed(() =>
  allShortcuts.filter(item => !item.permission || authStore.can(item.permission)),
)
</script>

<template>
  <Shortcuts :shortcuts="shortcuts" />
</template>
