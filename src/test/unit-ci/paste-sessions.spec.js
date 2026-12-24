const { test } = require('node:test')
const assert = require('node:assert/strict')

test('several lines and long texts are asked before pasting', async () => {
  const { pasteLines, pasteNeedsConfirm } = await import('../../client/common/paste-check.js')
  assert.equal(pasteLines('show version\r\n'), 1)
  assert.equal(pasteLines('a\r\nb\rc\nd\n\n'), 4)
  assert.equal(pasteNeedsConfirm('', {}), false)
  assert.equal(pasteNeedsConfirm('reload\n', {}), false)
  assert.equal(pasteNeedsConfirm('conf t\nint g1', {}), true)
  assert.equal(pasteNeedsConfirm('conf t\nint g1', {}, true), false)
  assert.equal(pasteNeedsConfirm('conf t\nint g1', { confirmMultiLinePaste: false }), false)
  const long = 'x'.repeat(501)
  assert.equal(pasteNeedsConfirm(long, { confirmMultiLinePaste: false }, true), true)
  assert.equal(pasteNeedsConfirm(long, { disableConfirmForLargeClipboardContent: true }), false)
  assert.equal(pasteNeedsConfirm(long + '\nb', { disableConfirmForLargeClipboardContent: true }), true)
})

test('open servers and the sessions that can be recovered', async () => {
  const { openStates, sessionsToRecover } = await import('../../client/common/open-sessions.js')
  const tabs = [
    { srcId: 'a', status: 'error' }, { srcId: 'a', status: 'success' }, { srcId: 'a', status: 'processing' },
    { srcId: 'b', status: 'error' }, { srcId: 'c' }, { status: 'success' }
  ]
  assert.deepEqual(openStates(tabs), { a: 'success', b: 'error', c: 'processing' })
  const saved = new Map(['a', 'd', 'e'].map(id => [id, { id }]))
  assert.deepEqual(sessionsToRecover(['d', 'gone', 'a', 'd', 'e'], tabs, saved), ['d', 'e'])
  assert.deepEqual(sessionsToRecover(null, tabs, saved), [])
})
