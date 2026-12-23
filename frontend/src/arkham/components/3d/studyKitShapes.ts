/* WP25-10 threejs-skills silhouette-first authored kit shapes (model-recipes).
 *
 * The glb box-proxy shells read as slabs; model-recipes pins "recognizable as a
 * dark shape before materials". This builds AUTHORED geometry at runtime with
 * THREE.ExtrudeGeometry (wingback curved back / wings / rolled arms) and
 * THREE.LatheGeometry (banker-lamp dome shade), named child meshes
 * (wingBack / wingArmL / wingArmR / seatCushion / lampShade), a SEPARATE simple
 * collision proxy, and a cheap contact-shadow disc. The atlas material from the
 * glb shell is reused; UV is remapped per-face to the UV-01 cell content regions
 * (front faces -> front cell, side faces -> side cell; lathe -> cyl wrap).
 * Metres follow STUDY_PROP_METRICS (+-2%): wingback bbox h1.0, lamp dome top
 * contributes to the desk-lamp composition top 1.20m.
 */
import * as THREE from 'three'
import gsap from 'gsap'
import { tokenColor } from './roomShell'

const GUTTER = 4 /* half-res gutter px (matches regen cellUV) */
/* atlas half-res dims (ATLAS_DIMS): wingback 256x256, lamp 128x64. */
const CELL = {
  front: [0, 0],
  back: [1, 0],
  top: [2, 0],
  bottom: [0, 1],
  left: [1, 1],
  right: [2, 1],
} as const
type Face = keyof typeof CELL
function cellUV(face: Face, uf: number, vf: number, aw: number, ah: number): [number, number] {
  const [col, row] = CELL[face]
  const cw = aw / 3,
    ch = ah / 2
  const u0 = (col * cw + GUTTER) / aw,
    u1 = ((col + 1) * cw - GUTTER) / aw
  const v0 = (row * ch + GUTTER) / ah,
    v1 = ((row + 1) * ch - GUTTER) / ah
  return [u0 + uf * (u1 - u0), v0 + vf * (v1 - v0)]
}
/* Remap an ExtrudeGeometry's UV per-vertex by normal: front/back faces (|nz|~1)
 * map their (x,y) into the front cell; side walls map into the right cell. The
 * geometry is authored in local metres centred on the part. */
function remapExtrudeUV(geo: THREE.BufferGeometry, aw: number, ah: number): void {
  geo.computeBoundingBox()
  const bb = geo.boundingBox!
  const pos = geo.attributes.position as THREE.BufferAttribute
  const nrm = geo.attributes.normal as THREE.BufferAttribute
  const uv = geo.attributes.uv as THREE.BufferAttribute
  const sx = bb.max.x - bb.min.x || 1,
    sy = bb.max.y - bb.min.y || 1
  for (let i = 0; i < pos.count; i++) {
    const nz = Math.abs(nrm.getZ(i))
    const uf = (pos.getX(i) - bb.min.x) / sx
    const vf = (pos.getY(i) - bb.min.y) / sy
    const [u, v] = nz > 0.5 ? cellUV('front', uf, vf, aw, ah) : cellUV('right', uf, vf, aw, ah)
    uv.setXY(i, u, v)
  }
  uv.needsUpdate = true
}
/* extrude a 2D profile (x,y) along Z by depth, centred. */
function extrudeProfile(points: [number, number][], depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  shape.moveTo(points[0][0], points[0][1])
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1])
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 })
  geo.translate(0, 0, -depth / 2)
  return geo
}
export interface AuthoredProp {
  group: THREE.Group
  collisionProxy: THREE.Mesh
  contactShadow: THREE.Mesh
  dispose: () => void
}
function contactShadowDisc(rx: number, rz: number): THREE.Mesh {
  const geo = new THREE.CircleGeometry(1, 20)
  geo.rotateX(-Math.PI / 2)
  geo.scale(rx, 1, rz)
  const mat = new THREE.MeshBasicMaterial({
    color: tokenColor('var(--ink)'),
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  })
  const m = new THREE.Mesh(geo, mat)
  m.position.y = 0.002
  m.name = 'contactShadow'
  m.renderOrder = -1
  return m
}
function collisionBox(w: number, h: number, d: number, y: number): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d)
  const mat = new THREE.MeshBasicMaterial({ visible: false })
  const m = new THREE.Mesh(geo, mat)
  m.position.y = y
  m.name = 'collisionProxy'
  return m
}
/* Wingback: tall curved button-tufted back (rise 1.0) + forward wings + rolled
 * arms + thick seat cushion. bbox height 1.0m. Named children. */
