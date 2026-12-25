/**
 * What to type on each brand of device to copy a file from this computer, or
 * to leave one here. They copy it to the device; none installs it.
 *
 * Kept free of client constants so unit-ci can load it directly.
 */

const defaultPorts = { tftp: 69, ftp: 21 }

const url = ({ protocol, address, port, user, password }, file) => {
  const login = protocol === 'ftp' ? `${user}:${password}@` : ''
  return `${protocol}://${login}${address}${port === defaultPorts[protocol] ? '' : ':' + port}/${file}`
}

const cisco = {
  tftp: {
    get: (s, file) => `copy ${url(s, file)} flash:`,
    put: s => `copy running-config ${url(s, 'config.txt')}`
  }
}
cisco.ftp = cisco.tftp

// asks the server first, the way Huawei and Comware do
const vrp = file => ({
  tftp: { get: (s, file) => `tftp ${s.address} get ${file}`, put: s => `tftp ${s.address} put ${file}` },
  ftp: { get: (s, file) => `ftp ${s.address}\nget ${file}`, put: s => `ftp ${s.address}\nput ${file}` }
})

const curl = {
  get: (s, file) => `curl -O ${url(s, file)}`,
  put: s => `curl -T FILE ${url(s, '')}`
}

const brands = {
  cisco,
  arista: cisco,
  huawei: vrp('vrpcfg.zip'),
  comware: vrp('startup.cfg'),
  'extreme-exos': {
    tftp: { get: (s, file) => `tftp get ${s.address} ${file}`, put: s => `tftp put ${s.address} primary.cfg` }
  },
  juniper: {
    ftp: { get: (s, file) => `file copy ${url(s, file)} /var/tmp/`, put: s => `file copy /config/juniper.conf.gz ${url(s, '')}` }
  },
  mikrotik: {
    tftp: { get: (s, file) => `/tool fetch url="${url(s, file)}"` },
    ftp: { get: (s, file) => `/tool fetch url="${url(s, file)}"` }
  },
  linux: { tftp: curl, ftp: curl }
}

export const shareBrands = Object.keys(brands)

// a line break or a space of a file name would be typed as part of the command
export const canType = file => /^[\w.+()@,=~-]+$/.test(file) && !/^-/.test(file)

/** { get, put } to type on the device, '' where the brand has no such command. */
export function shareCommands (brand, server, file) {
  const { get, put } = brands[brand]?.[server.protocol] || {}
  return {
    get: get && file && canType(file) ? get(server, file) : '',
    put: put && server.write ? put(server) : ''
  }
}
