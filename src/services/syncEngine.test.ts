import { expect, it } from 'vitest'
import { diffRows } from './syncEngine'

it('diffRows upserts only new/changed rows and deletes removed ones', () => {
  const prev = [{ id: 'a', seats: 1, note: null }, { id: 'b', seats: 2 }, { id: 'c', seats: 0 }]
  const next = [{ id: 'a', seats: 1 }, { id: 'b', seats: 3 }, { id: 'd', seats: 0 }]
  expect(diffRows(prev, next)).toEqual({ upserts: [{ id: 'b', seats: 3 }, { id: 'd', seats: 0 }], deletes: ['c'] })
})
