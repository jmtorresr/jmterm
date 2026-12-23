const { test } = require('node:test')
const assert = require('node:assert/strict')

async function label (item, hideIP) {
  const { getSessionLabel } = await import('../../client/common/session-label.js')
  return getSessionLabel(item, hideIP)
}

test('name and address are separate, a default port is left out', async () => {
  assert.deepEqual(await label({ title: 'Proxmox', host: '10.0.0.1', port: 22, username: 'root' }),
    { name: 'Proxmox', address: '10.0.0.1' })
  assert.equal((await label({ title: 'a', host: '10.0.0.1', port: 2222 })).address, '10.0.0.1:2222')
  assert.equal((await label({ title: 'a', type: 'rdp', host: '10.0.0.1', port: 3389 })).address, '10.0.0.1')
  assert.equal((await label({ title: 'a', type: 'rdp', host: '10.0.0.1', port: 22 })).address, '10.0.0.1:22')
})

test('a web session shows the host of its url', async () => {
  assert.equal((await label({ title: 'fw', type: 'web', url: 'https://10.0.0.6:10443/sys?a=1' })).address, '10.0.0.6:10443')
  assert.equal((await label({ title: 'fw', type: 'web', url: 'not a url' })).address, 'not a url')
})

test('without a title the address is the name', async () => {
  assert.deepEqual(await label({ host: '10.0.0.1', port: 22, username: 'root' }),
    { name: 'root@10.0.0.1', address: '' })
  assert.deepEqual(await label({ type: 'local' }), { name: '', address: '' })
  assert.deepEqual(await label({ type: 'serial', path: 'COM3' }), { name: 'COM3', address: '' })
})

test('hideIP masks hosts and urls', async () => {
  assert.equal((await label({ title: 'a', host: '10.0.0.1', port: 22 }, true)).address, '10.0.*.*')
  assert.equal((await label({ title: 'a', type: 'web', url: 'https://10.0.0.6:1/x' }, true)).address, '10.0.*.*:1')
  assert.equal((await label({ host: '10.0.0.1', username: 'root', port: 22 }, true)).name, 'root@10.0.*.*')
})
