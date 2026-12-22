/* WP25-4 · 3D alpha paper-doll rig (Roland v6, 5 layers).
 *
 * Object3D pivot hierarchy: root (ground pivot at feet) -> per-layer pivot
 * Object3D -> alphaTest plane. Motion declaration (supervisor / rigContract):
 *   legs static base; torso BREATH-ONLY (subtle scale.y); armR LOCKED;
 *   armL + head SWAY +/-2.5deg about shoulder/neck pivots. lean/flinch are
 *   triggered root rotations. alphaTest + depthWrite + alphaMap (hard cutout,
 *   no transparent sort). Depth band: foreground walkBand z.
 *
 * Metric by construction (F2): 680px -> 1.70m @400px/m; feet == floorY via the
 * padded-frame ground pivot [508,1511] (F1). Engaged ring + facedown/Unplaced
 * generic back are gameplay visual states (no card identity leak, A1).
 */
import * as THREE from 'three'
import {
  ROLAND_V6_LAYERS,
  ROLAND_CONFIG,
  GHOUL_V6R6_LAYERS,
  GHOUL_CONFIG,
  GHOUL_RENDER_HEIGHT_M,
  LITA_V6R3_LAYERS,
  LITA_CONFIG,
  LITA_RENDER_HEIGHT_M,
  layerMetricSize,
  layerWorldPivot,
  layerPlaneOffset,
  characterHeightM,
  clampSway,
  SWAY_MAX_DEG,
  type LayerName,
  type RigConfig,
  type RigLayer,
} from './rigContract'

export interface PaperDollOptions {
  scene: THREE.Scene
  registerTexture?: (t: THREE.Texture) => void
  /** world position of the ground pivot (feet). */
  position?: [number, number, number]
  /** foreground walkBand depth. */
  z?: number
  assetPrefix?: string
  /** rig layers + metric config (default Roland v6; ghoul v6r6 passes its own). */
  layers?: RigLayer[]
  config?: RigConfig
  /** declared render height override (ghoul bbox 1.8825m vs anatomical 1.90m). */
  heightM?: number
}

export interface PaperDoll {
  root: THREE.Group
  heightM: number
  feetY: number
  pivots: Record<LayerName, THREE.Object3D>
  /** current sway angle (deg) applied to armL/head. */
  swayDeg: number
  setEngaged: (on: boolean) => void
  setFacedown: (on: boolean) => void
  isEngaged: () => boolean
  isFacedown: () => boolean
  flinch: () => void
  update: (tSeconds: number) => void
  dispose: () => void
}

async function layerTextures(
  colorUrl: string,
  maskUrl: string,
  register?: (t: THREE.Texture) => void,
): Promise<{ map: THREE.Texture; alphaMap: THREE.Texture }> {
  const load = async (url: string) => {
    const res = await fetch(url)
    return createImageBitmap(await res.blob())
  }
  const [color, mask] = await Promise.all([load(colorUrl), load(maskUrl)])
  const make = (bmp: ImageBitmap, srgb: boolean) => {
    const canvas = document.createElement('canvas')
    canvas.width = bmp.width
    canvas.height = bmp.height
    canvas.getContext('2d')!.drawImage(bmp, 0, 0)
    bmp.close()
    const tex = new THREE.CanvasTexture(canvas)
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace
    tex.needsUpdate = true
    register?.(tex)
    return tex
  }
  return { map: make(color, true), alphaMap: make(mask, false) }
}

const DEG = Math.PI / 180

