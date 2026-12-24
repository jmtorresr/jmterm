const { test } = require('node:test')
const assert = require('node:assert/strict')
const Module = require('node:module')

test('the default font of older versions becomes the new one, a chosen font stays', async t => {
  let stored = {}
  const dependencies = {
    './db': { dbAction: async () => ({ ...stored }) },
    './get-port': async () => 1,
    './glob-state': { get: () => ({}) },
    '../common/config-default': { fontFamily: 'new default' }
  }
  const load = Module._load
  const mock = t.mock.method(Module, '_load', function (name, ...args) {
    return dependencies[name] || load.call(this, name, ...args)
  })
  const { getConfig } = require('../../app/lib/get-config')
  mock.mock.restore()
  const font = async fontFamily => {
    stored = fontFamily ? { fontFamily } : {}
    return (await getConfig()).config.fontFamily
  }
  assert.equal(await font(), 'new default')
  assert.equal(await font('Maple Mono, mono, courier-new, courier, monospace'), 'new default')
  assert.equal(await font('Consolas, monospace'), 'Consolas, monospace')
  // what is left after removing the new one from the list
  assert.equal(await font('Maple Mono, courier-new, courier, monospace'), 'Maple Mono, courier-new, courier, monospace')
})
