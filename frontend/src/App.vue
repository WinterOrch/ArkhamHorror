<template>
  <div v-if="maintenanceActive" class="error-message maintenance container">
    <header>
      <h2 class="title">{{ $t('maintenance.title') }}</h2>
    </header>
    <section class="box">
      <p>{{ maintenanceMessage || $t('maintenance.body') }}</p>
      <p class="reassure">{{ $t('maintenance.reassure') }}</p>
      <button @click="retry">{{ $t('maintenance.retry') }}</button>
    </section>
  </div>
  <div v-else-if="!avifSupported" class="error-message container">
    <header>
      <h2 class="title">{{ $t('footer.updateBrowser') }}</h2>
    </header>
    <section class="box">
      <p>{{ $t('footer.avifUnsupported') }}</p>
    </section>
  </div>
  <template v-else>
    <NavBar />
    <!-- WP19 S1: renders nothing unless the 2D opt-in is on AND this is the
         classic game board, so the default experience is unchanged. -->
    <DioramaSwitch v-if="isDioramaOptedIn()" />
    <main class="router-container">
      <Suspense @resolve="hideAppLoading">
        <router-view v-slot="{ Component }">
          <transition name="fade">
            <component :is="Component" :key="routeKey" />
          </transition>
        </router-view>
        <template #fallback>
          {{ $t('deckUi.loading') }}
        </template>
      </Suspense>
    </main>
    <ModalsContainer />
  </template>
  <Toasts />
  <footer>
    <i18n-t keypath="footer.notice" tag="span" scope="global"
      ><template #game
        ><a
          href="https://www.fantasyflightgames.com/en/products/arkham-horror-the-card-game/"
          rel="noreferrer"
          target="_blank"
          tabindex="-1"
          >{{ $t('footer.gameName') }}</a
        ></template
      ><template #ffg
        ><a
          href="https://www.fantasyflightgames.com"
          rel="noreferrer"
          target="_blank"
          tabindex="-1"
          >{{ $t('footer.ffg') }}</a
        ></template
      ></i18n-t
    >
    <router-link to="/about">{{ $t('nav.about') }}.</router-link>
    <!-- WP14: the fork's issue tracker, beside the internal reports page. -->
    <a class="footer-feedback" :href="FEEDBACK_URL" target="_blank" rel="noopener noreferrer">
      {{ $t('nav.feedback') }}
      <font-awesome-icon icon="external-link" class="external-icon" />
    </a>
  </footer>
</template>

<script lang="ts" setup>
import { ModalsContainer } from 'vue-final-modal'
import { computed, ref, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useSiteSettingsStore } from '@/stores/site_settings'
import { maintenanceActive, maintenanceMessage } from '@/maintenance'
import { checkImageExists, installLocalizedImageFallback } from '@/arkham/helpers'
import { hideAppLoading } from '@/appLoading'
import { primeWatermark } from '@/arkham/unwatermark'
import NavBar from '@/components/NavBar.vue'
import { defineAsyncComponent } from 'vue'
import { isDioramaOptedIn } from '@/arkham/dioramaGate'
/* Lazy: with the opt-in off this chunk is never fetched, so the default
   experience carries no diorama code at all. */
const DioramaSwitch = defineAsyncComponent(() => import('@/arkham/components/2d/DioramaSwitch.vue'))
import Toasts from '@/components/Toasts.vue'
import { currentLocale } from '@/locales/i18n'
import { useDbCardStore } from '@/stores/dbCards'
import { FEEDBACK_URL } from '@/feedbackLink'

const settingsStore = useSiteSettingsStore()

/* S2 (R5): language lifecycle single source. A live locale switch must reload
   the localized card data; previously only a full page reload did, so switching
   language mid-session left names/text in the old language (or all English
   when the new language's fetch had failed once). */
watch(currentLocale, (locale) => {
  void useDbCardStore().initDbCards(locale)
})

/* Vue Router reuses one component instance when only a route param changes, so
 * opening a second game in the same tab kept the first game's `Game.vue` alive
 * -- including a full-screen reveal and the `uiLock` it holds. The new game
 * then came up behind an overlay belonging to the old one, which is
 * indistinguishable from a stuck board. Keying on the game forces a remount.
 *
 * Everything else is keyed by the section -- the top-level record the route
 * matched -- rather than by the route's own name, so a section whose pages are
 * child routes keeps its one instance while they change. Keyed by name, every
 * click in the admin rail destroyed and rebuilt the whole admin shell: for the
 * length of the fade there were two of it in the page, and so two of every
 * `view-transition-name` inside it, which is invalid and aborts the view
 * transition the shell starts -- leaving a stretched snapshot of the old page
 * over the new one. The rail's own `RouterView` is what swaps the section, and
 * it always was. */
const route = useRoute()
const routeKey = computed(() => {
  const section = route.matched[0]?.path ?? String(route.name)
  return route.params.gameId ? `${section}:${route.params.gameId}` : section
})

/* A full reload rather than refetching: the window may have ended a build
 * later, and a client that sat through it holding stale chunks and a dead
 * socket is better off starting clean. */
function retry() {
  window.location.reload()
}

onMounted(async () => {
  /* 13KB, needed before any card can be un-watermarked; fetching it now keeps
   * it off the critical path of the first card someone looks at. */
  primeWatermark()
  installLocalizedImageFallback()
  await settingsStore.init()
  avifSupported.value = await checkAvifSupport()
  await checkImageExists()
  /* Maintenance and the unsupported-browser notice render INSTEAD of the router
   * view, so Suspense never resolves and would leave the splash sitting on top
   * of the very message the player needs to read. */
  if (maintenanceActive.value || !avifSupported.value) hideAppLoading()
})
const avifSupported = ref(true)
const checkAvifSupport = (): Promise<boolean> => {
  return new Promise((resolve) => {
    const image = new Image()
    image.onerror = () => resolve(false)
    image.onload = () => resolve(true)
    image.src =
      'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAAB0AAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQ0MAAAAABNjb2xybmNseAACAAIAAYAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACVtZGF0EgAKCBgANogQEAwgMg8f8D///8WfhwB8+ErK42A='
  })
}
</script>
