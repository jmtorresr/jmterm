const { test } = require('node:test')
const assert = require('node:assert/strict')

const load = () => import('../../client/common/saved-passwords.js')

test('one password serves every kind of session and changes for all', async () => {
  const { credentialFields } = await load()
  const first = credentialFields({ name: 'Red', username: 'admin', password: 'a' })
  assert.deepEqual([first.rdp, first.ftp], [{ username: 'admin', password: 'a' }, { user: 'admin', password: 'a' }])
  const old = { ...first, rdp: { username: 'admin', password: 'own' } }
  const next = credentialFields({ name: 'Red', username: 'root', password: 'b' }, old)
  assert.deepEqual([next.username, next.telnet.password, next.vnc.username], ['root', 'b', 'root'])
  assert.deepEqual(next.rdp, { username: 'root', password: 'own' }, 'what was set apart stays')
})

test('a server left without the saved password connects as before', async () => {
  const { attach, credentialFields, detach, usesCredential } = await load()
  const { resolveSshAuth } = await import('../../client/common/ssh-auth-fields.js')
  const profile = { id: 'p', ...credentialFields({ name: 'n', username: 'admin', password: 'a' }) }
  const ssh = { type: 'ssh', host: 'h', username: 'x', password: 'y', ...attach('p') }
  assert.ok(usesCredential(ssh, 'p'))
  const pick = ({ username, password }) => ({ username, password })
  assert.deepEqual(pick(resolveSshAuth(ssh, [profile])), { username: 'admin', password: 'a' })
  const alone = { ...ssh, ...detach(ssh, profile) }
  assert.equal(usesCredential(alone, 'p'), false)
  assert.deepEqual(pick(resolveSshAuth(alone, [])), { username: 'admin', password: 'a' })
  assert.deepEqual(detach({ type: 'ftp', profile: 'p' }, profile), { profile: '', authType: 'password', user: 'admin', password: 'a' })
  const withKey = { ...profile, privateKey: 'KEY', passphrase: 'z' }
  assert.deepEqual({ authType: 'privateKey', privateKey: 'KEY', passphrase: 'z' },
    (({ authType, privateKey, passphrase }) => ({ authType, privateKey, passphrase }))(detach(ssh, withKey)))
  const hop = { type: 'ssh', host: 'h', password: 'mine', connectionHoppings: [{ host: 'j', ...attach('p') }] }
  assert.ok(usesCredential(hop, 'p'))
  const changes = detach(hop, profile)
  assert.equal('password' in changes, false)
  assert.equal(changes.connectionHoppings[0].password, 'a')
})

test('groups what is typed on the servers, leaving keys alone', async () => {
  const { canUseCredential, loosePasswords } = await load()
  const list = [
    { id: '1', type: 'ssh', username: 'root', password: 'a' },
    { id: '2', type: 'telnet', username: 'root', password: 'a' },
    { id: '3', type: 'ftp', user: 'root', password: 'a' },
    { id: '4', type: 'ssh', username: 'admin', password: 'a' },
    { id: '5', type: 'ssh', username: 'root', password: 'a', privateKeyPath: '~/.ssh/id' },
    { id: '6', type: 'ssh', username: 'root', password: 'a', profile: 'p', authType: 'profiles' },
    { id: '7', type: 'serial' }
  ]
  assert.deepEqual(loosePasswords(list).map(g => [g.username, g.ids]), [['root', ['1', '2', '3']], ['admin', ['4']]])
  assert.deepEqual(list.filter(b => !canUseCredential(b)).map(b => b.id), ['5', '7'])
})

test('the tree has each server once, also the ones in no folder', async () => {
  const { serverTree } = await load()
  const groups = [
    { id: 'a', title: 'A', bookmarkIds: ['1'], bookmarkGroupIds: ['b'] },
    { id: 'b', title: 'B', bookmarkIds: ['2', '1', 'gone'], bookmarkGroupIds: ['a'] },
    { id: 'c', title: 'Empty' }
  ]
  const servers = ['1', '2', '3'].map(id => ({ id, type: 'ssh', title: 's' + id }))
  const leaves = list => list.flatMap(n => n.children ? leaves(n.children) : [n.value])
  assert.deepEqual(leaves(serverTree(groups, servers, b => b.title)).sort(), ['1', '2', '3'])
  assert.deepEqual(leaves(serverTree([{ id: 'a', title: 'A', bookmarkIds: ['1'] }], servers, b => b.title)), ['1', '2', '3'])
})
