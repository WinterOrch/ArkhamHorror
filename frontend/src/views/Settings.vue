<script lang="ts" setup>
import { useUserStore } from '@/stores/user'
import { storeToRefs } from 'pinia'
import type { User } from '@/types'
import api from '@/api'
import SettingsForm from '@/components/SettingsForm.vue'
import { useRouter } from 'vue-router'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { isDioramaOptedIn, setDioramaOptedIn } from '@/arkham/dioramaGate'
import { installDioramaMessages } from '@/arkham/components/2d/dioramaMessages'

const store = useUserStore()
const { currentUser } = storeToRefs(store)
const router = useRouter()
const { t } = useI18n()
installDioramaMessages()
/* WP19 S1 opt-in, default OFF. Same localStorage shape as arkhamUseVariants. */
const dioramaOptIn = ref(isDioramaOptedIn())
function toggleDiorama(enabled: boolean) {
  dioramaOptIn.value = enabled
  setDioramaOptedIn(enabled)
}

const updateSettings = async (settings: {
  beta: boolean
  phaseTransitionNotifications: boolean
  allowSpectatorsByDefault: boolean
}) => {
  await api.put<User>('settings', settings)
  await store.setCurrentUser()
}

const deleteAccount = async () => {
  await store.deleteAccount()
  router.push('/sign-in')
}
</script>

<template>
  <SettingsForm
    v-if="currentUser"
    :user="currentUser"
    :updateSettings="updateSettings"
    :deleteAccount="deleteAccount"
  />
  <!-- WP19 S1: an experimental preference, additive to the form above. -->
  <section class="box" data-diorama-optin>
    <label class="dk-optin-row">
      <input
        type="checkbox"
        :checked="dioramaOptIn"
        data-diorama-optin-toggle
        @change="toggleDiorama(($event.target as HTMLInputElement).checked)"
      />
      {{ t('diorama.optInLabel') }}
    </label>
    <p class="dk-optin-hint">{{ t('diorama.optInHint') }}</p>
  </section>
</template>

<style scoped>
.dk-optin-row {
  display: flex;
  gap: 8px;
  align-items: center;
  font-size: 14px;
}
.dk-optin-hint {
  font-size: 13px;
  color: var(--warm-muted);
}
</style>
