<script setup>
import { VForm } from 'vuetify/components/VForm'
import { useGenerateImageVariant } from '@core/composable/useGenerateImageVariant'
import ncmLogin3dDark from '@images/pages/ncm-login-3d-dark.jpg'
import ncmLogin3dLight from '@images/pages/ncm-login-3d-light.jpg'
import authV2MaskDark from '@images/pages/misc-mask-dark.png'
import authV2MaskLight from '@images/pages/misc-mask-light.png'
import { VNodeRenderer } from '@layouts/components/VNodeRenderer'
import { themeConfig } from '@themeConfig'
import { useAuthStore } from '@/stores/auth'
import { getErrorMessage } from '@/utils/formatters'

definePage({
  meta: {
    layout: 'blank',
    unauthenticatedOnly: true,
  },
})

const authThemeImg = useGenerateImageVariant(
  ncmLogin3dLight,
  ncmLogin3dDark,
  ncmLogin3dLight,
  ncmLogin3dDark,
  true,
)
const authThemeMask = useGenerateImageVariant(authV2MaskLight, authV2MaskDark)

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const isPasswordVisible = ref(false)
const refVForm = ref()
const errorAlert = ref('')

const credentials = ref({
  email: '',
  password: '',
})

const handleLogin = async () => {
  errorAlert.value = ''
  try {
    await authStore.login({
      email: credentials.value.email,
      password: credentials.value.password,
    })

    await nextTick(() => {
      router.replace(route.query.to ? String(route.query.to) : '/')
    })
  } catch (err) {
    errorAlert.value = getErrorMessage(err, 'Email atau password tidak sesuai')
  }
}

const onSubmit = () => {
  refVForm.value?.validate().then(({ valid }) => {
    if (valid)
      handleLogin()
  })
}
</script>

<template>
  <RouterLink to="/">
    <div class="auth-logo d-flex align-center gap-x-3">
      <VNodeRenderer :nodes="themeConfig.app.logo" />
      <h1 class="auth-title">
        NIRTARA NCM
      </h1>
    </div>
  </RouterLink>

  <VRow
    no-gutters
    class="auth-wrapper bg-surface"
  >
    <VCol
      md="8"
      class="d-none d-md-flex"
    >
      <div class="position-relative bg-background w-100 me-0">
        <div
          class="d-flex align-center justify-center w-100 h-100 overflow-hidden"
          style="padding-inline: 2rem;"
        >
          <VImg
            max-width="860"
            :src="authThemeImg"
            class="auth-illustration ncm-login-3d-img mt-8 mb-2"
          />
        </div>

        <img
          class="auth-footer-mask"
          :src="authThemeMask"
          alt="auth-footer-mask"
          height="280"
          width="100"
        >
      </div>
    </VCol>

    <VCol
      cols="12"
      md="4"
      class="auth-card-v2 d-flex align-center justify-center"
    >
      <VCard
        flat
        :max-width="500"
        class="mt-12 mt-sm-0 pa-4 w-100"
      >
        <VCardText>
          <h4 class="text-h4 mb-1">
            Selamat Datang di NCM
          </h4>
          <p class="mb-0">
            Masuk menggunakan akun NIRTARA Company Management Anda.
          </p>
        </VCardText>

        <VCardText v-if="errorAlert">
          <VAlert
            type="error"
            variant="tonal"
            closable
            @click:close="errorAlert = ''"
          >
            {{ errorAlert }}
          </VAlert>
        </VCardText>

        <VCardText>
          <VForm
            ref="refVForm"
            @submit.prevent="onSubmit"
          >
            <VRow>
              <VCol cols="12">
                <AppTextField
                  v-model="credentials.email"
                  label="Email"
                  placeholder="nama@nirtara.co.id"
                  type="email"
                  autofocus
                  :rules="[requiredValidator, emailValidator]"
                />
              </VCol>

              <VCol cols="12">
                <AppTextField
                  v-model="credentials.password"
                  label="Password"
                  placeholder="············"
                  :rules="[requiredValidator]"
                  :type="isPasswordVisible ? 'text' : 'password'"
                  autocomplete="current-password"
                  :append-inner-icon="isPasswordVisible ? 'tabler-eye-off' : 'tabler-eye'"
                  @click:append-inner="isPasswordVisible = !isPasswordVisible"
                />
              </VCol>

              <VCol cols="12">
                <VBtn
                  block
                  type="submit"
                  :loading="authStore.loading"
                >
                  Masuk
                </VBtn>
              </VCol>
            </VRow>
          </VForm>
        </VCardText>
      </VCard>
    </VCol>
  </VRow>
</template>

<style lang="scss">
@use "@core/scss/template/pages/page-auth";

.ncm-login-3d-img {
  transform: scale(1.12);
  mask-image: radial-gradient(ellipse 68% 66% at 50% 52%, #000 50%, transparent 90%);
  -webkit-mask-image: radial-gradient(ellipse 68% 66% at 50% 52%, #000 50%, transparent 90%);
}
</style>
