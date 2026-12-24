const { test, expect, _electron: electron } = require('@playwright/test')
const fs = require('node:fs')
const net = require('node:net')
const path = require('node:path')
const { currentTestOptions } = require('./common/launch-options')
const { Server } = require('@electerm/ssh2')
const { widgetRun } = require('../../app/widgets/widget-ssh-server')

const password = 'simple-ui-fixture'

// What the app asks the server for: connections, shells, commands and files
let asked = []
const { emit } = Server.prototype
Server.prototype.emit = function (name, client, ...args) {
  if (name === 'connection') {
    asked.push(name)
    const clientEmit = client.emit
    client.emit = function (event, accept, ...rest) {
      if (event !== 'session') return clientEmit.call(this, event, accept, ...rest)
      return clientEmit.call(this, event, () => {
        const session = accept()
        const sessionEmit = session.emit
        session.emit = function (type, ...values) {
          if (['shell', 'exec', 'sftp'].includes(type)) asked.push(type)
          return sessionEmit.call(this, type, ...values)
        }
        return session
      }, ...rest)
    }
  }
  return emit.call(this, name, client, ...args)
}

function freePort () {
  return new Promise(resolve => {
    const s = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => resolve(port))
    })
  })
}

async function withApp (fn) {
  asked = []
  const root = test.info().outputPath('share')
  fs.mkdirSync(path.join(root, 'scripts'), { recursive: true })
  fs.writeFileSync(path.join(root, 'notas.txt'), 'hola')
  fs.writeFileSync(path.join(root, 'scripts', 'limpiar.sh'), 'echo')
  const port = await freePort()
  const server = widgetRun({ host: '127.0.0.1', port, username: 'test', password, directory: root, enableShell: true })
  await server.start()
  const app = await electron.launch(currentTestOptions())
  try {
    const page = await app.firstWindow()
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    await page.waitForFunction(() => window.store?.configLoaded &&
      window.refs.get('term-' + window.store.activeTabId)?.attachAddon?.hasReceivedInitialData)
    await page.evaluate(({ port, password }) => {
      const { store } = window
      store.setConfig({ language: 'es_es' })
      const ssh = (id, title) => ({
        id, title, type: 'ssh', host: '127.0.0.1', port, username: 'test', password, enableSsh: true, enableSftp: true
      })
      store.addItems([ssh('nas', 'nas'), ssh('proxmox', 'proxmox'), ssh('web', 'web-01'),
        { id: 'loc', title: 'consola', type: 'local' }], 'bookmarks')
      store.addBookmarkGroup({ id: 'casa', title: 'Casa', bookmarkIds: ['nas', 'proxmox', 'loc'] })
      store.addBookmarkGroup({ id: 'prod', title: 'Producción', bookmarkIds: ['web'] })
      store.toggleProductionGroup('prod')
      store.expandedKeys = ['casa', 'prod']
    }, { port, password })
    await fn(page, app)
    expect(errors).toEqual([])
  } catch (err) {
    const page = await app.firstWindow()
    await page.screenshot({ path: test.info().outputPath('failed.png') })
    throw err
  } finally {
    await app.close()
    await server.stop()
  }
}

const simple = page => page.evaluate(() => window.store.setUiMode('simple'))
const server = (page, title) => page.locator('.simple-servers .tree-item[data-is-group=false]', { hasText: title })
const shot = (page, name) => page.screenshot({ path: test.info().outputPath(name + '.png') })
// polled from here: a covered window draws no frames for waitForFunction
const connected = (page, title) => expect.poll(() => page.evaluate(() => {
  const tab = window.store.tabs.find(t => t.id === window.store.activeTabId)
  return [tab?.title, tab?.status].join()
})).toBe(title + ',success')
// each server of the tests has a key of its own, asked for the first time
async function trustHost (page) {
  const trust = page.locator('.custom-modal-wrap button', { hasText: 'Trust and Save' })
  await expect.poll(async () => await trust.count() > 0 ||
    await page.evaluate(() => window.store.currentTab?.status === 'success')).toBe(true)
  if (await trust.count()) await trust.first().click()
}
async function connect (page, title) {
  await page.locator('.simple-tab-servers').click()
  await server(page, title).locator('.tree-item-title').dblclick()
  await trustHost(page)
  await connected(page, title)
}

