/**
 * What is typed in the network tools: lists of devices and of ports
 */

export const maxHosts = 256
export const maxPorts = 1024
export const usualPorts = '21-23, 53, 80, 161, 443, 445, 3389, 5900, 8080, 8291, 8443'

const toNumber = ip => ip.split('.').reduce((n, d) => n * 256 + Number(d), 0)
const toIp = n => [24, 16, 8, 0].map(s => Math.floor(n / 2 ** s) % 256).join('.')
const isIp = text => /^\d{1,3}(\.\d{1,3}){3}$/.test(text) && text.split('.').every(d => Number(d) < 256)

function expandHost (text) {
  const [, net, bits] = text.match(/^([\d.]+)\/(\d{1,2})$/) || []
  if (net) {
    if (!isIp(net) || bits > 32) return null
    const size = 2 ** (32 - bits)
    const first = Math.floor(toNumber(net) / size) * size
    // without the address of the network and the one of everybody
    const [from, to] = size > 2 ? [first + 1, first + size - 2] : [first, first + size - 1]
    return { from, to }
  }
  const [, start, end] = text.match(/^(\d[\d.]+)-([\d.]+)$/) || []
  if (start) {
    const last = end.includes('.') ? end : start.replace(/\d+$/, end)
    if (!isIp(start) || !isIp(last) || toNumber(last) < toNumber(start)) return null
    return { from: toNumber(start), to: toNumber(last) }
  }
  if (/^[\d.]+$/.test(text) && !isIp(text)) return null
  return /^[\w.:%-]+$/.test(text) && !text.startsWith('-') ? { name: text } : null
}

/**
 * Names, addresses, 10.0.0.1-20 and 10.0.0.0/24, split by spaces or commas.
 * @returns {{hosts: string[], bad: string, many: boolean}}
 */
export function readHosts (text) {
  const hosts = new Set()
  for (const part of String(text).split(/[\s,;]+/).filter(Boolean)) {
    const found = expandHost(part)
    if (!found) return { hosts: [], bad: part, many: false }
    if (found.name) hosts.add(found.name)
    else {
      if (found.to - found.from >= maxHosts) return { hosts: [], bad: '', many: true }
      for (let n = found.from; n <= found.to; n++) hosts.add(toIp(n))
    }
    if (hosts.size > maxHosts) return { hosts: [], bad: '', many: true }
  }
  return { hosts: [...hosts], bad: '', many: false }
}

/** 22, 80, 8000-8010 */
export function readPorts (text) {
  const ports = new Set()
  for (const part of String(text).replace(/\s*-\s*/g, '-').split(/[\s,;]+/).filter(Boolean)) {
    const [, from, to = from] = part.match(/^(\d{1,5})(?:-(\d{1,5}))?$/) || []
    if (!from || from < 1 || to > 65535 || Number(to) < Number(from)) return { ports: [], bad: part, many: false }
    if (to - from >= maxPorts) return { ports: [], bad: '', many: true }
    for (let p = Number(from); p <= to; p++) ports.add(p)
    if (ports.size > maxPorts) return { ports: [], bad: '', many: true }
  }
  return { ports: [...ports], bad: '', many: false }
}

export const portNames = {
  21: 'FTP',
  22: 'SSH',
  23: 'Telnet',
  25: 'SMTP',
  53: 'DNS',
  80: 'HTTP',
  110: 'POP3',
  143: 'IMAP',
  161: 'SNMP',
  179: 'BGP',
  389: 'LDAP',
  443: 'HTTPS',
  445: 'SMB',
  830: 'NETCONF',
  1433: 'SQL Server',
  3306: 'MySQL',
  3389: 'RDP',
  5432: 'PostgreSQL',
  5900: 'VNC',
  8080: 'HTTP',
  8291: 'WinBox',
  8443: 'HTTPS'
}

/** Answers of a ping added up: how many were lost and how long they took. */
export function addPing (old, { ok, ms, error }) {
  const { sent = 0, lost = 0, sum = 0, timed = 0 } = old || {}
  return {
    ok,
    ms,
    error,
    sent: sent + 1,
    lost: lost + (ok ? 0 : 1),
    sum: sum + (ms ?? 0),
    timed: timed + (ms == null ? 0 : 1)
  }
}

/**
 * The routers on the way, asking each one with a ping that can only get that
 * far.
 * @param {(host: string, ttl?: number) => Promise<{ok: boolean, ms: number|null, from: string}>} ping
 * @returns {Promise<'arrived'|'lost'|'cancelled'>}
 */
export async function traceRoute ({ host, ping, onHop, signal, maxHops = 30, maxSilent = 5 }) {
  let silent = 0
  let before = ''
  for (let hop = 1; hop <= maxHops; hop++) {
    const { ok, ms, from } = await ping(host, hop)
    if (signal.aborted) return 'cancelled'
    // the same router twice: it does not know how to go on
    if (!ok && from && from === before) return 'lost'
    before = from
    silent = from ? 0 : silent + 1
    // the time of a router on the way has to be asked apart
    const time = ok || !from ? ms : (await ping(from)).ms
    if (signal.aborted) return 'cancelled'
    onHop({ hop, from, ms: time, ok })
    if (ok) return 'arrived'
    if (silent >= maxSilent) return 'lost'
  }
  return 'lost'
}
