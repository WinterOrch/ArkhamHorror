/* WP25-1 · glTF kit loader (decision-gate spike).
 *
 * Wires GLTFLoader for the indoor low-poly era-prop kit (WP25-3 fills the kit).
 * Meshopt geometry compression is supported (tiny built-in decoder, no separate
 * DRACO download); KTX2/BasisU textures are gated post-MVP (grill answer). The
 * loader lives in the lazy 3D chunk only, so the main bundle ships zero bytes of
 * it when the gate is OFF.
 */
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

export function createKitLoader(): GLTFLoader {
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  return loader
}

export interface LoadedKit {
  scene: THREE.Group
  dispose: () => void
}

/** Load a glTF kit and register its textures/geometries for disposal + GPU ledger. */
export async function loadKit(
  url: string,
  scene: THREE.Scene,
  registerTexture?: (t: THREE.Texture) => void,
): Promise<LoadedKit> {
  const loader = createKitLoader()
  const gltf = await loader.loadAsync(url)
  const root = gltf.scene
  scene.add(root)
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return
    const mat = mesh.material as THREE.MeshBasicMaterial
    if (mat?.map) registerTexture?.(mat.map)
    /* unlit discipline: kit albedo renders without lighting (WP25-3 bakes ink). */
    if (mat && mat.type !== 'MeshBasicMaterial') {
      const basic = new THREE.MeshBasicMaterial({
        map: mat.map ?? null,
        color: mat.color ?? new THREE.Color(0xffffff),
      })
      mesh.material = basic
      mat.dispose()
    }
  })
  return {
    scene: root,
    dispose: () => {
      scene.remove(root)
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh
        if (mesh.geometry) mesh.geometry.dispose()
        const m = mesh.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(m)) m.forEach((x) => x.dispose())
        else m?.dispose()
      })
    },
  }
}
