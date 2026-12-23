/* WP25-3 · glTF era-prop kit pipeline — decision-gate spec.
 *
 * Anchors (work-order-25d §2 WP25-3), headless swiftshader, two gate forms:
 *   metric by construction (glTF Y-up world bbox re-measure +-2%); A1 revealed
 *   gate (unrevealed room props=0); shared geometry + InstancedMesh; stagger
 *   <=50ms; kit glb <=150KB; unlit (MeshBasicMaterial); secondary cutout alphaMap
 *   plane (alphaTest, transparent:false); GPU within cap + dispose parity {0,0}.
 *
 * Placeholder kit until t18 assets pass t1c scene v5 + supervision sign-off.
 */
import { test, expect } from '@playwright/test'

const GATE_FORMS = ['landscape-844x390', 'desktop-1440x900']
const GL_ARGS = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']

test.use({ launchOptions: { args: GL_ARGS } })

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(!GATE_FORMS.includes(testInfo.project.name), 'kit runs on the two gate forms')
  await page.goto('/tests/diorama-kit-harness.html')
  await page.waitForFunction(() => window.__dioramaKit?.ready() === true, null, { timeout: 30000 })
})

test('boot: kit loads unlit, glb <=150KB, GPU within cap', async ({ page }, testInfo) => {
  expect(await page.evaluate(() => window.__dioramaKit.error())).toBeNull()
  expect(await page.evaluate(() => window.__dioramaKit.propCount())).toBeGreaterThan(0)
  expect(await page.evaluate(() => window.__dioramaKit.unlit())).toBe(true)
  const glb = await page.evaluate(() => window.__dioramaKit.glbBytes())
  expect(glb, `glb ${glb}B <= 150KB`).toBeLessThanOrEqual(150 * 1024)
  const gpu = await page.evaluate(() => window.__dioramaKit.gpuInfo())
  expect(gpu.withinCap, `GPU ${gpu.totalBytes} <= 60MB`).toBe(true)
  await page.screenshot({
    path: `/home/kumiko/arkham-horror/docs/deckbuilder-design/evidence/wp25-3-kit-${testInfo.project.name}.png`,
  })
})

test('A25 metric by construction: Y-up world bbox re-measure +-2%', async ({ page }) => {
  for (const [prop, target] of [
    ['desk', 0.75],
    ['bookcase', 2.0],
    ['fireplace', 1.2],
    ['chair', 0.9],
  ]) {
    const h = await page.evaluate((p) => window.__dioramaKit.measureHeightM(p), prop)
    expect(
      Math.abs(h - target) / target,
      `${prop} ${h}m within 2% of ${target}`,
    ).toBeLessThanOrEqual(0.02)
    expect(await page.evaluate((p) => window.__dioramaKit.metricOk(p), prop)).toBe(true)
  }
})

test('A1 revealed gate: unrevealed room receives ZERO props', async ({ page }) => {
  expect(await page.evaluate(() => window.__dioramaKit.unrevealedPropCount())).toBe(0)
  expect(await page.evaluate(() => window.__dioramaKit.propCount())).toBeGreaterThan(0)
})

test('atlas + instancing: shared geometry InstancedMesh, instances > props', async ({ page }) => {
  expect(await page.evaluate(() => window.__dioramaKit.hasInstancedMesh())).toBe(true)
  const props = await page.evaluate(() => window.__dioramaKit.propCount())
  const inst = await page.evaluate(() => window.__dioramaKit.instanceCount())
  expect(inst, `instances ${inst} > props ${props} (chair x2)`).toBeGreaterThan(props)
})

test('stagger <= 50ms between inserts', async ({ page }) => {
  const gap = await page.evaluate(() => window.__dioramaKit.staggerMaxGapMs())
  expect(gap, `stagger gap ${gap}ms <= 50`).toBeLessThanOrEqual(50)
})

test('secondary cutout: alphaMap plane, alphaTest, no transparent sort', async ({ page }) => {
  const s = await page.evaluate(() => window.__dioramaKit.addSecondary())
  expect(s.alphaTest).toBe(0.5)
  expect(s.transparent).toBe(false)
  expect(s.hasAlphaMap).toBe(true)
})

test('R-B secondary: aspect-correct silhouette geometry + UV, depthWrite, A4 no green bleed', async ({
  page,
}) => {
  const s = await page.evaluate(() => window.__dioramaKit.addSecondary())
  expect(s.depthWrite, 'depthWrite:true declared contract').toBe(true)
  expect(s.uvCorrect, 'aspect-correct UV (no anisotropic stretch)').toBe(true)
  expect(Math.abs(s.aspect - s.silhouetteAspect)).toBeLessThan(1e-6)
  expect(s.silhouetteProjectionOk, '+-2% silhouette projection').toBe(true)
  expect(s.greenBleed, 'A4 edge-extend: no mip green bleed').toBe(false)
})

