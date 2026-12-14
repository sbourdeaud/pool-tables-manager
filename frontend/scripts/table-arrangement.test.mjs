import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  addTable,
  arrangementChanged,
  arrangementRequest,
  computeNumbers,
  createDraft,
  moveTable,
  moveType,
  removeTable,
  setReleased,
} from '../src/lib/table-arrangement.ts'

const TABLES = [
  { id: 'a1', tableTypeId: 'A', number: 1, status: 'available' },
  { id: 'a2', tableTypeId: 'A', number: 2, status: 'available' },
  { id: 'b1', tableTypeId: 'B', number: 3, status: 'maintenance' },
  { id: 'b2', tableTypeId: 'B', number: 4, status: 'available' },
]

const numbersOf = (draft) => Object.fromEntries(computeNumbers(draft))
const keysOf = (draft, type) => draft.byType[type].map((table) => table.key)

test('an untouched draft keeps every number and reports no change', () => {
  const draft = createDraft(TABLES, ['A', 'B'], new Set())
  assert.deepEqual(numbersOf(draft), { a1: 1, a2: 2, b1: 3, b2: 4 })
  assert.equal(arrangementChanged(draft), false)
})

test('reordering within a type renumbers by position', () => {
  const draft = moveTable(createDraft(TABLES, ['A', 'B'], new Set()), 'A', 'a2', 'a1')
  assert.deepEqual(keysOf(draft, 'A'), ['a2', 'a1'])
  assert.deepEqual(numbersOf(draft), { a2: 1, a1: 2, b1: 3, b2: 4 })
  assert.equal(arrangementChanged(draft), true)
})

test('adding to the first type shifts the numbers of later types', () => {
  const draft = addTable(createDraft(TABLES, ['A', 'B'], new Set()), 'A')
  assert.deepEqual(numbersOf(draft), { a1: 1, a2: 2, 'new-1': 3, b1: 4, b2: 5 })
  assert.deepEqual(arrangementRequest(draft).tables, [
    { id: 'a1', number: 1 }, { id: 'a2', number: 2 }, { tableTypeId: 'A', number: 3 }, { id: 'b1', number: 4 }, { id: 'b2', number: 5 },
  ])
})

test('removing closes the gap and is reported for deletion; new tables are dropped silently', () => {
  let draft = addTable(createDraft(TABLES, ['A', 'B'], new Set()), 'B')
  draft = removeTable(draft, 'a1')
  draft = removeTable(draft, 'new-1')
  assert.deepEqual(numbersOf(draft), { a2: 1, b1: 2, b2: 3 })
  assert.deepEqual(arrangementRequest(draft).removeIds, ['a1'])
})

test('reordering types renumbers globally', () => {
  const draft = moveType(createDraft(TABLES, ['A', 'B'], new Set()), 'B', 'A')
  assert.deepEqual(draft.typeIds, ['B', 'A'])
  assert.deepEqual(numbersOf(draft), { b1: 1, b2: 2, a1: 3, a2: 4 })
})

test('occupied tables keep their number, cannot move or be removed, and others skip it', () => {
  let draft = createDraft(TABLES, ['A', 'B'], new Set(['a2']))
  assert.equal(removeTable(draft, 'a2'), draft)
  assert.equal(moveTable(draft, 'A', 'a2', 'a1'), draft)
  draft = removeTable(draft, 'a1')
  assert.deepEqual(numbersOf(draft), { a2: 2, b1: 1, b2: 3 })
  draft = moveType(draft, 'B', 'A')
  assert.deepEqual(numbersOf(draft), { b1: 1, b2: 3, a2: 2 })
  assert.deepEqual(keysOf(draft, 'B'), ['b1', 'b2'])
})

test('tables of unknown types are kept locked with their numbers', () => {
  const tables = [{ ...TABLES[0], number: 9 }, ...TABLES.slice(1), { id: 'x', tableTypeId: 'gone', number: 1, status: 'available' }]
  const draft = removeTable(createDraft(tables, ['A', 'B'], new Set()), 'x')
  assert.deepEqual(numbersOf(draft), { x: 1, a2: 2, a1: 3, b1: 4, b2: 5 })
  assert.deepEqual(arrangementRequest(draft).tables[0], { id: 'x', number: 1 })
  assert.deepEqual(arrangementRequest(draft).removeIds, [])
})

test('releasing a maintenance table is requested and can be undone', () => {
  let draft = setReleased(createDraft(TABLES, ['A', 'B'], new Set()), 'b1', true)
  assert.deepEqual(arrangementRequest(draft).availableIds, ['b1'])
  assert.equal(arrangementChanged(draft), true)
  draft = setReleased(draft, 'b1', false)
  assert.deepEqual(arrangementRequest(draft).availableIds, [])
  assert.equal(arrangementChanged(draft), false)
  assert.deepEqual(arrangementRequest(setReleased(draft, 'a1', true)).availableIds, [], 'only maintenance tables can be released')
})
