/**
 * Hands one folder to the devices of the network over TFTP or FTP, for them
 * to fetch a firmware or a configuration, and to leave a backup if allowed.
 * Off until asked, one at a time, and it ends with the program.
 */

const crypto = require('crypto')
const dgram = require('dgram')
const fs = require('fs')
const net = require('net')
const os = require('os')
const path = require('path')
const { TftpServer } = require('./tftp/server')
const { assertRealPathInside } = require('./tftp/safe-path')

const user = 'jmterm'
const maxEvents = 30
const maxFiles = 200
// nothing already in the folder can be changed, whatever is allowed
const neverFtp = ['APPE', 'DELE', 'RMD', 'XRMD', 'RNFR', 'RNTO', 'SITE']
const writeFtp = ['STOR', 'STOU', 'MKD', 'XMKD']

let current = null
// starting and stopping wait for each other
let queue = Promise.resolve()

function fail (code) {
  return Object.assign(new Error(code), { code })
}

function addresses () {
  return Object.entries(os.networkInterfaces()).flatMap(([name, list]) => list
    .filter(d => !d.internal && d.family === 'IPv4' && !d.address.startsWith('169.254.'))
    .map(({ address }) => ({ name, address })))
}

/** The address of this computer the given device sees. Sends nothing. */
function addressFor (host) {
  return new Promise(resolve => {
    if (!net.isIPv4(host || '')) return resolve('')
    const socket = dgram.createSocket('udp4')
    const done = address => {
      socket.close()
      resolve(address)
    }
    socket.once('error', () => done(''))
    socket.connect(9, host, () => done(socket.address().address))
  })
}

async function checkFolder (folder) {
  const root = path.resolve(String(folder || ''))
  const isFolder = !!folder && await fs.promises.stat(root).then(s => s.isDirectory(), () => false)
  if (!isFolder) throw fail('folder')
  // everything inside is within reach of the network
  if (root === path.parse(root).root || root === path.resolve(os.homedir())) throw fail('wide')
  return root
}

async function listFiles (root) {
  const entries = await fs.promises.readdir(root, { withFileTypes: true }).catch(() => [])
  const files = await Promise.all(entries.filter(d => d.isFile()).slice(0, maxFiles).map(async ({ name }) => {
    const { size, mtimeMs } = await fs.promises.stat(path.join(root, name)).catch(() => ({ size: 0, mtimeMs: 0 }))
    return { name, size, time: mtimeMs }
  }))
  return files.sort((a, b) => b.time - a.time)
}

async function createFtp ({ root, port, write, password, note }) {
  const { FtpSrv, FileSystem } = await import('@electerm/ftp-srv')
  const silent = Object.fromEntries(['trace', 'debug', 'info', 'warn', 'error', 'fatal'].map(k => [k, () => {}]))
  silent.child = () => silent
  const server = new FtpSrv({
    url: `ftp://0.0.0.0:${port}`,
    pasv_min: 50000,
    pasv_max: 51000,
    blacklist: write ? neverFtp : [...neverFtp, ...writeFtp],
    endOnProcessSignal: false,
    log: silent
  })

  class SharedFolder extends FileSystem {
    _resolvePath (file) {
      const res = super._resolvePath(file)
      assertRealPathInside(root, res.fsPath)
      return res
    }

    write (name, opts) {
      if (fs.existsSync(this._resolvePath(name).fsPath)) throw new Error('File already exists')
      return super.write(name, opts)
    }
  }

  server.on('login', ({ connection, username, password: given }, resolve, reject) => {
    if (username !== user || given !== password) {
      note(false, connection.ip, 'login')
      return reject(new Error('Invalid username or password'))
    }
    connection.on('RETR', (err, file) => note(!err, connection.ip, 'read', file))
    connection.on('STOR', (err, file) => note(!err, connection.ip, 'write', file))
    resolve({ fs: new SharedFolder(connection, { root }) })
  })
  return { listen: () => server.listen(), close: () => server.close() }
}

function createTftp ({ root, port, write, note }) {
  return new TftpServer({ host: '0.0.0.0', port, root, allowWrite: write }, {
    event: ({ type, ok, from, msg }) => note(ok, from.replace(/:\d+$/, ''), type, msg)
  })
}

async function status (host) {
  const list = { addresses: addresses(), address: await addressFor(host) }
  if (!current) return { ...list, running: false }
  const { server, events, ...info } = current
  return { ...list, ...info, running: true, events: [...events], files: await listFiles(info.folder) }
}

async function stop () {
  const last = current
  current = null
  await last?.server.close()
}

async function start ({ protocol, folder, port, write, host }) {
  await stop()
  const root = await checkFolder(folder)
  port = Number(port) || (protocol === 'ftp' ? 21 : 69)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw fail('port')
  const events = []
  const password = protocol === 'ftp' ? crypto.randomBytes(5).toString('hex') : ''
  const note = (ok, from, type, text = '') => {
    events.unshift({ id: crypto.randomUUID(), time: Date.now(), ok: !!ok, from, type, text })
    events.length = Math.min(events.length, maxEvents)
  }
  const create = protocol === 'ftp' ? createFtp : createTftp
  const server = await create({ root, port, write: !!write, password, note })
  try {
    await server.listen()
  } catch (err) {
    throw fail({ EADDRINUSE: 'used', EACCES: 'denied' }[err.code] || err.message)
  }
  current = { server, events, protocol, folder: root, port, write: !!write, user: password && user, password }
  return status(host)
}

function inTurn (fn) {
  return (...args) => {
    const res = queue.then(() => fn(...args))
    queue = res.catch(() => {})
    return res
  }
}

// What goes wrong is an answer: errors lose their code on the way to the window.
const answer = fn => (...args) => fn(...args).catch(err => ({ error: err.code || err.message }))

exports.startShare = answer(inTurn(start))
exports.stopShare = answer(inTurn(stop))
exports.shareStatus = status