export async function buildPaperDoll(opts: PaperDollOptions): Promise<PaperDoll> {
  const prefix = opts.assetPrefix ?? '/diorama/roland-v6-'
  const layers = opts.layers ?? ROLAND_V6_LAYERS
  const cfg = opts.config ?? ROLAND_CONFIG
  const heightM = opts.heightM ?? characterHeightM(cfg)
  const baseZ = opts.z ?? 0.6
  const root = new THREE.Group()
  const [px, py, pz] = opts.position ?? [0, 0, baseZ]
  root.position.set(px, py, pz)
  const disposables: { dispose: () => void }[] = []
  const pivots = {} as Record<LayerName, THREE.Object3D>
  const textures: THREE.Texture[] = []

  for (const layer of layers) {
    const { w, h } = layerMetricSize(layer, cfg)
    const { map, alphaMap } = await layerTextures(
      `${prefix}${layer.name}.avif`,
      `${prefix}${layer.name}-mask.avif`,
      opts.registerTexture,
    )
    textures.push(map, alphaMap)
    const geo = new THREE.PlaneGeometry(w, h)
    const mat = new THREE.MeshBasicMaterial({
      map,
      alphaMap,
      alphaTest: 0.5,
      transparent: false,
      depthWrite: true,
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(geo, mat)
    const pivot = new THREE.Object3D()
    const [wpx, wpy] = layerWorldPivot(layer, cfg)
    pivot.position.set(wpx, wpy, layer.z * 0.004) /* depth band separation */
    const [ox, oy] = layerPlaneOffset(layer, cfg)
    mesh.position.set(ox, oy, 0)
    pivot.add(mesh)
    root.add(pivot)
    pivots[layer.name] = pivot
    disposables.push(geo, mat)
  }

  /* Engaged ring (gameplay state, generic — no identity). */
  const ringGeo = new THREE.RingGeometry(0.32, 0.4, 32)
  ringGeo.rotateX(-Math.PI / 2)
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x8a3324) /* approved stamp-oxide exception */,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  })
  const ring = new THREE.Mesh(ringGeo, ringMat)
  ring.position.y = 0.01
  ring.visible = false
  root.add(ring)
  disposables.push(ringGeo, ringMat)

  /* Facedown / Unplaced generic back (no identity, A1). */
  const backGeo = new THREE.PlaneGeometry(0.6, heightM)
  const backMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x1c1b1a) })
  const back = new THREE.Mesh(backGeo, backMat)
  back.position.set(0, heightM / 2, 0.03)
  back.visible = false
  root.add(back)
  disposables.push(backGeo, backMat)

  opts.scene.add(root)

  let swayDeg = 0
  let flinchUntil = 0
  let engaged = false
  let facedown = false
  /* SPEC v1.1 R11: sway layers derived from the rig motion declaration (not
   * hardcoded). Roland/ghoul armR motion 'locked' -> armL+head only (zero change);
   * lita armR motion 'sway' -> armL+armR+head sway +/-2.5deg (R11 restore). */
  const swayLayers = layers.filter((l) => l.motion === 'sway').map((l) => l.name)

  const update = (t: number) => {
    /* idle micro-sway +/-2.5deg on the declared sway layers (motion-driven). */
    swayDeg = clampSway(Math.sin(t * 1.1) * SWAY_MAX_DEG)
    for (const name of swayLayers) pivots[name].rotation.z = swayDeg * DEG
    /* torso breath-only: subtle scale.y, no rotation. */
    pivots.torso.scale.y = 1 + Math.sin(t * 1.6) * 0.008
    /* flinch: brief root lean decay. */
    const now = performance.now() / 1000
    root.rotation.z = now < flinchUntil ? Math.sin((flinchUntil - now) * 20) * 3 * DEG : 0
  }

  return {
    root,
    heightM,
    feetY: py,
    pivots,
    get swayDeg() {
      return swayDeg
    },
    setEngaged: (on) => {
      engaged = on
      ring.visible = on
    },
    setFacedown: (on) => {
      facedown = on
      back.visible = on
      for (const name of Object.keys(pivots) as LayerName[]) pivots[name].visible = !on
    },
    isEngaged: () => engaged,
    isFacedown: () => facedown,
    flinch: () => {
      flinchUntil = performance.now() / 1000 + 0.4
    },
    update,
    dispose: () => {
      opts.scene.remove(root)
      disposables.forEach((d) => d.dispose())
      textures.forEach((t) => t.dispose())
    },
  }
}

/* Ghoul Priest v6r6 five-layer rig (SIGNOFF-CHAR-01116-v6r6, WHITEWEDGE closed).
 * Replaces the enemy
 * placeholder. Same pivot-hierarchy construction + motion declaration as Roland
 * (legs static / torso breath / armL+head sway / armR locked staff); metric config
 * ghoul v6r6 (400px/m, ground pivot [536,1524], declared render height 1.8825m). */
