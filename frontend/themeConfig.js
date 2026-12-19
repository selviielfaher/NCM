import { breakpointsVuetifyV3 } from '@vueuse/core'
import { VIcon } from 'vuetify/components/VIcon'
import { defineThemeConfig } from '@core'
import { Skins } from '@core/enums'

// NCM N-node brand logo SVG
const ncmLogoSvg = `<svg width="30" height="30" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
  <line x1="7" y1="10.5" x2="7" y2="21.4" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" />
  <line x1="9.2" y1="9.2" x2="22.8" y2="22.8" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
  <line x1="25" y1="10.6" x2="25" y2="21.5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" />
  <circle cx="7" cy="7" r="4.6" fill="currentColor" />
  <circle cx="25" cy="25" r="4.6" fill="currentColor" />
  <circle cx="7" cy="25" r="3.4" fill="none" stroke="currentColor" stroke-width="2.2" />
  <circle cx="25" cy="7" r="3.4" fill="none" stroke="currentColor" stroke-width="2.2" />
</svg>`
import { AppContentLayoutNav, ContentWidth, FooterType, NavbarType } from '@layouts/enums'

export const { themeConfig, layoutConfig } = defineThemeConfig({
  app: {
    title: 'NCM',
    logo: h('div', { innerHTML: ncmLogoSvg, style: 'line-height:0; color: rgb(var(--v-global-theme-primary))' }),
    contentWidth: ContentWidth.Fluid,
    contentLayoutNav: AppContentLayoutNav.Vertical,
    overlayNavFromBreakpoint: breakpointsVuetifyV3.lg - 1, // 1 for matching with vuetify breakpoint. Docs: https://next.vuetifyjs.com/en/features/display-and-platform/
    i18n: {
      enable: false,
      defaultLocale: 'en',
      langConfig: [
        {
          label: 'English',
          i18nLang: 'en',
          isRTL: false,
        },
        {
          label: 'French',
          i18nLang: 'fr',
          isRTL: false,
        },
        {
          label: 'Arabic',
          i18nLang: 'ar',
          isRTL: true,
        },
      ],
    },
    theme: 'system',
    skin: Skins.Default,
    iconRenderer: VIcon,
  },
  navbar: {
    type: NavbarType.Sticky,
    navbarBlur: true,
  },
  footer: { type: FooterType.Static },
  verticalNav: {
    isVerticalNavCollapsed: false,
    defaultNavItemIconProps: { icon: 'tabler-circle' },
    isVerticalNavSemiDark: false,
  },
  horizontalNav: {
    type: 'sticky',
    transition: 'slide-y-reverse-transition',
    popoverOffset: 6,
  },

  /*
    // ℹ️  In below Icons section, you can specify icon for each component. Also you can use other props of v-icon component like `color` and `size` for each icon.
    // Such as: chevronDown: { icon: 'tabler-chevron-down', color:'primary', size: '24' },
    */
  icons: {
    chevronDown: { icon: 'tabler-chevron-down' },
    chevronRight: { icon: 'tabler-chevron-right', size: 20 },
    close: { icon: 'tabler-x', size: 20 },
    verticalNavPinned: { icon: 'tabler-pinned', size: 20 },
    verticalNavUnPinned: { icon: 'tabler-pin', size: 20 },
    sectionTitlePlaceholder: { icon: 'tabler-minus' },
  },
})
