const { test } = require('node:test')
const assert = require('node:assert/strict')
const { Terminal } = require('@xterm/headless')

const lib = () => import('../../client/common/config-copies.js')
const load = () => import('../../client/components/config-copies/capture.js')

// a device: what it prints for each thing typed
async function device (prompt, answer, options = {}) {
  const { captureConfig } = await load()
  const term = new Terminal({ cols: 80, rows: 24, allowProposedApi: true })
  await new Promise(resolve => term.write(options.screen ?? 'Welcome\r\n' + prompt, resolve))
  const typed = []
  let tap
  const send = text => {
    typed.push(text)
    const out = answer(text)
    // split anywhere, as the network does
    const chunks = [].concat(out ?? []).flatMap(s => [s.slice(0, s.length >> 1), s.slice(s.length >> 1)])
    chunks.forEach((c, i) => setTimeout(() => tap?.(c), 5 + i * 5))
  }
  const listen = fn => {
    tap = fn
    return () => { tap = null }
  }
  const run = captureConfig({ term, listen, send, Terminal, commands: options.commands, signal: options.signal, timeout: 700 })
  return { typed, run }
}

test('Cisco: pages off, then the configuration without echo nor prompt', async () => {
  const p = 'sw-1#'
  const { typed, run } = await device(p, t => t === 'terminal length 0\r'
    ? `terminal length 0\r\n${p}`
    : `show running-config\r\nBuilding configuration...\r\n\r\nhostname sw-1\r\n!\r\ninterface Gi0/1\r\n description ${'x'.repeat(100)}\r\nend\r\n\r\n${p}`,
  { commands: ['terminal length 0', 'show running-config'] })
  const { text, error } = await run
  assert.equal(error, '')
  // the line longer than the screen stays one line
  assert.equal(text, `Building configuration...\n\nhostname sw-1\n!\ninterface Gi0/1\n description ${'x'.repeat(100)}\nend`)
  assert.deepEqual(typed, ['terminal length 0\r', 'show running-config\r'])
})

test('pagers of three kinds are passed and leave no trace', async () => {
  for (const [more, erase] of [
    [' --More-- ', '\b\b\b\b\b\b\b\b\b\b          \b\b\b\b\b\b\b\b\b\b'],
    ['  ---- More ----', '\x1b[42D                                          \x1b[42D'],
    ['--More-- or (q)uit', '\r                     \r'],
    ['Press any key to continue (Q to quit)', '\r\n']
  ]) {
    const p = '<HUAWEI>'
    let page = 0
    const { typed, run } = await device(p, t => {
      if (t !== ' ') return `show\r\nline 1\r\nline 2\r\n${more}`
      return ++page === 1 ? `${erase}line 3\r\n${more}` : `${erase}line 4\r\n${p}`
    }, { commands: ['show'] })
    assert.equal((await run).text, 'line 1\nline 2\nline 3\nline 4', more)
    assert.deepEqual(typed, ['show\r', ' ', ' '])
  }
})

test('Extreme: the prompt that counts commands is still the prompt', async () => {
  const { run } = await device('* X440G2.4 # ', t => t.startsWith('disable')
    ? 'disable clipaging\r\n* X440G2.5 # '
    : 'show configuration\r\n#\r\nconfigure vlan default delete ports all\r\n* X440G2.6 # ',
  { commands: ['disable clipaging', 'show configuration'] })
  assert.equal((await run).text, '#\nconfigure vlan default delete ports all')
})

test('a refused command is not a configuration', async () => {
  const p = 'sw-1>'
  const { run } = await device(p, () => `show running-config\r\n                ^\r\n% Invalid input detected at '^' marker.\r\n\r\n${p}`,
    { commands: ['show running-config'] })
  assert.equal((await run).error, 'refused')
  const silent = await device(p, t => `${t}\n${p}`, { commands: ['x'] })
  assert.equal((await silent.run).error, 'empty')
})

test('nothing is typed over a half written command, and a cut answer is an error', async () => {
  const busy = await device('sw#', () => '', { commands: ['show'], screen: 'sw#reloa' })
  await assert.rejects(busy.run, { code: 'busy' })
  assert.deepEqual(busy.typed, [])
  const cut = await device('sw#', () => 'show\r\nhostname sw\r\ninterface', { commands: ['show'] })
  await assert.rejects(cut.run, { code: 'timeout' })
  const signal = AbortSignal.timeout(50)
  const stopped = await device('sw#', () => 'show\r\nhost', { commands: ['show'], signal })
  await assert.rejects(stopped.run, { code: 'cancelled' })
})

test('comparing', async () => {
  const { diffLines, withContext, sameConfig } = await lib()
  const show = rows => rows.map(r => r.skipped ? `(${r.skipped})` : r.type + r.text).join('|')
  assert.equal(show(diffLines('a\nb\nc', 'a\nx\nc')), ' a|-b|+x| c')
  assert.equal(show(diffLines('a\nb', 'a\nb')), ' a| b')
  assert.equal(show(diffLines('a\nb\nc\nd', 'b\nc\ne\nd')), '-a| b| c|+e| d')
  const a = Array.from({ length: 4000 }, (_, i) => 'line ' + i)
  const b = [...a]
  b[2000] = 'changed'
  assert.equal(show(withContext(diffLines(a.join('\n'), b.join('\n')), 1)), '(1999)| line 1999|-line 2000|+changed| line 2001|(1998)')
  // both rebuilt from the difference, whatever the input
  let seed = 7
  const rand = n => (seed = (seed * 16807) % 2147483647) % n
  for (let i = 0; i < 300; i++) {
    const [x, y] = [0, 1].map(() => Array.from({ length: 1 + rand(12) }, () => 'abc'[rand(3)]))
    const rows = diffLines(x.join('\n'), y.join('\n'))
    assert.equal(rows.filter(r => r.type !== '+').map(r => r.text).join(), x.join())
    assert.equal(rows.filter(r => r.type !== '-').map(r => r.text).join(), y.join())
  }
  // two unrelated devices do not hang the window
  const t = Date.now()
  diffLines(a.join('\n'), a.map(l => 'z' + l).join('\n'))
  assert.ok(Date.now() - t < 8000)
  assert.equal(sameConfig('! Last configuration change at 10:00\nhostname a', '! Last configuration change at 11:00\nhostname a'), true)
  assert.equal(sameConfig('hostname a', 'hostname b'), false)
})

test('brands', async () => {
  const { knownVendors, commandLines, findVendor, copiesKey } = await lib()
  assert.equal(new Set(knownVendors.map(v => v.id)).size, knownVendors.length)
  for (const v of knownVendors) {
    // they only read: no word that changes or saves anything
    assert.match(commandLines(v.commands).at(-1), /^(show|display|\/export)/, v.name)
    assert.doesNotMatch(v.commands, /\b(write|save|commit|erase|reload|reboot|configure)\b/, v.name)
  }
  assert.deepEqual(commandLines(' a \r\n\n b'), ['a', 'b'])
  const own = [{ id: 'x', name: 'Mine', commands: 'show' }]
  assert.equal(findVendor(own, 'x').name, 'Mine')
  assert.equal(findVendor(own, 'cisco').id, 'cisco')
  assert.equal(copiesKey({ srcId: 'b' }, new Map([['b', 1]])), 'b')
  assert.equal(copiesKey({ srcId: 'gone', host: '10.0.0.1', port: 22 }, new Map()), '10.0.0.1:22')
})
