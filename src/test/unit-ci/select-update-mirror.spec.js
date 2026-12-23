const { test } = require('node:test')
const assert = require('node:assert/strict')
const { Readable } = require('stream')
const axios = require('axios')
const { selectMirror } = require('../../app/lib/select-update-mirror')

test('browser downloads and desktop updates use the same mirrors', () => {
  assert.deepEqual(require('../../client/common/update-mirrors.json'), require('../../app/common/update-mirrors.json'))
})

const options = { tag: 'v5.15.0', src: 'win-x64-portable.tar.gz' }

test('only downloads from the jmterm repository', async t => {
  const calls = []
  t.mock.method(axios, 'get', async url => {
    calls.push(url)
    return { status: 206, headers: { 'content-range': 'bytes 0-262143/999999' }, data: Readable.from([Buffer.alloc(262144)]) }
  })
  assert.equal(await selectMirror({ ...options, signal: new AbortController().signal }), 'github')
  assert.deepEqual(calls, ['https://github.com/jmtorresr/jmterm/releases/download/v5.15.0/jmterm-5.15.0-win-x64-portable.tar.gz'])
})

test('uses GitHub if no mirror supplies a full sample', async t => {
  t.mock.method(axios, 'get', async () => ({ status: 200, headers: {}, data: Readable.from([Buffer.alloc(12)]) }))
  assert.equal(await selectMirror({ ...options, signal: new AbortController().signal }), 'github')
})

test('cancelling the speed test prevents fallback and aborts all probes', async t => {
  const controller = new AbortController()
  let aborted = 0
  t.mock.method(axios, 'get', async (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => { aborted++; reject(new Error('aborted')) })
  }))
  const result = selectMirror({ ...options, signal: controller.signal })
  controller.abort()
  await assert.rejects(result, /cancelled/)
  assert.equal(aborted, 1)
})
