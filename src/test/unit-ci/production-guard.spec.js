const { before, describe, test } = require('node:test')
const assert = require('node:assert/strict')

let guard

before(async () => {
  guard = await import('../../client/common/production-guard.js')
})

const store = () => ({
  bookmarks: [
    { id: 'web', title: 'web', host: '10.0.0.1', port: 22, type: 'ssh' },
    { id: 'db', title: 'db', host: 'DB.example.com' },
    { id: 'dev', title: 'dev', host: '10.0.0.9', port: 22 }
  ],
  bookmarkGroups: [
    { id: 'prod', production: true, bookmarkIds: ['web'], bookmarkGroupIds: ['sub'] },
    { id: 'sub', bookmarkIds: ['db'] },
    { id: 'test', bookmarkIds: ['dev'] }
  ],
  tabs: [
    { id: 't1', title: 'web', host: '10.0.0.1', port: 22, from: 'bookmarks', srcId: 'web' },
    { id: 't2', title: 'dev', host: '10.0.0.9', port: 22, from: 'bookmarks', srcId: 'dev' },
    { id: 't3', title: 'local' },
    { id: 't4', title: 'page', type: 'web' }
  ]
})

describe('production guard', () => {
  test('subfolders inherit the mark', () => {
    assert.deepEqual([...guard.getProductionBookmarkIds(store().bookmarkGroups)].sort(), ['db', 'web'])
  })

  test('a folder cycle does not hang', () => {
    const ids = guard.getProductionBookmarkIds([
      { id: 'a', production: true, bookmarkIds: ['1'], bookmarkGroupIds: ['b'] },
      { id: 'b', bookmarkIds: ['2'], bookmarkGroupIds: ['a', 'missing'] }
    ])
    assert.deepEqual([...ids].sort(), ['1', '2'])
  })

  test('nothing is production when no folder is marked', () => {
    const s = store()
    delete s.bookmarkGroups[0].production
    assert.equal(guard.isProductionTab(s.tabs[0], s), false)
    assert.equal(guard.getRunTargets(['t1', 't2'], s).needsConfirm, false)
  })

  test('a bookmark tab follows the folder of its bookmark', () => {
    const s = store()
    assert.equal(guard.isProductionTab(s.tabs[0], s), true)
    assert.equal(guard.isProductionTab(s.tabs[1], s), false)
    assert.equal(guard.isProductionTab({ from: 'bookmarks', srcId: 'dev', host: '10.0.0.1' }, s), false)
  })

  test('a tab without a bookmark matches by host, port and type', () => {
    const s = store()
    assert.equal(guard.isProductionTab({ host: 'db.example.com', port: '22' }, s), true)
    assert.equal(guard.isProductionTab({ host: 'db.example.com', port: 2222 }, s), false)
    assert.equal(guard.isProductionTab({ host: 'db.example.com', type: 'telnet' }, s), false)
    assert.equal(guard.isProductionTab({ title: 'local' }, s), false)
    assert.equal(guard.isProductionTab(undefined, s), false)
  })

  test('confirms only for several terminals with a production one', () => {
    const s = store()
    assert.equal(guard.getRunTargets(['t1'], s).needsConfirm, false)
    assert.equal(guard.getRunTargets(['t2', 't3'], s).needsConfirm, false)
    // a web tab is not a terminal, so this is still a single target
    assert.equal(guard.getRunTargets(['t1', 't4'], s).needsConfirm, false)
    const { targets, needsConfirm } = guard.getRunTargets(['t1', 't2', 'closed'], s)
    assert.equal(needsConfirm, true)
    assert.deepEqual(targets.map(t => [t.tab.id, t.production]), [['t1', true], ['t2', false]])
  })
})
