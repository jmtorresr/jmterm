const { test } = require('node:test')
const assert = require('node:assert')

const load = () => import('../../client/common/copy-many.js')
const fail = code => { throw Object.assign(new Error(code), { code }) }

test('finds the devices of a folder and the ones inside', async () => {
  const { devicesOf } = await load()
  const map = new Map([['a', { host: 'a' }], ['b', { host: 'b', type: 'telnet' }], ['r', { host: 'r', type: 'rdp' }], ['s', { type: 'serial', path: 'COM1' }]])
  const groups = [{ id: '1', bookmarkIds: ['a', 'r', 's', 'gone'], bookmarkGroupIds: ['2'] }, { id: '2', bookmarkIds: ['b', 'a'], bookmarkGroupIds: ['1'] }]
  assert.deepEqual(devicesOf('1', groups, map), ['a', 'b'])
  assert.deepEqual(devicesOf('none', groups, map), [])
})

test('says what a copy brought', async () => {
  const { copyResult } = await load()
  assert.deepEqual(copyResult({ copies: [{ text: 'a' }], unchanged: false }), { state: 'first' })
  assert.deepEqual(copyResult({ copies: [{ text: 'a' }], unchanged: true }), { state: 'same' })
  assert.deepEqual(copyResult({ copies: [{ text: 'a\nc' }, { text: 'a\nb' }], unchanged: false }), { state: 'changed', n: 2 })
})

test('a few at a time, and one that fails does not stop the rest', async () => {
  const { copyAll } = await load()
  let now = 0
  let most = 0
  const got = {}
  const why = await copyAll({
    ids: ['1', '2', '3', '4', '5', '6', '7'],
    signal: new AbortController().signal,
    onResult: (id, r) => { got[id] = r.code || r.state },
    take: async id => {
      most = Math.max(most, ++now)
      await new Promise(resolve => setTimeout(resolve, 5))
      now--
      if (id === '2') fail('connect')
      return { state: 'same' }
    }
  })
  assert.equal(why, '')
  assert.equal(most, 3)
  assert.deepEqual(got, { 1: 'same', 2: 'connect', 3: 'same', 4: 'same', 5: 'same', 6: 'same', 7: 'same' })
})

test('stops when several in a row reject the password, or when cancelled', async () => {
  const { copyAll } = await load()
  const tried = []
  const ids = Array.from({ length: 20 }, (_, i) => String(i))
  const why = await copyAll({ ids, workers: 1, signal: new AbortController().signal, onResult () {}, take: async id => { tried.push(id); fail('password') } })
  assert.equal(why, 'rejected')
  assert.equal(tried.length, 3)
  const abort = new AbortController()
  assert.equal(await copyAll({ ids, workers: 1, signal: abort.signal, onResult () {}, take: async () => { abort.abort(); fail('cancelled') } }), 'cancelled')
})
