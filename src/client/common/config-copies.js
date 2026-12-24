/**
 * Dated copies of the configuration of switches, routers and firewalls:
 * what to ask each brand, how to read the answer and how to compare two.
 */

// One command per line. The last one prints the configuration, the ones before
// it only turn off the pause between pages for this session. Checked against
// the Oxidized models and the Netmiko drivers.
const brand = (id, name, ...commands) => ({ id, name, commands: commands.join('\n') })
const ciscoLike = ['terminal length 0', 'show running-config']

export const knownVendors = [
  brand('allied-telesis', 'Allied Telesis (AW+)', ...ciscoLike),
  brand('arista', 'Arista EOS', ...ciscoLike),
  brand('aruba-switch', 'Aruba / HPE ProCurve, AOS-CX', 'no page', 'show running-config'),
  brand('aruba-wlc', 'Aruba ArubaOS (WiFi)', 'no paging', 'show running-config'),
  brand('cisco', 'Cisco IOS / IOS-XE / NX-OS', ...ciscoLike),
  brand('cisco-asa', 'Cisco ASA', 'terminal pager 0', 'show running-config'),
  brand('cisco-smb', 'Cisco Small Business (SG, CBS)', 'terminal datadump', 'show running-config'),
  brand('dell', 'Dell EMC (OS6, OS9, OS10)', ...ciscoLike),
  brand('extreme-exos', 'Extreme EXOS / Switch Engine', 'disable clipaging', 'show configuration'),
  brand('extreme-voss', 'Extreme VOSS / Fabric Engine', 'terminal more disable', 'show running-config'),
  brand('fortinet', 'Fortinet FortiGate', 'show'),
  brand('comware', 'HPE Comware / H3C', 'screen-length disable', 'display current-configuration'),
  brand('huawei', 'Huawei VRP', 'screen-length 0 temporary', 'display current-configuration'),
  brand('juniper', 'Juniper Junos', 'set cli screen-length 0', 'show configuration'),
  brand('mikrotik', 'MikroTik RouterOS', '/export'),
  brand('netgear', 'Netgear ProSAFE', ...ciscoLike),
  brand('paloalto', 'Palo Alto PAN-OS', 'set cli pager off', 'show config running'),
  brand('ruckus', 'Ruckus ICX (Brocade)', 'skip-page-display', 'show running-config'),
  brand('tplink', 'TP-Link Omada / JetStream', ...ciscoLike),
  brand('ubiquiti', 'Ubiquiti EdgeSwitch', ...ciscoLike)
]

export function commandLines (commands) {
  return String(commands || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean)
}

export function findVendor (own, id) {
  return (own || []).find(v => v.id === id) || knownVendors.find(v => v.id === id)
}

/** Copies belong to the saved server; a session without one goes by its address. */
export function copiesKey (tab, bookmarksMap) {
  const id = tab?.srcId || tab?.id
  if (id && bookmarksMap.has(id)) return id
  if (tab?.type === 'serial') return tab.path
  return tab?.host ? `${tab.host}:${tab.port || ''}` : ''
}

export function canCopyConfig ({ type, host, path, enableSsh } = {}) {
  if (type === 'serial') return !!path
  return !!host && enableSsh !== false && ['', 'ssh', 'telnet'].includes(type || '')
}

