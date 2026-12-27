import { desktop, saveNativeFile } from './native'
import { notice } from './editor'
import * as T from 'three'
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js'
import { STLExporter } from 'three/addons/exporters/STLExporter.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { fromTriangles } from './geometry'
import { makeObject, release } from './view'
import { type Part, white } from './model'
export function download(name: string, content: BlobPart, type = 'application/octet-stream') {
  if (desktop) {
    void saveNativeFile(name, content)
      .then((file) => {
        if (file) notice('Exported ' + file)
      })
      .catch(notice)
    return
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([content], { type }))
  link.download = name.replace(/[<>:"/\\|?*]/g, '_')
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
export async function exportModel(name: string, parts: Part[], format: string) {
  if (!parts.length) throw Error('There is no visible geometry to export')
  const group = new T.Group()
  for (const p of parts) {
    if (format === 'stl' && p.kind === 'line') continue
    const mesh = makeObject(p)
    mesh.name = p.name.replace(/\s/g, '_')
    group.add(mesh)
  }
  try {
    group.updateMatrixWorld(true)
    if (format === 'obj') download(name + '.obj', new OBJExporter().parse(group), 'text/plain')
    if (format === 'stl') {
      if (!group.children.length) throw Error('STL needs surfaces or solids')
      group.rotation.x = Math.PI / 2
      group.scale.setScalar(1000)
      group.updateMatrixWorld(true)
      download(
        name + '.stl',
        new STLExporter().parse(group, { binary: true }).buffer as ArrayBuffer,
      )
    }
    if (format === 'glb')
      download(
        name + '.glb',
        (await new GLTFExporter().parseAsync(group, { binary: true })) as ArrayBuffer,
        'model/gltf-binary',
      )
  } finally {
    release(group)
  }
}
export async function importModel(file: File) {
  const parts: Partial<Part>[] = []
  function load(g: T.BufferGeometry, name: string, finish = white) {
    const a = g.getAttribute('position')
    if (!a || a.count < 3) return
    const part = fromTriangles(a.array)
    parts.push({ ...part, name: (name.trim() || 'Imported mesh').slice(0, 100), finish })
  }
  if (/\.stl$/i.test(file.name)) {
    const mesh = new STLLoader().parse(await file.arrayBuffer())
    mesh.rotateX(-Math.PI / 2).scale(0.001, 0.001, 0.001)
    load(mesh, file.name)
  } else if (/\.(dae|glb)$/i.test(file.name)) {
    let root: T.Object3D
    if (/\.glb$/i.test(file.name)) {
      const manager = new T.LoadingManager()
      manager.setURLModifier((url) => {
        if (url.startsWith('data:') || url.startsWith('blob:')) return url
        throw Error('Use a self-contained GLB with embedded resources')
      })
      const loader = new GLTFLoader(manager)
      const gltf = await loader.parseAsync(await file.arrayBuffer(), '')
      root = gltf.scene
    } else {
      // Resolve instances and units locally. Never request referenced textures.
      const xml = new DOMParser().parseFromString(await file.text(), 'application/xml')
      if (xml.documentElement.localName !== 'COLLADA' || xml.querySelector('parsererror'))
        throw Error('Invalid COLLADA file')
      xml
        .querySelectorAll('library_images,texture,library_animations,library_animation_clips')
        .forEach((n) => n.remove())
      const manager = new T.LoadingManager()
      manager.setURLModifier(() => {
        throw Error('External COLLADA resource blocked')
      })
      const result = new ColladaLoader(manager).parse(
        new XMLSerializer().serializeToString(xml),
        '',
      )
      if (!result) throw Error('No COLLADA scene found')
      root = result.scene
    }
    root.updateMatrixWorld(true)
    let triangles = 0
    root.traverseVisible((object) => {
      if (!(object instanceof T.Mesh)) return
      const source = object.geometry as T.BufferGeometry
      const g = source.index ? source.toNonIndexed() : source.clone()
      g.applyMatrix4(object.matrixWorld)
      const attr = g.getAttribute('position')
      triangles += attr.count / 3
      if (triangles > 300000 || parts.length >= 10000)
        throw Error('Export a smaller selection from the source model')
      // Reflected instances need reversed winding after the transform is baked.
      if (object.matrixWorld.determinant() < 0) {
        for (let i = 0; i < attr.count; i += 3) {
          const a = new T.Vector3().fromBufferAttribute(attr, i)
          attr.setXYZ(i, attr.getX(i + 1), attr.getY(i + 1), attr.getZ(i + 1))
          attr.setXYZ(i + 1, a.x, a.y, a.z)
        }
      }
      const mat = Array.isArray(object.material) ? object.material[0] : object.material
      const finish = mat?.color ? '#' + mat.color.getHexString() : white
      load(g, object.name || object.parent?.name || file.name, finish)
      g.dispose()
    })
  } else {
    const group = new OBJLoader().parse(await file.text())
    group.traverse((o) => {
      if (o instanceof T.Mesh) load(o.geometry, o.name || file.name)
    })
  }
  if (!parts.length) throw Error('No triangles found in this file')
  return parts
}
