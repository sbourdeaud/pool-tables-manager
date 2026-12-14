/**
 * Draft model for the dashboard's table edit mode. Kept free of React and
 * path aliases so it can be unit-tested with `node --experimental-strip-types`.
 */

export interface ArrangementTableInput {
  id: string
  tableTypeId: string
  number: number
  status: string
}

export interface DraftTable {
  /** Table id for existing tables, `new-<n>` for tables added in this draft. */
  key: string
  id?: string
  tableTypeId: string
  /** Number before editing (existing tables only). */
  originalNumber?: number
  status: string
  /** Locked tables (active session, or unknown type) keep their number and cannot move or be removed. */
  locked: boolean
  /** Maintenance table that will be set available on save. */
  released: boolean
}

export interface TableDraft {
  typeIds: string[]
  /** Tables per type id, in display order. */
  byType: Record<string, DraftTable[]>
  /** Tables whose type is not listed; always locked and kept as they are. */
  orphans: DraftTable[]
  removedIds: string[]
  nextKey: number
}

export function createDraft(tables: ArrangementTableInput[], typeIds: string[], occupiedIds: Set<string>): TableDraft {
  const byType: Record<string, DraftTable[]> = Object.fromEntries(typeIds.map((id) => [id, []]))
  const orphans: DraftTable[] = []
  for (const table of tables.slice().sort((a, b) => a.number - b.number)) {
    const known = Object.prototype.hasOwnProperty.call(byType, table.tableTypeId)
    const draft: DraftTable = {
      key: table.id,
      id: table.id,
      tableTypeId: table.tableTypeId,
      originalNumber: table.number,
      status: table.status,
      locked: occupiedIds.has(table.id) || !known,
      released: false,
    }
    if (known) byType[table.tableTypeId].push(draft)
    else orphans.push(draft)
  }
  return { typeIds: typeIds.slice(), byType, orphans, removedIds: [], nextKey: 1 }
}

/**
 * Number every table 1..N in display order (type order, then position),
 * skipping the numbers held by locked tables, which never change.
 */
export function computeNumbers(draft: TableDraft): Map<string, number> {
  const numbers = new Map<string, number>()
  const reserved = new Set<number>()
  for (const table of [...draft.orphans, ...draft.typeIds.flatMap((id) => draft.byType[id] || [])]) {
    if (table.locked && table.originalNumber != null) {
      numbers.set(table.key, table.originalNumber)
      reserved.add(table.originalNumber)
    }
  }
  let next = 1
  for (const typeId of draft.typeIds) {
    for (const table of draft.byType[typeId] || []) {
      if (numbers.has(table.key)) continue
      while (reserved.has(next)) next++
      numbers.set(table.key, next++)
    }
  }
  return numbers
}

/** Sort each type's tables by their computed number so locked tables sit where their number puts them. */
function normalize(draft: TableDraft): TableDraft {
  const numbers = computeNumbers(draft)
  const byType: Record<string, DraftTable[]> = {}
  for (const typeId of draft.typeIds) {
    byType[typeId] = (draft.byType[typeId] || []).slice().sort((a, b) => numbers.get(a.key)! - numbers.get(b.key)!)
  }
  return { ...draft, byType }
}

export function addTable(draft: TableDraft, tableTypeId: string): TableDraft {
  const table: DraftTable = { key: `new-${draft.nextKey}`, tableTypeId, status: 'available', locked: false, released: false }
  return normalize({ ...draft, nextKey: draft.nextKey + 1, byType: { ...draft.byType, [tableTypeId]: [...(draft.byType[tableTypeId] || []), table] } })
}

export function removeTable(draft: TableDraft, key: string): TableDraft {
  for (const typeId of draft.typeIds) {
    const list = draft.byType[typeId] || []
    const table = list.find((entry) => entry.key === key)
    if (!table) continue
    if (table.locked) return draft
    return normalize({
      ...draft,
      byType: { ...draft.byType, [typeId]: list.filter((entry) => entry.key !== key) },
      removedIds: table.id ? [...draft.removedIds, table.id] : draft.removedIds,
    })
  }
  return draft
}

export function moveTable(draft: TableDraft, tableTypeId: string, fromKey: string, toKey: string): TableDraft {
  const list = (draft.byType[tableTypeId] || []).slice()
  const from = list.findIndex((entry) => entry.key === fromKey)
  const to = list.findIndex((entry) => entry.key === toKey)
  if (from === -1 || to === -1 || from === to || list[from].locked) return draft
  list.splice(to, 0, list.splice(from, 1)[0])
  return normalize({ ...draft, byType: { ...draft.byType, [tableTypeId]: list } })
}

export function moveType(draft: TableDraft, fromTypeId: string, toTypeId: string): TableDraft {
  const typeIds = draft.typeIds.slice()
  const from = typeIds.indexOf(fromTypeId)
  const to = typeIds.indexOf(toTypeId)
  if (from === -1 || to === -1 || from === to) return draft
  typeIds.splice(to, 0, typeIds.splice(from, 1)[0])
  return normalize({ ...draft, typeIds })
}

export function setReleased(draft: TableDraft, key: string, released: boolean): TableDraft {
  const byType: Record<string, DraftTable[]> = {}
  for (const typeId of draft.typeIds) {
    byType[typeId] = (draft.byType[typeId] || []).map((table) => table.key === key && table.status === 'maintenance' ? { ...table, released } : table)
  }
  return { ...draft, byType }
}

export interface ArrangementRequest {
  tables: ({ id: string; number: number } | { tableTypeId: string; number: number })[]
  removeIds: string[]
  availableIds: string[]
}

export function arrangementRequest(draft: TableDraft): ArrangementRequest {
  const numbers = computeNumbers(draft)
  const all = [...draft.orphans, ...draft.typeIds.flatMap((id) => draft.byType[id] || [])]
  return {
    tables: all.map((table) => table.id ? { id: table.id, number: numbers.get(table.key)! } : { tableTypeId: table.tableTypeId, number: numbers.get(table.key)! }),
    removeIds: draft.removedIds.slice(),
    availableIds: all.filter((table) => table.id && table.released).map((table) => table.id!),
  }
}

/** True when saving the draft would change any table (numbers, removals, additions or maintenance). */
export function arrangementChanged(draft: TableDraft): boolean {
  if (draft.removedIds.length) return true
  const numbers = computeNumbers(draft)
  return draft.typeIds.some((typeId) => (draft.byType[typeId] || []).some((table) => !table.id || table.released || numbers.get(table.key) !== table.originalNumber))
}