test('dispose parity: GPU info back to baseline {0,0}', async ({ page }) => {
  await page.evaluate(() => window.__dioramaKit.addSecondary())
  await page.evaluate(() => window.__dioramaKit.dispose())
  const info = await page.evaluate(() => window.__dioramaKit.postDisposeInfo())
  expect(info.textures).toBe(0)
  expect(info.geometries).toBe(0)
})

/* ==== SIGNOFF-study real era-prop kit (t1c r5 10/10 PASS + convergence) ==== */

test('study real kit: glb x3 total 59524 <=150KB (v1.3.1 pins62-kit), unlit, 4 prop groups', async ({
  page,
}) => {
  const r = await page.evaluate(() => ({
    glb: window.__dioramaKit.studyGlbBytes(),
    unlit: window.__dioramaKit.studyUnlit(),
    props: window.__dioramaKit.studyPropCount(),
  }))
  expect(r.glb).toBe(59524)
  expect(r.glb).toBeLessThanOrEqual(150 * 1024)
  expect(r.unlit, 'KHR_materials_unlit -> MeshBasicMaterial, zero post').toBe(true)
  expect(r.props).toBe(4) /* desk-lamp / wingback / bookcase / mantel */
})

test('study real kit: metric by construction Y-up +-2% (wingback/bookcase/mantel)', async ({
  page,
}) => {
  for (const p of ['wingback', 'bookcase', 'mantel']) {
    const ok = await page.evaluate((prop) => window.__dioramaKit.studyMetricOk(prop), p)
    expect(ok, `${p} height +-2%`).toBe(true)
  }
  const h = await page.evaluate(() => ({
    wingback: window.__dioramaKit.studyMeasureHeightM('wingback'),
    bookcase: window.__dioramaKit.studyMeasureHeightM('bookcase'),
  }))
  expect(h.wingback).toBeCloseTo(1.0, 2)
  expect(h.bookcase).toBeCloseTo(2.2, 2)
})

test('study real kit: A1 unrevealed room receives ZERO props', async ({ page }) => {
  expect(await page.evaluate(() => window.__dioramaKit.studyUnrevealedPropCount())).toBe(0)
})

test('study real kit: stagger <=50ms between inserts', async ({ page }) => {
  const gap = await page.evaluate(() => window.__dioramaKit.studyStaggerMaxGapMs())
  expect(gap).toBeLessThanOrEqual(50)
})

test('study real kit: mantel shell procedural W1.5 D0.25 H1.2 + overhang <=8% disclosed', async ({
  page,
}) => {
  expect(await page.evaluate(() => window.__dioramaKit.studyMantelShellOk())).toBe(true)
  expect(await page.evaluate(() => window.__dioramaKit.studyMantelShellHeightM())).toBeCloseTo(
    1.2,
    3,
  )
  /* mantel-wide albedo silW 1.5925 covers shell W1.5 -> +6.2% overhang disclosed */
  expect(await page.evaluate(() => window.__dioramaKit.studyMantelOverhangOk())).toBe(true)
})

test('study real kit: mantel-group cutouts R-B aspect-correct + depthWrite:true', async ({
  page,
}) => {
  const r = await page.evaluate(() => ({
    count: window.__dioramaKit.studyCutoutCount(),
    depthWrite: window.__dioramaKit.studyCutoutDepthWrite(),
    aspect: window.__dioramaKit.studyCutoutAspectCorrect(),
  }))
  expect(r.count).toBe(2) /* mantel-wide x1 + portraits x1 (candlestick x2 now 3D UV proxy, R8) */
  expect(r.depthWrite, 'secondary depthWrite:true declared').toBe(true)
  expect(r.aspect, 'silhouetteProjectionR_B aspect-correct UV, no anisotropic stretch').toBe(true)
})

test('study real kit: declared sub-ledger registered (transfer/staging/GPU/glb)', async ({
  page,
}) => {
  const l = await page.evaluate(() => window.__dioramaKit.studySubledger())
  expect(l.glbBytes).toBe(59524)
  expect(l.transferBytes).toBe(91532)
  expect(l.decodedAlbedoStaging).toBe(6737360)
  expect(l.gpuTextureResident).toBe(8980901)
})

