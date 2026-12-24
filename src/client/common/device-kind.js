/**
 * What a saved server is, for its icon and for the commands offered: chosen by
 * the user, or guessed from its type, its brand and its name.
 *
 * Kept free of client constants so unit-ci can load it directly.
 */

export const deviceKinds = [
  'switch', 'router', 'firewall', 'wifi', 'server', 'storage',
  'windows', 'desktop', 'web', 'serial', 'files'
]

const byType = {
  rdp: 'windows', vnc: 'desktop', spice: 'desktop', web: 'web', ftp: 'files', serial: 'serial'
}

const byBrand = {
  fortinet: 'firewall',
  paloalto: 'firewall',
  'cisco-asa': 'firewall',
  'aruba-wlc': 'wifi',
  mikrotik: 'router'
}

// whole words of the name, without the number at the end: "SW-01", "fw1"
const byName = [
  ['firewall', /^(fw|firewall|forti\w*|palo\w*|asa|pfsense|opnsense)$/],
  ['wifi', /^(ap|wifi|wlc|wlan|unifi)$/],
  ['router', /^(router|rtr|rt|gw|gateway|mikrotik)$/],
  ['switch', /^(sw|switch|swt)$/],
  ['storage', /^(nas|san|truenas|synology|qnap)$/]
]

export function deviceKind (item) {
  if (!item) return 'server'
  if (deviceKinds.includes(item.deviceKind)) return item.deviceKind
  if (byType[item.type]) return byType[item.type]
  if (item.configVendor) return byBrand[item.configVendor] || 'switch'
  const words = String(item.title || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).map(w => w.replace(/\d+$/, ''))
  const named = byName.find(([, name]) => words.some(w => name.test(w)))
  return named ? named[0] : item.type === 'telnet' ? 'switch' : 'server'
}

/** Devices without a Linux shell: nothing should be run on them unasked. */
export const isNetworkDevice = item =>
  ['switch', 'router', 'firewall', 'wifi'].includes(deviceKind(item))

/** Colour of the folder a server is in, or of the nearest one above that has it. */
export function folderColor (groups = [], id) {
  const seen = new Set()
  let group = groups.find(g => g.bookmarkIds?.includes(id))
  while (group && !seen.has(group.id)) {
    if (group.color) return group.color
    seen.add(group.id)
    const { id } = group
    group = groups.find(g => g.bookmarkGroupIds?.includes(id))
  }
  return ''
}
