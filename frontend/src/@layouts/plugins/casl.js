import { store } from '@/plugins/2.pinia'
import { useAuthStore } from '@/stores/auth'

export const can = (action, subject) => {
  const authStore = useAuthStore(store)

  // Jika dipanggil dengan permission NCM (format 'module:resource:action')
  if (typeof action === 'string' && action.includes(':'))
    return authStore.can(action)

  // Jika tidak ada aturan permission spesifik, izinkan tampil
  if (!action && !subject)
    return true

  return authStore.can(action)
}

export const canViewNavMenuGroup = item => {
  const hasAnyVisibleChild = (item.children || []).some(child => {
    if (child.children)
      return canViewNavMenuGroup(child)

    return can(child.permission || child.action, child.subject)
  })

  if (item.permission)
    return can(item.permission) && hasAnyVisibleChild

  if (!(item.action && item.subject))
    return hasAnyVisibleChild

  return can(item.action, item.subject) && hasAnyVisibleChild
}

export const canNavigate = to => {
  const authStore = useAuthStore(store)
  const targetRoute = to.matched[to.matched.length - 1]

  if (targetRoute?.meta?.permission)
    return authStore.can(targetRoute.meta.permission)

  return true
}
