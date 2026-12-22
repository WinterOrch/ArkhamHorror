/* TEST-ONLY shared staging helper (SC-14① staging extension, t6 ruling).
 *
 * ?staging=lita-lane loads the t1b pinned lane-edit lita bytes from
 * /tests-staging/lita-lane/ (sha-verified copy of ~/diorama-art/out/lane-pinned/
 * lita/). Production public/diorama is NEVER touched; the lita integration commit
 * stays deferred until v6r3 PASS + ego convergence. This helper is imported ONLY
 * by the test harnesses (rig / building / fog / landscape); no production module
 * imports it. The lita PaperDoll is inserted at the study spawn/observer seat for
 * the four-composition-view re-shoot (overview / focus / fog / landscape).
 *
 * Rig geometry comes from the lane-edit-v2 proc fixture; rig motion per proc.rig
 * (lita armR SWAYS, unlike Roland/ghoul armR LOCKED). Composition-view inserts use
 * the neutral build pose (motion is exercised by the rig harness lane). */
import * as THREE from 'three'
import { buildPaperDoll, type PaperDoll } from '@/arkham/components/3d/PaperDoll3D'
import {
  PX_PER_M,
  type LayerName,
  type RigConfig,
  type RigLayer,
  type RigMotion,
} from '@/arkham/components/3d/rigContract'
import type { ThreeScene } from '@/arkham/components/3d/threeScene'
import litaProc from './fixtures/diorama/chars-lita-proc.json'

export const STAGING = new URLSearchParams(location.search).get('staging')
export const LITA_STAGING_PREFIX = '/tests-staging/lita-lane/lita-lane-'

export const LITA_MOTION: Record<LayerName, RigMotion> = {
  legs: 'static',
  torso: 'breath',
  armL: 'sway',
  armR: 'sway',
  head: 'sway',
}

export function litaStagingRig(): { config: RigConfig; layers: RigLayer[]; heightM: number } {
  const config: RigConfig = {
    groundPivotNative: litaProc.groundPivotNative as [number, number],
    globalScale: litaProc.globalScale,
    pxPerM: PX_PER_M,
    charHeightPx: litaProc.charHeightPx,
  }
  const layers: RigLayer[] = litaProc.layers.map((l) => {
    const name = l.name.replace(/^v1-lita-/, '') as LayerName
    return {
      name,
      z: l.z,
      scaled: l.scaled as [number, number],
      offsetScaled: l.offsetScaled as [number, number],
      pivotScaledInLayer: l.pivotScaledInLayer as [number, number],
      pivotNative: l.pivotNative as [number, number],
      nativeBbox: l.nativeBbox as [number, number, number, number],
      cornersAlpha: l.cornersAlpha as [number, number, number, number],
      decodedBytes: l.decodedBytes,
      motion: LITA_MOTION[name],
    }
  })
  return { config, layers, heightM: litaProc.charHeightPx / PX_PER_M }
}

/** Insert the pinned lita PaperDoll into a live scene at the given seat. Returns
 * the doll (caller may drive .update(t) for motion; composition views use the
 * neutral build pose). Test-only — never called from production code. */
export async function insertLitaStagingDoll(opts: {
  scene: THREE.Scene
  registerTexture: (t: THREE.Texture) => void
  position: [number, number, number]
}): Promise<PaperDoll> {
  const rig = litaStagingRig()
  return buildPaperDoll({
    scene: opts.scene,
    registerTexture: opts.registerTexture,
    position: opts.position,
    assetPrefix: LITA_STAGING_PREFIX,
    layers: rig.layers,
    config: rig.config,
    heightM: rig.heightM,
  })
}

export function litaStagingInfo(): Record<string, unknown> | null {
  if (STAGING !== 'lita-lane') return null
  return {
    version: litaProc.version,
    card: litaProc.card,
    assetPrefix: LITA_STAGING_PREFIX,
    charHeightPx: litaProc.charHeightPx,
    heightM: litaProc.charHeightPx / PX_PER_M,
    globalScale: litaProc.globalScale,
    groundPivotNative: litaProc.groundPivotNative,
  }
}

/** test-only dual-domain re-shoot: set scene background (white/dark) for lita
 * (dark coat) visibility; runtime colour param, no baked token. */
export function setStagingBg(engine: ThreeScene | null, hex: string): void {
  if (!engine) return
  engine.scene.background = new THREE.Color(hex)
  engine.invalidate()
}