export async function buildGhoulDoll(
  opts: Omit<PaperDollOptions, 'layers' | 'config' | 'heightM' | 'assetPrefix'> & {
    assetPrefix?: string
  },
): Promise<PaperDoll> {
  return buildPaperDoll({
    ...opts,
    assetPrefix: opts.assetPrefix ?? '/diorama/ghoul-v6r6-',
    layers: GHOUL_V6R6_LAYERS,
    config: GHOUL_CONFIG,
    heightM: GHOUL_RENDER_HEIGHT_M,
  })
}

/* Lita Chantler v6r3 five-layer rig (VERDICT-01117-v6r3 PASS + REPORT-54 t18
 * full-chain confirmation). Production path loads the lane-edit-v2 pinned bytes
 * from public/diorama/chars/01117/ (sha-verified copy of the t1b lane pins).
 * Roland/ghoul defaults are unchanged; lita is opt-in via this builder. */
export async function buildLitaDoll(
  opts: Omit<PaperDollOptions, 'layers' | 'config' | 'heightM' | 'assetPrefix'> & {
    assetPrefix?: string
  },
): Promise<PaperDoll> {
  return buildPaperDoll({
    ...opts,
    assetPrefix: opts.assetPrefix ?? '/diorama/chars/01117/v1-lita-',
    layers: LITA_V6R3_LAYERS,
    config: LITA_CONFIG,
    heightM: LITA_RENDER_HEIGHT_M,
  })
}

/* Enemy placeholder paper-doll (single plane) until ghoul v6r2 sign-off.
 * Declared hunched render height 1.8825m vs anatomical 1.90m (pose reduction). */
export interface EnemyDoll {
  root: THREE.Group
  renderHeightM: number
  setEngaged: (on: boolean) => void
  update: (t: number) => void
  dispose: () => void
}

export async function buildEnemyPlaceholder(opts: {
  scene: THREE.Scene
  renderHeightM: number
  position?: [number, number, number]
  colorUrl?: string
  maskUrl?: string
  registerTexture?: (t: THREE.Texture) => void
}): Promise<EnemyDoll> {
  const root = new THREE.Group()
  const [x, y, z] = opts.position ?? [1.5, 0, 0.6]
  root.position.set(x, y, z)
  const disposables: { dispose: () => void }[] = []
  const h = opts.renderHeightM
  const geo = new THREE.PlaneGeometry(h * 0.6, h)
  let mat: THREE.MeshBasicMaterial
  const textures: THREE.Texture[] = []
  if (opts.colorUrl && opts.maskUrl) {
    const { map, alphaMap } = await layerTextures(opts.colorUrl, opts.maskUrl, opts.registerTexture)
    textures.push(map, alphaMap)
    mat = new THREE.MeshBasicMaterial({
      map,
      alphaMap,
      alphaTest: 0.5,
      transparent: false,
      depthWrite: true,
      side: THREE.DoubleSide,
    })
  } else {
    mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3a2f28), side: THREE.DoubleSide })
  }
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.y = h / 2 /* feet on floor */
  root.add(mesh)
  disposables.push(geo, mat)
  const ringGeo = new THREE.RingGeometry(0.3, 0.38, 32)
  ringGeo.rotateX(-Math.PI / 2)
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x8a3324),
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  })
  const ring = new THREE.Mesh(ringGeo, ringMat)
  ring.position.y = 0.01
  ring.visible = false
  root.add(ring)
  disposables.push(ringGeo, ringMat)
  opts.scene.add(root)
  return {
    root,
    renderHeightM: h,
    setEngaged: (on) => {
      ring.visible = on
    },
    update: (t) => {
      mesh.rotation.z = Math.sin(t * 0.9) * 1.5 * DEG /* subtle lurk sway */
    },
    dispose: () => {
      opts.scene.remove(root)
      disposables.forEach((d) => d.dispose())
      textures.forEach((t) => t.dispose())
    },
  }
}
