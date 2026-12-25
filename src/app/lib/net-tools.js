/**
 * ping, open ports, route and wake on LAN. Uses the ping of the system, which
 * needs no administrator rights; its text changes with the language, so only
 * addresses and numbers are read from it.
 */

const net = require('net')
const os = require('os')
const dgram = require('dgram')
const { execFile } = require('child_process')

const maxPorts = 1024
const portsAtOnce = 50
const portTimeout = 1500
const pingTimeout = 1500

function validHost (host) {
  // never an option or a second argument for ping
  return typeof host === 'string' && /^[\w.:%-]+$/.test(host) && !host.startsWith('-') && host.length < 254
}

function pingArgs (host, ttl, platform = process.platform) {
  if (platform === 'win32') {
    return ['-4', '-n', '1', '-w', String(pingTimeout), ...(ttl ? ['-i', String(ttl)] : []), host]
  }
  if (platform === 'darwin') {
    return ['-n', '-c', '1', '-t', '2', ...(ttl ? ['-m', String(ttl)] : []), host]
  }
  return ['-n', '-c', '1', '-W', '2', ...(ttl ? ['-t', String(ttl)] : []), host]
}

const address = /\d{1,3}(?:\.\d{1,3}){3}/

/**
 * @returns {{ok: boolean, ms: number|null, from: string}} `from` is who
 * answered: the device itself, or a router on the way when not `ok`
 */
function readPing (stdout) {
  // the first line only repeats what is going to be asked
  const lines = String(stdout).split(/\r?\n/).filter(l => l.trim()).slice(1)
  const reply = lines.find(l => /ttl[=:]\s*\d/i.test(l))
  if (reply) {
    const [, ms] = reply.match(/[=<]\s*(\d+(?:[.,]\d+)?)\s*m/i) || []
    return { ok: true, ms: ms === undefined ? null : Number(ms.replace(',', '.')), from: reply.match(address)?.[0] || '' }
  }
  // "Reply from 10.0.0.1: ..." or "From 10.0.0.1 icmp_seq=1 ..."; the summary
  // names the address before the numbers
  const other = lines.find(l => address.test(l) && !/^\s*-|^\s/.test(l) && !/:\s*$/.test(l))
  return { ok: false, ms: null, from: other?.match(address)[0] || '' }
}

function netPing (host, ttl = 0) {
  if (!validHost(host)) return Promise.resolve({ ok: false, ms: null, from: '', error: 'host' })
  return new Promise(resolve => {
    execFile('ping', pingArgs(host, Number(ttl) || 0), {
      windowsHide: true,
      timeout: pingTimeout + 3000,
      env: { ...process.env, LC_ALL: 'C' }
    }, (err, stdout) => {
      if (err?.code === 'ENOENT') return resolve({ ok: false, ms: null, from: '', error: 'noping' })
      resolve(readPing(stdout))
    })
  })
}

/** @returns {Promise<'open'|'closed'|'silent'>} silent: nobody said no, a firewall usually */
function askPort (host, port, timeout) {
  return new Promise(resolve => {
    const socket = net.createConnection({ host, port })
    const done = state => {
      socket.destroy()
      resolve(state)
    }
    socket.setTimeout(timeout, () => done('silent'))
    socket.once('connect', () => done('open'))
    socket.once('error', err => done(err.code === 'ECONNREFUSED' ? 'closed' : 'silent'))
  })
}

async function netPorts (host, ports, timeout = portTimeout) {
  if (!validHost(host)) return { error: 'host' }
  const left = [...new Set(ports)].filter(p => Number.isInteger(p) && p > 0 && p < 65536).slice(0, maxPorts)
  const res = []
  async function work () {
    while (left.length) {
      const port = left.shift()
      res.push({ port, state: await askPort(host, port, timeout) })
    }
  }
  await Promise.all(Array.from({ length: portsAtOnce }, work))
  return { ports: res.sort((a, b) => a.port - b.port) }
}

function magicPacket (mac) {
  const hex = String(mac).replace(/[\s:.-]/g, '')
  if (!/^[\da-f]{12}$/i.test(hex)) return null
  return Buffer.concat([Buffer.alloc(6, 0xff), ...Array(16).fill(Buffer.from(hex, 'hex'))])
}

// where a broadcast reaches every device of each network of this computer
function broadcasts () {
  const own = Object.values(os.networkInterfaces()).flat()
    .filter(d => !d.internal && d.family === 'IPv4')
    .map(({ address, netmask }) => {
      const mask = netmask.split('.')
      return address.split('.').map((n, i) => (n & mask[i]) | (~mask[i] & 255)).join('.')
    })
  return [...new Set([...own, '255.255.255.255'])]
}

async function netWake (mac, targets = broadcasts(), port = 9) {
  const packet = magicPacket(mac)
  if (!packet) return { error: 'mac' }
  const socket = dgram.createSocket('udp4')
  try {
    await new Promise((resolve, reject) => {
      socket.once('error', reject)
      socket.bind(0, resolve)
    })
    socket.setBroadcast(true)
    const sent = await Promise.all(targets.map(to => new Promise(resolve => {
      socket.send(packet, port, to, err => resolve(!err))
    })))
    return sent.some(Boolean) ? { sent: true } : { error: 'send' }
  } catch (err) {
    return { error: 'send' }
  } finally {
    socket.close()
  }
}

module.exports = { netPing, netPorts, netWake, readPing, pingArgs, magicPacket, validHost }
