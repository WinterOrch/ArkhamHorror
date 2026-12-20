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
