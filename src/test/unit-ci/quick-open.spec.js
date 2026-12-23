const { before, describe, test } = require('node:test')
const assert = require('node:assert/strict')

let searchQuickOpen

before(async () => {
  searchQuickOpen = (await import('../../client/common/quick-open.js')).searchQuickOpen
})

const data = {
  bookmarks: [
    { id: '1', title: 'backup web', host: '10.0.0.1', username: 'root' },
    { id: '2', title: 'web-01', host: '10.0.0.2', username: 'deploy' },
    { id: '3', title: '', host: 'db.example.com' },
    { id: '4', title: 'orphan', host: '10.0.0.4' }
  ],
  bookmarkGroups: [
    { id: 'p', title: 'Producción', production: true, bookmarkIds: ['1', '2'], bookmarkGroupIds: ['s'] },
    { id: 's', title: 'Datos', bookmarkIds: ['3', 'deleted'] }
  ]
}
const ids = (query, limit) => searchQuickOpen({ ...data, query, limit }).map(r => r.bookmark.id)

describe('quick open search', () => {
  test('an empty query lists every bookmark, foldered or not', () => {
    assert.deepEqual(ids('').sort(), ['1', '2', '3', '4'])
  })

  test('a title that starts with the query comes first', () => {
    assert.deepEqual(ids('web'), ['2', '1'])
  })

  test('finds by ip, user and folder, ignoring case and accents', () => {
    assert.deepEqual(ids('0.0.2'), ['2'])
    assert.deepEqual(ids('DEPLOY'), ['2'])
    assert.deepEqual(ids('produccion').sort(), ['1', '2', '3'])
  })

  test('every word has to match', () => {
    assert.deepEqual(ids('produccion db'), ['3'])
    assert.deepEqual(ids('web nothing'), [])
  })

  test('returns the folder path and the inherited production mark', () => {
    const [r] = searchQuickOpen({ ...data, query: 'db.example' })
    assert.deepEqual(r.path, ['Producción', 'Datos'])
    assert.equal(r.production, true)
    assert.equal(searchQuickOpen({ ...data, query: 'orphan' })[0].production, false)
  })

  test('respects the limit', () => {
    assert.equal(ids('', 2).length, 2)
  })
})
