// The browser distribution has no native privileges. The desktop process owns
// file paths, chooses them in native dialogs and only sends document contents.
declare global {
  interface Window {
    openFormDesktop?: { smoke: boolean }
    ipc?: { postMessage: (raw: string) => void }
    openFormReply?: (reply: { id: number; value?: unknown; error?: string }) => void
  }
}
export const desktop = !!window.openFormDesktop
let next = 0
const waiting = new Map<number, { resolve: (value: unknown) => void; reject: (e: Error) => void }>()
if (desktop)
  window.openFormReply = ({ id, value, error }) => {
    const call = waiting.get(id)
    if (!call) return
    waiting.delete(id)
    if (error) call.reject(Error(error))
    else call.resolve(value)
  }
export function native<T>(kind: string, data: Record<string, unknown> = {}): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = ++next
    waiting.set(id, { resolve: (v) => resolve(v as T), reject })
    try {
      if (!desktop || !window.ipc) throw Error('Desktop services unavailable')
      window.ipc.postMessage(JSON.stringify({ id, kind, ...data }))
    } catch (e) {
      waiting.delete(id)
      reject(e)
    }
  })
}
export async function openNativeFile() {
  const f = await native<{ data: string; name: string } | null>('open')
  if (!f) return
  const bytes = Uint8Array.from(atob(f.data), (x) => x.charCodeAt(0))
  return new File([bytes], f.name)
}
export async function saveNativeFile(name: string, content: BlobPart) {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(Error('Could not encode export'))
    reader.readAsDataURL(new Blob([content]))
  })
  return native<string | null>('export', { name, data })
}
export type Inspection = {
  triangles: number
  vertices: number
  boundaries: number
  nonManifold: number
  inconsistent: number
  degenerate: number
  area: number
  signedVolume: number
}
