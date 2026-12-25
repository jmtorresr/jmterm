const { test, after } = require('node:test')
const assert = require('node:assert/strict')
const dgram = require('node:dgram')
const fs = require('node:fs')
const net = require('node:net')
const os = require('node:os')
const path = require('node:path')
const { startShare, stopShare, shareStatus } = require('../../app/lib/share-files')

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jmterm-share-'))
const root = path.join(tmp, 'share')
fs.mkdirSync(root)
fs.writeFileSync(path.join(tmp, 'secret.txt'), 'outside')
fs.writeFileSync(path.join(root, 'fw.bin'), Buffer.alloc(3000, 7))

after(async () => {
  await stopShare()
  fs.rmSync(tmp, { recursive: true, force: true })
})

function freePort () {
  return new Promise(resolve => {
    const s = net.createServer().listen(0, () => {
      const { port } = s.address()
      s.close(() => resolve(port))
    })
  })
}

// one request of a TFTP client in blocks of 512; the answer or the error code
function tftp (port, opcode, name, body) {
  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4')
    const got = []
    const timer = setTimeout(() => reject(new Error('no answer')), 5000)
    const done = value => {
      clearTimeout(timer)
      socket.close()
      resolve(value)
    }
    socket.on('message', (msg, { port }) => {
      const op = msg.readUInt16BE(0)
      const n = msg.readUInt16BE(2)
      if (op === 5) return done({ error: n })
      if (op === 3) {
        got.push(msg.subarray(4))
        socket.send(Buffer.from([0, 4, n >> 8, n & 255]), port, '127.0.0.1', () => {
          if (msg.length < 516) done(Buffer.concat(got))
        })
      }
      if (op === 4 && n === 0) socket.send(Buffer.concat([Buffer.from([0, 3, 0, 1]), body]), port, '127.0.0.1')
      if (op === 4 && n === 1) done('stored')
    })
    socket.send(Buffer.concat([Buffer.from([0, opcode]), Buffer.from(`${name}\0octet\0`)]), port, '127.0.0.1')
  })
}

// sends FTP commands in order and returns the reply codes
function ftp (port, lines) {
  return new Promise((resolve, reject) => {
    const codes = []
    const socket = net.connect(port, '127.0.0.1')
    socket.setTimeout(5000, () => reject(new Error('no answer')))
    socket.on('error', reject)
    socket.on('data', data => {
      codes.push(Number(String(data).slice(0, 3)))
      const line = lines[codes.length - 1]
      if (line) return socket.write(line + '\r\n')
      socket.destroy()
      resolve(codes.slice(1))
    })
  })
}

test('a device reads the folder over TFTP and nothing around it', async () => {
  const port = await freePort()
  const res = await startShare({ protocol: 'tftp', folder: root, port })
  assert.equal(res.running, true)
  assert.deepEqual(res.files.map(f => f.name), ['fw.bin'])
  assert.deepEqual(await tftp(port, 1, 'fw.bin'), fs.readFileSync(path.join(root, 'fw.bin')))
  assert.equal((await tftp(port, 1, '../secret.txt')).error, 2)
  assert.equal((await tftp(port, 2, 'new.cfg', Buffer.from('x'))).error, 2)
  assert.equal(fs.existsSync(path.join(root, 'new.cfg')), false)
  const { events } = await shareStatus()
  assert.ok(events.some(d => d.ok && d.type === 'read' && d.from === '127.0.0.1'))
})

test('devices leave new files only when allowed, and never replace one', async () => {
  const port = await freePort()
  await startShare({ protocol: 'tftp', folder: root, port, write: true })
  assert.equal(await tftp(port, 2, 'sw1.cfg', Buffer.from('hostname sw1')), 'stored')
  assert.equal((await tftp(port, 2, 'sw1.cfg', Buffer.from('other'))).error, 6)
  await stopShare()
  assert.equal(fs.readFileSync(path.join(root, 'sw1.cfg'), 'utf8'), 'hostname sw1')
  assert.equal((await shareStatus()).running, false)
})

test('FTP asks for the password and cannot delete, rename or replace', async () => {
  const port = await freePort()
  const { user, password } = await startShare({ protocol: 'ftp', folder: root, port, write: true })
  assert.deepEqual(await ftp(port, ['USER ' + user, 'PASS wrong']), [331, 530])
  const login = ['USER ' + user, 'PASS ' + password]
  const codes = await ftp(port, [...login, 'SIZE fw.bin', 'SIZE ../secret.txt', 'DELE fw.bin', 'RNFR fw.bin', 'STOR fw.bin'])
  assert.deepEqual(codes.slice(0, 3), [331, 230, 213])
  assert.ok(codes[3] >= 500)
  assert.deepEqual(codes.slice(4, 6), [502, 502])
  assert.ok(codes[6] >= 400)
  assert.equal(fs.statSync(path.join(root, 'fw.bin')).size, 3000)
  await startShare({ protocol: 'ftp', folder: root, port })
  const next = await shareStatus()
  assert.notEqual(next.password, password)
  assert.equal((await ftp(port, ['USER ' + user, 'PASS ' + next.password, 'STOR a.txt'])).at(-1), 502)
})

test('says why it cannot start', async () => {
  assert.deepEqual(await startShare({ protocol: 'tftp', folder: '' }), { error: 'folder' })
  assert.deepEqual(await startShare({ protocol: 'tftp', folder: os.homedir() }), { error: 'wide' })
  assert.deepEqual(await startShare({ protocol: 'tftp', folder: path.parse(root).root }), { error: 'wide' })
  assert.deepEqual(await startShare({ protocol: 'tftp', folder: root, port: 70000 }), { error: 'port' })
  const taken = net.createServer()
  await new Promise(resolve => taken.listen(0, '0.0.0.0', resolve))
  assert.deepEqual(await startShare({ protocol: 'ftp', folder: root, port: taken.address().port }), { error: 'used' })
  taken.close()
  assert.equal((await shareStatus()).running, false)
})

test('the command each brand understands', async () => {
  const { shareCommands, shareBrands, canType } = await import('../../client/common/share-commands.js')
  const tftpd = { protocol: 'tftp', address: '10.0.0.5', port: 69 }
  const ftpd = { protocol: 'ftp', address: '10.0.0.5', port: 2121, user: 'jmterm', password: 'abc', write: true }
  assert.deepEqual(shareCommands('cisco', tftpd, 'ios.bin'), { get: 'copy tftp://10.0.0.5/ios.bin flash:', put: '' })
  assert.equal(shareCommands('cisco', ftpd, 'ios.bin').get, 'copy ftp://jmterm:abc@10.0.0.5:2121/ios.bin flash:')
  assert.equal(shareCommands('huawei', tftpd, 's5700.cc').get, 'tftp 10.0.0.5 get s5700.cc')
  assert.equal(shareCommands('extreme-exos', { ...tftpd, write: true }, 'a.cfg').put, 'tftp put 10.0.0.5 primary.cfg')
  assert.deepEqual(shareCommands('extreme-exos', ftpd, 'a.cfg'), { get: '', put: '' })
  assert.deepEqual(shareCommands('unknown', tftpd, 'a'), { get: '', put: '' })
  assert.equal(shareBrands.includes('mikrotik'), true)
  for (const bad of ['a b', 'a\nreload', '-rf', 'a;reload', 'a$(x)']) assert.equal(canType(bad), false)
  assert.equal(shareCommands('cisco', tftpd, 'a;b').get, '')
})
