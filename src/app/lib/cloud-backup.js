/**
 * Encrypted, dated backups in a private GitHub repository.
 *
 * A backup is one file: the JSON is compressed and encrypted here, so GitHub
 * only ever holds ciphertext. Failures are returned as { error: code } because
 * request errors carry the token and must not reach a log or the renderer.
 */
const fs = require('fs/promises')
const path = require('path')
const { createHash, randomBytes } = require('crypto')
const { promisify } = require('util')
const zlib = require('zlib')
const { encryptAsync, decryptAsync } = require('./enc')

const gzip = promisify(zlib.gzip)
const gunzip = promisify(zlib.gunzip)
const formatName = 'jmterm-backup'
const folder = 'backups'
const keepRemote = 30
const keepLocal = 5
const minPassword = 12
const nameReg = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\dZ-[a-f0-9]{4}\.jmbackup$/

class BackupError extends Error {
  constructor (code) {
    super(code)
    this.code = code
  }
}

function parseRepo (str = '') {
  const m = /^(?:https:\/\/github\.com\/)?([\w-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(str.trim())
  if (!m || /^\.+$/.test(m[2])) throw new BackupError('badRepo')
  return `${m[1]}/${m[2]}`
}

function newName (date = new Date()) {
  const stamp = date.toISOString().slice(0, 19).replaceAll(':', '-')
  return `${stamp}Z-${randomBytes(2).toString('hex')}.jmbackup`
}

function dateOf (name) {
  const [day, time] = name.slice(0, 19).split('T')
  return Date.parse(`${day}T${time.replaceAll('-', ':')}Z`)
}

function checkName (name) {
  if (!nameReg.test(name)) throw new BackupError('corrupt')
  return name
}

// Key order is not meaningful, so it must not count as a change.
function hashOf (data) {
  const sorted = JSON.stringify(data, (key, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : 1))
      : value)
  return createHash('sha256').update(sorted).digest('hex')
}

async function pack (data, password, device) {
  if (typeof password !== 'string' || password.length < minPassword) throw new BackupError('shortPassword')
  const text = JSON.stringify({ format: formatName, version: 1, createdAt: Date.now(), device, data })
  return encryptAsync((await gzip(text)).toString('base64'), password)
}

async function unpack (text, password) {
  if (typeof text !== 'string' || !/^gcm:[a-f0-9]+:[a-f0-9]+:[a-f0-9]{32}:[a-f0-9]+$/.test(text)) {
    throw new BackupError('corrupt')
  }
  let packed
  try {
    packed = await decryptAsync(text, password)
  } catch {
    throw new BackupError('wrongPassword')
  }
  let backup
  try {
    backup = JSON.parse(await gunzip(Buffer.from(packed, 'base64')))
  } catch {
    throw new BackupError('corrupt')
  }
  if (backup.format !== formatName || !backup.data) throw new BackupError('corrupt')
  if (backup.version !== 1) throw new BackupError('newerVersion')
  return backup
}

function createClient ({ token, proxy }) {
  const { createProxyAgent } = require('./proxy-agent')
  const agent = createProxyAgent(proxy)
  return require('axios').create({
    baseURL: (process.env.NODE_TEST && process.env.E2E_GITHUB_API) || 'https://api.github.com',
    proxy: false,
    ...(agent && { httpAgent: agent, httpsAgent: agent }),
    timeout: 60000,
    maxBodyLength: Infinity,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'jmterm'
    },
    validateStatus: () => true
  })
}

async function request (client, options) {
  let res
  try {
    res = await client.request(options)
  } catch {
    throw new BackupError('network')
  }
  const { status, headers } = res
  if (status === 401) throw new BackupError('badToken')
  if (status === 429 || (status === 403 && headers['x-ratelimit-remaining'] === '0')) throw new BackupError('rateLimit')
  if (status === 403) throw new BackupError('forbidden')
  return res
}

function check ({ status }, code = 'github') {
  if (status < 200 || status > 299) throw new BackupError(code)
}

