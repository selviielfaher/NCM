<script setup>
import { VForm } from 'vuetify/components/VForm'
import { useGenerateImageVariant } from '@core/composable/useGenerateImageVariant'
import ncmLoginIsometric from '@images/pages/ncm-login-isometric.png'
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

const authThemeImg = computed(() => ncmLoginIsometric)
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
          <div class="ncm-iso-stage position-relative d-flex align-center justify-center">
            <div class="ncm-iso-glow" />
            <VImg
              max-width="820"
              :src="authThemeImg"
              class="auth-illustration ncm-login-3d-img mt-8 mb-2"
            />
          </div>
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

.ncm-iso-stage {
  width: 100%;
  max-width: 820px;
}

.ncm-iso-glow {
  position: absolute;
  inset: 18% 15% 10%;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(115, 103, 240, 0.22) 0%, rgba(0, 207, 232, 0.12) 45%, transparent 72%);
  filter: blur(28px);
  pointer-events: none;
  animation: ncmIsoGlowPulse 6s ease-in-out infinite;
}

.ncm-login-3d-img {
  position: relative;
  z-index: 1;
  will-change: transform, filter;
  filter: drop-shadow(0 18px 28px rgba(15, 23, 42, 0.18));
  animation: ncmIsoFloat 6s ease-in-out infinite;
}

@keyframes ncmIsoFloat {
  0%, 100% {
    transform: translateY(0px) scale(1);
    filter: drop-shadow(0 18px 28px rgba(15, 23, 42, 0.18));
  }
  50% {
    transform: translateY(-12px) scale(1.012);
    filter: drop-shadow(0 28px 36px rgba(15, 23, 42, 0.26));
  }
}

@keyframes ncmIsoGlowPulse {
  0%, 100% {
    opacity: 0.65;
    transform: scale(0.96);
  }
  50% {
    opacity: 1;
    transform: scale(1.04);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ncm-login-3d-img,
  .ncm-iso-glow {
    animation: none;
  }
}
</style>
