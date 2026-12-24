const { before, describe, test } = require('node:test')
const assert = require('node:assert/strict')

let ui

before(async () => {
  ui = await import('../../client/common/simple-ui.js')
})

const ssh = { id: 'a', type: 'ssh', host: '10.0.0.1', pane: 'terminal' }
const local = { id: 'b', pane: 'terminal' }

describe('files of the Simple interface', () => {
  test('a remote session waits until its own files are asked for', () => {
    assert.equal(ui.filesWanted(ssh, false, []), false)
    assert.equal(ui.filesWanted(ssh, undefined, ['other']), false)
    assert.equal(ui.filesWanted(ssh, false, ['a']), true)
    assert.equal(ui.filesWanted(ssh, true, []), true)
    assert.equal(ui.filesWanted(local, false, []), true)
  })

  test('sessions without files never open them', () => {
    for (const tab of [undefined, { ...ssh, type: 'rdp' }, { ...ssh, type: 'telnet' }, { ...ssh, enableSftp: false }]) {
      assert.equal(ui.filesWanted(tab, true, ['a']), false)
      assert.equal(ui.opensFiles(tab, true), false)
    }
  })

  test('connecting moves to the files only with the setting on', () => {
    assert.equal(ui.opensFiles(ssh, false), false)
    assert.equal(ui.opensFiles(ssh, true), true)
    assert.equal(ui.opensFiles(local, true), false)
  })
})

test('only a terminal hidden behind its files is brought back', () => {
  assert.equal(ui.showsFilePane({ ...ssh, pane: 'fileManager' }), true)
  assert.equal(ui.showsFilePane(ssh), false)
  assert.equal(ui.showsFilePane({ ...ssh, pane: 'fileManager', enableSsh: false }), false)
  assert.equal(ui.showsFilePane(undefined), false)
})

test('the session toolbar stays where it is needed', () => {
  assert.equal(ui.hidesSessionToolbar(ssh, false), true)
  assert.equal(ui.hidesSessionToolbar(ssh, true), false)
  assert.equal(ui.hidesSessionToolbar({ ...ssh, type: 'serial' }, false), false)
  assert.equal(ui.hidesSessionToolbar({ ...ssh, pane: 'fileManager' }, false), false)
})

test('typing in all needs two terminals and a yes for each production one', () => {
  const target = (id, production) => ({ tab: { id }, production })
  assert.equal(ui.broadcastState([target('a')], new Set()), 'few')
  assert.equal(ui.broadcastState([target('a'), target('b')], new Set()), 'on')
  assert.equal(ui.broadcastState([target('a'), target('b', true)], new Set()), 'production')
  assert.equal(ui.broadcastState([target('a'), target('b', true)], new Set(['b'])), 'on')
})