test('starts on its page: search, favourites and the last servers', async () => {
  await withApp(async page => {
    await simple(page)
    await connect(page, 'proxmox')
    await expect(page.locator('.simple-home')).toHaveCount(0)
    await page.locator('.simple-home-button').click()
    const home = page.locator('.simple-home')
    await expect(home.locator('.simple-card', { hasText: 'proxmox' })).toBeVisible()
    await home.locator('.simple-card', { hasText: 'proxmox' }).locator('.simple-star').click()
    await expect(home.locator('h2').first()).toHaveText('Favoritos')
    await page.evaluate(() => window.store.editItem('casa', { color: '#2fbf71' }, 'bookmarkGroups'))
    await shot(page, 'home-dark')
    // one search at a time, and the shortcut goes to the one on screen
    await expect(page.locator('.simple-search')).toHaveCount(0)
    await home.locator('input').first().fill('nas')
    await expect(home.locator('.simple-card')).toHaveCount(1)
    await home.locator('input').first().press('Enter')
    await expect(home).toHaveCount(0)
    await trustHost(page)
    await connected(page, 'nas')
    // the tab already in use closes the page too
    await page.locator('.simple-home-button').click()
    await expect(home).toBeVisible()
    await page.locator('.tabs .tab.active').first().click()
    await expect(home).toHaveCount(0)
    expect(await page.locator('.tabs .tab.active').first().evaluate(el => el.style.getPropertyValue('--folder'))).toBe('#2fbf71')
    // so does a server opened from the list
    await page.locator('.simple-home-button').click()
    await expect(home).toBeVisible()
    await connect(page, 'proxmox')
    await expect(home).toHaveCount(0)
    // no session left: the page stays, and nothing is opened by itself
    await page.evaluate(() => { for (const t of [...window.store.tabs]) window.store.delTab(t.id) })
    await expect(home).toBeVisible()
    await page.reload()
    await page.waitForFunction(() => window.store?.configLoaded)
    await expect(home).toBeVisible()
    await page.waitForTimeout(1500)
    expect(await page.evaluate(() => window.store.tabs.length)).toBe(0)
    await expect(home.locator('.simple-card', { hasText: 'proxmox' })).toBeVisible()
    await page.evaluate(() => window.store.setTheme('defaultBlack'))
    await page.waitForTimeout(400)
    await shot(page, 'home-black')
    await page.evaluate(() => window.store.setTheme('defaultLight'))
    await page.waitForTimeout(400)
    await shot(page, 'home-light')
    await home.locator('.simple-home-local').click()
    await expect.poll(() => page.evaluate(() => window.store.tabs.length)).toBe(1)
    await expect(home).toHaveCount(0)
    // Classic never shows it
    await page.evaluate(() => { window.store.setSimpleHome(true); window.store.setUiMode('classic') })
    await expect(home).toHaveCount(0)
  })
})

test('colours in the terminal, and the switch that turns them off', async () => {
  await withApp(async page => {
    const colors = text => page.evaluate(async text => {
      const { store, refs } = window
      const { term } = refs.get('term-' + store.activeTabId)
      const addon = refs.get('term-' + store.activeTabId).keywordAddon
      term.reset()
      addon.highlightKeywords('\x1b[0m')
      await new Promise(resolve => term.write(addon.highlightKeywords(text), resolve))
      const line = term.buffer.active.getLine(0)
      return Object.fromEntries(text.replace('\x1b[33m', '').split(' ').map((word, i, all) => {
        const cell = line.getCell(all.slice(0, i).join(' ').length + (i ? 1 : 0))
        return [word, cell.isFgDefault() ? '' : cell.getFgColor()]
      }))
    }, text)
    const text = 'Gi1/0/1 is up Gi1/0/2 is down 192.0.2.1'
    expect(await colors(text)).toEqual({ 'Gi1/0/1': '', is: '', up: '', 'Gi1/0/2': '', down: '', '192.0.2.1': '' })
    await simple(page)
    const colored = { 'Gi1/0/1': 4, is: '', up: 2, 'Gi1/0/2': 4, down: 1, '192.0.2.1': 5 }
    await expect.poll(() => colors(text)).toEqual(colored)
    // what the program coloured itself stays as it is
    // polled: the shell may still be writing its greeting
    await expect.poll(() => colors('\x1b[33mlink up')).toEqual({ link: 3, up: 3 })
    const pick = async name => {
      await page.locator('.simple-menu').click()
      await page.locator('.ant-dropdown-menu-submenu-title', { hasText: 'Apariencia' }).hover()
      await page.getByText(name, { exact: true }).click()
      await expect(page.locator('.ant-dropdown:visible')).toHaveCount(0)
    }
    await pick('Colorear la terminal')
    await expect.poll(async () => (await colors(text)).up).toBe('')
    await pick('Colorear la terminal')
    await expect.poll(() => colors(text)).toEqual(colored)
  })
})