export function buildWingbackVisual(material: THREE.Material): AuthoredProp {
  const aw = 256,
    ah = 256
  const group = new THREE.Group()
  group.name = 'wingback-chair'
  const disposables: { dispose: () => void }[] = [material]
  const add = (name: string, geo: THREE.BufferGeometry, x: number, y: number, z: number) => {
    remapExtrudeUV(geo, aw, ah)
    const m = new THREE.Mesh(geo, material)
    m.name = name
    m.position.set(x, y, z)
    group.add(m)
    disposables.push(geo)
    return m
  }
  /* curved-top back panel (silhouette first), 0.75 wide x 1.0 tall x 0.14 deep. */
  add(
    'wingBack',
    extrudeProfile(
      [
        [-0.375, 0],
        [0.375, 0],
        [0.375, 0.82],
        [0.33, 0.93],
        [0.2, 1.0],
        [-0.2, 1.0],
        [-0.33, 0.93],
        [-0.375, 0.82],
      ],
      0.14,
    ),
    0,
    0,
    -0.33,
  )
  /* seat cushion. */
  add(
    'seatCushion',
    extrudeProfile(
      [
        [-0.3, 0],
        [0.3, 0],
        [0.3, 0.2],
        [-0.3, 0.2],
      ],
      0.6,
    ),
    0,
    0.33,
    0.08,
  )
  /* rolled arms (scroll profile) left/right. */
  const armProfile: [number, number][] = [
    [0, 0],
    [0.16, 0],
    [0.16, 0.26],
    [0.12, 0.32],
    [0.04, 0.32],
    [0, 0.26],
  ]
  /* SPEC v1.2 R9' mirror symmetry: the right arm/wing previously reused the +x
   * profile, flaring OUTWARD to +0.46 while the left stayed inward (-0.14) ->
   * runtime W 0.835 vs registered 0.75 (+11.3%). Mirror the right profile inward
   * (negate x, reverse winding) so both arms/wings are +/- symmetric within the
   * 0.75 back panel; runtime W = 0.75 +/-2%. */
  const mirrorX = (p: [number, number][]): [number, number][] =>
    p.map(([x, y]) => [-x, y] as [number, number]).reverse()
  add('wingArmL', extrudeProfile(armProfile, 0.66), -0.3, 0.43, 0.07)
  add('wingArmR', extrudeProfile(mirrorX(armProfile), 0.66), 0.3, 0.43, 0.07)
  /* forward wings (curved plates). */
  const wingProfile: [number, number][] = [
    [0, 0],
    [0.16, 0],
    [0.16, 0.5],
    [0.06, 0.46],
    [0, 0.3],
  ]
  add('wingWingL', extrudeProfile(wingProfile, 0.3), -0.3, 0.5, -0.18)
  add('wingWingR', extrudeProfile(mirrorX(wingProfile), 0.3), 0.3, 0.5, -0.18)
  const collisionProxy = collisionBox(0.76, 1.0, 0.8, 0.5)
  const contactShadow = contactShadowDisc(0.45, 0.45)
  group.add(collisionProxy, contactShadow)
  disposables.push(collisionProxy.geometry, collisionProxy.material as THREE.Material)
  disposables.push(contactShadow.geometry, contactShadow.material as THREE.Material)
  return {
    group,
    collisionProxy,
    contactShadow,
    dispose: () => disposables.forEach((d) => d.dispose()),
  }
}
/* Banker-lamp dome shade via LatheGeometry (revolution of a dome profile).
 * Side wrap UV u∈[0,0.75]; pole cap disc u∈[0.75,1]. Top at `topY` (composition
 * 1.20m). Equator radius r. */
