const { test } = require('node:test')
const assert = require('node:assert')
const net = require('node:net')
const dgram = require('node:dgram')
const { readPing, pingArgs, netPing, netPorts, netWake, magicPacket } = require('../../app/lib/net-tools')

test('reads the ping of each system and language', () => {
  const win = (line) => `\r\nHaciendo ping a 10.0.0.9 con 32 bytes de datos:\r\n${line}\r\n\r\nEstadísticas de ping para 10.0.0.9:\r\n    Paquetes: enviados = 1`
  assert.deepEqual(readPing(win('Respuesta desde 10.0.0.9: bytes=32 tiempo=12ms TTL=64')), { ok: true, ms: 12, from: '10.0.0.9' })
  assert.deepEqual(readPing(win('Respuesta desde 10.0.0.9: bytes=32 tiempo<1m TTL=64')), { ok: true, ms: 1, from: '10.0.0.9' })
  assert.deepEqual(readPing(win('Respuesta desde 10.0.0.1: TTL expirado en tránsito.')), { ok: false, ms: null, from: '10.0.0.1' })
  assert.deepEqual(readPing(win('Tiempo de espera agotado para esta solicitud.')), { ok: false, ms: null, from: '' })
  assert.deepEqual(readPing(''), { ok: false, ms: null, from: '' })
  const linux = line => `PING 10.0.0.9 (10.0.0.9) 56(84) bytes of data.\n${line}\n\n--- 10.0.0.9 ping statistics ---\n1 packets transmitted`
  assert.deepEqual(readPing(linux('64 bytes from 10.0.0.9: icmp_seq=1 ttl=64 time=0.345 ms')), { ok: true, ms: 0.345, from: '10.0.0.9' })
  assert.deepEqual(readPing(linux('From 10.0.0.1 icmp_seq=1 Time to live exceeded')), { ok: false, ms: null, from: '10.0.0.1' })
  assert.deepEqual(readPing(linux('')), { ok: false, ms: null, from: '' })
})

test('never takes an option for a host', async () => {
  for (const host of ['-t', '10.0.0.1 -t', '', null, 'a;b']) {
    assert.equal((await netPing(host)).error, 'host')
    assert.equal((await netPorts(host, [22])).error, 'host')
  }
  assert.deepEqual(pingArgs('h', 3, 'win32').slice(-3), ['-i', '3', 'h'])
  assert.deepEqual(pingArgs('h', 3, 'linux').slice(-3), ['-t', '3', 'h'])
  assert.deepEqual(pingArgs('h', 3, 'darwin').slice(-3), ['-m', '3', 'h'])
})

test('tells open ports from closed ones', async () => {
  const server = net.createServer().listen(0, '127.0.0.1')
  await new Promise(resolve => server.once('listening', resolve))
  const { port } = server.address()
  const other = net.createServer().listen(0, '127.0.0.1')
  await new Promise(resolve => other.once('listening', resolve))
  const free = other.address().port
  await new Promise(resolve => other.close(resolve))
  const { ports } = await netPorts('127.0.0.1', [port, free, port, 0, 70000], 5000)
  server.close()
  assert.deepEqual(new Map(ports.map(p => [p.port, p.state])), new Map([[port, 'open'], [free, 'closed']].sort((a, b) => a[0] - b[0])))
})

test('sends the wake on LAN packet', async () => {
  assert.equal(magicPacket('00:11:22:33:44'), null)
  assert.equal((await netWake('zz')).error, 'mac')
  const socket = dgram.createSocket('udp4')
  await new Promise(resolve => socket.bind(0, '127.0.0.1', resolve))
  const got = new Promise(resolve => socket.once('message', resolve))
  assert.deepEqual(await netWake('00-11-22-aa-bb-CC', ['127.0.0.1'], socket.address().port), { sent: true })
  const packet = await got
  socket.close()
  assert.equal(packet.length, 102)
  assert.equal(packet.subarray(0, 12).toString('hex'), 'ffffffffffff001122aabbcc')
})

test('reads lists of devices and ports', async () => {
  const { readHosts, readPorts, addPing, traceRoute } = await import('../../client/common/net-tools.js')
  assert.deepEqual(readHosts('10.0.0.1, sw-01\n10.0.0.1 10.0.0.9-11').hosts, ['10.0.0.1', 'sw-01', '10.0.0.9', '10.0.0.10', '10.0.0.11'])
  assert.deepEqual(readHosts('10.0.0.77/30').hosts, ['10.0.0.77', '10.0.0.78'])
  assert.equal(readHosts('10.0.0.0/24').hosts.length, 254)
  assert.equal(readHosts('10.0.0.0/8').many, true)
  for (const bad of ['10.0.0', '10.0.0.300', '-t', '10.0.0.9-1', '10.0.0.0/40']) assert.equal(readHosts(bad).bad, bad)
  assert.deepEqual(readPorts('22, 80 - 82').ports, [22, 80, 81, 82])
  for (const bad of ['0', 'ssh', '90-80', '70000']) assert.equal(readPorts(bad).bad, bad)
  assert.equal(readPorts('1-65535').many, true)
  const sum = addPing(addPing(null, { ok: true, ms: 4 }), { ok: false, ms: null })
  assert.deepEqual([sum.ok, sum.sent, sum.lost, sum.sum, sum.timed], [false, 2, 1, 4, 1])

  const run = async (answers, signal = new AbortController().signal) => {
    const hops = []
    const ping = async (host, ttl) => ttl ? answers[ttl - 1] || { ok: false, ms: null, from: '' } : { ok: true, ms: 7, from: host }
    return [await traceRoute({ host: 'h', ping, signal, onHop: h => hops.push(h) }), hops.map(h => [h.from, h.ms])]
  }
  const router = from => ({ ok: false, ms: null, from })
  assert.deepEqual(await run([router('1.1.1.1'), router(''), { ok: true, ms: 9, from: '3.3.3.3' }]),
    ['arrived', [['1.1.1.1', 7], ['', null], ['3.3.3.3', 9]]])
  assert.deepEqual(await run([router('1.1.1.1'), router('1.1.1.1')]), ['lost', [['1.1.1.1', 7]]])
  assert.equal((await run([]))[1].length, 5)
})
