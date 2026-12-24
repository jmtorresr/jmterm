const { test } = require('node:test')
const assert = require('node:assert/strict')

const load = () => import('../../client/components/tree-list/tree-list-select.js')
// F is a folder, the rest are bookmarks
const keys = ['F', 'a', 'b', 'G', 'c', 'd']
const base = { keys, selected: [], anchor: '', toggle: false, range: false, toId: k => k === k.toLowerCase() ? k : '' }

test('ctrl adds and removes, folders are never chosen', async () => {
  const { nextSelection } = await load()
  assert.deepEqual(nextSelection({ ...base, key: 'c', toggle: true, selected: ['a'] }), ['a', 'c'])
  assert.deepEqual(nextSelection({ ...base, key: 'a', toggle: true, selected: ['a', 'c'] }), ['c'])
  assert.deepEqual(nextSelection({ ...base, key: 'F', toggle: true, selected: ['a'] }), ['a'])
})

test('shift takes the rows between, in either direction', async () => {
  const { nextSelection } = await load()
  assert.deepEqual(nextSelection({ ...base, key: 'c', anchor: 'a', range: true, selected: ['d'] }), ['a', 'b', 'c'])
  assert.deepEqual(nextSelection({ ...base, key: 'a', anchor: 'c', range: true }), ['a', 'b', 'c'])
  assert.deepEqual(nextSelection({ ...base, key: 'c', anchor: 'b', range: true, toggle: true, selected: ['d', 'b'] }), ['d', 'b', 'c'])
  // the anchor was filtered away or never set
  assert.deepEqual(nextSelection({ ...base, key: 'c', anchor: 'gone', range: true }), ['c'])
})

test('several bookmarks move together and stay in one folder', async () => {
  const { moveToGroup } = await load()
  const groups = [{ id: '1', bookmarkIds: ['a', 'b', 'c'] }, { id: '2', bookmarkIds: ['d', 'e'] }, { id: '3' }]
  assert.equal(moveToGroup(groups, ['a', 'c'], '2', 'd'), true)
  assert.deepEqual(groups.map(g => g.bookmarkIds), [['b'], ['d', 'a', 'c', 'e'], undefined])
  moveToGroup(groups, ['d', 'b'], '3')
  assert.deepEqual(groups.map(g => g.bookmarkIds), [[], ['a', 'c', 'e'], ['d', 'b']])
  assert.equal(moveToGroup(groups, ['a'], 'none'), false)
})