export function buildLampShadeVisual(
  material: THREE.Material,
  cx: number,
  baseY: number,
  cz: number,
  r: number,
  topY: number,
): AuthoredProp {
  const h = topY - baseY
  const pts: THREE.Vector2[] = []
  const N = 8
  for (let i = 0; i <= N; i++) {
    const phi = (i / N) * (Math.PI / 2)
    pts.push(new THREE.Vector2(Math.max(0.001, r * Math.cos(phi)), h * Math.sin(phi)))
  }
  const geo = new THREE.LatheGeometry(pts, 24) /* SPEC v1 §13: 24-seg dome */
  /* lathe UV: u around (wrap x0.75), v along profile; pole -> cap disc centre. */
  const pos = geo.attributes.position as THREE.BufferAttribute
  const uv = geo.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    const radial = Math.hypot(x, z)
    if (radial < r * 0.3) {
      uv.setXY(i, 0.875, 0.5)
    } else {
      const theta = Math.atan2(z, x)
      uv.setXY(i, ((theta / (2 * Math.PI) + 1) % 1) * 0.75, y / h)
    }
  }
  uv.needsUpdate = true
  const shade = new THREE.Mesh(geo, material)
  shade.name = 'lampShade'
  shade.position.set(cx, baseY, cz)
  const group = new THREE.Group()
  group.name = 'banker-lamp-shade'
  group.add(shade)
  const collisionProxy = collisionBox(r * 2, h, r * 2, baseY + h / 2)
  collisionProxy.position.x = cx
  collisionProxy.position.z = cz
  const contactShadow = contactShadowDisc(r, r)
  contactShadow.position.set(cx, 0.002, cz)
  /* the lamp stands on the desk (grounded by the desk contact shadow), not the
   * floor — no separate floor disc for the shade. */
  contactShadow.visible = false
  group.add(collisionProxy, contactShadow)
  const disposables = [
    geo,
    material,
    collisionProxy.geometry,
    collisionProxy.material as THREE.Material,
    contactShadow.geometry,
    contactShadow.material as THREE.Material,
  ]
  return {
    group,
    collisionProxy,
    contactShadow,
    dispose: () => disposables.forEach((d) => d.dispose()),
  }
}

/* model-recipes ③: shared geometry + InstancedMesh for repeated detail. Book
 * spines on the bookcase shelves (one box geometry, N instances) and drawer
 * knobs on the desk pedestals (one cylinder geometry, N instances). */
export function buildInstancedBooks(material: THREE.Material): {
  mesh: THREE.InstancedMesh
  dispose: () => void
} {
  const geo = new THREE.BoxGeometry(0.045, 0.3, 0.22)
  const shelves = [0.42, 0.82, 1.22, 1.62] /* 5 shelf boards (R8); books on lower 4 */
  const perShelf = 12
  const count = shelves.length * perShelf
  const mesh = new THREE.InstancedMesh(geo, material, count)
  mesh.name = 'bookSpines'
  const m = new THREE.Matrix4()
  let i = 0
  for (const y of shelves) {
    for (let k = 0; k < perShelf; k++) {
      const x = -0.5 + (k / (perShelf - 1)) * 1.0
      const hScale = 0.85 + ((k * 7) % 5) * 0.06
      m.makeScale(1, hScale, 1)
      m.setPosition(x, y + (0.3 * hScale) / 2, 0.04)
      mesh.setMatrixAt(i++, m)
    }
  }
  mesh.instanceMatrix.needsUpdate = true
  return { mesh, dispose: () => geo.dispose() }
}
export function buildInstancedKnobs(material: THREE.Material): {
  mesh: THREE.InstancedMesh
  dispose: () => void
} {
  const geo = new THREE.CylinderGeometry(0.022, 0.022, 0.02, 8)
  geo.rotateX(Math.PI / 2)
  const xs = [-0.47, 0.47]
  const ys = [0.2, 0.42, 0.62]
  const count = xs.length * ys.length
  const mesh = new THREE.InstancedMesh(geo, material, count)
  mesh.name = 'drawerKnobs'
  const m = new THREE.Matrix4()
  let i = 0
  for (const x of xs)
    for (const y of ys) {
      m.identity()
      m.setPosition(x, y, 0.34)
      mesh.setMatrixAt(i++, m)
    }
  mesh.instanceMatrix.needsUpdate = true
  return { mesh, dispose: () => geo.dispose() }
}
/* model-recipes ④ / render-recipes: cheap contact-shadow disc grounding a prop
 * on the floor (transparent ink plane, depthWrite false, within budget). */
