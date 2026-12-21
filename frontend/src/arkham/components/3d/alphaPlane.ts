/* WP25-1 · 3D alpha paper-doll plane (decision-gate spike).
 *
 * The 2D pulp cutout becomes a 3D alpha texture source (U1-REV). AVIF color +
 * luminance mask are decoded off-main-thread (createImageBitmap), cropped to the
 * alpha bbox, and uploaded as RGBA8 map + alphaMap. Hard ink edges use
 * alphaTest + transparent:false so the depth buffer sorts the figure correctly
 * against the 3D shell with NO transparent-sorting pass (the cutout discipline).
 *
 * Metric by construction: plane height = physical metres (investigator 1.70m),
 * width carries the cutout aspect; feet sit on the floor line (A24-3D).
 * KTX2/BasisU is gated post-MVP (grill answer: AVIF->RGBA8 MVP + alphaMap).
 */
import * as THREE from 'three'
import {
  silhouettePlaneMetrics,
  secondaryCutoutConfig,
  type SecondarySilhouette,
} from './kitContract'

export interface AlphaPlaneOptions {
  colorUrl: string
  maskUrl: string
  /** alpha bbox in asset pixels [minX, minY, maxX, maxY]. */
  bbox: [number, number, number, number]
  /** physical height in metres (investigator 1.70). */
  heightM: number
  scene: THREE.Scene
  registerTexture?: (t: THREE.Texture) => void
}

export interface AlphaPlane {
  mesh: THREE.Mesh
  heightM: number
  widthM: number
  textures: THREE.Texture[]
  dispose: () => void
}

async function bitmap(url: string): Promise<ImageBitmap> {
  const res = await fetch(url)
  const blob = await res.blob()
  return createImageBitmap(blob)
}

function croppedTexture(
  img: ImageBitmap,
  bbox: [number, number, number, number],
  srgb: boolean,
): THREE.CanvasTexture {
  const [minX, minY, maxX, maxY] = bbox
  const w = maxX - minX
  const h = maxY - minY
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, minX, minY, w, h, 0, 0, w, h)
  const tex = new THREE.CanvasTexture(canvas)
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

/* R-B: aspect-correct secondary cutout. Geometry is driven by the t18-registered
 * silhouette bbox (silhouetteW/H), UV maps the silhouette crop aspect-correctly
 * (no anisotropic stretch), and the colour is edge-extended into transparent
 * padding so mip averaging cannot bleed a green placeholder background into the
 * cutout edge (A4). depthWrite:true is the declared material contract. */
export interface SecondaryCutoutOptions {
  colorUrl: string
  maskUrl: string
  /** silhouette crop region in asset pixels [minX, minY, maxX, maxY]. */
  bbox: [number, number, number, number]
  /** t18-registered silhouette dimensions (drive geometry aspect). */
  silhouette: SecondarySilhouette
  heightM: number
  scene: THREE.Scene
  registerTexture?: (t: THREE.Texture) => void
}

/* Mask-guided edge-extend: the SIGNOFF albedo AVIF is fully opaque (green-screen
 * background, alpha 255); the separate luminance mask AVIF defines the silhouette.
 * Seed from mask-green>128 (prop) pixels and BFS-fill every background pixel's
 * colour RGB with the nearest prop colour, so no green survives at any border
 * (A4 greenBleed=false). The alphaMap (mask) still cuts the background via
 * alphaTest; only the colour RGB is neutralised for mip-edge safety. O(w*h). */
function edgeExtendMasked(colorCanvas: HTMLCanvasElement, maskCanvas: HTMLCanvasElement): void {
  const cctx = colorCanvas.getContext('2d')!
  const mctx = maskCanvas.getContext('2d')!
  const { width: w, height: h } = colorCanvas
  const cimg = cctx.getImageData(0, 0, w, h)
  const mimg = mctx.getImageData(0, 0, w, h)
  const d = cimg.data
  const md = mimg.data
  const filled = new Uint8Array(w * h)
  const queue: number[] = []
  for (let p = 0; p < w * h; p++) {
    if (md[p * 4 + 1] > 128) {
      filled[p] = 1
      queue.push(p)
    }
  }
  let head = 0
  while (head < queue.length) {
    const p = queue[head++]
    const x = p % w
    const y = (p / w) | 0
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const q = ny * w + nx
        if (filled[q]) continue
        filled[q] = 1
        d[q * 4] = d[p * 4]
        d[q * 4 + 1] = d[p * 4 + 1]
        d[q * 4 + 2] = d[p * 4 + 2]
        queue.push(q)
      }
    }
  }
  cctx.putImageData(cimg, 0, 0)
}

/* Edge-extend: dilate opaque colour into transparent pixels (2 passes) so the
 * mip chain averages silhouette-edge colour, not the green placeholder bg. */