test('commands of the device, kind of device and the big bar', async () => {
  await withApp(async page => {
    await simple(page)
    await page.evaluate(() => {
      const { store } = window
      store.setItems('quickCommands', [])
      store.addQuickCommand({ id: 'q1', name: 'Saludar', commands: [{ id: 'c', command: 'echo hola-comando', delay: 0 }] })
      store.setConfig({ remoteMonitorBarEnabled: true })
    })
    await connect(page, 'nas')
    await expect(page.locator('.tabs .tab.active .device-icon')).toHaveAttribute('data-kind', 'storage')
    await expect(page.locator('.remote-monitor-bar')).toBeVisible()
    await page.locator('.simple-tab-commands').click()
    const command = name => page.locator('.simple-command', { hasText: name }).locator('button').first()
    await expect(command('df -h')).toBeEnabled()
    await command('Saludar').click()
    await expect.poll(() => page.evaluate(() => {
      const buffer = window.refs.get('term-' + window.store.activeTabId).term.buffer.active
      return Array.from({ length: buffer.length }, (_, i) => buffer.getLine(i).translateToString()).join('\n')
    })).toContain('hola-comando')
    await shot(page, 'commands-linux')
    // chosen by hand: a switch is not asked as a Linux server
    await page.locator('.simple-tab-servers').click()
    await server(page, 'nas').click({ button: 'right' })
    await page.locator('.ant-dropdown-menu-submenu-title', { hasText: 'Tipo de equipo' }).hover()
    await page.locator('.ant-dropdown-menu-item', { hasText: 'Switch' }).click()
    await expect(page.locator('.tabs .tab.active .device-icon')).toHaveAttribute('data-kind', 'switch')
    await expect(server(page, 'nas').locator('.device-icon')).toHaveAttribute('data-kind', 'switch')
    await expect(page.locator('.remote-monitor-bar')).toHaveCount(0)
    await page.locator('.simple-tab-commands').click()
    await expect(page.locator('.simple-command', { hasText: 'df -h' })).toHaveCount(0)
    await page.evaluate(() => window.store.setDeviceVendor('nas', 'cisco'))
    await expect(command('show interfaces status')).toBeVisible()
    await page.locator('.simple-menu').click()
    await page.locator('.ant-dropdown-menu-submenu-title', { hasText: 'Apariencia' }).hover()
    await expect(page.locator('.ant-dropdown-menu-item', { hasText: 'Barra grande' })).toBeVisible()
    await page.waitForTimeout(300)
    await shot(page, 'look-menu')
    await page.locator('.ant-dropdown-menu-item', { hasText: 'Barra grande' }).click()
    await page.waitForTimeout(500)
    await shot(page, 'big-bar-switch')
    const box = async css => page.locator(css).first().boundingBox()
    expect((await box('.simple-bar')).height).toBe(62)
    expect((await box('.tabs')).y).toBeGreaterThanOrEqual(62)
    await connect(page, 'web-01')
    await page.locator('.simple-tab-commands').click()
    await page.setViewportSize({ width: 760, height: 520 })
    await page.waitForTimeout(400)
    await shot(page, 'big-bar-small')
    await page.locator('.simple-commands .ant-btn-link').click()
    await expect(page.locator('.setting-wrap')).toBeVisible()
  })
})
