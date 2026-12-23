/**
 * The two parts a list shows for a session: its name, and its address apart.
 *
 * Kept free of client constants so unit-ci can load it directly.
 */

const defaultPorts = { ssh: 22, telnet: 23, rdp: 3389, vnc: 5900, ftp: 21 }

export function maskHost (hostOrIp = '') {
  if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostOrIp)) {
    const arr = hostOrIp.split('.')
    return arr.slice(0, arr.length - 2).join('.') + '.*.*'
  }
  return hostOrIp.replace(/^.{3}/, '***')
}

function withPort (host, port, hideIP) {
  return (hideIP ? maskHost(host) : host) + (port ? `:${port}` : '')
}

function getAddress ({ type, host, port, url }, hideIP) {
  if (host) {
    const isDefault = Number(port) === defaultPorts[type || 'ssh']
    return withPort(String(host), isDefault ? '' : port, hideIP)
  }
  if (!url) {
    return ''
  }
  try {
    const { hostname, port } = new URL(url)
    return hostname ? withPort(hostname, port, hideIP) : url
  } catch {
    return url
  }
}

/**
 * @returns {{name: string, address: string}} address is empty when it already
 * is the name, or when the session has none
 */
export function getSessionLabel (item, hideIP = false) {
  const address = getAddress(item, hideIP)
  if (item.title) {
    return { name: item.title, address }
  }
  const user = item.host && item.username ? `${item.username}@` : ''
  return { name: address ? user + address : item.path || '', address: '' }
}