export const isPrompt = line => /[>#$%\]]\s*$/.test(line)

// EXOS counts the commands in its prompt and marks unsaved changes with a star
const plainPrompt = line => line.trim().replace(/^\*\s*/, '').replace(/\d+/g, '0')
export const samePrompt = (a, b) => plainPrompt(a) === plainPrompt(b)

const pager = /^\W*(more\b.*|press any key.*|press .*(space|enter|continue|quit).*|continue\?.*)$/i
export const isPager = line => /^[\s<-]*-{2,}\s*\(?more\b/i.test(line) || pager.test(line.trim())

const refusal = /^\W*(invalid (input|command)|unknown (command|action)|unrecognized (command|input)|ambiguous (input|command)|incomplete command|wrong parameter|bad command|syntax error|error:|command not found|command fail|permission denied|(command )?authorization failed|too many parameters)|: (command )?not found\b/i

/**
 * @param {string[]} lines - everything after the command was sent, prompt included
 * @returns {{text: string, error: string}} error: '', 'refused' or 'empty'
 */
export function readAnswer (lines, command, prompt) {
  const rest = [...lines]
  // the echo of the command, on the first line that has something
  const echo = rest.findIndex(l => l.trim())
  if (echo >= 0 && rest[echo].includes(command)) rest.splice(0, echo + 1)
  while (rest.length && (!rest.at(-1).trim() || samePrompt(rest.at(-1), prompt))) rest.pop()
  const kept = rest.filter(l => !isPager(l)).map(l => l.trimEnd())
  while (kept.length && !kept[0]) kept.shift()
  while (kept.length && !kept.at(-1)) kept.pop()
  const error = !kept.length
    ? 'empty'
    : kept.length < 8 && kept.some(l => refusal.test(l)) ? 'refused' : ''
  return { text: kept.join('\n'), error }
}

// lines that change by themselves, not because somebody changed the device
const volatile = [
  /^[!#]?\s*(last configuration change|nvram config last updated|no configuration change since)/i,
  /^!?\s*(current configuration|building configuration|using \d+ out of)/i,
  /^[!#]\s*time:/i,
  /^!command:|^!running configuration last done/i,
  /^ntp clock-period/i,
  /^## last commit/i,
  /^#\s*\S+ (\d\d:){2}\d\d by routeros/i,
  /^#conf_file_ver=/i,
  /^# module \S+ configuration\.?$/i
]
export const isVolatile = line => volatile.some(r => r.test(line))
const comparable = line => isVolatile(line) ? '\0' : line

export function sameConfig (a, b) {
  const clean = text => text.split('\n').filter(l => !isVolatile(l)).join('\n')
  return clean(a) === clean(b)
}

const maxEdits = 3000

/**
 * Myers' shortest edit script, line by line.
 * @returns {{type: ' '|'+'|'-', text: string}[]}
 */
export function diffLines (before, after) {
  const a = before.split('\n')
  const b = after.split('\n')
  const same = (i, j) => comparable(a[i]) === comparable(b[j])
  let head = 0
  while (head < a.length && head < b.length && same(head, head)) head++
  let endA = a.length
  let endB = b.length
  while (endA > head && endB > head && same(endA - 1, endB - 1)) { endA--; endB-- }
  const row = (type, text) => ({ type, text })
  const top = b.slice(0, head).map(t => row(' ', t))
  const bottom = b.slice(endB).map(t => row(' ', t))
  const n = endA - head
  const m = endB - head

  const trace = []
  let v = new Map([[1, 0]])
  let found = false
  for (let d = 0; d <= Math.min(n + m, maxEdits) && !found; d++) {
    trace.push(v)
    v = new Map(v)
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && (v.get(k - 1) ?? -1) < (v.get(k + 1) ?? -1))
        ? v.get(k + 1)
        : v.get(k - 1) + 1
      while (x < n && x - k < m && same(head + x, head + x - k)) x++
      v.set(k, x)
      if (x >= n && x - k >= m) {
        found = true
        break
      }
    }
  }
  const middle = []
  if (!found) {
    // two different devices: everything out, everything in
    middle.push(...a.slice(head, endA).map(t => row('-', t)), ...b.slice(head, endB).map(t => row('+', t)))
    return [...top, ...middle, ...bottom]
  }
  let x = n
  let y = m
  for (let d = trace.length - 1; d >= 0; d--) {
    const old = trace[d]
    const k = x - y
    const down = k === -d || (k !== d && (old.get(k - 1) ?? -1) < (old.get(k + 1) ?? -1))
    const fromK = down ? k + 1 : k - 1
    const fromX = d ? old.get(fromK) : 0
    const fromY = d ? fromX - fromK : 0
    while (x > fromX && y > fromY) {
      middle.push(row(' ', b[head + --y]))
      x--
    }
    if (d) {
      if (down) middle.push(row('+', b[head + --y]))
      else middle.push(row('-', a[head + --x]))
    }
  }
  return [...top, ...middle.reverse(), ...bottom]
}

/** Only the changes and `around` lines next to them; `skipped` counts the rest. */
export function withContext (rows, around = 3) {
  const near = new Uint8Array(rows.length)
  rows.forEach((r, i) => {
    if (r.type !== ' ') near.fill(1, Math.max(0, i - around), i + around + 1)
  })
  const res = []
  rows.forEach((r, i) => {
    if (near[i]) return res.push(r)
    if (res.at(-1)?.skipped) res.at(-1).skipped++
    else res.push({ type: ' ', skipped: 1 })
  })
  return res
}
