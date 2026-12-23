const { test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const Module = require('node:module')

function load (platform, switched) {
  const file = require.resolve('../../app/lib/user-data')
  delete require.cache[file]
  const calls = []
  const app = {
    commandLine: { hasSwitch: () => switched },
    getPath: () => 'appdata',
    setPath: (...args) => calls.push(args)
  }
  const original = Module._load
  const current = Object.getOwnPropertyDescriptor(process, 'platform')
  Module._load = (id, ...rest) => id === 'electron' ? { app } : original(id, ...rest)
  Object.defineProperty(process, 'platform', { ...current, value: platform })
  try {
    require(file)
  } finally {
    Module._load = original
    Object.defineProperty(process, 'platform', current)
  }
  return calls
}

test('Windows keeps the profile that can decrypt passwords saved before the rename', () => {
  assert.deepEqual(load('win32', false), [['userData', path.join('appdata', 'electerm')]])
})

test('an explicit profile and the other systems are left alone', () => {
  assert.deepEqual(load('win32', true), [])
  assert.deepEqual(load('linux', false), [])
  assert.deepEqual(load('darwin', false), [])
})
