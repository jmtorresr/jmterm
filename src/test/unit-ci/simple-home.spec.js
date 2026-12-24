const { test } = require('node:test')
const assert = require('node:assert/strict')

const load = file => import('../../client/common/' + file)

test('the output of switches and servers gets the expected colours', async () => {
  const { outputColorRules } = await load('output-colors.js')
  const rules = outputColorRules.map(r => ({ color: r.color, re: new RegExp(r.keyword, 'gi') }))
  // same choice as the highlighter: first start, then the shortest
  const colorOf = (line, word) => {
    const at = line.indexOf(word)
    let best
    rules.forEach(({ re, color }) => {
      for (const m of line.matchAll(re)) {
        if (m.index <= at && m.index + m[0].length > at &&
          (!best || m.index < best.start || (m.index === best.start && m[0].length < best.length))) {
          best = { start: m.index, length: m[0].length, color }
        }
      }
    })
    return best?.color
  }
  const cases = [
    ['Gi1/0/1 is up, line protocol is up', 'up', 'green'],
    ['Gi1/0/1 is up', 'Gi1/0/1', 'blue'],
    ['Vlan10 is administratively down', 'administratively', 'yellow'],
    ['Gi1/0/2 is down', 'down', 'red'],
    ['Gi1/0/3 notconnect 1 auto', 'notconnect', 'red'],
    ['inet 192.0.2.10/24 brd', '192.0.2.10', 'magenta'],
    ['version 1.2.3.4.5', '1.2.3', undefined],
    ['0 input errors, 12 CRC', 'errors', undefined],
    ['0 input errors, 12 CRC', '12 CRC', 'red'],
    ['errors: 0', 'errors', undefined],
    ['%LINK-3-UPDOWN: x', '%LINK', 'red'],
    ['%SYS-5-CONFIG_I: x', '%SYS', 'cyan'],
    ['Active: active (running)', 'Active', undefined],
    ['Active: active (running)', 'running', 'green'],
    ['12 packages can be upgraded', 'up', undefined],
    ['load up to 5', 'up', undefined],
    ['aabb.ccdd.eeff DYNAMIC', 'aabb', 'cyan']
  ]
  for (const [line, word, color] of cases) {
    assert.equal(colorOf(line, word), color, `${word} in "${line}"`)
  }
})

test('the colours belong to the Simple interface, after the own words', async () => {
  const { terminalKeywords, outputColorRules } = await load('output-colors.js')
  const keywords = [{ keyword: 'x', color: 'red' }]
  assert.deepEqual(terminalKeywords({ keywords, uiMode: 'classic' }), keywords)
  assert.deepEqual(terminalKeywords({ keywords, uiMode: 'simple', simpleOutputColors: false }), keywords)
  assert.deepEqual(terminalKeywords({ keywords, uiMode: 'simple' }), [...keywords, ...outputColorRules])
})

test('no colour rule gets stuck on a long line', async () => {
  const { outputColorRules } = await load('output-colors.js')
  const lines = ['1'.repeat(20000), 'a:'.repeat(10000), '0 a '.repeat(5000), '%A-'.repeat(7000), 'errors ' + ' '.repeat(20000)]
  const start = Date.now()
  for (const { keyword } of outputColorRules) {
    for (const line of lines) line.match(new RegExp(keyword, 'gi'))
  }
  assert.ok(Date.now() - start < 3000, `${Date.now() - start} ms`)
})

test('the kind of a device: chosen, by type, by brand, by name', async () => {
  const { deviceKind, isNetworkDevice } = await load('device-kind.js')
  assert.equal(deviceKind({ title: 'SW-01', deviceKind: 'router' }), 'router')
  assert.equal(deviceKind({ type: 'rdp', title: 'SW-01' }), 'windows')
  assert.equal(deviceKind({ configVendor: 'fortinet' }), 'firewall')
  assert.equal(deviceKind({ configVendor: 'mine' }), 'switch')
  assert.equal(deviceKind({ title: 'sw01 planta 2' }), 'switch')
  assert.equal(deviceKind({ title: 'FW1' }), 'firewall')
  assert.equal(deviceKind({ title: 'software' }), 'server')
  assert.equal(deviceKind({ type: 'telnet' }), 'switch')
  assert.ok(isNetworkDevice({ title: 'SW-01' }))
  assert.ok(!isNetworkDevice({ title: 'web' }))
})

test('a server takes the colour of the nearest folder', async () => {
  const { folderColor } = await load('device-kind.js')
  const groups = [
    { id: 'a', color: '#f00', bookmarkGroupIds: ['b', 'c'] },
    { id: 'b', bookmarkIds: ['1'], bookmarkGroupIds: ['a'] },
    { id: 'c', color: '#0f0', bookmarkIds: ['2'] },
    { id: 'd', bookmarkIds: ['3'], bookmarkGroupIds: ['d'] }
  ]
  assert.equal(folderColor(groups, '1'), '#f00')
  assert.equal(folderColor(groups, '2'), '#0f0')
  assert.equal(folderColor(groups, '3'), '')
  assert.equal(folderColor(groups, 'none'), '')
})

test('start page: search, last used and dates', async () => {
  const { findServers, recentServers, timeAgo } = await load('simple-home.js')
  const bookmarks = [
    { id: '1', title: 'Mi café', host: '192.0.2.1' },
    { id: '2', title: 'Cafetera', host: '192.0.2.2', username: 'root', port: 22 }
  ]
  assert.deepEqual(findServers(bookmarks, 'cafe').map(b => b.id), ['2', '1'])
  assert.deepEqual(findServers(bookmarks, 'cafe 2.1').map(b => b.id), ['1'])
  assert.deepEqual(findServers(bookmarks, ' '), [])
  const recent = recentServers([
    { tab: { type: 'local' }, time: 9 },
    { tab: { type: 'ssh', host: '192.0.2.2', username: 'root', port: 22 }, time: 8 },
    { tab: { host: '192.0.2.2', username: 'root', port: 22, title: 'old' }, time: 7 },
    { tab: { host: '192.0.2.9' }, time: 6 }
  ], bookmarks)
  assert.deepEqual(recent.map(r => [r.bookmark?.id, r.time]), [['2', 8], [undefined, 6]])
  const now = 1e12
  assert.equal(timeAgo(now - 2 * 86400e3, 'en_us', now), '2 days ago')
  assert.equal(timeAgo(now - 5, 'not a language', now), 'now')
})

test('every suggested command only reads', async () => {
  const { deviceCommands } = await load('device-commands.js')
  const reads = /^(show |display |get |\/[a-z ]+ print$|df |free |systemctl --failed|ss |ip -br address$|uname )/
  for (const list of Object.values(deviceCommands)) {
    for (const { command } of list) assert.match(command, reads)
  }
})

test('every terminal colour can be read on its own background', async () => {
  const { defaultTheme, defaultThemeBlack, defaultThemeLight } = await load('theme-defaults.js')
  const light = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
  const contrast = (a, b) => {
    const [x, y] = [light(a), light(b)].sort((p, q) => q - p)
    return (x + 0.05) / (y + 0.05)
  }
  for (const { id, themeConfig, uiThemeConfig } of [defaultTheme(), defaultThemeBlack(), defaultThemeLight()]) {
    for (const [name, color] of Object.entries(themeConfig)) {
      // black is a background for programs, and the rest are not text
      if (/background|cursoraccent|^black$/i.test(name)) continue
      const ratio = contrast(color, uiThemeConfig.main)
      assert.ok(ratio >= 4.5, `${id} ${name} ${ratio.toFixed(2)}`)
    }
  }
})
