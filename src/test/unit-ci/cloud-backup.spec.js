process.env.NODE_TEST = 'yes'
const { test, beforeEach, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')
const fakeGithub = require('../common/fake-github')
const { cloudBackup, parseRepo, hashOf } = require('../../app/lib/cloud-backup')

const password = 'una-clave-de-prueba'
const data = { bookmarks: [{ id: 'a', title: 'servidor-ñ', password: 'secreto-ssh' }], config: { fontSize: 14 } }
let github, opts, dir

beforeEach(async () => {
  github = await fakeGithub()
  process.env.E2E_GITHUB_API = github.url
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jmbackup-'))
  opts = { repo: 'me/copias', token: 'fake-token', password, dir }
})
afterEach(() => {
  github.close()
  fs.rmSync(dir, { recursive: true, force: true })
})
const ok = async (func, extra) => {
  const { error, result } = await cloudBackup(func, { ...opts, ...extra })
  assert.equal(error, undefined)
  return result
}
const fails = async (code, func, extra) =>
  assert.deepEqual(await cloudBackup(func, { ...opts, ...extra }), { error: code })
const writes = () => github.state.requests.filter(r => r.method !== 'GET')

test('a copy is unreadable on GitHub and comes back identical', async () => {
  const { name } = await ok('create', { data, device: 'pc' })
  const sent = [...github.state.files.values()].join() + JSON.stringify(writes())
  for (const word of ['secreto-ssh', 'servidor', 'bookmarks', password, 'pc"']) assert(!sent.includes(word), word)
  const backup = await ok('read', { name })
  assert.deepEqual(backup.data, data)
  assert.equal(backup.device, 'pc')
  const [entry] = await ok('list')
  assert.equal(entry.name, name)
  assert(Math.abs(Date.now() - entry.date) < 5000)
})

test('nothing is uploaded to a public repository', async () => {
  github.state.private = false
  await fails('publicRepo', 'connect')
  await fails('publicRepo', 'create', { data })
  assert.equal(writes().length, 0)
})

test('unchanged data is not uploaded again', async () => {
  const { hash } = await ok('create', { data })
  const again = { config: data.config, bookmarks: data.bookmarks }
  assert.deepEqual(await ok('create', { data: again, lastHash: hash }), { unchanged: true, hash })
  assert.equal(github.state.files.size, 1)
  assert.notEqual(hashOf({ ...data, config: {} }), hash)
  assert.notEqual(hashOf({ a: [1, 2] }), hashOf({ a: [2, 1] }))
})

test('the 30 newest copies are kept and other files are left alone', async () => {
  for (let i = 0; i < 31; i++) {
    github.state.files.set(`2020-01-01T00-00-${String(i).padStart(2, '0')}Z-abcd.jmbackup`, 'x')
  }
  github.state.files.set('notas.txt', 'x')
  const { name } = await ok('create', { data })
  const names = [...github.state.files.keys()]
  assert.equal(names.length, 31)
  assert(names.includes(name) && names.includes('notas.txt'))
  assert(!names.some(n => n.startsWith('2020-01-01T00-00-00') || n.startsWith('2020-01-01T00-00-01')))
})

test('the password has to match the copies already there', async () => {
  assert.equal((await ok('connect')).count, 0)
  const { name } = await ok('create', { data })
  assert.equal((await ok('connect', { repo: 'https://github.com/me/copias.git' })).count, 1)
  await fails('wrongPassword', 'connect', { password: 'otra-clave-distinta' })
  await fails('wrongPassword', 'read', { name, password: 'otra-clave-distinta' })
  await fails('shortPassword', 'connect', { password: 'corta' })
  await fails('shortPassword', 'create', { data, password: '' })
})

test('a damaged copy is refused', async () => {
  const { name } = await ok('create', { data })
  const text = github.state.files.get(name)
  github.state.files.set(name, text.slice(0, -1) + (text.endsWith('0') ? '1' : '0'))
  await fails('wrongPassword', 'read', { name })
  github.state.files.set(name, '[]')
  await fails('corrupt', 'read', { name })
  await fails('corrupt', 'read', { name: '../../secreto' })
  await fails('corrupt', 'read', { name: '..\\secreto', local: true })
})

test('failures are named without leaking the token', async () => {
  await fails('badToken', 'connect', { token: 'malo' })
  await fails('noRepo', 'connect', { repo: 'me/otro' })
  await fails('badRepo', 'connect', { repo: 'copias' })
  github.state.readOnly = true
  await fails('forbidden', 'create', { data })
  process.env.E2E_GITHUB_API = 'http://127.0.0.1:1'
  await fails('network', 'create', { data })
})

test('a write that collides with another computer is retried', async () => {
  github.state.conflicts = 1
  await ok('create', { data })
  assert.equal(github.state.files.size, 1)
})

test('local copies are encrypted, limited to five and readable', async () => {
  assert.deepEqual(await ok('listLocal'), [])
  for (let i = 0; i < 6; i++) await ok('createLocal', { data })
  const list = await ok('listLocal')
  assert.equal(list.length, 5)
  assert(!fs.readFileSync(path.join(dir, list[0].name), 'utf8').includes('secreto'))
  assert.deepEqual((await ok('read', list[0])).data, data)
})

test('repository names', () => {
  for (const s of ['me/copias', ' https://github.com/me/copias/ ', 'https://github.com/me/copias.git']) assert.equal(parseRepo(s), 'me/copias')
  for (const s of ['', 'me', 'me/..', 'me/a/b', 'https://evil.com/me/a', 'me/a?x']) assert.throws(() => parseRepo(s))
})