function edgeExtend(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')!
  const { width: w, height: h } = canvas
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  for (let pass = 0; pass < 2; pass++) {
    const src = new Uint8ClampedArray(d)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        if (src[i + 3] > 0) continue
        const neighbours = [
          [x - 1, y],
          [x + 1, y],
          [x, y - 1],
          [x, y + 1],
        ]
        for (const [nx, ny] of neighbours) {
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
          const j = (ny * w + nx) * 4
          if (src[j + 3] > 0) {
            d[i] = src[j]
            d[i + 1] = src[j + 1]
            d[i + 2] = src[j + 2]
            break
          }
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0)
}

export async function loadSecondaryCutout(opts: SecondaryCutoutOptions): Promise<AlphaPlane> {
  const [colorImg, maskImg] = await Promise.all([bitmap(opts.colorUrl), bitmap(opts.maskUrl)])
  const map = croppedTexture(colorImg, opts.bbox, true)
  const alphaMap = croppedTexture(maskImg, opts.bbox, false)
  colorImg.close()
  maskImg.close()
  /* A4: edge-extend the colour map so mip edges carry silhouette colour. */
  edgeExtend(map.image as HTMLCanvasElement)
  map.needsUpdate = true
  opts.registerTexture?.(map)
  opts.registerTexture?.(alphaMap)

  const { widthM, heightM } = silhouettePlaneMetrics(opts.silhouette, opts.heightM)
  const geo = new THREE.PlaneGeometry(widthM, heightM)
  const cfg = secondaryCutoutConfig()
  const mat = new THREE.MeshBasicMaterial({
    map,
    alphaMap,
    alphaTest: cfg.alphaTest,
    transparent: cfg.transparent,
    depthWrite: cfg.depthWrite,
    side: THREE.DoubleSide,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(0, heightM / 2, 0)
  opts.scene.add(mesh)

  return {
    mesh,
    heightM,
    widthM,
    textures: [map, alphaMap],
    dispose: () => {
      opts.scene.remove(mesh)
      geo.dispose()
      mat.dispose()
      map.dispose()
      alphaMap.dispose()
    },
  }
}

/* DEFECT-WP25-KIT-ALPHA-RECT: load a t18 SIGNOFF mask AVIF as a linear alphaMap
 * texture cropped to the silhouette bbox. Bound to a glb-embedded secondary
 * plane's material so alphaTest cuts the opaque rectangle (see-through). The
 * luminance mask drives the green channel three.js alphaMap samples. */
export async function loadAlphaMap(
  url: string,
  bbox: [number, number, number, number],
  registerTexture?: (t: THREE.Texture) => void,
): Promise<THREE.CanvasTexture> {
  const img = await bitmap(url)
  const tex = croppedTexture(img, bbox, false)
  img.close()
  registerTexture?.(tex)
  return tex
}

/* Load the t18 SIGNOFF albedo AVIF (colour, edge-extended A4) + mask AVIF
 * (alphaMap) cropped to the silhouette bbox. Used to replace a glb-embedded
 * secondary plane's opaque/green-padded albedo with the green-free cutout master
 * so alphaTest see-through holds AND greenBleed=false (the glb pal8 bake retains
 * a green placeholder border; the AVIF master has it edge-extended away). */
export async function loadCutoutMaps(
  colorUrl: string,
  maskUrl: string,
  bbox: [number, number, number, number],
  registerTexture?: (t: THREE.Texture) => void,
): Promise<{ map: THREE.CanvasTexture; alphaMap: THREE.CanvasTexture }> {
  const [colorImg, maskImg] = await Promise.all([bitmap(colorUrl), bitmap(maskUrl)])
  const map = croppedTexture(colorImg, bbox, true)
  const alphaMap = croppedTexture(maskImg, bbox, false)
  colorImg.close()
  maskImg.close()
  edgeExtendMasked(map.image as HTMLCanvasElement, alphaMap.image as HTMLCanvasElement)
  /* DEFECT-WP25-KIT-UV-FLIP: the glb-embedded secondary planes use glTF UV
   * convention (bottom vertex y=min -> V=1, top vertex y=max -> V=0). A default
   * flipY=true CanvasTexture maps V=1 to the image TOP, putting the image top at
   * the plane bottom (vertical flip: desk green-top below drawers, wingback back
   * under seat). flipY=false maps V=1 to the image BOTTOM -> upright. The mantel
   * procedural cutouts (loadSecondaryCutout) keep flipY=true (their PlaneGeometry
   * UV is top->V=1); only these glb-bound maps are flipped. */
  map.flipY = false
  alphaMap.flipY = false
  map.needsUpdate = true
  alphaMap.needsUpdate = true
  registerTexture?.(map)
  registerTexture?.(alphaMap)
  return { map, alphaMap }
}

export async function loadAlphaPlane(opts: AlphaPlaneOptions): Promise<AlphaPlane> {
  const [colorImg, maskImg] = await Promise.all([bitmap(opts.colorUrl), bitmap(opts.maskUrl)])
  const map = croppedTexture(colorImg, opts.bbox, true)
  const alphaMap = croppedTexture(maskImg, opts.bbox, false)
  colorImg.close()
  maskImg.close()
  opts.registerTexture?.(map)
  opts.registerTexture?.(alphaMap)

  const [, minY, , maxY] = opts.bbox
  const aspect = (opts.bbox[2] - opts.bbox[0]) / (maxY - minY)
  const widthM = opts.heightM * aspect
  const geo = new THREE.PlaneGeometry(widthM, opts.heightM)
  const mat = new THREE.MeshBasicMaterial({
    map,
    alphaMap,
    alphaTest: 0.5,
    transparent: false,
    depthWrite: true,
    side: THREE.DoubleSide,
  })
  const mesh = new THREE.Mesh(geo, mat)
  /* feet on the floor (y=0): centre at half height. */
  mesh.position.set(0, opts.heightM / 2, 0)
  opts.scene.add(mesh)

  return {
    mesh,
    heightM: opts.heightM,
    widthM,
    textures: [map, alphaMap],
    dispose: () => {
      opts.scene.remove(mesh)
      geo.dispose()
      mat.dispose()
      map.dispose()
      alphaMap.dispose()
    },
  }
}