test('WP25-10 ② true-3D: glb shells visible with atlas map, desk-top secondary cutouts retired', async ({
  page,
}) => {
  /* DEVIATION-WP25-FURN-2D correction: the FURN-2D shell-hide + desk-top secondary
   * cutout planes are retired; the glb shells render TRUE-3D opaque with per-face
   * atlas UV + half-res atlas baseColorTexture (regen-kit-uv.mjs ①). */
  const info = await page.evaluate(() => window.__dioramaKit.studySecondaryInfo())
  expect(info.length, 'desk-top secondary cutouts retired from glb').toBe(0)
  expect(
    await page.evaluate(() => window.__dioramaKit.studyShellVisibleCount()),
    '12 true-3D shells visible (desk/lamp-base/stem/lampShade/inkwell/bookcase + wingback 6 authored parts)',
  ).toBe(12)
  /* every visible shell carries an atlas map, opaque (transparent:false). */
  const shells = await page.evaluate(() => {
    const out = []
    window.__dioramaKit.studyKitGroupTraverse((o) => {
      const m = o.material
      if (
        o.isMesh &&
        m &&
        m.visible !== false &&
        o.visible &&
        o.name !== 'collisionProxy' &&
        o.name !== 'contactShadow'
      ) {
        out.push({ name: o.name, hasMap: !!m.map, transparent: m.transparent })
      }
    })
    return out
  })
  const glbShells = shells.filter((s) =>
    [
      'partner-desk',
      'banker-lamp-base',
      'banker-lamp-stem',
      'lampShade',
      'inkwell',
      'wingBack',
      'seatCushion',
      'wingArmL',
      'wingArmR',
      'wingWingL',
      'wingWingR',
      'bookcase',
    ].includes(s.name),
  )
  expect(glbShells.length).toBe(12)
  for (const s of glbShells) {
    /* SPEC v1.2 R9' (supersedes D6 plain-brass): ALL 12 shells bind a baked
     * baseColorTexture; the lamp base/stem now sample the baked brass atlas
     * (atlas-brass-half.png), closing the plain-colour gap. */
    expect(s.hasMap, `${s.name} atlas map bound`).toBe(true)
    expect(s.transparent, `${s.name} opaque`).toBe(false)
  }
})

test('KIT-ALPHA-RECT: A4 no green bleed on glb secondary colour-map border', async ({ page }) => {
  expect(await page.evaluate(() => window.__dioramaKit.studyGreenBleed())).toBe(false)
})

test('SPEC v1.3 T6: volume light <=30 tris/room, idle static, flicker one-shot self-reset', async ({
  page,
}) => {
  const tris = await page.evaluate(() => window.__dioramaKit.studyVolumeLightTris())
  expect(tris, `volume light ${tris} tris > 0`).toBeGreaterThan(0)
  expect(tris, `volume light ${tris} tris <= 30/room`).toBeLessThanOrEqual(30)
  /* idle STATIC (rAF0 red line): F6 single flame tetra scale 1 before flicker. */
  const idle = await page.evaluate(() => window.__dioramaKit.studyVolumeLightFlameScales())
  expect(idle.length, 'F6 single flame tetra').toBe(1)
  for (const s of idle)
    expect(
      s.every((v) => Math.abs(v - 1) < 1e-6),
      'idle flame scale 1',
    ).toBe(true)
  /* flicker one-shot: scales perturb mid-tween then self-reset to 1 (fill-none). */
  await page.evaluate(() => window.__dioramaKit.studyFlickerVolumeLight())
  await page.waitForTimeout(150)
  const mid = await page.evaluate(() => window.__dioramaKit.studyVolumeLightFlameScales())
  expect(
    mid.some((s) => s.some((v) => Math.abs(v - 1) > 1e-3)),
    'flicker perturbs flame scales',
  ).toBe(true)
  await page.waitForTimeout(700)
  const done = await page.evaluate(() => window.__dioramaKit.studyVolumeLightFlameScales())
  for (const s of done)
    expect(
      s.every((v) => Math.abs(v - 1) < 1e-6),
      'flicker self-reset scale 1',
    ).toBe(true)
})

test('study dispose expose: studyPostDisposeInfo populated after studyDispose (gap fix)', async ({
  page,
}) => {
  await page.evaluate(() => window.__dioramaKit.studyDispose())
  const info = await page.evaluate(() => window.__dioramaKit.studyPostDisposeInfo())
  expect(info, 'studyPostDisposeInfo not null after studyDispose').not.toBeNull()
  /* P2 DISPOSE-LEDGER: post {0,0} + bytes 0 (ledger decremented, geometry released). */
  expect(info.textures).toBe(0)
  expect(info.geometries).toBe(0)
  expect(info.textureBytes).toBe(0)
  expect(info.framebufferBytes).toBe(0)
  expect(info.totalBytes).toBe(0)
})
