import { RouteLocationNormalized } from 'vue-router'
import { dioramaAllowed } from '@/arkham/dioramaGate'

export default [
  {
    path: '/card-builder',
    name: 'CardBuilder',
    component: () => import('@/arkham/views/CardBuilder.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: Custom Card Sets' },
    props: true,
  },
  {
    /* One of your own sets, open in the builder.
     *
     * Its own url rather than a remembered selection, so a set can be linked to,
     * bookmarked and reopened by a reload -- and so the back button means what
     * it looks like it means after clicking into one. */
    path: '/card-builder/sets/:setId',
    name: 'CardBuilderSet',
    component: () => import('@/arkham/views/CardBuilder.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: Custom Card Sets' },
    props: true,
  },
  {
    // Nested under the card builder's path, so the marketplace reads as part of
    // the same section rather than a separate corner of the app.
    path: '/card-builder/marketplace',
    name: 'CardMarketplace',
    component: () => import('@/arkham/views/CardMarketplace.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: Card Marketplace' },
    props: true,
  },
  {
    /* Your own listings. Its own page rather than a filter on the marketplace,
     * because a listing outlives the set it came from and carries history --
     * versions, decisions, reasons -- that nobody else is shown. */
    path: '/card-builder/listings',
    name: 'MyListings',
    component: () => import('@/arkham/views/MyListings.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: My Listings' },
    props: true,
  },
  {
    // One published set, in full. The listing only carries a row's worth of
    // cards, so seeing the rest is its own page rather than a taller row.
    path: '/card-builder/marketplace/:publishedId',
    name: 'CardMarketplaceSet',
    component: () => import('@/arkham/views/MarketplaceSet.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: Card Marketplace' },
    props: true,
  },
  {
    /* A set somebody shared the link to. Its own page, nested with the rest of
     * the section, rather than a mode of the marketplace: this set has not been
     * published, has no version and no listing, and the only thing to do with
     * it is take it.
     *
     * Behind auth like everything else here. Opening the link is what records
     * that you have access, so there has to be a "you" -- and taking the cards
     * means having a library to put them in. The router sends a signed-out
     * visitor to sign in and brings them back to the link. */
    path: '/card-builder/shared/:token',
    name: 'SharedCardSet',
    component: () => import('@/arkham/views/SharedSet.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: Shared Card Set' },
    props: true,
  },
  {
    path: '/cards',
    name: 'Cards',
    component: () => import('@/arkham/views/Cards.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: Cards' },
    props: true,
  },
  {
    path: '/deck/:deckId',
    name: 'Deck',
    component: () => import('@/arkham/views/Deck.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: Deck' },
    props: true,
  },
  {
    path: '/decks',
    name: 'Decks',
    component: () => import('@/arkham/views/Decks.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: Decks' },
    props: true,
  },
  {
    /* The deckbuilder (Phase 3). Query carries the context: `investigator=<code>`
     * starts a fresh build, `deck=<deckId>` loads a saved deck for editing.
     * `mode=upgrade&game=<id>` is reserved for the P1 between-scenario upgrade. */
    path: '/deck-builder',
    name: 'DeckBuilder',
    component: () => import('@/arkham/views/DeckBuilder.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: Deck Builder' },
    props: true,
  },
  {
    path: '/achievements',
    name: 'Achievements',
    component: () => import('@/arkham/views/Achievements.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: Achievements' },
    props: true,
  },
  {
    path: '/campaigns/new',
    name: 'NewCampaign',
    component: () => import('@/arkham/views/NewCampaign.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: New Game' },
    props: true,
  },
  {
    path: '/events/:id',
    name: 'OrganizerDashboard',
    component: () => import('@/arkham/views/OrganizerDashboard.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: Organizer Dashboard' },
    props: true,
  },
  {
    path: '/games/:gameId',
    name: 'Game',
    component: () => import('@/arkham/views/Game.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror' },
    props: true,
  },
  {
    path: '/admin/games/:gameId',
    name: 'AdminGame',
    component: () => import('@/arkham/views/Game.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror' },
    props: (route: RouteLocationNormalized) => ({ ...route.params, spectate: true }),
  },
  {
    path: '/games/:gameId/spectate',
    name: 'Spectate',
    component: () => import('@/arkham/views/Game.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: Spectate' },
    props: (route: RouteLocationNormalized) => ({ ...route.params, spectate: true }),
  },
  {
    path: '/games/:gameId/log',
    name: 'CampaignLog',
    component: () => import('@/arkham/views/CampaignLog.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: Campaign Log' },
    props: true,
  },
  {
    path: '/games/:gameId/join',
    name: 'JoinGame',
    component: () => import('@/arkham/views/JoinGame.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: Join Game' },
    props: true,
  },
  {
    path: '/games/:gameId/claim-seat',
    name: 'ClaimSeat',
    component: () => import('@/arkham/views/ClaimSeat.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: Claim Seat' },
    props: true,
  },
  {
    path: '/games/:gameId/replay',
    name: 'ReplayGame',
    component: () => import('@/arkham/views/ReplayGame.vue'),
    meta: { requiresAuth: true, title: 'Arkham Horror: Replay' },
    props: true,
  },
  {
    /* WP19 S1: the 2D walk-through diorama. Lazy, and gated twice -- route meta
     * plus the localStorage opt-in (default OFF). The guard runs BEFORE the
     * component mounts, so with the flag off no diorama chunk is fetched and no
     * socket is opened: the classic board is byte-for-byte the same experience. */
    path: '/games/:gameId/2d',
    name: 'Game2D',
    component: () => import('@/arkham/views/Game2D.vue'),
    meta: { requiresAuth: true, diorama: true, title: 'Arkham Horror: 2D' },
    props: true,
    beforeEnter: (to: RouteLocationNormalized) => {
      if (!dioramaAllowed(to.meta as Record<string, unknown>)) return `/games/${to.params.gameId}`
      return true
    },
  },
  {
    /* C15: spectate is read-only. Same gate, same view, no answers. */
    path: '/games/:gameId/2d/spectate',
    name: 'Game2DSpectate',
    component: () => import('@/arkham/views/Game2D.vue'),
    meta: { requiresAuth: true, diorama: true, title: 'Arkham Horror: 2D Spectate' },
    props: (route: RouteLocationNormalized) => ({ ...route.params, spectate: true }),
    beforeEnter: (to: RouteLocationNormalized) => {
      if (!dioramaAllowed(to.meta as Record<string, unknown>)) return `/games/${to.params.gameId}`
      return true
    },
  },
  {
    /* WP25-1: the 2.5D Three.js diorama. Same opt-in gate as the 2D view; three
     * is lazy-loaded only here, so the main bundle ships zero three bytes when
     * the gate is OFF (DEVIATION-WP25-BUNDLE). */
    path: '/games/:gameId/3d',
    name: 'Game3D',
    component: () => import('@/arkham/views/Game3D.vue'),
    meta: { requiresAuth: true, diorama: true, title: 'Arkham Horror: 2.5D' },
    props: true,
    beforeEnter: (to: RouteLocationNormalized) => {
      if (!dioramaAllowed(to.meta as Record<string, unknown>)) return `/games/${to.params.gameId}`
      return true
    },
  },
  {
    path: '/games/:gameId/3d/spectate',
    name: 'Game3DSpectate',
    component: () => import('@/arkham/views/Game3D.vue'),
    meta: { requiresAuth: true, diorama: true, title: 'Arkham Horror: 2.5D Spectate' },
    props: (route: RouteLocationNormalized) => ({ ...route.params, spectate: true }),
    beforeEnter: (to: RouteLocationNormalized) => {
      if (!dioramaAllowed(to.meta as Record<string, unknown>)) return `/games/${to.params.gameId}`
      return true
    },
  },
]
