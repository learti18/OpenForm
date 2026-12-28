import type { Part, Project } from './model'

// Paths run from the root to the immediate group. A legacy part's single
// group ID is already a valid path of length one.
export function pathOf(p: Part): number[] {
  return p.group === undefined ? [] : [...(p.parents ?? []), p.group]
}
export function membership(path: number[]) {
  return { group: path.at(-1), parents: path.length > 1 ? path.slice(0, -1) : undefined }
}
export function inside(p: Part, scope: number[]) {
  if (!scope.length) return true
  const path = pathOf(p)
  return scope.every((id, i) => id === path[i])
}
export function commonScope(parts: Part[]) {
  if (!parts.length) return []
  const common = pathOf(parts[0])
  for (const p of parts) while (common.length && !inside(p, common)) common.pop()
  return common
}
export function lastGroupId(doc: Project) {
  return doc.parts.reduce((max, p) => Math.max(max, ...pathOf(p)), 0)
}
export function checkGroups(parts: Part[]) {
  const parents = new Map<number, number>()
  for (const p of parts) {
    if (p.parents !== undefined && (!Array.isArray(p.parents) || !p.group || p.parents.length > 31))
      return false
    const path = pathOf(p)
    let previous = 0
    for (const id of path) {
      if (!Number.isSafeInteger(id) || id < 1 || id > 1e9) return false
      if (parents.has(id) && parents.get(id) !== previous) return false
      parents.set(id, previous)
      previous = id
    }
  }
  return true
}
export function regroup(doc: Project, selected: Part[], scope: number[], unwrap: boolean) {
  if (!selected.length) throw Error('Select objects first')
  const level = scope.length
  const next = lastGroupId(doc) + 1
  const roots = new Set(selected.map((p) => pathOf(p)[level]).filter((id) => id !== undefined))
  if (unwrap && !roots.size) throw Error('Select a group to ungroup')
  const ids = new Set(selected.map((p) => p.id))
  for (const p of doc.parts) {
    const path = pathOf(p)
    // Include hidden members so a visibility change cannot split a group.
    if (!roots.has(path[level]) && !(ids.has(p.id) && !unwrap)) continue
    if (!inside(p, scope)) throw Error('Exit the group to change this selection')
    if (unwrap) path.splice(level, 1)
    else {
      if (path.length >= 32) throw Error('Maximum nesting depth is 32')
      path.splice(level, 0, next)
    }
    Object.assign(p, membership(path))
  }
}
export function copyMembership(
  p: Part,
  level: number,
  ids: Map<number, number>,
  allocate: () => number,
) {
  return membership(
    pathOf(p).map((id, i) => {
      if (i < level) return id
      if (!ids.has(id)) ids.set(id, allocate())
      return ids.get(id)!
    }),
  )
}