export function addContactShadow(
  parent: THREE.Object3D,
  rx: number,
  rz: number,
  x = 0,
  z = 0,
): { mesh: THREE.Mesh; dispose: () => void } {
  const mesh = contactShadowDisc(rx, rz)
  mesh.position.set(x, 0.002, z)
  parent.add(mesh)
  return {
    mesh,
    dispose: () => {
      mesh.geometry.dispose()
      ;(mesh.material as THREE.Material).dispose()
    },
  }
}

/* SPEC v1.1 R8: candlestick = 3D UV proxy (NOT a 2D cutout). A turned brass
 * candlestick (LatheGeometry profile: base disc / stem / bobèche) + a cream wax
 * candle cylinder; composition height 0.25m (STUDY_SILHOUETTE_R_B candlestick).
 * Named child meshes; self-contained materials (pal8 brass / cream tokens). */
export function buildCandlestickVisual(): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group()
  group.name = 'candlestick-group'
  const brass = new THREE.MeshBasicMaterial({
    color: tokenColor('color-mix(in srgb, var(--stamp-oxide) 30%, var(--warm-muted))'),
  })
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.05, 0),
    new THREE.Vector2(0.05, 0.02),
    new THREE.Vector2(0.022, 0.035),
    new THREE.Vector2(0.015, 0.05),
    new THREE.Vector2(0.015, 0.12),
    new THREE.Vector2(0.04, 0.135),
    new THREE.Vector2(0.04, 0.15),
    new THREE.Vector2(0.02, 0.15),
  ]
  const lathe = new THREE.LatheGeometry(pts, 16)
  const stem = new THREE.Mesh(lathe, brass)
  stem.name = 'candlestick'
  group.add(stem)
  const waxMat = new THREE.MeshBasicMaterial({ color: tokenColor('var(--parchment)') })
  const candleGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.1, 12)
  const candle = new THREE.Mesh(candleGeo, waxMat)
  candle.name = 'candle'
  candle.position.y = 0.2 /* 0.15 socket + 0.05 half-candle -> top 0.25 */
  group.add(candle)
  return {
    group,
    dispose: () => {
      lathe.dispose()
      candleGeo.dispose()
      brass.dispose()
      waxMat.dispose()
    },
  }
}

/* SPEC v1.1 R8: ledger = 3D UV proxy (thin open-book box on the desk top, atlas
 * mapped on the top face), replacing the retired 2D secondary cutout. W 0.25m
 * (STUDY_SILHOUETTE_R_B ledger registeredAxis W). */
export function buildLedgerProxy(texture: THREE.Texture): {
  mesh: THREE.Mesh
  dispose: () => void
} {
  /* open book: two leaves slightly pitched, approximated by a thin box W0.25 x
   * H0.06 x D0.18; the ledger atlas maps the top face (UV-01 single cell). */
  const geo = new THREE.BoxGeometry(0.25, 0.06, 0.18)
  const uv = geo.attributes.uv as THREE.BufferAttribute
  /* box face order: +x,-x,+y,-y,+z,-z; map +y (top, verts 8..11) to full atlas. */
  for (let i = 8; i < 12; i++) uv.setXY(i, uv.getX(i), uv.getY(i))
  uv.needsUpdate = true
  const mat = new THREE.MeshBasicMaterial({ map: texture })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.name = 'ledgerProxy'
  return { mesh, dispose: () => geo.dispose() }
}

/* SPEC v1.3 T6: geometric volume light (revealed study). Banker-lamp warm cone
 * (30deg half-angle, H0.60) + fireplace 3 out-of-phase quadrilateral flame
 * pyramids (H0.12) + circular warm halo (r0.15). transparent + depthWrite:false,
 * ZERO dynamic light; idle STATIC (rAF0 red line) — cone/halo are static bake
 * geometry; flicker is an interact/beat ONE-SHOT (gsap, fill-none self-delete).
 * <=30 tris/room: cone 4 + 3 flames 12 + halo 8 = 24 rendered tris. Comic sharp
 * hard edge (4-sided low-poly). Warm color = color-mix of frozen tokens (zero new
 * runtime hex). The flame geometry is shared across the 3 meshes (12 rendered). */
