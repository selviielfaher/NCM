<script setup>
import { PerfectScrollbar } from 'vue3-perfect-scrollbar'
import { useAuthStore } from '@/stores/auth'
import { API_BASE_URL } from '@/utils/api'

const router = useRouter()
const authStore = useAuthStore()

const user = computed(() => authStore.user)
const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '')
const avatarSrc = computed(() => {
  const url = user.value?.avatarUrl
  if (!url)
    return null
  return url.startsWith('http') ? url : `${backendOrigin}${url}`
})

const logout = async () => {
  await authStore.logout()
  await router.push('/login')
}

const userProfileList = [
  { type: 'divider' },
  {
    type: 'navItem',
    icon: 'tabler-user',
    title: 'Profil Saya',
    to: { path: '/profile' },
  },
  {
    type: 'navItem',
    icon: 'tabler-user-cog',
    title: 'Pengaturan Akun',
    to: { path: '/account-settings' },
  },
]
</script>

<template>
  <VBadge
    v-if="user"
    dot
    bordered
    location="bottom right"
    offset-x="1"
    offset-y="2"
    color="success"
  >
    <VAvatar
      size="38"
      class="cursor-pointer"
      :color="!user.avatarUrl ? 'primary' : undefined"
      :variant="!user.avatarUrl ? 'tonal' : undefined"
    >
      <VImg
        v-if="avatarSrc"
        :src="avatarSrc"
        cover
      />
      <VIcon
        v-else
        icon="tabler-user"
      />

      <VMenu
        activator="parent"
        width="250"
        location="bottom end"
        offset="12px"
      >
        <VList>
          <VListItem>
            <div class="d-flex gap-2 align-center">
              <VListItemAction>
                <VAvatar
                  :color="!user.avatarUrl ? 'primary' : undefined"
                  :variant="!user.avatarUrl ? 'tonal' : undefined"
                >
                  <VImg
                    v-if="avatarSrc"
                    :src="avatarSrc"
                    cover
                  />
                  <VIcon
                    v-else
                    icon="tabler-user"
                  />
                </VAvatar>
              </VListItemAction>

              <div class="overflow-hidden">
                <h6 class="text-h6 font-weight-medium text-truncate">
                  {{ user.name }}
                </h6>
                <VListItemSubtitle class="text-disabled text-truncate">
                  {{ authStore.primaryRoleName }}
                </VListItemSubtitle>
              </div>
            </div>
          </VListItem>

          <PerfectScrollbar :options="{ wheelPropagation: false }">
            <template
              v-for="item in userProfileList"
              :key="item.title || item.type"
            >
              <VListItem
                v-if="item.type === 'navItem'"
                :to="item.to"
              >
                <template #prepend>
                  <VIcon
                    :icon="item.icon"
                    size="22"
                  />
                </template>
                <VListItemTitle>{{ item.title }}</VListItemTitle>
              </VListItem>

              <VDivider
                v-else
                class="my-2"
              />
            </template>

            <div class="px-4 py-2">
              <VBtn
                block
                size="small"
                color="error"
                append-icon="tabler-logout"
                @click="logout"
              >
                Keluar
              </VBtn>
            </div>
          </PerfectScrollbar>
        </VList>
      </VMenu>
    </VAvatar>
  </VBadge>
</template>