async function open (options) {
  const repo = parseRepo(options.repo)
  await require('./windows-intermediates')()
  const client = createClient(options)
  const res = await request(client, { url: `/repos/${repo}` })
  // Without access GitHub answers 404, exactly as for a missing repository.
  check(res, 'noRepo')
  // Checked on every call: the owner can make a repository public later.
  if (res.data.private !== true) throw new BackupError('publicRepo')
  return { client, base: `/repos/${repo}/contents/${folder}` }
}

async function listRemote ({ client, base }) {
  const res = await request(client, { url: base })
  // The folder does not exist until the first backup.
  if (res.status === 404) return []
  check(res)
  if (!Array.isArray(res.data)) throw new BackupError('github')
  return res.data
    .filter(f => f.type === 'file' && nameReg.test(f.name))
    .map(({ name, sha, size }) => ({ name, sha, size, date: dateOf(name) }))
    .sort((a, b) => a.name < b.name ? 1 : -1)
}

async function readRemote ({ client, base }, name) {
  const res = await request(client, {
    url: `${base}/${checkName(name)}`,
    headers: { Accept: 'application/vnd.github.raw+json' },
    responseType: 'text',
    transformResponse: r => r
  })
  check(res, 'missing')
  return res.data
}

async function write (remote, options) {
  const send = () => request(remote.client, options)
  const res = await send()
  // Another computer committed at the same moment.
  check(res.status === 409 ? await send() : res)
}

async function connect (options) {
  if ((options.password || '').length < minPassword) throw new BackupError('shortPassword')
  const remote = await open(options)
  const files = await listRemote(remote)
  // One password for the whole history, or some copies could not be opened.
  if (files.length) await unpack(await readRemote(remote, files[0].name), options.password)
  return { repo: parseRepo(options.repo), count: files.length }
}

async function create ({ data, lastHash, device, ...options }) {
  const hash = hashOf(data)
  if (lastHash === hash) return { unchanged: true, hash }
  const remote = await open(options)
  const text = await pack(data, options.password, device)
  const name = newName()
  await write(remote, {
    method: 'PUT',
    url: `${remote.base}/${name}`,
    data: { message: 'Backup', content: Buffer.from(text).toString('base64') }
  })
  try {
    for (const old of (await listRemote(remote)).slice(keepRemote)) {
      await write(remote, {
        method: 'DELETE',
        url: `${remote.base}/${old.name}`,
        data: { message: 'Remove old backup', sha: old.sha }
      })
    }
  } catch {
    // The new copy is safe. The next backup tries to tidy up again.
  }
  return { hash, name, date: dateOf(name) }
}

async function listLocal ({ dir }) {
  const names = await fs.readdir(dir).catch(err => {
    if (err.code === 'ENOENT') return []
    throw err
  })
  return Promise.all(names.filter(n => nameReg.test(n)).sort().reverse()
    .map(async name => ({
      name, local: true, date: dateOf(name), size: (await fs.stat(path.join(dir, name))).size
    })))
}

async function createLocal ({ data, password, device, dir }) {
  const text = await pack(data, password, device)
  await fs.mkdir(dir, { recursive: true })
  const name = newName()
  const file = path.join(dir, name)
  await fs.writeFile(file + '.tmp', text, { mode: 0o600 })
  await fs.rename(file + '.tmp', file)
  for (const old of (await listLocal({ dir })).slice(keepLocal)) {
    await fs.rm(path.join(dir, old.name), { force: true })
  }
  return { name }
}

const actions = {
  connect,
  create,
  createLocal,
  list: async options => {
    const local = await listLocal(options)
    return [...await listRemote(await open(options)), ...local]
  },
  listLocal,
  read: async ({ name, local, ...options }) => {
    const text = local
      ? await fs.readFile(path.join(options.dir, checkName(name)), 'utf8')
      : await readRemote(await open(options), name)
    return unpack(text, options.password)
  }
}

async function cloudBackup (func, options) {
  if (!Object.hasOwn(actions, func)) return { error: 'github' }
  try {
    return { result: await actions[func](options) }
  } catch (err) {
    return { error: err instanceof BackupError ? err.code : 'local' }
  }
}

module.exports = { cloudBackup, parseRepo, hashOf }