export function buildVolumeLight(
  lampPos: [number, number, number],
  fireplacePos: [number, number, number],
): { group: THREE.Group; tris: number; flicker: () => void; dispose: () => void } {
  const group = new THREE.Group()
  group.name = 'volume-light'
  const disposables: { dispose: () => void }[] = []
  /* SPEC v1.3 F6 (volume-light-params-F6.json): revealed study practical ONLY
   * (desk lamp + fireplace ember); unrevealed/sealed = no light/fire (revealGate,
   * insertStudyKit A1). Zero dynamic light / shadow map forbidden; idle STATIC
   * (ambient red-line / reduced-motion). Total 30 rendered tris <= 30/room. */
  const ochre = tokenColor('color-mix(in srgb, var(--parchment-bright) 60%, var(--stamp-oxide))')
  const cream = tokenColor('var(--parchment-bright)')
  /* F6 lightCone: frustum radiusTop 0.02 / radiusBottom 0.16 / H 0.60, 12 radial
   * segments x 2 = 24 tris (open). Apex (top r0.02) at the shade mouth, axis -Y.
   * cream/ochre ALPHA RAMP (opaque apex -> transparent base), unlit. Texture-free
   * vertical alpha via a minimal unlit ShaderMaterial (no decoded bytes). */
  const coneGeo = new THREE.CylinderGeometry(0.02, 0.16, 0.6, 12, 1, true)
  const coneMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(ochre) } },
    vertexShader:
      'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader:
      'uniform vec3 uColor; varying float vY; void main(){ float a = mix(0.03, 0.30, vY); gl_FragColor = vec4(uColor, a); }',
  })
  const cone = new THREE.Mesh(coneGeo, coneMat)
  const shadeY = 1.0 /* banker-lamp shade mouth (composition top 1.20) */
  cone.position.set(lampPos[0], shadeY - 0.3, lampPos[2])
  cone.name = 'lamp-cone'
  group.add(cone)
  disposables.push(coneGeo, coneMat)
  /* F6 flame: single four-sided pyramid (tetra) H0.12 base0.05, 4 tris (open),
   * ochre/cream, idle static. The draft "3 out-of-phase" flicker is realized as 3
   * sine phases on the single tetra scale axes (fits the 30-tris budget). */
  const flameGeo = new THREE.ConeGeometry(0.05, 0.12, 4, 1, true)
  const flameMat = new THREE.MeshBasicMaterial({
    color: cream,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const flame = new THREE.Mesh(flameGeo, flameMat)
  const flameBaseY = 0.35 /* fireplace opening */
  flame.position.set(fireplacePos[0], flameBaseY + 0.06, fireplacePos[2] + 0.13)
  flame.name = 'flame-0'
  group.add(flame)
  disposables.push(flameGeo, flameMat)
  /* F6 halo: plane disc r0.15 (0.3x0.3 quad) = 2 tris, alpha 0.25 ochre, +Z. */
  const haloGeo = new THREE.PlaneGeometry(0.3, 0.3)
  const haloMat = new THREE.MeshBasicMaterial({
    color: ochre,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const halo = new THREE.Mesh(haloGeo, haloMat)
  halo.position.set(fireplacePos[0], flameBaseY + 0.06, fireplacePos[2] + 0.14)
  halo.name = 'fire-halo'
  group.add(halo)
  disposables.push(haloGeo, haloMat)
  const tris = 24 + 4 + 2 /* 30 rendered tris == 30/room cap (F6 budget) */
  /* idle STATIC; flicker = interact/beat ONE-SHOT (3 out-of-phase sine scales on
   * the single tetra, decaying), fill-none self-delete (scale reset 1; tween kill). */
  let flickerTween: gsap.core.Tween | null = null
  const flicker = (): void => {
    flickerTween?.kill()
    const st = { t: 0 }
    flickerTween = gsap.to(st, {
      t: 1,
      duration: 0.6,
      ease: 'none',
      onUpdate: () => {
        const decay = 1 - st.t
        const sx = 1 + 0.25 * Math.sin(st.t * Math.PI * 4) * decay
        const sy = 1 + 0.3 * Math.sin(st.t * Math.PI * 5 + (2 * Math.PI) / 3) * decay
        const sz = 1 + 0.25 * Math.sin(st.t * Math.PI * 4 + (4 * Math.PI) / 3) * decay
        flame.scale.set(sx, sy, sz)
      },
      onComplete: () => {
        flame.scale.set(1, 1, 1)
        flickerTween = null
      },
    })
  }
  return {
    group,
    tris,
    flicker,
    dispose: () => {
      flickerTween?.kill()
      disposables.forEach((d) => d.dispose())
    },
  }
}
