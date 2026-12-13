declare module '*.vue' {
  import type { DefineComponent } from 'vue'

  const component: DefineComponent<{}, {}, any>
  export default component
}

/* Build-stamped card-data version (vite.config.js define). */
declare const __CARDS_VERSION__: string
