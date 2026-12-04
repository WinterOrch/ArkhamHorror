import { ref, onMounted, onUnmounted } from 'vue';

/* The 800px mobile breakpoint (plan §3.1), shared by the reactive composable
 * below and setup-time reads that run before onMounted (Scenario.vue's
 * initial board zoom). One spelling so CSS and JS never disagree. */
export function isMobileViewport(): boolean {
  return window.innerWidth <= 800;
}

export function IsMobile() {
  const isMobile = ref(false);

  function updateIsMobile() {
    isMobile.value = isMobileViewport();
  }

  onMounted(() => {
    updateIsMobile();
    window.addEventListener('resize', updateIsMobile);
  });

  onUnmounted(() => {
    window.removeEventListener('resize', updateIsMobile);
  });

  return { isMobile };
}